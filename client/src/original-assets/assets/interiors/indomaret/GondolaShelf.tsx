import React from 'react';
import type { PropTransform } from './CashierCounter';

const PRODUCT_COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6'];

export interface GondolaShelfProps extends PropTransform {
  length?: number;
  doubleSided?: boolean;
}

const ProductItem: React.FC<{
  position: [number, number, number];
  color: string;
  variant: number;
}> = ({ position, color, variant }) => {
  if (variant % 3 === 0) {
    return (
      <group position={position}>
        <mesh>
          <boxGeometry args={[0.2, 0.24, 0.11]} />
          <meshStandardMaterial color={color} roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[0.205, 0.07, 0.115]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      </group>
    );
  }
  if (variant % 3 === 1) {
    return (
      <group position={position}>
        <mesh>
          <cylinderGeometry args={[0.09, 0.07, 0.18, 10]} />
          <meshStandardMaterial color={color} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.095, 0]}>
          <cylinderGeometry args={[0.095, 0.095, 0.02, 10]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
      </group>
    );
  }
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[0.18, 0.26, 0.14]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[0.185, 0.06, 0.145]} />
        <meshStandardMaterial color="#fef08a" />
      </mesh>
    </group>
  );
};

export const GondolaShelf: React.FC<GondolaShelfProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  length = 2.8,
  doubleSided = true,
}) => {
  const itemOffsets = [-1.15, -0.82, -0.49, -0.16, 0.16, 0.49, 0.82, 1.15];

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.9, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 1.8, 0.08]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.6} />
      </mesh>
      {/* Header Promo Merah & Kuning di Ujung Gondola */}
      <mesh position={[length / 2 + 0.03, 1.55, 0]}>
        <boxGeometry args={[0.05, 0.38, doubleSided ? 0.82 : 0.45]} />
        <meshStandardMaterial color="#e11d48" />
      </mesh>
      <mesh position={[length / 2 + 0.06, 1.55, 0]}>
        <boxGeometry args={[0.02, 0.14, doubleSided ? 0.65 : 0.32]} />
        <meshStandardMaterial color="#facc15" />
      </mesh>

      {[0.25, 0.68, 1.1, 1.52].map((y, rIdx) => (
        <group key={y} position={[0, y, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[length, 0.05, doubleSided ? 0.88 : 0.48]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} />
          </mesh>
          <mesh position={[0, -0.005, doubleSided ? 0.445 : 0.245]}>
            <boxGeometry args={[length, 0.04, 0.015]} />
            <meshStandardMaterial color="#facc15" />
          </mesh>
          {doubleSided && (
            <mesh position={[0, -0.005, -0.445]}>
              <boxGeometry args={[length, 0.04, 0.015]} />
              <meshStandardMaterial color="#facc15" />
            </mesh>
          )}

          {itemOffsets.map((x, cIdx) => (
            <ProductItem
              key={`f-${x}`}
              position={[x, 0.15, 0.24]}
              color={PRODUCT_COLORS[(rIdx * 2 + cIdx) % PRODUCT_COLORS.length] ?? '#ffffff'}
              variant={rIdx + cIdx}
            />
          ))}
          {doubleSided &&
            itemOffsets.map((x, cIdx) => (
              <ProductItem
                key={`b-${x}`}
                position={[x, 0.15, -0.24]}
                color={PRODUCT_COLORS[(rIdx * 3 + cIdx + 1) % PRODUCT_COLORS.length] ?? '#ffffff'}
                variant={rIdx + cIdx + 1}
              />
            ))}
        </group>
      ))}
    </group>
  );
};
