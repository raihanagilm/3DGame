import React from 'react';
import { BatMonsterBase } from './base';
import type { BossMonsterProps } from './types';
import { effectivePhase, hitShake } from './types';
import { AuraRing, FriendlyFace, GlowShell, StunStars } from '../shared';

// Perluasan BatMonster asli user (sayap ExtrudeGeometry berlekuk dan tekstur
// sayap dipertahankan persis dari base).
export const BatMonster: React.FC<BossMonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  phase = 0,
  combatState = 'idle',
  enrageIntensity = 0,
  isFriendly = false,
  scale = 1,
}) => {
  const friendly = isFriendly || combatState === 'friendly';
  const dive = combatState === 'attack' ? -Math.max(0, Math.sin(phase * 2.2)) * 0.3 : 0;
  const drop = combatState === 'stunned' ? -0.45 : 0;
  return (
    <group position={[position[0] + hitShake(combatState, phase), position[1] + dive + drop, position[2]]} rotation={[combatState === 'stunned' ? 0.3 : 0, rotationY, 0]} scale={scale}>
      <BatMonsterBase animPhase={effectivePhase(phase, enrageIntensity, combatState)} />
      <GlowShell radius={0.55} y={1.0} color="#f43f5e" intensity={enrageIntensity} />
      {enrageIntensity > 0.02 && <AuraRing radius={0.8} color="#e11d48" opacity={0.25 + enrageIntensity * 0.4} />}
      {friendly && <FriendlyFace y={1.28} z={0.28} width={0.11} />}
      {combatState === 'stunned' && <StunStars phase={phase} y={1.75} />}
    </group>
  );
};
