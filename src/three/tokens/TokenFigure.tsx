import type { FactionId } from '../../config/factions';
import type { TokenAssets } from './tokenAssets';

interface TokenFigureProps {
  factionId: FactionId;
  assets: TokenAssets;
}

export function TokenFigure({ factionId, assets }: TokenFigureProps) {
  const { geometries: g } = assets;
  const m = assets.factions[factionId];

  const isDoom = factionId === 'doom';
  const isScarlet = factionId === 'scarlet';
  const isThor = factionId === 'thor';
  const isSentry = factionId === 'sentry';

  return (
    <group>
      <mesh
        geometry={g.base}
        material={assets.baseMaterial}
        position={[0, 0.065, 0]}
        castShadow
        receiveShadow
      />
      <mesh geometry={g.baseTrim} material={m.accent} position={[0, 0.137, 0]} />
      <mesh geometry={g.hips} material={m.body} position={[0, 0.2, 0]} castShadow />
      <mesh
        geometry={g.cape}
        material={m.cape}
        position={[0, 0.56, -0.035]}
        scale={[1, 1, isSentry ? 0.9 : 0.78]}
        castShadow
      />
      <mesh geometry={g.torso} material={m.body} position={[0, 0.5, 0]} castShadow />
      <mesh
        geometry={g.shoulder}
        material={m.armor}
        position={[-0.195, 0.675, 0]}
        scale={isThor || isSentry ? 1.15 : 1}
        castShadow
      />
      <mesh
        geometry={g.shoulder}
        material={m.armor}
        position={[0.195, 0.675, 0]}
        scale={isThor || isSentry ? 1.15 : 1}
        castShadow
      />
      <mesh
        geometry={g.arm}
        material={isScarlet ? m.body : m.armor}
        position={[-0.255, 0.525, 0.025]}
        rotation={[0, 0, -0.16]}
        castShadow
      />
      <mesh
        geometry={g.arm}
        material={isScarlet ? m.body : m.armor}
        position={[0.255, 0.525, 0.025]}
        rotation={[0, 0, 0.16]}
        castShadow
      />
      <mesh
        geometry={g.hand}
        material={isScarlet ? m.skin : m.armor}
        position={[-0.286, 0.41, 0.04]}
        castShadow
      />
      <mesh
        geometry={g.hand}
        material={isScarlet ? m.skin : m.armor}
        position={[0.286, 0.41, 0.04]}
        castShadow
      />

      <mesh
        geometry={g.neck}
        material={isScarlet ? m.skin : m.armor}
        position={[0, 0.8, 0]}
      />

      {isDoom ? (
        <group>
          <mesh
            geometry={g.hood}
            material={m.body}
            position={[0, 0.93, -0.03]}
            scale={[1.08, 1.04, 1.08]}
            castShadow
          />
          <mesh
            geometry={g.head}
            material={m.armor}
            position={[0, 0.925, 0.02]}
            scale={[0.94, 0.94, 0.94]}
            castShadow
          />
          <mesh geometry={g.hoodPeak} material={m.body} position={[0, 1.09, -0.05]} />
          <mesh
            geometry={g.mask}
            material={m.armor}
            position={[0, 0.925, 0.132]}
            castShadow
          />
          <mesh geometry={g.eye} material={m.glow} position={[-0.04, 0.945, 0.159]} />
          <mesh geometry={g.eye} material={m.glow} position={[0.04, 0.945, 0.159]} />
          <mesh
            geometry={g.gem}
            material={m.glow}
            position={[0, 0.62, 0.16]}
            scale={[1, 1, 0.6]}
          />
        </group>
      ) : null}

      {isScarlet ? (
        <group>
          <mesh
            geometry={g.head}
            material={m.skin}
            position={[0, 0.935, 0.02]}
            castShadow
          />
          <mesh
            geometry={g.hood}
            material={m.body}
            position={[0, 0.965, -0.05]}
            scale={[1.08, 1.02, 1.05]}
            castShadow
          />
          <mesh geometry={g.crownBand} material={m.accent} position={[0, 1.075, 0]} />
          <mesh
            geometry={g.crownSpike}
            material={m.accent}
            position={[-0.115, 1.155, 0]}
            rotation={[0, 0, 0.16]}
          />
          <mesh
            geometry={g.crownSpike}
            material={m.accent}
            position={[0, 1.17, 0]}
            scale={[1, 1.25, 1]}
          />
          <mesh
            geometry={g.crownSpike}
            material={m.accent}
            position={[0.115, 1.155, 0]}
            rotation={[0, 0, -0.16]}
          />
          <mesh
            geometry={g.gem}
            material={m.glow}
            position={[0, 0.63, 0.16]}
            scale={[0.85, 0.85, 0.6]}
          />
          <mesh geometry={g.orb} material={m.glow} position={[-0.29, 0.42, 0.08]} />
          <mesh geometry={g.orb} material={m.glow} position={[0.29, 0.42, 0.08]} />
        </group>
      ) : null}

      {isThor ? (
        <group>
          <mesh
            geometry={g.head}
            material={m.armor}
            position={[0, 0.94, 0]}
            scale={[1.04, 1.02, 1.02]}
            castShadow
          />
          <mesh geometry={g.eye} material={m.glow} position={[-0.044, 0.952, 0.14]} />
          <mesh geometry={g.eye} material={m.glow} position={[0.044, 0.952, 0.14]} />
          <mesh
            geometry={g.wing}
            material={m.armor}
            position={[-0.195, 1.065, -0.005]}
            rotation={[0, 0, 0.68]}
            castShadow
          />
          <mesh
            geometry={g.wing}
            material={m.armor}
            position={[0.195, 1.065, -0.005]}
            rotation={[0, 0, -0.68]}
            castShadow
          />
          <mesh
            geometry={g.gem}
            material={m.glow}
            position={[0, 0.62, 0.16]}
            scale={[0.9, 0.9, 0.55]}
          />
        </group>
      ) : null}

      {isSentry ? (
        <group>
          <mesh
            geometry={g.head}
            material={m.armor}
            position={[0, 0.94, 0]}
            scale={[1.02, 1.0, 1.0]}
            castShadow
          />
          <mesh geometry={g.eye} material={m.glow} position={[-0.044, 0.955, 0.14]} />
          <mesh geometry={g.eye} material={m.glow} position={[0.044, 0.955, 0.14]} />
          <mesh
            geometry={g.halo}
            material={m.glow}
            position={[0, 1.19, 0]}
            rotation={[0.18, 0, 0.12]}
          />
          <mesh
            geometry={g.gem}
            material={m.glow}
            position={[0, 0.63, 0.16]}
            scale={[1, 1, 0.6]}
          />
        </group>
      ) : null}
    </group>
  );
}
