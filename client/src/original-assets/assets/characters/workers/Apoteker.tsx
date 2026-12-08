import React from 'react';
import { TEN_WORKERS } from './workerCatalog';
import { StylizedPerson } from '../StylizedPerson';

const spec = TEN_WORKERS.find((c) => c.id === 'apoteker')!;

export const Apoteker: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = ({ position = [0, 0, 0], rotationY = 0, wavePhase = 0 }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <StylizedPerson spec={spec} wavePhase={wavePhase} />
    {/* Pin palang hijau & papan klip resep */}
    <mesh position={[-0.14, 0.82, 0.25]}>
      <boxGeometry args={[0.08, 0.08, 0.02]} />
      <meshStandardMaterial color="#10b981" />
    </mesh>
    <mesh position={[-0.35, 0.62, 0.16]} rotation={[0.2, 0.3, 0]}>
      <boxGeometry args={[0.16, 0.22, 0.02]} />
      <meshStandardMaterial color="#0f766e" />
    </mesh>
  </group>
);
