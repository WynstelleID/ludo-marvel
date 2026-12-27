import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraRig } from './camera/CameraRig';
import { Board } from './board/Board';
import { Environment } from './environment/Environment';
import { TokenLayer } from './tokens/TokenLayer';
import { Dice3D } from './dice/Dice3D';
import { EffectDirector } from './effects/EffectDirector';
import { UltimateCutscene } from './cinematics/UltimateCutscene';
import { useQualityProfile } from './quality';

export function GameCanvas() {
  const profile = useQualityProfile();

  return (
    <div className="canvas-shell">
      <Canvas
        key={profile.tier}
        shadows={profile.shadows}
        dpr={profile.dpr}
        gl={{
          antialias: profile.tier === 'high',
          powerPreference: 'high-performance',
          alpha: false,
          stencil: false,
        }}
        camera={{
          position: [13.2, 18.2, 15.8],
          fov: 34,
          near: 0.1,
          far: 120,
        }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.17;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.shadowMap.enabled = profile.shadows;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
        }}
      >
        <color attach="background" args={['#04060d']} />
        <fog attach="fog" args={['#04060d', 30, 64]} />
        <Suspense fallback={null}>
          <Environment />
          <Board />
          <TokenLayer />
          <Dice3D />
          <EffectDirector />
          <UltimateCutscene />
          <CameraRig />
        </Suspense>
      </Canvas>
    </div>
  );
}
