import { useNavigate } from 'react-router-dom';

import { useAuth } from '../context/AuthContext.jsx';
import Avatar from './Avatar.jsx';
import ConversationList from './ConversationList.jsx';
import { PlusIcon, SettingsIcon } from './icons.jsx';

/** Sidebar — conversation column of the messaging shell. */
export default function Sidebar({ activeId, onNewChat }) {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <aside className="flex h-full w-full flex-col border-r border-line bg-surface md:w-[360px] md:shrink-0">
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <button
          type="button"
          onClick={() => navigate('/settings')}
          aria-label="Open profile and settings"
          className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2.5 transition hover:bg-surface-2"
        >
          <Avatar name={user?.name ?? 'You'} size="sm" />
          <span className="text-sm font-semibold text-ink">Chats</span>
        </button>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={onNewChat}
            aria-label="Start a new chat"
            title="New chat"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition hover:bg-surface-2 hover:text-ink"
          >
            <PlusIcon className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            aria-label="Settings"
            title="Settings"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition hover:bg-surface-2 hover:text-ink"
          >
            <SettingsIcon className="h-5 w-5" />
          </button>
        </div>
      </header>

      <ConversationList
        activeId={activeId}
        onSelect={(id) => navigate(`/app/c/${id}`)}
      />
    </aside>
  );
}
