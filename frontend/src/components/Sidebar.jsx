import Brand from './Brand.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import Input from './Input.jsx';

function SearchIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" strokeLinecap="round" />
    </svg>
  );
}

function ChatBubbleIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" {...props}>
      <path
        d="M4 6.5A3.5 3.5 0 0 1 7.5 3h9A3.5 3.5 0 0 1 20 6.5v6a3.5 3.5 0 0 1-3.5 3.5H11l-4.6 3.4a.7.7 0 0 1-1.1-.56V16h-.3A3.5 3.5 0 0 1 4 12.5Z"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Sidebar — conversation list column of the messaging shell.
 *
 * Phase 1 renders the structure and empty states only; real conversations,
 * search and unread counts are wired in Phases 5 and 7.
 */
export default function Sidebar() {
  return (
    <aside className="flex h-full w-full flex-col border-r border-line bg-surface md:w-[360px] md:shrink-0">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <Brand />
        <ThemeToggle />
      </header>

      <div className="px-4 py-3">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <Input
            type="search"
            placeholder="Search conversations"
            className="h-10 rounded-full bg-surface-2 pl-9"
            disabled
            title="Search arrives in Phase 2"
          />
        </div>
      </div>

      <div className="flex items-center justify-between px-5 pb-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-soft">
          Conversations
        </h2>
        <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand-strong">
          Phase 2
        </span>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand-strong">
          <ChatBubbleIcon className="h-7 w-7" />
        </div>
        <p className="text-sm font-medium text-ink">No conversations yet</p>
        <p className="text-xs leading-relaxed text-ink-soft">
          Your private chats will appear here. Chat history is only readable by
          you and the people you message.
        </p>
      </div>
    </aside>
  );
}
