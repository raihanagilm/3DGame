import React, { useMemo } from 'react';
import type { AssetPlacement } from '../street/StreetElements';
import { getShopSignTexture, getShopWindowTexture } from '../street/textures';

export const Alfamart: React.FC<AssetPlacement> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const sign = useMemo(
    () =>
      getShopSignTexture(
        'ALFAMART',
        'BELANJA PUAS',
        '#DC2626',
        ['#FACC15', '#2563EB', '#FFFFFF'],
        '#FFFFFF'
      ),
    []
  );
  const win = useMemo(() => getShopWindowTexture('minimarket'), []);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.06, 0.22]} receiveShadow castShadow>
        <boxGeometry args={[3.15, 0.12, 2.85]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.85, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.95, 3.46, 2.15]} />
        <meshStandardMaterial color="#FEF3C7" roughness={0.72} />
      </mesh>
      <mesh position={[0, 3.68, 0.15]} rotation={[0.08, 0, 0]} castShadow>
        <boxGeometry args={[3.15, 0.18, 2.55]} />
        <meshStandardMaterial color="#DC2626" roughness={0.55} />
      </mesh>
      <mesh position={[0, 2.48, 1.32]} castShadow>
        <boxGeometry args={[2.95, 0.12, 0.5]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.6} />
      </mesh>
      <mesh position={[0, 2.74, 1.54]}>
        <boxGeometry args={[2.9, 0.05, 0.05]} />
        <meshStandardMaterial color="#334155" roughness={0.5} />
      </mesh>
      {[-0.75, 0.75].map((wx) => (
        <mesh key={wx} position={[wx, 3.05, 1.09]}>
          <planeGeometry args={[0.72, 0.68]} />
          <meshStandardMaterial color="#BAE6FD" roughness={0.18} />
        </mesh>
      ))}
      <mesh position={[0, 2.14, 1.24]} castShadow>
        <boxGeometry args={[3.02, 0.56, 0.3]} />
        <meshStandardMaterial color="#DC2626" roughness={0.45} />
      </mesh>
      <mesh position={[0, 2.14, 1.4]}>
        <planeGeometry args={[2.9, 0.5]} />
        <meshBasicMaterial map={sign} />
      </mesh>
      <mesh position={[0, 1.84, 1.32]}>
        <boxGeometry args={[2.7, 0.04, 0.06]} />
        <meshStandardMaterial color="#FFFFFF" emissive="#FEF08A" emissiveIntensity={1.5} />
      </mesh>
      {[-1.32, 1.32].map((cx) => (
        <mesh key={cx} position={[cx, 1.05, 1.36]} castShadow>
          <cylinderGeometry args={[0.08, 0.08, 1.9, 12]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.45} />
        </mesh>
      ))}
      <mesh position={[-0.4, 0.96, 1.09]}>
        <planeGeometry args={[1.55, 1.48]} />
        <meshStandardMaterial map={win} roughness={0.2} />
      </mesh>
      <mesh position={[-0.78, 0.75, 1.1]}>
        <planeGeometry args={[0.42, 0.55]} />
        <meshBasicMaterial color="#FACC15" />
      </mesh>
      <mesh position={[0.85, 0.96, 1.09]}>
        <planeGeometry args={[0.72, 1.48]} />
        <meshStandardMaterial color="#93C5FD" roughness={0.15} />
      </mesh>
      <mesh position={[0.38, 0.44, 1.3]} castShadow>
        <boxGeometry args={[0.2, 0.62, 0.2]} />
        <meshStandardMaterial color="#E0F2FE" transparent opacity={0.75} />
      </mesh>
      <mesh position={[0.92, 0.38, 1.38]} castShadow>
        <boxGeometry args={[0.64, 0.55, 0.36]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.35} />
      </mesh>
      <mesh position={[-0.95, 1.28, 1.45]} castShadow>
        <coneGeometry args={[0.48, 0.25, 12]} />
        <meshStandardMaterial color="#EF4444" roughness={0.5} />
      </mesh>
      <mesh position={[-0.95, 0.65, 1.45]}>
        <cylinderGeometry args={[0.03, 0.03, 1.15, 8]} />
        <meshStandardMaterial color="#64748B" />
      </mesh>
    </group>
  );
};
