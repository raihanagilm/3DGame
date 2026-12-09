import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

// Efek kena-hit bersama kelima mini game: angka damage/skor melayang +
// semburan partikel kecil di titik kena. Jumlah dibatasi agar ringan di
// HP/tablet; tidak ada post-processing.

export type JuiceKind = 'gel' | 'rock' | 'crystal' | 'water' | 'fire' | 'gold' | 'hit';
export type ScreenFxKind = 'hurt' | 'special' | 'enrage';

export interface JuiceDetail {
  x: number;
  y: number;
  z: number;
  text?: string;
  color?: string;
  kind?: JuiceKind;
  /** Pengali ukuran teks melayang (default 1). */
  scale?: number;
  /** Umur teks melayang dalam detik (default 1,6 agar angka damage terbaca). */
  duration?: number;
}

const JUICE_EVENT = 'kebun-raka-juice';
const SCREEN_FX_EVENT = 'kebun-raka-screen-fx';

let juiceWindowStart = 0;
let juiceWindowCount = 0;
export function emitJuice(detail: JuiceDetail) {
  if (typeof window === 'undefined') return;
  // Saat mengejar waktu nyata sesudah frame tertahan, ratusan efek bisa
  // lahir dalam satu frame; batasi agar tidak membanjiri render.
  const now = performance.now();
  if (now - juiceWindowStart > 100) { juiceWindowStart = now; juiceWindowCount = 0; }
  juiceWindowCount += 1;
  if (juiceWindowCount > 30) return;
  window.dispatchEvent(new CustomEvent<JuiceDetail>(JUICE_EVENT, { detail }));
}

export function emitScreenFx(kind: ScreenFxKind) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ScreenFxKind>(SCREEN_FX_EVENT, { detail: kind }));
  if (kind === 'hurt' && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(45);
    } catch {
      // Perangkat tidak mendukung getaran.
    }
  }
}

interface JuiceEffect extends JuiceDetail {
  id: number;
  t: number;
}

const KIND_COLORS: Record<JuiceKind, string> = {
  gel: '#4ade80',
  rock: '#d6d3d1',
  crystal: '#c084fc',
  water: '#7dd3fc',
  fire: '#fb923c',
  gold: '#fde68a',
  hit: '#ffffff',
};

/**
 * Teks melayang bingkai-aman (aturan pemain untuk kelima mini game):
 * kanvas mengikuti lebar teks (shrink-to-fit, tidak ada huruf
 * terpotong), ukuran sprite wajar, dan lebar + posisi dijepit ke
 * bingkai aman layar HP/tablet saat itu juga — teks tidak pernah
 * melebar keluar tepi layar berapa pun panjangnya atau sedekat apa
 * pun titik kejadiannya ke kamera.
 */
