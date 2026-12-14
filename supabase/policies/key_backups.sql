-- RLS policies for public.key_backups (review mirror).
-- CANONICAL SOURCE: migrations/20261214000002_rls_policies.sql —
-- edit there and regenerate these files. See policies/README.md.

alter table public.key_backups enable row level security;

create policy "key_backups_owner_only_select"
  on public.key_backups for select
  to authenticated
  using (user_id = auth.uid());

create policy "key_backups_owner_only_insert"
  on public.key_backups for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "key_backups_owner_only_update"
  on public.key_backups for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "key_backups_owner_only_delete"
  on public.key_backups for delete
  to authenticated
  using (user_id = auth.uid());
