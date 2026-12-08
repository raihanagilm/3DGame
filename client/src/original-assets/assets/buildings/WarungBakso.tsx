import React, { useMemo } from 'react';
import type { AssetPlacement } from '../street/StreetElements';
import { getShopSignTexture } from '../street/textures';

export const WarungBakso: React.FC<AssetPlacement> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const sign = useMemo(
    () =>
      getShopSignTexture(
        'BAKSO & MIE AYAM',
        'ENAK & MANTAP',
        '#DC2626',
        ['#FACC15', '#FFFFFF'],
        '#FEF08A'
      ),
    []
  );

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.06, 0.22]} receiveShadow castShadow>
        <boxGeometry args={[3.15, 0.12, 2.85]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.95, 2.06, 2.1]} />
        <meshStandardMaterial color="#FEF2F2" roughness={0.75} />
      </mesh>
      <mesh position={[0, 2.55, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[2.22, 0.85, 4]} />
        <meshStandardMaterial color="#B91C1C" roughness={0.65} />
      </mesh>
      <mesh position={[0, 2.02, 1.34]} castShadow>
        <boxGeometry args={[2.86, 0.46, 0.12]} />
        <meshStandardMaterial color="#DC2626" roughness={0.5} />
      </mesh>
      <mesh position={[0, 2.02, 1.41]}>
        <planeGeometry args={[2.76, 0.41]} />
        <meshBasicMaterial map={sign} />
      </mesh>
      <mesh position={[0.1, 0.9, 1.07]}>
        <planeGeometry args={[2.3, 1.45]} />
        <meshStandardMaterial color="#FDE68A" roughness={0.4} />
      </mesh>
      <mesh position={[0.3, 1.5, 1.25]}>
        <sphereGeometry args={[0.08, 12, 12]} />
        <meshStandardMaterial color="#FEF08A" emissive="#FACC15" emissiveIntensity={1.6} />
      </mesh>
      <group position={[-0.78, 0.12, 1.4]}>
        <mesh position={[0, 0.45, 0]} castShadow>
          <boxGeometry args={[0.92, 0.72, 0.48]} />
          <meshStandardMaterial color="#B45309" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.92, 0]} castShadow>
          <boxGeometry args={[0.92, 0.32, 0.46]} />
          <meshStandardMaterial color="#E0F2FE" transparent opacity={0.7} />
        </mesh>
        <mesh position={[0.22, 0.88, 0]} castShadow>
          <cylinderGeometry args={[0.15, 0.15, 0.24, 16]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.22} metalness={0.85} />
        </mesh>
        {[-0.32, 0.32].map((wx) => (
          <mesh key={wx} position={[wx, 0.12, 0.24]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.14, 0.14, 0.05, 14]} />
            <meshStandardMaterial color="#1E293B" />
          </mesh>
        ))}
      </group>
      {[0.65, 1.05].map((x) => (
        <mesh key={x} position={[x, 0.25, 1.44]} castShadow>
          <cylinderGeometry args={[0.14, 0.16, 0.3, 12]} />
          <meshStandardMaterial color="#EF4444" roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
};
