import React from 'react';
import { TEN_WORKERS } from './workerCatalog';
import { StylizedPerson } from '../StylizedPerson';

const spec = TEN_WORKERS.find((c) => c.id === 'kapster-barber')!;

export const KapsterBarber: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = ({ position = [0, 0, 0], rotationY = 0, wavePhase = 0 }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <StylizedPerson spec={spec} wavePhase={wavePhase} />
    {/* Celemek kulit cokelat & gunting/sisir perak */}
    <mesh position={[0, 0.66, 0.25]}>
      <boxGeometry args={[0.3, 0.38, 0.03]} />
      <meshStandardMaterial color="#78350f" roughness={0.6} />
    </mesh>
    <mesh position={[-0.35, 0.64, 0.16]} rotation={[0.3, 0, 0]}>
      <boxGeometry args={[0.04, 0.16, 0.02]} />
      <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.2} />
    </mesh>
  </group>
);
