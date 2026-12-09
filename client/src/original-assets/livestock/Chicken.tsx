import React, { useMemo } from 'react';
import { getFurTexture } from './livestockTextures';

export type LivestockVariant = 'male' | 'female' | 'child';

export interface LivestockProps {
  variant?: LivestockVariant;
  position?: [number, number, number];
  rotationY?: number;
  animPhase?: number;
}

export const Chicken: React.FC<LivestockProps> = ({
  variant = 'female',
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const isMale = variant === 'male';
  const isChild = variant === 'child';
  const scale = isChild ? 0.55 : isMale ? 1.05 : 0.92;

  const bodyHex = isChild ? '#fde047' : isMale ? '#f8fafc' : '#fef3c7';
  const wingHex = isChild ? '#facc15' : isMale ? '#b45309' : '#d97706';
  const tex = useMemo(() => getFurTexture(bodyHex, wingHex), [bodyHex, wingHex]);

  const legSwing = Math.sin(animPhase * 3.5) * 0.32;
  const wingFlap = Math.sin(animPhase * 5) * 0.25;
  const headBob = Math.sin(animPhase * 3.5) * 0.03;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Kaki oranye bergerak + 3 jari cakar (terhubung rapat) */}
      {[-0.09, 0.09].map((lx, i) => (
        <group key={i} name={i === 0 ? "anim-leg-left" : "anim-leg-right"} position={[lx, 0.28, 0]} rotation={[i === 0 ? legSwing : -legSwing, 0, 0]}>
          <mesh position={[0, -0.13, 0]} castShadow>
            <cylinderGeometry args={[0.024, 0.022, 0.26, 8]} />
            <meshStandardMaterial color="#f97316" />
          </mesh>
          {[-0.025, 0, 0.025].map((tx, tIdx) => (
            <mesh key={tIdx} position={[tx, -0.26, 0.04]} rotation={[0, tIdx === 0 ? 0.3 : tIdx === 2 ? -0.3 : 0, 0]}>
              <boxGeometry args={[0.018, 0.02, 0.09]} />
              <meshStandardMaterial color="#f97316" />
            </mesh>
          ))}
        </group>
      ))}

      {/* Badan bulat + bulu dada */}
      <mesh position={[0, 0.42, 0]} scale={[1, 0.95, 1.15]} castShadow receiveShadow>
        <sphereGeometry args={[0.24, 18, 14]} />
        <meshStandardMaterial map={tex} roughness={0.75} />
      </mesh>
      {isMale && (
        <mesh position={[0, 0.5, 0.16]}>
          <sphereGeometry args={[0.14, 12, 10]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.7} />
        </mesh>
      )}

      {/* Sayap berlapis mengepak */}
      {[-1, 1].map((side) => (
        <group
          key={side}
          name={side < 0 ? "anim-wing-left" : "anim-wing-right"}
          position={[side * 0.19, 0.44, 0]}
          rotation={[0, 0, side * (0.15 + wingFlap)]}
        >
          <mesh position={[side * 0.04, -0.04, -0.02]} castShadow>
            <boxGeometry args={[0.07, 0.17, 0.22]} />
            <meshStandardMaterial color={wingHex} roughness={0.7} />
          </mesh>
          <mesh position={[side * 0.05, -0.08, -0.1]}>
            <boxGeometry args={[0.05, 0.1, 0.12]} />
            <meshStandardMaterial color={isChild ? '#eab308' : '#78350f'} />
          </mesh>
        </group>
      ))}

      {/* Ekor 3 helai bulu melengkung */}
      {!isChild && (
        <group name="anim-tail" position={[0, 0.52, -0.24]}>
          {[-0.06, 0, 0.06].map((ex, i) => (
            <mesh key={i} position={[ex, 0.04 + (i === 1 ? 0.04 : 0), 0]} rotation={[-0.7 - i * 0.1, 0, ex * 1.5]} castShadow>
              <coneGeometry args={[0.06, isMale ? 0.3 : 0.18, 6]} />
              <meshStandardMaterial color={isMale ? (i === 1 ? '#dc2626' : '#0f766e') : '#b45309'} />
            </mesh>
          ))}
        </group>
      )}

      {/* Kepala, Paruh 2 bagian, Mata berlapis, Jengger 3-lobus & Pial */}
      <group name="anim-head" position={[0, 0.63 + headBob, 0.12]}>
        <mesh castShadow>
          <sphereGeometry args={[isChild ? 0.17 : 0.15, 16, 12]} />
          <meshStandardMaterial map={tex} roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.01, 0.16]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.04, 0.1, 6]} />
          <meshStandardMaterial color="#f59e0b" />
        </mesh>
        <mesh position={[0, -0.04, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.028, 0.07, 6]} />
          <meshStandardMaterial color="#d97706" />
        </mesh>

        {/* Mata berlapis */}
        {[-0.085, 0.085].map((ex, i) => (
          <group key={i} position={[ex, 0.03, 0.115]}>
            <mesh>
              <sphereGeometry args={[0.032, 8, 8]} />
              <meshStandardMaterial color="#ffffff" />
            </mesh>
            <mesh position={[0, 0, 0.02]}>
              <sphereGeometry args={[0.02, 8, 8]} />
              <meshStandardMaterial color="#090d16" />
            </mesh>
            <mesh position={[0.008, 0.01, 0.034]}>
              <sphereGeometry args={[0.007, 6, 6]} />
              <meshStandardMaterial color="#ffffff" />
            </mesh>
          </group>
        ))}

        {/* Jengger 3-lobus & Pial merah */}
        {!isChild && (
          <>
            {[-0.04, 0, 0.04].map((cz, i) => (
              <mesh key={i} position={[0, 0.15 + (i === 1 ? 0.025 : 0), cz]}>
                <sphereGeometry args={[isMale ? 0.042 : 0.026, 8, 8]} />
                <meshStandardMaterial color="#dc2626" />
              </mesh>
            ))}
            {isMale &&
              [-0.025, 0.025].map((px, i) => (
                <mesh key={i} position={[px, -0.09, 0.11]}>
                  <sphereGeometry args={[0.028, 8, 8]} />
                  <meshStandardMaterial color="#dc2626" />
                </mesh>
              ))}
          </>
        )}
      </group>
    </group>
  );
};
