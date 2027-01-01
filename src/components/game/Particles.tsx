import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../../game/store';
import { dynamicSand } from '../../game/dynamicSand';

// Generates a soft, organic multi-puff cloud sprite (no obvious hard circular dots!)
function createWispyDustTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const puffs = [
    [128, 128, 72, 0.42],
    [98, 118, 56, 0.28],
    [158, 134, 58, 0.28],
    [124, 96, 52, 0.22],
    [136, 158, 50, 0.22],
    [82, 146, 40, 0.16],
    [172, 108, 42, 0.16],
  ];

  for (const [x, y, r, alpha] of puffs) {
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, `rgba(224, 200, 166, ${alpha})`);
    g.addColorStop(0.5, `rgba(206, 178, 140, ${alpha * 0.45})`);
    g.addColorStop(1, 'rgba(196, 166, 126, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const WindSandParticles: React.FC<{ count: number }> = ({ count }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const dustTex = useMemo(() => createWispyDustTexture(), []);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 96;
      arr[i * 3 + 1] = Math.random() * 14;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 96;
    }
    return arr;
  }, [count]);

  useFrame(({ camera }, delta) => {
    if (!pointsRef.current) return;
    const dt = Math.min(delta, 0.05);
    const attr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const cx = camera.position.x;
    const cz = camera.position.z;
    const t = performance.now() * 0.001;

    for (let i = 0; i < count; i++) {
      let x = arr[i * 3] + dt * (6.2 + (i % 5) * 1.1);
      let y = arr[i * 3 + 1] + Math.sin(t + i * 0.7) * dt * 0.35;
      let z = arr[i * 3 + 2] + dt * 2.4;

      if (x - cx > 48) x -= 96;
      if (x - cx < -48) x += 96;
      if (z - cz > 48) z -= 96;
      if (z - cz < -48) z += 96;
      if (y < 0.25) y = 13;

      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
    attr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        map={dustTex}
        size={0.85}
        transparent
        opacity={0.22}
        depthWrite={false}
        color="#e4cfb2"
        sizeAttenuation
      />
    </points>
  );
};

interface DustParticle {
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  rot: number;
  rotSpeed: number;
}

const WHEEL_OFFSETS: [number, number][] = [
  [-0.98, -1.42], // FL
  [0.98, -1.42],  // FR
  [-0.98, 1.44],  // RL
  [0.98, 1.44],   // RR
];

// Camera-facing wispy volumetric sand plumes emitted per wheel (with sideways drift spray!)
export const TireDustClouds: React.FC<{ maxParticles: number }> = ({ maxParticles }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dustTex = useMemo(() => createWispyDustTexture(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const cursorRef = useRef(0);
  const spawnAccum = useRef(0);

  const particles = useMemo<DustParticle[]>(
    () =>
      Array.from({ length: maxParticles }, () => ({
        life: 0,
        maxLife: 1,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 1.4,
      })),
    [maxParticles]
  );

  useFrame(({ camera }, delta) => {
    if (!meshRef.current) return;
    const dt = Math.min(delta, 0.05);
    const { telemetry, mode } = useGameStore.getState();

    const speedRatio = Math.min(1, telemetry.speedKmh / 55);
    const engineDamaged = useGameStore.getState().condition.engine < 60;
    const intensity =
      mode === 'playing' && (telemetry.onGround || engineDamaged)
        ? Math.min(1.2, (telemetry.onGround ? speedRatio * 0.85 + telemetry.slipAmount * 1.05 : 0) + (engineDamaged ? 0.35 : 0))
        : 0;

    spawnAccum.current += dt * intensity * 72;
    const headingRad = (telemetry.headingDeg * Math.PI) / 180;
    const fwdX = -Math.sin(headingRad);
    const fwdZ = -Math.cos(headingRad);
    const rightX = Math.cos(headingRad);
    const rightZ = -Math.sin(headingRad);

    while (spawnAccum.current >= 1) {
      spawnAccum.current -= 1;
      const p = particles[cursorRef.current % maxParticles];
      cursorRef.current++;

      // Rear wheels emit thicker plumes; front wheels kick up spray at speed or while drifting
      const wIdx = Math.random() < 0.72 ? (Math.random() < 0.5 ? 2 : 3) : Math.random() < 0.5 ? 0 : 1;
      if (!telemetry.wheelGrounded[wIdx]) continue;
      const [wx, wz] = WHEEL_OFFSETS[wIdx];
      const sideSign = wx < 0 ? -1 : 1;

      p.life = 0.001;
      p.maxLife = 0.85 + Math.random() * 0.85;
      p.x = telemetry.x + rightX * wx - fwdX * (-wz) + (Math.random() - 0.5) * 0.3;
      p.y = telemetry.y - 0.42 + Math.random() * 0.15;
      p.z = telemetry.z + rightZ * wx - fwdZ * (-wz) + (Math.random() - 0.5) * 0.3;

      // Wind + sideways drift kick-out
      const driftSpread = telemetry.slipAmount * 3.8 * sideSign;
      p.vx = 1.8 + (Math.random() - 0.5) * 2.2 - fwdX * 1.6 + rightX * driftSpread;
      p.vy = 0.85 + Math.random() * 1.85 + speedRatio * 0.8;
      p.vz = 0.6 + (Math.random() - 0.5) * 2.2 - fwdZ * 1.6 + rightZ * driftSpread;
      p.size = 1.15 + intensity * 1.55 + Math.random() * 0.6;
      p.rot = Math.random() * Math.PI * 2;
    }

    for (let i = 0; i < maxParticles; i++) {
      const p = particles[i];
      if (p.life > 0) {
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.life = 0;
          dummy.position.set(0, -999, 0);
          dummy.scale.setScalar(0.001);
        } else {
          const t = p.life / p.maxLife;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.vx *= 0.985;
          p.vz *= 0.985;
          p.vy *= 0.94;
          p.rot += p.rotSpeed * dt;

          // Billboards expand organically then dissolve softly into the air
          const fadeScale = Math.sin(Math.min(1, t) * Math.PI * 0.85);
          const scale = p.size * (0.55 + t * 2.35) * (0.4 + 0.6 * fadeScale);
          dummy.position.set(p.x, p.y, p.z);
          dummy.quaternion.copy(camera.quaternion);
          dummy.rotateZ(p.rot);
          dummy.scale.set(scale, scale, 1);
        }
      } else {
        dummy.position.set(0, -999, 0);
        dummy.scale.setScalar(0.001);
      }
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, maxParticles]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={dustTex}
        color="#d7be9b"
        transparent
        opacity={0.34}
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </instancedMesh>
  );
};

// Short metallic spark & grit burst at collision time
export const ImpactSparks: React.FC = () => {
  const count = 28;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const lastTriggeredRef = useRef(0);

  const sparks = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        life: 0,
        maxLife: 0.45,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
      })),
    []
  );

  useFrame((_, rawDelta) => {
    if (!meshRef.current) return;
    const dt = Math.min(rawDelta, 0.04);
    const { lastImpact, telemetry } = useGameStore.getState();

    if (lastImpact && lastImpact.time !== lastTriggeredRef.current && Date.now() - lastImpact.time < 220) {
      lastTriggeredRef.current = lastImpact.time;
      for (let i = 0; i < count; i++) {
        const s = sparks[i];
        s.life = 0.001;
        s.maxLife = 0.25 + Math.random() * 0.25;
        s.x = telemetry.x + (Math.random() - 0.5) * 1.4;
        s.y = telemetry.y + 0.1 + Math.random() * 0.5;
        s.z = telemetry.z + (Math.random() - 0.5) * 1.4;
        s.vx = (Math.random() - 0.5) * 11;
        s.vy = 2.5 + Math.random() * 6.5;
        s.vz = (Math.random() - 0.5) * 11;
      }
    }

    for (let i = 0; i < count; i++) {
      const s = sparks[i];
      if (s.life > 0) {
        s.life += dt;
        if (s.life >= s.maxLife) {
          s.life = 0;
          dummy.position.set(0, -999, 0);
          dummy.scale.setScalar(0.001);
        } else {
          s.vy -= 14 * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.z += s.vz * dt;
          const t = 1 - s.life / s.maxLife;
          dummy.position.set(s.x, s.y, s.z);
          dummy.scale.set(0.07 * t, 0.07 * t, 0.16 * t);
        }
      } else {
        dummy.position.set(0, -999, 0);
        dummy.scale.setScalar(0.001);
      }
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#ffcf70" toneMapped={false} />
    </instancedMesh>
  );
};

// Individual granular sand grains spraying from spinning tires AND cascading down dune avalanches
export const GranularSandParticles: React.FC<{ maxGrains?: number }> = ({ maxGrains = 280 }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const cursorRef = useRef(0);
  const spawnAccum = useRef(0);

  const grains = useMemo(
    () =>
      Array.from({ length: maxGrains }, () => ({
        life: 0,
        maxLife: 0.7,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0.05,
      })),
    [maxGrains]
  );

  useFrame((_, rawDelta) => {
    if (!meshRef.current) return;
    const dt = Math.min(rawDelta, 0.04);
    const { telemetry, mode, input } = useGameStore.getState();

    // 1. Drain avalanche grain events from dynamicSand
    while (dynamicSand.avalancheEvents.length > 0) {
      const ev = dynamicSand.avalancheEvents.pop()!;
      const g = grains[cursorRef.current % maxGrains];
      cursorRef.current++;
      g.life = 0.001;
      g.maxLife = 0.65 + Math.random() * 0.45;
      g.x = ev.x;
      g.y = ev.y;
      g.z = ev.z;
      g.vx = ev.vx;
      g.vy = ev.vy;
      g.vz = ev.vz;
      g.size = 0.055 + Math.random() * 0.055;
    }

    // 2. Wheel spray grains (rooster tails when accelerating, wheelspin, or drifting!)
    const throttleSpin = input.forward && telemetry.onGround ? 0.55 : 0;
    const sprayIntensity =
      mode === 'playing' && telemetry.onGround
        ? Math.min(1.4, telemetry.speedKmh / 50 + telemetry.slipAmount * 1.1 + throttleSpin)
        : 0;

    spawnAccum.current += dt * sprayIntensity * 120;
    const headingRad = (telemetry.headingDeg * Math.PI) / 180;
    const fwdX = -Math.sin(headingRad);
    const fwdZ = -Math.cos(headingRad);
    const rightX = Math.cos(headingRad);
    const rightZ = -Math.sin(headingRad);

    while (spawnAccum.current >= 1) {
      spawnAccum.current -= 1;
      const wIdx = Math.random() < 0.7 ? (Math.random() < 0.5 ? 2 : 3) : Math.random() < 0.5 ? 0 : 1;
      if (!telemetry.wheelGrounded[wIdx]) continue;
      const [wx, wz] = WHEEL_OFFSETS[wIdx];
      const sideSign = wx < 0 ? -1 : 1;

      const g = grains[cursorRef.current % maxGrains];
      cursorRef.current++;
      g.life = 0.001;
      g.maxLife = 0.45 + Math.random() * 0.4;
      g.x = telemetry.x + rightX * wx - fwdX * (-wz) + (Math.random() - 0.5) * 0.25;
      g.y = telemetry.y - 0.45;
      g.z = telemetry.z + rightZ * wx - fwdZ * (-wz) + (Math.random() - 0.5) * 0.25;

      const backSpeed = 3.2 + sprayIntensity * 4.5 + Math.random() * 2.5;
      const sideSpray = telemetry.slipAmount * 4.2 * sideSign + (Math.random() - 0.5) * 1.8;
      g.vx = -fwdX * backSpeed + rightX * sideSpray;
      g.vy = 1.8 + Math.random() * 2.8 + sprayIntensity * 1.4;
      g.vz = -fwdZ * backSpeed + rightZ * sideSpray;
      g.size = 0.04 + Math.random() * 0.045;
    }

    for (let i = 0; i < maxGrains; i++) {
      const g = grains[i];
      if (g.life > 0) {
        g.life += dt;
        if (g.life >= g.maxLife) {
          g.life = 0;
          dummy.position.set(0, -999, 0);
          dummy.scale.setScalar(0.001);
        } else {
          g.vy -= 11.5 * dt; // real gravity on sand grains
          g.x += g.vx * dt;
          g.y += g.vy * dt;
          g.z += g.vz * dt;
          const t = 1 - g.life / g.maxLife;
          dummy.position.set(g.x, g.y, g.z);
          dummy.scale.setScalar(g.size * (0.4 + 0.6 * t));
        }
      } else {
        dummy.position.set(0, -999, 0);
        dummy.scale.setScalar(0.001);
      }
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, maxGrains]} frustumCulled={false}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color="#d8be98" roughness={0.95} />
    </instancedMesh>
  );
};
