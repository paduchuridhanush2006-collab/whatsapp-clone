import { cn } from '../utils/cn.js';

function LockIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...props}>
      <rect x="5" y="10.5" width="14" height="10" rx="3" />
      <path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" strokeLinecap="round" />
      <circle cx="12" cy="15.4" r="1.15" fill="currentColor" stroke="none" />
    </svg>
  );
}

function SendIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M4.5 12 20 4.5 15.6 20l-3.4-6.2L4.5 12Z" strokeLinejoin="round" />
      <path d="M12.2 13.8 20 4.5" strokeLinecap="round" />
    </svg>
  );
}

function InfoIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5" strokeLinecap="round" />
      <circle cx="12" cy="8.2" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * ChatArea — main conversation pane of the messaging shell.
 *
 * Phase 1 ships the empty chat screen (a real requirement) and the composer
 * structure. Message bubbles, delivery receipts and encryption status arrive
 * in Phases 5–7.
 */
export default function ChatArea() {
  return (
    <section className="flex h-full min-h-[420px] flex-1 flex-col bg-canvas">
      {/* Conversation header (empty until a chat is selected) */}
      <header className="flex items-center gap-3 border-b border-line bg-surface px-5 py-3.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-2 text-ink-soft">
          <LockIcon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-semibold text-ink">No conversation selected</p>
          <p className="text-xs text-ink-soft">Pick a chat to start messaging</p>
        </div>
      </header>

      {/* Empty chat screen */}
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-brand-soft text-brand-strong">
          <LockIcon className="h-10 w-10" />
        </div>
        <h2 className="text-xl font-semibold text-ink">Welcome to Cipher</h2>
        <p className="max-w-sm text-sm leading-relaxed text-ink-soft">
          Select a conversation from the list, or start a new one. Messages are
          private to you and your contact — no one else can read them.
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          <span className={cn('rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink-soft')}>
            Text messaging
          </span>
          <span className={cn('rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink-soft')}>
            Real-time delivery
          </span>
          <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink-soft">
            Read receipts
          </span>
        </div>
      </div>

      {/* Composer (disabled until messaging is implemented) */}
      <footer className="border-t border-line bg-surface px-5 py-4">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <input
            type="text"
            disabled
            placeholder="Messaging arrives in Phase 2…"
            aria-label="Message input (disabled in Phase 1 preview)"
            className="h-11 flex-1 rounded-2xl border border-line bg-surface-2 px-4 text-sm text-ink placeholder:text-ink-soft/70"
          />
          <button
            type="button"
            disabled
            aria-label="Send message (disabled in Phase 1 preview)"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-strong text-white opacity-50"
          >
            <SendIcon className="h-5 w-5" />
          </button>
        </div>
        <p className="mx-auto mt-2.5 flex max-w-3xl items-center gap-1.5 text-[11px] text-ink-soft">
          <InfoIcon className="h-3.5 w-3.5" />
          End-to-end encryption is being implemented in Phase 6 and is not
          active in this preview build.
        </p>
      </footer>
    </section>
  );
}
