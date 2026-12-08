import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { MonsterProps } from '../SlimeMonster';
import { getCyclopsEyeTexture, getMonsterSkinTexture } from '../monsterTextures';

function createMiniBatWingShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0.08);
  s.lineTo(0.46, 0.18);
  s.lineTo(0.42, -0.08);
  s.quadraticCurveTo(0.28, -0.01, 0.2, -0.1);
  s.quadraticCurveTo(0.1, -0.02, 0, -0.08);
  s.closePath();
  return s;
}

export const MiniBat: React.FC<MonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const skinTex = useMemo(() => getMonsterSkinTexture('#701a75', '#4a044e'), []);
  const eyeTex = useMemo(() => getCyclopsEyeTexture(), []);
  const wingGeo = useMemo(
    () => new THREE.ExtrudeGeometry(createMiniBatWingShape(), { depth: 0.015, bevelEnabled: false }),
    [],
  );

  const hoverY = 0.56 + Math.sin(animPhase * 3.2) * 0.07;
  const flap = Math.sin(animPhase * 5) * 0.35;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.24, 14]} />
        <meshStandardMaterial color="#0f172a" transparent opacity={0.35} />
      </mesh>

      {/* Eye-Bat: Bola bulu magenta dengan 1 mata bertekstur besar + sayap oranye berlekuk */}
      <group position={[0, hoverY, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.22, 16, 14]} />
          <meshStandardMaterial map={skinTex} roughness={0.7} />
        </mesh>

        {/* Telinga berbulu kecil */}
        {[-0.14, 0.14].map((ex, i) => (
          <mesh key={i} position={[ex, 0.2, 0]} rotation={[0, 0, i === 0 ? 0.35 : -0.35]}>
            <coneGeometry args={[0.055, 0.14, 5]} />
            <meshStandardMaterial color="#701a75" />
          </mesh>
        ))}

        {/* 1 Mata bertekstur besar di tengah badan + 2 taring */}
        <mesh position={[0, 0.03, 0.19]}>
          <torusGeometry args={[0.105, 0.02, 8, 16]} />
          <meshStandardMaterial color="#4a044e" />
        </mesh>
        <mesh position={[0, 0.03, 0.185]} rotation={[0, -Math.PI / 2, 0]}>
          <sphereGeometry args={[0.098, 16, 14]} />
          <meshStandardMaterial map={eyeTex} roughness={0.18} />
        </mesh>
        {[-0.045, 0.045].map((fx, i) => (
          <mesh key={i} position={[fx, -0.1, 0.2]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.016, 0.05, 5]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        ))}

        {/* Sayap berlekuk oranye-emas + tulang tepi */}
        {[-1, 1].map((side) => (
          <group
            key={side}
            position={[side * 0.2, 0.05, 0]}
            rotation={[0, side === -1 ? Math.PI : 0, side * flap]}
          >
            <mesh geometry={wingGeo} castShadow>
              <meshStandardMaterial color="#f59e0b" roughness={0.45} />
            </mesh>
            <mesh position={[0.24, 0.13, 0.01]} rotation={[0, 0, 0.19]}>
              <boxGeometry args={[0.48, 0.03, 0.03]} />
              <meshStandardMaterial color="#4a044e" />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
};
