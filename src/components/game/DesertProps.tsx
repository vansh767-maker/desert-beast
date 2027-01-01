import React from 'react';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { getTerrainHeight } from '../../game/terrain';

// Clean desert rally environment:
// Decorative cactuses, stones, boulders, petrol pumps, signboards, and lamp posts are removed,
// keeping ONLY the essential Start/Finish Arch at Base Camp.

export const DesertProps: React.FC<{ quality: 'low' | 'medium' | 'high' | 'ultra' }> = () => {
  const groundY = getTerrainHeight(0, 0);

  return (
    <group position={[0, groundY, 0]}>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.5, 3.8, 0.5]} position={[-7.5, 3.8, -14]} />
        <CuboidCollider args={[0.5, 3.8, 0.5]} position={[7.5, 3.8, -14]} />
      </RigidBody>
      {/* Concrete foundation plinths & brushed steel Start/Finish Arch */}
      {[-7.5, 7.5].map((px) => (
        <group key={px} position={[px, 0, -14]}>
          <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.6, 0.7, 1.6]} />
            <meshStandardMaterial color="#8c8070" roughness={0.95} />
          </mesh>
          <mesh position={[0, 3.8, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.85, 7.6, 0.85]} />
            <meshStandardMaterial color="#27272a" metalness={0.78} roughness={0.32} />
          </mesh>
          <mesh position={[0, 6.2, 0]} castShadow>
            <boxGeometry args={[1.05, 0.35, 1.05]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.55} roughness={0.35} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 7.3, -14]} castShadow receiveShadow>
        <boxGeometry args={[16.2, 1.35, 1.1]} />
        <meshStandardMaterial color="#d9531e" roughness={0.38} metalness={0.35} />
      </mesh>
      <mesh position={[0, 8.05, -14]} castShadow>
        <boxGeometry args={[16.6, 0.16, 1.25]} />
        <meshStandardMaterial color="#1f2328" metalness={0.82} roughness={0.28} />
      </mesh>
      <mesh position={[0, 7.3, -13.42]}>
        <boxGeometry args={[12.5, 0.45, 0.08]} />
        <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={0.45} />
      </mesh>
      <mesh position={[0, 0.06, -14]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[14, 1.2]} />
        <meshStandardMaterial color="#e5e0d8" roughness={0.9} transparent opacity={0.7} />
      </mesh>
    </group>
  );
};
