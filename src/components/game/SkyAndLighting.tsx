import React, { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sky, Environment, Cloud, Clouds } from '@react-three/drei';
import * as THREE from 'three';
import { GraphicsQuality, TimeOfDay } from '../../game/store';

interface SkyAndLightingProps {
  timeOfDay: TimeOfDay;
  shadowQuality: GraphicsQuality;
  graphicsQuality?: GraphicsQuality;
}

export const SkyAndLighting: React.FC<SkyAndLightingProps> = ({
  timeOfDay,
  shadowQuality,
  graphicsQuality = 'ultra',
}) => {
  const isGolden = timeOfDay === 'golden';
  const cloudsRef = useRef<THREE.Group>(null);

  // Natural warm desert sunlight — balanced so sky stays crisp blue without washing out!
  const sunPos: [number, number, number] = isGolden ? [165, 58, -145] : [115, 165, -85];
  const fogColor = isGolden ? '#d6c8b6' : '#ccd8e3';
  const sunColor = isGolden ? '#ffe4c2' : '#fffbf2';
  const sunIntensity = isGolden ? 2.85 : 2.75;

  const shadowMapSize = useMemo(() => {
    if (shadowQuality === 'low') return 1024;
    if (shadowQuality === 'medium') return 2048;
    if (shadowQuality === 'high') return 2048;
    return 4096;
  }, [shadowQuality]);

  // Subtle sun glare billboard texture
  const glareTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
    g.addColorStop(0, 'rgba(255, 250, 235, 0.95)');
    g.addColorStop(0.18, 'rgba(255, 232, 192, 0.52)');
    g.addColorStop(0.45, 'rgba(245, 210, 160, 0.14)');
    g.addColorStop(1, 'rgba(245, 210, 160, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useFrame((_, delta) => {
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += Math.min(delta, 0.05) * 0.0022;
    }
  });

  return (
    <>
      <color attach="background" args={[fogColor]} />
      {/* Balanced aerial perspective haze — crisp blue sky + natural distant mountain fade */}
      <fogExp2 attach="fog" args={[fogColor, isGolden ? 0.00072 : 0.00058]} />

      <Sky
        distance={4500}
        sunPosition={sunPos}
        turbidity={isGolden ? 3.1 : 1.75}
        rayleigh={isGolden ? 1.15 : 0.92}
        mieCoefficient={isGolden ? 0.0045 : 0.0022}
        mieDirectionalG={0.82}
      />

      {/* High-altitude drifting desert cirrus/cumulus clouds */}
      {graphicsQuality !== 'low' && (
        <group ref={cloudsRef}>
          <Clouds material={THREE.MeshBasicMaterial} limit={240}>
            <Cloud
              position={[-180, 195, -340]}
              bounds={[180, 24, 90]}
              volume={38}
              segments={graphicsQuality === 'ultra' ? 22 : 12}
              color={isGolden ? '#f7e5cf' : '#f4f7fa'}
              opacity={0.34}
              speed={0.08}
            />
            <Cloud
              position={[240, 210, -290]}
              bounds={[200, 22, 110]}
              volume={44}
              segments={graphicsQuality === 'ultra' ? 22 : 12}
              color={isGolden ? '#f3dcc0' : '#eef3f7'}
              opacity={0.3}
              speed={0.06}
            />
            <Cloud
              position={[20, 225, 310]}
              bounds={[220, 20, 100]}
              volume={40}
              segments={graphicsQuality === 'ultra' ? 18 : 10}
              color={isGolden ? '#f5e2cb' : '#f4f7fa'}
              opacity={0.28}
              speed={0.05}
            />
          </Clouds>
        </group>
      )}

      {/* Image-based lighting wrapped in isolated Suspense with stable preset to prevent Canvas re-suspends */}
      <Suspense fallback={null}>
        <Environment preset="sunset" environmentIntensity={isGolden ? 0.62 : 0.48} />
      </Suspense>

      {/* Natural cool sky fill + warm sand ground bounce */}
      <hemisphereLight
        args={[isGolden ? '#c8dcf2' : '#cfe3f8', isGolden ? '#9f8260' : '#9e896d', 0.92]}
      />

      {/* Primary directional sunlight with high-res shadow mapping */}
      <directionalLight
        position={sunPos}
        intensity={sunIntensity}
        color={sunColor}
        castShadow={shadowQuality !== 'low'}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-110}
        shadow-camera-right={110}
        shadow-camera-top={110}
        shadow-camera-bottom={-110}
        shadow-camera-near={10}
        shadow-camera-far={480}
        shadow-bias={-0.0003}
        shadow-normalBias={0.045}
      />

      {/* Soft subtle fill directional light opposite the sun so shadowed valleys keep detail */}
      <directionalLight
        position={[-sunPos[0] * 0.7, 65, -sunPos[2] * 0.7]}
        intensity={0.42}
        color={isGolden ? '#b8cde6' : '#d6e4f2'}
      />

      {/* Subtle atmospheric sun glare sprite (no harsh flat circle) */}
      <sprite position={[sunPos[0] * 3.8, sunPos[1] * 3.8, sunPos[2] * 3.8]} scale={[210, 210, 1]}>
        <spriteMaterial
          map={glareTex}
          transparent
          opacity={0.85}
          depthWrite={false}
          fog={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>
    </>
  );
};
