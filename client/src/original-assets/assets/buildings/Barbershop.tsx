import React, { useMemo } from 'react';
import type { AssetPlacement } from '../street/StreetElements';
import {
  getBrickTexture,
  getShopSignTexture,
  getStripedAwningTexture,
} from '../street/textures';

export const Barbershop: React.FC<AssetPlacement> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const sign = useMemo(
    () =>
      getShopSignTexture(
        'BARBERSHOP',
        'PANGKAS RAPI',
        '#0F172A',
        ['#DC2626', '#FFFFFF', '#2563EB'],
        '#F8FAFC'
      ),
    []
  );
  const brickTex = useMemo(() => getBrickTexture(), []);
  const stripeTex = useMemo(() => getStripedAwningTexture('#1E293B', '#F8FAFC'), []);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.06, 0.22]} receiveShadow castShadow>
        <boxGeometry args={[3.15, 0.12, 2.85]} />
        <meshStandardMaterial color="#64748B" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.9, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.95, 3.56, 2.15]} />
        <meshStandardMaterial map={brickTex} roughness={0.85} />
      </mesh>
      <mesh position={[0, 3.74, 0]} castShadow>
        <boxGeometry args={[3.08, 0.16, 2.28]} />
        <meshStandardMaterial color="#0F172A" roughness={0.6} />
      </mesh>
      {[-0.75, 0.75].map((wx) => (
        <mesh key={wx} position={[wx, 3.0, 1.09]}>
          <planeGeometry args={[0.72, 0.72]} />
          <meshStandardMaterial color="#FEF08A" roughness={0.25} />
        </mesh>
      ))}
      <mesh position={[0, 1.8, 1.3]} rotation={[0.3, 0, 0]} castShadow>
        <boxGeometry args={[2.86, 0.08, 0.56]} />
        <meshStandardMaterial map={stripeTex} roughness={0.65} />
      </mesh>
      <mesh position={[0, 2.16, 1.15]} castShadow>
        <boxGeometry args={[2.86, 0.5, 0.14]} />
        <meshStandardMaterial color="#0F172A" roughness={0.35} />
      </mesh>
      <mesh position={[0, 2.16, 1.23]}>
        <planeGeometry args={[2.76, 0.45]} />
        <meshBasicMaterial map={sign} />
      </mesh>
      {[-0.8, 0, 0.8].map((lx) => (
        <mesh key={lx} position={[lx, 2.48, 1.28]} rotation={[0.4, 0, 0]}>
          <cylinderGeometry args={[0.04, 0.06, 0.14, 10]} />
          <meshStandardMaterial color="#FACC15" emissive="#FDE047" emissiveIntensity={1.2} />
        </mesh>
      ))}
      <mesh position={[0.72, 0.92, 1.09]}>
        <planeGeometry args={[0.75, 1.44]} />
        <meshStandardMaterial color="#451A03" roughness={0.6} />
      </mesh>
      <mesh position={[-0.45, 0.98, 1.09]}>
        <planeGeometry args={[1.3, 1.26]} />
        <meshStandardMaterial color="#FEF3C7" roughness={0.2} />
      </mesh>
      <group position={[-1.12, 1.05, 1.28]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.085, 0.085, 0.72, 16]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.15, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.16, 16]} />
          <meshStandardMaterial color="#DC2626" />
        </mesh>
        <mesh position={[0, -0.15, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.16, 16]} />
          <meshStandardMaterial color="#2563EB" />
        </mesh>
      </group>
    </group>
  );
};
