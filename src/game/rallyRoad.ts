import * as THREE from 'three';
import { RALLY_CHECKPOINTS } from './rallyCourse';
import { valueNoise2D } from './terrain';

export interface RoadSample {
  x: number;
  z: number;
  halfWidth: number;
  compaction: number;
  gravel: number;
  u: number;
}

const SECTION_STYLE: Record<
  string,
  { halfWidth: number; compaction: number; gravel: number }
> = {
  'STARTING VALLEY': { halfWidth: 4.5, compaction: 0.86, gravel: 0.35 },
  'DUNE SLALOM': { halfWidth: 3.6, compaction: 0.58, gravel: 0.12 },
  'THE CLIMB': { halfWidth: 3.2, compaction: 0.48, gravel: 0.15 },
  'THE CREST JUMP': { halfWidth: 3.6, compaction: 0.72, gravel: 0.18 },
  'OPEN SAND BASIN': { halfWidth: 4.6, compaction: 0.68, gravel: 0.22 },
  'MILD ELEVATION': { halfWidth: 3.5, compaction: 0.64, gravel: 0.25 },
  'FINAL DESCENT': { halfWidth: 3.6, compaction: 0.66, gravel: 0.28 },
  'FINAL STRAIGHT': { halfWidth: 4.2, compaction: 0.78, gravel: 0.26 },
  'FINAL APPROACH': { halfWidth: 4.4, compaction: 0.82, gravel: 0.3 },
  'FINISH ARCH': { halfWidth: 4.5, compaction: 0.86, gravel: 0.35 },
};

// Build closed Catmull-Rom spline through all 12 checkpoints + Finish
const SAMPLES: RoadSample[] = (() => {
  const pts = RALLY_CHECKPOINTS.map((cp) => new THREE.Vector3(cp.x, 0, cp.z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
  const count = 360;
  const out: RoadSample[] = [];
  let accumU = 0;
  let prevX = 0;
  let prevZ = 0;

  for (let i = 0; i < count; i++) {
    const t = i / count;
    const p = curve.getPointAt(t);
    if (i > 0) accumU += Math.hypot(p.x - prevX, p.z - prevZ);
    prevX = p.x;
    prevZ = p.z;

    // Nearest checkpoint determines section road width & compaction character
    let bestDist = Infinity;
    let bestSection = 'OPEN SAND BASIN';
    for (const cp of RALLY_CHECKPOINTS) {
      const d = Math.hypot(p.x - cp.x, p.z - cp.z);
      if (d < bestDist) {
        bestDist = d;
        bestSection = cp.section;
      }
    }
    const style = SECTION_STYLE[bestSection] ?? { halfWidth: 3.5, compaction: 0.65, gravel: 0.2 };
    out.push({
      x: p.x,
      z: p.z,
      halfWidth: style.halfWidth,
      compaction: style.compaction,
      gravel: style.gravel,
      u: accumU,
    });
  }
  return out;
})();

export interface RoadQueryResult {
  mask: number;       // 0 = untouched desert, 1 = worn road center
  compaction: number; // 0.1..0.88
  gravel: number;     // 0..0.7
  dist: number;
}

// Fast spatial query returning organic road mask & physical compaction at any (x, z)
export function queryRallyRoad(x: number, z: number): RoadQueryResult {
  let minD2 = Infinity;
  let best = SAMPLES[0];

  for (let i = 0; i < SAMPLES.length; i++) {
    const s = SAMPLES[i];
    const dx = x - s.x;
    const dz = z - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) {
      minD2 = d2;
      best = s;
    }
  }

  const dist = Math.sqrt(minD2);
  // Organic edge wobble so the dirt road never has straight artificial edges
  const edgeNoise = (valueNoise2D(x * 0.08 + 4.2, z * 0.08 - 7.9) - 0.5) * 1.45;
  const effHalf = best.halfWidth + edgeNoise;
  const feather = 2.6;

  if (dist >= effHalf + feather) {
    return { mask: 0, compaction: 0.1, gravel: 0, dist };
  }

  const t = Math.max(0, Math.min(1, 1 - (dist - (effHalf - 0.8)) / (feather + 0.8)));
  const mask = t * t * (3 - 2 * t);

  return {
    mask,
    compaction: 0.12 + mask * (best.compaction - 0.12),
    gravel: mask * best.gravel,
    dist,
  };
}
