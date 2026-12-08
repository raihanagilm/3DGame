import React from 'react';

export interface ArrowProjectileProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Mode Tembakan Tiga Panah Kembar (Jurus Spesial). */
  triple?: boolean;
  /** Menyala untuk panah tarikan penuh (charged, tanpa jatuh gravitasi). */
  charged?: boolean;
  phase?: number;
}

// Anak panah kebun: batang bambu, mata besi, bulu penyeimbang merah.
export const ArrowProjectile: React.FC<ArrowProjectileProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  triple = false,
  charged = false,
  phase = 0,
}) => {
  const arrows = triple ? [-0.16, 0, 0.16] : [0];
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {arrows.map((off, i) => (
        <group key={i} position={[off, Math.abs(off) * -0.4, 0]} rotation={[0, off * 0.9, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.014, 0.014, 0.62, 7]} />
            <meshStandardMaterial color="#a16207" roughness={0.75} />
          </mesh>
          <mesh position={[0, 0, -0.38]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
            <coneGeometry args={[0.032, 0.13, 4]} />
            <meshStandardMaterial
              color="#d6d3d1"
              metalness={0.6}
              roughness={0.3}
              emissive={charged ? '#facc15' : '#000000'}
              emissiveIntensity={charged ? 0.9 : 0}
            />
          </mesh>
          {[0.5, -0.5].map((rz, k) => (
            <mesh key={k} position={[0, 0.02, 0.26]} rotation={[0, 0, rz]}>
              <boxGeometry args={[0.1, 0.045, 0.008]} />
              <meshStandardMaterial color="#dc2626" roughness={0.7} />
            </mesh>
          ))}
          {charged && (
            <mesh position={[0, 0, 0.3 + Math.sin(phase * 20) * 0.01]}>
              <sphereGeometry args={[0.03, 8, 8]} />
              <meshBasicMaterial color="#fde68a" transparent opacity={0.8} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
};
