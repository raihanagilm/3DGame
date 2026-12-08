import React from 'react';

export interface MagmaBombDecoyProps {
  position?: [number, number, number];
  /** Kemajuan sembul dari lubang 0..1. */
  emergeProgress?: number;
  /** Denyut bahaya 0..1: pijar dan bunyi visual makin cepat. */
  dangerPulse?: number;
  phase?: number;
}

// Bom Batu Magma Merah: umpan berbahaya di lubang Golem. Terpukul = meledak.
export const MagmaBombDecoy: React.FC<MagmaBombDecoyProps> = ({
  position = [0, 0, 0],
  emergeProgress = 1,
  dangerPulse = 0.5,
  phase = 0,
}) => {
  if (emergeProgress <= 0) return null;
  const pulse = 0.6 + 0.4 * Math.sin(phase * (4 + dangerPulse * 10));
  return (
    <group position={[position[0], position[1] - (1 - emergeProgress) * 0.55, position[2]]}>
      <mesh castShadow>
        <sphereGeometry args={[0.3, 14, 12]} />
        <meshStandardMaterial color="#1c1917" roughness={0.7} />
      </mesh>
      {/* Retakan magma berdenyut */}
      {[0.3, 1.4, 2.6, 3.9, 5.1].map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * 0.27, Math.sin(i * 1.9) * 0.14, Math.sin(a) * 0.27]} rotation={[0, -a, 0.4]}>
          <boxGeometry args={[0.03, 0.16, 0.02]} />
          <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={1.2 + dangerPulse * 1.6 * pulse} />
        </mesh>
      ))}
      {/* Sumbu batu menyala */}
      <mesh position={[0, 0.32, 0]}>
        <cylinderGeometry args={[0.025, 0.035, 0.12, 6]} />
        <meshStandardMaterial color="#44403c" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.42 + Math.sin(phase * 9) * 0.01, 0]}>
        <octahedronGeometry args={[0.045, 0]} />
        <meshStandardMaterial color="#facc15" emissive="#f97316" emissiveIntensity={2.2 * pulse} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.32, 0.4, 18]} />
        <meshBasicMaterial color="#ef4444" transparent opacity={0.25 + dangerPulse * 0.45 * pulse} side={2} depthWrite={false} />
      </mesh>
    </group>
  );
};
