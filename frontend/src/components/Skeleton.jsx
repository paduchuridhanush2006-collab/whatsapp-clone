import { cn } from '../utils/cn.js';

/** Skeleton — shimmering placeholder block. */
export function Skeleton({ className }) {
  return (
    <div
      className={cn('animate-pulse rounded-lg bg-surface-2', className)}
      aria-hidden="true"
    />
  );
}

/** ConversationSkeleton — placeholder rows while the list loads. */
export function ConversationSkeleton({ count = 6 }) {
  return (
    <div className="flex flex-col gap-1 px-2" aria-label="Loading conversations">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl px-3 py-3">
          <Skeleton className="h-11 w-11 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
          <Skeleton className="h-3 w-10" />
        </div>
      ))}
    </div>
  );
}

/** MessageSkeleton — placeholder bubbles while a thread loads. */
export function MessageSkeleton({ count = 5 }) {
  return (
    <div className="flex flex-col gap-3 px-6 py-4" aria-label="Loading messages">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={cn('flex', i % 2 === 0 ? 'justify-start' : 'justify-end')}
        >
          <Skeleton
            className={cn('h-12 rounded-2xl', i % 2 === 0 ? 'w-52' : 'w-40')}
          />
        </div>
      ))}
    </div>
  );
}
