import React from 'react';
import type { MonsterProps } from '../SlimeMonster';

export const MiniFire: React.FC<MonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const hover = 0.56 + Math.sin(animPhase * 3) * 0.06;
  const flicker = 1 + Math.sin(animPhase * 4.5) * 0.1;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.22, 12]} />
        <meshStandardMaterial color="#0f172a" transparent opacity={0.35} />
      </mesh>

      {/* Fire Wisp: Roh api plasma biru-ungu melayang bertopeng arang bertanduk */}
      <group position={[0, hover, 0]}>
        {/* Ekor api 2 lapis */}
        <mesh position={[0, -0.2, 0]} rotation={[Math.PI, 0, 0]} scale={[1, flicker, 1]}>
          <coneGeometry args={[0.22, 0.44, 12]} />
          <meshStandardMaterial color="#3b82f6" emissive="#2563eb" emissiveIntensity={1.25} />
        </mesh>
        <mesh position={[0, -0.14, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.13, 0.3, 10]} />
          <meshStandardMaterial color="#a5f3fc" emissive="#06b6d4" emissiveIntensity={1.4} />
        </mesh>

        {/* Kepala plasma biru + 2 percikan orbit */}
        <mesh position={[0, 0.08, 0]} castShadow>
          <sphereGeometry args={[0.22, 16, 14]} />
          <meshStandardMaterial color="#60a5fa" emissive="#3b82f6" emissiveIntensity={1.1} />
        </mesh>
        {[-0.28, 0.28].map((sx, i) => (
          <mesh key={i} position={[sx, 0.16 + Math.sin(animPhase * 3 + i) * 0.04, 0]}>
            <octahedronGeometry args={[0.035, 0]} />
            <meshStandardMaterial color="#a5f3fc" emissive="#06b6d4" emissiveIntensity={1.6} />
          </mesh>
        ))}

        {/* Topeng arang gelap + 2 tanduk kecil + mata & mulut cyan */}
        <mesh position={[0, 0.06, 0.18]}>
          <boxGeometry args={[0.26, 0.24, 0.06]} />
          <meshStandardMaterial color="#1c1917" roughness={0.85} />
        </mesh>
        {[-0.1, 0.1].map((hx, i) => (
          <mesh key={i} position={[hx, 0.22, 0.18]} rotation={[0, 0, i === 0 ? 0.3 : -0.3]}>
            <coneGeometry args={[0.03, 0.1, 5]} />
            <meshStandardMaterial color="#1c1917" />
          </mesh>
        ))}
        {[-0.065, 0.065].map((ex, i) => (
          <mesh key={i} position={[ex, 0.09, 0.215]}>
            <boxGeometry args={[0.06, 0.035, 0.02]} />
            <meshStandardMaterial color="#a5f3fc" emissive="#06b6d4" emissiveIntensity={1.6} />
          </mesh>
        ))}
        <mesh position={[0, -0.01, 0.215]}>
          <boxGeometry args={[0.12, 0.03, 0.02]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={1.4} />
        </mesh>
      </group>
    </group>
  );
};
