import React from 'react';

export const BarberPole: React.FC<{ position?: [number, number, number] }> = ({
  position = [-2.5, 1.35, -1.75],
}) => (
  <group position={position}>
    <mesh castShadow>
      <cylinderGeometry args={[0.12, 0.12, 0.85, 16]} />
      <meshStandardMaterial color="#ffffff" roughness={0.2} />
    </mesh>
    <mesh position={[0, 0.16, 0.01]}>
      <torusGeometry args={[0.125, 0.025, 8, 16]} />
      <meshStandardMaterial color="#dc2626" />
    </mesh>
    <mesh position={[0, -0.14, 0.01]}>
      <torusGeometry args={[0.125, 0.025, 8, 16]} />
      <meshStandardMaterial color="#2563eb" />
    </mesh>
    <mesh position={[0, 0.46, 0]}>
      <sphereGeometry args={[0.13, 12, 12]} />
      <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.2} />
    </mesh>
    <mesh position={[0, -0.46, 0]}>
      <sphereGeometry args={[0.13, 12, 12]} />
      <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.2} />
    </mesh>
  </group>
);

export const WaitingSofa: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
}> = ({ position = [-2.25, 0, 0.85], rotationY = Math.PI / 2 }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
      <boxGeometry args={[1.45, 0.36, 0.65]} />
      <meshStandardMaterial color="#1e293b" roughness={0.55} />
    </mesh>
    <mesh position={[0, 0.58, -0.25]} castShadow>
      <boxGeometry args={[1.45, 0.45, 0.16]} />
      <meshStandardMaterial color="#1e293b" roughness={0.55} />
    </mesh>
  </group>
);
