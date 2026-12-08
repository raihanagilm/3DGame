import React from 'react';

// Bintang pusing yang mengorbit di atas kepala (state stunned / free combo).
// phase digerakkan pemanggil (0..berputar terus), tanpa timer internal.
export const StunStars: React.FC<{ phase?: number; y?: number; count?: number }> = ({
  phase = 0,
  y = 2.1,
  count = 3,
}) => (
  <group position={[0, y, 0]}>
    {Array.from({ length: count }).map((_, i) => {
      const ang = phase * 2.2 + (i * Math.PI * 2) / count;
      return (
        <mesh key={i} position={[Math.cos(ang) * 0.34, Math.sin(phase * 3 + i) * 0.04, Math.sin(ang) * 0.34]}>
          <octahedronGeometry args={[0.07, 0]} />
          <meshStandardMaterial color="#facc15" emissive="#eab308" emissiveIntensity={0.9} />
        </mesh>
      );
    })}
  </group>
);

// Cincin aura di tanah: dipakai untuk telegraph serangan / aura enrage.
export const AuraRing: React.FC<{
  radius?: number;
  color?: string;
  opacity?: number;
  y?: number;
}> = ({ radius = 0.9, color = '#ef4444', opacity = 0.4, y = 0.03 }) => (
  <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
    <ringGeometry args={[radius * 0.82, radius, 32]} />
    <meshBasicMaterial color={color} transparent opacity={opacity} side={2} depthWrite={false} />
  </mesh>
);

// Pipi merona + senyum: lapisan ekspresi bersahabat di depan wajah boss
// saat isFriendly (tidak mengubah geometri dasar milik user).
export const FriendlyFace: React.FC<{ y?: number; z?: number; width?: number }> = ({
  y = 0.42,
  z = 0.5,
  width = 0.19,
}) => (
  <group position={[0, y, z]}>
    {[-width, width].map((x, i) => (
      <mesh key={i} position={[x, -0.04, 0.01]} scale={[1, 0.62, 0.4]}>
        <sphereGeometry args={[0.055, 10, 10]} />
        <meshStandardMaterial color="#fda4af" roughness={0.7} />
      </mesh>
    ))}
    <mesh position={[0, -0.1, 0.015]} rotation={[0, 0, Math.PI]}>
      <torusGeometry args={[0.07, 0.014, 8, 16, Math.PI]} />
      <meshStandardMaterial color="#1f2937" />
    </mesh>
  </group>
);

// Lapisan pijar tembus pandang untuk enrage / hit flash di sekeliling tubuh.
export const GlowShell: React.FC<{
  radius?: number;
  y?: number;
  color?: string;
  intensity?: number;
}> = ({ radius = 0.62, y = 0.6, color = '#ef4444', intensity = 0 }) =>
  intensity <= 0.01 ? null : (
    <mesh position={[0, y, 0]}>
      <sphereGeometry args={[radius, 20, 16]} />
      <meshBasicMaterial color={color} transparent opacity={Math.min(0.4, intensity * 0.4)} depthWrite={false} />
    </mesh>
  );
