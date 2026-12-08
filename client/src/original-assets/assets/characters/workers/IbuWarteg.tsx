import React from 'react';
import { TEN_WORKERS } from './workerCatalog';
import { StylizedPerson } from '../StylizedPerson';

const spec = TEN_WORKERS.find((c) => c.id === 'ibu-warteg')!;

export const IbuWarteg: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = ({ position = [0, 0, 0], rotationY = 0, wavePhase = 0 }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <StylizedPerson spec={spec} wavePhase={wavePhase} />
    {/* Celemek kuning & centong sayur perak */}
    <mesh position={[0, 0.64, 0.25]}>
      <boxGeometry args={[0.28, 0.34, 0.03]} />
      <meshStandardMaterial color="#f59e0b" />
    </mesh>
    <mesh position={[-0.35, 0.66, 0.16]} rotation={[0.3, 0, 0]}>
      <cylinderGeometry args={[0.015, 0.015, 0.26, 8]} />
      <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.2} />
    </mesh>
  </group>
);
