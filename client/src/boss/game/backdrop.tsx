import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GameId } from './engine';
import { SceneFog } from '../assets/backgrounds';

// Latar belakang berlapis berwarna tematik untuk semua mini game: kubah
// langit gradasi + siluet jauh + fog selaras wilayah, supaya tidak ada lagi
// bidang putih pucat polos di belakang boss raksasa.

interface Theme {
  top: string;
  horizon: string;
  bottom: string;
  fog: string;
  fogIntensity: number;
  canvas: string;
}

export const BACKDROP_THEMES: Record<GameId, Theme> = {
  slime: { top: '#14532d', horizon: '#65a30d', bottom: '#1a2e05', fog: '#3f6212', fogIntensity: 0.35, canvas: '#365314' },
  golem: { top: '#7c2d12', horizon: '#f59e0b', bottom: '#451a03', fog: '#b45309', fogIntensity: 0.3, canvas: '#92400e' },
  cyclops: { top: '#1c1410', horizon: '#57534e', bottom: '#0c0a09', fog: '#292524', fogIntensity: 0.32, canvas: '#1c1917' },
  bat: { top: '#171126', horizon: '#4c1d95', bottom: '#0f0a1e', fog: '#2e1065', fogIntensity: 0.28, canvas: '#1e1b4b' },
  fire: { top: '#450a0a', horizon: '#ea580c', bottom: '#290505', fog: '#7c2d12', fogIntensity: 0.38, canvas: '#7f1d1d' },
};

