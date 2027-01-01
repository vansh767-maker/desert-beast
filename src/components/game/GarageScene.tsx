import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, ContactShadows, Environment } from '@react-three/drei';
import * as THREE from 'three';
import { OffroadVehicle } from './OffroadVehicle';
import { useGameStore } from '../../game/store';
import { VEHICLES } from '../../game/vehicles';
import { createShowroomFloorTexture } from '../../game/textures';

const ShowroomContent: React.FC = () => {
  const selectedVehicleId = useGameStore((s) => s.selectedVehicleId);
  const vehicleColor = useGameStore((s) => s.vehicleColor);
  const headlightsOn = useGameStore((s) => s.headlightsOn);
  const spec = useMemo(
    () => VEHICLES.find((v) => v.id === selectedVehicleId) ?? VEHICLES[0],
    [selectedVehicleId]
  );

  const turntableRef = useRef<THREE.Group>(null);
  const floorTex = useMemo(() => createShowroomFloorTexture(), []);

  useFrame((_, delta) => {
    if (turntableRef.current) {
      turntableRef.current.rotation.y += delta * 0.14;
    }
  });

  return (
    <>
      <color attach="background" args={['#0f0e0d']} />
      <fog attach="fog" args={['#0f0e0d', 14, 38]} />

      <Environment preset="warehouse" environmentIntensity={0.7} />

      <ambientLight intensity={0.45} />
      {/* Warm desert-key studio spotlight */}
      <spotLight
        position={[7, 10, 7]}
        angle={0.48}
        penumbra={0.65}
        intensity={160}
        color="#ffe8c2"
        castShadow
        shadow-mapSize={[2048, 2048]}
      />
      {/* Cool rim light for dramatic body curves */}
      <spotLight
        position={[-8, 6, -6]}
        angle={0.5}
        penumbra={0.8}
        intensity={90}
        color="#a5c4ff"
      />
      {/* Overhead softbox strip */}
      <rectAreaLight
        position={[0, 6.5, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        width={9}
        height={3}
        intensity={2.6}
        color="#fff8ee"
      />

      {/* Glowing overhead light bar visual */}
      <mesh position={[0, 6.4, 0]}>
        <boxGeometry args={[8.5, 0.12, 2.4]} />
        <meshBasicMaterial color="#fff7eb" />
      </mesh>

      {/* Showroom floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial map={floorTex} roughness={0.35} metalness={0.45} />
      </mesh>

      {/* Rotating vehicle pedestal */}
      <group ref={turntableRef}>
        <mesh position={[0, 0.08, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[3.9, 4.15, 0.16, 48]} />
          <meshStandardMaterial color="#1f2023" roughness={0.28} metalness={0.75} />
        </mesh>
        {/* Amber LED ring around turntable */}
        <mesh position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[3.86, 3.94, 64]} />
          <meshBasicMaterial color="#f59e0b" />
        </mesh>

        <group position={[0, 0.98, 0]}>
          <OffroadVehicle
            color={vehicleColor}
            variantId={spec.id}
            headlightsOn={headlightsOn}
            braking={false}
            reversing={false}
            wheelRadius={spec.wheelRadius}
            wheelWidth={spec.wheelWidth}
          />
        </group>
      </group>

      <ContactShadows
        position={[0, 0.17, 0]}
        opacity={0.62}
        scale={10}
        blur={2.2}
        far={4}
      />

      <OrbitControls
        enablePan={false}
        minDistance={4.8}
        maxDistance={12.5}
        minPolarAngle={0.25}
        maxPolarAngle={Math.PI / 2.08}
        target={[0, 1.0, 0]}
      />
    </>
  );
};

export const GarageScene: React.FC = () => {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [6.4, 2.55, 6.2], fov: 38 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
    >
      <ShowroomContent />
    </Canvas>
  );
};
