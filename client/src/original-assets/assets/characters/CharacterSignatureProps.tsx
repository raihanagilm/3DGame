import React from 'react';

export const CharacterSignatureProps: React.FC<{ id: string }> = ({ id }) => {
  switch (id) {
    case 'bima':
      return (
        <group>
          <mesh position={[0, 0.7, -0.26]} castShadow>
            <boxGeometry args={[0.32, 0.34, 0.16]} />
            <meshStandardMaterial color="#EF4444" roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.62, -0.35]}>
            <boxGeometry args={[0.22, 0.14, 0.04]} />
            <meshStandardMaterial color="#FACC15" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.74, 0.235]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.055, 0.055, 0.012, 5]} />
            <meshStandardMaterial color="#EF4444" roughness={0.4} />
          </mesh>
        </group>
      );

    case 'raka':
      return (
        <group>
          <mesh
            position={[0.18, 0.85, -0.18]}
            rotation={[0.4, 0.3, -0.75]}
            scale={[0.8, 1.35, 0.32]}
            castShadow
          >
            <capsuleGeometry args={[0.05, 0.2, 8, 12]} />
            <meshStandardMaterial color="#14B8A6" roughness={0.65} />
          </mesh>
          <mesh position={[0.24, 0.5, 0.16]} rotation={[0, 0.5, -0.1]} castShadow>
            <boxGeometry args={[0.16, 0.13, 0.07]} />
            <meshStandardMaterial color="#E7D8C0" roughness={0.75} />
          </mesh>
        </group>
      );

    case 'dimas':
      return (
        <group>
          <mesh position={[0, 0.62, 0.225]} castShadow>
            <boxGeometry args={[0.34, 0.42, 0.03]} />
            <meshStandardMaterial color="#92400E" roughness={0.78} />
          </mesh>
          <mesh position={[0, 0.54, 0.245]}>
            <boxGeometry args={[0.2, 0.12, 0.02]} />
            <meshStandardMaterial color="#78350F" roughness={0.78} />
          </mesh>
        </group>
      );

    case 'pak-budi':
      return (
        <group>
          <mesh position={[0.11, 0.74, 0.23]}>
            <boxGeometry args={[0.1, 0.1, 0.02]} />
            <meshStandardMaterial color="#115E59" roughness={0.65} />
          </mesh>
          <mesh position={[0.13, 0.8, 0.24]}>
            <cylinderGeometry args={[0.008, 0.008, 0.06, 8]} />
            <meshStandardMaterial color="#FACC15" metalness={0.7} />
          </mesh>
          <mesh position={[-0.362, 0.545, 0]} rotation={[Math.PI / 2, -0.32, 0]}>
            <torusGeometry args={[0.072, 0.015, 8, 16]} />
            <meshStandardMaterial color="#F59E0B" metalness={0.75} roughness={0.25} />
          </mesh>
        </group>
      );

    case 'kakek-tono':
      return (
        <group>
          <mesh position={[0, 0.44, 0]} castShadow>
            <cylinderGeometry args={[0.25, 0.27, 0.36, 20]} />
            <meshStandardMaterial color="#1E293B" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.44, 0]}>
            <cylinderGeometry args={[0.255, 0.275, 0.08, 20]} />
            <meshStandardMaterial color="#F59E0B" roughness={0.75} />
          </mesh>
        </group>
      );

    case 'sari':
      return (
        <group>
          <mesh position={[0, 0.88, 0.06]} rotation={[Math.PI / 2 + 0.15, 0, 0]}>
            <torusGeometry args={[0.17, 0.032, 8, 20]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.58, 0.22]} scale={[1.3, 0.6, 0.5]}>
            <sphereGeometry args={[0.06, 10, 10]} />
            <meshStandardMaterial color="#FACC15" roughness={0.5} />
          </mesh>
        </group>
      );

    case 'nadia':
      return (
        <group>
          <mesh position={[-0.36, 0.48, 0.08]} castShadow>
            <boxGeometry args={[0.14, 0.24, 0.2]} />
            <meshStandardMaterial color="#FEF3C7" roughness={0.75} />
          </mesh>
          <mesh position={[-0.36, 0.64, 0.08]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.075, 0.014, 8, 16, Math.PI]} />
            <meshStandardMaterial color="#D97706" />
          </mesh>
        </group>
      );

    case 'putri':
      return (
        <group>
          <mesh position={[0, 0.88, 0.04]} rotation={[Math.PI / 2 + 0.2, 0, 0]}>
            <torusGeometry args={[0.16, 0.018, 8, 20]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.2} metalness={0.2} />
          </mesh>
          <mesh position={[-0.4, 0.42, 0.06]} castShadow>
            <boxGeometry args={[0.16, 0.16, 0.1]} />
            <meshStandardMaterial color="#78350F" roughness={0.55} />
          </mesh>
        </group>
      );

    case 'bu-ratna':
      return (
        <group>
          <mesh
            position={[0, 0.68, 0.02]}
            rotation={[0, 0, -0.75]}
            scale={[1.18, 1.08, 1.05]}
            castShadow
          >
            <torusGeometry args={[0.255, 0.035, 10, 28]} />
            <meshStandardMaterial color="#FDE047" roughness={0.6} />
          </mesh>
        </group>
      );

    case 'nenek-aminah':
      return (
        <group>
          <mesh
            position={[0, 0.86, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[1.18, 1.0, 1.2]}
            castShadow
          >
            <torusGeometry args={[0.22, 0.065, 12, 24]} />
            <meshStandardMaterial color="#F5EFE6" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.8, 0.24]}>
            <sphereGeometry args={[0.032, 10, 10]} />
            <meshStandardMaterial color="#F59E0B" metalness={0.75} roughness={0.25} />
          </mesh>
        </group>
      );

    case 'pak-hendra':
      return (
        <group>
          {/* Crimson Silk Tie + Gold Lapel Pin + Pocket Square + Gold Watch */}
          <mesh position={[0, 0.72, 0.238]}>
            <boxGeometry args={[0.06, 0.28, 0.025]} />
            <meshStandardMaterial color="#DC2626" roughness={0.4} />
          </mesh>
          <mesh position={[0.12, 0.78, 0.235]}>
            <boxGeometry args={[0.075, 0.03, 0.02]} />
            <meshStandardMaterial color="#FACC15" metalness={0.7} roughness={0.25} />
          </mesh>
          <mesh position={[-0.362, 0.545, 0]} rotation={[Math.PI / 2, -0.32, 0]}>
            <torusGeometry args={[0.072, 0.015, 8, 16]} />
            <meshStandardMaterial color="#FACC15" metalness={0.8} roughness={0.2} />
          </mesh>
        </group>
      );

    case 'bu-clara':
      return (
        <group>
          {/* Layered Gold & Pearl Necklace */}
          <mesh position={[0, 0.88, 0.04]} rotation={[Math.PI / 2 + 0.2, 0, 0]}>
            <torusGeometry args={[0.165, 0.022, 10, 24]} />
            <meshStandardMaterial color="#FACC15" metalness={0.8} roughness={0.2} />
          </mesh>
          {/* Luxury Branded Designer Handbag Held at Left Hand */}
          <group position={[-0.4, 0.34, 0.05]} rotation={[0, 0.25, 0]}>
            {/* Trapezoidal Structured Bag Body */}
            <mesh castShadow>
              <cylinderGeometry args={[0.105, 0.13, 0.18, 4]} />
              <meshStandardMaterial color="#FEF3C7" roughness={0.35} />
            </mesh>
            {/* Gold Flap Trim & Turn-Lock Clasp */}
            <mesh position={[0, 0.04, 0.088]}>
              <boxGeometry args={[0.13, 0.022, 0.02]} />
              <meshStandardMaterial color="#FACC15" metalness={0.8} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0.01, 0.095]}>
              <boxGeometry args={[0.036, 0.036, 0.02]} />
              <meshStandardMaterial color="#FACC15" metalness={0.85} roughness={0.18} />
            </mesh>
            {/* Curved Leather Top Handle */}
            <mesh position={[0, 0.09, 0]}>
              <torusGeometry args={[0.065, 0.014, 8, 16, Math.PI]} />
              <meshStandardMaterial color="#9F1239" roughness={0.45} />
            </mesh>
            {/* Dangling Gold Branded Charm Tag */}
            <mesh position={[0.08, 0.02, 0.075]}>
              <cylinderGeometry args={[0.016, 0.016, 0.045, 8]} />
              <meshStandardMaterial color="#FACC15" metalness={0.85} roughness={0.2} />
            </mesh>
          </group>
        </group>
      );

    case 'kevin':
      return (
        <group>
          {/* Chunky Gold Chain Necklace + Stylish Headphones + Snug Gold Watch */}
          <mesh position={[0, 0.86, 0.06]} rotation={[Math.PI / 2 + 0.25, 0, 0]}>
            <torusGeometry args={[0.175, 0.026, 10, 24]} />
            <meshStandardMaterial color="#FACC15" metalness={0.85} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.92, 0.02]} rotation={[Math.PI / 2 - 0.1, 0, 0]}>
            <torusGeometry args={[0.19, 0.022, 10, 24, Math.PI]} />
            <meshStandardMaterial color="#FACC15" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[-0.362, 0.545, 0]} rotation={[Math.PI / 2, -0.32, 0]}>
            <torusGeometry args={[0.072, 0.015, 8, 16]} />
            <meshStandardMaterial color="#FACC15" metalness={0.8} roughness={0.2} />
          </mesh>
        </group>
      );

    default:
      return null;
  }
};
