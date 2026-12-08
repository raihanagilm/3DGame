import React from 'react';
import type { ResourceItemProps } from './SlimeGelItem';

// Batu Inti: sumber daya khas Tebing Batu Karang (wilayah Golem).
export const CoreStoneItem: React.FC<ResourceItemProps> = ({ position = [0, 0, 0], rotationY = 0, phase = 0, scale = 1 }) => (
  <group position={position} rotation={[0, rotationY + Math.sin(phase) * 0.05, 0]} scale={scale}>
    <mesh position={[0, 0.13, 0]} castShadow>
      <dodecahedronGeometry args={[0.19, 0]} />
      <meshStandardMaterial color="#475569" roughness={0.9} />
    </mesh>
    {/* Inti magma di celah batu */}
    <mesh position={[0, 0.15, 0.1]} rotation={[0.4, 0.3, 0]}>
      <boxGeometry args={[0.16, 0.05, 0.03]} />
      <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={1.5 + Math.sin(phase * 4) * 0.4} />
    </mesh>
    <mesh position={[0.08, 0.08, -0.1]} rotation={[-0.3, 0, 0.5]}>
      <boxGeometry args={[0.1, 0.04, 0.02]} />
      <meshStandardMaterial color="#facc15" emissive="#f97316" emissiveIntensity={1.2} />
    </mesh>
    <mesh position={[0.2, 0.04, 0.12]} castShadow>
      <dodecahedronGeometry args={[0.07, 0]} />
      <meshStandardMaterial color="#64748b" roughness={0.95} />
    </mesh>
  </group>
);
