import { Link } from 'react-router-dom';

import Brand, { BrandMark } from '../components/Brand.jsx';
import Button from '../components/Button.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import useApiHealth from '../hooks/useApiHealth.js';
import { cn } from '../utils/cn.js';

/* ---------------------------------------------------------------- icons */

function ShieldIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...props}>
      <path d="M12 3 20 6v6c0 5.2-3.4 8.6-8 10-4.6-1.4-8-4.8-8-10V6Z" strokeLinejoin="round" />
      <path d="m8.6 12 2.3 2.3 4.5-4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function KeyIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...props}>
      <circle cx="8.5" cy="8.5" r="4.5" />
      <path d="m12 12 7.5 7.5M16.5 16.5l2-2M14 14l1.5-1.5" strokeLinecap="round" />
    </svg>
  );
}

function BoltIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...props}>
      <path d="M13 2 5 13.5h5.5L11 22l8-11.5h-5.5Z" strokeLinejoin="round" />
    </svg>
  );
}

function UsersIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...props}>
      <circle cx="9" cy="8.5" r="3.5" />
      <path d="M3.5 19.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5" strokeLinecap="round" />
      <circle cx="16.8" cy="9.5" r="2.6" />
      <path d="M16 14.6c2.6.2 4.5 2 4.5 4.6" strokeLinecap="round" />
    </svg>
  );
}

function FingerPrintIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...props}>
      <path d="M6 11a6 6 0 0 1 12 0" strokeLinecap="round" />
      <path d="M8.5 12.5a3.5 3.5 0 0 1 7 0v2" strokeLinecap="round" />
      <path d="M12 12.8v5.2" strokeLinecap="round" />
      <path d="M5.5 16.5c.6 1.7 1.2 2.8 2 3.8M18.5 16.5c-.6 1.7-1.2 2.8-2 3.8" strokeLinecap="round" />
      <path d="M9.8 15v4.2M14.2 15v4.2" strokeLinecap="round" />
    </svg>
  );
}

function SparkIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...props}>
      <path d="M12 3.5 13.8 9l5.5 1.8-5.5 1.8L12 18.5l-1.8-5.9L4.7 10.8 10.2 9Z" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" {...props}>
      <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* --------------------------------------------------------------- data */

const FEATURES = [
  {
    icon: ShieldIcon,
    title: 'True end-to-end encryption',
    body: 'Messages are encrypted on your device with AES-256-GCM before they ever leave the browser. The server stores ciphertext only.',
  },
  {
    icon: KeyIcon,
    title: 'Keys stay on your devices',
    body: 'Cryptographic identity keys are generated in your browser with the Web Crypto API. Private keys are never transmitted or stored server-side.',
  },
  {
    icon: BoltIcon,
    title: 'Real-time messaging',
    body: 'Instant one-to-one chat with live delivery, typing-free simplicity, sent/delivered/read receipts and online presence.',
  },
  {
    icon: UsersIcon,
    title: 'Secure accounts',
    body: 'Email registration, verification and password recovery handled by Supabase Auth. The app never stores plaintext passwords.',
  },
  {
    icon: FingerPrintIcon,
    title: 'Verifiable identities',
    body: 'Safety numbers let you verify contacts, and key-change detection warns you if a contact’s identity keys ever change.',
  },
  {
    icon: SparkIcon,
    title: 'Simple and focused',
    body: 'Text messaging done right: fast, clean, dark and light themes. No feeds, no payments, no distractions.',
  },
];

const ROADMAP = [
  { n: 1, name: 'Project setup & architecture', state: 'done' },
  { n: 2, name: 'React frontend & responsive UI', state: 'done' },
  { n: 3, name: 'Supabase schema & RLS', state: 'done' },
  { n: 4, name: 'Authentication & email verification', state: 'done' },
  { n: 5, name: 'Flask API', state: 'done' },
  { n: 6, name: 'End-to-end encryption', state: 'done' },
  { n: 7, name: 'Real-time messaging', state: 'done' },
  { n: 8, name: 'Security testing & hardening', state: 'done' },
  { n: 9, name: 'Vercel & Supabase deployment', state: 'done' },
  { n: 10, name: 'Final integration & testing', state: 'done' },
];

const STATE_STYLES = {
  done: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  current: 'bg-brand-strong text-white',
  planned: 'bg-surface-2 text-ink-soft',
};

