import { audioManager } from '../../audio/AudioManager';
import { FACTIONS, type FactionPalette } from '../../config/factions';
import { getActiveSeat } from '../../game/engine/moves';
import {
  getPassiveDefinition,
  getSkillDefinition,
} from '../../game/skills/config';
import {
  getPassiveActivation,
  getPlayerEffectStatuses,
  getSkillAvailability,
  type SkillAvailability,
} from '../../game/engine/selectors';
import type { SkillDefinition } from '../../game/skills/types';
import type { ActiveSkillType } from '../../game/engine/types';
import { useGameStore } from '../../stores/gameStore';
import { FactionSigil, SparkleIcon } from '../ui/Icons';

interface SkillButtonProps {
  variant?: 'full' | 'compact';
}

const PLAYER_EFFECT_SHORT: Record<string, string> = {
  skipNextTurn: 'Skip turn',
  d4NextRoll: 'D4 curse',
  hiddenDiceResult: 'Dice hidden',
};

function availabilityLabel(
  availability: SkillAvailability,
  locked: boolean,
  targeting: boolean,
  cutscene: boolean,
  computerTurn: boolean,
): string {
  if (computerTurn) return 'COM turn';
  if (cutscene) return 'Cutscene…';
  if (locked) return 'Resolving…';
  if (targeting) return 'Choosing targets…';
  if (availability.available) return 'Ready';
  switch (availability.reason) {
    case 'gauge':
      return `Need ${availability.cost} Gauge`;
    case 'no-targets':
      return 'No targets';
    case 'phase':
      return 'Before rolling';
    case 'game-over':
      return 'Match complete';
    default:
      return 'Unavailable';
  }
}

function compactAvailabilityLabel(
  availability: SkillAvailability,
  locked: boolean,
  targeting: boolean,
  computerTurn: boolean,
): string {
  if (computerTurn) return 'COM';
  if (locked) return '…';
  if (targeting) return 'Pick';
  if (availability.available) return 'Ready';
  if (availability.reason === 'gauge') return `${availability.gauge}/${availability.cost}`;
  if (availability.reason === 'no-targets') return 'None';
  return 'Wait';
}

function GaugePips({
  gauge,
  cost,
  palette,
}: {
  gauge: number;
  cost: number;
  palette: FactionPalette;
}) {
  return (
    <span className="flex items-center gap-0.5" aria-hidden="true">
      {Array.from({ length: cost }, (_, index) => {
        const filled = index < gauge;
        return (
          <span
            key={index}
            className="h-1 w-2 rounded-[2px] transition-all duration-300"
            style={{
              background: filled ? palette.accent : 'rgba(148,163,184,0.24)',
              boxShadow: filled ? `0 0 5px ${palette.glow}` : undefined,
            }}
          />
        );
      })}
    </span>
  );
}

