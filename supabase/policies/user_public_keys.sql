-- RLS policies for public.user_public_keys (review mirror).
-- CANONICAL SOURCE: migrations/20261214000002_rls_policies.sql —
-- edit there and regenerate these files. See policies/README.md.

alter table public.user_public_keys enable row level security;

create policy "public_keys_select_authenticated"
  on public.user_public_keys for select
  to authenticated
  using (true);

create policy "public_keys_insert_own"
  on public.user_public_keys for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "public_keys_update_own"
  on public.user_public_keys for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "public_keys_delete_own"
  on public.user_public_keys for delete
  to authenticated
  using (user_id = auth.uid());
