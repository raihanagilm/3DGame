import React from 'react';

const SKIN = '#FFE2C6';
const TEAL = '#14B8A6';
const TEAL_DARK = '#0F766E';
const STRAP_BROWN = '#78350F';
const POUCH_TAN = '#E7D8C0';
const POUCH_FLAP = '#EFE3CF';

export const SculptedChibiHand: React.FC<{ side: 'left' | 'right' }> = ({ side }) => {
  const dir = side === 'left' ? -1 : 1;
  const fingers = [
    { x: -0.036, y: -0.055, rz: 0.25, len: 0.032 },
    { x: -0.012, y: -0.062, rz: 0.08, len: 0.038 },
    { x: 0.014, y: -0.06, rz: -0.08, len: 0.036 },
    { x: 0.036, y: -0.052, rz: -0.25, len: 0.03 },
  ];

  return (
    <group position={[0, -0.375, 0]}>
      {/* Chibi Palm */}
      <mesh scale={[1.05, 0.95, 0.78]} castShadow>
        <sphereGeometry args={[0.064, 18, 18]} />
        <meshStandardMaterial color={SKIN} roughness={0.55} />
      </mesh>
      {/* Thumb */}
      <mesh
        position={[-dir * 0.055, -0.015, 0.018]}
        rotation={[0, 0, -dir * 0.85]}
        castShadow
      >
        <capsuleGeometry args={[0.018, 0.03, 8, 12]} />
        <meshStandardMaterial color={SKIN} roughness={0.55} />
      </mesh>
      {/* 4 Rounded Fingers */}
      {fingers.map((f, idx) => (
        <mesh key={idx} position={[f.x, f.y, 0.005]} rotation={[0, 0, f.rz]} castShadow>
          <capsuleGeometry args={[0.015, f.len, 8, 12]} />
          <meshStandardMaterial color={SKIN} roughness={0.55} />
        </mesh>
      ))}
    </group>
  );
};

export const LayeredTealScarf: React.FC<{ flutter: number }> = ({ flutter }) => (
  <group position={[0, 0.93, 0.02]}>
    {/* Upper Fold */}
    <mesh
      position={[0, 0.02, 0]}
      rotation={[Math.PI / 2 + 0.16, 0, 0.06]}
      scale={[1.06, 1.02, 0.92]}
      castShadow
    >
      <torusGeometry args={[0.175, 0.058, 18, 32]} />
      <meshStandardMaterial color={TEAL} roughness={0.62} />
    </mesh>
    {/* Lower Asymmetric Fold */}
    <mesh
      position={[0, -0.03, 0.015]}
      rotation={[Math.PI / 2 + 0.22, -0.08, -0.08]}
      scale={[1.12, 1.06, 0.85]}
      castShadow
    >
      <torusGeometry args={[0.18, 0.052, 18, 32]} />
      <meshStandardMaterial color={TEAL_DARK} roughness={0.65} />
    </mesh>
    {/* Fluttering Ribbon Tail 1 */}
    <mesh
      position={[0.21, -0.07, -0.17]}
      rotation={[0.45 + flutter, 0.35, -0.82 + flutter]}
      scale={[0.8, 1.45, 0.32]}
      castShadow
    >
      <capsuleGeometry args={[0.052, 0.24, 10, 16]} />
      <meshStandardMaterial color={TEAL} roughness={0.62} />
    </mesh>
    {/* Fluttering Ribbon Tail 2 */}
    <mesh
      position={[0.16, -0.13, -0.15]}
      rotation={[0.32 - flutter * 0.6, 0.25, -0.6 - flutter * 0.5]}
      scale={[0.7, 1.25, 0.28]}
      castShadow
    >
      <capsuleGeometry args={[0.044, 0.19, 10, 16]} />
      <meshStandardMaterial color={TEAL_DARK} roughness={0.65} />
    </mesh>
  </group>
);

export const CrossbodyPinSatchel: React.FC = () => (
  <group>
    {/* Diagonal Leather Strap Outside Hoodie */}
    <mesh
      position={[0, 0.68, 0.015]}
      rotation={[0.08, 0.1, -0.78]}
      scale={[1.22, 1.12, 1.08]}
      castShadow
    >
      <torusGeometry args={[0.262, 0.02, 12, 36]} />
      <meshStandardMaterial color={STRAP_BROWN} roughness={0.62} />
    </mesh>
    {/* Satchel Body at Left Hip */}
    <group position={[0.25, 0.49, 0.17]} rotation={[0.05, 0.52, -0.12]}>
      <mesh scale={[1.1, 0.92, 0.55]} castShadow>
        <sphereGeometry args={[0.095, 20, 20]} />
        <meshStandardMaterial color={POUCH_TAN} roughness={0.72} />
      </mesh>
      {/* Top Flap */}
      <mesh position={[0, 0.025, 0.015]} scale={[1.12, 0.62, 0.52]} castShadow>
        <sphereGeometry args={[0.092, 20, 16]} />
        <meshStandardMaterial color={POUCH_FLAP} roughness={0.7} />
      </mesh>
      {/* Brass Clasp */}
      <mesh position={[0, -0.025, 0.056]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.01, 14]} />
        <meshStandardMaterial color="#D97706" roughness={0.3} metalness={0.7} />
      </mesh>
      {/* Pin 1: Yellow Star */}
      <mesh position={[-0.042, 0.028, 0.058]} rotation={[0, 0, 0.2]}>
        <cylinderGeometry args={[0.02, 0.02, 0.008, 5]} />
        <meshStandardMaterial color="#FACC15" roughness={0.3} />
      </mesh>
      {/* Pin 2: Teal Mountain Triangle */}
      <mesh position={[0.035, 0.032, 0.058]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.008, 3]} />
        <meshStandardMaterial color={TEAL} roughness={0.3} />
      </mesh>
      {/* Pin 3: Coral Round Badge */}
      <mesh position={[0.022, -0.018, 0.058]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.016, 0.016, 0.008, 16]} />
        <meshStandardMaterial color="#C8643C" roughness={0.3} />
      </mesh>
    </group>
  </group>
);
