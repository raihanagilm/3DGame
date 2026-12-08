import React, { useMemo } from 'react';
import { getMonsterSkinTexture } from '../../textures';
import { MistSheets, SceneFog, SkyDome } from '../shared';

export interface BatCaveBackgroundProps {
  position?: [number, number, number];
  phase?: number;
  /** 0..1 tingkat cahaya dingin gua (kristal & titik bidik). */
  lightLevel?: number;
  /** 0..1 kepadatan kabut dingin gua. */
  fogIntensity?: number;
}

// Siluet kelelawar latar: badan elips + dua sayap segitiga pipih, material
// gelap polos. Bergoyang pelan mengikuti phase (bukan logika permainan).
const BatSilhouette: React.FC<{
  position: [number, number, number];
  phase?: number;
  scale?: number;
  hanging?: boolean;
}> = ({ position, phase = 0, scale = 1, hanging = false }) => {
  const sway = hanging ? Math.sin(phase * 0.9 + position[0]) * 0.08 : Math.sin(phase * 2.2 + position[0] * 2) * 0.12;
  const bobY = hanging ? 0 : Math.sin(phase * 1.7 + position[2]) * 0.15;
  return (
    <group position={[position[0], position[1] + bobY, position[2]]} rotation={[hanging ? Math.PI : 0, 0, sway]} scale={scale}>
      <mesh scale={[1, 0.72, 0.5]}>
        <sphereGeometry args={[0.11, 8, 6]} />
        <meshBasicMaterial color="#14100e" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.2, 0.03, 0]} rotation={[0, 0, s * (0.5 + sway)]}>
          <coneGeometry args={[0.09, 0.34, 3]} />
          <meshBasicMaterial color="#14100e" />
        </mesh>
      ))}
    </group>
  );
};

// Background tematik Gua Seribu Sayap (Tahap 2): dinding gua berlubang sarang
// kelelawar, panggung bidik, area kubah boss, cahaya dingin, stalaktit, dan
// siluet kelelawar latar. Panggung panahan interaktif = CaveArcheryStage.
export const BatCaveBackground: React.FC<BatCaveBackgroundProps> = ({
  position = [0, 0, 0],
  phase = 0,
  lightLevel = 0.45,
  fogIntensity = 0.4,
}) => {
  const wallTex = useMemo(() => getMonsterSkinTexture('#3b3542', '#241f2b'), []);
  const holes = useMemo(
    () =>
      Array.from({ length: 14 }).map((_, i) => {
        const seed = i * 41 + 7;
        return {
          x: (((seed * 17) % 100) / 100 - 0.5) * 11,
          y: 1 + ((seed * 23) % 100) / 100 * 2.6,
          r: 0.22 + ((seed % 5) / 5) * 0.3,
        };
      }),
    [],
  );
  return (
    <group position={position}>
      <SkyDome color="#191423" radius={50} />
      <SceneFog color="#241d33" intensity={fogIntensity} />
      <pointLight position={[0, 2.4, 1.5]} intensity={3 + lightLevel * 8} color="#a5c4ff" distance={16} />

      {/* Lantai gua luas */}
      <mesh position={[0, -0.12, 0]} receiveShadow>
        <cylinderGeometry args={[7.6, 8.4, 0.18, 28]} />
        <meshStandardMaterial map={wallTex} roughness={1} />
      </mesh>

      {/* Dinding belakang & samping dengan lubang sarang kelelawar */}
      <mesh position={[0, 2.2, -6.2]} receiveShadow>
        <boxGeometry args={[15, 5.6, 1.2]} />
        <meshStandardMaterial map={wallTex} roughness={1} />
      </mesh>
      {[-7.2, 7.2].map((x, i) => (
        <mesh key={i} position={[x, 2.2, -1.5]} receiveShadow>
          <boxGeometry args={[1.2, 5.6, 10.5]} />
          <meshStandardMaterial map={wallTex} roughness={1} />
        </mesh>
      ))}
      {holes.map((h, i) => (
        <mesh key={i} position={[h.x, h.y, -5.58]}>
          <circleGeometry args={[h.r, 18]} />
          <meshBasicMaterial color="#0a0714" />
        </mesh>
      ))}

      {/* Langit-langit + stalaktit */}
      <mesh position={[0, 4.9, -1.5]}>
        <boxGeometry args={[15, 0.6, 11]} />
        <meshStandardMaterial color="#2b2436" roughness={1} />
      </mesh>
      {[-4.5, -2.6, -0.7, 1.4, 3.3, 5].map((x, i) => (
        <mesh key={i} position={[x, 4.35 - (i % 3) * 0.14, -1 - (i % 4)]} rotation={[Math.PI, 0, 0]} castShadow>
          <coneGeometry args={[0.17, 0.9 + (i % 3) * 0.25, 7]} />
          <meshStandardMaterial color="#453b55" roughness={1} />
        </mesh>
      ))}

      {/* Kristal gua penerang dingin di kaki dinding */}
      {[-5.4, 5.4, -3.2].map((x, i) => (
        <group key={i} position={[x, 0.22, -4.6 + (i % 2) * 1.4]}>
          <mesh rotation={[0, 0, x > 0 ? -0.35 : 0.35]}>
            <coneGeometry args={[0.15, 0.6, 6]} />
            <meshStandardMaterial
              color="#93c5fd"
              emissive="#2563eb"
              emissiveIntensity={0.4 + lightLevel * 0.9 + Math.sin(phase * 1.8 + i * 2) * 0.08}
              roughness={0.3}
            />
          </mesh>
        </group>
      ))}

      {/* Siluet kelelawar: bergelantung di langit-langit & melayang di latar */}
      <BatSilhouette position={[-2.2, 4.35, -2.2]} phase={phase} hanging scale={1.1} />
      <BatSilhouette position={[1.8, 4.3, -3.4]} phase={phase} hanging scale={0.9} />
      <BatSilhouette position={[3.6, 4.4, -1.2]} phase={phase} hanging scale={1.25} />
      <BatSilhouette position={[-4.4, 3.1, -5.2]} phase={phase} scale={1.3} />
      <BatSilhouette position={[4.6, 2.6, -5.4]} phase={phase} scale={1.05} />

      <MistSheets phase={phase} intensity={fogIntensity} color="#9db4dd" y={0.6} spread={9} count={4} />
    </group>
  );
};
