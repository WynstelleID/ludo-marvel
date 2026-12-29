import { Suspense, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { AdaptiveResolution } from './AdaptiveResolution';
import { CameraRig } from './camera/CameraRig';
import { Board } from './board/Board';
import { Environment } from './environment/Environment';
import { TokenLayer } from './tokens/TokenLayer';
import { Dice3D } from './dice/Dice3D';
import { EffectDirector } from './effects/EffectDirector';
import { UltimateCutscene } from './cinematics/UltimateCutscene';
import { useReducedMotion } from '../hooks/useMediaQuery';
import { createGamePointerEvents } from './pointerEvents';
import { useQualityProfile } from './quality';

export function GameCanvas() {
  const profile = useQualityProfile();
  const reducedMotion = useReducedMotion();

  // Expose the active tier to CSS so low-quality mode can drop backdrop blur.
  useEffect(() => {
    document.documentElement.dataset.quality = profile.tier;
  }, [profile.tier]);

  return (
    <div className="canvas-shell">
      <Canvas
        key={profile.tier}
        events={createGamePointerEvents}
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
        <Suspense fallback={null}>
          <Environment />
          <Board />
          <TokenLayer />
          <Dice3D />
          <EffectDirector />
          <UltimateCutscene />
          <CameraRig />
          <AdaptiveResolution
            maxDpr={profile.dpr}
            enabled={profile.tier === 'high' && !reducedMotion}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