export const SafeFloatingText: React.FC<{
  text: string;
  color?: string;
  position: [number, number, number];
  opacity?: number;
  /** Tinggi sprite dunia yang diinginkan sebelum dijepit bingkai. */
  baseHeight?: number;
}> = ({ text, color = '#fef08a', position, opacity = 1, baseHeight = 0.3 }) => {
  const camera = useThree((st) => st.camera);
  const size = useThree((st) => st.size);
  const { texture, aspect } = useMemo(() => {
    const canvas = document.createElement('canvas');
    const measure = canvas.getContext('2d');
    let fontPx = 72;
    let textW = text.length * fontPx * 0.62;
    if (measure) {
      measure.font = `900 ${fontPx}px system-ui, sans-serif`;
      textW = measure.measureText(text).width;
      const maxTextW = 940;
      if (textW > maxTextW) {
        fontPx = Math.max(30, Math.floor(fontPx * (maxTextW / textW)));
        measure.font = `900 ${fontPx}px system-ui, sans-serif`;
        textW = measure.measureText(text).width;
      }
    }
    canvas.width = Math.ceil(Math.max(150, textW + 44));
    canvas.height = 112;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.font = `900 ${fontPx}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(7, fontPx * 0.17);
      ctx.strokeStyle = 'rgba(10,16,22,0.92)';
      ctx.strokeText(text, canvas.width / 2, 58);
      ctx.fillStyle = color;
      ctx.fillText(text, canvas.width / 2, 58);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { texture: tex, aspect: canvas.width / canvas.height };
  }, [text, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  // Jepit lebar ke 84% lebar layar pada kedalaman titik kejadian dan
  // geser pusatnya masuk bila terlalu dekat tepi.
  const persp = camera as THREE.PerspectiveCamera;
  const fov = persp.fov ?? 57;
  const screenAspect = size.height > 0 ? size.width / size.height : 0.462;
  const dist = Math.max(
    1.4,
    camera.position.distanceTo(new THREE.Vector3(position[0], position[1], position[2])),
  );
  const halfW = Math.tan((fov * Math.PI) / 360) * dist * screenAspect;
  let height = baseHeight;
  let width = height * aspect;
  const maxWidth = halfW * 2 * 0.84;
  if (width > maxWidth) {
    width = maxWidth;
    height = width / aspect;
  }
  camera.updateMatrixWorld();
  const ndc = new THREE.Vector3(position[0], position[1], position[2]).project(camera);
  const halfNdc = width / (2 * halfW);
  const maxCenter = Math.max(0, 1 - halfNdc - 0.07);
  const clampedNdcX = Math.max(-maxCenter, Math.min(maxCenter, ndc.x));
  const x = position[0] + (clampedNdcX - ndc.x) * halfW;
  return (
    <sprite position={[x, position[1], position[2]]} scale={[width, height, 1]}>
      <spriteMaterial map={texture} transparent opacity={opacity} depthTest={false} />
    </sprite>
  );
};

const FloatingText: React.FC<{ effect: JuiceEffect }> = ({ effect }) => {
  const dur = effect.duration ?? 1.6;
  const p = Math.min(1, effect.t / dur);
  if (!effect.text) return null;
  const k = Math.min(1.5, effect.scale ?? 1);
  return (
    <SafeFloatingText
      text={effect.text}
      color={effect.color ?? '#fef08a'}
      position={[effect.x, effect.y + 0.3 + p * 0.55, effect.z]}
      opacity={p < 0.7 ? 1 : 1 - ((p - 0.7) / 0.3) * 0.95}
      baseHeight={0.3 * k}
    />
  );
};

const ParticleBurst: React.FC<{ effect: JuiceEffect }> = ({ effect }) => {
  const color = effect.color ?? KIND_COLORS[effect.kind ?? 'hit'];
  const p = Math.min(1, effect.t / 0.62);
  const dirs = useMemo(
    () =>
      Array.from({ length: 11 }, (_, i) => {
        const a = (i / 11) * Math.PI * 2 + effect.id * 0.37;
        const up = 0.35 + ((i * 37) % 10) / 14;
        return [Math.cos(a), up, Math.sin(a)] as const;
      }),
    [effect.id],
  );
  return (
    <group position={[effect.x, effect.y, effect.z]}>
      {dirs.map(([dx, dy, dz], i) => {
        const dist = 0.12 + p * (0.42 + (i % 3) * 0.1);
        return (
          <mesh
            key={i}
            position={[dx * dist, dy * dist - p * p * 0.34, dz * dist]}
            scale={Math.max(0.25, 1 - p * 0.75)}
          >
            {effect.kind === 'rock' || effect.kind === 'crystal' ? (
              <octahedronGeometry args={[0.045, 0]} />
            ) : (
              <sphereGeometry args={[0.04, 8, 8]} />
            )}
            <meshBasicMaterial color={color} transparent opacity={0.95 * (1 - p)} depthWrite={false} />
          </mesh>
        );
      })}
      <mesh rotation={[-Math.PI / 2, 0, 0]} scale={0.6 + p * 1.5}>
        <ringGeometry args={[0.16, 0.2, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.55 * (1 - p)} side={2} depthWrite={false} />
      </mesh>
    </group>
  );
};

/** Lapisan efek 3D; pasang sekali di tiap scene mini game. */
export const JuiceLayer: React.FC = () => {
  const effectsRef = useRef<JuiceEffect[]>([]);
  const nextId = useRef(1);
  const [, setTick] = useState(0);

  useEffect(() => {
    const onJuice = (event: Event) => {
      const detail = (event as CustomEvent<JuiceDetail>).detail;
      if (!detail) return;
      effectsRef.current = [...effectsRef.current.slice(-11), { ...detail, id: nextId.current++, t: 0 }];
    };
    window.addEventListener(JUICE_EVENT, onJuice);
    return () => window.removeEventListener(JUICE_EVENT, onJuice);
  }, []);

  useFrame((_, rawDt) => {
    if (effectsRef.current.length === 0) return;
    const dt = Math.min(Math.max(rawDt, 0), 60);
    effectsRef.current = effectsRef.current
      .map((e) => ({ ...e, t: e.t + dt }))
      .filter((e) => e.t < Math.max(0.62, e.duration ?? 1.6));
    setTick((t) => t + 1);
  });

  return (
    <group>
      {effectsRef.current.map((effect) => (
        <group key={effect.id}>
          <ParticleBurst effect={effect} />
          <FloatingText effect={effect} />
        </group>
      ))}
    </group>
  );
};

/** Partikel ambient ringan sesuai wilayah (debu/serbuk/abu/tetesan). */
export const AmbientParticles: React.FC<{
  color?: string;
  count?: number;
  center?: [number, number, number];
  spread?: [number, number, number];
  size?: number;
  opacity?: number;
}> = ({ color = '#fef9c3', count = 28, center = [0, 1.3, -1.5], spread = [6, 2.4, 8], size = 0.035, opacity = 0.55 }) => {
  const group = useRef<THREE.Group>(null);
  const geometry = useMemo(() => {
    const positions = new Float32Array(count * 3);
    let seed = 1234567;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * spread[0];
      positions[i * 3 + 1] = (rand() - 0.5) * spread[1];
      positions[i * 3 + 2] = (rand() - 0.5) * spread[2];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [count, spread]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = clock.elapsedTime;
    group.current.position.set(center[0], center[1] + Math.sin(t * 0.55) * 0.12, center[2]);
    group.current.rotation.y = Math.sin(t * 0.08) * 0.08;
  });
  return (
    <group ref={group} position={center}>
      <points geometry={geometry}>
        <pointsMaterial color={color} size={size} transparent opacity={opacity} depthWrite={false} sizeAttenuation />
      </points>
    </group>
  );
};
