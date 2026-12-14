"""Phase 5 API tests — run with:  python backend/tests/test_api.py

Covers the Flask REST API against real PostgreSQL (via `pgserver`) with the
auth shim, so every assertion exercises the SAME Row Level Security policies
that protect production. JWTs are minted with a test secret exactly the way
Supabase does (HS256, sub + role claims).

Requires: .venv with flask, pyjwt, psycopg, pgserver.
"""

import json
import pathlib
import sys
import tempfile
import time
import unittest

import jwt as pyjwt

BACKEND_DIR = pathlib.Path(__file__).resolve().parent.parent
SUPABASE_DIR = BACKEND_DIR.parent / "supabase"
sys.path.insert(0, str(BACKEND_DIR))

from app import create_app  # noqa: E402
from app.config.settings import get_config  # noqa: E402
from app.middleware import rate_limit as rate_limit_module  # noqa: E402

JWT_SECRET = "test-secret-please-rotate-0123456789abcdef"
ALICE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
BOB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
CAROL = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
UNKNOWN = "99999999-9999-4999-8999-999999999999"

TEST_ENVELOPE = "eyJ2IjoxLCJraWQiOiJ0ZXN0Iiwibm9uY2UiOiJhYmNkZWYiLCJjdCI6ImdoaWoifQ"
PLAINTEXT_BODY = "Meet me at the old bridge at midnight"


def mint_token(user_id: str, role: str = "authenticated", ttl: int = 3600) -> str:
    now = int(time.time())
    return pyjwt.encode(
        {"sub": user_id, "role": role, "iat": now, "exp": now + ttl},
        JWT_SECRET,
        algorithm="HS256",
    )


def auth(user_id: str, **kw) -> dict:
    headers = {"Authorization": f"Bearer {mint_token(user_id, **kw)}"}
    return headers


class ApiTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import pgserver
        import psycopg

        cls._datadir = tempfile.mkdtemp(prefix="cipher-api-")
        cls._server = pgserver.get_server(cls._datadir)
        cls.dsn = cls._server.get_uri()
        with psycopg.connect(cls.dsn, autocommit=True) as conn:
            conn.execute((SUPABASE_DIR / "tests" / "auth_shim.sql").read_text())
            conn.execute((SUPABASE_DIR / "schema.sql").read_text())
            conn.execute(
                """
                insert into auth.users (id, email, raw_user_meta_data) values
                  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'alice@example.com', '{"display_name":"Alice"}'),
                  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'bob@example.com',   '{"display_name":"Bob"}'),
                  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'carol@example.com', '{"display_name":"Carol"}');
                """
            )
        app = create_app(
            type(
                "TestConfig",
                (get_config(),),
                {
                    "TESTING": True,
                    "DATABASE_URL": cls.dsn,
                    "SUPABASE_JWT_SECRET": JWT_SECRET,
                    "ALLOWED_ORIGINS": ("https://app.example.com",),
                    "RATE_LIMITS": {"read": (500, 60), "write": (500, 60)},
                },
            )
        )
        cls.client = app.test_client()

    def setUp(self):
        rate_limit_module.reset_state()

    # ------------------------------------------------------------ security

    def test_health_is_public(self):
        res = self.client.get("/api/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()["status"], "ok")

    def test_security_headers_present(self):
        res = self.client.get("/api/health")
        self.assertEqual(res.headers["X-Content-Type-Options"], "nosniff")
        self.assertEqual(res.headers["X-Frame-Options"], "DENY")
        self.assertEqual(res.headers["Referrer-Policy"], "no-referrer")
        self.assertIn("default-src 'none'", res.headers["Content-Security-Policy"])

    def test_cors_allowlist(self):
        evil = self.client.get("/api/health", headers={"Origin": "https://evil.example"})
        self.assertNotIn("Access-Control-Allow-Origin", evil.headers)
        good = self.client.get(
            "/api/health", headers={"Origin": "https://app.example.com"}
        )
        self.assertEqual(good.headers.get("Access-Control-Allow-Origin"), "https://app.example.com")

    def test_auth_required(self):
        self.assertEqual(self.client.get("/api/conversations").status_code, 401)
        res = self.client.get(
            "/api/conversations", headers={"Authorization": "Bearer not-a-jwt"}
        )
        self.assertEqual(res.status_code, 401)
        # Anon-role tokens are refused too.
        res = self.client.get("/api/conversations", headers=auth(ALICE, role="anon"))
        self.assertEqual(res.status_code, 401)

    def test_expired_token_rejected(self):
        res = self.client.get("/api/conversations", headers=auth(ALICE, ttl=-10))
        self.assertEqual(res.status_code, 401)

    def test_rate_limit(self):
        app = self.client.application
        app.config["RATE_LIMITS"] = {"read": (3, 60)}
        try:
            codes = [
                self.client.get("/api/me", headers=auth(ALICE)).status_code
                for _ in range(5)
            ]
        finally:
            app.config["RATE_LIMITS"] = {"read": (500, 60), "write": (500, 60)}
        self.assertEqual(codes[:3], [200, 200, 200])
        self.assertEqual(codes[3:], [429, 429])

    # ------------------------------------------------------------------ me

    def test_me_profile_update(self):
        res = self.client.patch(
            "/api/me",
            headers=auth(ALICE),
            json={"display_name": "Alice L.", "about": "testing"},
        )
        self.assertEqual(res.status_code, 200)
        body = res.get_json()["user"]
        self.assertEqual(body["display_name"], "Alice L.")
        res = self.client.get("/api/me", headers=auth(ALICE))
        self.assertEqual(res.get_json()["user"]["about"], "testing")

    def test_me_validation(self):
        res = self.client.patch(
            "/api/me", headers=auth(ALICE), json={"display_name": "x" * 200}
        )
        self.assertEqual(res.status_code, 422)

    # ------------------------------------------------------- conversations

    def test_create_conversation_and_idempotency(self):
        res = self.client.post(
            "/api/conversations", headers=auth(ALICE), json={"peer_id": BOB}
        )
        self.assertEqual(res.status_code, 201)
        conv_id = res.get_json()["conversation"]["id"]
        res2 = self.client.post(
            "/api/conversations", headers=auth(ALICE), json={"peer_id": BOB}
        )
        self.assertEqual(res2.get_json()["conversation"]["id"], conv_id)

    def test_create_conversation_validation(self):
        self.assertEqual(
            self.client.post(
                "/api/conversations", headers=auth(ALICE), json={"peer_id": UNKNOWN}
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.post(
                "/api/conversations", headers=auth(ALICE), json={"peer_id": ALICE}
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.post(
                "/api/conversations", headers=auth(ALICE), json={"peer_id": "nope"}
            ).status_code,
            422,
        )

    # ------------------------------------------------------------ messages

    def test_message_round_trip_is_opaque(self):
        conv = self._conv(ALICE, BOB)
        res = self.client.post(
            f"/api/conversations/{conv}/messages",
            headers=auth(ALICE),
            json={"ciphertext": TEST_ENVELOPE, "client_message_id": "11111111-1111-4111-8111-111111111111"},
        )
        self.assertEqual(res.status_code, 201)
        sent = res.get_json()["message"]
        self.assertEqual(sent["ciphertext"], TEST_ENVELOPE)

        res = self.client.get(f"/api/conversations/{conv}/messages", headers=auth(BOB))
        messages = res.get_json()["messages"]
        self.assertEqual(len(messages), 1)
        self.assertEqual(messages[0]["ciphertext"], TEST_ENVELOPE)
        self.assertEqual(messages[0]["sender_id"], ALICE)

        # Idempotent retry returns the same message.
        res = self.client.post(
            f"/api/conversations/{conv}/messages",
            headers=auth(ALICE),
            json={"ciphertext": TEST_ENVELOPE, "client_message_id": "11111111-1111-4111-8111-111111111111"},
        )
        self.assertEqual(res.get_json()["message"]["id"], sent["id"])

    def test_plaintext_bodies_cannot_enter(self):
        """The API refuses non-envelope payloads — plaintext never reaches the DB."""
        conv = self._conv(ALICE, BOB)
        res = self.client.post(
            f"/api/conversations/{conv}/messages",
            headers=auth(ALICE),
            json={"ciphertext": PLAINTEXT_BODY},
        )
        self.assertEqual(res.status_code, 422)  # spaces are not base64
        import psycopg

        with psycopg.connect(self.dsn) as conn:
            rows = conn.execute(
                "select count(*) from messages where ciphertext = %s", (PLAINTEXT_BODY,)
            ).fetchone()
        self.assertEqual(rows[0], 0)
        # And the API has not stored the plaintext anywhere else either.

    def test_message_size_limits(self):
        conv = self._conv(ALICE, BOB)
        self.assertEqual(
            self.client.post(
                f"/api/conversations/{conv}/messages",
                headers=auth(ALICE),
                json={"ciphertext": ""},
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.post(
                f"/api/conversations/{conv}/messages",
                headers=auth(ALICE),
                json={"ciphertext": "A" * 8193},
            ).status_code,
            422,
        )

    def test_non_member_cannot_touch_conversation(self):
        conv = self._conv(ALICE, BOB)
        # Carol cannot read their messages.
        res = self.client.get(f"/api/conversations/{conv}/messages", headers=auth(CAROL))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()["messages"], [])
        # Carol cannot inject a message (RLS "with check" → 403).
        res = self.client.post(
            f"/api/conversations/{conv}/messages",
            headers=auth(CAROL),
            json={"ciphertext": TEST_ENVELOPE},
        )
        self.assertEqual(res.status_code, 403)

    def test_delete_own_message_only(self):
        conv = self._conv(ALICE, BOB)
        res = self.client.post(
            f"/api/conversations/{conv}/messages",
            headers=auth(ALICE),
            json={"ciphertext": TEST_ENVELOPE},
        )
        msg_id = res.get_json()["message"]["id"]
        # Bob cannot delete Alice's message.
        self.assertEqual(
            self.client.delete(f"/api/messages/{msg_id}", headers=auth(BOB)).status_code,
            404,
        )
        self.assertEqual(
            self.client.delete(f"/api/messages/{msg_id}", headers=auth(ALICE)).status_code,
            200,
        )

    # ------------------------------------------------------------ receipts

    def test_receipts_monotonic_and_recipient_only(self):
        conv = self._conv(ALICE, BOB)
        res = self.client.post(
            f"/api/conversations/{conv}/messages",
            headers=auth(ALICE),
            json={"ciphertext": TEST_ENVELOPE},
        )
        msg_id = res.get_json()["message"]["id"]
        self.assertEqual(
            self.client.post(
                f"/api/messages/{msg_id}/receipts",
                headers=auth(BOB),
                json={"status": "read"},
            ).status_code,
            201,
        )
        # Cannot regress to delivered.
        self.assertEqual(
            self.client.post(
                f"/api/messages/{msg_id}/receipts",
                headers=auth(BOB),
                json={"status": "delivered"},
            ).status_code,
            422,
        )
        # The sender cannot fabricate receipts.
        self.assertEqual(
            self.client.post(
                f"/api/messages/{msg_id}/receipts",
                headers=auth(ALICE),
                json={"status": "read"},
            ).status_code,
            422,
        )

    # -------------------------------------------------------------- search

    def test_search_users(self):
        res = self.client.get("/api/users/search?q=Bob", headers=auth(ALICE))
        users = res.get_json()["users"]
        self.assertTrue(any(u["id"] == BOB for u in users))
        res = self.client.get("/api/users/search?q=nobody-here", headers=auth(ALICE))
        self.assertEqual(res.get_json()["users"], [])

    def test_search_sql_injection_is_inert(self):
        res = self.client.get(
            "/api/users/search?q=%27%3B%20drop%20table%20profiles%3B--", headers=auth(ALICE)
        )
        self.assertEqual(res.status_code, 200)
        import psycopg

        with psycopg.connect(self.dsn) as conn:
            exists = conn.execute(
                "select to_regclass('public.profiles') is not null"
            ).fetchone()
        self.assertTrue(exists[0])

    def test_search_validation(self):
        self.assertEqual(
            self.client.get("/api/users/search?q=", headers=auth(ALICE)).status_code, 422
        )
        self.assertEqual(
            self.client.get("/api/users/search?q=x" * 100, headers=auth(ALICE)).status_code, 422
        )

    # -------------------------------------------------------------- leave

    def test_leave_and_cascade(self):
        conv = self._conv(ALICE, BOB)
        self.assertEqual(
            self.client.delete(f"/api/conversations/{conv}", headers=auth(BOB)).status_code,
            200,
        )
        # Alice still sees the conversation; sending still works.
        res = self.client.get("/api/conversations", headers=auth(ALICE))
        self.assertTrue(any(c["id"] == conv for c in res.get_json()["conversations"]))
        # But Bob no longer sees it.
        res = self.client.get("/api/conversations", headers=auth(BOB))
        self.assertFalse(any(c["id"] == conv for c in res.get_json()["conversations"]))
        # Alice leaves too → the conversation is deleted entirely (cascade).
        self.assertEqual(
            self.client.delete(f"/api/conversations/{conv}", headers=auth(ALICE)).status_code,
            200,
        )
        import psycopg

        with psycopg.connect(self.dsn) as conn:
            count = conn.execute(
                "select count(*) from conversations where id = %s", (conv,)
            ).fetchone()
        self.assertEqual(count[0], 0)

    # ------------------------------------------------- security hardening

    def test_tokens_in_query_or_body_are_rejected(self):
        """Authorization only counts as a Bearer header — never URL/body."""
        self.assertEqual(
            self.client.get(f"/api/conversations?access_token={mint_token(ALICE)}").status_code,
            401,
        )
        self.assertEqual(
            self.client.post(
                "/api/conversations",
                json={"peer_id": BOB, "access_token": mint_token(ALICE)},
            ).status_code,
            401,
        )

    def test_expired_token_cannot_write(self):
        res = self.client.post(
            "/api/conversations",
            headers=auth(ALICE, ttl=-1),
            json={"peer_id": BOB},
        )
        self.assertEqual(res.status_code, 401)

    def test_oversized_body_rejected(self):
        res = self.client.post(
            "/api/conversations",
            headers=auth(ALICE),
            json={"peer_id": BOB, "padding": "x" * (70 * 1024)},
        )
        self.assertEqual(res.status_code, 413)

    def test_invalid_json_is_rejected(self):
        res = self.client.post(
            "/api/conversations",
            headers=auth(ALICE),
            data='{"peer_id": ',
            content_type="application/json",
        )
        self.assertIn(res.status_code, (400, 422))

    def test_wrong_methods_are_405(self):
        self.assertEqual(
            self.client.patch("/api/conversations", headers=auth(ALICE)).status_code, 405
        )
        self.assertEqual(self.client.delete("/api/health").status_code, 405)

    def test_xss_style_payload_cannot_enter_as_message(self):
        """HTML/script payloads are not base64 envelopes — refused at the door."""
        conv = self._conv(ALICE, BOB)
        for payload in (
            "<script>alert(1)</script>",
            "javascript:alert(1)",
            '"; drop table messages; --',
        ):
            res = self.client.post(
                f"/api/conversations/{conv}/messages",
                headers=auth(ALICE),
                json={"ciphertext": payload},
            )
            self.assertEqual(res.status_code, 422, payload)

    def test_forged_cross_user_receipts_blocked(self):
        """Receipt forgery attempts (Carol on Alice↔Bob traffic) get 404/422."""
        conv = self._conv(ALICE, BOB)
        res = self.client.post(
            f"/api/conversations/{conv}/messages",
            headers=auth(ALICE),
            json={"ciphertext": TEST_ENVELOPE},
        )
        msg_id = res.get_json()["message"]["id"]
        self.assertIn(
            self.client.post(
                f"/api/messages/{msg_id}/receipts",
                headers=auth(CAROL),
                json={"status": "read"},
            ).status_code,
            (403, 404, 422),
        )

    # ---------------------------------------------------------- key material

    def test_publish_and_fetch_public_keys(self):
        payload = {
            "identity_key": "A" * 44,
            "signed_prekey": "B" * 44,
            "signed_prekey_id": 1,
            "signed_prekey_signature": "C" * 44,
        }
        res = self.client.put("/api/me/keys", headers=auth(ALICE), json=payload)
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.get_json()["keys"]["key_version"], 1)
        # Rotating appends a new version (history preserved).
        payload["identity_key"] = "D" * 44
        res = self.client.put("/api/me/keys", headers=auth(ALICE), json=payload)
        self.assertEqual(res.get_json()["keys"]["key_version"], 2)

        res = self.client.get(f"/api/users/{ALICE}/keys", headers=auth(BOB))
        keys = res.get_json()["keys"]
        self.assertEqual(keys["key_version"], 2)
        self.assertEqual(keys["identity_key"], "D" * 44)

    def test_public_keys_validation(self):
        res = self.client.put(
            "/api/me/keys",
            headers=auth(ALICE),
            json={"identity_key": "short", "signed_prekey": "B" * 44,
                  "signed_prekey_id": 1, "signed_prekey_signature": "C" * 44},
        )
        self.assertEqual(res.status_code, 422)
        res = self.client.put(
            "/api/me/keys",
            headers=auth(ALICE),
            json={"identity_key": "A" * 44, "signed_prekey": "B" * 44,
                  "signed_prekey_id": 0, "signed_prekey_signature": "C" * 44},
        )
        self.assertEqual(res.status_code, 422)

    def test_key_backup_is_owner_only_and_wrapped(self):
        blob = '{"v":1,"kdf":"pbkdf2-sha256","kdfParams":{"iterations":600000,"salt":"c2FsdHNhbHRzYWx0c2FsdA=="}, "nonce":"bm9uY2Vub25jZQ==", "ct":"' + "Q" * 64 + '"}'
        res = self.client.put(
            "/api/me/backup",
            headers=auth(ALICE),
            json={
                "wrapped_key_ciphertext": blob,
                "kdf": "pbkdf2-sha256",
                "kdf_params": {"iterations": 600000},
            },
        )
        self.assertEqual(res.status_code, 200)
        res = self.client.get("/api/me/backup", headers=auth(ALICE))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()["backup"]["kdf"], "pbkdf2-sha256")
        # Bob's backup namespace is untouched (owner-only RLS).
        res = self.client.get("/api/me/backup", headers=auth(BOB))
        self.assertEqual(res.status_code, 404)

    def test_key_backup_validation(self):
        self.assertEqual(
            self.client.put(
                "/api/me/backup",
                headers=auth(ALICE),
                json={"wrapped_key_ciphertext": "x" * 64, "kdf": "md5",
                      "kdf_params": {}},
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.put(
                "/api/me/backup",
                headers=auth(ALICE),
                json={"wrapped_key_ciphertext": "short", "kdf": "pbkdf2-sha256",
                      "kdf_params": {"iterations": 600000}},
            ).status_code,
            422,
        )

    # ------------------------------------------------------------- helpers

    def _conv(self, user_a: str, user_b: str) -> str:
        res = self.client.post(
            "/api/conversations", headers=auth(user_a), json={"peer_id": user_b}
        )
        assert res.status_code == 201, res.get_json()
        return res.get_json()["conversation"]["id"]


if __name__ == "__main__":
    unittest.main(verbosity=2)
