import React from 'react';

export interface WaterCasterCanProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Tekanan air 0..1: badan gembor berdenyut & cincin tekanan menyala. */
  waterPressure?: number;
  phase?: number;
}

// Gembor Pusaka Bertekanan: jurus air Raka melawan Fire Besar.
export const WaterCasterCan: React.FC<WaterCasterCanProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  waterPressure = 0.5,
  phase = 0,
}) => {
  const throb = 1 + Math.sin(phase * 10) * 0.02 * waterPressure;
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={throb}>
      {/* Badan gembor kuningan-teal */}
      <mesh castShadow>
        <sphereGeometry args={[0.21, 16, 14]} />
        <meshStandardMaterial color="#0f766e" metalness={0.45} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.16, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.1, 0.12, 10]} />
        <meshStandardMaterial color="#b45309" metalness={0.6} roughness={0.35} />
      </mesh>
      {/* Pegangan lengkung */}
      <mesh position={[0, 0.05, -0.2]} rotation={[0.5, 0, 0]}>
        <torusGeometry args={[0.13, 0.02, 8, 16, Math.PI]} />
        <meshStandardMaterial color="#78350f" roughness={0.7} />
      </mesh>
      {/* Leher semprot panjang ke depan */}
      <group position={[0, 0.04, 0.18]} rotation={[1.25, 0, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.028, 0.045, 0.42, 10]} />
          <meshStandardMaterial color="#0f766e" metalness={0.45} roughness={0.35} />
        </mesh>
      </group>
      {/* Kepala shower bertekanan */}
      <mesh position={[0, 0.13, 0.38]} rotation={[1.25, 0, 0]} castShadow>
        <coneGeometry args={[0.085, 0.12, 12]} />
        <meshStandardMaterial color="#b45309" metalness={0.65} roughness={0.3} />
      </mesh>
      {/* Cincin indikator tekanan */}
      <mesh position={[0, -0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.24, 0.24 + waterPressure * 0.08, 22]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.3 + waterPressure * 0.6} side={2} depthWrite={false} />
      </mesh>
      {waterPressure > 0.75 && (
        <mesh position={[0, 0.3, 0]}>
          <octahedronGeometry args={[0.04, 0]} />
          <meshStandardMaterial color="#7dd3fc" emissive="#0284c7" emissiveIntensity={1.6} roughness={0.2} />
        </mesh>
      )}
    </group>
  );
};