const GradientDome: React.FC<{ theme: Theme }> = ({ theme }) => {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          topColor: { value: new THREE.Color(theme.top) },
          horizonColor: { value: new THREE.Color(theme.horizon) },
          bottomColor: { value: new THREE.Color(theme.bottom) },
        },
        vertexShader: `
          varying vec3 vWorld;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 horizonColor;
          uniform vec3 bottomColor;
          varying vec3 vWorld;
          void main() {
            float h = clamp(normalize(vWorld).y, -1.0, 1.0);
            vec3 col = h > 0.08
              ? mix(horizonColor, topColor, smoothstep(0.08, 0.75, h))
              : mix(bottomColor, horizonColor, smoothstep(-0.45, 0.08, h));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [theme],
  );
  return (
    <mesh material={material} renderOrder={-10}>
      <sphereGeometry args={[55, 28, 18]} />
    </mesh>
  );
};

const GlowSun: React.FC<{ position: [number, number, number]; radius: number; color: string; opacity?: number }> = ({
  position,
  radius,
  color,
  opacity = 0.85,
}) => (
  <mesh position={position} renderOrder={-9}>
    <circleGeometry args={[radius, 36]} />
    <meshBasicMaterial color={color} transparent opacity={opacity} fog={false} depthWrite={false} />
  </mesh>
);

const SlimeSilhouettes: React.FC = () => (
  <group>
    <GlowSun position={[-9, 10, -38]} radius={4.5} color="#fef9c3" opacity={0.75} />
    {/* Garis pepohonan bakau berlapis di belakang boss */}
    {[-20, -15, -10, 10, 15, 20].map((x, i) => (
      <group key={i} position={[x, 0, -31 - (i % 2) * 4]} scale={2.2}>
        <mesh position={[0, 1.6, 0]}>
          <cylinderGeometry args={[0.22, 0.4, 3.2, 7]} />
          <meshBasicMaterial color="#1a2e05" fog={false} />
        </mesh>
        <mesh position={[0, 4.1, 0]}>
          <sphereGeometry args={[1.9, 12, 10]} />
          <meshBasicMaterial color={i % 2 ? '#274e13' : '#1e3a0a'} fog={false} />
        </mesh>
        <mesh position={[1.1, 3.4, 0]}>
          <sphereGeometry args={[1.25, 10, 8]} />
          <meshBasicMaterial color="#2f5d16" fog={false} />
        </mesh>
      </group>
    ))}
    {[-11, -7, 7, 11].map((x, i) => (
      <mesh key={`reed-${i}`} position={[x, 2.6, -24]} scale={1.9} rotation={[0, 0, i % 2 ? 0.12 : -0.12]}>
        <coneGeometry args={[0.5, 3.4, 6]} />
        <meshBasicMaterial color="#365314" fog={false} />
      </mesh>
    ))}
  </group>
);

const GolemSilhouettes: React.FC = () => (
  <group>
    <GlowSun position={[9, 11, -34]} radius={4.6} color="#fde68a" opacity={0.9} />
    {[-13, -9, -5.5, 5.5, 9, 13].map((x, i) => (
      <mesh key={i} position={[x * 1.7, 3.6 + (i % 3) * 1.6, -24 - (i % 2) * 4]} rotation={[0, i * 0.4, 0]}>
        <boxGeometry args={[5.2, 8.5 + (i % 3) * 3, 4]} />
        <meshBasicMaterial color={i % 2 ? '#7c4a21' : '#5f3717'} fog={false} />
      </mesh>
    ))}
    {[-11, 0, 11].map((x, i) => (
      <mesh key={`tier-${i}`} position={[x, 1.6, -17]}>
        <boxGeometry args={[10, 3.2, 3]} />
        <meshBasicMaterial color="#8a5a2b" fog={false} />
      </mesh>
    ))}
  </group>
);

const CaveSilhouettes: React.FC<{ bat: boolean }> = ({ bat }) => (
  <group>
    {/* Cahaya gua lembut saja: TIDAK boleh terbaca sebagai kubah perisai */}
    <GlowSun position={[0, bat ? 4.6 : 3.2, bat ? -16 : -38]} radius={bat ? 2.6 : 3.2} color="#c4b5fd" opacity={bat ? 0.1 : 0.22} />
    {[-7, -4.5, 4.5, 7].map((x, i) => (
      <mesh
        key={i}
        position={[x * (bat ? 0.85 : 1.15), bat ? 5.2 : 7.4, bat ? -6.05 : -27 - (i % 2) * 3]}
        rotation={[Math.PI, 0, 0]}
      >
        <coneGeometry args={[0.55 + (i % 3) * 0.18, 2.4 + (i % 3) * 0.8, 7]} />
        <meshBasicMaterial color={bat ? '#241d33' : '#292019'} fog={false} />
      </mesh>
    ))}
    {[-5.6, 5.6].map((x, i) => (
      <group key={`crystal-${i}`} position={[x * (bat ? 0.82 : 1), 0.8, bat ? -5.7 : -24]}>
        <mesh rotation={[0, 0, x > 0 ? -0.35 : 0.35]}>
          <coneGeometry args={[0.42, 1.9, 6]} />
          <meshBasicMaterial color={bat ? '#a78bfa' : '#c084fc'} fog={false} />
        </mesh>
        <mesh position={[x > 0 ? -0.55 : 0.55, -0.35, 0]} rotation={[0, 0, x > 0 ? 0.3 : -0.3]}>
          <coneGeometry args={[0.28, 1.2, 6]} />
          <meshBasicMaterial color="#e9d5ff" fog={false} />
        </mesh>
      </group>
    ))}
  </group>
);

const FireSilhouettes: React.FC<{ phase: number }> = ({ phase }) => (
  <group>
    <GlowSun position={[0, 6.5, -40]} radius={7} color="#ffedd5" opacity={0.5} />
    {[-17, -11, 11, 17].map((x, i) => (
      <mesh key={i} position={[x, 4.6, -32 - (i % 2) * 4]}>
        <coneGeometry args={[6, 9.5 + (i % 2) * 2.6, 8]} />
        <meshBasicMaterial color={i % 2 ? '#571f16' : '#43150f'} fog={false} />
      </mesh>
    ))}
    <mesh position={[0, 4, -36]}>
      <coneGeometry args={[9, 8.5, 9]} />
      <meshBasicMaterial color="#5f1d12" fog={false} />
    </mesh>
    {/* Gumpalan asap melayang di atas kawah */}
    {[-6, -2.5, 2.5, 6].map((x, i) => (
      <mesh key={`smoke-${i}`} position={[x * 1.8 + Math.sin(phase * 0.35 + i * 1.7) * 0.7, 11 + (i % 2) * 1.8, -30]}>
        <sphereGeometry args={[2.6 + (i % 3) * 0.7, 12, 10]} />
        <meshBasicMaterial color="#57534e" transparent opacity={0.55} fog={false} depthWrite={false} />
      </mesh>
    ))}
  </group>
);

export const ThemedBackdrop: React.FC<{ gameId: GameId }> = ({ gameId }) => {
  const theme = BACKDROP_THEMES[gameId];
  const phaseRef = useRef(0);
  const [, setTick] = React.useState(0);
  useFrame((_, dt) => {
    phaseRef.current += Math.min(Math.max(dt, 0), 60);
    if (gameId === 'fire') setTick((t) => t + 1);
  });
  return (
    <group>
      <GradientDome theme={theme} />
      <SceneFog color={theme.fog} intensity={theme.fogIntensity} />
      {gameId === 'slime' && <SlimeSilhouettes />}
      {gameId === 'golem' && <GolemSilhouettes />}
      {gameId === 'cyclops' && <CaveSilhouettes bat />}
      {gameId === 'bat' && <CaveSilhouettes bat={false} />}
      {gameId === 'fire' && <FireSilhouettes phase={phaseRef.current} />}
    </group>
  );
};
