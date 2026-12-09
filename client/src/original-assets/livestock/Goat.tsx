import React, { useMemo } from 'react';
import type { LivestockProps } from './Chicken';
import { getFurTexture } from './livestockTextures';

export const Goat: React.FC<LivestockProps> = ({
  variant = 'female',
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const isMale = variant === 'male';
  const isChild = variant === 'child';
  const scale = isChild ? 0.58 : isMale ? 1.05 : 0.95;

  const baseHex = isMale ? '#d6d3d1' : isChild ? '#fef3c7' : '#f5f5f4';
  const furTex = useMemo(() => getFurTexture(baseHex, '#a8a29e'), [baseHex]);

  const legSwing = Math.sin(animPhase * 3) * 0.28;
  const tailWag = Math.sin(animPhase * 4.5) * 0.3;
  const headNod = Math.sin(animPhase * 3) * 0.05;

  const legs: [number, number, number][] = [
    [-0.12, 0.36, 0.19],
    [0.12, 0.36, 0.19],
    [-0.12, 0.36, -0.19],
    [0.12, 0.36, -0.19],
  ];

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* 4 Kaki bergerak + kuku terbelah (terhubung rapat ke badan) */}
      {legs.map(([lx, ly, lz], i) => {
        const dir = i === 0 || i === 3 ? 1 : -1;
        return (
          <group key={i} name={`anim-leg-${i}`} position={[lx, ly, lz]} rotation={[legSwing * dir, 0, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow>
              <cylinderGeometry args={[0.048, 0.04, 0.36, 8]} />
              <meshStandardMaterial map={furTex} roughness={0.8} />
            </mesh>
            <mesh position={[0, -0.34, 0]}>
              <cylinderGeometry args={[0.042, 0.045, 0.04, 8]} />
              <meshStandardMaterial color="#292524" />
            </mesh>
          </group>
        );
      })}

      {/* Badan Kambing membulat + surai dada jantan */}
      <mesh position={[0, 0.48, 0]} scale={[0.9, 0.85, 1.4]} castShadow receiveShadow>
        <sphereGeometry args={[0.24, 16, 14]} />
        <meshStandardMaterial map={furTex} roughness={0.8} />
      </mesh>
      {isMale && (
        <mesh position={[0, 0.5, 0.24]}>
          <sphereGeometry args={[0.16, 12, 10]} />
          <meshStandardMaterial color="#a8a29e" roughness={0.85} />
        </mesh>
      )}
      <mesh name="anim-tail" position={[0, 0.64, -0.36]} rotation={[-0.6, 0, tailWag]}>
        <coneGeometry args={[0.045, 0.14, 6]} />
        <meshStandardMaterial map={furTex} />
      </mesh>

      {/* Leher penghubung badan ke kepala */}
      <mesh position={[0, 0.56, 0.27]} rotation={[0.45, 0, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.13, 0.22, 10]} />
        <meshStandardMaterial map={furTex} roughness={0.8} />
      </mesh>

      {/* Kepala, Moncong Pink, Mata Pupil Horizontal, Telinga Dalam Pink, Tanduk & Janggut */}
      <group name="anim-head" position={[0, 0.66, 0.36]} rotation={[headNod, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.28, 0.26, 0.32]} />
          <meshStandardMaterial map={furTex} roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.05, 0.18]}>
          <boxGeometry args={[0.18, 0.12, 0.08]} />
          <meshStandardMaterial color="#fbcfe8" />
        </mesh>

        {/* Mata dengan pupil horizontal khas kambing */}
        {[-0.1, 0.1].map((ex, i) => (
          <group key={i} position={[ex, 0.04, 0.165]}>
            <mesh>
              <sphereGeometry args={[0.036, 8, 8]} />
              <meshStandardMaterial color="#fef9c3" />
            </mesh>
            <mesh position={[0, 0, 0.032]}>
              <boxGeometry args={[0.035, 0.014, 0.01]} />
              <meshStandardMaterial color="#090d16" />
            </mesh>
          </group>
        ))}

        {/* Telinga terkulai + bagian dalam pink */}
        {[-0.17, 0.17].map((ex, i) => (
          <group key={i} position={[ex, 0.02, -0.02]} rotation={[0, 0, i === 0 ? 0.55 : -0.55]}>
            <mesh>
              <boxGeometry args={[0.055, 0.18, 0.07]} />
              <meshStandardMaterial color="#a8a29e" />
            </mesh>
            <mesh position={[0, -0.01, 0.032]}>
              <boxGeometry args={[0.03, 0.12, 0.01]} />
              <meshStandardMaterial color="#fbcfe8" />
            </mesh>
          </group>
        ))}

        {/* Tanduk 2 ruas */}
        {!isChild &&
          [-0.09, 0.09].map((hx, i) => (
            <mesh
              key={i}
              position={[hx, 0.2, -0.04]}
              rotation={[-0.45, 0, i === 0 ? 0.2 : -0.2]}
            >
              <coneGeometry args={[0.035, isMale ? 0.26 : 0.14, 8]} />
              <meshStandardMaterial color="#78716c" />
            </mesh>
          ))}
        {isMale && (
          <mesh position={[0, -0.18, 0.12]}>
            <coneGeometry args={[0.045, 0.14, 6]} />
            <meshStandardMaterial color="#a8a29e" />
          </mesh>
        )}
      </group>
    </group>
  );
};
