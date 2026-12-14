/**
 * Session manager (Phase 6) — X3DH + Double Ratchet via
 * @privacyresearch/libsignal-protocol-typescript (the Signal Protocol).
 *
 * The protocol is NOT invented here: session setup (X3DH over Curve25519,
 * HKDF, AES-CBC + HMAC-SHA256 ratchet) is the audited Signal design. This
 * module adds the product concerns around it:
 *   - signed-prekey signature verification before any session is built,
 *   - identity pinning + key-change detection (never silently re-key),
 *   - replay protection (a decrypted message body is accepted once).
 *
 * Plaintext exists only in memory, in the browser.
 */

import {
  SessionBuilder,
  SessionCipher,
  SignalProtocolAddress,
} from '@privacyresearch/libsignal-protocol-typescript';

import { identityFingerprint } from './safetyNumbers.js';
import { fromBase64, toBase64 } from './util.js';

export class KeyChangeError extends Error {
  constructor(identifier) {
    super(`Identity key for ${identifier} changed`);
    this.identifier = identifier;
  }
}

export class ReplayError extends Error {
  constructor() {
    super('Message replay detected');
  }
}

/**
 * @param store       SignalProtocolStore (crypto/signalStore.js)
 * @param ourUserId   our Supabase user id (string)
 *
 * Note: the signed-prekey signature is verified INSIDE SessionBuilder
 * (Ed25519Verify) — a bad signature rejects the bundle before any session
 * state is written.
 */
export function createSessionManager(store, ourUserId) {
  const seenMessages = new Set(); // replay protection (device session scope)

  function addressFor(userId) {
    return new SignalProtocolAddress(`cipher:${userId}`, 1);
  }

  return {
    /**
     * Build (or refresh) the session with a peer from their published public
     * keys. Returns { fingerprint, changed } — `changed` is true when the
     * peer's identity key differs from the previously pinned one (callers
     * must surface a key-change warning; never continue silently).
     */
    async processPeerKeys(peerUserId, keys) {
      const {
        identity_key: identityKey,
        signed_prekey: signedPreKey,
        signed_prekey_id: signedPreKeyId,
        signed_prekey_signature: signature,
      } = keys;

      const address = addressFor(peerUserId);
      const previous = await store.loadIdentityKey(address.toString());
      const changed = Boolean(previous) && !(await sameKey(previous, fromBase64(identityKey)));

      const builder = new SessionBuilder(store, address);
      try {
        await builder.processPreKey({
          registrationId: 1,
          identityKey: fromBase64(identityKey),
          signedPreKey: {
            keyId: signedPreKeyId,
            publicKey: fromBase64(signedPreKey),
            signature: fromBase64(signature),
          },
        });
      } catch (err) {
        throw new Error(`invalid key bundle: ${err?.message ?? err}`);
      }

      const fingerprint = await identityFingerprint(identityKey, `cipher:${peerUserId}`);
      return { fingerprint, changed };
    },

    /** Encrypt a UTF-8 message for the peer. Returns {type, body(base64)}. */
    async encrypt(peerUserId, plaintextText) {
      const cipher = new SessionCipher(store, addressFor(peerUserId));
      const ciphertext = await cipher.encrypt(new TextEncoder().encode(plaintextText).buffer);
      return { type: ciphertext.type, body: ciphertext.body };
    },

    /** Decrypt a {type, body} message from the peer. Replay-protected. */
    async decrypt(peerUserId, { type, body }) {
      const replayKey = `${peerUserId}:${body}`;
      if (seenMessages.has(replayKey)) throw new ReplayError();

      const cipher = new SessionCipher(store, addressFor(peerUserId));
      let plaintext;
      if (type === 3) {
        plaintext = await cipher.decryptPreKeyWhisperMessage(body, 'binary');
      } else {
        plaintext = await cipher.decryptWhisperMessage(body, 'binary');
      }
      seenMessages.add(replayKey);
      return new TextDecoder().decode(new Uint8Array(plaintext));
    },

    async hasSession(peerUserId) {
      return Boolean(await store.loadSession(addressFor(peerUserId).toString()));
    },
  };
}

async function sameKey(previous, next) {
  const a = new Uint8Array(previous);
  const b = next instanceof Uint8Array ? next : new Uint8Array(next);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

export { toBase64 };
