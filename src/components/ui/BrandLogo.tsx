interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className ?? 'h-12 w-12'}
      role="img"
      aria-label="Ludo Marvel"
    >
      <rect
        x="2.5"
        y="2.5"
        width="59"
        height="59"
        rx="16"
        fill="#070c19"
        stroke="rgba(154, 181, 255, 0.5)"
        strokeWidth="1.8"
      />
      <path d="M32 8 L39 26 L32 32 L25 26 Z" fill="#37c988" />
      <path d="M56 32 L38 39 L32 32 L38 25 Z" fill="#ff4f6d" />
      <path d="M32 56 L25 38 L32 32 L39 38 Z" fill="#4f93ff" />
      <path d="M8 32 L26 25 L32 32 L26 39 Z" fill="#ffc354" />
      <circle cx="32" cy="32" r="7.5" fill="#060b16" stroke="#eef4ff" strokeWidth="2" />
      <circle cx="32" cy="32" r="2.6" fill="#9dc4ff" />
    </svg>
  );
}

export function BrandLogo({ compact = false, className }: BrandLogoProps) {
  return (
    <div className={`flex items-center gap-3 ${className ?? ''}`}>
      <BrandMark className={compact ? 'h-10 w-10' : 'h-14 w-14 sm:h-16 sm:w-16'} />
      <div className="min-w-0">
        {!compact ? (
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.34em] text-sky-200/65">
            Superhero Board Battle
          </div>
        ) : null}
        <div
          className={`font-black uppercase leading-none tracking-[0.12em] ${
            compact ? 'text-base sm:text-lg' : 'text-3xl sm:text-4xl md:text-[2.7rem]'
          }`}
        >
          <span className="text-white">Ludo</span>{' '}
          <span className="bg-gradient-to-r from-amber-200 via-orange-200 to-sky-300 bg-clip-text text-transparent">
            Marvel
          </span>
        </div>
        {compact ? (
          <div className="mt-0.5 text-[8px] font-semibold uppercase tracking-[0.26em] text-sky-200/55">
            Superhero Board Battle
          </div>
        ) : null}
      </div>
    </div>
  );
}
