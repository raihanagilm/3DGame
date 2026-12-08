import React, { useMemo } from 'react';
import type { MonsterProps } from './SlimeMonster';
import { getCyclopsEyeTexture, getMonsterSkinTexture } from './monsterTextures';

export const CyclopsMonster: React.FC<MonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const skinTex = useMemo(() => getMonsterSkinTexture('#581c87', '#3b0764'), []);
  const eyeTex = useMemo(() => getCyclopsEyeTexture(), []);
  const armSwing = Math.sin(animPhase * 1.5) * 0.15;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Kaki & 3 jari bercakar */}
      {[-0.2, 0.2].map((lx, i) => (
        <group key={i} position={[lx, 0, 0]}>
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.11, 0.14, 0.44, 12]} />
            <meshStandardMaterial map={skinTex} roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.05, 0.06]} castShadow>
            <boxGeometry args={[0.2, 0.1, 0.24]} />
            <meshStandardMaterial color="#3b0764" />
          </mesh>
          {[-0.065, 0, 0.065].map((cx, cIdx) => (
            <mesh key={cIdx} position={[cx, 0.04, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.022, 0.07, 5]} />
              <meshStandardMaterial color="#fef3c7" />
            </mesh>
          ))}
        </group>
      ))}

      {/* Badan bertekstur kulit berbintik + Sabuk kulit */}
      <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
        <sphereGeometry args={[0.48, 22, 18]} />
        <meshStandardMaterial map={skinTex} roughness={0.62} />
      </mesh>
      <mesh position={[0, 0.72, 0.26]}>
        <sphereGeometry args={[0.3, 14, 14]} />
        <meshStandardMaterial color="#7e22ce" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.48, 0]}>
        <cylinderGeometry args={[0.43, 0.42, 0.12, 18]} />
        <meshStandardMaterial color="#451a03" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.48, 0.43]}>
        <boxGeometry args={[0.16, 0.14, 0.04]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.35} metalness={0.4} />
      </mesh>

      {/* Duri Punggung */}
      {[0.98, 0.78, 0.58].map((sy, i) => (
        <mesh key={i} position={[0, sy, -0.45]} rotation={[-0.7, 0, 0]}>
          <coneGeometry args={[0.065, 0.2, 6]} />
          <meshStandardMaterial color="#e9d5ff" roughness={0.4} />
        </mesh>
      ))}

      {/* Lengan Berotot & 3 Cakar Tajam */}
      {[-0.5, 0.5].map((ax, i) => (
        <group
          key={i}
          position={[ax, 0.82, 0.04]}
          rotation={[i === 0 ? armSwing : -armSwing, 0, i === 0 ? 0.24 : -0.24]}
        >
          <mesh position={[0, -0.2, 0]} castShadow>
            <capsuleGeometry args={[0.095, 0.3, 6, 10]} />
            <meshStandardMaterial map={skinTex} roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.38, 0.02]}>
            <sphereGeometry args={[0.1, 10, 10]} />
            <meshStandardMaterial color="#3b0764" />
          </mesh>
          {[-0.045, 0, 0.045].map((cx, cIdx) => (
            <mesh key={cIdx} position={[cx, -0.48, 0.04]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.02, 0.09, 5]} />
              <meshStandardMaterial color="#fef3c7" />
            </mesh>
          ))}
        </group>
      ))}

      {/* Kepala, Tanduk 2 Ruas, Mata Tekstur Pembuluh Darah, Mulut Bertaring */}
      <group position={[0, 1.24, 0.04]}>
        <mesh castShadow>
          <sphereGeometry args={[0.37, 22, 18]} />
          <meshStandardMaterial map={skinTex} roughness={0.6} />
        </mesh>
        {[-0.22, 0.22].map((hx, i) => (
          <group key={i} position={[hx, 0.32, -0.02]} rotation={[0, 0, i === 0 ? 0.42 : -0.42]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.055, 0.085, 0.2, 10]} />
              <meshStandardMaterial color="#d6d3d1" roughness={0.45} />
            </mesh>
            <mesh position={[0, 0.05, 0]}>
              <torusGeometry args={[0.072, 0.015, 6, 12]} />
              <meshStandardMaterial color="#78716c" />
            </mesh>
            <mesh position={[i === 0 ? -0.04 : 0.04, 0.16, 0]} rotation={[0, 0, i === 0 ? 0.35 : -0.35]}>
              <coneGeometry args={[0.055, 0.22, 10]} />
              <meshStandardMaterial color="#fef3c7" roughness={0.35} />
            </mesh>
          </group>
        ))}

        {/* Soket & Bola Mata Bertekstur */}
        <mesh position={[0, 0.05, 0.32]}>
          <torusGeometry args={[0.168, 0.032, 10, 20]} />
          <meshStandardMaterial color="#3b0764" />
        </mesh>
        <mesh position={[0, 0.05, 0.31]} rotation={[0, -Math.PI / 2, 0]}>
          <sphereGeometry args={[0.158, 20, 18]} />
          <meshStandardMaterial map={eyeTex} roughness={0.18} />
        </mesh>

        {/* Alis V Galak */}
        {[-0.09, 0.09].map((bx, i) => (
          <mesh key={i} position={[bx, 0.22, 0.35]} rotation={[0, 0, i === 0 ? -0.25 : 0.25]}>
            <boxGeometry args={[0.19, 0.055, 0.07]} />
            <meshStandardMaterial color="#3b0764" />
          </mesh>
        ))}

        {/* Mulut Lebar + Lidah + 4 Taring */}
        <mesh position={[0, -0.17, 0.31]}>
          <boxGeometry args={[0.34, 0.1, 0.06]} />
          <meshStandardMaterial color="#090d16" />
        </mesh>
        <mesh position={[0, -0.2, 0.33]}>
          <boxGeometry args={[0.18, 0.03, 0.05]} />
          <meshStandardMaterial color="#be123c" />
        </mesh>
        {[-0.12, -0.04, 0.04, 0.12].map((fx, i) => (
          <mesh key={i} position={[fx, -0.14, 0.345]}>
            <coneGeometry args={[0.024, 0.08, 6]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        ))}
      </group>
    </group>
  );
};
