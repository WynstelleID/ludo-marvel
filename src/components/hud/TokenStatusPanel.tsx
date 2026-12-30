import { FACTIONS } from '../../config/factions';
import { computeValidMoves, getActiveSeat } from '../../game/engine/moves';
import { getTokenStatus, type TokenEffectStatus } from '../../game/engine/selectors';
import type { StatusEffectType } from '../../game/status/statusConfig';
import { useGameStore } from '../../stores/gameStore';
import type { TokenState } from '../../game/engine/types';

interface TokenStatusPanelProps {
  variant?: 'full' | 'compact';
}

const COMPACT_EFFECT_LABEL: Record<StatusEffectType, string> = {
  luckHex: 'LUCK',
  twistingHex: 'TWIST',
  stunned: 'STUN',
  mjolnirFlight: 'D3',
  sharedTileProtection: 'SHARE',
  skipNextTurn: 'SKIP',
  d4NextRoll: 'D4',
  hiddenDiceResult: 'HIDDEN',
  stompShield: 'WARD',
  chained: 'CHAIN',
  disarmed: 'DISARM',
};

function EffectBadges({
  effects,
  compact,
}: {
  effects: TokenEffectStatus[];
  compact?: boolean;
}) {
  if (effects.length === 0) return null;
  return (
    <div
      className={compact ? 'mt-1 flex flex-wrap gap-0.5' : 'mt-1 flex flex-wrap gap-1'}
    >
      {effects.map((effect) => (
        <span
          key={effect.id}
          className={`rounded font-black uppercase tracking-[0.06em] ${
            compact ? 'px-1 py-0 text-[6px]' : 'px-1.5 py-0.5 text-[7px]'
          }`}
          style={{
            background: `${effect.color}22`,
            color: effect.color,
            border: `1px solid ${effect.color}33`,
          }}
          title={effect.detail}
        >
          {compact ? COMPACT_EFFECT_LABEL[effect.id] : effect.label}
        </span>
      ))}
    </div>
  );
}

