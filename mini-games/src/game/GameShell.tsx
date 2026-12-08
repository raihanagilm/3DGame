import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import type { GameId, PlayMode, SessionResult } from './engine';
import { gameConfig } from './engine';
import type { InputState } from './hooks';
import { createInput, useInputBinding } from './hooks';
import { CombatHud, EndOverlay } from './Hud';
import type { HudData } from './Hud';
import { SlimeGame } from './games/SlimeGame';
import { GolemGame } from './games/GolemGame';
import { CyclopsGame } from './games/CyclopsGame';
import { BatGame } from './games/BatGame';
import { FireGame } from './games/FireGame';

export interface GameSceneProps {
  mode: PlayMode;
  paused: boolean;
  input: React.MutableRefObject<InputState>;
  recoveredCount: number;
  onHud: (h: HudData) => void;
  onEnd: (r: SessionResult) => void;
}

const SCENES: Record<GameId, React.FC<GameSceneProps>> = {
  slime: SlimeGame,
  golem: GolemGame,
  cyclops: CyclopsGame,
  bat: BatGame,
  fire: FireGame,
};

/* Kamera awal POV ORANG PERTAMA: setinggi mata Raka (±1,4–1,5)
   menghadap arena/boss. Tiap scene menggerakkan kamera dari posisi
   ini lewat komponen FpCamera (mengikuti gerak Raka/jalur). */
const CAMERAS: Record<GameId, { position: [number, number, number]; target: [number, number, number]; fov: number }> = {
  slime: { position: [0, 1.5, 3.9], target: [0, 0.7, -2.7], fov: 56 },
  golem: { position: [0, 6.2, 4.2], target: [0, 0, -1.1], fov: 56 },
  cyclops: { position: [0, 2.7, 6.6], target: [0, 0.9, -6], fov: 58 },
  bat: { position: [0, 1.5, 3.4], target: [0, 1.35, -2.3], fov: 56 },
  fire: { position: [0, 1.5, 2.45], target: [0, 0.85, -4.4], fov: 56 },
};

