-- RLS policies for public.conversations (review mirror).
-- CANONICAL SOURCE: migrations/20261214000002_rls_policies.sql —
-- edit there and regenerate these files. See policies/README.md.

alter table public.conversations enable row level security;

create policy "conversations_select_members"
  on public.conversations for select
  to authenticated
  using (public.is_conversation_member(id, auth.uid()));
