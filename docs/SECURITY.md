# Cipher — Security Design & Testing

**Status: Phase 8 of 10 (security hardening & testing).** This document
describes what is implemented and tested. Nothing here is described as
"audited" — the independent verification checklist lives in Phase 10
(`docs/TESTING.md`).

## 1. Threat model

| Adversary | Goal | Defense |
| --- | --- | --- |
| Passive server/DB reader | Read message contents | Client-side E2EE: the database stores only ciphertext envelopes; plaintext never reaches the server |
| Malicious/compromised API | Read plaintext, forge identity | The API receives only ciphertext + verified JWT claims; it cannot decrypt; identity comes from the JWT `sub`, never from request bodies |
| Another user (authenticated) | Read/modify others' rows | Strict Row Level Security on every table (23 policies, 50 assertions); API queries run **as the user** (`SET LOCAL ROLE authenticated`) so RLS is the boundary, not app code |
| Network attacker (on-path) | Tamper with messages | AES-GCM / Signal MACs reject tampered ciphertext ("Bad MAC"); TLS + HSTS at the platform layer |
| Replay attacker | Re-resend captured ciphertext | Per-session replay protection (a decrypted body is accepted exactly once); idempotent `client_message_id` sends |
| Key-compromise attacker | Impersonate a contact after key rotation | Identity pinning + key-change detection; safety numbers for out-of-band verification; Double Ratchet limits the window (post-compromise security) |
| Brute-force / abuse | Credential stuffing, flooding | Supabase Auth (passwords never touch our code), API rate limiting (429 + Retry-After), strict input validation, 64 KB body cap |

Out of scope (by design and by the task constraints): metadata privacy from
the Supabase operator (who talks to whom is visible to the server), device
compromise (an owned browser reads plaintext), group chat (1:1 only), media.

## 2. Encryption design

### Messaging — the Signal Protocol (not invented here)

- **Library:** `@privacyresearch/libsignal-protocol-typescript`
  (X3DH + Double Ratchet, Curve25519/HKDF/AES-CBC+HMAC), integrated in
  `frontend/src/crypto/sessionManager.js`.
- **Handshake:** X3DH over the peer's published identity key + signed prekey.
  The signed-prekey **signature is verified inside `SessionBuilder`** before
  any session state is written; invalid bundles are rejected.
- **Forward secrecy + post-compromise security:** the Double Ratchet rotates
  message keys per message and re-ratchets per reply.
- **Tamper detection:** authenticated encryption — modified ciphertext fails
  with "Bad MAC" (tested).
- **Replay protection:** `sessionManager.decrypt` accepts each message body
  exactly once per device session (`ReplayError`, tested).
- **Key-change detection:** peer identity keys are pinned; rotation returns
  `changed: true` and is logged (`signalStore.identityChangedLog`) so the UI
  can warn. **Safety numbers** (`crypto/safetyNumbers.js`) are deterministic,
  symmetric 60-digit fingerprints of both identity keys for out-of-band
  verification (tested).

### At-rest blobs & key backup — Web Crypto AES-256-GCM

- Envelope format `{v, nonce, ct}` with a **fresh random 96-bit nonce per
  encryption** (`crypto/envelope.js`).
- **Key backup** (`crypto/keyBackup.js`): private key material is sealed with
  AES-256-GCM under a PBKDF2-SHA256 key (**600,000 iterations**) derived from
  a user passphrase **the server never sees**. Upload happens only with
  **explicit consent** (`ConsentRequiredError` otherwise). Weak KDF
  parameters (< 310,000 iterations) are refused on restore. The
  `key_backups` table is strictly owner-only (RLS).

### Key handling rules

- Private keys are generated in the browser and live in device-local
  IndexedDB (`crypto/signalStore.js`). They are never transmitted, never
  logged, never included in API payloads (`publicKeyPayload` exports the
  PUBLIC half only — tested).
- The database tables store **public** key material
  (`user_public_keys`, append-only history with `key_version`) and
  **wrapped** backup blobs only.

