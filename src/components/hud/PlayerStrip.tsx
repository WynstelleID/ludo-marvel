import { useMemo } from 'react';
import { FACTIONS } from '../../config/factions';
import { getActiveSeat } from '../../game/engine/moves';
import {
  getPlayerSummaries,
  getPlayerEffectStatuses,
  getSkillTargetSeatIds,
} from '../../game/engine/selectors';
import type { PlayerSummary } from '../../game/engine/selectors';
import type { FactionPalette } from '../../config/factions';
import { useGameStore } from '../../stores/gameStore';
import { FactionSigil } from '../ui/Icons';

function GaugeBars({
  gauge,
  palette,
  playerName,
}: {
  gauge: number;
  palette: FactionPalette;
  playerName: string;
}) {
  return (
    <div
      className="mt-1 flex items-center gap-1"
      role="img"
      aria-label={`${playerName} Gauge ${gauge} of 3`}
    >
      {[0, 1, 2].map((index) => {
        const filled = index < gauge;
        return (
          <span
            key={index}
            className="h-[7px] flex-1 rounded-[3px] border transition-all duration-500 ease-out"
            style={{
              borderColor: filled ? `${palette.accent}aa` : 'rgba(148, 163, 184, 0.2)',
              background: filled
                ? `linear-gradient(90deg, ${palette.primary}, ${palette.accent})`
                : 'rgba(148, 163, 184, 0.1)',
              boxShadow: filled
                ? `0 0 8px -1px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.25)`
                : 'inset 0 1px 2px rgba(0,0,0,0.35)',
              transform: filled ? 'scaleY(1)' : 'scaleY(0.62)',
              opacity: filled ? 1 : 0.7,
            }}
          />
        );
      })}
      <span
        className="ml-0.5 flex-none text-[7px] font-black tabular-nums tracking-[0.08em]"
        style={{ color: gauge >= 3 ? palette.accent : '#94a3b8' }}
      >
        {gauge}/3
      </span>
    </div>
  );
}

const PLAYER_EFFECT_SHORT: Record<string, string> = {
  skipNextTurn: 'Skips next turn',
  d4NextRoll: 'Next roll D4',
  hiddenDiceResult: 'Next roll hidden',
};

