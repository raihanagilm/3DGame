import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { BattleCore } from './engine';
import { MAX_HEARTS, addPower } from './engine';
import { emitJuice } from './juice';
import { playSfx } from './sfx';
import { getCurrentSessionT } from './telemetry';

// Bola Hadiah bersama kelima mini game: bola bercahaya berpita dengan ikon
// hadiah yang terbaca dari warna/bentuknya. Melewatkannya tidak menghukum.

export type RewardKind = 'power' | 'heart' | 'speed' | 'double' | 'mystery';
export type ResolvedRewardKind = Exclude<RewardKind, 'mystery'>;

export const REWARD_COLORS: Record<RewardKind, string> = {
  power: '#22d3ee',
  heart: '#fb7185',
  speed: '#facc15',
  double: '#c084fc',
  mystery: '#f8fafc',
};

export const REWARD_LABELS: Record<ResolvedRewardKind, string> = {
  power: 'POWER-UP +15%',
  heart: '+1 HATI',
  speed: 'KECEPATAN 10 DTK',
  double: 'DOUBLE POIN 15 DTK',
};

export function nextRewardKind(): RewardKind {
  const r = Math.random();
  if (r < 0.3) return 'power';
  if (r < 0.5) return 'heart';
  if (r < 0.7) return 'speed';
  if (r < 0.9) return 'double';
  return 'mystery';
}

export function nextRewardDelay(): number {
  return 16 + Math.random() * 8;
}

/**
 * Bola Hadiah pertama dijamin muncul awal: permainan diam (Cyclops, Fire,
 * Golem) memunculkannya pada detik ke-8; permainan mengalir (Slime, Bat)
 * meluncurkannya lebih awal agar tiba di pemain sekitar detik 8-9.
 */
export const FIRST_REWARD_AT = 8;

/**
 * Lama Bola Hadiah terlihat sebelum lewat di permainan diam (Cyclops,
 * Fire): cukup panjang untuk disadari dan diambil pemain, tidak
 * kedaluwarsa diam-diam dalam hitungan detik. Golem memakai 8 detik
 * menyembul dari lubang (jauh di atas kepala 1,6 detik).
 */
export const REWARD_VISIBLE_SECONDS = 12;

/** Catat kemunculan Bola Hadiah untuk verifikasi probe/audit. */
export function noteRewardSpawn(game: string, t: number) {
  if (typeof window === 'undefined') return;
  (window as unknown as { __kebunRakaRewardSpawn?: { game: string; t: number } }).__kebunRakaRewardSpawn = {
    game,
    t: Number(t.toFixed(2)),
  };
}

// Spanduk pengumuman Bola Hadiah bersama kelima mini game: baris HUD
// literal "Bola Hadiah: <nama hadiah>" yang tampil jelas beberapa detik,
// terpisah dari pesan kejadian biasa agar tidak tertimpa pesan lain.
export interface RewardBanner { id: number; text: string }
let rewardBannerText: RewardBanner | null = null;
let rewardBannerSeq = 0;
let rewardBannerTimer: ReturnType<typeof setTimeout> | null = null;
const rewardBannerListeners = new Set<() => void>();

export function subscribeRewardBanner(listener: () => void): () => void {
  rewardBannerListeners.add(listener);
  return () => {
    rewardBannerListeners.delete(listener);
  };
}

export function getRewardBanner(): RewardBanner | null {
  return rewardBannerText;
}

// Hadiah + teks spanduk terakhir untuk overlay telemetri debug; tetap
// terbaca setelah spanduk HUD hilang sendiri. Stempel utama durasi sesi
// (jam permainan), jam dinding hanya pelengkap.
let lastRewardInfo: { label: string; banner: string; at: number; sessionT: number | null } | null = null;
export const getLastRewardInfo = () => lastRewardInfo;

/**
 * Awal sesi mini game baru: hadiah/spanduk terakhir sesi sebelumnya tidak
 * boleh muncul di overlay sesi ini (mis. pada durasi 0,00 detik).
 */
