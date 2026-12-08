import React, { useMemo } from 'react';
import type { MonsterProps } from '../SlimeMonster';
import { getStoneMagmaTexture } from '../monsterTextures';

export const MiniGolem: React.FC<MonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const stoneTex = useMemo(() => getStoneMagmaTexture(), []);
  const hover = 0.44 + Math.sin(animPhase * 2.4) * 0.07;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.28, 14]} />
        <meshStandardMaterial color="#0f172a" transparent opacity={0.35} />
      </mesh>

      {/* Pebble Drone: Batu pasir-perunggu melayang + cincin energi + 3 kristal orbit */}
      <group position={[0, hover, 0]}>
        <mesh castShadow>
          <dodecahedronGeometry args={[0.28, 0]} />
          <meshStandardMaterial color="#d97706" map={stoneTex} roughness={0.85} />
        </mesh>
        {/* Bingkai visor logam + mata biru-cyan menyala */}
        <mesh position={[0, 0.04, 0.24]}>
          <boxGeometry args={[0.28, 0.12, 0.04]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh position={[0, 0.04, 0.265]}>
          <boxGeometry args={[0.22, 0.07, 0.02]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={1.6} />
        </mesh>

        {/* Cincin energi berputar di bawah inti */}
        <mesh position={[0, -0.32, 0]} rotation={[Math.PI / 2, 0, animPhase]}>
          <torusGeometry args={[0.22, 0.02, 6, 16]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.2} />
        </mesh>

        {/* 2 Tangan batu terpisah melayang dengan rune biru */}
        {[-0.4, 0.4].map((hx, i) => (
          <group key={i} position={[hx, Math.sin(animPhase * 3 + i * 2) * 0.05, 0.08]}>
            <mesh castShadow>
              <dodecahedronGeometry args={[0.11, 0]} />
              <meshStandardMaterial color="#92400e" roughness={0.9} />
            </mesh>
            <mesh position={[0, 0, 0.1]}>
              <boxGeometry args={[0.06, 0.04, 0.02]} />
              <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.2} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
};
