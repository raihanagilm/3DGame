import React from 'react';
import { TEN_WORKERS } from './workerCatalog';
import { StylizedPerson } from '../StylizedPerson';

const spec = TEN_WORKERS.find((c) => c.id === 'penjaga-konter')!;

export const PenjagaKonter: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = ({ position = [0, 0, 0], rotationY = 0, wavePhase = 0 }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <StylizedPerson spec={spec} wavePhase={wavePhase} />
    {/* Lanyard ID card & smartphone layar biru */}
    <mesh position={[0, 0.78, 0.25]}>
      <boxGeometry args={[0.08, 0.11, 0.02]} />
      <meshStandardMaterial color="#f97316" />
    </mesh>
    <mesh position={[-0.35, 0.64, 0.16]} rotation={[0.25, 0.2, 0]}>
      <boxGeometry args={[0.09, 0.16, 0.015]} />
      <meshStandardMaterial color="#0f172a" />
    </mesh>
    <mesh position={[-0.35, 0.64, 0.17]} rotation={[0.25, 0.2, 0]}>
      <planeGeometry args={[0.075, 0.13]} />
      <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.6} />
    </mesh>
  </group>
);
