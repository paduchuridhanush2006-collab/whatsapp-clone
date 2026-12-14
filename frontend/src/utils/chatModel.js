/**
 * Pure chat data mapping (Phase 7) — shared by ChatContext and tests.
 *
 * The UI contract (Phase 2 shape):
 *   Conversation = { id, contactId, name, unread, messages, createdAt, contact }
 *   Message      = { id, senderId, text, sentAt: Date, status }
 *   Contact      = { id, name, about, online, lastSeen }
 *
 * `senderId` is 'me' for our own messages, the peer's user id otherwise.
 * `status` (our messages) derives from receipts: read > delivered > sent.
 */

/** Status for an outgoing message from its receipt rows. */
export function outgoingStatus(receipts = []) {
  if (receipts.some((r) => r.status === 'read')) return 'read';
  if (receipts.some((r) => r.status === 'delivered')) return 'delivered';
  return 'sent';
}

/** Map an API conversation row to the UI contract. */
export function mapApiConversation(row, { onlineIds = new Set(), decryptedPreview = '' } = {}) {
  const peer = row.peer ?? {};
  const contact = {
    id: peer.id,
    name: peer.displayName || 'Conversation',
    about: peer.about ?? '',
    online: onlineIds.has(peer.id),
    lastSeen: null,
  };
  return {
    id: row.id,
    contactId: peer.id,
    name: contact.name,
    contact,
    unread: row.unreadCount ?? 0,
    createdAt: row.lastActivityAt ? new Date(row.lastActivityAt) : new Date(),
    messages: [],
    lastMessageText: decryptedPreview || row.lastMessage?.text || '',
  };
}

/**
 * Map an API message row (+ decrypted text) to the UI contract.
 * `myUserId` maps our own sender ids onto 'me'.
 */
export function mapApiMessage(row, { text, myUserId }) {
  const mine = row.senderId === myUserId;
  return {
    id: row.id,
    senderId: mine ? 'me' : row.senderId,
    text,
    sentAt: new Date(row.sentAt),
    status: mine ? outgoingStatus(row.receipts) : 'received',
  };
}

/** Wrap a Signal {type, body} payload into the base64 DB envelope. */
export function packEnvelope({ type, body }) {
  const json = JSON.stringify({ type, body });
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return typeof btoa !== 'undefined' ? btoa(binary) : Buffer.from(bytes).toString('base64');
}

/** Unpack the base64 DB envelope back into {type, body}. */
export function unpackEnvelope(ciphertext) {
  const binary =
    typeof atob !== 'undefined' ? atob(ciphertext) : Buffer.from(ciphertext, 'base64').toString('binary');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}
