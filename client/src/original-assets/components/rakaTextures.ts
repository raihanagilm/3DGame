import * as THREE from 'three';

let cachedSleeveTex: THREE.CanvasTexture | null = null;

/**
 * Generates a procedural terracotta sleeve texture with a subtle
 * cream geometric batik-inspired zigzag band.
 */
export function getBatikSleeveTexture(): THREE.CanvasTexture {
  if (cachedSleeveTex) {
    return cachedSleeveTex;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Base terracotta fabric
    ctx.fillStyle = '#C8643C';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle fabric weave noise
    ctx.fillStyle = 'rgba(255, 240, 225, 0.04)';
    for (let y = 0; y < 512; y += 8) {
      ctx.fillRect(0, y, 512, 2);
    }

    // Cream geometric batik band across mid-sleeve
    const bandY = 170;
    const bandH = 110;
    ctx.fillStyle = '#D97B54';
    ctx.fillRect(0, bandY, 512, bandH);

    // Top & bottom cream border stripes
    ctx.fillStyle = '#F5EFE6';
    ctx.fillRect(0, bandY, 512, 10);
    ctx.fillRect(0, bandY + bandH - 10, 512, 10);

    // Geometric triangle/zigzag motif
    ctx.strokeStyle = '#F5EFE6';
    ctx.lineWidth = 8;
    ctx.beginPath();
    const step = 64;
    for (let x = 0; x <= 512; x += step) {
      ctx.moveTo(x, bandY + bandH - 16);
      ctx.lineTo(x + step / 2, bandY + 18);
      ctx.lineTo(x + step, bandY + bandH - 16);
    }
    ctx.stroke();

    // Inner diamond dots
    ctx.fillStyle = '#F5EFE6';
    for (let x = step / 2; x < 512; x += step) {
      ctx.beginPath();
      ctx.arc(x, bandY + bandH / 2 + 10, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedSleeveTex = tex;
  return tex;
}
