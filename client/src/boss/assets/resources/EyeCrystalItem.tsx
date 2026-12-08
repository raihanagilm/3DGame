import React from 'react';
import type { ResourceItemProps } from './SlimeGelItem';

// Kristal Mata: sumber daya khas Gua Mata Satu (wilayah Cyclops).
export const EyeCrystalItem: React.FC<ResourceItemProps> = ({ position = [0, 0, 0], rotationY = 0, phase = 0, scale = 1 }) => (
  <group position={position} rotation={[0, rotationY + phase * 0.15, 0]} scale={scale}>
    <mesh position={[0, 0.2, 0]} castShadow>
      <octahedronGeometry args={[0.18, 0]} />
      <meshPhysicalMaterial color="#a855f7" roughness={0.1} clearcoat={1} transparent opacity={0.92} />
    </mesh>
    {/* Iris kristal di inti */}
    <mesh position={[0, 0.2, 0]}>
      <sphereGeometry args={[0.07, 12, 10]} />
      <meshStandardMaterial color="#dc2626" emissive="#991b1b" emissiveIntensity={0.9 + Math.sin(phase * 3) * 0.3} roughness={0.2} />
    </mesh>
    <mesh position={[0, 0.2, 0.05]}>
      <sphereGeometry args={[0.028, 8, 8]} />
      <meshBasicMaterial color="#090d16" />
    </mesh>
    {/* Pecahan pendamping */}
    {[-0.18, 0.19].map((x, i) => (
      <mesh key={i} position={[x, 0.07, 0.06 - i * 0.1]} rotation={[0.4, i, 0.3]}>
        <octahedronGeometry args={[0.06, 0]} />
        <meshPhysicalMaterial color="#c084fc" roughness={0.15} clearcoat={1} transparent opacity={0.9} />
      </mesh>
    ))}
  </group>
);
