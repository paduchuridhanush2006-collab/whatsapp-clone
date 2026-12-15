"""Database access with the caller's identity — RLS does the authorizing.

Every query runs inside a short-lived psycopg transaction that:

1. ``SET LOCAL ROLE authenticated`` — so Row Level Security applies exactly
   as it does for real Supabase API clients (the API is NOT table owner);
2. ``set_config('request.jwt.claims', ..., true)`` — so ``auth.uid()`` inside
   policies resolves to the VERIFIED JWT subject.

The API therefore never "trusts the frontend": even a buggy or hostile route
handler cannot read another user's rows, because the database refuses them.
Message bodies are opaque ciphertext strings end to end: they are validated
for size/charset and stored/returned untouched — never parsed or logged.
"""

import json
from contextlib import contextmanager

import psycopg

from app.services.validation import ValidationError

DUPLICATE_SQLSTATE = "23505"


class StoreError(Exception):
    """Raised when the database cannot serve the request (mapped to 503)."""


class Database:
    def __init__(self, dsn: str):
        self._dsn = dsn

    @property
    def configured(self) -> bool:
        return bool(self._dsn)

    @contextmanager
    def session(self, claims: dict):
        """A transaction executing AS the verified user (RLS enforced)."""
        if not self._dsn:
            raise StoreError("database is not configured")
        conn = psycopg.connect(self._dsn)
        try:
            with conn.transaction():
                conn.execute("set local role authenticated")
                conn.execute(
                    "select set_config('request.jwt.claims', %s, true)",
                    (json.dumps(claims),),
                )
                yield conn
        except psycopg.Error as exc:
            raise StoreError(str(exc).strip()) from exc
        finally:
            conn.close()

    # ------------------------------------------------------------------ me

    def get_me(self, claims):
        with self.session(claims) as conn:
            row = conn.execute(
                """
                select id, username, display_name, about, created_at
                  from profiles where id = auth.uid()
                """
            ).fetchone()
            return _profile(row)

    def update_me(self, claims, display_name: str, about: str):
        with self.session(claims) as conn:
            row = conn.execute(
                """
                update profiles
                   set display_name = %s, about = %s
                 where id = auth.uid()
                returning id, username, display_name, about, created_at
                """,
                (display_name, about),
            ).fetchone()
            return _profile(row)

    # ---------------------------------------------------------------- users

    def search_users(self, claims, query: str, limit: int):
        with self.session(claims) as conn:
            rows = conn.execute(
                """
                select id, username, display_name, about
                  from profiles
                 where (username = %s or display_name ilike %s)
                   and id <> auth.uid()
                 order by display_name
                 limit %s
                """,
                (query, f"%{query}%", limit),
            ).fetchall()
            return [_profile(r) for r in rows]

    # -------------------------------------------------------- conversations

    def list_conversations(self, claims):
        with self.session(claims) as conn:
            rows = conn.execute(
                """
                select c.id,
                       c.last_message_at,
                       cm.unread_count,
                       peer.id        as peer_id,
                       peer.username  as peer_username,
                       peer.display_name as peer_name,
                       peer.about     as peer_about,
                       lm.ciphertext  as last_ciphertext,
                       lm.sender_id   as last_sender_id,
                       lm.sent_at     as last_sent_at
                  from conversation_members cm
                  join conversations c on c.id = cm.conversation_id
                  left join conversation_members pcm
                       on pcm.conversation_id = c.id and pcm.user_id <> cm.user_id
                  left join profiles peer on peer.id = pcm.user_id
                  left join lateral (
                       select m.ciphertext, m.sender_id, m.sent_at
                         from messages m
                        where m.conversation_id = c.id
                        order by m.sent_at desc
                        limit 1
                  ) lm on true
                 where cm.user_id = auth.uid()
                 order by coalesce(c.last_message_at, c.created_at) desc
                """
            ).fetchall()
            return [
                {
                    "id": r[0],
                    "peer": {
                        "id": r[3],
                        "username": r[4],
                        "display_name": r[5],
                        "about": r[6],
                    },
                    "unread_count": r[2],
                    "last_message": (
                        {
                            "ciphertext": r[7],
                            "sender_id": str(r[8]) if r[8] else None,
                            "sent_at": r[9].isoformat() if r[9] else None,
                        }
                        if r[7]
                        else None
                    ),
                    "last_activity_at": r[1].isoformat() if r[1] else None,
                }
                for r in rows
            ]

    def create_direct_conversation(self, claims, other_user: str) -> str:
        with self.session(claims) as conn:
            try:
                row = conn.execute(
                    "select public.create_direct_conversation(%s::uuid)", (other_user,)
                ).fetchone()
            except psycopg.errors.RaiseException as exc:
                message = str(exc).splitlines()[0]
                if "unknown user" in message or "invalid participant" in message:
                    raise ValidationError("peer_id", message) from exc
                raise
            return str(row[0])

    def leave_conversation(self, claims, conversation_id: str) -> bool:
        with self.session(claims) as conn:
            result = conn.execute(
                """
                delete from conversation_members
                 where conversation_id = %s and user_id = auth.uid()
                """,
                (conversation_id,),
            )
            return result.rowcount > 0

    # ------------------------------------------------------------- messages

    def list_messages(self, claims, conversation_id: str, limit: int, before: str | None):
        with self.session(claims) as conn:
            if before:
                rows = conn.execute(
                    """
                    select m.id, m.sender_id, m.ciphertext, m.client_message_id,
                           m.sent_at,
                           coalesce(
                             (select json_agg(json_build_object(
                                        'user_id', r.user_id,
                                        'status', r.status,
                                        'updated_at', r.updated_at))
                                from message_receipts r
                               where r.message_id = m.id),
                             '[]'::json
                           ) as receipts
                      from messages m
                     where m.conversation_id = %s and m.sent_at < %s::timestamptz
                     order by m.sent_at desc
                     limit %s
                    """,
                    (conversation_id, before, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    select m.id, m.sender_id, m.ciphertext, m.client_message_id,
                           m.sent_at,
                           coalesce(
                             (select json_agg(json_build_object(
                                        'user_id', r.user_id,
                                        'status', r.status,
                                        'updated_at', r.updated_at))
                                from message_receipts r
                               where r.message_id = m.id),
                             '[]'::json
                           ) as receipts
                      from messages m
                     where m.conversation_id = %s
                     order by m.sent_at desc
                     limit %s
                    """,
                    (conversation_id, limit),
                ).fetchall()
            return [_message(r) for r in rows]

    def send_message(self, claims, conversation_id: str, ciphertext: str, client_message_id):
        try:
            with self.session(claims) as conn:
                row = conn.execute(
                    """
                    insert into messages (conversation_id, sender_id, ciphertext, client_message_id)
                    values (%s, auth.uid(), %s, %s)
                    returning id, sender_id, ciphertext, client_message_id, sent_at
                    """,
                    (conversation_id, ciphertext, client_message_id),
                ).fetchone()
            return _message(row)
        except StoreError as exc:
            # Idempotent retry: return the original message in a FRESH session
            # (the insert transaction is aborted after a unique violation).
            if client_message_id is None or "unique" not in str(exc).lower():
                raise
        with self.session(claims) as conn:
            row = conn.execute(
                """
                select id, sender_id, ciphertext, client_message_id, sent_at
                  from messages
                 where conversation_id = %s
                   and sender_id = auth.uid()
                   and client_message_id = %s
                """,
                (conversation_id, client_message_id),
            ).fetchone()
        return _message(row)

    def delete_message(self, claims, message_id: str) -> bool:
        with self.session(claims) as conn:
            result = conn.execute(
                "delete from messages where id = %s and sender_id = auth.uid()",
                (message_id,),
            )
            return result.rowcount > 0

    # ------------------------------------------------------------ key material

    def publish_keys(self, claims, fields: dict, signed_prekey_id: int):
        with self.session(claims) as conn:
            row = conn.execute(
                """
                insert into user_public_keys
                  (user_id, key_version, identity_key, signed_prekey,
                   signed_prekey_id, signed_prekey_signature)
                select auth.uid(),
                       coalesce(max(key_version), 0) + 1,
                       %s, %s, %s, %s
                  from user_public_keys where user_id = auth.uid()
                returning key_version, identity_key, signed_prekey,
                          signed_prekey_id, signed_prekey_signature
                """,
                (
                    fields["identity_key"],
                    fields["signed_prekey"],
                    signed_prekey_id,
                    fields["signed_prekey_signature"],
                ),
            ).fetchone()
            return {
                "key_version": row[0],
                "identity_key": row[1],
                "signed_prekey": row[2],
                "signed_prekey_id": row[3],
                "signed_prekey_signature": row[4],
            }

    def get_latest_keys(self, claims, user_id: str):
        with self.session(claims) as conn:
            row = conn.execute(
                """
                select key_version, identity_key, signed_prekey,
                       signed_prekey_id, signed_prekey_signature
                  from user_public_keys
                 where user_id = %s
                 order by key_version desc
                 limit 1
                """,
                (user_id,),
            ).fetchone()
            if row is None:
                return None
            return {
                "key_version": row[0],
                "identity_key": row[1],
                "signed_prekey": row[2],
                "signed_prekey_id": row[3],
                "signed_prekey_signature": row[4],
            }

    def put_backup(self, claims, blob: str, kdf: str, kdf_params: str):
        with self.session(claims) as conn:
            row = conn.execute(
                """
                insert into key_backups (user_id, wrapped_key_ciphertext, kdf, kdf_params)
                values (auth.uid(), %s, %s, %s::jsonb)
                on conflict (user_id) do update
                   set wrapped_key_ciphertext = excluded.wrapped_key_ciphertext,
                       kdf = excluded.kdf,
                       kdf_params = excluded.kdf_params,
                       updated_at = now()
                returning wrapped_key_ciphertext, kdf, kdf_params, updated_at
                """,
                (blob, kdf, kdf_params),
            ).fetchone()
            return {
                "wrapped_key_ciphertext": row[0],
                "kdf": row[1],
                "kdf_params": row[2],
                "updated_at": row[3].isoformat(),
            }

    def get_backup(self, claims):
        with self.session(claims) as conn:
            row = conn.execute(
                """
                select wrapped_key_ciphertext, kdf, kdf_params, updated_at
                  from key_backups where user_id = auth.uid()
                """
            ).fetchone()
            if row is None:
                return None
            return {
                "wrapped_key_ciphertext": row[0],
                "kdf": row[1],
                "kdf_params": row[2],
                "updated_at": row[3].isoformat(),
            }

    # ------------------------------------------------------------- receipts

    def get_message_sender(self, claims, message_id: str):
        """Sender id of a message visible to the caller (RLS-scoped), or None."""
        with self.session(claims) as conn:
            row = conn.execute(
                "select sender_id from messages where id = %s", (message_id,)
            ).fetchone()
            return str(row[0]) if row else None

    def upsert_receipt(self, claims, message_id: str, status: str):
        with self.session(claims) as conn:
            row = conn.execute(
                """
                insert into message_receipts (message_id, user_id, status)
                values (%s, auth.uid(), %s)
                on conflict (message_id, user_id) do update
                   set status = excluded.status, updated_at = now()
                returning message_id, user_id, status, updated_at
                """,
                (message_id, status),
            ).fetchone()
            return {
                "message_id": str(row[0]),
                "user_id": str(row[1]),
                "status": row[2],
                "updated_at": row[3].isoformat(),
            }


def _profile(row):
    if row is None:
        return None
    return {
        "id": str(row[0]),
        "username": row[1],
        "display_name": row[2],
        "about": row[3],
        "created_at": row[4].isoformat() if len(row) > 4 and row[4] else None,
    }


def _message(row):
    if row is None:
        return None
    receipts = row[5] if len(row) > 5 and row[5] else []
    for receipt in receipts:
        receipt["user_id"] = str(receipt["user_id"])
        if hasattr(receipt.get("updated_at"), "isoformat"):
            receipt["updated_at"] = receipt["updated_at"].isoformat()
    return {
        "id": str(row[0]),
        "sender_id": str(row[1]),
        "ciphertext": row[2],
        "client_message_id": row[3],
        "sent_at": row[4].isoformat(),
        "receipts": receipts,
    }
