import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { dynamicSand } from '../../game/dynamicSand';
import { useGameStore } from '../../game/store';
import { VEHICLES } from '../../game/vehicles';

// High-resolution terrain-conforming tire track ribbon system.
// Uses exact world-space wheel contact positions from Rapier physics & dynamicSand
// with crisp chevron tread albedo + normal + alpha maps, vertex-color depth/compaction
// variation, DoubleSide rendering, and anti-clipping terrain clearance.

const MAX_POINTS = 900; // Per wheel bounded history (~200m+ persistent trail behind vehicle)
const MIN_STEP = 0.22;  // Sample every 22cm of actual wheel travel

interface TrackPoint {
  lx: number;
  ly: number;
  lz: number;
  rx: number;
  ry: number;
  rz: number;
  u: number;
  depth: number; // darkness/depth factor (0.55 on packed road -> 1.0 on loose sand/drift)
}

function createTireImpressionTextures() {
  const W = 256;
  const H = 512;

  const diffC = document.createElement('canvas');
  diffC.width = W; diffC.height = H;
  const dCtx = diffC.getContext('2d')!;

  const normC = document.createElement('canvas');
  normC.width = W; normC.height = H;
  const nCtx = normC.getContext('2d')!;

  const alphaC = document.createElement('canvas');
  alphaC.width = W; alphaC.height = H;
  const aCtx = alphaC.getContext('2d')!;

  const height = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = (y / H) * 8.0; // 8 chevron tread rows per tile
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const distCenter = Math.abs(u - 0.5) * 2.0;
      let h = 0.52;

      if (distCenter > 0.72 && distCenter <= 1.0) {
        const bermT = 1.0 - Math.abs((distCenter - 0.85) / 0.15);
        const berm = Math.max(0, bermT);
        const grain =
          Math.sin(x * 1.9 + y * 2.3) * 0.06 +
          (((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1 - 0.5) * 0.14;
        h = 0.52 + berm * 0.36 + grain * berm;
      } else if (distCenter <= 0.72) {
        const side = u < 0.5 ? -1 : 1;
        const innerU = Math.abs(u - 0.5) / 0.36;
        const phaseShift = side < 0 ? 0.0 : 0.48;
        const chevron = ((v + innerU * 0.58 + phaseShift) % 1 + 1) % 1;
        const isCenterChannel = innerU < 0.14;
        const isLugPocket = !isCenterChannel && chevron < 0.46;
        const isShoulderNotch = innerU > 0.66 && chevron < 0.55;
        const grain =
          (((Math.sin(x * 19.31 + y * 57.17) * 19453.31) % 1 + 1) % 1 - 0.5) * 0.08;

        if (isLugPocket || isShoulderNotch) {
          h = 0.12 + grain * 0.4;
        } else if (isCenterChannel) {
          h = 0.38 + grain;
        } else {
          h = 0.58 + grain;
        }
      }

      height[y * W + x] = Math.max(0, Math.min(1, h));
    }
  }

  const dImg = dCtx.createImageData(W, H);
  const nImg = nCtx.createImageData(W, H);
  const aImg = aCtx.createImageData(W, H);
  const strength = 5.6;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const h = height[y * W + x];
      const u = x / W;
      const distCenter = Math.abs(u - 0.5) * 2.0;

      let alpha = 0;
      if (distCenter > 0.72 && distCenter <= 1.0) {
        const berm = Math.max(0, 1.0 - Math.abs((distCenter - 0.85) / 0.15));
        alpha = berm * 0.48;
      } else if (distCenter <= 0.72) {
        alpha = h < 0.34 ? 0.76 : h > 0.54 ? 0.52 : 0.42;
      }
      alpha *= Math.max(0, Math.min(1, (1.0 - distCenter) / 0.08));

      const idx = (y * W + x) * 4;
      // Natural compressed sand tones (warm ochre-tan, NOT black painted lines!)
      const shade = 0.68 + h * 0.48;
      dImg.data[idx] = Math.min(255, Math.floor(204 * shade));
      dImg.data[idx + 1] = Math.min(255, Math.floor(178 * shade));
      dImg.data[idx + 2] = Math.min(255, Math.floor(142 * shade));
      dImg.data[idx + 3] = 255;

      const hL = height[y * W + ((x - 1 + W) % W)];
      const hR = height[y * W + ((x + 1) % W)];
      const hD = height[((y - 1 + H) % H) * W + x];
      const hU = height[((y + 1) % H) * W + x];

      const nx = (hL - hR) * strength;
      const ny = (hD - hU) * strength;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);

      nImg.data[idx] = Math.floor((nx * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.floor((ny * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.floor((nz * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      const ab = Math.floor(Math.max(0, Math.min(1, alpha)) * 255);
      aImg.data[idx] = ab;
      aImg.data[idx + 1] = ab;
      aImg.data[idx + 2] = ab;
      aImg.data[idx + 3] = 255;
    }
  }

  dCtx.putImageData(dImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);

  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  return {
    map: setup(diffC, true),
    normalMap: setup(normC, false),
    alphaMap: setup(alphaC, false),
  };
}

function buildEmptyRibbonGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const maxVerts = MAX_POINTS * 2;
  const positions = new Float32Array(maxVerts * 3);
  const normals = new Float32Array(maxVerts * 3);
  const colors = new Float32Array(maxVerts * 3);
  colors.fill(1);
  const uvs = new Float32Array(maxVerts * 2);
  const indices: number[] = [];

  for (let i = 0; i < MAX_POINTS - 1; i++) {
    const v0 = i * 2;
    const v1 = v0 + 1;
    const v2 = v0 + 2;
    const v3 = v0 + 3;
    indices.push(v0, v2, v1, v1, v2, v3);
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.setDrawRange(0, 0);
  return geo;
}

export const TireTracks: React.FC = () => {
  const textures = useMemo(() => createTireImpressionTextures(), []);
  const selectedVehicleId = useGameStore((s) => s.selectedVehicleId);
  const resetCounter = useGameStore((s) => s.resetCounter);

  const spec = useMemo(
    () => VEHICLES.find((v) => v.id === selectedVehicleId) ?? VEHICLES[0],
    [selectedVehicleId]
  );

  const geometries = useMemo(
    () => [
      buildEmptyRibbonGeometry(),
      buildEmptyRibbonGeometry(),
      buildEmptyRibbonGeometry(),
      buildEmptyRibbonGeometry(),
    ],
    []
  );

  const meshRefs = [
    useRef<THREE.Mesh>(null),
    useRef<THREE.Mesh>(null),
    useRef<THREE.Mesh>(null),
    useRef<THREE.Mesh>(null),
  ];

  const historyRef = useRef<TrackPoint[][]>([[], [], [], []]);
  const distAccumRef = useRef<number[]>([0, 0, 0, 0]);
  const prevWheelPosRef = useRef<({ x: number; z: number } | null)[]>([null, null, null, null]);
  const diagTimerRef = useRef(0);

  // Only reset track buffers when vehicle model changes (keep tracks across R resets / camera / pause!)
  useEffect(() => {
    historyRef.current = [[], [], [], []];
    distAccumRef.current = [0, 0, 0, 0];
    prevWheelPosRef.current = [null, null, null, null];
    for (const geo of geometries) geo.setDrawRange(0, 0);
  }, [selectedVehicleId, geometries]);

  // Break continuous line on vehicle teleport reset without erasing existing tracks
  useEffect(() => {
    prevWheelPosRef.current = [null, null, null, null];
  }, [resetCounter]);

  useFrame((_, rawDelta) => {
    const st = useGameStore.getState();
    if (st.mode !== 'playing') return;

    const dt = Math.min(rawDelta, 0.05);
    const { telemetry } = st;
    const halfWidth = (spec.wheelWidth * 1.48) * 0.5;

    for (let w = 0; w < 4; w++) {
      const grounded = telemetry.wheelGrounded[w];
      const [wx, , wz] = telemetry.wheelContacts[w];

      if (!grounded) {
        prevWheelPosRef.current[w] = null;
        continue;
      }

      const prev = prevWheelPosRef.current[w];
      if (!prev) {
        prevWheelPosRef.current[w] = { x: wx, z: wz };
        continue;
      }

      const dx = wx - prev.x;
      const dz = wz - prev.z;
      const segLen = Math.hypot(dx, dz);

      if (segLen < MIN_STEP) continue;
      if (segLen > 6.0) {
        prevWheelPosRef.current[w] = { x: wx, z: wz };
        continue;
      }

      const dirX = dx / segLen;
      const dirZ = dz / segLen;
      const perpX = -dirZ;
      const perpZ = dirX;

      const comp = dynamicSand.getCompactionAt(wx, wz);
      const looseness = 1.0 - comp * 0.55;
      const widthBoost = 1.0 + telemetry.slipAmount * 0.34 + (1 - comp) * 0.12;
      const hw = halfWidth * widthBoost;

      const lx = wx - perpX * hw;
      const lz = wz - perpZ * hw;
      const rx = wx + perpX * hw;
      const rz = wz + perpZ * hw;

      // Sample center & edges and pick max + 0.08m clearance so 3m terrain triangles NEVER occlude the ribbon!
      const cH = dynamicSand.getLiveHeight(wx, wz);
      const lH = dynamicSand.getLiveHeight(lx, lz);
      const rH = dynamicSand.getLiveHeight(rx, rz);
      const ly = Math.max(lH, cH) + 0.085;
      const ry = Math.max(rH, cH) + 0.085;

      distAccumRef.current[w] += segLen;

      const depth = Math.max(
        0.58,
        Math.min(1.0, 0.65 + looseness * 0.25 + telemetry.wheelLoad[w] * 0.15 + telemetry.slipAmount * 0.2)
      );

      const pts = historyRef.current[w];
      pts.push({
        lx, ly, lz,
        rx, ry, rz,
        u: distAccumRef.current[w] * 0.62,
        depth,
      });

      if (pts.length > MAX_POINTS) {
        pts.shift();
      }

      prevWheelPosRef.current[w] = { x: wx, z: wz };

      const geo = geometries[w];
      const posArr = (geo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      const normArr = (geo.attributes.normal as THREE.BufferAttribute).array as Float32Array;
      const colArr = (geo.attributes.color as THREE.BufferAttribute).array as Float32Array;
      const uvArr = (geo.attributes.uv as THREE.BufferAttribute).array as Float32Array;

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const vi = i * 2;
        posArr[vi * 3] = p.lx;
        posArr[vi * 3 + 1] = p.ly;
        posArr[vi * 3 + 2] = p.lz;

        posArr[(vi + 1) * 3] = p.rx;
        posArr[(vi + 1) * 3 + 1] = p.ry;
        posArr[(vi + 1) * 3 + 2] = p.rz;

        normArr[vi * 3] = 0; normArr[vi * 3 + 1] = 1; normArr[vi * 3 + 2] = 0;
        normArr[(vi + 1) * 3] = 0; normArr[(vi + 1) * 3 + 1] = 1; normArr[(vi + 1) * 3 + 2] = 0;

        // Subtle compressed-sand shading: shallower on compacted road, deeper on loose sand
        const shade = 1.04 - p.depth * 0.18;
        colArr[vi * 3] = shade; colArr[vi * 3 + 1] = shade; colArr[vi * 3 + 2] = shade;
        colArr[(vi + 1) * 3] = shade; colArr[(vi + 1) * 3 + 1] = shade; colArr[(vi + 1) * 3 + 2] = shade;

        uvArr[vi * 2] = 0;
        uvArr[vi * 2 + 1] = p.u;
        uvArr[(vi + 1) * 2] = 1;
        uvArr[(vi + 1) * 2 + 1] = p.u;
      }

      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.normal as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.uv as THREE.BufferAttribute).needsUpdate = true;
      geo.setDrawRange(0, Math.max(0, (pts.length - 1) * 6));
      geo.computeBoundingSphere();
    }

    // Update F3 debug telemetry when diagnostics panel is visible
    if (st.showDiagnostics) {
      diagTimerRef.current += dt;
      if (diagTimerRef.current >= 0.25) {
        diagTimerRef.current = 0;
        st.updateDiagnostics({
          trackSamples: [
            historyRef.current[0].length,
            historyRef.current[1].length,
            historyRef.current[2].length,
            historyRef.current[3].length,
          ],
        });
      }
    }
  });

  return (
    <group>
      {geometries.map((geo, i) => (
        <mesh
          key={`track-ribbon-${i}`}
          ref={meshRefs[i]}
          geometry={geo}
          frustumCulled={false}
          renderOrder={3}
          receiveShadow
        >
          <meshStandardMaterial
            vertexColors
            map={textures.map}
            normalMap={textures.normalMap}
            normalScale={new THREE.Vector2(1.85, 1.85)}
            alphaMap={textures.alphaMap}
            transparent
            opacity={0.96}
            roughness={0.96}
            metalness={0.0}
            side={THREE.DoubleSide}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-4}
            polygonOffsetUnits={-4}
          />
        </mesh>
      ))}
    </group>
  );
};
