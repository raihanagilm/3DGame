import React, { useMemo } from 'react';
import type { AssetPlacement } from '../street/StreetElements';
import { getShopSignTexture, getShopWindowTexture } from '../street/textures';

export const Indomaret: React.FC<AssetPlacement> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const sign = useMemo(
    () =>
      getShopSignTexture(
        'INDOMARET',
        'MUDAH & HEMAT',
        '#FFFFFF',
        ['#DC2626', '#2563EB', '#FACC15'],
        '#1E3A8A'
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
      <mesh position={[0, 1.9, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.95, 3.56, 2.15]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.7} />
      </mesh>
      <mesh position={[0, 3.74, 0]} castShadow>
        <boxGeometry args={[3.1, 0.16, 2.3]} />
        <meshStandardMaterial color="#1E3A8A" roughness={0.5} />
      </mesh>
      <mesh position={[0, 2.14, 1.26]} castShadow>
        <boxGeometry args={[3.04, 0.56, 0.36]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.4} />
      </mesh>
      <mesh position={[0, 2.14, 1.45]}>
        <planeGeometry args={[2.92, 0.5]} />
        <meshBasicMaterial map={sign} />
      </mesh>
      <mesh position={[0, 1.84, 1.32]}>
        <boxGeometry args={[2.7, 0.04, 0.06]} />
        <meshStandardMaterial color="#FFFFFF" emissive="#E0F2FE" emissiveIntensity={1.6} />
      </mesh>
      <mesh position={[-0.55, 0.96, 1.09]}>
        <planeGeometry args={[1.6, 1.52]} />
        <meshStandardMaterial map={win} roughness={0.18} />
      </mesh>
      <mesh position={[0.78, 0.96, 1.09]}>
        <planeGeometry args={[0.88, 1.52]} />
        <meshStandardMaterial color="#1E3A8A" roughness={0.3} />
      </mesh>
      <mesh position={[0.78, 0.96, 1.1]}>
        <planeGeometry args={[0.74, 1.4]} />
        <meshStandardMaterial color="#BAE6FD" roughness={0.12} />
      </mesh>
      <mesh position={[0.78, 0.13, 1.34]}>
        <boxGeometry args={[0.72, 0.02, 0.34]} />
        <meshStandardMaterial color="#DC2626" roughness={0.8} />
      </mesh>
      <mesh position={[-1.34, 1.05, 1.34]} castShadow>
        <boxGeometry args={[0.14, 1.9, 0.14]} />
        <meshStandardMaterial color="#2563EB" roughness={0.5} />
      </mesh>
      <mesh position={[-0.88, 0.4, 1.36]} castShadow>
        <boxGeometry args={[0.64, 0.56, 0.36]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.35} />
      </mesh>
      <mesh position={[1.22, 0.65, 1.3]} castShadow>
        <boxGeometry args={[0.42, 1.05, 0.32]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.4} />
      </mesh>
      <mesh position={[1.22, 0.85, 1.47]}>
        <boxGeometry args={[0.24, 0.2, 0.02]} />
        <meshBasicMaterial color="#38BDF8" />
      </mesh>
      <mesh position={[-0.2, 0.34, 1.44]} castShadow>
        <cylinderGeometry args={[0.14, 0.12, 0.48, 14]} />
        <meshStandardMaterial color="#2563EB" roughness={0.5} />
      </mesh>
      <mesh position={[-0.6, 3.98, -0.3]} castShadow>
        <cylinderGeometry args={[0.28, 0.28, 0.52, 16]} />
        <meshStandardMaterial color="#0284C7" roughness={0.35} />
      </mesh>
      <mesh position={[0.6, 3.9, 0.2]} castShadow>
        <boxGeometry args={[0.5, 0.32, 0.32]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.5} />
      </mesh>
    </group>
  );
};
