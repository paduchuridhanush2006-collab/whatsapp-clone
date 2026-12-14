-- ============================================================================
-- Cipher — RLS & schema test suite (Phase 3)
--
-- Run with:  python supabase/tests/run_tests.py [DATABASE_URL]
-- (applies tests/auth_shim.sql + schema.sql first; see tests/README.md)
--
-- Every scenario asserts real behaviour under the `authenticated` (or `anon`)
-- role with the identity taken from request.jwt.claims — exactly how Supabase
-- Auth sessions present themselves. A failed assertion raises and aborts the
-- run; success prints one "PASS:" notice per assertion.
--
-- Session settings named tests.* carry ids between statements (conv1, m1 …).
-- ============================================================================

create schema if not exists tests;

create or replace function tests.assert(cond boolean, label text)
returns void language plpgsql as $$
begin
  if cond is distinct from true then
    raise exception 'ASSERT FAILED: %', label;
  end if;
  raise notice 'PASS: %', label;
end;
$$;

-- Executes `stmt` and requires it to fail with the given SQLSTATE
-- (42501 = RLS denial / insufficient privilege, P0001 = explicit raise).
create or replace function tests.expect_error(stmt text, label text, sqlstate text default '42501')
returns void language plpgsql as $$
declare
  got text;
begin
  execute stmt;
  raise exception 'ASSERT FAILED (expected error %): %', sqlstate, label
    using errcode = 'Z9999';
exception
  when others then
    get stacked diagnostics got = returned_sqlstate;
    if got = 'Z9999' then
      raise;  -- the statement unexpectedly succeeded: propagate our failure
    end if;
    if got = sqlstate then
      raise notice 'PASS: %', label;
    else
      raise exception 'ASSERT FAILED (wanted %, got %): %', sqlstate, got, label
        using errcode = 'Z9998';
    end if;
end;
$$;

-- Executes `stmt` (UPDATE/DELETE) and requires it to affect 0 rows — RLS
-- filters denied rows silently instead of raising.
create or replace function tests.expect_noop(stmt text, label text)
returns void language plpgsql as $$
declare
  n int;
begin
  execute stmt;
  get diagnostics n = row_count;
  if n = 0 then
    raise notice 'PASS: %', label;
  else
    raise exception 'ASSERT FAILED (expected 0 rows, got %): %', n, label
      using errcode = 'Z9997';
  end if;
end;
$$;

grant usage on schema tests to anon, authenticated, service_role;
grant execute on all functions in schema tests to anon, authenticated, service_role;

-- ============================================================================
-- SETUP (superuser): three users. handle_new_user must create profiles.
-- ============================================================================
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'alice@example.com', '{"display_name":"Alice"}'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'bob@example.com',   '{"display_name":"Bob"}'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'carol@example.com', '{"display_name":"Carol"}');

select tests.assert(
  (select count(*) from public.profiles) = 3,
  'setup: handle_new_user created one profile per auth.users row');
