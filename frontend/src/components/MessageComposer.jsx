import { useRef, useState } from 'react';

import { SendIcon } from './icons.jsx';

/** MessageComposer — text input with Enter-to-send, Shift+Enter for newline. */
export default function MessageComposer({ onSend, disabled = false }) {
  const [text, setText] = useState('');
  const textareaRef = useRef(null);

  function submit() {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  }

  function autoGrow() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }

  return (
    <footer className="border-t border-line bg-surface px-4 py-3">
      <div className="mx-auto flex max-w-3xl items-end gap-2.5">
        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          disabled={disabled}
          placeholder={disabled ? 'Messaging unavailable' : 'Type a message'}
          aria-label="Message text"
          onChange={(e) => {
            setText(e.target.value);
            autoGrow();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          className="scrollbar-slim max-h-[132px] min-h-[44px] flex-1 resize-none rounded-2xl border border-line bg-surface-2 px-4 py-2.5 text-[15px] leading-relaxed text-ink placeholder:text-ink-soft/80 transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:opacity-60"
        />
        <button
          type="button"
          onClick={submit}
          disabled={disabled || !text.trim()}
          aria-label="Send message"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-strong text-white transition hover:brightness-110 disabled:pointer-events-none disabled:opacity-40"
        >
          <SendIcon className="h-5 w-5" />
        </button>
      </div>
    </footer>
  );
}
