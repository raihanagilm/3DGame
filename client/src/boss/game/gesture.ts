/* Klasifikasi gestur sentuh/klik arena — fungsi murni, diuji otomatis.
   Dipakai pengikat input jendela (hooks.ts) untuk semua mini game:
   usap -> kejadian arah (jalur/lompat/guling Cyclops), ketuk -> 'Tap'. */
export type GestureEvent = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Tap';

export const SWIPE_MIN_PX = 30;
export const TAP_MAX_MS = 350;

export function classifyGesture(dx: number, dy: number, dtMs: number): GestureEvent | null {
  if (Math.abs(dx) >= SWIPE_MIN_PX || Math.abs(dy) >= SWIPE_MIN_PX) {
    if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'ArrowRight' : 'ArrowLeft';
    return dy > 0 ? 'ArrowDown' : 'ArrowUp';
  }
  if (dtMs < TAP_MAX_MS) return 'Tap';
  return null;
}
