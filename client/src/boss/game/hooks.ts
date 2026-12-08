import { useEffect, useRef } from 'react';
import { classifyGesture } from './gesture';

// Keadaan input bersama untuk semua mini-game: keyboard (Set kode tombol),
// penunjuk (posisi ternormalisasi -1..1 + tombol ditekan), dan antrean
// kejadian diskret (lompat, geser jalur, aksi sentuh) yang dikonsumsi game.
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

export function useInputBinding(input: React.MutableRefObject<InputState>) {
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

  /* Kontrol sentuh LANGSUNG di arena (tanpa tombol di layar), diikat di
     level WINDOW dengan listener native (bukan handler React pada div):
     terbukti andal di atas canvas R3F pada semua peramban mobile —
     handler React pada pembungkus canvas pernah tidak tersampaikan
     sehingga usap Cyclops & tahan siram Fire tidak terbaca sama sekali.
     - tahan di arena = pointer.down (menarik busur, menyiram, charged
       bonk, menggerakkan Raka).
     - ketuk cepat = 'Tap' (lempar senjata Cyclops).
     - usap = kejadian panah arah usapan (jalur/lompat/guling).
     - ketuk dua kali cepat = 'Special' (Jurus Spesial). */
  useEffect(() => {
    const gesture = { x: 0, y: 0, t: 0, lastTap: 0 };
    const arenaRect = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      const host = t?.closest?.('.game-canvas');
      return host ? host.getBoundingClientRect() : null;
    };
    const setPos = (e: PointerEvent) => {
      const r = arenaRect(e);
      if (!r) return false;
      input.current.pointer.nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      input.current.pointer.ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      return true;
    };
    const onDown = (e: PointerEvent) => {
      if (!setPos(e)) return;
      input.current.pointer.down = true;
      input.current.queue.push('PointerDown');
      const now = performance.now();
      if (now - gesture.lastTap < 320) input.current.queue.push('Special');
      gesture.x = e.clientX;
      gesture.y = e.clientY;
      gesture.t = now;
    };
    const onMove = (e: PointerEvent) => {
      setPos(e);
    };
    const onUp = (e: PointerEvent) => {
      const wasDown = input.current.pointer.down;
      input.current.pointer.down = false;
      if (!wasDown) return;
      input.current.queue.push('PointerUp');
      const g = classifyGesture(e.clientX - gesture.x, e.clientY - gesture.y, performance.now() - gesture.t);
      if (g) {
        input.current.queue.push(g);
        if (g === 'Tap') gesture.lastTap = performance.now();
      }
    };
    const onCancel = () => {
      input.current.pointer.down = false;
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [input]);

  // Handler React dikembalikan kosong: pengikatan aktif ada di listener
  // window di atas (satu-satunya sumber, mencegah kejadian ganda).
  const pointerHandlers = {};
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
