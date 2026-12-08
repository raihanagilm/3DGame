import * as THREE from 'three';

const texCache = new Map<string, THREE.CanvasTexture>();

export function getShopSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  stripes: string[],
  textHex: string
): THREE.CanvasTexture {
  const key = `sign:${title}:${subtitle}:${bgHex}:${stripes.join(',')}:${textHex}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 160);

    const stripeH = 14;
    const segW = 512 / Math.max(1, stripes.length);
    stripes.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(i * segW, 0, segW + 1, stripeH);
      ctx.fillRect(i * segW, 160 - stripeH, segW + 1, stripeH);
    });

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 506, 154);

    ctx.fillStyle = textHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 46px "Segoe UI", Arial, sans-serif';
    ctx.fillText(title, 256, 68);

    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.globalAlpha = 0.9;
    ctx.fillText(subtitle, 256, 118);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

export type WindowVariant = 'minimarket' | 'laundry' | 'warteg' | 'pharmacy' | 'general';

export function getShopWindowTexture(variant: WindowVariant): THREE.CanvasTexture {
  const key = `win:${variant}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = variant === 'pharmacy' ? '#ECFDF5' : '#FEF9C3';
    ctx.fillRect(0, 0, 256, 256);

    if (variant === 'laundry') {
      for (const x of [36, 132]) {
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(x, 120, 88, 120);
        ctx.fillStyle = '#0EA5E9';
        ctx.beginPath();
        ctx.arc(x + 44, 180, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#BAE6FD';
        ctx.beginPath();
        ctx.arc(x + 44, 180, 18, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (variant === 'warteg') {
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(16, 150, 224, 96);
      ['#EF4444', '#F59E0B', '#22C55E', '#D97706'].forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(26 + i * 52, 165, 42, 34);
      });
    } else {
      const colors = ['#EF4444', '#3B82F6', '#FACC15', '#22C55E', '#F97316'];
      for (let row = 0; row < 4; row++) {
        const y = 36 + row * 52;
        ctx.fillStyle = '#94A3B8';
        ctx.fillRect(14, y + 32, 228, 6);
        for (let col = 0; col < 6; col++) {
          ctx.fillStyle = colors[(row + col) % colors.length] ?? '#94A3B8';
          ctx.fillRect(22 + col * 36, y + 4, 24, 28);
        }
      }
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(120, 0);
    ctx.lineTo(40, 256);
    ctx.lineTo(0, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

export function getRoadTexture(): THREE.CanvasTexture {
  const key = 'road:asphalt';
  const cached = texCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    for (let i = 0; i < 600; i++) {
      ctx.fillRect((i * 73) % 512, (i * 41) % 256, 3, 3);
    }

    ctx.fillStyle = '#F8FAFC';
    for (let x = 24; x < 512; x += 128) {
      ctx.fillRect(x, 120, 72, 16);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

export function getStripedAwningTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const key = `awning:${colorA}:${colorB}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const stripeW = 32;
    for (let x = 0; x < 256; x += stripeW) {
      ctx.fillStyle = (x / stripeW) % 2 === 0 ? colorA : colorB;
      ctx.fillRect(x, 0, stripeW, 128);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

export function getBrickTexture(): THREE.CanvasTexture {
  const key = 'wall:brick';
  const cached = texCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#9A3412';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 3;
    for (let row = 0; row < 16; row++) {
      const y = row * 16;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
      const offset = (row % 2) * 16;
      for (let x = offset; x < 256; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 16);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

export function getRollingDoorTexture(): THREE.CanvasTexture {
  const key = 'door:rolling';
  const cached = texCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      ctx.fillStyle = '#64748B';
      ctx.fillRect(0, y, 128, 3);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(0, y + 3, 128, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

export function getVerticalBannerTexture(
  lines: string[],
  bgHex: string,
  textHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const key = `vban:${lines.join('|')}:${bgHex}:${textHex}:${accentHex}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 128, 22);
    ctx.fillRect(0, 234, 128, 22);
    ctx.fillStyle = textHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    lines.forEach((line, idx) => {
      ctx.fillText(line, 64, 72 + idx * 46);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}
