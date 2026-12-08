import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeTex(
  key: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
): THREE.CanvasTexture {
  const existing = textureCache.get(key);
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
  textureCache.set(key, tex);
  return tex;
}

export function getStoneMagmaTexture(): THREE.CanvasTexture {
  return makeTex('stone-magma', 512, (ctx, s) => {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, s, s);

    // Speckles batu granit & lumut
    for (let i = 0; i < 420; i++) {
      const x = ((i * 73) % s);
      const y = ((i * 137) % s);
      const r = 4 + (i % 9);
      ctx.fillStyle = i % 7 === 0 ? '#3f6212' : i % 2 === 0 ? '#1e293b' : '#475569';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Retakan magma menyala
    ctx.lineCap = 'round';
    const cracks = [
      [40, 80, 140, 170, 260, 150, 390, 260],
      [140, 170, 110, 310, 210, 420, 190, 500],
      [260, 150, 340, 60, 460, 110, 500, 40],
      [300, 340, 410, 390, 490, 470, 512, 480],
    ];
    for (const c of cracks) {
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(c[0] ?? 0, c[1] ?? 0);
      for (let j = 2; j < c.length; j += 2) ctx.lineTo(c[j] ?? 0, c[j + 1] ?? 0);
      ctx.stroke();

      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
  });
}

export function getMonsterSkinTexture(baseHex: string, spotHex: string): THREE.CanvasTexture {
  return makeTex(`skin-${baseHex}-${spotHex}`, 512, (ctx, s) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, s, s);

    for (let i = 0; i < 160; i++) {
      const x = (i * 97) % s;
      const y = (i * 151) % s;
      const r = 6 + (i % 16);
      ctx.fillStyle = spotHex;
      ctx.globalAlpha = 0.25 + (i % 4) * 0.08;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}

export function getCyclopsEyeTexture(): THREE.CanvasTexture {
  return makeTex('cyclops-eye', 512, (ctx, s) => {
    // Sklera kuning pucat
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(0, 0, s, s);

    const cx = s * 0.5;
    const cy = s * 0.5;

    // Pembuluh darah merah tipis
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * 95, cy + Math.sin(ang) * 95);
      ctx.lineTo(cx + Math.cos(ang + 0.15) * 210, cy + Math.sin(ang + 0.15) * 210);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Iris merah menyala dengan serat radial
    const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 88);
    grad.addColorStop(0, '#facc15');
    grad.addColorStop(0.45, '#dc2626');
    grad.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 88, 0, Math.PI * 2);
    ctx.fill();

    // Pupil vertikal tajam
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 16, 68, 0, 0, Math.PI * 2);
    ctx.fill();

    // Kilau putih
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + 28, cy - 32, 16, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function getLavaCrackleTexture(): THREE.CanvasTexture {
  return makeTex('lava-crackle', 512, (ctx, s) => {
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 0, s, s);

    // Pijar oranye-kuning + kerak obsidian
    for (let i = 0; i < 90; i++) {
      const x = (i * 89) % s;
      const y = (i * 173) % s;
      ctx.fillStyle = i % 3 === 0 ? '#facc15' : '#ea580c';
      ctx.beginPath();
      ctx.arc(x, y, 14 + (i % 18), 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 65; i++) {
      const x = (i * 113 + 20) % s;
      const y = (i * 197 + 15) % s;
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.arc(x, y, 16 + (i % 14), 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function getBatWingTexture(): THREE.CanvasTexture {
  return makeTex('bat-wing', 256, (ctx, s) => {
    ctx.fillStyle = '#881337';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#4c0519';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(s, (i / 7) * s);
      ctx.stroke();
    }
  });
}
