import React from 'react';
import { GolemMonsterBase } from './base';
import type { BossMonsterProps } from './types';
import { effectivePhase, hitShake } from './types';
import { AuraRing, FriendlyFace, GlowShell, StunStars } from '../shared';

// Perluasan GolemMonster asli user (granit retakan magma dipertahankan).
// emergeProgress menggerakkan seluruh tubuh naik/turun dari lubang tebing:
// hanya kepala+bahu terlihat pada nilai rendah, utuh pada nilai 1.
export const GolemMonster: React.FC<BossMonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  phase = 0,
  combatState = 'idle',
  emergeProgress = 1,
  enrageIntensity = 0,
  isFriendly = false,
  scale = 1,
}) => {
  const friendly = isFriendly || combatState === 'friendly';
  const sink = (1 - emergeProgress) * 1.55;
  const tilt = combatState === 'stunned' ? 0.2 : 0;
  return (
    <group position={[position[0] + hitShake(combatState, phase), position[1] - sink, position[2]]} rotation={[tilt, rotationY, tilt * 0.6]} scale={scale}>
      <GolemMonsterBase animPhase={effectivePhase(phase, enrageIntensity, combatState)} />
      <GlowShell radius={0.85} y={1.1} color="#f97316" intensity={enrageIntensity} />
      {enrageIntensity > 0.02 && <AuraRing radius={1.15} color="#ea580c" opacity={0.25 + enrageIntensity * 0.4} y={0.03 + sink} />}
      {friendly && <FriendlyFace y={1.62} z={0.36} width={0.2} />}
      {combatState === 'stunned' && <StunStars phase={phase} y={2.15} />}
    </group>
  );
};
