import React from 'react';
import { TEN_WORKERS } from './workerCatalog';
import { StylizedPerson } from '../StylizedPerson';

const spec = TEN_WORKERS.find((c) => c.id === 'petugas-laundry')!;

export const PetugasLaundry: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = ({ position = [0, 0, 0], rotationY = 0, wavePhase = 0 }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <StylizedPerson spec={spec} wavePhase={wavePhase} />
    {/* Celemek putih & tumpukan kain lipat warna-warni */}
    <mesh position={[0, 0.66, 0.25]}>
      <boxGeometry args={[0.28, 0.34, 0.03]} />
      <meshStandardMaterial color="#ffffff" />
    </mesh>
    <group position={[-0.36, 0.62, 0.15]}>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[0.18, 0.06, 0.16]} />
        <meshStandardMaterial color="#f472b6" />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[0.17, 0.06, 0.15]} />
        <meshStandardMaterial color="#facc15" />
      </mesh>
    </group>
  </group>
);
