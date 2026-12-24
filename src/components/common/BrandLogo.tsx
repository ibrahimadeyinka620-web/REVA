interface BrandLogoProps {
  compact?: boolean;
  tone?: 'dark' | 'light';
}

export function BrandLogo({ compact = false, tone = 'dark' }: BrandLogoProps) {
  const textColor = tone === 'light' ? 'text-white' : 'text-[#145C50]';
  const markBg = tone === 'light' ? 'bg-white/15 text-white' : 'bg-[#145C50] text-white';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <span
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${markBg}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path
            d="M12 4.2c-3.9 0-7 2.95-7 7.15 0 4.35 3.65 7.75 7 8.45 3.35-.7 7-4.1 7-8.45 0-4.2-3.1-7.15-7-7.15Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M12 8.75v6.5M8.75 12h6.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span
        className={`font-[var(--font-display)] font-bold tracking-tight ${compact ? 'text-[17px]' : 'text-[19px]'} ${textColor}`}
      >
        REVA
      </span>
    </span>
  );
}
