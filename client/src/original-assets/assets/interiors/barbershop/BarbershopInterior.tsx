import React, { useMemo } from 'react';
import { getBrickTexture, getShopSignTexture } from '../../street/textures';
import type { InteriorProps } from '../types';
import { BarberStation } from './BarberStation';
import { BarberPole, WaitingSofa } from './BarberDecor';

export const BarbershopInterior: React.FC<InteriorProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const brickTex = useMemo(() => getBrickTexture(), []);
  const signTex = useMemo(
    () =>
      getShopSignTexture(
        'BARBERSHOP',
        'CLASSIC CUTS & SHAVE • POMADE',
        '#1e293b',
        ['#dc2626', '#ffffff', '#2563eb'],
        '#ffffff',
      ),
    [],
  );

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[5.8, 0.1, 4.4]} />
        <meshStandardMaterial color="#8b5a2b" roughness={0.65} />
      </mesh>
      <mesh position={[0.1, 0.005, -0.7]} receiveShadow>
        <boxGeometry args={[4.2, 0.015, 2.1]} />
        <meshStandardMaterial color="#1e293b" roughness={0.9} />
      </mesh>

      <mesh position={[0, 1.4, -2.15]} receiveShadow>
        <boxGeometry args={[5.8, 2.8, 0.12]} />
        <meshStandardMaterial map={brickTex} roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.45, -2.08]}>
        <boxGeometry args={[5.6, 0.9, 0.03]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} />
      </mesh>
      <mesh position={[-2.85, 1.4, 0]} receiveShadow>
        <boxGeometry args={[0.12, 2.8, 4.4]} />
        <meshStandardMaterial color="#334155" roughness={0.75} />
      </mesh>
      <mesh position={[2.85, 1.4, 0]} receiveShadow>
        <boxGeometry args={[0.12, 2.8, 4.4]} />
        <meshStandardMaterial color="#334155" roughness={0.75} />
      </mesh>

      <mesh position={[0, 2.32, -2.07]}>
        <planeGeometry args={[2.4, 0.5]} />
        <meshStandardMaterial map={signTex} roughness={0.35} />
      </mesh>

      <BarberPole position={[-2.5, 1.35, -1.75]} />
      <BarberStation position={[-1.05, 0, 0]} />
      <BarberStation position={[1.15, 0, 0]} />
      <WaitingSofa position={[-2.25, 0, 0.85]} />

      <mesh position={[0, 2.72, -0.8]}>
        <boxGeometry args={[3.4, 0.05, 0.14]} />
        <meshStandardMaterial color="#fef3c7" emissive="#fde68a" emissiveIntensity={0.85} />
      </mesh>
    </group>
  );
};
