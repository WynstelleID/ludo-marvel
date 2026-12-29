import { audioManager } from '../../audio/AudioManager';
import { FACTIONS } from '../../config/factions';
import { getActiveSeat } from '../../game/engine/moves';
import { getNextRollDiePreview } from '../../game/engine/selectors';
import { getPendingDiceActorSeat } from '../../game/engine/types';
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
  const rollPendingDice = useGameStore((state) => state.rollPendingDice);

  if (!displayedState) return null;
  const seat = getActiveSeat(displayedState);
  const player = displayedState.players[seat];
  if (!player) return null;
  const faction = FACTIONS[player.factionId];
  const palette = faction.palette;
  const isComputerTurn = player.participantType === 'computer';
  const phase = displayedState.phase;
  const upcomingPreview =
    phase === 'roll' ? getNextRollDiePreview(displayedState, seat) : null;
  const pendingDice = phase === 'pendingDice' ? displayedState.pendingDice : null;
  const pendingActorSeat = pendingDice ? getPendingDiceActorSeat(pendingDice) : null;
  const pendingActor =
    pendingActorSeat !== null ? displayedState.players[pendingActorSeat] : null;
  const pendingActorIsComputer = pendingActor?.participantType === 'computer';

  let dieValue: number | null = null;
  let bonusValue: number | null = null;
  let caption = 'Dice';
  let statusText = `${faction.name}, roll the dice.`;
  let buttonLabel = 'Roll Dice';
  let rolling = false;
  let dieHidden = false;
  // Sentry/Thor defense duel: colour the Roll button by the current roller's role
  // (attacker = green, defender = yellow).
  let duelRole: 'attacker' | 'defender' | null = null;

  if (phase === 'gameOver') {
    dieHidden = Boolean(displayedState.lastRoll?.hidden);
    dieValue = dieHidden ? null : (displayedState.lastRoll?.value ?? null);
    caption = 'Final roll';
    statusText = 'Match complete.';
    buttonLabel = 'Match Over';
  } else if (activeStep) {
    const step = activeStep.step;
    if (step.kind === 'dice') {
      rolling = true;
      dieHidden = step.hidden;
      caption = step.skillName
        ? 'Ultimate D4'
        : step.bonusPending
          ? 'D6 rolling'
          : step.bonus
            ? step.dieType === 'd2'
              ? 'Bonus D2 rolling'
              : 'D6 + D2 rolling'
            : `D${step.dieType.slice(1)} rolling`;
      statusText = step.skillName
        ? `${faction.name} rolls D4 for ${step.skillName}…`
        : step.bonusPending
          ? `${faction.name} rolls D6 for There Is Only Doom!…`
          : step.bonus && step.dieType === 'd2'
            ? `${faction.name} rolls the bonus D2 for There Is Only Doom!…`
            : step.bonus
              ? `${faction.name} rolls D6 + D2 for There Is Only Doom!…`
              : 'Dice in motion…';
      buttonLabel = 'Rolling…';
    } else if (step.kind === 'stunConsumed') {
      dieHidden = step.hidden;
      dieValue = step.hidden ? null : step.value;
      caption = 'Stunned';
      statusText = step.hidden
        ? `${faction.name} attempts to move a stunned token — the hidden roll is consumed and the token stays put.`
        : `${faction.name} rolled ${step.value} — STUN breaks, the roll is consumed and the token stays put.`;
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'duelDie') {
      const actorFaction = displayedState.players[step.seat]?.factionId ?? 'sentry';
      const actorName = FACTIONS[actorFaction].name;
      const roleLabel = step.role === 'defender' ? 'defense' : 'attack';
      duelRole = step.role;
      caption = 'Defense duel';
      statusText = `${actorName} (${step.role}) rolls D6 for ${roleLabel}…`;
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'luckHexRolled') {
      dieValue = step.movementValue;
      caption = 'Luck Hex';
      statusText = `Original ${step.originalValue} vs Luck Hex ${step.additionalValue} — moving ${step.movementValue}.`;
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'mjolnirRolled') {
      const actorFaction = displayedState.players[step.seat]?.factionId ?? 'thor';
      const actorName = FACTIONS[actorFaction].name;
      dieValue = step.value;
      caption = 'Flight of Mjolnir';
      statusText = `${actorName} rolled D3: ${step.value} — added to the boosted token's next move.`;
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'notice' && step.value !== undefined) {
      dieHidden = Boolean(step.hidden);
      dieValue = dieHidden ? null : step.value;
      caption = dieHidden ? 'Hidden' : 'Result';
      const isStompExtra =
        step.noticeType === 'extraTurn' && step.extraReason === 'stomp';
      const isFinishExtra =
        step.noticeType === 'extraTurn' && step.extraReason === 'finish';
      statusText =
        step.noticeType === 'noMoves'
          ? dieHidden
            ? `${faction.name} rolled a hidden die — no legal move.`
            : `${faction.name} rolled ${step.value} — no legal move.`
          : isStompExtra
            ? `${faction.name} stomped a rival and keeps the turn.`
            : isFinishExtra
              ? `${faction.name} brought a token home — extra roll!`
              : dieHidden
                ? `${faction.name} gets an extra turn.`
                : `${faction.name} rolled ${step.value} — extra turn!`;
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'move') {
      dieHidden = displayedState.rollHidden;
      dieValue = dieHidden
        ? null
        : (displayedState.dice ?? displayedState.lastRoll?.value ?? null);
      caption = dieHidden ? 'Hidden' : 'Move';
      statusText = 'Advancing a token…';
      buttonLabel = 'Moving…';
    } else if (step.kind === 'capture') {
      dieHidden = displayedState.rollHidden;
      dieValue = dieHidden
        ? null
        : (displayedState.dice ?? displayedState.lastRoll?.value ?? null);
      caption = 'Stomp';
      statusText = 'Stomp impact!';
      buttonLabel = 'Stomping…';
    } else if (step.kind === 'finish') {
      dieHidden = displayedState.rollHidden;
      dieValue = dieHidden
        ? null
        : (displayedState.dice ?? displayedState.lastRoll?.value ?? null);
      caption = 'Finish';
      statusText = 'Token reached home!';
      buttonLabel = 'Resolving…';
    } else if (step.kind === 'skill') {
      dieHidden = Boolean(displayedState.lastRoll?.hidden);
      dieValue = dieHidden ? null : (displayedState.lastRoll?.value ?? null);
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
      dieHidden = Boolean(displayedState.lastRoll?.hidden);
      dieValue = dieHidden
        ? null
        : (displayedState.lastRoll?.value ?? displayedState.dice ?? null);
      caption = 'Final roll';
      statusText = 'Victory!';
      buttonLabel = 'Match Over';
    } else {
      dieHidden = Boolean(displayedState.lastRoll?.hidden);
      dieValue = dieHidden ? null : (displayedState.lastRoll?.value ?? null);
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
  } else if (phase === 'pendingDice' && pendingDice) {
    if (pendingDice.kind === 'doomBonus') {
      const actor = displayedState.players[pendingDice.seat];
      const actorName = actor ? FACTIONS[actor.factionId].name : 'Doom';
      dieHidden = displayedState.rollHidden;
      dieValue = dieHidden ? null : pendingDice.baseValue;
      caption = 'There Is Only Doom';
      statusText = dieHidden
        ? `${actorName}: roll the bonus D2 (the D6 roll is hidden).`
        : `${actorName} rolled D6: ${pendingDice.baseValue}. Roll the bonus D2 manually and add it to the total.`;
      buttonLabel = 'Roll Bonus D2';
    } else if (pendingDice.kind === 'luckHex') {
      const actor = displayedState.players[pendingDice.seat];
      const actorName = actor ? FACTIONS[actor.factionId].name : 'The hexed player';
      dieHidden = displayedState.rollHidden;
      caption = 'Luck Hex';
      statusText = dieHidden
        ? `${actorName}: roll the Luck Hex D6 (the original roll is hidden).`
        : `${actorName}: roll the additional Luck Hex D6 — original roll ${displayedState.dice ?? '?'}, movement uses the lower value.`;
      buttonLabel = 'Roll Luck Hex';
    } else if (pendingDice.kind === 'mjolnirFlight') {
      const actor = displayedState.players[pendingDice.seat];
      const actorName = actor ? FACTIONS[actor.factionId].name : 'Thor';
      dieValue = null;
      caption = 'Flight of Mjolnir';
      statusText = `${actorName}: roll the D3 for Flight of Mjolnir — the result is added to the boosted token's next move.`;
      buttonLabel = 'Roll Mjolnir D3';
    } else {
      const isDefenderTurn = pendingDice.defenderRoll === null;
      const actorSeat = isDefenderTurn
        ? pendingDice.defenderSeat
        : pendingDice.attackerSeat;
      const actor = displayedState.players[actorSeat];
      const actorName = actor ? FACTIONS[actor.factionId].name : 'Player';
      duelRole = isDefenderTurn ? 'defender' : 'attacker';
      dieValue = isDefenderTurn ? null : (pendingDice.defenderRoll ?? null);
      caption = isDefenderTurn ? 'Defense duel · Defender' : 'Defense duel · Attacker';
      statusText = isDefenderTurn
        ? `${actorName} (defender) rolls D6 to defend the stomp.`
        : `${actorName} (attacker) rolls D6 to attack — defense rolled ${pendingDice.defenderRoll}.`;
      buttonLabel = isDefenderTurn ? 'Roll Defense D6' : 'Roll Attack D6';
    }
  } else if (displayedState.dice !== null) {
    dieHidden = displayedState.rollHidden;
    dieValue = dieHidden ? null : displayedState.dice;
    bonusValue = dieHidden ? null : (displayedState.diceBonus?.value ?? null);
    caption = dieHidden
      ? 'Hidden roll'
      : displayedState.diceBonus
        ? 'D6 + D2 roll'
        : `D${displayedState.diceType?.slice(1) ?? '6'} roll`;
    statusText = dieHidden
      ? selectedTokenId
        ? 'Hidden dice — tap Move Token to move.'
        : 'Hidden dice — pick a token to move.'
      : displayedState.diceBonus
        ? `Rolled D6 ${displayedState.diceBase ?? ''} + D2 ${displayedState.diceBonus.value} = ${displayedState.dice}. Pick a token, then a tile.`
        : selectedTokenId
          ? `Rolled ${displayedState.dice}. Tap the highlighted tile to move.`
          : `Rolled ${displayedState.dice}. Pick a token, then a tile.`;
    buttonLabel = 'Move Token';
  } else if (phase === 'roll') {
    const lastRoll = displayedState.lastRoll;
    const lastHidden = Boolean(lastRoll?.hidden);
    dieHidden = lastHidden;
    dieValue = lastHidden ? null : (lastRoll?.value ?? null);
    caption = lastHidden
      ? 'Last roll hidden'
      : lastRoll
        ? `Last roll · ${lastRoll.bonus ? 'D6 + D2' : `D${lastRoll.dieType.slice(1)}`}`
        : 'Dice';
    if (upcomingPreview?.doomPassive) {
      caption = 'D6 + D2 active';
      statusText = `${faction.name}: THERE IS ONLY DOOM! — one token out, roll D6 + D2.`;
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
    dieHidden = displayedState.rollHidden;
    dieValue = dieHidden ? null : displayedState.dice;
    caption = dieHidden
      ? 'Hidden roll'
      : displayedState.diceBonus
        ? 'D6 + D2 roll'
        : `D${displayedState.diceType?.slice(1) ?? '6'} roll`;
    statusText = dieHidden
      ? 'Hidden dice — select a token to move.'
      : 'Select a token to move.';
    buttonLabel = 'Move Token';
  }

  const pendingDiceInteraction =
    !activeStep && phase === 'pendingDice' && Boolean(pendingDice);
  const pendingDiceAwaitingComputer = pendingDiceInteraction && pendingActorIsComputer;

  if (pendingDiceInteraction) {
    if (pendingDiceAwaitingComputer) {
      buttonLabel = 'COM Rolling';
    }
  } else if (isComputerTurn && !activeStep && phase !== 'gameOver') {
    buttonLabel = 'COM Turn';
    if (phase === 'skillTarget') {
      caption = 'Targeting';
      statusText = `${player.name} is choosing targets…`;
    } else if (phase === 'move') {
      caption = displayedState.rollHidden
        ? 'Hidden roll'
        : displayedState.diceBonus
          ? 'D6 + D2 roll'
          : `D${displayedState.diceType?.slice(1) ?? '6'} roll`;
      statusText = `${player.name} is moving a token…`;
    } else {
      caption = upcomingPreview?.doomPassive
        ? 'D6 + D2 active'
        : upcomingPreview?.mindHexCurse
          ? 'D4 curse'
          : 'COM turn';
      statusText = `${player.name} is thinking…`;
    }
  }

  const canRoll = !locked && phase === 'roll' && !activeStep && !isComputerTurn;
  const canRollPending =
    !locked &&
    phase === 'pendingDice' &&
    !activeStep &&
    Boolean(pendingDice) &&
    !pendingActorIsComputer;
  const canSubmitMove =
    !locked &&
    phase === 'move' &&
    selectedTokenId !== null &&
    !activeStep &&
    !isComputerTurn;
  const pickingTarget =
    !locked && phase === 'skillTarget' && !activeStep && !isComputerTurn;
  const buttonActive = canRoll || canSubmitMove || canRollPending;
  const showValue = rolling ? null : dieValue;
  const compactCaption = caption === 'Current roll' ? 'Roll' : caption;
  const indicatorActive = Boolean(
    phase === 'roll' &&
    upcomingPreview &&
    (upcomingPreview.dieType !== 'd6' || upcomingPreview.doomPassive),
  );
  const dimmed =
    !rolling &&
    dieValue === null &&
    !indicatorActive &&
    !dieHidden &&
    !pendingDiceInteraction &&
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
              : buttonLabel === 'Roll Bonus D2'
                ? 'D2'
                : buttonLabel === 'Roll Luck Hex'
                  ? 'Luck Hex'
                  : buttonLabel === 'Roll Mjolnir D3'
                    ? 'D3'
                    : buttonLabel === 'Roll Defense D6'
                      ? 'Defend'
                      : buttonLabel === 'Roll Attack D6'
                        ? 'Attack'
                        : buttonLabel === 'COM Rolling'
                          ? 'COM'
                          : caption.includes('rolling') || buttonLabel === 'Rolling…'
                            ? 'Rolling'
                            : 'Wait';

  const compactStatusText = pendingDiceInteraction
    ? pendingDice?.kind === 'doomBonus'
      ? 'Bonus D2'
      : pendingDice?.kind === 'luckHex'
        ? 'Luck Hex D6'
        : pendingDice?.kind === 'mjolnirFlight'
          ? 'Mjolnir D3'
          : 'Duel D6'
    : isComputerTurn && !activeStep && phase !== 'gameOver'
      ? phase === 'skillTarget'
        ? 'Target'
        : phase === 'move'
          ? 'Moving'
          : 'Thinking'
      : phase === 'roll'
        ? upcomingPreview?.doomPassive
          ? 'D6 + D2'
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

  const duelColorClass =
    duelRole === 'attacker'
      ? 'btn-duel-attacker'
      : duelRole === 'defender'
        ? 'btn-duel-defender'
        : '';

  const handleRoll = () => {
    void audioManager.unlock();
    // Ignore repeated clicks while the roll animation timeline is playing.
    if (locked) return;
    if (phase === 'move') {
      useGameStore.getState().moveSelectedToken();
      return;
    }
    if (phase === 'pendingDice') {
      rollPendingDice();
      return;
    }
    rollDice();
  };

  if (variant === 'compact') {
    return (
      <div
        className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl border px-2 py-1.5"
        style={{
          borderColor: `${palette.accent}2e`,
          background:
            'linear-gradient(150deg, rgba(12, 20, 38, 0.78), rgba(4, 7, 14, 0.86))',
        }}
      >
        <div
          className="grid h-9 w-9 flex-none place-items-center rounded-xl border"
          style={{
            borderColor: `${palette.accent}55`,
            background: `radial-gradient(circle at 35% 25%, ${palette.primary}3d, rgba(5, 8, 15, 0.9) 80%)`,
            color: dimmed ? '#93a3c4' : palette.accent,
            opacity: dimmed ? 0.75 : 1,
          }}
        >
          <DiceFace value={showValue} className="h-7 w-7" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-black leading-none tabular-nums text-white">
              {rolling ? '·' : (dieValue ?? (dieHidden ? '?' : '—'))}
              {!rolling && bonusValue !== null ? (
                <span className="ml-0.5 text-[10px] font-bold text-slate-300">
                  +{bonusValue}
                </span>
              ) : null}
            </span>
            <span className="shrink-0 truncate text-[8px] font-bold uppercase tracking-[0.1em] text-slate-400/80">
              {compactCaption}
            </span>
          </div>
          <div className="mt-0.5 line-clamp-1 text-[8px] leading-tight text-slate-400/75">
            {compactStatusText}
          </div>
        </div>
        <button
          type="button"
          className={`btn-roll-compact focus-ring ${duelColorClass}`.trim()}
          aria-disabled={!buttonActive}
          disabled={
            pendingDiceInteraction ? pendingActorIsComputer : isComputerTurn || locked
          }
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
                borderColor: upcomingPreview.doomPassive
                  ? `${palette.accent}66`
                  : upcomingPreview.dieType === 'd4'
                    ? 'rgba(255,93,122,.55)'
                    : 'rgba(148,163,184,.22)',
                color: upcomingPreview.doomPassive
                  ? palette.accent
                  : upcomingPreview.dieType === 'd4'
                    ? '#ff8da1'
                    : '#94a3b8',
                background: upcomingPreview.doomPassive
                  ? `${palette.primary}22`
                  : upcomingPreview.dieType === 'd4'
                    ? 'rgba(255,93,122,.12)'
                    : 'transparent',
              }}
            >
              {upcomingPreview.doomPassive
                ? 'D6 + D2 · There Is Only Doom'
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
              : canRollPending
                ? 'Ready to roll'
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
              {rolling ? '·' : (dieValue ?? (dieHidden ? '?' : '—'))}
              {!rolling && bonusValue !== null ? (
                <span className="ml-1 text-sm font-bold text-slate-300">
                  +{bonusValue}
                </span>
              ) : null}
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
          className={`btn-primary focus-ring min-w-[122px] flex-none px-4 py-3 text-[11px] tracking-[0.1em] ${duelColorClass}`.trim()}
          aria-disabled={!buttonActive}
          disabled={
            pendingDiceInteraction ? pendingActorIsComputer : isComputerTurn || locked
          }
          aria-label={buttonLabel}
          onClick={handleRoll}
        >
          {buttonLabel}
        </button>
      </div>
    </div>
  );
}
