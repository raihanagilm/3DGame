import React from 'react';

export interface EmberOrbitRingProps {
  position?: [number, number, number];
  /** Jumlah bara cincin yang masih menyala 0..3 (padamkan dulu sebelum boss bisa dilukai). */
  emberCount?: number;
  /** Sudut orbit, digerakkan pemanggil. */
  orbitAngle?: number;
  phase?: number;
  radius?: number;
}

// Cincin Bara Pelindung Fire Besar: hingga 3 batu bara menyala mengorbit.
export const EmberOrbitRing: React.FC<EmberOrbitRingProps> = ({
  position = [0, 0, 0],
  emberCount = 3,
  orbitAngle = 0,
  phase = 0,
  radius = 0.75,
}) => {
  const count = Math.max(0, Math.min(3, Math.round(emberCount)));
  return (
    <group position={position}>
      {/* Rel orbit samar */}
      <mesh position={[0, 0.75, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius - 0.03, radius + 0.03, 36]} />
        <meshBasicMaterial color="#f97316" transparent opacity={count ? 0.3 : 0.08} side={2} depthWrite={false} />
      </mesh>
      {Array.from({ length: 3 }).map((_, i) => {
        const a = orbitAngle + (i * Math.PI * 2) / 3;
        const alive = i < count;
        return (
          <group key={i} position={[Math.cos(a) * radius, 0.75 + Math.sin(phase * 3 + i * 2) * 0.05, Math.sin(a) * radius]}>
            <mesh castShadow>
              <dodecahedronGeometry args={[0.11, 0]} />
              <meshStandardMaterial
                color={alive ? '#7c2d12' : '#292524'}
                emissive={alive ? '#ea580c' : '#000000'}
                emissiveIntensity={alive ? 1.5 + Math.sin(phase * 8 + i) * 0.4 : 0}
                roughness={0.6}
              />
            </mesh>
            {alive && (
              <mesh position={[0, 0.12, 0]}>
                <coneGeometry args={[0.045, 0.16, 6]} />
                <meshStandardMaterial color="#facc15" emissive="#f97316" emissiveIntensity={1.8} transparent opacity={0.9} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
};
