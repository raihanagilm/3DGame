// Telemetri debug mini game boss: tiap scene SELALU menerbitkan baris nilai
// live (waktu tempuh gelembung, durasi kepala, simpul pecah, rumpun
// terbakar, dst.) ke cache kecil ini selama sesi berjalan, entah Debug
// sedang nyala atau mati. Overlay di GameShell hanya MEMBACA cache saat
// Debug dinyalakan lewat dialog jeda, jadi menyalakan Debug kapan pun —
// termasuk saat jeda di 0:00 detik — langsung menampilkan nilai live sesi
// ini, bukan "(menunggu data scene…)". Store terpisah dari HUD agar nilai
// per-frame tidak memicu render ulang shell.

import type { GameId } from './engine';

export interface DebugSnapshot {
  game: GameId;
  /** Durasi sesi presisi (detik jam permainan). */
  sessionT: number;
  lines: string[];
  /** Stempel waktu dinding penerbitan terakhir (ms epoch). */
  at: number;
}

let enabled = false;
const snapshots = new Map<GameId, DebugSnapshot>();
// Jam sesi permainan yang sedang berjalan (dari publishDebug terakhir):
// stempel utama overlay/log hit, karena jam dinding bisa membeku di
// harness probe sehingga tidak bisa dipakai sebagai bukti live.
let currentSession: { game: GameId; sessionT: number } | null = null;

export function setDebugEnabled(value: boolean) {
  enabled = value;
  if (typeof window !== 'undefined') {
    (window as unknown as { __kebunRakaDebugOn?: boolean }).__kebunRakaDebugOn = value;
  }
}

export const isDebugEnabled = () => enabled;

/** Terbitkan + cache baris telemetri scene; selalu jalan selama sesi. */
export function publishDebug(game: GameId, sessionT: number, lines: string[]) {
  currentSession = { game, sessionT };
  const snap: DebugSnapshot = { game, sessionT, lines, at: Date.now() };
  snapshots.set(game, snap);
  if (typeof window !== 'undefined') {
    (window as unknown as { __kebunRakaDebug?: DebugSnapshot }).__kebunRakaDebug = snap;
  }
}

export function getDebug(game: GameId): DebugSnapshot | null {
  return snapshots.get(game) ?? null;
}

/** Durasi sesi (detik jam permainan) sesi yang sedang berjalan, bila ada. */
export const getCurrentSessionT = (): number | null => currentSession?.sessionT ?? null;

/**
 * Awal sesi mini game baru: buang snapshot sesi sebelumnya agar overlay
 * tidak pernah menampilkan nilai basi terbawa dari sesi/game lain.
 * Scene mengisi cache lagi pada frame pertamanya (pushHud jalan tiap
 * frame, termasuk saat jeda di 0:00 detik).
 */
export function resetDebugSession(game: GameId) {
  snapshots.delete(game);
  if (currentSession?.game === game) currentSession = null;
  if (typeof window !== 'undefined') {
    (window as unknown as { __kebunRakaDebug?: DebugSnapshot }).__kebunRakaDebug = undefined;
  }
}

/** Angka detik ringkas untuk baris telemetri, mis. 3.75. */
export const fmtDtk = (v: number) => `${v.toFixed(2)} dtk`;
