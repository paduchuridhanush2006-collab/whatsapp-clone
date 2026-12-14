-- RLS policies for public.message_receipts (review mirror).
-- CANONICAL SOURCE: migrations/20261214000002_rls_policies.sql —
-- edit there and regenerate these files. See policies/README.md.

alter table public.message_receipts enable row level security;

create policy "receipts_select_own_or_sender"
  on public.message_receipts for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_message_sender(message_id, auth.uid())
  );

create policy "receipts_upsert_own"
  on public.message_receipts for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.is_conversation_member(
      (select conversation_id from public.messages where id = message_id),
      auth.uid()
    )
  );

create policy "receipts_update_own"
  on public.message_receipts for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "receipts_delete_own"
  on public.message_receipts for delete
  to authenticated
  using (user_id = auth.uid());
