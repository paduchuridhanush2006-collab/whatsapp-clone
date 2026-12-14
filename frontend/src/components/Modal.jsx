import { useEffect } from 'react';

import { cn } from '../utils/cn.js';
import { XIcon } from './icons.jsx';

/**
 * Modal — accessible dialog with backdrop, Escape-to-close and click-outside.
 */
export default function Modal({ open, onClose, title, children, className, labelledBy }) {
  useEffect(() => {
    if (!open) return undefined;
    function onKey(e) {
      if (e.key === 'Escape') onClose?.();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 fade-in"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        aria-labelledby={labelledBy}
        className={cn(
          'relative z-10 w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-soft rise-in',
          className,
        )}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="text-lg font-semibold text-ink">{title}</h2>}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="ml-auto flex h-8 w-8 items-center justify-center rounded-full text-ink-soft transition hover:bg-surface-2 hover:text-ink"
          >
            <XIcon className="h-4.5 w-4.5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
