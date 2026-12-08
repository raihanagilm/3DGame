// Meta mini game boss untuk MODE BEBAS (dari menu Mini Games).
// Berbeda dari versi misi: mode bebas murni kejar skor (score attack),
// tidak menyentuh dunia simulasi sama sekali.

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
    title: "Pecah Gelembung Lendir",
    boss: "Slime · Rawa Lendir",
    desc: "Pecahkan gelembung sebanyak-banyaknya dalam 60 detik sebelum layar tertutup lendir. Tiap gelembung 10 poin.",
    starThresholds: [200, 350, 500],
  },
  {
    region: "tebing",
    title: "Pukul Titik Retak",
    boss: "Golem · Tebing Batu Karang",
    desc: "Pukul saat lingkaran tepat menyusut ke titik retak. Pukulan tepat 100 poin, meleset -25 poin. Waktu 60 detik.",
    starThresholds: [500, 900, 1300],
  },
  {
    region: "gua-mata",
    title: "Panahan Sasaran",
    boss: "Cyclops · Gua Mata Satu",
    desc: "Bidik sasaran yang bergerak dengan 15 anak panah. Makin dekat ke tengah, makin besar poinnya.",
    starThresholds: [45, 75, 105],
  },
  {
    region: "gua-sayap",
    title: "Lari Gua Seribu Sayap",
    boss: "Bat · Gua Seribu Sayap",
    desc: "Lari sejauh-jauhnya di 3 jalur: lompat melewati batu, tunduk di bawah ranting, kumpulkan bintang. 3 nyawa.",
    starThresholds: [400, 800, 1200],
  },
  {
    region: "kawah",
    title: "Siram Bara",
    boss: "Fire · Kawah Tanah Merah",
    desc: "Padamkan lidah api sebanyak-banyaknya dalam 60 detik sebelum meter panas penuh. Tiap api padam 100 poin.",
    starThresholds: [600, 1000, 1400],
  },
];

export function starsForScore(meta: MiniGameMeta, score: number): number {
  const [s1, s2, s3] = meta.starThresholds;
  return score >= s3 ? 3 : score >= s2 ? 2 : score >= s1 ? 1 : 0;
}

export function starString(stars: number): string {
  return "★".repeat(stars) + "☆".repeat(3 - stars);
}
