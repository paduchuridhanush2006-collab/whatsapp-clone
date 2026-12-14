import { useState } from 'react';

import { cn } from '../utils/cn.js';
import { formatTime } from '../utils/format.js';
import Modal from './Modal.jsx';
import { CheckIcon, DoubleCheckIcon, TrashIcon } from './icons.jsx';

function StatusTicks({ status }) {
  return (
    <span
      className="inline-flex items-center"
      title={status === 'read' ? 'Read' : status === 'delivered' ? 'Delivered' : 'Sent'}
    >
      {status === 'read' ? (
        <DoubleCheckIcon read className="h-3.5 w-3.5 text-sky-300" />
      ) : status === 'delivered' ? (
        <DoubleCheckIcon className="h-3.5 w-3.5 text-white/80" />
      ) : (
        <CheckIcon className="h-3.5 w-3.5 text-white/80" />
      )}
    </span>
  );
}

/** MessageBubble — one chat message (sent or received). */
export default function MessageBubble({ message, mine, onDelete }) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className={cn('group flex px-4', mine ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'relative max-w-[75%] rounded-2xl px-3 pb-1.5 pt-2 text-[15px] leading-relaxed bubble-in',
          mine
            ? 'rounded-tr-md bg-brand-strong text-white shadow-soft'
            : 'rounded-tl-md border border-line/70 bg-surface text-ink',
        )}
      >
        <p className="whitespace-pre-wrap break-words pr-1">{message.text}</p>
        <div className="mt-0.5 flex items-center justify-end gap-1">
          <span className={cn('text-[10px]', mine ? 'text-white/70' : 'text-ink-soft')}>
            {formatTime(message.sentAt)}
          </span>
          {mine && <StatusTicks status={message.status} />}
        </div>

        <button
          type="button"
          aria-label="Delete message"
          title="Delete message"
          onClick={() => setConfirmOpen(true)}
          className={cn(
            'absolute top-1 flex h-7 w-7 items-center justify-center rounded-full transition',
            mine
              ? '-left-9 text-ink-soft hover:bg-rose-500/10 hover:text-rose-500'
              : '-right-9 text-ink-soft hover:bg-rose-500/10 hover:text-rose-500',
            'opacity-0 focus-visible:opacity-100 group-hover:opacity-100',
          )}
        >
          <TrashIcon className="h-4 w-4" />
        </button>
      </div>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Delete message?">
        <p className="text-sm text-ink-soft">
          This message will be removed from your view. This cannot be undone.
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
              onDelete?.(message.id);
              setConfirmOpen(false);
            }}
            className="h-10 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition hover:bg-rose-500"
          >
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
}
