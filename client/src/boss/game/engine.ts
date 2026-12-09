// Mesin logika inti mini-game boss Kebun Raka (murni, tanpa React/Three).
// Angka mengikuti KONSEP_MINIGAME_DAN_ASET.md Bagian 1 & 2 persis.

export type GameId = 'slime' | 'golem' | 'cyclops' | 'bat' | 'fire';
export type PlayMode = 'cerita' | 'bebas';
export type BossVisualState = 'idle' | 'attack' | 'hit' | 'stunned' | 'enraged' | 'friendly';

export interface GameConfig {
  id: GameId;
  wilayah: string;
  boss: string;
  judul: string;
  senjata: string;
  deskripsiCerita: string;
  deskripsiBebas: string;
  bossMaxHp: number;
  urutan: number;
  /** Ambang bintang mode bebas: [bintang1, bintang2, bintang3] skor. */
  starThresholds: [number, number, number];
}

export const GAMES: GameConfig[] = [
  {
    id: 'slime',
    wilayah: 'Rawa Lendir',
    boss: 'Slime Besar',
    judul: 'Tebas Gelembung & Pantul Inti Gel',
    senjata: 'Sekop',
    deskripsiCerita: 'Ayunkan sekop menyendok gelembung lendir dan pantulkan Bola Gel Padat ke wajah Slime Besar. 600 HP.',
    deskripsiBebas: 'Tanpa batas waktu. Gelombang gelembung tanpa henti sampai 5 Hati habis; kejar skor tertinggi.',
    bossMaxHp: 600,
    urutan: 1,
    starThresholds: [1200, 3000, 6000],
  },
  {
    id: 'golem',
    wilayah: 'Tebing Batu Karang',
    boss: 'Golem Besar',
    judul: 'Gebuk Kepala Golem (Whack-a-Golem)',
    senjata: 'Palu Kakek',
    deskripsiCerita: 'Gebuk kepala Golem dari 6 lubang batu, hindari Bom Magma, pecahkan Helm Obsidian. 850 HP.',
    deskripsiBebas: 'Tanpa batas waktu. Gebuk Golem dari 6 lubang sampai 5 Hati habis; Power-Up tersimpan.',
    bossMaxHp: 850,
    urutan: 2,
    starThresholds: [1500, 3500, 7000],
  },
  {
    id: 'bat',
    wilayah: 'Gua Seribu Sayap',
    boss: 'Bat Besar',
    judul: 'Lari Gua 3 Jalur & Lempar Senjata',
    senjata: 'Senjata Lempar Lintasan',
    deskripsiCerita: 'Lari 3 jalur menuju Bat Besar yang diam raksasa di ujung gua; lempar senjata ke arahnya. 750 HP.',
    deskripsiBebas: 'Tanpa batas waktu dan tanpa garis akhir: lari sampai 5 Hati habis; kumpulkan skor!',
    bossMaxHp: 750,
    urutan: 3,
    starThresholds: [1200, 3000, 6000],
  },
  {
    id: 'cyclops',
    wilayah: 'Gua Mata Satu',
    boss: 'Cyclops Besar',
    judul: 'Panahan Pemecah Perisai Cyclops',
    senjata: 'Busur & Anak Panah Kebun',
    deskripsiCerita: 'Pecahkan simpul bercahaya di perisai Cyclops Besar, lalu panah matanya saat terbuka. 1.000 HP.',
    deskripsiBebas: 'Tanpa batas waktu. Siklus simpul mata tanpa akhir sampai 5 Hati habis; kejar skor tertinggi.',
    bossMaxHp: 1000,
    urutan: 4,
    starThresholds: [1500, 3500, 7000],
  },
  {
    id: 'fire',
    wilayah: 'Kawah Tanah Merah',
    boss: 'Fire Besar',
    judul: 'Pertahanan Hutan & Duel Jurus Air',
    senjata: 'Gembor Pusaka (Jurus Air)',
    deskripsiCerita: 'Cegat bola api di udara, jaga 5 pohon bambu, dan siram Fire Besar. 1.200 HP.',
    deskripsiBebas: 'Tanpa batas waktu. Hujan bola api bergelombang sampai hati habis atau semua pohon hangus.',
    bossMaxHp: 1200,
    urutan: 5,
    starThresholds: [1500, 3500, 7500],
  },
];

export const gameConfig = (id: GameId): GameConfig => GAMES.find((g) => g.id === id)!;

// ---------- Aturan seragam Bagian 1 ----------
export const MAX_HEARTS = 5;
export const INVULN_SECONDS = 1.2;

export interface BattleCore {
  hearts: number;
  /** Waktu (detik, jam permainan) sampai kapan Raka kebal. */
  invulnUntil: number;
  power: number; // 0..100
  /** Sisa detik hadiah Kecepatan Bola Hadiah. */
  speedT: number;
  /** Sisa detik hadiah Double Poin Bola Hadiah. */
  doubleT: number;
}

export const createCore = (): BattleCore => ({ hearts: MAX_HEARTS, invulnUntil: -1, power: 0, speedT: 0, doubleT: 0 });

