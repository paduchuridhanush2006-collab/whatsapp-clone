/**
 * Phase 5 chat-service tests — run with:  node --test frontend/tests/
 *
 * The live adapter is exercised against a stub fetch that records the exact
 * REST contract (URLs, auth header, opaque envelope passthrough). The demo
 * adapter is checked for store round-trips.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createDemoChatService,
  createLiveChatService,
} from '../src/services/chatService.js';

function stubFetch(response = {}) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, init });
    const res = response(calls.length, url, init) ?? { status: 200, body: {} };
    return {
      ok: res.status < 400,
      status: res.status,
      json: async () => res.body,
    };
  };
  fn.calls = calls;
  return fn;
}

/* The service uses global fetch; swap it for the duration of a test. */
function withFetch(fetchFn, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = fetchFn;
  return fn().finally(() => {
    globalThis.fetch = original;
  });
}

test('live: every request carries the bearer token and correct URL', async () => {
  const fetchFn = stubFetch(() => ({ status: 200, body: { conversations: [] } }));
  const svc = createLiveChatService({
    apiBase: 'https://api.test/api',
    getAccessToken: async () => 'test-jwt-token',
  });
  await withFetch(fetchFn, async () => {
    await svc.listConversations();
  });
  const { url, init } = fetchFn.calls[0];
  assert.equal(url, 'https://api.test/api/conversations');
  assert.equal(init.headers.Authorization, 'Bearer test-jwt-token');
});

test('live: sendMessage passes the ciphertext envelope through untouched', async () => {
  const envelope = 'eyJ2IjoxLCJraWQiOiJrMSIsImN0IjoiYWJjIn0';
  const fetchFn = stubFetch(() => ({
    status: 201,
    body: {
      message: {
        id: 'm-1',
        sender_id: 'u-1',
        ciphertext: envelope,
        client_message_id: '11111111-1111-4111-8111-111111111111',
        sent_at: '2026-12-14T10:00:00+00:00',
        receipts: [],
      },
    },
  }));
  const svc = createLiveChatService({
    apiBase: 'https://api.test/api',
    getAccessToken: async () => 't',
  });
  const message = await withFetch(fetchFn, async () =>
    svc.sendMessage('conv-1', {
      ciphertext: envelope,
      clientMessageId: '11111111-1111-4111-8111-111111111111',
    }),
  );
  const body = JSON.parse(fetchFn.calls[0].init.body);
  assert.equal(body.ciphertext, envelope); // never transformed
  assert.equal(body.client_message_id, '11111111-1111-4111-8111-111111111111');
  assert.equal(message.ciphertext, envelope);
  assert.equal(message.senderId, 'u-1');
});

test('live: server error messages surface to the caller', async () => {
  const fetchFn = stubFetch(() => ({
    status: 422,
    body: { error: { code: 'validation_error', message: 'ciphertext: must be a base64 envelope' } },
  }));
  const svc = createLiveChatService({
    apiBase: 'https://api.test/api',
    getAccessToken: async () => 't',
  });
  await withFetch(fetchFn, async () => {
    await assert.rejects(
      () => svc.sendMessage('conv-1', { ciphertext: 'not base64!' }),
      /base64 envelope/,
    );
  });
});

test('live: searchUsers encodes the query and maps fields', async () => {
  const fetchFn = stubFetch(() => ({
    status: 200,
    body: {
      users: [{ id: 'u-2', username: 'bob', display_name: 'Bob', about: 'hi' }],
    },
  }));
  const svc = createLiveChatService({
    apiBase: 'https://api.test/api',
    getAccessToken: async () => 't',
  });
  const users = await withFetch(fetchFn, async () => svc.searchUsers('b ob&x'));
  assert.ok(fetchFn.calls[0].url.includes('q=b%20ob%26x'));
  assert.deepEqual(users[0], { id: 'u-2', username: 'bob', displayName: 'Bob', about: 'hi' });
});

test('live: receipt + delete + list contracts', async () => {
  const fetchFn = stubFetch((n) => {
    if (n === 1) return { status: 200, body: { messages: [{ id: 'm', sender_id: 'u', ciphertext: 'e', sent_at: 't', receipts: [] }] } };
    return { status: 200, body: {} };
  });
  const svc = createLiveChatService({
    apiBase: 'https://api.test/api',
    getAccessToken: async () => 't',
  });
  await withFetch(fetchFn, async () => {
    const messages = await svc.listMessages('conv-1');
    assert.equal(messages[0].senderId, 'u');
    await svc.markReceipt('m', 'read');
    await svc.deleteMessage('m');
    await svc.deleteConversation('conv-1');
  });
  const [list, receipt, del, leave] = fetchFn.calls.map((c) => `${c.init.method ?? 'GET'} ${c.url}`);
  assert.equal(list, 'GET https://api.test/api/conversations/conv-1/messages');
  assert.equal(receipt, 'POST https://api.test/api/messages/m/receipts');
  assert.equal(del, 'DELETE https://api.test/api/messages/m');
  assert.equal(leave, 'DELETE https://api.test/api/conversations/conv-1');
  assert.equal(JSON.parse(fetchFn.calls[1].init.body).status, 'read');
});

test('demo: message round trip and deletion persist in the store', async () => {
  const map = new Map();
  const storage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
  const svc = createDemoChatService(storage);
  const convs = await svc.listConversations();
  assert.equal(convs.length, 1);

  const sent = await svc.sendMessage(convs[0].id, { ciphertext: '', text: 'hello' });
  const messages = await svc.listMessages(convs[0].id);
  assert.equal(messages.at(-1).id, sent.id);
  assert.equal(messages.at(-1).text, 'hello');

  await svc.deleteMessage(sent.id);
  const after = await svc.listMessages(convs[0].id);
  assert.ok(!after.some((m) => m.id === sent.id));

  await svc.deleteConversation(convs[0].id);
  assert.equal((await svc.listConversations()).length, 0);
});
