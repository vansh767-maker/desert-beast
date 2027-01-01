import * as THREE from 'three';

// Real-time GPU-friendly sand deformation & tire rut texture system.
// Stamps persistent compressed tire tracks + displaced sand berms underneath all 4 wheels
// as the vehicle drives across the desert dunes.

export const DEFORM_WORLD_SIZE = 720; // matches TERRAIN_SIZE
const TEX_SIZE = 1024;

export class SandDeformationManager {
  public readonly trackCanvas: HTMLCanvasElement;
  public readonly trackCtx: CanvasRenderingContext2D;
  public readonly trackTexture: THREE.CanvasTexture;

  public readonly bumpCanvas: HTMLCanvasElement;
  public readonly bumpCtx: CanvasRenderingContext2D;
  public readonly bumpTexture: THREE.CanvasTexture;

  private lastPoints: ({ x: number; z: number } | null)[] = [null, null, null, null];
  private dirty = false;

  constructor() {
    this.trackCanvas = document.createElement('canvas');
    this.trackCanvas.width = TEX_SIZE;
    this.trackCanvas.height = TEX_SIZE;
    this.trackCtx = this.trackCanvas.getContext('2d')!;

    this.bumpCanvas = document.createElement('canvas');
    this.bumpCanvas.width = TEX_SIZE;
    this.bumpCanvas.height = TEX_SIZE;
    this.bumpCtx = this.bumpCanvas.getContext('2d')!;

    this.reset();

    this.trackTexture = new THREE.CanvasTexture(this.trackCanvas);
    this.trackTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.trackTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.trackTexture.colorSpace = THREE.SRGBColorSpace;
    this.trackTexture.anisotropy = 4;

    this.bumpTexture = new THREE.CanvasTexture(this.bumpCanvas);
    this.bumpTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.bumpTexture.wrapT = THREE.ClampToEdgeWrapping;
  }

  public reset() {
    // Transparent albedo overlay (only darkened tracks draw over sand)
    this.trackCtx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
    // Neutral mid-grey height for bump deformation (darker = pressed rut, brighter = raised berm)
    this.bumpCtx.fillStyle = '#808080';
    this.bumpCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    this.lastPoints = [null, null, null, null];
    this.dirty = true;
  }

  private worldToTex(wx: number, wz: number): [number, number] {
    const u = (wx + DEFORM_WORLD_SIZE * 0.5) / DEFORM_WORLD_SIZE;
    const v = (wz + DEFORM_WORLD_SIZE * 0.5) / DEFORM_WORLD_SIZE;
    return [u * TEX_SIZE, v * TEX_SIZE];
  }

  public stampWheel(
    wheelIndex: number,
    wx: number,
    wz: number,
    grounded: boolean,
    compression: number,
    slip: number
  ) {
    if (!grounded) {
      this.lastPoints[wheelIndex] = null;
      return;
    }

    const prev = this.lastPoints[wheelIndex];
    this.lastPoints[wheelIndex] = { x: wx, z: wz };
    if (!prev) return;

    const dx = wx - prev.x;
    const dz = wz - prev.z;
    const dist = Math.hypot(dx, dz);
    // Ignore tiny jitter or teleports (reset)
    if (dist < 0.08 || dist > 6.5) return;

    const [x0, y0] = this.worldToTex(prev.x, prev.z);
    const [x1, y1] = this.worldToTex(wx, wz);

    // Deeper ruts under heavy compression or wheelspin/drifting
    const depth = Math.min(1, 0.25 + compression * 0.58 + slip * 0.45);
    const rutWidth = 1.65 + slip * 0.85;

    // 1. Displaced outer sand berms (slightly lighter sunlit ridge in bump map)
    this.bumpCtx.save();
    this.bumpCtx.lineCap = 'round';
    this.bumpCtx.strokeStyle = `rgba(218, 218, 218, ${0.22 * depth})`;
    this.bumpCtx.lineWidth = rutWidth + 1.8;
    this.bumpCtx.beginPath();
    this.bumpCtx.moveTo(x0, y0);
    this.bumpCtx.lineTo(x1, y1);
    this.bumpCtx.stroke();

    // 2. Pressed central tire rut (dark indented groove in bump map)
    this.bumpCtx.strokeStyle = `rgba(22, 22, 22, ${0.52 * depth})`;
    this.bumpCtx.lineWidth = rutWidth;
    this.bumpCtx.beginPath();
    this.bumpCtx.moveTo(x0, y0);
    this.bumpCtx.lineTo(x1, y1);
    this.bumpCtx.stroke();
    this.bumpCtx.restore();

    // 3. Visual compressed damp/shadowed sand track overlay
    this.trackCtx.save();
    this.trackCtx.lineCap = 'round';
    // Soft outer disturbed sand halo
    this.trackCtx.strokeStyle = `rgba(176, 128, 72, ${0.18 * depth})`;
    this.trackCtx.lineWidth = rutWidth + 1.6;
    this.trackCtx.beginPath();
    this.trackCtx.moveTo(x0, y0);
    this.trackCtx.lineTo(x1, y1);
    this.trackCtx.stroke();

    // Crisp darker tire groove
    this.trackCtx.strokeStyle = `rgba(82, 54, 28, ${0.34 * depth})`;
    this.trackCtx.lineWidth = rutWidth * 0.82;
    this.trackCtx.beginPath();
    this.trackCtx.moveTo(x0, y0);
    this.trackCtx.lineTo(x1, y1);
    this.trackCtx.stroke();
    this.trackCtx.restore();

    this.dirty = true;
  }

  public flush() {
    if (!this.dirty) return;
    this.trackTexture.needsUpdate = true;
    this.bumpTexture.needsUpdate = true;
    this.dirty = false;
  }
}

export const sandDeformation = new SandDeformationManager();
