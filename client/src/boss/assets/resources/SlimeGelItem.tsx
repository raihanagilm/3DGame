import React from 'react';

export interface ResourceItemProps {
  position?: [number, number, number];
  rotationY?: number;
  phase?: number;
  scale?: number;
}

// Gel Slime: sumber daya khas Rawa Lendir, dipanen berkala sesudah pulih.
export const SlimeGelItem: React.FC<ResourceItemProps> = ({ position = [0, 0, 0], rotationY = 0, phase = 0, scale = 1 }) => {
  const wobble = 1 + Math.sin(phase * 3) * 0.05;
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <group scale={[2 - wobble > 1 ? 1 / Math.sqrt(wobble) : 1, wobble, 1]}>
        <mesh position={[0, 0.16, 0]} castShadow>
          <sphereGeometry args={[0.2, 16, 14]} />
          <meshPhysicalMaterial color="#22c55e" transparent opacity={0.75} roughness={0.1} clearcoat={1} />
        </mesh>
      </group>
      <mesh position={[0.05, 0.22, 0.1]}>
        <sphereGeometry args={[0.045, 8, 8]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.65} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.24, 14]} />
        <meshPhysicalMaterial color="#16a34a" transparent opacity={0.6} roughness={0.15} />
      </mesh>
      {/* Tetesan pendamping */}
      <mesh position={[0.22, 0.05, 0.08]}>
        <sphereGeometry args={[0.07, 10, 8]} />
        <meshPhysicalMaterial color="#4ade80" transparent opacity={0.8} roughness={0.1} clearcoat={1} />
      </mesh>
    </group>
  );
};
