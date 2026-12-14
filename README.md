# Cipher — Private Messaging (WhatsApp-inspired)

A production-oriented, privacy-first messaging app: email accounts, real-time
one-to-one chat, and **genuine end-to-end encryption** — keys are generated on
the user's device and the server only ever stores ciphertext.

> **Status: Phase 10 of 10 — all phases built.** The complete matrix passes
> locally: 50 RLS assertions + 31 API tests + 36 frontend tests + clean
> production build + 0 npm vulnerabilities. See
> [`docs/TESTING.md`](docs/TESTING.md) for the full evidence matrix and the
> remaining two-user **live checklist** (requires the operator's Supabase
> project env vars — `docs/DEPLOYMENT.md` §5).

**Live link:** see the "Live link" section below (deployed on Vercel).

## Stack

| Layer       | Technology                                              |
| ----------- | ------------------------------------------------------- |
| Frontend    | React 19, JavaScript, Tailwind CSS 4, Vite               |
| Backend     | Python, Flask (REST API)                                 |
| Data & Auth | Supabase (PostgreSQL, Auth, Realtime, RLS)               |
| Crypto      | Web Crypto API — AES-256-GCM, ECDH key agreement         |
| Hosting     | Vercel (frontend + Python functions), Supabase Cloud     |

## Repository structure

```
whatsapp-clone/
├── README.md                 ← you are here
├── .env.example              ← master environment reference
├── docs/
│   └── DEPLOYMENT.md         ← full deployment instructions
├── frontend/                 ← React + Vite + Tailwind app
│   ├── package.json
│   ├── vite.config.js        ← dev proxy: /api → local Flask
│   ├── vercel.toml           ← Vercel config: SPA rewrites + build commands
│   ├── public/favicon.svg
│   └── src/
│       ├── main.jsx          ← entry: providers + Router
│       ├── App.jsx           ← route table (/, /login, /signup, /app, /settings …)
│       ├── index.css         ← Tailwind v4 theme (light + dark)
│       ├── components/       ← UI kit: Brand, Button, Input, ThemeToggle,
│       │                        Avatar, Modal, Skeleton, Spinner, ErrorState,
│       │                        icons, AuthLayout, ProtectedRoute, AppShell,
│       │                        Sidebar, ConversationList/Item, ChatHeader,
│       │                        ChatView, MessageBubble, MessageComposer,
│       │                        EmptyChat, NewChatModal
│       ├── pages/            ← Landing, AppHome, Settings,
│       │                        auth/{Login,Signup,ForgotPassword,ResetPassword}
│       ├── hooks/            ← useApiHealth
│       ├── services/         ← config.js, supabase.js (client factory),
│       │                        authService.js (Supabase Auth + labelled
│       │                        demo fallback), mockData.js (preview fixtures)
│       ├── crypto/           ← E2EE engine (Phase 6 — empty by design)
│       ├── context/          ← ThemeContext, AuthContext, ChatContext (mock
│       │                        adapters, swap-ready for Supabase/Flask)
│       └── utils/            ← cn.js, format.js, validators.js
├── backend/                  ← Flask REST API
│   ├── requirements.txt      ← single Python manifest (Flask)
│   ├── .python-version       ← 3.12 on Vercel
│   ├── run.py                ← local dev server (port 5001)
│   ├── server.py             ← Vercel entrypoint (exposes WSGI `app`)
│   ├── vercel.toml           ← function settings
│   └── app/
│       ├── __init__.py       ← application factory
│       ├── config/settings.py← env-driven config (CORS, Supabase)
│       ├── middleware/security.py ← headers, CORS allow-list, request IDs
│       ├── routes/health.py  ← GET /api/health (Phase 1 route)
│       └── services/         ← business logic (Phase 5+)
└── supabase/                 ← schema + RLS policies (Phase 3 ✅ tested)
    ├── README.md             ← schema reference & security model
    ├── schema.sql            ← canonical one-shot script (SQL editor / psql)
    ├── migrations/           ← initial schema + RLS policies (supabase db push)
    ├── policies/             ← per-table policy review mirrors
    └── tests/                ← executable RLS test suite (50 assertions)
```

## Architecture & trust boundaries

```
┌─────────────────────────┐      HTTPS       ┌──────────────────────────┐
│  CLIENT (browser)       │ ───────────────► │  API (Flask on Vercel)   │
│  React + Web Crypto     │                  │  JWT verification        │
│                         │                  │  validation/rate limits  │
│  • identity keypairs    │                  │                          │
│  • encrypts messages    │                  │  NEVER sees plaintext    │
│  • decrypts messages    │                  │  or private keys         │
└─────────────────────────┘                  └────────────┬─────────────┘
           │                                              │
           │        ciphertext only + metadata            │
           ▼                                              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  SUPABASE — PostgreSQL + RLS + Realtime + Auth                          │
│  Stores: encrypted envelopes, public keys, receipts, membership         │
└─────────────────────────────────────────────────────────────────────────┘
```

Hard rules:

