/* Logika murni panahan Bat Besar — dipisah supaya bisa diuji otomatis.
   PERBAIKAN BUG (laporan pemain: busur tidak bisa memanah sama sekali,
   titik lemah tetap 0/3, bidikan diam di tengah):
   1) Uji kena lama memakai jarak 3D ke posisi node yang z-nya menyimpang
      sampai ±0,52 dari bidang bidik, sementara ambang kena hanya 0,34 —
      node di tepi depan/belakang kubah MUSTAHIL kena secara matematis.
      Sekarang uji kena 2D (x,y) pada bidang kubah.
   2) Node lama selalu berputar perlahan (orbit) sehingga susunan tidak
      pernah diam; sekarang node diam per susunan, hanya berputar saat
      fase marah (sesuai dokumen).
   3) Rantai tahan-lepas hanya membaca pointer.down di arena / tombol J —
      tombol AKSI lama di layar tidak pernah mengisi keduanya. Kontrol
      sekarang: seret di arena untuk membidik, tahan untuk menarik,
      lepas untuk menembak (pointer state), J untuk keyboard. */

export const BAT_POS: [number, number, number] = [0, 1.55, -2.3]; // dimundurkan (boss terlalu dekat)
export const DOME_R = 1.15;
/** Bidang z panah & titik bidik (depan kubah). */
export const ARROW_PLANE_Z = BAT_POS[2] + 0.55;

export interface BatNodeLike {
  angle: number;
  elev: number;
  fake: boolean;
  broken: boolean;
}

/** Sudut efektif node: diam per susunan; berputar hanya saat marah. */
export function batNodeAngle(angle: number, orbit: number, enraged: boolean): number {
  return angle + (enraged ? orbit : 0);
}

/** Posisi render node pada permukaan kubah. */
export function batNodePos(
  n: BatNodeLike,
  orbit: number,
  enraged: boolean,
): [number, number, number] {
  const ang = batNodeAngle(n.angle, orbit, enraged);
  return [
    BAT_POS[0] + Math.cos(ang) * DOME_R * 0.92,
    BAT_POS[1] + n.elev * DOME_R,
    BAT_POS[2] + Math.sin(ang) * DOME_R * 0.45 + 0.55,
  ];
}

/** Pemetaan penunjuk (-1..1) ke titik bidik dunia. */
export function batAimFromPointer(nx: number, ny: number): { x: number; y: number } {
  return {
    x: Math.max(-2.6, Math.min(2.6, nx * 2.7)),
    y: Math.max(0.15, Math.min(2.9, 1.55 - ny * 1.55)),
  };
}

export function batAimStep(
  aim: { x: number; y: number },
  keys: Set<string>,
  dt: number,
): { x: number; y: number } {
  const a = { ...aim };
  if (keys.has('ArrowLeft')) a.x = Math.max(-2.6, a.x - 2.2 * dt);
  if (keys.has('ArrowRight')) a.x = Math.min(2.6, a.x + 2.2 * dt);
  if (keys.has('ArrowUp')) a.y = Math.min(2.9, a.y + 2.2 * dt);
  if (keys.has('ArrowDown')) a.y = Math.max(0.15, a.y - 2.2 * dt);
  return a;
}

/** Jari-jari kena 2D terhadap titik lemah. */
export function batHitRadius(triple: boolean): number {
  // Diperbesar dari coba Raihan (gelombang 7 tetap 0 titik lemah):
  // area kena lebih pemaaf, node terdekat yang diambil.
  return triple ? 1.0 : 0.56;
}

/** Node yang kena tembakan pada titik bidik ini (uji 2D x,y). */
export function batFindHits<T extends BatNodeLike>(
  nodes: T[],
  aim: { x: number; y: number },
  orbit: number,
  enraged: boolean,
  triple: boolean,
): T[] {
  const r = batHitRadius(triple);
  const candidates = nodes
    .filter((n) => !n.broken)
    .map((n) => {
      const [x, y] = batNodePos(n, orbit, enraged);
      return { n, d: Math.hypot(x - aim.x, y - aim.y) };
    })
    .filter((c) => c.d < r)
    .sort((a, b) => a.d - b.d);
  return (triple ? candidates.slice(0, 3) : candidates.slice(0, 1)).map((c) => c.n);
}

/** Semua node (pada susunan apa pun) dapat dicapai titik bidik:
    dipakai uji otomatis untuk membuktikan tidak ada node mustahil. */
export function batNodeReachable(n: BatNodeLike, orbit: number, enraged: boolean): boolean {
  const [x, y] = batNodePos(n, orbit, enraged);
  return x >= -2.6 && x <= 2.6 && y >= 0.15 && y <= 2.9;
}
