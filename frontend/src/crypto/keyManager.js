/**
 * Signal-protocol identity & prekey management (Phase 6).
 *
 * The private identity key and prekeys are generated in the browser and stay
 * in the device-local SignalStore. Only PUBLIC material (identity key, signed
 * prekey + its signature) is ever exported — for publication via
 * PUT /api/me/keys so other users can start sessions with us.
 */

import { KeyHelper } from '@privacyresearch/libsignal-protocol-typescript';

import { fromBase64, toBase64 } from './util.js';

/**
 * Generate a full local identity bundle:
 *   registrationId, identityKeyPair, signedPreKey {keyId, keyPair, signature}
 * All keyPair members are ArrayBuffers (libsignal's format).
 */
export async function generateIdentityBundle() {
  const registrationId = await KeyHelper.generateRegistrationId();
  const identityKeyPair = await KeyHelper.generateIdentityKeyPair();
  const signedPreKey = await KeyHelper.generateSignedPreKey(identityKeyPair, 1);
  return { registrationId, identityKeyPair, signedPreKey };
}

/** The PUBLIC half, formatted for the API/DB (base64 text columns). */
export function publicKeyPayload(bundle) {
  return {
    identity_key: toBase64(new Uint8Array(bundle.identityKeyPair.pubKey)),
    signed_prekey: toBase64(new Uint8Array(bundle.signedPreKey.keyPair.pubKey)),
    signed_prekey_id: bundle.signedPreKey.keyId,
    signed_prekey_signature: toBase64(new Uint8Array(bundle.signedPreKey.signature)),
  };
}

/** Store a generated bundle in the device-local store. */
export async function installIdentity(store, bundle) {
  await store.saveOurIdentity({
    identityKeyPair: bundle.identityKeyPair,
    registrationId: bundle.registrationId,
  });
  await store.storeSignedPreKey(bundle.signedPreKey.keyId, bundle.signedPreKey.keyPair);
}

/** Our address name inside Signal sessions (our Supabase user id). */
export function localAddressName(userId) {
  return `cipher:${userId}`;
}

export function peerAddressName(userId) {
  return `cipher:${userId}`;
}

export { fromBase64, toBase64 };
