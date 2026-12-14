-- ============================================================================
-- Cipher — canonical schema (Phase 3), one-shot script.
--
-- This file is the concatenation of supabase/migrations/ (in order) and is
-- what you paste into the Supabase SQL editor (or run with psql) to set up a
-- project from scratch. Edit the migrations, then regenerate this file with:
--     python tests/run_tests.py
-- which applies this file and the RLS test suite against a local PostgreSQL.
-- ============================================================================

-- ============================================================================
-- Cipher — initial database schema (Phase 3)
-- Migration 0001: extensions, helper functions, tables, indexes, triggers.
--
-- Target: Supabase PostgreSQL (auth.users and auth.uid() provided by
-- Supabase Auth). For local testing without Supabase, apply
-- supabase/tests/auth_shim.sql first (see supabase/tests/README.md).
--
-- Design rules enforced here:
--   * UUID primary keys, FK constraints with ON DELETE CASCADE,
--     created_at/updated_at on every table, indexes on every FK.
--   * `messages` stores ciphertext envelopes ONLY — no plaintext column
--     exists anywhere in the schema.
--   * Private keys are never stored: `key_backups` holds only
--     passphrase-wrapped ciphertext and non-sensitive KDF parameters.
-- ============================================================================

-- gen_random_uuid() is built into PostgreSQL 13+. pgcrypto is only a fallback
-- for ancient servers; tolerate builds that do not ship it (e.g. minimal
-- local test installs) — Supabase has it available.
do $$
begin
  create extension if not exists "pgcrypto";
exception
  when others then null;
end;
$$;

-- ----------------------------------------------------------------------------
-- Identity helpers (Supabase provides auth.uid(); shimmed for local tests).
-- Defined AFTER the tables because SQL function bodies are validated at
-- creation time.
-- ----------------------------------------------------------------------------

-- is_conversation_member / is_message_sender are SECURITY DEFINER helpers so
-- that RLS policy subqueries never recurse into the policies of the table
-- being filtered (a classic Postgres RLS foot-gun). They return booleans only
-- and leak nothing to callers who cannot already see the rows.
-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

-- Public display data. Created automatically for every auth.users row by the
-- handle_new_user trigger below.
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text unique check (username is null or username ~ '^[a-z0-9_]{3,32}$'),
  display_name text not null default '' check (char_length(display_name) <= 60),
  about        text not null default '' check (char_length(about) <= 160),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.profiles is
  'Public profile data. Private keys never appear in this table or anywhere else in the database.';

-- Public key material for end-to-end encryption (Phase 6). Append-only history:
-- the row with the highest key_version per user is the current key set, and the
-- history lets clients detect and warn about key changes.
create table public.user_public_keys (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles (id) on delete cascade,
  key_version           integer not null default 1 check (key_version >= 1),
  identity_key          text not null check (char_length(identity_key) between 40 and 512),
  signed_prekey         text not null check (char_length(signed_prekey) between 40 and 512),
  signed_prekey_id      integer not null check (signed_prekey_id >= 1),
  signed_prekey_signature text not null check (char_length(signed_prekey_signature) between 40 and 512),
  created_at            timestamptz not null default now(),
  unique (user_id, key_version)
);

comment on table public.user_public_keys is
  'PUBLIC key material only (identity key, signed prekey). Append-only history; highest key_version is current.';

-- User-consented secure key backup: the private-key bundle is wrapped on the
-- client with a passphrase-derived key (Argon2id/PBKDF2 + AES-256-GCM) before
-- it reaches the database. Only non-sensitive KDF parameters are stored next
-- to it. Strictly owner-only access (see policies).
create table public.key_backups (
  user_id               uuid primary key references public.profiles (id) on delete cascade,
  wrapped_key_ciphertext text not null check (char_length(wrapped_key_ciphertext) between 32 and 4096),
  kdf                   text not null check (kdf in ('argon2id', 'pbkdf2-sha256')),
  kdf_params            jsonb not null check (jsonb_typeof(kdf_params) = 'object'),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

comment on table public.key_backups is
  'Passphrase-wrapped ciphertext of private keys, uploaded only with explicit user consent. Never plaintext keys.';

-- One-to-one conversation metadata. Rows are created via
-- public.create_direct_conversation() which also adds both members atomically.
create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null default 'direct' check (kind in ('direct')),
  created_by      uuid not null references public.profiles (id) on delete cascade,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  last_message_at timestamptz
);

create index conversations_last_message_at_idx on public.conversations (last_message_at desc nulls last);
create index conversations_created_by_idx on public.conversations (created_by);

-- Membership (user <-> conversation). Also carries per-user unread counters.
create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  role            text not null default 'member' check (role in ('member', 'admin')),
  unread_count    integer not null default 0 check (unread_count >= 0),
  joined_at       timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index conversation_members_user_id_idx on public.conversation_members (user_id);

-- Encrypted messages. `ciphertext` is a base64 envelope produced on the client
-- (Phase 6: AES-256-GCM — nonce + ciphertext + auth tag). There is deliberately
-- no plaintext body column.
create table public.messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.conversations (id) on delete cascade,
  sender_id        uuid not null references public.profiles (id) on delete cascade,
  ciphertext       text not null check (char_length(ciphertext) between 1 and 8192),
  client_message_id uuid,
  sent_at          timestamptz not null default now()
);

