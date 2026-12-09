import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import type { GameId, PlayMode, SessionResult } from './engine';
import { gameConfig } from './engine';
import type { InputState } from './hooks';
import { createInput, useInputBinding } from './hooks';
import { CombatHud, EndOverlay } from './Hud';
import type { HudData } from './Hud';
import { SlimeGame } from './games/SlimeGame';
import { GolemGame } from './games/GolemGame';
import { RunnerGame } from './games/CyclopsGame';
import { ArcheryGame } from './games/BatGame';
import { FireGame } from './games/FireGame';
import { getLastSfx, isSfxMuted, playSfx, resetLastSfx, setSfxMuted, stopSpraySfx, unlockSfx } from './sfx';
import { getLastRewardInfo, resetRewardSession } from './reward';
import { fmtDtk, getDebug, resetDebugSession, setDebugEnabled } from './telemetry';
import type { ScreenFxKind } from './juice';
import { ThemedBackdropCss } from './backdrop';
import { REF } from './reference';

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
  cyclops: ArcheryGame,
  bat: RunnerGame,
  fire: FireGame,
};

// Kamera awal orang pertama (mata Raka); tiap scene menggerakkannya sendiri
// lewat FirstPersonView mengikuti posisi/aksi pemain.
// FOV referensi per permainan: Slime 57, Golem 56, Cyclops 56, Bat 57, Fire 57.
const CAMERAS: Record<GameId, { position: [number, number, number]; fov: number }> = {
  slime: { position: [0, 2.05, 6.35], fov: REF.slime.fov },
  golem: { position: [0, 16.2, 6.6], fov: REF.golem.fov },
  cyclops: { position: [0, 1.78, 4.8], fov: REF.cyclops.fov },
  bat: { position: [0, 3.2, 7.7], fov: REF.bat.fov },
  fire: { position: [0, 3.4, 6.2], fov: REF.fire.fov },
};

// Satu baris petunjuk kontrol sentuh di awal permainan (memudar sendiri).
const CONTROL_HINTS: Record<GameId, string> = {
  slime: 'Usap ◀ ▶ pindah jalur · jalur hijau aman, merah berduri · ketuk untuk mengayun sekop ke gelembung terdekat · tanpa batas waktu',
  golem: 'Ketuk kepala Golem · kristal emas = Palu Emas x2 · Power-Up tersimpan · tanpa batas waktu',
  cyclops: 'Ketuk langsung simpul di perisai Cyclops · mata terbuka = sasaran empuk',
  bat: 'Usap ◀ ▶ pindah jalur · usap ▲ lompat · usap ▼ guling · ketuk untuk melempar',
  fire: 'Tahan untuk menyiram · bidik mengunci pohon terbakar · geser jauh untuk bidik manual',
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

// Gerbang frame pertama: sesi baru dimulai setelah scene 3D benar-benar
// selesai me-render beberapa frame pertamanya, supaya arena hitam polos
// (canvas belum terlukis, hanya HUD) tidak pernah terlihat pemain.
const FirstFrameGate: React.FC<{ onReady: () => void }> = ({ onReady }) => {
  const frames = useRef(0);
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    frames.current += 1;
    // useFrame berjalan sebelum render frame itu; pada panggilan ketiga,
    // dua frame penuh sudah ter-render dan terlukis ke layar.
    if (frames.current >= 3) {
      done.current = true;
      onReady();
    }
  });
  return null;
};

