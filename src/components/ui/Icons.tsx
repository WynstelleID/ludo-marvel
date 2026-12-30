import type { ReactNode } from 'react';
import { FACTIONS, type FactionId } from '../../config/factions';

interface IconProps {
  className?: string;
}

function StrokeIcon({ children, className }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ?? 'h-5 w-5'}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function PlayIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className ?? 'h-5 w-5'} aria-hidden="true">
      <path
        d="M7.5 4.8v14.4L19.5 12 7.5 4.8Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SettingsIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <circle cx="12" cy="12" r="3.1" />
      <path d="M19.3 14.9a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.61 1Z" />
    </StrokeIcon>
  );
}

export function SoundIcon({
  kind,
  muted,
  className,
}: IconProps & { kind: 'music' | 'sfx'; muted?: boolean }) {
  if (kind === 'music') {
    return (
      <StrokeIcon className={className}>
        <path d="M9 18V5l11-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="17" cy="16" r="3" />
        {muted ? <path d="M3 3l18 18" /> : null}
      </StrokeIcon>
    );
  }
  return (
    <StrokeIcon className={className}>
      <path d="M4 9.5v5h3.5L13 18.5v-13L7.5 9.5H4Z" />
      {muted ? (
        <path d="M16.5 9.5l5 5m0-5l-5 5" />
      ) : (
        <>
          <path d="M16 9.5a4 4 0 0 1 0 5" />
          <path d="M18.5 7a7.5 7.5 0 0 1 0 10" />
        </>
      )}
    </StrokeIcon>
  );
}

export function MenuIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </StrokeIcon>
  );
}

export function CameraResetIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.8-6.3" />
      <path d="M3 4.5v5h5" />
      <circle cx="12" cy="12" r="2.2" />
    </StrokeIcon>
  );
}

export function Camera3DIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M4 9.2 12 4.5l8 4.7v5.6L12 19.5 4 14.8V9.2Z" />
      <path d="M4 9.2 12 14l8-4.8" />
      <path d="M12 14v5.5" />
    </StrokeIcon>
  );
}

export function CameraTopIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M4 10h16M4 14h16M10 4v16M14 4v16" />
    </StrokeIcon>
  );
}

export function BackIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M15 18l-6-6 6-6" />
    </StrokeIcon>
  );
}

export function CheckIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M20 6.5 9 17.5 4 12.5" />
    </StrokeIcon>
  );
}

export function InstallIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M12 3.5v11.5" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M4 20h16" />
    </StrokeIcon>
  );
}

export function CloseIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M6 6l12 12M18 6 6 18" />
    </StrokeIcon>
  );
}

export function TrophyIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M8 4h8v4.5a4 4 0 0 1-8 0V4Z" />
      <path d="M8 5.5H5V8a3 3 0 0 0 3 3M16 5.5h3V8a3 3 0 0 1-3 3" />
      <path d="M12 12.5V17M8 20h8M9.5 17h5v3h-5z" />
    </StrokeIcon>
  );
}

export function SparkleIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className ?? 'h-5 w-5'}
      aria-hidden="true"
    >
      <path d="M12 2.5l1.9 5.9 5.9 1.9-5.9 1.9L12 18.1l-1.9-5.9-5.9-1.9 5.9-1.9L12 2.5Z" />
      <path
        d="M19 15.5l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8.8-2.1Z"
        opacity="0.7"
      />
    </svg>
  );
}

export function InfoIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <circle cx="12" cy="12" r="8.8" />
      <path d="M12 11v5M12 7.8h.01" />
    </StrokeIcon>
  );
}

export function UsersIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M15.5 6.4a3 3 0 0 1 0 5.7M17.5 14.2a5 5 0 0 1 3 4.8" />
    </StrokeIcon>
  );
}

export function CpuIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <rect x="6.5" y="6.5" width="11" height="11" rx="2.5" />
      <rect x="9.8" y="9.8" width="4.4" height="4.4" rx="1" />
      <path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3" />
    </StrokeIcon>
  );
}

