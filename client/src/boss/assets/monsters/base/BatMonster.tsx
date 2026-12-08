import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { MonsterProps } from './SlimeMonster';
import { getBatWingTexture, getMonsterSkinTexture } from './monsterTextures';

function createBatWingShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0.18);
  s.lineTo(0.92, 0.36);
  s.lineTo(0.86, -0.14);
  s.quadraticCurveTo(0.68, -0.02, 0.56, -0.2);
  s.quadraticCurveTo(0.4, -0.04, 0.26, -0.18);
  s.quadraticCurveTo(0.12, -0.05, 0, -0.16);
  s.closePath();
  return s;
}

export const BatMonster: React.FC<MonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const skinTex = useMemo(() => getMonsterSkinTexture('#1e1b4b', '#0f172a'), []);
  const wingTex = useMemo(() => getBatWingTexture(), []);
  const wingGeo = useMemo(
    () => new THREE.ExtrudeGeometry(createBatWingShape(), { depth: 0.02, bevelEnabled: false }),
    [],
  );

  const hoverY = 0.98 + Math.sin(animPhase * 2.5) * 0.08;
  const flap = Math.sin(animPhase * 4) * 0.28;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.42, 16]} />
        <meshStandardMaterial color="#0f172a" transparent opacity={0.35} />
      </mesh>

      <group position={[0, hoverY, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.28, 18, 16]} />
          <meshStandardMaterial map={skinTex} roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.06, 0.2]}>
          <dodecahedronGeometry args={[0.16, 0]} />
          <meshStandardMaterial color="#312e81" roughness={0.85} />
        </mesh>

        {[-0.1, 0.1].map((fx, i) => (
          <mesh key={i} position={[fx, -0.32, 0.04]}>
            <coneGeometry args={[0.04, 0.14, 5]} />
            <meshStandardMaterial color="#cbd5e1" />
          </mesh>
        ))}

        {/* Kepala, Telinga Runcing Pink, Moncong & Mata Neon */}
        <group position={[0, 0.32, 0.06]}>
          <mesh castShadow>
            <sphereGeometry args={[0.24, 18, 16]} />
            <meshStandardMaterial map={skinTex} roughness={0.55} />
          </mesh>
          {[-0.18, 0.18].map((ex, i) => (
            <group key={i} position={[ex, 0.24, -0.02]} rotation={[0, 0, i === 0 ? 0.35 : -0.35]}>
              <mesh>
                <coneGeometry args={[0.085, 0.26, 6]} />
                <meshStandardMaterial color="#1e1b4b" />
              </mesh>
              <mesh position={[0, -0.01, 0.03]}>
                <coneGeometry args={[0.045, 0.18, 5]} />
                <meshStandardMaterial color="#db2777" />
              </mesh>
            </group>
          ))}
          {[-0.09, 0.09].map((mx, i) => (
            <mesh key={i} position={[mx, 0.04, 0.22]}>
              <sphereGeometry args={[0.046, 10, 10]} />
              <meshStandardMaterial color="#f43f5e" emissive="#e11d48" emissiveIntensity={1.45} />
            </mesh>
          ))}
          <mesh position={[0, -0.06, 0.22]}>
            <boxGeometry args={[0.16, 0.09, 0.08]} />
            <meshStandardMaterial color="#1e1b4b" />
          </mesh>
          {[-0.055, -0.02, 0.02, 0.055].map((fx, i) => (
            <mesh key={i} position={[fx, -0.11, 0.24]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.016, 0.055, 5]} />
              <meshStandardMaterial color="#ffffff" />
            </mesh>
          ))}
        </group>

        {/* Sayap Kelelawar Berlekuk Organik (ExtrudeGeometry) */}
        {[-1, 1].map((side) => (
          <group
            key={side}
            position={[side * 0.22, 0.08, -0.04]}
            rotation={[0, side === -1 ? Math.PI : 0, side * flap]}
          >
            <mesh geometry={wingGeo} castShadow>
              <meshStandardMaterial map={wingTex} roughness={0.5} />
            </mesh>
            {/* Tulang tepi atas sayap + cakar ujung */}
            <mesh position={[0.46, 0.27, 0.01]} rotation={[0, 0, 0.19]}>
              <boxGeometry args={[0.94, 0.05, 0.045]} />
              <meshStandardMaterial color="#1e1b4b" />
            </mesh>
            <mesh position={[0.94, 0.38, 0.01]} rotation={[0, 0, -0.45]}>
              <coneGeometry args={[0.03, 0.1, 5]} />
              <meshStandardMaterial color="#fef3c7" />
            </mesh>
          </group>
        ))}

        {/* Ekor Beruas & Ujung Tombak */}
        <mesh position={[0, -0.28, -0.18]} rotation={[-0.65, 0, 0]}>
          <cylinderGeometry args={[0.022, 0.018, 0.34, 8]} />
          <meshStandardMaterial color="#1e1b4b" />
        </mesh>
        <mesh position={[0, -0.4, -0.29]} rotation={[-0.65, 0, 0]}>
          <coneGeometry args={[0.055, 0.14, 4]} />
          <meshStandardMaterial color="#e11d48" />
        </mesh>
      </group>
    </group>
  );
};
