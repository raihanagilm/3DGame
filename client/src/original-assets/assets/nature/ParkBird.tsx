import React from 'react';

export interface ParkBirdProps {
  position?: [number, number, number];
  rotationY?: number;
  wingFlap?: number;
  color?: string;
  bellyColor?: string;
  scale?: number;
}

export const ParkBird: React.FC<ParkBirdProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  wingFlap = 0.15,
  color = '#38BDF8',
  bellyColor = '#F8FAFC',
  scale = 1,
}) => (
  <group position={position} rotation={[0, rotationY, 0]} scale={[scale, scale, scale]}>
    {/* Plump Body & Soft Belly */}
    <mesh scale={[0.85, 0.85, 1.25]} castShadow>
      <sphereGeometry args={[0.1, 14, 14]} />
      <meshStandardMaterial color={color} roughness={0.55} />
    </mesh>
    <mesh position={[0, -0.02, 0.02]} scale={[0.72, 0.72, 1.05]}>
      <sphereGeometry args={[0.088, 12, 12]} />
      <meshStandardMaterial color={bellyColor} roughness={0.6} />
    </mesh>

    {/* Head + Cute Tufted Crest */}
    <mesh position={[0, 0.075, 0.09]} castShadow>
      <sphereGeometry args={[0.068, 14, 14]} />
      <meshStandardMaterial color={color} roughness={0.55} />
    </mesh>
    <mesh position={[0, 0.145, 0.065]} rotation={[-0.45, 0, 0]}>
      <coneGeometry args={[0.018, 0.055, 8]} />
      <meshStandardMaterial color={color} roughness={0.55} />
    </mesh>

    {/* Bright Eyes with White Catchlights */}
    {[-0.042, 0.042].map((ex) => (
      <group key={ex} position={[ex, 0.09, 0.135]}>
        <mesh>
          <sphereGeometry args={[0.013, 8, 8]} />
          <meshStandardMaterial color="#0F172A" roughness={0.15} />
        </mesh>
        <mesh position={[0, 0.004, 0.009]}>
          <sphereGeometry args={[0.004, 6, 6]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>
      </group>
    ))}

    {/* Orange Beak & Tiny Perched Feet */}
    <mesh position={[0, 0.065, 0.165]} rotation={[Math.PI / 2, 0, 0]}>
      <coneGeometry args={[0.022, 0.055, 8]} />
      <meshStandardMaterial color="#F97316" roughness={0.45} />
    </mesh>
    {[-0.03, 0.03].map((fx) => (
      <mesh key={fx} position={[fx, -0.095, 0.01]}>
        <cylinderGeometry args={[0.008, 0.008, 0.04, 6]} />
        <meshStandardMaterial color="#F97316" />
      </mesh>
    ))}

    {/* Fanned Tail Feathers */}
    {[-0.22, 0, 0.22].map((ty, idx) => (
      <mesh
        key={idx}
        position={[ty * 0.08, 0.02, -0.14]}
        rotation={[0.45, ty, 0]}
        scale={[0.45, 0.22, 1.25]}
      >
        <boxGeometry args={[0.06, 0.04, 0.1]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
    ))}

    {/* Layered Two-Tone Flapping Wings */}
    {[-1, 1].map((dir) => (
      <group
        key={dir}
        position={[dir * 0.075, 0.02, 0.01]}
        rotation={[0, 0, dir * wingFlap]}
      >
        <mesh position={[dir * 0.072, 0, -0.01]} scale={[1.4, 0.24, 0.78]} castShadow>
          <sphereGeometry args={[0.066, 12, 10]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>
        <mesh position={[dir * 0.1, 0.004, -0.02]} scale={[0.9, 0.2, 0.55]}>
          <sphereGeometry args={[0.05, 10, 8]} />
          <meshStandardMaterial color={bellyColor} roughness={0.6} />
        </mesh>
      </group>
    ))}
  </group>
);