function ActionButton({
  skillType,
  definition,
  availability,
  palette,
  factionId,
  locked,
  cutscene,
  targeting,
  computerTurn,
  onUse,
}: {
  skillType: ActiveSkillType;
  definition: SkillDefinition;
  availability: SkillAvailability;
  palette: FactionPalette;
  factionId: SkillDefinition['factionId'];
  locked: boolean;
  cutscene: boolean;
  targeting: boolean;
  computerTurn: boolean;
  onUse: (skillType: ActiveSkillType) => void;
}) {
  const ready = availability.available && !locked && !cutscene && !computerTurn;
  const ultimateFull = skillType === 'ultimate' && availability.gauge >= availability.cost;
  const dim = !ready && !ultimateFull;
  const label = availabilityLabel(
    availability,
    locked,
    targeting,
    cutscene,
    computerTurn,
  );
  const isUltimate = skillType === 'ultimate';
  return (
    <div className="flex min-w-0 flex-col items-center text-center">
      <button
        type="button"
        className={`focus-ring relative grid h-[3.75rem] w-[3.75rem] place-items-center rounded-full border transition ${
          ready && ultimateFull
            ? 'skill-ready-pulse'
            : ready
              ? 'skill-ready-pulse'
              : ''
        }`}
        style={{
          borderColor: ultimateFull
            ? palette.accent
            : ready
              ? `${palette.accent}bb`
              : 'rgba(128,150,205,0.26)',
          background: `radial-gradient(circle at 35% 25%, ${palette.primary}${isUltimate ? '66' : '44'}, ${palette.dark} 72%, rgba(4,7,14,0.96) 100%)`,
          color: palette.accent,
          opacity: dim ? 0.56 : 1,
          boxShadow: ultimateFull
            ? `0 0 30px -5px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.18)`
            : ready
              ? `0 0 20px -8px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.12)`
              : 'inset 0 1px 0 rgba(255,255,255,0.08)',
        }}
        aria-label={`${definition.name}. ${label}. Costs ${definition.gaugeCost} Gauge ${definition.gaugeCost === 1 ? 'bar' : 'bars'}.`}
        aria-disabled={!availability.available || locked || cutscene || computerTurn}
        disabled={!availability.available || locked || cutscene || computerTurn}
        title={`${definition.name} — ${definition.description}`}
        onClick={() => {
          void audioManager.unlock();
          audioManager.playClick();
          onUse(skillType);
        }}
      >
        <FactionSigil factionId={factionId} className="relative h-7 w-7" />
        <span
          className="absolute -right-1 -top-1 rounded-md border px-1 py-0.5 text-[7px] font-black tracking-[0.06em]"
          style={{
            borderColor: `${palette.accent}55`,
            background: 'rgba(4,7,14,0.94)',
            color: palette.accent,
          }}
        >
          {isUltimate ? 'ULT' : 'ACT'}
        </span>
      </button>
      <div className="mt-1.5 flex max-w-full items-center justify-center gap-1">
        <span className="truncate text-[9px] font-black uppercase tracking-[0.08em] text-white/90">
          {definition.name}
        </span>
      </div>
      <div className="mt-0.5 flex items-center justify-center gap-1 text-[8px] font-bold uppercase tracking-[0.08em]">
        <GaugePips gauge={availability.gauge} cost={availability.cost} palette={palette} />
        <span style={{ color: ready || ultimateFull ? palette.accent : '#94a3b8' }}>
          {label}
        </span>
      </div>
      <p className="mt-0.5 line-clamp-2 text-[8px] leading-snug text-slate-400/70">
        {definition.description}
      </p>
    </div>
  );
}

