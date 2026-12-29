import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import type { PresentationStep } from '../../game/presentation/timeline';
import { getSharedParticleTexture } from '../textureCache';
import { getTrayWorldPosition } from './trayLayout';
import { DICE_ZOOM_LIFT, DICE_ZOOM_SCALE, diceZoomEnvelope } from './diceZoom';

const DIE_HALF = 0.34;
// Tray contents live at the group's local origin; the root group is translated
// to the mode-specific world position (below the board in 3D, right of the
// board in Top View).
const TRAY_X = 0;
const TRAY_Y = 0.05;
const TRAY_Z = 0;
const REST_Y = TRAY_Y + DIE_HALF + 0.01;
const TRAY_MODE_LERP = 9;

const FACE_DATA: Record<
  number,
  {
    normal: [number, number, number];
    u: [number, number, number];
    v: [number, number, number];
  }
> = {
  1: { normal: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  6: { normal: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  2: { normal: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  5: { normal: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  3: { normal: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  4: { normal: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
};

const PIP_LAYOUTS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ],
  5: [
    [-1, -1],
    [-1, 1],
    [0, 0],
    [1, -1],
    [1, 1],
  ],
  6: [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [1, -1],
    [1, 0],
    [1, 1],
  ],
};

const PIP_OFFSET = 0.176;

interface PipInstance {
  position: [number, number, number];
  normal: [number, number, number];
}

const PIP_INSTANCES: PipInstance[] = [];
for (const [valueText, face] of Object.entries(FACE_DATA)) {
  const value = Number(valueText);
  const layout = PIP_LAYOUTS[value] ?? [];
  for (const [pu, pv] of layout) {
    const x =
      face.normal[0] * (DIE_HALF + 0.004) +
      face.u[0] * pu * PIP_OFFSET +
      face.v[0] * pv * PIP_OFFSET;
    const y =
      face.normal[1] * (DIE_HALF + 0.004) +
      face.u[1] * pu * PIP_OFFSET +
      face.v[1] * pv * PIP_OFFSET;
    const z =
      face.normal[2] * (DIE_HALF + 0.004) +
      face.u[2] * pu * PIP_OFFSET +
      face.v[2] * pv * PIP_OFFSET;
    PIP_INSTANCES.push({ position: [x, y, z], normal: face.normal });
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const FACE_SPINS: Record<number, number> = {
  1: 0,
  2: Math.PI / 2,
  3: Math.PI,
  4: -Math.PI / 2,
  5: Math.PI,
  6: 0,
};

function quaternionForValue(value: number): THREE.Quaternion {
  const face = FACE_DATA[value] ?? FACE_DATA[1]!;
  const normal = new THREE.Vector3(...face.normal).normalize();
  const align = new THREE.Quaternion().setFromUnitVectors(normal, UP);
  const spin = new THREE.Quaternion().setFromAxisAngle(UP, FACE_SPINS[value] ?? 0);
  return spin.multiply(align);
}

interface DiceAnimation {
  stepId: string;
  startedAt: number;
  duration: number;
  fromQuat: THREE.Quaternion;
  targetQuat: THREE.Quaternion;
  axis: THREE.Vector3;
  turns: number;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

interface DiceRollSpec {
  label: string | null;
  labelColor: string;
  hidden: boolean;
  faceValue: number;
  seed: number;
  turnNumber: number;
  shape: 'd6' | 'd4';
}

function getDiceRollSpec(step: PresentationStep | null): DiceRollSpec | null {
  if (!step) return null;
  if (step.kind === 'dice') {
    if (step.hidden) {
      return {
        label: '?',
        labelColor: '#ffd35c',
        hidden: true,
        faceValue: 1,
        seed: step.value,
        turnNumber: step.turnNumber,
        shape: 'd6',
      };
    }
    const isD4 = step.dieType === 'd4' || Boolean(step.skillName);
    if (isD4) {
      // D4 rolls (Mind Hex curse, Thor's ultimate) use the tetrahedron die and
      // always display their 1-4 result numerically.
      return {
        label: String(step.value),
        labelColor: '#ff8da1',
        hidden: false,
        faceValue: step.value,
        seed: step.value,
        turnNumber: step.turnNumber,
        shape: 'd4',
      };
    }
    if (step.bonus) {
      // Doom's D6 + D2: the die shows the D6 face (or the D2 face for the
      // manual bonus roll), the overlay shows the combined total.
      return {
        label: String(step.value),
        labelColor: '#b8ffd3',
        hidden: false,
        faceValue: step.dieType === 'd2' ? step.bonus.value : step.baseValue,
        seed: step.value,
        turnNumber: step.turnNumber,
        shape: 'd6',
      };
    }
    return {
      label: null,
      labelColor: '#b8ffd3',
      hidden: false,
      faceValue: step.baseValue,
      seed: step.value,
      turnNumber: step.turnNumber,
      shape: 'd6',
    };
  }
  if (step.kind === 'duelDie') {
    return {
      label: null,
      labelColor: '#b8ffd3',
      hidden: false,
      faceValue: step.value,
      seed: step.value,
      turnNumber: step.turnNumber,
      shape: 'd6',
    };
  }
  if (step.kind === 'luckHexRolled') {
    return {
      label: null,
      labelColor: '#b8ffd3',
      hidden: false,
      faceValue: step.additionalValue,
      seed: step.additionalValue,
      turnNumber: 0,
      shape: 'd6',
    };
  }
  if (step.kind === 'mjolnirRolled') {
    return {
      label: String(step.value),
      labelColor: '#9fe8ff',
      hidden: false,
      faceValue: step.value,
      seed: step.value,
      turnNumber: step.turnNumber,
      shape: 'd6',
    };
  }
  return null;
}

/**
 * Dice overlay textures are small static labels (values 1-6, D2, "?"). Cache
 * them by label/colour so each roll reuses a GPU texture instead of drawing a
 * canvas and uploading a new texture mid-animation.
 */
const overlayTextureCache = new Map<string, THREE.CanvasTexture>();

function getDieOverlayTexture(label: string, color: string): THREE.CanvasTexture {
  const key = `${label}|${color}`;
  const cached = overlayTextureCache.get(key);
  if (cached) return cached;
  const texture = createDieOverlayTexture(label, color);
  overlayTextureCache.set(key, texture);
  return texture;
}

function createDieOverlayTexture(label: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 102px ui-sans-serif, system-ui, sans-serif';
  ctx.shadowColor = color;
  ctx.shadowBlur = 28;
  ctx.fillStyle = color;
  ctx.fillText(label, 128, 60);
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, 128, 60);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function Dice3D() {
  const activeStep = useGameStore((state) => state.activeStep);
  const displayedState = useGameStore((state) => state.displayedState);
  const cameraMode = useUiStore((state) => state.cameraMode);
  const { size } = useThree();
  const reducedMotion = useReducedMotion();
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const trayModeRef = useRef(cameraMode);
  trayModeRef.current = cameraMode;
  const sizeRef = useRef(size);
  sizeRef.current = size;

  const trayRootRef = useRef<THREE.Group>(null);
  const trayPosRef = useRef(new THREE.Vector2(0, 9.45));
  const dieRef = useRef<THREE.Group>(null);
  const d6BodyRef = useRef<THREE.Group>(null);
  const d4BodyRef = useRef<THREE.Mesh>(null);
  const pipMeshRef = useRef<THREE.InstancedMesh>(null);
  const overlayRef = useRef<THREE.Sprite>(null);
  const overlayTextureRef = useRef<THREE.CanvasTexture | null>(null);
  // overlayTextureRef points at cached shared textures and is never disposed.
  const overlayLabelRef = useRef<string | null>(null);
  const overlayHiddenRef = useRef(false);
  const hiddenStepIdRef = useRef<string | null>(null);
  const shapeRef = useRef<'d6' | 'd4'>('d6');
  const currentQuatRef = useRef<THREE.Quaternion>(quaternionForValue(6));
  const animationRef = useRef<DiceAnimation | null>(null);
  const lastStepIdRef = useRef<string | null>(null);
  const matchIdRef = useRef<string>('preview');

  const glowTexture = useMemo(() => getSharedParticleTexture(64), []);
  const overlayMaterial = useMemo(
    () =>
      new THREE.SpriteMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    [],
  );
  const dieBodyMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#f3ead7',
        metalness: 0.08,
        roughness: 0.3,
        emissive: '#2a2e3c',
        emissiveIntensity: 0.16,
      }),
    [],
  );
  const pipMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#0b1222',
        metalness: 0.55,
        roughness: 0.28,
        emissive: '#3454ff',
        emissiveIntensity: 0.32,
      }),
    [],
  );
  const pipGeometry = useMemo(() => new THREE.SphereGeometry(0.047, 12, 10), []);
  const d4Material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ff6b84',
        metalness: 0.16,
        roughness: 0.32,
        emissive: '#7a1230',
        emissiveIntensity: 0.34,
        flatShading: true,
      }),
    [],
  );
  const trayMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#0a1324',
        metalness: 0.78,
        roughness: 0.3,
        emissive: '#071021',
        emissiveIntensity: 0.3,
      }),
    [],
  );
  const trayDiscMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#0d1a30',
        metalness: 0.68,
        roughness: 0.4,
        emissive: '#0c2144',
        emissiveIntensity: 0.28,
      }),
    [],
  );
  const ringCyanMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#7fdcff',
        transparent: true,
        opacity: 0.55,
        toneMapped: false,
      }),
    [],
  );
  const ringGoldMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffcd74',
        transparent: true,
        opacity: 0.38,
        toneMapped: false,
      }),
    [],
  );
  const glowMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: glowTexture,
        color: '#3d72ff',
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [glowTexture],
  );

  useLayoutEffect(() => {
    const mesh = pipMeshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    PIP_INSTANCES.forEach((pip, index) => {
      dummy.position.set(pip.position[0], pip.position[1], pip.position[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
  }, []);

  useEffect(() => {
    return () => {
      // glowTexture and overlayTextureRef point at shared cache textures:
      // never dispose them.
      overlayTextureRef.current = null;
      overlayMaterial.dispose();
      dieBodyMaterial.dispose();
      pipMaterial.dispose();
      pipGeometry.dispose();
      d4Material.dispose();
      trayMaterial.dispose();
      trayDiscMaterial.dispose();
      ringCyanMaterial.dispose();
      ringGoldMaterial.dispose();
      glowMaterial.dispose();
    };
  }, [
    overlayMaterial,
    dieBodyMaterial,
    pipMaterial,
    pipGeometry,
    d4Material,
    trayMaterial,
    trayDiscMaterial,
    ringCyanMaterial,
    ringGoldMaterial,
    glowMaterial,
  ]);

  useFrame((_, delta) => {
    const trayRoot = trayRootRef.current;
    if (trayRoot) {
      // Slide the whole tray (and die) to the right of the board in Top View,
      // and back below the board in 3D mode. Lerped so mode switches are smooth.
      const target = getTrayWorldPosition(
        trayModeRef.current,
        sizeRef.current.width,
        sizeRef.current.height,
      );
      const blend = 1 - Math.exp(-delta * TRAY_MODE_LERP);
      trayPosRef.current.x += (target[0] - trayPosRef.current.x) * blend;
      trayPosRef.current.y += (target[1] - trayPosRef.current.y) * blend;
      trayRoot.position.set(trayPosRef.current.x, 0, trayPosRef.current.y);
    }

    const die = dieRef.current;
    if (!die) return;
    const now = performance.now();
    const overlay = overlayRef.current;
    const d6Body = d6BodyRef.current;
    const d4Body = d4BodyRef.current;

    const matchId = displayedState?.matchId ?? 'preview';
    if (matchIdRef.current !== matchId) {
      matchIdRef.current = matchId;
      animationRef.current = null;
      lastStepIdRef.current = null;
      overlayLabelRef.current = null;
      overlayHiddenRef.current = false;
      overlayTextureRef.current = null;
      overlayMaterial.map = null;
      overlayMaterial.needsUpdate = true;
      if (overlay) overlay.visible = false;
      die.visible = true;
      currentQuatRef.current.copy(quaternionForValue(6));
    }

    const diceRollSpec = getDiceRollSpec(activeStep?.step ?? null);
    const currentStepId = activeStep?.step.id ?? null;

    if (hiddenStepIdRef.current !== null && hiddenStepIdRef.current !== currentStepId) {
      // The hidden-roll step has ended: restore normal dice visibility and clear
      // the concealed "?" overlay.
      hiddenStepIdRef.current = null;
      overlayHiddenRef.current = false;
      overlayLabelRef.current = null;
    }

    if (diceRollSpec && activeStep) {
      if (diceRollSpec.hidden) hiddenStepIdRef.current = activeStep.step.id;
      if (lastStepIdRef.current !== activeStep.step.id) {
        lastStepIdRef.current = activeStep.step.id;
        const stepId = activeStep.step.id;
        shapeRef.current = diceRollSpec.shape;
        overlayLabelRef.current = diceRollSpec.label;
        overlayHiddenRef.current = diceRollSpec.hidden;
        // Overlay textures are cached (see getDieOverlayTexture) and shared, so
        // they must never be disposed here.
        overlayMaterial.map = null;
        if (diceRollSpec.label) {
          const texture = getDieOverlayTexture(
            diceRollSpec.label,
            diceRollSpec.labelColor,
          );
          overlayTextureRef.current = texture;
          overlayMaterial.map = texture;
        }
        overlayMaterial.needsUpdate = true;
        if (overlay) overlay.visible = false;
        die.visible = !diceRollSpec.hidden;
        const faceValue = diceRollSpec.hidden ? 1 : diceRollSpec.faceValue;
        const target = quaternionForValue(faceValue);
        const seedAngle = diceRollSpec.seed * 1.37 + diceRollSpec.turnNumber * 0.71;
        const axis = new THREE.Vector3(
          Math.sin(seedAngle) * 0.8 + 0.35,
          0.72,
          Math.cos(seedAngle) * 0.8 - 0.2,
        ).normalize();
        animationRef.current = {
          stepId,
          startedAt: activeStep.startedAt,
          duration: activeStep.step.duration,
          fromQuat: currentQuatRef.current.clone(),
          targetQuat: target,
          axis,
          turns: 4 + (faceValue % 3),
        };
      }
    }

    if (d6Body) d6Body.visible = shapeRef.current === 'd6';
    if (d4Body) d4Body.visible = shapeRef.current === 'd4';

    const animation = animationRef.current;
    if (animation) {
      if (activeStep?.step.id === animation.stepId) {
        animation.startedAt = activeStep.startedAt;
      }
      const rawT = (now - animation.startedAt) / animation.duration;
      if (rawT >= 1) {
        currentQuatRef.current.copy(animation.targetQuat);
        animationRef.current = null;
        die.quaternion.copy(currentQuatRef.current);
        die.position.set(TRAY_X, REST_Y, TRAY_Z);
        die.scale.setScalar(1);
        die.visible = !overlayHiddenRef.current;
        if (overlay) {
          overlay.visible = overlayLabelRef.current !== null;
          if (overlay.visible) {
            overlay.position.set(
              TRAY_X,
              REST_Y + (overlayHiddenRef.current ? 0.18 : 0.78),
              TRAY_Z,
            );
            overlay.scale.set(
              overlayHiddenRef.current ? 0.72 : 0.95,
              overlayHiddenRef.current ? 0.36 : 0.475,
              1,
            );
          }
        }
        return;
      }

      const t = Math.max(0, Math.min(1, rawT));
      const baseEase = easeInOutCubic(t);
      const spinRemaining = animation.turns * (1 - easeOutCubic(t));
      const baseQuat = animation.fromQuat.clone().slerp(animation.targetQuat, baseEase);
      const spinQuat = new THREE.Quaternion().setFromAxisAngle(
        animation.axis,
        spinRemaining * Math.PI * 2,
      );
      die.quaternion.copy(spinQuat).multiply(baseQuat);

      // Zoom envelope: grow toward the camera, roll, then settle back.
      const zoomEnv = reducedMotionRef.current ? 0 : diceZoomEnvelope(t);
      const zoomScale = 1 + zoomEnv * (DICE_ZOOM_SCALE - 1);
      const zoomLift = zoomEnv * DICE_ZOOM_LIFT;
      die.scale.setScalar(zoomScale);

      const driftX = Math.sin(t * Math.PI * 2) * 0.16 * (1 - t);
      const driftZ = Math.cos(t * Math.PI * 2.4) * 0.14 * (1 - t);
      const hop =
        Math.sin(Math.PI * t) * 0.92 +
        Math.abs(Math.sin(t * Math.PI * 3)) * 0.28 * (1 - t);
      die.position.set(TRAY_X + driftX, REST_Y + hop + zoomLift, TRAY_Z + driftZ);

      if (overlayHiddenRef.current) {
        // Hidden roll: the die body never renders, only a spinning "?" marker
        // so the value is never visible during the entire animation.
        die.visible = false;
        if (overlay) {
          overlay.visible = true;
          overlay.position.set(
            TRAY_X + driftX,
            REST_Y + hop + zoomLift + 0.34 * zoomScale,
            TRAY_Z + driftZ,
          );
          const scale = 1 + Math.sin(t * Math.PI * 6) * 0.08;
          overlay.scale.set(0.72 * scale * zoomScale, 0.36 * scale * zoomScale, 1);
        }
      } else {
        if (overlay) overlay.visible = false;
        die.visible = true;
      }
      return;
    }

    die.visible = !overlayHiddenRef.current;
    die.quaternion.copy(currentQuatRef.current);
    die.scale.setScalar(1);
    const idleBob = Math.sin(now * 0.0015) * 0.018;
    die.position.set(TRAY_X, REST_Y + idleBob, TRAY_Z);

    if (overlay) {
      const hasLabel = overlayLabelRef.current !== null;
      overlay.visible = hasLabel;
      if (hasLabel) {
        overlay.position.set(
          TRAY_X,
          REST_Y +
            (overlayHiddenRef.current ? 0.18 : 0.78) +
            Math.sin(now * 0.004) * 0.035,
          TRAY_Z,
        );
        const scale = 1 + Math.sin(now * 0.006) * 0.045;
        const baseX = overlayHiddenRef.current ? 0.72 : 0.95;
        const baseY = overlayHiddenRef.current ? 0.36 : 0.475;
        overlay.scale.set(baseX * scale, baseY * scale, 1);
      }
    }
  });

  return (
    <group ref={trayRootRef}>
      <group position={[TRAY_X, 0, TRAY_Z]}>
        <mesh position={[0, -0.1, 0]} material={trayMaterial} receiveShadow>
          <cylinderGeometry args={[1.14, 1.24, 0.3, 56]} />
        </mesh>
        <mesh position={[0, 0.052, 0]} material={trayDiscMaterial} receiveShadow>
          <cylinderGeometry args={[0.98, 0.98, 0.025, 48]} />
        </mesh>
        <mesh
          position={[0, 0.068, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={ringCyanMaterial}
        >
          <ringGeometry args={[0.86, 0.92, 64]} />
        </mesh>
        <mesh
          position={[0, 0.068, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={ringGoldMaterial}
        >
          <ringGeometry args={[1.02, 1.05, 64]} />
        </mesh>
        <mesh
          position={[0, 0.07, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={glowMaterial}
        >
          <planeGeometry args={[2.3, 2.3]} />
        </mesh>
        <mesh position={[0, -0.135, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.3, 1.34, 64]} />
          <meshBasicMaterial
            color="#315bff"
            transparent
            opacity={0.22}
            toneMapped={false}
          />
        </mesh>
      </group>

      <group ref={dieRef} position={[TRAY_X, REST_Y, TRAY_Z]}>
        <group ref={d6BodyRef}>
          <RoundedBox
            args={[DIE_HALF * 2, DIE_HALF * 2, DIE_HALF * 2]}
            radius={0.07}
            smoothness={4}
            castShadow
          >
            <primitive object={dieBodyMaterial} attach="material" />
          </RoundedBox>
          <instancedMesh
            ref={pipMeshRef}
            args={[pipGeometry, pipMaterial, PIP_INSTANCES.length]}
          />
        </group>
        <mesh ref={d4BodyRef} visible={false} castShadow position={[0, -0.06, 0]}>
          <tetrahedronGeometry args={[0.42, 0]} />
          <primitive object={d4Material} attach="material" />
        </mesh>
      </group>
      <sprite
        ref={overlayRef}
        material={overlayMaterial}
        position={[TRAY_X, REST_Y + 0.78, TRAY_Z]}
        visible={false}
      />
    </group>
  );
}
