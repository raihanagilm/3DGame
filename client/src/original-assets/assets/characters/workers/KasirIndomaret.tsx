import React from 'react';
import { TEN_WORKERS } from './workerCatalog';
import { StylizedPerson } from '../StylizedPerson';

const spec = TEN_WORKERS.find((c) => c.id === 'kasir-indomaret')!;

export const KasirIndomaret: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = ({ position = [0, 0, 0], rotationY = 0, wavePhase = 0 }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <StylizedPerson spec={spec} wavePhase={wavePhase} />
    {/* Name tag kuning & barcode scanner di tangan kanan */}
    <mesh position={[-0.14, 0.82, 0.25]}>
      <boxGeometry args={[0.1, 0.05, 0.02]} />
      <meshStandardMaterial color="#facc15" />
    </mesh>
    <mesh position={[-0.34, 0.62, 0.16]} rotation={[0.4, 0, 0]}>
      <boxGeometry args={[0.06, 0.14, 0.08]} />
      <meshStandardMaterial color="#1e293b" />
    </mesh>
  </group>
);
