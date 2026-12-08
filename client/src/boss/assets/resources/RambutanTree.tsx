import React from 'react';

export interface RambutanTreeProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Tahap kesehatan 0..5 sesuai jumlah wilayah monster yang sudah pulih:
   *  0 kering gersang, 1 tunas, 2 berdaun, 3 rimbun, 4 berbunga, 5 berbuah. */
  healthStage?: number;
  phase?: number;
}

const STAGE_LEAF = ['#78716c', '#84cc16', '#65a30d', '#4d7c0f', '#3f6212', '#3f6212'];

// Pohon Rambutan raksasa jantung kebun Kakek Tono.
export const RambutanTree: React.FC<RambutanTreeProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  healthStage = 0,
  phase = 0,
}) => {
  const stage = Math.max(0, Math.min(5, Math.round(healthStage)));
  const leafColor = STAGE_LEAF[stage];
  const canopyScale = 0.45 + stage * 0.13;
  const sway = Math.sin(phase * 1.2) * 0.01 * stage;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Akar & batang besar */}
      {[0.4, 2.2, 4.0, 5.5].map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * 0.4, 0.12, Math.sin(a) * 0.4]} rotation={[Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]} castShadow>
          <coneGeometry args={[0.13, 0.5, 7]} />
          <meshStandardMaterial color="#57534e" roughness={1} />
        </mesh>
      ))}
      <mesh position={[0, 0.95, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.48, 1.9, 10]} />
        <meshStandardMaterial color={stage === 0 ? '#6b7280' : '#713f12'} roughness={1} />
      </mesh>
      {/* Cabang utama */}
      {[-0.7, 0, 0.7].map((rz, i) => (
        <mesh key={i} position={[rz * 0.55, 1.95, (i - 1) * 0.15]} rotation={[0, 0, rz]} castShadow>
          <cylinderGeometry args={[0.09, 0.15, 1.0, 8]} />
          <meshStandardMaterial color={stage === 0 ? '#6b7280' : '#713f12'} roughness={1} />
        </mesh>
      ))}
      {/* Tajuk daun mengikuti tahap kesehatan */}
      <group position={[0, 2.75, 0]} rotation={[0, 0, sway]} scale={canopyScale}>
        {[0, 1.05, 2.1, 3.15, 4.2, 5.25].map((a, i) => (
          <mesh key={i} position={[Math.cos(a) * 0.75, Math.sin(i * 2.3) * 0.3, Math.sin(a) * 0.75]} castShadow>
            <sphereGeometry args={[0.62, 12, 10]} />
            <meshStandardMaterial color={leafColor} roughness={1} />
          </mesh>
        ))}
        <mesh position={[0, 0.35, 0]} castShadow>
          <sphereGeometry args={[0.85, 14, 12]} />
          <meshStandardMaterial color={leafColor} roughness={1} />
        </mesh>
        {stage === 0 &&
          [0.6, 2.8, 4.9].map((a, i) => (
            <mesh key={i} position={[Math.cos(a) * 0.8, -0.2, Math.sin(a) * 0.8]} rotation={[0, 0, Math.cos(a) * 0.7]}>
              <cylinderGeometry args={[0.02, 0.035, 0.7, 6]} />
              <meshStandardMaterial color="#78716c" roughness={1} />
            </mesh>
          ))}
        {/* Bunga rambutan (tahap 4+) */}
        {stage >= 4 &&
          [0.3, 1.5, 2.7, 3.9, 5.1].map((a, i) => (
            <mesh key={i} position={[Math.cos(a) * 0.95, -0.25 - (i % 2) * 0.2, Math.sin(a) * 0.95]}>
              <sphereGeometry args={[0.09, 8, 8]} />
              <meshStandardMaterial color="#fef3c7" emissive="#fde68a" emissiveIntensity={0.25} roughness={0.8} />
            </mesh>
          ))}
        {/* Buah rambutan merah berambut (tahap 5) */}
        {stage >= 5 &&
          Array.from({ length: 10 }).map((_, i) => {
            const a = i * 2.4;
            return (
              <group key={i} position={[Math.cos(a) * (0.8 + (i % 3) * 0.18), -0.45 - (i % 4) * 0.14, Math.sin(a) * (0.8 + (i % 3) * 0.18)]}>
                <mesh castShadow>
                  <sphereGeometry args={[0.085, 10, 8]} />
                  <meshStandardMaterial color="#dc2626" roughness={0.7} />
                </mesh>
                {[0, 1.6, 3.1, 4.7].map((b, k) => (
                  <mesh key={k} position={[Math.cos(b) * 0.08, Math.sin(b) * 0.05, Math.sin(b) * 0.08]} rotation={[Math.sin(b), 0, -Math.cos(b)]}>
                    <coneGeometry args={[0.012, 0.07, 4]} />
                    <meshStandardMaterial color="#ef4444" roughness={0.8} />
                  </mesh>
                ))}
              </group>
            );
          })}
      </group>
      {/* Ayunan masa kecil trio di cabang rendah */}
      {stage >= 2 && (
        <group position={[1.05, 0, 0.3]}>
          {[0.12, -0.12].map((dz, i) => (
            <mesh key={i} position={[0, 1.35, dz]}>
              <cylinderGeometry args={[0.012, 0.012, 0.9, 5]} />
              <meshStandardMaterial color="#a16207" roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[0, 0.88 + Math.sin(phase * 1.4) * 0.02, 0]} castShadow>
            <boxGeometry args={[0.16, 0.04, 0.42]} />
            <meshStandardMaterial color="#92400e" roughness={0.9} />
          </mesh>
        </group>
      )}
    </group>
  );
};
