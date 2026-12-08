import React, { useMemo } from 'react';
import type { AssetPlacement } from '../street/StreetElements';
import { getShopSignTexture, getShopWindowTexture } from '../street/textures';

export const WartegBahari: React.FC<AssetPlacement> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const sign = useMemo(
    () =>
      getShopSignTexture(
        'WARTEG BAHARI',
        'MASAKAN RUMAHAN',
        '#16A34A',
        ['#FACC15', '#DC2626'],
        '#FFFFFF'
      ),
    []
  );
  const win = useMemo(() => getShopWindowTexture('warteg'), []);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.06, 0.22]} receiveShadow castShadow>
        <boxGeometry args={[3.15, 0.12, 2.85]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.95, 2.06, 2.1]} />
        <meshStandardMaterial color="#FEF9C3" roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.46, 1.06]}>
        <planeGeometry args={[2.94, 0.72]} />
        <meshStandardMaterial color="#16A34A" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.84, 1.06]}>
        <planeGeometry args={[2.94, 0.08]} />
        <meshBasicMaterial color="#DC2626" />
      </mesh>
      <mesh position={[0, 2.38, -0.1]} rotation={[0.14, 0, 0]} castShadow>
        <boxGeometry args={[3.16, 0.12, 2.25]} />
        <meshStandardMaterial color="#15803D" roughness={0.6} />
      </mesh>
      <mesh position={[0, 2.06, 1.24]} castShadow>
        <boxGeometry args={[2.86, 0.48, 0.12]} />
        <meshStandardMaterial color="#16A34A" roughness={0.45} />
      </mesh>
      <mesh position={[0, 2.06, 1.31]}>
        <planeGeometry args={[2.76, 0.42]} />
        <meshBasicMaterial map={sign} />
      </mesh>
      <mesh position={[-0.45, 1.05, 1.18]} rotation={[-0.12, 0, 0]} castShadow>
        <boxGeometry args={[1.45, 0.88, 0.36]} />
        <meshStandardMaterial map={win} roughness={0.22} />
      </mesh>
      <mesh position={[1.34, 1.08, 1.18]}>
        <boxGeometry args={[0.04, 1.25, 0.4]} />
        <meshStandardMaterial color="#BAE6FD" transparent opacity={0.55} />
      </mesh>
      <mesh position={[-1.12, 0.54, 1.4]} castShadow>
        <boxGeometry args={[0.32, 0.22, 0.28]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.2} />
      </mesh>
      <mesh position={[0.15, 0.28, 1.48]} castShadow>
        <boxGeometry args={[1.45, 0.34, 0.34]} />
        <meshStandardMaterial color="#FACC15" roughness={0.65} />
      </mesh>
    </group>
  );
};
