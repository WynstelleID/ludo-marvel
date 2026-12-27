import { useCallback, useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { getCutsceneCamera } from '../cinematics/cutsceneSpec';

type OrbitControlsRef = ComponentRef<typeof OrbitControls>;

interface CameraConfig {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  minDistance: number;
  maxDistance: number;
}

const CAMERA_CONFIGS: Record<'desktop' | 'tablet' | 'phone', CameraConfig> = {
  desktop: {
    position: [14.2, 19.6, 17.1],
    target: [0, 0.2, 1.3],
    fov: 34,
    minDistance: 13,
    maxDistance: 38,
  },
  tablet: {
    position: [12.5, 25, 20.5],
    target: [0, 0.2, 1.25],
    fov: 40,
    minDistance: 16,
    maxDistance: 44,
  },
  phone: {
    position: [11.5, 37, 27],
    target: [0, 0.2, 1.6],
    fov: 46,
    minDistance: 22,
    maxDistance: 62,
  },
};

function cameraBucket(width: number, height: number): 'desktop' | 'tablet' | 'phone' {
  const aspect = width / Math.max(height, 1);
  if (aspect >= 1.2) return 'desktop';
  if (aspect >= 0.85) return 'tablet';
  return 'phone';
}

interface ResetAnimation {
  startedAt: number;
  duration: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  startFov: number;
  endFov: number;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function CameraRig() {
  const { camera, size } = useThree();
  const controlsRef = useRef<OrbitControlsRef>(null);
  const screen = useUiStore((state) => state.screen);
  const resetNonce = useUiStore((state) => state.cameraResetNonce);
  const cutscene = useGameStore((state) => state.cutscene);
  const reducedMotion = useReducedMotion();

  const bucket = cameraBucket(size.width, size.height);
  const config = useMemo(() => CAMERA_CONFIGS[bucket], [bucket]);
  const configRef = useRef(config);
  const screenRef = useRef(screen);
  const reducedRef = useRef(reducedMotion);
  const cutsceneRef = useRef(cutscene);
  const cutsceneId = cutscene?.id ?? null;
  const prevCutsceneIdRef = useRef<string | null>(cutsceneId);
  const resetAnimRef = useRef<ResetAnimation | null>(null);
  const prevScreenRef = useRef(screen);
  const initializedRef = useRef(false);
  const prevResetNonceRef = useRef(resetNonce);

  configRef.current = config;
  screenRef.current = screen;
  reducedRef.current = reducedMotion;
  cutsceneRef.current = cutscene;

  const perspectiveCamera = camera as THREE.PerspectiveCamera;

  const applyCamera = useCallback(
    (next: CameraConfig, updateControls = true) => {
      perspectiveCamera.fov = next.fov;
      perspectiveCamera.updateProjectionMatrix();
      perspectiveCamera.position.set(...next.position);
      const controls = controlsRef.current;
      if (controls) {
        controls.target.set(...next.target);
        controls.minDistance = next.minDistance;
        controls.maxDistance = next.maxDistance;
        if (updateControls) controls.update();
      }
      perspectiveCamera.lookAt(new THREE.Vector3(...next.target));
    },
    [perspectiveCamera],
  );

  const startReset = useCallback(
    (immediate: boolean) => {
      const controls = controlsRef.current;
      const next = configRef.current;
      if (!controls) {
        applyCamera(next);
        return;
      }
      const targetPosition = new THREE.Vector3(...next.position);
      const targetLook = new THREE.Vector3(...next.target);

      if (immediate || reducedRef.current) {
        resetAnimRef.current = null;
        controls.minDistance = next.minDistance;
        controls.maxDistance = next.maxDistance;
        applyCamera(next);
        controls.enabled = screenRef.current === 'game';
        return;
      }

      resetAnimRef.current = {
        startedAt: performance.now(),
        duration: 520,
        startPos: perspectiveCamera.position.clone(),
        endPos: targetPosition,
        startTarget: controls.target.clone(),
        endTarget: targetLook,
        startFov: perspectiveCamera.fov,
        endFov: next.fov,
      };
      controls.enabled = false;
    },
    [applyCamera, perspectiveCamera],
  );

  // Apply the responsive camera on mount and when the layout bucket changes.
  useEffect(() => {
    const controls = controlsRef.current;
    if (controls) {
      controls.minDistance = config.minDistance;
      controls.maxDistance = config.maxDistance;
    }
    resetAnimRef.current = null;
    applyCamera(config);
    initializedRef.current = true;
    const currentControls = controlsRef.current;
    if (currentControls) currentControls.enabled = screenRef.current === 'game';
  }, [applyCamera, config]);

  // Smooth reset on explicit HUD request.
  useEffect(() => {
    if (prevResetNonceRef.current === resetNonce) return;
    prevResetNonceRef.current = resetNonce;
    if (!initializedRef.current) return;
    startReset(false);
  }, [resetNonce, startReset]);

  // Hand the camera to the cinematic rig during an Ultimate and restore it afterwards.
  useEffect(() => {
    const previous = prevCutsceneIdRef.current;
    prevCutsceneIdRef.current = cutsceneId;
    const controls = controlsRef.current;
    if (cutsceneId) {
      resetAnimRef.current = null;
      if (controls) controls.enabled = false;
    } else if (previous) {
      startReset(false);
    }
  }, [cutsceneId, startReset]);

  // Reset the camera when entering a match from the menu/select screens.
  useEffect(() => {
    const previous = prevScreenRef.current;
    prevScreenRef.current = screen;
    if (screen === 'game' && previous !== 'game' && initializedRef.current) {
      startReset(false);
    }
    const controls = controlsRef.current;
    if (controls && !resetAnimRef.current) {
      controls.enabled = screen === 'game';
    }
  }, [screen, startReset]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const now = performance.now();

    const activeCutscene = cutsceneRef.current;
    if (activeCutscene) {
      resetAnimRef.current = null;
      const cinematic = getCutsceneCamera(activeCutscene.factionId, bucket);
      const targetPos = new THREE.Vector3(...cinematic.position);
      const targetLook = new THREE.Vector3(...cinematic.target);
      const blend = 1 - Math.exp(-delta * 3.1);
      perspectiveCamera.position.lerp(targetPos, blend);
      controls.target.lerp(targetLook, blend);
      perspectiveCamera.fov += (cinematic.fov - perspectiveCamera.fov) * blend;
      perspectiveCamera.updateProjectionMatrix();
      perspectiveCamera.lookAt(controls.target);
      return;
    }

    const resetAnim = resetAnimRef.current;
    if (resetAnim) {
      const raw = Math.min(1, (now - resetAnim.startedAt) / resetAnim.duration);
      const eased = easeInOutCubic(raw);
      perspectiveCamera.position.lerpVectors(resetAnim.startPos, resetAnim.endPos, eased);
      controls.target.lerpVectors(resetAnim.startTarget, resetAnim.endTarget, eased);
      perspectiveCamera.fov =
        resetAnim.startFov + (resetAnim.endFov - resetAnim.startFov) * eased;
      perspectiveCamera.updateProjectionMatrix();
      perspectiveCamera.lookAt(controls.target);
      if (raw >= 1) {
        resetAnimRef.current = null;
        applyCamera(configRef.current);
        controls.enabled = screenRef.current === 'game' && !cutsceneRef.current;
        controls.update();
      }
      return;
    }

    if (screenRef.current !== 'game' && !reducedRef.current) {
      const offset = perspectiveCamera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), delta * 0.045);
      perspectiveCamera.position.copy(controls.target).add(offset);
      perspectiveCamera.lookAt(controls.target);
    }
  });

  const controlsEnabled = screen === 'game' && !cutscene;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={controlsEnabled}
      enablePan={false}
      enableDamping
      dampingFactor={0.075}
      rotateSpeed={0.62}
      zoomSpeed={0.82}
      minPolarAngle={0.4}
      maxPolarAngle={1.16}
      minDistance={config.minDistance}
      maxDistance={config.maxDistance}
      target={config.target}
    />
  );
}
