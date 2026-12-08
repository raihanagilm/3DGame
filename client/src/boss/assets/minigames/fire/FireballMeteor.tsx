import React from 'react';

export interface FireballMeteorProps {
  position?: [number, number, number];
  /** Mode overheat boss: inti kuning-putih & bara pendamping. */
  overheatMode?: boolean;
  phase?: number;
  scale?: number;
}

// Bola Api Melengkung / meteor bara yang dilontarkan Fire Besar ke pohon.
export const FireballMeteor: React.FC<FireballMeteorProps> = ({
  position = [0, 0, 0],
  overheatMode = false,
  phase = 0,
  scale = 1,
}) => {
  const flicker = 1 + Math.sin(phase * 16) * 0.12;
  const core = overheatMode ? '#fefce8' : '#facc15';
  const mid = overheatMode ? '#fde047' : '#f97316';
  return (
    <group position={position} scale={scale * flicker}>
      <mesh castShadow>
        <sphereGeometry args={[0.17, 14, 12]} />
        <meshStandardMaterial color={mid} emissive="#ea580c" emissiveIntensity={overheatMode ? 2.4 : 1.7} roughness={0.4} />
      </mesh>
      <mesh scale={0.55}>
        <sphereGeometry args={[0.17, 12, 10]} />
        <meshBasicMaterial color={core} />
      </mesh>
      {/* Lidah api ekor */}
      {[0.25, 0.45, 0.65].map((dz, i) => (
        <mesh key={i} position={[Math.sin(phase * 12 + i * 2) * 0.04, Math.cos(phase * 10 + i) * 0.03, dz]} rotation={[1.4, 0, 0]}>
          <coneGeometry args={[0.09 - i * 0.02, 0.3, 7]} />
          <meshStandardMaterial color={i === 2 ? '#dc2626' : mid} emissive="#ea580c" emissiveIntensity={1.3} transparent opacity={0.9 - i * 0.25} />
        </mesh>
      ))}
      {overheatMode &&
        [0.5, 2.6, 4.4].map((a, i) => (
          <mesh key={i} position={[Math.cos(a) * 0.3, Math.sin(a) * 0.25, 0.15]}>
            <octahedronGeometry args={[0.045, 0]} />
            <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={2} />
          </mesh>
        ))}
    </group>
  );
};
