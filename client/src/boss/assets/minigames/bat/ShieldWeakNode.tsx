import React from 'react';

export interface ShieldWeakNodeProps {
  position?: [number, number, number];
  /** Sudut orbit node pada kubah (radian), digerakkan pemanggil. */
  orbitAngle?: number;
  /** Jari-jari orbit kubah. */
  orbitRadius?: number;
  /** Titik umpan ungu gelap: tertembak justru memulihkan titik lemah. */
  isFakeDecoy?: boolean;
  /** Node sudah tertembak pecah. */
  nodeBroken?: boolean;
  phase?: number;
}

// Titik Lemah Bercahaya pada Kubah Perisai Ultrasonik Bat Besar.
export const ShieldWeakNode: React.FC<ShieldWeakNodeProps> = ({
  position,
  orbitAngle = 0,
  orbitRadius = 1.05,
  isFakeDecoy = false,
  nodeBroken = false,
  phase = 0,
}) => {
  const pos: [number, number, number] = position ?? [
    Math.cos(orbitAngle) * orbitRadius,
    Math.sin(orbitAngle * 0.7) * 0.4,
    Math.sin(orbitAngle) * orbitRadius,
  ];
  if (nodeBroken) {
    return (
      <group position={pos}>
        {[0.4, 2.2, 4.0].map((a, i) => (
          <mesh key={i} position={[Math.cos(a) * 0.09, Math.sin(a) * 0.07, 0.03 * i]}>
            <tetrahedronGeometry args={[0.045, 0]} />
            <meshStandardMaterial color="#67e8f9" transparent opacity={0.7} roughness={0.2} />
          </mesh>
        ))}
      </group>
    );
  }
  const pulse = 0.75 + 0.25 * Math.sin(phase * 4);
  const color = isFakeDecoy ? '#581c87' : '#22d3ee';
  return (
    <group position={pos}>
      <mesh>
        <octahedronGeometry args={[0.15, 0]} />
        <meshBasicMaterial color={isFakeDecoy ? color : "#22d3ee"} depthTest={false} />
      </mesh>
      <mesh scale={1.3}>
        <octahedronGeometry args={[0.15, 0]} />
        <meshBasicMaterial color={color} transparent opacity={0.16 * pulse} depthWrite={false} depthTest={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.15, 0.18, 16]} />
        <meshBasicMaterial color={color} transparent opacity={0.65 * pulse} side={2} depthWrite={false} depthTest={false} />
      </mesh>
    </group>
  );
};
