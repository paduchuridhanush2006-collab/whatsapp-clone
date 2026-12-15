/**
 * cryptoService (Phase 6/7 glue) — composes keyManager + sessionManager +
 * the chat API into the four operations chat needs:
 *
 *   initializeCrypto(userId)     device identity (generate + publish once)
 *   ensurePeerSession(peerId)    fetch peer keys, build session,
 *                                detect key changes (returns {changed})
 *   encryptFor(peerId, text)     -> base64 envelope for the messages table
 *   decryptFrom(peerId, envelope) -> plaintext (throws on tamper/replay)
 *
 * Plaintext exists only inside these calls, in the browser.
 */

import {
  generateIdentityBundle,
  installIdentity,
  publicKeyPayload,
} from '../crypto/keyManager.js';
import { createSessionManager } from '../crypto/sessionManager.js';
import { createSignalStore } from '../crypto/signalStore.js';
import { packEnvelope, unpackEnvelope } from '../utils/chatModel.js';

let storePromise = null;

function getStore() {
  if (!storePromise) storePromise = Promise.resolve(createSignalStore('default'));
  return storePromise;
}

/**
 * Create/load the device identity and publish the PUBLIC half (once).
 * Returns a session manager bound to this user id.
 */
export async function initializeCrypto(userId, chatApi) {
  const store = await getStore();
  let existing = await store.getIdentityKeyPair?.().catch(() => null);
  if (!existing) {
    const bundle = await generateIdentityBundle();
    await installIdentity(store, bundle);
    await chatApi.publishMyKeys(publicKeyPayload(bundle));
  }
  return createSessionManager(store, userId);
}

/** Build/refresh the session with a peer; flags identity key changes. */
export async function ensurePeerSession(sessionManager, peerId, chatApi) {
  const keys = await chatApi.getUserKeys(peerId);
  return sessionManager.processPeerKeys(peerId, keys);
}

/** Encrypt a message for the peer into the base64 DB envelope. */
export async function encryptFor(sessionManager, peerId, text) {
  const payload = await sessionManager.encrypt(peerId, text);
  return packEnvelope(payload);
}

/** Decrypt a received envelope from the peer. */
export async function decryptFrom(sessionManager, peerId, ciphertext) {
  return sessionManager.decrypt(peerId, unpackEnvelope(ciphertext));
}
