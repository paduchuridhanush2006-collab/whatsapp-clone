# RLS policy review mirrors

Each `*.sql` file here holds the `alter table … enable row level security` and
`create policy …` statements for one table, split out of
[`../migrations/20261214000002_rls_policies.sql`](../migrations/20261214000002_rls_policies.sql)
for easy code review.

**The migration file is the canonical source** — it is what runs. If you edit
a policy, edit it in the migration (and `../schema.sql`, which is the
concatenation), then regenerate these mirrors.

| File                    | Policies | What it enforces                                              |
| ----------------------- | -------- | ------------------------------------------------------------- |
| `profiles.sql`          | 4        | Readable to signed-in users; write/delete own row only.        |
| `user_public_keys.sql`  | 4        | Public keys readable to signed-in users; history is own-only.  |
| `key_backups.sql`       | 4        | Owner-only, all operations. Nobody else can ever read a backup.|
| `conversations.sql`     | 1        | Members-only visibility. No INSERT/UPDATE/DELETE (RPC + trigger own the lifecycle). |
| `conversation_members.sql` | 3     | Members see their conversation's roster; each user updates/deletes only their own row. |
| `messages.sql`          | 3        | Members read; sender-only insert (no spoofing) and delete; immutable. |
| `message_receipts.sql`  | 4        | Own rows + sender-of-message visibility; own-row writes only.  |