export function PlayerStrip({ compact = false }: { compact?: boolean }) {
  const displayedState = useGameStore((state) => state.displayedState);
  const skillSelections = useGameStore((state) => state.skillSelections);
  const toggleSkillSeatTarget = useGameStore((state) => state.toggleSkillSeatTarget);
  const summaries = useMemo(
    () => (displayedState ? getPlayerSummaries(displayedState) : []),
    [displayedState],
  );

  if (!displayedState) return null;

  const activeSeat = displayedState.phase !== 'gameOver' ? getActiveSeat(displayedState) : null;
  const activeComputer =
    activeSeat !== null &&
    displayedState.players[activeSeat]?.participantType === 'computer';
  const targetingPlayers = displayedState.phase === 'skillTarget' && !activeComputer;
  const targetSeatIds = new Set(
    targetingPlayers ? getSkillTargetSeatIds(displayedState) : [],
  );

  return (
    <div
      className={
        compact
          ? 'flex w-full max-w-[560px] items-stretch justify-center gap-1.5'
          : 'grid w-full grid-cols-2 gap-1.5 sm:flex sm:max-w-[820px] sm:items-stretch sm:justify-center'
      }
      aria-label="Player progress"
    >
      {summaries.map((summary: PlayerSummary) => {
        const faction = FACTIONS[summary.player.factionId];
        const palette = faction.palette;
        const active = summary.isActive;
        const isComputer = summary.player.participantType === 'computer';
        const effects = getPlayerEffectStatuses(displayedState, summary.seat);
        const targetable = targetingPlayers && targetSeatIds.has(summary.seat);
        const targetSelected =
          targetable && skillSelections.seats.includes(summary.seat);
        const gauge = summary.player.gauge;

        const handleSelectTarget = () => {
          if (targetable) toggleSkillSeatTarget(summary.seat);
        };

        return (
          <div
            key={summary.seat}
            role={targetable ? 'button' : undefined}
            tabIndex={targetable ? 0 : undefined}
            onClick={handleSelectTarget}
            onKeyDown={
              targetable
                ? (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      handleSelectTarget();
                    }
                  }
                : undefined
            }
            className={`glass-panel-soft relative flex min-w-0 items-center rounded-xl border transition-[border-color,box-shadow,transform] duration-200 ${
              compact
                ? 'gap-1.5 px-1.5 py-1'
                : 'gap-2 px-2 py-1.5 sm:min-w-[150px] sm:flex-1'
            } ${targetable ? 'focus-ring cursor-pointer hover:brightness-110' : ''}`}
            style={{
              borderColor: targetSelected
                ? palette.accent
                : targetable
                  ? '#ffd35caa'
                  : active
                    ? `${palette.accent}66`
                    : 'rgba(118, 143, 200, 0.13)',
              boxShadow: targetSelected
                ? `0 0 28px -8px ${palette.glow}, 0 10px 26px rgba(0,0,0,0.28)`
                : targetable
                  ? '0 0 26px -10px rgba(255, 211, 92, 0.75), 0 8px 22px rgba(0,0,0,0.24)'
                  : active
                    ? `0 0 28px -12px ${palette.glow}, 0 10px 26px rgba(0,0,0,0.28)`
                    : '0 8px 22px rgba(0,0,0,0.2)',
              background: active
                ? `linear-gradient(145deg, ${palette.uiFrom}cc, rgba(5, 9, 18, 0.86))`
                : undefined,
              opacity: active ? 1 : 0.9,
            }}
            title={`${summary.player.name} (${faction.name}) — ${summary.tokensFinished}/4 tokens home, ${summary.player.stats.captures} captured, ${gauge}/3 Gauge${isComputer ? ', computer controlled' : ''}`}
          >
            <div
              className={`grid flex-none place-items-center rounded-lg border ${
                compact ? 'h-6 w-6' : 'h-7 w-7'
              }`}
              style={{
                borderColor: `${palette.accent}${active ? '66' : '33'}`,
                background: `radial-gradient(circle at 35% 25%, ${palette.primary}44, ${palette.dark} 78%)`,
                color: palette.accent,
              }}
            >
              <FactionSigil
                factionId={summary.player.factionId}
                className={compact ? 'h-3.5 w-3.5' : 'h-[1.1rem] w-[1.1rem]'}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="flex min-w-0 items-center gap-1">
                  <span
                    className={`truncate font-bold tracking-tight ${
                      compact ? 'text-[9px]' : 'text-[10px] sm:text-[11px]'
                    } ${active ? 'text-white' : 'text-slate-300'}`}
                  >
                    {summary.player.name}
                  </span>
                  {isComputer ? (
                    <span className="flex-none rounded border border-amber-200/25 bg-amber-200/10 px-1 py-0.5 text-[6px] font-black uppercase tracking-[0.08em] text-amber-100/85">
                      COM
                    </span>
                  ) : null}
                </span>
                <span className="flex flex-none items-center gap-1 text-[9px] font-bold tabular-nums text-slate-300/80">
                  <span style={{ color: active ? palette.accent : undefined }}>
                    {summary.tokensFinished}/4
                  </span>
                </span>
              </div>
              <GaugeBars
                gauge={gauge}
                palette={palette}
                playerName={`${summary.player.name} · ${faction.name}`}
              />
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/[0.09]">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{
                    width: `${Math.max(3, summary.progressPercent)}%`,
                    background: `linear-gradient(90deg, ${palette.primary}, ${palette.accent})`,
                    boxShadow: active ? `0 0 8px ${palette.glow}` : undefined,
                  }}
                />
              </div>
              {effects.length > 0 ? (
                <div className="mt-0.5 flex flex-wrap gap-x-1.5 gap-y-0.5">
                  {effects.map((effect) => (
                    <span
                      key={effect.type}
                      className="flex items-center gap-1 text-[8px] font-black uppercase tracking-[0.08em]"
                      style={{ color: effect.color }}
                      title={effect.detail}
                    >
                      <span
                        className="h-1 w-1 rounded-full"
                        style={{
                          background: effect.color,
                          boxShadow: `0 0 6px ${effect.color}`,
                        }}
                      />
                      {PLAYER_EFFECT_SHORT[effect.type] ?? effect.label}
                    </span>
                  ))}
                </div>
              ) : compact ? null : summary.player.stats.captures > 0 ? (
                <div className="mt-0.5 hidden text-[8px] font-bold uppercase tracking-[0.12em] text-slate-400/65 sm:block">
                  {faction.name} · {summary.player.stats.captures} captured
                </div>
              ) : (
                <div className="mt-0.5 hidden text-[8px] font-bold uppercase tracking-[0.12em] text-slate-400/65 sm:block">
                  {faction.name}
                </div>
              )}
            </div>
            {targetSelected ? (
              <span
                className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full"
                style={{
                  background: palette.accent,
                  boxShadow: `0 0 8px ${palette.glow}`,
                }}
              />
            ) : targetable ? (
              <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_#ffd35c]" />
            ) : active ? (
              <span
                className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full"
                style={{
                  background: palette.accent,
                  boxShadow: `0 0 8px ${palette.glow}`,
                }}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
