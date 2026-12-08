import React from 'react';

export interface WaterJetStreamProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Tekanan 0..1: ketebalan & jangkauan jet. */
  waterPressure?: number;
  /** Panjang aliran ke depan. */
  length?: number;
  /** Mode Sapuan Tirai Air: kipas lebar untuk memadamkan pohon. */
  curtain?: boolean;
  phase?: number;
}

// Aliran air dari Gembor Pusaka: Peluru Jet Air fokus atau Sapuan Tirai Air.
export const WaterJetStream: React.FC<WaterJetStreamProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  waterPressure = 0.6,
  length = 2.6,
  curtain = false,
  phase = 0,
}) => {
  if (waterPressure <= 0.02) return null;
  const reach = length * (0.5 + waterPressure * 0.6);
  const shimmer = 0.8 + Math.sin(phase * 24) * 0.2;
  if (curtain) {
    return (
      <group position={position} rotation={[0, rotationY, 0]}>
        {[-0.5, -0.25, 0, 0.25, 0.5].map((a, i) => (
          <mesh key={i} position={[Math.sin(a) * reach * 0.5, -0.1, -Math.cos(a) * reach * 0.5]} rotation={[0.9, a, 0]}>
            <cylinderGeometry args={[0.03, 0.1, reach * 0.75, 6]} />
            <meshBasicMaterial color="#7dd3fc" transparent opacity={0.4 * shimmer} depthWrite={false} />
          </mesh>
        ))}
      </group>
    );
  }
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0, -reach / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.035 + waterPressure * 0.05, 0.02, reach, 8]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.75 * shimmer} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0, -reach / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.014 + waterPressure * 0.02, 0.008, reach, 6]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.9} depthWrite={false} />
      </mesh>
      {/* Percikan di ujung hantam */}
      {[0.3, 1.5, 2.8, 4.2, 5.5].map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * 0.12 * waterPressure, Math.sin(a * 1.4) * 0.1, -reach]}>
          <sphereGeometry args={[0.03, 7, 7]} />
          <meshBasicMaterial color="#bae6fd" transparent opacity={0.8} />
        </mesh>
      ))}
    </group>
  );
};
