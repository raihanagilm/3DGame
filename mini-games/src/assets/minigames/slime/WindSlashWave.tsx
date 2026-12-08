import React from 'react';

export interface WindSlashWaveProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Kemajuan gelombang 0..1: mengembang melebar lalu memudar. */
  slashArc?: number;
}

// Gelombang angin sabit lebar dari Jurus Spesial Raka.
export const WindSlashWave: React.FC<WindSlashWaveProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  slashArc = 0,
}) => {
  if (slashArc <= 0 || slashArc >= 1) return null;
  const spread = 0.6 + slashArc * 2.6;
  const opacity = Math.sin(slashArc * Math.PI) * 0.85;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[-0.35, 0, 0.35].map((tilt, i) => (
        <group key={i} rotation={[0, tilt * slashArc, 0]} position={[0, 0.1 + i * 0.14, -slashArc * 1.6]}>
          <mesh scale={[spread, 0.5 + slashArc * 0.4, 1]}>
            <torusGeometry args={[0.55, 0.035, 8, 24, Math.PI * 0.9]} />
            <meshBasicMaterial color="#7dd3fc" transparent opacity={opacity * (1 - i * 0.22)} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
};
