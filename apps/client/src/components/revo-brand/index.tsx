import { memo } from 'react';

export const RevoBrand = memo(({ compact = false }: { compact?: boolean }) => (
  <span className="revo-brand" aria-label="REVO">
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect width="48" height="48" rx="15" fill="#8b5cf6" />
      <path
        d="M13 12h17l7 7-5 9h-8l12 10H24L13 27h15l3-6-3-3H13z"
        fill="white"
      />
      <path d="M13 30v8h8z" fill="#c4b5fd" />
    </svg>
    {!compact && (
      <span>
        revo<span className="revo-brand-dot">.</span>
      </span>
    )}
  </span>
));
