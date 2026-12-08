import React from 'react';
import { StunStars } from '../../shared';

export type BurrowOccupant = 'none' | 'golem' | 'helmetGolem' | 'miniGolem' | 'bomb';

export interface RockBurrowHoleProps {
  position?: [number, number, number];
  /** Siapa yang sedang menyembul dari lubang ini. */
  occupant?: BurrowOccupant;
  /** Kemajuan sembul 0..1 milik penghuni lubang. */
  emergeProgress?: number;
  /** Mata mengintip (fake-out) tanpa tubuh menyembul: 0..1. */
  peekProgress?: number;
  phase?: number;
}

// Lubang terowongan batu arena Whack-a-Golem: gundukan retak dengan mulut
// gelap; penghuni (Golem/bom/mini) dirender oleh pemanggil di atas lubang ini.
export const RockBurrowHole: React.FC<RockBurrowHoleProps> = ({
  position = [0, 0, 0],
  occupant = 'none',
  emergeProgress = 0,
  peekProgress = 0,
  phase = 0,
}) => {
  const shake = occupant !== 'none' && emergeProgress > 0 && emergeProgress < 1 ? Math.sin(phase * 40) * 0.012 : 0;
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
      {/* Mulut lubang */}
      <mesh position={[0, 0.17, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.4, 20]} />
        <meshStandardMaterial color="#0c0a09" roughness={1} />
      </mesh>
      <mesh position={[0, 0.16, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.4, 0.47, 20]} />
        <meshStandardMaterial color="#292524" roughness={1} />
      </mesh>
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
    </group>
  );
};
