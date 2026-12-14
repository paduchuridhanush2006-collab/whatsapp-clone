/**
 * Phase 6 E2EE tests — run with:  node --test frontend/tests/
 *
 * Exercises the REAL Signal Protocol implementation
 * (@privacyresearch/libsignal-protocol-typescript — X3DH + Double Ratchet)
 * between two simulated devices, plus the Web Crypto AES-256-GCM envelope,
 * passphrase key backup, replay protection, key-change detection and safety
 * numbers. fake-indexeddb supplies IndexedDB in Node.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';

import { generateIdentityBundle, publicKeyPayload, installIdentity } from '../src/crypto/keyManager.js';
import { createSignalStore } from '../src/crypto/signalStore.js';
import { createSessionManager, KeyChangeError, ReplayError } from '../src/crypto/sessionManager.js';
import {
  deriveKey,
  openWithPassphrase,
  sealWithPassphrase,
  PBKDF2_ITERATIONS,
} from '../src/crypto/envelope.js';
import { exportKeyBackup, restoreKeyBackup, ConsentRequiredError } from '../src/crypto/keyBackup.js';
import { safetyNumberFor, verifySafetyNumber } from '../src/crypto/safetyNumbers.js';

const ALICE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BOB_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

let deviceCounter = 0;

/** Create a "device": fresh store + installed identity + session manager. */
async function makeDevice(userId) {
  const store = createSignalStore(`test-${(deviceCounter += 1)}`);
  const bundle = await generateIdentityBundle();
  await installIdentity(store, bundle);
  return { userId, store, bundle, manager: createSessionManager(store, userId) };
}

test('e2ee: public key payload contains no private key material', async () => {
  const { bundle } = await makeDevice(ALICE_ID);
  const payload = publicKeyPayload(bundle);
  const privB64 = Buffer.from(new Uint8Array(bundle.identityKeyPair.privKey)).toString('base64');
  const spkPrivB64 = Buffer.from(new Uint8Array(bundle.signedPreKey.keyPair.privKey)).toString('base64');
  assert.ok(payload.identity_key.length >= 40);
  assert.ok(!JSON.stringify(payload).includes(privB64), 'identity private key must not be exported');
  assert.ok(!JSON.stringify(payload).includes(spkPrivB64), 'signed prekey private key must not be exported');
});

test('e2ee: X3DH session + Double Ratchet messages round-trip both ways', async () => {
  const alice = await makeDevice(ALICE_ID);
  const bob = await makeDevice(BOB_ID);

  const pin = await alice.manager.processPeerKeys(BOB_ID, publicKeyPayload(bob.bundle));
  assert.equal(pin.changed, false); // first contact, nothing pinned yet

  const m1 = await alice.manager.encrypt(BOB_ID, 'first secret');
  assert.ok(!m1.body.includes('first secret'), 'wire body must be ciphertext');
  assert.equal(await bob.manager.decrypt(ALICE_ID, m1), 'first secret');

  // Initiator keeps sending prekey messages until the peer replies (type 3),
  // then the ratchet switches to type 1 — both must decrypt.
  const m2 = await alice.manager.encrypt(BOB_ID, 'second secret');
  assert.equal(await bob.manager.decrypt(ALICE_ID, m2), 'second secret');

  const m3 = await bob.manager.encrypt(ALICE_ID, 'reply secret');
  assert.equal(await alice.manager.decrypt(BOB_ID, m3), 'reply secret');

  const m4 = await alice.manager.encrypt(BOB_ID, 'ratcheted');
  assert.equal(m4.type, 1);
  assert.equal(await bob.manager.decrypt(ALICE_ID, m4), 'ratcheted');
});

test('e2ee: tampered ciphertext is rejected (Bad MAC)', async () => {
  const alice = await makeDevice(ALICE_ID);
  const bob = await makeDevice(BOB_ID);
  await alice.manager.processPeerKeys(BOB_ID, publicKeyPayload(bob.bundle));
  await bob.manager.processPeerKeys(ALICE_ID, publicKeyPayload(alice.bundle));
  const m = await alice.manager.encrypt(BOB_ID, 'do not modify');
  await bob.manager.decrypt(ALICE_ID, m);

  const m2 = await alice.manager.encrypt(BOB_ID, 'do not modify 2');
  const tamperedBody = m2.body.slice(0, 10) + (m2.body[10] === 'A' ? 'B' : 'A') + m2.body.slice(11);
  await assert.rejects(() => bob.manager.decrypt(ALICE_ID, { type: m2.type, body: tamperedBody }));
});

test('e2ee: replayed messages are rejected', async () => {
  const alice = await makeDevice(ALICE_ID);
  const bob = await makeDevice(BOB_ID);
  await alice.manager.processPeerKeys(BOB_ID, publicKeyPayload(bob.bundle));
  const m = await alice.manager.encrypt(BOB_ID, 'only once');
  await bob.manager.decrypt(ALICE_ID, m);
  await assert.rejects(() => bob.manager.decrypt(ALICE_ID, m), ReplayError);
});

