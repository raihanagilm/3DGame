import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { GAMES, gameConfig, starsForScore, type GameId, type PlayMode } from './engine';
import { gameStore } from './store';
import { RakaPlayerRig } from '../assets/characters/RakaPlayerRig';
import { RambutanTree } from '../assets/resources';
import { StarRow } from './Hud';

// Ilustrasi sisi kanan: Raka (aset user sendiri) berdiri di kebun kampung
// di samping Pohon Rambutan — tahap pohon mengikuti wilayah yang pulih.
const RakaIllustration: React.FC<{ treeStage: number }> = ({ treeStage }) => {
  const inner = useRef<{ phase: number }>({ phase: 0 });
  const [, setTick] = useState(0);
  const PhaseDriver: React.FC = () => {
    useFrame((_, dt) => {
      inner.current.phase += Math.min(dt, 0.05);
      setTick((t) => t + 1);
    });
    return null;
  };
  return (
    <Canvas shadows camera={{ position: [2.6, 1.9, 3.6], fov: 40 }} dpr={[1, 2]}>
      <color attach="background" args={['#d9e8c9']} />
      <ambientLight intensity={0.85} />
      <hemisphereLight args={['#ffffff', '#9db38a', 0.5]} />
      <directionalLight position={[3, 5, 2]} intensity={1.4} castShadow />
      <PhaseDriver />
      {/* Tanah kebun */}
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <cylinderGeometry args={[3.4, 3.4, 0.1, 36]} />
        <meshStandardMaterial color="#7fae4c" roughness={1} />
      </mesh>
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.05, 1.12, 36]} />
        <meshBasicMaterial color="#a16207" transparent opacity={0.5} side={2} />
      </mesh>
      <group position={[-1.15, 0, -0.5]} scale={0.9}>
        <RambutanTree healthStage={treeStage} phase={inner.current.phase} />
      </group>
      <group position={[0.95, 0, 0.55]}>
        <RakaPlayerRig actionState="idle" phase={inner.current.phase} rotationY={0.5} />
      </group>
      {/* Petak bunga kampung */}
      {[-2.2, 2.3].map((x, i) => (
        <group key={i} position={[x, 0.02, 1.1 - i * 0.7]}>
          <mesh receiveShadow>
            <boxGeometry args={[0.7, 0.08, 0.4]} />
            <meshStandardMaterial color="#713f12" roughness={1} />
          </mesh>
          {[0, 1, 2].map((k) => (
            <mesh key={k} position={[-0.22 + k * 0.22, 0.12, 0]}>
              <sphereGeometry args={[0.055, 8, 8]} />
              <meshStandardMaterial color={['#ef4444', '#f59e0b', '#ec4899'][k]} roughness={0.8} />
            </mesh>
          ))}
        </group>
      ))}
    </Canvas>
  );
};

type FocusItem = { kind: 'mode'; mode: PlayMode } | { kind: 'game'; id: GameId };

const MODE_DESC: Record<PlayMode, string> = {
  cerita:
    'MODE CERITA — Pertarungan boss Bagian Dalam persis dokumen: kalahkan boss sampai HP-nya 0 agar wilayah pulih dan Pohon Rambutan sembuh.',
  bebas:
    'MINI GAMES BEBAS: KEJAR SKOR — Tanpa HP boss: gelombang serangan tanpa batas yang makin cepat dan padat. Sesi berakhir saat 5 Hati Raka habis (Fire: atau 5 pohon hangus). Kumpulkan skor, jaga kombo x5, dan pecahkan rekor!',
};

