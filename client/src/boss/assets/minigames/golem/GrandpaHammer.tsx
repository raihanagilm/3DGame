import React from 'react';

export interface GrandpaHammerProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Isi daya Charged Bonk 0..1 (tahan 0,6 detik saat bermain). */
  chargeLevel?: number;
  /** Kemajuan ayunan 0..1: 0 terangkat, 0.5 menghantam, 1 kembali. */
  swingProgress?: number;
  /** Bonus Palu Emas 0..1: 1 = seluruh palu emas bercahaya. */
  golden?: number;
}

// Palu Kakek: kepala palu besi tempa besar di gagang kayu tua.
export const GrandpaHammer: React.FC<GrandpaHammerProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  chargeLevel = 0,
  swingProgress = 0,
  golden = 0,
}) => {
  const swingAngle = -2.2 + Math.sin(Math.min(1, swingProgress) * Math.PI) * 2.4;
  const glow = Math.max(chargeLevel, golden);
  const isGolden = golden > 0.35;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group rotation={[swingAngle, 0, 0]} position={[0, 0.1, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <cylinderGeometry args={[0.035, 0.042, 0.85, 10]} />
          <meshStandardMaterial color={isGolden ? "#b45309" : "#78350f"} emissive={isGolden ? "#f59e0b" : "#000000"} emissiveIntensity={golden * 0.55} roughness={isGolden ? 0.35 : 0.85} metalness={isGolden ? 0.55 : 0} />
        </mesh>
        {[-0.48, -0.14].map((y, i) => (
          <mesh key={i} position={[0, y, 0]}>
            <torusGeometry args={[0.045, 0.01, 6, 12]} />
            <meshStandardMaterial color={isGolden ? "#facc15" : "#451a03"} emissive={isGolden ? "#f59e0b" : "#000000"} emissiveIntensity={golden * 0.8} roughness={0.45} metalness={isGolden ? 0.75 : 0} />
          </mesh>
        ))}
        {/* Kepala palu */}
        <group position={[0, 0.18, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.46, 0.2, 0.2]} />
            <meshStandardMaterial
              color={isGolden ? '#f59e0b' : '#57534e'}
              metalness={isGolden ? 0.9 : 0.55}
              roughness={isGolden ? 0.22 : 0.45}
              emissive={glow > 0.02 ? '#f59e0b' : '#000000'}
              emissiveIntensity={glow * (isGolden ? 1.15 : 1.4)}
            />
          </mesh>
          {[-0.24, 0.24].map((x, i) => (
            <mesh key={i} position={[x, 0, 0]} castShadow>
              <boxGeometry args={[0.05, 0.16, 0.16]} />
              <meshStandardMaterial color={isGolden ? "#fde68a" : "#44403c"} emissive={isGolden ? "#facc15" : "#000000"} emissiveIntensity={golden * 0.9} metalness={isGolden ? 0.9 : 0.6} roughness={isGolden ? 0.2 : 0.4} />
            </mesh>
          ))}
          <mesh position={[0, 0.11, 0]}>
            <boxGeometry args={[0.14, 0.03, 0.14]} />
            <meshStandardMaterial color={isGolden ? "#fff7cc" : "#292524"} emissive={isGolden ? "#fde68a" : "#000000"} emissiveIntensity={golden} roughness={0.35} metalness={isGolden ? 0.8 : 0} />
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
