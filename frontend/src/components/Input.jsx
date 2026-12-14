import { useId } from 'react';

import { cn } from '../utils/cn.js';

/**
 * Input — labelled text field with hint and error slots.
 * All form handling and validation logic attaches in Phase 2/4.
 */
export default function Input({
  label,
  hint,
  error,
  id,
  className,
  containerClassName,
  ...props
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  return (
    <div className={cn('w-full', containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="mb-1.5 block text-sm font-medium text-ink"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={cn(
          'h-11 w-full rounded-xl border bg-surface px-3.5 text-sm text-ink',
          'placeholder:text-ink-soft/70 transition',
          'focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30',
          error ? 'border-rose-500' : 'border-line',
          className,
        )}
        {...props}
      />
      {hint && !error && (
        <p id={`${inputId}-hint`} className="mt-1.5 text-xs text-ink-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${inputId}-error`} className="mt-1.5 text-xs font-medium text-rose-500">
          {error}
        </p>
      )}
    </div>
  );
}
