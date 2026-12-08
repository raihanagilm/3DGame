import React, { useMemo } from 'react';
import { getMonsterSkinTexture } from '../../textures';
import { FloatingMotes, GlowDisc, SceneFog, ScatteredRocks, SkyDome } from '../shared';

export interface CliffBackgroundProps {
  position?: [number, number, number];
  phase?: number;
  /** 0..1 kepadatan debu beterbangan khas tebing kering. */
  dustLevel?: number;
  /** 0..1 tingkat cahaya sore (keemasan) di pelataran. */
  lightLevel?: number;
  /** 0..1 kabut tipis di jurang depan arena. */
  fogIntensity?: number;
}

// Background tematik Tebing Batu Karang (Tahap 2): pelataran batu, dinding
// tebing berlapis di belakang, langit sore terbuka, tepi jurang di depan,
// dan debu beterbangan. Lubang-lubang Golem tetap aset RockBurrowHole.
export const CliffBackground: React.FC<CliffBackgroundProps> = ({
  position = [0, 0, 0],
  phase = 0,
  dustLevel = 0.5,
  lightLevel = 0.75,
  fogIntensity = 0.15,
}) => {
  const cliffTex = useMemo(() => getMonsterSkinTexture('#8a7a63', '#5f5240'), []);
  const floorTex = useMemo(() => getMonsterSkinTexture('#9c8a70', '#6e5f49'), []);
  return (
    <group position={position}>
      <SkyDome color="#f6cf8e" />
      <SceneFog color="#e8cf9f" intensity={fogIntensity} />
      <GlowDisc position={[-9, 7.5, -24]} radius={3.4} color="#fff3c4" opacity={0.55 + lightLevel * 0.45} />
      <directionalLight position={[-5, 7, 2]} intensity={0.4 + lightLevel * 1.1} color="#ffd9a0" />

      {/* Pelataran tebing utama */}
      <mesh position={[0, -0.13, 0]} receiveShadow>
        <cylinderGeometry args={[6.4, 5.4, 0.22, 7]} />
        <meshStandardMaterial map={floorTex} roughness={1} />
      </mesh>
      <mesh position={[0, -0.01, 0]} receiveShadow>
        <cylinderGeometry args={[4.9, 5.3, 0.06, 7]} />
        <meshStandardMaterial color="#a08b6d" roughness={1} />
      </mesh>

      {/* Dinding tebing berlapis di belakang arena */}
      {[
        { w: 15, h: 2.2, y: 1.0, z: -6.4, d: 1.6 },
        { w: 12.5, h: 2.0, y: 2.9, z: -7.3, d: 1.5 },
        { w: 10, h: 1.9, y: 4.7, z: -8.1, d: 1.4 },
        { w: 7.5, h: 1.8, y: 6.4, z: -8.8, d: 1.3 },
      ].map((l, i) => (
        <mesh key={i} position={[0, l.y, l.z]} receiveShadow castShadow>
          <boxGeometry args={[l.w, l.h, l.d]} />
          <meshStandardMaterial map={cliffTex} roughness={1} />
        </mesh>
      ))}
      {/* Pilar batu samping */}
      {[-6.8, 6.8].map((x, i) => (
        <mesh key={i} position={[x, 1.7, -3.4]} castShadow>
          <boxGeometry args={[1.7, 3.6 + (i % 2) * 0.7, 1.7]} />
          <meshStandardMaterial map={cliffTex} roughness={1} />
        </mesh>
      ))}

      {/* Tepi jurang di depan: bibir pelataran + lereng gelap menurun + kabut jurang */}
      <mesh position={[0, -0.35, 5.6]} rotation={[0.5, 0, 0]} receiveShadow>
        <boxGeometry args={[13, 0.3, 2.4]} />
        <meshStandardMaterial color="#6e5f49" roughness={1} />
      </mesh>
      <mesh position={[0, -2.6, 9.5]}>
        <boxGeometry args={[26, 5.5, 10]} />
        <meshStandardMaterial color="#8a6f4d" roughness={1} />
      </mesh>
      <mesh position={[0, -0.9, 7.6]}>
        <planeGeometry args={[16, 2.2]} />
        <meshBasicMaterial color="#f3dfae" transparent opacity={0.1 + fogIntensity * 0.35} depthWrite={false} />
      </mesh>

      <ScatteredRocks count={12} color="#7d6c55" spread={10} seedBase={9} minSize={0.1} maxSize={0.42} avoidRadius={2.2} />
      <FloatingMotes
        phase={phase}
        count={Math.round(8 + dustLevel * 22)}
        color="#ffe9bd"
        size={0.03}
        spread={11}
        height={2.6}
        opacity={0.25 + dustLevel * 0.5}
      />
    </group>
  );
};
