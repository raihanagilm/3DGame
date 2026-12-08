import React from 'react';
import type { ResourceItemProps } from './SlimeGelItem';

// Bara Abadi: sumber daya khas Kawah Tanah Merah (wilayah Fire), tak pernah padam.
export const EternalEmberItem: React.FC<ResourceItemProps> = ({ position = [0, 0, 0], rotationY = 0, phase = 0, scale = 1 }) => {
  const flicker = 1 + Math.sin(phase * 6) * 0.1;
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Wadah batu obsidian */}
      <mesh position={[0, 0.05, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.14, 0.1, 8]} />
        <meshStandardMaterial color="#1c1917" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.18, 0]} scale={flicker} castShadow>
        <dodecahedronGeometry args={[0.13, 0]} />
        <meshStandardMaterial color="#7c2d12" emissive="#ea580c" emissiveIntensity={1.9} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.3, 0]}>
        <coneGeometry args={[0.05, 0.18 + Math.sin(phase * 7) * 0.03, 6]} />
        <meshStandardMaterial color="#facc15" emissive="#f97316" emissiveIntensity={2} transparent opacity={0.95} />
      </mesh>
      {[0.5, 2.4, 4.3].map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * 0.16, 0.3 + Math.sin(phase * 4 + i * 2) * 0.05, Math.sin(a) * 0.16]}>
          <octahedronGeometry args={[0.025, 0]} />
          <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={2} />
        </mesh>
      ))}
    </group>
  );
};
