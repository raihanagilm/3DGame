import React, { useMemo } from 'react';
import type { MonsterProps } from './SlimeMonster';
import { getStoneMagmaTexture } from './monsterTextures';

export const GolemMonster: React.FC<MonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const stoneTex = useMemo(() => getStoneMagmaTexture(), []);
  const breathe = Math.sin(animPhase * 1.2) * 0.03;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Kaki Batu Berlapis + Pelindung Lutut */}
      {[-0.32, 0.32].map((lx, i) => (
        <group key={i} position={[lx, 0, 0]}>
          <mesh position={[0, 0.32, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.36, 0.64, 0.42]} />
            <meshStandardMaterial map={stoneTex} roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.42, 0.22]}>
            <dodecahedronGeometry args={[0.14, 0]} />
            <meshStandardMaterial map={stoneTex} roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.06, 0.24]}>
            <boxGeometry args={[0.34, 0.12, 0.12]} />
            <meshStandardMaterial color="#1e293b" roughness={0.95} />
          </mesh>
        </group>
      ))}

      {/* Torso Granit Bertekstur Retakan Magma + Pelat Zirah */}
      <group position={[0, 1.05 + breathe, 0]}>
        <mesh position={[0, -0.44, 0]} castShadow>
          <boxGeometry args={[0.78, 0.26, 0.56]} />
          <meshStandardMaterial color="#1e293b" roughness={0.95} />
        </mesh>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.06, 0.88, 0.72]} />
          <meshStandardMaterial map={stoneTex} roughness={0.88} />
        </mesh>
        {[-0.28, 0.28].map((px, i) => (
          <mesh key={i} position={[px, 0.14, 0.35]} castShadow>
            <boxGeometry args={[0.42, 0.38, 0.1]} />
            <meshStandardMaterial map={stoneTex} roughness={0.88} />
          </mesh>
        ))}

        {/* Inti Magma Menyala di Tengah Dada */}
        <mesh position={[0, 0.02, 0.38]}>
          <boxGeometry args={[0.38, 0.12, 0.03]} />
          <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={1.3} />
        </mesh>
        <mesh position={[0, 0.02, 0.39]} rotation={[0, 0, Math.PI / 4]}>
          <boxGeometry args={[0.28, 0.08, 0.03]} />
          <meshStandardMaterial color="#facc15" emissive="#f97316" emissiveIntensity={1.3} />
        </mesh>

        {/* Bahu Batu Raksasa + 3 Duri Obsidian + Lengan Berbuku */}
        {[-0.74, 0.74].map((sx, i) => (
          <group key={i} position={[sx, 0.25, 0]}>
            <mesh castShadow>
              <dodecahedronGeometry args={[0.38, 0]} />
              <meshStandardMaterial map={stoneTex} roughness={0.88} />
            </mesh>
            {[
              [i === 0 ? -0.14 : 0.14, 0.38, 0, 0.34],
              [0, 0.4, -0.12, 0.12],
              [i === 0 ? -0.22 : 0.22, 0.22, 0.14, 0.65],
            ].map(([dx = 0, dy = 0, dz = 0, tilt = 0], sIdx) => (
              <mesh key={sIdx} position={[dx, dy, dz]} rotation={[0, 0, i === 0 ? tilt : -tilt]}>
                <coneGeometry args={[0.085, 0.28, 5]} />
                <meshStandardMaterial color="#0f172a" roughness={0.7} />
              </mesh>
            ))}

            <mesh position={[0, -0.34, 0.04]} castShadow>
              <boxGeometry args={[0.3, 0.36, 0.3]} />
              <meshStandardMaterial map={stoneTex} roughness={0.9} />
            </mesh>
            <mesh position={[0, -0.66, 0.08]} castShadow>
              <boxGeometry args={[0.36, 0.38, 0.36]} />
              <meshStandardMaterial map={stoneTex} roughness={0.9} />
            </mesh>
            <mesh position={[0, -0.66, 0.27]}>
              <boxGeometry args={[0.18, 0.06, 0.02]} />
              <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={1.1} />
            </mesh>
          </group>
        ))}

        {/* Kepala Batu Bertekstur, Alis Tebal, Mata Oranye & Gigi Batu */}
        <group position={[0, 0.72, 0.05]}>
          <mesh castShadow>
            <boxGeometry args={[0.64, 0.54, 0.58]} />
            <meshStandardMaterial map={stoneTex} roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.22, 0.24]}>
            <boxGeometry args={[0.68, 0.14, 0.18]} />
            <meshStandardMaterial color="#475569" roughness={0.9} />
          </mesh>
          {[-0.15, 0.15].map((ex, i) => (
            <mesh key={i} position={[ex, 0.06, 0.3]}>
              <boxGeometry args={[0.14, 0.07, 0.03]} />
              <meshStandardMaterial color="#fb923c" emissive="#f97316" emissiveIntensity={1.6} />
            </mesh>
          ))}
          <mesh position={[0, -0.15, 0.3]}>
            <boxGeometry args={[0.4, 0.11, 0.04]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          {[-0.12, 0, 0.12].map((tx, i) => (
            <mesh key={i} position={[tx, -0.18, 0.32]}>
              <boxGeometry args={[0.06, 0.06, 0.03]} />
              <meshStandardMaterial color="#94a3b8" />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
};
