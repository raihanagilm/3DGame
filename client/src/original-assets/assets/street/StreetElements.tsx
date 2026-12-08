import React, { useMemo } from 'react';
import { getRoadTexture } from './textures';

export interface AssetPlacement {
  position?: [number, number, number];
  rotationY?: number;
}

export const KanstinCurb: React.FC<{ z: number; length?: number }> = ({
  z,
  length = 24,
}) => {
  const count = Math.floor(length / 0.8);
  const startX = -((count - 1) * 0.8) / 2;
  return (
    <group position={[0, 0.06, z]}>
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i} position={[startX + i * 0.8, 0, 0]} receiveShadow>
          <boxGeometry args={[0.78, 0.12, 0.22]} />
          <meshStandardMaterial color={i % 2 === 0 ? '#F8FAFC' : '#1E293B'} roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
};

export const StreetLamp: React.FC<AssetPlacement> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 1.8, 0]} castShadow>
      <cylinderGeometry args={[0.06, 0.08, 3.6, 12]} />
      <meshStandardMaterial color="#64748B" roughness={0.7} />
    </mesh>
    <mesh position={[0, 3.5, 0.32]} rotation={[0.2, 0, 0]} castShadow>
      <boxGeometry args={[0.08, 0.08, 0.72]} />
      <meshStandardMaterial color="#475569" roughness={0.6} />
    </mesh>
    <mesh position={[0, 3.42, 0.62]}>
      <boxGeometry args={[0.24, 0.07, 0.16]} />
      <meshStandardMaterial color="#FEF08A" emissive="#FDE047" emissiveIntensity={1.2} />
    </mesh>
  </group>
);

export const AsphaltRoad: React.FC<{ z: number; width?: number; depth?: number }> = ({
  z,
  width = 26,
  depth = 2.8,
}) => {
  const roadTex = useMemo(() => getRoadTexture(), []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, z]} receiveShadow>
      <planeGeometry args={[width, depth]} />
      <meshStandardMaterial map={roadTex} roughness={0.88} />
    </mesh>
  );
};
