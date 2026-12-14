# Supabase — schema & row-level security (Phase 3)

This directory is the complete database layer for Cipher: schema, triggers,
RPC functions, and **Row Level Security** policies. Everything here has been
executed and asserted against real PostgreSQL 16 by the test suite in
[`tests/`](tests/) (50 assertions — see [tests/README.md](tests/README.md)).

> **What is NOT here:** plaintext. `messages.ciphertext` is the only place a
> message body exists in this database, and it holds a client-side encrypted
> envelope. Private keys are never stored; `key_backups` holds only
> passphrase-wrapped ciphertext plus non-sensitive KDF parameters.

## File layout

```
supabase/
├── schema.sql          # canonical one-shot script (migrations concatenated)
├── migrations/
│   ├── 20261214000001_initial_schema.sql   # tables, indexes, triggers, RPCs
│   └── 20261214000002_rls_policies.sql     # enable RLS + all policies + grants
├── policies/           # per-table policy files (review mirrors of migration 0002)
└── tests/
    ├── auth_shim.sql   # LOCAL stand-in for Supabase Auth — never on Supabase
    ├── rls_test.sql    # executable RLS test suite (50 assertions)
    ├── run_tests.py    # runner: disposable local Postgres (pgserver) or DATABASE_URL
    └── README.md
```

## Tables

| Table                  | Purpose                                                                        |
| ---------------------- | ------------------------------------------------------------------------------ |
| `profiles`             | Public display data (UUID PK → `auth.users.id`), auto-created on signup.        |
| `user_public_keys`     | **Public** key material only (identity key, signed prekey). Append-only history; highest `key_version` is current → key-change detection. |
| `key_backups`          | User-consented, passphrase-wrapped ciphertext of private keys. Owner-only.      |
| `conversations`        | 1:1 conversation metadata (`last_message_at` maintained by trigger).            |
| `conversation_members` | Membership + per-user `unread_count`. Delete your row = leave ("delete for me"). |
| `messages`             | **Ciphertext envelopes only** + metadata (sender, `sent_at`, idempotent `client_message_id`). |
| `message_receipts`     | `delivered`/`read` per (message, recipient); status can never regress.          |

`user_sessions` is deliberately **not** a table: Supabase Auth owns sessions.
Revisit only if Phase 6 adds multi-device key sessions.

## Security model (the parts that matter)

1. **Identity = `auth.uid()`** — taken from the Supabase Auth JWT. Policies
   never trust a client-supplied user id except to compare it with `auth.uid()`.
2. **RLS on every table**, default-deny. `anon` has **no grants and no
   policies** — the anon key alone sees nothing.
3. **Membership scoping** — conversations, members, messages and receipts are
   visible only through `conversation_members`. Policy subqueries go through
   the SECURITY DEFINER helpers `is_conversation_member()` /
   `is_message_sender()` so policies never recurse into their own table.
4. **No sender spoofing** — `messages` INSERT policy requires
   `sender_id = auth.uid()` AND membership. Messages are immutable (no UPDATE
   policy); only the sender can DELETE their own message.
5. **Conversations are created only via the `create_direct_conversation()`
   RPC** (SECURITY DEFINER, input-validated, idempotent) — clients cannot
   forge conversation or membership rows.
6. **`key_backups` is owner-only** for all four operations. Backups are
   uploaded only with explicit user consent (enforced in the app flow of
   Phase 6); the database enforces that nobody but the owner can ever read one.
7. **`service_role` bypasses RLS** — the Flask API must use the anon key +
   user JWTs for anything user-scoped. Service role is for admin jobs only.

## Semantics: deleting conversations & messages

- *Delete message* → sender deletes the row (receipts cascade).
- *Delete conversation* → each member deletes their own
  `conversation_members` row ("delete for me"); when the last member leaves,
  a trigger deletes the conversation and all its messages cascade. From the
  UI's point of view the conversation is gone.

## Applying this to a Supabase project

**Option A — SQL editor (simplest):**
1. Create a Supabase project (Phase 9 provisions the real one).
2. Open **SQL Editor**, paste [`schema.sql`](schema.sql), run it.

**Option B — Supabase CLI:**
```bash
supabase link --project-ref <your-project-ref>
supabase db push          # applies migrations/ in order
```

Realtime is wired automatically: when the `supabase_realtime` publication
exists, `messages`, `message_receipts` and `conversation_members` are added to
it. Supabase Realtime respects RLS, so subscribers only receive events for
rows they could SELECT anyway.

## Running the tests

```bash
pip install pgserver psycopg[binary]   # test-only dependencies
python supabase/tests/run_tests.py     # disposable local PostgreSQL
# or against any Postgres/Supabase database (NOT production):
python supabase/tests/run_tests.py "$DATABASE_URL"
```

The suite applies `tests/auth_shim.sql` (a minimal local stand-in for
Supabase Auth — **never apply it to a Supabase project**), then `schema.sql`,
then asserts profile scoping, key visibility, RPC validation, membership
isolation, sender spoofing protection, receipt ordering, leave/cleanup,
owner-only key backups, and anon denial.

## Principles (unchanged from the Phase-3 plan)

1. **Ciphertext only in `messages`** — an encrypted envelope (nonce +
   ciphertext + auth tag). No plaintext body column exists.
2. **Never store private keys in ordinary columns** — backups are ciphertext
   wrapped client-side with a user-supplied passphrase (Argon2id/PBKDF2 +
   AES-256-GCM), only with explicit consent.
3. **Strict RLS on every table** — `auth.uid()` is the only trusted identity.
4. **UUID primary keys**, FK constraints, timestamps, indexes on every FK and
   lookup column.
5. **Realtime scoped by RLS.**
6. **No public access.**
