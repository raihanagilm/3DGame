import * as THREE from 'three';

let pondBedCache: THREE.CanvasTexture | null = null;

export function getPondBedTexture(): THREE.CanvasTexture {
  if (pondBedCache) return pondBedCache;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#D6C7A9';
    ctx.fillRect(0, 0, 512, 512);

    let seed = 101;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const pebbleColors = ['#94A3B8', '#CBD5E1', '#A8A29E', '#78716C', '#E7D8C0', '#64748B'];
    for (let i = 0; i < 260; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const rx = 6 + rand() * 14;
      const ry = 5 + rand() * 11;
      ctx.fillStyle = pebbleColors[i % pebbleColors.length] ?? '#D6C7A9';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  pondBedCache = tex;
  return tex;
}

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float wave1 = sin(pos.x * 3.8 + uTime * 2.2) * 0.014;
    float wave2 = cos(pos.y * 4.5 - uTime * 1.9) * 0.012;
    pos.z += wave1 + wave2;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uShallowColor;
  uniform vec3 uDeepColor;
  uniform vec3 uFoamColor;
  varying vec2 vUv;

  void main() {
    vec2 centered = vUv - vec2(0.5);
    float dist = length(centered);

    // Depth gradient from shallow turquoise edge to deep cerulean center
    float depth = clamp(1.0 - dist * 2.0, 0.0, 1.0);
    vec3 col = mix(uShallowColor, uDeepColor, smoothstep(0.0, 0.85, depth));

    // Animated caustic light-web pattern
    vec2 p = vUv * 12.0;
    float c1 = sin(p.x + uTime * 1.6 + sin(p.y * 1.3 - uTime));
    float c2 = cos(p.y * 1.2 - uTime * 1.4 + cos(p.x * 1.1 + uTime));
    float caustic = pow(clamp((c1 * c2) * 0.5 + 0.5, 0.0, 1.0), 4.0);
    col += vec3(0.45, 0.85, 1.0) * caustic * 0.35;

    // Expanding concentric ripples from bamboo spout splash point
    float splashDist = length(vUv - vec2(0.32, 0.62));
    float rippleWave = sin(splashDist * 48.0 - uTime * 5.2);
    float rippleMask = smoothstep(0.32, 0.0, splashDist) * smoothstep(0.55, 0.92, rippleWave);
    col = mix(col, uFoamColor, rippleMask * 0.72);

    // Shoreline white foam ring
    float edgeFoam = smoothstep(0.42, 0.485, dist) * (0.65 + 0.35 * sin(atan(centered.y, centered.x) * 14.0 + uTime * 2.5));
    col = mix(col, uFoamColor, clamp(edgeFoam, 0.0, 0.85));

    // Specular sun sparkles
    float sparkle = pow(clamp(sin(p.x * 2.2 + uTime * 3.0) * cos(p.y * 2.4 - uTime * 2.6), 0.0, 1.0), 10.0);
    col += vec3(1.0) * sparkle * 0.65;

    // Translucent alpha so fish & river stones below stay clearly visible
    float alpha = mix(0.42, 0.66, smoothstep(0.0, 0.9, depth)) + edgeFoam * 0.25 + rippleMask * 0.2;
    gl_FragColor = vec4(col, clamp(alpha, 0.4, 0.92));
  }
`;

export function createStylizedWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color('#67E8F9') },
      uDeepColor: { value: new THREE.Color('#0284C7') },
      uFoamColor: { value: new THREE.Color('#F0F9FF') },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
}
