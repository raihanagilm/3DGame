import React from 'react';
import { SlimeMonster as BaseSlime } from './SlimeMonster';
import { GolemMonster as BaseGolem } from './GolemMonster';
import { CyclopsMonster as BaseCyclops } from './CyclopsMonster';
import { BatMonster as BaseBat } from './BatMonster';
import { FireMonster as BaseFire } from './FireMonster';
import type { MonsterProps } from './SlimeMonster';

export type { MonsterProps };
export const SlimeMonsterBase: React.FC<MonsterProps> = BaseSlime;
export const GolemMonsterBase: React.FC<MonsterProps> = BaseGolem;
export const CyclopsMonsterBase: React.FC<MonsterProps> = BaseCyclops;
export const BatMonsterBase: React.FC<MonsterProps> = BaseBat;
export const FireMonsterBase: React.FC<MonsterProps & { flame01?: number; eye01?: number; armRaise01?: number }> = BaseFire;