// Layar Mode Select bergaya game konsol klasik: judul besar, papan menu
// bertumpuk dengan penanda segitiga bergerak, ilustrasi Raka di sisi kanan,
// dan baris deskripsi di bawah yang mengikuti sorotan.
export const GameMenu: React.FC<{
  onPlay: (id: GameId, mode: PlayMode) => void;
  onStudio: () => void;
}> = ({ onPlay, onStudio }) => {
  const items: FocusItem[] = useMemo(
    () => [
      { kind: 'mode', mode: 'cerita' },
      { kind: 'mode', mode: 'bebas' },
      ...GAMES.map((g): FocusItem => ({ kind: 'game', id: g.id })),
    ],
    [],
  );
  const [mode, setMode] = useState<PlayMode>('cerita');
  const [focus, setFocus] = useState(0);
  const [, setVersion] = useState(0);
  const recovered = gameStore.recoveredCount();

  const activate = (item: FocusItem) => {
    if (item.kind === 'mode') setMode(item.mode);
    else onPlay(item.id, mode);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowDown') {
        setFocus((f) => Math.min(items.length - 1, f + 1));
        e.preventDefault();
      } else if (e.code === 'ArrowUp') {
        setFocus((f) => Math.max(0, f - 1));
        e.preventDefault();
      } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        activate(items[focus]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const focused = items[focus];
  const description =
    focused.kind === 'mode'
      ? MODE_DESC[focused.mode]
      : `${gameConfig(focused.id).wilayah} — ${gameConfig(focused.id).judul}. ${
          mode === 'cerita' ? gameConfig(focused.id).deskripsiCerita : gameConfig(focused.id).deskripsiBebas
        } Tekan Enter / ketuk untuk mulai.`;

  const resetData = () => {
    if (window.confirm('Hapus semua data simpanan Kebun Raka (status wilayah, catatan, rekor)?')) {
      try {
        localStorage.removeItem('kebun-raka-game-save-v1');
      } catch {
        /* abaikan */
      }
      window.location.reload();
    }
  };

  return (
    <div className="mode-select">
      <header className="ms-header">
        <div>
          <h1 className="ms-title">
            KEBUN <span>RAKA</span>
          </h1>
          <p className="ms-subtitle">MODE SELECT — Pertarungan Boss Bagian Dalam &amp; Mini Games Bebas</p>
        </div>
        <div className="ms-progress">
          <strong>Wilayah pulih: {recovered}/5</strong>
          <span>Pohon Rambutan tahap {recovered} dari 5</span>
        </div>
      </header>

      <div className="ms-body">
        <div className="ms-boards" role="listbox" aria-label="Pilih mode dan permainan">
          {items.map((item, i) => {
            const isFocus = i === focus;
            if (item.kind === 'mode') {
              const active = mode === item.mode;
              return (
                <button
                  key={`mode-${item.mode}`}
                  type="button"
                  className={`ms-board mode${isFocus ? ' focus' : ''}${active ? ' active' : ''}`}
                  onMouseEnter={() => setFocus(i)}
                  onClick={() => {
                    setFocus(i);
                    setMode(item.mode);
                  }}
                >
                  <span className="ms-marker">{isFocus ? '▶' : ''}</span>
                  <span className="ms-board-main">
                    <strong>{item.mode === 'cerita' ? 'Mode Cerita' : 'Mini Games Bebas — Kejar Skor'}</strong>
                    <small>
                      {item.mode === 'cerita'
                        ? 'Pertarungan boss dokumen: HP boss, fase marah, wilayah pulih'
                        : 'Gelombang tanpa batas, murni skor & rekor — tanpa mengubah cerita'}
                    </small>
                  </span>
                  <span className="ms-board-tag">{active ? 'TERPILIH' : 'PILIH'}</span>
                </button>
              );
            }
            const cfg = gameConfig(item.id);
            const status = gameStore.statusWilayah(item.id);
            const best = gameStore.bestFreeScore(item.id);
            return (
              <button
                key={item.id}
                type="button"
                className={`ms-board game${isFocus ? ' focus' : ''}`}
                onMouseEnter={() => setFocus(i)}
                onClick={() => {
                  setFocus(i);
                  onPlay(item.id, mode);
                }}
              >
                <span className="ms-marker">{isFocus ? '▶' : ''}</span>
                <span className="ms-board-main">
                  <strong>
                    {cfg.urutan}. {cfg.wilayah} — {cfg.boss}
                  </strong>
                  <small>
                    {cfg.judul} • Senjata: {cfg.senjata}
                  </small>
                </span>
                <span className="ms-board-tag">
                  {mode === 'cerita' ? (
                    status === 'pulih' ? (
                      'PULIH'
                    ) : (
                      `${cfg.bossMaxHp} HP`
                    )
                  ) : best > 0 ? (
                    <span className="ms-record">
                      Rekor: {best.toLocaleString('id-ID')} <StarRow stars={starsForScore(best, cfg.starThresholds)} size={13} />
                    </span>
                  ) : (
                    'Rekor: —'
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="ms-illustration">
          <RakaIllustration treeStage={recovered} />
          <p className="ms-illustration-caption">
            Raka &amp; Pohon Rambutan kampung — pohon ikut sembuh tiap wilayah cerita yang pulih.
          </p>
        </div>
      </div>

      <footer className="ms-footer">
        <p className="ms-description">{description}</p>
        <div className="ms-hints">
          <span>↑↓ Pilih</span>
          <span>Enter OK</span>
          <span>Klik / Sentuh untuk memilih</span>
          <button type="button" className="btn btn-small" onClick={onStudio}>
            Asset Studio
          </button>
          <button type="button" className="btn btn-small" onClick={resetData}>
            Hapus Data
          </button>
          <span className="ms-ver" onClick={() => setVersion((v) => v + 1)} />
        </div>
      </footer>
    </div>
  );
};