test('e2ee: invalid signed-prekey signature rejects the bundle', async () => {
  const alice = await makeDevice(ALICE_ID);
  const bob = await makeDevice(BOB_ID);
  const keys = publicKeyPayload(bob.bundle);
  keys.signed_prekey_signature = keys.signed_prekey_signature.replace(/^./, (c) => (c === 'A' ? 'B' : 'A'));
  await assert.rejects(() => alice.manager.processPeerKeys(BOB_ID, keys), /invalid key bundle/);
});

test('e2ee: key-change detection flags rotated identity keys', async () => {
  const alice = await makeDevice(ALICE_ID);
  const bobV1 = await makeDevice(BOB_ID);
  await alice.manager.processPeerKeys(BOB_ID, publicKeyPayload(bobV1.bundle));
  const bobV2 = await makeDevice(BOB_ID); // same user id, NEW keys
  const result = await alice.manager.processPeerKeys(BOB_ID, publicKeyPayload(bobV2.bundle));
  assert.equal(result.changed, true, 'rotated identity key must be flagged');
});

test('envelope: AES-256-GCM seal/open round trip; wrong key and tampering fail', async () => {
  const sealed = await sealWithPassphrase('correct horse battery staple', new TextEncoder().encode('private key material'));
  assert.equal(sealed.kdf, 'pbkdf2-sha256');
  assert.ok(sealed.nonce && sealed.ct);
  const opened = await openWithPassphrase('correct horse battery staple', sealed);
  assert.equal(new TextDecoder().decode(opened), 'private key material');

  await assert.rejects(() => openWithPassphrase('wrong passphrase!!', sealed));
  const tampered = { ...sealed, ct: sealed.ct.slice(0, -4) + (sealed.ct.endsWith('AAAA') ? 'BBBB' : 'AAAA') };
  await assert.rejects(() => openWithPassphrase('correct horse battery staple', tampered));
});

test('envelope: weak kdf parameters are refused', async () => {
  const sealed = await sealWithPassphrase('correct horse battery staple', new TextEncoder().encode('x'), {
    iterations: 310_000,
  });
  assert.equal(sealed.kdfParams.iterations, 310_000);
  const weakened = {
    ...sealed,
    kdfParams: { ...sealed.kdfParams, iterations: 1000 },
  };
  await assert.rejects(() => openWithPassphrase('correct horse battery staple', weakened), /weak/);
});

test('key backup: requires explicit consent and round-trips through a fresh device', async () => {
  const device = await makeDevice(ALICE_ID);
  await assert.rejects(
    () => exportKeyBackup(device.store, 'backup passphrase 123', { consent: false }),
    ConsentRequiredError,
  );

  const payload = await exportKeyBackup(device.store, 'backup passphrase 123', { consent: true });
  assert.equal(payload.kdf, 'pbkdf2-sha256');
  assert.equal(payload.kdf_params.iterations, PBKDF2_ITERATIONS);
  assert.ok(!payload.wrapped_key_ciphertext.includes('privKey'), 'blob must be sealed');

  // Restoring on a NEW device store recovers the identity keys.
  const fresh = createSignalStore(`test-${(deviceCounter += 1)}`);
  await restoreKeyBackup(fresh, payload, 'backup passphrase 123');
  assert.deepEqual(
    await fresh.getIdentityKeyPair(),
    await device.store.getIdentityKeyPair(),
    'identity key pair must survive the backup round trip',
  );

  await assert.rejects(() => restoreKeyBackup(createSignalStore(`test-${(deviceCounter += 1)}`), payload, 'not the passphrase'));
});

test('safety numbers: deterministic, symmetric, and key-sensitive', async () => {
  const alice = await makeDevice(ALICE_ID);
  const bob = await makeDevice(BOB_ID);
  const partiesFor = (a, b) => ({
    idA: a.userId,
    keyA: Buffer.from(new Uint8Array(a.bundle.identityKeyPair.pubKey)).toString('base64'),
    idB: b.userId,
    keyB: Buffer.from(new Uint8Array(b.bundle.identityKeyPair.pubKey)).toString('base64'),
  });

  const ab = await safetyNumberFor(partiesFor(alice, bob));
  const ba = await safetyNumberFor(partiesFor(bob, alice));
  assert.equal(ab, ba, 'both sides must compute the same number');
  assert.match(ab, /^(\d{5} ){11}\d{5}$/, '60 digits in 12 groups of 5');

  const bobRotated = await makeDevice(BOB_ID);
  const rotated = await safetyNumberFor(partiesFor(alice, bobRotated));
  assert.notEqual(ab, rotated, 'safety number must change when a key changes');

  assert.equal(await verifySafetyNumber(partiesFor(alice, bob), ab), true);
  assert.equal(await verifySafetyNumber(partiesFor(alice, bob), rotated), false);
});

test('deriveKey rejects short passphrases', async () => {
  await assert.rejects(() => deriveKey('short', { salt: new Uint8Array(16) }), /at least 8/);
});
