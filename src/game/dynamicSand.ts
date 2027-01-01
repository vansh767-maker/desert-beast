import { TERRAIN_SIZE, getTerrainHeight, isDeepSandTrap } from './terrain';
import { queryRallyRoad } from './rallyRoad';

// Real-time volume-conserving deformable sand heightfield & granular avalanche simulator.
// Synchronized between DesertTerrain 3D mesh vertices and VehicleController physics queries.

export const SAND_GRID_RES = 240; // 240x240 grid across 720m -> 3.0m per cell
export const SAND_CELL_SIZE = TERRAIN_SIZE / SAND_GRID_RES;
const GRID_STRIDE = SAND_GRID_RES + 1;
const TOTAL_CELLS = GRID_STRIDE * GRID_STRIDE;

// Dry sand angle of repose ~33 degrees -> tan(33°) ≈ 0.65
const REPOSE_SLOPE = 0.65;
const MAX_DIG_DEPTH = -1.15;
const MAX_MOUND_HEIGHT = 1.65;

export interface AvalancheParticleEvent {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

class DynamicSandSystem {
  public readonly baseHeights = new Float32Array(TOTAL_CELLS);
  public readonly sandDelta = new Float32Array(TOTAL_CELLS);
  public readonly compaction = new Float32Array(TOTAL_CELLS); // 0 = loose, 1 = packed

  // Active avalanche cells (bounded Set for O(1) localized updates)
  private activeCells = new Set<number>();

  // Dirty bounding box for GPU mesh vertex & normal updates
  public dirtyMinC = GRID_STRIDE;
  public dirtyMaxC = -1;
  public dirtyMinR = GRID_STRIDE;
  public dirtyMaxR = -1;

  // Recent avalanche grain spawn events consumed by GranularSandParticles
  public readonly avalancheEvents: AvalancheParticleEvent[] = [];

  private initialized = false;

  public init() {
    if (this.initialized) return;
    for (let c = 0; c <= SAND_GRID_RES; c++) {
      const x = (c / SAND_GRID_RES - 0.5) * TERRAIN_SIZE;
      for (let r = 0; r <= SAND_GRID_RES; r++) {
        const z = (r / SAND_GRID_RES - 0.5) * TERRAIN_SIZE;
        const idx = c * GRID_STRIDE + r;
        const road = queryRallyRoad(x, z);
        const trap = isDeepSandTrap(x, z);
        // Slightly worn/compacted road bed follows existing dunes naturally (zero floating!)
        const roadSettle = road.mask * 0.12;
        this.baseHeights[idx] = getTerrainHeight(x, z) - roadSettle;
        // Deep sand traps start ultra-loose (0.01) so 4L + Diff Locks really matter
        this.compaction[idx] = trap > 0.15 ? 0.01 : road.compaction;
      }
    }
    this.initialized = true;
  }

  public reset() {
    this.sandDelta.fill(0);
    this.activeCells.clear();
    this.avalancheEvents.length = 0;
    this.dirtyMinC = 0;
    this.dirtyMaxC = SAND_GRID_RES;
    this.dirtyMinR = 0;
    this.dirtyMaxR = SAND_GRID_RES;
  }

  private markDirty(c: number, r: number) {
    if (c < this.dirtyMinC) this.dirtyMinC = Math.max(0, c);
    if (c > this.dirtyMaxC) this.dirtyMaxC = Math.min(SAND_GRID_RES, c);
    if (r < this.dirtyMinR) this.dirtyMinR = Math.max(0, r);
    if (r > this.dirtyMaxR) this.dirtyMaxR = Math.min(SAND_GRID_RES, r);
  }

  public clearDirty() {
    this.dirtyMinC = GRID_STRIDE;
    this.dirtyMaxC = -1;
    this.dirtyMinR = GRID_STRIDE;
    this.dirtyMaxR = -1;
  }

  public worldToGrid(x: number, z: number): [number, number] {
    const fc = ((x / TERRAIN_SIZE) + 0.5) * SAND_GRID_RES;
    const fr = ((z / TERRAIN_SIZE) + 0.5) * SAND_GRID_RES;
    return [
      Math.max(1, Math.min(SAND_GRID_RES - 1, Math.round(fc))),
      Math.max(1, Math.min(SAND_GRID_RES - 1, Math.round(fr))),
    ];
  }