export function TokenStatusPanel({ variant = 'full' }: TokenStatusPanelProps) {
  const displayedState = useGameStore((state) => state.displayedState);
  const selectedTokenId = useGameStore((state) => state.selectedTokenId);
  const locked = useGameStore((state) => state.locked);

  if (!displayedState) return null;
  const seat = getActiveSeat(displayedState);
  const player = displayedState.players[seat];
  if (!player) return null;
  const faction = FACTIONS[player.factionId];
  const palette = faction.palette;
  const tokenOwnerLabel = `${player.name}${player.participantType === 'computer' ? ' (COM)' : ''} · ${faction.name}`;
  const validMoves =
    displayedState.phase === 'move' &&
    displayedState.dice !== null &&
    !locked &&
    !displayedState.rollHidden
      ? computeValidMoves(
          displayedState,
          seat,
          displayedState.dice,
          displayedState.diceBase ?? displayedState.dice,
        )
      : [];

  const selectToken = (token: TokenState) => {
    useGameStore.getState().selectToken(token.id);
  };

  if (variant === 'compact') {
    return (
      <div className="grid grid-cols-4 gap-1.5" aria-label={`${player.name} tokens`}>
        {player.tokens.map((token) => {
          const status = getTokenStatus(displayedState, token);
          const selected = selectedTokenId === token.id;
          const tokenMove = validMoves.find((move) => move.tokenId === token.id);
          const canMove = Boolean(tokenMove);
          const stunAttempt = Boolean(tokenMove?.pendingStun);
          const effectColor = status.effects[0]?.color ?? null;
          const effectText = status.effects.map((effect) => effect.detail).join('. ');
          return (
            <button
              key={token.id}
              type="button"
              onClick={() => selectToken(token)}
              aria-label={`Token ${token.index + 1}: ${status.label}. ${status.detail}${effectText ? `. ${effectText}` : ''}`}
              aria-pressed={selected}
              className={`focus-ring min-w-0 rounded-xl border px-1.5 py-1.5 text-left transition ${
                selected ? 'brightness-110' : canMove ? 'hover:brightness-110' : ''
              }`}
              style={{
                borderColor: selected
                  ? palette.accent
                  : canMove
                    ? `${palette.accent}77`
                    : effectColor
                      ? `${effectColor}88`
                      : 'rgba(120, 145, 200, 0.15)',
                background: selected
                  ? `linear-gradient(150deg, ${palette.uiFrom}ee, rgba(5, 8, 15, 0.9))`
                  : canMove
                    ? `linear-gradient(150deg, ${palette.uiFrom}88, rgba(5, 8, 15, 0.78))`
                    : 'rgba(3, 6, 13, 0.38)',
                boxShadow: selected ? `0 0 18px -7px ${palette.glow}` : undefined,
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="text-[10px] font-black leading-none"
                  style={{ color: selected || canMove ? palette.accent : '#94a3b8' }}
                >
                  T{token.index + 1}
                </span>
                <span
                  className={`truncate text-[8px] font-bold uppercase tracking-wide ${
                    status.kind === 'finished'
                      ? 'text-emerald-300/85'
                      : stunAttempt
                        ? 'text-sky-300'
                        : 'text-slate-400'
                  }`}
                >
                  {stunAttempt
                    ? 'Stun'
                    : status.kind === 'finished'
                      ? 'Home'
                      : status.kind === 'base'
                        ? 'Base'
                        : status.kind === 'homeLane'
                          ? 'Lane'
                          : 'Track'}
                </span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.09]">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{
                    width: `${status.progressPercent}%`,
                    background:
                      status.kind === 'finished'
                        ? '#7ff0b2'
                        : `linear-gradient(90deg, ${palette.primary}, ${palette.accent})`,
                  }}
                />
              </div>
              <EffectBadges effects={status.effects} compact />
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[10px] font-black uppercase tracking-[0.2em] text-sky-200/65">
          {tokenOwnerLabel} tokens
        </span>
        <span className="hidden flex-none text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-400/65 sm:inline">
          {selectedTokenId ? 'Pick tile' : 'Tap to select'}
        </span>
      </div>
      <div className="grid gap-1.5" aria-label={`${player.name} tokens`}>
        {player.tokens.map((token) => {
          const status = getTokenStatus(displayedState, token);
          const selected = selectedTokenId === token.id;
          const tokenMove = validMoves.find((move) => move.tokenId === token.id);
          const canMove = Boolean(tokenMove);
          const stunAttempt = Boolean(tokenMove?.pendingStun);
          const effectColor = status.effects[0]?.color ?? null;
          const effectText = status.effects.map((effect) => effect.detail).join('. ');
          return (
            <button
              key={token.id}
              type="button"
              onClick={() => selectToken(token)}
              aria-label={`Token ${token.index + 1}: ${status.label}. ${status.detail}${effectText ? `. ${effectText}` : ''}`}
              aria-pressed={selected}
              className={`focus-ring flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition ${
                selected ? 'brightness-110' : canMove ? 'hover:brightness-115' : ''
              }`}
              style={{
                borderColor: selected
                  ? palette.accent
                  : canMove
                    ? `${palette.accent}77`
                    : effectColor
                      ? `${effectColor}88`
                      : 'rgba(120, 145, 200, 0.14)',
                background: selected
                  ? `linear-gradient(150deg, ${palette.uiFrom}ee, rgba(5, 8, 15, 0.9))`
                  : canMove
                    ? `linear-gradient(150deg, ${palette.uiFrom}88, rgba(5, 8, 15, 0.74))`
                    : 'rgba(3, 6, 13, 0.34)',
                boxShadow: selected
                  ? `0 0 22px -8px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.08)`
                  : undefined,
              }}
            >
              <span
                className="grid h-7 w-7 flex-none place-items-center rounded-lg border text-[10px] font-black"
                style={{
                  borderColor:
                    selected || canMove ? `${palette.accent}88` : 'rgba(120,145,200,.2)',
                  color: selected || canMove ? palette.accent : '#94a3b8',
                  background:
                    selected || canMove ? `${palette.uiFrom}aa` : 'rgba(8,12,22,.6)',
                }}
              >
                {token.index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-bold text-white/90">
                    {status.label}
                  </span>
                  <span
                    className={`flex-none text-[8px] font-black uppercase tracking-[0.14em] ${
                      status.kind === 'finished' ? 'text-emerald-300/85' : ''
                    }`}
                    style={
                      status.kind === 'finished'
                        ? undefined
                        : { color: canMove || selected ? palette.accent : '#7f8da8' }
                    }
                  >
                    {stunAttempt
                      ? 'Break STUN'
                      : selected
                        ? 'Selected'
                        : canMove
                          ? 'Move'
                          : status.kind === 'finished'
                            ? 'Home'
                            : ''}
                  </span>
                </span>
                <span className="mt-1 block h-1 overflow-hidden rounded-full bg-white/[0.08]">
                  <span
                    className="block h-full rounded-full transition-[width] duration-500"
                    style={{
                      width: `${status.progressPercent}%`,
                      background:
                        status.kind === 'finished'
                          ? '#7ff0b2'
                          : `linear-gradient(90deg, ${palette.primary}, ${palette.accent})`,
                    }}
                  />
                </span>
                <span className="mt-0.5 block truncate text-[9px] leading-snug text-slate-400/70">
                  {status.detail}
                </span>
                <EffectBadges effects={status.effects} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
