import React from 'react';
import { SULTAN_FAMILY } from './characterCatalog';
import { StylizedPerson } from './StylizedPerson';

const spec = SULTAN_FAMILY.find((c) => c.id === 'kevin')!;

export const Kevin: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = (props) => <StylizedPerson spec={spec} {...props} />;
