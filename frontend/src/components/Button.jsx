import { cn } from '../utils/cn.js';

const VARIANTS = {
  primary:
    'bg-brand-strong text-white shadow-soft hover:brightness-110 active:brightness-95',
  secondary:
    'bg-surface text-ink border border-line hover:bg-surface-2',
  ghost: 'text-ink-soft hover:bg-surface-2 hover:text-ink',
  danger: 'bg-rose-600 text-white hover:bg-rose-500',
};

const SIZES = {
  sm: 'h-9 px-3.5 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-7 text-base',
};

/**
 * Button — the single button primitive (renders <button> by default; pass
 * `as={Link}` with `to` for navigation buttons).
 */
export default function Button({
  as: As = 'button',
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}) {
  return (
    <As
      type={As === 'button' ? type : undefined}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold',
        'transition duration-200 disabled:pointer-events-none disabled:opacity-50',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2',
        'focus-visible:ring-offset-canvas',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}
