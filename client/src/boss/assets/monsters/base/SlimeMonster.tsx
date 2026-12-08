import React from 'react';

export interface MonsterProps {
  position?: [number, number, number];
  rotationY?: number;
  animPhase?: number;
}

export const SlimeMonster: React.FC<MonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  animPhase = 0,
}) => {
  const squash = 1 + Math.sin(animPhase * 2) * 0.06;
  const stretch = 1 / Math.sqrt(squash);

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={[stretch, squash, stretch]}>
      {/* Mini-tengkorak di dalam tubuh jelly transparan */}
      <group position={[0, 0.32, -0.05]} rotation={[0.15, 0.25, -0.1]}>
        <mesh>
          <sphereGeometry args={[0.15, 12, 10]} />
          <meshStandardMaterial color="#e7e5e4" roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.1, 0.04]}>
          <boxGeometry args={[0.14, 0.08, 0.12]} />
          <meshStandardMaterial color="#d6d3d1" roughness={0.6} />
        </mesh>
        {[-0.05, 0.05].map((sx, i) => (
          <mesh key={i} position={[sx, 0, 0.125]}>
            <sphereGeometry args={[0.032, 8, 8]} />
            <meshStandardMaterial color="#090d16" />
          </mesh>
        ))}
      </group>

      {/* Kristal beracun & gelembung melayang di dalam tubuh */}
      {[
        [-0.22, 0.36, 0.12, 0.25],
        [0.2, 0.44, -0.08, -0.3],
      ].map(([cx = 0, cy = 0, cz = 0, rot = 0], i) => (
        <mesh key={`c-${i}`} position={[cx, cy, cz]} rotation={[rot, 0.4, rot]}>
          <octahedronGeometry args={[0.075, 0]} />
          <meshStandardMaterial color="#a3e635" emissive="#65a30d" emissiveIntensity={0.65} />
        </mesh>
      ))}
      {[
        [-0.2, 0.54, 0.16, 0.055],
        [0.22, 0.3, -0.1, 0.045],
        [0.05, 0.64, 0.12, 0.042],
        [-0.08, 0.22, 0.22, 0.035],
      ].map(([bx = 0, by = 0, bz = 0, r = 0.1], i) => (
        <mesh key={i} position={[bx, by, bz]}>
          <sphereGeometry args={[r, 10, 10]} />
          <meshStandardMaterial color="#bef264" emissive="#84cc16" emissiveIntensity={0.5} />
        </mesh>
      ))}

      {/* Bodi luar jelly glossy (meshPhysicalMaterial) */}
      <mesh position={[0, 0.42, 0]} castShadow>
        <sphereGeometry args={[0.5, 24, 20]} />
        <meshPhysicalMaterial
          color="#22c55e"
          transparent
          opacity={0.68}
          roughness={0.08}
          clearcoat={1}
          clearcoatRoughness={0.08}
        />
      </mesh>
      <mesh position={[0.12, 0.8, -0.05]} rotation={[0.1, 0, -0.25]}>
        <coneGeometry args={[0.14, 0.22, 12]} />
        <meshPhysicalMaterial color="#4ade80" transparent opacity={0.72} roughness={0.08} clearcoat={1} />
      </mesh>

      {/* Genangan slime + 8 tetesan meluber di dasar */}
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <cylinderGeometry args={[0.58, 0.66, 0.06, 22]} />
        <meshPhysicalMaterial color="#16a34a" transparent opacity={0.82} roughness={0.12} clearcoat={0.8} />
      </mesh>
      {[0, 0.78, 1.57, 2.35, 3.14, 3.92, 4.71, 5.5].map((ang, i) => (
        <mesh key={i} position={[Math.cos(ang) * 0.56, 0.06, Math.sin(ang) * 0.56]}>
          <sphereGeometry args={[0.085 + (i % 2) * 0.03, 10, 8]} />
          <meshPhysicalMaterial color="#22c55e" transparent opacity={0.8} roughness={0.1} clearcoat={1} />
        </mesh>
      ))}

      {/* 2 Tentakel lendir menjulur ke depan */}
      {[-0.44, 0.44].map((tx, i) => (
        <group key={i} position={[tx, 0.28, 0.22]} rotation={[0.4, i === 0 ? -0.35 : 0.35, 0]}>
          <mesh>
            <capsuleGeometry args={[0.065, 0.2, 6, 10]} />
            <meshPhysicalMaterial color="#22c55e" transparent opacity={0.8} roughness={0.1} clearcoat={1} />
          </mesh>
          <mesh position={[0, -0.14, 0.04]}>
            <sphereGeometry args={[0.075, 10, 8]} />
            <meshPhysicalMaterial color="#4ade80" transparent opacity={0.85} roughness={0.1} clearcoat={1} />
          </mesh>
        </group>
      ))}

      {/* Soket mata berlapis */}
      {[-0.17, 0.17].map((ex, i) => (
        <group key={i} position={[ex, 0.5, 0.43]}>
          <mesh>
            <torusGeometry args={[0.085, 0.022, 8, 16]} />
            <meshStandardMaterial color="#14532d" />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.078, 12, 12]} />
            <meshStandardMaterial color="#facc15" emissive="#ef4444" emissiveIntensity={0.85} />
          </mesh>
          <mesh position={[0, 0, 0.07]}>
            <boxGeometry args={[0.022, 0.1, 0.02]} />
            <meshStandardMaterial color="#090d16" />
          </mesh>
          <mesh position={[0.02, 0.03, 0.072]}>
            <sphereGeometry args={[0.014, 6, 6]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0, 0.09, 0.02]} rotation={[0, 0, i === 0 ? -0.38 : 0.38]}>
            <boxGeometry args={[0.18, 0.04, 0.045]} />
            <meshStandardMaterial color="#14532d" />
          </mesh>
        </group>
      ))}

      {/* Mulut menyeringai lebar + 4 taring atas + 3 taring bawah */}
      <mesh position={[0, 0.26, 0.45]}>
        <boxGeometry args={[0.34, 0.1, 0.06]} />
        <meshStandardMaterial color="#090d16" />
      </mesh>
      {[-0.12, -0.04, 0.04, 0.12].map((fx, i) => (
        <mesh key={`u-${i}`} position={[fx, 0.295, 0.475]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.02, 0.055, 6]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
      ))}
      {[-0.08, 0, 0.08].map((fx, i) => (
        <mesh key={`l-${i}`} position={[fx, 0.225, 0.475]}>
          <coneGeometry args={[0.018, 0.045, 6]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
      ))}
    </group>
  );
};
