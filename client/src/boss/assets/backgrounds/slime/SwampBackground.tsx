import React, { useMemo } from 'react';
import { getMonsterSkinTexture } from '../../textures';
import { FloatingMotes, MistSheets, SceneFog, SkyDome } from '../shared';

export interface SwampBackgroundProps {
  position?: [number, number, number];
  phase?: number;
  /** 0..1 kepadatan kabut tipis hijau di atas rawa. */
  fogIntensity?: number;
  /** 0..1 tingkat cahaya murung rawa. */
  lightLevel?: number;
  /** 0..1 tingkat pencemaran lendir pada air latar. */
  pollutionLevel?: number;
}

// Background tematik Rawa Lendir (Tahap 2): kolam rawa berlumpur dengan air
// kehijauan, gelembung statis latar, pohon bakau & rumpun rawa, kabut hijau.
// Panggung kolam interaktif tetap milik SwampArenaStage di atas latar ini.
export const SwampBackground: React.FC<SwampBackgroundProps> = ({
  position = [0, 0, 0],
  phase = 0,
  fogIntensity = 0.55,
  lightLevel = 0.6,
  pollutionLevel = 0.7,
}) => {
  const mudTex = useMemo(() => getMonsterSkinTexture('#4a3b28', '#2f2417'), []);
  const bankAngle = [0.4, 1.5, 2.6, 3.8, 5.1];
  return (
    <group position={position}>
      <SkyDome color="#a7b98a" />
      <SceneFog color="#9caf7d" intensity={fogIntensity} />
      <ambientLight intensity={0.25 + lightLevel * 0.4} color="#d9e6b8" />

      {/* Tanah lumpur luas di sekeliling arena */}
      <mesh position={[0, -0.14, 0]} receiveShadow>
        <cylinderGeometry args={[7.5, 8.2, 0.16, 36]} />
        <meshStandardMaterial map={mudTex} roughness={1} />
      </mesh>
      <mesh position={[0, -0.05, -0.6]} receiveShadow>
        <cylinderGeometry args={[5.6, 6.1, 0.1, 32]} />
        <meshStandardMaterial color="#556b2f" roughness={1} />
      </mesh>

      {/* Air rawa kehijauan memanjang ke belakang boss */}
      <mesh position={[0, 0.0, -1.4]}>
        <cylinderGeometry args={[4.6, 4.6, 0.05, 32]} />
        <meshPhysicalMaterial color="#2e4d1f" roughness={0.12} clearcoat={0.8} />
      </mesh>
      <mesh position={[0, 0.03, -1.4]}>
        <cylinderGeometry args={[4.25, 4.25, 0.02, 32]} />
        <meshPhysicalMaterial
          color="#3f9e2c"
          transparent
          opacity={0.18 + pollutionLevel * 0.4}
          roughness={0.08}
          clearcoat={1}
        />
      </mesh>

      {/* Gelembung rawa statis di latar (hiasan permukaan, bukan gelembung serang) */}
      {bankAngle.map((a, i) => {
        const rad = 3.1 + (i % 3) * 0.55;
        const bob = 0.5 + 0.5 * Math.sin(phase * 1.4 + i * 2.3);
        return (
          <mesh key={i} position={[Math.cos(a) * rad, 0.05 + bob * 0.02, -1.4 + Math.sin(a) * rad]}>
            <sphereGeometry args={[0.06 + bob * 0.05, 10, 8]} />
            <meshPhysicalMaterial color="#65d34d" transparent opacity={0.5} roughness={0.1} clearcoat={1} />
          </mesh>
        );
      })}

      {/* Pohon bakau: batang, akar penopang miring, tajuk rimbun */}
      {[
        [-4.6, -3.4, 1.15],
        [4.8, -2.8, 0.95],
        [-3.9, 1.8, 0.85],
        [4.2, 2.4, 1.05],
        [0.4, -5.6, 1.25],
      ].map(([x = 0, z = 0, s = 1], i) => (
        <group key={i} position={[x, 0, z]} scale={s}>
          <mesh position={[0, 0.85, 0]} castShadow>
            <cylinderGeometry args={[0.13, 0.24, 1.7, 8]} />
            <meshStandardMaterial color="#3d2f23" roughness={1} />
          </mesh>
          {[0, 2.1, 4.2].map((rot, k) => (
            <mesh
              key={k}
              position={[Math.cos(rot) * 0.34, 0.28, Math.sin(rot) * 0.34]}
              rotation={[Math.sin(rot) * 0.7, 0, Math.cos(rot) * 0.7]}
              castShadow
            >
              <cylinderGeometry args={[0.035, 0.05, 0.75, 6]} />
              <meshStandardMaterial color="#4a3a2a" roughness={1} />
            </mesh>
          ))}
          <mesh position={[0, 1.95, 0]} castShadow>
            <sphereGeometry args={[0.95, 12, 10]} />
            <meshStandardMaterial color="#3a5f22" roughness={1} />
          </mesh>
          <mesh position={[0.55, 1.6, 0.2]} castShadow>
            <sphereGeometry args={[0.6, 10, 8]} />
            <meshStandardMaterial color="#2f4d1c" roughness={1} />
          </mesh>
        </group>
      ))}

      {/* Rumpun ilalang & semak tepi rawa */}
      {bankAngle.map((a, i) => {
        const rad = 5.1 + (i % 2) * 0.5;
        const x = Math.cos(a + 0.5) * rad;
        const z = -0.6 + Math.sin(a + 0.5) * rad;
        return (
          <group key={i} position={[x, 0, z]}>
            {[-0.14, 0, 0.14].map((dx, k) => (
              <mesh key={k} position={[dx, 0.32, 0]} rotation={[0, 0, dx * 1.6]} castShadow>
                <coneGeometry args={[0.05, 0.65 + (k % 2) * 0.2, 5]} />
                <meshStandardMaterial color="#6b8f3d" roughness={1} />
              </mesh>
            ))}
          </group>
        );
      })}

      <MistSheets phase={phase} intensity={fogIntensity} color="#cfe3ae" y={0.55} spread={9} count={5} />
      <FloatingMotes phase={phase} count={16} color="#bef264" size={0.03} spread={8} height={1.6} opacity={0.55} />
    </group>
  );
};
