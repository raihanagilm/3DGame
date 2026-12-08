import React, { useMemo } from 'react';
import { getShopSignTexture } from '../../street/textures';
import type { InteriorProps } from '../types';
import { EtalaseLauk } from './EtalaseLauk';
import { DiningSet } from './DiningSet';
import {
  MenuPricePoster,
  WallFan,
  HandwashCorner,
  HangingKerupuk,
} from './WartegWallProps';

export const WartegInterior: React.FC<InteriorProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const signTex = useMemo(
    () =>
      getShopSignTexture(
        'WARTEG BAHARI',
        'SEHAT • BERGIZI • MURAH MERIAH',
        '#0f766e',
        ['#f59e0b', '#ffffff'],
        '#ffffff',
      ),
    [],
  );

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Lantai keramik krem hangat diperluas (8.4m x 6.4m) */}
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[8.4, 0.1, 6.4]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.6} />
      </mesh>

      {/* Dinding belakang & samping */}
      <mesh position={[0, 1.45, -3.15]} receiveShadow>
        <boxGeometry args={[8.4, 2.9, 0.12]} />
        <meshStandardMaterial color="#fffbeb" roughness={0.85} />
      </mesh>
      <mesh position={[-4.15, 1.45, 0]} receiveShadow>
        <boxGeometry args={[0.12, 2.9, 6.4]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.85} />
      </mesh>
      <mesh position={[4.15, 1.45, 0]} receiveShadow>
        <boxGeometry args={[0.12, 2.9, 6.4]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.85} />
      </mesh>

      {/* Keramik dinding bawah khas Warteg (hijau tosca) */}
      <mesh position={[0, 0.58, -3.08]}>
        <boxGeometry args={[8.2, 1.16, 0.02]} />
        <meshStandardMaterial color="#0f766e" roughness={0.4} />
      </mesh>
      <mesh position={[-4.08, 0.58, 0]}>
        <boxGeometry args={[0.02, 1.16, 6.2]} />
        <meshStandardMaterial color="#0f766e" roughness={0.4} />
      </mesh>
      <mesh position={[4.08, 0.58, 0]}>
        <boxGeometry args={[0.02, 1.16, 6.2]} />
        <meshStandardMaterial color="#0f766e" roughness={0.4} />
      </mesh>

      {/* Papan Nama Warteg & Poster Daftar Harga */}
      <mesh position={[-1.4, 2.05, -3.07]}>
        <planeGeometry args={[2.6, 0.6]} />
        <meshStandardMaterial map={signTex} roughness={0.45} />
      </mesh>
      <MenuPricePoster position={[2.2, 1.9, -3.07]} />

      {/* Etalase Lauk Panjang, Kipas Angin, Kerupuk Gantung & Wastafel */}
      <EtalaseLauk position={[-1.7, 0, -2.0]} />
      <WallFan position={[-4.0, 2.25, -1.1]} />
      <HangingKerupuk position={[-3.7, 1.95, -2.4]} />
      <HandwashCorner position={[-3.7, 0, 1.6]} />

      {/* 2 Set Meja Makan Panjang di Area Kanan & Tengah-Kanan */}
      <DiningSet position={[2.45, 0, -1.15]} />
      <DiningSet position={[2.45, 0, 1.55]} />

      {/* Lampu gantung hangat */}
      {[
        [2.45, -1.15],
        [2.45, 1.55],
      ].map(([lx = 0, lz = 0], i) => (
        <group key={i} position={[lx, 2.65, lz]}>
          <mesh>
            <coneGeometry args={[0.25, 0.16, 16]} />
            <meshStandardMaterial color="#0f766e" />
          </mesh>
          <mesh position={[0, -0.09, 0]}>
            <sphereGeometry args={[0.07, 12, 12]} />
            <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
};
