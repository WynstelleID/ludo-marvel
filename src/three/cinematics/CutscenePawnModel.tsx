import type { CutscenePawnInstance } from './cutscenePawn';

export function CutscenePawn({
  instance,
  castShadow = false,
}: {
  instance: CutscenePawnInstance;
  castShadow?: boolean;
}) {
  return (
    <group>
      {instance.parts.map((part, index) => (
        <mesh
          key={index}
          geometry={part.geometry}
          material={part.material}
          castShadow={castShadow && part.castShadow}
          receiveShadow={false}
        />
      ))}
    </group>
  );
}
