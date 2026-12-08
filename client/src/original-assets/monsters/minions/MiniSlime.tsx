import React from 'react';
import type { MonsterProps } from '../SlimeMonster';

export const MiniSlime: React.FC<MonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const squash = 1 + Math.sin(animPhase * 2.6) * 0.08;
  const stretch = 1 / Math.sqrt(squash);

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={[stretch, squash, stretch]}>
      {/* Bodi kubus-jelly cyan-tosca */}
      <mesh position={[0, 0.28, 0]} castShadow>
        <boxGeometry args={[0.48, 0.44, 0.44]} />
        <meshPhysicalMaterial color="#06b6d4" transparent opacity={0.74} roughness={0.08} clearcoat={1} />
      </mesh>
      {/* Inti kristal & 3 gelembung di dalam */}
      <mesh position={[0, 0.26, -0.02]}>
        <octahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial color="#0e7490" />
      </mesh>
      {[
        [-0.14, 0.38, 0.1],
        [0.15, 0.2, -0.08],
        [0.08, 0.42, 0.12],
      ].map(([bx = 0, by = 0, bz = 0], i) => (
        <mesh key={i} position={[bx, by, bz]}>
          <sphereGeometry args={[0.035, 8, 8]} />
          <meshStandardMaterial color="#a5f3fc" emissive="#22d3ee" emissiveIntensity={0.6} />
        </mesh>
      ))}

      {/* 6 tetesan jelly di dasar */}
      {[0, 1.05, 2.1, 3.14, 4.2, 5.25].map((ang, i) => (
        <mesh key={i} position={[Math.cos(ang) * 0.26, 0.04, Math.sin(ang) * 0.24]}>
          <sphereGeometry args={[0.055, 8, 8]} />
          <meshPhysicalMaterial color="#06b6d4" transparent opacity={0.82} roughness={0.1} clearcoat={1} />
        </mesh>
      ))}

      {/* Helm pekerja kuning detail (kubah + pinggiran + tali + lampu) */}
      <mesh position={[0, 0.52, 0]} castShadow>
        <sphereGeometry args={[0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#facc15" roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.52, 0.05]}>
        <cylinderGeometry args={[0.23, 0.23, 0.035, 14]} />
        <meshStandardMaterial color="#eab308" />
      </mesh>
      <mesh position={[0, 0.59, 0.2]}>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={1.5} />
      </mesh>

      {/* Soket mata berlapis + alis galak */}
      <group position={[0, 0.32, 0.23]}>
        <mesh>
          <torusGeometry args={[0.1, 0.02, 8, 16]} />
          <meshStandardMaterial color="#0e7490" />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.092, 12, 12]} />
          <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={0.85} />
        </mesh>
        <mesh position={[0, 0, 0.085]}>
          <boxGeometry args={[0.025, 0.09, 0.02]} />
          <meshStandardMaterial color="#090d16" />
        </mesh>
        <mesh position={[0.025, 0.03, 0.088]}>
          <sphereGeometry args={[0.015, 6, 6]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      </group>

      {/* Mulut bergigi 2 taring */}
      <mesh position={[0, 0.15, 0.225]}>
        <boxGeometry args={[0.2, 0.055, 0.03]} />
        <meshStandardMaterial color="#090d16" />
      </mesh>
      {[-0.06, 0.06].map((fx, i) => (
        <mesh key={i} position={[fx, 0.165, 0.24]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.016, 0.04, 5]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}

      {/* 2 tangan kecil + kunci pas */}
      {[-0.28, 0.28].map((ax, i) => (
        <mesh key={i} position={[ax, 0.22, 0.08]} rotation={[0.4, 0, i === 0 ? 0.3 : -0.3]}>
          <capsuleGeometry args={[0.045, 0.12, 6, 8]} />
          <meshPhysicalMaterial color="#22d3ee" transparent opacity={0.85} />
        </mesh>
      ))}
      <mesh position={[-0.31, 0.18, 0.2]} rotation={[0.3, 0, 0.2]}>
        <boxGeometry args={[0.04, 0.18, 0.02]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.25} />
      </mesh>
    </group>
  );
};
