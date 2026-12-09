import React, { useMemo } from 'react';
import { getLavaCrackleTexture } from '../../textures';
import { BambooTreeCluster } from '../../minigames/fire/BambooTreeCluster';
import type { BambooBurnStage } from '../../minigames/fire/BambooTreeCluster';
import { FloatingMotes, SceneFog } from '../shared';

export interface CraterBackgroundProps {
  position?: [number, number, number];
  phase?: number;
  /** 0..1 pijar lava & retakan bara (naik saat boss overheat). */
  lavaGlow?: number;
  /** 0..1 kepadatan abu beterbangan. */
  ashLevel?: number;
  /** 0..1 tingkat cahaya langit berasap. */
  lightLevel?: number;
  /** 0..1 kepadatan asap di atas kawah. */
  fogIntensity?: number;
  /** Status bakar 5 rumpun bambu yang dijaga (untuk gameplay Fire);
   *  default semua sehat seperti tampilan latar semula. */
  treeBurnStages?: BambooBurnStage[];
  /** Posisi [x, z] 5 rumpun bambu yang dijaga; default deretan belakang. */
  treePositions?: Array<[number, number]>;
}

// Background tematik Kawah Tanah Merah (Tahap 2): bibir kawah tanah merah,
// kolam lava & retakan bara di latar, langit berasap, abu beterbangan, dan
// hutan bambu di belakang posisi Raka — deretan 5 Rumpun Pohon yang dijaga.
export const CraterBackground: React.FC<CraterBackgroundProps> = ({
  position = [0, 0, 0],
  phase = 0,
  lavaGlow = 0.7,
  ashLevel = 0.5,
  lightLevel = 0.55,
  fogIntensity = 0.4,
  treeBurnStages,
  treePositions,
}) => {
  const lavaTex = useMemo(() => getLavaCrackleTexture(), []);
  const flicker = 0.92 + Math.sin(phase * 5.1) * 0.05 + Math.sin(phase * 11.7) * 0.03;
  return (
    <group position={position}>
      <SceneFog color="#5a3428" intensity={fogIntensity} />
      <ambientLight intensity={0.2 + lightLevel * 0.35} color="#ffb59a" />
      <pointLight position={[0, 2.2, -7.2]} intensity={(6 + lavaGlow * 16) * flicker} color="#ff7a1a" distance={22} />

      {/* Tanah merah kawah */}
      <mesh position={[0, -0.14, 0]} receiveShadow>
        <cylinderGeometry args={[10, 11, 0.18, 32]} />
        <meshStandardMaterial color="#7c2d22" roughness={1} />
      </mesh>
      <mesh position={[0, -0.04, 0]} receiveShadow>
        <cylinderGeometry args={[5.6, 6.2, 0.08, 28]} />
        <meshStandardMaterial color="#93392a" roughness={1} />
      </mesh>

      {/* Retakan bara menyala di tanah latar */}
      {[
        [-2.8, -1.8, 0.5],
        [3.1, -0.6, 1.2],
        [-3.6, 1.4, 2.4],
        [1.8, -3.1, 0.2],
      ].map(([x = 0, z = 0, rot = 0], i) => (
        <mesh key={i} position={[x, 0.012, z]} rotation={[-Math.PI / 2, 0, rot]}>
          <planeGeometry args={[1.5, 0.16]} />
          <meshStandardMaterial
            map={lavaTex}
            emissive="#ff5a00"
            emissiveMap={lavaTex}
            emissiveIntensity={(0.5 + lavaGlow * 1.3) * flicker}
            color="#1a0d08"
          />
        </mesh>
      ))}

      {/* Bibir kawah: busur batu merah di belakang + kolam lava di dalamnya */}
      {[-3.9, -2.6, -1.3, 0, 1.3, 2.6, 3.9].map((x, i) => {
        const dip = Math.abs(x) < 0.1 ? 0.25 : 0.55 + (i % 3) * 0.22;
        return (
          <mesh key={i} position={[x * 1.35, dip * 0.5, -9.2 - Math.abs(x) * 0.18]} castShadow>
            <dodecahedronGeometry args={[0.85 + (i % 2) * 0.2, 0]} />
            <meshStandardMaterial color="#6e241c" roughness={1} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.32, -10.3]}>
        <cylinderGeometry args={[3.1, 3.5, 0.3, 24]} />
        <meshStandardMaterial
          map={lavaTex}
          emissive="#ff6a00"
          emissiveMap={lavaTex}
          emissiveIntensity={(0.8 + lavaGlow * 1.6) * flicker}
          color="#200d06"
          roughness={0.6}
        />
      </mesh>

      {/* 5 rumpun bambu yang dijaga (posisi dari permainan: sayap arena,
          tidak menutupi pusat pandangan ke boss) */}
      {(treePositions ?? ([-3.4, -1.7, 0, 1.7, 3.4].map((x) => [x, 4.3]) as Array<[number, number]>)).map(([x, z], i) => (
        <BambooTreeCluster key={i} position={[x, 0, z]} phase={phase} burnStage={treeBurnStages?.[i] ?? 'healthy'} />
      ))}
      {/* Batang bambu tambahan sebagai dinding hutan di sisi arena */}
      {[-4.4, -3.9, 3.9, 4.4].map((x, i) => (
        <group key={i} position={[x, 0, -1.5 - (i % 2) * 2.2]}>
          {[0, 0.35].map((dx, k) => (
            <mesh key={k} position={[dx, 1.5, 0]} castShadow>
              <cylinderGeometry args={[0.06, 0.075, 3 + (i % 3) * 0.4, 7]} />
              <meshStandardMaterial color="#4d7c0f" roughness={0.8} />
            </mesh>
          ))}
          <mesh position={[0.15, 3.1 + (i % 3) * 0.2, 0]}>
            <sphereGeometry args={[0.55, 9, 7]} />
            <meshStandardMaterial color="#3f6212" roughness={1} />
          </mesh>
        </group>
      ))}

      <FloatingMotes
        phase={phase}
        count={Math.round(8 + ashLevel * 26)}
        color="#d6c7bd"
        size={0.028}
        spread={11}
        height={3.6}
        fallSpeed={0.05 + ashLevel * 0.06}
        opacity={0.3 + ashLevel * 0.5}
      />
    </group>
  );
};
