import { useEffect, useMemo, useRef } from 'react';

import { useChat } from '../context/ChatContext.jsx';
import { cn } from '../utils/cn.js';
import { formatDayLabel } from '../utils/format.js';
import ChatHeader from './ChatHeader.jsx';
import MessageBubble from './MessageBubble.jsx';
import MessageComposer from './MessageComposer.jsx';
import { MessageSkeleton } from './Skeleton.jsx';

function sameDay(a, b) {
  const d1 = a instanceof Date ? a : new Date(a);
  const d2 = b instanceof Date ? b : new Date(b);
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

/** ChatView — the active conversation: header, message list, composer. */
export default function ChatView({ conversation, contact }) {
  const { sendMessage, deleteMessage, selectConversation, status } = useChat();
  const bottomRef = useRef(null);
  const count = conversation.messages.length;

  // Opening a conversation clears unread state.
  useEffect(() => {
    selectConversation(conversation.id);
  }, [conversation.id, selectConversation]);

  // Keep the newest message in view.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [count, conversation.id]);

  const groups = useMemo(() => {
    const result = [];
    let currentDay = null;
    for (const message of conversation.messages) {
      const day = message.sentAt;
      if (!currentDay || !sameDay(currentDay, day)) {
        currentDay = day;
        result.push({ type: 'divider', id: `div-${message.id}`, label: formatDayLabel(day) });
      }
      result.push({ type: 'message', id: message.id, message });
    }
    return result;
  }, [conversation.messages]);

  return (
    <section className="flex h-full min-h-0 flex-1 flex-col bg-canvas">
      <ChatHeader contact={contact} />

      <div className="scrollbar-slim min-h-0 flex-1 overflow-y-auto py-4">
        {status === 'loading' ? (
          <MessageSkeleton />
        ) : groups.length === 0 ? (
          <div className="flex h-full items-center justify-center px-8 text-center">
            <p className="max-w-xs text-sm leading-relaxed text-ink-soft">
              This is the beginning of your conversation with{' '}
              <strong className="text-ink">{contact.name}</strong>. Say hello —
              only the two of you can read what is written here.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {groups.map((item) =>
              item.type === 'divider' ? (
                <div key={item.id} className="flex justify-center py-2.5">
                  <span className="rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-ink-soft shadow-soft">
                    {item.label}
                  </span>
                </div>
              ) : (
                <MessageBubble
                  key={item.id}
                  message={item.message}
                  mine={item.message.senderId === 'me'}
                  onDelete={(messageId) => deleteMessage(conversation.id, messageId)}
                />
              ),
            )}
            <div ref={bottomRef} className="h-1" aria-hidden="true" />
          </div>
        )}
      </div>

      <MessageComposer onSend={(text) => sendMessage(conversation.id, text)} />
    </section>
  );
}

/** Decorative quiet-chat background texture (subtle radial glow). */
export function ChatBackdrop() {
  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-0',
        'bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.06),transparent_55%)]',
      )}
      aria-hidden="true"
    />
  );
}
