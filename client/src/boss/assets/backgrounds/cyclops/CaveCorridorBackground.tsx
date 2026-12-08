import React from 'react';
import { CaveLaneSegment } from '../../minigames/cyclops/CaveLaneSegment';
import { CaveStalactite } from '../../minigames/cyclops/CaveStalactite';
import { GlowDisc, SceneFog, SkyDome } from '../shared';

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

  lightLevel = 0.45,
  fogIntensity = 0.55,
  segmentCount = 5,
}) => {
  const endZ = -segmentCount * SEGMENT_LENGTH - 1.5;
  return (
    <group position={position}>
      <SkyDome color="#171310" radius={60} />
      <SceneFog color="#241d18" intensity={fogIntensity} />

      {/* Tanah dasar gua di bawah segmen (menutup seluruh bidang pandang) */}
      <mesh position={[0, -0.04, -segmentCount * SEGMENT_LENGTH * 0.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[26, segmentCount * SEGMENT_LENGTH + 22]} />
        <meshStandardMaterial color="#241c15" roughness={1} />
      </mesh>

      {/* Segmen lorong tileable berulang */}
      {Array.from({ length: segmentCount }).map((_, i) => (
        <CaveLaneSegment key={i} segmentIndex={0} position={[0, 0.02, -i * SEGMENT_LENGTH]} length={SEGMENT_LENGTH} />
      ))}

      {/* Dinding samping penuh sepanjang koridor: bingkai pandangan
          tertutup batu, tidak ada bidang hitam kosong di tepi. */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 3.05, 1.55, -segmentCount * SEGMENT_LENGTH * 0.42]} receiveShadow>
          <boxGeometry args={[0.7, 3.4, segmentCount * SEGMENT_LENGTH + 16]} />
          <meshStandardMaterial color="#2b2119" roughness={1} />
        </mesh>
      ))}

      {/* Langit-langit gua lebar per segmen + stalaktit gantung HANYA di
          tepi dinding (dekorasi), tidak di tengah pandangan / jalur. */}
      {Array.from({ length: segmentCount }).map((_, i) => (
        <group key={i}>
          <mesh position={[0, 2.95, -i * SEGMENT_LENGTH - SEGMENT_LENGTH / 2]} receiveShadow>
            <boxGeometry args={[7.4, 0.5, SEGMENT_LENGTH + 0.1]} />
            <meshStandardMaterial color="#33291f" roughness={1} />
          </mesh>
          {[-1, 1].map((side, k) => (
            <group key={k} position={[side * 2.45, 0.45, -i * SEGMENT_LENGTH - 1.6 - k * 3]}>
              <CaveStalactite laneIndex={0} dropProgress={0} cracked={k === 1} />
            </group>
          ))}
        </group>
      ))}

      {/* Stalagmit di tepi dinding */}
      {Array.from({ length: segmentCount }).map((_, i) => (
        <mesh key={i} position={[-1.85, 0.3, -i * SEGMENT_LENGTH - 3]} castShadow>
          <coneGeometry args={[0.22, 0.68, 7]} />
          <meshStandardMaterial color="#4a3b2c" roughness={1} />
        </mesh>
      ))}

      {/* Cahaya gua dari titik lampu saja (tanpa bidang transparan
          melintangi koridor — keluhan coba Raihan). */}
      <pointLight position={[-0.7, 1.6, -7.5]} intensity={2 + lightLevel * 6} color="#fde68a" distance={9} />

      {/* Ujung lorong bercahaya: pintu keluar gua */}
      <GlowDisc position={[0, 1.6, endZ]} radius={1.9} color="#fef3c7" opacity={0.35 + lightLevel * 0.6} />
      <pointLight position={[0, 1.6, endZ + 2.5]} intensity={4 + lightLevel * 10} color="#fde68a" distance={14} />

    </group>
  );
};
