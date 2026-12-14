# Deployment Guide — Cipher

Target stack: **frontend on Vercel**, **API on Vercel Python Functions**,
**database/auth/realtime on Supabase Cloud**. This guide covers the full
process; the live link produced in Phase 1 is listed in the root README.

## 0. Prerequisites

- Node.js ≥ 20 and npm
- Python ≥ 3.11 (3.12 on Vercel)
- A Supabase account (Phase 3+)
- A Vercel account with the CLI (`npm i -g vercel`) or dashboard access

## 1. Repository layout on Vercel

The repo is a monorepo deployed as **two Vercel projects** (the documented
pattern for a JS frontend + Python API monorepo):

| Vercel project         | Root directory | Framework | Serves                     |
| ---------------------- | -------------- | --------- | -------------------------- |
| `whatsapp-clone`       | `frontend/`    | Vite      | React SPA                  |
| `whatsapp-clone-api`   | `backend/`     | Flask     | Flask API (WSGI function)  |

Each project has its own `vercel.json`, dependency manifest and URL. The SPA
rewrites all routes to `index.html`; the API is a single Python Function
(auto-detected from `backend/server.py` exposing `app`).

## 2. Deploy the API first

```bash
cd backend
vercel                      # link/create project "whatsapp-clone-api"
vercel --prod
```

Settings (dashboard or `vercel.json`):

- Root directory: `backend`
- Framework preset: Flask (auto-detected from `requirements.txt` + `server.py`)
- Python version: `3.12` (from `.python-version`)
- Environment variables (Production):
  - `APP_ENV=production`
  - `ALLOWED_ORIGINS=https://whatsapp-clone.vercel.app,https://whatsapp-clone-*.vercel.app`
  - `SUPABASE_URL`, `SUPABASE_JWT_SECRET` (Phase 4+)

Verify: `curl https://whatsapp-clone-api.vercel.app/api/health` returns JSON.

## 3. Deploy the frontend

```bash
cd frontend
vercel                      # link/create project "whatsapp-clone"
vercel --prod
```

Settings:

- Root directory: `frontend`
- Framework preset: Vite (build `vite build`, output `dist`)
- Environment variables (Production):
  - `VITE_API_BASE_URL=https://whatsapp-clone-api.vercel.app/api`

> `VITE_*` variables are **build-time** — set them *before* the build, or
> redeploy after changing them.

## 4. Wire CORS both ways

1. Frontend calls the API at `VITE_API_BASE_URL` (absolute URL in production).
2. API must allow the frontend origin in `ALLOWED_ORIGINS` (exact origin or
   a `...-*.vercel.app` prefix entry for deployment previews). After editing
   env vars, redeploy the API so all instances pick them up.

## 5. Supabase (Phase 3+)

1. Create a project at https://supabase.com (region close to your users).
2. Apply `supabase/schema.sql` (SQL editor or `supabase db push`).
3. Enable Email auth + confirmations (Auth → Providers → Email).
4. Copy **Project URL** and **anon key** → frontend env (`VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`, added in Phase 4).
5. Copy the **JWT secret** → API env (`SUPABASE_JWT_SECRET`).
   Never expose the service-role key anywhere in frontend code.

## 6. Security checklist for every deploy

- [ ] HTTPS only (Vercel provides TLS; HSTS enabled by the API).
- [ ] No secrets in frontend env beyond the public anon key.
- [ ] CORS allow-list contains only real origins.
- [ ] RLS enabled on every table before any client can connect.
- [ ] Supabase email confirmations enabled.
- [ ] Production error messages contain no internals (API returns generic
      error bodies; details go to server logs only).

## 7. Alternative Python hosting (if ever needed)

Vercel's Python runtime runs this Flask app as a WSGI function and is verified
for this stack. If a dedicated backend host is ever preferred, the same code
runs unchanged on **Render**, **Railway**, **Fly.io** or **Google Cloud Run**
(gunicorn + `server:app`). No code changes required beyond the platform's
start command.
