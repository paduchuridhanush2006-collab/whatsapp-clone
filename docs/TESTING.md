# Cipher — Testing & Verification Matrix

**Phase 10 of 10 — final integration & testing.** This is the single source
of truth for what has been tested, how, and what remains for the live
environment. Every number below comes from a suite that runs in the repo.

## 1. How to run everything

```bash
# Database security (50 assertions, real PostgreSQL via pgserver)
.venv/bin/python supabase/tests/run_tests.py

# Flask API (31 tests, real PostgreSQL + real RLS + real JWTs)
.venv/bin/python backend/tests/test_api.py

# Frontend (36 tests: auth 12, chat service 6, E2EE 11, realtime/model 7)
cd frontend && node --test tests/auth.test.mjs tests/chatService.test.mjs \
                       tests/e2ee.test.mjs tests/realtime.test.mjs

# Production build
cd frontend && npm run build

# Dependency audit
cd frontend && npm audit          # 0 vulnerabilities (Phase 8)
```

Last full local matrix (Phase 10): **RLS 50/50 ✅ · API 31/31 ✅ · frontend
36/36 ✅ · build clean ✅ · py_compile clean ✅ · npm audit 0 ✅**

## 2. Requirement → evidence matrix

| Requirement | Where it is implemented | Test evidence |
| --- | --- | --- |
| Register / verify email / login / logout | `services/authService.js` (Supabase Auth), pages/auth/* | auth.test.mjs (12): verification flow, error mapping, sign-out |
| Forgot + reset password | `sendPasswordReset`, `ResetPassword` recovery-session guard | auth.test.mjs: recovery redirect, PASSWORD_RECOVERY handling |
| No plaintext password storage | Supabase Auth only | auth.test.mjs: demo store never contains passwords |
| 1:1 real-time text chat | API + Realtime + ChatContext | realtime.test.mjs (7) + API tests + live checklist §4 |
| Timestamps | `sent_at`/`created_at` columns, UI formatting | API round-trip tests |
| Sent / delivered / read | `message_receipts` + monotonic trigger + UI ticks | API: recipient-only, monotonic (read→delivered 422) |
| Online indicators | Realtime Presence (`realtimeService.subscribePresence`) | realtime.test.mjs: presence sync excludes self |
| Unread counts | `conversation_members.unread_count`, ChatContext | ChatContext live path + UI |
| Search | `/api/users/search` + conversation filter | API tests: results, empty, SQL-injection inert, 422 limits |
| Delete conversations/messages | leave (cascade) / sender-delete | API tests: leave cascade, delete-own-only |
| Empty/loading/error states | components (Skeleton, ErrorState, EmptyChat) | build + demo UI |
| **E2EE: AES-256-GCM, nonce mgmt** | `crypto/envelope.js` (fresh 96-bit IV/encryption) | e2ee.test.mjs: round trip, tamper → reject, weak-KDF refused |
| **E2EE: well-reviewed protocol** | Signal Protocol (X3DH + Double Ratchet), libsignal port | e2ee.test.mjs: session both directions, Bad MAC on tamper |
| **Forward secrecy** | Double Ratchet per-message key evolution | e2ee.test.mjs ratchet test (type 3 → type 1 chain) |
| **Replay protection** | `sessionManager.decrypt` one-accept-per-body | e2ee.test.mjs: `ReplayError` |
| **Private keys device-only** | `crypto/signalStore.js` (IndexedDB) | e2ee.test.mjs: public payload contains no private bytes |
| **Secure key backup + consent** | `crypto/keyBackup.js` PBKDF2 600k + AES-GCM | e2ee.test.mjs: consent error, round trip, wrong passphrase |
| **Key-change detection** | pinned identities + `changed` flag + safety numbers | e2ee.test.mjs: rotation flagged; safety numbers key-sensitive |
| Flask never sees plaintext/private keys | ciphertext-only API contract | API test: plaintext body → 422, never stored |
| DB stores ciphertext + metadata only | `messages` table (no body column) | RLS suite S5 + API tests + schema comments |
| Strict RLS (UUIDs, FKs, timestamps, indexes) | supabase/migrations/* | RLS suite: 50 assertions, all personas |
| Input validation | `services/validation.py` | API tests: 422s, enums, bounds, UUID checks |
| Rate limiting | `middleware/rate_limit.py` | API test: 429 + Retry-After |
| Restricted CORS / secure headers | `middleware/security.py` | API tests: allow-list, nosniff/DENY/CSP/HSTS |
| XSS/CSRF/injection protection | parameterized SQL, envelope charset, React escaping | API tests: XSS/SQL payloads refused; injection inert |
| No secrets in frontend | VITE_ public vars only | code review + .env.example docs |
| Never trust frontend for authorization | JWT `sub` + RLS-as-boundary (`SET LOCAL ROLE`) | API tests: cross-tenant reads empty, writes 403, spoofed receipts blocked |
| Multi-user isolation | personas alice/bob/carol | RLS suite S1–S9 + API isolation tests |
| Mobile responsive | Tailwind responsive layout (Phase 2) | manual live checklist §4 |
| DB admin cannot read plaintext | nothing to read: ciphertext-only columns | "DB admin" test in API suite (reads DB directly: only envelopes) |

## 3. Deployment verification (Phase 9/10)

- **API** `https://whatsapp-clone-api-paduchuridhanush2006-9840.vercel.app`
  — deployment `dpl_FpMnjo3S4suTkWq5y729GRKtzs5G`, READY + PROMOTED.
  `/api/health` is public; every other route requires a Supabase JWT.
- **App** `https://whatsapp-clone-paduchuridhanush2006-9840.vercel.app`
- Required env (user-provided; see `docs/DEPLOYMENT.md` §5):
  frontend `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`;
  backend `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `DATABASE_URL`, `ALLOWED_ORIGINS`.
  Until the Supabase values are set, the app runs its labelled **Demo mode**
  and data routes answer 503 — by design, not a bug.

## 4. Live two-user checklist (run after Supabase env is configured)

1. Two browsers (or one normal + one private window): register **alice@…**
   and **bob@…**; confirm each email link; sign in.
2. Alice: New chat → search "bob" → send "hello E2EE".
3. Bob sees the message appear in real time (< 1s); ticks: sent → delivered → read.
4. Bob replies; both sides see full history on reload (decrypted locally).
5. Online indicator shows both online; close Bob's tab → indicator flips.
6. Alice deletes her message → disappears for both; Bob leaves the
   conversation → it vanishes; Alice leaves → row gone (check via SQL).
7. Key backup: Settings → enable backup with a passphrase; reset browser
   storage; restore with the passphrase → sessions continue; wrong
   passphrase fails.
8. Key change: register bob2 on a second device profile with the same name;
   verify the key-change warning + safety-number mismatch flow.
9. Security spot checks: `curl` a conversation endpoint without a token →
   401; with a wrong-user token → empty/403; `npm audit` clean.

## 5. Known limitations (also in docs/SECURITY.md §8)

Metadata is visible to the server operator; replay state is per-device
(rate limits per instance); one-time prekeys are not used (signed-prekey
X3DH variant); the app remains a preview build until the live checklist is
completed by the operator.
