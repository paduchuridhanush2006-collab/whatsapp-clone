/**
 * AES-256-GCM envelopes via the Web Crypto API (Phase 6).
 *
 * Used for the passphrase-wrapped key backup and any at-rest blob the client
 * seals before it reaches the server. Nonce management: a fresh random 96-bit
 * IV per encryption, stored next to the ciphertext — never reused, never
 * derived from the plaintext.
 *
 * Format: { v: 1, kdf: 'pbkdf2-sha256', kdfParams: {iterations, salt}, nonce, ct }
 * (kdf* fields appear only for passphrase-sealed envelopes.)
 */

import { fromBase64, toBase64 } from './util.js';

const subtle = globalThis.crypto?.subtle;

if (!subtle) throw new Error('Web Crypto API is required for encryption');

export const PBKDF2_ITERATIONS = 600_000; // OWASP 2023+ floor for PBKDF2-SHA256

/** Derive a 256-bit AES key from a passphrase (PBKDF2-SHA256). */
export async function deriveKey(passphrase, { salt, iterations = PBKDF2_ITERATIONS }) {
  if (typeof passphrase !== 'string' || passphrase.length < 8) {
    throw new Error('passphrase must be at least 8 characters');
  }
  const material = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Seal plaintext bytes with an AES-GCM key (fresh random nonce). */
export async function seal(key, plaintext) {
  const nonce = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plaintext);
  return { v: 1, nonce: toBase64(nonce), ct: toBase64(new Uint8Array(ct)) };
}

/** Open a seal() envelope. Throws on tampering (GCM auth tag). */
export async function open(key, envelope) {
  if (envelope?.v !== 1 || !envelope.nonce || !envelope.ct) throw new Error('malformed envelope');
  const plaintext = await subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(envelope.nonce) },
    key,
    fromBase64(envelope.ct),
  );
  return new Uint8Array(plaintext);
}

/** Seal with a passphrase: fresh salt + PBKDF2 + AES-256-GCM. */
export async function sealWithPassphrase(passphrase, plaintext, { iterations = PBKDF2_ITERATIONS } = {}) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(passphrase, { salt, iterations });
  const sealed = await seal(key, plaintext);
  return {
    ...sealed,
    kdf: 'pbkdf2-sha256',
    kdfParams: { iterations, salt: toBase64(salt) },
  };
}

/** Open a sealWithPassphrase() envelope (wrong passphrase → GCM failure). */
export async function openWithPassphrase(passphrase, envelope) {
  if (envelope?.kdf !== 'pbkdf2-sha256') throw new Error('unsupported kdf');
  const { iterations, salt } = envelope.kdfParams ?? {};
  if (!salt || !Number.isInteger(iterations) || iterations < 310_000) {
    throw new Error('weak or missing kdf parameters');
  }
  const key = await deriveKey(passphrase, { salt: fromBase64(salt), iterations });
  return open(key, envelope);
}

/** SHA-256 digest (used by safety numbers and identity pinning). */
export async function sha256(...chunks) {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk), offset);
    offset += chunk.length;
  }
  return new Uint8Array(await subtle.digest('SHA-256', merged));
}