const fmtWall = (ms: number) => {
  const d = new Date(ms);
  const p = (v: number, n = 2) => String(v).padStart(n, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
};

// Stempel overlay: durasi sesi (jam permainan yang berjalan) adalah
// stempel utama bukti live; jam dinding hanya pelengkap di belakangnya
// karena bisa membeku di harness probe.
const fmtStamp = (sessionT: number | null, wallMs: number) =>
  `@ sesi t=${sessionT === null ? '—' : fmtDtk(sessionT)} (dinding ${fmtWall(wallMs)})`;

// Overlay telemetri debug di dalam arena: nilai live per permainan dari
// cache telemetry.ts (selalu terisi selama sesi, Debug nyala atau mati)
// + baris bersama (stempel sesi, skor/hati, hadiah/spanduk terakhir,
// status audio/SFX terakhir). Hanya terpasang saat Debug dinyalakan di
// dialog jeda; membaca berkala 200 ms agar tidak membebani frame.
const DebugOverlay: React.FC<{ gameId: GameId; hud: HudData; muted: boolean }> = ({ gameId, hud, muted }) => {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setTick((v) => v + 1), 200);
    return () => window.clearInterval(t);
  }, []);
  const snap = getDebug(gameId);
  const lastSfx = getLastSfx();
  const lastReward = getLastRewardInfo();
  const lines = [
    `DEBUG ${gameConfig(gameId).judul}`,
    `Stempel sesi: t=${fmtDtk(snap?.sessionT ?? hud.elapsed)} · jam dinding ${fmtWall(Date.now())} (pelengkap)`,
    `Skor: ${hud.score.toLocaleString('id-ID')} · Hati: ${hud.hearts}/5 · Gelombang/siklus: ${hud.wave}`,
    ...(snap?.lines ?? ['(menunggu data scene…)']),
    `Hadiah terakhir: ${lastReward ? `${lastReward.label} ${fmtStamp(lastReward.sessionT, lastReward.at)}` : '—'}`,
    `Spanduk terakhir: ${lastReward ? `"${lastReward.banner}" ${fmtStamp(lastReward.sessionT, lastReward.at)}` : '—'}`,
    `Audio: ${muted ? 'Mati' : 'Nyala'} · SFX terakhir: ${lastSfx ? `${lastSfx.name}${lastSfx.muted ? ' (bisu)' : ''} ${fmtStamp(lastSfx.sessionT, lastSfx.at)}` : '—'}`,
  ];
  return (
    <div className="debug-telemetry" role="status" aria-label="Telemetri debug">
      {lines.map((line, i) => (
        <div key={i} className="debug-telemetry-line">
          {line}
        </div>
      ))}
    </div>
  );
};

