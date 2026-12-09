import React from 'react';
import type { LaneIndex } from './CaveStalactite';

export interface CyclopsEyeLaserProps {
  /** Jalur yang dikunci laser (-1 kiri, 0 tengah, 1 kanan). */
  laneIndex?: LaneIndex;
  /** Asal sinar (posisi mata Cyclops). */
  origin?: [number, number, number];
  /** Panjang jangkauan sinar ke depan. */
  length?: number;
  /** Isi daya 0..1: garis bidik tipis menebal & memerah. */
  laserCharge?: number;
  /** Sinar penuh aktif membakar jalur. */
  laserActive?: boolean;
  phase?: number;
}

// Sorot Laser Mata Satu: telegraph garis bidik di lantai selama pengisian,
// lalu sinar ungu-merah penuh mengunci satu jalur.
export const CyclopsEyeLaser: React.FC<CyclopsEyeLaserProps> = ({
  laneIndex = 0,
  origin = [0, 1.3, 0],
  length = 9,
  laserCharge = 0,
  laserActive = false,
  phase = 0,
}) => {
  const laneX = laneIndex * 2.5; // jalur Bat -2,5/0/+2,5
  const flicker = 0.75 + 0.25 * Math.sin(phase * 30);
  // Sinar dari mata boss (+Z ke arah Raka) turun ke lantai jalur terkunci.
  const beamLen = Math.hypot(length, origin[1]);
  const beamAngle = Math.atan2(-length, origin[1]);
  return (
    <group>
      {/* Garis bidik di lantai */}
      {laserCharge > 0.02 && !laserActive && (
        <mesh position={[laneX, 0.015, origin[2] + length / 2]}>
          <boxGeometry args={[0.06 + laserCharge * 0.16, 0.012, length]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.25 + laserCharge * 0.55} depthWrite={false} />
        </mesh>
      )}
      {laserActive && (
        <group>
          <mesh position={[laneX, 0.02, origin[2] + length / 2]}>
            <boxGeometry args={[0.85, 0.015, length]} />
            <meshBasicMaterial color="#7e22ce" transparent opacity={0.35} depthWrite={false} />
          </mesh>
          {/* Balok sinar dari mata ke lantai jalur */}
          <group position={[origin[0], origin[1], origin[2]]}>
            <mesh position={[(laneX - origin[0]) / 2, -origin[1] / 2, length / 2]} rotation={[beamAngle, 0, 0]}>
              <cylinderGeometry args={[0.035 * flicker + 0.02, 0.09, beamLen, 8]} />
              <meshBasicMaterial color="#e879f9" transparent opacity={0.85} depthWrite={false} />
            </mesh>
            <mesh position={[(laneX - origin[0]) / 2, -origin[1] / 2, length / 2]} rotation={[beamAngle, 0, 0]}>
              <cylinderGeometry args={[0.012, 0.035, beamLen, 6]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthWrite={false} />
            </mesh>
          </group>
          {/* Titik bakar di ujung lantai */}
          <mesh position={[laneX, 0.06, origin[2] + length - 0.4]}>
            <sphereGeometry args={[0.14, 10, 8]} />
            <meshBasicMaterial color="#f0abfc" transparent opacity={0.8 * flicker} depthWrite={false} />
          </mesh>
        </group>
      )}
      {/* Mata sumber berdenyut saat mengisi */}
      {laserCharge > 0.02 && (
        <mesh position={origin}>
          <sphereGeometry args={[0.05 + laserCharge * 0.05, 10, 10]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.5 + laserCharge * 0.5} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