const STATE_LABELS = {
  done: 'Done',
  current: 'In progress',
  planned: 'Planned',
};

/* ------------------------------------------------------------- pieces */

function StatusPill({ label, status, detail }) {
  const dot =
    status === 'ok'
      ? 'bg-emerald-500'
      : status === 'checking'
        ? 'bg-amber-400 animate-pulse'
        : 'bg-rose-500';
  return (
    <div className="flex items-center gap-2.5 rounded-full border border-line bg-surface px-4 py-2">
      <span className={cn('h-2 w-2 rounded-full', dot)} />
      <span className="text-xs font-medium text-ink">{label}</span>
      <span className="text-xs text-ink-soft">{detail}</span>
    </div>
  );
}

function ChatMock() {
  return (
    <div className="relative mx-auto w-full max-w-[340px] rounded-[28px] border border-line bg-surface p-5 shadow-soft rise-in">
      <div className="flex items-center gap-2.5 border-b border-line pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand-strong">
          A
        </div>
        <div>
          <p className="text-sm font-semibold text-ink">Amina</p>
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400">online</p>
        </div>
        <span className="ml-auto rounded-full bg-brand-soft px-2.5 py-1 text-[10px] font-semibold text-brand-strong">
          E2E encrypted
        </span>
      </div>
      <div className="flex flex-col gap-2.5 py-4">
        <div className="max-w-[78%] rounded-2xl rounded-tl-md bg-surface-2 px-3.5 py-2.5 text-sm text-ink">
          Hey! Is this app actually private?
          <span className="mt-1 block text-right text-[10px] text-ink-soft">10:24</span>
        </div>
        <div className="ml-auto max-w-[80%] rounded-2xl rounded-tr-md bg-brand-strong px-3.5 py-2.5 text-sm text-white">
          Every message is encrypted on your device. The server only sees ciphertext.
          <span className="mt-1 block text-right text-[10px] text-white/70">10:25 ✓✓</span>
        </div>
        <div className="max-w-[70%] rounded-2xl rounded-tl-md bg-surface-2 px-3.5 py-2.5 text-sm text-ink">
          Love it 🔒
          <span className="mt-1 block text-right text-[10px] text-ink-soft">10:25</span>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- page */

export default function Landing() {
  const { status: apiStatus, data: apiData } = useApiHealth();

  return (
    <div className="min-h-dvh">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-line/70 bg-canvas/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Brand />
          <nav className="hidden items-center gap-7 text-sm font-medium text-ink-soft md:flex">
            <a href="#features" className="transition hover:text-ink">Features</a>
            <a href="#architecture" className="transition hover:text-ink">Architecture</a>
            <a href="#roadmap" className="transition hover:text-ink">Roadmap</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Button as={Link} to="/app" size="sm">
              Open preview
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.14),transparent_60%)]" />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-16 md:grid-cols-2 md:pt-20">
          <div className="fade-in">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-brand-strong">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-strong" />
              Preview build · Phase 10 of 10 · all phases complete
            </span>
            <h1 className="mt-6 text-4xl font-semibold leading-[1.08] tracking-tight text-ink md:text-[3.4rem]">
              Private messaging,
              <span className="block bg-gradient-to-r from-brand-strong to-accent bg-clip-text text-transparent">
                built so no one else can read it.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">
              Cipher is a WhatsApp-inspired chat app with genuine end-to-end
              encryption. Keys are generated on your devices, messages are
              encrypted before they leave your browser, and the server only ever
              stores ciphertext.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button as={Link} to="/app" size="lg">
                Explore the app preview
                <ArrowIcon className="h-4 w-4" />
              </Button>
              <Button as="a" href="#architecture" variant="secondary" size="lg">
                View architecture
              </Button>
            </div>
            <div className="mt-8 flex flex-wrap gap-2.5">
              <StatusPill
                label="Frontend"
                status="ok"
                detail="live"
              />
              <StatusPill
                label="API"
                status={apiStatus}
                detail={
                  apiStatus === 'ok'
                    ? `v${apiData?.version ?? '?'}`
                    : apiStatus === 'checking'
                      ? 'checking…'
                      : 'offline'
                }
              />
              <StatusPill label="Database" status="checking" detail="schema ready" />
            </div>
          </div>
          <ChatMock />
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-t border-line bg-surface/50 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-3xl font-semibold tracking-tight text-ink">
            Privacy by design, not by promise
          </h2>
          <p className="mt-3 max-w-2xl text-ink-soft">
            Every feature is built around one principle: only you and the person
            you’re talking to can read your messages.
          </p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="group rounded-2xl border border-line bg-surface p-6 transition hover:border-brand/40 hover:shadow-soft"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand-strong transition group-hover:bg-brand-strong group-hover:text-white">
                  <f.icon className="h-5.5 w-5.5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-ink">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Architecture */}
      <section id="architecture" className="border-t border-line py-20">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-3xl font-semibold tracking-tight text-ink">
            Architecture &amp; trust boundaries
          </h2>
          <p className="mt-3 max-w-2xl text-ink-soft">
            Three tiers, one hard rule: plaintext and private keys never leave
            the client.
          </p>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              {
                tier: 'Client',
                tech: 'React · Tailwind · Web Crypto',
                points: [
                  'Generates identity & session keys',
                  'Encrypts before sending, decrypts on receipt',
                  'Private keys never leave the device',
                ],
              },
              {
                tier: 'API',
                tech: 'Flask · Vercel Python Functions',
                points: [
                  'Verifies Supabase JWTs only',
                  'Validates & rate-limits requests',
                  'Never receives plaintext or private keys',
                ],
              },
              {
                tier: 'Data',
                tech: 'Supabase · Postgres · RLS',
                points: [
                  'Stores ciphertext + minimal metadata',
                  'Row Level Security scopes every row',
                  'Realtime delivers ciphertext instantly',
                ],
              },
            ].map((col) => (
              <div key={col.tier} className="rounded-2xl border border-line bg-surface p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-strong">
                  {col.tier}
                </p>
                <p className="mt-1.5 text-sm font-medium text-ink">{col.tech}</p>
                <ul className="mt-4 space-y-2.5">
                  {col.points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-sm text-ink-soft">
                      <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-8 rounded-2xl border border-line bg-surface-2/60 p-5 text-sm leading-relaxed text-ink-soft">
            <strong className="text-ink">Honest status:</strong> all ten
            phases are built. End-to-end encryption (Signal Protocol: X3DH +
            Double Ratchet) is implemented and passed its security test
            suites (11 crypto tests + 31 API tests + 50 RLS assertions). The
            two-user live checklist in docs/TESTING.md is the remaining
            operator step before any production-ready claim.
          </p>
        </div>
      </section>

      {/* Roadmap */}
      <section id="roadmap" className="border-t border-line bg-surface/50 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-3xl font-semibold tracking-tight text-ink">
            Build roadmap
          </h2>
          <p className="mt-3 max-w-2xl text-ink-soft">
            The build follows ten phases. Each phase is tested before the next
            begins.
          </p>
          <ol className="mt-10 grid gap-3 sm:grid-cols-2">
            {ROADMAP.map((phase) => (
              <li
                key={phase.n}
                className={cn(
                  'flex items-center gap-4 rounded-2xl border bg-surface px-5 py-4',
                  phase.state === 'current'
                    ? 'border-brand/50 shadow-soft'
                    : 'border-line',
                )}
              >
                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                    STATE_STYLES[phase.state],
                  )}
                >
                  {phase.n}
                </span>
                <span className="flex-1 text-sm font-medium text-ink">
                  {phase.name}
                </span>
                <span
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide',
                    phase.state === 'current'
                      ? 'bg-brand-soft text-brand-strong'
                      : 'bg-surface-2 text-ink-soft',
                  )}
                >
                  {STATE_LABELS[phase.state]}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-line py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 px-5 md:flex-row">
          <div className="flex items-center gap-3">
            <BrandMark className="h-8 w-8" />
            <div>
              <p className="text-sm font-semibold text-ink">Cipher</p>
              <p className="text-xs text-ink-soft">
                Preview build · all 10 phases complete · E2EE under live verification
              </p>
            </div>
          </div>
          <p className="max-w-md text-center text-xs leading-relaxed text-ink-soft md:text-right">
            An original, WhatsApp-inspired private messenger. No third-party
            logos or trademarks are used. Built with React, Flask, Supabase and
            Vercel.
          </p>
        </div>
      </footer>
    </div>
  );
}
