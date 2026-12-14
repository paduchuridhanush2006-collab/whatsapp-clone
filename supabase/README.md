# Supabase (Phase 3)

This directory holds the database schema and Row Level Security policies for
the Supabase PostgreSQL project. Nothing here is applied yet — **Phase 3**
creates the real `schema.sql` and `migrations/`. This document records the
planned design so the schema is agreed before it is written.

## Planned tables

| Table                 | Purpose                                                              |
| --------------------- | -------------------------------------------------------------------- |
| `profiles`            | Public display data per user (UUID PK → `auth.users.id`).             |
| `user_public_keys`    | Public identity + signed prekeys per user. **Public keys only.**      |
| `key_backups`         | User-consented, passphrase-wrapped ciphertext of private keys.       |
| `conversations`       | One-to-one conversation metadata.                                    |
| `conversation_members`| Membership (user ↔ conversation) with role + last-read pointer.      |
| `messages`            | **Encrypted payloads only** + minimal metadata (sender, timestamps).  |
| `message_receipts`    | Delivery/read state per message per recipient.                       |

## Principles

1. **Ciphertext only in `messages`** — columns hold an encrypted envelope
   (nonce + ciphertext + auth tag). No plaintext body column exists.
2. **Never store private keys in ordinary columns** — private keys stay on
   client devices; backups are ciphertext wrapped with a user-supplied
   passphrase (Argon2id/PBKDF2 + AES-256-GCM), stored only with explicit
   user consent.
3. **Strict RLS on every table** — policies scope rows to conversations the
   authenticated user belongs to. `auth.uid()` is the only identity the
   database trusts (JWT from Supabase Auth).
4. **UUID primary keys**, FK constraints, `created_at`/`updated_at`, and
   indexes on every FK + lookup column.
5. **Realtime** on `messages` and `message_receipts` is scoped by RLS — a
   client only receives events for conversations it belongs to.
6. **No public access** — no anonymous role policies; the anon key alone
   grants nothing without a signed-in user.

## File layout (filled in Phase 3)

```
supabase/
├── schema.sql         # canonical schema (tables, indexes, triggers)
├── migrations/        # timestamped migrations applied to the project
└── policies/          # RLS policy SQL, one file per concern
```
