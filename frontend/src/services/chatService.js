/**
 * chatService — conversation/message/receipt data access (Phase 5).
 *
 * Two adapters behind one interface (getChatService() picks, mirroring
 * authService):
 *
 *  - createLiveChatService(): talks to the Flask REST API (backend/routes/*).
 *    sendMessage() takes an OPAQUE ciphertext envelope — the service never
 *    sees plaintext; clients encrypt/decrypt locally (crypto/, Phase 6).
 *  - createDemoChatService(): the labelled local preview store that powers
 *    the UI until the API + encryption pipeline goes live.
 *
 * Interface (both adapters):
 *   listConversations()                 -> Promise<Conversation[]>
 *   createConversation(peerId)          -> Promise<Conversation>
 *   deleteConversation(conversationId)  -> Promise<void>
 *   listMessages(conversationId)        -> Promise<Message[]>   (oldest first)
 *   sendMessage(conversationId, { ciphertext, clientMessageId })
 *                                     -> Promise<Message>
 *   deleteMessage(messageId)            -> Promise<void>
 *   markReceipt(messageId, status)      -> Promise<void>   status: delivered|read
 *   searchUsers(query)                  -> Promise<User[]>
 *
 * Message = { id, senderId, ciphertext, sentAt, receipts: [{userId, status}] }
 * Conversation = { id, peer: {id, displayName, about}, unreadCount, lastMessage? }
 */

import { getAuthService } from './authService.js';

/** Live adapter — Flask REST API with the caller's Supabase JWT. */
export function createLiveChatService({ apiBase, getAccessToken } = {}) {
  async function request(path, { method = 'GET', body } = {}) {
    const token = await getAccessToken();
    if (!token) throw new Error('Not signed in.');
    const res = await fetch(`${apiBase}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = data?.error?.message || `Request failed (${res.status})`;
      throw new Error(message);
    }
    return data;
  }

  return {
    mode: 'live',

    async listConversations() {
      const { conversations } = await request('/conversations');
      return conversations.map((c) => ({
        id: c.id,
        peer: {
          id: c.peer?.id ?? null,
          displayName: c.peer?.display_name ?? 'Conversation',
          about: c.peer?.about ?? '',
        },
        unreadCount: c.unread_count ?? 0,
        lastMessage: c.last_message
          ? {
              ciphertext: c.last_message.ciphertext,
              senderId: c.last_message.sender_id,
              sentAt: c.last_message.sent_at,
            }
          : null,
        lastActivityAt: c.last_activity_at,
      }));
    },

    async createConversation(peerId) {
      const { conversation } = await request('/conversations', {
        method: 'POST',
        body: { peer_id: peerId },
      });
      return { id: conversation.id, peer: { id: peerId, displayName: '', about: '' }, unreadCount: 0 };
    },

    async deleteConversation(conversationId) {
      await request(`/conversations/${conversationId}`, { method: 'DELETE' });
    },

    async listMessages(conversationId) {
      const { messages } = await request(`/conversations/${conversationId}/messages`);
      return messages
        .map((m) => ({
          id: m.id,
          senderId: m.sender_id,
          ciphertext: m.ciphertext,
          sentAt: m.sent_at,
          receipts: m.receipts ?? [],
        }))
        .reverse();
    },

    async sendMessage(conversationId, { ciphertext, clientMessageId }) {
      const { message } = await request(`/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: { ciphertext, client_message_id: clientMessageId ?? null },
      });
      return {
        id: message.id,
        senderId: message.sender_id,
        ciphertext: message.ciphertext,
        sentAt: message.sent_at,
        receipts: message.receipts ?? [],
      };
    },

    async deleteMessage(messageId) {
      await request(`/messages/${messageId}`, { method: 'DELETE' });
    },

    async markReceipt(messageId, status) {
      await request(`/messages/${messageId}/receipts`, {
        method: 'POST',
        body: { status },
      });
    },

    async searchUsers(query) {
      const { users } = await request(`/users/search?q=${encodeURIComponent(query)}`);
      return users.map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.display_name,
        about: u.about,
      }));
    },

    /* ---- Phase 6/7: public key material + wrapped backup (opaque) ---- */

    async getUserKeys(userId) {
      const { keys } = await request(`/users/${userId}/keys`);
      return keys; // {key_version, identity_key, signed_prekey, signed_prekey_id, signed_prekey_signature}
    },

    async publishMyKeys(payload) {
      const { keys } = await request('/me/keys', { method: 'PUT', body: payload });
      return keys;
    },

    async getBackup() {
      const { backup } = await request('/me/backup');
      return backup;
    },

    async putBackup(payload) {
      const { backup } = await request('/me/backup', { method: 'PUT', body: payload });
      return backup;
    },
  };
}

