import React from 'react';
import type { PropTransform } from '../indomaret/CashierCounter';

export const DiningSet: React.FC<PropTransform> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Daun Meja Kayu */}
      <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.22, 0.06, 2.05]} />
        <meshStandardMaterial color="#92400e" roughness={0.65} />
      </mesh>
      {/* Kaki Meja */}
      {[
        [-0.5, -0.88],
        [0.5, -0.88],
        [-0.5, 0.88],
        [0.5, 0.88],
      ].map(([x = 0, z = 0], i) => (
        <mesh key={i} position={[x, 0.36, z]} castShadow>
          <boxGeometry args={[0.07, 0.72, 0.07]} />
          <meshStandardMaterial color="#78350f" />
        </mesh>
      ))}

      {/* Bangku Kayu Kiri & Kanan */}
      {[-0.86, 0.86].map((bx, i) => (
        <group key={i} position={[bx, 0, 0]}>
          <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.36, 0.05, 1.9]} />
            <meshStandardMaterial color="#b45309" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.21, -0.75]} castShadow>
            <boxGeometry args={[0.3, 0.42, 0.06]} />
            <meshStandardMaterial color="#78350f" />
          </mesh>
          <mesh position={[0, 0.21, 0.75]} castShadow>
            <boxGeometry args={[0.3, 0.42, 0.06]} />
            <meshStandardMaterial color="#78350f" />
          </mesh>
        </group>
      ))}

      {/* Toples Kerupuk dengan Isi Kerupuk Putih di Dalamnya */}
      <group position={[0, 0.94, -0.5]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.34, 14]} />
          <meshStandardMaterial color="#fef08a" transparent opacity={0.55} roughness={0.2} />
        </mesh>
        {[-0.06, 0.04].map((ky, i) => (
          <mesh key={i} position={[0, ky, 0]}>
            <cylinderGeometry args={[0.1, 0.1, 0.08, 10]} />
            <meshStandardMaterial color="#ffffff" roughness={0.8} />
          </mesh>
        ))}
        <mesh position={[0, 0.18, 0]}>
          <cylinderGeometry args={[0.15, 0.15, 0.05, 14]} />
          <meshStandardMaterial color="#dc2626" />
        </mesh>
      </group>

      {/* Botol Kecap & Sambal + Tutup Corong + Tempat Tusuk Gigi */}
      <group position={[0.18, 0.88, 0.05]}>
        <mesh>
          <cylinderGeometry args={[0.035, 0.04, 0.22, 10]} />
          <meshStandardMaterial color="#1c1917" />
        </mesh>
        <mesh position={[0, 0.12, 0]}>
          <coneGeometry args={[0.018, 0.05, 8]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      </group>
      <group position={[0.28, 0.87, 0.12]}>
        <mesh>
          <cylinderGeometry args={[0.032, 0.036, 0.2, 10]} />
          <meshStandardMaterial color="#dc2626" />
        </mesh>
        <mesh position={[0, 0.11, 0]}>
          <coneGeometry args={[0.016, 0.045, 8]} />
          <meshStandardMaterial color="#facc15" />
        </mesh>
      </group>
      <mesh position={[0.22, 0.81, 0.28]}>
        <cylinderGeometry args={[0.028, 0.028, 0.08, 10]} />
        <meshStandardMaterial color="#0f766e" />
      </mesh>
      <mesh position={[-0.25, 0.82, 0.55]}>
        <boxGeometry args={[0.18, 0.09, 0.12]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>

      {/* Piring Nasi + Lauk + Sendok & Gelas Es Teh Manis + Sedotan */}
      {[-0.18, 0.36].map((pz, idx) => (
        <group key={idx} position={[-0.2, 0.79, pz]}>
          <mesh>
            <cylinderGeometry args={[0.15, 0.11, 0.03, 14]} />
            <meshStandardMaterial color="#ffffff" roughness={0.25} />
          </mesh>
          {/* Nasi putih & lauk */}
          <mesh position={[-0.03, 0.03, 0]}>
            <sphereGeometry args={[0.065, 10, 8]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh position={[0.05, 0.025, 0.02]}>
            <boxGeometry args={[0.07, 0.03, 0.06]} />
            <meshStandardMaterial color="#92400e" />
          </mesh>
          {/* Sendok */}
          <mesh position={[0.08, 0.02, -0.08]} rotation={[0, 0.5, 0]}>
            <boxGeometry args={[0.14, 0.01, 0.025]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.7} />
          </mesh>
          {/* Gelas Es Teh Manis + Sedotan Merah */}
          <group position={[0.24, 0.07, 0.04]}>
            <mesh>
              <cylinderGeometry args={[0.055, 0.045, 0.14, 12]} />
              <meshStandardMaterial color="#b45309" transparent opacity={0.85} />
            </mesh>
            <mesh position={[0.015, 0.08, 0]} rotation={[0, 0, -0.25]}>
              <cylinderGeometry args={[0.006, 0.006, 0.12, 6]} />
              <meshStandardMaterial color="#ef4444" />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
};
