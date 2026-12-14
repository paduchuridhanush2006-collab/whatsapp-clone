import Button from './Button.jsx';
import { AlertIcon } from './icons.jsx';

/** ErrorState — friendly error panel with optional retry. */
export default function ErrorState({
  title = 'Something went wrong',
  message = 'Please try again.',
  onRetry,
  className,
}) {
  return (
    <div className={`flex flex-col items-center justify-center gap-3 px-8 py-12 text-center ${className ?? ''}`}>
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500">
        <AlertIcon className="h-7 w-7" />
      </div>
      <div>
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="mt-1 text-sm text-ink-soft">{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
