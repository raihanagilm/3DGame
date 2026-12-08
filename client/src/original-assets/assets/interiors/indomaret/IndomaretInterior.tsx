import React, { useMemo } from 'react';
import { getShopSignTexture } from '../../street/textures';
import type { InteriorProps } from '../types';
import { CashierCounter } from './CashierCounter';
import { BeverageChiller } from './BeverageChiller';
import { GondolaShelf } from './GondolaShelf';
import { AtmMachine, IceCreamFreezer, GalonRack } from './AtmAndGalonCorner';

export const IndomaretInterior: React.FC<InteriorProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const signTex = useMemo(
    () =>
      getShopSignTexture(
        'KASIR INDOMARET',
        'MUDAH & HEMAT • BUKA 24 JAM',
        '#0055a5',
        ['#e11d48', '#facc15'],
        '#ffffff',
      ),
    [],
  );

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Lantai keramik luas & panjang (11.2m x 7.6m) */}
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[11.2, 0.1, 7.6]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
      </mesh>
      {/* Keset pintu masuk */}
      <mesh position={[-1.1, 0.005, 3.45]} receiveShadow>
        <boxGeometry args={[2.2, 0.015, 0.65]} />
        <meshStandardMaterial color="#1d4ed8" roughness={0.9} />
      </mesh>

      {/* Dinding belakang & samping */}
      <mesh position={[0, 1.5, -3.75]} receiveShadow>
        <boxGeometry args={[11.2, 3.0, 0.12]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.8} />
      </mesh>
      <mesh position={[-5.55, 1.5, 0]} receiveShadow>
        <boxGeometry args={[0.12, 3.0, 7.6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.8} />
      </mesh>
      <mesh position={[5.55, 1.5, 0]} receiveShadow>
        <boxGeometry args={[0.12, 3.0, 7.6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.8} />
      </mesh>

      {/* Garis aksen Indomaret di sepanjang dinding belakang */}
      <mesh position={[0, 2.55, -3.68]}>
        <boxGeometry args={[11.0, 0.14, 0.02]} />
        <meshStandardMaterial color="#0055a5" />
      </mesh>
      <mesh position={[0, 2.42, -3.68]}>
        <boxGeometry args={[11.0, 0.07, 0.02]} />
        <meshStandardMaterial color="#e11d48" />
      </mesh>
      <mesh position={[0, 2.34, -3.68]}>
        <boxGeometry args={[11.0, 0.05, 0.02]} />
        <meshStandardMaterial color="#facc15" />
      </mesh>

      {/* Papan Kasir & Unit AC Dinding */}
      <mesh position={[-3.0, 1.98, -3.67]}>
        <planeGeometry args={[2.8, 0.62]} />
        <meshStandardMaterial map={signTex} roughness={0.4} />
      </mesh>
      <mesh position={[2.6, 2.7, -3.55]} castShadow>
        <boxGeometry args={[1.3, 0.3, 0.26]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>

      {/* Zona Kasir, Kulkas 4 Pintu, Lorong Gondola, ATM, Freezer & Rak Galon */}
      <CashierCounter position={[-3.1, 0, -2.1]} />
      <BeverageChiller position={[2.6, 0, -3.32]} />

      {/* 2 Lorong Gondola Tengah (sejajar) + 1 Rak Dinding Kanan */}
      <GondolaShelf position={[0.9, 0, -0.45]} length={3.1} doubleSided />
      <GondolaShelf position={[0.9, 0, 1.65]} length={3.1} doubleSided />
      <GondolaShelf
        position={[5.2, 0, -0.6]}
        rotationY={-Math.PI / 2}
        length={3.2}
        doubleSided={false}
      />

      <AtmMachine position={[-5.05, 0, 1.3]} rotationY={Math.PI / 2} />
      <IceCreamFreezer position={[-3.2, 0, 2.65]} />
      <GalonRack position={[5.15, 0, 2.25]} rotationY={-Math.PI / 2} />

      {/* Lampu LED Langit-langit */}
      {[-2.2, 2.2].map((lx) => (
        <mesh key={lx} position={[lx, 2.95, -0.5]}>
          <boxGeometry args={[3.4, 0.05, 0.18]} />
          <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.95} />
        </mesh>
      ))}
    </group>
  );
};