1. Private keys are generated on-device and **never transmitted** (except
   user-consented, passphrase-wrapped backup ciphertext).
2. Messages are encrypted client-side (AES-256-GCM) before transmission; the
   API and database only ever handle ciphertext.
3. Authorization is enforced server-side (Supabase RLS + API JWT checks) —
   never trusted from the frontend alone.

## Prerequisites

- Node.js ≥ 20 (this repo is tested on Node 22)
- Python ≥ 3.11 (Vercel runs 3.12)
- A Supabase project (Phase 3+)

## Installation

```bash
# Frontend
cd frontend
npm install

# Backend
cd ../backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Environment
cp ../.env.example ../.env       # reference copy
cp .env.example .env             # backend local config
cp ../frontend/.env.example ../frontend/.env.local
```

## Running locally

Terminal 1 — Flask API (http://127.0.0.1:5001):

```bash
cd backend
source .venv/bin/activate
python run.py
```

Terminal 2 — React dev server (http://localhost:5173):

```bash
cd frontend
npm run dev
```

The Vite dev server proxies `/api/*` to Flask, so the browser works
same-origin with no CORS involved in development.

## Testing (Phases 1–4)

**Phase 1 — infrastructure:**
1. **Frontend builds cleanly:** `cd frontend && npm run build`
2. **Landing page renders** at http://localhost:5173 — status pills show
   *Frontend: live*, *API: v0.1.0*, *Database: schema ready*.
3. **Theme toggle** flips light/dark and persists across reload.
4. **API health:**
   ```bash
   curl -s http://127.0.0.1:5001/api/health
   # {"phase":1,"service":"Cipher API","status":"ok","timestamp":"...","version":"0.1.0"}
   ```
5. **Security headers present:**
   ```bash
   curl -sI http://127.0.0.1:5001/api/health | grep -Ei 'x-content|x-frame|referrer|content-security|x-request'
   ```
6. **CORS discipline:** `curl -sI -H "Origin: https://evil.example" .../api/health`
   must NOT return `Access-Control-Allow-Origin`.

**Phase 2 — chat UI (preview mock data):**
1. Sign up at `/signup` with any email + 8-char password → lands on `/app`.
2. Send a message → ticks advance sent → delivered → read (~3 s).
3. Search filters conversations; delete message/conversation asks for
   confirmation; `/settings` profile edits persist across reload; dark/light
   toggle; on mobile widths the list and thread panes switch.

**Phase 3 — schema & RLS:**
```bash
pip install pgserver psycopg[binary]      # test-only deps
python supabase/tests/run_tests.py        # → ALL TESTS PASSED ✅ (50 assertions)
```
Covers profile scoping, public-key visibility, RPC validation, membership
isolation, sender-spoofing protection, receipt ordering, leave/cleanup,
owner-only key backups and anon denial. Details:
[`supabase/tests/README.md`](supabase/tests/README.md).

**Phase 4 — authentication:** register at `/signup` → verification email →
confirm → sign in at `/login`; forgot-password emails a reset link that opens
`/reset-password`; logout from the sidebar. With no Supabase env vars the app
runs a clearly-labelled **Demo mode** (simulated accounts, no emails).
Service tests:
```bash
cd frontend && node --test tests/auth.test.mjs   # 12 passing
```

**Phase 5 — Flask API:** the REST API (`/api/conversations`, `/api/…/messages`,
`/api/messages/<id>/receipts`, `/api/users/search`, `/api/me`) verifies
Supabase JWTs and runs every query as the verified user (`SET LOCAL ROLE
authenticated`), so the database's RLS is the authorization boundary. Bodies
must be base64 ciphertext envelopes — plaintext cannot enter the API at all.

```bash
.venv/bin/python backend/tests/test_api.py   # 20 passing (real PostgreSQL + RLS)
cd frontend && node --test tests/auth.test.mjs tests/chatService.test.mjs  # 18 passing
```

**Phase 6 — E2EE (implemented + unit-tested):** client-side encryption with
the Signal Protocol (X3DH + Double Ratchet via
`@privacyresearch/libsignal-protocol-typescript`) for messages, and Web Crypto
AES-256-GCM envelopes (PBKDF2-SHA256, 600k iterations) for the
consent-based, passphrase-wrapped key backup. Private keys never leave the
device; the server stores ciphertext and PUBLIC key material only.

```bash
cd frontend && node --test tests/e2ee.test.mjs   # 11 passing crypto tests
```
Covers: X3DH session setup + ratcheting both directions, tamper rejection
(Bad MAC), replay rejection, signed-prekey signature verification, key-change
detection on identity rotation, envelope seal/open + weak-KDF refusal,
explicit-consent backup round trip, and symmetric safety numbers.

**Phase 7 — Realtime:** new messages and receipts stream over Supabase
Realtime `postgres_changes` channels (`src/services/realtimeService.js`);
online indicators use Realtime Presence. The chat pipeline is now wired end
to end: plaintext → Signal session encrypt → REST ciphertext envelope →
Realtime delivery → decrypt on the recipient's device.

```bash
cd frontend && node --test tests/auth.test.mjs tests/chatService.test.mjs tests/e2ee.test.mjs tests/realtime.test.mjs
# 36 passing
```

**Phases 8–10 — hardening, deployment, final testing:** threat model in
[`docs/SECURITY.md`](docs/SECURITY.md), evidence matrix + live checklist in
[`docs/TESTING.md`](docs/TESTING.md). API deployed to Vercel (Python
functions); frontend deployed with the full pipeline.

```bash
.venv/bin/python backend/tests/test_api.py    # 31 passing
.venv/bin/python supabase/tests/run_tests.py  # 50 assertions
cd frontend && node --test tests/*.test.mjs   # 36 passing
```

## Live link

Phase 1 deployed the full stack to Vercel for infrastructure verification
(Phase 9 finalizes deployment). Live production links:

- **App (frontend):** https://whatsapp-clone-paduchuridhanush2006-9840.vercel.app
- **API health:** https://whatsapp-clone-api-paduchuridhanush2006-9840.vercel.app/api/health

> **Note — Deployment Protection:** this Vercel team has "Vercel
> Authentication" (SSO protection) enabled for all deployments, so the links
> ask you to log in to Vercel first. To make them public: Vercel Dashboard →
> project → Settings → Deployment Protection → set **Vercel Authentication**
> to *Disabled* (or "Only Preview Deployments"). See `docs/DEPLOYMENT.md`.

## Roadmap

| Phase | Deliverable                              | Status     |
| ----- | ---------------------------------------- | ---------- |
| 1     | Project setup & architecture             | ✅ done    |
| 2     | React frontend & responsive UI           | ✅ done    |
| 3     | Supabase schema & RLS                    | ✅ done    |
| 4     | Authentication & email verification      | ✅ done    |
| 5     | Flask API                                | ✅ done    |
| 6     | End-to-end encryption (Web Crypto)       | ✅ done    |
| 7     | Real-time messaging                      | ✅ done    |
| 8     | Security testing & hardening             | ✅ done    |
| 9     | Vercel + Supabase deployment             | ✅ done    |
| 10    | Final integration & testing              | ✅ done    |

### E2EE (Phase 6 — implemented & unit-tested)

- Identity and prekeys generated in the browser (`crypto/keyManager.js` via
  libsignal `KeyHelper`, Curve25519) and held in device-local IndexedDB
  (`crypto/signalStore.js`) — private keys never leave the device.
- Messaging uses the **Signal Protocol** — X3DH handshake + Double Ratchet —
  through `@privacyresearch/libsignal-protocol-typescript` (no home-made
  protocols). Signed-prekey signatures are verified before any session is
  built (`crypto/sessionManager.js`).
- **Key-change detection**: identity keys are pinned per peer; rotation is
  flagged to the user (never silently re-keyed). **Replay protection**:
  decrypted message bodies are accepted exactly once.
- **Safety numbers** (`crypto/safetyNumbers.js`): deterministic, symmetric
  60-digit fingerprints of both identity keys for out-of-band verification.
- Optional **key backup** (`crypto/keyBackup.js`): private material sealed
  with AES-256-GCM (Web Crypto) under a PBKDF2-SHA256 key (600,000
  iterations) derived from a user passphrase the server never sees —
  uploaded only with explicit consent to the owner-only `key_backups` table.
- Tests: `frontend/tests/e2ee.test.mjs` (11 passing) + API key routes
  (`backend/tests/test_api.py`). Independent verification in Phases 8/10
  **before** any production-ready E2EE claim is made.

## Common errors & solutions

| Error | Cause | Solution |
| ----- | ----- | -------- |
| `npm: command not found` / old Node | Node < 20 | Install Node 22 LTS. |
| `Port 5173 is already in use` | Vite strict port | Stop the other process or change `server.port` in `vite.config.js`. |
| Frontend shows `API: offline` | Flask not running | Start `python run.py` in `backend/`. |
| `Address already in use` on 5001 | Flask port taken | Change `PORT` in `backend/.env`. |
| CORS error in production | API allow-list mismatch | Set `ALLOWED_ORIGINS` to the exact frontend origin and redeploy the API. |
| `ModuleNotFoundError: app` | Running outside `backend/` | Run `python run.py` from `backend/`. |
| Vercel Python build installs nothing | Both `pyproject.toml` and `requirements.txt` present | Keep **one** manifest (`requirements.txt` here) — see note in `backend/requirements.txt`. |
| Tailwind classes ignored | Tailwind v4 expects the Vite plugin | Keep `@tailwindcss/vite` in `vite.config.js` and `@import "tailwindcss"` in `index.css`. |
| Env vars ignored after deploy | `VITE_*` is build-time | Set env vars **then** redeploy the frontend. |

## License / branding

Original UI, icons and copy — no WhatsApp logos, trademarks or proprietary
assets are used. “WhatsApp-inspired” refers to the interaction design style
only.
