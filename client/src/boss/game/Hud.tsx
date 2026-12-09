import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { playSfx } from './sfx';
import { clearRewardBanner, getRewardBanner, subscribeRewardBanner } from './reward';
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
  /** Penanda bonus sementara tipis (mis. Palu Emas Golem), bila aktif. */
  bonusLabel?: string;
  bonusPct?: number;
  /** Penanda tipis efek Bola Hadiah sesaat (2x poin / kecepatan). */
  rewardLabel?: string;
  /** Sebab nyawa terkuras perlahan (mis. pohon terbakar di Fire). */
  drainLabel?: string;
  /** Progres pengurasan menuju hati berikutnya hilang, 0..1. */
  drain01?: number;
  /** Fire saja: penghitung pohon terbakar di dekat penanda nyawa. */
  burningTrees?: { count: number; total: number; nearCharred?: boolean };
  /** Kilau emas di meter Power-Up + bintang berdenyut saat jurus siap. */
  powerShimmer?: boolean;
  /** Ikon amunisi Bat: jenis yang sedang dipakai + jumlahnya. */
  ammoIcon?: {
    kind: 'axe' | 'spear' | 'crystal' | 'none';
    label: string;
    count: number;
    /** Bat: bayangan ikon amunisi berikutnya sebagai pratinjau. */
    nextKind?: 'axe' | 'spear' | 'crystal' | 'none';
    nextLabel?: string;
    /** Bat: naik tiap amunisi berganti; ikon berkedip sekali. */
    swapPulse?: number;
  };
  /** Bat: tepi layar berdenyut merah pelan saat hati tersisa 1. */
  lowHeartPulse?: boolean;
  /** Bat: pengumuman fase pendek yang menyusut/turun baris di bingkai aman. */
  compactMessage?: boolean;
  /** Bat: penghitung serangan kena; ikon sayap di samping hati berdenyut tiap nilainya naik. */
  batHeartWingPulse?: number;
  message: string;
  subInfo: string;
}

