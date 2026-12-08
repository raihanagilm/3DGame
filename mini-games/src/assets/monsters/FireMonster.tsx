import React from 'react';
import { FireMonsterBase } from './base';
import type { BossMonsterProps } from './types';
import { effectivePhase, hitShake } from './types';
import { AuraRing, FriendlyFace, GlowShell, StunStars } from '../shared';

// Perluasan FireMonster asli user (lava retak dan mahkota api 7 lidah
// dipertahankan persis dari base); enrage menaikkan pijar shell di tubuhnya.
export const FireMonster: React.FC<BossMonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  phase = 0,
  combatState = 'idle',
  enrageIntensity = 0,
  isFriendly = false,
  scale = 1,
}) => {
  const friendly = isFriendly || combatState === 'friendly';
  const surge = combatState === 'attack' ? 1 + Math.max(0, Math.sin(phase * 3)) * 0.05 : 1;
  const tilt = combatState === 'stunned' ? 0.14 : 0;
  return (
    <group position={[position[0] + hitShake(combatState, phase), position[1], position[2]]} rotation={[tilt, rotationY, 0]} scale={scale * surge}>
      <FireMonsterBase animPhase={effectivePhase(phase, enrageIntensity, combatState)} />
      <GlowShell radius={0.6} y={0.8} color="#f97316" intensity={Math.max(enrageIntensity, friendly ? 0 : 0.12)} />
      {enrageIntensity > 0.02 && <AuraRing radius={0.9} color="#dc2626" opacity={0.25 + enrageIntensity * 0.45} />}
      {friendly && <FriendlyFace y={1.18} z={0.34} width={0.14} />}
      {combatState === 'stunned' && <StunStars phase={phase} y={1.95} />}
    </group>
  );
};
