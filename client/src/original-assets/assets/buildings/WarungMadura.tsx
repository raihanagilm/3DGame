import React, { useMemo } from 'react';
import type { AssetPlacement } from '../street/StreetElements';
import { getShopSignTexture, getShopWindowTexture } from '../street/textures';

export const WarungMadura: React.FC<AssetPlacement> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const sign = useMemo(
    () =>
      getShopSignTexture(
        'WARUNG MADURA',
        'BUKA 24 JAM',
        '#15803D',
        ['#FACC15', '#FFFFFF'],
        '#FEF08A'
      ),
    []
  );
  const win = useMemo(() => getShopWindowTexture('general'), []);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.06, 0.22]} receiveShadow castShadow>
        <boxGeometry args={[3.15, 0.12, 2.85]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.15, -0.05]} castShadow receiveShadow>
        <boxGeometry args={[2.9, 2.06, 2.0]} />
        <meshStandardMaterial color="#DCFCE7" roughness={0.75} />
      </mesh>
      <mesh position={[0, 2.38, -0.08]} rotation={[0.16, 0, 0]} castShadow>
        <boxGeometry args={[3.18, 0.1, 2.3]} />
        <meshStandardMaterial color="#15803D" roughness={0.55} metalness={0.25} />
      </mesh>
      {[-1.36, 1.36].map((px) => (
        <mesh key={px} position={[px, 1.15, 1.25]} castShadow>
          <cylinderGeometry args={[0.055, 0.055, 2.18, 10]} />
          <meshStandardMaterial color="#16A34A" roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 2.08, 1.24]} castShadow>
        <boxGeometry args={[2.86, 0.48, 0.12]} />
        <meshStandardMaterial color="#15803D" roughness={0.5} />
      </mesh>
      <mesh position={[0, 2.08, 1.31]}>
        <planeGeometry args={[2.76, 0.42]} />
        <meshBasicMaterial map={sign} />
      </mesh>
      <mesh position={[-0.2, 0.88, 1.05]} castShadow>
        <boxGeometry args={[1.85, 1.25, 0.34]} />
        <meshStandardMaterial map={win} roughness={0.25} />
      </mesh>
      {[-0.95, -0.62, -0.28, 0.06, 0.4].map((sx, i) => (
        <mesh key={i} position={[sx, 1.56, 1.26]}>
          <boxGeometry args={[0.15, 0.45, 0.04]} />
          <meshStandardMaterial
            color={['#EF4444', '#FACC15', '#3B82F6', '#EC4899', '#22C55E'][i]}
          />
        </mesh>
      ))}
      <mesh position={[-1.12, 0.56, 1.4]} castShadow>
        <boxGeometry args={[0.38, 0.96, 0.34]} />
        <meshStandardMaterial color="#EF4444" roughness={0.4} />
      </mesh>
      <mesh position={[-1.12, 0.78, 1.58]}>
        <boxGeometry args={[0.24, 0.2, 0.03]} />
        <meshStandardMaterial color="#FEF08A" />
      </mesh>
      {[0.82, 1.14].map((x) => (
        <mesh key={x} position={[x, 0.3, 1.4]} castShadow>
          <cylinderGeometry args={[0.13, 0.13, 0.42, 14]} />
          <meshStandardMaterial color="#0EA5E9" roughness={0.25} />
        </mesh>
      ))}
      {[0.46, 0.78].map((x, idx) => (
        <mesh key={idx} position={[x, 0.25, 1.6]} castShadow>
          <sphereGeometry args={[0.14, 14, 14]} />
          <meshStandardMaterial color="#4ADE80" roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
};
