import React, { useMemo } from 'react';
import type { AssetPlacement } from '../street/StreetElements';
import { getShopSignTexture, getShopWindowTexture } from '../street/textures';

export const LaundryExpress: React.FC<AssetPlacement> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const sign = useMemo(
    () =>
      getShopSignTexture(
        'LAUNDRY EXPRESS',
        'CUCI KILAT',
        '#0284C7',
        ['#BAE6FD', '#FFFFFF'],
        '#FFFFFF'
      ),
    []
  );
  const win = useMemo(() => getShopWindowTexture('laundry'), []);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.06, 0.22]} receiveShadow castShadow>
        <boxGeometry args={[3.15, 0.12, 2.85]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.9, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.95, 3.56, 2.15]} />
        <meshStandardMaterial color="#E0F2FE" roughness={0.68} />
      </mesh>
      <mesh position={[0, 3.74, 0]} castShadow>
        <boxGeometry args={[3.08, 0.16, 2.28]} />
        <meshStandardMaterial color="#0284C7" roughness={0.5} />
      </mesh>
      <mesh position={[-0.7, 3.98, 0]} castShadow>
        <cylinderGeometry args={[0.25, 0.25, 0.45, 16]} />
        <meshStandardMaterial color="#0EA5E9" roughness={0.4} />
      </mesh>
      <mesh position={[0.7, 4.02, 0.2]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 0.5, 12]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.5} />
      </mesh>
      <mesh position={[-1.42, 2.25, 1.25]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.28, 0.28, 0.12, 20]} />
        <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={0.8} />
      </mesh>
      <mesh position={[0, 1.78, 1.32]} rotation={[0.26, 0, 0]} castShadow>
        <boxGeometry args={[2.9, 0.07, 0.62]} />
        <meshStandardMaterial color="#38BDF8" transparent opacity={0.82} roughness={0.2} />
      </mesh>
      <mesh position={[0, 2.14, 1.15]} castShadow>
        <boxGeometry args={[2.86, 0.52, 0.14]} />
        <meshStandardMaterial color="#0284C7" roughness={0.45} />
      </mesh>
      <mesh position={[0, 2.14, 1.23]}>
        <planeGeometry args={[2.76, 0.46]} />
        <meshBasicMaterial map={sign} />
      </mesh>
      <mesh position={[-0.42, 0.96, 1.09]}>
        <planeGeometry args={[1.5, 1.36]} />
        <meshStandardMaterial map={win} roughness={0.2} />
      </mesh>
      <mesh position={[0.8, 0.92, 1.09]}>
        <planeGeometry args={[0.72, 1.44]} />
        <meshStandardMaterial color="#BAE6FD" roughness={0.15} />
      </mesh>
      {[-0.95, 0.98].map((x, idx) => (
        <mesh key={idx} position={[x, 0.28, 1.38]} castShadow>
          <cylinderGeometry args={[0.2, 0.15, 0.36, 14]} />
          <meshStandardMaterial color={idx === 0 ? '#38BDF8' : '#FB7185'} roughness={0.55} />
        </mesh>
      ))}
    </group>
  );
};
