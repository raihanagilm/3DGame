import * as THREE from 'three';

const cache = new Map<string, THREE.CanvasTexture>();

function makeTex(
  key: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
): THREE.CanvasTexture {
  const existing = cache.get(key);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getCowHolsteinTexture(): THREE.CanvasTexture {
  return makeTex('cow-holstein', 512, (ctx, s) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#1e293b';
    const spots = [
      [110, 120, 75, 55, 0.3],
      [340, 160, 90, 65, -0.4],
      [220, 340, 85, 60, 0.5],
      [430, 390, 70, 50, -0.2],
      [70, 410, 60, 45, 0.2],
    ];
    for (const [x = 0, y = 0, rx = 0, ry = 0, rot = 0] of spots) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function getFurTexture(baseHex: string, patchHex: string): THREE.CanvasTexture {
  return makeTex(`fur-${baseHex}-${patchHex}`, 256, (ctx, s) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = patchHex;
    for (let i = 0; i < 60; i++) {
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.ellipse((i * 53) % s, (i * 97) % s, 14, 6, (i % 5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}
