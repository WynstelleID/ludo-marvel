import type { FactionId } from '../../config/factions';
import type { TokenAssets } from './tokenAssets';

interface TokenFigureProps {
  factionId: FactionId;
  assets: TokenAssets;
}

/**
 * Renders a hero token from the pre-merged per-material figure geometry.
 *
 * Each faction's ~19 individual part meshes (base, trim, cape, torso, arms,
 * head and hero details) are merged by material in `tokenAssets`, so the
 * figure is 5-7 meshes instead of ~19. With 16 tokens on the board this
 * removes ~200 draw calls per frame while looking identical.
 */
export function TokenFigure({ factionId, assets }: TokenFigureProps) {
  const parts = assets.figures[factionId];

  return (
    <group>
      {parts.map((part, index) => (
        <mesh
          key={index}
          geometry={part.geometry}
          material={part.material}
          castShadow={part.castShadow}
          receiveShadow={part.receiveShadow}
        />
      ))}
    </group>
  );
}
