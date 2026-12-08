import React, { useMemo } from 'react';
import { getWoodPlankTexture } from './natureTextures';

export interface ParkBenchProps {
  position?: [number, number, number];
  rotationY?: number;
}

export const ParkBench: React.FC<ParkBenchProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const woodTex = useMemo(() => getWoodPlankTexture(), []);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Cast-Iron Side Frames with Decorative Scroll Rings */}
      {[-0.58, 0.58].map((lx) => (
        <group key={lx} position={[lx, 0, 0]}>
          <mesh position={[0, 0.19, 0.18]} castShadow>
            <boxGeometry args={[0.055, 0.38, 0.055]} />
            <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.55} />
          </mesh>
          <mesh position={[0, 0.19, -0.18]} castShadow>
            <boxGeometry args={[0.055, 0.38, 0.055]} />
            <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.55} />
          </mesh>
          <mesh position={[0, 0.36, 0]} castShadow>
            <boxGeometry args={[0.055, 0.055, 0.44]} />
            <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.55} />
          </mesh>
          {/* Decorative Iron Scroll Ring under Armrest */}
          <mesh position={[0, 0.44, 0.02]} rotation={[0, Math.PI / 2, 0]} castShadow>
            <torusGeometry args={[0.075, 0.014, 10, 20]} />
            <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.55} />
          </mesh>
          <mesh position={[0, 0.58, -0.2]} rotation={[-0.18, 0, 0]} castShadow>
            <boxGeometry args={[0.055, 0.48, 0.048]} />
            <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.55} />
          </mesh>
          <mesh position={[0, 0.53, 0.02]} castShadow>
            <boxGeometry args={[0.065, 0.04, 0.38]} />
            <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.55} />
          </mesh>
        </group>
      ))}

      {/* Wood-Grain Slatted Seat Planks */}
      {[-0.11, 0.02, 0.15].map((sz, i) => (
        <mesh key={i} position={[0, 0.4, sz]} castShadow receiveShadow>
          <boxGeometry args={[1.4, 0.042, 0.1]} />
          <meshStandardMaterial map={woodTex} roughness={0.68} />
        </mesh>
      ))}

      {/* Wood-Grain Backrest Planks */}
      {[0.53, 0.67].map((by, i) => (
        <mesh
          key={i}
          position={[0, by, -0.2 - i * 0.025]}
          rotation={[-0.18, 0, 0]}
          castShadow
        >
          <boxGeometry args={[1.4, 0.09, 0.038]} />
          <meshStandardMaterial map={woodTex} roughness={0.68} />
        </mesh>
      ))}
    </group>
  );
};
