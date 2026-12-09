import React from 'react';
import type { BossMonsterProps } from './types';
import { hitShake } from './types';
import { AuraRing, FriendlyFace, StunStars } from '../shared';

// Aset monster HANTU BIRU BERMATA SATU (dibuat 2026-12-09): badan
// hantu biru terang agak tembus cahaya, melayang tanpa kaki dengan
// ujung bawah berombak, SATU MATA BESAR di tengah wajahnya.
// Keputusan final pemain: aset ini TIDAK dipasang di Cyclops dalam
// peran apa pun (boss + anak buah Cyclops = aset asli pemain);
// disimpan sebagai aset tersendiri yang belum dipakai.
export const BlueGhostMonster: React.FC<BossMonsterProps & { eyeOpen?: boolean }> = ({
  position = [0, 0, 0],
  rotationY = 0,
  phase = 0,
  combatState = 'idle',
  enrageIntensity = 0,
  isFriendly = false,
  scale = 1,
  eyeOpen = false,
}) => {
  const friendly = isFriendly || combatState === 'friendly';
  const bob = Math.sin(phase * 1.8) * 0.035;
  const sway = Math.sin(phase * 1.3) * 0.04;
  const armWave = Math.sin(phase * 2.6) * 0.35;
  const bodyColor = enrageIntensity > 0.4 ? '#2563eb' : '#38bdf8';
  const glow = 0.35 + enrageIntensity * 0.8;
  return (
    <group
      position={[position[0] + hitShake(combatState, phase), position[1] + bob * scale, position[2]]}
      rotation={[combatState === 'stunned' ? -0.08 : 0, rotationY, sway]}
      scale={scale}
    >
      {/* Badan hantu: kubah kepala menyatu badan, tembus cahaya */}
      <mesh position={[0, 1.02, 0]} scale={[1, 1.18, 0.92]} castShadow>
        <sphereGeometry args={[0.62, 26, 20]} />
        <meshStandardMaterial color={bodyColor} emissive="#0284c7" emissiveIntensity={glow} transparent opacity={0.9} roughness={0.25} />
      </mesh>
      {/* Pijar dalam badan */}
      <mesh position={[0, 0.98, 0.08]} scale={[1, 1.15, 0.85]}>
        <sphereGeometry args={[0.46, 20, 16]} />
        <meshBasicMaterial color="#bae6fd" transparent opacity={0.35} depthWrite={false} />
      </mesh>
      {/* Perut meruncing ke ekor hantu */}
      <mesh position={[0, 0.42, 0]} scale={[1, 1, 0.9]}>
        <cylinderGeometry args={[0.52, 0.34, 0.55, 22]} />
        <meshStandardMaterial color={bodyColor} emissive="#0284c7" emissiveIntensity={glow * 0.8} transparent opacity={0.88} roughness={0.3} />
      </mesh>
      {/* Ujung bawah berombak: deretan tetes ekor hantu, tanpa kaki */}
      {[-0.36, -0.18, 0, 0.18, 0.36].map((x, i) => {
        const wave = Math.sin(phase * 3.2 + i * 1.25) * 0.045;
        const len = i % 2 === 0 ? 0.34 : 0.24;
        return (
          <mesh key={i} position={[x, 0.16 + wave - len / 4, 0]} rotation={[Math.PI, 0, Math.sin(phase * 3.2 + i) * 0.12]}>
            <coneGeometry args={[0.13, len, 12]} />
            <meshStandardMaterial color={bodyColor} emissive="#0284c7" emissiveIntensity={glow * 0.7} transparent opacity={0.85} roughness={0.3} />
          </mesh>
        );
      })}
      {/* Jambul pusaran di puncak kepala */}
      <mesh position={[0.08, 1.78, 0]} rotation={[0, 0, -0.5 + Math.sin(phase * 2.2) * 0.12]}>
        <coneGeometry args={[0.13, 0.42, 12]} />
        <meshStandardMaterial color="#7dd3fc" emissive="#0284c7" emissiveIntensity={glow} transparent opacity={0.92} roughness={0.3} />
      </mesh>
      {/* Lengan hantu kecil melambai di sisi badan */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.58, 0.98, 0.05]} rotation={[0, 0, side * (0.9 + armWave * side)]}>
          <mesh position={[0, -0.2, 0]} castShadow>
            <capsuleGeometry args={[0.11, 0.26, 6, 12]} />
            <meshStandardMaterial color={bodyColor} emissive="#0284c7" emissiveIntensity={glow * 0.8} transparent opacity={0.9} roughness={0.3} />
          </mesh>
          <mesh position={[0, -0.42, 0]}>
            <sphereGeometry args={[0.12, 12, 10]} />
            <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={glow} transparent opacity={0.92} roughness={0.3} />
          </mesh>
        </group>
      ))}
      {/* SATU MATA BESAR di tengah wajah (pusat cincin simpul) */}
      <mesh position={[0, 1.29, 0.42]}>
        <torusGeometry args={[0.27, 0.045, 12, 28]} />
        <meshStandardMaterial color="#075985" roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.29, 0.44]}>
        <sphereGeometry args={[0.25, 24, 18]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.15} />
      </mesh>
      <mesh position={[0, 1.29, 0.62]}>
        <sphereGeometry args={[0.135, 20, 16]} />
        <meshStandardMaterial color={enrageIntensity > 0.4 ? '#dc2626' : '#0369a1'} emissive={enrageIntensity > 0.4 ? '#991b1b' : '#075985'} emissiveIntensity={0.7} roughness={0.2} />
      </mesh>
      <mesh position={[0, 1.29, 0.72]}>
        <sphereGeometry args={[0.068, 16, 12]} />
        <meshStandardMaterial color="#020617" roughness={0.25} />
      </mesh>
      <mesh position={[0.055, 1.37, 0.76]}>
        <sphereGeometry args={[0.032, 10, 8]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      {/* Kelopak mata: menutup sebagian selama simpul belum pecah,
          terangkat penuh saat mata terbuka jadi jendela sasaran */}
      <mesh position={[0, eyeOpen ? 1.56 : 1.42, 0.5]} scale={[1.08, eyeOpen ? 0.32 : 0.62, 0.55]}>
        <sphereGeometry args={[0.26, 20, 14]} />
        <meshStandardMaterial color="#0284c7" emissive="#075985" emissiveIntensity={glow * 0.6} transparent opacity={0.95} roughness={0.35} />
      </mesh>
      {/* Mulut kecil + pipi */}
      <mesh position={[0, 0.9, 0.56]}>
        <sphereGeometry args={[0.07, 14, 10]} />
        <meshStandardMaterial color="#082f49" roughness={0.4} />
      </mesh>
      {[-0.34, 0.34].map((x) => (
        <mesh key={x} position={[x, 1.02, 0.5]} scale={[1, 0.65, 0.4]}>
          <sphereGeometry args={[0.09, 12, 10]} />
          <meshBasicMaterial color="#f9a8d4" transparent opacity={0.55} depthWrite={false} />
        </mesh>
      ))}
      {enrageIntensity > 0.02 && <AuraRing radius={0.95} color="#2563eb" opacity={0.25 + enrageIntensity * 0.4} />}
      {friendly && <FriendlyFace y={1.05} z={0.58} width={0.16} />}
      {combatState === 'stunned' && <StunStars phase={phase} y={1.95} />}
    </group>
  );
};
