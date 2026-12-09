import React from 'react';

export type BambooBurnStage = 'healthy' | 'burning' | 'charred';

export interface BambooTreeClusterProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Tahap bakar pohon: sehat, terbakar (perlu disiram), hangus. */
  burnStage?: BambooBurnStage;
  phase?: number;
  /** Progres menuju hangus 0..1: rumpun makin menghitam. */
  burn01?: number;
  /** Progres padam 0..1 saat disiram: api mengecil + uap naik. */
  douse01?: number;
  /** Bekas gosong 0..1 sesudah dipadamkan: memudar hitam -> cokelat
   *  -> hijau selama pohon pulih perlahan. */
  scorch01?: number;
  /** Tunas hijau 0..1 yang muncul bertahap sesudah pohon padam. */
  sprout01?: number;
  /** Arah angin -1..1 (berubah sangat pelan): lidah api condong. */
  wind01?: number;
  /** Uap tebal di dekat api 0..1: api meredup sesaat. */
  steamDim01?: number;
}

const mixHex = (a: string, b: string, t: number): string => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + ((pb[i] ?? v) - v) * Math.max(0, Math.min(1, t))));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

// Satu Rumpun Pohon Bambu dari 5 pohon hutan yang wajib dijaga Raka.
export const BambooTreeCluster: React.FC<BambooTreeClusterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  burnStage = 'healthy',
  phase = 0,
  burn01 = 0,
  douse01 = 0,
  scorch01 = 0,
  sprout01 = 0,
  wind01 = 0,
  steamDim01 = 0,
}) => {
  const wind = Math.max(-1, Math.min(1, wind01));
  const steamDim = Math.max(0, Math.min(1, steamDim01));
  const charred = burnStage === 'charred';
  const burning = burnStage === 'burning';
  // Menghitam bertahap seiring sisa waktu hangus.
  const char01 = charred ? 1 : burning ? Math.min(1, burn01) * 0.85 : Math.min(1, scorch01) * 0.85;
  // Gosong memudar dua tahap: hijau -> cokelat -> hitam (dan sebaliknya
  // saat pulih), bukan langsung hijau lagi sesudah dipadamkan.
  const scorchColor = (healthy: string, brown: string, black: string) =>
    char01 < 0.5 ? mixHex(healthy, brown, char01 * 2) : mixHex(brown, black, (char01 - 0.5) * 2);
  const trunk = scorchColor('#65a30d', '#92400e', '#1c1917');
  const leaf = scorchColor('#4d7c0f', '#78350f', '#292524');
  // Ujung daun menghitam lebih dulu daripada pangkalnya.
  const leafTip =
    Math.min(1, char01 + 0.3) < 0.5
      ? mixHex('#4d7c0f', '#78350f', Math.min(1, char01 + 0.3) * 2)
      : mixHex('#78350f', '#292524', (Math.min(1, char01 + 0.3) - 0.5) * 2);
  // Baru tersulut: api kecil di ranting bawah, membesar bertahap.
  const flameScale = burning ? (0.35 + Math.min(1, burn01) * 1.35) * (1 - steamDim * 0.2) : 0;
  // Padam lapis demi lapis: lidah luar merah dulu, lalu oranye,
  // terakhir inti kuning-putih.
  const douse = Math.min(1, douse01);
  const layerRed = Math.max(0, 1 - douse * 2.4);
  const layerOrange = Math.max(0, 1 - Math.max(0, douse - 0.3) * 2.2);
  const layerAmber = Math.max(0, 1 - Math.max(0, douse - 0.55) * 2.4);
  const layerCore = Math.max(0, 1 - Math.max(0, douse - 0.75) * 4);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[0.42, 0.5, 0.08, 10]} />
        <meshStandardMaterial color={charred ? '#292524' : '#3f6212'} roughness={1} />
      </mesh>
      {[-0.27, -0.14, 0, 0.14, 0.27].map((x, i) => {
        const h = 1.45 + (i % 3) * 0.28;
        const sway = burning ? Math.sin(phase * 7 + i) * 0.02 : Math.sin(phase * 1.5 + i) * 0.015;
        return (
          <group key={i} position={[x, 0, ((i % 3) - 1) * 0.12]} rotation={[0, 0, sway + (charred ? (i - 2) * 0.07 : 0)]}>
            <mesh position={[0, h / 2, 0]} castShadow>
              <cylinderGeometry args={[0.045, 0.06, h, 8]} />
              <meshStandardMaterial color={trunk} roughness={0.8} />
            </mesh>
            {[0.35, 0.62, 0.88].map((f, k) => (
              <mesh key={k} position={[0, h * f, 0]}>
                <torusGeometry args={[0.055, 0.008, 5, 10]} />
                <meshStandardMaterial color={charred ? '#1c1917' : '#3f6212'} roughness={0.9} />
              </mesh>
            ))}
            <group position={[0, h + 0.18, 0]}>
              {[0, 1.3, 2.6, 3.9, 5.2].map((a, k) => (
                <mesh key={k} position={[Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16]} rotation={[Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8]}>
                  <coneGeometry args={[0.05, 0.34, 5]} />
                  <meshStandardMaterial color={k % 2 ? leafTip : leaf} roughness={0.9} />
                </mesh>
              ))}
            </group>
          </group>
        );
      })}
      {/* Gosong tanah: lingkaran hitam membesar mengikuti hangusnya
          rumpun, memudar lagi saat pohon pulih (scorch01 turun). */}
      {char01 > 0.03 && (
        <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.34 + char01 * 0.42, 20]} />
          <meshBasicMaterial color="#1c1917" transparent opacity={char01 * 0.62} depthWrite={false} />
        </mesh>
      )}
      {/* Rumput di kaki rumpun: hijau saat sehat, mengering kuning
          jerami lalu cokelat gosong di dekat api. */}
      {[0.7, 1.9, 3.1, 4.3, 5.5].map((a, i) => {
        const dry = burning || charred ? Math.min(1, char01 + 0.35) : char01;
        const grass = dry < 0.5 ? mixHex('#65a30d', '#d6b84a', dry * 2) : mixHex('#d6b84a', '#57534e', (dry - 0.5) * 2);
        return (
          <mesh key={`grass-${i}`} position={[Math.cos(a) * 0.46, 0.09, Math.sin(a) * 0.46]} rotation={[Math.sin(a + phase) * 0.22, 0, Math.cos(a) * 0.28]}>
            <coneGeometry args={[0.055, 0.2 + (i % 3) * 0.045, 5]} />
            <meshStandardMaterial color={grass} roughness={1} />
          </mesh>
        );
      })}
      {/* Tunas hijau kecil muncul bertahap di ranting sesudah padam:
          tiap tunas tumbuh bergiliran mengikuti sprout01. */}
      {!burning && !charred && sprout01 > 0.02 &&
        [-0.27, -0.14, 0, 0.14, 0.27].map((x, i) => {
          const local = Math.max(0, Math.min(1, sprout01 * 1.7 - i * 0.16));
          if (local <= 0) return null;
          const h = 1.45 + (i % 3) * 0.28;
          return (
            <group key={`sprout-${i}`} position={[x, h * 0.82, ((i % 3) - 1) * 0.12 + 0.07]} scale={local}>
              <mesh position={[0, 0.05, 0]}>
                <coneGeometry args={[0.035, 0.13, 6]} />
                <meshStandardMaterial color="#84cc16" emissive="#3f6212" emissiveIntensity={0.55} roughness={0.7} />
              </mesh>
              <mesh position={[0.045, 0.1, 0]} rotation={[0, 0, -0.7]}>
                <coneGeometry args={[0.028, 0.1, 5]} />
                <meshStandardMaterial color="#a3e635" emissive="#4d7c0f" emissiveIntensity={0.5} roughness={0.7} />
              </mesh>
              <mesh position={[-0.045, 0.1, 0]} rotation={[0, 0, 0.7]}>
                <coneGeometry args={[0.028, 0.1, 5]} />
                <meshStandardMaterial color="#65a30d" emissive="#365314" emissiveIntensity={0.45} roughness={0.7} />
              </mesh>
              {/* Daun hijau kecil tambahan tumbuh belakangan di ranting gosong */}
              {local > 0.45 && (
                <mesh position={[0.02, 0.16, 0.03]} rotation={[0.3, 0, -0.35]} scale={Math.min(1, (local - 0.45) * 1.8)}>
                  <coneGeometry args={[0.024, 0.09, 5]} />
                  <meshStandardMaterial color="#bef264" emissive="#65a30d" emissiveIntensity={0.6} roughness={0.65} />
                </mesh>
              )}
              {local > 0.7 && (
                <mesh position={[-0.03, 0.2, -0.02]} rotation={[-0.25, 0, 0.4]} scale={Math.min(1, (local - 0.7) * 3)}>
                  <coneGeometry args={[0.02, 0.075, 5]} />
                  <meshStandardMaterial color="#d9f99d" emissive="#84cc16" emissiveIntensity={0.65} roughness={0.65} />
                </mesh>
              )}
            </group>
          );
        })}
      {burning && (
        <group>
          {/* Cahaya api besar: hangat, berdenyut pelan, dan bergeser
              halus mengikuti goyangan nyala ke tanah sekitar pohon. */}
          <pointLight
            position={[Math.sin(phase * 2.3) * 0.14, 1.1, 0.3 + Math.cos(phase * 1.9) * 0.1]}
            intensity={(3.2 + Math.sin(phase * 2.6) * 0.85 + Math.sin(phase * 13) * 0.35) * flameScale * (1 - douse * 0.75)}
            distance={4.2}
            color="#fb923c"
          />
          {/* Pijar hangat di tanah sekitar pohon terbakar, berdenyut
              pelan seirama napas api. */}
          <mesh
            position={[Math.sin(phase * 2.3) * 0.07, 0.028, 0.12]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={1 + Math.sin(phase * 2.6) * 0.09}
          >
            <circleGeometry args={[0.78 * Math.min(1.25, flameScale), 24]} />
            <meshBasicMaterial color="#f97316" transparent opacity={(0.16 + Math.sin(phase * 2.6) * 0.05) * Math.min(1, flameScale) * (1 - douse * 0.8)} depthWrite={false} />
          </mesh>
          {/* Bayangan pohon memanjang di tanah, bergoyang halus
              mengikuti nyala api (berlawanan arah pijar). */}
          <mesh
            position={[-Math.sin(phase * 2.3) * 0.16 - 0.18, 0.022, 0.34]}
            rotation={[-Math.PI / 2, 0, 0.5 + Math.sin(phase * 2.3) * 0.14]}
            scale={[0.55, 1.5 + Math.sin(phase * 2.6) * 0.18, 1]}
          >
            <circleGeometry args={[0.5, 20]} />
            <meshBasicMaterial color="#1c0a02" transparent opacity={0.34 * Math.min(1, flameScale) * (1 - douse * 0.7)} depthWrite={false} />
          </mesh>
          {/* Lidah api berlapis: luar oranye, tengah amber, inti kuning
              pucat — semua berkedip, bergoyang, dan mengecil saat disiram */}
          {[0.2, 1.05, 1.95, 2.85, 3.75, 4.65, 5.55].map((a, i) => {
            // Napas api: lidah membesar-mengecil bergantian pelan
            // (fase berlawanan antar lidah) di atas kedip cepatnya.
            const breath = 0.84 + Math.sin(phase * 2.4 + i * Math.PI) * 0.26;
            const flick = (0.82 + Math.sin(phase * (10 + i * 1.7) + i * 2.3) * 0.28) * breath;
            const sway = Math.sin(phase * 6.5 + i * 1.9) * 0.16;
            const baseY = 0.18 + (i % 3) * 0.34 * Math.min(1, burn01 * 2.2);
            const r = 0.2 + (i % 2) * 0.09;
            return (
              <group key={i} position={[Math.cos(a) * r + wind * 0.05, baseY, Math.sin(a) * r]} rotation={[sway * 0.6, 0, sway - wind * 0.24]}>
                {/* Lidah luar merah tembus cahaya */}
                <mesh position={[0, 0.52 * flick * flameScale * layerRed, -0.02]} scale={[layerRed * (0.8 + breath * 0.25), flick * flameScale * layerRed, layerRed * (0.8 + breath * 0.25)]}>
                  <coneGeometry args={[0.21, 1.15, 7]} />
                  <meshBasicMaterial color="#dc2626" transparent opacity={0.5 + Math.sin(phase * 9 + i * 3) * 0.14} depthWrite={false} />
                </mesh>
                {/* Lidah tengah oranye */}
                <mesh position={[0, 0.42 * flick * flameScale * layerOrange, 0.01]} scale={[layerOrange * (0.82 + breath * 0.22), flick * flameScale * layerOrange, layerOrange * (0.82 + breath * 0.22)]}>
                  <coneGeometry args={[0.155, 0.95, 7]} />
                  <meshBasicMaterial color="#ea580c" transparent opacity={0.85} depthWrite={false} />
                </mesh>
                {/* Lidah dalam amber */}
                <mesh position={[0, 0.3 * flick * flameScale * layerAmber, 0.035]} scale={[layerAmber * (0.85 + breath * 0.18), flick * flameScale * layerAmber, layerAmber * (0.85 + breath * 0.18)]}>
                  <coneGeometry args={[0.1, 0.68, 7]} />
                  <meshBasicMaterial color="#f59e0b" transparent opacity={0.92} depthWrite={false} />
                </mesh>
                {/* Inti kuning-putih */}
                <mesh position={[0, 0.18 * flick * flameScale * layerCore, 0.055]} scale={[layerCore, flick * flameScale * layerCore, layerCore]}>
                  <coneGeometry args={[0.055, 0.42, 6]} />
                  <meshBasicMaterial color="#fef9c3" transparent opacity={0.98} depthWrite={false} />
                </mesh>
              </group>
            );
          })}
          {/* Bara naik: partikel kecil melayang ke atas lalu padam */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const rise = (phase * (0.55 + (i % 3) * 0.16) + i * 0.37) % 1;
            return (
              <mesh
                key={`ember-${i}`}
                position={[
                  Math.sin(i * 2.4 + phase * 2.2) * 0.24 + wind * rise * rise * 0.55,
                  0.7 + rise * 1.5,
                  Math.cos(i * 1.9 + phase * 1.7) * 0.2,
                ]}
              >
                <sphereGeometry args={[0.028 * Math.max(0.12, 1 - rise * 0.88), 6, 5]} />
                <meshBasicMaterial color={rise > 0.75 ? '#fef9c3' : '#fdba74'} transparent opacity={Math.pow(1 - rise, 1.4) * 0.95 * Math.min(1, flameScale)} depthWrite={false} />
              </mesh>
            );
          })}
          {/* Bara kecil sesekali jatuh dari tajuk ke tanah, lalu padam
              dengan percikan kecil sesaat di titik jatuhnya. */}
          {[0, 1, 2, 3].map((i) => {
            const fall = (phase * (0.3 + (i % 2) * 0.09) + i * 0.29) % 1;
            const fx = Math.sin(i * 2.9) * 0.3 + Math.sin(phase * 3 + i * 2) * 0.05 * fall;
            const fz = Math.cos(i * 2.2) * 0.24;
            const fy = 2.05 - fall * fall * 1.95;
            const landed = fall > 0.93;
            return (
              <group key={`fall-ember-${i}`}>
                {!landed && (
                  <mesh position={[fx, fy, fz]}>
                    <sphereGeometry args={[0.026, 6, 5]} />
                    <meshBasicMaterial color="#fbbf24" transparent opacity={0.95 * Math.min(1, flameScale) * (1 - douse * 0.7)} depthWrite={false} />
                  </mesh>
                )}
                {landed &&
                  [0, 1, 2].map((k) => {
                    const burst = (fall - 0.93) / 0.07;
                    const a = k * 2.1 + i;
                    return (
                      <mesh
                        key={k}
                        position={[fx + Math.cos(a) * burst * 0.09, 0.06 + Math.sin(burst * Math.PI) * 0.07, fz + Math.sin(a) * burst * 0.09]}
                      >
                        <sphereGeometry args={[0.016 * (1 - burst * 0.6), 6, 5]} />
                        <meshBasicMaterial color="#fdba74" transparent opacity={(1 - burst) * 0.9 * Math.min(1, flameScale)} depthWrite={false} />
                      </mesh>
                    );
                  })}
              </group>
            );
          })}
          {/* Daun gosong berjatuhan dari tajuk: serpihan hitam melayang
              turun sambil berputar, lalu hilang di tanah. */}
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const fall = (phase * (0.22 + (i % 3) * 0.05) + i * 0.19) % 1;
            return (
              <mesh
                key={`leaf-${i}`}
                position={[
                  Math.sin(i * 2.7) * 0.3 + Math.sin(phase * 2.4 + i * 1.8) * 0.09,
                  2.0 - fall * 1.85,
                  Math.cos(i * 2.1) * 0.22,
                ]}
                rotation={[phase * (1.6 + i * 0.3) + i, i * 1.3, phase * 1.2 + i * 2]}
              >
                <coneGeometry args={[0.035, 0.11, 4]} />
                <meshBasicMaterial color={i % 2 ? '#292524' : '#44403c'} transparent opacity={(1 - fall) * 0.95} depthWrite={false} />
              </mesh>
            );
          })}
          {/* Percikan kecil dari cabang: titik oranye berkedip di ujung
              ranting, sesekali melompat keluar. */}
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const blink = Math.max(0, Math.sin(phase * (7 + i * 1.9) + i * 2.6));
            const hop = (phase * 1.3 + i * 0.23) % 1;
            return (
              <mesh
                key={`spark-${i}`}
                position={[
                  Math.sin(i * 2.9) * (0.24 + hop * 0.14),
                  1.15 + (i % 3) * 0.3 + hop * 0.16,
                  Math.cos(i * 2.3) * 0.2,
                ]}
              >
                <sphereGeometry args={[0.016 + blink * 0.014, 6, 5]} />
                <meshBasicMaterial color="#fbbf24" transparent opacity={blink * flameScale} depthWrite={false} />
              </mesh>
            );
          })}
          {/* Abu beterbangan pelan di udara sekitar api besar. */}
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const drift = (phase * 0.12 + i * 0.17) % 1;
            return (
              <mesh
                key={`ash-${i}`}
                position={[
                  Math.sin(i * 3.1 + phase * 0.7) * 0.42 + drift * 0.3,
                  0.8 + drift * 1.7,
                  Math.cos(i * 2.6 + phase * 0.5) * 0.34,
                ]}
              >
                <sphereGeometry args={[0.02, 6, 5]} />
                <meshBasicMaterial color="#d6d3d1" transparent opacity={(1 - drift) * 0.55 * Math.min(1, flameScale)} depthWrite={false} />
              </mesh>
            );
          })}
          {/* Asap tipis mengepul, membesar dan memudar saat naik */}
          {[0, 1, 2, 3].map((i) => {
            const rise = (phase * 0.34 + i * 0.27) % 1;
            return (
              <mesh
                key={`smoke-${i}`}
                position={[Math.sin(phase * 1.6 + i * 1.8) * 0.16 + rise * 0.22 + wind * rise * rise * 0.5, 1.55 + rise * 1.15, 0]}
                scale={0.16 + rise * 0.3}
              >
                <sphereGeometry args={[1, 10, 8]} />
                <meshStandardMaterial color="#57534e" transparent opacity={(1 - rise) * 0.34} roughness={1} depthWrite={false} />
              </mesh>
            );
          })}
          {/* Uap putih saat disiram: desis visual mengikuti progres padam */}
          {douse01 > 0.02 &&
            [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
              // Uap berlapis: inti padat di bawah, lapisan tengah
              // mengembang, lapisan luar tipis melebar ke samping.
              const layer = i % 3;
              const rise = (phase * (0.95 - layer * 0.18) + Math.floor(i / 3) * 0.34 + layer * 0.13) % 1;
              const spread = 0.12 + layer * 0.13 + rise * (0.1 + layer * 0.12);
              return (
                <mesh
                  key={`steam-${i}`}
                  position={[
                    Math.sin(i * 2.1 + phase * 2.6) * spread + (wind * 0.55 + 0.18) * rise * rise,
                    0.55 + rise * (1.05 + layer * 0.28),
                    Math.cos(i * 1.7) * spread * 0.8,
                  ]}
                  scale={(0.09 + layer * 0.05) + rise * (0.16 + layer * 0.1)}
                >
                  <sphereGeometry args={[1, 9, 7]} />
                  <meshStandardMaterial
                    color={layer === 0 ? '#ffffff' : layer === 1 ? '#f1f5f9' : '#e2e8f0'}
                    transparent
                    opacity={(1 - rise) * (0.62 - layer * 0.16) * Math.min(1, douse01 + 0.35)}
                    roughness={1}
                    depthWrite={false}
                  />
                </mesh>
              );
            })}
        </group>
      )}
      {charred && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.5, 12]} />
          <meshBasicMaterial color="#0c0a09" transparent opacity={0.45} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
