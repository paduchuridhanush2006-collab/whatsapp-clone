import { useMemo, useState } from 'react';

import { useChat } from '../context/ChatContext.jsx';
import ConversationItem from './ConversationItem.jsx';
import ErrorState from './ErrorState.jsx';
import { ChatIcon, SearchIcon } from './icons.jsx';
import { ConversationSkeleton } from './Skeleton.jsx';

/** ConversationList — searchable list of the user's conversations. */
export default function ConversationList({ activeId, onSelect }) {
  const { status, error, conversations, contacts, retry } = useChat();
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const withContacts = conversations.map((conversation) => ({
      conversation,
      contact: contacts.find((c) => c.id === conversation.contactId) ?? {
        id: conversation.contactId,
        name: 'Unknown contact',
        online: false,
      },
    }));
    const q = query.trim().toLowerCase();
    if (!q) return withContacts;
    return withContacts.filter(
      ({ conversation, contact }) =>
        contact.name.toLowerCase().includes(q) ||
        conversation.messages.some((m) => m.text.toLowerCase().includes(q)),
    );
  }, [conversations, contacts, query]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Search */}
      <div className="px-4 py-2.5">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations"
            aria-label="Search conversations"
            className="h-10 w-full rounded-full border border-transparent bg-surface-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-soft/80 transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
          />
        </div>
      </div>

      {/* States */}
      {status === 'loading' && <ConversationSkeleton />}

      {status === 'error' && (
        <ErrorState
          title="Could not load conversations"
          message={error ?? 'An unexpected error occurred.'}
          onRetry={retry}
        />
      )}

      {status === 'ready' && rows.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-strong">
            {query ? <SearchIcon className="h-6 w-6" /> : <ChatIcon className="h-6 w-6" />}
          </div>
          <p className="text-sm font-medium text-ink">
            {query ? 'No matching conversations' : 'No conversations yet'}
          </p>
          <p className="text-xs leading-relaxed text-ink-soft">
            {query
              ? 'Try a different name or keyword.'
              : 'Start a new chat from the button above — your private conversations will appear here.'}
          </p>
        </div>
      )}

      {status === 'ready' && rows.length > 0 && (
        <div className="scrollbar-slim min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {rows.map(({ conversation, contact }) => (
            <ConversationItem
              key={conversation.id}
              conversation={conversation}
              contact={contact}
              active={conversation.id === activeId}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}
