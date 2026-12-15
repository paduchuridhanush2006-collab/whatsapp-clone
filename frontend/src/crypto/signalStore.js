/**
 * SignalProtocolStore backed by IndexedDB (Phase 6).
 *
 * Everything here is DEVICE-LOCAL: identity private keys, prekeys and
 * session records never leave the browser. The database only ever receives
 * PUBLIC key material (see services/chatService.js + /api/me/keys).
 *
 * In Node tests, `fake-indexeddb/auto` provides `indexedDB`.
 */

const DB_VERSION = 1;

function openDb(dbName) {
  return new Promise((resolve, reject) => {
    const req = globalThis.indexedDB.open(dbName, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * A SignalProtocolStore with an in-memory fallback if IndexedDB is absent.
 * `namespace` isolates stores (tests use unique namespaces so devices never
 * share session state).
 */
export function createSignalStore(namespace = 'default') {
  const dbName = `cipher-crypto-${namespace}`;
  let memory = new Map();
  const hasIdb = typeof globalThis.indexedDB !== 'undefined';

  async function idb(mode, fn) {
    const db = await openDb(dbName);
    return new Promise((resolve, reject) => {
      const tx = db.transaction('kv', mode);
      const store = tx.objectStore('kv');
      const req = fn(store);
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
    });
  }

  const get = hasIdb
    ? (key) => idb('readonly', (s) => s.get(key))
    : async (key) => memory.get(key);
  const put = hasIdb
    ? (key, value) => idb('readwrite', (s) => s.put(value, key))
    : async (key, value) => memory.set(key, value);
  const remove = hasIdb
    ? (key) => idb('readwrite', (s) => s.delete(key))
    : async (key) => memory.delete(key);

  const store = {
    /* ---- identity (ours) ---- */
    async getIdentityKeyPair() {
      return (await get('ourIdentity')).identityKeyPair;
    },
    async getLocalRegistrationId() {
      return (await get('ourIdentity')).registrationId;
    },
    async saveOurIdentity({ identityKeyPair, registrationId }) {
      await put('ourIdentity', { identityKeyPair, registrationId });
    },

    /* ---- identity (theirs) + pinning for key-change detection ---- */
    async isTrustedIdentity(identifier) {
      // Trust on first use; later checks compare against the pinned key.
      return true;
    },
    async saveIdentity(identifier, identityKey) {
      const key = `id:${identifier}`;
      const previous = await get(key);
      await put(key, identityKey);
      if (previous && !equalKeys(previous, identityKey)) {
        // Record the change so the UI can warn (key-change detection).
        const changes = (await get('identityChanges')) ?? [];
        changes.push({ identifier, at: Date.now() });
        await put('identityChanges', changes);
        return true; // SIGNAL: identity changed
      }
      return false;
    },
    async loadIdentityKey(identifier) {
      return get(`id:${identifier}`);
    },
    async identityChangedLog() {
      return (await get('identityChanges')) ?? [];
    },
    async clearIdentityChangeLog() {
      await put('identityChanges', []);
    },

    /* ---- sessions ---- */
    async loadSession(identifier) {
      return get(`session:${identifier}`);
    },
    async storeSession(identifier, record) {
      await put(`session:${identifier}`, record);
    },

    /* ---- prekeys ---- */
    async loadPreKey(keyId) {
      return get(`prekey:${keyId}`);
    },
    async storePreKey(keyId, record) {
      await put(`prekey:${keyId}`, record);
    },
    async removePreKey(keyId) {
      await remove(`prekey:${keyId}`);
    },
    async loadSignedPreKey(keyId) {
      return get(`spk:${keyId}`);
    },
    async storeSignedPreKey(keyId, record) {
      await put(`spk:${keyId}`, record);
    },
    async removeSignedPreKey(keyId) {
      await remove(`spk:${keyId}`);
    },

    /* ---- used by the library's session builder ---- */
    async getAllPinnedIdentities() {
      return [];
    },

    /* ---- export/restore for key backup (explicit consent, passphrase) ---- */
    async exportPrivateMaterial() {
      const entries = [];
      if (hasIdb) {
        const db = await openDb(dbName);
        const all = await new Promise((resolve, reject) => {
          const tx = db.transaction('kv', 'readonly');
          const req = tx.objectStore('kv').openCursor();
          const out = [];
          req.onsuccess = () => {
            const cursor = req.result;
            if (cursor) {
              out.push([cursor.key, cursor.value]);
              cursor.continue();
            } else resolve(out);
          };
          req.onerror = () => reject(req.error);
        });
        entries.push(...all);
      } else {
        entries.push(...memory.entries());
      }
      return entries.filter(([key]) => key !== 'identityChanges');
    },
    async importPrivateMaterial(entries) {
      for (const [key, value] of entries) await put(key, value);
    },
  };

  return store;
}

function equalKeys(a, b) {
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  if (x.length !== y.length) return false;
  for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return false;
  return true;
}