## 3. Server-side authorization (RLS is the boundary)

- Every API request verifies a Supabase HS256 JWT (`services/auth.py`):
  required claims `sub`, `role=authenticated`, `exp`; `anon` tokens refused.
  Tokens are accepted **only** via the `Authorization: Bearer` header
  (query/body tokens are ignored — tested).
- The DB layer (`services/db.py`) runs each request in a transaction with
  `SET LOCAL ROLE authenticated` + `request.jwt.claims` — the API executes
  with the caller's rights, so a bug in a route cannot out-scope the user.
  Cross-tenant reads return empty sets; cross-tenant writes fail with RLS
  errors mapped to 403 (tested).
- Conversations are created **only** via the `create_direct_conversation()`
  SECURITY DEFINER RPC (validated inputs, no direct inserts).
- Receipts: sender cannot fabricate them (API check + RLS); status is
  monotonic (`read` → `delivered` rejected by trigger — tested).

## 4. Input validation & abuse resistance

- `services/validation.py`: UUID regexes, base64-envelope charset + length
  bounds (matches DB CHECK constraints), enum checks, search-query limits.
- **Plaintext cannot enter the message pipeline:** non-base64 bodies
  (spaces, HTML, SQL fragments) are refused with 422 before any DB access
  (tested). Injection payloads in search are parameterized (tested).
- Body size cap 64 KB (`MAX_CONTENT_LENGTH`) → 413 (tested).
- Rate limiting per IP + route class (`middleware/rate_limit.py`): 429 with
  `Retry-After` (tested). In-memory by design for one instance; swap for
  Redis when scaling out.
- Uniform JSON errors; internals never leak (generic 500s, exception details
  logged server-side only).

## 5. Transport & browser hardening

- Security headers on every API response: `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, restrictive CSP
  (`default-src 'none'`), `Permissions-Policy`, HSTS (tested).
- CORS: strict allow-list; disallowed origins receive **no** CORS headers
  (tested). Configure `ALLOWED_ORIGINS` per environment.
- Frontend: React escapes rendered text by default (XSS); no `dangerouslySetInnerHTML`;
  no secrets in the bundle — only the public `VITE_SUPABASE_URL`/`ANON_KEY`
  (RLS protects data; the service-role key never ships).

## 6. Secrets & configuration

| Secret | Where it lives | Never |
| --- | --- | --- |
| Supabase service-role key | Supabase/server env only | frontend, git, logs |
| `SUPABASE_JWT_SECRET` | backend env (Vercel project env) | frontend, git, logs |
| `DATABASE_URL` (pooled) | backend env | frontend, git, logs |
| User passwords | Supabase Auth only | our code, our DB, logs |
| Message plaintext | sender/recipient devices (memory) | server, DB, logs |
| Private keys / backup passphrase | device (IndexedDB / user memory) | server, DB, logs |

## 7. Dependency posture

- `frontend/`: `npm audit` — **0 vulnerabilities** (checked at Phase 8; the
  tree is small: React, react-router, supabase-js, libsignal port).
- `backend/`: three pinned runtime deps (`Flask==3.1.3`, `PyJWT==2.15.1`,
  `psycopg[binary]==3.3.10`), all current stable releases at time of writing.
- Crypto is **not** hand-rolled: Signal Protocol via the published
  TypeScript port; AES/PBKDF2 via the platform Web Crypto API.

## 8. Known limitations (honest)

- Metadata (who talks to whom, when, message sizes) is visible to the server
  operator — standard for this architecture.
- One-time prekeys are not used (the Phase 3 schema publishes identity +
  signed prekeys); sessions rely on signed prekeys + the ratchet. This is
  the documented X3DH-without-OPK variant.
- Replay state is per-device-session (in-memory). Cross-restart replay of an
  entire session is prevented by the ratchet, not by this list.
- Rate limiting is per-instance; multi-instance deployments need a shared
  store (Redis).
- Security **claims** in the product UI stay conservative until the Phase 10
  verification matrix is complete.
