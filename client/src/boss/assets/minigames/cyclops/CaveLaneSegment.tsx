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
  const wallTex = useMemo(() => getMonsterSkinTexture('#5b4c3d', '#3d3227'), []);
  return (
    <group position={position}>
      {/* Lantai 3 jalur */}
      <mesh position={[0, -0.05, -length / 2]} receiveShadow>
        <boxGeometry args={[9.2, 0.1, length]} />
        <meshStandardMaterial color="#6d5c49" roughness={1} />
      </mesh>
      {/* Garis pemisah jalur: lurus ke titik hilang di ujung koridor */}
      {[-1.25, 1.25].map((x, i) => (
        <mesh key={i} position={[x, 0.014, -length / 2]}>
          <boxGeometry args={[0.06, 0.012, length]} />
          <meshStandardMaterial color="#e7e5e4" roughness={0.85} />
        </mesh>
      ))}
      {[-3.75, 3.75].map((x, i) => (
        <mesh key={i} position={[x, 0.014, -length / 2]}>
          <boxGeometry args={[0.05, 0.012, length]} />
          <meshStandardMaterial color="#facc15" roughness={0.85} />
        </mesh>
      ))}
      {/* Tepi jalur luar */}
      {/* Dinding gua kiri-kanan, cukup lebar mengisi bingkai pandangan */}
      {[-4.9, 4.9].map((x, i) => (
        <mesh key={i} position={[x, 3.1, -length / 2]} receiveShadow>
          <boxGeometry args={[1.0, 6.4, length]} />
          <meshStandardMaterial map={wallTex} roughness={1} />
        </mesh>
      ))}
      {/* Pilar batu di tepi dinding per segmen (penanda kedalaman teratur) */}
      {[-4.35, 4.35].map((x, i) => (
        <mesh key={i} position={[x, 2.85, -0.25]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 5.9, 0.5]} />
          <meshStandardMaterial color="#4c3f31" roughness={1} />
        </mesh>
      ))}
      {/* Kristal dinding bergantian sisi per segmen */}
      {[0, 1].map((k) => {
        const side = (segmentIndex + k) % 2 === 0 ? -1 : 1;
        return (
          <group key={k} position={[side * 4.3, 0.75 + k * 0.5, -1.5 - k * 3]}>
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
      {/* Batu lantai hanya di tepi luar jalur, tidak mengacaukan kisi 3 jalur */}
      {[0, 1, 2].map((k) => {
        const seed = segmentIndex * 3 + k;
        const x = (k % 2 === 0 ? -1 : 1) * (4.0 + ((seed * 37) % 4) / 10);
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
