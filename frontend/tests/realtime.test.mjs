/**
 * Phase 7 tests — run with:  node --test frontend/tests/
 *
 * realtimeService against a stub Supabase client (channel contract), and the
 * pure chat model mapping (API rows → UI shapes, envelope packing).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createNullRealtimeService,
  createRealtimeService,
} from '../src/services/realtimeService.js';
import {
  mapApiConversation,
  mapApiMessage,
  outgoingStatus,
  packEnvelope,
  unpackEnvelope,
} from '../src/utils/chatModel.js';

/** Stub supabase-js client: records channel configs + handlers. */
function stubClient() {
  const channels = [];
  return {
    channels,
    channel(name, config) {
      const handlers = [];
      const ch = {
        name,
        config,
        handlers,
        tracked: null,
        on(event, filter, cb) {
          handlers.push({ event, filter, cb });
          return ch;
        },
        subscribe(cb) {
          ch.statusCb = cb;
          cb?.('SUBSCRIBED');
          return ch;
        },
        async track(payload) {
          ch.tracked = payload;
        },
        presenceState() {
          return ch.state ?? {};
        },
      };
      channels.push(ch);
      return ch;
    },
    removeChannel(ch) {
      ch.removed = true;
    },
  };
}

test('realtime: message subscription filters by conversation and forwards inserts', () => {
  const client = stubClient();
  const rt = createRealtimeService(() => client);
  const seen = [];
  rt.subscribeMessages('conv-1', (row) => seen.push(row));

  const ch = client.channels[0];
  assert.equal(ch.name, 'messages:conv-1');
  const handler = ch.handlers.find((h) => h.event === 'postgres_changes');
  assert.equal(handler.filter.table, 'messages');
  assert.equal(handler.filter.filter, 'conversation_id=eq.conv-1');
  handler.cb({ new: { id: 'm1', sender_id: 'u2', ciphertext: 'AAAA' } });
  assert.equal(seen[0].id, 'm1');
});

test('realtime: presence tracks us and reports peers minus self', () => {
  const client = stubClient();
  const rt = createRealtimeService(() => client);
  let peers = null;
  rt.subscribePresence('me-1', (ids) => {
    peers = ids;
  });

  const ch = client.channels[0];
  assert.deepEqual(ch.tracked, { user_id: 'me-1' });
  ch.state = {
    'me-1': [{ user_id: 'me-1' }],
    'peer-9': [{ user_id: 'peer-9' }],
    'peer-8': [{ user_id: 'peer-8' }],
  };
  ch.handlers.find((h) => h.event === 'presence').cb({});
  assert.deepEqual(peers.sort(), ['peer-8', 'peer-9']);
});

test('realtime: unsubscribeAll removes every channel', () => {
  const client = stubClient();
  const rt = createRealtimeService(() => client);
  rt.subscribeMessages('a', () => {});
  rt.subscribeReceipts(() => {});
  rt.unsubscribeAll();
  assert.ok(client.channels.every((c) => c.removed));
});

test('realtime: null service is a safe no-op (demo mode)', () => {
  const rt = createNullRealtimeService();
  assert.equal(rt.subscribeMessages('x', () => {}), null);
  rt.unsubscribeAll();
});

test('chatModel: outgoing status is monotonic from receipts', () => {
  assert.equal(outgoingStatus([]), 'sent');
  assert.equal(outgoingStatus([{ status: 'delivered' }]), 'delivered');
  assert.equal(outgoingStatus([{ status: 'read' }]), 'read');
  assert.equal(outgoingStatus([{ status: 'delivered' }, { status: 'read' }]), 'read');
});

test('chatModel: envelope pack/unpack round-trips Signal payloads', () => {
  const payload = { type: 3, body: 'CAESBmhlbGxv' };
  const packed = packEnvelope(payload);
  assert.match(packed, /^[A-Za-z0-9+/=]+$/, 'DB envelope must be base64 (DB CHECK charset)');
  assert.deepEqual(unpackEnvelope(packed), payload);
});

test('chatModel: API rows map onto the UI contract', () => {
  const conv = mapApiConversation(
    {
      id: 'conv-1',
      peer: { id: 'u-2', displayName: 'Bob', about: 'hi' },
      unreadCount: 3,
      lastMessage: { text: '', senderId: 'u-2', sentAt: '2026-12-14T10:00:00Z' },
    },
    { onlineIds: new Set(['u-2']) },
  );
  assert.equal(conv.contactId, 'u-2');
  assert.equal(conv.name, 'Bob');
  assert.equal(conv.unread, 3);
  assert.equal(conv.contact.online, true);

  const mine = mapApiMessage(
    { id: 'm1', senderId: 'me-1', sentAt: '2026-12-14T10:00:00Z', receipts: [{ status: 'read' }] },
    { text: 'hello', myUserId: 'me-1' },
  );
  assert.equal(mine.senderId, 'me');
  assert.equal(mine.status, 'read');
  assert.equal(mine.text, 'hello');

  const theirs = mapApiMessage(
    { id: 'm2', senderId: 'u-2', sentAt: '2026-12-14T10:00:00Z', receipts: [] },
    { text: 'hi', myUserId: 'me-1' },
  );
  assert.equal(theirs.senderId, 'u-2');
  assert.equal(theirs.status, 'received');
});
