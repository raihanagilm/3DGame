import React from 'react';

export type ThrowableWeaponType = 'spear' | 'axe' | 'crystal';

export interface ThrowableWeaponProps {
  position?: [number, number, number];
  weaponType?: ThrowableWeaponType;
  /** Fase putaran saat melayang/terlempar (kapak & kristal berputar). */
  spinPhase?: number;
  /** True saat masih tergeletak di jalur menunggu dipungut (berdenyut). */
  isPickup?: boolean;
  phase?: number;
}

// Senjata lempar lintasan: Tombak Bambu, Kapak Batu, Kristal Lempar.
export const ThrowableWeapon: React.FC<ThrowableWeaponProps> = ({
  position = [0, 0, 0],
  weaponType = 'spear',
  spinPhase = 0,
  isPickup = false,
  phase = 0,
}) => {
  const bob = isPickup ? Math.sin(phase * 3.5) * 0.05 + 0.06 : 0;
  const glow = isPickup ? 0.5 + 0.3 * Math.sin(phase * 3.5) : 0.15;
  return (
    <group position={[position[0], position[1] + bob, position[2]]}>
      <group rotation={[weaponType === 'spear' ? -0.5 : spinPhase * Math.PI * 2, 0, weaponType === 'spear' ? 0.25 : 0]}>
        {weaponType === 'spear' && (
          <group>
            <mesh castShadow>
              <cylinderGeometry args={[0.025, 0.03, 1.05, 8]} />
              <meshStandardMaterial color="#a16207" roughness={0.8} />
            </mesh>
            {[0.2, 0.42].map((y, i) => (
              <mesh key={i} position={[0, y, 0]}>
                <torusGeometry args={[0.032, 0.008, 6, 10]} />
                <meshStandardMaterial color="#713f12" roughness={0.9} />
              </mesh>
            ))}
            <mesh position={[0, 0.62, 0]} castShadow>
              <coneGeometry args={[0.055, 0.22, 4]} />
              <meshStandardMaterial color="#d6d3d1" metalness={0.4} roughness={0.35} />
            </mesh>
          </group>
        )}
        {weaponType === 'axe' && (
          <group>
            <mesh castShadow>
              <cylinderGeometry args={[0.03, 0.035, 0.62, 8]} />
              <meshStandardMaterial color="#78350f" roughness={0.85} />
            </mesh>
            <mesh position={[0.13, 0.2, 0]} castShadow>
              <boxGeometry args={[0.26, 0.2, 0.045]} />
              <meshStandardMaterial color="#78716c" metalness={0.3} roughness={0.5} />
            </mesh>
            <mesh position={[0.27, 0.2, 0]}>
              <boxGeometry args={[0.03, 0.17, 0.05]} />
              <meshStandardMaterial color="#e7e5e4" metalness={0.5} roughness={0.3} />
            </mesh>
          </group>
        )}
        {weaponType === 'crystal' && (
          <group>
            <mesh castShadow>
              <octahedronGeometry args={[0.17, 0]} />
              <meshStandardMaterial color="#c084fc" emissive="#7e22ce" emissiveIntensity={0.9 + glow} roughness={0.2} />
            </mesh>
            <mesh scale={0.5} position={[0.05, 0.08, 0.04]}>
              <octahedronGeometry args={[0.17, 0]} />
              <meshStandardMaterial color="#e9d5ff" emissive="#a855f7" emissiveIntensity={0.8} roughness={0.2} />
            </mesh>
          </group>
        )}
      </group>
      {isPickup && (
        <mesh position={[0, -0.28, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.2, 0.27, 18]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.35 + glow * 0.4} side={2} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
