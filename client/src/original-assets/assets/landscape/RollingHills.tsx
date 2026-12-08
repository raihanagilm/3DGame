import React, { useMemo } from 'react';
import * as THREE from 'three';
import { getGrassTexture } from '../nature/natureTextures';

/**
 * Deterministic height function for the foreground rolling hill so
 * grass tufts, flowers, trees, and characters sit flush on the surface.
 */
export function getHillHeight(x: number, z: number): number {
  const mound = Math.exp(-(x * x * 0.018 + z * z * 0.025)) * 1.45;
  const swell = Math.sin(x * 0.26) * Math.cos(z * 0.22) * 0.55;
  const ridge = Math.sin((x + z) * 0.16) * 0.28;
  return mound + swell + ridge - 0.35;
}

function createHillGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(46, 36, 72, 56);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  if (!pos) return geo;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, getHillHeight(x, z));
  }
  geo.computeVertexNormals();
  return geo;
}

const GRASS_SPOTS: Array<[number, number, number]> = [
  [-2.8, 1.4, 1.0],
  [-2.2, 0.8, 0.85],
  [-1.7, 1.8, 1.1],
  [-1.1, 1.2, 0.9],
  [-0.8, 2.2, 1.05],
  [0.9, 2.0, 0.95],
  [1.4, 1.3, 1.15],
  [2.1, 1.9, 0.9],
  [2.7, 0.9, 1.05],
  [-3.2, -0.5, 1.0],
  [3.1, -0.4, 1.1],
  [-1.9, -1.6, 0.95],
  [1.8, -1.5, 1.0],
];

export const GrassTuft: React.FC<{
  position: [number, number, number];
  scale?: number;
}> = ({ position, scale = 1 }) => (
  <group position={position} scale={[scale, scale, scale]}>
    {[
      { rx: 0.25, rz: 0.35, h: 0.22, c: '#16A34A' },
      { rx: -0.2, rz: -0.32, h: 0.25, c: '#22C55E' },
      { rx: 0.12, rz: -0.1, h: 0.28, c: '#4ADE80' },
    ].map((blade, i) => (
      <mesh
        key={i}
        position={[0, blade.h * 0.4, 0]}
        rotation={[blade.rx, i * 1.1, blade.rz]}
        castShadow
      >
        <coneGeometry args={[0.045, blade.h, 6]} />
        <meshStandardMaterial color={blade.c} roughness={0.75} />
      </mesh>
    ))}
  </group>
);

export const RollingHills: React.FC = () => {
  const hillGeo = useMemo(() => createHillGeometry(), []);
  const grassTex = useMemo(() => getGrassTexture(), []);

  return (
    <group>
      {/* Main Sculpted Rolling Grass Hill */}
      <mesh geometry={hillGeo} receiveShadow>
        <meshStandardMaterial map={grassTex} roughness={0.9} />
      </mesh>

      {/* Layered Distant Scenic Hills */}
      <mesh position={[-11, -1.4, -18]} scale={[2.4, 0.85, 1.4]} receiveShadow>
        <sphereGeometry args={[5.5, 24, 18]} />
        <meshStandardMaterial color="#4ADE80" roughness={0.95} />
      </mesh>
      <mesh position={[10, -1.8, -20]} scale={[2.6, 0.95, 1.5]} receiveShadow>
        <sphereGeometry args={[5.8, 24, 18]} />
        <meshStandardMaterial color="#34D399" roughness={0.95} />
      </mesh>
      <mesh position={[0, -2.2, -26]} scale={[4.2, 1.1, 1.5]}>
        <sphereGeometry args={[6.2, 24, 18]} />
        <meshStandardMaterial color="#6EE7B7" roughness={0.95} />
      </mesh>

      {/* 3D Grass Blade Tufts Across Hilltop */}
      {GRASS_SPOTS.map(([gx, gz, sc], idx) => (
        <GrassTuft
          key={idx}
          position={[gx, getHillHeight(gx, gz), gz]}
          scale={sc}
        />
      ))}
    </group>
  );
};