export function resetRewardSession() {
  lastRewardInfo = null;
  clearRewardBanner();
  if (typeof window !== 'undefined') {
    (window as unknown as { __kebunRakaLastReward?: string }).__kebunRakaLastReward = undefined;
    (window as unknown as { __kebunRakaLastRewardAt?: number }).__kebunRakaLastRewardAt = undefined;
    (window as unknown as { __kebunRakaRewardBanner?: string }).__kebunRakaRewardBanner = undefined;
    (window as unknown as { __kebunRakaRewardSpawn?: { game: string; t: number } }).__kebunRakaRewardSpawn = undefined;
  }
}

/** Bersihkan spanduk saat sesi berganti agar tidak terbawa ke game lain. */
export function clearRewardBanner() {
  if (rewardBannerTimer) clearTimeout(rewardBannerTimer);
  rewardBannerTimer = null;
  if (rewardBannerText !== null) {
    rewardBannerText = null;
    rewardBannerListeners.forEach((listener) => listener());
  }
}

function showRewardBanner(text: string) {
  rewardBannerSeq += 1;
  rewardBannerText = { id: rewardBannerSeq, text };
  if (typeof window !== 'undefined') {
    (window as unknown as { __kebunRakaRewardBanner?: string }).__kebunRakaRewardBanner = text;
  }
  rewardBannerListeners.forEach((listener) => listener());
  if (rewardBannerTimer) clearTimeout(rewardBannerTimer);
  rewardBannerTimer = setTimeout(() => {
    rewardBannerText = null;
    rewardBannerTimer = null;
    rewardBannerListeners.forEach((listener) => listener());
    // Cadangan pembersih saja: HUD menyembunyikan spanduk setelah
    // 5 detik waktu game, jadi di perangkat lambat spanduk tidak
    // kedaluwarsa oleh waktu dinding saat permainan membeku sesaat.
  }, 30000);
}

/** Beri hadiah, umumkan dengan teks melayang + bunyi khas. */
export function grantReward(
  core: BattleCore,
  kind: RewardKind,
  at: { x: number; y: number; z: number },
): ResolvedRewardKind {
  const resolved: ResolvedRewardKind =
    kind === 'mystery'
      ? (['power', 'heart', 'speed', 'double'] as ResolvedRewardKind[])[Math.floor(Math.random() * 4)] ?? 'power'
      : kind;
  if (resolved === 'power') addPower(core, 50);
  if (resolved === 'heart') core.hearts = Math.min(MAX_HEARTS, core.hearts + 1);
  if (resolved === 'speed') core.speedT = 10;
  if (resolved === 'double') core.doubleT = 15;
  playSfx('reward');
  lastRewardInfo = {
    label: kind === 'mystery' ? `? ${REWARD_LABELS[resolved]}` : REWARD_LABELS[resolved],
    banner: `Bola Hadiah: ${REWARD_LABELS[resolved]}`,
    at: Date.now(),
    sessionT: getCurrentSessionT(),
  };
  showRewardBanner(`Bola Hadiah: ${REWARD_LABELS[resolved]}`);
  if (typeof window !== 'undefined') {
    (window as unknown as { __kebunRakaLastReward?: string }).__kebunRakaLastReward =
      kind === 'mystery' ? `? ${REWARD_LABELS[resolved]}` : REWARD_LABELS[resolved];
    (window as unknown as { __kebunRakaLastRewardAt?: number }).__kebunRakaLastRewardAt = Date.now();
  }
  emitJuice({
    ...at,
    text: kind === 'mystery' ? `? ${REWARD_LABELS[resolved]}` : REWARD_LABELS[resolved],
    kind: 'gold',
    color: REWARD_COLORS[resolved],
  });
  return resolved;
}

