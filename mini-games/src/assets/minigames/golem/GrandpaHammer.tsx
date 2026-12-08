import React from 'react';

export interface GrandpaHammerProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Isi daya Charged Bonk 0..1 (tahan 0,6 detik saat bermain). */
  chargeLevel?: number;
  /** Kemajuan ayunan 0..1: 0 terangkat, 0.5 menghantam, 1 kembali. */
  swingProgress?: number;
  /** Bonus Palu Emas aktif: kepala palu berubah emas bercahaya. */
  golden?: boolean;
}

// Palu Kakek: kepala palu besi tempa besar di gagang kayu tua.
export const GrandpaHammer: React.FC<GrandpaHammerProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  chargeLevel = 0,
  swingProgress = 0,
  golden = false,
}) => {
  const swingAngle = -2.2 + Math.sin(Math.min(1, swingProgress) * Math.PI) * 2.4;
  const glow = chargeLevel;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group rotation={[swingAngle, 0, 0]} position={[0, 0.1, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <cylinderGeometry args={[0.035, 0.042, 0.85, 10]} />
          <meshStandardMaterial color="#78350f" roughness={0.85} />
        </mesh>
        {[-0.48, -0.14].map((y, i) => (
          <mesh key={i} position={[0, y, 0]}>
            <torusGeometry args={[0.045, 0.01, 6, 12]} />
            <meshStandardMaterial color="#451a03" roughness={0.8} />
          </mesh>
        ))}
        {/* Kepala palu */}
        <group position={[0, 0.18, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.46, 0.2, 0.2]} />
            <meshStandardMaterial
              color={golden ? '#fbbf24' : '#57534e'}
              metalness={golden ? 0.9 : 0.55}
              roughness={golden ? 0.22 : 0.45}
              emissive={golden ? '#f59e0b' : glow > 0.02 ? '#f59e0b' : '#000000'}
              emissiveIntensity={golden ? 0.85 : glow * 1.4}
            />
          </mesh>
          {[-0.24, 0.24].map((x, i) => (
            <mesh key={i} position={[x, 0, 0]} castShadow>
              <boxGeometry args={[0.05, 0.16, 0.16]} />
              <meshStandardMaterial color="#44403c" metalness={0.6} roughness={0.4} />
            </mesh>
          ))}
          <mesh position={[0, 0.11, 0]}>
            <boxGeometry args={[0.14, 0.03, 0.14]} />
            <meshStandardMaterial color="#292524" roughness={0.7} />
          </mesh>
        </group>
      </group>
      {glow > 0.02 && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.22 + glow * 0.3, 0.3 + glow * 0.34, 24]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.25 + glow * 0.55} side={2} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
