/**
 * Secure key backup (Phase 6) — explicit consent + passphrase wrapping.
 *
 * The device-local private material is exported ONLY when the user explicitly
 * consents, sealed with AES-256-GCM under a PBKDF2-SHA256 (600k iterations)
 * key derived from the user's backup passphrase — a passphrase the SERVER
 * NEVER SEES. The database stores the wrapped ciphertext + non-sensitive KDF
 * parameters in `key_backups` (owner-only; see RLS).
 *
 * The wrapped blob is opaque to the API: validated for size only.
 */

import { openWithPassphrase, sealWithPassphrase } from './envelope.js';
import { fromBase64, toArrayBuffer, toBase64 } from './util.js';

export class ConsentRequiredError extends Error {
  constructor() {
    super('Key backup requires explicit user consent');
  }
}

/** JSON cannot carry ArrayBuffer key material — tag it as base64 instead. */
function encodeValue(value) {
  if (value instanceof ArrayBuffer) return { $ab: toBase64(new Uint8Array(value)) };
  if (Array.isArray(value)) return value.map(encodeValue);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = encodeValue(v);
    return out;
  }
  return value;
}

function decodeValue(value) {
  if (value && typeof value === 'object' && typeof value.$ab === 'string') {
    return toArrayBuffer(fromBase64(value.$ab));
  }
  if (Array.isArray(value)) return value.map(decodeValue);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = decodeValue(v);
    return out;
  }
  return value;
}

/**
 * Build the backup payload for PUT /api/me/backup.
 *
 * @param store      device-local SignalStore
 * @param passphrase user-chosen backup passphrase (never leaves the device)
 * @param options    { consent: boolean, iterations? }
 */
export async function exportKeyBackup(store, passphrase, { consent = false, iterations } = {}) {
  if (!consent) throw new ConsentRequiredError();
  const material = await store.exportPrivateMaterial();
  const plaintext = new TextEncoder().encode(JSON.stringify(encodeValue(material)));
  const sealed = await sealWithPassphrase(passphrase, plaintext, iterations ? { iterations } : {});
  return {
    wrapped_key_ciphertext: JSON.stringify(sealed),
    kdf: 'pbkdf2-sha256',
    kdf_params: {
      iterations: sealed.kdfParams.iterations,
      salt: sealed.kdfParams.salt,
    },
  };
}

/** Restore device-local key material from a stored backup blob. */
export async function restoreKeyBackup(store, payload, passphrase) {
  if (payload.kdf !== 'pbkdf2-sha256') throw new Error('unsupported kdf');
  const sealed = JSON.parse(payload.wrapped_key_ciphertext);
  // Enforce the recorded parameters (also checked inside openWithPassphrase).
  if (sealed.kdfParams?.iterations !== payload.kdf_params?.iterations) {
    throw new Error('kdf parameter mismatch');
  }
  const plaintext = await openWithPassphrase(passphrase, sealed);
  const material = decodeValue(JSON.parse(new TextDecoder().decode(plaintext)));
  if (!Array.isArray(material)) throw new Error('malformed backup');
  await store.importPrivateMaterial(material);
  return true;
}

export { fromBase64, toBase64 };