export function FactionSigil({
  factionId,
  className,
}: IconProps & { factionId: FactionId }) {
  const sigil = FACTIONS[factionId].sigil;
  const stroke = {
    stroke: 'currentColor',
    strokeWidth: 3,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <svg viewBox="0 0 64 64" className={className ?? 'h-8 w-8'} aria-hidden="true">
      {sigil === 'mask' ? (
        <>
          <path
            d="M13 13h38l5 18Q52 48 32 56 12 48 7 31L13 13Z"
            fill="currentColor"
            fillOpacity="0.18"
            {...stroke}
          />
          <path
            d="M17 25l11 4-1 6-12-4-1-6h3ZM47 25l-11 4 1 6 12-4 1-6h-3Z"
            fill="currentColor"
          />
          <path
            d="M32 29l4 11-4 8-4-8 4-11ZM22 45q10 5 20 0"
            fill="none"
            {...stroke}
            strokeWidth={2.5}
          />
        </>
      ) : null}
      {sigil === 'crown' ? (
        <>
          <path
            d="M10 45l-4-24 13 9L32 9l13 21 13-9-4 24H10Z"
            fill="currentColor"
            fillOpacity="0.2"
            {...stroke}
          />
          <circle cx="6" cy="21" r="3.2" fill="currentColor" />
          <circle cx="32" cy="9" r="3.5" fill="currentColor" />
          <circle cx="58" cy="21" r="3.2" fill="currentColor" />
          <circle cx="32" cy="31" r="3.6" fill="currentColor" />
          <path d="M18 45v8M32 45v11M46 45v8" fill="none" {...stroke} strokeWidth={2.5} />
        </>
      ) : null}
      {sigil === 'bolt' ? (
        <>
          <path
            d="M38 5 17 34h11L23 59l27-34H37l1-20Z"
            fill="currentColor"
            fillOpacity="0.85"
            {...stroke}
          />
          <circle
            cx="32"
            cy="32"
            r="28"
            fill="none"
            {...stroke}
            strokeWidth={1.2}
            strokeOpacity="0.4"
          />
        </>
      ) : null}
      {sigil === 'sun' ? (
        <>
          <circle
            cx="32"
            cy="32"
            r="11"
            fill="currentColor"
            fillOpacity="0.28"
            {...stroke}
          />
          {Array.from({ length: 12 }, (_, index) => {
            const angle = (index / 12) * Math.PI * 2;
            const inner = 16;
            const outer = index % 2 === 0 ? 27 : 22;
            return (
              <path
                key={index}
                d={`M${32 + Math.cos(angle) * inner} ${32 + Math.sin(angle) * inner} L${
                  32 + Math.cos(angle) * outer
                } ${32 + Math.sin(angle) * outer}`}
                fill="none"
                stroke="currentColor"
                strokeWidth={index % 2 === 0 ? 3.4 : 2.2}
                strokeLinecap="round"
              />
            );
          })}
          <circle cx="32" cy="32" r="4.2" fill="currentColor" />
        </>
      ) : null}
      {sigil === 'eye' ? (
        <>
          <path
            d="M6 32q26-22 52 0-26 22-52 0Z"
            fill="currentColor"
            fillOpacity="0.18"
            {...stroke}
          />
          <circle cx="32" cy="32" r="10" fill="none" {...stroke} />
          <circle cx="32" cy="32" r="4.6" fill="currentColor" />
          <path
            d="M32 6v8M32 50v8M12 12l6 6M52 12l-6 6"
            fill="none"
            {...stroke}
            strokeWidth={2.2}
          />
        </>
      ) : null}
      {sigil === 'claw' ? (
        <>
          {[-14, 0, 14].map((offset) => (
            <path
              key={offset}
              d={`M${32 + offset} 8q-9 14-9 24t9 24q7-12 7-24t-7-24Z`}
              fill="currentColor"
              fillOpacity="0.4"
              {...stroke}
            />
          ))}
          <path d="M12 52q20 8 40 0" fill="none" {...stroke} strokeWidth={2.4} />
        </>
      ) : null}
      {sigil === 'flame' ? (
        <>
          <path
            d="M32 6c8 14 20 18 20 34a20 20 0 0 1-40 0c0-10 7-15 10-24 2 8 5 9 6 3 1-6-1-9 4-13Z"
            fill="currentColor"
            fillOpacity="0.32"
            {...stroke}
          />
          <path
            d="M32 36c4 6 8 8 8 14a8 8 0 0 1-16 0c0-5 4-7 5-11 1 4 2 4 3-3Z"
            fill="currentColor"
          />
        </>
      ) : null}
      {sigil === 'cloud' ? (
        <>
          <path
            d="M17 42a10 10 0 0 1 1-20 13 13 0 0 1 24-4 11 11 0 0 1 3 22H19Z"
            fill="currentColor"
            fillOpacity="0.24"
            {...stroke}
          />
          <path
            d="M23 50l-5 8M32 50l-3 9M42 50l4 8"
            fill="none"
            {...stroke}
            strokeWidth={2.6}
          />
        </>
      ) : null}
    </svg>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [31, 31],
    [69, 69],
  ],
  3: [
    [31, 31],
    [50, 50],
    [69, 69],
  ],
  4: [
    [31, 31],
    [69, 31],
    [31, 69],
    [69, 69],
  ],
  5: [
    [31, 31],
    [69, 31],
    [50, 50],
    [31, 69],
    [69, 69],
  ],
  6: [
    [31, 30],
    [69, 30],
    [31, 50],
    [69, 50],
    [31, 70],
    [69, 70],
  ],
};

export function DiceFace({ value, className }: IconProps & { value: number | null }) {
  return (
    <svg viewBox="0 0 100 100" className={className ?? 'h-10 w-10'} aria-hidden="true">
      <rect
        x="6"
        y="6"
        width="88"
        height="88"
        rx="20"
        fill="currentColor"
        fillOpacity="0.09"
        stroke="currentColor"
        strokeWidth="5"
      />
      {value === null || value > 6 ? (
        <text
          x="50"
          y="64"
          textAnchor="middle"
          fontSize="42"
          fontWeight="900"
          fill="currentColor"
        >
          {value ?? '?'}
        </text>
      ) : (
        (PIPS[value] ?? []).map(([cx, cy], index) => (
          <circle key={index} cx={cx} cy={cy} r="8.2" fill="currentColor" />
        ))
      )}
    </svg>
  );
}
