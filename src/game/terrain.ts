// Deterministic procedural desert rally arena heightfield shared between
// Three.js terrain geometry, dynamicSand, and Rapier physics HeightfieldCollider.

export const TERRAIN_SIZE = 720; // Playable desert arena in meters (720 x 720)
export const TERRAIN_SEGMENTS = 144;
export const OUTER_MOUNTAIN_RADIUS = 380;

function hash2(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

function fbm(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * (valueNoise2D(x * freq, z * freq) * 2 - 1);
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return value / norm;
}

function duneRidge(x: number, z: number): number {
  const rx = x * 0.86 - z * 0.51;
  const rz = x * 0.51 + z * 0.86;
  const n = Math.sin(rz * 0.036 + fbm(rx * 0.01, rz * 0.01, 2) * 2.8);
  const shaped = 1 - Math.abs(n);
  return Math.pow(Math.max(0, shaped), 1.45);
}

// Essential Start/Finish Base Camp only
export const LANDMARKS = [
  { name: 'Base Camp', x: 0, z: 0, radius: 24, type: 'camp' as const },
];

// Deep soft-sand trap zones (ultra-loose sand that rewards 4L + Diff Locks)
export const DEEP_SAND_TRAPS = [
  { x: 76, z: -42, radius: 22 },
  { x: -62, z: 62, radius: 24 },
];

export function isDeepSandTrap(x: number, z: number): number {
  let maxMask = 0;
  for (const trap of DEEP_SAND_TRAPS) {
    const d = Math.hypot(x - trap.x, z - trap.z);
    if (d < trap.radius) {
      const m = 1 - d / trap.radius;
      if (m > maxMask) maxMask = m;
    }
  }
  return maxMask;
}

export function getTerrainHeight(x: number, z: number): number {
  // 1. Organically warped radial distance from basin center
  const warp = fbm(x * 0.0055 + 4.2, z * 0.0055 - 2.9, 2) * 38;
  const effDist = Math.hypot(x, z) + warp;

  // 2. Central Rally Basin (r < 215m)
  const basinUndulation = fbm(x * 0.0075 + 9.1, z * 0.0075 - 5.3, 3) * 2.2;
  const microSand = fbm(x * 0.038, z * 0.038, 2) * 0.28;

  // === EXTREME RALLY ARENA FEATURES (actual continuous sand terrain!) ===

  // A. THE BEAST DROP (Signature Mega Jump at x ≈ 142, running South +Z from z=-45 to z=+70)
  const bdLateral = Math.exp(-Math.pow((x - 142) / 18, 2));
  let beastDropH = 0;
  if (bdLateral > 0.01 && z > -55 && z < 78) {
    if (z <= 8) {
      // Progressive rising takeoff ramp peaking at +7.4m
      const t = clamp((z - -34) / 42, 0, 1);
      beastDropH = Math.pow(t, 1.85) * 7.4;
    } else if (z <= 26) {
      // Steep drop-off face into landing basin
      const t = clamp((z - 8) / 18, 0, 1);
      beastDropH = 7.4 * (1 - t * t) - 1.2 * t;
    } else {
      // Smooth sloped landing & recovery apron
      const t = clamp((z - 26) / 44, 0, 1);
      beastDropH = -1.2 * (1 - t);
    }
    beastDropH *= bdLateral;
  }

  // B. TABLETOP RAMP (North-East sector at x ≈ 48, z ≈ -140)
  const ttLat = Math.exp(-Math.pow((x - 48) / 16, 2));
  let tabletopH = 0;
  if (ttLat > 0.01 && Math.abs(z + 140) < 28) {
    const az = Math.abs(z + 140);
    const t = clamp(1 - (az - 9) / 18, 0, 1);
    tabletopH = smoothstep(t) * 3.8 * ttLat;
  }

  // C. SMALL NATURAL RAMP (South-West sector at x ≈ -86, z ≈ 126)
  const srLat = Math.exp(-Math.pow((x + 86) / 14, 2));
  const smallRampH =
    srLat * Math.exp(-Math.pow((z - 126) / 14, 2)) * 2.6;

  // D. WHOOPS SECTION (Consecutive irregular rolling sand bumps at x ≈ -34, z: -125..-55)
  const whoopLat = Math.exp(-Math.pow((x + 34) / 14, 2));
  let whoopsH = 0;
  if (whoopLat > 0.01 && z > -128 && z < -52) {
    const env = Math.sin(clamp((z + 128) / 76, 0, 1) * Math.PI);
    const wave = Math.sin(z * 0.72 + Math.sin(z * 0.19) * 0.6) * 0.5 + 0.5;
    whoopsH = whoopLat * env * wave * 1.45;
  }

  // E. BANKED RALLY CORNERS (Raised outer sand berms at SE & NW sweepers)
  const bankSE =
    Math.exp(-Math.pow((Math.hypot(x - 86, z - 88) - 34) / 12, 2)) *
    clamp((x - 70) / 35, 0, 1) *
    2.9;
  const bankNW =
    Math.exp(-Math.pow((Math.hypot(x + 110, z + 26) - 32) / 12, 2)) *
    clamp((-105 - x) / 35, 0, 1) *
    2.7;

  // F. DEEP SAND TRENCHES (Sloped entry/exit depressions)
  const trench1 =
    -Math.exp(-Math.pow((x + 115) / 16, 2) - Math.pow((z - 40) / 9, 2)) * 1.75;
  const trench2 =
    -Math.exp(-Math.pow((x - 45) / 14, 2) - Math.pow((z - 55) / 8, 2)) * 1.65;

  // G. STEEP SIDE-SLOPE CHALLENGE (Optional inclined dune face at x ≈ -174, z: -50..+20)
  const sideSlopeEnv =
    Math.exp(-Math.pow((x + 174) / 22, 2)) *
    Math.exp(-Math.pow((z + 15) / 36, 2));
  const sideSlopeH = sideSlopeEnv * clamp((-158 - x) / 32, 0, 1.4) * 5.8;

  // H. DEEP SAND TRAPS (Slightly sunken soft sand bowls)
  const trapDip = -isDeepSandTrap(x, z) * 0.85;

  const basinH =
    basinUndulation +
    microSand +
    beastDropH +
    tabletopH +
    smallRampH +
    whoopsH +
    bankSE +
    bankNW +
    trench1 +
    trench2 +
    sideSlopeH +
    trapDip;

  // 3. Surrounding Massive Natural Sand Dunes (r > 205m)
  const outerT = clamp((effDist - 205) / 135, 0, 1.4);
  const outerBlend = outerT * outerT * (3 - 2 * outerT);
  const massiveDunes =
    fbm(x * 0.0065 + 11.3, z * 0.0065 - 7.1, 3) * 16.0 +
    duneRidge(x, z) * 15.5 +
    duneRidge(x * 1.7 + 42, z * 1.4 - 28) * 5.2 +
    outerT * outerT * 26.0;

  let h = basinH * (1 - clamp(outerBlend, 0, 1)) + massiveDunes * clamp(outerBlend, 0, 1);

  // Smooth flat pad at Start/Finish Base Camp
  const dCamp = Math.hypot(x, z);
  if (dCamp < 32) {
    const t = clamp(1 - (dCamp - 14) / 18, 0, 1);
    const s = t * t * (3 - 2 * t);
    h = h * (1 - s * 0.92);
  }

  return h;
}

export function getTerrainNormal(x: number, z: number): [number, number, number] {
  const eps = 1.0;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);

  const nx = hL - hR;
  const ny = 2.0 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

export function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
