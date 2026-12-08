import React from 'react';
import { TEN_CHARACTERS } from './characterCatalog';
import { StylizedPerson } from './StylizedPerson';

const spec = TEN_CHARACTERS.find((c) => c.id === 'nadia')!;

export const Nadia: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}> = (props) => <StylizedPerson spec={spec} {...props} />;
