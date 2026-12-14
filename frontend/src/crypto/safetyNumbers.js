/**
 * Safety numbers (Phase 6) — a verifiable fingerprint of BOTH parties'
 * identity public keys, following the Signal "safety number" idea:
 * deterministic, comparable out-of-band, and it changes when either identity
 * key changes (so key-change detection and verification share one source).
 */

import { fromBase64, toBase64 } from './util.js';
import { sha256 } from './envelope.js';

function versionedFingerprintData(identityKeyB64, stableIdentifier) {
  // 32-bit big-endian version marker + identifier + key bytes.
  const id = new TextEncoder().encode(stableIdentifier);
  const key = fromBase64(identityKeyB64);
  const out = new Uint8Array(4 + id.length + key.length);
  out.set([0, 0, 0, 1], 0);
  out.set(id, 4);
  out.set(key, 4 + id.length);
  return out;
}

/**
 * Numeric safety number for a pair of identities (order-independent).
 * Each party contributes a 30-digit fingerprint (6 groups of 5, Signal
 * style); the pair number is the two fingerprints concatenated in sorted
 * order — 60 digits in 12 groups of 5.
 */
export async function safetyNumberFor({ idA, keyA, idB, keyB }) {
  const [fpA, fpB] = await Promise.all([
    partyFingerprint(idA, keyA),
    partyFingerprint(idB, keyB),
  ]);
  const [first, second] = fpA <= fpB ? [fpA, fpB] : [fpB, fpA];
  return `${first} ${second}`;
}

async function partyFingerprint(stableIdentifier, identityKeyB64) {
  const digest = await sha256(versionedFingerprintData(identityKeyB64, stableIdentifier));
  return displayNumber(digest);
}

function displayNumber(digest) {
  // 30 bytes → 6 groups of 5 digits, derived from 5-byte chunks mod 100000.
  const groups = [];
  for (let i = 0; i + 5 <= 30; i += 5) {
    let value = 0;
    for (let j = 0; j < 5; j += 1) value = (value * 256 + digest[i + j]) % 100_000;
    groups.push(String(value).padStart(5, '0'));
  }
  return groups.join(' ');
}

/** Compare a displayed safety number against the recomputed one. */
export async function verifySafetyNumber(parties, expected) {
  const actual = await safetyNumberFor(parties);
  return actual === expected;
}

/** Stable fingerprint of a single identity key (hex) for pinning/detection. */
export async function identityFingerprint(identityKeyB64, stableIdentifier) {
  const digest = await sha256(versionedFingerprintData(identityKeyB64, stableIdentifier));
  return toBase64(digest);
}
