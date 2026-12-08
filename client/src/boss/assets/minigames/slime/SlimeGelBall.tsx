import React from 'react';

export interface SlimeGelBallProps {
  position?: [number, number, number];
  /** Arah hadap bola; jejak lendir tertinggal di belakang arah gerak. */
  rotationY?: number;
  /** True sesudah ditebas tepat waktu: bola memantul balik ke Slime Besar. */
  isDeflected?: boolean;
  phase?: number;
  scale?: number;
}

// Bola Gel Padat: proyektil keras yang harus dipantulkan dengan tebasan.
export const SlimeGelBall: React.FC<SlimeGelBallProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  isDeflected = false,
  phase = 0,
  scale = 1,
}) => {
  const spin = phase * (isDeflected ? -9 : 9);
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <group rotation={[spin, 0, 0]}>
        <mesh castShadow>
          <icosahedronGeometry args={[0.19, 1]} />
          <meshPhysicalMaterial
            color={isDeflected ? '#bef264' : '#16a34a'}
            roughness={0.18}
            clearcoat={1}
            emissive={isDeflected ? '#84cc16' : '#14532d'}
            emissiveIntensity={isDeflected ? 0.9 : 0.55}
          />
        </mesh>
        <mesh position={[0.06, 0.08, 0.12]}>
          <sphereGeometry args={[0.05, 8, 8]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.6} />
        </mesh>
      </group>
      {/* Halo cahaya bola gel (bercahaya, mudah dibaca dari jauh) */}
      <mesh scale={1.9}>
        <sphereGeometry args={[0.19, 14, 12]} />
        <meshBasicMaterial color={isDeflected ? '#bef264' : '#4ade80'} transparent opacity={0.16} depthWrite={false} />
      </mesh>
      {/* Jejak tetesan searah pantulan/tembakan */}
      {[-0.3, -0.55].map((dz, i) => (
        <mesh key={i} position={[0, -0.02 * i, dz]}>
          <sphereGeometry args={[0.06 - i * 0.02, 8, 8]} />
          <meshPhysicalMaterial color="#22c55e" transparent opacity={0.55 - i * 0.2} roughness={0.15} />
        </mesh>
      ))}
      {isDeflected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.24, 0.3, 20]} />
          <meshBasicMaterial color="#a3e635" transparent opacity={0.6} side={2} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
