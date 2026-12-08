import React from 'react';

export interface BarberStationProps {
  position?: [number, number, number];
}

export const BarberStation: React.FC<BarberStationProps> = ({
  position = [0, 0, 0],
}) => {
  return (
    <group position={position}>
      {/* Frame Cermin */}
      <mesh position={[0, 1.48, -2.06]} castShadow>
        <boxGeometry args={[1.15, 1.25, 0.05]} />
        <meshStandardMaterial color="#d97706" metalness={0.5} roughness={0.35} />
      </mesh>
      {/* Kaca Cermin */}
      <mesh position={[0, 1.48, -2.03]}>
        <planeGeometry args={[1.02, 1.12]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.12} />
      </mesh>

      {/* Meja Konsol Alat Cukur */}
      <mesh position={[0, 0.72, -1.78]} castShadow receiveShadow>
        <boxGeometry args={[1.35, 0.08, 0.45]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} />
      </mesh>
      {/* Pomade & Botol Spray */}
      <mesh position={[-0.35, 0.82, -1.75]} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 0.12, 12]} />
        <meshStandardMaterial color="#f59e0b" />
      </mesh>
      <mesh position={[0.32, 0.85, -1.75]} castShadow>
        <cylinderGeometry args={[0.045, 0.055, 0.18, 12]} />
        <meshStandardMaterial color="#38bdf8" />
      </mesh>

      {/* Kursi Barber Klasik */}
      <group position={[0, 0, -0.88]}>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <cylinderGeometry args={[0.34, 0.36, 0.08, 18]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.25, 0]}>
          <cylinderGeometry args={[0.07, 0.07, 0.36, 12]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.48, 0]} castShadow>
          <boxGeometry args={[0.56, 0.14, 0.54]} />
          <meshStandardMaterial color="#991b1b" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.78, -0.22]} castShadow>
          <boxGeometry args={[0.54, 0.56, 0.12]} />
          <meshStandardMaterial color="#991b1b" roughness={0.45} />
        </mesh>
        {[-0.31, 0.31].map((ax, aIdx) => (
          <mesh key={aIdx} position={[ax, 0.62, 0]} castShadow>
            <boxGeometry args={[0.08, 0.08, 0.48]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.3} />
          </mesh>
        ))}
      </group>
    </group>
  );
};