export function tickRewards(core: BattleCore, dt: number) {
  core.speedT = Math.max(0, core.speedT - dt);
  core.doubleT = Math.max(0, core.doubleT - dt);
}

export const rewardScoreMultiplier = (core: BattleCore) => (core.doubleT > 0 ? 2 : 1);

/** Penanda tipis sisa waktu efek sesaat untuk HUD. */
export function rewardHudLabel(core: BattleCore): string | undefined {
  const parts: string[] = [];
  if (core.doubleT > 0) parts.push(`2x POIN ${Math.ceil(core.doubleT)} dtk`);
  if (core.speedT > 0) parts.push(`CEPAT ${Math.ceil(core.speedT)} dtk`);
  return parts.length ? parts.join(' · ') : undefined;
}

const IconSprite: React.FC<{ text: string; color: string }> = ({ text, color }) => {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      let fontPx = 76;
      ctx.font = `900 ${fontPx}px system-ui, sans-serif`;
      const tw = ctx.measureText(text).width;
      if (tw > 216) {
        fontPx = Math.max(34, Math.floor(fontPx * (216 / tw)));
        ctx.font = `900 ${fontPx}px system-ui, sans-serif`;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 12;
      ctx.strokeStyle = 'rgba(15,23,42,0.92)';
      ctx.strokeText(text, 128, 64);
      ctx.fillStyle = color;
      ctx.fillText(text, 128, 64);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [text, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={[0, 0.02, 0.34]} scale={[0.52, 0.35, 1]}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  );
};

/** Bola hadiah melayang: pita hadiah + ikon sesuai jenisnya. */
export const RewardBall: React.FC<{
  kind: RewardKind;
  position: [number, number, number];
  phase?: number;
  scale?: number;
}> = ({ kind, position, phase = 0, scale = 1 }) => {
  const color = REWARD_COLORS[kind];
  const bob = Math.sin(phase * 3.2 + position[0] * 2) * 0.07;
  return (
    <group position={[position[0], position[1] + bob, position[2]]} rotation={[0, phase * 1.6, 0]} scale={scale}>
      <mesh castShadow>
        <sphereGeometry args={[0.3, 24, 18]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.55} roughness={0.25} />
      </mesh>
      {/* Pita hadiah melingkari bola + simpul di atas */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.305, 0.045, 8, 28]} />
        <meshBasicMaterial color="#fff7ed" />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[0.305, 0.04, 8, 28]} />
        <meshBasicMaterial color="#f59e0b" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.13, 0.34, 0]} rotation={[0, 0, s * 0.7]}>
          <torusGeometry args={[0.11, 0.035, 8, 18]} />
          <meshBasicMaterial color="#f59e0b" />
        </mesh>
      ))}
      {/* Cincin halo di bawah agar terbaca sebagai hadiah, bukan bahaya */}
      <mesh position={[0, -0.42, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.3, 0.42, 28]} />
        <meshBasicMaterial color={color} transparent opacity={0.75} side={2} depthWrite={false} />
      </mesh>
      <pointLight color={color} intensity={1.1} distance={2.4} />
      {kind === 'power' && (
        <group position={[0, 0, 0.31]}>
          <mesh position={[0.04, 0.1, 0]} rotation={[0, 0, -0.45]}>
            <boxGeometry args={[0.09, 0.26, 0.03]} />
            <meshBasicMaterial color="#083344" />
          </mesh>
          <mesh position={[-0.04, -0.1, 0]} rotation={[0, 0, -0.45]}>
            <boxGeometry args={[0.09, 0.26, 0.03]} />
            <meshBasicMaterial color="#083344" />
          </mesh>
        </group>
      )}
      {kind === 'heart' && <IconSprite text="♥" color="#881337" />}
      {kind === 'speed' && <IconSprite text="»" color="#713f12" />}
      {kind === 'double' && <IconSprite text="2x" color="#581c87" />}
      {kind === 'mystery' && <IconSprite text="?" color="#0f172a" />}
    </group>
  );
};
