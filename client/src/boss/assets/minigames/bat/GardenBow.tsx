import React from 'react';

export interface GardenBowProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Tarikan tali 0..1: lengan busur menekuk dan tali tertarik ke belakang. */
  drawTension?: number;
}

// Busur Kebun: lengan kayu melengkung dengan tali; menekuk mengikuti tarikan.
export const GardenBow: React.FC<GardenBowProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  drawTension = 0,
}) => {
  const bend = 0.12 + drawTension * 0.3;
  const stringZ = -drawTension * 0.34;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Lengan busur atas & bawah */}
      {[1, -1].map((s) => (
        <group key={s} rotation={[s * bend, 0, 0]}>
          <mesh position={[0, s * 0.32, 0.02]} rotation={[s * 0.18, 0, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.03, 0.68, 8]} />
            <meshStandardMaterial color="#92400e" roughness={0.7} />
          </mesh>
          <mesh position={[0, s * 0.62, 0.1]} rotation={[s * 0.5, 0, 0]} castShadow>
            <cylinderGeometry args={[0.014, 0.02, 0.3, 8]} />
            <meshStandardMaterial color="#a16207" roughness={0.7} />
          </mesh>
        </group>
      ))}
      {/* Gagang tengah berbalut kain teal (aksen Raka) */}
      <mesh castShadow>
        <cylinderGeometry args={[0.034, 0.034, 0.2, 10]} />
        <meshStandardMaterial color="#0f766e" roughness={0.8} />
      </mesh>
      {/* Tali: dua ruas ke titik tarik */}
      {[1, -1].map((s) => {
        const topY = s * 0.74;
        const topZ = 0.2;
        const midY = 0;
        const len = Math.hypot(topY - midY, topZ - stringZ);
        const ang = Math.atan2(topZ - stringZ, topY - midY);
        return (
          <mesh
            key={s}
            position={[0, midY + (topY - midY) / 2, stringZ + (topZ - stringZ) / 2]}
            rotation={[Math.PI / 2 - ang + (s < 0 ? Math.PI : 0), 0, 0]}
          >
            <cylinderGeometry args={[0.005, 0.005, len, 5]} />
            <meshStandardMaterial color="#f5efe6" roughness={0.6} />
          </mesh>
        );
      })}
      {drawTension > 0.6 && (
        <mesh position={[0, 0, 0.02]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.12, 0.15, 16]} />
          <meshBasicMaterial color="#facc15" transparent opacity={(drawTension - 0.6) * 1.6} side={2} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