/**
 * Demo adapter — the Phase 2 preview store (labelled in the UI).
 * Conversations and messages live in localStorage; delivery/read ticks are
 * simulated. Replaced by the live adapter + Phase 6 encryption.
 */
export function createDemoChatService(storage = globalThis.localStorage) {
  const KEY = 'cipher.demo.chat.v1';

  function seed() {
    return {
      conversations: [
        {
          id: 'demo-conv-1',
          peer: { id: 'demo-peer-1', displayName: 'Amina', about: 'Hey there!' },
          unreadCount: 2,
          messages: [
            { id: 'm1', senderId: 'demo-peer-1', ciphertext: '', text: 'Hey! Is this app actually private?', sentAt: Date.now() - 540e3, receipts: [] },
            { id: 'm2', senderId: 'me', ciphertext: '', text: 'Every message will be encrypted on your device.', sentAt: Date.now() - 500e3, receipts: [{ userId: 'demo-peer-1', status: 'read' }] },
            { id: 'm3', senderId: 'demo-peer-1', ciphertext: '', text: 'Love it 🔒', sentAt: Date.now() - 240e3, receipts: [] },
          ],
        },
      ],
    };
  }

  function load() {
    try {
      const raw = storage?.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* corrupt store → reseed */
    }
    const fresh = seed();
    save(fresh);
    return fresh;
  }

  function save(state) {
    try {
      storage?.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage full/unavailable — preview only */
    }
  }

  return {
    mode: 'demo',

    async listConversations() {
      return load().conversations.map(({ messages, ...rest }) => ({
        ...rest,
        lastMessage: messages.length
          ? { ciphertext: '', text: messages[messages.length - 1].text, senderId: messages[messages.length - 1].senderId, sentAt: messages[messages.length - 1].sentAt }
          : null,
      }));
    },

    async createConversation(peerId, displayName = 'New contact') {
      const state = load();
      const id = `demo-conv-${Date.now()}`;
      state.conversations.unshift({
        id,
        peer: { id: peerId, displayName, about: '' },
        unreadCount: 0,
        messages: [],
      });
      save(state);
      return { id, peer: { id: peerId, displayName, about: '' }, unreadCount: 0 };
    },

    async deleteConversation(conversationId) {
      const state = load();
      state.conversations = state.conversations.filter((c) => c.id !== conversationId);
      save(state);
    },

    async listMessages(conversationId) {
      const conv = load().conversations.find((c) => c.id === conversationId);
      return conv ? conv.messages : [];
    },

    async sendMessage(conversationId, { ciphertext, text = '' }) {
      const state = load();
      const conv = state.conversations.find((c) => c.id === conversationId);
      const message = {
        id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        senderId: 'me',
        ciphertext,
        text,
        sentAt: Date.now(),
        receipts: [],
      };
      conv.messages.push(message);
      save(state);
      return message;
    },

    async deleteMessage(messageId) {
      const state = load();
      for (const conv of state.conversations) {
        conv.messages = conv.messages.filter((m) => m.id !== messageId);
      }
      save(state);
    },

    async markReceipt() {
      /* demo: receipts are simulated by the UI pipeline */
    },

    async searchUsers() {
      return [];
    },
  };
}

let singleton = null;

export function getChatService() {
  if (!singleton) {
    singleton = isDemoChat()
      ? createDemoChatService()
      : createLiveChatService({
          apiBase: (globalThis.localStorage?.getItem('cipher.apiBase') || '/api'),
          getAccessToken: () => getAuthService().getAccessToken(),
        });
  }
  return singleton;
}

function isDemoChat() {
  // Mirrors authService: no Supabase env → demo mode.
  const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
  return !(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY);
}
