import { useEffect, useRef } from 'react';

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

  const pointerHandlers = {
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      input.current.pointer.nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      input.current.pointer.ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    },
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      input.current.pointer.nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      input.current.pointer.ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      input.current.pointer.down = true;
      input.current.queue.push('PointerDown');
    },
    onPointerUp: () => {
      input.current.pointer.down = false;
      input.current.queue.push('PointerUp');
    },
    onPointerLeave: () => {
      input.current.pointer.down = false;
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
