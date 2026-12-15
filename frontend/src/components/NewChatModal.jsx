import { useEffect, useState } from 'react';

import { useChat } from '../context/ChatContext.jsx';
import Avatar from './Avatar.jsx';
import Modal from './Modal.jsx';
import { SearchIcon, UserIcon } from './icons.jsx';

/** NewChatModal — pick a contact to start (or reopen) a conversation. */
export default function NewChatModal({ open, onClose, onStarted }) {
  const { conversations, searchContacts, startConversation } = useChat();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);

  useEffect(() => {
    let cancelled = false;
    if (!open) return undefined;
    const timer = setTimeout(() => {
      searchContacts(query).then((found) => {
        if (!cancelled) setResults(found ?? []);
      });
    }, query ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query, searchContacts]);

  async function handlePick(contactId) {
    const conversationId = await startConversation(contactId);
    onClose?.();
    if (conversationId) onStarted?.(conversationId);
  }

  return (
    <Modal open={open} onClose={onClose} title="New chat">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search contacts"
          aria-label="Search contacts"
          autoFocus
          className="h-10 w-full rounded-full border border-line bg-surface-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-soft/80 transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
        />
      </div>

      <ul className="scrollbar-slim mt-3 max-h-72 overflow-y-auto">
        {results.map((contact) => {
          const existing = conversations.some((c) => c.contactId === contact.id);
          return (
            <li key={contact.id}>
              <button
                type="button"
                onClick={() => handlePick(contact.id)}
                className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition hover:bg-surface-2"
              >
                <Avatar name={contact.name} size="sm" online={contact.online} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{contact.name}</p>
                  <p className="truncate text-xs text-ink-soft">{contact.about}</p>
                </div>
                {existing && (
                  <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-ink-soft">
                    existing
                  </span>
                )}
              </button>
            </li>
          );
        })}
        {results.length === 0 && (
          <li className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <UserIcon className="h-8 w-8 text-ink-soft" />
            <p className="text-sm text-ink-soft">No contacts match “{query}”.</p>
          </li>
        )}
      </ul>
    </Modal>
  );
}
