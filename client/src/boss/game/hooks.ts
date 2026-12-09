import { useEffect, useRef } from 'react';

// Keadaan input bersama untuk semua mini-game: keyboard (Set kode tombol),
// penunjuk (posisi ternormalisasi -1..1 + tombol ditekan), dan antrean
// kejadian diskret yang dikonsumsi game. Kontrol sentuh langsung di arena:
// ketuk (Tap), ketuk dua kali (DoubleTap, jurus spesial), dan usap
// (SwipeLeft/Right/Up/Down) dihasilkan dari gerakan penunjuk di canvas.
export interface InputState {
  keys: Set<string>;
  pointer: { nx: number; ny: number; down: boolean };
  queue: string[];
}

export const createInput = (): InputState => ({
  keys: new Set<string>(),
  pointer: { nx: 0, ny: 0, down: false },
  queue: [],
});

const SWIPE_PX = 24;
const TAP_MAX_MS = 350;
const TAP_MAX_PX = 18;

export function useInputBinding(input: React.MutableRefObject<InputState>) {
  const gesture = useRef({
    anchorX: 0,
    anchorY: 0,
    startX: 0,
    startY: 0,
    startT: 0,
    swiped: false,
    lastTapT: -1000,
  });

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      input.current.keys.add(e.code);
      input.current.queue.push(e.code);
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      input.current.keys.delete(e.code);
    };
    const blur = () => input.current.keys.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [input]);

  const setPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    input.current.pointer.nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    input.current.pointer.ny = ((e.clientY - r.top) / r.height) * 2 - 1;
  };

  const pointerHandlers = {
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      setPointer(e);
      if (!input.current.pointer.down) return;
      const g = gesture.current;
      // SATU gestur = TEPAT SATU perintah usap (keputusan pemain
      // 2026-12-09): sesudah usapan pertama terpicu, gerakan lanjutan
      // jari yang sama diabaikan — tidak ada langkah ganda/duplikat.
      // Dua langkah = dua usapan terpisah (jari diangkat dulu).
      if (g.swiped) return;
      const dx = e.clientX - g.anchorX;
      const dy = e.clientY - g.anchorY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
      const ev =
        Math.abs(dx) >= Math.abs(dy)
          ? dx > 0
            ? 'SwipeRight'
            : 'SwipeLeft'
          : dy > 0
            ? 'SwipeDown'
            : 'SwipeUp';
      input.current.queue.push(ev);
      g.swiped = true;
    },
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      setPointer(e);
      input.current.pointer.down = true;
      input.current.queue.push('PointerDown');
      const g = gesture.current;
      g.anchorX = e.clientX;
      g.anchorY = e.clientY;
      g.startX = e.clientX;
      g.startY = e.clientY;
      g.startT = performance.now();
      g.swiped = false;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      setPointer(e);
      input.current.pointer.down = false;
      input.current.queue.push('PointerUp');
      const g = gesture.current;
      const quick = performance.now() - g.startT < TAP_MAX_MS;
      const still = Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < TAP_MAX_PX;
      if (quick && still && !g.swiped) {
        const now = performance.now();
        if (now - g.lastTapT < 400) {
          input.current.queue.push('DoubleTap');
          g.lastTapT = -1000;
        } else {
          input.current.queue.push('Tap');
          g.lastTapT = now;
        }
      }
    },
    onPointerCancel: () => {
      input.current.pointer.down = false;
      input.current.queue.push('PointerUp');
    },
    onPointerLeave: () => {
      // Dengan pointer capture, leave tidak mengakhiri seretan sentuh.
    },
  };
  return pointerHandlers;
}

/** Ambil semua kejadian antrean yang cocok dengan salah satu kode. */
export function drainEvents(input: InputState, codes: string[]): boolean {
  let found = false;
  input.queue = input.queue.filter((c) => {
    if (codes.includes(c)) {
      found = true;
      return false;
    }
    return true;
  });
  return found;
}

/** Jam fase visual: bertambah selama tidak jeda (untuk animasi aset). */
export function usePhaseClock(running: boolean) {
  const phaseRef = useRef(0);
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last: number | null = null;
    const tick = (t: number) => {
      if (last != null) phaseRef.current += (t - last) / 1000;
      last = t;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);
  return phaseRef;
}
