import React, { useMemo } from 'react';
import * as THREE from 'three';

const OVERCAST_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const OVERCAST_FRAG = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  varying vec3 vWorldDir;

  void main() {
    float h = clamp(vWorldDir.y, 0.0, 1.0);
    vec3 sky = mix(uHorizonColor, uZenithColor, pow(h, 0.55));
    gl_FragColor = vec4(sky, 1.0);
  }
`;

export const RainCloud: React.FC<{
  position?: [number, number, number];
  scale?: number;
}> = ({ position = [0, 0, 0], scale = 1 }) => (
  <group position={position} scale={[scale, scale, scale]}>
    {[
      [0, 0, 0, 1.0, '#64748B'],
      [-0.95, -0.15, 0.1, 0.8, '#475569'],
      [0.95, -0.12, -0.05, 0.82, '#475569'],
      [-0.45, 0.35, -0.1, 0.72, '#94A3B8'],
      [0.48, 0.32, 0.12, 0.7, '#94A3B8'],
      [1.55, -0.25, 0.05, 0.58, '#475569'],
      [-1.5, -0.25, -0.05, 0.56, '#475569'],
    ].map(([x, y, z, r, col], i) => (
      <mesh
        key={i}
        position={[x as number, y as number, z as number]}
        scale={[1.22, 0.82, 0.95]}
      >
        <sphereGeometry args={[r as number, 16, 14]} />
        <meshStandardMaterial color={col as string} roughness={0.95} />
      </mesh>
    ))}
  </group>
);

export const OvercastSkyDome: React.FC<{ timeSeconds?: number }> = ({
  timeSeconds = 0,
}) => {
  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uZenithColor: { value: new THREE.Color('#334155') },
          uHorizonColor: { value: new THREE.Color('#94A3B8') },
        },
        vertexShader: OVERCAST_VERT,
        fragmentShader: OVERCAST_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    []
  );

  const drift = timeSeconds * 0.3;

  return (
    <group>
      <mesh material={skyMat}>
        <sphereGeometry args={[65, 32, 24]} />
      </mesh>
      <RainCloud position={[-10 + drift, 7.6, -18]} scale={1.7} />
      <RainCloud position={[-3 + drift * 0.7, 8.6, -21]} scale={1.55} />
      <RainCloud position={[4.5 + drift * 0.9, 7.2, -17]} scale={1.65} />
      <RainCloud position={[12 + drift * 0.6, 8.1, -20]} scale={1.6} />
      <RainCloud position={[-15 + drift * 0.8, 8.4, -22]} scale={1.45} />
    </group>
  );
};

interface RainDropSeed {
  x: number;
  z: number;
  yOffset: number;
  speed: number;
  len: number;
}

export const RainField: React.FC<{ timeSeconds?: number; count?: number }> = ({
  timeSeconds = 0,
  count = 240,
}) => {
  const drops = useMemo<RainDropSeed[]>(() => {
    let seed = 2026;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    return Array.from({ length: count }, () => ({
      x: (rand() - 0.5) * 16,
      z: (rand() - 0.5) * 12 - 1.0,
      yOffset: rand() * 9.0,
      speed: 7.5 + rand() * 3.5,
      len: 0.35 + rand() * 0.28,
    }));
  }, [count]);

  return (
    <group rotation={[0, 0, -0.14]}>
      {drops.map((d, idx) => {
        const y = 9.0 - ((d.yOffset + timeSeconds * d.speed) % 9.0);
        return (
          <mesh key={idx} position={[d.x, y, d.z]}>
            <cylinderGeometry args={[0.008, 0.008, d.len, 5]} />
            <meshBasicMaterial color="#E0F2FE" transparent opacity={0.62} />
          </mesh>
        );
      })}
    </group>
  );
};

export const RainPuddle: React.FC<{
  position?: [number, number, number];
  radius?: number;
  timeSeconds?: number;
}> = ({ position = [0, 0, 0], radius = 0.65, timeSeconds = 0 }) => {
  const rippleA = (timeSeconds * 1.4) % 1;
  const rippleB = (timeSeconds * 1.4 + 0.5) % 1;

  return (
    <group position={position}>
      {/* Glossy Reflective Puddle Surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1.25, 0.85, 1]}>
        <circleGeometry args={[radius, 24]} />
        <meshStandardMaterial
          color="#64748B"
          roughness={0.08}
          metalness={0.35}
          transparent
          opacity={0.78}
        />
      </mesh>
      {/* Expanding Splash Ripples */}
      {[rippleA, rippleB].map((p, i) => (
        <mesh
          key={i}
          position={[i === 0 ? -0.12 : 0.16, 0.006, i === 0 ? 0.05 : -0.08]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[0.2 + p * 0.8, 0.2 + p * 0.8, 1]}
        >
          <ringGeometry args={[radius * 0.32, radius * 0.38, 20]} />
          <meshBasicMaterial
            color="#E0F2FE"
            transparent
            opacity={Math.max(0, (1 - p) * 0.85)}
          />
        </mesh>
      ))}
    </group>
  );
};

export const RainyWeatherAtmosphere: React.FC<{ timeSeconds?: number }> = ({
  timeSeconds = 0,
}) => (
  <group>
    <fog attach="fog" args={['#94A3B8', 11, 36]} />
    <OvercastSkyDome timeSeconds={timeSeconds} />
    <RainField timeSeconds={timeSeconds} />
  </group>
);
