import * as THREE from 'three';

const natureCache = new Map<string, THREE.CanvasTexture>();

export function getGrassTexture(): THREE.CanvasTexture {
  const key = 'nature:grass';
  const cached = natureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#6EE7B7';
    ctx.fillRect(0, 0, 512, 512);

    // Soft organic dappled grass patches (no repeating diagonal stripes)
    const tones = ['#34D399', '#86EFAC', '#4ADE80', '#A7F3D0'];
    let seed = 42;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = tones[i % tones.length] ?? '#34D399';
      ctx.globalAlpha = 0.22 + nextRand() * 0.2;
      const x = nextRand() * 512;
      const y = nextRand() * 512;
      const r = 10 + nextRand() * 24;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tiny clover & grass blade specks
    ctx.globalAlpha = 0.4;
    for (let i = 0; i < 320; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#10B981' : '#34D399';
      const x = nextRand() * 512;
      const y = nextRand() * 512;
      ctx.fillRect(x, y, 2, 6);
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  natureCache.set(key, tex);
  return tex;
}

export function getStonePathTexture(): THREE.CanvasTexture {
  const key = 'nature:conblock';
  const cached = natureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(0, 0, 512, 256);

    const shades = ['#F8FAFC', '#E2E8F0', '#F1F5F9', '#D6DCE5'];
    const w = 64;
    const h = 32;
    for (let row = 0; row < 8; row++) {
      const offset = (row % 2) * (w / 2);
      for (let col = -1; col < 9; col++) {
        ctx.fillStyle = shades[(row * 3 + col + 4) % shades.length] ?? '#CBD5E1';
        ctx.fillRect(col * w + offset + 2, row * h + 2, w - 4, h - 4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  natureCache.set(key, tex);
  return tex;
}

export function getWoodPlankTexture(): THREE.CanvasTexture {
  const key = 'nature:wood';
  const cached = natureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#B45309';
    ctx.fillRect(0, 0, 256, 128);
    for (let y = 0; y < 128; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? 'rgba(120, 53, 15, 0.35)' : 'rgba(245, 158, 11, 0.18)';
      ctx.fillRect(0, y, 256, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  natureCache.set(key, tex);
  return tex;
}

export function getBarkTexture(): THREE.CanvasTexture {
  const key = 'nature:bark';
  const cached = natureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#78350F';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 10) {
      ctx.fillStyle = x % 20 === 0 ? 'rgba(69, 26, 3, 0.45)' : 'rgba(146, 64, 14, 0.3)';
      ctx.fillRect(x, 0, 5, 256);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  natureCache.set(key, tex);
  return tex;
}
