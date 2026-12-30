import type { TokenAssets } from '../tokens/tokenAssets';
import type { CutsceneState } from '../../stores/gameStore';
import type { CutsceneTarget } from './cutsceneTargets';

export interface HeroCutsceneProps {
  cutscene: CutsceneState;
  castMs: number;
  reducedMotion: boolean;
  assets: TokenAssets;
  targets: CutsceneTarget[];
  lowTier: boolean;
}
