import React, { useMemo } from 'react';
import type { LivestockProps } from './Chicken';
import { getCowHolsteinTexture, getFurTexture } from './livestockTextures';

export const Cow: React.FC<LivestockProps> = ({
  variant = 'female',
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const isMale = variant === 'male';
  const isChild = variant === 'child';
  const scale = isChild ? 0.58 : isMale ? 1.12 : 1.0;

  const holsteinTex = useMemo(() => getCowHolsteinTexture(), []);
  const bullTex = useMemo(() => getFurTexture('#451a03', '#1c1917'), []);
  const bodyTex = isMale ? bullTex : holsteinTex;

  const legSwing = Math.sin(animPhase * 2.5) * 0.25;
  const tailWag = Math.sin(animPhase * 4) * 0.25;
  const headNod = Math.sin(animPhase * 2.5) * 0.05;

  const legs: [number, number, number][] = [
    [-0.19, 0.42, 0.28],
    [0.19, 0.42, 0.28],
    [-0.19, 0.42, -0.28],
    [0.19, 0.42, -0.28],
  ];

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* 4 Kaki bergerak diagonal + kuku (terhubung rapat ke badan) */}
      {legs.map(([lx = 0, ly = 0, lz = 0], i) => {
        const dir = i === 0 || i === 3 ? 1 : -1;
        return (
          <group key={i} name={`anim-leg-${i}`} position={[lx, ly, lz]} rotation={[legSwing * dir, 0, 0]}>
            <mesh position={[0, -0.21, 0]} castShadow>
              <cylinderGeometry args={[0.078, 0.065, 0.42, 10]} />
              <meshStandardMaterial map={bodyTex} roughness={0.75} />
            </mesh>
            <mesh position={[0, -0.4, 0]}>
              <cylinderGeometry args={[0.07, 0.075, 0.05, 10]} />
              <meshStandardMaterial color="#1c1917" />
            </mesh>
          </group>
        );
      })}

      {/* Badan Sapi + Punuk Bahu Banteng + Ambing & 4 Puting Betina */}
      <mesh position={[0, 0.62, 0]} scale={[0.92, 0.85, 1.45]} castShadow receiveShadow>
        <sphereGeometry args={[0.36, 18, 14]} />
        <meshStandardMaterial map={bodyTex} roughness={0.75} />
      </mesh>
      {isMale && (
        <mesh position={[0, 0.88, 0.28]} castShadow>
          <sphereGeometry args={[0.24, 14, 12]} />
          <meshStandardMaterial map={bodyTex} roughness={0.8} />
        </mesh>
      )}
      {variant === 'female' && (
        <group position={[0, 0.32, -0.2]}>
          <mesh>
            <sphereGeometry args={[0.14, 10, 10]} />
            <meshStandardMaterial color="#fbcfe8" />
          </mesh>
          {[
            [-0.05, -0.12, 0.05],
            [0.05, -0.12, 0.05],
            [-0.05, -0.12, -0.05],
            [0.05, -0.12, -0.05],
          ].map(([tx = 0, ty = 0, tz = 0], i) => (
            <mesh key={i} position={[tx, ty, tz]}>
              <cylinderGeometry args={[0.018, 0.014, 0.06, 6]} />
              <meshStandardMaterial color="#f472b6" />
            </mesh>
          ))}
        </group>
      )}

      {/* Ekor bergoyang */}
      <group name="anim-tail" position={[0, 0.78, -0.52]} rotation={[0.4, 0, tailWag]}>
        <mesh position={[0, -0.18, -0.04]}>
          <cylinderGeometry args={[0.02, 0.015, 0.36, 6]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh position={[0, -0.38, -0.06]}>
          <sphereGeometry args={[0.045, 8, 8]} />
          <meshStandardMaterial color="#1c1917" />
        </mesh>
      </group>

      {/* Leher penghubung badan ke kepala */}
      <mesh position={[0, 0.72, 0.44]} rotation={[0.55, 0, 0]} castShadow>
        <cylinderGeometry args={[0.17, 0.22, 0.32, 12]} />
        <meshStandardMaterial map={bodyTex} roughness={0.75} />
      </mesh>

      {/* Kepala, Moncong Pink Berlubang Hidung, Mata Berlapis, Telinga, Tanduk & Cincin */}
      <group name="anim-head" position={[0, 0.8, 0.56]} rotation={[headNod, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.44, 0.4, 0.42]} />
          <meshStandardMaterial map={bodyTex} roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.08, 0.23]}>
          <boxGeometry args={[0.36, 0.2, 0.1]} />
          <meshStandardMaterial color="#fbcfe8" roughness={0.6} />
        </mesh>
        {/* 2 Lubang hidung */}
        {[-0.09, 0.09].map((nx, i) => (
          <mesh key={i} position={[nx, -0.05, 0.285]}>
            <sphereGeometry args={[0.025, 6, 6]} />
            <meshStandardMaterial color="#9d174d" />
          </mesh>
        ))}
        {isMale && (
          <mesh position={[0, -0.14, 0.29]}>
            <torusGeometry args={[0.05, 0.014, 8, 14]} />
            <meshStandardMaterial color="#facc15" metalness={0.7} />
          </mesh>
        )}
        {/* Mata berlapis */}
        {[-0.14, 0.14].map((ex, i) => (
          <group key={i} position={[ex, 0.06, 0.215]}>
            <mesh>
              <sphereGeometry args={[0.045, 10, 10]} />
              <meshStandardMaterial color="#ffffff" />
            </mesh>
            <mesh position={[0, 0, 0.028]}>
              <sphereGeometry args={[0.026, 8, 8]} />
              <meshStandardMaterial color="#090d16" />
            </mesh>
          </group>
        ))}
        {/* Telinga + bagian dalam pink */}
        {[-0.27, 0.27].map((ex, i) => (
          <group key={i} position={[ex, 0.1, 0]} rotation={[0, 0, i === 0 ? 0.4 : -0.4]}>
            <mesh>
              <boxGeometry args={[0.16, 0.08, 0.06]} />
              <meshStandardMaterial color={isMale ? '#451a03' : '#1e293b'} />
            </mesh>
            <mesh position={[0, 0, 0.032]}>
              <boxGeometry args={[0.1, 0.04, 0.01]} />
              <meshStandardMaterial color="#fbcfe8" />
            </mesh>
          </group>
        ))}
        {!isChild &&
          [-0.18, 0.18].map((hx, i) => (
            <mesh
              key={i}
              position={[hx, 0.25, 0]}
              rotation={[0, 0, i === 0 ? 0.5 : -0.5]}
            >
              <coneGeometry args={[isMale ? 0.055 : 0.035, isMale ? 0.24 : 0.14, 8]} />
              <meshStandardMaterial color="#fef3c7" />
            </mesh>
          ))}
      </group>
    </group>
  );
};