/** Kena serangan: -1 Hati bila tidak sedang kebal. Mengembalikan true bila hati berkurang. */
export function hitRaka(core: BattleCore, now: number): boolean {
  if (now < core.invulnUntil || core.hearts <= 0) return false;
  core.hearts -= 1;
  core.invulnUntil = now + INVULN_SECONDS;
  return true;
}

export const isInvulnerable = (core: BattleCore, now: number): boolean => now < core.invulnUntil;

// Pengisian Power-Up diperlambat ~3,3x atas masukan pemain (jurus siap
// pada detik ke-5 terlalu cepat): jurus baru siap sesudah +-30-45 detik
// permainan aktif / belasan pukulan berhasil berkelanjutan.
export const POWER_GAIN_SCALE = 0.3;
export function addPower(core: BattleCore, amount: number): void {
  // Ramah pemain: Power-Up adalah simpanan. Ia tidak menyusut karena waktu,
  // menunggu, meleset, atau terkena bahaya; hanya jurus yang memakainya.
  core.power = Math.max(0, Math.min(100, core.power + Math.max(0, amount) * POWER_GAIN_SCALE));
}

export const specialReady = (core: BattleCore): boolean => core.power >= 100;

export function consumeSpecial(core: BattleCore): boolean {
  if (core.power < 100) return false;
  core.power = 0;
  return true;
}

// ---------- Boss (mode cerita) ----------
export interface BossState {
  hp: number;
  maxHp: number;
}

export const createBoss = (maxHp: number): BossState => ({ hp: maxHp, maxHp });

export function damageBoss(boss: BossState, amount: number): number {
  const dealt = Math.max(0, Math.min(boss.hp, amount));
  boss.hp -= dealt;
  return dealt;
}

/** Fase Marah: aktif otomatis saat HP <= 50% dan boss masih hidup. */
export const isEnraged = (boss: BossState): boolean => boss.hp > 0 && boss.hp <= boss.maxHp / 2;
export const isDefeated = (boss: BossState): boolean => boss.hp <= 0;

/** Keadaan visual boss yang diteruskan ke prop combatState aset Tahap 1. */
export function bossVisualState(boss: BossState, opts: { hitFlash?: boolean; stunned?: boolean; attacking?: boolean }): BossVisualState {
  if (isDefeated(boss)) return 'friendly';
  if (opts.stunned) return 'stunned';
  if (opts.hitFlash) return 'hit';
  if (isEnraged(boss)) return 'enraged';
  if (opts.attacking) return 'attack';
  return 'idle';
}

export const enrageIntensity = (boss: BossState): number => (isEnraged(boss) ? 1 - boss.hp / (boss.maxHp / 2) : 0);

// ---------- Skor & kombo (mode bebas) ----------
export interface ScoreState {
  score: number;
  streak: number;
  /** Diatur tiap langkah dari BattleCore.doubleT (Bola Hadiah). */
  doubleActive: boolean;
}

export const createScore = (): ScoreState => ({ score: 0, streak: 0, doubleActive: false });

/** Pengali kombo x1..x5: naik tiap 4 keberhasilan beruntun. */
export const comboMultiplier = (streak: number): number => Math.min(5, 1 + Math.floor(Math.max(0, streak) / 4));

/** Catat keberhasilan: skor bertambah sebesar base x pengali saat ini, streak naik. */
export function scoreSuccess(s: ScoreState, base: number): number {
  const gained = base * comboMultiplier(s.streak) * (s.doubleActive ? 2 : 1);
  s.score += gained;
  s.streak += 1;
  return gained;
}

/** Raka terkena serangan / aksi gagal fatal: kombo reset. */
export function scoreResetStreak(s: ScoreState): void {
  s.streak = 0;
}

export function starsForScore(score: number, thresholds: [number, number, number]): number {
  if (score >= thresholds[2]) return 3;
  if (score >= thresholds[1]) return 2;
  if (score >= thresholds[0]) return 1;
  return 0;
}

// ---------- Gelombang (mode bebas) ----------
export interface WaveScale {
  /** Pengali kecepatan serangan/proyektil. */
  speed: number;
  /** Pengali interval spawn (makin kecil makin padat). */
  spawnFactor: number;
  /** Pengali jumlah target per gelombang. */
  density: number;
}

export function waveScale(wave: number): WaveScale {
  const w = Math.max(1, wave);
  return {
    speed: 1 + (w - 1) * 0.13,
    spawnFactor: Math.max(0.45, 1 - (w - 1) * 0.07),
    density: 1 + (w - 1) * 0.18,
  };
}

/** Gimmick fase marah versi gelombang: induk/berduri Slime, helm Golem, laser Cyclops, dsb. */
export const waveUsesEnrageGimmicks = (wave: number): boolean => wave >= 3;

// ---------- Format PK dokumen Bagian 4 ----------
export function makePk(prefix: string, date: Date = new Date(), rand: () => number = Math.random): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const suffix = String(Math.floor(rand() * 10000)).padStart(4, '0');
  return `${prefix}${y}${m}${d}${suffix}`;
}

// ---------- Hasil sesi ----------
export interface SessionResult {
  gameId: GameId;
  mode: PlayMode;
  hasil: 'menang' | 'pingsan';
  sisaHati: number;
  durasiDetik: number;
  skorAkhir: number;
  gelombang: number;
  bintang: number;
  rekorBaru: boolean;
}
