import React from 'react';
import type { KiboPose } from '../../animation/choreography';
import { RakaCharacter } from '../../components/RakaCharacter';

export const Raka: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = ({ position = [0, 0, 0], rotationY = 0, wavePhase = 0 }) => {
  const wave = Math.sin(wavePhase * 4) * 0.14;
  const pose: KiboPose = {
    position: [0, 0, 0],
    scale: [0.88, 0.88, 0.88],
    bodySpinY: rotationY,
    bodyTiltX: 0,
    headTiltX: -0.04,
    headTiltZ: Math.sin(wavePhase * 2) * 0.05,
    leftArmZ: -0.35,
    rightArmZ: 2.35 + wave,
    leftArmX: 0,
    rightArmX: -0.15,
    leftLegX: 0,
    rightLegX: 0,
    thrusterIntensity: 0,
    celebrationProgress: 0.4,
    isHappy: true,
  };

  return (
    <group position={position}>
      <RakaCharacter pose={pose} />
    </group>
  );
};
