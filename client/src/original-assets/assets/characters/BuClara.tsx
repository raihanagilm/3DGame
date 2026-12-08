import React from 'react';
import { SULTAN_FAMILY } from './characterCatalog';
import { StylizedPerson } from './StylizedPerson';

const spec = SULTAN_FAMILY.find((c) => c.id === 'bu-clara')!;

export const BuClara: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = (props) => <StylizedPerson spec={spec} {...props} />;
