import React, { useMemo } from 'react';
import { getBarkTexture } from './natureTextures';

export interface ParkTreeProps {
  position?: [number, number, number];
  scale?: number;
  variant?: 'ketapang' | 'pine' | 'round';
  withPlanter?: boolean;
}

const KETAPANG_CLUSTERS: Array<[number, number, number, number, string]> = [
  [0, 2.55, 0, 0.85, '#15803D'],
  [-0.92, 2.42, 0.28, 0.66, '#16A34A'],
  [0.92, 2.45, -0.22, 0.66, '#16A34A'],
  [0.24, 2.45, 0.82, 0.6, '#22C55E'],
  [-0.25, 2.45, -0.82, 0.6, '#15803D'],
  [-0.52, 3.12, 0.18, 0.62, '#22C55E'],
  [0.54, 3.14, -0.14, 0.6, '#4ADE80'],
  [0, 3.58, 0, 0.56, '#4ADE80'],
];

const ROUND_CLUSTERS: Array<[number, number, number, number, string]> = [
  [0, 2.75, 0, 0.9, '#16A34A'],
  [-0.72, 2.62, 0.35, 0.65, '#22C55E'],
  [0.74, 2.65, -0.3, 0.65, '#15803D'],
  [0.2, 2.7, 0.72, 0.62, '#4ADE80'],
  [-0.25, 2.7, -0.7, 0.62, '#15803D'],
  [-0.38, 3.35, 0.18, 0.58, '#4ADE80'],
  [0.42, 3.32, -0.15, 0.56, '#22C55E'],
  [0, 3.72, 0, 0.5, '#4ADE80'],
];

export const ParkTree: React.FC<ParkTreeProps> = ({
  position = [0, 0, 0],
  scale = 1,
  variant = 'round',
  withPlanter = false,
}) => {
  const barkTex = useMemo(() => getBarkTexture(), []);

  return (
    <group position={position} scale={[scale, scale, scale]}>
      {withPlanter && (
        <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.92, 0.28, 0.92]} />
          <meshStandardMaterial color="#94A3B8" roughness={0.85} />
        </mesh>
      )}

      {/* Flared Root Base + Sturdy Tapered Trunk */}
      <mesh position={[0, 0.18, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.36, 0.36, 12]} />
        <meshStandardMaterial map={barkTex} roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.32, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.22, 2.28, 14]} />
        <meshStandardMaterial map={barkTex} roughness={0.9} />
      </mesh>

      {/* Forked Wooden Branches */}
      {variant !== 'pine' && (
        <group>
          <mesh position={[-0.42, 2.08, 0.14]} rotation={[0.18, 0, 0.68]} castShadow>
            <cylinderGeometry args={[0.06, 0.1, 0.95, 10]} />
            <meshStandardMaterial map={barkTex} roughness={0.9} />
          </mesh>
          <mesh position={[0.44, 2.12, -0.14]} rotation={[-0.15, 0, -0.65]} castShadow>
            <cylinderGeometry args={[0.06, 0.1, 0.92, 10]} />
            <meshStandardMaterial map={barkTex} roughness={0.9} />
          </mesh>
        </group>
      )}

      {variant === 'pine' && (
        <group>
          {[
            { y: 2.05, r: 1.25, h: 1.15, c: '#14532D' },
            { y: 2.75, r: 1.02, h: 1.05, c: '#15803D' },
            { y: 3.42, r: 0.78, h: 0.95, c: '#16A34A' },
            { y: 4.05, r: 0.52, h: 0.85, c: '#22C55E' },
          ].map((tier, idx) => (
            <mesh key={idx} position={[0, tier.y, 0]} castShadow>
              <coneGeometry args={[tier.r, tier.h, 14]} />
              <meshStandardMaterial color={tier.c} roughness={0.78} />
            </mesh>
          ))}
        </group>
      )}

      {(variant === 'ketapang' || variant === 'round') &&
        (variant === 'ketapang' ? KETAPANG_CLUSTERS : ROUND_CLUSTERS).map(
          ([x, y, z, r, c], idx) => (
            <mesh
              key={idx}
              position={[x, y, z]}
              scale={variant === 'ketapang' ? [1.28, 0.72, 1.28] : [1.06, 0.92, 1.06]}
              castShadow
            >
              <sphereGeometry args={[r, 16, 14]} />
              <meshStandardMaterial color={c} roughness={0.75} />
            </mesh>
          )
        )}
    </group>
  );
};
