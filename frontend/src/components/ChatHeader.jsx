import { useNavigate } from 'react-router-dom';

import { formatLastSeen } from '../utils/format.js';
import Avatar from './Avatar.jsx';
import { ArrowLeftIcon } from './icons.jsx';

/** ChatHeader — contact identity + presence for the active conversation. */
export default function ChatHeader({ contact }) {
  const navigate = useNavigate();

  return (
    <header className="flex items-center gap-3 border-b border-line bg-surface px-4 py-2.5">
      <button
        type="button"
        onClick={() => navigate('/app')}
        aria-label="Back to conversations"
        className="-ml-1 flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition hover:bg-surface-2 hover:text-ink md:hidden"
      >
        <ArrowLeftIcon className="h-5 w-5" />
      </button>
      <Avatar name={contact.name} size="sm" online={contact.online} />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-ink">{contact.name}</p>
        <p className="truncate text-xs text-ink-soft">
          {contact.online ? (
            <span className="font-medium text-emerald-600 dark:text-emerald-400">online</span>
          ) : (
            formatLastSeen(contact.lastSeen)
          )}
        </p>
      </div>
    </header>
  );
}
