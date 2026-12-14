# Cipher — Private Messaging (WhatsApp-inspired)

A production-oriented, privacy-first messaging app: email accounts, real-time
one-to-one chat, and **genuine end-to-end encryption** — keys are generated on
the user's device and the server only ever stores ciphertext.

> **Status: Phase 1 of 10 — Project setup & architecture.** This is an honest
> preview build: the UI shell, tooling and infrastructure are live, but
> accounts, messaging and encryption are **not yet enabled**. The app will not
> be described as end-to-end encrypted until the implementation exists (Phase 6)
> and passes independent testing (Phases 8 and 10).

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
│       ├── main.jsx          ← entry: ThemeProvider + Router
│       ├── App.jsx           ← route table
│       ├── index.css         ← Tailwind v4 theme (light + dark)
│       ├── components/       ← Brand, Button, Input, ThemeToggle,
│       │                        AppShell, Sidebar, ChatArea
│       ├── pages/            ← Landing, ShellPreview (auth pages: Phase 2/4)
│       ├── hooks/            ← useApiHealth (more in later phases)
│       ├── services/         ← config.js (API base URL); API client: Phase 5
│       ├── crypto/           ← E2EE engine (Phase 6 — empty by design)
│       ├── context/          ← ThemeContext (AuthContext: Phase 4)
│       └── utils/            ← cn.js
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
└── supabase/                 ← schema + RLS policies (Phase 3)
    ├── README.md             ← planned schema & policy principles
    ├── migrations/
    └── policies/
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

## Testing Phase 1

1. **Frontend builds cleanly:** `cd frontend && npm run build`
2. **Landing page renders** at http://localhost:5173 — status pills show
   *Frontend: live*, *API: v0.1.0*, *Database: Phase 3*.
3. **Theme toggle** flips light/dark and persists across reload.
4. **Shell preview** at http://localhost:5173/app shows the two-pane
   messaging layout with empty states and disabled composer.
5. **API health:**
   ```bash
   curl -s http://127.0.0.1:5001/api/health
   # {"phase":1,"service":"Cipher API","status":"ok","timestamp":"...","version":"0.1.0"}
   ```
6. **Security headers present:**
   ```bash
   curl -sI http://127.0.0.1:5001/api/health | grep -Ei 'x-content|x-frame|referrer|content-security|x-request'
   ```
7. **CORS discipline:** `curl -sI -H "Origin: https://evil.example" .../api/health`
   must NOT return `Access-Control-Allow-Origin`.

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
| 1     | Project setup & architecture             | ✅ current |
| 2     | React frontend & responsive UI           | planned    |
| 3     | Supabase schema & RLS                    | planned    |
| 4     | Authentication & email verification      | planned    |
| 5     | Flask API                                | planned    |
| 6     | End-to-end encryption (Web Crypto)       | planned    |
| 7     | Real-time messaging                      | planned    |
| 8     | Security testing & hardening             | planned    |
| 9     | Vercel + Supabase deployment             | planned    |
| 10    | Final integration & testing              | planned    |

### E2EE plan (Phase 6 — not yet implemented)

- Identity keys (X25519/ECDSA-equivalents) generated via the **Web Crypto API**
  in the browser; private keys held in non-extractable IndexedDB storage.
- Handshake/ratchet implemented with a **maintained, well-reviewed Signal
  Protocol implementation** (no home-made protocols). Session keys derived via
  HKDF; messages sealed with **AES-256-GCM** with unique nonces per message.
- Public keys published to Supabase; **safety numbers** for contact
  verification; automatic **key-change detection** with user warnings.
- Optional key backup: private keys wrapped with a user passphrase
  (Argon2id/PBKDF2 + AES-256-GCM) — only with explicit user consent.
- Replay protection via per-session message counters; forward secrecy via
  ratcheting session keys.
- Independent verification in Phases 8/10 (unit tests, ciphertext-only DB
  assertions, two-browser end-to-end tests) **before** any E2EE claim is made.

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
