import React from 'react';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { useGameStore, DetachedPart } from '../../game/store';

const PART_DIMENSIONS: Record<DetachedPart['kind'], [number, number, number]> = {
  frontBumper: [1.85, 0.24, 0.34],
  rearBumper: [1.85, 0.24, 0.28],
  leftMirror: [0.24, 0.16, 0.18],
  rightMirror: [0.24, 0.16, 0.18],
};

export const DetachedDebris: React.FC = () => {
  const detachedParts = useGameStore((s) => s.detachedParts);

  if (detachedParts.length === 0) return null;

  return (
    <group>
      {detachedParts.map((part) => {
        const [w, h, d] = PART_DIMENSIONS[part.kind];
        return (
          <RigidBody
            key={part.id}
            position={part.pos}
            quaternion={part.rot}
            linearVelocity={part.vel}
            angularVelocity={[
              (Math.random() - 0.5) * 6,
              (Math.random() - 0.5) * 6,
              (Math.random() - 0.5) * 6,
            ]}
            mass={0.35}
            linearDamping={0.45}
            angularDamping={0.55}
            colliders={false}
          >
            <CuboidCollider args={[w * 0.5, h * 0.5, d * 0.5]} friction={0.85} restitution={0.18} />
            <mesh castShadow receiveShadow>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial
                color={part.kind.includes('Mirror') ? '#1c1e22' : '#26292e'}
                metalness={0.55}
                roughness={0.52}
              />
            </mesh>
          </RigidBody>
        );
      })}
    </group>
  );
};
