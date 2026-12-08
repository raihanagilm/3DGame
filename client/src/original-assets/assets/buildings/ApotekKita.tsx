import React, { useMemo } from 'react';
import type { AssetPlacement } from '../street/StreetElements';
import { getShopSignTexture, getShopWindowTexture } from '../street/textures';

export const ApotekKita: React.FC<AssetPlacement> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const sign = useMemo(
    () =>
      getShopSignTexture(
        'APOTEK KITA',
        'BUKA 24 JAM',
        '#FFFFFF',
        ['#10B981', '#14B8A6'],
        '#0F766E'
      ),
    []
  );
  const win = useMemo(() => getShopWindowTexture('pharmacy'), []);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.06, 0.22]} receiveShadow castShadow>
        <boxGeometry args={[3.15, 0.12, 2.85]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.9, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.95, 3.56, 2.15]} />
        <meshStandardMaterial color="#F0FDF4" roughness={0.65} />
      </mesh>
      <mesh position={[0, 3.74, 0]} castShadow>
        <boxGeometry args={[3.08, 0.16, 2.28]} />
        <meshStandardMaterial color="#0D9488" roughness={0.5} />
      </mesh>
      {[2.75, 2.95, 3.15, 3.35].map((ly) => (
        <mesh key={ly} position={[0, ly, 1.13]} castShadow>
          <boxGeometry args={[2.6, 0.05, 0.14]} />
          <meshStandardMaterial color="#14B8A6" roughness={0.45} />
        </mesh>
      ))}
      <mesh position={[0, 1.88, 1.32]} castShadow>
        <boxGeometry args={[2.95, 0.14, 0.56]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.8, 1.32]}>
        <boxGeometry args={[2.7, 0.04, 0.06]} />
        <meshStandardMaterial color="#FFFFFF" emissive="#CCFBF1" emissiveIntensity={1.7} />
      </mesh>
      <mesh position={[0, 2.22, 1.15]} castShadow>
        <boxGeometry args={[2.86, 0.5, 0.14]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.4} />
      </mesh>
      <mesh position={[0, 2.22, 1.23]}>
        <planeGeometry args={[2.76, 0.45]} />
        <meshBasicMaterial map={sign} />
      </mesh>
      <group position={[1.28, 1.68, 1.38]} rotation={[0, Math.PI / 2, 0]}>
        <mesh>
          <boxGeometry args={[0.42, 0.14, 0.1]} />
          <meshStandardMaterial color="#10B981" emissive="#10B981" emissiveIntensity={1.5} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.14, 0.42, 0.1]} />
          <meshStandardMaterial color="#10B981" emissive="#10B981" emissiveIntensity={1.5} />
        </mesh>
      </group>
      <mesh position={[-0.38, 0.96, 1.09]}>
        <planeGeometry args={[1.52, 1.4]} />
        <meshStandardMaterial map={win} roughness={0.2} />
      </mesh>
      <mesh position={[0.8, 0.94, 1.09]}>
        <planeGeometry args={[0.72, 1.44]} />
        <meshStandardMaterial color="#CCFBF1" roughness={0.15} />
      </mesh>
      <mesh position={[0.8, 0.94, 1.1]}>
        <planeGeometry args={[0.7, 0.08]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>
    </group>
  );
};
