import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useLoader } from '@react-three/fiber';
import { HeightfieldCollider } from '@react-three/rapier';
import {
  TERRAIN_SIZE,
  TERRAIN_SEGMENTS,
  getTerrainHeight,
  getTerrainNormal,
  valueNoise2D,
} from '../../game/terrain';
import { SAND_GRID_RES, SAND_CELL_SIZE, dynamicSand } from '../../game/dynamicSand';
import { queryRallyRoad } from '../../game/rallyRoad';

// Procedural PBR texture for a well-travelled sandy desert dirt road with overlapping old tire ruts & fine gravel
function createWornDirtRoadTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(S, S);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const grain = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;
      const patch = valueNoise2D(u * 14, v * 14);
      // Multiple overlapping longitudinal old tire-track bands across road width
      const rut1 = Math.exp(-Math.pow((u - 0.34) / 0.055, 2));
      const rut2 = Math.exp(-Math.pow((u - 0.66) / 0.055, 2));
      const rut3 = Math.exp(-Math.pow((u - 0.44 + Math.sin(v * Math.PI * 2) * 0.04) / 0.06, 2)) * 0.65;
      const rut4 = Math.exp(-Math.pow((u - 0.56 + Math.cos(v * Math.PI * 2) * 0.04) / 0.06, 2)) * 0.65;
      const treadMicro = Math.sin(v * Math.PI * 96 + u * 8) * 0.04;

      const rutShade = Math.max(rut1, rut2, rut3, rut4);
      const gravelSpeck = grain > 0.93 ? -26 : grain < 0.06 ? 16 : 0;

      const base = 196 + (patch - 0.5) * 24 - rutShade * 24 + treadMicro * 18 + gravelSpeck;
      const idx = (y * S + x) * 4;
      img.data[idx] = Math.max(0, Math.min(255, Math.floor(base * 1.02)));
      img.data[idx + 1] = Math.max(0, Math.min(255, Math.floor(base * 0.91)));
      img.data[idx + 2] = Math.max(0, Math.min(255, Math.floor(base * 0.76)));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// Multi-octave eroded desert mountain noise (smooth geological ridges, never jagged spikes)
function ridgeNoise(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2D(x * freq, z * freq) * 2 - 1;
    // Softened rounded ridge curve for natural weathered desert sandstone
    const r = 1 - Math.sqrt(n * n + 0.04);
    sum += r * amp;
    norm += amp;
    amp *= 0.48;
    freq *= 1.98;
  }
  return sum / norm;
}

