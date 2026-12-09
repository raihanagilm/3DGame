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
    {/* Stalaktit langit-langit HANYA di tepi panggung: tidak pernah
        menutupi wajah boss / cincin simpul titik lemah */}
    {[-3.1, -2.55, 2.55, 3.1].map((x, i) => (
      <mesh key={i} position={[x, 3.05 - (i % 2) * 0.15, -0.6 - (i % 3) * 0.7]} rotation={[Math.PI, 0, 0]} castShadow>
        <coneGeometry args={[0.16, 0.8 + (i % 2) * 0.3, 7]} />
        <meshStandardMaterial color="#57534e" roughness={1} />
      </mesh>
    ))}
    {/* Kristal gua penerang */}
    {[-2.4, 2.4].map((x, i) => (
      <group key={i} position={[x, 0.25, -1.6]}>
        <mesh rotation={[0, 0, x > 0 ? -0.4 : 0.4]}>
          <coneGeometry args={[0.13, 0.55, 6]} />
          <meshStandardMaterial color="#c084fc" emissive="#7e22ce" emissiveIntensity={0.8 + Math.sin(phase * 2 + i) * 0.15} roughness={0.3} />
        </mesh>
      </group>
    ))}
    {/* Cincin tenggeran Bat di tengah arena */}
    <mesh position={[0, 0.02, -0.6]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.9, 1.05, 28]} />
      <meshBasicMaterial color="#a855f7" transparent opacity={0.35} side={2} depthWrite={false} />
    </mesh>
  </group>
);
