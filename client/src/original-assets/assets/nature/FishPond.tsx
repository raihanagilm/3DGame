import React, { useEffect, useMemo } from 'react';
import { getWoodPlankTexture } from './natureTextures';
import { PondFish, type FishSpecies } from './PondFish';
import { createStylizedWaterMaterial, getPondBedTexture } from './waterShader';

export interface FishPondProps {
  position?: [number, number, number];
  rotationY?: number;
  timeSeconds?: number;
  scale?: number;
}

const SWIMMERS: Array<{
  species: FishSpecies;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
  y: number;
  scale: number;
}> = [
  { species: 'koi-kohaku', rx: 1.05, rz: 0.72, speed: 0.55, phase: 0.2, y: 0.17, scale: 1.35 },
  { species: 'koi-sanke', rx: 0.9, rz: 0.62, speed: -0.48, phase: 2.1, y: 0.16, scale: 1.3 },
  { species: 'koi-gold', rx: 1.15, rz: 0.8, speed: 0.42, phase: 4.0, y: 0.18, scale: 1.25 },
  { species: 'goldfish-ranchu', rx: 0.55, rz: 0.42, speed: 0.68, phase: 1.2, y: 0.19, scale: 1.15 },
  { species: 'goldfish-ranchu', rx: 0.62, rz: 0.46, speed: -0.62, phase: 3.8, y: 0.18, scale: 1.05 },
  { species: 'betta-blue', rx: 0.78, rz: 0.52, speed: 0.5, phase: 5.1, y: 0.2, scale: 1.1 },
  { species: 'betta-blue', rx: 0.45, rz: 0.35, speed: -0.58, phase: 0.8, y: 0.19, scale: 1.0 },
  { species: 'neon-tetra', rx: 1.25, rz: 0.88, speed: 0.85, phase: 0.0, y: 0.21, scale: 0.75 },
  { species: 'neon-tetra', rx: 1.2, rz: 0.85, speed: 0.85, phase: 0.35, y: 0.2, scale: 0.72 },
  { species: 'neon-tetra', rx: 1.28, rz: 0.9, speed: 0.85, phase: 0.7, y: 0.21, scale: 0.74 },
  { species: 'koi-kohaku', rx: 0.72, rz: 0.55, speed: -0.52, phase: 4.8, y: 0.16, scale: 1.2 },
];

function LilyPad({
  position,
  hasFlower,
  flowerColor = '#F472B6',
}: {
  position: [number, number, number];
  hasFlower?: boolean;
  flowerColor?: string;
}) {
  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.2, 18, 0.25, Math.PI * 1.82]} />
        <meshStandardMaterial color="#22C55E" roughness={0.65} />
      </mesh>
      {hasFlower && (
        <group position={[0, 0.03, 0]}>
          <mesh position={[0, 0.02, 0]}>
            <sphereGeometry args={[0.032, 10, 10]} />
            <meshStandardMaterial color="#FACC15" />
          </mesh>
          {[0, 1.05, 2.1, 3.14, 4.19, 5.24].map((a, i) => (
            <mesh
              key={i}
              position={[Math.cos(a) * 0.048, 0.02, Math.sin(a) * 0.048]}
              rotation={[0.3, -a, 0]}
              scale={[1, 0.45, 1.3]}
            >
              <sphereGeometry args={[0.032, 8, 8]} />
              <meshStandardMaterial color={flowerColor} roughness={0.45} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

export const FishPond: React.FC<FishPondProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  timeSeconds = 0,
  scale = 1,
}) => {
  const bedTex = useMemo(() => getPondBedTexture(), []);
  const woodTex = useMemo(() => getWoodPlankTexture(), []);
  const waterMat = useMemo(() => createStylizedWaterMaterial(), []);

  useEffect(() => {
    if (waterMat.uniforms.uTime) waterMat.uniforms.uTime.value = timeSeconds;
  }, [waterMat, timeSeconds]);

  const stoneAngles = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2);

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={[scale, scale, scale]}>
      {/* Pebbled Pond Bed */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} receiveShadow>
        <circleGeometry args={[1.95, 36]} />
        <meshStandardMaterial map={bedTex} roughness={0.85} />
      </mesh>

      {/* River Boulder Rim */}
      {stoneAngles.map((a, i) => {
        const r = 1.92 + (i % 3) * 0.06;
        const sx = 0.26 + (i % 4) * 0.045;
        const sy = 0.16 + (i % 3) * 0.04;
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * r, sy * 0.65, Math.sin(a) * r * 0.82]}
            scale={[1.2, 0.8, 1]}
            rotation={[0, a, 0]}
            castShadow
            receiveShadow
          >
            <dodecahedronGeometry args={[sx, 1]} />
            <meshStandardMaterial
              color={i % 2 === 0 ? '#94A3B8' : '#64748B'}
              roughness={0.88}
            />
          </mesh>
        );
      })}

      {/* 11 Swimming Fish Across 6 Species */}
      {SWIMMERS.map((f, idx) => {
        const angle = f.phase + timeSeconds * f.speed;
        const x = Math.cos(angle) * f.rx;
        const z = Math.sin(angle) * f.rz;
        const dir = f.speed >= 0 ? -angle : -angle + Math.PI;
        return (
          <PondFish
            key={idx}
            species={f.species}
            position={[x, f.y, z]}
            rotationY={dir}
            swimPhase={timeSeconds + f.phase}
            scale={f.scale}
          />
        );
      })}

      {/* Custom GLSL Translucent Animated Water Surface */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.26, 0]}
        scale={[1.0, 0.82, 1.0]}
        material={waterMat}
      >
        <circleGeometry args={[1.88, 48]} />
      </mesh>

      {/* Floating Lily Pads & Lotus Flowers */}
      <LilyPad position={[-0.95, 0.28, 0.48]} hasFlower flowerColor="#F472B6" />
      <LilyPad position={[-0.68, 0.28, 0.68]} />
      <LilyPad position={[0.92, 0.28, -0.45]} hasFlower flowerColor="#FFFFFF" />
      <LilyPad position={[1.15, 0.28, -0.18]} />

      {/* Bamboo Water Spout (Pancuran Bambu) + Falling Stream */}
      <group position={[-1.05, 0.25, -0.95]} rotation={[0, 0.5, 0]}>
        <mesh position={[0, 0.32, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.085, 0.65, 12]} />
          <meshStandardMaterial color="#65A30D" roughness={0.6} />
        </mesh>
        <mesh position={[0.18, 0.52, 0]} rotation={[0, 0, -1.15]} castShadow>
          <cylinderGeometry args={[0.055, 0.06, 0.56, 12]} />
          <meshStandardMaterial color="#84CC16" roughness={0.55} />
        </mesh>
        <mesh position={[0.42, 0.22, 0]}>
          <cylinderGeometry args={[0.025, 0.045, 0.44, 10]} />
          <meshStandardMaterial color="#BAE6FD" transparent opacity={0.78} />
        </mesh>
      </group>

      {/* Wooden Viewing Deck on Front-Right Edge */}
      <group position={[1.65, 0.14, 0.95]} rotation={[0, -0.45, 0]}>
        {[-0.28, -0.1, 0.08, 0.26].map((dz, i) => (
          <mesh key={i} position={[0, 0.04, dz]} castShadow receiveShadow>
            <boxGeometry args={[1.25, 0.06, 0.15]} />
            <meshStandardMaterial map={woodTex} roughness={0.72} />
          </mesh>
        ))}
      </group>
    </group>
  );
};