select tests.assert(
  (select display_name from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') = 'Alice',
  'setup: profile display_name copied from signup metadata');

set role authenticated;

-- ============================================================================
-- S1 — profiles: readable by signed-in users, writable only by the owner.
-- ============================================================================
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', false);

select tests.assert(
  (select display_name from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') = 'Alice',
  'S1 alice reads her own profile');
select tests.assert(
  (select count(*) from public.profiles where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') = 1,
  'S1 alice can read bob''s profile (contact names are visible)');

select tests.expect_noop(
  'update public.profiles set display_name = ''Hacked'' where id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''',
  'S1 alice cannot update bob''s profile');

update public.profiles set display_name = 'Alice A.' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select tests.assert(
  (select display_name from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') = 'Alice A.',
  'S1 alice can update her own profile');

select tests.expect_error(
  'insert into public.profiles (id, display_name) values (''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'', ''Mallory'')',
  'S1 alice cannot insert a profile row for bob');

-- ============================================================================
-- S2 — user_public_keys: public to signed-in users, only the owner writes.
-- ============================================================================
insert into public.user_public_keys (user_id, key_version, identity_key, signed_prekey, signed_prekey_id, signed_prekey_signature)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1,
        'T0xQVEtKV01NU1JWU0NaRllWNFpZTFdLWlpXWUlaSllYWFpQVE1FU0RV',
        'U0lHTkVELVBSSUtFWVNJR05BVFVSRVNZR05BVFVSRVNZR05BVFVS',
        1,
        'U0lHTkFUVVJFU1lHTkFUVVJFU1lHTkFUVVJFU1lHTkFUVVJFU0k');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}', false);
select tests.assert(
  (select count(*) from public.user_public_keys where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') = 1,
  'S2 bob can read alice''s public keys (needed for key exchange)');

select tests.expect_error(
  'insert into public.user_public_keys (user_id, key_version, identity_key, signed_prekey, signed_prekey_id, signed_prekey_signature)
   values (''aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'', 2, ''YWJjZGVmZ2hpamtsbW5vcHFyc3R1dnd4eXphYmNkZWZnaGlqa2xtbm9w'', ''cXJzdHV2d3h5emFiY2RlZmdoaWprbG1ub3BxcnN0dXZ3eHl6'', 2, ''c3R1dnd4eXphYmNkZWZnaGlqa2xtbm9wcXJzdHV2d3h5emFiY2Q'')',
  'S2 bob cannot insert key rows for alice');

select tests.expect_noop(
  'update public.user_public_keys set identity_key = ''b3RoZXIta2V5LW1hdGVyaWFsLWp1c3QtZm9yLXRoZS10ZXN0LXN1aXRl'' where user_id = ''aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa''',
  'S2 bob cannot rewrite alice''s key history');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', false);
update public.user_public_keys set signed_prekey_id = 2 where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and key_version = 1;
select tests.assert(
  (select signed_prekey_id from public.user_public_keys where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') = 2,
  'S2 alice can rotate her own signed prekey');

-- ============================================================================
-- S3 — create_direct_conversation RPC: atomic, idempotent, validated.
-- ============================================================================
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', false);
select set_config('tests.conv1', public.create_direct_conversation('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')::text, false);

select tests.assert(
  (select count(*) from public.conversation_members
     where conversation_id = current_setting('tests.conv1')::uuid) = 2,
  'S3 RPC created a conversation with exactly two members');

select tests.assert(
  public.create_direct_conversation('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') = current_setting('tests.conv1')::uuid,
  'S3 RPC is idempotent: a second call returns the same conversation');

select tests.expect_error(
  'select public.create_direct_conversation(''aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'')',
  'S3 RPC refuses a conversation with yourself', 'P0001');
select tests.expect_error(
  'select public.create_direct_conversation(''dddddddd-dddd-4ddd-8ddd-dddddddddddd'')',
  'S3 RPC refuses unknown users', 'P0001');

select set_config('request.jwt.claims', '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc"}', false);
select set_config('tests.conv2', public.create_direct_conversation('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')::text, false);
select tests.assert(
  current_setting('tests.conv2')::uuid <> current_setting('tests.conv1')::uuid,
  'S3 carol+bob get their own conversation, separate from alice+bob');
select tests.assert(
  (select count(*) from public.conversations) = 1,
  'S3 alice''s conversation is invisible to carol (membership scoping)');

-- ============================================================================
-- S4 — messages: members only, sender identity cannot be spoofed.
-- ============================================================================
select set_config('request.jwt.claims', '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc"}', false);
insert into public.messages (conversation_id, sender_id, ciphertext)
values (current_setting('tests.conv2')::uuid, 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        'Y2Fyb2wncyBwcml2YXRlIG1lc3NhZ2UgaW4gdGhlIGNhcm9sLWJvYiBjb252ZXJzYXRpb24=');
select set_config('tests.m2',
  (select id from public.messages
     where conversation_id = current_setting('tests.conv2')::uuid
       and sender_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc')::text,
  false);

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', false);
insert into public.messages (conversation_id, sender_id, ciphertext, client_message_id)
values (current_setting('tests.conv1')::uuid, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'Y2lwaGVyLXRleHQ6IFRoaXMgaXMgYSBjaXBoZXJ0ZXh0IGVudmVsb3BlIGZyb20gYWxpY2U=',
        '11111111-1111-4111-8111-111111111111');
select set_config('tests.m1',
  (select id from public.messages
     where conversation_id = current_setting('tests.conv1')::uuid
       and sender_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')::text,
  false);

select tests.assert(
  (select unread_count from public.conversation_members
     where conversation_id = current_setting('tests.conv1')::uuid
       and user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') = 1,
  'S4 message increments bob''s unread counter (trigger)');
select tests.assert(
  (select unread_count from public.conversation_members
     where conversation_id = current_setting('tests.conv1')::uuid
       and user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') = 0,
  'S4 sender''s own unread counter stays at 0');
select tests.assert(
  (select last_message_at from public.conversations
     where id = current_setting('tests.conv1')::uuid) is not null,
  'S4 conversation.last_message_at is maintained (trigger)');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}', false);
select tests.assert(
  (select count(*) from public.messages
     where conversation_id = current_setting('tests.conv1')::uuid) = 1,
  'S4 bob (member) can read alice''s message in conv1');
select tests.assert(
  (select count(*) from public.messages
     where conversation_id = current_setting('tests.conv2')::uuid) = 1,
  'S4 bob (member of conv2) can read carol''s message there');

select set_config('request.jwt.claims', '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc"}', false);
select tests.assert(
  (select count(*) from public.messages
     where conversation_id = current_setting('tests.conv1')::uuid) = 0,
  'S4 carol (non-member) reads zero rows of alice''s conversation');
select tests.assert(
  (select count(*) from public.messages
     where id = current_setting('tests.m1')::uuid) = 0,
  'S4 carol cannot see alice''s message by id — messages never leak across conversations');
select tests.expect_error(
  'insert into public.messages (conversation_id, sender_id, ciphertext)
   values (current_setting(''tests.conv1'')::uuid, ''cccccccc-cccc-4ccc-8ccc-cccccccccccc'', ''Y2Fyb2wtdHJ5aW5nIHRvIHNxdWlydSBpbiBvbiB0aGUgY29udmVyc2F0aW9u'')',
  'S4 carol cannot insert messages into a conversation she is not in');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', false);
select tests.expect_error(
  'insert into public.messages (conversation_id, sender_id, ciphertext)
   values (current_setting(''tests.conv1'')::uuid, ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'', ''c3Bvb2Zpbmcgc2VuZGVyX2lkIG11c3QgZmFpbCBSTFMgY2hlY2s'')',
  'S4 alice cannot spoof bob as the sender');

select tests.expect_error(
  'update public.messages set ciphertext = ''ZWRpdGVkLWJ5LXVzZXItbm90IGFsbG93ZWQ='' where id = current_setting(''tests.m1'')::uuid',
  'S4 messages are immutable (no UPDATE policy) — rows silently filtered',
  '42501');

-- ============================================================================
-- S5 — receipts: own rows only, sender can see receipts on their message.
-- ============================================================================
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}', false);
insert into public.message_receipts (message_id, user_id, status)
values (current_setting('tests.m1')::uuid, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'delivered');
update public.message_receipts set status = 'read'
  where message_id = current_setting('tests.m1')::uuid
    and user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select tests.assert(
  (select status from public.message_receipts
     where message_id = current_setting('tests.m1')::uuid
       and user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') = 'read',
  'S5 bob''s receipt progressed delivered -> read');

select tests.expect_error(
  'update public.message_receipts set status = ''delivered''
     where message_id = current_setting(''tests.m1'')::uuid
       and user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''',
  'S5 receipts cannot regress from read to delivered (trigger)', 'P0001');

select tests.assert(
  (select count(*) from public.message_receipts where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') = 0,
  'S5 bob cannot see receipt rows that belong to alice');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', false);
select tests.assert(
  (select status from public.message_receipts
     where message_id = current_setting('tests.m1')::uuid
       and user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') = 'read',
  'S5 alice (sender) can see bob''s receipt on her message');

select set_config('request.jwt.claims', '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc"}', false);
select tests.assert(
  (select count(*) from public.message_receipts
     where message_id = current_setting('tests.m1')::uuid) = 0,
  'S5 carol sees zero receipts on alice''s message');
select tests.expect_error(
  'insert into public.message_receipts (message_id, user_id, status)
   values (current_setting(''tests.m1'')::uuid, ''cccccccc-cccc-4ccc-8ccc-cccccccccccc'', ''read'')',
  'S5 carol cannot forge a receipt on a message she cannot see');

-- ============================================================================
-- S6 — message deletion: sender only.
-- ============================================================================
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}', false);
select tests.expect_noop(
  'delete from public.messages where id = current_setting(''tests.m1'')::uuid',
  'S6 bob cannot delete alice''s message');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', false);
delete from public.messages where id = current_setting('tests.m1')::uuid;
select tests.assert(
  (select count(*) from public.messages where id = current_setting('tests.m1')::uuid) = 0,
  'S6 alice can delete her own message');
select tests.assert(
  (select count(*) from public.message_receipts
     where message_id = current_setting('tests.m1')::uuid) = 0,
  'S6 receipts cascade when the message is deleted');

-- ============================================================================
-- S7 — leaving a conversation: delete-for-me, auto-cleanup when empty.
-- ============================================================================
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', false);
insert into public.messages (conversation_id, sender_id, ciphertext)
values (current_setting('tests.conv1')::uuid, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'ZmFyZXdlbGwtbWVzc2FnZSBiZWZvcmUgdGhlIGxlYXZpbmcgdGVzdA==');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}', false);
delete from public.conversation_members
  where conversation_id = current_setting('tests.conv1')::uuid
    and user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', false);
select tests.assert(
  (select count(*) from public.conversations
     where id = current_setting('tests.conv1')::uuid) = 1,
  'S7 conversation survives while one member remains (bob left)');
select tests.assert(
  (select count(*) from public.messages
     where conversation_id = current_setting('tests.conv1')::uuid) = 1,
  'S7 alice can still read the thread after bob leaves');
delete from public.conversation_members
  where conversation_id = current_setting('tests.conv1')::uuid
    and user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

reset role;
select tests.assert(
  (select count(*) from public.conversations
     where id = current_setting('tests.conv1')::uuid) = 0,
  'S7 conversation is deleted when the last member leaves (trigger)');
select tests.assert(
  (select count(*) from public.messages
     where conversation_id = current_setting('tests.conv1')::uuid) = 0,
  'S7 messages cascade with the conversation');

-- ============================================================================
-- S8 — key_backups: strictly owner-only.
-- ============================================================================
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', false);
insert into public.key_backups (user_id, wrapped_key_ciphertext, kdf, kdf_params)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'd3JhcHBlZC1wcml2YXRlLWtleS1idW5kbGUtY2lwaGVydGV4dC1vbmx5LW5ldmVyLXBsYWludGV4dA==',
        'argon2id',
        '{"salt":"c2FsdC1ub3Qtc2VjcmV0","iterations":3,"memory_kib":65536,"parallelism":4}');

select tests.assert(
  (select count(*) from public.key_backups) = 1,
  'S8 alice can store her own wrapped key backup');
select tests.assert(
  (select count(*) from public.key_backups
     where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') = 1,
  'S8 alice can read her own backup');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}', false);
select tests.assert(
  (select count(*) from public.key_backups) = 0,
  'S8 bob cannot read alice''s key backup (owner-only)');
select tests.expect_error(
  'insert into public.key_backups (user_id, wrapped_key_ciphertext, kdf, kdf_params)
   values (''aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'', ''aG9zdGlsZS13cmFwcGVkLWtleS10aGF0LXNob3VsZC1uZXZlci1iZS1hY2NlcHRlZC1ieS10aGUtZGI='', ''argon2id'', ''{"salt":"x"}'')',
  'S8 bob cannot write a backup for alice');

-- ============================================================================
-- S9 — anonymous access and table-level forgeries.
-- ============================================================================
select set_config('request.jwt.claims', '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc"}', false);
select tests.expect_error(
  'insert into public.conversations (kind, created_by) values (''direct'', ''cccccccc-cccc-4ccc-8ccc-cccccccccccc'')',
  'S9 conversations cannot be created directly (RPC only)');
select tests.expect_error(
  'insert into public.conversation_members (conversation_id, user_id)
   values (current_setting(''tests.conv2'')::uuid, ''cccccccc-cccc-4ccc-8ccc-cccccccccccc'')',
  'S9 a user cannot forge membership rows (RPC only)');
select tests.expect_error(
  'insert into public.message_receipts (message_id, user_id, status)
   values (gen_random_uuid(), ''cccccccc-cccc-4ccc-8ccc-cccccccccccc'', ''read'')',
  'S9 receipts for nonexistent messages are rejected');

set role anon;
select tests.expect_error(
  'select * from public.profiles',
  'S9 anon cannot read profiles (no policies, no grants)');
select tests.expect_error(
  'select * from public.messages',
  'S9 anon cannot read messages');
select tests.expect_error(
  'select * from public.key_backups',
  'S9 anon cannot read key backups');

reset role;
select tests.assert(true, 'ALL SCENARIOS COMPLETED');
