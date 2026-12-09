import React from 'react';

export type SlimeBubbleVariant = 'normal' | 'mother' | 'spiked';

export interface SlimeBubbleProps {
  position?: [number, number, number];
  variant?: SlimeBubbleVariant;
  /** Pertumbuhan gelembung 0..1 dari kecil sampai ukuran penuh. */
  growth?: number;
  /** Kemajuan pecah 0..1: menyusut, retak, lalu hilang berkeping. */
  popProgress?: number;
  /** Umur melayang 0..1; menjelang ujung jalur retakan halus mulai tampak. */
  age01?: number;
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
  age01 = 0,
  phase = 0,
}) => {
  if (popProgress >= 1) return null;
  // Gelembung tembakan kecil: selalu ada celah hindar di sisi arena.
  const baseR = variant === 'mother' ? 0.37 : 0.21;
  const wobble = 1 + Math.sin(phase * 5) * 0.04;
  const r = baseR * Math.max(0.05, growth) * (1 - popProgress * 0.55) * wobble;
  const c = COLORS[variant];
  return (
    <group position={position}>
      <mesh castShadow>
        <sphereGeometry args={[r, 20, 16]} />
        <meshPhysicalMaterial
          color={variant === 'normal' ? '#bbf7d0' : c.body}
          transparent
          opacity={variant === 'spiked' ? 0.94 : variant === 'normal' ? 0.34 : 0.62}
          roughness={0.12}
          clearcoat={1}
          emissive={variant === 'spiked' ? '#7e22ce' : '#000000'}
          emissiveIntensity={variant === 'spiked' ? 0.35 : 0}
        />
      </mesh>
      <mesh scale={0.55}>
        <sphereGeometry args={[r, 14, 12]} />
        <meshStandardMaterial color={c.core} transparent opacity={variant === 'normal' ? 0.34 : 0.75} roughness={0.3} />
      </mesh>
      {/* Kilau permukaan */}
      <mesh position={[-r * 0.35, r * 0.4, r * 0.72]} scale={[1, 0.6, 0.4]}>
        <sphereGeometry args={[r * 0.22, 10, 8]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.55} />
      </mesh>
      {/* Kilau pelangi tipis pada gelembung biasa, bergeser pelan
          mengikuti permukaan beningnya. */}
      {variant === 'normal' &&
        [
          { radius: 0.58, color: '#f9a8d4', arc: 1.45, offset: 0 },
          { radius: 0.72, color: '#67e8f9', arc: 1.2, offset: 1.15 },
          { radius: 0.86, color: '#fde68a', arc: 0.95, offset: 2.25 },
        ].map((sheen, i) => (
          <mesh
            key={`rainbow-${i}`}
            position={[
              Math.sin(phase * 0.45 + i * 1.7) * r * 0.08,
              Math.cos(phase * 0.38 + i) * r * 0.06,
              r * 0.82,
            ]}
            rotation={[0.12, -0.08, phase * 0.32 + sheen.offset]}
          >
            <torusGeometry args={[r * sheen.radius, r * 0.035, 6, 28, sheen.arc]} />
            <meshBasicMaterial color={sheen.color} transparent opacity={0.3} depthWrite={false} />
          </mesh>
        ))}
      {/* Retakan halus bercabang saat gelembung sudah lama melayang
          dan hampir pecah sendiri di ujung jalur. */}
      {age01 > 0.82 && popProgress === 0 &&
        [
          [-0.28, 0.3, 0.72, 0.42],
          [-0.05, 0.16, 0.88, -0.5],
          [0.18, 0.02, 0.92, 0.65],
          [0.02, -0.2, 0.9, -0.35],
          [-0.34, -0.08, 0.76, 1.05],
          [0.34, 0.28, 0.72, -0.9],
        ].map(([ox = 0, oy = 0, oz = 0, rot = 0], i) => {
          const crack01 = Math.max(0, Math.min(1, (age01 - 0.82) / 0.15));
          return (
            <mesh
              key={`crack-${i}`}
              position={[ox * r, oy * r, oz * r]}
              rotation={[0, 0, rot]}
              scale={[0.35 + crack01 * 0.65, 1, 1]}
            >
              <boxGeometry args={[r * 0.42, Math.max(0.006, r * 0.035), r * 0.018]} />
              <meshBasicMaterial
                color={variant === 'spiked' ? '#bbf7d0' : '#166534'}
                transparent
                opacity={0.18 + crack01 * 0.62}
                depthWrite={false}
              />
            </mesh>
          );
        })}
      {/* Gelembung kecil di dalam badan; yang beracun berkilau hijau */}
      {[
        [-0.32, 0.18, 0.42],
        [0.3, -0.12, 0.48],
        [0.05, 0.42, 0.35],
      ].map(([ox = 0, oy = 0, oz = 0], i) => (
        <mesh
          key={`inner-${i}`}
          position={[ox * r, (oy + Math.sin(phase * 3 + i * 2.1) * 0.08) * r, oz * r]}
        >
          <sphereGeometry args={[r * (0.16 + i * 0.04), 10, 8]} />
          <meshBasicMaterial
            color={variant === 'spiked' ? '#4ade80' : '#dcfce7'}
            transparent
            opacity={variant === 'spiked' ? 0.75 + Math.sin(phase * 6 + i) * 0.2 : 0.5}
          />
        </mesh>
      ))}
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
