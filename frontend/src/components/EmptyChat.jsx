import { LockIcon, ShieldIcon } from './icons.jsx';

/** EmptyChat — shown where the thread would be when no conversation is open. */
export default function EmptyChat() {
  return (
    <section className="flex h-full flex-1 flex-col items-center justify-center gap-4 bg-canvas px-8 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-brand-soft text-brand-strong">
        <LockIcon className="h-10 w-10" />
      </div>
      <h2 className="text-xl font-semibold text-ink">Welcome to Cipher</h2>
      <p className="max-w-sm text-sm leading-relaxed text-ink-soft">
        Select a conversation from the list, or start a new one. Messages are
        private to you and your contact — no one else can read them.
      </p>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
        {['Text messaging', 'Real-time delivery', 'Read receipts'].map((label) => (
          <span
            key={label}
            className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink-soft"
          >
            {label}
          </span>
        ))}
      </div>
      <p className="mt-2 flex items-center gap-1.5 rounded-full bg-brand-soft px-3.5 py-1.5 text-[11px] font-medium text-brand-strong">
        <ShieldIcon className="h-3.5 w-3.5" />
        End-to-end encryption activates in Phase 6 — not in this preview build.
      </p>
    </section>
  );
}
