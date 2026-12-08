import React from 'react';

export interface QuakeShockwaveRingProps {
  position?: [number, number, number];
  /** Kemajuan gelombang gempa 0..1 dari titik hantam ke tepi arena. */
  shockProgress?: number;
  /** Fase bintang pusing di pusat guncangan (free combo Golem). */
  stunStarsPhase?: number;
}

// Gelombang Hantaman Gempa Penguras Lubang: cincin debu batu mengembang.
export const QuakeShockwaveRing: React.FC<QuakeShockwaveRingProps> = ({
  position = [0, 0, 0],
  shockProgress = 0,
  stunStarsPhase = 0,
}) => {
  if (shockProgress <= 0 || shockProgress >= 1) return null;
  const r = 0.4 + shockProgress * 3.1;
  const fade = Math.sin(shockProgress * Math.PI);
  return (
    <group position={position}>
      {[0, 0.12].map((lag, i) => {
        const rr = Math.max(0.2, r - lag * 3);
        return (
          <mesh key={i} position={[0, 0.04 + i * 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[rr * 0.9, rr, 36]} />
            <meshBasicMaterial color={i ? '#a8a29e' : '#f59e0b'} transparent opacity={fade * (0.65 - i * 0.25)} side={2} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Kerikil terlempar */}
      {Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2 + stunStarsPhase * 0.2;
        const d = r * 0.92;
        const h = Math.sin(shockProgress * Math.PI) * (0.25 + (i % 3) * 0.12);
        return (
          <mesh key={i} position={[Math.cos(a) * d, h, Math.sin(a) * d]}>
            <dodecahedronGeometry args={[0.05, 0]} />
            <meshStandardMaterial color="#78716c" roughness={1} />
          </mesh>
        );
      })}
    </group>
  );
};
