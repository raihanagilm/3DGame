import React from 'react';
import type { PlayMode, SessionResult } from './engine';
import { MAX_HEARTS, gameConfig } from './engine';

export interface HudData {
  mode: PlayMode;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  hearts: number;
  invulnerable: boolean;
  power: number;
  specialLabel: string;
  score: number;
  multiplier: number;
  streak: number;
  wave: number;
  elapsed: number;
  message: string;
  subInfo: string;
}

const HeartIcon: React.FC<{ filled: boolean; dim: boolean }> = ({ filled, dim }) => (
  <svg width="22" height="20" viewBox="0 0 24 22" aria-hidden style={{ opacity: dim ? 0.45 : 1 }}>
    <path
      d="M12 20s-8.5-5.6-8.5-11A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 8.5 3c0 5.4-8.5 11-8.5 11z"
      fill={filled ? '#dc2626' : '#e2e8f0'}
      stroke="#0f172a"
      strokeWidth="1.4"
    />
  </svg>
);

export const StarRow: React.FC<{ stars: number; size?: number }> = ({ stars, size = 30 }) => (
  <span className="star-row" aria-label={`${stars} dari 3 bintang`}>
    {[0, 1, 2].map((i) => (
      <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <path
          d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"
          fill={i < stars ? '#f59e0b' : '#e2e8f0'}
          stroke="#0f172a"
          strokeWidth="1.2"
        />
      </svg>
    ))}
  </span>
);

const fmtTime = (s: number) => {
  const m = Math.floor(s / 60);
  const d = Math.floor(s % 60);
  return `${m}:${String(d).padStart(2, '0')}`;
};

// HUD tempur light mode (Bagian 4): panel terang bersih, teks tegas,
// ikon vektor satu warna, telegraphing tetap di objek 3D.
export const CombatHud: React.FC<{
  hud: HudData;
  paused: boolean;
  onPause: () => void;
  onExit: () => void;
  onSpecial: () => void;
  onTouch: (ev: string) => void;
}> = ({ hud, paused, onPause, onExit, onSpecial, onTouch }) => {
  const bossPct = Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100);
  const enraged = hud.mode === 'cerita' && hud.bossHp > 0 && hud.bossHp <= hud.bossMaxHp / 2;
  return (
    <div className="hud">
      <div className="hud-top">
        <div className="hud-panel hud-boss">
          {hud.mode === 'cerita' ? (
            <>
              <div className="hud-boss-head">
                <strong>{hud.bossName}</strong>
                <span>
                  {Math.ceil(hud.bossHp)} / {hud.bossMaxHp} HP{enraged ? ' — FASE MARAH' : ''}
                </span>
              </div>
              <div className="hud-bar boss">
                <div className={`hud-bar-fill${enraged ? ' enraged' : ''}`} style={{ width: `${bossPct}%` }} />
              </div>
            </>
          ) : (
            <>
              <div className="hud-boss-head">
                <strong>SKOR {hud.score.toLocaleString('id-ID')}</strong>
                <span>
                  Kombo x{hud.multiplier} (rentetan {hud.streak}) — Gelombang {hud.wave}
                </span>
              </div>
              <div className="hud-bar score">
                <div className="hud-bar-fill score" style={{ width: `${Math.min(100, (hud.multiplier / 5) * 100)}%` }} />
              </div>
            </>
          )}
          <div className="hud-sub">
            <span>{hud.subInfo}</span>
            <span className="hud-time">{fmtTime(hud.elapsed)}</span>
          </div>
        </div>

        <div className="hud-panel hud-status">
          <div className="hud-hearts" aria-label={`${hud.hearts} hati`}>
            {Array.from({ length: MAX_HEARTS }).map((_, i) => (
              <HeartIcon key={i} filled={i < hud.hearts} dim={hud.invulnerable} />
            ))}
          </div>
          <div className="hud-power-head">
            <span>Power-Up</span>
            <span>{Math.floor(hud.power)}%</span>
          </div>
          <div className="hud-bar power">
            <div className="hud-bar-fill power" style={{ width: `${hud.power}%` }} />
          </div>
          <button
            type="button"
            className="btn hud-special"
            disabled={hud.power < 100}
            onClick={onSpecial}
            title="Jurus Spesial (Spasi / Q)"
          >
            {hud.specialLabel}
          </button>
        </div>

        <div className="hud-panel hud-actions">
          <button type="button" className="btn btn-small" onClick={onPause}>
            {paused ? 'Lanjut' : 'Jeda'}
          </button>
          <button type="button" className="btn btn-small" onClick={onExit}>
            Keluar
          </button>
        </div>
      </div>

      {hud.message && <div className="hud-message">{hud.message}</div>}

      <div className="hud-touch" aria-hidden={false}>
        <div className="hud-touch-group">
          <button type="button" className="touch-btn" onClick={() => onTouch('ArrowLeft')}>
            ◀
          </button>
          <button type="button" className="touch-btn" onClick={() => onTouch('ArrowUp')}>
            ▲
          </button>
          <button type="button" className="touch-btn" onClick={() => onTouch('ArrowDown')}>
            ▼
          </button>
          <button type="button" className="touch-btn" onClick={() => onTouch('ArrowRight')}>
            ▶
          </button>
        </div>
        <button type="button" className="touch-btn action" onClick={() => onTouch('KeyJ')}>
          AKSI
        </button>
      </div>
    </div>
  );
};

