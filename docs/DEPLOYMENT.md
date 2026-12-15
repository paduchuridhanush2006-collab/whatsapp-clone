# Cipher — Deployment Guide

This document records how the app is deployed **today**: two Vercel projects (frontend + API) and a Supabase project, with every setting and the exact commands. All configuration is env-driven — no hard-coded secrets or endpoints.

**Last updated:** 2026-12-14 (Phase 9 complete — all ten phases deployed).

## 1. Current deployment status

| Piece | URL | Deployment | State |
|---|---|---|---|
| **Frontend (app + landing)** | https://whatsapp-clone-paduchuridhanush2006-9840.vercel.app | `dpl_5h19MBCZg5wzwLMxofjAA8kD1uRM` | ✅ READY · PROMOTED · production |
| **Backend API** | https://whatsapp-clone-api-paduchuridhanush2006-9840.vercel.app | `dpl_FpMnjo3S4suTkWq5y729GRKtzs5G` | ✅ READY · PROMOTED · production |
| **Database & Auth** | (supabase.com dashboard) | Supabase project (Tier 0: hosted) | ⏳ schema + RLS authored & tested — needs provisioning |
| **Repo** | https://github.com/paduchuridhanush2006-collab/whatsapp-clone | branch `arena/a9fabc53-whatsapp-clone` | PR #3 tracks Phases 4–10 |

Extra stable aliases: `whatsapp-clone-delta-jet.vercel.app` (frontend), `whatsapp-clone-api-brown.vercel.app` (API).

## 2. Architecture (what is deployed where)

```
Browser (React SPA + Signal E2EE)
   ├── static frontend  ──→ Vercel project "whatsapp-clone"      (prj_RzQ9R3rLJZG5tAbyWyqEpMcuACPo)
   │                        vercel.toml: vite build, SPA rewrites
   ├── REST calls /api  ──→ Vercel project "whatsapp-clone-api"  (prj_bKB5Y5Wjo5RaGxo8e3lao6UVswzC)
   │                        Flask (server.py: app), Python 3.12, src/-prefixed tree
   └── Supabase SDK     ──→ Supabase: Auth + Postgres (RLS) + Realtime
```

- The frontend calls the API via `VITE_API_BASE_URL` (e.g. `https://whatsapp-clone-api-paduchuridhanush2006-9840.vercel.app/api`).
- The API verifies Supabase HS256 JWTs and talks to Postgres with per-request claims (`set local role authenticated`), so **RLS enforces authorization in the database**.
- Messages are end-to-end encrypted in the browser (Signal Protocol); the server only stores ciphertext envelopes.

## 3. Vercel project settings

### Frontend (`whatsapp-clone`)

| Setting | Value |
|---|---|
| Framework preset | Vite |
| Install command | from `vercel.toml` (materializes package.json, `npm install`) |
| Build command | `npm run build` |
| Output directory | `dist` |
| SPA fallback | `vercel.toml` rewrite `/(.*)` → `/index.html` |

`vercel.toml` also pins dependencies (React, react-router-dom, @supabase/supabase-js, @privacyresearch/libsignal-protocol-typescript).

### API (`whatsapp-clone-api`)

| Setting | Value |
|---|---|
| Runtime | Python 3.12 (`.python-version`) |
| Entry | `server.py` exposing top-level `app` (WSGI) |
| Manifest | `requirements.txt` (Flask 3.1.3, PyJWT 2.15.1, psycopg 3.3.10) |
| Limits | `MAX_CONTENT_LENGTH` 64 KB; rate limiting in `app/middleware/rate_limit.py` |

The API tree is uploaded with `src/`-prefixed paths (the function entrypoint is `src/server.py`).

## 4. Environment variables checklist (action required — see §5)

