import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';

// Komponen latar bersama untuk background arena (Tahap 2): kubah langit,
// kabut scene, lembar kabut visual, partikel melayang, dan berkas cahaya.
// Semua animasi digerakkan prop `phase` dari pemanggil — tanpa timer internal.

// Kubah langit besar yang membungkus arena agar tidak ada void polos.
export const SkyDome: React.FC<{
  color?: string;
  radius?: number;
  opacity?: number;
}> = ({ color = '#dbeafe', radius = 42, opacity = 1 }) => (
  <mesh>
    <sphereGeometry args={[radius, 24, 16]} />
    <meshBasicMaterial color={color} transparent={opacity < 1} opacity={opacity} fog={false} side={THREE.BackSide} depthWrite={false} />
  </mesh>
);

// Cakram pijar di kejauhan: matahari sore, mulut gua bercahaya, dsb.
export const GlowDisc: React.FC<{
  position?: [number, number, number];
  radius?: number;
  color?: string;
  opacity?: number;
}> = ({ position = [0, 3, -20], radius = 3, color = '#fef3c7', opacity = 0.9 }) => (
  <mesh position={position}>
    <circleGeometry args={[radius, 28]} />
    <meshBasicMaterial color={color} transparent opacity={opacity} fog={false} depthWrite={false} />
  </mesh>
);

// Kabut scene three.js yang dipasang lewat efek (bukan attach di grup),
// intensitas 0..1 memetakan jarak near/far secara linear.
export const SceneFog: React.FC<{
  color?: string;
  intensity?: number;
}> = ({ color = '#e2e8f0', intensity = 0.4 }) => {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    if (intensity <= 0.01) return;
    const near = THREE.MathUtils.lerp(34, 10, intensity);
    const far = THREE.MathUtils.lerp(70, 26, intensity);
    scene.fog = new THREE.Fog(color, near, far);
    return () => {
      scene.fog = null;
    };
  }, [scene, color, intensity]);
  return null;
};

// Lembaran kabut tipis semi-transparan yang melayang pelan mengikuti phase.
export const MistSheets: React.FC<{
  phase?: number;
  intensity?: number;
  color?: string;
  y?: number;
  spread?: number;
  count?: number;
}> = ({ phase = 0, intensity = 0.5, color = '#ffffff', y = 0.7, spread = 6, count = 5 }) => {
  if (intensity <= 0.01) return null;
  return (
    <group>
      {Array.from({ length: count }).map((_, i) => {
        const drift = Math.sin(phase * 0.12 + i * 1.9) * 0.7;
        const x = ((i * 2.7) % spread) - spread / 2 + drift;
        const z = -1 - ((i * 1.7) % 4);
        return (
          <mesh key={i} position={[x, y + (i % 3) * 0.35, z]} rotation={[-0.15, 0.2 * Math.sin(i * 2.1), 0]}>
            <planeGeometry args={[3.4 + (i % 3), 1.1]} />
            <meshBasicMaterial color={color} transparent opacity={0.05 + intensity * 0.13} depthWrite={false} side={2} />
          </mesh>
        );
      })}
    </group>
  );
};

// Partikel kecil melayang (debu tebing, abu kawah, serbuk gua): posisi
// deterministik dari indeks, gerak naik/turun & geser digerakkan phase.
export const FloatingMotes: React.FC<{
  phase?: number;
  count?: number;
  color?: string;
  size?: number;
  spread?: number;
  height?: number;
  fallSpeed?: number;
  opacity?: number;
}> = ({ phase = 0, count = 26, color = '#fef3c7', size = 0.035, spread = 9, height = 3.4, fallSpeed = 0, opacity = 0.75 }) => {
  const motes = useMemo(
    () =>
      Array.from({ length: count }).map((_, i) => {
        const seed = i * 37 + 11;
        return {
          x: ((seed * 13) % 100) / 100 - 0.5,
          y: ((seed * 29) % 100) / 100,
          z: ((seed * 7) % 100) / 100 - 0.5,
          wob: (seed % 10) / 10,
        };
      }),
    [count],
  );
  return (
    <group>
      {motes.map((m, i) => {
        const fall = fallSpeed > 0 ? ((m.y - phase * fallSpeed * (0.5 + m.wob)) % 1 + 1) % 1 : m.y;
        const y = 0.15 + fall * height + Math.sin(phase * (0.6 + m.wob) + i) * 0.08;
        const x = m.x * spread + Math.sin(phase * 0.3 + i * 1.7) * 0.25;
        return (
          <mesh key={i} position={[x, y, m.z * spread]}>
            <sphereGeometry args={[size * (0.7 + m.wob * 0.7), 6, 5]} />
            <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
};

// Berkas cahaya miring dari celah langit-langit gua (kerucut transparan).
export const LightShaft: React.FC<{
  position?: [number, number, number];
  intensity?: number;
  color?: string;
  tilt?: number;
}> = ({ position = [0, 2.6, -2], intensity = 0.5, color = '#fef9c3', tilt = 0.35 }) => {
  if (intensity <= 0.01) return null;
  return (
    <mesh position={position} rotation={[0, 0, tilt]}>
      <coneGeometry args={[0.85, 3.4, 12, 1, true]} />
      <meshBasicMaterial color={color} transparent opacity={0.05 + intensity * 0.12} depthWrite={false} side={2} fog={false} />
    </mesh>
  );
};

// Batu berserakan deterministik untuk lantai arena (tebing, kawah, gua).
export const ScatteredRocks: React.FC<{
  count?: number;
  color?: string;
  spread?: number;
  seedBase?: number;
  minSize?: number;
  maxSize?: number;
  avoidRadius?: number;
}> = ({ count = 10, color = '#78716c', spread = 8, seedBase = 5, minSize = 0.09, maxSize = 0.3, avoidRadius = 1.4 }) => (
  <group>
    {Array.from({ length: count }).map((_, i) => {
      const seed = seedBase * 31 + i * 47;
      const x = (((seed * 13) % 100) / 100 - 0.5) * spread;
      const z = (((seed * 19) % 100) / 100 - 0.5) * spread;
      if (Math.hypot(x, z) < avoidRadius) return null;
      const s = minSize + ((seed % 10) / 10) * (maxSize - minSize);
      return (
        <mesh key={i} position={[x, s * 0.45, z]} rotation={[0, (seed % 12) * 0.5, 0]} castShadow>
          <dodecahedronGeometry args={[s, 0]} />
          <meshStandardMaterial color={color} roughness={1} />
        </mesh>
      );
    })}
  </group>
);
