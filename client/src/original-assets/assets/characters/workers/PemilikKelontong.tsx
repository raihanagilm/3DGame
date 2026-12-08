import React from 'react';
import { TEN_WORKERS } from './workerCatalog';
import { StylizedPerson } from '../StylizedPerson';

const spec = TEN_WORKERS.find((c) => c.id === 'pemilik-kelontong')!;

export const PemilikKelontong: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = ({ position = [0, 0, 0], rotationY = 0, wavePhase = 0 }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <StylizedPerson spec={spec} wavePhase={wavePhase} />
    {/* Buku catatan kas toko */}
    <mesh position={[-0.36, 0.62, 0.16]} rotation={[0.2, 0.25, 0]}>
      <boxGeometry args={[0.16, 0.2, 0.03]} />
      <meshStandardMaterial color="#b45309" />
    </mesh>
  </group>
);
