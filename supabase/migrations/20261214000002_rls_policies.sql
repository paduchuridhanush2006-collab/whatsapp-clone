-- ============================================================================
-- Cipher — Row Level Security policies (Phase 3)
-- Migration 0002: enable RLS on every table and scope each row to its owner or
-- to the conversations the authenticated user belongs to.
--
-- Identity: auth.uid() (from the Supabase Auth JWT) is the ONLY identity the
-- database trusts. Nothing in these policies reads client-supplied user ids
-- except to compare them against auth.uid().
--
-- Policy subqueries use the SECURITY DEFINER helpers (is_conversation_member,
-- is_message_sender) so policies never recurse into their own table's
-- policies. Keep it that way.
--
-- Role matrix:
--   authenticated : own profile, public keys of everyone, own key backup,
--                   conversations/members/messages/receipts scoped by
--                   membership.
--   anon          : nothing. Every table denies by default (no policies).
--   service_role  : bypasses RLS (BYPASSRLS) — the Flask API must NOT use it
--                   for user-scoped reads/writes; it is for admin jobs only.
-- ============================================================================

alter table public.profiles             enable row level security;
alter table public.user_public_keys     enable row level security;
alter table public.key_backups          enable row level security;
alter table public.conversations        enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages             enable row level security;
alter table public.message_receipts     enable row level security;

-- ----------------------------------------------------------------------------
-- profiles: readable by any signed-in user (names/avatars of contacts),
-- writable only by the owner.
-- ----------------------------------------------------------------------------

create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "profiles_delete_own"
  on public.profiles for delete
  to authenticated
  using (id = auth.uid());

-- ----------------------------------------------------------------------------
-- user_public_keys: PUBLIC keys are world-readable to signed-in users (they
-- are needed for key exchange); only the owner can add to their own history.
-- ----------------------------------------------------------------------------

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

-- ----------------------------------------------------------------------------
-- key_backups: strictly owner-only. No policy grants access to anybody else,
-- and no policy grants anything to anon — not even the owner's own row is
-- visible without a signed-in session.
-- ----------------------------------------------------------------------------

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

-- ----------------------------------------------------------------------------
-- conversations: visible to members only. Rows are created by the
-- create_direct_conversation() RPC (SECURITY DEFINER); there is deliberately
-- no INSERT/UPDATE/DELETE policy, so clients cannot forge or mutate
-- conversations directly. Conversations end when the last member leaves
-- (trigger on conversation_members).
-- ----------------------------------------------------------------------------

create policy "conversations_select_members"
  on public.conversations for select
  to authenticated
  using (public.is_conversation_member(id, auth.uid()));

-- ----------------------------------------------------------------------------
-- conversation_members: members see everyone in their own conversations
-- (needed for read receipts and presence); each user manages only their own
-- membership row (unread counters, leaving). No INSERT policy: membership is
-- created by the RPC only.
-- ----------------------------------------------------------------------------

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

-- ----------------------------------------------------------------------------
-- messages: members read their conversations' messages; only the sender may
-- write (WITH CHECK blocks sender spoofing) and only the sender may delete
-- their own message. No UPDATE policy — messages are immutable.
-- ----------------------------------------------------------------------------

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

-- ----------------------------------------------------------------------------
-- message_receipts: you manage your own receipts; the sender of the message
-- can read the receipts about their message. Nobody else sees either side.
-- ----------------------------------------------------------------------------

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

-- ----------------------------------------------------------------------------
-- Grants. RLS is the real gate, but least privilege helps too: anon gets
-- nothing on any table (explicit revokes because Supabase's default
-- privileges grant to anon at creation time).
-- ----------------------------------------------------------------------------

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on public.profiles             to authenticated;
grant select, insert, update, delete on public.user_public_keys     to authenticated;
grant select, insert, update, delete on public.key_backups          to authenticated;
grant select                         on public.conversations        to authenticated;
grant select, update, delete         on public.conversation_members to authenticated;
grant select, insert, delete         on public.messages             to authenticated;
grant select, insert, update, delete on public.message_receipts     to authenticated;

grant select, insert, update, delete on all tables in schema public to service_role;

revoke all on public.profiles             from anon;
revoke all on public.user_public_keys     from anon;
revoke all on public.key_backups          from anon;
revoke all on public.conversations        from anon;
revoke all on public.conversation_members from anon;
revoke all on public.messages             from anon;
revoke all on public.message_receipts     from anon;

-- ----------------------------------------------------------------------------
-- Realtime: publish the tables clients subscribe to. Realtime on Supabase
-- respects RLS, so subscribers only receive rows they could SELECT anyway.
-- Guarded so the script also runs on stock PostgreSQL.
-- ----------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
    alter publication supabase_realtime add table public.message_receipts;
    alter publication supabase_realtime add table public.conversation_members;
  end if;
exception
  when duplicate_object then null;  -- table already in the publication
end;
$$;
