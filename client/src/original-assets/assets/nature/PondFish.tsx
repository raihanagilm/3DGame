import React from 'react';

export type FishSpecies =
  | 'koi-kohaku'
  | 'koi-sanke'
  | 'koi-gold'
  | 'goldfish-ranchu'
  | 'betta-blue'
  | 'neon-tetra';

export interface PondFishProps {
  species: FishSpecies;
  position?: [number, number, number];
  rotationY?: number;
  swimPhase?: number;
  scale?: number;
}

const SPECIES_STYLE: Record<
  FishSpecies,
  {
    body: string;
    fin: string;
    spotA?: string;
    spotB?: string;
    plump: [number, number, number];
    tailScale: [number, number, number];
  }
> = {
  'koi-kohaku': {
    body: '#FFFFFF',
    fin: '#F8FAFC',
    spotA: '#EF4444',
    plump: [0.85, 0.9, 1.9],
    tailScale: [0.22, 0.85, 1.2],
  },
  'koi-sanke': {
    body: '#FB923C',
    fin: '#FFFFFF',
    spotA: '#FFFFFF',
    spotB: '#1E293B',
    plump: [0.85, 0.9, 1.9],
    tailScale: [0.22, 0.85, 1.2],
  },
  'koi-gold': {
    body: '#FACC15',
    fin: '#FEF08A',
    plump: [0.85, 0.9, 1.9],
    tailScale: [0.22, 0.85, 1.2],
  },
  'goldfish-ranchu': {
    body: '#F97316',
    fin: '#FED7AA',
    spotA: '#FFFFFF',
    plump: [1.15, 1.1, 1.35],
    tailScale: [0.32, 1.05, 1.35],
  },
  'betta-blue': {
    body: '#2563EB',
    fin: '#7C3AED',
    spotA: '#38BDF8',
    plump: [0.65, 0.85, 1.55],
    tailScale: [0.18, 1.45, 1.85],
  },
  'neon-tetra': {
    body: '#06B6D4',
    fin: '#EF4444',
    spotA: '#EF4444',
    plump: [0.58, 0.72, 1.5],
    tailScale: [0.16, 0.65, 0.9],
  },
};

export const PondFish: React.FC<PondFishProps> = ({
  species,
  position = [0, 0, 0],
  rotationY = 0,
  swimPhase = 0,
  scale = 1,
}) => {
  const cfg = SPECIES_STYLE[species];
  const tailSwing = Math.sin(swimPhase * 7) * 0.38;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={[scale, scale, scale]}>
      {/* Main Torso */}
      <mesh scale={cfg.plump} castShadow>
        <sphereGeometry args={[0.075, 14, 12]} />
        <meshStandardMaterial color={cfg.body} roughness={0.3} />
      </mesh>

      {/* Dorsal Markings (Koi / Ranchu / Neon) */}
      {cfg.spotA && (
        <mesh position={[0, 0.036, 0.025]} scale={[0.68, 0.55, 0.95]}>
          <sphereGeometry args={[0.06, 10, 10]} />
          <meshStandardMaterial color={cfg.spotA} roughness={0.3} />
        </mesh>
      )}
      {cfg.spotB && (
        <mesh position={[0.01, 0.035, -0.04]} scale={[0.55, 0.5, 0.65]}>
          <sphereGeometry args={[0.048, 10, 10]} />
          <meshStandardMaterial color={cfg.spotB} roughness={0.35} />
        </mesh>
      )}

      {/* Eyes */}
      {[-0.046, 0.046].map((ex) => (
        <mesh key={ex} position={[ex, 0.02, 0.1]}>
          <sphereGeometry args={[0.013, 8, 8]} />
          <meshStandardMaterial color="#0F172A" roughness={0.15} />
        </mesh>
      ))}

      {/* Pectoral Fins */}
      {[-1, 1].map((dir) => (
        <mesh
          key={dir}
          position={[dir * 0.065, -0.01, 0.03]}
          rotation={[0.2, dir * 0.45, dir * -0.2]}
          scale={[1.2, 0.18, 0.65]}
        >
          <sphereGeometry args={[0.045, 8, 8]} />
          <meshStandardMaterial color={cfg.fin} transparent opacity={0.88} roughness={0.35} />
        </mesh>
      ))}

      {/* Dorsal Fin (Extra tall on Betta) */}
      <mesh
        position={[0, species === 'betta-blue' ? 0.08 : 0.06, -0.02]}
        scale={[0.16, species === 'betta-blue' ? 0.95 : 0.55, 1.1]}
      >
        <sphereGeometry args={[0.055, 10, 8]} />
        <meshStandardMaterial color={cfg.fin} transparent opacity={0.88} roughness={0.35} />
      </mesh>

      {/* Animated Tail Fin */}
      <group position={[0, 0, -0.12]} rotation={[0, tailSwing, 0]}>
        <mesh position={[0, 0, -0.055]} scale={cfg.tailScale}>
          <sphereGeometry args={[0.065, 10, 10]} />
          <meshStandardMaterial color={cfg.fin} transparent opacity={0.9} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
};
