import React from 'react';

export interface RakaSickleProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Busur tebasan 0..1: 0 diam di sisi, 1 ayunan penuh melintasi depan. */
  slashArc?: number;
  /** Pijar angin saat Jurus Spesial siap (Tebasan Pusaran Angin). */
  charged?: boolean;
}

// Sabit Raka: gagang kayu + bilah sabit melengkung perak.
export const RakaSickle: React.FC<RakaSickleProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  slashArc = 0,
  charged = false,
}) => {
  const swing = -0.5 + slashArc * 2.1;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group rotation={[0, 0, swing]} position={[0, 0.05, 0]}>
        <mesh position={[0, -0.16, 0]} castShadow>
          <cylinderGeometry args={[0.028, 0.032, 0.42, 10]} />
          <meshStandardMaterial color="#92400e" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <cylinderGeometry args={[0.036, 0.036, 0.05, 10]} />
          <meshStandardMaterial color="#78350f" roughness={0.7} />
        </mesh>
        {/* Bilah melengkung: torus separuh + ujung runcing */}
        <group position={[0.02, 0.1, 0]} rotation={[0, 0, -0.5]}>
          <mesh>
            <torusGeometry args={[0.21, 0.026, 8, 20, Math.PI * 0.95]} />
            <meshStandardMaterial
              color="#e2e8f0"
              metalness={0.75}
              roughness={0.25}
              emissive={charged ? '#38bdf8' : '#000000'}
              emissiveIntensity={charged ? 0.7 : 0}
            />
          </mesh>
          <mesh position={[0.2, 0.05, 0]} rotation={[0, 0, -0.9]}>
            <coneGeometry args={[0.026, 0.12, 6]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.75} roughness={0.25} />
          </mesh>
        </group>
      </group>
      {charged && (
        <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.3, 0.36, 24]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} side={2} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