// Layar akhir sesi: cerita menang/kalah mengikuti Bagian 1; bebas menampilkan
// skor akhir, gelombang, durasi, bintang, dan status rekor.
export const EndOverlay: React.FC<{
  result: SessionResult;
  previousBest: number;
  onRestart: () => void;
  onMenu: () => void;
}> = ({ result, previousBest, onRestart, onMenu }) => {
  const cfg = gameConfig(result.gameId);
  const isFree = result.mode === 'bebas';
  return (
    <div className={`end-overlay${result.hasil === 'pingsan' ? ' dim' : ''}`}>
      <div className="end-card">
        {isFree ? (
          <>
            <h2>Sesi Bebas Selesai</h2>
            <p className="end-sub">
              {cfg.judul} — {cfg.wilayah}
            </p>
            <div className="end-score">{result.skorAkhir.toLocaleString('id-ID')}</div>
            <StarRow stars={result.bintang} />
            {result.rekorBaru ? (
              <p className="end-record">Rekor baru! Rekor sebelumnya {previousBest.toLocaleString('id-ID')}.</p>
            ) : (
              <p className="end-record">Rekor: {Math.max(previousBest, result.skorAkhir).toLocaleString('id-ID')}</p>
            )}
            <dl className="end-stats">
              <div>
                <dt>Gelombang tercapai</dt>
                <dd>{result.gelombang}</dd>
              </div>
              <div>
                <dt>Durasi</dt>
                <dd>{fmtTime(result.durasiDetik)}</dd>
              </div>
              <div>
                <dt>Sisa hati</dt>
                <dd>{result.sisaHati}</dd>
              </div>
            </dl>
          </>
        ) : result.hasil === 'menang' ? (
          <>
            <h2>{cfg.boss} Takluk — Wilayah Pulih!</h2>
            <p className="end-sub">
              {cfg.boss} kini bersahabat. {cfg.wilayah} berstatus <strong>pulih</strong> dan ikut menyembuhkan Pohon
              Rambutan kampung. Panen {cfg.wilayah} berikutnya terbuka berkala.
            </p>
            <dl className="end-stats">
              <div>
                <dt>Sisa hati</dt>
                <dd>{result.sisaHati} / {MAX_HEARTS}</dd>
              </div>
              <div>
                <dt>Durasi</dt>
                <dd>{fmtTime(result.durasiDetik)}</dd>
              </div>
            </dl>
          </>
        ) : (
          <>
            <h2>Raka Pingsan</h2>
            <p className="end-sub">
              Stamina Raka terkuras. Layar meredup dan Raka kembali ke depan pintu masuk Bagian Dalam {cfg.wilayah} —
              tanpa kehilangan barang apa pun. Coba lagi kapan saja.
            </p>
            <dl className="end-stats">
              <div>
                <dt>Durasi bertahan</dt>
                <dd>{fmtTime(result.durasiDetik)}</dd>
              </div>
            </dl>
          </>
        )}
        <div className="end-actions">
          <button type="button" className="btn" onClick={onRestart}>
            Main Lagi
          </button>
          <button type="button" className="btn btn-small" onClick={onMenu}>
            Kembali ke Menu
          </button>
        </div>
      </div>
    </div>
  );
};
