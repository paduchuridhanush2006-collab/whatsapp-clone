import { useState } from 'react';

import { cn } from '../utils/cn.js';
import { formatConversationTime } from '../utils/format.js';
import { useChat } from '../context/ChatContext.jsx';
import Avatar from './Avatar.jsx';
import Modal from './Modal.jsx';
import { CheckIcon, DoubleCheckIcon, TrashIcon } from './icons.jsx';

function LastMessagePreview({ message }) {
  if (!message) return <p className="text-xs italic text-ink-soft">No messages yet</p>;
  const mine = message.senderId === 'me';
  return (
    <p className="flex items-center gap-1 truncate text-xs text-ink-soft">
      {mine && (
        <span className="inline-flex shrink-0 text-brand-strong">
          {message.status === 'read' ? (
            <DoubleCheckIcon read className="h-3.5 w-3.5" />
          ) : message.status === 'delivered' ? (
            <DoubleCheckIcon className="h-3.5 w-3.5" />
          ) : (
            <CheckIcon className="h-3.5 w-3.5" />
          )}
        </span>
      )}
      <span className="truncate">{message.text}</span>
    </p>
  );
}

/** ConversationItem — one row of the conversation list. */
export default function ConversationItem({ conversation, contact, active, onSelect }) {
  const { deleteConversation } = useChat();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const lastMessage = conversation.messages[conversation.messages.length - 1] ?? null;

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(conversation.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(conversation.id);
          }
        }}
        className={cn(
          'group flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition',
          'hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50',
          active && 'bg-brand-soft hover:bg-brand-soft',
        )}
      >
        <Avatar name={contact.name} size="md" online={contact.online} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-sm font-semibold text-ink">{contact.name}</p>
            <span
              className={cn(
                'shrink-0 text-[11px]',
                conversation.unread > 0 ? 'font-semibold text-brand-strong' : 'text-ink-soft',
              )}
            >
              {lastMessage ? formatConversationTime(lastMessage.sentAt) : ''}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <LastMessagePreview message={lastMessage} />
            {conversation.unread > 0 && (
              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-strong px-1.5 text-[10px] font-bold text-white">
                {conversation.unread}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          aria-label={`Delete conversation with ${contact.name}`}
          title="Delete conversation"
          onClick={(e) => {
            e.stopPropagation();
            setConfirmOpen(true);
          }}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-soft opacity-0 transition hover:bg-rose-500/10 hover:text-rose-500 focus-visible:opacity-100 group-hover:opacity-100"
        >
          <TrashIcon className="h-4 w-4" />
        </button>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Delete conversation?"
      >
        <p className="text-sm text-ink-soft">
          This permanently removes the conversation with{' '}
          <strong className="text-ink">{contact.name}</strong> and all its
          messages from your device. This cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmOpen(false)}
            className="h-10 rounded-xl border border-line px-4 text-sm font-medium text-ink transition hover:bg-surface-2"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              deleteConversation(conversation.id);
              setConfirmOpen(false);
            }}
            className="h-10 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition hover:bg-rose-500"
          >
            Delete
          </button>
        </div>
      </Modal>
    </>
  );
}
