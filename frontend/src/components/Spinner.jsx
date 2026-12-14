import { cn } from '../utils/cn.js';

/** Spinner — indeterminate activity indicator. */
export default function Spinner({ className, fullPage = false, label }) {
  const spinner = (
    <span
      className={cn(
        'inline-block h-8 w-8 animate-spin rounded-full border-[3px] border-line border-t-brand-strong',
        className,
      )}
      role="status"
      aria-label={label ?? 'Loading'}
    />
  );

  if (fullPage) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-canvas">
        {spinner}
        {label && <p className="text-sm text-ink-soft">{label}</p>}
      </div>
    );
  }
  return spinner;
}
