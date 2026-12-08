export type Gender = 'male' | 'female';
export type AgeGroup = 'child' | 'teen' | 'young-adult' | 'middle-aged' | 'elderly';
export type HairStyle =
  | 'cap'
  | 'spiky-goggles'
  | 'undercut'
  | 'neat-part'
  | 'peci-silver'
  | 'pigtails'
  | 'hijab'
  | 'long-wavy'
  | 'sanggul'
  | 'granny-bun';

export interface CharacterSpec {
  id: string;
  name: string;
  gender: Gender;
  ageGroup: AgeGroup;
  ageLabel: string;
  heightScale: number;
  skinHex: string;
  hairHex: string;
  hairStyle: HairStyle;
  topHex: string;
  bottomHex: string;
  shoeHex: string;
  accentHex: string;
  glasses?: 'square' | 'round';
  facialHair?: 'mustache' | 'beard';
  hasCane?: boolean;
  isDress?: boolean;
}

export const TEN_CHARACTERS: CharacterSpec[] = [
  // 5 Male Characters (Child -> Elderly)
  {
    id: 'bima',
    name: 'Bima',
    gender: 'male',
    ageGroup: 'child',
    ageLabel: 'Anak (7 th)',
    heightScale: 0.72,
    skinHex: '#FCD5B5',
    hairHex: '#271812',
    hairStyle: 'cap',
    topHex: '#FACC15',
    bottomHex: '#2563EB',
    shoeHex: '#EF4444',
    accentHex: '#EF4444',
  },
  {
    id: 'raka',
    name: 'Raka',
    gender: 'male',
    ageGroup: 'teen',
    ageLabel: 'Remaja (14 th)',
    heightScale: 0.88,
    skinHex: '#FFE2C6',
    hairHex: '#3B261D',
    hairStyle: 'spiky-goggles',
    topHex: '#C8643C',
    bottomHex: '#374151',
    shoeHex: '#C8643C',
    accentHex: '#14B8A6',
  },
  {
    id: 'dimas',
    name: 'Dimas',
    gender: 'male',
    ageGroup: 'young-adult',
    ageLabel: 'Dewasa Muda (25 th)',
    heightScale: 1.04,
    skinHex: '#F3C6A5',
    hairHex: '#1E1B18',
    hairStyle: 'undercut',
    topHex: '#1D4ED8',
    bottomHex: '#1E293B',
    shoeHex: '#FFFFFF',
    accentHex: '#92400E',
    glasses: 'square',
  },
  {
    id: 'pak-budi',
    name: 'Pak Budi',
    gender: 'male',
    ageGroup: 'middle-aged',
    ageLabel: 'Paruh Baya (45 th)',
    heightScale: 1.08,
    skinHex: '#E8B896',
    hairHex: '#27272A',
    hairStyle: 'neat-part',
    topHex: '#0F766E',
    bottomHex: '#334155',
    shoeHex: '#451A03',
    accentHex: '#F59E0B',
    facialHair: 'mustache',
  },
  {
    id: 'kakek-tono',
    name: 'Kakek Tono',
    gender: 'male',
    ageGroup: 'elderly',
    ageLabel: 'Lansia (70 th)',
    heightScale: 0.96,
    skinHex: '#EAC0A2',
    hairHex: '#E2E8F0',
    hairStyle: 'peci-silver',
    topHex: '#F5EFE6',
    bottomHex: '#475569',
    shoeHex: '#78350F',
    accentHex: '#1E293B',
    facialHair: 'beard',
    glasses: 'round',
    hasCane: true,
  },

  // 5 Female Characters (Child -> Elderly)
  {
    id: 'sari',
    name: 'Sari',
    gender: 'female',
    ageGroup: 'child',
    ageLabel: 'Anak (6 th)',
    heightScale: 0.7,
    skinHex: '#FFE2C6',
    hairHex: '#3B261D',
    hairStyle: 'pigtails',
    topHex: '#FB7185',
    bottomHex: '#EC4899',
    shoeHex: '#FFFFFF',
    accentHex: '#F43F5E',
    isDress: true,
  },
  {
    id: 'nadia',
    name: 'Nadia',
    gender: 'female',
    ageGroup: 'teen',
    ageLabel: 'Remaja (15 th)',
    heightScale: 0.86,
    skinHex: '#FCD5B5',
    hairHex: '#86EFAC',
    hairStyle: 'hijab',
    topHex: '#FEF3C7',
    bottomHex: '#0D9488',
    shoeHex: '#F8FAFC',
    accentHex: '#10B981',
    isDress: true,
  },
  {
    id: 'putri',
    name: 'Putri',
    gender: 'female',
    ageGroup: 'young-adult',
    ageLabel: 'Dewasa Muda (24 th)',
    heightScale: 1.0,
    skinHex: '#FFE2C6',
    hairHex: '#451A03',
    hairStyle: 'long-wavy',
    topHex: '#F97316',
    bottomHex: '#F8FAFC',
    shoeHex: '#EA580C',
    accentHex: '#FACC15',
  },
  {
    id: 'bu-ratna',
    name: 'Bu Ratna',
    gender: 'female',
    ageGroup: 'middle-aged',
    ageLabel: 'Paruh Baya (46 th)',
    heightScale: 1.02,
    skinHex: '#F3C6A5',
    hairHex: '#1E1B18',
    hairStyle: 'sanggul',
    topHex: '#7E22CE',
    bottomHex: '#4C1D95',
    shoeHex: '#1E293B',
    accentHex: '#FDE047',
    glasses: 'square',
    isDress: true,
  },
  {
    id: 'nenek-aminah',
    name: 'Nenek Aminah',
    gender: 'female',
    ageGroup: 'elderly',
    ageLabel: 'Lansia (68 th)',
    heightScale: 0.92,
    skinHex: '#EAC0A2',
    hairHex: '#E2E8F0',
    hairStyle: 'granny-bun',
    topHex: '#A78BFA',
    bottomHex: '#475569',
    shoeHex: '#64748B',
    accentHex: '#F5EFE6',
    glasses: 'round',
    hasCane: true,
    isDress: true,
  },
];

export const SULTAN_FAMILY: CharacterSpec[] = [
  {
    id: 'pak-hendra',
    name: 'Pak Hendra',
    gender: 'male',
    ageGroup: 'middle-aged',
    ageLabel: 'Bapak Sultan (46 th)',
    heightScale: 1.1,
    skinHex: '#F3C6A5',
    hairHex: '#1E1B18',
    hairStyle: 'neat-part',
    topHex: '#0F172A',
    bottomHex: '#0F172A',
    shoeHex: '#18181B',
    accentHex: '#FACC15',
    glasses: 'square',
    facialHair: 'mustache',
  },
  {
    id: 'bu-clara',
    name: 'Bu Clara',
    gender: 'female',
    ageGroup: 'middle-aged',
    ageLabel: 'Ibu Sultan (43 th)',
    heightScale: 1.04,
    skinHex: '#FFE2C6',
    hairHex: '#271812',
    hairStyle: 'sanggul',
    topHex: '#9F1239',
    bottomHex: '#881337',
    shoeHex: '#FACC15',
    accentHex: '#FACC15',
    isDress: true,
  },
  {
    id: 'kevin',
    name: 'Kevin',
    gender: 'male',
    ageGroup: 'teen',
    ageLabel: 'Anak Sultan (14 th)',
    heightScale: 0.88,
    skinHex: '#FFE2C6',
    hairHex: '#271812',
    hairStyle: 'undercut',
    topHex: '#18181B',
    bottomHex: '#1E293B',
    shoeHex: '#FACC15',
    accentHex: '#FACC15',
  },
];
