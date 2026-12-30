import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FACTIONS, FACTION_ORDER } from '../../config/factions';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useQualityProfile } from '../quality';
import { createArenaTexture, createSkyTexture } from '../textures';
import { getSharedParticleTexture } from '../textureCache';

function createAmbientParticles(count: number): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const palette = [
    new THREE.Color('#8fb8ff'),
    new THREE.Color('#ffffff'),
    new THREE.Color('#ffd98a'),
    new THREE.Color('#7ef2bb'),
    new THREE.Color('#ff879b'),
  ];
  let seed = 20251;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < count; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = 8.2 + rand() * 8.2;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = 0.6 + rand() * 8.2 + (1 - rand()) * 1.5;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    const color = palette[Math.floor(rand() * palette.length)] ?? palette[0]!;
    const brightness = 0.55 + rand() * 0.45;
    colors[i * 3] = color.r * brightness;
    colors[i * 3 + 1] = color.g * brightness;
    colors[i * 3 + 2] = color.b * brightness;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function Environment() {
  const profile = useQualityProfile();
  const reducedMotion = useReducedMotion();
  const skyRef = useRef<THREE.Mesh>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const skyTexture = useMemo(() => createSkyTexture(), []);
  const arenaTexture = useMemo(() => createArenaTexture(), []);
  const particleTexture = useMemo(() => getSharedParticleTexture(64), []);
  const particleGeometry = useMemo(
    () => createAmbientParticles(profile.ambientParticles),
    [profile.ambientParticles],
  );

  useEffect(() => {
    return () => {
      particleGeometry.dispose();
    };
  }, [particleGeometry]);

  useEffect(() => {
    return () => {
      skyTexture.dispose();
      arenaTexture.dispose();
      // particleTexture is the shared cache texture: never dispose it.
    };
  }, [skyTexture, arenaTexture]);

  useFrame((_, delta) => {
    const sky = skyRef.current;
    if (sky && !reducedMotion) {
      sky.rotation.y += delta * 0.006;
    }
    const particles = particlesRef.current;
    if (particles) {
      if (!reducedMotion) {
        particles.rotation.y += delta * 0.012;
        particles.position.y = Math.sin(performance.now() * 0.00018) * 0.22;
      }
    }
  });

  const factionLights = useMemo(
    () =>
      FACTION_ORDER.map((id) => {
        const faction = FACTIONS[id];
        const centerMap: Record<string, [number, number]> = {
          doom: [-7.4, -7.4],
          scarlet: [7.4, -7.4],
          thor: [7.4, 7.4],
          sentry: [-7.4, 7.4],
          strange: [0, -8.6],
          blackpanther: [8.6, 0],
          ghostrider: [-8.6, 0],
          storm: [0, 8.6],
        };
        const [x, z] = centerMap[id] ?? [0, 0];
        return { id, color: faction.palette.glow, x, z };
      }),
    [],
  );

  return (
    <group>
      <mesh ref={skyRef} renderOrder={-20}>
        <sphereGeometry args={[48, 48, 24]} />
        <meshBasicMaterial
          map={skyTexture}
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </mesh>

      <ambientLight intensity={0.52} color="#dbe4ff" />
      <hemisphereLight args={['#b6c4ff', '#0a0d18', 0.7]} />
      <directionalLight
        position={[8.5, 17, 10.5]}
        intensity={3.45}
        color="#fff1dd"
        castShadow={profile.shadows}
        shadow-mapSize-width={profile.shadowMapSize}
        shadow-mapSize-height={profile.shadowMapSize}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-camera-near={2}
        shadow-camera-far={42}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[-10, 9, -9]} intensity={0.68} color="#6b86ff" />
      <directionalLight position={[-5, 5, 12]} intensity={0.45} color="#ffc98f" />

      {factionLights.map(({ id, color, x, z }) => (
        <pointLight
          key={id}
          position={[x, 2.4, z]}
          color={color}
          intensity={profile.tier === 'low' ? 5.8 : 8.4}
          distance={10}
          decay={2}
        />
      ))}

      <mesh position={[0, -1.15, 0]} receiveShadow>
        <cylinderGeometry args={[14.2, 14.6, 0.5, 96]} />
        <meshStandardMaterial
          color="#0b1120"
          metalness={0.7}
          roughness={0.42}
          emissive="#0a1428"
          emissiveIntensity={0.32}
        />
      </mesh>
      <mesh position={[0, -0.895, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[14.14, 96]} />
        <meshStandardMaterial
          map={arenaTexture}
          color="#d6e2ff"
          metalness={0.35}
          roughness={0.6}
          emissive="#0d1e3f"
          emissiveIntensity={0.32}
        />
      </mesh>
      <mesh position={[0, -0.885, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[13.9, 14.04, 96]} />
        <meshBasicMaterial
          color="#5d8aff"
          transparent
          opacity={0.55}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, -0.885, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[11.52, 11.64, 96]} />
        <meshBasicMaterial
          color="#ffcf7a"
          transparent
          opacity={0.28}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, -0.892, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[31, 31]} />
        <meshBasicMaterial
          map={particleTexture}
          color="#3c66ff"
          transparent
          opacity={0.24}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      <points ref={particlesRef} geometry={particleGeometry}>
        <pointsMaterial
          map={particleTexture}
          size={profile.tier === 'low' ? 0.16 : 0.13}
          sizeAttenuation
          transparent
          opacity={0.8}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          vertexColors
          toneMapped={false}
        />
      </points>
    </group>
  );
}
