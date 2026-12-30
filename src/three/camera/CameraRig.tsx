import { useCallback, useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { useHudLayout } from '../../hooks/useHudLayout';
import { useHudInsets, type HudBlocker } from '../../hooks/useHudInsets';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { getTopFrameBounds, getTraySide } from '../dice/trayLayout';
import { fitDesktopTopView } from './topViewFit';
import {
  getCutsceneCamera,
  getCutsceneImpactCamera,
  type CutsceneFocus,
} from '../cinematics/cutsceneSpec';
import { getCutsceneFocus } from '../cinematics/cutsceneTargets';

type OrbitControlsRef = ComponentRef<typeof OrbitControls>;

interface CameraConfig {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  minDistance: number;
  maxDistance: number;
  minPolarAngle: number;
  maxPolarAngle: number;
}

const CAMERA_CONFIGS: Record<'desktop' | 'tablet' | 'phone', CameraConfig> = {
  desktop: {
    position: [14.2, 19.6, 17.1],
    target: [0, 0.2, 1.3],
    fov: 34,
    minDistance: 13,
    maxDistance: 38,
    minPolarAngle: 0.4,
    maxPolarAngle: 1.16,
  },
  tablet: {
    position: [12.5, 25, 20.5],
    target: [0, 0.2, 1.25],
    fov: 40,
    minDistance: 16,
    maxDistance: 44,
    minPolarAngle: 0.4,
    maxPolarAngle: 1.16,
  },
  phone: {
    position: [11.5, 37, 27],
    target: [0, 0.2, 1.6],
    fov: 46,
    minDistance: 22,
    maxDistance: 62,
    minPolarAngle: 0.4,
    maxPolarAngle: 1.16,
  },
};

function cameraBucket(width: number, height: number): 'desktop' | 'tablet' | 'phone' {
  const aspect = width / Math.max(height, 1);
  if (aspect >= 1.2) return 'desktop';
  if (aspect >= 0.85) return 'tablet';
  return 'phone';
}

/**
 * Top-down camera config. The framing bounds come from the shared tray layout
 * (board plus the dice tray, which sits right of the board in wide viewports
 * and below it in portrait). The distance is derived per axis so board + tray
 * stay fully in frame, and HUD insets are subtracted from the usable height so
 * nothing hides behind the interface.
 */
function topCameraConfig(
  width: number,
  height: number,
  insets: { top: number; bottom: number },
): CameraConfig {
  const aspect = width / Math.max(height, 1);
  const side = getTraySide('top', width, height);
  const bounds = getTopFrameBounds(side);
  const xExtent = bounds.xMax - bounds.xMin;
  const zExtent = bounds.zMax - bounds.zMin;
  const targetX = (bounds.xMin + bounds.xMax) / 2;
  const targetZ = (bounds.zMin + bounds.zMax) / 2;
  const fov = 38;
  const fovRad = (fov * Math.PI) / 180;
  const verticalSpan = 2 * Math.tan(fovRad / 2);
  // Usable vertical fraction after subtracting the HUD bars.
  const usableHeight = Math.max(height - insets.top - insets.bottom, height * 0.35);
  const usableFraction = usableHeight / Math.max(height, 1);
  // In top view the screen's vertical axis maps to world z and horizontal to x.
  const zDistance = zExtent / (verticalSpan * usableFraction);
  const xDistance = xExtent / (verticalSpan * aspect);
  const distance = Math.max(zDistance, xDistance, 12);
  // Shift the look target so the visible board centre sits inside the usable band.
  const screenShift = (insets.top - insets.bottom) / 2;
  const targetZShift = -(screenShift / Math.max(height, 1)) * (distance * verticalSpan);
  const target: [number, number, number] = [targetX, 0, targetZ + targetZShift];
  return {
    // Tiny z offset keeps OrbitControls off its polar singularity (phi = 0)
    // while remaining visually directly overhead.
    position: [targetX, distance, targetZ + targetZShift + 0.001],
    target,
    fov,
    minDistance: Math.max(distance * 0.5, 8),
    maxDistance: Math.max(distance * 1.8, 30),
    // Pure top-down: azimuth rotation and zoom stay available, tilt is locked.
    minPolarAngle: 0,
    maxPolarAngle: 0,
  };
}

/** World-space corners of the board (plus a small height margin for tokens). */
const FIT_CORNERS: Array<[number, number, number]> = [
  [-7.8, 0, -7.8],
  [7.8, 0, -7.8],
  [-7.8, 0, 7.8],
  [7.8, 0, 7.8],
  [-7.8, 1.2, -7.8],
  [7.8, 1.2, -7.8],
  [-7.8, 1.2, 7.8],
  [7.8, 1.2, 7.8],
];

interface FitInsets {
  top: number;
  bottom: number;
  blockers: HudBlocker[];
}

/**
 * Fits the 3D perspective board into the viewport space left by the HUD.
 *
 * The base look direction comes from the hand-tuned bucket config (so the
 * desktop framing keeps its "hero" angle). The camera distance is then solved
 * by projecting the board corners into screen space for a candidate distance
 * and binary-searching the closest distance at which every corner stays inside
 * the viewport and clear of the HUD bars. Only the full-width HUD bars (top
 * bar and compact bottom action bar) are treated as hard limits — the desktop
 * corner panels intentionally overlay the board edges as in the original
 * framing. This never zooms closer than the hand-tuned base framing.
 */
function fit3DCamera(
  bucket: 'desktop' | 'tablet' | 'phone',
  width: number,
  height: number,
  insets: FitInsets,
): CameraConfig {
  const base = CAMERA_CONFIGS[bucket];
  const target = new THREE.Vector3(...base.target);
  const basePos = new THREE.Vector3(...base.position);
  const viewDir = basePos.clone().sub(target);
  const baseDistance = viewDir.length();
  viewDir.normalize();

  // Camera basis for a look-at camera with world up (0,1,0).
  const forward = viewDir.clone().negate();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(forward, worldUp);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();

  const fov = base.fov;
  const tanHalf = Math.tan((fov * Math.PI) / 180 / 2);
  const aspect = width / Math.max(height, 1);
  const corners = FIT_CORNERS.map(([x, y, z]) => new THREE.Vector3(x, y, z));

  // Full-width bottom bars (compact layouts) must not hide the board; the
  // desktop corner panels are allowed to overlap its edges.
  const wideBottom = insets.blockers.filter(
    (b) => b.right - b.left >= width * 0.7 && b.top >= height * 0.5,
  );
  const bottomLimitPx =
    wideBottom.length > 0 ? Math.min(...wideBottom.map((b) => b.top)) : height;
  const topLimitPx = insets.top;

  const fitsAt = (distance: number): boolean => {
    const camPos = target.clone().add(viewDir.clone().multiplyScalar(distance));
    for (const corner of corners) {
      const rel = corner.clone().sub(camPos);
      const depth = rel.dot(forward);
      if (depth <= 0.01) return false;
      const ndcX = rel.dot(right) / (depth * tanHalf * aspect);
      const ndcY = rel.dot(up) / (depth * tanHalf);
      if (Math.abs(ndcX) > 0.96) return false;
      const sx = (ndcX * 0.5 + 0.5) * width;
      const sy = (1 - (ndcY * 0.5 + 0.5)) * height;
      if (sx < 8 || sx > width - 8) return false;
      if (sy < topLimitPx + 8 || sy > bottomLimitPx - 8) return false;
    }
    return true;
  };

  let distance = baseDistance;
  if (!fitsAt(baseDistance)) {
    let low = baseDistance;
    let high = baseDistance * 3.5;
    if (!fitsAt(high)) {
      distance = high;
    } else {
      for (let i = 0; i < 18; i += 1) {
        const mid = (low + high) / 2;
        if (fitsAt(mid)) high = mid;
        else low = mid;
      }
      distance = high;
    }
  }

  const position = target.clone().add(viewDir.clone().multiplyScalar(distance));
  return {
    position: [position.x, position.y, position.z],
    target: [target.x, target.y, target.z],
    fov,
    minDistance: Math.max(base.minDistance, distance * 0.5),
    maxDistance: Math.max(base.maxDistance, distance * 1.6),
    minPolarAngle: 0.4,
    maxPolarAngle: 1.16,
  };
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
  endMinPolar: number;
  endMaxPolar: number;
  endMinDistance: number;
  endMaxDistance: number;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// Reusable scratch vectors for the per-frame camera work (menu orbit + cutscene
// interpolation) so the 60fps loop never allocates.
const _cameraOffset = new THREE.Vector3();
const _cameraUp = new THREE.Vector3(0, 1, 0);
const _cinematicPos = new THREE.Vector3();
const _cinematicTarget = new THREE.Vector3();

export function CameraRig() {
  const { camera, size, scene } = useThree();
  const controlsRef = useRef<OrbitControlsRef>(null);

  // Own the scene fog so its range can track the camera distance.
  useEffect(() => {
    const previousFog = scene.fog;
    scene.fog = new THREE.Fog('#04060d', 30, 64);
    return () => {
      scene.fog = previousFog;
    };
  }, [scene]);
  const screen = useUiStore((state) => state.screen);
  const resetNonce = useUiStore((state) => state.cameraResetNonce);
  const cameraMode = useUiStore((state) => state.cameraMode);
  const cutscene = useGameStore((state) => state.cutscene);
  const reducedMotion = useReducedMotion();
  const hudLayout = useHudLayout();

  const bucket = cameraBucket(size.width, size.height);
  const insets = useHudInsets(true);
  const insetsTop = insets.top;
  const insetsBottom = insets.bottom;
  const insetsSignature = `${insetsTop}:${insetsBottom}:${insets.blockers
    .map((b) => `${b.left},${b.top},${b.right},${b.bottom}`)
    .join(';')}`;
  const insetsRef = useRef(insets);
  insetsRef.current = insets;
  const isDesktopLayout = hudLayout === 'desktop';
  const config = useMemo(
    (): CameraConfig => {
      if (cameraMode === 'top') {
        // Desktop top view uses the HUD-free area (the three bottom panels sit
        // in the corners) so the board fills the screen; smaller screens keep
        // the full-width band inset fit.
        if (isDesktopLayout) {
          const side = getTraySide('top', size.width, size.height);
          const fit = fitDesktopTopView(
            size.width,
            size.height,
            insetsRef.current.blockers,
            side,
          );
          return {
            position: [fit.targetX, fit.distance, fit.targetZ + 0.001],
            target: [fit.targetX, 0, fit.targetZ],
            fov: fit.fov,
            minDistance: Math.max(fit.distance * 0.5, 8),
            maxDistance: Math.max(fit.distance * 1.8, 30),
            minPolarAngle: 0,
            maxPolarAngle: 0,
          };
        }
        return topCameraConfig(size.width, size.height, {
          top: insetsTop,
          bottom: insetsBottom,
        });
      }
      return fit3DCamera(bucket, size.width, size.height, insetsRef.current);
    },
    // insetsSignature tracks the full insets identity for the memo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cameraMode, bucket, size.width, size.height, insetsSignature, isDesktopLayout],
  );

  const configRef = useRef(config);
  const screenRef = useRef(screen);
  const reducedRef = useRef(reducedMotion);
  const cutsceneRef = useRef(cutscene);
  const bucketRef = useRef(bucket);
  const cutsceneId = cutscene?.id ?? null;
  const displayedState = useGameStore((state) => state.displayedState);
  const pendingState = useGameStore((state) => state.pendingState);
  const cutsceneFocusRef = useRef<CutsceneFocus>({ center: [0, 0], spread: 0 });
  const prevCutsceneIdRef = useRef<string | null>(cutsceneId);
  const resetAnimRef = useRef<ResetAnimation | null>(null);
  const prevScreenRef = useRef(screen);
  const initializedRef = useRef(false);
  const prevLayoutSigRef = useRef(
    `${cameraMode}:${bucket}:${insetsTop}:${insetsBottom}:${resetNonce}`,
  );

  configRef.current = config;
  screenRef.current = screen;
  reducedRef.current = reducedMotion;
  cutsceneRef.current = cutscene;
  bucketRef.current = bucket;
  if (cutscene) {
    cutsceneFocusRef.current = getCutsceneFocus(cutscene, displayedState, pendingState);
  }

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
        controls.minPolarAngle = next.minPolarAngle;
        controls.maxPolarAngle = next.maxPolarAngle;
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
        applyCamera(next);
        controls.enabled = screenRef.current === 'game';
        return;
      }

      resetAnimRef.current = {
        startedAt: performance.now(),
        duration: 620,
        startPos: perspectiveCamera.position.clone(),
        endPos: targetPosition,
        startTarget: controls.target.clone(),
        endTarget: targetLook,
        startFov: perspectiveCamera.fov,
        endFov: next.fov,
        endMinPolar: next.minPolarAngle,
        endMaxPolar: next.maxPolarAngle,
        endMinDistance: next.minDistance,
        endMaxDistance: next.maxDistance,
      };
      // Lock manual orbiting while the transition animation runs.
      controls.enabled = false;
    },
    [applyCamera, perspectiveCamera],
  );

  // Apply the responsive camera on mount only; later changes animate smoothly.
  useEffect(() => {
    const controls = controlsRef.current;
    if (controls) {
      controls.minDistance = configRef.current.minDistance;
      controls.maxDistance = configRef.current.maxDistance;
      controls.minPolarAngle = configRef.current.minPolarAngle;
      controls.maxPolarAngle = configRef.current.maxPolarAngle;
    }
    resetAnimRef.current = null;
    applyCamera(configRef.current);
    initializedRef.current = true;
    const currentControls = controlsRef.current;
    if (currentControls) currentControls.enabled = screenRef.current === 'game';
  }, [applyCamera]);

  // Re-frame smoothly whenever the camera mode, viewport bucket, measured HUD
  // insets, or an explicit HUD reset request changes after mount.
  useEffect(() => {
    const sig = `${cameraMode}:${bucket}:${insetsTop}:${insetsBottom}:${resetNonce}`;
    if (prevLayoutSigRef.current === sig) return;
    prevLayoutSigRef.current = sig;
    if (!initializedRef.current) return;
    startReset(false);
  }, [cameraMode, bucket, insetsTop, insetsBottom, resetNonce, startReset]);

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
      controls.enabled = screen === 'game' && !cutsceneRef.current;
    }
  }, [screen, startReset]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const now = performance.now();

    // Keep manual orbiting locked while a transition or cutscene owns the camera,
    // regardless of React re-renders during the animation.
    const shouldEnable =
      screenRef.current === 'game' && !cutsceneRef.current && !resetAnimRef.current;
    controls.enabled = shouldEnable;

    // Scale the scene fog with the live camera distance so zooming out to fit
    // the board on small screens never fades the board into the background.
    const liveFog = scene.fog;
    if (liveFog && 'near' in liveFog) {
      const distance = perspectiveCamera.position.distanceTo(controls.target);
      (liveFog as THREE.Fog).near = Math.max(30, distance * 0.95);
      (liveFog as THREE.Fog).far = Math.max(64, distance * 2.05);
    }

    const activeCutscene = cutsceneRef.current;
    if (activeCutscene) {
      resetAnimRef.current = null;
      const cinematic =
        activeCutscene.phase === 'cast'
          ? getCutsceneCamera(activeCutscene.factionId, bucketRef.current)
          : getCutsceneImpactCamera(
              activeCutscene.factionId,
              bucketRef.current,
              cutsceneFocusRef.current,
            );
      _cinematicPos.fromArray(cinematic.position);
      _cinematicTarget.fromArray(cinematic.target);
      // Pull in fast when the impact begins so the target effect is framed,
      // but keep a steady blend while the scene settles and restores.
      const blend = 1 - Math.exp(-delta * (activeCutscene.phase === 'cast' ? 3.1 : 3.6));
      perspectiveCamera.position.lerp(_cinematicPos, blend);
      controls.target.lerp(_cinematicTarget, blend);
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
      _cameraOffset.copy(perspectiveCamera.position).sub(controls.target);
      _cameraOffset.applyAxisAngle(_cameraUp, delta * 0.045);
      perspectiveCamera.position.copy(controls.target).add(_cameraOffset);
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
      minPolarAngle={config.minPolarAngle}
      maxPolarAngle={config.maxPolarAngle}
      minDistance={config.minDistance}
      maxDistance={config.maxDistance}
    />
  );
}
