import * as THREE from 'three';

const hairTexCache = new Map<string, THREE.CanvasTexture>();

export function getHairSheenTexture(baseHex: string, highlightHex: string): THREE.CanvasTexture {
  const key = `${baseHex}:${highlightHex}`;
  const existing = hairTexCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle vertical strand striations
    for (let x = 0; x < 512; x += 6) {
      const alpha = (Math.sin(x * 0.17) * 0.5 + 0.5) * 0.09;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.fillRect(x, 0, 3, 512);
    }

    // Soft anime halo highlight band
    const grad = ctx.createLinearGradient(0, 120, 0, 260);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, highlightHex);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 120, 512, 140);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  hairTexCache.set(key, tex);
  return tex;
}

export function createChibiHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.37, 48, 36);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * 1.07;
    let y = pos.getY(i) * 0.96;
    let z = pos.getZ(i) * 0.98;

    // Gentle chibi cheek fullness & soft chin taper
    if (y < -0.02 && y > -0.22 && z > 0.04) {
      const cheekFactor = Math.sin(((y + 0.22) / 0.2) * Math.PI) * 0.028;
      x *= 1 + cheekFactor;
      z += cheekFactor * 0.25;
    }
    if (y < -0.2) {
      const chinT = Math.min(1, (-0.2 - y) / 0.16);
      x *= 1 - chinT * 0.06;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Single continuous watertight hair cap wrapping the upper/side/back scalp
 * with a carved hairline (high forehead, ear cutouts, low nape).
 */
export function createHairHelmetGeometry(): THREE.BufferGeometry {
  const uSegs = 56;
  const vSegs = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = hairline, 1 = crown apex
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const phi = (u - 0.5) * Math.PI * 2; // 0 = front (+Z), +-PI = back (-Z)
      const absPhi = Math.abs(phi);

      // Smooth hairline polar angle (from +Y down):
      // Front ~66deg, sides ~92deg (above ears), back ~124deg (nape)
      const frontWeight = Math.exp(-Math.pow(absPhi / 1.05, 2));
      const earCutout = Math.exp(-Math.pow((absPhi - 1.55) / 0.38, 2));
      const baseEdge = 1.15 + (absPhi / Math.PI) * 1.02 - frontWeight * 0.06 - earCutout * 0.16;

      const theta = baseEdge * (1 - v); // 0 at apex (+Y)
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Taper rim smoothly into scalp at v=0 so there's zero floating gap
      const rimHug = THREE.MathUtils.smoothstep(v, 0, 0.18);
      const radius = 0.376 + rimHug * 0.024;

      const x = Math.sin(phi) * sinT * radius * 1.09;
      const y = cosT * radius * 0.99 + 0.025;
      const z = Math.cos(phi) * sinT * radius * 1.02 - 0.015;

      positions.push(x, y, z);
      uvs.push(u * 2, v);
    }
  }

  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sweeps a smooth almond-shaped anime hair strand along a 3D curve,
 * tapering cleanly to a sharp tip with zero blobby overlaps.
 */
export function createTaperedStrandGeometry(
  points: Array<[number, number, number]>,
  maxWidth: number,
  maxThickness: number
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const lengthSegs = 16;
  const ringSegs = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const headCenter = new THREE.Vector3(0, 0.04, 0);

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const center = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();

    const radialOut = center.clone().sub(headCenter).normalize();
    const binormal = new THREE.Vector3().crossVectors(tangent, radialOut).normalize();
    const normal = new THREE.Vector3().crossVectors(binormal, tangent).normalize();

    // Smooth swell then sharp anime tip taper
    const profile = t < 0.25 ? 0.55 + (t / 0.25) * 0.45 : Math.pow(1 - (t - 0.25) / 0.75, 0.85);
    const w = maxWidth * profile;
    const th = maxThickness * profile;

    for (let j = 0; j <= ringSegs; j++) {
      const angle = (j / ringSegs) * Math.PI * 2;
      const cx = Math.cos(angle) * w;
      const cy = Math.sin(angle) * th;
      const vertex = center
        .clone()
        .addScaledVector(binormal, cx)
        .addScaledVector(normal, cy);

      positions.push(vertex.x, vertex.y, vertex.z);
      uvs.push(j / ringSegs, t);
    }
  }

  const stride = ringSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < ringSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, d, a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
