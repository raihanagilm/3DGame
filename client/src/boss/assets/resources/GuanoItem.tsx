import React from 'react';
import type { ResourceItemProps } from './SlimeGelItem';

// Guano: sumber daya khas Gua Seribu Sayap (wilayah Bat), pupuk kaya nutrisi.
export const GuanoItem: React.FC<ResourceItemProps> = ({ position = [0, 0, 0], rotationY = 0, scale = 1 }) => (
  <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
    {/* Karung pupuk */}
    <mesh position={[0, 0.16, 0]} castShadow>
      <cylinderGeometry args={[0.13, 0.17, 0.3, 10]} />
      <meshStandardMaterial color="#a16207" roughness={0.95} />
    </mesh>
    <mesh position={[0, 0.33, 0]}>
      <torusGeometry args={[0.1, 0.02, 6, 12]} />
      <meshStandardMaterial color="#713f12" roughness={0.9} />
    </mesh>
    {/* Isi guano tampak di mulut karung */}
    <mesh position={[0, 0.3, 0]}>
      <sphereGeometry args={[0.11, 10, 8]} />
      <meshStandardMaterial color="#44403c" roughness={1} />
    </mesh>
    {/* Label daun pada karung */}
    <mesh position={[0, 0.17, 0.165]} rotation={[0.4, 0, 0.6]}>
      <coneGeometry args={[0.045, 0.12, 5]} />
      <meshStandardMaterial color="#4d7c0f" roughness={0.8} />
    </mesh>
    {/* Tumpahan butiran */}
    {[0.2, 0.26, -0.18].map((x, i) => (
      <mesh key={i} position={[x, 0.03, 0.1 - i * 0.07]}>
        <sphereGeometry args={[0.035, 7, 7]} />
        <meshStandardMaterial color="#57534e" roughness={1} />
      </mesh>
    ))}
  </group>
);
