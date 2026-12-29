import { useMemo } from 'react';
import { useGameStore } from '../../stores/gameStore';
import { EffectLight } from './EffectLight';
import { FactionBurst } from './FactionBurst';
import { SkillProjectileFx } from './SkillProjectileFx';
import { buildEffectSpec } from './effectSpec';

export function EffectDirector() {
  const activeStep = useGameStore((state) => state.activeStep);
  const displayedState = useGameStore((state) => state.displayedState);

  const spec = useMemo(
    () =>
      buildEffectSpec(
        activeStep?.step ?? null,
        displayedState,
        activeStep?.startedAt ?? 0,
      ),
    [activeStep, displayedState],
  );

  return (
    <>
      {spec ? <FactionBurst key={spec.id} spec={spec} /> : null}
      <SkillProjectileFx />
      <EffectLight />
    </>
  );
}
