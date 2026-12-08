import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import type { GameId, PlayMode, SessionResult } from './engine';
import { gameConfig } from './engine';
import type { InputState } from './hooks';
import { createInput, useInputBinding } from './hooks';
import { CombatHud, EndOverlay } from './Hud';
import type { HudData } from './Hud';
import { gameStore } from './store';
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

const CAMERAS: Record<GameId, { position: [number, number, number]; target: [number, number, number]; fov: number }> = {
  slime: { position: [0, 3.4, 6.6], target: [0, 0.5, -0.2], fov: 44 },
  golem: { position: [0, 3.8, 6.4], target: [0, 0.2, -0.2], fov: 44 },
  cyclops: { position: [0, 2.3, 5.8], target: [0, 1.0, -4], fov: 50 },
  bat: { position: [0, 2.4, 6.2], target: [0, 1.1, -0.9], fov: 44 },
  fire: { position: [0, 3.6, 7.4], target: [0, 0.7, -0.4], fov: 46 },
};

const CameraRig: React.FC<{ target: [number, number, number] }> = ({ target }) => {
  const { camera } = useThree();
  useFrame(() => {
    camera.lookAt(target[0], target[1], target[2]);
  });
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
  onExit: () => void;
}> = ({ gameId, mode, onExit }) => {
  const cfg = gameConfig(gameId);
  const Scene = SCENES[gameId];
  const cam = CAMERAS[gameId];
  const input = useRef<InputState>(createInput());
  const pointerHandlers = useInputBinding(input);
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState<HudData>(() => defaultHud(mode, cfg.boss, cfg.bossMaxHp));
  const [result, setResult] = useState<SessionResult | null>(null);
  const [previousBest, setPreviousBest] = useState(0);
  const [recovered, setRecovered] = useState(() => gameStore.recoveredCount());
  const [sessionKey, setSessionKey] = useState(0);
  const recordedRef = useRef(false);

  const handleEnd = useCallback(
    (r: SessionResult) => {
      if (recordedRef.current) return;
      recordedRef.current = true;
      setPreviousBest(gameStore.bestFreeScore(gameId));
      gameStore.recordSession(r);
      setRecovered(gameStore.recoveredCount());
      setResult(r);
    },
    [gameId],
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

  const queueTouch = useCallback((ev: string) => {
    input.current.queue.push(ev);
  }, []);
  const queueSpecial = useCallback(() => {
    input.current.queue.push('Special');
  }, []);

  return (
    <div className="game-shell">
      <CombatHud
        hud={hud}
        paused={paused}
        onPause={() => setPaused((p) => !p)}
        onExit={onExit}
        onSpecial={queueSpecial}
        onTouch={queueTouch}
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
        {mode === 'cerita' ? `Mode Cerita — ${cfg.judul}` : `Mode Bebas: Kejar Skor — ${cfg.judul}`} • Senjata:{' '}
        {cfg.senjata} • P/ Esc = Jeda • Spasi/Q = Jurus Spesial saat Power-Up 100%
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
                Keluar ke Menu
              </button>
            </div>
          </div>
        </div>
      )}
      {result && <EndOverlay result={result} previousBest={previousBest} onRestart={restart} onMenu={onExit} />}
    </div>
  );
};
