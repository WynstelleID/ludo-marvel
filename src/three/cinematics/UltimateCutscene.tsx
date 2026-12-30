import { useMemo, type ComponentType } from 'react';
import type { FactionId } from '../../config/factions';
import { getUltimateDuration } from '../../game/skills/config';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore, type CutsceneState } from '../../stores/gameStore';
import { useQualityProfile } from '../quality';
import { createTokenAssets, type TokenAssets } from '../tokens/tokenAssets';
import { buildCutsceneTargets } from './cutsceneTargets';
import type { HeroCutsceneProps } from './cutsceneTypes';
import { DoomCutscene } from './scenes/DoomCutscene';
import { GhostRiderCutscene } from './scenes/GhostRiderCutscene';
import { PantherCutscene } from './scenes/PantherCutscene';
import { ScarletCutscene } from './scenes/ScarletCutscene';
import { SentryCutscene } from './scenes/SentryCutscene';
import { StormCutscene } from './scenes/StormCutscene';
import { StrangeCutscene } from './scenes/StrangeCutscene';
import { ThorCutscene } from './scenes/ThorCutscene';

/**
 * Token assets for the cutscene are cached for the session instead of being
 * rebuilt and disposed per ultimate: the hero figure shares the token asset
 * materials, so keeping one instance avoids recompiling its shaders and
 * re-uploading geometry on every cinematic.
 */
let cutsceneTokenAssets: TokenAssets | null = null;
function getCutsceneTokenAssets(): TokenAssets {
  if (!cutsceneTokenAssets) cutsceneTokenAssets = createTokenAssets();
  return cutsceneTokenAssets;
}

const HERO_SCENES: Record<FactionId, ComponentType<HeroCutsceneProps>> = {
  doom: DoomCutscene,
  scarlet: ScarletCutscene,
  thor: ThorCutscene,
  sentry: SentryCutscene,
  strange: StrangeCutscene,
  blackpanther: PantherCutscene,
  ghostrider: GhostRiderCutscene,
  storm: StormCutscene,
};

function UltimateCutsceneScene({
  cutscene,
  assets,
}: {
  cutscene: CutsceneState;
  assets: TokenAssets;
}) {
  const reducedMotion = useReducedMotion();
  const profile = useQualityProfile();
  const displayedState = useGameStore((state) => state.displayedState);
  const pendingState = useGameStore((state) => state.pendingState);
  const targets = useMemo(
    () => buildCutsceneTargets(cutscene, displayedState, pendingState),
    [cutscene, displayedState, pendingState],
  );
  const castMs = getUltimateDuration(cutscene.factionId);
  const HeroScene = HERO_SCENES[cutscene.factionId];

  return (
    <HeroScene
      cutscene={cutscene}
      castMs={castMs}
      reducedMotion={reducedMotion}
      assets={assets}
      targets={targets}
      lowTier={profile.tier === 'low'}
    />
  );
}

export function UltimateCutscene() {
  const cutscene = useGameStore((state) => state.cutscene);
  const assets = useMemo(() => getCutsceneTokenAssets(), []);
  if (!cutscene) return null;
  return <UltimateCutsceneScene key={cutscene.id} cutscene={cutscene} assets={assets} />;
}
