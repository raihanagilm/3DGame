import React from 'react';

export interface WaterJetStreamProps {
  /** Titik asal: corong gembor yang terlihat di layar. */
  from?: [number, number, number];
  /** Titik jatuh: persis penanda bidik / rumpun yang disiram. */
  to?: [number, number, number];
  waterPressure?: number;
  curtain?: boolean;
  phase?: number;
  /** Ramp 0..1: semburan mulai percikan kecil lalu deras. */
  intensity01?: number;
  // Kompatibilitas pemanggil lama (tidak dipakai lagi untuk arah).
  position?: [number, number, number];
  rotationY?: number;
  length?: number;
}

// Semburan air melengkung parabola dari corong gembor ke titik bidik,
// dengan cipratan + cincin basah di titik jatuhnya.
export const WaterJetStream: React.FC<WaterJetStreamProps> = ({
  from = [0.6, 2.5, 4.8],
  to = [0, 0.4, -8],
  waterPressure = 0.9,
  curtain = false,
  phase = 0,
  intensity01 = 1,
}) => {
  if (waterPressure <= 0.02) return null;
  const dist = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const arcH = Math.min(2.6, 0.7 + dist * 0.16);
  const pointAt = (t: number, sideOff: number): [number, number, number] => {
    const px = -(to[2] - from[2]) / Math.max(0.001, dist);
    const pz = (to[0] - from[0]) / Math.max(0.001, dist);
    const spread = sideOff * Math.sin(t * Math.PI);
    return [
      from[0] + (to[0] - from[0]) * t + px * spread,
      from[1] + (to[1] - from[1]) * t + Math.sin(t * Math.PI) * arcH,
      from[2] + (to[2] - from[2]) * t + pz * spread,
    ];
  };
  const ramp = Math.max(0.12, Math.min(1, intensity01));
  const strands = curtain ? [-0.34, -0.17, 0, 0.17, 0.34] : [-0.07, 0, 0.07];
  const SEG = 16;
  return (
    <group>
      {strands.map((off, si) => (
        <group key={si}>
          {Array.from({ length: SEG }, (_, i) => {
            const t = (i + 0.5) / SEG;
            const p = pointAt(t, off);
            const flow = 0.75 + 0.25 * Math.sin(phase * 30 - t * 22 + si);
            // Awal semburan hanya percikan tipis di dekat corong,
            // lalu menebal deras mengikuti ramp.
            const reach = Math.min(1, ramp * 1.6 - t * 0.55);
            if (reach <= 0.03) return null;
            const r = (si === Math.floor(strands.length / 2) ? 0.085 : 0.05) * (1 - t * 0.35) * flow * (0.35 + ramp * 0.65) * reach;
            return (
              <mesh key={i} position={p}>
                <sphereGeometry args={[r, 8, 6]} />
                <meshBasicMaterial color={i % 3 === 0 ? '#e0f2fe' : '#38bdf8'} transparent opacity={0.35 + ramp * 0.47} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      ))}
      {/* Percikan awal kecil di mulut corong sebelum semburan deras */}
      {ramp < 0.98 &&
        Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2 + phase * 9;
          const rr = 0.05 + ramp * 0.16;
          return (
            <mesh key={`burst-${i}`} position={[from[0] + Math.cos(a) * rr, from[1] + Math.sin(a) * rr * 0.7 + ramp * 0.12, from[2] - 0.1 - ramp * 0.25]}>
              <sphereGeometry args={[0.03 + ramp * 0.02, 7, 6]} />
              <meshBasicMaterial color="#bae6fd" transparent opacity={0.9 * (1 - ramp * 0.5)} depthWrite={false} />
            </mesh>
          );
        })}
      {/* Cipratan kecil beterbangan di sepanjang busur semburan */}
      {Array.from({ length: 12 }, (_, i) => {
        const t = ((phase * 1.4 + i / 12) % 1) * 0.92 + 0.04;
        const p = pointAt(t, Math.sin(i * 2.7) * 0.22);
        return (
          <mesh
            key={`arc-${i}`}
            position={[p[0], p[1] - Math.sin(phase * 8 + i) * 0.08, p[2]]}
          >
            <sphereGeometry args={[0.032, 7, 6]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.75} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Cipratan di titik jatuh: makin deras semburan, makin tinggi
          dan lebar cipratannya di ujung busur tempat air mendarat. */}
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2 + phase * 3;
        const rr = (0.16 + ((i * 37) % 10) / 10 * 0.3) * (0.55 + ramp * 0.65);
        const bounce = Math.abs(Math.sin(phase * 9 + i * 1.9)) * 0.34 * (0.4 + ramp * 0.85);
        return (
          <mesh key={`splash-${i}`} position={[to[0] + Math.cos(a) * rr, to[1] + 0.06 + bounce, to[2] + Math.sin(a) * rr]}>
            <sphereGeometry args={[0.045 * (0.6 + ramp * 0.55), 7, 6]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.9} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Mahkota cipratan tanah saat deras: tetesan memantul keluar
          dari titik mendarat di tanah (bukan di tajuk pohon). */}
      {ramp > 0.55 &&
        Array.from({ length: 8 }, (_, i) => {
          const cyc = (phase * 2.1 + i / 8) % 1;
          const a = (i / 8) * Math.PI * 2 + 0.4;
          const groundY = Math.max(0.09, to[1] - 1.15);
          return (
            <mesh
              key={`crown-${i}`}
              position={[
                to[0] + Math.cos(a) * (0.12 + cyc * 0.42),
                groundY + Math.sin(cyc * Math.PI) * 0.3 * ramp,
                to[2] + Math.sin(a) * (0.12 + cyc * 0.42),
              ]}
              scale={[1, 1 + cyc * 0.8, 1]}
            >
              <sphereGeometry args={[0.035 * (1 - cyc * 0.45), 7, 6]} />
              <meshBasicMaterial color="#e0f2fe" transparent opacity={(1 - cyc) * 0.85 * ramp} depthWrite={false} />
            </mesh>
          );
        })}
      {/* Genangan kecil di tanah titik jatuh, membesar saat deras */}
      <mesh position={[to[0], Math.max(0.055, to[1] - 1.2), to[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.34 + ramp * 0.3 + Math.sin(phase * 5) * 0.03, 22]} />
        <meshBasicMaterial color="#0284c7" transparent opacity={0.32 + ramp * 0.22} depthWrite={false} />
      </mesh>
      {/* Cincin basah di titik jatuh yang sama dengan penanda bidik */}
      <mesh position={[to[0], Math.max(0.09, to[1] - 1.15), to[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.3 + Math.sin(phase * 7) * 0.05, 0.52 + Math.sin(phase * 7) * 0.06, 26]} />
        <meshBasicMaterial color="#7dd3fc" transparent opacity={0.75} side={2} depthWrite={false} />
      </mesh>
    </group>
  );
};
