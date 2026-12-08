import React, { useMemo } from 'react';
import type { KiboPose } from '../animation/choreography';
import { RakaCharacter } from './raka/RakaCharacter';

export type RakaActionState =
  | 'idle'
  | 'slash'
  | 'hammerSwing'
  | 'run'
  | 'jump'
  | 'roll'
  | 'throw'
  | 'bowAim'
  | 'waterCast'
  | 'hurt';

export interface RakaPlayerRigProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Keadaan aksi saat ini; pose dihitung prosedural dari prop ini. */
  actionState?: RakaActionState;
  /** Kemajuan aksi sekali jalan 0..1 (untuk slash, hammerSwing, jump, roll, throw, hurt). */
  actionProgress?: number;
  /** Fase waktu berjalan dari pemanggil untuk animasi siklik (idle, run, waterCast). */
  phase?: number;
  scale?: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
// Kurva 3 titik: naik ke puncak di tengah lalu kembali.
const arc = (p: number) => Math.sin(Math.min(1, Math.max(0, p)) * Math.PI);

function poseFor(state: RakaActionState, p: number, phase: number): KiboPose {
  const base: KiboPose = {
    position: [0, 0, 0],
    scale: [0.88, 0.88, 0.88],
    bodySpinY: 0,
    bodyTiltX: 0,
    headTiltX: -0.04,
    headTiltZ: Math.sin(phase * 2) * 0.04,
    leftArmZ: -0.35,
    rightArmZ: 0.35,
    leftArmX: 0,
    rightArmX: 0,
    leftLegX: 0,
    rightLegX: 0,
    thrusterIntensity: 0,
    celebrationProgress: 0,
    isHappy: true,
  };
  switch (state) {
    case 'idle':
      base.position[1] = Math.sin(phase * 2) * 0.012;
      base.leftArmZ = -0.35 + Math.sin(phase * 2) * 0.05;
      base.rightArmZ = 0.35 - Math.sin(phase * 2) * 0.05;
      break;
    case 'run': {
      const s = Math.sin(phase * 9);
      base.leftLegX = s * 0.75;
      base.rightLegX = -s * 0.75;
      base.leftArmX = -s * 0.65;
      base.rightArmX = s * 0.65;
      base.bodyTiltX = 0.14;
      base.position[1] = Math.abs(Math.cos(phase * 9)) * 0.05;
      break;
    }
    case 'slash': {
      // Ayunan sabit horizontal: ancang-ancang ke kanan, tebas melintasi badan.
      const wind = p < 0.3 ? p / 0.3 : 1;
      const sweep = p < 0.3 ? 0 : Math.min(1, (p - 0.3) / 0.4);
      const back = p > 0.7 ? (p - 0.7) / 0.3 : 0;
      base.rightArmX = lerp(0, -1.9, wind) ;
      base.rightArmZ = lerp(0.35, 1.5, wind) - sweep * 2.6 + back * 2.6 * 0.4;
      base.rightArmX = lerp(base.rightArmX, -0.5, sweep) ;
      base.bodySpinY = -0.35 * wind + 0.55 * sweep - 0.2 * back;
      base.leftArmZ = -0.35 - 0.4 * sweep;
      base.bodyTiltX = 0.1 * sweep;
      break;
    }
    case 'hammerSwing': {
      // Palu diangkat dua tangan lalu dihantamkan ke bawah.
      const lift = p < 0.45 ? p / 0.45 : 1;
      const slam = p < 0.45 ? 0 : Math.min(1, (p - 0.45) / 0.25);
      const recover = p > 0.7 ? (p - 0.7) / 0.3 : 0;
      const up = lift * (1 - slam) * (1 - recover * 0.3);
      base.rightArmX = -2.5 * up + 0.7 * slam - 0.2 * recover;
      base.leftArmX = -2.3 * up + 0.6 * slam - 0.2 * recover;
      base.leftArmZ = -0.15;
      base.rightArmZ = 0.15;
      base.bodyTiltX = -0.18 * up + 0.38 * slam - 0.2 * recover;
      base.position[1] = -0.06 * slam + 0.02 * recover;
      break;
    }
    case 'jump': {
      const h = arc(p);
      base.position[1] = h * 0.65;
      base.leftLegX = -0.55 * h;
      base.rightLegX = 0.35 * h;
      base.leftArmZ = -0.35 - 1.1 * h;
      base.rightArmZ = 0.35 + 1.1 * h;
      base.bodyTiltX = 0.08 * h;
      break;
    }
    case 'roll':
      base.bodyTiltX = p * Math.PI * 2;
      base.position[1] = -0.18 + arc(p) * 0.1;
      base.leftLegX = -0.7;
      base.rightLegX = -0.5;
      base.leftArmX = -0.9;
      base.rightArmX = -0.9;
      break;
    case 'throw': {
      const wind = p < 0.35 ? p / 0.35 : 1;
      const release = p < 0.35 ? 0 : Math.min(1, (p - 0.35) / 0.3);
      base.rightArmX = lerp(0.6, -2.2, wind * (1 - release)) + release * 1.6;
      base.rightArmZ = 0.35 + 0.5 * wind * (1 - release);
      base.bodySpinY = -0.3 * wind + 0.45 * release;
      base.leftArmX = -0.8 * release;
      base.bodyTiltX = 0.16 * release;
      break;
    }
    case 'bowAim':
      // Tangan kiri lurus memegang busur, tangan kanan menarik tali.
      base.leftArmX = -1.5;
      base.leftArmZ = -0.08;
      base.rightArmX = -0.55;
      base.rightArmZ = 0.95;
      base.headTiltX = 0.02;
      base.headTiltZ = 0;
      base.bodySpinY = 0.35;
      break;
    case 'waterCast': {
      const shake = Math.sin(phase * 26) * 0.05;
      base.leftArmX = -1.15 + shake;
      base.rightArmX = -1.05 - shake;
      base.leftArmZ = -0.2;
      base.rightArmZ = 0.2;
      base.bodyTiltX = 0.12;
      base.position[1] = Math.sin(phase * 13) * 0.008;
      break;
    }
    case 'hurt': {
      const flinch = arc(p);
      base.bodyTiltX = -0.3 * flinch;
      base.headTiltX = -0.3 * flinch;
      base.leftArmZ = -0.35 - 0.8 * flinch;
      base.rightArmZ = 0.35 + 0.8 * flinch;
      base.position[1] = -0.03 * flinch;
      base.isHappy = false;
      break;
    }
  }
  return base;
}

export const RakaPlayerRig: React.FC<RakaPlayerRigProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  actionState = 'idle',
  actionProgress = 0,
  phase = 0,
  scale = 1,
}) => {
  const pose = useMemo(() => {
    const computed = poseFor(actionState, actionProgress, phase);
    return { ...computed, bodySpinY: computed.bodySpinY + rotationY };
  }, [actionState, actionProgress, phase, rotationY]);

  return (
    <group position={position} scale={scale}>
      <RakaCharacter pose={pose} />
    </group>
  );
};
