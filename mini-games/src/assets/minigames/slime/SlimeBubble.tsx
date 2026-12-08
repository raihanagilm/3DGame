import React from 'react';

export type SlimeBubbleVariant = 'normal' | 'mother' | 'spiked';

export interface SlimeBubbleProps {
  position?: [number, number, number];
  variant?: SlimeBubbleVariant;
  /** Pertumbuhan gelembung 0..1 dari kecil sampai ukuran penuh. */
  growth?: number;
  /** Kemajuan pecah 0..1: menyusut, retak, lalu hilang berkeping. */
  popProgress?: number;
  phase?: number;
}

const COLORS: Record<SlimeBubbleVariant, { body: string; core: string }> = {
  normal: { body: '#4ade80', core: '#22c55e' },
  mother: { body: '#16a34a', core: '#14532d' },
  spiked: { body: '#1f2937', core: '#111827' },
};

// Gelembung lendir: biasa, induk (membelah jadi 3), dan hitam berduri
// (tidak boleh ditebas sabit biasa). Duri kristal racun hanya pada spiked.
export const SlimeBubble: React.FC<SlimeBubbleProps> = ({
  position = [0, 0, 0],
  variant = 'normal',
  growth = 1,
  popProgress = 0,
  phase = 0,
}) => {
  if (popProgress >= 1) return null;
  // Ukuran diperkecil dari coba langsung Raihan: gelembung lama terlalu
  // besar/lebar sehingga sisi arena tertutup dan susah menghindar.
  const baseR = variant === 'mother' ? 0.36 : 0.21;
  const wobble = 1 + Math.sin(phase * 5) * 0.04;
  const r = baseR * Math.max(0.05, growth) * (1 - popProgress * 0.55) * wobble;
  const c = COLORS[variant];
  return (
    <group position={position}>
      <mesh castShadow>
        <sphereGeometry args={[r, 20, 16]} />
        <meshPhysicalMaterial
          color={c.body}
          transparent
          opacity={variant === 'spiked' ? 0.94 : 0.62}
          roughness={0.12}
          clearcoat={1}
          emissive={variant === 'spiked' ? '#7e22ce' : '#000000'}
          emissiveIntensity={variant === 'spiked' ? 0.35 : 0}
        />
      </mesh>
      <mesh scale={0.55}>
        <sphereGeometry args={[r, 14, 12]} />
        <meshStandardMaterial color={c.core} transparent opacity={0.75} roughness={0.3} />
      </mesh>
      {/* Kilau permukaan */}
      <mesh position={[-r * 0.35, r * 0.4, r * 0.72]} scale={[1, 0.6, 0.4]}>
        <sphereGeometry args={[r * 0.22, 10, 8]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.55} />
      </mesh>
      {variant === 'mother' &&
        [-0.5, 0, 0.5].map((off, i) => (
          <mesh key={i} position={[off * r, -r * 0.25, r * 0.55]}>
            <sphereGeometry args={[r * 0.34, 12, 10]} />
            <meshPhysicalMaterial color="#22c55e" transparent opacity={0.7} roughness={0.15} clearcoat={1} />
          </mesh>
        ))}
      {variant === 'spiked' &&
        Array.from({ length: 9 }).map((_, i) => {
          const a = (i / 9) * Math.PI * 2;
          const el = Math.sin(i * 2.3) * 0.7;
          return (
            <mesh
              key={i}
              position={[Math.cos(a) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(a) * Math.cos(el) * r]}
              rotation={[Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2]}
            >
              <coneGeometry args={[0.045, 0.17, 6]} />
              <meshStandardMaterial color="#a855f7" emissive="#7e22ce" emissiveIntensity={0.8} roughness={0.3} />
            </mesh>
          );
        })}
      {popProgress > 0 &&
        Array.from({ length: 6 }).map((_, i) => {
          const a = (i / 6) * Math.PI * 2 + popProgress;
          const d = r * (0.7 + popProgress * 1.3);
          return (
            <mesh key={i} position={[Math.cos(a) * d, Math.sin(a * 1.7) * r * popProgress, Math.sin(a) * d]}>
              <sphereGeometry args={[0.045 * (1 - popProgress * 0.5), 8, 8]} />
              <meshPhysicalMaterial color={c.body} transparent opacity={0.8 * (1 - popProgress)} roughness={0.15} />
            </mesh>
          );
        })}
    </group>
  );
};
