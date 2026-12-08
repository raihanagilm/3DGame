// Modul data lokal Kebun Raka mengikuti skema KONSEP_MINIGAME_DAN_ASET.md
// Bagian 4: wilayah_monster, senjata_raka, catatan_minigame — disimpan di
// localStorage (proyek standalone) dengan cadangan memori untuk uji/node.
import type { GameId, PlayMode, SessionResult } from './engine';
import { GAMES, makePk } from './engine';

export type StatusWilayah = 'terganggu' | 'gerbang_terbuka' | 'pulih';

export interface WilayahMonster {
  id_wilayah: string;
  id_game: GameId;
  nama_wilayah: string;
  urutan_musim: number;
  status_wilayah: StatusWilayah;
  waktu_panen_berikutnya: string | null;
}

export type JenisSenjata = 'sabit' | 'palu' | 'busur' | 'gembor_pusaka';

export interface SenjataRaka {
  id_senjata: string;
  jenis_senjata: JenisSenjata;
  sudah_dimiliki: boolean;
  sumber_perolehan: string;
}

export interface CatatanMinigame {
  id_catatan: string;
  id_wilayah: string;
  /** Penanda mode: 'cerita' (pertarungan boss dokumen) atau 'bebas' (kejar skor). */
  mode: PlayMode;
  hasil_akhir: 'menang' | 'pingsan';
  sisa_hati_raka: number;
  durasi_detik: number;
  tanggal_main: string;
  skor_akhir: number;
  gelombang_tercapai: number;
  bintang: number;
}

export interface GameSaveData {
  wilayah_monster: WilayahMonster[];
  senjata_raka: SenjataRaka[];
  catatan_minigame: CatatanMinigame[];
}

const STORAGE_KEY = 'kebun-raka-game-save-v1';

interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

let memoryFallback: string | null = null;
const memoryStorage: StorageLike = {
  getItem: () => memoryFallback,
  setItem: (_k, v) => {
    memoryFallback = v;
  },
};

export function defaultStorage(): StorageLike {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* abaikan */
  }
  return memoryStorage;
}

function seedData(): GameSaveData {
  return {
    wilayah_monster: GAMES.map((g) => ({
      id_wilayah: makePk('wlyh'),
      id_game: g.id,
      nama_wilayah: g.wilayah,
      urutan_musim: g.urutan,
      status_wilayah: 'terganggu' as StatusWilayah,
      waktu_panen_berikutnya: null,
    })),
    senjata_raka: [
      { id_senjata: makePk('snjt'), jenis_senjata: 'sabit', sudah_dimiliki: true, sumber_perolehan: 'Beli di Toko Kelontong (Rp15.000)' },
      { id_senjata: makePk('snjt'), jenis_senjata: 'palu', sudah_dimiliki: true, sumber_perolehan: 'Palu Kakek — hadiah Kakek Tono' },
      { id_senjata: makePk('snjt'), jenis_senjata: 'busur', sudah_dimiliki: true, sumber_perolehan: 'Busur Kebun — dibuat dari bambu kebun' },
      { id_senjata: makePk('snjt'), jenis_senjata: 'gembor_pusaka', sudah_dimiliki: true, sumber_perolehan: 'Gembor Pusaka — warisan Kakek Tono' },
    ],
    catatan_minigame: [],
  };
}

export class GameStore {
  private storage: StorageLike;
  data: GameSaveData;

  constructor(storage: StorageLike = defaultStorage()) {
    this.storage = storage;
    this.data = this.load();
  }

  private load(): GameSaveData {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GameSaveData;
        if (parsed && Array.isArray(parsed.wilayah_monster) && Array.isArray(parsed.catatan_minigame)) return parsed;
      }
    } catch {
      /* data rusak -> mulai baru */
    }
    const fresh = seedData();
    this.persist(fresh);
    return fresh;
  }

  private persist(data: GameSaveData = this.data): void {
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      /* penyimpanan penuh/tidak tersedia: abaikan */
    }
  }

  wilayah(gameId: GameId): WilayahMonster {
    return this.data.wilayah_monster.find((w) => w.id_game === gameId)!;
  }

  statusWilayah(gameId: GameId): StatusWilayah {
    return this.wilayah(gameId).status_wilayah;
  }

  /** Jumlah wilayah pulih = tahap kesehatan Pohon Rambutan (0..5). */
  recoveredCount(): number {
    return this.data.wilayah_monster.filter((w) => w.status_wilayah === 'pulih').length;
  }

  /** Rekor skor tertinggi mode bebas per permainan (0 bila belum pernah). */
  bestFreeScore(gameId: GameId): number {
    const wid = this.wilayah(gameId).id_wilayah;
    let best = 0;
    for (const c of this.data.catatan_minigame) {
      if (c.id_wilayah === wid && c.mode === 'bebas') best = Math.max(best, c.skor_akhir);
    }
    return best;
  }

  /**
   * Catat satu sesi selesai. Mode cerita menang -> wilayah pulih + jadwal
   * panen berikutnya. Mode bebas TIDAK mengubah wilayah/senjata/pohon.
   */
  recordSession(result: SessionResult, now: Date = new Date()): CatatanMinigame {
    const w = this.wilayah(result.gameId);
    const isNewRecord =
      result.mode === 'bebas' && result.skorAkhir > this.bestFreeScore(result.gameId) && result.skorAkhir > 0;
    const catatan: CatatanMinigame = {
      id_catatan: makePk('ctmg', now),
      id_wilayah: w.id_wilayah,
      mode: result.mode,
      hasil_akhir: result.hasil,
      sisa_hati_raka: result.sisaHati,
      durasi_detik: Math.round(result.durasiDetik),
      tanggal_main: now.toISOString(),
      skor_akhir: result.skorAkhir,
      gelombang_tercapai: result.gelombang,
      bintang: result.bintang,
    };
    this.data.catatan_minigame.push(catatan);
    if (result.mode === 'cerita' && result.hasil === 'menang') {
      w.status_wilayah = 'pulih';
      const next = new Date(now.getTime() + 24 * 3600 * 1000);
      w.waktu_panen_berikutnya = next.toISOString();
    }
    result.rekorBaru = isNewRecord;
    this.persist();
    return catatan;
  }
}

/** Singleton untuk aplikasi. */
export const gameStore = new GameStore();
