import React from 'react';

export type LaneIndex = -1 | 0 | 1;

export interface CaveStalactiteProps {
  /** Jalur yang ditempati rintangan ini (-1 kiri, 0 tengah, 1 kanan). */
  laneIndex?: LaneIndex;
  position?: [number, number, number];
  /** Kemajuan jatuh 0..1 (0 menggantung utuh, 1 menghantam lantai). */
  dropProgress?: number;
  /** Patahan di ujung (sesudah jatuh) memperlihatkan inti pucat. */
  cracked?: boolean;
  /** Ketinggian langit-langit tempat stalaktit menggantung. */
  ceilY?: number;
  /** Panjang stalaktit dari langit-langit ke ujung runcing. */
  length?: number;
}

// Stalaktit gantung: rintangan tunduk/guling; bisa dijatuhkan oleh hentakan
// Cyclops dan runtuh dari langit-langit gua.
export const CaveStalactite: React.FC<CaveStalactiteProps> = ({
  laneIndex = 0,
  position,
  dropProgress = 0,
  cracked = false,
  ceilY = 3.45,
  length = 1.5,
}) => {
  const pos = position ?? ([laneIndex * 1.1, 0, 0] as [number, number, number]);
  const len = length;
  // Pusat kerucut: pangkal menempel langit-langit, ujung runcing ke bawah.
  const topY = ceilY - len / 2 - dropProgress * (ceilY - len - 0.15);
  return (
    <group position={pos}>
      <group position={[0, topY, 0]} rotation={[dropProgress > 0.9 ? 0.35 : 0, 0, dropProgress > 0.9 ? 0.2 : 0]}>
        <mesh castShadow rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.24, len, 8]} />
          <meshStandardMaterial color="#78716c" roughness={0.95} />
        </mesh>
        <mesh position={[0, len * 0.22, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.15, len * 0.55, 8]} />
          <meshStandardMaterial color="#a8a29e" roughness={0.9} />
        </mesh>
        {cracked && (
          <mesh position={[0, -len * 0.42, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.07, 0.16, 6]} />
            <meshStandardMaterial color="#e7e5e4" roughness={0.7} />
          </mesh>
        )}
      </group>
      {/* Bayangan peringatan di lantai saat mulai jatuh */}
      {dropProgress > 0.02 && dropProgress < 0.95 && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.3, 16]} />
          <meshBasicMaterial color="#0c0a09" transparent opacity={0.2 + dropProgress * 0.3} depthWrite={false} />
        </mesh>
      )}
      {dropProgress >= 0.95 &&
        [0.5, 2.4, 4.4].map((a, i) => (
          <mesh key={i} position={[Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3]}>
            <dodecahedronGeometry args={[0.07 - i * 0.015, 0]} />
            <meshStandardMaterial color="#78716c" roughness={1} />
          </mesh>
        ))}
    </group>
  );
};
