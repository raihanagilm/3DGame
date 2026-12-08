// Meta mini game boss untuk MODE BEBAS (dari menu Mini Games).
// Mini game 3D BARU sesuai dokumen KONSEP_MINIGAME_DAN_ASET.md, pemetaan
// mengikuti pertukaran Cyclops/Bat yang disengaja Raihan:
// Cyclops = Lari Gua 3-Jalur, Bat = Panahan Pemecah Perisai.
// Mode bebas murni kejar skor bergelombang (kombo x1-x5), tidak menyentuh
// dunia simulasi sama sekali.

import type { RegionId } from "./saveTypes";

export interface MiniGameMeta {
  region: RegionId;
  title: string;
  boss: string;
  desc: string;
  /** Ambang skor untuk bintang 1, 2, 3 — sama dengan di server (api/_lib.ts). */
  starThresholds: [number, number, number];
}

export const MINIGAMES: MiniGameMeta[] = [
  {
    region: "rawa",
    title: "Tebas Gelembung & Pantul Inti Gel",
    boss: "Slime · Rawa Lendir",
    desc: "Tebas gelembung lendir dan pantulkan Bola Gel ke Slime Besar. Gelombang tanpa batas, kombo menaikkan pengali skor sampai x5. Senjata: Sabit.",
    starThresholds: [1200, 3000, 6000],
  },
  {
    region: "tebing",
    title: "Gebuk Kepala Golem (Whack-a-Golem)",
    boss: "Golem · Tebing Batu Karang",
    desc: "Gebuk kepala Golem yang muncul dari 6 lubang sebelum ia melempar batu. Hati-hati Bom Magma dan helm obsidian. Senjata: Palu Kakek.",
    starThresholds: [1500, 3500, 7000],
  },
  {
    region: "gua-mata",
    title: "Lari Gua 3-Jalur & Lempar Senjata",
    boss: "Cyclops · Gua Mata Satu",
    desc: "Lari di 3 jalur gua, lompat dan berguling menghindari rintangan, pungut senjata lempar dan kenai mata Cyclops untuk Critical Hit.",
    starThresholds: [1500, 3500, 7000],
  },
  {
    region: "gua-sayap",
    title: "Panahan Pemecah Perisai Titik Lemah",
    boss: "Bat · Gua Seribu Sayap",
    desc: "Hancurkan titik lemah kubah perisai ultrasonik Bat Besar, lalu hujani panah saat ia terpapar. Senjata: Busur & Anak Panah Kebun.",
    starThresholds: [1200, 3000, 6000],
  },
  {
    region: "kawah",
    title: "Pertahanan Hutan & Duel Jurus Air",
    boss: "Fire · Kawah Tanah Merah",
    desc: "Jaga 5 rumpun bambu dari bola api Fire Besar dan siram balik dengan Gembor Pusaka. Kalah bila hati habis atau kelima pohon hangus.",
    starThresholds: [1500, 3500, 7500],
  },
];

export function starsForScore(meta: MiniGameMeta, score: number): number {
  const [s1, s2, s3] = meta.starThresholds;
  return score >= s3 ? 3 : score >= s2 ? 2 : score >= s1 ? 1 : 0;
}

export function starString(stars: number): string {
  return "★".repeat(stars) + "☆".repeat(3 - stars);
}
