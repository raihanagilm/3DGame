import React from 'react';

export interface SpikedObsidianHelmetProps {
  position?: [number, number, number];
  rotationY?: number;
  /** True: retakan menyala tampak, helm siap pecah oleh Charged Bonk. */
  helmetCracked?: boolean;
  /** Progres kerusakan helm 0..3: retak halus, lebar, besar. */
  crackStage?: number;
  /** Kemajuan helm terangkat saat Golem mengejek 0..1. */
  liftProgress?: number;
  phase?: number;
}

// Helm kerak obsidian berduri (gimmick fase marah Golem): pukulan biasa
// mental; retakan menyala menandakan titik pecah.
export const SpikedObsidianHelmet: React.FC<SpikedObsidianHelmetProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  helmetCracked = false,
  crackStage = 0,
  liftProgress = 0,
  phase = 0,
}) => (
  <group position={[position[0], position[1] + liftProgress * 0.22, position[2]]} rotation={[liftProgress * -0.5, rotationY, 0]}>
    <mesh castShadow>
      <sphereGeometry args={[0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
      <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.25} />
    </mesh>
    <mesh position={[0, -0.05, 0]}>
      <torusGeometry args={[0.42, 0.045, 8, 18]} />
      <meshStandardMaterial color="#1e293b" roughness={0.6} />
    </mesh>
    {/* Paku keling di lingkar helm, berkilau saat cahaya lewat */}
    {[0, 0.9, 1.8, 2.7, 3.6, 4.5, 5.4].map((a, i) => (
      <mesh key={`rivet-${i}`} position={[Math.cos(a) * 0.43, -0.05, Math.sin(a) * 0.43]}>
        <sphereGeometry args={[0.032, 8, 8]} />
        <meshStandardMaterial
          color="#fde68a"
          emissive="#f59e0b"
          emissiveIntensity={0.35 + Math.max(0, Math.sin(phase * 2.4 + a * 2)) * 1.1}
          metalness={0.85}
          roughness={0.25}
        />
      </mesh>
    ))}
    {/* Duri obsidian */}
    {[0, 1.05, 2.1, 3.14, 4.2, 5.25].map((a, i) => (
      <mesh
        key={i}
        position={[Math.cos(a) * 0.3, 0.22 + Math.sin(phase * 2 + i) * 0.004, Math.sin(a) * 0.3]}
        rotation={[Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]}
        castShadow
      >
        <coneGeometry args={[0.06, 0.3, 5]} />
        <meshStandardMaterial color="#020617" roughness={0.35} metalness={0.3} />
      </mesh>
    ))}
    <mesh position={[0, 0.4, 0]} castShadow>
      <coneGeometry args={[0.075, 0.36, 5]} />
      <meshStandardMaterial color="#020617" roughness={0.35} metalness={0.3} />
    </mesh>
    {/* Retakan bertahap mengikuti nyawa boss: halus -> lebar -> besar */}
    {crackStage > 0 &&
      [
        [0.18, 0.24, 0.34, 0.6],
        [-0.24, 0.16, 0.3, -0.5],
        [0.02, 0.34, 0.36, 0.15],
        [-0.1, 0.05, 0.4, 0.9],
        [0.3, 0.08, 0.26, -0.9],
        [-0.32, 0.28, 0.2, 0.3],
      ]
        .slice(0, crackStage * 2)
        .map(([x = 0, y = 0, z = 0, rz = 0], i) => (
          <mesh key={`crack-${i}`} position={[x, y, z]} rotation={[0.3, 0, rz]}>
            <boxGeometry args={[0.012 + crackStage * 0.012, 0.14 + crackStage * 0.07, 0.012]} />
            <meshStandardMaterial
              color="#f97316"
              emissive="#ea580c"
              emissiveIntensity={0.7 + crackStage * 0.6}
            />
          </mesh>
        ))}
    {/* Retakan menyala */}
    {helmetCracked &&
      [
        [0.12, 0.18, 0.36, 0.5],
        [-0.2, 0.1, 0.3, -0.4],
        [0.02, 0.3, 0.4, 0.1],
      ].map(([x = 0, y = 0, z = 0, rz = 0], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[0.3, 0, rz]}>
          <boxGeometry args={[0.025, 0.22, 0.012]} />
          <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={2} />
        </mesh>
      ))}
  </group>
);
