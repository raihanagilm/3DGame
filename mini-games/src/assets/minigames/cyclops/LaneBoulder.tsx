import React from 'react';
import type { LaneIndex } from './CaveStalactite';

export interface LaneBoulderProps {
  laneIndex?: LaneIndex;
  position?: [number, number, number];
  /** Kemajuan lompatan Raka di atas batu ini (untuk skala bayangan) 0..1. */
  phase?: number;
  scale?: number;
}

// Batu rendah di jalur: rintangan lompat dalam Lari Gua 3-Jalur.
export const LaneBoulder: React.FC<LaneBoulderProps> = ({
  laneIndex = 0,
  position,
  scale = 1,
}) => {
  const pos = position ?? ([laneIndex * 1.1, 0, 0] as [number, number, number]);
  return (
    <group position={pos} scale={scale}>
      <mesh position={[0, 0.17, 0]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.34, 0]} />
        <meshStandardMaterial color="#6b7280" roughness={1} />
      </mesh>
      <mesh position={[0.2, 0.1, 0.14]} castShadow>
        <dodecahedronGeometry args={[0.17, 0]} />
        <meshStandardMaterial color="#78716c" roughness={1} />
      </mesh>
      {/* Lumut penanda sisi aman */}
      <mesh position={[-0.12, 0.4, 0.05]} scale={[1, 0.4, 1]}>
        <sphereGeometry args={[0.14, 8, 8]} />
        <meshStandardMaterial color="#4d7c0f" roughness={1} />
      </mesh>
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.42, 14]} />
        <meshBasicMaterial color="#0c0a09" transparent opacity={0.22} depthWrite={false} />
      </mesh>
    </group>
  );
};
