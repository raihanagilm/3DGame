import React from 'react';
import { StunStars } from '../../shared';

export type BurrowOccupant = 'none' | 'golem' | 'helmetGolem' | 'miniGolem' | 'bomb' | 'powerup';

export interface RockBurrowHoleProps {
  position?: [number, number, number];
  /** Siapa yang sedang menyembul dari lubang ini. */
  occupant?: BurrowOccupant;
  /** Kemajuan sembul 0..1 milik penghuni lubang. */
  emergeProgress?: number;
  /** Mata mengintip (fake-out) tanpa tubuh menyembul: 0..1. */
  peekProgress?: number;
  /** Antisipasi kemunculan 0..1: tepi berdenyut bercahaya + debu kecil. */
  anticipation?: number;
  phase?: number;
}

// Lubang terowongan batu arena Whack-a-Golem: gundukan retak dengan mulut
// gelap; penghuni (Golem/bom/mini) dirender oleh pemanggil di atas lubang ini.
export const RockBurrowHole: React.FC<RockBurrowHoleProps> = ({
  position = [0, 0, 0],
  occupant = 'none',
  emergeProgress = 0,
  peekProgress = 0,
  anticipation = 0,
  phase = 0,
}) => {
  const shake = occupant !== 'none' && emergeProgress > 0 && emergeProgress < 1 ? Math.sin(phase * 40) * 0.012 : 0;
  // Saat bersembunyi: tepi lubang bergoyang pelan + kepulan debu berkala.
  const hidden = occupant === 'none' && anticipation <= 0;
  const seed = position[0] * 1.7 + position[2] * 2.3;
  const rimWobble = hidden ? 1 + Math.sin(phase * 2.2 + seed) * 0.015 : 1;
  const dustCycle = (phase * 0.35 + Math.abs(seed) * 0.37) % 1;
  return (
    <group position={[position[0] + shake, position[1], position[2]]}>
      {/* Gundukan batu */}
      <mesh position={[0, 0.05, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.52, 0.72, 0.22, 9]} />
        <meshStandardMaterial color="#57534e" roughness={0.95} />
      </mesh>
      {[0.4, 2.2, 4.1].map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * 0.6, 0.05, Math.sin(a) * 0.6]} castShadow>
          <dodecahedronGeometry args={[0.11 - i * 0.02, 0]} />
          <meshStandardMaterial color="#44403c" roughness={1} />
        </mesh>
      ))}
      {/* Mulut lubang dengan bayangan dalam bergradasi ke dasar */}
      <group scale={[rimWobble, 1, rimWobble]}>
        <mesh position={[0, 0.165, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.4, 20]} />
          <meshStandardMaterial color="#292524" roughness={1} />
        </mesh>
        <mesh position={[0, 0.17, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.31, 20]} />
          <meshStandardMaterial color="#1c1917" roughness={1} />
        </mesh>
        <mesh position={[0, 0.175, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.21, 18]} />
          <meshStandardMaterial color="#0c0a09" roughness={1} />
        </mesh>
        <mesh position={[0, 0.16, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.4, 0.47, 20]} />
          <meshStandardMaterial color="#292524" roughness={1} />
        </mesh>
      </group>
      {/* Rumput kecil di tepi lubang */}
      {[0.5, 1.6, 2.8, 4.0, 5.3].map((a, i) => (
        <group key={i} position={[Math.cos(a) * 0.58, 0.14, Math.sin(a) * 0.58]}>
          {[-0.16, 0, 0.16].map((tilt, k) => (
            <mesh
              key={k}
              position={[tilt * 0.14, 0.09, 0]}
              rotation={[Math.sin(a) * 0.35, 0, tilt - Math.cos(a) * 0.35 + Math.sin(phase * 2 + i + k) * 0.05]}
            >
              <coneGeometry args={[0.028, 0.2 + ((i + k) % 3) * 0.05, 5]} />
              <meshStandardMaterial color={k === 1 ? '#4d7c0f' : '#65a30d'} roughness={1} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Antisipasi: tepi berdenyut bercahaya lembut + kepulan debu */}
      {anticipation > 0.02 && (
        <group>
          <mesh position={[0, 0.19, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[
                0.42 + Math.sin(phase * 12) * 0.03,
                0.56 + Math.sin(phase * 12) * 0.04,
                24,
              ]}
            />
            <meshBasicMaterial
              color="#fbbf24"
              transparent
              opacity={0.35 + anticipation * 0.55}
              side={2}
              depthWrite={false}
            />
          </mesh>
          {[0, 1, 2].map((k) => {
            const cyc = (phase * 2.2 + k / 3) % 1;
            return (
              <mesh
                key={k}
                position={[
                  Math.sin(seed + k * 2.4) * 0.18,
                  0.22 + cyc * 0.34,
                  Math.cos(seed + k * 2.4) * 0.18,
                ]}
              >
                <sphereGeometry args={[0.06 + cyc * 0.09, 8, 8]} />
                <meshBasicMaterial color="#d6d3d1" transparent opacity={0.5 * (1 - cyc) * anticipation} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      )}
      {/* Bersembunyi: kepulan debu kecil berkala dari mulut lubang */}
      {hidden && dustCycle < 0.5 && (
        <mesh position={[Math.sin(seed) * 0.1, 0.2 + dustCycle * 0.3, Math.cos(seed) * 0.1]}>
          <sphereGeometry args={[0.05 + dustCycle * 0.1, 8, 8]} />
          <meshBasicMaterial color="#d6d3d1" transparent opacity={0.28 * (1 - dustCycle * 2)} depthWrite={false} />
        </mesh>
      )}
      {/* Mata oranye mengintip (fake-out Golem fase marah) */}
      {peekProgress > 0.02 && (
        <group position={[0, 0.2 + peekProgress * 0.06, 0.1]}>
          {[-0.11, 0.11].map((x, i) => (
            <mesh key={i} position={[x, 0, 0]}>
              <boxGeometry args={[0.13, 0.05, 0.03]} />
              <meshStandardMaterial color="#fb923c" emissive="#f97316" emissiveIntensity={1.8 * peekProgress} />
            </mesh>
          ))}
        </group>
      )}
      {occupant === 'bomb' && emergeProgress > 0.5 && (
        <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.42, 0.5, 20]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.5 + Math.sin(phase * 8) * 0.3} side={2} depthWrite={false} />
        </mesh>
      )}
      {occupant === 'miniGolem' && emergeProgress > 0.9 && <StunStars phase={phase} y={0.75} count={2} />}
      {occupant === 'powerup' && emergeProgress > 0.25 && (
        <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.42, 0.54, 28]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.65 + Math.sin(phase * 7) * 0.25} side={2} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
