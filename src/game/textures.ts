import * as THREE from 'three';

// Procedural PBR texture suite (albedo, normal, bump, roughness, metallic detail)
// generated cleanly in memory for instant loading and zero missing URLs.

export interface SandTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface TireTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface MetalTextureSet {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createSandTextures(): SandTextureSet {
  const size = 512;
  const [diffCanvas, dCtx] = makeCanvas(size);
  const dImg = dCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const warp =
        Math.sin(u * Math.PI * 4 + v * Math.PI * 2) * 0.42 +
        Math.cos(u * Math.PI * 6 - v * Math.PI * 4) * 0.24 +
        Math.sin(u * Math.PI * 10 + v * Math.PI * 6) * 0.08;
      // Asymmetric wind-blown sand ripples
      const phase1 = ((v * 24 + warp * 0.85) % 1 + 1) % 1;
      const ripple1 = phase1 < 0.72 ? phase1 / 0.72 : (1 - phase1) / 0.28;
      const ripple2 = Math.sin((v * 56 + u * 6 - warp * 0.45) * Math.PI * 2) * 0.5 + 0.5;
      const grain = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;

      const h = ripple1 * 0.64 + ripple2 * 0.18 + grain * 0.18;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const shade = 214 + Math.floor((h - 0.5) * 44);
      const glint = grain > 0.965 ? 18 : 0; // subtle quartz mineral sparkle
      dImg.data[idx] = Math.min(255, shade + glint);
      dImg.data[idx + 1] = Math.min(255, Math.floor(shade * 0.93) + glint);
      dImg.data[idx + 2] = Math.min(255, Math.floor(shade * 0.82) + glint);
      dImg.data[idx + 3] = 255;
    }
  }
  dCtx.putImageData(dImg, 0, 0);

  const [normCanvas, nCtx] = makeCanvas(size);
  const nImg = nCtx.createImageData(size, size);
  const strength = 3.4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = heights[y * size + ((x - 1 + size) % size)];
      const hR = heights[y * size + ((x + 1) % size)];
      const hD = heights[((y - 1 + size) % size) * size + x];
      const hU = heights[((y + 1) % size) * size + x];

      const nx = (hL - hR) * strength;
      const ny = (hD - hU) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.floor((nx * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.floor((ny * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.floor((nz * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const [roughCanvas, rCtx] = makeCanvas(size);
  const rImg = rCtx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const h = heights[i];
    const r = Math.min(255, Math.max(125, Math.floor(238 - h * 54)));
    const idx = i * 4;
    rImg.data[idx] = r;
    rImg.data[idx + 1] = r;
    rImg.data[idx + 2] = r;
    rImg.data[idx + 3] = 255;
  }
  rCtx.putImageData(rImg, 0, 0);

  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(78, 78);
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: setup(diffCanvas, true),
    normalMap: setup(normCanvas, false),
    roughnessMap: setup(roughCanvas, false),
  };
}

export function createTireTreadTextures(): TireTextureSet {
  const size = 512;
  const [diffCanvas, dCtx] = makeCanvas(size);
  const [bumpCanvas, bCtx] = makeCanvas(size);
  const [roughCanvas, rCtx] = makeCanvas(size);

  // Base dusty rubber grooves
  dCtx.fillStyle = '#3d3124';
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#ececec';
  rCtx.fillRect(0, 0, size, size);

  // High-relief mud-terrain chevron lugs
  const rows = 16;
  const rowH = size / rows;
  for (let i = 0; i < rows; i++) {
    const y = i * rowH;
    const off = i % 2 === 0 ? 0 : rowH * 0.42;

    const drawLug = (x: number, ly: number, w: number, h: number) => {
      dCtx.fillStyle = '#141312';
      dCtx.fillRect(x, ly, w, h);
      bCtx.fillStyle = '#f2f2f2';
      bCtx.fillRect(x + 2, ly + 2, w - 4, h - 4);
      rCtx.fillStyle = '#a8a8a8';
      rCtx.fillRect(x, ly, w, h);
    };

    // Aggressive shoulder blocks
    drawLug(10, y + 4, 98, rowH * 0.62);
    drawLug(404, y + 4, 98, rowH * 0.62);
    // Center staggered interlocking blocks
    drawLug(128, (y + off) % size, 110, rowH * 0.56);
    drawLug(274, (y + (rowH * 0.5 - off) + size) % size, 110, rowH * 0.56);
    // Siping cuts inside lugs
    bCtx.fillStyle = '#505050';
    bCtx.fillRect(26, y + rowH * 0.32, 66, 2);
    bCtx.fillRect(420, y + rowH * 0.32, 66, 2);
  }

  const wrap = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 3);
    t.anisotropy = 8;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    map: wrap(diffCanvas, true),
    bumpMap: wrap(bumpCanvas, false),
    roughnessMap: wrap(roughCanvas, false),
  };
}

export function createBrushedMetalTextures(): MetalTextureSet {
  const size = 256;
  const [nCanvas, nCtx] = makeCanvas(size);
  const [rCanvas, rCtx] = makeCanvas(size);

  nCtx.fillStyle = 'rgb(128,128,255)';
  nCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#606060';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const streak = 118 + Math.floor(Math.random() * 20);
    nCtx.fillStyle = `rgb(${streak},${streak},255)`;
    nCtx.fillRect(0, y, size, 1);

    const rv = 70 + Math.floor(Math.random() * 55);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, size, 1);
  }

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  return { normalMap, roughnessMap };
}

export function createCorrugatedRustTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  for (let x = 0; x < size; x++) {
    const wave = Math.sin((x / size) * Math.PI * 24) * 0.5 + 0.5;
    const rust = Math.random() > 0.72 ? 22 : 0;
    const r = Math.floor(92 + wave * 42 + rust);
    const g = Math.floor(62 + wave * 28 + rust * 0.45);
    const b = Math.floor(42 + wave * 20);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, 0, 1, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDustTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(235, 200, 152, 0.88)');
  grad.addColorStop(0.45, 'rgba(210, 168, 118, 0.45)');
  grad.addColorStop(1, 'rgba(190, 145, 96, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createShowroomFloorTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512);
  ctx.fillStyle = '#151517';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 20 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
