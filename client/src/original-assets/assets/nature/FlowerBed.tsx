import React from 'react';

export interface FlowerProps {
  position?: [number, number, number];
  petalColor?: string;
  scale?: number;
}

const PETAL_ANGLES = [0, 1.047, 2.094, 3.141, 4.188, 5.235];

export const Flower: React.FC<FlowerProps> = ({
  position = [0, 0, 0],
  petalColor = '#F43F5E',
  scale = 1,
}) => (
  <group position={position} scale={[scale, scale, scale]}>
    <mesh position={[0, 0.16, 0]} castShadow>
      <cylinderGeometry args={[0.015, 0.018, 0.32, 8]} />
      <meshStandardMaterial color="#15803D" roughness={0.7} />
    </mesh>
    {[-1, 1].map((dir) => (
      <mesh
        key={dir}
        position={[dir * 0.048, 0.12, 0]}
        rotation={[0, 0, -dir * 0.68]}
        scale={[1.5, 0.42, 0.72]}
      >
        <sphereGeometry args={[0.036, 8, 8]} />
        <meshStandardMaterial color="#22C55E" roughness={0.7} />
      </mesh>
    ))}
    <group position={[0, 0.32, 0]} rotation={[0.3, 0, 0]}>
      <mesh>
        <sphereGeometry args={[0.032, 10, 10]} />
        <meshStandardMaterial color="#FACC15" roughness={0.4} />
      </mesh>
      {PETAL_ANGLES.map((a, i) => (
        <mesh
          key={i}
          position={[Math.cos(a) * 0.048, 0, Math.sin(a) * 0.048]}
          scale={[1.05, 0.42, 1.05]}
        >
          <sphereGeometry args={[0.026, 10, 8]} />
          <meshStandardMaterial color={petalColor} roughness={0.48} />
        </mesh>
      ))}
    </group>
  </group>
);

const FLOWER_COLORS = ['#F43F5E', '#FACC15', '#EC4899', '#FFFFFF', '#A855F7', '#FB923C'];

export const FlowerBed: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  width?: number;
  depth?: number;
}> = ({ position = [0, 0, 0], rotationY = 0, width = 1.8, depth = 0.78 }) => {
  const spots = [
    [-0.65, -0.18],
    [-0.42, 0.14],
    [-0.18, -0.14],
    [0.05, 0.16],
    [0.32, -0.16],
    [0.58, 0.12],
    [-0.55, 0.18],
    [-0.08, -0.18],
    [0.2, 0.18],
    [0.65, -0.15],
  ];

  const bushPositions = [-0.56, -0.2, 0.18, 0.55];

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Stone Border Planter */}
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, 0.16, depth]} />
        <meshStandardMaterial color="#94A3B8" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.15, 0]} receiveShadow>
        <boxGeometry args={[width - 0.12, 0.06, depth - 0.12]} />
        <meshStandardMaterial color="#5C3A21" roughness={0.95} />
      </mesh>

      {/* Lush Dark-Green Bush Foliage Base */}
      {bushPositions.map((bx, i) => (
        <mesh
          key={i}
          position={[bx * (width / 1.8), 0.21, (i % 2 === 0 ? 1 : -1) * 0.08]}
          scale={[1.45, 0.65, 1.1]}
          castShadow
        >
          <sphereGeometry args={[0.18, 12, 10]} />
          <meshStandardMaterial color={i % 2 === 0 ? '#15803D' : '#16A34A'} roughness={0.8} />
        </mesh>
      ))}

      {/* Dense Multi-Petal Blossoms */}
      {spots.map(([fx = 0, fz = 0], idx) => (
        <Flower
          key={idx}
          position={[fx * (width / 1.8), 0.17, fz * (depth / 0.78)]}
          petalColor={FLOWER_COLORS[idx % FLOWER_COLORS.length]}
          scale={0.85 + (idx % 3) * 0.16}
        />
      ))}
    </group>
  );
};
