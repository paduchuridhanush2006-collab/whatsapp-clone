# Schema & RLS test suite

Executable tests for everything in `supabase/schema.sql`. They run against a
**real PostgreSQL 16** — assertions execute as the `authenticated` (or `anon`)
role with the identity taken from `request.jwt.claims`, exactly how Supabase
Auth sessions present themselves.

## Run

```bash
# option A — disposable local PostgreSQL (no setup needed):
pip install pgserver psycopg[binary]
python supabase/tests/run_tests.py

# option B — any local/CI PostgreSQL or Supabase database (NOT production):
python supabase/tests/run_tests.py "$DATABASE_URL"
```

Expected output ends with:

```
[run_tests] ALL TESTS PASSED ✅
```

and one `PASS:` line per assertion (50 of them).

## What is covered

| Scenario | Asserts |
| -------- | ------- |
| setup    | `handle_new_user` creates profiles from `auth.users` signup metadata. |
| S1 profiles | Own-profile read/write; other profiles readable but not writable; no profile forgery. |
| S2 user_public_keys | Public keys readable across users; history writable only by its owner. |
| S3 RPC | `create_direct_conversation` atomic (2 members), idempotent, rejects self/unknown users; conversations invisible to non-members. |
| S4 messages | Membership-scoped reads; no cross-conversation leaks; no sender spoofing; immutable messages; unread counters + `last_message_at` triggers. |
| S5 receipts | delivered→read allowed, read→delivered rejected (trigger); sender sees receipts on their message; third parties see nothing; no forged receipts. |
| S6 deletion | Sender-only message delete; receipts cascade. |
| S7 leaving | Conversation survives one member leaving; auto-deleted (with messages) when empty. |
| S8 key_backups | Owner-only read/write — nobody else can read or plant a backup. |
| S9 forgery & anon | No direct conversation/membership inserts; anon role denied on every table. |

## Files

- `auth_shim.sql` — **local testing only.** Recreates the minimal Supabase
  Auth surface (`auth.users`, `auth.uid()`, the `anon`/`authenticated`/
  `service_role` roles) on stock PostgreSQL. Never apply it to a Supabase
  project — the real thing is already there.
- `rls_test.sql` — the suite. Helpers: `tests.assert`, `tests.expect_error`
  (statement must fail with a given SQLSTATE, e.g. 42501 = RLS denial),
  `tests.expect_noop` (statement must affect 0 rows).
- `run_tests.py` — applies `auth_shim.sql` → `../schema.sql` → `rls_test.sql`.

## Common errors

| Symptom | Cause / fix |
| ------- | ----------- |
| `extension "pgcrypto" is not available` | Older copy of the schema. `gen_random_uuid()` is core in PostgreSQL 13+; current schema tolerates a missing pgcrypto. |
| `relation "public.conversation_members" does not exist` while applying schema | Helper functions must be created *after* the tables (SQL function bodies are validated at creation). Keep the migration order. |
| `ASSERT FAILED: …` | The named policy no longer behaves as specified — read the policy in `migrations/20261214000002_rls_policies.sql`. |
| `permission denied for schema tests` | Run via `run_tests.py`, which applies everything in order in one session. |