// Panggung bermain satu mini-game: arena 3D memenuhi seluruh layar dengan
// HUD overlay tipis di atasnya, jeda, dan layar akhir. Tanpa tombol panah /
// AKSI di layar — kontrol sentuh langsung di arena (lihat hooks.ts).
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
  onDone: (r: SessionResult) => void;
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
  const [sceneReady, setSceneReady] = useState(false);
  const [muted, setMuted] = useState(isSfxMuted());
  // Overlay telemetri debug: default mati, dinyalakan lewat tombol kecil
  // "Debug" di dialog jeda agar tidak mengganggu pemain biasa.
  const [debugOn, setDebugOn] = useState(false);
  useEffect(() => {
    setDebugEnabled(debugOn);
    return () => setDebugEnabled(false);
  }, [debugOn]);
  // Awal tiap sesi (termasuk Main Lagi): telemetri scene, hadiah/spanduk
  // terakhir, dan SFX terakhir direset agar tidak ada nilai sesi
  // sebelumnya yang terbawa ke overlay sesi ini. Cache scene terisi lagi
  // pada frame pertama, jadi Debug yang dinyalakan kapan pun langsung
  // menampilkan nilai live sesi ini.
  // useLayoutEffect: reset jalan sebelum lukisan/frame pertama sesi baru,
  // jadi overlay pada t=0,00 detik pasti menampilkan "—" untuk hadiah/
  // spanduk terakhir, bukan nilai basi sesi sebelumnya.
  useLayoutEffect(() => {
    resetDebugSession(gameId);
    resetRewardSession();
    resetLastSfx();
  }, [gameId, sessionKey]);
  const [screenFx, setScreenFx] = useState<{ kind: ScreenFxKind; id: number } | null>(null);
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
    playSfx('menu');
    stopSpraySfx();
    recordedRef.current = false;
    setResult(null);
    setPaused(false);
    setHud(defaultHud(mode, cfg.boss, cfg.bossMaxHp));
    input.current = createInput();
    setSceneReady(false);
    setSessionKey((k) => k + 1);
  }, [mode, cfg.boss, cfg.bossMaxHp]);

  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
    if (typeof window !== 'undefined') {
      (window as unknown as { __kebunRakaSceneReady?: { game: GameId; at: number } }).__kebunRakaSceneReady = {
        game: gameId,
        at: Date.now(),
      };
    }
  }, [gameId]);

  // Cadangan: bila frame pertama tak kunjung datang (WebGL sangat lambat),
  // layar muat tidak boleh mengurung pemain selamanya.
  useEffect(() => {
    if (sceneReady) return;
    const t = window.setTimeout(() => setSceneReady(true), 4000);
    return () => window.clearTimeout(t);
  }, [sceneReady, sessionKey]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      unlockSfx();
      if (e.code === 'KeyP' || e.code === 'Escape') {
        playSfx('menu');
        setPaused((p) => !p);
      }
    };
    const onScreenFx = (event: Event) => {
      const kind = (event as CustomEvent<ScreenFxKind>).detail;
      if (kind) setScreenFx({ kind, id: Date.now() + Math.random() });
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('kebun-raka-screen-fx', onScreenFx);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('kebun-raka-screen-fx', onScreenFx);
      stopSpraySfx();
    };
  }, []);

  useEffect(() => {
    if (!screenFx) return;
    const t = window.setTimeout(() => setScreenFx(null), 480);
    return () => window.clearTimeout(t);
  }, [screenFx]);

  useEffect(() => {
    if (paused || result) stopSpraySfx();
  }, [paused, result]);

  const togglePause = useCallback(() => {
    unlockSfx();
    playSfx('menu');
    // Dialog jeda bersama kelima permainan: tombol Suara selalu tampil
    // (Slime, Golem, Bat, Cyclops, Fire) dengan status bisu terbaru.
    setMuted(isSfxMuted());
    setPaused((p) => !p);
  }, []);

  const toggleMuted = useCallback(() => {
    const next = !muted;
    setMuted(next);
    setSfxMuted(next);
    if (!next) {
      unlockSfx();
      playSfx('menu');
    }
  }, [muted]);

  return (
    <div className={`game-shell${screenFx ? ` fx-${screenFx.kind}` : ''}`} onPointerDownCapture={unlockSfx}>
      <div className="game-canvas" {...pointerHandlers}>
        {/* Latar 2D/CSS ringan di belakang canvas (bukan Three.js) */}
        <ThemedBackdropCss gameId={gameId} />
        <Canvas
          key={sessionKey}
          gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
          style={{ position: 'relative', background: 'transparent' }}
          camera={{ position: cam.position, fov: cam.fov, near: 0.05, far: 120 }}
          dpr={[1, 1.35]}
        >
          <ambientLight intensity={0.7} />
          <hemisphereLight args={['#ffffff', '#cbd5e1', 0.45]} />
          <directionalLight position={[4, 7, 4]} intensity={1.5} />
          <FirstFrameGate key={sessionKey} onReady={handleSceneReady} />
          <Scene
            mode={mode}
            paused={paused || result !== null || !sceneReady}
            input={input}
            recoveredCount={recovered}
            onHud={setHud}
            onEnd={handleEnd}
          />
        </Canvas>
      </div>
      {!sceneReady && (
        <div className="game-loading" role="status" aria-label="Memuat arena">
          <div className="game-loading-card">
            <div className="game-loading-spinner" aria-hidden />
            <p>Memuat arena…</p>
            <p className="game-loading-sub">{cfg.judul}</p>
          </div>
        </div>
      )}
      {screenFx && <div key={screenFx.id} className={`screen-fx ${screenFx.kind}`} aria-hidden />}
      <CombatHud hud={hud} paused={paused} onPause={togglePause} />
      {debugOn && sceneReady && <DebugOverlay gameId={gameId} hud={hud} muted={muted} />}
      <p key={sessionKey} className="game-hint" aria-hidden>
        {CONTROL_HINTS[gameId]}
      </p>
      {paused && !result && (
        <div className="end-overlay dim">
          <div className="end-card">
            <h2>Jeda</h2>
            <p className="end-sub">
              {mode === 'cerita' ? `Mode Cerita — ${cfg.judul}` : `Mode Bebas: Kejar Skor — ${cfg.judul}`} · Senjata:{' '}
              {cfg.senjata}
            </p>
            <p className="end-sub">{CONTROL_HINTS[gameId]} · Keyboard: panah/WASD, J = aksi, Spasi/Q = jurus.</p>
            <div className="end-actions">
              <button type="button" className="btn" onClick={togglePause}>
                Lanjut Bermain
              </button>
              <button
                type="button"
                className="btn btn-small"
                aria-pressed={muted}
                aria-label={muted ? 'Suara: Mati' : 'Suara: Nyala'}
                onClick={toggleMuted}
              >
                {muted ? 'Suara: Mati' : 'Suara: Nyala'}
              </button>
              <button
                type="button"
                className="btn btn-small"
                aria-pressed={debugOn}
                aria-label={debugOn ? 'Debug: Nyala' : 'Debug: Mati'}
                onClick={() => {
                  playSfx('menu');
                  setDebugOn((v) => !v);
                }}
              >
                {debugOn ? 'Debug: Nyala' : 'Debug: Mati'}
              </button>
              <button
                type="button"
                className="btn btn-small"
                onClick={() => {
                  playSfx('menu');
                  stopSpraySfx();
                  onExit();
                }}
              >
                Keluar
              </button>
            </div>
          </div>
        </div>
      )}
      {result && (
        <EndOverlay
          result={result}
          previousBest={previousBest}
          menuLabel={mode === 'cerita' ? 'Kembali ke Wilayah' : 'Kembali ke Menu Mini Games'}
          onRestart={restart}
          onMenu={() => {
            playSfx('menu');
            onDone(result);
          }}
        />
      )}
    </div>
  );
};
