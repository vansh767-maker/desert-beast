import { getTerrainHeight } from './terrain';

export interface RallyCheckpoint {
  index: number; // 0..11 for CPs 1..12, or 12 for Finish
  name: string;
  section: string;
  x: number;
  z: number;
  y: number;
  dirX: number; // Normalized forward direction through the gate
  dirZ: number;
  yaw: number;  // Y rotation so gate faces approaching driver
  halfWidth: number;
  isFinish?: boolean;
}

const RAW_WAYPOINTS: {
  name: string;
  section: string;
  x: number;
  z: number;
  halfWidth: number;
  isFinish?: boolean;
}[] = [
  { name: 'CP 1', section: 'STARTING VALLEY', x: 0, z: -56, halfWidth: 14 },
  { name: 'CP 2', section: 'DUNE SLALOM', x: -38, z: -115, halfWidth: 14 },
  { name: 'CP 3', section: 'DUNE SLALOM', x: 32, z: -158, halfWidth: 14 },
  { name: 'CP 4', section: 'THE CLIMB', x: 105, z: -136, halfWidth: 13 },
  { name: 'CP 5', section: 'THE CLIMB', x: 146, z: -72, halfWidth: 13 },
  { name: 'CP 6', section: 'THE CREST JUMP', x: 142, z: 18, halfWidth: 14 },
  { name: 'CP 7', section: 'OPEN SAND BASIN', x: 106, z: 108, halfWidth: 15 },
  { name: 'CP 8', section: 'OPEN SAND BASIN', x: 22, z: 154, halfWidth: 15 },
  { name: 'CP 9', section: 'MILD ELEVATION', x: -74, z: 136, halfWidth: 14 },
  { name: 'CP 10', section: 'FINAL DESCENT', x: -140, z: 66, halfWidth: 14 },
  { name: 'CP 11', section: 'FINAL STRAIGHT', x: -134, z: -26, halfWidth: 14 },
  { name: 'CP 12', section: 'FINAL APPROACH', x: -58, z: -4, halfWidth: 14 },
  { name: 'FINISH', section: 'FINISH ARCH', x: 0, z: -14, halfWidth: 14, isFinish: true },
];

export const RALLY_CHECKPOINTS: RallyCheckpoint[] = RAW_WAYPOINTS.map((wp, idx) => {
  const prev = RAW_WAYPOINTS[(idx - 1 + RAW_WAYPOINTS.length) % RAW_WAYPOINTS.length];
  const next = RAW_WAYPOINTS[(idx + 1) % RAW_WAYPOINTS.length];
  // Gate forward direction aligns with course tangent from prev -> next
  const dx = next.x - prev.x;
  const dz = next.z - prev.z;
  const len = Math.hypot(dx, dz) || 1;
  const dirX = dx / len;
  const dirZ = dz / len;
  // Yaw so local -Z points along (dirX, dirZ)
  const yaw = Math.atan2(-dirX, -dirZ);
  return {
    index: idx,
    name: wp.name,
    section: wp.section,
    x: wp.x,
    z: wp.z,
    y: getTerrainHeight(wp.x, wp.z),
    dirX,
    dirZ,
    yaw,
    halfWidth: wp.halfWidth,
    isFinish: wp.isFinish,
  };
});

// Exact 2D line-segment vs gate-plane crossing check with direction validation.
// Prevents triggering a gate from behind, beside, or by teleporting!
export function didCrossCheckpointGate(
  prevX: number,
  prevZ: number,
  currX: number,
  currZ: number,
  gate: RallyCheckpoint
): boolean {
  const moveDx = currX - prevX;
  const moveDz = currZ - prevZ;
  const moveLen = Math.hypot(moveDx, moveDz);
  if (moveLen < 0.01 || moveLen > 12) return false; // ignore stationary or reset teleports

  // Signed distance to gate plane along gate forward normal (dirX, dirZ)
  const prevSide = (prevX - gate.x) * gate.dirX + (prevZ - gate.z) * gate.dirZ;
  const currSide = (currX - gate.x) * gate.dirX + (currZ - gate.z) * gate.dirZ;

  // Must cross from behind (<= 0) to in front (> 0) in the forward direction of the course
  if (prevSide > 0 || currSide <= 0) return false;

  const denom = currSide - prevSide;
  if (Math.abs(denom) < 1e-5) return false;
  const t = -prevSide / denom;
  const hitX = prevX + moveDx * t;
  const hitZ = prevZ + moveDz * t;

  // Lateral offset along the gate bar (perpendicular to gate forward normal)
  const perpX = -gate.dirZ;
  const perpZ = gate.dirX;
  const lateral = Math.abs((hitX - gate.x) * perpX + (hitZ - gate.z) * perpZ);

  return lateral <= gate.halfWidth;
}

const BEST_TIME_KEY = 'desert_beast_rally_best_time_s';

export function loadBestRallyTime(): number | null {
  try {
    const raw = localStorage.getItem(BEST_TIME_KEY);
    if (!raw) return null;
    const val = parseFloat(raw);
    return Number.isFinite(val) && val > 0 ? val : null;
  } catch {
    return null;
  }
}

export function saveBestRallyTime(seconds: number): void {
  try {
    const prev = loadBestRallyTime();
    if (prev === null || seconds < prev) {
      localStorage.setItem(BEST_TIME_KEY, seconds.toFixed(2));
    }
  } catch {
    // ignore storage errors
  }
}
