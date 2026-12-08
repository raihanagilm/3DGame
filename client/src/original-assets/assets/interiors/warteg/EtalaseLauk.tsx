import React from 'react';
import type { PropTransform } from '../indomaret/CashierCounter';

const LAUK_COLORS = ['#92400e', '#dc2626', '#16a34a', '#eab308', '#f97316', '#78350f'];

export const EtalaseLauk: React.FC<PropTransform> = ({
  position = [-1.8, 0, -2.0],
  rotationY = 0,
}) => {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Meja Dasar Etalase Panjang */}
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.2, 0.84, 0.78]} />
        <meshStandardMaterial color="#0d9488" roughness={0.5} />
      </mesh>
      {/* Kotak Kaca Etalase */}
      <mesh position={[0, 1.15, 0]} castShadow>
        <boxGeometry args={[3.14, 0.64, 0.72]} />
        <meshStandardMaterial color="#e0f2fe" transparent opacity={0.32} roughness={0.15} />
      </mesh>
      {/* Frame Aluminium Atas & Sekat Tengah */}
      <mesh position={[0, 1.48, 0]}>
        <boxGeometry args={[3.2, 0.04, 0.76]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position={[0, 1.15, 0]}>
        <boxGeometry args={[3.12, 0.025, 0.68]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.4} />
      </mesh>

      {/* 12 Nampan Lauk Detail (Gundukan Lauk + Sendok Sayur Perak) */}
      {[0.89, 1.18].map((y, row) =>
        [-1.25, -0.75, -0.25, 0.25, 0.75, 1.25].map((x, col) => {
          const color = LAUK_COLORS[(row * 3 + col) % LAUK_COLORS.length];
          return (
            <group key={`${row}-${col}`} position={[x, y, 0]}>
              <mesh>
                <boxGeometry args={[0.42, 0.05, 0.54]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.3} />
              </mesh>
              {/* Potongan lauk / telur / sayur */}
              {[-0.08, 0.08].map((lx, i) => (
                <mesh key={i} position={[lx, 0.055, (i % 2 === 0 ? -0.06 : 0.06)]}>
                  <sphereGeometry args={[0.075, 10, 8]} />
                  <meshStandardMaterial color={color} roughness={0.65} />
                </mesh>
              ))}
              {/* Sendok saji perak */}
              <mesh position={[0.1, 0.09, -0.1]} rotation={[0.4, 0, -0.2]}>
                <cylinderGeometry args={[0.01, 0.01, 0.18, 6]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
              </mesh>
            </group>
          );
        }),
      )}

      {/* Nampan Gorengan (Bakwan & Tempe) di Atas Etalase */}
      <group position={[-0.9, 1.54, 0]}>
        <mesh>
          <boxGeometry args={[0.78, 0.04, 0.48]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.5} />
        </mesh>
        {[-0.22, -0.07, 0.08, 0.23].map((gx, i) => (
          <mesh key={i} position={[gx, 0.05, i % 2 === 0 ? 0.06 : -0.05]}>
            <cylinderGeometry args={[0.07, 0.08, 0.045, 10]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#d97706' : '#f59e0b'} roughness={0.75} />
          </mesh>
        ))}
      </group>

      {/* Rice Cooker Besar & Termos Es di Samping Etalase */}
      <group position={[1.95, 0, 0]}>
        <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.7, 0.84, 0.72]} />
          <meshStandardMaterial color="#0f766e" roughness={0.5} />
        </mesh>
        <mesh position={[-0.12, 1.02, 0]} castShadow>
          <cylinderGeometry args={[0.24, 0.24, 0.36, 16]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
        </mesh>
        <mesh position={[-0.12, 1.22, 0]}>
          <cylinderGeometry args={[0.23, 0.24, 0.06, 16]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.4} />
        </mesh>
        {/* Pegangan tutup rice cooker */}
        <mesh position={[-0.12, 1.27, 0]}>
          <boxGeometry args={[0.1, 0.04, 0.04]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        {/* Termos Es Merah + Tutup Putih */}
        <mesh position={[0.2, 1.05, 0.08]} castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.38, 14]} />
          <meshStandardMaterial color="#dc2626" roughness={0.4} />
        </mesh>
        <mesh position={[0.2, 1.25, 0.08]}>
          <cylinderGeometry args={[0.145, 0.145, 0.04, 14]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      </group>
    </group>
  );
};
