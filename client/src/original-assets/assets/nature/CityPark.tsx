import React, { useMemo } from 'react';
import { FlowerBed } from './FlowerBed';
import { getGrassTexture, getStonePathTexture } from './natureTextures';
import { ParkBench } from './ParkBench';
import { ParkBird } from './ParkBird';
import { ParkTree } from './ParkTree';

export interface CityParkProps {
  position?: [number, number, number];
  rotationY?: number;
  birdAnimPhase?: number;
}

export const CityPark: React.FC<CityParkProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  birdAnimPhase = 0,
}) => {
  const grassTex = useMemo(() => getGrassTexture(), []);
  const pathTex = useMemo(() => getStonePathTexture(), []);

  const flapA = Math.sin(birdAnimPhase * 10) * 0.55 + 0.25;
  const flapB = Math.cos(birdAnimPhase * 12) * 0.55 + 0.25;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Textured Lush Grass Lawn + Stone Border Curb */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[6.4, 0.08, 5.2]} />
        <meshStandardMaterial map={grassTex} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <boxGeometry args={[6.68, 0.06, 5.48]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.85} />
      </mesh>

      {/* Interlocking Conblock Paved Park Walkway */}
      <mesh position={[0, 0.085, 0.25]} receiveShadow>
        <boxGeometry args={[6.0, 0.02, 1.45]} />
        <meshStandardMaterial map={pathTex} roughness={0.82} />
      </mesh>

      {/* Tiered Stone Birdbath / Fountain at Back Center */}
      <group position={[0, 0.08, -1.05]}>
        <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.42, 0.48, 0.16, 18]} />
          <meshStandardMaterial color="#94A3B8" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.34, 0]} castShadow>
          <cylinderGeometry args={[0.1, 0.14, 0.42, 14]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.58, 0]} castShadow>
          <cylinderGeometry args={[0.38, 0.16, 0.14, 18]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.655, 0]}>
          <cylinderGeometry args={[0.32, 0.32, 0.02, 18]} />
          <meshStandardMaterial color="#38BDF8" roughness={0.15} metalness={0.2} />
        </mesh>
      </group>

      {/* Vintage Twin-Globe Wrought-Iron Park Lamp */}
      <group position={[-2.85, 0.08, 0.75]}>
        <mesh position={[0, 1.25, 0]} castShadow>
          <cylinderGeometry args={[0.045, 0.075, 2.5, 10]} />
          <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.5} />
        </mesh>
        <mesh position={[0, 2.42, 0]}>
          <boxGeometry args={[0.62, 0.05, 0.05]} />
          <meshStandardMaterial color="#1E293B" metalness={0.5} />
        </mesh>
        {[-0.28, 0.28].map((gx) => (
          <mesh key={gx} position={[gx, 2.55, 0]}>
            <sphereGeometry args={[0.13, 14, 14]} />
            <meshStandardMaterial color="#FEF08A" emissive="#FDE047" emissiveIntensity={1.5} />
          </mesh>
        ))}
      </group>

      {/* Varied Trees with Bark & Branches */}
      <ParkTree position={[-2.6, 0.08, -1.9]} variant="ketapang" scale={0.95} />
      <ParkTree position={[2.6, 0.08, -1.9]} variant="pine" scale={0.95} />

      {/* Dense Flower Beds */}
      <FlowerBed position={[-2.2, 0.08, 2.1]} width={1.6} depth={0.78} />
      <FlowerBed position={[2.2, 0.08, 2.1]} width={1.6} depth={0.78} />

      {/* Decorative Wooden Park Benches */}
      <ParkBench position={[-1.5, 0.08, 0.9]} rotationY={Math.PI} />
      <ParkBench position={[1.5, 0.08, 0.9]} rotationY={Math.PI} />

      {/* Decorative Garden Rocks */}
      {[
        [-0.75, 0.14, 1.85, 0.14],
        [0.82, 0.13, 1.88, 0.12],
      ].map(([rx = 0, ry = 0, rz = 0, rr = 0], i) => (
        <mesh key={i} position={[rx, ry, rz]} scale={[1.3, 0.75, 1]} castShadow>
          <dodecahedronGeometry args={[rr, 0]} />
          <meshStandardMaterial color="#94A3B8" roughness={0.9} />
        </mesh>
      ))}

      {/* Perched & Flying Birds */}
      <ParkBird position={[-0.22, 0.84, -1.05]} rotationY={0.5} wingFlap={0.12} color="#38BDF8" />
      <ParkBird position={[1.55, 0.56, -0.65]} rotationY={-0.6} wingFlap={0.12} color="#F59E0B" />
      <ParkBird
        position={[-0.9 + Math.sin(birdAnimPhase * 2) * 0.6, 2.75, -0.2]}
        rotationY={0.9}
        wingFlap={flapA}
        color="#38BDF8"
      />
      <ParkBird
        position={[0.85 + Math.cos(birdAnimPhase * 2) * 0.5, 2.95, -0.4]}
        rotationY={-0.8}
        wingFlap={flapB}
        color="#FB7185"
      />
    </group>
  );
};
