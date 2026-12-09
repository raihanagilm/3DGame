import React from 'react';
import { SwampBackground } from '../../backgrounds/slime';

export interface SwampArenaStageProps {
  position?: [number, number, number];
  /** 0..1 tingkat pencemaran lendir di kolam (surut saat wilayah pulih). */
  pollutionLevel?: number;
  phase?: number;
  /** 0..1 kabut rawa pada background (diteruskan ke SwampBackground). */
  fogIntensity?: number;
  /** 0..1 tingkat cahaya rawa pada background. */
  lightLevel?: number;
  /** Sembunyikan background bila pemanggil sudah memasangnya sendiri. */
  hideBackground?: boolean;
  /** Sembunyikan papan berdiri bila arena memakai lintasan jalur sendiri. */
  hidePlank?: boolean;
}

// Panggung arena Rawa Lendir: kolam rawa, tepi lumpur, dan papan berdiri
// Raka, berdiri di atas SwampBackground (Tahap 2) sebagai latar tematiknya.
export const SwampArenaStage: React.FC<SwampArenaStageProps> = ({
  position = [0, 0, 0],
  pollutionLevel = 0.7,
  phase = 0,
  fogIntensity,
  lightLevel,
  hideBackground = false,
  hidePlank = false,
}) => {
  const slimeOpacity = 0.25 + pollutionLevel * 0.6;
  return (
    <group position={position}>
      {!hideBackground && (
        <SwampBackground phase={phase} pollutionLevel={pollutionLevel} fogIntensity={fogIntensity} lightLevel={lightLevel} />
      )}
      {/* Tanah tepi rawa */}
      <mesh position={[0, -0.06, 0]} receiveShadow>
        <cylinderGeometry args={[3.4, 3.7, 0.12, 28]} />
        <meshStandardMaterial color="#57534e" roughness={1} />
      </mesh>
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <cylinderGeometry args={[3.15, 3.3, 0.08, 28]} />
        <meshStandardMaterial color="#3f6212" roughness={1} />
      </mesh>
      {/* Air kolam + lapisan lendir tercemar */}
      <mesh position={[0, 0.015, 0]}>
        <cylinderGeometry args={[2.35, 2.35, 0.05, 28]} />
        <meshPhysicalMaterial color="#365314" roughness={0.15} clearcoat={0.7} />
      </mesh>
      <mesh position={[0, 0.045, 0]}>
        <cylinderGeometry args={[2.1, 2.1, 0.02, 28]} />
        <meshPhysicalMaterial color="#22c55e" transparent opacity={slimeOpacity} roughness={0.1} clearcoat={1} />
      </mesh>
      {/* Gelembung permukaan kolam */}
      {[0.8, 1.6, 2.4, 3.4, 4.5, 5.6].map((a, i) => {
        const rad = 0.7 + (i % 3) * 0.55;
        const bob = 0.5 + 0.5 * Math.sin(phase * 2 + i * 1.7);
        return (
          <mesh key={i} position={[Math.cos(a) * rad, 0.06 + bob * 0.03, Math.sin(a) * rad]}>
            <sphereGeometry args={[0.05 + bob * 0.05, 10, 8]} />
            <meshPhysicalMaterial color="#4ade80" transparent opacity={0.55} roughness={0.1} clearcoat={1} />
          </mesh>
        );
      })}
      {/* Papan kayu tempat Raka berdiri di tepi selatan */}
      {!hidePlank && (
      <group position={[0, 0.06, 2.95]}>
        {[-0.55, -0.18, 0.18, 0.55].map((x, i) => (
          <mesh key={i} position={[x, 0, 0]} receiveShadow castShadow>
            <boxGeometry args={[0.34, 0.07, 1.1]} />
            <meshStandardMaterial color={i % 2 ? '#92400e' : '#a16207'} roughness={0.9} />
          </mesh>
        ))}
      </group>
      )}
      {/* Akar bakau di tepi utara */}
      {[-2.2, 2.3].map((x, i) => (
        <group key={i} position={[x, 0, -2.4]}>
          <mesh position={[0, 0.5, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.16, 1.0, 8]} />
            <meshStandardMaterial color="#44403c" roughness={1} />
          </mesh>
          <mesh position={[0, 1.05, 0]} castShadow>
            <sphereGeometry args={[0.42, 10, 8]} />
            <meshStandardMaterial color="#365314" roughness={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
};
