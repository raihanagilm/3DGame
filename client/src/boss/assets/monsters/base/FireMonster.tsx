import React, { useMemo } from 'react';
import type { MonsterProps } from './SlimeMonster';
import { getLavaCrackleTexture } from './monsterTextures';

export const FireMonster: React.FC<
  MonsterProps & {
    /** Kekuatan api tubuh 0..1: 1 normal, meredup saat nyawa rendah,
     *  0 padam total saat boss kalah (mahkota & pijar menyusut). */
    flame01?: number;
    /** Cahaya mata 0..1: meredup saat boss melemah/kalah. */
    eye01?: number;
    /** Kedua lengan terangkat 0..1 saat memanggil anak buah. */
    armRaise01?: number;
  }
> = ({ position = [0, 0, 0], rotationY = 0, animPhase = 0, flame01 = 1, eye01 = 1, armRaise01 = 0 }) => {
  const armRaise = Math.max(0, Math.min(1, armRaise01));
  const lavaTex = useMemo(() => getLavaCrackleTexture(), []);
  const flame = Math.max(0, Math.min(1, flame01));
  const eye = Math.max(0, Math.min(1, eye01));
  const flicker = (1 + Math.sin(animPhase * 4) * 0.08) * (0.25 + flame * 0.75);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Kaki Obsidian + Pelindung Lutut Magma */}
      {[-0.19, 0.19].map((lx, i) => (
        <group key={i} position={[lx, 0, 0]}>
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.14, 0.44, 10]} />
            <meshStandardMaterial color="#1c1917" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.3, 0.1]}>
            <boxGeometry args={[0.12, 0.1, 0.06]} />
            <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={1.1 * (0.25 + flame * 0.75)} />
          </mesh>
        </group>
      ))}

      {/* Badan Lava Retak-Retak + Cincin Aura Api di Pinggang */}
      <mesh position={[0, 0.72, 0]} castShadow>
        <cylinderGeometry args={[0.36, 0.28, 0.68, 16]} />
        <meshStandardMaterial map={lavaTex} emissive="#dc2626" emissiveIntensity={0.35 * (0.3 + flame * 0.7)} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.45, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.32, 0.035, 8, 20]} />
        <meshStandardMaterial color="#facc15" emissive="#f97316" emissiveIntensity={1.2 * (0.25 + flame * 0.75)} />
      </mesh>
      <mesh position={[0, 0.74, 0.28]}>
        <sphereGeometry args={[0.17, 12, 12]} />
        <meshStandardMaterial color="#facc15" emissive="#f97316" emissiveIntensity={1.3 * (0.2 + flame * 0.8)} />
      </mesh>

      {/* Pelat zirah obsidian di bahu */}
      {[-0.36, 0.36].map((px, i) => (
        <mesh key={i} position={[px, 0.96, 0]} rotation={[0, 0, i === 0 ? 0.3 : -0.3]}>
          <boxGeometry args={[0.24, 0.16, 0.34]} />
          <meshStandardMaterial color="#1c1917" roughness={0.8} />
        </mesh>
      ))}

      {/* Lengan Bercakar Bara Api */}
      {[-0.45, 0.45].map((ax, i) => (
        <group key={i} position={[ax, 0.85, 0]} rotation={[0, 0, (i === 0 ? 0.35 : -0.35) + (i === 0 ? -1 : 1) * armRaise * 2.45]}>
          <mesh position={[0, -0.18, 0]} castShadow>
            <capsuleGeometry args={[0.08, 0.24, 6, 10]} />
            <meshStandardMaterial color="#1c1917" roughness={0.75} />
          </mesh>
          <mesh position={[0, -0.36, 0]}>
            <sphereGeometry args={[0.095, 10, 10]} />
            <meshStandardMaterial color="#fb923c" emissive="#f97316" emissiveIntensity={1.35 * (0.25 + flame * 0.75)} />
          </mesh>
        </group>
      ))}

      {/* Kepala Lava + Mahkota Api 7 Lidah + Percikan Bara Melayang */}
      <group position={[0, 1.24, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.32, 18, 16]} />
          <meshStandardMaterial map={lavaTex} emissive="#dc2626" emissiveIntensity={0.35 * (0.3 + flame * 0.7)} roughness={0.45} />
        </mesh>

        <group position={[0, 0.28, 0]} scale={[0.35 + flame * 0.65, flicker, 0.35 + flame * 0.65]}>
          <mesh position={[0, 0.2, 0]}>
            <coneGeometry args={[0.16, 0.48, 7]} />
            <meshStandardMaterial color="#facc15" emissive="#f97316" emissiveIntensity={1.45 * (0.15 + flame * 0.85)} />
          </mesh>
          {[-0.17, 0.17].map((fx, i) => (
            <mesh key={i} position={[fx, 0.1, 0]} rotation={[0, 0, i === 0 ? 0.32 : -0.32]}>
              <coneGeometry args={[0.1, 0.32, 6]} />
              <meshStandardMaterial color="#fb923c" emissive="#ea580c" emissiveIntensity={1.25 * (0.15 + flame * 0.85)} />
            </mesh>
          ))}
          {[-0.12, 0.12].map((fx, i) => (
            <mesh key={`b-${i}`} position={[fx, 0.12, -0.12]} rotation={[-0.25, 0, 0]}>
              <coneGeometry args={[0.09, 0.28, 6]} />
              <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={1.1 * (0.15 + flame * 0.85)} />
            </mesh>
          ))}
          {[-0.08, 0.08].map((fx, i) => (
            <mesh key={`f-${i}`} position={[fx, 0.12, 0.1]} rotation={[0.25, 0, 0]}>
              <coneGeometry args={[0.07, 0.22, 6]} />
              <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={1.4 * (0.15 + flame * 0.85)} />
            </mesh>
          ))}
        </group>

        {[
          [-0.42, 0.26, 0.1],
          [0.44, 0.18, -0.08],
          [0.08, 0.56, 0.14],
        ].map(([sx = 0, sy = 0, sz = 0], i) => (
          <mesh key={i} position={[sx, sy + Math.sin(animPhase * 3 + i) * 0.05, sz]}>
            <octahedronGeometry args={[0.04 * (0.3 + flame * 0.7), 0]} />
            <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={1.6 * (0.1 + flame * 0.9)} />
          </mesh>
        ))}

        {[-0.12, 0.12].map((ex, i) => (
          <mesh key={i} position={[ex, 0.04, 0.29]} rotation={[0, 0, i === 0 ? -0.28 : 0.28]}>
            <boxGeometry args={[0.12, 0.055, 0.03]} />
            <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={1.6 * (0.08 + eye * 0.92)} />
          </mesh>
        ))}
        <mesh position={[0, -0.13, 0.29]}>
          <boxGeometry args={[0.28, 0.075, 0.04]} />
          <meshStandardMaterial color="#1c1917" />
        </mesh>
        {[-0.08, 0.08].map((tx, i) => (
          <mesh key={i} position={[tx, -0.11, 0.31]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.02, 0.05, 5]} />
            <meshStandardMaterial color="#facc15" emissive="#f97316" emissiveIntensity={1.0 * (0.15 + flame * 0.85)} />
          </mesh>
        ))}
      </group>
    </group>
  );
};
