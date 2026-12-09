export type SlotId = "1" | "2" | "3" | "autosave";
export type CropId =
  | "kangkung" | "bayam" | "sawi" | "cabai" | "tomat" | "terong"
  | "wortel" | "jagung" | "kacang-panjang" | "timun" | "labu";
export type ItemId =
  | "bibit-kangkung" | "kangkung" | "bunga" | "pupuk" | "obat"
  | "bibit-bayam" | "bayam" | "bibit-sawi" | "sawi"
  | "bibit-cabai" | "cabai" | "bibit-tomat" | "tomat"
  | "bibit-terong" | "terong" | "bibit-wortel" | "wortel"
  | "bibit-jagung" | "jagung" | "bibit-kacang-panjang" | "kacang-panjang"
  | "bibit-timun" | "timun" | "bibit-labu" | "labu"
  | "bibit-bunga" | "pakan-ikan" | "mie-instan" | "kopi" | "gula"
  | "nasi-rames" | "es-teh" | "gorengan" | "bakso" | "roti" | "susu"
  | "permen" | "baterai" | "vitamin" | "perban" | "pulsa" | "paket-data"
  | "kartu-perdana" | "pakan-ternak" | "telur-ayam" | "telur-bebek"
  | "susu-kambing" | "susu-sapi" | "gel-bunga" | "gel-slime"
  | "batu-inti" | "kristal-mata" | "guano" | "bara-abadi"
  | "sabit" | "palu" | "makanan-rumahan" | "makanan-mewah"
  | "pupuk-bunga" | "bingkai-foto" | "layangan-koleksi" | "stiker-bunga"
  | "ikan" | "ikan-langka" | "telur-emas" | "susu-premium";
export type NpcId =
  | "kakek" | "nadia" | "nenek" | "kevin"
  | "bima" | "sari"
  | "rina" | "fajar" | "maya" | "ardi" | "dewi"
  | "herman" | "jaya" | "yuni" | "slamet" | "riko"
  | "budi" | "ratna" | "dimas" | "putri" | "hendra" | "clara";

export interface InventoryItem {
  id: ItemId;
  qty: number;
}

export type Friendship = Record<string, number>;

export type AnimalKind = "ayam" | "bebek" | "kambing" | "sapi";
export type AnimalVariant = "anak" | "jantan" | "betina";

export interface AnimalState {
  id: string;
  kind: AnimalKind;
  variant: AnimalVariant;
  name: string;
  hearts: number;
  lastPettedDay: number;
  lastFedDay: number;
  productReady: boolean;
  nextProductDay: number;
  x: number;
  z: number;
}

export type SkillId = "bertani" | "bertarung" | "berternak" | "memancing" | "komunikasi";
export interface SkillState { level: number; xp: number }
export interface SkillSummary extends SkillState {
  id: SkillId;
  name: string;
  xpNext: number;
  effects: string[];
}

export type RegionId = "rawa" | "tebing" | "gua-mata" | "gua-sayap" | "kawah";
export interface RegionState {
  status: "terganggu" | "berjalan" | "pulih";
  progress: number;
  points: boolean[];
  resourceDay: number;
  miniHits: number;
  miniGone: boolean;
  gateOpen?: boolean;
  minionsDefeatedDay?: number;
  minionsDefeated?: number;
  rewardPending?: boolean;
  offered?: boolean;
  category?: "main";
}

export interface QuestSummary {
  npc: string;
  category: "main" | "side" | "daily";
  name: string;
  title: string;
  status: "available" | "offered" | "active" | "done";
  stage: number;
  totalStages: number;
  objective: string;
  progress: string;
  reward: string;
  chapter?: string;
  stages?: { title: string; chapter: string; status: "done" | "active" | "locked" }[];
  locked?: boolean;
  lockReason?: string;
  tracked?: boolean;
  kindLabel?: string;
  giverMap?: string;
  distanceM?: number;
  description?: string;
  rewardCards?: { label: string; amount: string }[];
}

export interface QuestState {
  category?: "main" | "side";
  stage: number;
  status: "available" | "offered" | "active" | "done";
  progress: number;
  flags: Record<string, boolean | number>;
  acceptedDay: number;
}

export interface GameState {
  version: 1;
  day: number;
  season: "Awal Kemarau" | "Puncak Kemarau" | "Awal Hujan" | "Puncak Hujan";
  minutes: number;
  stamina: number;
  money: number;
  harvestedTotal: number;
  salesTotal?: number;
  tool: "cangkul" | "bibit" | "gembor" | "tangan";
  player: { x: number; z: number; angle: number };
  plots: { status: "kosong" | "tercangkul" | "tertanam"; stage: number; watered: boolean; crop?: CropId; growth?: number; need?: number }[];
  selectedSeed?: CropId;
  inventory: InventoryItem[];
  friendship: Friendship;
  talkedToday: Record<string, boolean>;
  firstHarvestDone: boolean;
  compostAvailable: boolean;
  flowerPicked: boolean[];
  nadia?: { x: number; z: number };
  quests?: Record<string, QuestState>;
  dialogSeen?: Record<string, boolean>;
  hairColor?: number;
  animals?: AnimalState[];
  regions?: Partial<Record<RegionId, RegionState>>;
  weapon?: "sabit" | "palu" | null;
  skills?: Partial<Record<SkillId, SkillState>>;
  minigameRecords?: Record<string, number>;
  encyclopedia?: { unlocked: Record<string, boolean | number>; milestones: Record<string, boolean> };
  map?: string;
  area: string;
}

export type GameEvent =
  | { type: "state"; inventory: InventoryItem[]; friendship: Friendship; quests: QuestSummary[]; money: number; skills: SkillSummary[]; minigameRecords: Record<string, number>; encyclopedia: Record<string, boolean | number>; recovered?: number }
  | { type: "autosave"; state: GameState }
  | { type: "key"; key: "bag" | "quests" | "escape" }
  | { type: "shop"; npc: string; tab: "buy" | "sell" }
  | { type: "area"; name: string; blurb?: string }
  | { type: "minigame"; region: RegionId; fightLevel?: number };

export interface ShopResult {
  ok: boolean;
  message: string;
}

export interface GameHandle {
  snapshot: () => GameState;
  restore: (state: GameState) => void;
  newGame: () => void;
  toast: (msg: string, ms?: number) => void;
  grabFocus: () => void;
  setPaused: (paused: boolean) => void;
  useFertilizer: () => boolean;
  useMedicine: () => boolean;
  useItem: (id: ItemId) => boolean;
  buyItem: (npc: string, id: ItemId, eatNow: boolean) => ShopResult;
  sellItem: (npc: string, id: ItemId, all: boolean) => ShopResult;
  buyService: (npc: string, serviceId: string) => ShopResult;
  buyAnimal: (kind: AnimalKind, variant: AnimalVariant) => ShopResult;
  completeBossGame: (region: RegionId, won: boolean) => void;
  releaseQuest: (npc: string) => void;
  acceptQuestFromPanel: (npc: string) => void;
  setMinigameRecord: (region: string, score: number) => void;
  setTrackedQuest: (npc: string) => void;
  selectSeed: (crop: CropId) => void;
  destroy: () => void;
}
