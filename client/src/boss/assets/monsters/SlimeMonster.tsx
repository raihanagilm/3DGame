import React from 'react';
import { SlimeMonsterBase } from './base';
import type { BossMonsterProps } from './types';
import { effectivePhase, hitShake } from './types';
import { AuraRing, FriendlyFace, GlowShell, StunStars } from '../shared';

// Perluasan SlimeMonster asli user (jelly hijau, tengkorak & kristal di dalam
// tubuh dipertahankan persis dari base) dengan prop tempur seragam.
export const SlimeMonster: React.FC<BossMonsterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  phase = 0,
  combatState = 'idle',
  enrageIntensity = 0,
  isFriendly = false,
  scale = 1,
}) => {
  const friendly = isFriendly || combatState === 'friendly';
  const lunge = combatState === 'attack' ? Math.max(0, Math.sin(phase * 3)) * 0.22 : 0;
  const tilt = combatState === 'stunned' ? 0.16 : 0;
  return (
    <group position={[position[0] + hitShake(combatState, phase), position[1], position[2] + lunge]} rotation={[tilt, rotationY, 0]} scale={scale}>
      <group scale={combatState === 'hit' ? [1.08, 0.9, 1.08] : [1, 1, 1]}>
        <SlimeMonsterBase animPhase={effectivePhase(phase, enrageIntensity, combatState)} />
      </group>
      <GlowShell radius={0.66} y={0.45} color="#84cc16" intensity={enrageIntensity} />
      {enrageIntensity > 0.02 && <AuraRing radius={0.95} color="#65a30d" opacity={0.25 + enrageIntensity * 0.4} />}
      {friendly && <FriendlyFace y={0.34} z={0.47} width={0.2} />}
      {combatState === 'stunned' && <StunStars phase={phase} y={1.15} />}
    </group>
  );
};
