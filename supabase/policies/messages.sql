-- RLS policies for public.messages (review mirror).
-- CANONICAL SOURCE: migrations/20261214000002_rls_policies.sql —
-- edit there and regenerate these files. See policies/README.md.

alter table public.messages enable row level security;

create policy "messages_select_members"
  on public.messages for select
  to authenticated
  using (public.is_conversation_member(conversation_id, auth.uid()));

create policy "messages_insert_member_as_sender"
  on public.messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_conversation_member(conversation_id, auth.uid())
  );

create policy "messages_delete_own"
  on public.messages for delete
  to authenticated
  using (sender_id = auth.uid());
