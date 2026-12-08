import React from 'react';

export interface UltrasonicShieldDomeProps {
  position?: [number, number, number];
  /** Keutuhan perisai 0..1: opasitas & ketebalan dinding kubah. */
  shieldIntegrity?: number;
  /** Kemajuan pecah 0..1: retakan menyebar lalu kubah runtuh berkeping. */
  shatterProgress?: number;
  phase?: number;
  radius?: number;
}

// Kubah Perisai Ultrasonik transparan pelindung Bat Besar.
export const UltrasonicShieldDome: React.FC<UltrasonicShieldDomeProps> = ({
  position = [0, 0, 0],
  shieldIntegrity = 1,
  shatterProgress = 0,
  phase = 0,
  radius = 1.15,
}) => {
  if (shatterProgress >= 1) return null;
  const ripple = 1 + Math.sin(phase * 3) * 0.012;
  const opacity = (0.1 + shieldIntegrity * 0.22) * (1 - shatterProgress * 0.7);
  return (
    <group position={position} scale={ripple}>
      <mesh>
        <sphereGeometry args={[radius, 26, 20]} />
        <meshPhysicalMaterial
          color="#67e8f9"
          transparent
          opacity={opacity}
          roughness={0.05}
          clearcoat={1}
          side={2}
          depthWrite={false}
        />
      </mesh>
      {/* Gelombang ultrasonik berputar di permukaan */}
      {[0.3, 0.9, 1.5].map((h, i) => (
        <mesh key={i} position={[0, h - 0.9, 0]} rotation={[-Math.PI / 2 + 0.25, 0, phase * (0.6 + i * 0.25)]}>
          <ringGeometry args={[radius * Math.sqrt(Math.max(0.1, 1 - ((h - 0.9) / radius) ** 2)) * 0.99, radius, 32, 1, 0, Math.PI * 0.7]} />
          <meshBasicMaterial color="#a5f3fc" transparent opacity={0.3 * shieldIntegrity} side={2} depthWrite={false} />
        </mesh>
      ))}
      {/* Retakan saat mulai pecah */}
      {shatterProgress > 0.02 &&
        Array.from({ length: 7 }).map((_, i) => {
          const a = i * 2.4;
          const spread = shatterProgress * radius * 0.8;
          return (
            <mesh
              key={i}
              position={[Math.cos(a) * spread * 0.6, Math.sin(i * 1.3) * spread * 0.4, Math.sin(a) * spread * 0.6]}
              rotation={[a, i, a * 0.5]}
            >
              <boxGeometry args={[0.02, 0.1 + shatterProgress * 0.25, 0.01]} />
              <meshBasicMaterial color="#ecfeff" transparent opacity={0.85} depthWrite={false} />
            </mesh>
          );
        })}
      {shatterProgress > 0.4 &&
        Array.from({ length: 8 }).map((_, i) => {
          const a = (i / 8) * Math.PI * 2;
          const d = radius * (0.7 + shatterProgress * 0.8);
          return (
            <mesh key={i} position={[Math.cos(a) * d, (shatterProgress - 0.4) * -0.9 + Math.sin(i * 2.1) * 0.3, Math.sin(a) * d]}>
              <tetrahedronGeometry args={[0.07, 0]} />
              <meshStandardMaterial color="#67e8f9" transparent opacity={1 - shatterProgress} roughness={0.15} />
            </mesh>
          );
        })}
    </group>
  );
};
