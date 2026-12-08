import React from 'react';
import { CyclopsMonsterBase } from './base';
import type { BossMonsterProps } from './types';
import { effectivePhase, hitShake } from './types';
import { AuraRing, FriendlyFace, GlowShell, StunStars } from '../shared';

// Perluasan CyclopsMonster asli user (kulit ungu berbintik, mata bertekstur
// pembuluh darah dipertahankan persis dari base).
export const CyclopsMonster: React.FC<BossMonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  phase = 0,
  combatState = 'idle',
  enrageIntensity = 0,
  isFriendly = false,
  scale = 1,
}) => {
  const friendly = isFriendly || combatState === 'friendly';
  const lunge = combatState === 'attack' ? Math.max(0, Math.sin(phase * 2.4)) * 0.18 : 0;
  const tilt = combatState === 'stunned' ? -0.12 : 0;
  return (
    <group position={[position[0] + hitShake(combatState, phase), position[1], position[2] + lunge]} rotation={[tilt, rotationY, 0]} scale={scale}>
      <CyclopsMonsterBase animPhase={effectivePhase(phase, enrageIntensity, combatState)} />
      <GlowShell radius={0.72} y={0.85} color="#a855f7" intensity={enrageIntensity} />
      {enrageIntensity > 0.02 && <AuraRing radius={1.0} color="#9333ea" opacity={0.25 + enrageIntensity * 0.4} />}
      {friendly && <FriendlyFace y={1.2} z={0.4} width={0.13} />}
      {combatState === 'stunned' && <StunStars phase={phase} y={1.85} />}
    </group>
  );
};
