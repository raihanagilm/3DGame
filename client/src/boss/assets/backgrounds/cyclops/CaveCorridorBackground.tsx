import React from 'react';
import { CaveLaneSegment } from '../../minigames/cyclops/CaveLaneSegment';
import { CaveStalactite } from '../../minigames/cyclops/CaveStalactite';
import { GlowDisc, SceneFog } from '../shared';

export interface CaveCorridorBackgroundProps {
  position?: [number, number, number];
  phase?: number;
  /** 0..1 tingkat cahaya redup gua (kristal + ujung lorong). */
  lightLevel?: number;
  /** 0..1 kepadatan kabut gua di lorong. */
  fogIntensity?: number;
  /** Jumlah segmen lorong tileable yang diulang ke arah -Z. */
  segmentCount?: number;
}

const SEGMENT_LENGTH = 6;

// Background tematik Gua Mata Satu (Tahap 2): lorong gelap memanjang dari
// segmen 3-jalur tileable tahap 1 yang diulang jauh ke depan, langit-langit
// berstalaktit, berkas cahaya dari celah, dan ujung lorong bercahaya.
export const CaveCorridorBackground: React.FC<CaveCorridorBackgroundProps> = ({
  position = [0, 0, 0],
  phase: _phase = 0,
  lightLevel = 0.45,
  fogIntensity = 0.55,
  segmentCount = 5,
}) => {
  const endZ = -segmentCount * SEGMENT_LENGTH - 1.5;
  return (
    <group position={position}>
      <SceneFog color="#3a2d21" intensity={fogIntensity * 0.7} />

      {/* Tanah dasar gua di bawah segmen (menutup seluruh bidang pandang) */}
      <mesh position={[0, -0.04, -segmentCount * SEGMENT_LENGTH * 0.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[26, segmentCount * SEGMENT_LENGTH + 22]} />
        <meshStandardMaterial color="#453627" roughness={1} />
      </mesh>

      {/* Segmen lorong tileable berulang */}
      {Array.from({ length: segmentCount }).map((_, i) => (
        <CaveLaneSegment key={i} segmentIndex={0} position={[0, 0.02, -i * SEGMENT_LENGTH]} length={SEGMENT_LENGTH} />
      ))}

      {/* Langit-langit gua per segmen + stalaktit gantung */}
      {Array.from({ length: segmentCount }).map((_, i) => (
        <group key={i}>
          <mesh position={[0, 6.75, -i * SEGMENT_LENGTH - SEGMENT_LENGTH / 2]} receiveShadow>
            <boxGeometry args={[10.6, 0.5, SEGMENT_LENGTH + 0.1]} />
            <meshStandardMaterial color="#4c3d2e" roughness={1} />
          </mesh>
          {/* Stalaktit dekorasi hanya di tepi langit-langit, jauh dari jalur */}
          {[-4.1, 4.1].map((x, k) => (
            <CaveStalactite
              key={k}
              position={[x, 0, -i * SEGMENT_LENGTH - 2 - k * 2.6]}
              ceilY={6.45}
              length={0.95}
              dropProgress={0}
            />
          ))}
        </group>
      ))}

      {/* Stalagmit di tepi dinding */}
      {Array.from({ length: segmentCount }).map((_, i) => {
        const side = i % 2 === 0 ? -1 : 1;
        return (
          <mesh key={i} position={[side * 4.15, 0.3, -i * SEGMENT_LENGTH - 3]} castShadow>
            <coneGeometry args={[0.22, 0.6 + (i % 3) * 0.15, 7]} />
            <meshStandardMaterial color="#4a3b2c" roughness={1} />
          </mesh>
        );
      })}

      {/* Berkas cahaya dari celah langit-langit + titik terangnya */}
      <pointLight position={[0, 2.6, -4]} intensity={3 + lightLevel * 7} color="#fde68a" distance={12} />
      <pointLight position={[0, 4.4, -16]} intensity={2 + lightLevel * 6} color="#fde68a" distance={16} />

      {/* Ujung lorong: dinding gua gelap melengkung menutup di belakang boss,
          tanpa panel terang bertepi persegi. */}
      <mesh position={[0, 3.4, endZ - 1.5]}>
        <planeGeometry args={[22, 13]} />
        <meshStandardMaterial color="#2a1f2e" roughness={1} />
      </mesh>
      <mesh position={[0, 3.2, endZ - 0.8]} scale={[1.25, 1, 1]}>
        <circleGeometry args={[4.6, 28]} />
        <meshBasicMaterial color="#3b2a4a" transparent opacity={0.55} />
      </mesh>
      <GlowDisc position={[0, 3.4, endZ - 0.4]} radius={2.1} color="#a78bfa" opacity={0.16 + lightLevel * 0.12} />
      <pointLight position={[0, 3.1, endZ + 2.5]} intensity={2 + lightLevel * 5} color="#c4b5fd" distance={20} />

    </group>
  );
};