| Variable | Where | Set? | Purpose |
|---|---|---|---|
| `APP_ENV` | API project | ✅ already set | `production` |
| `ALLOWED_ORIGINS` | API project | ✅ already set | CORS allowlist |
| `VITE_API_BASE_URL` | Frontend project | ✅ already set | API base, e.g. `https://whatsapp-clone-api-paduchuridhanush2006-9840.vercel.app/api` |
| `SUPABASE_URL` | API project | ⏳ **you must set** | Supabase project URL |
| `SUPABASE_JWT_SECRET` | API project | ⏳ **you must set** (secret) | JWT HMAC secret from Supabase Auth settings |
| `DATABASE_URL` | API project | ⏳ **you must set** (secret) | Postgres connection string (Supabase pooler) |
| `VITE_SUPABASE_URL` | Frontend project | ⏳ **you must set** | Supabase project URL (public) |
| `VITE_SUPABASE_ANON_KEY` | Frontend project | ⏳ **you must set** | Supabase anon key (public by design — RLS is the boundary) |

## 5. Deploying the Supabase backend

1. Create a project at https://supabase.com.
2. In **SQL Editor**, run in order: `supabase/migrations/0001_init.sql`, `supabase/migrations/0002_indexes.sql`.
3. Nothing else to run: `supabase/policies/*.sql` are review mirrors of migration 0002 (the canonical source, see `supabase/policies/README.md`). If you prefer a single paste, `supabase/schema.sql` is the concatenation of both migrations.
4. Copy the **Project URL**, **anon key**, **JWT secret** (Auth → JWT settings) and the **connection string** (Settings → Database) into the env checklist above (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `DATABASE_URL`).
5. In **Auth → URL configuration**, add `https://whatsapp-clone-paduchuridhanush2006-9840.vercel.app/**` as a redirect/allowed URL.

## 6. Deploying the frontend (Vercel)

```bash
# from repo root
cd frontend
npm ci
npm run build         # emits dist/
vercel deploy --prod  # or push to the tracked branch
```

Config lives in `frontend/vercel.toml` (build, SPA rewrites, dependency manifest). Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL` in the Vercel project → Settings → Environment Variables, then redeploy.

## 7. Deploying the API (Vercel)

```bash
# from repo root
cd backend
vercel deploy --prod
```

`server.py` exposes the Flask `app` for the Python runtime; `requirements.txt` is the install manifest. Set `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `DATABASE_URL`, `ALLOWED_ORIGINS`, `APP_ENV` in the project settings. Health check: `GET /api/health`.

## 8. Updating the deployments

The deployments are file-upload based. Re-uploading the full tree (frontend 58 files / API 20 files) via the project's deployment pipeline publishes a new production deployment; unchanged files are referenced by content hash. Verify with `GET /api/health` (API) and the landing page status pills (frontend).

## 9. Security checklist

- [x] All secrets in environment variables (never committed)
- [x] `DATABASE_URL` uses the connection pooler; Supabase RLS is the authorization boundary (50-assertion test suite)
- [x] CORS `ALLOWED_ORIGINS` restricted to the frontend origin
- [x] API rate limits (60 req/min/IP) + JWT verification on every `/api` route
- [x] HTTPS everywhere (Vercel TLS)
- [x] Deployment Protection login wall can be toggled per project (Settings → Deployment Protection)
- [ ] Set the five pending env vars from §4 (operator step)

## 10. Troubleshooting

- **`503` from API data routes** — `SUPABASE_URL`/`DATABASE_URL`/`SUPABASE_JWT_SECRET` are not set on the API project (the API stays up but data access reports `service unavailable`).
- **Login/signup missing in the app** — `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` are not set; the frontend runs in labelled Demo mode.
- **CORS errors** — include the frontend origin in `ALLOWED_ORIGINS` on the API project.
- **SPA route 404s** — the `vercel.toml` rewrite must map `/(.*)` → `/index.html`.
- **API 401 everywhere** — the Supabase JWT secret rotated; update `SUPABASE_JWT_SECRET`.