  // Bilinearly interpolated live sand height (base terrain + dynamic deformation)
  public getLiveHeight(x: number, z: number): number {
    if (!this.initialized) this.init();
    const fc = ((x / TERRAIN_SIZE) + 0.5) * SAND_GRID_RES;
    const fr = ((z / TERRAIN_SIZE) + 0.5) * SAND_GRID_RES;
    const c0 = Math.max(0, Math.min(SAND_GRID_RES - 1, Math.floor(fc)));
    const r0 = Math.max(0, Math.min(SAND_GRID_RES - 1, Math.floor(fr)));
    const tx = Math.max(0, Math.min(1, fc - c0));
    const tz = Math.max(0, Math.min(1, fr - r0));

    const i00 = c0 * GRID_STRIDE + r0;
    const i10 = (c0 + 1) * GRID_STRIDE + r0;
    const i01 = c0 * GRID_STRIDE + (r0 + 1);
    const i11 = (c0 + 1) * GRID_STRIDE + (r0 + 1);

    const h00 = this.baseHeights[i00] + this.sandDelta[i00];
    const h10 = this.baseHeights[i10] + this.sandDelta[i10];
    const h01 = this.baseHeights[i01] + this.sandDelta[i01];
    const h11 = this.baseHeights[i11] + this.sandDelta[i11];

    const hx0 = h00 + (h10 - h00) * tx;
    const hx1 = h01 + (h11 - h01) * tx;
    return hx0 + (hx1 - hx0) * tz;
  }

  public getCompactionAt(x: number, z: number): number {
    if (!this.initialized) this.init();
    const [c, r] = this.worldToGrid(x, z);
    return this.compaction[c * GRID_STRIDE + r];
  }

  public getDeltaAt(x: number, z: number): number {
    if (!this.initialized) this.init();
    const [c, r] = this.worldToGrid(x, z);
    return this.sandDelta[c * GRID_STRIDE + r];
  }

  // Adds/removes sand with clamping and triggers avalanche instability checks on neighbors
  private addDelta(c: number, r: number, amount: number) {
    if (c <= 0 || c >= SAND_GRID_RES || r <= 0 || r >= SAND_GRID_RES) return;
    const idx = c * GRID_STRIDE + r;
    const next = Math.max(MAX_DIG_DEPTH, Math.min(MAX_MOUND_HEIGHT, this.sandDelta[idx] + amount));
    if (Math.abs(next - this.sandDelta[idx]) < 0.0002) return;
    this.sandDelta[idx] = next;
    this.markDirty(c, r);

    // Wake cell and immediate neighbors for slope stability / avalanche check
    this.activeCells.add(idx);
    this.activeCells.add((c - 1) * GRID_STRIDE + r);
    this.activeCells.add((c + 1) * GRID_STRIDE + r);
    this.activeCells.add(c * GRID_STRIDE + (r - 1));
    this.activeCells.add(c * GRID_STRIDE + (r + 1));
  }

  // Volume-conserving wheel interaction: digs under tire & piles displaced sand to sides/rear
  public applyWheelInteraction(
    wx: number,
    wz: number,
    dirX: number,
    dirZ: number,
    rightX: number,
    rightZ: number,
    load: number,
    wheelSlip: number,
    isBraking: boolean,
    dt: number
  ): number {
    if (!this.initialized) this.init();
    const [c, r] = this.worldToGrid(wx, wz);
    const idx = c * GRID_STRIDE + r;
    const comp = this.compaction[idx];

    // Loose sand deforms much more than compacted trail sand
    const looseness = 1.0 - comp * 0.62;
    const digRate = (0.14 + wheelSlip * 0.55 + (isBraking ? 0.25 : 0)) * (0.5 + load * 0.8) * looseness;
    const dug = Math.min(0.16, digRate * dt);

    if (dug > 0.0004) {
      // Compress/dig at tire contact
      this.addDelta(c, r, -dug);
      // Compact sand slightly under tire weight
      this.compaction[idx] = Math.min(0.88, comp + dt * 0.22);

      // Conserve volume: push sand backward (acceleration/spin), forward (braking), & sideways (berms)
      const pushDir = isBraking ? 1 : -1;
      const [bc, br] = this.worldToGrid(wx + dirX * pushDir * SAND_CELL_SIZE, wz + dirZ * pushDir * SAND_CELL_SIZE);
      const [lc, lr] = this.worldToGrid(wx - rightX * SAND_CELL_SIZE, wz - rightZ * SAND_CELL_SIZE);
      const [rc, rr] = this.worldToGrid(wx + rightX * SAND_CELL_SIZE, wz + rightZ * SAND_CELL_SIZE);

      const backShare = dug * (0.42 + wheelSlip * 0.16);
      const sideShare = (dug - backShare) * 0.5;
      this.addDelta(bc, br, backShare);
      this.addDelta(lc, lr, sideShare);
      this.addDelta(rc, rr, sideShare);
    }

    return Math.max(0, -this.sandDelta[idx]);
  }

