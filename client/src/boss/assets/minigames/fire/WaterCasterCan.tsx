import React from 'react';

export interface WaterCasterCanProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Tekanan air 0..1: badan gembor berdenyut & cincin tekanan menyala. */
  waterPressure?: number;
  phase?: number;
  /** Basah 0..1: corong berkilau basah saat/sesudah menyiram. */
  wet01?: number;
  /** >0 sesudah berhenti menyiram: tetesan menetes dari ujung corong. */
  drip01?: number;
  /** Deras semburan 0..1: corong bergetar halus saat menyiram deras. */
  spray01?: number;
}

// Gembor Pusaka Bertekanan: jurus air Raka melawan Fire Besar.
export const WaterCasterCan: React.FC<WaterCasterCanProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  waterPressure = 0.5,
  phase = 0,
  wet01 = 0,
  drip01 = 0,
  spray01 = 0,
}) => {
  const throb = 1 + Math.sin(phase * 10) * 0.02 * waterPressure;
  // Getaran halus corong sebanding derasnya semburan (ramp masuk).
  const vib = Math.max(0, Math.min(1, spray01));
  const vibX = Math.sin(phase * 57) * 0.006 * vib;
  const vibY = Math.cos(phase * 63) * 0.005 * vib;
  const vibRot = Math.sin(phase * 49) * 0.02 * vib;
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
      {/* Leher semprot panjang ke depan (bergetar halus saat deras) */}
      <group position={[vibX, 0.04 + vibY, 0.18]} rotation={[1.25 + vibRot, 0, vibRot * 0.7]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.028, 0.045, 0.42, 10]} />
          <meshStandardMaterial color="#0f766e" metalness={0.45} roughness={0.35} />
        </mesh>
      </group>
      {/* Kepala shower bertekanan; makin basah makin berkilau */}
      <mesh position={[vibX * 1.6, 0.13 + vibY * 1.6, 0.38]} rotation={[1.25 + vibRot * 1.4, 0, vibRot]} castShadow>
        <coneGeometry args={[0.085, 0.12, 12]} />
        <meshStandardMaterial color="#b45309" metalness={0.65 + wet01 * 0.3} roughness={Math.max(0.05, 0.3 - wet01 * 0.24)} />
      </mesh>
      {/* Kilau basah di corong + butir air menempel saat menyiram */}
      {wet01 > 0.05 && (
        <group>
          <mesh position={[0.035, 0.17, 0.42]} rotation={[1.25, 0, 0.5]}>
            <boxGeometry args={[0.018, 0.09, 0.012]} />
            <meshBasicMaterial color="#e0f2fe" transparent opacity={wet01 * (0.55 + Math.sin(phase * 14) * 0.25)} depthWrite={false} />
          </mesh>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={`wet-${i}`} position={[Math.sin(i * 2.4) * 0.055, 0.1 + (i % 2) * 0.05, 0.4 + Math.cos(i * 1.9) * 0.03]}>
              <sphereGeometry args={[0.014 + (i % 2) * 0.006, 7, 6]} />
              <meshBasicMaterial color="#bae6fd" transparent opacity={wet01 * 0.9} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
      {/* Sesudah berhenti: tetesan menetes dari ujung corong */}
      {drip01 > 0.02 &&
        [0, 1, 2].map((i) => {
          const fall = (phase * 1.5 + i * 0.36) % 1;
          return (
            <mesh key={`drip-${i}`} position={[(i - 1) * 0.035, 0.08 - fall * 0.34, 0.44]} scale={[1, 1 + fall * 0.9, 1]}>
              <sphereGeometry args={[0.016 * drip01 + 0.004, 7, 6]} />
              <meshBasicMaterial color="#7dd3fc" transparent opacity={drip01 * (1 - fall * 0.6)} depthWrite={false} />
            </mesh>
          );
        })}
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
