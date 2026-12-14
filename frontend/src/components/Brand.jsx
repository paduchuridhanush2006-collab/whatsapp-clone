import { cn } from '../utils/cn.js';

/**
 * Brand mark — an original geometric shield-with-keyhole glyph on a gradient
 * tile. No third-party logos or trademarks are used anywhere in this product.
 */
export function BrandMark({ className, tileClassName }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn('h-9 w-9', className)}
    >
      <defs>
        <linearGradient id="cipher-brand-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="9"
        fill="url(#cipher-brand-gradient)"
        className={tileClassName}
      />
      <path
        d="M16 5.4 L24.2 8.7 V14.8 C24.2 19.9 20.9 23.3 16 24.6 C11.1 23.3 7.8 19.9 7.8 14.8 V8.7 Z"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="13.6" r="2.1" fill="#ffffff" />
      <path d="M14.75 15.2 h2.5 l.85 4.1 h-4.2 z" fill="#ffffff" />
    </svg>
  );
}

export default function Brand({ className, markClassName }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <BrandMark className={markClassName} />
      <span className="text-lg font-semibold tracking-tight">Cipher</span>
    </span>
  );
}
