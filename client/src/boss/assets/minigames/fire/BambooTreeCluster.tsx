import React from 'react';

export type BambooBurnStage = 'healthy' | 'burning' | 'charred';

export interface BambooTreeClusterProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Tahap bakar pohon: sehat, terbakar (perlu disiram), hangus. */
  burnStage?: BambooBurnStage;
  phase?: number;
}

// Satu Rumpun Pohon Bambu dari 5 pohon hutan yang wajib dijaga Raka.
export const BambooTreeCluster: React.FC<BambooTreeClusterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  burnStage = 'healthy',
  phase = 0,
}) => {
  const charred = burnStage === 'charred';
  const burning = burnStage === 'burning';
  const trunk = charred ? '#1c1917' : '#65a30d';
  const leaf = charred ? '#292524' : '#4d7c0f';
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[0.42, 0.5, 0.08, 10]} />
        <meshStandardMaterial color={charred ? '#292524' : '#3f6212'} roughness={1} />
      </mesh>
      {[-0.18, 0, 0.18].map((x, i) => {
        const h = 1.5 + (i % 2) * 0.35;
        const sway = burning ? Math.sin(phase * 7 + i) * 0.02 : Math.sin(phase * 1.5 + i) * 0.015;
        return (
          <group key={i} position={[x, 0, (i - 1) * 0.1]} rotation={[0, 0, sway + (charred ? (i - 1) * 0.1 : 0)]}>
            <mesh position={[0, h / 2, 0]} castShadow>
              <cylinderGeometry args={[0.045, 0.06, h, 8]} />
              <meshStandardMaterial color={trunk} roughness={0.8} />
            </mesh>
            {[0.35, 0.62, 0.88].map((f, k) => (
              <mesh key={k} position={[0, h * f, 0]}>
                <torusGeometry args={[0.055, 0.008, 5, 10]} />
                <meshStandardMaterial color={charred ? '#1c1917' : '#3f6212'} roughness={0.9} />
              </mesh>
            ))}
            <group position={[0, h + 0.18, 0]}>
              {[0, 1.3, 2.6, 3.9, 5.2].map((a, k) => (
                <mesh key={k} position={[Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16]} rotation={[Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8]}>
                  <coneGeometry args={[0.05, 0.34, 5]} />
                  <meshStandardMaterial color={leaf} roughness={0.9} />
                </mesh>
              ))}
            </group>
          </group>
        );
      })}
      {burning && (
        <group>
          {[0.3, 1.6, 3.1, 4.5].map((a, i) => (
            <mesh key={i} position={[Math.cos(a) * 0.25, 0.5 + (i % 3) * 0.4 + Math.sin(phase * 9 + i) * 0.05, Math.sin(a) * 0.25]}>
              <coneGeometry args={[0.09, 0.3 + Math.sin(phase * 11 + i) * 0.06, 6]} />
              <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={1.8} transparent opacity={0.92} />
            </mesh>
          ))}
          <mesh position={[0, 1.9, 0]}>
            <sphereGeometry args={[0.22, 10, 8]} />
            <meshStandardMaterial color="#57534e" transparent opacity={0.4} roughness={1} />
          </mesh>
        </group>
      )}
      {charred && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.5, 12]} />
          <meshBasicMaterial color="#0c0a09" transparent opacity={0.45} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
