import React, { Suspense, useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { VEHICLES, VehicleSpec } from '../../game/vehicles';
import { useGameStore } from '../../game/store';

export interface WheelPivotRig {
  steerPivot: THREE.Group;
  spinPivot: THREE.Group;
  baseY: number;
  isFront: boolean;
}

export interface WheelRefs {
  fl?: React.RefObject<THREE.Group>;
  fr?: React.RefObject<THREE.Group>;
  rl?: React.RefObject<THREE.Group>;
  rr?: React.RefObject<THREE.Group>;
  flSpin?: React.RefObject<THREE.Group>;
  frSpin?: React.RefObject<THREE.Group>;
  rlSpin?: React.RefObject<THREE.Group>;
  rrSpin?: React.RefObject<THREE.Group>;
  steeringWheel?: React.RefObject<THREE.Group>;
}

interface OffroadVehicleProps {
  color: string;
  variantId?: string;
  headlightsOn: boolean;
  braking: boolean;
  reversing: boolean;
  wheelRadius?: number;
  wheelWidth?: number;
  wheelRefs?: WheelRefs;
  onWheelsReady?: (rigs: (WheelPivotRig | null)[]) => void;
  castShadow?: boolean;
}

const DRACO_PATH = '/draco/gltf/';

useGLTF.preload(VEHICLES[0].modelPath, DRACO_PATH);

// Procedural spiderweb shattered glass normal map for 3D exterior windshield/windows
function createCrackedGlassNormalMap(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, S, S);

  const cx = S * 0.42;
  const cy = S * 0.48;
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + (i % 3) * 0.14;
    ctx.strokeStyle = i % 2 === 0 ? 'rgb(230,90,255)' : 'rgb(40,200,255)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    let r = 0;
    while (r < 140) {
      r += 16 + (i % 5) * 4;
      const jit = Math.sin(r * 0.25 + i) * 0.14;
      ctx.lineTo(cx + Math.cos(ang + jit) * r, cy + Math.sin(ang + jit) * r);
    }
    ctx.stroke();
  }
  for (let ring = 22; ring < 115; ring += 24) {
    ctx.strokeStyle = 'rgb(190,60,255)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, ring, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Splits a BufferGeometry (in vehicle-normalized root space) into 4 quadrant buckets:
// 0 = FL (x < 0, z < 0), 1 = FR (x >= 0, z < 0), 2 = RL (x < 0, z >= 0), 3 = RR (x >= 0, z >= 0)
function splitGeometryByQuadrant(
  geo: THREE.BufferGeometry
): (THREE.BufferGeometry | null)[] {
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  if (!posAttr) return [null, null, null, null];

  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  const p = nonIdx.attributes.position as THREE.BufferAttribute;
  const n = nonIdx.attributes.normal as THREE.BufferAttribute | undefined;
  const uv = nonIdx.attributes.uv as THREE.BufferAttribute | undefined;

  const triCount = Math.floor(p.count / 3);
  const buckets: number[][] = [[], [], [], []];

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const i1 = i0 + 1;
    const i2 = i0 + 2;
    const cx = (p.getX(i0) + p.getX(i1) + p.getX(i2)) / 3;
    const cz = (p.getZ(i0) + p.getZ(i1) + p.getZ(i2)) / 3;

    let q = 0;
    if (cz < 0) q = cx < 0 ? 0 : 1; // FL / FR
    else q = cx < 0 ? 2 : 3;        // RL / RR
    buckets[q].push(i0, i1, i2);
  }

  return buckets.map((indices) => {
    if (indices.length === 0) return null;
    const out = new THREE.BufferGeometry();
    const outPos = new Float32Array(indices.length * 3);
    const outNorm = n ? new Float32Array(indices.length * 3) : null;
    const outUv = uv ? new Float32Array(indices.length * 2) : null;

    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k];
      outPos[k * 3] = p.getX(idx);
      outPos[k * 3 + 1] = p.getY(idx);
      outPos[k * 3 + 2] = p.getZ(idx);
      if (outNorm && n) {
        outNorm[k * 3] = n.getX(idx);
        outNorm[k * 3 + 1] = n.getY(idx);
        outNorm[k * 3 + 2] = n.getZ(idx);
      }
      if (outUv && uv) {
        outUv[k * 2] = uv.getX(idx);
        outUv[k * 2 + 1] = uv.getY(idx);
      }
    }

    out.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
    if (outNorm) out.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
    else out.computeVertexNormals();
    // Sanitize any degenerate-triangle NaN normals so shaders/lighting never produce NaN frames
    const normAttr = out.attributes.normal as THREE.BufferAttribute | undefined;
    if (normAttr) {
      const na = normAttr.array as Float32Array;
      for (let i = 0; i < na.length; i += 3) {
        if (!Number.isFinite(na[i]) || !Number.isFinite(na[i + 1]) || !Number.isFinite(na[i + 2])) {
          na[i] = 0;
          na[i + 1] = 1;
          na[i + 2] = 0;
        }
      }
    }
    if (outUv) out.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
    return out;
  });
}

