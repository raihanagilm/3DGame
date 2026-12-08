import React from 'react';

export interface TidalWaveWallProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Kemajuan gelombang 0..1: meninggi, menggulung maju, lalu surut. */
  waveProgress?: number;
  /** Semburan uap 0..1 sesudah gelombang membungkus Fire Besar. */
  steamBurst?: number;
  phase?: number;
}

// Dinding Ombak Pasang Kebun (Jurus Spesial Raka) + uap hasil siraman boss.
export const TidalWaveWall: React.FC<TidalWaveWallProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  waveProgress = 0,
  steamBurst = 0,
  phase = 0,
}) => {
  const showWave = waveProgress > 0 && waveProgress < 1;
  const height = showWave ? Math.sin(waveProgress * Math.PI) * 1.9 : 0;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {showWave && (
        <group position={[0, 0, -waveProgress * 2.2]}>
          <mesh position={[0, height / 2, 0]}>
            <boxGeometry args={[3.4, height, 0.5]} />
            <meshPhysicalMaterial color="#0284c7" transparent opacity={0.72} roughness={0.1} clearcoat={1} />
          </mesh>
          {/* Puncak gulungan berbuih */}
          <mesh position={[0, height + 0.08, -0.18]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.24, 0.24, 3.4, 10]} />
            <meshStandardMaterial color="#e0f2fe" roughness={0.4} />
          </mesh>
          {[-1.3, -0.5, 0.4, 1.3].map((x, i) => (
            <mesh key={i} position={[x, height + 0.3 + Math.sin(phase * 6 + i) * 0.05, -0.2]}>
              <sphereGeometry args={[0.11, 8, 8]} />
              <meshStandardMaterial color="#f0f9ff" roughness={0.5} />
            </mesh>
          ))}
        </group>
      )}
      {steamBurst > 0.02 &&
        Array.from({ length: 7 }).map((_, i) => {
          const a = (i / 7) * Math.PI * 2;
          const rise = steamBurst * (0.7 + (i % 3) * 0.25);
          return (
            <mesh
              key={i}
              position={[Math.cos(a) * 0.45 * steamBurst, 0.6 + rise, Math.sin(a) * 0.45 * steamBurst]}
              scale={0.6 + steamBurst * 1.3}
            >
              <sphereGeometry args={[0.2, 10, 8]} />
              <meshStandardMaterial color="#f8fafc" transparent opacity={0.55 * (1 - steamBurst * 0.6)} roughness={1} />
            </mesh>
          );
        })}
    </group>
  );
};