// Builds a continuous, eroded rocky desert mountain range with natural sunlit sandstone tones
function buildMountainRangeGeometry(
  innerR: number,
  outerR: number,
  maxHeight: number,
  radialSegs: number,
  angularSegs: number,
  seedOffset: number,
  mesaFlatness: number
): THREE.BufferGeometry {
  const geom = new THREE.RingGeometry(innerR, outerR, angularSegs, radialSegs);
  geom.rotateX(-Math.PI / 2);

  const pos = geom.attributes.position;
  const uvs = geom.attributes.uv;
  const colors = new Float32Array(pos.count * 3);

  const cSandBase = new THREE.Color('#d4be9e');
  const cScree = new THREE.Color('#bca386');
  const cStrataDark = new THREE.Color('#9c846e');
  const cStrataLight = new THREE.Color('#cbb294');
  const cPeak = new THREE.Color('#b4a290');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const t = Math.max(0, Math.min(1, (r - innerR) / (outerR - innerR)));

    const envelope = Math.sin(t * Math.PI);
    const envShaped = Math.pow(envelope, 0.72);

    const nMacro = ridgeNoise(x * 0.0029 + seedOffset, z * 0.0029 - seedOffset * 0.6, 5);
    const nErosion = ridgeNoise(x * 0.012 + 21.4, z * 0.012 + 9.2, 4);
    const nFine = valueNoise2D(x * 0.028, z * 0.028);

    let h = (nMacro * 0.76 + nErosion * 0.24) * maxHeight * envShaped;

    if (mesaFlatness > 0) {
      const plateau = maxHeight * mesaFlatness;
      if (h > plateau) {
        h = plateau + (h - plateau) * 0.2;
      }
    }

    const y = h - 7.5 + (nFine - 0.5) * 4.5 * envShaped;
    pos.setY(i, y);

    // World-space planar UVs so rock PBR texture wraps cleanly without ring stretching
    uvs.setXY(i, x * 0.014, z * 0.014);

    const strata = Math.sin(y * 0.24 + nErosion * 3.8) * 0.5 + 0.5;
    const hNorm = Math.max(0, Math.min(1, (y + 5) / (maxHeight * 0.85)));

    tmp.copy(cSandBase).lerp(cScree, Math.min(1, hNorm * 1.7));
    if (hNorm > 0.22) {
      const rockMix = Math.min(1, (hNorm - 0.22) * 2.2);
      const strataCol = cStrataDark.clone().lerp(cStrataLight, strata);
      tmp.lerp(strataCol, rockMix * 0.88);
    }
    if (hNorm > 0.74) {
      tmp.lerp(cPeak, (hNorm - 0.74) * 1.3);
    }
    tmp.multiplyScalar(0.86 + nErosion * 0.22);

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

export const DesertTerrain: React.FC<{ quality?: 'low' | 'medium' | 'high' | 'ultra' }> = ({
  quality = 'ultra',
}) => {
  // Load REAL 2K CC0 Poly Haven photogrammetry desert sand & rock PBR textures!
  const [sandDiff, sandNor, sandRough, sand2Diff, sand2Nor, rockDiff, rockNor] = useLoader(
    THREE.TextureLoader,
    [
      '/textures/sand_diff.jpg',
      '/textures/sand_nor.jpg',
      '/textures/sand_rough.jpg',
      '/textures/sand2_diff.jpg',
      '/textures/sand2_nor.jpg',
      '/textures/rock_diff.jpg',
      '/textures/rock_nor.jpg',
    ]
  );

  // Configure seamless wrapping, colorSpace, and crisp anisotropic filtering
  useMemo(() => {
    const setup = (t: THREE.Texture, isColor: boolean, repeat = 1) => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat, repeat);
      t.anisotropy = 8;
      t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.needsUpdate = true;
    };
    setup(sandDiff, true, 1);
    setup(sandNor, false, 1);
    setup(sandRough, false, 1);
    setup(sand2Diff, true, 1);
    setup(sand2Nor, false, 1);
    setup(rockDiff, true, 1);
    setup(rockNor, false, 1);
  }, [sandDiff, sandNor, sandRough, sand2Diff, sand2Nor, rockDiff, rockNor]);

  const wornRoadTex = useMemo(() => createWornDirtRoadTexture(), []);

  // Build visual terrain mesh (matched 1:1 to SAND_GRID_RES) AND Rapier heightfield matrix
  const { geometry, heightMatrix, scale } = useMemo(() => {
    dynamicSand.init();
    const geom = new THREE.PlaneGeometry(
      TERRAIN_SIZE,
      TERRAIN_SIZE,
      SAND_GRID_RES,
      SAND_GRID_RES
    );
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const roadMasks = new Float32Array(pos.count);

    const cCrest = new THREE.Color('#f4e7d2');
    const cMid = new THREE.Color('#e6d4b7');
    const cTrough = new THREE.Color('#ccb38f');
    const cGravel = new THREE.Color('#b6a288');
    const cRock = new THREE.Color('#9c8a76');
    const cRoadCenter = new THREE.Color('#c8ae8b');
    const cRoadGravel = new THREE.Color('#ab9274');
    const tmp = new THREE.Color();

    const stride = SAND_GRID_RES + 1;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const c = i % stride;
      const r = Math.floor(i / stride);
      const y = dynamicSand.baseHeights[c * stride + r];
      pos.setY(i, y);

      const [, ny] = getTerrainNormal(x, z);
      const slope = 1 - ny;
      const dist = Math.hypot(x, z);

      const hNorm = Math.max(0, Math.min(1, (y + 8) / 24));
      tmp.copy(cTrough).lerp(cMid, Math.min(1, hNorm * 1.4));
      if (hNorm > 0.44) {
        tmp.lerp(cCrest, (hNorm - 0.44) * 1.25);
      }

      const patch = valueNoise2D(x * 0.009 + 5.1, z * 0.009 - 3.7);
      if (patch > 0.58) tmp.lerp(cGravel, (patch - 0.58) * 0.48);

      // Well-travelled compacted dirt road tinting & gravel sections
      const road = queryRallyRoad(x, z);
      roadMasks[i] = road.mask;
      if (road.mask > 0.01) {
        const roadTint = cRoadCenter.clone().lerp(cRoadGravel, road.gravel * 0.75);
        tmp.lerp(roadTint, road.mask * 0.62);
      }

      if (slope > 0.14 || dist > TERRAIN_SIZE * 0.4) {
        const rockMix = Math.min(
          1,
          Math.max((slope - 0.14) * 3.4, (dist - TERRAIN_SIZE * 0.4) / 62)
        );
        tmp.lerp(cRock, rockMix * 0.72);
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.setAttribute('aRoadMask', new THREE.BufferAttribute(roadMasks, 1));
    geom.computeVertexNormals();

    const cols = TERRAIN_SEGMENTS;
    const rows = TERRAIN_SEGMENTS;
    const heights: number[] = new Array((cols + 1) * (rows + 1));

    for (let c = 0; c <= cols; c++) {
      for (let r = 0; r <= rows; r++) {
        const x = (c / cols - 0.5) * TERRAIN_SIZE;
        const z = (r / rows - 0.5) * TERRAIN_SIZE;
        heights[c * (rows + 1) + r] = getTerrainHeight(x, z);
      }
    }

    return {
      geometry: geom,
      heightMatrix: heights,
      scale: { x: TERRAIN_SIZE, y: 1, z: TERRAIN_SIZE },
    };
  }, []);

  // Multi-layer anti-tiling shader blending TWO real 2K Poly Haven sand scans!
  const terrainMaterial = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: sandDiff,
      normalMap: sandNor,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: sandRough,
      roughness: 0.92,
      metalness: 0.02,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSand2Diff = { value: sand2Diff };
      shader.uniforms.uSand2Nor = { value: sand2Nor };
      shader.uniforms.uWornRoad = { value: wornRoadTex };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute float aRoadMask;
           varying float vRoadMask;
           varying vec3 vDesertWPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vRoadMask = aRoadMask;
           vDesertWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D uSand2Diff;
           uniform sampler2D uSand2Nor;
           uniform sampler2D uWornRoad;
           varying float vRoadMask;
           varying vec3 vDesertWPos;
           float dHash(vec2 p) {
             return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
           }
           float dNoise(vec2 p) {
             vec2 i = floor(p);
             vec2 f = fract(p);
             f = f * f * (3.0 - 2.0 * f);
             return mix(
               mix(dHash(i), dHash(i + vec2(1.0, 0.0)), f.x),
               mix(dHash(i + vec2(0.0, 1.0)), dHash(i + vec2(1.0, 1.0)), f.x),
               f.y
             );
           }`
        )
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
             vec2 uvPrimary = vDesertWPos.xz * 0.068;
             mat2 rotM = mat2(0.8, -0.6, 0.6, 0.8);
             mat2 rotM2 = mat2(0.5, 0.866, -0.866, 0.5);
             vec2 uvMacro = (rotM * vDesertWPos.xz) * 0.022 + vec2(3.7, 9.1);
             vec2 uvDetail = (rotM2 * vDesertWPos.xz) * 0.17 + vec2(1.3, 5.4);
             float mask = smoothstep(0.25, 0.75, dNoise(vDesertWPos.xz * 0.012));
             vec4 s1 = texture2D(map, uvPrimary);
             vec4 s2 = texture2D(uSand2Diff, uvMacro);
             vec4 s3 = texture2D(uSand2Diff, uvDetail);
             vec4 blended = mix(s1, s2, mask * 0.68);
             blended = mix(blended, s3, 0.22);

             // Subtle natural large-scale mineral color variation across dunes
             float macroTint = dNoise(vDesertWPos.xz * 0.0045) * 0.08 - 0.04;
             blended.rgb += macroTint;

             // Blend well-travelled compacted dirt road texture with organic feathered edges
             float edgeFuzz = dNoise(vDesertWPos.xz * 0.22) * 0.26 - 0.13;
             float rMix = clamp(vRoadMask + edgeFuzz * vRoadMask, 0.0, 1.0);
             vec4 roadSample = texture2D(uWornRoad, vDesertWPos.xz * 0.095);
             blended = mix(blended, roadSample, rMix * 0.76);

             diffuseColor *= blended;
           #endif`
        );
    };
    return mat;
  }, [sandDiff, sandNor, sandRough, sand2Diff, sand2Nor, wornRoadTex]);

  // 3 overlapping eroded rocky mountain ranges with REAL 2K rock photogrammetry PBR texture
  const { innerRangeGeo, midRangeGeo, outerRangeGeo } = useMemo(() => {
    const segAng = quality === 'low' ? 96 : quality === 'medium' ? 140 : quality === 'high' ? 168 : 200;
    const segRad = quality === 'low' ? 14 : quality === 'medium' ? 20 : 24;
    return {
      innerRangeGeo: buildMountainRangeGeometry(340, 540, 112, segRad, segAng, 3.7, 0.64),
      midRangeGeo: buildMountainRangeGeometry(495, 760, 185, segRad, segAng, 14.3, 0.0),
      outerRangeGeo: buildMountainRangeGeometry(700, 1180, 265, segRad, segAng, 29.8, 0.0),
    };
  }, [quality]);

  const terrainMeshRef = useRef<THREE.Mesh>(null);

  // Real-time localized GPU vertex & normal update for deformed dunes & avalanches
  useFrame(() => {
    const maxSteps =
      quality === 'low' ? 80 : quality === 'medium' ? 150 : quality === 'high' ? 220 : 300;
    dynamicSand.stepAvalanches(maxSteps);

    if (dynamicSand.dirtyMaxC < dynamicSand.dirtyMinC) return;

    const stride = SAND_GRID_RES + 1;
    const posAttr = geometry.attributes.position as THREE.BufferAttribute;
    const normAttr = geometry.attributes.normal as THREE.BufferAttribute;

    const c0 = Math.max(1, dynamicSand.dirtyMinC - 1);
    const c1 = Math.min(SAND_GRID_RES - 1, dynamicSand.dirtyMaxC + 1);
    const r0 = Math.max(1, dynamicSand.dirtyMinR - 1);
    const r1 = Math.min(SAND_GRID_RES - 1, dynamicSand.dirtyMaxR + 1);

    // Update Y heights in dirty bounding box
    for (let r = r0 - 1; r <= r1 + 1; r++) {
      for (let c = c0 - 1; c <= c1 + 1; c++) {
        const gIdx = c * stride + r;
        const vIdx = r * stride + c;
        posAttr.setY(vIdx, dynamicSand.baseHeights[gIdx] + dynamicSand.sandDelta[gIdx]);
      }
    }

    // Recompute smooth vertex normals ONLY for dirty cells
    const cell2 = SAND_CELL_SIZE * 2;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const hL = dynamicSand.baseHeights[(c - 1) * stride + r] + dynamicSand.sandDelta[(c - 1) * stride + r];
        const hR = dynamicSand.baseHeights[(c + 1) * stride + r] + dynamicSand.sandDelta[(c + 1) * stride + r];
        const hD = dynamicSand.baseHeights[c * stride + (r - 1)] + dynamicSand.sandDelta[c * stride + (r - 1)];
        const hU = dynamicSand.baseHeights[c * stride + (r + 1)] + dynamicSand.sandDelta[c * stride + (r + 1)];
        const nx = hL - hR;
        const ny = cell2;
        const nz = hD - hU;
        const inv = 1 / Math.hypot(nx, ny, nz);
        normAttr.setXYZ(r * stride + c, nx * inv, ny * inv, nz * inv);
      }
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    dynamicSand.clearDirty();
  });

  return (
    <group>
      {/* Main desert dune terrain with real 2K Poly Haven sand PBR textures & live vertex deformation */}
      <mesh ref={terrainMeshRef} geometry={geometry} material={terrainMaterial} receiveShadow />

      {/* Infinite horizon sand skirt */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -6.5, 0]}>
        <ringGeometry args={[TERRAIN_SIZE * 0.45, 1600, 64]} />
        <meshStandardMaterial color="#cbb08a" roughness={1} metalness={0} />
      </mesh>

      {/* Foreground sculpted sandstone mesas with real 2K rock PBR texture */}
      <mesh geometry={innerRangeGeo}>
        <meshStandardMaterial
          vertexColors
          map={rockDiff}
          normalMap={rockNor}
          normalScale={new THREE.Vector2(1.2, 1.2)}
          roughness={0.96}
          metalness={0.02}
          envMapIntensity={0.35}
        />
      </mesh>

      {/* Midground desert canyon mountain range */}
      <mesh geometry={midRangeGeo}>
        <meshStandardMaterial
          vertexColors
          map={rockDiff}
          normalMap={rockNor}
          normalScale={new THREE.Vector2(0.7, 0.7)}
          color="#cbbdae"
          roughness={0.98}
          metalness={0.0}
          envMapIntensity={0.28}
        />
      </mesh>

      {/* Distant towering desert mountain range fading softly into atmospheric haze */}
      <mesh geometry={outerRangeGeo}>
        <meshStandardMaterial
          vertexColors
          color="#bcc3cb"
          roughness={1.0}
          metalness={0.0}
          envMapIntensity={0.2}
        />
      </mesh>

      {/* Exact matching Rapier physics HeightfieldCollider */}
      <HeightfieldCollider
        args={[TERRAIN_SEGMENTS, TERRAIN_SEGMENTS, heightMatrix, scale]}
        friction={0.95}
        restitution={0.05}
      />
    </group>
  );
};
