import React, { useMemo } from 'react';
import * as THREE from 'three';

const SKY_VERTEX = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uWarmGlowColor;
  uniform vec3 uSunDir;
  varying vec3 vWorldDir;

  void main() {
    float h = clamp(vWorldDir.y, 0.0, 1.0);
    vec3 sky = mix(uHorizonColor, uZenithColor, pow(h, 0.58));

    float sunAmt = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
    sky += uWarmGlowColor * pow(sunAmt, 6.0) * 0.45;
    sky += vec3(1.0, 0.96, 0.8) * pow(sunAmt, 42.0) * 0.55;

    gl_FragColor = vec4(sky, 1.0);
  }
`;

export const StylizedCloud: React.FC<{
  position?: [number, number, number];
  scale?: number;
}> = ({ position = [0, 0, 0], scale = 1 }) => (
  <group position={position} scale={[scale, scale, scale]}>
    {[
      [0, 0, 0, 0.95],
      [-0.85, -0.18, 0.1, 0.72],
      [0.88, -0.15, -0.05, 0.76],
      [-0.42, 0.36, -0.1, 0.68],
      [0.45, 0.32, 0.12, 0.66],
      [1.45, -0.28, 0.05, 0.52],
      [-1.4, -0.28, -0.05, 0.5],
    ].map(([x = 0, y = 0, z = 0, r = 0], i) => (
      <mesh key={i} position={[x, y, z]} scale={[1.15, 0.85, 0.95]}>
        <sphereGeometry args={[r, 16, 14]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.95} emissive="#E0F2FE" emissiveIntensity={0.25} />
      </mesh>
    ))}
  </group>
);

export const SkyDome: React.FC<{ timeSeconds?: number }> = ({ timeSeconds = 0 }) => {
  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uZenithColor: { value: new THREE.Color('#2563EB') },
          uHorizonColor: { value: new THREE.Color('#BAE6FD') },
          uWarmGlowColor: { value: new THREE.Color('#FDE68A') },
          uSunDir: { value: new THREE.Vector3(0.42, 0.34, -0.84).normalize() },
        },
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    []
  );

  const drift = timeSeconds * 0.25;

  return (
    <group>
      {/* Gradient Sky Sphere */}
      <mesh material={skyMat}>
        <sphereGeometry args={[65, 32, 24]} />
      </mesh>

      {/* Glowing Golden Sun & Soft Outer Halo */}
      <group position={[12.5, 9.8, -26]}>
        <mesh>
          <sphereGeometry args={[2.1, 24, 24]} />
          <meshBasicMaterial color="#FEF08A" />
        </mesh>
        <mesh>
          <sphereGeometry args={[3.2, 24, 24]} />
          <meshBasicMaterial color="#FDE047" transparent opacity={0.28} />
        </mesh>
        <mesh>
          <sphereGeometry args={[4.6, 24, 24]} />
          <meshBasicMaterial color="#FEF9C3" transparent opacity={0.12} />
        </mesh>
      </group>

      {/* Drifting Fluffy Stylized Clouds */}
      <StylizedCloud position={[-11 + drift, 8.2, -20]} scale={1.45} />
      <StylizedCloud position={[-2.5 + drift * 0.7, 9.6, -24]} scale={1.2} />
      <StylizedCloud position={[5.2 + drift * 0.9, 7.6, -18]} scale={1.15} />
      <StylizedCloud position={[16.5 + drift * 0.6, 8.8, -22]} scale={1.35} />
    </group>
  );
};
