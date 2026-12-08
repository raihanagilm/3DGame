import React from 'react';
import type { PropTransform } from './CashierCounter';

export const AtmMachine: React.FC<PropTransform> = ({
  position = [-4.95, 0, 1.35],
  rotationY = Math.PI / 2,
}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 1.05, 0]} castShadow receiveShadow>
      <boxGeometry args={[0.78, 2.1, 0.68]} />
      <meshStandardMaterial color="#1d4ed8" roughness={0.4} />
    </mesh>
    <mesh position={[0, 1.38, 0.35]}>
      <planeGeometry args={[0.5, 0.36]} />
      <meshStandardMaterial color="#7dd3fc" emissive="#0ea5e9" emissiveIntensity={0.5} />
    </mesh>
    <mesh position={[-0.08, 0.98, 0.36]}>
      <boxGeometry args={[0.32, 0.07, 0.16]} />
      <meshStandardMaterial color="#94a3b8" metalness={0.6} />
    </mesh>
    <mesh position={[0.2, 1.08, 0.35]}>
      <boxGeometry args={[0.1, 0.04, 0.04]} />
      <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={0.8} />
    </mesh>
    <mesh position={[0, 0.78, 0.35]}>
      <boxGeometry args={[0.34, 0.05, 0.03]} />
      <meshStandardMaterial color="#0f172a" />
    </mesh>
    <mesh position={[0, 1.9, 0.35]}>
      <boxGeometry args={[0.66, 0.24, 0.04]} />
      <meshStandardMaterial color="#facc15" />
    </mesh>
  </group>
);

export const IceCreamFreezer: React.FC<PropTransform> = ({
  position = [-3.1, 0, 2.65],
  rotationY = 0,
}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
      <boxGeometry args={[1.65, 0.88, 0.78]} />
      <meshStandardMaterial color="#ffffff" roughness={0.35} />
    </mesh>
    {[-0.5, -0.15, 0.2, 0.52].map((ix, i) => (
      <mesh key={i} position={[ix, 0.83, 0]}>
        <boxGeometry args={[0.26, 0.1, 0.5]} />
        <meshStandardMaterial color={['#ec4899', '#facc15', '#38bdf8', '#a855f7'][i]} />
      </mesh>
    ))}
    <mesh position={[0, 0.9, 0]}>
      <boxGeometry args={[1.6, 0.03, 0.72]} />
      <meshStandardMaterial color="#bae6fd" transparent opacity={0.45} />
    </mesh>
    <mesh position={[0, 0.92, 0]}>
      <boxGeometry args={[0.04, 0.03, 0.72]} />
      <meshStandardMaterial color="#64748b" />
    </mesh>
    <mesh position={[0, 0.65, 0.4]}>
      <boxGeometry args={[1.62, 0.18, 0.02]} />
      <meshStandardMaterial color="#dc2626" />
    </mesh>
    <mesh position={[0, 0.45, 0.4]}>
      <boxGeometry args={[1.62, 0.1, 0.02]} />
      <meshStandardMaterial color="#facc15" />
    </mesh>
  </group>
);

export const GalonRack: React.FC<PropTransform> = ({
  position = [4.9, 0, 2.1],
  rotationY = -Math.PI / 2,
}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
      <boxGeometry args={[1.45, 1.24, 0.52]} />
      <meshStandardMaterial color="#334155" roughness={0.6} />
    </mesh>
    {[0.25, 0.82].map((gy, rIdx) =>
      [-0.45, 0, 0.45].map((gx, cIdx) => (
        <group key={`${rIdx}-${cIdx}`} position={[gx, gy, 0.05]}>
          <mesh>
            <cylinderGeometry args={[0.16, 0.16, 0.42, 12]} />
            <meshStandardMaterial color="#38bdf8" transparent opacity={0.78} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0, 0]}>
            <cylinderGeometry args={[0.164, 0.164, 0.12, 12]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0, 0.24, 0]}>
            <cylinderGeometry args={[0.05, 0.08, 0.08, 10]} />
            <meshStandardMaterial color="#0284c7" />
          </mesh>
        </group>
      )),
    )}
  </group>
);