export function SkillButton({ variant = 'full' }: SkillButtonProps) {
  const displayedState = useGameStore((state) => state.displayedState);
  const locked = useGameStore((state) => state.locked);
  const activeStep = useGameStore((state) => state.activeStep);
  const cutscene = useGameStore((state) => state.cutscene);
  const beginSkill = useGameStore((state) => state.beginSkill);

  if (!displayedState) return null;
  const seat = getActiveSeat(displayedState);
  const player = displayedState.players[seat];
  if (!player) return null;

  const faction = FACTIONS[player.factionId];
  const palette = faction.palette;
  const passive = getPassiveDefinition(player.factionId);
  const passiveActivation = getPassiveActivation(displayedState, seat);
  const activeDef = getSkillDefinition(player.factionId, 'active');
  const ultimateDef = getSkillDefinition(player.factionId, 'ultimate');
  const activeAvailability = getSkillAvailability(displayedState, seat, 'active');
  const ultimateAvailability = getSkillAvailability(displayedState, seat, 'ultimate');
  const targeting = displayedState.phase === 'skillTarget';
  const pendingSkill = displayedState.pendingSkill;
  const effects = getPlayerEffectStatuses(displayedState, seat);
  const isComputerTurn = player.participantType === 'computer';
  const ultimateFull = player.gauge >= 3;
  const busy = locked || Boolean(cutscene) || isComputerTurn;
  const activatingStep = activeStep?.step.kind === 'skill' || activeStep?.step.kind === 'ultimateCast';
  const activeTargeting =
    targeting && pendingSkill?.skillType === 'active';
  const ultimateTargeting =
    targeting && pendingSkill?.skillType === 'ultimate';

  const handleUse = (skillType: ActiveSkillType) => {
    if (activatingStep) return;
    beginSkill(skillType);
  };

  if (variant === 'compact') {
    const items: Array<{
      skillType: ActiveSkillType;
      definition: SkillDefinition;
      availability: SkillAvailability;
      isTargeting: boolean;
    }> = [
      {
        skillType: 'active',
        definition: activeDef,
        availability: activeAvailability,
        isTargeting: activeTargeting,
      },
      {
        skillType: 'ultimate',
        definition: ultimateDef,
        availability: ultimateAvailability,
        isTargeting: ultimateTargeting,
      },
    ];
    return (
      <div className="flex w-[118px] flex-none flex-col gap-1">
        <div className="grid grid-cols-3 gap-0.5">
          <div
            className="flex flex-col items-center gap-0.5"
            title={`${passive.name} — ${passive.description} (${passiveActivation.label}: ${passiveActivation.detail})`}
            aria-label={`Passive: ${passive.name}. ${passiveActivation.label}. ${passiveActivation.detail}`}
            role="img"
          >
            <span
              className={`relative grid h-9 w-9 place-items-center rounded-full border ${
                passiveActivation.active ? 'skill-ready-pulse' : ''
              }`}
              style={{
                borderColor: passiveActivation.active
                  ? palette.accent
                  : `${palette.accent}33`,
                background: `radial-gradient(circle at 35% 25%, ${palette.primary}${passiveActivation.active ? '55' : '22'}, ${palette.dark} 72%, rgba(4,7,14,0.96) 100%)`,
                color: palette.accent,
                opacity: passiveActivation.active ? 1 : 0.6,
                boxShadow: passiveActivation.active
                  ? `0 0 18px -5px ${palette.glow}`
                  : undefined,
              }}
            >
              <SparkleIcon className="h-4 w-4" />
              <span
                className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-slate-950"
                style={{
                  background: passiveActivation.active ? '#7ff0b2' : '#64748b',
                  boxShadow: passiveActivation.active
                    ? '0 0 8px #7ff0b2'
                    : undefined,
                }}
              />
            </span>
            <span
              className="text-[6px] font-black uppercase leading-none tracking-[0.04em]"
              style={{
                color: passiveActivation.active ? palette.accent : '#94a3b8',
              }}
            >
              {passiveActivation.active ? 'ON' : 'OFF'}
            </span>
          </div>
          {items.map((item) => {
            const isUlt = item.skillType === 'ultimate';
            const available = item.availability.available && !busy;
            const full = isUlt && item.availability.gauge >= item.availability.cost;
            const label = compactAvailabilityLabel(
              item.availability,
              locked || Boolean(cutscene),
              item.isTargeting,
              isComputerTurn,
            );
            return (
              <div key={item.skillType} className="flex flex-col items-center gap-0.5">
                <button
                  type="button"
                  className={`focus-ring relative grid h-9 w-9 place-items-center rounded-full border transition ${
                    available && full ? 'skill-ready-pulse' : ''
                  }`}
                  style={{
                    borderColor: full
                      ? palette.accent
                      : available
                        ? `${palette.accent}bb`
                        : 'rgba(128,150,205,0.24)',
                    background: `radial-gradient(circle at 35% 25%, ${palette.primary}${isUlt ? '66' : '44'}, ${palette.dark} 72%, rgba(4,7,14,0.96) 100%)`,
                    color: palette.accent,
                    opacity: available || full ? 1 : 0.48,
                    boxShadow: full
                      ? `0 0 18px -4px ${palette.glow}`
                      : undefined,
                  }}
                  aria-label={`${item.definition.name}. ${availabilityLabel(item.availability, locked, item.isTargeting, Boolean(cutscene), isComputerTurn)}. Costs ${item.definition.gaugeCost} Gauge ${item.definition.gaugeCost === 1 ? 'bar' : 'bars'}.`}
                  aria-disabled={!item.availability.available || busy}
                  disabled={!item.availability.available || busy}
                  title={`${item.definition.name} — ${item.definition.description}`}
                  onClick={() => handleUse(item.skillType)}
                >
                  <FactionSigil factionId={player.factionId} className="h-4 w-4" />
                  <span
                    className="absolute -right-1 -top-1 rounded border px-0.5 text-[6px] font-black"
                    style={{
                      borderColor: `${palette.accent}55`,
                      background: 'rgba(4,7,14,0.94)',
                      color: palette.accent,
                    }}
                  >
                    {isUlt ? '3' : '1'}
                  </span>
                </button>
                <span
                  className="text-[6px] font-black uppercase tracking-[0.06em]"
                  style={{ color: available || full ? palette.accent : '#94a3b8' }}
                >
                  {isUlt ? 'Ult' : 'Act'} · {label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[10px] font-black uppercase tracking-[0.22em] text-sky-200/65">
          Powers
        </span>
        <span
          className="flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.1em]"
          style={{ color: ultimateFull ? palette.accent : '#94a3b8' }}
        >
          <GaugePips gauge={player.gauge} cost={3} palette={palette} />
          {player.gauge}/3 Gauge
        </span>
      </div>

      <div
        className="rounded-xl border px-2.5 py-1.5"
        style={{
          borderColor: `${palette.accent}24`,
          background: 'rgba(3, 7, 15, 0.34)',
        }}
        title={`${passive.name} — ${passive.description} (${passiveActivation.label}: ${passiveActivation.detail})`}
      >
        <div className="flex items-center gap-1.5">
          <SparkleIcon
            className={`h-3.5 w-3.5 flex-none ${
              passiveActivation.active ? 'text-emerald-300' : 'text-slate-400'
            }`}
          />
          <span className="truncate text-[10px] font-bold text-white/90">
            {passive.name}
          </span>
          <span
            className="ml-auto flex-none rounded px-1 py-0.5 text-[7px] font-black uppercase tracking-[0.1em]"
            style={{
              background: passiveActivation.active
                ? 'rgba(127, 240, 178, 0.14)'
                : 'rgba(148, 163, 184, 0.12)',
              color: passiveActivation.active ? '#7ff0b2' : '#94a3b8',
            }}
          >
            {passiveActivation.label}
          </span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-[9px] leading-snug text-slate-400/80">
          {passiveActivation.detail}
        </p>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2">
        <ActionButton
          skillType="active"
          definition={activeDef}
          availability={activeAvailability}
          palette={palette}
          factionId={player.factionId}
          locked={locked}
          cutscene={Boolean(cutscene)}
          targeting={activeTargeting}
          computerTurn={isComputerTurn}
          onUse={handleUse}
        />
        <ActionButton
          skillType="ultimate"
          definition={ultimateDef}
          availability={ultimateAvailability}
          palette={palette}
          factionId={player.factionId}
          locked={locked}
          cutscene={Boolean(cutscene)}
          targeting={ultimateTargeting}
          computerTurn={isComputerTurn}
          onUse={handleUse}
        />
      </div>

      {effects.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-white/[0.06] pt-1.5">
          <span className="text-[7px] font-black uppercase tracking-[0.14em] text-slate-400/65">
            Effects
          </span>
          {effects.map((effect) => (
            <span
              key={effect.type}
              className="rounded px-1.5 py-0.5 text-[7px] font-black uppercase tracking-[0.06em]"
              style={{
                background: `${effect.color}20`,
                color: effect.color,
                border: `1px solid ${effect.color}33`,
              }}
              title={effect.detail}
            >
              {PLAYER_EFFECT_SHORT[effect.type] ?? effect.label}
            </span>
          ))}
        </div>
      ) : null}
      {busy ? (
        <span className="sr-only" aria-live="polite">
          Skill controls locked
        </span>
      ) : null}
    </div>
  );
}
