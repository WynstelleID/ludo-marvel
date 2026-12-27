import { audioManager } from '../../audio/AudioManager';
import { FACTIONS } from '../../config/factions';
import { getActiveSeat } from '../../game/engine/moves';
import { getNextRollDiePreview } from '../../game/engine/selectors';
import { useGameStore } from '../../stores/gameStore';
import { DiceFace } from '../ui/Icons';

interface DiceControlsProps {
  variant?: 'full' | 'compact';
}

export function DiceControls({ variant = 'full' }: DiceControlsProps) {
  const displayedState = useGameStore((state) => state.displayedState);
  const activeStep = useGameStore((state) => state.activeStep);
  const locked = useGameStore((state) => state.locked);
  const selectedTokenId = useGameStore((state) => state.selectedTokenId);
  const rollDice = useGameStore((state) => state.rollDice);

  if (!displayedState) return null;
  const seat = getActiveSeat(displayedState);
  const player = displayedState.players[seat];
  if (!player) return null;
  const faction = FACTIONS[player.factionId];
  const palette = faction.palette;
  const isComputerTurn = player.participantType === 'computer';
  const phase = displayedState.phase;
  const upcomingPreview = phase === 'roll' ? getNextRollDiePreview(displayedState, seat) : null;

  let dieValue: number | null = null;
  let caption = 'Dice';
  let statusText = `${faction.name}, roll the dice.`;
  let buttonLabel = 'Roll Dice';
  let rolling = false;

  if (phase === 'gameOver') {
    dieValue = displayedState.lastRoll?.hidden
      ? null
      : (displayedState.lastRoll?.value ?? null);
    caption = 'Final roll';
    statusText = 'Match complete.';
    buttonLabel = 'Match Over';
  } else if (activeStep) {
    const step = activeStep.step;
    if (step.kind === 'dice') {
      rolling = true;
      caption = step.skillName ? 'Ultimate D4' : `D${step.dieType.slice(1)} rolling`;
      statusText = step.skillName
        ? `${faction.name} rolls D4 for ${step.skillName}…`
        : 'Dice in motion…';
      buttonLabel = 'Rolling…';
    } else if (step.kind === 'notice' && step.value !== undefined) {
      dieValue = step.hidden ? null : step.value;
      caption = step.hidden ? 'Hidden' : 'Result';
      statusText =
        step.noticeType === 'noMoves'
          ? step.hidden
            ? `${faction.name} rolled a hidden die — no legal move.`
            : `${faction.name} rolled ${step.value} — no legal move.`
          : step.hidden
            ? `${faction.name} gets an extra turn.`
            : `${faction.name} rolled ${step.value} — extra turn!`;
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'move') {
      dieValue = displayedState.rollHidden
        ? null
        : (displayedState.dice ?? displayedState.lastRoll?.value ?? null);
      caption = displayedState.rollHidden ? 'Hidden' : 'Move';
      statusText = 'Advancing a token…';
      buttonLabel = 'Moving…';
    } else if (step.kind === 'capture') {
      dieValue = displayedState.rollHidden
        ? null
        : (displayedState.dice ?? displayedState.lastRoll?.value ?? null);
      caption = 'Stomp';
      statusText = 'Stomp impact!';
      buttonLabel = 'Stomping…';
    } else if (step.kind === 'finish') {
      dieValue = displayedState.rollHidden
        ? null
        : (displayedState.dice ?? displayedState.lastRoll?.value ?? null);
      caption = 'Finish';
      statusText = 'Token reached home!';
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'skill') {
      dieValue = displayedState.lastRoll?.hidden
        ? null
        : (displayedState.lastRoll?.value ?? null);
      caption = 'Skill';
      statusText = `${step.name} activates…`;
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'ultimateCast') {
      dieValue = null;
      caption = 'Ultimate';
      statusText = `${step.name} — cinematic cutscene!`;
      buttonLabel = 'Cinematic…';
    } else if (step.kind === 'ultimateEnd') {
      dieValue = null;
      caption = 'Cinematic';
      statusText = 'Returning to the board…';
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'skillReturn') {
      dieValue = null;
      caption = 'Shadow of the Void';
      statusText = 'The Void consumes a token…';
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'passiveDefense') {
      dieValue = null;
      caption = 'D6 duel';
      statusText = step.defended
        ? `${step.defenderRoll} > ${step.attackerRoll} — stomp prevented!`
        : `${step.attackerRoll} vs ${step.defenderRoll} — stomp proceeds.`;
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'status') {
      dieValue = null;
      caption = 'Status';
      statusText = 'Applying status effect…';
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'gauge') {
      dieValue = null;
      caption = 'Gauge';
      statusText = step.delta > 0 ? 'Gauge gained!' : 'Gauge spent…';
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'victory') {
      dieValue = displayedState.lastRoll?.hidden
        ? null
        : (displayedState.lastRoll?.value ?? displayedState.dice ?? null);
      caption = 'Final roll';
      statusText = 'Victory!';
      buttonLabel = 'Match Over';
    } else {
      dieValue = displayedState.lastRoll?.hidden
        ? null
        : (displayedState.lastRoll?.value ?? null);
      statusText = 'Resolving…';
      buttonLabel = 'Resolving…';
    }
  } else if (phase === 'skillTarget' && displayedState.pendingSkill) {
    dieValue = displayedState.pendingSkill.rollLimit;
    caption = displayedState.pendingSkill.rollLimit !== null ? 'D4 roll' : 'Targeting';
    statusText =
      displayedState.pendingSkill.rollLimit !== null
        ? `D4 rolled ${displayedState.pendingSkill.rollLimit} — select up to ${displayedState.pendingSkill.maxTargets} target${displayedState.pendingSkill.maxTargets === 1 ? '' : 's'} in the skill panel.`
        : 'Choose skill targets, then confirm or cancel.';
    buttonLabel = 'Choose Target';
  } else if (displayedState.dice !== null) {
    dieValue = displayedState.rollHidden ? null : displayedState.dice;
    caption = displayedState.rollHidden
      ? 'Hidden roll'
      : `D${displayedState.diceType?.slice(1) ?? '6'} roll`;
    statusText = displayedState.rollHidden
      ? selectedTokenId
        ? 'Hidden dice — tap Move Token to move.'
        : 'Hidden dice — pick a token to move.'
      : selectedTokenId
        ? `Rolled ${displayedState.dice}. Tap the highlighted tile to move.`
        : `Rolled ${displayedState.dice}. Pick a token, then a tile.`;
    buttonLabel = 'Move Token';
  } else if (phase === 'roll') {
    const lastRoll = displayedState.lastRoll;
    const lastHidden = Boolean(lastRoll?.hidden);
    dieValue = lastHidden ? null : (lastRoll?.value ?? null);
    caption = lastHidden
      ? 'Last roll hidden'
      : lastRoll
        ? `Last roll · D${lastRoll.dieType.slice(1)}`
        : 'Dice';
    if (upcomingPreview?.doomPassive) {
      caption = 'D8 active';
      statusText = `${faction.name}: THERE IS ONLY DOOM! — one token out, roll D8.`;
    } else if (upcomingPreview?.mindHexCurse) {
      caption = 'D4 curse';
      statusText = `${faction.name}: Mind Hex active — this roll uses D4.`;
    } else if (lastHidden) {
      statusText = `${faction.name}, the last roll stays hidden. Roll the dice.`;
    } else {
      statusText = `${faction.name}, roll the dice.`;
    }
    buttonLabel = 'Roll Dice';
  } else if (phase === 'move') {
    dieValue = displayedState.rollHidden ? null : displayedState.dice;
    caption = displayedState.rollHidden
      ? 'Hidden roll'
      : `D${displayedState.diceType?.slice(1) ?? '6'} roll`;
    statusText = displayedState.rollHidden
      ? 'Hidden dice — select a token to move.'
      : 'Select a token to move.';
    buttonLabel = 'Move Token';
  }

  if (isComputerTurn && !activeStep && phase !== 'gameOver') {
    buttonLabel = 'COM Turn';
    if (phase === 'skillTarget') {
      caption = 'Targeting';
      statusText = `${player.name} is choosing targets…`;
    } else if (phase === 'move') {
      caption = displayedState.rollHidden
        ? 'Hidden roll'
        : `D${displayedState.diceType?.slice(1) ?? '6'} roll`;
      statusText = `${player.name} is moving a token…`;
    } else {
      caption = upcomingPreview?.doomPassive
        ? 'D8 active'
        : upcomingPreview?.mindHexCurse
          ? 'D4 curse'
          : 'COM turn';
      statusText = `${player.name} is thinking…`;
    }
  }

  const canRoll = !locked && phase === 'roll' && !activeStep && !isComputerTurn;
  const canSubmitMove =
    !locked &&
    phase === 'move' &&
    selectedTokenId !== null &&
    !activeStep &&
    !isComputerTurn;
  const pickingTarget =
    !locked && phase === 'skillTarget' && !activeStep && !isComputerTurn;
  const buttonActive = canRoll || canSubmitMove;
  const showValue = rolling ? null : dieValue;
  const compactCaption = caption === 'Current roll' ? 'Roll' : caption;
  const indicatorActive = Boolean(
    phase === 'roll' && upcomingPreview && upcomingPreview.dieType !== 'd6',
  );
  const dimmed =
    !rolling &&
    dieValue === null &&
    !indicatorActive &&
    !(phase === 'move' && displayedState.rollHidden);

  const shortLabel =
    buttonLabel === 'Roll Dice'
      ? 'Roll'
      : buttonLabel === 'Move Token'
        ? 'Move'
        : buttonLabel === 'Match Over'
          ? 'Over'
          : buttonLabel === 'Choose Target'
            ? 'Target'
            : buttonLabel === 'COM Turn'
              ? 'COM'
              : caption.includes('rolling') || buttonLabel === 'Rolling…'
                ? 'Rolling'
                : 'Wait';

  const compactStatusText =
    isComputerTurn && !activeStep && phase !== 'gameOver'
      ? phase === 'skillTarget'
        ? 'Target'
        : phase === 'move'
          ? 'Moving'
          : 'Thinking'
      : phase === 'roll'
        ? upcomingPreview?.doomPassive
          ? 'D8 active'
          : upcomingPreview?.mindHexCurse
            ? 'D4 curse'
            : 'Ready'
        : phase === 'skillTarget'
          ? 'Target'
          : phase === 'move'
            ? displayedState.rollHidden
              ? 'Hidden'
              : 'Move'
            : phase === 'gameOver'
              ? 'Done'
              : statusText;

  const handleRoll = () => {
    void audioManager.unlock();
    if (phase === 'move') {
      useGameStore.getState().moveSelectedToken();
      return;
    }
    rollDice();
  };

  if (variant === 'compact') {
    return (
      <div
        className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl border px-2.5 py-2"
        style={{
          borderColor: `${palette.accent}2e`,
          background:
            'linear-gradient(150deg, rgba(12, 20, 38, 0.78), rgba(4, 7, 14, 0.86))',
        }}
      >
        <div
          className="grid h-11 w-11 flex-none place-items-center rounded-xl border"
          style={{
            borderColor: `${palette.accent}55`,
            background: `radial-gradient(circle at 35% 25%, ${palette.primary}3d, rgba(5, 8, 15, 0.9) 80%)`,
            color: dimmed ? '#93a3c4' : palette.accent,
            opacity: dimmed ? 0.75 : 1,
          }}
        >
          <DiceFace value={showValue} className="h-8 w-8" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-black leading-none tabular-nums text-white">
              {rolling ? '·' : dieValue ?? (displayedState.rollHidden ? '?' : '—')}
            </span>
            <span className="shrink-0 text-[8px] font-bold uppercase tracking-[0.1em] text-slate-400/80">
              {compactCaption}
            </span>
          </div>
          <div className="mt-0.5 line-clamp-2 text-[9px] leading-tight text-slate-400/75">
            {compactStatusText}
          </div>
        </div>
        <button
          type="button"
          className="btn-primary focus-ring min-w-[72px] flex-none px-3 py-2.5 text-[10px] tracking-[0.08em]"
          aria-disabled={!buttonActive}
          disabled={isComputerTurn}
          aria-label={buttonLabel}
          onClick={handleRoll}
        >
          {shortLabel}
        </button>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.22em] text-sky-200/65">
          Dice
          {phase === 'roll' && upcomingPreview ? (
            <span
              className="rounded-md border px-1.5 py-0.5 text-[8px] font-black tracking-[0.12em]"
              style={{
                borderColor:
                  upcomingPreview.dieType === 'd8'
                    ? `${palette.accent}66`
                    : upcomingPreview.dieType === 'd4'
                      ? 'rgba(255,93,122,.55)'
                      : 'rgba(148,163,184,.22)',
                color:
                  upcomingPreview.dieType === 'd8'
                    ? palette.accent
                    : upcomingPreview.dieType === 'd4'
                      ? '#ff8da1'
                      : '#94a3b8',
                background:
                  upcomingPreview.dieType === 'd8'
                    ? `${palette.primary}22`
                    : upcomingPreview.dieType === 'd4'
                      ? 'rgba(255,93,122,.12)'
                      : 'transparent',
              }}
            >
              {upcomingPreview.dieType === 'd8'
                ? 'D8 · There Is Only Doom'
                : upcomingPreview.dieType === 'd4'
                  ? 'D4 · Mind Hex'
                  : 'D6'}
            </span>
          ) : null}
        </span>
        <span className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em]">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{
              background: buttonActive || pickingTarget ? palette.accent : '#64748b',
              boxShadow:
                buttonActive || pickingTarget ? `0 0 8px ${palette.glow}` : undefined,
            }}
          />
          <span
            style={{
              color: buttonActive || pickingTarget ? palette.accent : '#94a3b8',
            }}
          >
            {canRoll
              ? 'Ready'
              : canSubmitMove
                ? 'Ready to move'
                : pickingTarget
                  ? 'Choose target'
                  : rolling
                    ? 'Rolling'
                    : phase === 'move'
                      ? 'Choose move'
                      : 'Waiting'}
          </span>
        </span>
      </div>
      <div className="flex items-center gap-3">
        <div
          className="grid h-16 w-16 flex-none place-items-center rounded-2xl border"
          style={{
            borderColor: `${palette.accent}55`,
            background: `radial-gradient(circle at 35% 25%, ${palette.primary}44, rgba(5, 8, 15, 0.92) 80%)`,
            color: dimmed ? '#93a3c4' : palette.accent,
            opacity: dimmed ? 0.72 : 1,
            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.12), 0 0 26px -10px ${palette.glow}`,
          }}
        >
          <DiceFace value={showValue} className="h-11 w-11" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[2rem] font-black leading-none tabular-nums text-white">
              {rolling ? '·' : dieValue ?? (displayedState.rollHidden ? '?' : '—')}
            </span>
            <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400/80">
              {caption}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-400/80">
            {statusText}
          </p>
        </div>
        <button
          type="button"
          className="btn-primary focus-ring min-w-[122px] flex-none px-4 py-3 text-[11px] tracking-[0.1em]"
          aria-disabled={!buttonActive}
          disabled={isComputerTurn}
          aria-label={buttonLabel}
          onClick={handleRoll}
        >
          {buttonLabel}
        </button>
      </div>
    </div>
  );
}
