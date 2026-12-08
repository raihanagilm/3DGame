import React from 'react';
import type { PropTransform } from './CashierCounter';

const DRINK_COLORS = ['#dc2626', '#16a34a', '#0284c7', '#f97316', '#eab308', '#06b6d4'];

export const BeverageChiller: React.FC<PropTransform> = ({
  position = [2.6, 0, -3.32],
  rotationY = 0,
}) => {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Bodi Kulkas 4 Pintu */}
      <mesh position={[0, 1.18, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.6, 2.36, 0.76]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
      </mesh>
      {/* Header Biru Kulkas */}
      <mesh position={[0, 2.22, 0.39]}>
        <boxGeometry args={[3.45, 0.24, 0.04]} />
        <meshStandardMaterial color="#0284c7" emissive="#0369a1" emissiveIntensity={0.25} />
      </mesh>
      {/* Kaca & Cahaya Dingin Dalam Kulkas */}
      <mesh position={[0, 1.05, 0.35]}>
        <planeGeometry args={[3.35, 1.9]} />
        <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.22} />
      </mesh>

      {/* Rak & Botol Minuman Detail (Badan + Label Putih + Tutup Botol) */}
      {[0.38, 0.78, 1.18, 1.58].map((y, rowIdx) => (
        <group key={y} position={[0, y, 0.37]}>
          <mesh position={[0, -0.09, -0.02]}>
            <boxGeometry args={[3.3, 0.03, 0.12]} />
            <meshStandardMaterial color="#94a3b8" />
          </mesh>
          {[-1.4, -1.1, -0.8, -0.5, -0.2, 0.1, 0.4, 0.7, 1.0, 1.3].map((x, colIdx) => {
            const color = DRINK_COLORS[(rowIdx + colIdx) % DRINK_COLORS.length];
            return (
              <group key={x} position={[x, 0.04, 0]}>
                <mesh>
                  <cylinderGeometry args={[0.052, 0.054, 0.2, 10]} />
                  <meshStandardMaterial color={color} roughness={0.25} />
                </mesh>
                <mesh position={[0, 0.0, 0]}>
                  <cylinderGeometry args={[0.055, 0.055, 0.07, 10]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.4} />
                </mesh>
                <mesh position={[0, 0.12, 0]}>
                  <cylinderGeometry args={[0.022, 0.032, 0.05, 8]} />
                  <meshStandardMaterial color="#f8fafc" />
                </mesh>
              </group>
            );
          })}
        </group>
      ))}

      {/* Frame Pemisah 4 Pintu + Gagang Pintu Chrome */}
      {[-0.85, 0, 0.85].map((fx) => (
        <mesh key={fx} position={[fx, 1.05, 0.39]}>
          <boxGeometry args={[0.06, 1.95, 0.04]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
      ))}
      {[-1.05, -0.2, 0.65, 1.5].map((hx) => (
        <mesh key={hx} position={[hx, 1.08, 0.42]}>
          <boxGeometry args={[0.03, 0.36, 0.04]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.2} />
        </mesh>
      ))}
    </group>
  );
};