interface DeformableMeshRecord {
  mesh: THREE.Mesh;
  origPositions: Float32Array;
  localToRoot: THREE.Matrix4;
  rootToLocal: THREE.Matrix4;
}

const VehicleModelInner: React.FC<{
  spec: VehicleSpec;
  color: string;
  headlightsOn: boolean;
  braking: boolean;
  onWheelsReady?: (rigs: (WheelPivotRig | null)[]) => void;
  castShadow: boolean;
}> = ({ spec, color, headlightsOn, braking, onWheelsReady, castShadow }) => {
  const { scene } = useGLTF(spec.modelPath, DRACO_PATH);
  const condition = useGameStore((s) => s.condition);
  const detachedParts = useGameStore((s) => s.detachedParts);
  const crackNormalMap = useMemo(() => createCrackedGlassNormalMap(), []);

  const {
    rootGroup,
    wheelRigs,
    deformables,
    paintMaterials,
    glassMaterials,
    headlightMaterials,
    brakeMaterials,
    detachableNodes,
  } = useMemo(() => {
    const clone = scene.clone(true);
    const paints: THREE.MeshStandardMaterial[] = [];
    const glasses: THREE.MeshStandardMaterial[] = [];
    const headlights: THREE.MeshStandardMaterial[] = [];
    const brakes: THREE.MeshStandardMaterial[] = [];
    const detachMap: Record<'frontBumper' | 'rearBumper' | 'leftMirror' | 'rightMirror', THREE.Object3D[]> = {
      frontBumper: [],
      rearBumper: [],
      leftMirror: [],
      rightMirror: [],
    };

    const matchAny = (text: string, keys: string[]) => keys.some((k) => text.includes(k));

    // Step 1: Collect meshes & apply PBR material enhancements
    const wheelSourceMeshes: THREE.Mesh[] = [];
    clone.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = castShadow;
      child.receiveShadow = true;

      const matList = Array.isArray(child.material) ? child.material : [child.material];
      const newMats = matList.map((rawMat) => {
        const m = rawMat.clone() as THREE.MeshStandardMaterial;
        const mName = (m.name || '').toLowerCase();
        const cName = (child.name || '').toLowerCase();

        if (matchAny(mName, spec.paintKeywords) || matchAny(cName, spec.paintKeywords)) {
          m.metalness = 0.68;
          m.roughness = 0.2;
          m.vertexColors = true;
          if ('clearcoat' in m) {
            (m as THREE.MeshPhysicalMaterial).clearcoat = 1.0;
            (m as THREE.MeshPhysicalMaterial).clearcoatRoughness = 0.06;
          }
          m.envMapIntensity = 1.45;
          paints.push(m);
        }

        if (
          matchAny(mName, spec.glassKeywords) &&
          !matchAny(mName, ['red_glass', 'orange_glass'])
        ) {
          m.envMapIntensity = 1.75;
          m.roughness = 0.06;
          m.metalness = 0.25;
          glasses.push(m);
        }

        if (matchAny(cName, spec.headlightKeywords) || matchAny(mName, spec.headlightKeywords)) {
          headlights.push(m);
        }

        if (matchAny(cName, spec.brakeKeywords) || matchAny(mName, spec.brakeKeywords)) {
          brakes.push(m);
        }

        m.needsUpdate = true;
        return m;
      });

      child.material = Array.isArray(child.material) ? newMats : newMats[0];

      const nm = (child.name || '').toLowerCase();
      if (
        matchAny(nm, spec.wheelKeywords) &&
        !matchAny(nm, spec.wheelExcludeKeywords)
      ) {
        wheelSourceMeshes.push(child);
      }
    });

    // Step 2: Build normalized wrapper so front faces -Z, centered on X/Z, grounded at rideHeightOffset
    const outerRoot = new THREE.Group();
    const normWrapper = new THREE.Group();
    normWrapper.rotation.y = spec.rotationY;
    normWrapper.add(clone);
    outerRoot.add(normWrapper);
    outerRoot.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(normWrapper);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);
    const longest = Math.max(rawSize.x, rawSize.z, 0.001);
    const normScale = spec.targetLength / longest;

    normWrapper.scale.setScalar(normScale);
    outerRoot.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(normWrapper);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    normWrapper.position.set(
      -scaledCenter.x,
      spec.rideHeightOffset - scaledBox.min.y,
      -scaledCenter.z
    );
    outerRoot.updateMatrixWorld(true);

    // Step 3: Snapshot original vertex positions on all non-wheel body meshes for REAL localized crumple deformation!
    const invOuter = new THREE.Matrix4().copy(outerRoot.matrixWorld).invert();
    const deformList: DeformableMeshRecord[] = [];
    const wheelSet = new Set(wheelSourceMeshes);
    clone.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || wheelSet.has(child)) return;
      const posAttr = child.geometry.attributes.position as THREE.BufferAttribute | undefined;
      if (!posAttr || posAttr.count < 3) return;
      // Clone geometry so Garage & Desert instances deform completely independently
      child.geometry = child.geometry.clone();
      const clonedPos = child.geometry.attributes.position as THREE.BufferAttribute;
      // Initialize pristine white vertex colors for localized bare-metal scrape masking
      const vCols = new Float32Array(clonedPos.count * 3);
      vCols.fill(1.0);
      child.geometry.setAttribute('color', new THREE.BufferAttribute(vCols, 3));

      const localToRoot = new THREE.Matrix4().multiplyMatrices(invOuter, child.matrixWorld);
      const rootToLocal = new THREE.Matrix4().copy(localToRoot).invert();
      deformList.push({
        mesh: child,
        origPositions: new Float32Array(clonedPos.array as Float32Array),
        localToRoot,
        rootToLocal,
      });

      // Tag detachable exterior trim parts by name & normalized position
      const nmLow = (child.name || '').toLowerCase();
      if (nmLow.includes('front_bumper') || nmLow.includes('bumper_f')) {
        detachMap.frontBumper.push(child);
      } else if (nmLow.includes('rear_bumper') || nmLow.includes('bumper_b')) {
        detachMap.rearBumper.push(child);
      } else if (nmLow.includes('mirror')) {
        const b = new THREE.Box3().setFromBufferAttribute(clonedPos);
        const ctr = new THREE.Vector3();
        b.getCenter(ctr).applyMatrix4(localToRoot);
        if (ctr.x < -0.3) detachMap.leftMirror.push(child);
        else if (ctr.x > 0.3) detachMap.rightMirror.push(child);
      }
    });

    // Step 4: Split every wheel mesh into 4 independent FL/FR/RL/RR axle-centered pivot rigs!
    const quadrantMeshes: THREE.Mesh[][] = [[], [], [], []];

    for (const srcMesh of wheelSourceMeshes) {
      // Transform geometry into outerRoot local space (where front is -Z, axle is X, up is Y)
      const relMat = new THREE.Matrix4().multiplyMatrices(invOuter, srcMesh.matrixWorld);
      const bakedGeo = srcMesh.geometry.clone();
      bakedGeo.applyMatrix4(relMat);

      const parts = splitGeometryByQuadrant(bakedGeo);
      bakedGeo.dispose();

      // Hide the original combined wheel mesh so it doesn't double-render
      srcMesh.visible = false;

      parts.forEach((partGeo, q) => {
        if (!partGeo) return;
        const m = new THREE.Mesh(partGeo, srcMesh.material);
        m.castShadow = castShadow;
        m.receiveShadow = true;
        quadrantMeshes[q].push(m);
      });
    }

    // Build 4 real steerPivot -> spinPivot groups centered on each wheel's exact axle center
    const rigs: (WheelPivotRig | null)[] = [null, null, null, null];
    for (let q = 0; q < 4; q++) {
      const list = quadrantMeshes[q];
      if (list.length === 0) continue;

      const wBox = new THREE.Box3();
      for (const m of list) {
        m.geometry.computeBoundingBox();
        if (m.geometry.boundingBox) wBox.union(m.geometry.boundingBox);
      }
      const wCenter = new THREE.Vector3();
      wBox.getCenter(wCenter);

      const steerPivot = new THREE.Group();
      steerPivot.position.copy(wCenter);

      const spinPivot = new THREE.Group();
      steerPivot.add(spinPivot);

      for (const m of list) {
        m.position.set(-wCenter.x, -wCenter.y, -wCenter.z);
        spinPivot.add(m);
      }

      outerRoot.add(steerPivot);
      rigs[q] = {
        steerPivot,
        spinPivot,
        baseY: wCenter.y,
        isFront: q < 2,
      };
    }

    return {
      rootGroup: outerRoot,
      wheelRigs: rigs,
      deformables: deformList,
      paintMaterials: paints,
      glassMaterials: glasses,
      headlightMaterials: headlights,
      brakeMaterials: brakes,
      detachableNodes: detachMap,
    };
  }, [scene, spec, castShadow]);

  // === REAL LOCALIZED 3D VERTEX DEFORMATION ENGINE ===
  // Directly crumples the actual GLB body panels based on component health;
  // restoring condition to 100% in the Garage restores exact original factory vertices!
  useEffect(() => {
    const fDmg = (100 - condition.frontBumper) / 100;
    const rDmg = (100 - condition.rearBumper) / 100;
    const lDmg = (100 - condition.leftSide) / 100;
    const riDmg = (100 - condition.rightSide) / 100;
    const roofDmg = (100 - condition.roof) / 100;
    const anyDmg = fDmg > 0 || rDmg > 0 || lDmg > 0 || riDmg > 0 || roofDmg > 0;

    const v = new THREE.Vector3();
    for (const rec of deformables) {
      const posAttr = rec.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const colAttr = rec.mesh.geometry.attributes.color as THREE.BufferAttribute | undefined;
      const arr = posAttr.array as Float32Array;
      const cArr = colAttr ? (colAttr.array as Float32Array) : null;
      const orig = rec.origPositions;

      if (!anyDmg) {
        arr.set(orig);
        posAttr.needsUpdate = true;
        if (cArr && colAttr) {
          cArr.fill(1.0);
          colAttr.needsUpdate = true;
        }
        rec.mesh.geometry.computeVertexNormals();
        continue;
      }

      let modified = false;
      for (let i = 0; i < posAttr.count; i++) {
        const i3 = i * 3;
        v.set(orig[i3], orig[i3 + 1], orig[i3 + 2]).applyMatrix4(rec.localToRoot);
        let dx = 0;
        let dy = 0;
        let dz = 0;

        // Deterministic organic metal crumple ripple
        const ripple =
          Math.sin(v.x * 13.5 + v.z * 9.2) * 0.5 +
          Math.cos(v.y * 17.3 - v.z * 11.7) * 0.5;

        // FRONTAL CRUMPLE (bumper pushed inward +Z, hood buckled up/down)
        if (fDmg > 0 && v.z < -0.95) {
          const w = Math.min(1, (-0.95 - v.z) / 1.35);
          const ww = w * w;
          dz += ww * fDmg * (0.42 + ripple * 0.14);
          dy += ww * fDmg * (v.y > 0.2 ? 0.14 + ripple * 0.08 : -0.05 + ripple * 0.05);
          dx += ww * fDmg * ripple * 0.09;
        }

        // REAR CRUMPLE (rear bumper & tailgate pushed forward -Z)
        if (rDmg > 0 && v.z > 0.95) {
          const w = Math.min(1, (v.z - 0.95) / 1.35);
          const ww = w * w;
          dz -= ww * rDmg * (0.38 + ripple * 0.12);
          dy += ww * rDmg * ripple * 0.06;
        }

        // LEFT DOOR / SIDE CONCAVE DENT (matches damaged G-Wagon left side ref photo!)
        if (lDmg > 0 && v.x < -0.45 && Math.abs(v.z) < 1.55 && v.y > -0.45 && v.y < 1.05) {
          const zW = Math.max(0, 1 - Math.abs(v.z) / 1.55);
          const yW = Math.max(0, 1 - Math.abs(v.y - 0.28) / 0.78);
          const xW = Math.min(1, (-0.45 - v.x) / 0.55);
          const dent = zW * yW * xW * lDmg;
          dx += dent * (0.38 + ripple * 0.14);
          dy += dent * ripple * 0.05;
        }

        // RIGHT DOOR / SIDE CONCAVE DENT
        if (riDmg > 0 && v.x > 0.45 && Math.abs(v.z) < 1.55 && v.y > -0.45 && v.y < 1.05) {
          const zW = Math.max(0, 1 - Math.abs(v.z) / 1.55);
          const yW = Math.max(0, 1 - Math.abs(v.y - 0.28) / 0.78);
          const xW = Math.min(1, (v.x - 0.45) / 0.55);
          const dent = zW * yW * xW * riDmg;
          dx -= dent * (0.38 + ripple * 0.14);
          dy += dent * ripple * 0.05;
        }

        // ROOF CRUSH (compresses upper cabin & roof downward with jagged creases!)
        if (roofDmg > 0 && v.y > 0.55) {
          const w = Math.min(1, (v.y - 0.55) / 0.65);
          dy -= w * w * roofDmg * (0.44 + Math.abs(ripple) * 0.12);
          dx += w * roofDmg * ripple * 0.08;
        }

        if (dx !== 0 || dy !== 0 || dz !== 0) {
          const dispMag = Math.hypot(dx, dy, dz);
          v.x += dx;
          v.y += dy;
          v.z += dz;
          v.applyMatrix4(rec.rootToLocal);
          arr[i3] = v.x;
          arr[i3 + 1] = v.y;
          arr[i3 + 2] = v.z;
          modified = true;

          // Localized scraped bare-metal & primer scuffs ONLY where the panel is actually dented!
          if (cArr) {
            const scrape = Math.min(1, Math.max(0, (dispMag - 0.03) * 3.8));
            const scratchStreak = Math.sin(v.z * 28 + v.y * 19) > 0.2 ? 0.68 : 0.48;
            const target = 1 - scrape * (1 - scratchStreak);
            cArr[i3] = target;
            cArr[i3 + 1] = target * 0.96;
            cArr[i3 + 2] = target * 0.91;
          }
        } else {
          arr[i3] = orig[i3];
          arr[i3 + 1] = orig[i3 + 1];
          arr[i3 + 2] = orig[i3 + 2];
          if (cArr) {
            cArr[i3] = 1.0;
            cArr[i3 + 1] = 1.0;
            cArr[i3 + 2] = 1.0;
          }
        }
      }

      if (modified) {
        posAttr.needsUpdate = true;
        if (colAttr) colAttr.needsUpdate = true;
        rec.mesh.geometry.computeVertexNormals();
      }
    }

    // Scuff paint roughness progressively as body damage increases
    const bodyWear = (100 - condition.body) / 100;
    for (const m of paintMaterials) {
      m.roughness = Math.min(0.68, 0.2 + bodyWear * 0.42);
      if ('clearcoat' in m) {
        (m as THREE.MeshPhysicalMaterial).clearcoat = Math.max(0.25, 1.0 - bodyWear * 0.68);
      }
      m.needsUpdate = true;
    }

    // Exterior 3D Cracked Glass normal map when windshield or roof is damaged
    const glassCracked = condition.windshield < 85 || condition.roof < 85;
    const crackIntensity = Math.min(
      2.2,
      Math.max((85 - condition.windshield) / 35, (85 - condition.roof) / 35)
    );
    for (const gm of glassMaterials) {
      if (glassCracked) {
        gm.normalMap = crackNormalMap;
        gm.normalScale = new THREE.Vector2(crackIntensity, crackIntensity);
        gm.roughness = 0.24;
      } else {
        gm.normalMap = null;
        gm.roughness = 0.06;
      }
      gm.needsUpdate = true;
    }
  }, [
    condition.frontBumper,
    condition.rearBumper,
    condition.leftSide,
    condition.rightSide,
    condition.roof,
    condition.windshield,
    condition.body,
    deformables,
    paintMaterials,
    glassMaterials,
    crackNormalMap,
  ]);

  // Hide detached trim/bumpers/mirrors on the vehicle once they break off into physics debris
  useEffect(() => {
    const detachedKinds = new Set(detachedParts.map((p) => p.kind));
    for (const kind of ['frontBumper', 'rearBumper', 'leftMirror', 'rightMirror'] as const) {
      const hidden = detachedKinds.has(kind);
      for (const obj of detachableNodes[kind]) {
        obj.visible = !hidden;
      }
    }
  }, [detachedParts, detachableNodes]);

  // Expose live 4-wheel pivot rigs to Rapier physics controller
  useEffect(() => {
    onWheelsReady?.(wheelRigs);
    return () => {
      onWheelsReady?.([null, null, null, null]);
    };
  }, [wheelRigs, onWheelsReady]);

  // Live paint finish
  useEffect(() => {
    const col = new THREE.Color(color);
    for (const m of paintMaterials) {
      m.color.copy(col);
      m.needsUpdate = true;
    }
  }, [color, paintMaterials]);

  // Live headlight emissives (shatter / turn dim when frontBumper < 45%)
  useEffect(() => {
    const broken = condition.frontBumper < 45;
    for (const m of headlightMaterials) {
      if (headlightsOn && !broken) {
        m.emissive.set('#fff3cc');
        m.emissiveIntensity = 2.4;
        m.toneMapped = false;
      } else {
        m.emissive.set('#000000');
        m.emissiveIntensity = 0;
        m.toneMapped = true;
      }
      m.needsUpdate = true;
    }
  }, [headlightsOn, headlightMaterials, condition.frontBumper]);

  // Live brake light emissives
  useEffect(() => {
    for (const m of brakeMaterials) {
      if (braking) {
        m.emissive.set('#ff1f1f');
        m.emissiveIntensity = 3.2;
        m.toneMapped = false;
      } else {
        m.emissive.set('#881111');
        m.emissiveIntensity = 0.65;
        m.toneMapped = false;
      }
      m.needsUpdate = true;
    }
  }, [braking, brakeMaterials]);

  return (
    <group>
      <primitive object={rootGroup} />

      {headlightsOn && (
        <pointLight
          position={[0, 0.35, -3.2]}
          intensity={14}
          distance={32}
          decay={2}
          color="#ffecc4"
        />
      )}
    </group>
  );
};

export const OffroadVehicle: React.FC<OffroadVehicleProps> = ({
  color,
  variantId = VEHICLES[0].id,
  headlightsOn,
  braking,
  onWheelsReady,
  castShadow = true,
}) => {
  const spec = useMemo(
    () => VEHICLES.find((v) => v.id === variantId) ?? VEHICLES[0],
    [variantId]
  );

  return (
    <Suspense fallback={null}>
      <VehicleModelInner
        key={spec.id}
        spec={spec}
        color={color}
        headlightsOn={headlightsOn}
        braking={braking}
        onWheelsReady={onWheelsReady}
        castShadow={castShadow}
      />
    </Suspense>
  );
};
