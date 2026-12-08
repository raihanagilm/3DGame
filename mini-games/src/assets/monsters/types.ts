export type CombatState = 'idle' | 'attack' | 'hit' | 'stunned' | 'enraged' | 'friendly';

// Prop seragam kelima boss sesuai Bagian 3A dokumen acuan.
export interface BossMonsterProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Fase waktu dari pemanggil; kecepatan efektif naik oleh enrageIntensity. */
  phase?: number;
  combatState?: CombatState;
  /** Khusus Golem: 0 tenggelam di lubang, 1 menyembul penuh. */
  emergeProgress?: number;
  /** 0..1 pijar emissive + percepatan animasi saat fase marah (HP <= 50%). */
  enrageIntensity?: number;
  /** Ekspresi bersahabat saat wilayah sudah pulih. */
  isFriendly?: boolean;
  scale?: number;
}

// Fase efektif: enrage mempercepat animasi dasar milik user.
export function effectivePhase(phase: number, enrageIntensity: number, state: CombatState): number {
  const boost = 1 + enrageIntensity * 0.9 + (state === 'enraged' ? 0.35 : 0);
  return phase * boost;
}

// Guncangan kecil saat terkena pukulan (hit), digerakkan fase pemanggil.
export function hitShake(state: CombatState, phase: number): number {
  return state === 'hit' ? Math.sin(phase * 55) * 0.03 : 0;
}
