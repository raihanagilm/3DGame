import React from 'react';
import { TEN_WORKERS } from './workerCatalog';
import { StylizedPerson } from '../StylizedPerson';

const spec = TEN_WORKERS.find((c) => c.id === 'abang-bakso')!;

export const AbangBakso: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = ({ position = [0, 0, 0], rotationY = 0, wavePhase = 0 }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <StylizedPerson spec={spec} wavePhase={wavePhase} />
    {/* Celemek merah & mangkok bakso putih */}
    <mesh position={[0, 0.65, 0.25]}>
      <boxGeometry args={[0.3, 0.36, 0.03]} />
      <meshStandardMaterial color="#dc2626" />
    </mesh>
    <mesh position={[-0.36, 0.62, 0.18]}>
      <cylinderGeometry args={[0.1, 0.06, 0.08, 12]} />
      <meshStandardMaterial color="#ffffff" />
    </mesh>
  </group>
);
