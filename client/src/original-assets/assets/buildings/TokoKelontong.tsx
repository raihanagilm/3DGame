import React, { useMemo } from 'react';
import type { AssetPlacement } from '../street/StreetElements';
import {
  getRollingDoorTexture,
  getShopSignTexture,
  getShopWindowTexture,
  getStripedAwningTexture,
  getVerticalBannerTexture,
} from '../street/textures';

export const TokoKelontong: React.FC<AssetPlacement> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const sign = useMemo(
    () =>
      getShopSignTexture(
        'TOKO KELONTONG',
        'SEMBAKO & JAJAN',
        '#FFF7ED',
        ['#EA580C', '#FDBA74'],
        '#9A3412'
      ),
    []
  );
  const stripeTex = useMemo(() => getStripedAwningTexture('#EA580C', '#FFFFFF'), []);
  const rollingTex = useMemo(() => getRollingDoorTexture(), []);
  const win = useMemo(() => getShopWindowTexture('general'), []);
  const plnBanner = useMemo(
    () => getVerticalBannerTexture(['PULSA', 'TOKEN', 'PLN'], '#1D4ED8', '#FFFFFF', '#FACC15'),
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
        <meshStandardMaterial color="#FFEDD5" roughness={0.75} />
      </mesh>
      <mesh position={[0, 2.55, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[2.22, 0.85, 4]} />
        <meshStandardMaterial color="#C2410C" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.66, 1.36]} rotation={[0.3, 0, 0]} castShadow>
        <boxGeometry args={[2.9, 0.08, 0.72]} />
        <meshStandardMaterial map={stripeTex} roughness={0.65} />
      </mesh>
      <mesh position={[0, 2.02, 1.34]} castShadow>
        <boxGeometry args={[2.86, 0.46, 0.12]} />
        <meshStandardMaterial color="#FFF7ED" roughness={0.5} />
      </mesh>
      <mesh position={[0, 2.02, 1.41]}>
        <planeGeometry args={[2.76, 0.41]} />
        <meshBasicMaterial map={sign} />
      </mesh>
      <mesh position={[-0.4, 0.92, 1.06]}>
        <planeGeometry args={[1.5, 1.24]} />
        <meshStandardMaterial map={win} roughness={0.25} />
      </mesh>
      <mesh position={[0.78, 1.32, 1.07]}>
        <planeGeometry args={[0.8, 0.56]} />
        <meshStandardMaterial map={rollingTex} roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[0.78, 0.55, 1.06]}>
        <planeGeometry args={[0.78, 0.84]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[-1.34, 1.0, 1.18]}>
        <planeGeometry args={[0.32, 0.76]} />
        <meshBasicMaterial map={plnBanner} />
      </mesh>
      <mesh position={[-0.95, 0.32, 1.4]} castShadow>
        <boxGeometry args={[0.58, 0.45, 0.36]} />
        <meshStandardMaterial color="#D97706" roughness={0.8} />
      </mesh>
      <mesh position={[0.92, 0.28, 1.44]} castShadow>
        <boxGeometry args={[0.78, 0.34, 0.32]} />
        <meshStandardMaterial color="#92400E" roughness={0.8} />
      </mesh>
    </group>
  );
};
