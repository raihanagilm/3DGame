import React from 'react';
import { TEN_CHARACTERS } from './characterCatalog';
import { StylizedPerson } from './StylizedPerson';

const spec = TEN_CHARACTERS.find((c) => c.id === 'bu-ratna')!;

export const BuRatna: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = (props) => <StylizedPerson spec={spec} {...props} />;