create index messages_conversation_sent_idx on public.messages (conversation_id, sent_at desc);
create index messages_sender_idx on public.messages (sender_id);
-- Idempotent sends: the same client_message_id cannot be stored twice for a
-- sender in one conversation.
create unique index messages_client_message_id_unique
  on public.messages (conversation_id, sender_id, client_message_id)
  where client_message_id is not null;

comment on table public.messages is
  'Ciphertext envelopes only. The server (and this database) never sees plaintext message bodies.';

-- Delivery/read receipts: one row per (message, recipient).
create table public.message_receipts (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  status     text not null check (status in ('delivered', 'read')),
  updated_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index message_receipts_user_status_idx on public.message_receipts (user_id, status);

-- ----------------------------------------------------------------------------
-- Identity helper functions (see header note: defined after the tables).
-- ----------------------------------------------------------------------------

create or replace function public.is_conversation_member(conv uuid, usr uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = conv and user_id = usr
  );
$$;

create or replace function public.is_message_sender(msg uuid, usr uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.messages
    where id = msg and sender_id = usr
  );
$$;

revoke execute on function public.is_conversation_member(uuid, uuid) from public;
revoke execute on function public.is_message_sender(uuid, uuid) from public;
grant execute on function public.is_conversation_member(uuid, uuid) to anon, authenticated, service_role;
grant execute on function public.is_message_sender(uuid, uuid) to anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Triggers
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

create trigger key_backups_set_updated_at
  before update on public.key_backups
  for each row execute function public.set_updated_at();

-- Every Supabase Auth signup gets a profile row automatically.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- New message: bump conversation.last_message_at and the unread counters of
-- every member except the sender.
create or replace function public.handle_new_message()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  update public.conversations
    set last_message_at = new.sent_at,
        updated_at = now()
    where id = new.conversation_id;

  update public.conversation_members
    set unread_count = unread_count + 1
    where conversation_id = new.conversation_id
      and user_id <> new.sender_id;

  return new;
end;
$$;

create trigger on_message_created
  after insert on public.messages
  for each row execute function public.handle_new_message();

-- Receipts must never regress: once a message is 'read' it cannot go back to
-- 'delivered'. (Runs SECURITY DEFINER so it can see the existing row without
-- being subject to the caller's RLS filters.)
create or replace function public.check_receipt_status()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare current_status text;
begin
  select status into current_status
    from public.message_receipts
    where message_id = new.message_id and user_id = new.user_id;

  if current_status = 'read' and new.status = 'delivered' then
    raise exception 'receipt status cannot regress from read to delivered';
  end if;

  new.updated_at = now();
  return new;
end;
$$;

create trigger receipts_check_status
  before insert or update on public.message_receipts
  for each row execute function public.check_receipt_status();

-- Leaving a conversation (deleting your membership row) removes the whole
-- conversation once the last member leaves — messages and receipts cascade.
create or replace function public.cleanup_empty_conversation()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  delete from public.conversations
    where id = old.conversation_id
      and not exists (
        select 1 from public.conversation_members
        where conversation_id = old.conversation_id
      );
  return old;
end;
$$;

create trigger on_member_removed
  after delete on public.conversation_members
  for each row execute function public.cleanup_empty_conversation();

-- ----------------------------------------------------------------------------
-- RPC: create a 1:1 conversation atomically (both members added together).
-- SECURITY DEFINER because inserting the two membership rows must not depend
-- on per-row INSERT policies; the function still validates every input and
-- only ever acts for auth.uid().
-- ----------------------------------------------------------------------------

create or replace function public.create_direct_conversation(other_user uuid)
returns uuid
language plpgsql volatile security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  conv uuid;
begin
  if me is null then
    raise exception 'not authenticated';
  end if;
  if other_user is null or other_user = me then
    raise exception 'invalid participant';
  end if;
  if not exists (select 1 from public.profiles where id = other_user) then
    raise exception 'unknown user';
  end if;

  -- Reuse the existing direct conversation between the pair, if any.
  select c.id into conv
    from public.conversations c
    join public.conversation_members m1 on m1.conversation_id = c.id and m1.user_id = me
    join public.conversation_members m2 on m2.conversation_id = c.id and m2.user_id = other_user
    where c.kind = 'direct'
      and not exists (
        select 1 from public.conversation_members m3
        where m3.conversation_id = c.id
          and m3.user_id not in (me, other_user)
      )
    limit 1;

  if conv is not null then
    return conv;
  end if;

  insert into public.conversations (kind, created_by)
  values ('direct', me)
  returning id into conv;

  insert into public.conversation_members (conversation_id, user_id)
  values (conv, me), (conv, other_user);

  return conv;
end;
$$;

revoke execute on function public.create_direct_conversation(uuid) from public;
revoke execute on function public.create_direct_conversation(uuid) from anon;
grant execute on function public.create_direct_conversation(uuid) to authenticated, service_role;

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
