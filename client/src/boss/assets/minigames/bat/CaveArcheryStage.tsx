import React from 'react';
import { BatCaveBackground } from '../../backgrounds/bat';

export interface CaveArcheryStageProps {
  position?: [number, number, number];
  phase?: number;
  /** 0..1 cahaya dingin gua pada background (diteruskan ke BatCaveBackground). */
  lightLevel?: number;
  /** 0..1 kabut dingin gua pada background. */
  fogIntensity?: number;
  /** Sembunyikan background bila pemanggil sudah memasangnya sendiri. */
  hideBackground?: boolean;
}

// Panggung arena panahan Gua Seribu Sayap: lantai gua, stalaktit, dan
// dudukan melayang Bat, berdiri di atas BatCaveBackground (Tahap 2).
export const CaveArcheryStage: React.FC<CaveArcheryStageProps> = ({
  position = [0, 0, 0],
  phase = 0,
  lightLevel,
  fogIntensity,
  hideBackground = false,
}) => (
  <group position={position}>
    {!hideBackground && <BatCaveBackground phase={phase} lightLevel={lightLevel} fogIntensity={fogIntensity} />}
    <mesh position={[0, -0.06, 0]} receiveShadow>
      <cylinderGeometry args={[3.3, 3.6, 0.12, 24]} />
      <meshStandardMaterial color="#44403c" roughness={1} />
    </mesh>
    <mesh position={[0, -0.01, 0]} receiveShadow>
      <cylinderGeometry args={[2.9, 3.1, 0.06, 24]} />
      <meshStandardMaterial color="#292524" roughness={1} />
    </mesh>
    {/* Platform tembak Raka */}
    <mesh position={[0, 0.05, 2.5]} castShadow receiveShadow>
      <cylinderGeometry args={[0.65, 0.8, 0.12, 10]} />
      <meshStandardMaterial color="#57534e" roughness={1} />
    </mesh>
    {/* Cincin tenggeran Bat di tengah arena */}
    <mesh position={[0, 0.02, -0.6]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.9, 1.05, 28]} />
      <meshBasicMaterial color="#a855f7" transparent opacity={0.35} side={2} depthWrite={false} />
    </mesh>
  </group>
);
