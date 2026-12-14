-- RLS policies for public.conversation_members (review mirror).
-- CANONICAL SOURCE: migrations/20261214000002_rls_policies.sql —
-- edit there and regenerate these files. See policies/README.md.

alter table public.conversation_members enable row level security;

create policy "members_select_in_own_conversations"
  on public.conversation_members for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_conversation_member(conversation_id, auth.uid())
  );

create policy "members_update_own_row"
  on public.conversation_members for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "members_delete_own_row"
  on public.conversation_members for delete
  to authenticated
  using (user_id = auth.uid());
