import { Link } from 'react-router-dom';

import { useAuth } from '../context/AuthContext.jsx';
import Brand from './Brand.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import { KeyIcon, LockIcon, ShieldIcon, SparkIcon } from './icons.jsx';

const POINTS = [
  {
    icon: LockIcon,
    title: 'End-to-end encrypted',
    body: 'Messages are sealed on your device — nobody else can read them.',
  },
  {
    icon: KeyIcon,
    title: 'Your keys, your device',
    body: 'Cryptographic keys never leave your browser.',
  },
  {
    icon: SparkIcon,
    title: 'Simple by design',
    body: 'Fast, focused chat. No feeds, no noise.',
  },
];

/**
 * AuthLayout — two-pane layout for the auth screens:
 * brand/value panel (desktop) + form column.
 */
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-dvh bg-canvas">
      {/* Brand panel (desktop only) */}
      <div className="relative hidden w-[44%] max-w-xl flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-strong via-brand to-accent p-10 text-white lg:flex">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(255,255,255,0.16),transparent_55%)]"
          aria-hidden="true"
        />
        <Link to="/" className="relative inline-flex items-center gap-2.5">
          <Brand markClassName="h-9 w-9" className="text-white" />
        </Link>

        <div className="relative space-y-8">
          <h2 className="max-w-sm text-3xl font-semibold leading-tight">
            Private messaging, built so no one else can read it.
          </h2>
          <ul className="space-y-5">
            {POINTS.map((p) => (
              <li key={p.title} className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                  <p.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold">{p.title}</p>
                  <p className="mt-0.5 text-sm text-white/80">{p.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative flex items-center gap-2 text-xs text-white/70">
          <ShieldIcon className="h-4 w-4" />
          Preview build · encryption activates in Phase 6
        </p>
      </div>

      {/* Form column */}
      <div className="flex min-h-dvh flex-1 flex-col">
        <header className="flex items-center justify-between px-6 py-5 lg:px-10">
          <Link to="/" className="lg:hidden">
            <Brand />
          </Link>
          <div className="ml-auto flex items-center gap-2.5">
            <ThemeToggle />
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-6 pb-12">
          <div className="w-full max-w-md fade-in">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
            {subtitle && <p className="mt-2 text-sm leading-relaxed text-ink-soft">{subtitle}</p>}
            <div className="mt-7">{children}</div>
            {footer && <div className="mt-6 text-center text-sm text-ink-soft">{footer}</div>}
          </div>
        </main>
      </div>
    </div>
  );
}

/** ModeNotice — honest banner about the active auth mode. */
export function ModeNotice({ children }) {
  const { isDemo } = useAuth();
  if (isDemo) {
    return (
      <p className="rounded-xl border border-brand/25 bg-brand-soft px-3.5 py-2.5 text-xs leading-relaxed text-brand-strong">
        {children ??
          'Demo mode — no Supabase project is connected, so accounts are simulated locally and no email is sent. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to switch to real authentication.'}
      </p>
    );
  }
  return null;
}
