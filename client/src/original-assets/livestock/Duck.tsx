import React, { useMemo } from 'react';
import type { LivestockProps } from './Chicken';
import { getFurTexture } from './livestockTextures';

export const Duck: React.FC<LivestockProps> = ({
  variant = 'female',
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const isMale = variant === 'male';
  const isChild = variant === 'child';
  const scale = isChild ? 0.55 : isMale ? 1.04 : 0.94;

  const bodyHex = isChild ? '#fde047' : isMale ? '#d6d3d1' : '#b45309';
  const headHex = isChild ? '#fde047' : isMale ? '#047857' : '#b45309';
  const tex = useMemo(() => getFurTexture(bodyHex, '#78350f'), [bodyHex]);

  const legSwing = Math.sin(animPhase * 3.5) * 0.32;
  const wingFlap = Math.sin(animPhase * 4.5) * 0.24;
  const headBob = Math.sin(animPhase * 3.5) * 0.03;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Kaki berselaput oranye bergerak (terhubung rapat) */}
      {[-0.09, 0.09].map((lx, i) => (
        <group key={i} name={i === 0 ? "anim-leg-left" : "anim-leg-right"} position={[lx, 0.24, 0]} rotation={[i === 0 ? legSwing : -legSwing, 0, 0]}>
          <mesh position={[0, -0.11, 0]} castShadow>
            <cylinderGeometry args={[0.024, 0.022, 0.22, 8]} />
            <meshStandardMaterial color="#f97316" />
          </mesh>
          <mesh position={[0, -0.22, 0.04]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.065, 0.11, 3]} />
            <meshStandardMaterial color="#f97316" />
          </mesh>
        </group>
      ))}

      {/* Badan bebek membulat halus */}
      <mesh position={[0, 0.35, -0.02]} scale={[0.95, 0.85, 1.35]} castShadow receiveShadow>
        <sphereGeometry args={[0.19, 18, 14]} />
        <meshStandardMaterial map={tex} roughness={0.7} />
      </mesh>
      <mesh name="anim-tail" position={[0, 0.42, -0.28]} rotation={[-0.7, 0, 0]}>
        <coneGeometry args={[0.075, 0.16, 6]} />
        <meshStandardMaterial color={isChild ? '#facc15' : '#78350f'} />
      </mesh>

      {/* Sayap berlapis mengepak */}
      {[-1, 1].map((side) => (
        <group
          key={side}
          name={side < 0 ? "anim-wing-left" : "anim-wing-right"}
          position={[side * 0.155, 0.37, 0]}
          rotation={[0, 0, side * (0.12 + wingFlap)]}
        >
          <mesh position={[side * 0.03, -0.03, -0.02]} castShadow>
            <boxGeometry args={[0.06, 0.15, 0.26]} />
            <meshStandardMaterial color={isChild ? '#facc15' : isMale ? '#78716c' : '#92400e'} />
          </mesh>
          <mesh position={[side * 0.04, -0.06, -0.1]}>
            <boxGeometry args={[0.04, 0.08, 0.14]} />
            <meshStandardMaterial color={isChild ? '#eab308' : '#1e3a8a'} />
          </mesh>
        </group>
      ))}

      {/* Leher penghubung badan ke kepala */}
      <mesh position={[0, 0.45, 0.12]} castShadow>
        <cylinderGeometry args={[0.085, 0.11, 0.18, 12]} />
        <meshStandardMaterial map={tex} roughness={0.7} />
      </mesh>

      {/* Leher, Cincin Putih (Jantan), Kepala, Mata Berlapis & Paruh Pipih Detail */}
      <group name="anim-head" position={[0, 0.56 + headBob, 0.15]}>
        {isMale && (
          <mesh position={[0, -0.12, 0]}>
            <cylinderGeometry args={[0.095, 0.095, 0.04, 12]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        )}
        <mesh castShadow>
          <sphereGeometry args={[0.14, 16, 12]} />
          <meshStandardMaterial color={headHex} roughness={isMale ? 0.35 : 0.7} />
        </mesh>
        {/* Paruh pipih + ujung gelap */}
        <mesh position={[0, -0.03, 0.16]}>
          <boxGeometry args={[0.12, 0.045, 0.14]} />
          <meshStandardMaterial color="#f97316" />
        </mesh>
        <mesh position={[0, -0.03, 0.23]}>
          <boxGeometry args={[0.07, 0.03, 0.02]} />
          <meshStandardMaterial color="#1c1917" />
        </mesh>
        {/* Mata berlapis */}
        {[-0.08, 0.08].map((ex, i) => (
          <group key={i} position={[ex, 0.03, 0.105]}>
            <mesh>
              <sphereGeometry args={[0.03, 8, 8]} />
              <meshStandardMaterial color="#ffffff" />
            </mesh>
            <mesh position={[0, 0, 0.018]}>
              <sphereGeometry args={[0.018, 8, 8]} />
              <meshStandardMaterial color="#090d16" />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
};
