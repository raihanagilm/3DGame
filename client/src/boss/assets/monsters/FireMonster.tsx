import React from 'react';
import { FireMonsterBase } from './base';
import type { BossMonsterProps } from './types';
import { effectivePhase, hitShake } from './types';
import { AuraRing, FriendlyFace, GlowShell, StunStars } from '../shared';

// Perluasan FireMonster asli user (lava retak dan mahkota api 7 lidah
// dipertahankan persis dari base); enrage menaikkan pijar shell di tubuhnya.
export const FireMonster: React.FC<
  BossMonsterProps & {
    growl01?: number;
    /** Memanggil anak buah 0..1: kedua tangan terangkat sebentar. */
    call01?: number;
    /** Fase nyawa rendah 0..1: tubuh menyusut sedikit, api meredup,
     *  mata meredup & berkedip pelan, percikan kecil meletup ke atas. */
    lowHp01?: number;
    /** Animasi kalah 0..1: mengecil menjadi bara kecil lalu padam. */
    defeat01?: number;
  }
> = ({
  position = [0, 0, 0],
  rotationY = 0,
  phase = 0,
  combatState = 'idle',
  enrageIntensity = 0,
  isFriendly = false,
  scale = 1,
  growl01 = 0,
  call01 = 0,
  lowHp01 = 0,
  defeat01 = 0,
}) => {
  const friendly = isFriendly || combatState === 'friendly';
  const low = Math.max(0, Math.min(1, lowHp01));
  const defeat = Math.max(0, Math.min(1, defeat01));
  // Api tubuh: meredup bertahap di nyawa rendah, padam lebih dulu
  // daripada tubuhnya saat kalah (habis di ~62% animasi menyusut).
  const flameAlive = Math.max(0, 1 - defeat * 1.6);
  const flame01 = (1 - low * 0.45) * flameAlive;
  const dim = 1 - low * 0.55;
  // Kedip pelan tanda melemah: kelopak menutup sesaat tiap ~3,6 detik.
  const blink = low * Math.pow(Math.max(0, Math.sin(phase * 1.75)), 24);
  const eye01 = (1 - low * 0.55) * Math.max(0, 1 - defeat * 1.8) * (1 - blink * 0.85);
  // Diam: tubuh berdenyut pelan seperti bara; menggeram: membesar sesaat.
  const emberPulse = combatState === 'idle' ? 1 + Math.sin(phase * 1.9) * 0.02 : 1;
  const surge = (combatState === 'attack' ? 1 + Math.max(0, Math.sin(phase * 3)) * 0.05 : emberPulse) * (1 + growl01 * 0.035);
  // Menggeram: menunduk sebentar (bow ke depan) saat anak buah disiram.
  const tilt = (combatState === 'stunned' ? 0.14 : 0) + Math.max(0, Math.min(1, growl01)) * 0.17;
  // Menyusut sedikit di nyawa rendah; kalah = mengecil perlahan
  // sampai tersisa bara kecil di tanah (asal skala di kaki).
  const bodyScale = surge * (1 - low * 0.12) * (1 - Math.pow(defeat, 1.15) * 0.93);
  return (
    <group position={[position[0] + hitShake(combatState, phase), position[1] - Math.max(0, Math.min(1, growl01)) * 0.035, position[2]]} rotation={[tilt, rotationY, 0]} scale={scale * bodyScale}>
      <FireMonsterBase animPhase={effectivePhase(phase, enrageIntensity, combatState)} flame01={flame01} eye01={eye01} armRaise01={Math.max(0, Math.min(1, call01))} />
      {/* Detail tambahan seirama aset asli: retakan lava berdenyut,
          mahkota api berlapis berkedip, mata/mulut menyala, bara
          beterbangan. Bentuk dasar & warna tetap aset pemain. */}
      {!friendly && (
        <group>
          {[
            [-0.16, 0.86, 0.3, 0.5], [0.14, 0.7, 0.32, -0.7], [-0.05, 0.55, 0.34, 0.25],
            [0.2, 0.92, 0.24, 0.9], [-0.22, 0.62, 0.26, -0.4], [0.02, 1.02, 0.3, -0.2],
          ].map(([x = 0, y = 0, z = 0, r = 0], i) => (
            <mesh key={`crack-${i}`} position={[x, y, z]} rotation={[0, 0, r]}>
              <boxGeometry args={[0.035, 0.24, 0.015]} />
              <meshBasicMaterial color="#fbbf24" transparent opacity={(0.65 + Math.sin(phase * 4.5 + i * 1.6) * 0.35) * (1 - low * 0.5) * (1 - defeat * 0.75)} />
            </mesh>
          ))}
          {[-0.11, 0.11].map((x, i) => (
            <group key={`eye-${i}`}>
              {/* Pijar mata menyala mengikuti denyut bara / geraman */}
              <mesh position={[x, 1.3, 0.295]} scale={[(1.7 + Math.sin(phase * 3.8 + i) * 0.25 + growl01 * 0.7) * (1 - low * 0.35), (1.7 + Math.sin(phase * 3.8 + i) * 0.25 + growl01 * 0.7) * (1 - blink * 0.8), 1]}>
                <sphereGeometry args={[0.045, 10, 8]} />
                <meshBasicMaterial color="#f97316" transparent opacity={(0.22 + growl01 * 0.3) * dim * Math.max(0, 1 - defeat * 1.8)} depthWrite={false} />
              </mesh>
              <mesh position={[x, 1.3, 0.3]} scale={[1, 1 - blink * 0.88, 1]}>
                <sphereGeometry args={[0.045, 10, 8]} />
                <meshBasicMaterial color="#fef08a" transparent opacity={Math.min(1, 0.85 + Math.sin(phase * 6 + i) * 0.15 + growl01 * 0.2) * (1 - low * 0.5) * Math.max(0, 1 - defeat * 1.8)} depthWrite={false} />
              </mesh>
            </group>
          ))}
          {/* Mulut membuka saat menggeram (anak buahnya disiram) */}
          <mesh position={[0, 1.12 - growl01 * 0.035, 0.31]} scale={[1 + growl01 * 0.25, 1 + growl01 * 4.2, 1]}>
            <boxGeometry args={[0.2, 0.035, 0.015]} />
            <meshBasicMaterial color={growl01 > 0.15 ? '#fde68a' : '#f97316'} transparent opacity={Math.min(1, 0.7 + Math.sin(phase * 5.2) * 0.3 + growl01 * 0.3) * (1 - low * 0.45) * Math.max(0, 1 - defeat * 1.5)} />
          </mesh>
          {/* Lidah api menyembur ke atas dari mulut saat menggeram —
              reaksi saja, BUKAN tembakan ke pemain. */}
          {growl01 > 0.03 &&
            [-0.07, 0, 0.07].map((x, i) => {
              const flick = 0.8 + Math.sin(phase * (13 + i * 3) + i * 2) * 0.3;
              const h = growl01 * flick * (i === 1 ? 1.25 : 0.9);
              return (
                <group key={`growl-${i}`} position={[x, 1.16, 0.3]} rotation={[0, 0, Math.sin(phase * 9 + i * 2) * 0.18]}>
                  <mesh position={[0, 0.16 * h, 0]} scale={[growl01, h, growl01]}>
                    <coneGeometry args={[0.075, 0.42, 7]} />
                    <meshBasicMaterial color="#ea580c" transparent opacity={0.85 * growl01} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, 0.1 * h, 0.02]} scale={[growl01, h, growl01]}>
                    <coneGeometry args={[0.04, 0.28, 6]} />
                    <meshBasicMaterial color="#fef08a" transparent opacity={0.95 * growl01} depthWrite={false} />
                  </mesh>
                </group>
              );
            })}
          {/* Mahkota api berlapis: luar merah, tengah oranye, inti kuning */}
          {[-0.24, -0.12, 0, 0.12, 0.24].map((x, i) => {
            const flick = 0.85 + Math.sin(phase * (9 + i * 1.8) + i * 2.1) * 0.3;
            const h = (i === 2 ? 1.25 : 0.9) * flick * (0.3 + flame01 * 0.7);
            return (
              <group key={`crown-${i}`} position={[x, 1.52, (i % 2) * 0.08 - 0.04]} rotation={[0, 0, Math.sin(phase * 6 + i * 1.7) * 0.14]}>
                <mesh position={[0, 0.22 * h, 0]} scale={[1, h, 1]}>
                  <coneGeometry args={[0.11, 0.5, 7]} />
                  <meshBasicMaterial color="#dc2626" transparent opacity={0.55 * flame01} depthWrite={false} />
                </mesh>
                <mesh position={[0, 0.17 * h, 0.02]} scale={[1, h, 1]}>
                  <coneGeometry args={[0.08, 0.4, 7]} />
                  <meshBasicMaterial color="#f97316" transparent opacity={0.88 * flame01} depthWrite={false} />
                </mesh>
                <mesh position={[0, 0.11 * h, 0.04]} scale={[1, h, 1]}>
                  <coneGeometry args={[0.045, 0.27, 6]} />
                  <meshBasicMaterial color="#fef08a" transparent opacity={0.97 * flame01} depthWrite={false} />
                </mesh>
              </group>
            );
          })}
          {/* Bara beterbangan di sekitar badan */}
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => {
            const rise = (phase * (0.4 + (i % 3) * 0.13) + i * 0.31) % 1;
            const a = i * 2.4 + phase * 0.9;
            return (
              <mesh key={`ember-${i}`} position={[Math.cos(a) * (0.55 + rise * 0.25), 0.25 + rise * 1.7, Math.sin(a) * 0.4]}>
                <sphereGeometry args={[0.025 * (1 - rise * 0.5), 6, 5]} />
                <meshBasicMaterial color="#fdba74" transparent opacity={(1 - rise) * 0.95 * flame01} depthWrite={false} />
              </mesh>
            );
          })}
          <pointLight position={[0, 1.15, 0.55]} intensity={(1.6 + Math.sin(phase * 11) * 0.55) * dim * (1 - defeat)} distance={3.4} color="#fb923c" />
        </group>
      )}
      {/* Nyawa rendah: sesekali percikan api kecil meletup KE ATAS dari
          mahkota (hanya ke atas, tidak pernah ke arah pemain). */}
      {!friendly && low > 0.05 && defeat <= 0 &&
        (() => {
          const burst = phase % 2.8;
          if (burst > 0.95) return null;
          return [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const local = Math.max(0, Math.min(1, burst / 0.95 - (i % 4) * 0.12));
            if (local <= 0) return null;
            const a = i * 2.4;
            return (
              <mesh
                key={`pop-${i}`}
                position={[Math.cos(a) * (0.08 + local * 0.22), 1.72 + local * 0.85, Math.sin(a) * (0.06 + local * 0.16)]}
              >
                <sphereGeometry args={[0.032 * (1 - local * 0.65), 6, 5]} />
                <meshBasicMaterial color={i % 2 ? '#fdba74' : '#fde68a'} transparent opacity={(1 - local) * 0.95 * low} depthWrite={false} />
              </mesh>
            );
          });
        })()}
      {/* Bara kecil tersisa saat kalah: berdenyut lalu ikut padam. */}
      {defeat > 0.35 && (
        <mesh position={[0, 0.3, 0.05]} scale={0.6 + defeat * 0.9}>
          <sphereGeometry args={[0.17, 12, 10]} />
          <meshStandardMaterial
            color="#7c2d12"
            emissive="#ea580c"
            emissiveIntensity={Math.max(0, (1.5 + Math.sin(phase * 5) * 0.5) * (1 - Math.max(0, defeat - 0.55) * 2.4))}
            roughness={0.9}
          />
        </mesh>
      )}
      <GlowShell radius={0.6} y={0.8} color="#f97316" intensity={Math.max(enrageIntensity, friendly ? 0 : 0.12) * dim * (1 - defeat)} />
      {enrageIntensity > 0.02 && defeat <= 0 && <AuraRing radius={0.9} color="#dc2626" opacity={(0.25 + enrageIntensity * 0.45) * (1 - low * 0.4)} />}
      {friendly && <FriendlyFace y={1.18} z={0.34} width={0.14} />}
      {combatState === 'stunned' && <StunStars phase={phase} y={1.95} />}
    </group>
  );
};
