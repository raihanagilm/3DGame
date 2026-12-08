import React, { useMemo } from 'react';
import { getMonsterSkinTexture } from '../../textures';

export interface CaveLaneSegmentProps {
  position?: [number, number, number];
  /** Panjang segmen (tileable ke arah -Z). */
  length?: number;
  /** Indeks segmen untuk variasi batu yang deterministik. */
  segmentIndex?: number;
}

// Satu segmen lorong gua 3-jalur yang bisa disambung (tileable): lantai batu
// dengan garis pemisah jalur, dinding, dan kristal dinding.
export const CaveLaneSegment: React.FC<CaveLaneSegmentProps> = ({
  position = [0, 0, 0],
  length = 6,
  segmentIndex = 0,
}) => {
  const wallTex = useMemo(() => getMonsterSkinTexture('#44403c', '#292524'), []);
  return (
    <group position={position}>
      {/* Lantai 3 jalur */}
      <mesh position={[0, -0.05, -length / 2]} receiveShadow>
        <boxGeometry args={[3.3, 0.1, length]} />
        <meshStandardMaterial color="#57534e" roughness={1} />
      </mesh>
      {[-0.55, 0.55].map((x, i) => (
        <mesh key={i} position={[x, 0.006, -length / 2]}>
          <boxGeometry args={[0.05, 0.012, length]} />
          <meshStandardMaterial color="#a8a29e" roughness={0.9} />
        </mesh>
      ))}
      {/* Tepi jalur luar */}
      {[-1.62, 1.62].map((x, i) => (
        <mesh key={i} position={[x, 0.03, -length / 2]} receiveShadow>
          <boxGeometry args={[0.12, 0.16, length]} />
          <meshStandardMaterial color="#44403c" roughness={1} />
        </mesh>
      ))}
      {/* Dinding gua kiri-kanan */}
      {[-2.1, 2.1].map((x, i) => (
        <mesh key={i} position={[x, 1.1, -length / 2]} receiveShadow>
          <boxGeometry args={[0.8, 2.4, length]} />
          <meshStandardMaterial map={wallTex} roughness={1} />
        </mesh>
      ))}
      {/* Kristal dinding bergantian sisi per segmen */}
      {[0, 1].map((k) => {
        const side = (segmentIndex + k) % 2 === 0 ? -1 : 1;
        return (
          <group key={k} position={[side * 1.62, 0.75 + k * 0.5, -1.5 - k * 3]}>
            <mesh rotation={[0, 0, side * 0.7]}>
              <coneGeometry args={[0.09, 0.4, 6]} />
              <meshStandardMaterial color="#c084fc" emissive="#7e22ce" emissiveIntensity={0.7} roughness={0.3} />
            </mesh>
            <mesh position={[side * -0.1, -0.12, 0.05]} rotation={[0, 0, side * 0.9]}>
              <coneGeometry args={[0.06, 0.24, 6]} />
              <meshStandardMaterial color="#e9d5ff" emissive="#a855f7" emissiveIntensity={0.5} roughness={0.3} />
            </mesh>
          </group>
        );
      })}
      {/* Batu lantai acak deterministik */}
      {[0, 1, 2].map((k) => {
        const seed = segmentIndex * 3 + k;
        const x = ((seed * 37) % 26) / 10 - 1.3;
        const z = -((seed * 53) % Math.max(2, length - 1)) - 0.5;
        return (
          <mesh key={k} position={[x, 0.03, z]} castShadow>
            <dodecahedronGeometry args={[0.07 + (seed % 3) * 0.02, 0]} />
            <meshStandardMaterial color="#78716c" roughness={1} />
          </mesh>
        );
      })}
    </group>
  );
};
