import React from 'react';
import { TEN_WORKERS } from './workerCatalog';
import { StylizedPerson } from '../StylizedPerson';

const spec = TEN_WORKERS.find((c) => c.id === 'penjaga-madura')!;

export const PenjagaMadura: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = ({ position = [0, 0, 0], rotationY = 0, wavePhase = 0 }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <StylizedPerson spec={spec} wavePhase={wavePhase} />
    {/* Kalkulator hitam di tangan kanan */}
    <mesh position={[-0.35, 0.62, 0.16]} rotation={[0.35, 0.2, 0]}>
      <boxGeometry args={[0.14, 0.18, 0.03]} />
      <meshStandardMaterial color="#1e293b" />
    </mesh>
    <mesh position={[-0.35, 0.66, 0.18]} rotation={[0.35, 0.2, 0]}>
      <planeGeometry args={[0.1, 0.05]} />
      <meshStandardMaterial color="#94a3b8" />
    </mesh>
  </group>
);
