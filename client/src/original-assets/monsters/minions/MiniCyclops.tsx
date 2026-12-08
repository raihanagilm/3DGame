import React, { useMemo } from 'react';
import type { MonsterProps } from '../SlimeMonster';
import { getMonsterSkinTexture } from '../monsterTextures';

export const MiniCyclops: React.FC<MonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const skinTex = useMemo(() => getMonsterSkinTexture('#84cc16', '#4d7c0f'), []);
  const armSwing = Math.sin(animPhase * 2) * 0.18;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Kaki & 3 cakar goblin */}
      {[-0.11, 0.11].map((lx, i) => (
        <group key={i} position={[lx, 0, 0]}>
          <mesh position={[0, 0.12, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.08, 0.24, 10]} />
            <meshStandardMaterial map={skinTex} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.03, 0.04]}>
            <boxGeometry args={[0.12, 0.06, 0.15]} />
            <meshStandardMaterial color="#4d7c0f" />
          </mesh>
        </group>
      ))}

      {/* Badan + Rompi kulit berikat pinggang & gesper kuningan */}
      <mesh position={[0, 0.38, 0]} castShadow>
        <capsuleGeometry args={[0.18, 0.18, 6, 12]} />
        <meshStandardMaterial map={skinTex} roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.39, 0.01]}>
        <cylinderGeometry args={[0.195, 0.195, 0.24, 12]} />
        <meshStandardMaterial color="#78350f" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.29, 0.01]}>
        <cylinderGeometry args={[0.205, 0.205, 0.06, 12]} />
        <meshStandardMaterial color="#451a03" />
      </mesh>
      <mesh position={[0, 0.29, 0.21]}>
        <boxGeometry args={[0.08, 0.07, 0.02]} />
        <meshStandardMaterial color="#facc15" metalness={0.5} />
      </mesh>

      {/* Lengan + Gada kayu berduri */}
      {[-0.24, 0.24].map((ax, i) => (
        <group
          key={i}
          position={[ax, 0.44, 0.02]}
          rotation={[i === 0 ? armSwing : -armSwing, 0, i === 0 ? 0.25 : -0.25]}
        >
          <mesh position={[0, -0.1, 0]} castShadow>
            <capsuleGeometry args={[0.045, 0.14, 6, 8]} />
            <meshStandardMaterial map={skinTex} />
          </mesh>
          {i === 0 && (
            <group position={[0, -0.22, 0.08]} rotation={[Math.PI / 3, 0, 0]}>
              <mesh>
                <cylinderGeometry args={[0.05, 0.02, 0.24, 8]} />
                <meshStandardMaterial color="#92400e" />
              </mesh>
              <mesh position={[0, 0.08, 0]}>
                <torusGeometry args={[0.048, 0.012, 6, 10]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.6} />
              </mesh>
            </group>
          )}
        </group>
      ))}

      {/* Kepala Goblin, Telinga Lancip, Hidung Mancung, 2 Mata Kuning & Topi Kerucut */}
      <group position={[0, 0.68, 0.02]}>
        <mesh castShadow>
          <sphereGeometry args={[0.21, 16, 14]} />
          <meshStandardMaterial map={skinTex} roughness={0.6} />
        </mesh>
        {[-0.22, 0.22].map((ex, i) => (
          <mesh key={i} position={[ex, 0.02, 0]} rotation={[0, 0, i === 0 ? 1.35 : -1.35]}>
            <coneGeometry args={[0.055, 0.25, 6]} />
            <meshStandardMaterial color="#65a30d" />
          </mesh>
        ))}
        {/* Topi kerucut + pita cokelat tua */}
        <mesh position={[0, 0.24, 0]}>
          <coneGeometry args={[0.17, 0.26, 10]} />
          <meshStandardMaterial color="#b45309" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.13, 0]}>
          <cylinderGeometry args={[0.175, 0.175, 0.035, 10]} />
          <meshStandardMaterial color="#451a03" />
        </mesh>

        {/* Hidung lancung goblin */}
        <mesh position={[0, -0.02, 0.22]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.03, 0.09, 6]} />
          <meshStandardMaterial color="#65a30d" />
        </mesh>
        {/* 2 Mata kuning menyala + pupil + alis */}
        {[-0.08, 0.08].map((mx, i) => (
          <group key={i} position={[mx, 0.03, 0.19]}>
            <mesh>
              <sphereGeometry args={[0.038, 8, 8]} />
              <meshStandardMaterial color="#fef08a" emissive="#eab308" emissiveIntensity={1.1} />
            </mesh>
            <mesh position={[0, 0, 0.032]}>
              <sphereGeometry args={[0.016, 6, 6]} />
              <meshStandardMaterial color="#090d16" />
            </mesh>
          </group>
        ))}
        {/* Mulut bertaring */}
        <mesh position={[0, -0.1, 0.19]}>
          <boxGeometry args={[0.16, 0.045, 0.03]} />
          <meshStandardMaterial color="#1c1917" />
        </mesh>
        {[-0.05, 0.05].map((fx, i) => (
          <mesh key={i} position={[fx, -0.085, 0.205]}>
            <coneGeometry args={[0.015, 0.04, 5]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        ))}
      </group>
    </group>
  );
};