const CameraRig: React.FC<{ target: [number, number, number] }> = ({ target }) => {
  const { camera } = useThree();
  /* Hanya arah awal; sesudah itu FpCamera di scene yang memegang kamera. */
  useEffect(() => {
    camera.lookAt(target[0], target[1], target[2]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);
  return null;
};

const defaultHud = (mode: PlayMode, bossName: string, maxHp: number): HudData => ({
  mode,
  bossName,
  bossHp: maxHp,
  bossMaxHp: maxHp,
  hearts: 5,
  invulnerable: false,
  power: 0,
  specialLabel: 'Jurus Spesial',
  score: 0,
  multiplier: 1,
  streak: 0,
  wave: 1,
  elapsed: 0,
  message: '',
  subInfo: '',
});

// Panggung bermain satu mini-game: Canvas + HUD + jeda + layar akhir.
// Sesi yang selesai dicatat ke store (catatan_minigame) tepat satu kali.
export const GameShell: React.FC<{
  gameId: GameId;
  mode: PlayMode;
  /** Rekor bebas tersimpan di database game utama (untuk layar akhir). */
  previousBest?: number;
  /** Jumlah wilayah yang sudah pulih di cerita utama. */
  recoveredCount?: number;
  /** Keluar di tengah sesi tanpa menyelesaikan (tidak mengubah progres). */
  onExit: () => void;
  /** Sesi selesai dan pemain menekan tombol kembali di layar akhir. */
  onDone?: (r: SessionResult) => void;
}> = ({ gameId, mode, previousBest = 0, recoveredCount = 0, onExit, onDone }) => {
  const cfg = gameConfig(gameId);
  const Scene = SCENES[gameId];
  const cam = CAMERAS[gameId];
  const input = useRef<InputState>(createInput());
  const pointerHandlers = useInputBinding(input);
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState<HudData>(() => defaultHud(mode, cfg.boss, cfg.bossMaxHp));
  const [result, setResult] = useState<SessionResult | null>(null);
  const recovered = recoveredCount;
  const [sessionKey, setSessionKey] = useState(0);
  const recordedRef = useRef(false);

  const handleEnd = useCallback(
    (r: SessionResult) => {
      if (recordedRef.current) return;
      recordedRef.current = true;
      setResult({ ...r, rekorBaru: r.mode === 'bebas' && r.skorAkhir > previousBest });
    },
    [previousBest],
  );

  const restart = useCallback(() => {
    recordedRef.current = false;
    setResult(null);
    setPaused(false);
    setHud(defaultHud(mode, cfg.boss, cfg.bossMaxHp));
    input.current = createInput();
    setSessionKey((k) => k + 1);
  }, [mode, cfg.boss, cfg.bossMaxHp]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyP') setPaused((p) => !p);
      if (e.code === 'Escape') setPaused((p) => !p);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* Anti-zoom mobile selama bermain (arahan Raihan): cegah zoom cubit
     (gesturestart iOS), zoom ketuk ganda, dan gulir/zoom dari sentuhan
     di area arena. Panel akhir/jeda tetap bisa digulir seperti biasa. */
  const shellRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const onGesture = (e: Event) => e.preventDefault();
    const inArena = (e: Event) =>
      e.target instanceof HTMLElement && !!e.target.closest('.game-canvas');
    let lastTouchEnd = 0;
    const onTouchEnd = (e: TouchEvent) => {
      if (!inArena(e)) return; // tombol jeda/layar akhir tetap bisa diketuk
      const now = performance.now();
      if (now - lastTouchEnd < 300) e.preventDefault(); // ketuk ganda
      lastTouchEnd = now;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (inArena(e) && e.touches.length > 1) e.preventDefault(); // cubit
    };
    const onDblClick = (e: MouseEvent) => {
      if (inArena(e)) e.preventDefault();
    };
    shell.addEventListener('gesturestart', onGesture as EventListener);
    shell.addEventListener('touchend', onTouchEnd, { passive: false });
    shell.addEventListener('touchmove', onTouchMove, { passive: false });
    shell.addEventListener('dblclick', onDblClick);
    return () => {
      shell.removeEventListener('gesturestart', onGesture as EventListener);
      shell.removeEventListener('touchend', onTouchEnd);
      shell.removeEventListener('touchmove', onTouchMove);
      shell.removeEventListener('dblclick', onDblClick);
    };
  }, []);

  const queueSpecial = useCallback(() => {
    input.current.queue.push('Special');
  }, []);

  return (
    <div className="game-shell" ref={shellRef}>
      <CombatHud
        hud={hud}
        paused={paused}
        onPause={() => setPaused((p) => !p)}
        onExit={onExit}
        onSpecial={queueSpecial}
      />
      <div className="game-canvas" {...pointerHandlers}>
        <Canvas key={sessionKey} shadows camera={{ position: cam.position, fov: cam.fov }} dpr={[1, 2]}>
          <color attach="background" args={['#eef2f5']} />
          <ambientLight intensity={0.7} />
          <hemisphereLight args={['#ffffff', '#cbd5e1', 0.45]} />
          <directionalLight position={[4, 7, 4]} intensity={1.5} castShadow shadow-mapSize={[1024, 1024]} />
          <CameraRig target={cam.target} />
          <Scene
            mode={mode}
            paused={paused || result !== null}
            input={input}
            recoveredCount={recovered}
            onHud={setHud}
            onEnd={handleEnd}
          />
        </Canvas>
      </div>
      <p className="game-hint">
        {mode === 'cerita' ? `Mode Cerita — ${cfg.judul}` : `Mode Bebas — ${cfg.judul}`} • {cfg.senjata} •
        Sentuh: ketuk / geser / tahan langsung di arena • Jurus: Spasi atau ketuk 2x • Jeda: ikon ❚❚ / P
      </p>
      {paused && !result && (
        <div className="end-overlay dim">
          <div className="end-card">
            <h2>Jeda</h2>
            <p className="end-sub">Permainan berhenti sementara.</p>
            <div className="end-actions">
              <button type="button" className="btn" onClick={() => setPaused(false)}>
                Lanjut Bermain
              </button>
              <button type="button" className="btn btn-small" onClick={onExit}>
                Keluar
              </button>
            </div>
          </div>
        </div>
      )}
      {result && <EndOverlay result={result} previousBest={previousBest} menuLabel={mode === 'cerita' ? 'Kembali ke Wilayah' : 'Kembali ke Menu Mini Games'} onRestart={restart} onMenu={() => onDone?.(result)} />}
    </div>
  );
};
