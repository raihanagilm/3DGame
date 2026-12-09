import React from 'react';

export type ThrowableWeaponType = 'spear' | 'axe' | 'crystal';

export const THROWABLE_WEAPON_NAMES: Record<ThrowableWeaponType, string> = {
  spear: 'Tombak Bambu',
  axe: 'Kapak Batu',
  crystal: 'Kristal Lempar',
};

export interface ThrowableWeaponProps {
  position?: [number, number, number];
  weaponType?: ThrowableWeaponType;
  /** Fase putaran saat melayang di jalur (pickup berputar pelan). */
  spinPhase?: number;
  /** True saat masih di jalur menunggu dipungut (berdenyut). */
  isPickup?: boolean;
  phase?: number;
  /** Kemajuan terbang 0..1 sesudah lepas dari tangan: orientasi
   *  mengikuti jenis senjata (kapak berputar ujung-ke-ujung, tombak
   *  meluncur lurus ujung di depan, kristal berputar pelan). */
  flight?: number;
  /** Rotasi eksplisit (senjata di tangan Raka mengikuti ayunan lengan). */
  rotation?: [number, number, number];
  scale?: number;
}

// Senjata lempar lintasan Lari Gua Bat: tiap jenis amunisi tampil
// sesuai bentuknya — Kapak Batu (gagang pendek + kepala batu lebar),
// Tombak Bambu (batang panjang runcing), Kristal Lempar (keping
// kristal bercahaya). Model yang sama dipakai di jalur (pickup), di
// tangan Raka, dan saat terbang ke boss.
export const ThrowableWeapon: React.FC<ThrowableWeaponProps> = ({
  position = [0, 0, 0],
  weaponType = 'spear',
  spinPhase = 0,
  isPickup = false,
  phase = 0,
  flight,
  rotation,
  scale = 1,
}) => {
  const bob = isPickup ? Math.sin(phase * 3.5) * 0.05 + 0.06 : 0;
  const glow = isPickup ? 0.5 + 0.3 * Math.sin(phase * 3.5) : 0.15;
  const orient: [number, number, number] =
    rotation ??
    (flight !== undefined
      ? weaponType === 'axe'
        ? // Kapak berputar ujung-ke-ujung mengelilingi sumbu X.
          [flight * Math.PI * 6, 0, 0.15]
        : weaponType === 'spear'
          ? // Tombak meluncur lurus ujung di depan (-z), pitch
            // mengikuti lengkung lintasan: naik lalu menurun.
            [-Math.PI / 2 + (0.32 - flight * 0.64) + Math.sin(flight * 36) * 0.035, 0, Math.sin(flight * 29) * 0.04]
          : // Kristal berputar pelan sambil bercahaya.
            [flight * 2.4, flight * 3.6, 0]
      : isPickup
        ? // Pickup tegak berputar pelan supaya jenisnya terbaca.
          [weaponType === 'spear' ? -0.35 : 0, spinPhase * 1.4, weaponType === 'spear' ? 0.2 : 0]
        : [0, 0, 0]);
  return (
    <group position={[position[0], position[1] + bob, position[2]]} scale={scale}>
      <group rotation={orient}>
        {weaponType === 'spear' && (
          <group>
            {/* Batang bambu panjang */}
            <mesh castShadow>
              <cylinderGeometry args={[0.026, 0.032, 1.1, 8]} />
              <meshStandardMaterial color="#b58a3c" roughness={0.8} />
            </mesh>
            {[0.18, 0.42].map((y, i) => (
              <mesh key={i} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.033, 0.009, 6, 12]} />
                <meshStandardMaterial color="#713f12" roughness={0.9} />
              </mesh>
            ))}
            {/* Ujung runcing batu */}
            <mesh position={[0, 0.66, 0]} castShadow>
              <coneGeometry args={[0.06, 0.24, 4]} />
              <meshStandardMaterial color="#e7e5e4" metalness={0.25} roughness={0.35} />
            </mesh>
          </group>
        )}
        {weaponType === 'axe' && (
          <group>
            {/* Gagang kayu pendek */}
            <mesh castShadow>
              <cylinderGeometry args={[0.032, 0.038, 0.58, 8]} />
              <meshStandardMaterial color="#7c4a21" roughness={0.85} />
            </mesh>
            {/* Lilitan pengikat kepala kapak */}
            {[0.14, 0.22].map((y, i) => (
              <mesh key={i} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.042, 0.011, 6, 12]} />
                <meshStandardMaterial color="#451a03" roughness={0.95} />
              </mesh>
            ))}
            {/* Kepala batu lebar */}
            <mesh position={[0.17, 0.19, 0]} castShadow>
              <boxGeometry args={[0.32, 0.26, 0.07]} />
              <meshStandardMaterial color="#8a8378" metalness={0.15} roughness={0.55} />
            </mesh>
            {/* Mata kapak terang meruncing */}
            <mesh position={[0.36, 0.19, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[1, 1, 0.32]} castShadow>
              <coneGeometry args={[0.14, 0.12, 4]} />
              <meshStandardMaterial color="#e7e5e4" metalness={0.3} roughness={0.3} />
            </mesh>
            {/* Tonjolan batu belakang */}
            <mesh position={[-0.09, 0.19, 0]} castShadow>
              <boxGeometry args={[0.12, 0.16, 0.08]} />
              <meshStandardMaterial color="#6f675c" metalness={0.1} roughness={0.65} />
            </mesh>
          </group>
        )}
        {weaponType === 'crystal' && (
          <group>
            <mesh castShadow scale={[1, 1.45, 1]}>
              <octahedronGeometry args={[0.17, 0]} />
              <meshStandardMaterial color="#c084fc" emissive="#7e22ce" emissiveIntensity={0.9 + glow} roughness={0.2} />
            </mesh>
            <mesh scale={[0.5, 0.72, 0.5]} position={[0.06, 0.1, 0.04]}>
              <octahedronGeometry args={[0.17, 0]} />
              <meshStandardMaterial color="#e9d5ff" emissive="#a855f7" emissiveIntensity={0.8} roughness={0.2} />
            </mesh>
          </group>
        )}
      </group>
      {isPickup && (
        <mesh position={[0, -0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.2, 0.27, 18]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.35 + glow * 0.4} side={2} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