  // Front bumper plowing into a dune bank: compresses sand and builds a rising mound ahead
  public applyBumperPlow(
    bx: number,
    bz: number,
    fwdX: number,
    fwdZ: number,
    rightX: number,
    rightZ: number,
    bumperBottomY: number,
    speedMs: number,
    dt: number
  ): number {
    if (!this.initialized) this.init();
    const sandY = this.getLiveHeight(bx, bz);
    const penetration = sandY - bumperBottomY;
    if (penetration <= 0.02 || speedMs < 0.3) return 0;

    const [c, r] = this.worldToGrid(bx, bz);
    const pushAmt = Math.min(0.22, penetration * 0.65 * Math.min(2.5, speedMs * 0.25) * dt);

    // Scoop from contact cell and pile ahead + to both sides of the bumper
    this.addDelta(c, r, -pushAmt * 0.65);

    const [fc, fr] = this.worldToGrid(bx + fwdX * SAND_CELL_SIZE, bz + fwdZ * SAND_CELL_SIZE);
    const [lc, lr] = this.worldToGrid(bx + fwdX * SAND_CELL_SIZE * 0.6 - rightX * SAND_CELL_SIZE, bz + fwdZ * SAND_CELL_SIZE * 0.6 - rightZ * SAND_CELL_SIZE);
    const [rc, rr] = this.worldToGrid(bx + fwdX * SAND_CELL_SIZE * 0.6 + rightX * SAND_CELL_SIZE, bz + fwdZ * SAND_CELL_SIZE * 0.6 + rightZ * SAND_CELL_SIZE);

    this.addDelta(fc, fr, pushAmt * 0.45);
    this.addDelta(lc, lr, pushAmt * 0.25);
    this.addDelta(rc, rr, pushAmt * 0.25);

    return penetration;
  }

  // Granular slope-collapse & sand avalanche simulation step (angle of repose ~33°)
  public stepAvalanches(maxSteps = 180) {
    if (!this.initialized || this.activeCells.size === 0) return;

    const maxDiff = REPOSE_SLOPE * SAND_CELL_SIZE;
    const neighbors = [-GRID_STRIDE, GRID_STRIDE, -1, 1];
    let processed = 0;

    const iter = this.activeCells.values();
    const toProcess: number[] = [];
    while (processed < maxSteps) {
      const next = iter.next();
      if (next.done) break;
      toProcess.push(next.value);
      processed++;
    }

    for (const idx of toProcess) {
      this.activeCells.delete(idx);
      const c = Math.floor(idx / GRID_STRIDE);
      const r = idx % GRID_STRIDE;
      if (c <= 1 || c >= SAND_GRID_RES - 1 || r <= 1 || r >= SAND_GRID_RES - 1) continue;

      const hCenter = this.baseHeights[idx] + this.sandDelta[idx];
      let steepestIdx = -1;
      let steepestDiff = maxDiff;

      for (const off of neighbors) {
        const nIdx = idx + off;
        const hN = this.baseHeights[nIdx] + this.sandDelta[nIdx];
        const diff = hCenter - hN;
        if (diff > steepestDiff) {
          steepestDiff = diff;
          steepestIdx = nIdx;
        }
      }

      if (steepestIdx !== -1) {
        // Excess sand above angle of repose slides downhill!
        const excess = steepestDiff - maxDiff;
        const transfer = Math.min(0.28, excess * 0.38);

        if (transfer > 0.002) {
          const nc = Math.floor(steepestIdx / GRID_STRIDE);
          const nr = steepestIdx % GRID_STRIDE;

          this.sandDelta[idx] = Math.max(MAX_DIG_DEPTH, this.sandDelta[idx] - transfer);
          this.sandDelta[steepestIdx] = Math.min(
            MAX_MOUND_HEIGHT,
            this.sandDelta[steepestIdx] + transfer
          );
          // Disturbed avalanche sand becomes loose
          this.compaction[steepestIdx] = Math.max(0.05, this.compaction[steepestIdx] - 0.15);

          this.markDirty(c, r);
          this.markDirty(nc, nr);

          // Cascade downhill
          this.activeCells.add(idx);
          this.activeCells.add(steepestIdx);
          for (const off of neighbors) {
            this.activeCells.add(steepestIdx + off);
          }

          // Emit visible sliding granular sand event
          if (this.avalancheEvents.length < 32 && transfer > 0.012) {
            const wx = (c / SAND_GRID_RES - 0.5) * TERRAIN_SIZE;
            const wz = (r / SAND_GRID_RES - 0.5) * TERRAIN_SIZE;
            const dx = (nc - c) * 1.4;
            const dz = (nr - r) * 1.4;
            this.avalancheEvents.push({
              x: wx + (Math.random() - 0.5) * 1.6,
              y: hCenter + 0.08,
              z: wz + (Math.random() - 0.5) * 1.6,
              vx: dx + (Math.random() - 0.5) * 0.8,
              vy: 0.4 + Math.random() * 0.8,
              vz: dz + (Math.random() - 0.5) * 0.8,
            });
          }
        }
      }
    }
  }
}

export const dynamicSand = new DynamicSandSystem();