const HeartIcon: React.FC<{ filled: boolean; dim: boolean; breaking?: boolean; draining?: boolean }> = ({ filled, dim, breaking, draining }) => (
  <svg
    className={breaking ? 'heart-breaking' : draining ? 'heart-draining' : undefined}
    width="18"
    height="16"
    viewBox="0 0 24 22"
    aria-hidden
    style={{ opacity: dim ? 0.45 : 1 }}
  >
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

const AmmoIcon: React.FC<{ kind: 'axe' | 'spear' | 'crystal' | 'none' }> = ({ kind }) => (
  <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden focusable="false">
    {kind === 'axe' && (
      <>
        <path d="M9 21 L13 5" stroke="#b45309" strokeWidth="3" strokeLinecap="round" />
        <path d="M12 3 L21 5 L18 12 L11 10 Z" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.2" />
      </>
    )}
    {kind === 'spear' && (
      <>
        <path d="M5 21 L16 8" stroke="#a16207" strokeWidth="3" strokeLinecap="round" />
        <path d="M15 2 L21 3 L17 9 Z" fill="#e7e5e4" stroke="#0f172a" strokeWidth="1.2" />
      </>
    )}
    {kind === 'crystal' && (
      <path d="M12 2 L19 9 L12 22 L5 9 Z M5 9 H19 M12 2 L9 9 L12 22 L15 9" fill="#c084fc" stroke="#581c87" strokeWidth="1.2" strokeLinejoin="round" />
    )}
    {kind === 'none' && (
      <>
        <circle cx="12" cy="12" r="8" fill="none" stroke="#cbd5e1" strokeWidth="2" />
        <path d="M6 18 L18 6" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />
      </>
    )}
  </svg>
);

// HUD overlay tipis di atas arena penuh layar: tanpa kartu putih dan tanpa
// tombol panah/AKSI. Skor/kombo/gelombang kecil di kiri atas, hati dan bar
// Power-Up tipis di atas, ikon jeda kecil di kanan atas (Keluar ada di menu
// jeda), pesan kejadian kecil di bawah tengah yang hilang sendiri.
export const CombatHud: React.FC<{
  hud: HudData;
  paused: boolean;
  onPause: () => void;
}> = ({ hud, paused, onPause }) => {
  const bossPct = Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100);
  const enraged = hud.mode === 'cerita' && hud.bossHp > 0 && hud.bossHp <= hud.bossMaxHp / 2;
  const specialReady = hud.power >= 100;
  const prevMultiplier = useRef(hud.multiplier);
  const prevHearts = useRef(hud.hearts);
  const [comboPulse, setComboPulse] = useState(0);
  const [breakingHeart, setBreakingHeart] = useState(-1);
  const prevWingPulse = useRef(hud.batHeartWingPulse ?? 0);
  const [wingPulsing, setWingPulsing] = useState(false);
  const prevAmmoSwap = useRef(hud.ammoIcon?.swapPulse ?? 0);
  const [ammoBlinking, setAmmoBlinking] = useState(false);
  const rewardBannerRaw = useSyncExternalStore(subscribeRewardBanner, getRewardBanner, getRewardBanner);
  const [bannerSeenAt, setBannerSeenAt] = useState<{ id: number; elapsed: number } | null>(null);
  useEffect(() => {
    if (rewardBannerRaw && bannerSeenAt?.id !== rewardBannerRaw.id) {
      setBannerSeenAt({ id: rewardBannerRaw.id, elapsed: hud.elapsed });
    }
    if (!rewardBannerRaw && bannerSeenAt) setBannerSeenAt(null);
  }, [rewardBannerRaw, bannerSeenAt, hud.elapsed]);
  useEffect(() => () => clearRewardBanner(), []);
  // Spanduk tampil 5 detik waktu game (bukan waktu dinding), dan tidak
  // tampil lagi bila durasi sesi tereset (sesi baru dimulai).
  const rewardBanner =
    rewardBannerRaw &&
    (!bannerSeenAt || (hud.elapsed >= bannerSeenAt.elapsed && hud.elapsed - bannerSeenAt.elapsed <= 5))
      ? rewardBannerRaw.text
      : null;

  useEffect(() => {
    if (hud.multiplier > prevMultiplier.current && hud.multiplier > 1) {
      setComboPulse(hud.multiplier);
      playSfx('combo', hud.multiplier);
      const t = window.setTimeout(() => setComboPulse(0), 650);
      prevMultiplier.current = hud.multiplier;
      return () => window.clearTimeout(t);
    }
    prevMultiplier.current = hud.multiplier;
  }, [hud.multiplier]);

  useEffect(() => {
    const pulse = hud.batHeartWingPulse ?? 0;
    if (pulse > prevWingPulse.current) {
      setWingPulsing(true);
      const t = window.setTimeout(() => setWingPulsing(false), 700);
      prevWingPulse.current = pulse;
      return () => window.clearTimeout(t);
    }
    prevWingPulse.current = pulse;
  }, [hud.batHeartWingPulse]);

  useEffect(() => {
    const pulse = hud.ammoIcon?.swapPulse ?? 0;
    if (pulse > prevAmmoSwap.current) {
      setAmmoBlinking(true);
      const t = window.setTimeout(() => setAmmoBlinking(false), 600);
      prevAmmoSwap.current = pulse;
      return () => window.clearTimeout(t);
    }
    prevAmmoSwap.current = pulse;
  }, [hud.ammoIcon?.swapPulse]);

  useEffect(() => {
    if (hud.hearts < prevHearts.current) {
      setBreakingHeart(hud.hearts);
      const t = window.setTimeout(() => setBreakingHeart(-1), 750);
      prevHearts.current = hud.hearts;
      return () => window.clearTimeout(t);
    }
    prevHearts.current = hud.hearts;
  }, [hud.hearts]);
  return (
    <div className="hud-overlay">
      {hud.lowHeartPulse && <div className="hud-low-heart-vignette" aria-hidden />}
      <div className="hud-topbar">
        <div className="hud-left">
          {hud.mode === 'cerita' ? (
            <>
              <div className="hud-line hud-strong">
                {hud.bossName}
                <span className="hud-dim">
                  {' '}
                  {Math.ceil(hud.bossHp)}/{hud.bossMaxHp} HP{enraged ? ' — FASE MARAH' : ''}
                </span>
              </div>
              <div className="hud-bar boss" aria-hidden>
                <div className={`hud-bar-fill${enraged ? ' enraged' : ''}`} style={{ width: `${bossPct}%` }} />
              </div>
            </>
          ) : (
            <div className="hud-line hud-strong">
              SKOR {hud.score.toLocaleString('id-ID')}{' '}
              <span className={`hud-combo level-${hud.multiplier}${comboPulse ? ' combo-pop' : ''}`}>Kombo x{hud.multiplier}</span>
              <span className="hud-dim"> · Gelombang {hud.wave}</span>
            </div>
          )}
          <div className="hud-line hud-sub">
            <span>{hud.subInfo}</span>
            <span className="hud-time" aria-label={`Durasi berjalan ${fmtTime(hud.elapsed)}`}>
              Durasi berjalan {fmtTime(hud.elapsed)}
            </span>
          </div>
          {hud.ammoIcon && (
            <div
              className={`hud-ammo-chip${ammoBlinking ? ' ammo-blink' : ''}`}
              role="status"
              aria-label={
                hud.ammoIcon.count > 0
                  ? `Amunisi ${hud.ammoIcon.label}, jumlah ${hud.ammoIcon.count}${hud.ammoIcon.nextLabel ? `, berikutnya ${hud.ammoIcon.nextLabel}` : ''}`
                  : 'Amunisi kosong'
              }
            >
              <AmmoIcon kind={hud.ammoIcon.kind} />
              <span>{hud.ammoIcon.count > 0 ? `${hud.ammoIcon.label} ×${hud.ammoIcon.count}` : 'Amunisi ×0'}</span>
              {hud.ammoIcon.nextKind && hud.ammoIcon.nextKind !== 'none' && (
                <span className="hud-ammo-next" aria-hidden>
                  <AmmoIcon kind={hud.ammoIcon.nextKind} />
                </span>
              )}
            </div>
          )}
        </div>
        <div className="hud-right">
          <div className="hud-hearts" aria-label={`${hud.hearts} hati`}>
            {hud.batHeartWingPulse !== undefined && (
              <svg
                className={`hud-heart-wing${wingPulsing ? ' pulsing' : ''}`}
                width="20"
                height="16"
                viewBox="0 0 24 18"
                aria-hidden
                focusable="false"
              >
                <path d="M12 15 C6 13 2 9 1 3 C5 4 8 6 10 9 C9 6 10 3 12 1 C14 3 15 6 14 9 C16 6 19 4 23 3 C22 9 18 13 12 15 Z" fill="#c4b5fd" stroke="#0f172a" strokeWidth="1.1" strokeLinejoin="round" />
              </svg>
            )}
            {Array.from({ length: MAX_HEARTS }).map((_, i) => (
              <HeartIcon key={i} filled={i < hud.hearts} dim={hud.invulnerable} breaking={i === breakingHeart} draining={!!hud.drainLabel && i === hud.hearts - 1} />
            ))}
          </div>
          {hud.burningTrees && (
            <div
              className={`hud-burning-count${hud.burningTrees.count > 0 ? ' active' : ''}${hud.burningTrees.nearCharred ? ' near-charred' : ''}`}
              role="status"
              aria-label={`Pohon terbakar: ${hud.burningTrees.count} dari ${hud.burningTrees.total}`}
            >
              <svg className="hud-burning-tree-icon" width="11" height="13" viewBox="0 0 12 14" aria-hidden>
                <path d="M6 0 L10 6 H7.6 L11 10.5 H1 L4.4 6 H2 Z" fill={hud.burningTrees.count > 0 ? '#65a30d' : '#86efac'} />
                <rect x="5.2" y="10.5" width="1.6" height="3" fill="#92400e" />
                {hud.burningTrees.count > 0 && <path d="M6 1.2 C7.6 3.2 8.4 4.4 8.4 5.8 A2.4 2.4 0 0 1 3.6 5.8 C3.6 4.4 4.4 3.2 6 1.2 Z" fill="#f97316" />}
              </svg>
              Pohon terbakar: {hud.burningTrees.count}/{hud.burningTrees.total}
            </div>
          )}
          <div className={`hud-bar power${specialReady ? ' ready' : ''}${hud.powerShimmer ? ' shimmer' : ''}`} aria-label={`Power-Up ${Math.floor(hud.power)}%`}>
            <div className="hud-bar-fill power" style={{ width: `${hud.power}%` }} />
            {/* Golem saja (powerShimmer): meter melewati setengah,
                percikan kilau kecil naik dari meter */}
            {hud.powerShimmer && hud.power > 50 && (
              <>
                <span className="hud-power-spark s1" aria-hidden>✦</span>
                <span className="hud-power-spark s2" aria-hidden>✦</span>
                <span className="hud-power-spark s3" aria-hidden>✦</span>
              </>
            )}
          </div>
          <div className="hud-line hud-power-label">
            {hud.powerShimmer && specialReady && <span className="hud-power-star" aria-hidden>★ </span>}
            {specialReady ? `${hud.specialLabel} siap & tersimpan — ketuk 2x / Spasi` : `Power-Up ${Math.floor(hud.power)}% · tersimpan` }
          </div>
          {hud.drainLabel && (
            <div className="hud-drain" role="status" aria-label={hud.drainLabel}>
              <div className="hud-line hud-drain-label">{hud.drainLabel}</div>
              <div className="hud-bar drain" aria-hidden>
                <div className="hud-bar-fill drain" style={{ width: `${Math.max(0, Math.min(100, (hud.drain01 ?? 0) * 100))}%` }} />
              </div>
            </div>
          )}
          {hud.rewardLabel && <div className="hud-line hud-reward-label">{hud.rewardLabel}</div>}
          {hud.bonusLabel && (
            <>
              <div className="hud-bar bonus" aria-label={hud.bonusLabel}>
                <div className="hud-bar-fill bonus" style={{ width: `${Math.max(0, Math.min(100, hud.bonusPct ?? 0))}%` }} />
              </div>
              <div className="hud-line hud-bonus-label">{hud.bonusLabel}</div>
            </>
          )}
        </div>
        <button
          type="button"
          className="hud-pause"
          aria-label={paused ? 'Lanjut bermain' : 'Jeda'}
          onClick={onPause}
        >
          {paused ? '▶' : '❚❚'}
        </button>
      </div>
      {rewardBanner && (
        <div className="hud-reward-banner" role="status" aria-live="polite">
          {rewardBanner}
        </div>
      )}
      {hud.message && (
        <div className={`hud-message${hud.compactMessage ? ' compact' : ''}`} role="status">
          {hud.message}
        </div>
      )}
    </div>
  );
};

// Layar akhir sesi: cerita menang/kalah mengikuti Bagian 1; bebas menampilkan
// skor akhir, gelombang, durasi, bintang, dan status rekor.
export const EndOverlay: React.FC<{
  result: SessionResult;
  previousBest: number;
  menuLabel?: string;
  onRestart: () => void;
  onMenu: () => void;
}> = ({ result, previousBest, menuLabel = 'Kembali ke Menu', onRestart, onMenu }) => {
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
            {menuLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
