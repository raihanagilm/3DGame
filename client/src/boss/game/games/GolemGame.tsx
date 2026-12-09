import React, { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { FirstPersonView } from '../FirstPerson';
import { advanceRealtime, realDt } from '../feel';
import { GolemMonster } from '../../assets/monsters';
import { MiniGolem } from '../../../original-assets/monsters/minions/MiniGolem';
import {
GrandpaHammer,
MagmaBombDecoy,
QuakeShockwaveRing,
RockBurrowHole,
SpikedObsidianHelmet,
} from '../../assets/minigames/golem';
import type { BurrowOccupant } from '../../assets/minigames/golem';
import { RambutanTree } from '../../assets/resources';
import type { GameSceneProps } from '../GameShell';
import type { HudData } from '../Hud';
import { drainEvents } from '../hooks';
import { REF } from '../reference';
import { playSfx } from '../sfx';
import { JuiceLayer, emitJuice, emitScreenFx } from '../juice';
import { fmtDtk, publishDebug } from '../telemetry';
import { REWARD_LABELS, RewardBall, grantReward, FIRST_REWARD_AT, nextRewardDelay, nextRewardKind, noteRewardSpawn, rewardHudLabel, rewardScoreMultiplier, tickRewards, type RewardKind } from '../reward';
import {
addPower,
bossVisualState,
consumeSpecial,
createBoss,
createCore,
createScore,
damageBoss,
enrageIntensity,
gameConfig,
hitRaka,
isDefeated,
isEnraged,
isInvulnerable,
scoreResetStreak,
scoreSuccess,
starsForScore,
waveScale,
type BossState,
type BattleCore,
type ScoreState,
} from '../engine';

const CFG = gameConfig('golem');
// Referensi Whack-a-Mole: 6 lubang berjarak 2,4 unit tengah-ke-tengah,
// kepala muncul 1,6 -> 0,9 detik, spawn 1,2 -> 0,6 detik, maks 2 -> 3
// kepala bersamaan, Bintang Power-Up 3,25 detik tiap 9-14 detik.
// Kisi 3x3 = 9 lubang (permintaan pemain), terpusat mengisi bingkai HP.
const HOLES: Array<[number, number]> = [
  [-REF.golem.holeSpacing, -5.1],
  [0, -5.1],
  [REF.golem.holeSpacing, -5.1],
  [-REF.golem.holeSpacing, -2.5],
  [0, -2.5],
  [REF.golem.holeSpacing, -2.5],
  [-REF.golem.holeSpacing, 0.1],
  [0, 0.1],
  [REF.golem.holeSpacing, 0.1],
];
// Jangkar layar tiap lubang (nx, ny) dari proyeksi kamera atas FOV 56
// pada layar HP 390x844: titik tengah mulut lubang dan kepala menyembul.
// Kamera dimundurkan (eye y 16,2) agar kepala+bahu dari lubang kanan
// (dan palu di lubang kanan) tampil UTUH di bingkai aman HP: tepi luar
// bahu lubang depan-kanan kini di NDC x ~0,84, bukan melewati 1,0.
const HOLE_SCREEN: Array<[number, number]> = [
  [-0.52, -0.22],
  [0, -0.22],
  [0.52, -0.22],
  [-0.56, 0],
  [0, 0],
  [0.56, 0],
  [-0.6, 0.23],
  [0, 0.23],
  [0.6, 0.23],
];

type OccKind = 'golem' | 'helmetGolem' | 'miniGolem' | 'bomb' | 'powerup' | 'reward';
interface Occ {
  hole: number;
  kind: OccKind;
  t: number; // waktu sejak muncul
  dur: number; // lama nongol penuh
  emerge: number; // 0..1
  state: 'anticipate' | 'rising' | 'up' | 'falling';
  bonked?: boolean; // terpukul: gepeng lalu tenggelam
  spawnT: number; // stempel muncul (telemetri debug)
  helmetLiftT: number; // waktu helm terangkat (mengejek)
  rewardKind?: RewardKind;
  dents?: number;
  crossEyeT?: number;
  laughT?: number;
  shakeT?: number; // menggeleng pelan (visual saja)
  repeatHole?: boolean; // muncul lagi dari lubang yang sama berturut-turut (senyum lebar)
  helmetGlintT?: number; // kilau emas singkat di helm sesudah kena Palu Emas
  rubHead?: boolean; // kemunculan ini menggosok kepala (kena pukul 2x cepat di lubang sama sebelumnya)
  winkT?: number; // menutup satu mata sebentar saat pemain memukul lubang kosong
  dentGlintT?: number; // dent helm berkilau singkat sesudah pukulan kena
  helmetSpinT?: number; // helm berputar sesudah pukulan keras (visual saja)
  dizzyT?: number; // mata berputar pusing + bintang di atas helm (visual saja)
  startleEyeT?: number; // mata membesar kaget sesaat sesudah kena pukul (visual saja)
  spiralEyeT?: number; // mata berputar spiral sesudah kena Palu Emas (visual saja)
}

interface Sim {
  phase: number;
  t: number;
  status: 'playing' | 'won' | 'lost';
  ended: boolean;
  core: BattleCore;
  boss: BossState;
  score: ScoreState;
  wave: number;
  waveHits: number;
  waveQuota: number;
  cursor: number;
  occs: Occ[];
  peekHole: number; // lubang fake-out yang mengintip, -1 tidak ada
  peekT: number;
  spawnTimer: number;
  chargeT: number; // menahan pukulan 0..0.6+
  charging: boolean;
  chargeHole: number; // lubang terkunci sejak ketukan dimulai
  swingT: number; // -1 diam
  swingCharged: boolean;
  hitStreak: number;
  hitFlashT: number;
  hurtT: number;
  quakeT: number;
  stunT: number; // sisa waktu pusing free combo (jurus)
  stunHole: number;
  hammerX: number; // posisi palu dunia, meluncur mulus ke lubang target
  hammerZ: number;
  powerupTimer: number; // jadwal benda power-up emas berikutnya
  bonksSincePowerup: number;
  goldenT: number; // sisa bonus Palu Emas (detik), 0 = tidak aktif
  message: string;
  messageT: number;
  enrageAnnounced: boolean;
  rewardTimer: number;
  spawnCount: number;
  initialLogged: boolean;
  lastHead: string; // baris telemetri kepala tenggelam/ditebas terakhir
  headHitLog: string[]; // log hit kepala berstempel waktu (overlay debug)
  totalHeadHits: number; // semua kepala berhasil digebuk sesi ini (Golem + Mini + pusing)
  lastSpawnInterval: number; // interval spawn terjadwal terakhir (telemetri debug)
  lastTap: string; // ketukan terakhir: lubang + kena/meleset (telemetri debug)
  bonkFx: Array<{ hole: number; t: number; golden: boolean; sameCount?: number }>; // cincin debu + bintang bonk
  missFx: Array<{ hole: number; t: number }>; // debu pukulan meleset
  consecutiveHits: number; // kena kepala berturut-turut tanpa meleset (teks BERUNTUN, visual saja)
  swingHole: number; // lubang ayunan palu berjalan (bayangan + debu tindak lanjut)
  goldenShakeT: number; // getar layar sangat kecil saat Palu Emas kena
  goldenTransitionT: number; // transisi berkilau palu -> Palu Emas
  starBurstFx: Array<{ hole: number; t: number }>; // ledakan kilau bintang diambil
  holeIdle: number[]; // detik tiap lubang tidak dipakai (tangan batu menggaruk tepi lubang lama)
  dirtFx: Array<{ hole: number; t: number; seed: number }>; // bongkahan tanah saat kepala menyembul
  holeCracks: number[]; // retakan tepi lubang bertahan sampai penghuni berikutnya muncul (0 = tidak ada)
  idleT: number; // detik sejak pukulan terakhir (ketukan palu saat diam, visual saja)
  sinkFx: Array<{ hole: number; t: number }>;
  helmetDents: number; // dent helm tingkat boss/sesi: bertahan antar kemunculan sampai Golem kalah
  emptyMissStreak: number; // pukulan lubang kosong beruntun (pemicu geleng, visual saja)
  handprintFx: Array<{ hole: number; t: number }>; // bekas genggaman tangan batu di tepi lubang
  neighborVibeFx: Array<{ hole: number; t: number }>; // getaran kerikil lubang tetangga
  powerPulseT: number; // denyut emas lubang lain saat bintang Power-Up muncul
  powerPulseHole: number;
  goldenTrailFx: Array<{ hole: number; t: number; seed: number }>; // jejak bintang ayunan Palu Emas
  lastHeadHole: number; // lubang kepala terakhir muncul (deteksi kemunculan berulang)
  goldenFadeT: number; // kilau emas memudar sesudah Palu Emas habis
  starCelebrateT: number; // semua lubang berkilau samar saat bintang diambil
  wavePulseT: number; // denyut semua lubang saat transisi gelombang
  farewellT: number; // sisa pamitan akhir sesi sebelum layar hasil
  farewellHole: number;
  lastBonkHole: number; // lubang pukulan kena terakhir (deteksi 2x cepat, visual saja)
  lastBonkAt: number;
  rubPending: boolean[]; // lubang yang kemunculan berikutnya menggosok kepala
  ribbonT: number; // pusaran pita emas di gagang palu saat kombo mencapai 5
  centerDepth01: number; // lubang tengah tampak makin dalam (visual saja)
  rewardBurstFx: Array<{ hole: number; t: number }>; // ledakan palu mini Bola Hadiah diambil
  goldenEndFx: Array<{ x: number; z: number; t: number }>; // kilau Palu Emas pecah jatuh ke lantai
  crackStageSeen: number; // tahap retakan helm terakhir (pengumuman HELM RETAK!)
  waveWaveT: number; // Golem lubang tengah melambai sebelum gelombang berikutnya
  sameHoleHitHole: number; // pukulan kena beruntun di lubang yang sama (visual saja)
  sameHoleHitCount: number;
  patFx: Array<{ hole: number; t: number }>; // tangan batu menepuk tepi lubang pamit sesudah kena pukul
  duaGolemCd: number; // jeda pengumuman DUA GOLEM! agar sekali per kejadian
  combo10T: number; // kilau emas semua lubang saat kombo mencapai 10 (visual saja)
  pendingEnd: (() => void) | null;
}

const newSim = (): Sim => ({
  phase: 0,
  t: 0,
  status: 'playing',
  ended: false,
  core: createCore(),
  boss: createBoss(CFG.bossMaxHp),
  score: createScore(),
  wave: 1,
  waveHits: 0,
  waveQuota: 12,
  cursor: 4,
  // Kepala pertama sudah menyembul sejak detik pertama permainan.
  occs: [{ hole: 4, kind: 'golem', t: 0, dur: 1.6, emerge: 0, state: 'anticipate', helmetLiftT: -1, spawnT: 0 }],
  peekHole: -1,
  peekT: 0,
  spawnTimer: 0.45,
  chargeT: 0,
  charging: false,
  chargeHole: 4,
  swingT: -1,
  swingCharged: false,
  hitStreak: 0,
  hitFlashT: 0,
  hurtT: 0,
  quakeT: 0,
  stunT: 0,
  stunHole: -1,
  hammerX: 0,
  hammerZ: -2.5,
  powerupTimer: 10,
  bonksSincePowerup: 0,
  goldenT: 0,
  message: '',
  messageT: 0,
  enrageAnnounced: false,
  rewardTimer: FIRST_REWARD_AT,
  spawnCount: 1,
  initialLogged: false,
  lastHead: '',
  headHitLog: [],
  totalHeadHits: 0,
  lastSpawnInterval: 0,
  lastTap: '',
  bonkFx: [],
  missFx: [],
  consecutiveHits: 0,
  swingHole: 4,
  goldenShakeT: 0,
  goldenTransitionT: 0,
  starBurstFx: [],
  holeIdle: [0, 0, 0, 0, 0, 0, 0, 0, 0],
  dirtFx: [],
  holeCracks: [0, 0, 0, 0, 0, 0, 0, 0, 0],
  idleT: 0,
  sinkFx: [],
  helmetDents: 0,
  emptyMissStreak: 0,
  handprintFx: [],
  neighborVibeFx: [],
  powerPulseT: 0,
  powerPulseHole: -1,
  goldenTrailFx: [],
  lastHeadHole: 4,
  goldenFadeT: 0,
  starCelebrateT: 0,
  wavePulseT: 0,
  farewellT: 0,
  farewellHole: 4,
  lastBonkHole: -1,
  lastBonkAt: -99,
  rubPending: [false, false, false, false, false, false, false, false, false],
  ribbonT: 0,
  centerDepth01: 0,
  rewardBurstFx: [],
  goldenEndFx: [],
  crackStageSeen: 0,
  waveWaveT: 0,
  sameHoleHitHole: -1,
  sameHoleHitCount: 0,
  patFx: [],
  duaGolemCd: 0,
  combo10T: 0,
  pendingEnd: null,
});

export const GolemGame: React.FC<GameSceneProps> = ({ mode, paused, input, recoveredCount, onHud, onEnd }) => {
  const simRef = useRef<Sim | null>(null);
  if (!simRef.current) simRef.current = newSim();
  const sim = simRef.current;
  const [, setTick] = useState(0);
  const hudJson = useRef('');
  // Ikon palu kecil di samping skor HUD: bergetar sekali tiap pukulan
  // mengenai Golem. Dipasang dari berkas ini saja (HUD bersama tidak
  // diubah) dan dilepas saat permainan ditutup.
  useEffect(
    () => () => {
      document.getElementById('golem-hud-hammer')?.remove();
      document.getElementById('golem-hud-combo')?.remove();
      document.getElementById('golem-power-star')?.remove();
      const meter = document.querySelector<HTMLElement>('.hud-bar.power');
      if (meter) {
        meter.style.boxShadow = '';
        meter.style.filter = '';
      }
    },
    [],
  );
  // HUD kombo + meter Power-Up hampir penuh, dipasang dari berkas ini
  // saja (HUD bersama tidak diubah): penghitung pukulan kena beruntun
  // kecil di samping ikon palu (emas saat kombo 5 ke atas), dan saat
  // meter melewati 90% meter berdenyut emas pelan dengan ikon bintang
  // berkilau lebih terang tepat di atas meter. Keduanya kecil, tidak
  // melebar keluar bingkai aman HP/tablet, dan dilepas saat permainan
  // ditutup agar permainan lain tidak ikut berubah.
  function syncHudExtras() {
    if (typeof document === 'undefined') return;
    const line = document.querySelector('.hud-left .hud-strong');
    if (line) {
      let icon = document.getElementById('golem-hud-hammer');
      if (!icon) {
        icon = document.createElement('span');
        icon.id = 'golem-hud-hammer';
        icon.setAttribute('aria-hidden', 'true');
        icon.style.cssText =
          'display:inline-flex;width:16px;height:16px;margin:0 3px;vertical-align:-3px;pointer-events:none;flex:none;';
        icon.innerHTML =
          '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 10.5 L20 21" stroke="#b45309" stroke-width="3.2" stroke-linecap="round"/><rect x="2.5" y="3" width="13" height="7.5" rx="1.6" transform="rotate(-18 9 6.75)" fill="#78716c" stroke="#0f172a" stroke-width="1.3"/></svg>';
      }
      if (icon.parentElement !== line) {
        const first = line.firstChild;
        if (first?.nextSibling) line.insertBefore(icon, first.nextSibling);
        else line.appendChild(icon);
      }
      let combo = document.getElementById('golem-hud-combo');
      if (!combo) {
        combo = document.createElement('span');
        combo.id = 'golem-hud-combo';
        combo.setAttribute('aria-hidden', 'true');
      }
      if (combo.parentElement !== line || combo.previousSibling !== icon) {
        line.insertBefore(combo, icon.nextSibling);
      }
      const n = sim.consecutiveHits;
      const label = `x${n}`;
      if (combo.textContent !== label) combo.textContent = label;
      const gold = n >= 5;
      combo.style.cssText =
        'display:inline-flex;align-items:center;margin:0 4px 0 0;padding:0 5px;border-radius:999px;' +
        'font-size:11px;font-weight:900;line-height:16px;vertical-align:2px;pointer-events:none;flex:none;' +
        'white-space:nowrap;font-variant-numeric:tabular-nums;' +
        (gold
          ? 'color:#422006;background:rgba(250,204,21,.92);box-shadow:0 0 8px rgba(250,204,21,.85);'
          : 'color:#fef9c3;background:rgba(15,23,42,.45);box-shadow:inset 0 0 0 1px rgba(255,255,255,.3);');
    }
    const overlay = document.querySelector<HTMLElement>('.hud-overlay');
    const meter = document.querySelector<HTMLElement>('.hud-bar.power');
    let star = document.getElementById('golem-power-star');
    if (sim.core.power > 90 && overlay && meter) {
      if (!star) {
        star = document.createElement('span');
        star.id = 'golem-power-star';
        star.setAttribute('aria-hidden', 'true');
        star.textContent = '★';
        overlay.appendChild(star);
      }
      if (star.parentElement !== overlay) overlay.appendChild(star);
      const pulse = 0.5 + 0.5 * Math.sin(sim.phase * 3.4);
      const oRect = overlay.getBoundingClientRect();
      const mRect = meter.getBoundingClientRect();
      star.style.cssText =
        'position:absolute;pointer-events:none;z-index:6;line-height:1;' +
        `left:${(mRect.right - oRect.left - 7).toFixed(1)}px;top:${(mRect.top - oRect.top - 3).toFixed(1)}px;` +
        `font-size:${(14 + pulse * 4).toFixed(1)}px;color:#fde047;` +
        `text-shadow:0 0 ${(6 + pulse * 9).toFixed(1)}px rgba(250,204,21,.98),0 1px 2px rgba(0,0,0,.6);` +
        `transform:translate(-50%,-100%) rotate(${(pulse * 24 - 12).toFixed(1)}deg);opacity:${(0.82 + pulse * 0.18).toFixed(2)};`;
      meter.style.boxShadow =
        `0 0 ${(7 + pulse * 9).toFixed(1)}px rgba(250,204,21,${(0.5 + pulse * 0.45).toFixed(2)}), inset 0 0 0 1px rgba(253,224,71,.9)`;
      meter.style.filter = `brightness(${(1.12 + pulse * 0.28).toFixed(2)})`;
    } else {
      if (star) star.style.display = 'none';
      if (meter && meter.style.boxShadow) {
        meter.style.boxShadow = '';
        meter.style.filter = '';
      }
    }
  }
  function pulseHudHammer() {
    if (typeof document === 'undefined') return;
    const line = document.querySelector('.hud-left .hud-strong');
    if (!line) return;
    let icon = document.getElementById('golem-hud-hammer');
    if (!icon) {
      icon = document.createElement('span');
      icon.id = 'golem-hud-hammer';
      icon.setAttribute('aria-hidden', 'true');
      icon.style.cssText =
        'display:inline-flex;width:16px;height:16px;margin:0 3px;vertical-align:-3px;pointer-events:none;flex:none;';
      icon.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 10.5 L20 21" stroke="#b45309" stroke-width="3.2" stroke-linecap="round"/><rect x="2.5" y="3" width="13" height="7.5" rx="1.6" transform="rotate(-18 9 6.75)" fill="#78716c" stroke="#0f172a" stroke-width="1.3"/></svg>';
    }
    if (icon.parentElement !== line) {
      const first = line.firstChild;
      if (first?.nextSibling) line.insertBefore(icon, first.nextSibling);
      else line.appendChild(icon);
    }
    icon.animate(
      [
        { transform: 'rotate(0deg) translateY(0)' },
        { transform: 'rotate(-24deg) translateY(-2px)' },
        { transform: 'rotate(14deg) translateY(1px)' },
        { transform: 'rotate(-8deg) translateY(0)' },
        { transform: 'rotate(0deg) translateY(0)' },
      ],
      { duration: 340, easing: 'ease-out' },
    );
  }

  useFrame((_, rawDt) => {
    if (!paused) {
      sim.phase += realDt(rawDt);
      if (sim.status === 'playing') advanceRealtime(rawDt, (dt) => { if (sim.status === 'playing') step(dt); });
      // Pamitan akhir sesi: Golem melambai sebentar, baru layar hasil.
      if (sim.farewellT > 0) {
        sim.farewellT = Math.max(0, sim.farewellT - realDt(rawDt));
        if (sim.farewellT === 0 && sim.pendingEnd) {
          const send = sim.pendingEnd;
          sim.pendingEnd = null;
          send();
        }
      }
    }
    setTick((t) => t + 1);
    pushHud();
  });

  function hurt(msg: string) {
    if (hitRaka(sim.core, sim.t)) {
      playSfx('hurt');
      emitScreenFx('hurt');
      sim.hurtT = 0.35;
      // Bahaya yang jelas boleh mengurangi hati, tetapi Power-Up yang sudah
      // terkumpul tidak ikut hilang.
      scoreResetStreak(sim.score);
      sim.consecutiveHits = 0;
      sim.message = msg;
      sim.messageT = 2.2;
    }
  }

  // Kemajuan kesulitan 0..1: gelombang (bebas) / HP boss (cerita).
  function difficulty01(): number {
    if (mode === 'bebas') return Math.min(1, (sim.wave - 1) / 7);
    return 1 - sim.boss.hp / CFG.bossMaxHp;
  }
  const headUpSeconds = () =>
    REF.golem.headUpStart + (REF.golem.headUpEnd - REF.golem.headUpStart) * difficulty01();
  const spawnIntervalSeconds = () =>
    REF.golem.spawnIntervalStart +
    (REF.golem.spawnIntervalEnd - REF.golem.spawnIntervalStart) * difficulty01();
  const maxHeads = () => (difficulty01() < 0.35 ? REF.golem.maxHeadsStart : REF.golem.maxHeadsEnd);

  function logHead(event: string, occ: Occ) {
    if (typeof window === 'undefined') return;
    const w = window as unknown as { __kebunRakaGolemHeads?: Array<Record<string, unknown>> };
    if (!w.__kebunRakaGolemHeads) w.__kebunRakaGolemHeads = [];
    w.__kebunRakaGolemHeads.push({ t: Number(sim.t.toFixed(2)), at: Date.now(), event, kind: occ.kind, hole: occ.hole });
    if (w.__kebunRakaGolemHeads.length > 200) w.__kebunRakaGolemHeads.splice(0, 50);
  }

  // Catat tiap kepala yang BERHASIL digebuk (Golem, helm yang kena, Mini
  // Golem, Golem pusing jurus) dengan stempel waktu sesi + dinding, lubang,
  // dan skor sesudahnya. Bintang/Bola Hadiah/bom bukan kepala: tidak masuk
  // log ini dan tidak menambah penghitung kuota gelombang.
  function logHeadHit(kind: string, hole: number) {
    sim.totalHeadHits += 1;
    const wall = new Date();
    const pad = (v: number) => String(v).padStart(2, '0');
    const stamp = `${pad(wall.getHours())}:${pad(wall.getMinutes())}:${pad(wall.getSeconds())}`;
    sim.headHitLog.push(
      `Hit kepala sesi t=${fmtDtk(sim.t)} (dinding ${stamp}) lubang ${hole + 1} ${kind} skor ${sim.score.score.toLocaleString('id-ID')} · ${mode === 'bebas' ? `Kepala digebuk ${sim.waveHits}/${sim.waveQuota} (Golem + Mini)` : `HP boss ${Math.max(0, Math.ceil(sim.boss.hp))}`}`,
    );
    if (sim.headHitLog.length > 5) sim.headHitLog.splice(0, sim.headHitLog.length - 5);
    if (typeof window !== 'undefined') {
      const w = window as unknown as { __kebunRakaGolemHeadHits?: string[] };
      w.__kebunRakaGolemHeadHits = [...sim.headHitLog];
    }
  }

  function noteHoleUsed(hole: number) {
    sim.holeIdle[hole] = 0;
    sim.holeCracks[hole] = 0; // retakan lama hilang saat penghuni berikutnya muncul
    // Lubang tengah yang sering dipakai tampak sedikit lebih dalam
    // (gradasi gelap bertambah sangat pelan, visual saja).
    if (hole === 4) sim.centerDepth01 = Math.min(1, sim.centerDepth01 + 0.045);
  }

  function spawn() {
    const free = mode === 'bebas';
    const enraged = free ? sim.wave >= 4 : isEnraged(sim.boss);
    const headPresent = sim.occs.some((o) => o.kind === 'golem' || o.kind === 'helmetGolem' || o.kind === 'miniGolem');
    // Bola Hadiah yang sudah jatuh tempo (pertama: detik ke-8) dijamin
    // muncul pada spawn berikutnya: tidak terhalang batas slot bonus.
    const rewardDue = sim.rewardTimer <= 0 && !sim.occs.some((o) => o.kind === 'reward');
    // Slot bonus tidak boleh menghalangi kepala: tanpa kepala yang tampil,
    // spawn selalu lolos untuk memunculkan kepala berikutnya.
    if (!rewardDue && headPresent && sim.occs.length >= maxHeads() + 1) return; // +1 slot benda bonus
    const occupied = new Set(sim.occs.map((o) => o.hole));
    if (enraged && sim.peekHole < 0 && Math.random() < 0.3) {
      const empty = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((h) => !occupied.has(h));
      if (empty.length > 0) {
        sim.peekHole = empty[Math.floor(Math.random() * empty.length)] ?? 0;
        sim.peekT = 0.55;
        return;
      }
    }
    const empty = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((h) => !occupied.has(h) && h !== sim.peekHole);
    if (empty.length === 0) return;
    const hole = empty[Math.floor(Math.random() * empty.length)] ?? 0;
    const r = Math.random();
    let kind: OccKind = 'golem';
    const heads = sim.occs.filter((o) => o.kind !== 'powerup' && o.kind !== 'reward').length;
    // Detik-detik awal dijamin kepala Golem: 4 spawn pertama (dan selama
    // belum ada kepala tampil) bukan bom/bintang/Bola Hadiah.
    const earlyHeads = sim.spawnCount < 4 || !headPresent;
    if (rewardDue) {
      kind = 'reward';
      sim.rewardTimer = nextRewardDelay();
      noteRewardSpawn('golem', sim.t);
      sim.message = 'Bola Hadiah menyembul dari lubang — gebuk untuk mengambilnya!';
      sim.messageT = 2.2;
    } else if (!earlyHeads && sim.powerupTimer <= 0 && !sim.occs.some((o) => o.kind === 'powerup')) {
      kind = 'powerup';
      sim.powerupTimer =
        REF.golem.powerStarEveryMin +
        Math.random() * (REF.golem.powerStarEveryMax - REF.golem.powerStarEveryMin);
      sim.bonksSincePowerup = 0;
      sim.powerPulseT = 0.95;
      sim.powerPulseHole = hole;
    } else if (!earlyHeads && heads >= maxHeads()) {
      return;
    } else if (!earlyHeads && sim.t > 8 && r < 0.15) kind = 'bomb';
    else if (!earlyHeads && r < 0.35) kind = 'miniGolem';
    else if (!earlyHeads && enraged && r < 0.62) kind = 'helmetGolem';
    // Bola Hadiah menyembul 8 detik: cukup untuk disadari dan digebuk,
    // tidak tenggelam diam-diam sebelum sempat diambil.
    const dur = kind === 'powerup' ? REF.golem.powerStarUp : kind === 'reward' ? 8 : headUpSeconds();
    const isHeadKind = kind === 'golem' || kind === 'helmetGolem' || kind === 'miniGolem';
    const rubHead = isHeadKind && kind !== 'miniGolem' && (sim.rubPending[hole] ?? false);
    if (rubHead) sim.rubPending[hole] = false;
    const occ: Occ = {
      hole,
      kind,
      rubHead,
      repeatHole: isHeadKind && hole === sim.lastHeadHole,
      t: 0,
      dur,
      emerge: 0,
      state: 'anticipate',
      helmetLiftT: kind === 'helmetGolem' ? Math.min(1.0, dur * 0.62) : -1,
      spawnT: sim.t,
      rewardKind: kind === 'reward' ? nextRewardKind() : undefined,
    };
    sim.occs.push(occ);
    if (isHeadKind) sim.lastHeadHole = hole;
    noteHoleUsed(hole);
    sim.spawnCount += 1;
    logHead('muncul', occ);
  }

  // Bonus gebukan kena: +10 poin sungguhan + teks melayang besar
  // "KENA +10" di lubang yang kena, di atas angka skor/damage biasa.
  // Efek kena pukul: kilatan bintang + teks BONK (muat bingkai aman
  // lewat SafeFloatingText) + cincin debu dari tepi lubang.
  function bonkEffect(hole: number, x: number, y: number, z: number, golden: boolean) {
    // Kena pukul dua kali cepat di lubang yang sama: kemunculan berikutnya
    // dari lubang itu menggosok kepala sebentar (visual saja).
    if (hole === sim.lastBonkHole && sim.t - sim.lastBonkAt > 0 && sim.t - sim.lastBonkAt <= 5) {
      sim.rubPending[hole] = true;
    }
    sim.lastBonkHole = hole;
    sim.lastBonkAt = sim.t;
    if (hole === sim.sameHoleHitHole) sim.sameHoleHitCount += 1;
    else {
      sim.sameHoleHitHole = hole;
      sim.sameHoleHitCount = 1;
    }
    sim.bonkFx.push({ hole, t: 0, golden, sameCount: sim.sameHoleHitCount });
    pulseHudHammer(); // ikon palu di samping skor bergetar sekali
    sim.neighborVibeFx.push({ hole, t: 0 }); // kerikil lubang tetangga ikut bergetar
    sim.emptyMissStreak = 0;
    sim.holeCracks[hole] = 1 + (sim.totalHeadHits % 5); // retakan halus bertahan di tepi lubang
    emitJuice({ x, y: y + 0.35, z, text: 'BONK', kind: 'gold', color: '#fef08a', scale: 1.6, duration: 0.9 });
    // Hit beruntun tanpa meleset: teks kecil melayang di atas lubang.
    // SafeFloatingText menjepit + menyusutkan teks ke bingkai aman.
    sim.consecutiveHits += 1;
    // Kombo mencapai 5: pusaran pita emas singkat di gagang palu.
    if (sim.consecutiveHits === 5) sim.ribbonT = 0.95;
    // Kombo mencapai 10: semua lubang berkilau emas sekali serentak +
    // teks kecil melayang di atas arena. SafeFloatingText menjepit dan
    // menyusutkan teks ke bingkai aman HP/tablet agar muat utuh.
    if (sim.consecutiveHits === 10) {
      sim.combo10T = 1.45;
      emitJuice({ x: 0, y: 2.95, z: -2.5, text: 'KOMBO HEBAT!', kind: 'gold', color: '#fde047', scale: 1.0, duration: 1.35 });
    }
    if (sim.consecutiveHits >= 2) {
      emitJuice({
        x, y: y + 1.05, z,
        text: `BERUNTUN x${sim.consecutiveHits}`,
        kind: 'gold', color: '#a3e635', scale: 1.05, duration: 1.05,
      });
    }
    // Palu Emas kena: getar layar sangat kecil dan singkat.
    if (golden) sim.goldenShakeT = 0.16;
    return sim.sameHoleHitCount;
  }

  function kenaBonus(x: number, y: number, z: number) {
    sim.score.score += 10;
    // Angka +10 kecil emas melayang dari lubang; membesar sedikit saat
    // kombo beruntun tinggi. SafeFloatingText menjepitnya ke bingkai aman.
    const comboScale = Math.min(1.35, 0.82 + Math.max(0, sim.consecutiveHits - 1) * 0.09);
    emitJuice({ x, y: y + 0.55, z, text: '+10', kind: 'gold', color: '#fbbf24', scale: comboScale, duration: 0.95 });
  }

  // Dent helm disimpan di tingkat boss/sesi (bukan per kemunculan):
  // tiap pukulan kena menambah satu dan bertahan sampai Golem kalah.
  function addHelmetDent(hole: number) {
    sim.helmetDents += 1;
    if (sim.helmetDents === 5) {
      const [dx, dz] = HOLES[hole] ?? [0, -2.5];
      emitJuice({ x: dx, y: 2.45, z: dz, text: 'HELM PENYOK!', kind: 'gold', color: '#fde68a', scale: 0.95, duration: 1.15 });
    }
  }

  function bonk(charged: boolean) {
    if (sim.swingT >= 0) return;
    sim.idleT = 0;
    sim.swingT = 0;
    sim.swingHole = sim.cursor;
    // Ketukan terakhir untuk overlay debug; dianggap meleset sampai
    // terbukti kena penghuni lubang di bawah.
    sim.lastTap = `Ketukan terakhir: lubang ${sim.cursor + 1} — meleset, t=${fmtDtk(sim.t)}`;
    sim.swingCharged = charged;
    if (sim.goldenT > 0) sim.goldenTrailFx.push({ hole: sim.cursor, t: 0, seed: sim.t * 7 });
    const occ = sim.occs.find((o) => o.hole === sim.cursor) ?? (sim.goldenT > 0 ? sim.occs[0] : undefined);
    const golden = sim.goldenT > 0;
    const mult = golden ? 2 : 1;
    // Selama pusing jurus: gebuk bebas ke lubang Golem pusing.
    if (sim.stunT > 0) {
      addPower(sim.core, charged ? 15 : 10);
      playSfx(charged ? 'chargedBonk' : 'bonk');
      if (golden) playSfx('goldenClink');
      const [sx, sz] = HOLES[sim.stunHole] ?? [0, -2.5];
      if (mode === 'cerita') {
        const dmg = (charged ? 120 : 65) * mult;
        damageBoss(sim.boss, dmg);
        sim.hitFlashT = 0.15;
        emitJuice({ x: sx, y: 1, z: sz, text: `-${dmg}`, kind: 'rock' });
      } else {
        const gained = scoreSuccess(sim.score, (charged ? 90 : 50) * mult);
        sim.waveHits += 1;
        emitJuice({ x: sx, y: 1, z: sz, text: `+${gained}`, kind: golden ? 'gold' : 'rock' });
      }
      sim.lastTap = `Ketukan terakhir: lubang ${sim.stunHole + 1} — kena, t=${fmtDtk(sim.t)}`;
      addHelmetDent(sim.stunHole);
      bonkEffect(sim.stunHole, sx, 1.2, sz, golden);
      kenaBonus(sx, 1, sz);
      logHeadHit('golem-pusing', sim.stunHole);
      return;
    }
    const cursorCol = sim.cursor % 3;
    const cursorRow = Math.floor(sim.cursor / 3);
    const occCol = occ ? occ.hole % 3 : -9;
    const occRow = occ ? Math.floor(occ.hole / 3) : -9;
    const inGoldenArea = golden && occ?.kind !== 'bomb' && Math.abs(occCol - cursorCol) + Math.abs(occRow - cursorRow) <= 1;
    if (!occ || occ.state === 'falling' || occ.emerge < (golden ? 0.35 : 0.55) || (occ.hole !== sim.cursor && !inGoldenArea)) {
      // Meleset tidak mengurangi Power-Up dan tidak mengosongkan rentetan
      // skor; hanya penghitung teks BERUNTUN yang mulai dari awal lagi.
      sim.consecutiveHits = 0;
      const cursorEmpty = !sim.occs.some((o) => o.hole === sim.cursor && o.state !== 'falling');
      if (cursorEmpty) {
        sim.emptyMissStreak += 1;
        if (sim.emptyMissStreak >= 3) {
          sim.emptyMissStreak = 0;
          const watcher = sim.occs.find((o) => o.hole !== sim.cursor && (o.kind === 'golem' || o.kind === 'helmetGolem') && o.state !== 'falling' && o.state !== 'anticipate');
          if (watcher) watcher.shakeT = 0.95; // menggeleng pelan sekali, tanpa hukuman
        }
      } else {
        sim.emptyMissStreak = 0;
      }
      for (const o of sim.occs) if (o.hole !== sim.cursor && (o.kind === 'golem' || o.kind === 'helmetGolem' || o.kind === 'miniGolem') && o.state !== 'falling') o.laughT = 0.65;
      // Pukul lubang kosong: Golem di lubang lain menutup satu mata
      // sebentar seperti mengintip (visual saja).
      if (cursorEmpty) {
        const winker = sim.occs.find((o) => o.hole !== sim.cursor && (o.kind === 'golem' || o.kind === 'helmetGolem') && o.state !== 'falling' && o.state !== 'anticipate');
        if (winker) winker.winkT = 0.75;
      }
      playSfx('miss');
      sim.missFx.push({ hole: sim.cursor, t: 0 });
      sim.message = 'Meleset — Power-Up tetap tersimpan.';
      sim.messageT = 1.2;
      return;
    }
    sim.lastTap = `Ketukan terakhir: lubang ${occ.hole + 1} — kena, t=${fmtDtk(sim.t)}`;
    if (occ.kind === 'golem' || occ.kind === 'helmetGolem' || occ.kind === 'miniGolem') {
      sim.lastHead = `Kepala terakhir: lubang ${occ.hole + 1} ${occ.kind} muncul t=${fmtDtk(occ.spawnT)} ditebas t=${fmtDtk(sim.t)} durasi muncul ${fmtDtk(sim.t - occ.spawnT)}`;
    }
    if (occ.kind === 'reward') {
      const [rx, rz] = HOLES[occ.hole] ?? [0, -2.5];
      const kind = occ.rewardKind ?? 'mystery';
      sim.occs = sim.occs.filter((o) => o !== occ);
      playSfx(charged ? 'chargedBonk' : 'bonk');
      sim.rewardBurstFx.push({ hole: occ.hole, t: 0 }); // ledakan bintang palu mini
      const resolved = grantReward(sim.core, kind, { x: rx, y: 1.1, z: rz });
      sim.message = `Bola Hadiah: ${REWARD_LABELS[resolved]}`;
      sim.messageT = 2.2;
      return;
    }
    if (occ.kind === 'powerup') {
      const [px, pz] = HOLES[occ.hole] ?? [0, -2.5];
      sim.occs = sim.occs.filter((o) => o !== occ);
      sim.goldenT = 10;
      sim.goldenTransitionT = 0.55; // palu berubah lewat transisi berkilau
      sim.starBurstFx.push({ hole: occ.hole, t: 0 });
      sim.starCelebrateT = 0.95; // semua lubang berkilau emas samar serentak
      playSfx('powerup');
      emitScreenFx('special');
      emitJuice({ x: px, y: 1.05, z: pz, text: 'PALU EMAS!', kind: 'gold', color: '#fde68a', scale: 0.9, duration: 1.0 });
      if (mode === 'bebas') scoreSuccess(sim.score, 50);
      sim.message = 'Palu Emas aktif 10 detik! Skor/damage Bonk x2 dan area gebuk lebih besar.';
      sim.messageT = 2.6;
      return;
    }
    if (occ.kind === 'bomb') {
      const [bx, bz] = HOLES[occ.hole] ?? [0, -2.5];
      sim.occs = sim.occs.filter((o) => o !== occ);
      playSfx('bomb');
      emitJuice({ x: bx, y: 1.2, z: bz, text: 'LEDAKAN!', kind: 'fire', color: '#fdba74' });
      hurt('Bom Batu Magma meledak! -1 Hati');
      return;
    }
    if (occ.kind === 'miniGolem') {
      const [mx, mz] = HOLES[occ.hole] ?? [0, -2.5];
      occ.state = 'falling';
      occ.bonked = true;
      occ.startleEyeT = 0.5; // mata membesar kaget sesaat
      sim.patFx = sim.patFx.filter((fx) => fx.hole !== occ.hole);
      sim.patFx.push({ hole: occ.hole, t: 0 }); // tepukan pamit di tepi lubang
      if (golden) { occ.crossEyeT = 0.8; occ.spiralEyeT = 0.85; }
      if (bonkEffect(occ.hole, mx, 1.1, mz, golden) >= 3) occ.dizzyT = 0.95;
      if (golden || charged || sim.consecutiveHits >= 4) occ.helmetSpinT = 0.7;
      playSfx(charged ? 'chargedBonk' : 'bonk');
      if (golden) playSfx('goldenClink');
      emitJuice({ x: mx, y: 1.3, z: mz, text: '+9% POWER', kind: golden ? 'gold' : 'rock' });
      sim.bonksSincePowerup += 1;
      if (sim.bonksSincePowerup >= 8) sim.powerupTimer = Math.min(sim.powerupTimer, 0);
      addPower(sim.core, 30); // Mini Golem: +9% Power-Up tersimpan (skala lambat bersama)
      // Mini Golem adalah kepala yang berhasil digebuk: ikut menambah
      // penghitung "Kepala digebuk X/12" (sebelumnya hanya skor yang naik
      // sehingga penghitung tampak macet di 0/12).
      if (mode === 'bebas') {
        scoreSuccess(sim.score, 30 * mult);
        sim.waveHits += 1;
      }
      kenaBonus(mx, 1.3, mz);
      logHeadHit('miniGolem', occ.hole);
      sim.message = 'Mini Golem! Power-Up +9%';
      sim.messageT = 1.6;
      return;
    }
    if (occ.kind === 'helmetGolem') {
      const lifted = occ.helmetLiftT <= 0;
      if (!charged && !lifted) {
        const [hx, hz] = HOLES[occ.hole] ?? [0, -2.5];
        sim.occs = sim.occs.filter((o) => o !== occ);
        playSfx('helmetClang');
        emitJuice({ x: hx, y: 1.7, z: hz, text: 'MENTAL!', kind: 'crystal', color: '#e7e5e4' });
        hurt('Pukulan mental dari Helm Obsidian Berduri! -1 Hati. Pakai Charged Bonk atau tunggu helm terangkat.');
        return;
      }
      // Charged Bonk memecahkan helm; pukulan biasa saat helm terangkat juga kena.
    }
    // Kena Golem: setiap Bonk memberi progres nyata yang tersimpan.
    const [gx, gz] = HOLES[occ.hole] ?? [0, -2.5];
    const wasHelmet = occ.kind === 'helmetGolem';
    occ.state = 'falling';
    occ.bonked = true;
    occ.startleEyeT = 0.5; // mata membesar kaget sesaat lalu normal
    sim.patFx = sim.patFx.filter((fx) => fx.hole !== occ.hole);
    sim.patFx.push({ hole: occ.hole, t: 0 }); // tepukan pamit di tepi lubang
    addHelmetDent(occ.hole);
    occ.dentGlintT = 0.65; // dent helm berkilau singkat sesudah pukulan
    if (golden) { occ.crossEyeT = 0.8; occ.helmetGlintT = 0.75; occ.spiralEyeT = 0.85; }
    if (bonkEffect(occ.hole, gx, 1.6, gz, golden) >= 3) occ.dizzyT = 0.95;
    if (golden || charged || sim.consecutiveHits >= 4) occ.helmetSpinT = 0.7;
    playSfx(charged ? 'chargedBonk' : 'bonk');
    if (wasHelmet && charged) playSfx('helmetCrack');
    if (golden) playSfx('goldenClink');
    sim.hitStreak += 1;
    sim.bonksSincePowerup += 1;
    if (sim.bonksSincePowerup >= 8) sim.powerupTimer = Math.min(sim.powerupTimer, 0);
    addPower(sim.core, charged ? 30 : 20);
    if (mode === 'cerita') {
      const dmg = (charged ? 120 : 65) * mult;
      damageBoss(sim.boss, dmg);
      sim.hitFlashT = 0.15;
      emitJuice({ x: gx, y: 1.7, z: gz, text: `-${dmg}`, kind: golden ? 'gold' : 'rock' });
    } else {
      const gained = scoreSuccess(sim.score, (charged ? 90 : 50) * mult);
      sim.waveHits += 1;
      emitJuice({ x: gx, y: 1.7, z: gz, text: `+${gained}`, kind: golden ? 'gold' : 'rock' });
    }
    kenaBonus(gx, 1.7, gz);
    logHeadHit(wasHelmet ? 'helmetGolem' : 'golem', occ.hole);
  }

  function doSpecial() {
    if (!consumeSpecial(sim.core)) return;
    playSfx('special');
    playSfx('chargedBonk');
    emitScreenFx('special');
    emitJuice({ x: 0, y: 1.6, z: -2.4, text: 'GEMPA!', kind: 'rock', color: '#fde68a' });
    // Hantaman Gempa: Golem terlempar keluar penuh & pusing 4 detik.
    sim.quakeT = 0.001;
    sim.stunT = 4;
    sim.stunHole = Math.floor(Math.random() * 9);
    sim.occs = [];
    sim.message = 'Hantaman Gempa Penguras Lubang! Gebuk Golem pusing sepuasnya!';
    sim.messageT = 2.4;
  }

  function step(dt: number) {
    if (!sim.initialLogged) {
      sim.initialLogged = true;
      const first = sim.occs[0];
      if (first) logHead('muncul', first);
    }
    sim.t += dt;
    tickRewards(sim.core, dt);
    sim.score.doubleActive = sim.core.doubleT > 0;
    sim.rewardTimer = Math.max(0, sim.rewardTimer - dt);
    const free = mode === 'bebas';
    const enraged = free ? sim.wave >= 4 : isEnraged(sim.boss);
    if (enraged && !sim.enrageAnnounced) {
      sim.enrageAnnounced = true;
      playSfx('roar');
      emitScreenFx('enrage');
      sim.message = 'Golem Besar MARAH! Helm berduri dan fake-out makin sering!';
      sim.messageT = 2.6;
    }
    sim.hitFlashT = Math.max(0, sim.hitFlashT - dt);
    sim.hurtT = Math.max(0, sim.hurtT - dt);
    sim.messageT = Math.max(0, sim.messageT - dt);
    if (sim.messageT === 0) sim.message = '';
    if (sim.quakeT > 0) sim.quakeT = Math.min(1, sim.quakeT + dt * 1.6);
    if (sim.quakeT >= 1) sim.quakeT = 0;
    if (sim.swingT >= 0) {
      sim.swingT += dt;
      if (sim.swingT >= (sim.core.speedT > 0 ? 0.2 : 0.32)) sim.swingT = -1;
    }
    if (sim.stunT > 0) sim.stunT = Math.max(0, sim.stunT - dt);
    sim.powerupTimer = Math.max(0, sim.powerupTimer - dt);
    const goldenBefore = sim.goldenT;
    sim.goldenT = Math.max(0, sim.goldenT - dt);
    if (goldenBefore > 0 && sim.goldenT === 0) {
      // Palu Emas habis: kilau memudar bertahap + teks kecil di atas palu.
      sim.goldenFadeT = 0.85;
      sim.goldenEndFx.push({ x: sim.hammerX + 0.5, z: sim.hammerZ + 0.6, t: 0 });
      emitJuice({ x: sim.hammerX + 0.5, y: 3.0, z: sim.hammerZ + 0.6, text: 'PALU EMAS HABIS', kind: 'gold', color: '#fde68a', scale: 0.8, duration: 1.0 });
    }
    sim.goldenFadeT = Math.max(0, sim.goldenFadeT - dt);
    sim.starCelebrateT = Math.max(0, sim.starCelebrateT - dt);
    sim.wavePulseT = Math.max(0, sim.wavePulseT - dt);
    for (const fx of sim.bonkFx) fx.t += dt;
    sim.bonkFx = sim.bonkFx.filter((fx) => fx.t < 0.95);
    for (const fx of sim.missFx) fx.t += dt;
    sim.missFx = sim.missFx.filter((fx) => fx.t < 1.45);
    sim.ribbonT = Math.max(0, sim.ribbonT - dt);
    sim.goldenShakeT = Math.max(0, sim.goldenShakeT - dt);
    sim.goldenTransitionT = Math.max(0, sim.goldenTransitionT - dt);
    for (const fx of sim.starBurstFx) fx.t += dt;
    sim.starBurstFx = sim.starBurstFx.filter((fx) => fx.t < 0.65);
    for (const fx of sim.dirtFx) fx.t += dt;
    sim.dirtFx = sim.dirtFx.filter((fx) => fx.t < 0.75);
    for (const fx of sim.sinkFx) fx.t += dt;
    sim.sinkFx = sim.sinkFx.filter((fx) => fx.t < 1.1);
    for (const o of sim.occs) { o.laughT = Math.max(0, (o.laughT ?? 0) - dt); o.crossEyeT = Math.max(0, (o.crossEyeT ?? 0) - dt); o.shakeT = Math.max(0, (o.shakeT ?? 0) - dt); o.helmetGlintT = Math.max(0, (o.helmetGlintT ?? 0) - dt); o.winkT = Math.max(0, (o.winkT ?? 0) - dt); o.dentGlintT = Math.max(0, (o.dentGlintT ?? 0) - dt); o.helmetSpinT = Math.max(0, (o.helmetSpinT ?? 0) - dt); o.dizzyT = Math.max(0, (o.dizzyT ?? 0) - dt); o.startleEyeT = Math.max(0, (o.startleEyeT ?? 0) - dt); o.spiralEyeT = Math.max(0, (o.spiralEyeT ?? 0) - dt); }
    for (const fx of sim.rewardBurstFx) fx.t += dt;
    sim.rewardBurstFx = sim.rewardBurstFx.filter((fx) => fx.t < 0.8);
    for (const fx of sim.goldenEndFx) fx.t += dt;
    sim.goldenEndFx = sim.goldenEndFx.filter((fx) => fx.t < 1.0);
    sim.waveWaveT = Math.max(0, sim.waveWaveT - dt);
    for (const fx of sim.handprintFx) fx.t += dt;
    sim.handprintFx = sim.handprintFx.filter((fx) => fx.t < 2.4);
    for (const fx of sim.neighborVibeFx) fx.t += dt;
    sim.neighborVibeFx = sim.neighborVibeFx.filter((fx) => fx.t < 0.55);
    for (const fx of sim.goldenTrailFx) fx.t += dt;
    sim.goldenTrailFx = sim.goldenTrailFx.filter((fx) => fx.t < 0.7);
    for (const fx of sim.patFx) fx.t += dt;
    sim.patFx = sim.patFx.filter((fx) => fx.t < 0.95);
    sim.duaGolemCd = Math.max(0, sim.duaGolemCd - dt);
    sim.combo10T = Math.max(0, sim.combo10T - dt);
    sim.powerPulseT = Math.max(0, sim.powerPulseT - dt);
    sim.idleT = sim.charging || sim.swingT >= 0 ? 0 : sim.idleT + dt;
    for (let h = 0; h < 9; h += 1) {
      if (!sim.occs.some((o) => o.hole === h) && sim.peekHole !== h) {
        sim.holeIdle[h] = (sim.holeIdle[h] ?? 0) + dt;
      }
    }
    const hammerTarget = HOLES[sim.cursor] ?? HOLES[4] ?? [0, -2.5];
    const hammerK = 1 - Math.exp(-dt * 9);
    sim.hammerX += (hammerTarget[0] - sim.hammerX) * hammerK;
    sim.hammerZ += (hammerTarget[1] - sim.hammerZ) * hammerK;

    // Kursor lubang: panah/WASD + penunjuk.
    const take = (codes: string[]) => {
      let found = false;
      input.current.queue = input.current.queue.filter((c) => (codes.includes(c) ? ((found = true), false) : true));
      return found;
    };
    const col = sim.cursor % 3;
    const row = Math.floor(sim.cursor / 3);
    if (take(['ArrowLeft', 'KeyA'])) sim.cursor = row * 3 + Math.max(0, col - 1);
    if (take(['ArrowRight', 'KeyD'])) sim.cursor = row * 3 + Math.min(2, col + 1);
    if (take(['ArrowUp', 'KeyW'])) sim.cursor = Math.max(0, row - 1) * 3 + col;
    if (take(['ArrowDown', 'KeyS'])) sim.cursor = Math.min(2, row + 1) * 3 + col;
    if (input.current.pointer.down && !sim.charging) {
      // Ketuk langsung di lubang/kepala: pilih jangkar layar terdekat.
      const nx = input.current.pointer.nx;
      const ny = input.current.pointer.ny;
      let best = 0;
      let bestD = Infinity;
      HOLE_SCREEN.forEach(([ax, ay], i) => {
        const d = (nx - ax) * (nx - ax) + (ny - ay) * (ny - ay) * 2.6;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      sim.cursor = best;
    }

    // Pukulan: ketuk cepat langsung Bonk; tahan J / penunjuk untuk Charged
    // Bonk (0,6 dtk), lepas untuk memukul. Ketukan yang selesai sebelum
    // frame berikutnya tetap terdaftar.
    const pressed = drainEvents(input.current, ['KeyJ', 'PointerDown']);
    drainEvents(input.current, ['PointerUp']);
    const holding = input.current.keys.has('KeyJ') || input.current.pointer.down;
    if (pressed && !holding && sim.swingT < 0) {
      bonk(false);
    } else if (holding && sim.swingT < 0) {
      if (!sim.charging) sim.chargeHole = sim.cursor;
      sim.charging = true;
      sim.cursor = sim.chargeHole;
      sim.chargeT += dt;
    } else if (sim.charging && !holding) {
      bonk(sim.chargeT >= (sim.core.speedT > 0 ? 0.35 : 0.6));
      sim.charging = false;
      sim.chargeT = 0;
    }
    if (drainEvents(input.current, ['Space', 'KeyQ', 'DoubleTap'])) doSpecial();

    // Fake-out berlangsung.
    if (sim.peekT > 0) {
      sim.peekT -= dt;
      if (sim.peekT <= 0) {
        const adj = (sim.peekHole + (Math.random() < 0.5 ? 1 : 8)) % 9;
        sim.peekHole = -1;
        if (!sim.occs.some((o) => o.hole === adj)) {
          const rubHead = sim.rubPending[adj] ?? false;
          if (rubHead) sim.rubPending[adj] = false;
          sim.occs.push({ hole: adj, kind: 'golem', t: 0, dur: headUpSeconds(), emerge: 0, state: 'anticipate', helmetLiftT: -1, spawnT: sim.t, repeatHole: adj === sim.lastHeadHole, rubHead });
          sim.lastHeadHole = adj;
          noteHoleUsed(adj);
        }
      }
    }

    // Siklus penghuni lubang: spawn berkala 1,2 -> 0,6 detik sampai
    // maks 2 -> 3 kepala bersamaan (referensi Whack-a-Mole).
    if (sim.stunT <= 0) {
      // Tanpa kepala tampil, kepala berikutnya dijadwalkan segera —
      // bintang/Bola Hadiah/bom tidak menunda kemunculannya.
      if (!sim.occs.some((o) => o.kind === 'golem' || o.kind === 'helmetGolem' || o.kind === 'miniGolem')) {
        sim.spawnTimer = Math.min(sim.spawnTimer, 0.15);
      }
      sim.spawnTimer -= dt;
      if (sim.spawnTimer <= 0) {
        spawn();
        sim.lastSpawnInterval = spawnIntervalSeconds() * (0.9 + Math.random() * 0.2);
        sim.spawnTimer = sim.lastSpawnInterval;
      }
    }
    for (const occ of sim.occs) {
      occ.t += dt;
      if (occ.state === 'anticipate') {
        if (occ.t >= 0.45) {
          occ.state = 'rising';
          occ.t = 0;
          // Golem kedua menyembul selagi Golem pertama masih di atas
          // lubang: pengumuman melayang sekali per kejadian. Teks
          // bingkai-aman menyusut otomatis agar muat utuh di HP/tablet.
          if (
            (occ.kind === 'golem' || occ.kind === 'helmetGolem') &&
            sim.duaGolemCd <= 0
          ) {
            const other = sim.occs.find(
              (o) =>
                o !== occ &&
                (o.kind === 'golem' || o.kind === 'helmetGolem') &&
                (o.state === 'up' || (o.state === 'rising' && o.emerge > 0.45)),
            );
            if (other) {
              const [ax, az] = HOLES[occ.hole] ?? [0, -2.5];
              const [bx, bz] = HOLES[other.hole] ?? [0, -2.5];
              emitJuice({
                x: (ax + bx) / 2, y: 2.7, z: (az + bz) / 2,
                text: 'DUA GOLEM!', kind: 'gold', color: '#fde68a',
                scale: 1.05, duration: 1.25,
              });
              sim.duaGolemCd = 3;
            }
          }
          // Bongkahan tanah terlempar saat kepala menyembul (visual saja).
          if (occ.kind === 'golem' || occ.kind === 'helmetGolem' || occ.kind === 'miniGolem') {
            sim.dirtFx.push({ hole: occ.hole, t: 0, seed: sim.spawnCount + occ.hole * 3 });
          }
          if (occ.kind === 'golem' || occ.kind === 'helmetGolem') {
            const [popX, popZ] = HOLES[occ.hole] ?? [0, -2.5];
            emitJuice({ x: popX, y: 1.85, z: popZ, text: 'POP!', kind: 'gold', color: '#fef08a', scale: 0.7, duration: 0.7 });
          }
        }
      } else if (occ.state === 'rising') {
        occ.emerge = Math.min(1, occ.emerge + dt * 3.2);
        if (occ.emerge >= 1) occ.state = 'up';
      } else if (occ.state === 'up') {
        if (occ.helmetLiftT > 0) occ.helmetLiftT -= dt;
        if (occ.t >= occ.dur) {
          // Dibiarkan saja: kepala turun kembali tanpa mengurangi hati.
          occ.state = 'falling';
          logHead('tenggelam', occ);
          sim.lastHead = `Kepala tenggelam terakhir: lubang ${occ.hole + 1} ${occ.kind} muncul t=${fmtDtk(occ.spawnT)} tenggelam t=${fmtDtk(sim.t)} durasi muncul ${fmtDtk(sim.t - occ.spawnT)}`;
          if (occ.kind === 'reward') {
            sim.message = 'Bola Hadiah lewat — yang berikutnya menyusul!';
            sim.messageT = 2.2;
          }
        }
      } else {
        occ.emerge = Math.max(0, occ.emerge - dt * 3.4);
      }
    }
    for (const o of sim.occs) if (o.state === 'falling' && o.emerge <= 0 && o.bonked) sim.sinkFx.push({ hole: o.hole, t: 0 });
    for (const o of sim.occs) {
      if (o.state === 'falling' && o.emerge <= 0 && (o.kind === 'golem' || o.kind === 'helmetGolem' || o.kind === 'miniGolem')) {
        sim.handprintFx = sim.handprintFx.filter((fx) => fx.hole !== o.hole);
        sim.handprintFx.push({ hole: o.hole, t: 0 });
      }
    }
    sim.occs = sim.occs.filter((o) => !(o.state === 'falling' && o.emerge <= 0));
    if (free && sim.waveHits >= sim.waveQuota) {
      const bonus = 150 * sim.wave;
      sim.score.score += bonus * rewardScoreMultiplier(sim.core);
      sim.wave += 1;
      sim.waveHits = 0;
      sim.waveQuota = Math.round((10 + sim.wave * 2) * waveScale(sim.wave).density);
      sim.message = `Gelombang ${sim.wave - 1} selesai! Bonus +${bonus}. Lubang makin cepat!`;
      sim.messageT = 2.6;
      sim.wavePulseT = 1.1;
      sim.waveWaveT = 1.6; // Golem lubang tengah melambai sekali
      playSfx('wave');
      emitJuice({ x: 0, y: 1.8, z: -2.4, text: `GELOMBANG ${sim.wave}`, kind: 'rock', color: '#fef08a' });
    }

    // Retakan helm naik tahap: pengumuman kecil HELM RETAK! (teks
    // melayang bingkai-aman: menyusut otomatis, muat utuh di HP/tablet).
    {
      const hpFracStep = free
        ? 1 - sim.waveHits / Math.max(1, sim.waveQuota)
        : Math.max(0, sim.boss.hp / CFG.bossMaxHp);
      const stage =
        hpFracStep > 0.75 ? 0 : hpFracStep > 0.5 ? 1 : hpFracStep > 0.25 ? 2 : 3;
      if (stage > sim.crackStageSeen && stage > 0) {
        emitJuice({
          x: 0, y: 2.35, z: -2.5, text: 'HELM RETAK!', kind: 'gold',
          color: '#fdba74', scale: 0.72, duration: 1.15,
        });
      }
      sim.crackStageSeen = stage;
    }
    if (mode === 'cerita' && isDefeated(sim.boss)) finish('won');
    else if (sim.core.hearts <= 0) finish('lost');
  }

  function finish(kind: 'won' | 'lost') {
    if (sim.ended) return;
    playSfx(kind === 'won' ? 'win' : 'lose');
    sim.ended = true;
    sim.status = kind === 'won' ? 'won' : 'lost';
    const free = mode === 'bebas';
    const lastHead = [...sim.occs].reverse().find((o) => o.kind === 'golem' || o.kind === 'helmetGolem');
    sim.farewellHole = lastHead?.hole ?? (sim.stunT > 0 ? sim.stunHole : 4);
    sim.occs = [];
    sim.farewellT = 1.5;
    sim.pendingEnd = () => onEnd({
      gameId: 'golem',
      mode,
      hasil: kind === 'won' ? 'menang' : 'pingsan',
      sisaHati: sim.core.hearts,
      durasiDetik: sim.t,
      skorAkhir: free ? sim.score.score : 0,
      gelombang: free ? sim.wave : 0,
      bintang: free ? starsForScore(sim.score.score, CFG.starThresholds) : 0,
      rekorBaru: false,
    });
  }

  function pushHud() {
    publishDebug('golem', sim.t, [
      `Palu: lubang kursor ${sim.cursor + 1} · ayun ${sim.swingT >= 0 ? `t=${sim.swingT.toFixed(2)}` : 'diam'}${sim.goldenT > 0 ? ` · Palu Emas sisa ${fmtDtk(sim.goldenT)}` : ''}`,
      sim.lastSpawnInterval > 0 ? `Interval spawn terakhir: ${fmtDtk(sim.lastSpawnInterval)}` : 'Interval spawn terakhir: —',
      sim.lastTap || 'Ketukan terakhir: —',
      ...(sim.occs.length
        ? sim.occs.map((o) => `Lubang ${o.hole + 1} ${o.kind}: muncul t=${fmtDtk(o.spawnT)} tenggelam t=${fmtDtk(o.spawnT + o.dur)} durasi muncul ${fmtDtk(o.dur)} (${o.state})`)
        : ['Kepala aktif: tidak ada']),
      sim.lastHead || 'Kepala tenggelam terakhir: —',
      `Kepala digebuk gelombang ini: ${sim.waveHits}/${sim.waveQuota} · total sesi ${sim.totalHeadHits} (Golem + Mini + pusing; bintang/Bola Hadiah tidak dihitung)`,
      ...(sim.headHitLog.length ? sim.headHitLog : ['Hit kepala: belum ada']),
    ]);
    const free = mode === 'bebas';
    const hud: HudData = {
      mode,
      bossName: CFG.boss,
      bossHp: sim.boss.hp,
      bossMaxHp: CFG.bossMaxHp,
      hearts: sim.core.hearts,
      invulnerable: isInvulnerable(sim.core, sim.t),
      power: sim.core.power,
      specialLabel: 'Jurus: Hantaman Gempa',
      score: sim.score.score,
      multiplier: Math.min(5, 1 + Math.floor(sim.score.streak / 4)),
      streak: sim.score.streak,
      wave: sim.wave,
      elapsed: Math.floor(sim.t),
      bonusLabel: sim.goldenT > 0 ? `Palu Emas x2 · ${Math.ceil(sim.goldenT)} dtk` : undefined,
      bonusPct: sim.goldenT > 0 ? (sim.goldenT / 10) * 100 : undefined,
      rewardLabel: rewardHudLabel(sim.core),
      powerShimmer: true,
      message: sim.message,
      subInfo: free
        ? `Kepala digebuk ${sim.waveHits}/${sim.waveQuota} (Golem + Mini) • Kristal emas = Palu Emas x2 • Tanpa batas waktu`
        : `Bonk +6% Power • Charged +9% • Kristal emas = Palu Emas x2 • Jauhi bom/helm berduri`,
    };
    syncHudExtras();
    const json = JSON.stringify(hud);
    if (json !== hudJson.current) {
      hudJson.current = json;
      onHud(hud);
    }
  }

  const free = mode === 'bebas';
  const visual = bossVisualState(sim.boss, { hitFlash: sim.hitFlashT > 0, stunned: sim.stunT > 0 });
  const occByHole = new Map(sim.occs.map((o) => [o.hole, o]));
  const cursorPos = HOLES[sim.cursor] ?? HOLES[0] ?? [0, 0];
  const charge01 = sim.charging ? Math.min(1, sim.chargeT / 0.6) : 0;
  const swing01 = sim.swingT >= 0 ? Math.min(1, sim.swingT / 0.32) : 0;
  // Ayunan palu tiga fase: (a) antisipasi terangkat tinggi, (b) hantaman
  // cepat ke bawah, (c) menempel sebentar di lubang lalu terangkat lagi.
  const swingCurve = (t: number): number => {
    if (t < 0.22) return -0.32 * Math.sin((t / 0.22) * Math.PI * 0.5);
    if (t < 0.5) { const k = (t - 0.22) / 0.28; return -0.32 + 1.38 * k * k; }
    if (t < 0.68) return 1.06 - Math.sin(((t - 0.5) / 0.18) * Math.PI) * 0.03;
    const k = (t - 0.68) / 0.32;
    return 1.06 * (1 - k * k * (3 - 2 * k));
  };
  const strikeRaw = sim.swingT >= 0 ? swingCurve(swing01) : 0;
  const strike = Math.max(0, strikeRaw);
  const hammerLift = Math.max(0, -strikeRaw); // 0..0.32 fase antisipasi
  const missBounce = sim.missFx.length
    ? Math.sin(Math.min(1, (sim.missFx[sim.missFx.length - 1]?.t ?? 0) / 0.6) * Math.PI) * 0.34
    : 0;
  // Palu saat diam: sesudah ~3 detik tanpa memukul, ujung palu mengetuk
  // lantai dua kali pelan tiap ~2,8 detik (visual saja, tanpa hukuman).
  const idleTapCycle = sim.idleT > 3 && sim.idleT < 5.2 && sim.swingT < 0 && !sim.charging ? (sim.idleT - 3) % 2.8 : -1;
  const lean01 = sim.swingT < 0 && !sim.charging ? Math.max(0, Math.min(1, (sim.idleT - 5.2) / 0.9)) : 0;
  const idleTapDip = idleTapCycle >= 0
    ? Math.max(
        idleTapCycle < 0.24 ? Math.sin((idleTapCycle / 0.24) * Math.PI) : 0,
        idleTapCycle >= 0.38 && idleTapCycle < 0.62 ? Math.sin(((idleTapCycle - 0.38) / 0.24) * Math.PI) : 0,
      )
    : 0;
  const hammerY =
    2.7 + charge01 * 0.6 + hammerLift * 1.15 + Math.sin(sim.phase * 2.2) * 0.035 - strike * 1.45 + missBounce - idleTapDip * 0.62 - lean01 * 0.85;
  const specialGlint = sim.core.power >= 100 ? 0.4 + Math.sin(sim.phase * 5) * 0.18 : 0;
  const goldenBase =
    sim.goldenTransitionT > 0
      ? Math.min(1, 1 - sim.goldenTransitionT / 0.55)
      : Math.max(
          Math.max(0, Math.min(1, sim.goldenT / 0.6)),
          sim.goldenFadeT > 0 ? (sim.goldenFadeT / 0.85) * 0.75 : 0,
        );
  // Palu Emas hampir habis (<2,5 dtk): kilau berkedip pelan sebagai penanda.
  const golden01 =
    sim.goldenT > 0 && sim.goldenT < 2.5 && sim.goldenTransitionT <= 0
      ? goldenBase * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(sim.phase * 6.5)))
      : goldenBase;
  const hpFrac = free
    ? 1 - sim.waveHits / Math.max(1, sim.waveQuota)
    : Math.max(0, sim.boss.hp / CFG.bossMaxHp);
  const crackStage = hpFrac > 0.75 ? 0 : hpFrac > 0.5 ? 1 : hpFrac > 0.25 ? 2 : 3;
  const squint01 = Math.max(0, Math.min(1, (0.65 - hpFrac) / 0.65)); // mata makin menyipit
  const lowHpTilt = hpFrac < 0.6 ? (0.6 - hpFrac) * 0.45 : 0; // helm makin miring seiring nyawa berkurang

  return (
    <group>
      {(() => {
        const cyc = (sim.phase % 34) / 34;
        const cloudX = -7.5 + cyc * 15;
        const cloudO = Math.sin(Math.min(1, Math.max(0, cyc)) * Math.PI) * 0.13;
        return cloudO > 0.01 ? (
          <group position={[cloudX, 0.045, -2.6 + Math.sin(sim.phase * 0.03) * 0.7]}>
            {([[-1.4, 0, 1.9], [0, 0.5, 2.6], [1.5, -0.2, 2.0]] as Array<[number, number, number]>).map(([cx, cz, r], k) => (
              <mesh key={k} position={[cx, 0, cz]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.35, 0.8, 1]}>
                <circleGeometry args={[r, 26]} />
                <meshBasicMaterial color="#334155" transparent opacity={cloudO} depthWrite={false} />
              </mesh>
            ))}
          </group>
        ) : null;
      })()}
      
      
      
      
      
      
      
      
      
      
      
      
      
      {HOLES.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          
          {/* Lubang tengah sering dipakai: gradasi gelap makin dalam */}
          {i === 4 && sim.centerDepth01 > 0.02 &&
            [0.62, 0.46, 0.3].map((r, k) => (
              <mesh key={`center-depth-${k}`} position={[0, 0.045 + k * 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[r * (0.75 + sim.centerDepth01 * 0.35), 24]} />
                <meshBasicMaterial color="#1c1917" transparent opacity={(0.1 + k * 0.09) * sim.centerDepth01} depthWrite={false} />
              </mesh>
            ))}
          {/* Gundukan tanah membumbung sepersekian detik sebelum kepala
              menyembul, lalu rata kembali saat kepala naik */}
          {(() => {
            const o = occByHole.get(i);
            if (!o || (o.kind !== 'golem' && o.kind !== 'helmetGolem' && o.kind !== 'miniGolem')) return null;
            const mound01 =
              o.state === 'anticipate'
                ? Math.max(0, Math.min(1, (o.t - 0.12) / 0.33))
                : o.state === 'rising'
                  ? Math.max(0, 1 - o.emerge / 0.4)
                  : 0;
            if (mound01 <= 0.03) return null;
            const lift = Math.sin(mound01 * Math.PI * 0.5);
            return (
              <group>
                <mesh position={[0, 0.02 + lift * 0.1, 0]} scale={[1, 0.32 * lift + 0.05, 1]}>
                  <sphereGeometry args={[0.58, 18, 12]} />
                  <meshStandardMaterial color="#6b5844" roughness={1} />
                </mesh>
                <mesh position={[0.14, 0.05 + lift * 0.17, 0.1]} scale={[1, 0.4 * lift + 0.05, 1]}>
                  <sphereGeometry args={[0.34, 14, 10]} />
                  <meshStandardMaterial color="#7d6850" roughness={1} />
                </mesh>
                {[0.7, 2.5, 4.4].map((a, k) => (
                  <mesh
                    key={`mound-clod-${k}`}
                    position={[Math.cos(a + i) * 0.5, 0.1 + lift * (0.14 + (k % 2) * 0.07), Math.sin(a + i) * 0.5]}
                    rotation={[k, a, 0]}
                  >
                    <dodecahedronGeometry args={[0.055 + (k % 2) * 0.02, 0]} />
                    <meshStandardMaterial color="#8a7a68" roughness={1} />
                  </mesh>
                ))}
              </group>
            );
          })()}
          {/* Telegraf kemunculan berlapis: cincin debu kecil naik dari
              lubang tujuan sepersekian detik sebelum kepala menyembul,
              lalu menghilang saat kepala naik (timing tetap sama) */}
          {(() => {
            const o = occByHole.get(i);
            if (!o || (o.kind !== 'golem' && o.kind !== 'helmetGolem' && o.kind !== 'miniGolem')) return null;
            const ring01 =
              o.state === 'anticipate'
                ? Math.max(0, Math.min(1, (o.t - 0.1) / 0.35))
                : o.state === 'rising'
                  ? Math.max(0, 1 - o.emerge / 0.3)
                  : 0;
            if (ring01 <= 0.03) return null;
            const rise = o.state === 'anticipate' ? ring01 : 1;
            return (
              <group>
                <mesh position={[0, 0.14 + rise * 0.42, 0]} rotation={[-Math.PI / 2, 0, sim.phase * 1.6 + i]}>
                  <torusGeometry args={[0.34 + rise * 0.3, 0.045 + rise * 0.03, 8, 28]} />
                  <meshBasicMaterial color="#e7e5e4" transparent opacity={0.55 * Math.sin(Math.min(1, ring01) * Math.PI)} depthWrite={false} />
                </mesh>
                {[0, 1, 2, 3, 4, 5].map((k) => {
                  const a = (k / 6) * Math.PI * 2 + i * 0.8 + rise * 0.7;
                  return (
                    <mesh
                      key={`tele-ring-dust-${k}`}
                      position={[Math.cos(a) * (0.36 + rise * 0.3), 0.16 + rise * (0.4 + (k % 2) * 0.12), Math.sin(a) * (0.36 + rise * 0.3)]}
                    >
                      <sphereGeometry args={[0.055 + rise * 0.05, 8, 8]} />
                      <meshBasicMaterial color="#d6d3d1" transparent opacity={0.5 * Math.sin(Math.min(1, ring01) * Math.PI)} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            );
          })()}
          
          {/* Mata mengintip dari kegelapan sebelum kepala menyembul */}
          {occByHole.get(i)?.state === 'anticipate' &&
            (occByHole.get(i)?.t ?? 0) > 0.14 &&
            [-0.17, 0.17].map((ex, k) => (
              <mesh key={`peek-${k}`} position={[ex, 0.24, 0.12]}>
                <sphereGeometry args={[0.055, 10, 8]} />
                <meshBasicMaterial
                  color="#fb923c"
                  transparent
                  opacity={0.55 + Math.sin(sim.phase * 10 + k) * 0.3}
                  depthWrite={false}
                />
              </mesh>
            ))}
        </group>
      ))}
      {/* Bangun sesi: sebelum Golem pertama menyembul, kesembilan lubang
          "bangun" berurutan spiral dari lubang tengah, tiap lubang
          berdenyut sekali di tepinya (visual saja, timing
          gelombang/kemunculan tetap). */}
      {sim.t < 1.05 &&
        [4, 1, 2, 5, 8, 7, 6, 3, 0].map((h, order) => {
          const local = (sim.t - order * 0.045) / 0.42;
          if (local < 0 || local > 1) return null;
          const [hx, hz] = HOLES[h] ?? [0, -2.5];
          const puff = Math.sin(local * Math.PI);
          return (
            <group key={`wake-${h}`} position={[hx, 0, hz]}>
              <mesh position={[0, 0.12 + local * 0.16, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.24 + local * 0.42, 0.34 + local * 0.5, 24]} />
                <meshBasicMaterial color="#d6d3d1" transparent opacity={0.5 * puff} side={2} depthWrite={false} />
              </mesh>
            </group>
          );
        })}
      {/* Lubang lama tidak dipakai: tangan batu kecil sesekali menggaruk
          tepi lubang; hilang begitu penghuni muncul dari lubang itu. */}
      {HOLES.map(([x, z], i) => {
        const idle = sim.holeIdle[i] ?? 0;
        const occupied = occByHole.has(i) || sim.peekHole === i;
        if (occupied || idle < 6.5) return null;
        const scratchCyc = (sim.phase * 0.11 + i * 0.37) % 1;
        const scratch01 = scratchCyc < 0.16 ? Math.sin((scratchCyc / 0.16) * Math.PI) : 0;
        const rimA = 0.8 + i * 1.15;
        return (
          <group key={`idle-hole-${i}`} position={[x, 0, z]}>
            {scratch01 > 0.04 && (
              <group
                position={[
                  Math.cos(rimA) * 0.8 + Math.sin(sim.phase * 17 + i) * 0.09 * scratch01,
                  -0.06 + scratch01 * 0.2,
                  Math.sin(rimA) * 0.8 + Math.cos(sim.phase * 15 + i) * 0.05 * scratch01,
                ]}
                rotation={[0.3, -rimA, 0.25 * Math.sin(sim.phase * 17 + i)]}
                scale={0.5 + scratch01 * 0.5}
              >
                <mesh castShadow scale={[1, 0.72, 1.15]}>
                  <dodecahedronGeometry args={[0.15, 0]} />
                  <meshStandardMaterial color="#78716c" roughness={1} />
                </mesh>
                {[-0.1, 0, 0.1].map((fx, fi) => (
                  <mesh key={fi} position={[-0.13, 0.03 - Math.abs(fx) * 0.3, fx * 1.4]} rotation={[0, 0, 1.15 + Math.sin(sim.phase * 17 + fi) * 0.3]} castShadow>
                    <capsuleGeometry args={[0.034, 0.12, 3, 8]} />
                    <meshStandardMaterial color="#8a7a68" roughness={1} />
                  </mesh>
                ))}
              </group>
            )}
          </group>
        );
      })}
      {HOLES.map(([x, z], i) => {
        // Telegraf kemunculan: lubang tujuan bergetar halus sepersekian
        // detik sebelum kepala menyembul (timing kemunculan tetap sama).
        const tele = occByHole.get(i)?.state === 'anticipate' ? Math.min(1, (occByHole.get(i)?.t ?? 0) / 0.45) : 0;
        const jitter = tele > 0.35 ? (tele - 0.35) * 0.05 : 0;
        // Telegraf napas lubang: lubang tujuan mengembang-mengecil sangat
        // halus sekali seperti bernapas sepersekian detik sebelum kepala
        // menyembul (timing kemunculan tetap).
        const breath01 = tele > 0.35 ? Math.sin(((tele - 0.35) / 0.65) * Math.PI * 2) : 0;
        const holeScale = 1.2 * (1 + breath01 * 0.028);
        return (
        <group
          key={`hole-${i}`}
          position={[x + Math.sin(sim.phase * 55 + i * 3) * jitter, 0, z + Math.cos(sim.phase * 47 + i) * jitter]}
          scale={holeScale}
        >
          {/* 1-2 kerikil kecil melompat dari tepi lubang sesaat sebelum muncul */}
          {tele > 0.45 &&
            [0, 1].map((k) => {
              const hop = Math.sin(Math.min(1, (tele - 0.45) / 0.55) * Math.PI);
              const a = 0.9 + k * 2.4 + i;
              return (
                <mesh
                  key={`tele-pebble-${k}`}
                  position={[Math.cos(a) * 0.72, 0.1 + hop * (0.22 + k * 0.1), Math.sin(a) * 0.72]}
                  rotation={[sim.phase * 8 + k, a, 0]}
                >
                  <dodecahedronGeometry args={[0.045 + k * 0.015, 0]} />
                  <meshStandardMaterial color="#a8a29e" roughness={1} />
                </mesh>
              );
            })}
          <RockBurrowHole
            position={[0, 0, 0]}
            occupant={(occByHole.get(i)?.kind ?? 'none') as BurrowOccupant}
            emergeProgress={occByHole.get(i)?.emerge ?? 0}
            peekProgress={sim.peekHole === i ? Math.min(1, sim.peekT * 2.4) : 0}
            anticipation={
              occByHole.get(i)?.state === 'anticipate'
                ? Math.min(1, (occByHole.get(i)?.t ?? 0) / 0.45)
                : 0
            }
            phase={sim.phase}
          />
        </group>
        );
      })}
      {/* Retakan halus tepi lubang bertahan sampai penghuni berikutnya muncul */}
      {HOLES.map(([x, z], i) =>
        (sim.holeCracks[i] ?? 0) > 0 ? (
          <group key={`persist-crack-${i}`} position={[x, 0, z]}>
            {[0.5, 1.7, 3.0, 4.4].map((a, k) => {
              const len = 0.42 + ((k + (sim.holeCracks[i] ?? 0)) % 3) * 0.14;
              const ang = a + (sim.holeCracks[i] ?? 0) * 0.7;
              return (
                <mesh
                  key={k}
                  position={[Math.cos(ang) * (0.72 + len / 2), 0.072, Math.sin(ang) * (0.72 + len / 2)]}
                  rotation={[-Math.PI / 2, 0, -ang]}
                >
                  <planeGeometry args={[len, 0.03]} />
                  <meshBasicMaterial color="#292524" transparent opacity={0.5} side={2} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        ) : null,
      )}
      {/* Bongkahan tanah terlempar saat kepala menyembul, lalu jatuh memudar */}
      {sim.dirtFx.map((fx, fi) => {
        const [fxX, fxZ] = HOLES[fx.hole] ?? [0, -2.5];
        const p01 = Math.min(1, fx.t / 0.75);
        return (
          <group key={`dirt-${fi}`} position={[fxX, 0, fxZ]}>
            {[0, 1, 2].map((k) => {
              const a = fx.seed + k * 2.15;
              const dist = 0.25 + p01 * (0.5 + (k % 2) * 0.22);
              return (
                <mesh
                  key={k}
                  position={[
                    Math.cos(a) * dist,
                    0.35 + Math.sin(p01 * Math.PI) * (0.75 + k * 0.16) - p01 * 0.3,
                    Math.sin(a) * dist,
                  ]}
                  rotation={[fx.t * 7 + k, a, fx.t * 5]}
                >
                  <dodecahedronGeometry args={[0.075 + (k % 2) * 0.03, 0]} />
                  <meshStandardMaterial color={k === 1 ? '#57534e' : '#78716c'} roughness={1} transparent opacity={1 - p01 * 0.9} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Bekas genggaman tangan batu samar di tepi lubang yang baru dipakai */}
      {sim.handprintFx.map((fx, fi) => {
        const [fxX, fxZ] = HOLES[fx.hole] ?? [0, -2.5];
        const fade = Math.max(0, 1 - fx.t / 2.4);
        return (
          <group key={`handprint-${fi}`} position={[fxX, 0, fxZ]}>
            {[-1, 1].map((side) => (
              <group key={side} position={[side * 0.72, 0.085, 0.45]} rotation={[-Math.PI / 2, 0, side * 0.5]}>
                <mesh scale={[1, 1.25, 1]}>
                  <circleGeometry args={[0.17, 16]} />
                  <meshBasicMaterial color="#292524" transparent opacity={0.34 * fade} depthWrite={false} />
                </mesh>
                {[-0.11, 0, 0.11].map((fx2, k) => (
                  <mesh key={k} position={[fx2, 0.24, 0]} scale={[1, 1.9, 1]}>
                    <circleGeometry args={[0.045, 10]} />
                    <meshBasicMaterial color="#292524" transparent opacity={0.3 * fade} depthWrite={false} />
                  </mesh>
                ))}
              </group>
            ))}
          </group>
        );
      })}
      {/* Getaran merambat: kerikil tepi lubang tetangga bergetar sebentar */}
      {sim.neighborVibeFx.map((fx, fi) => {
        const col = fx.hole % 3;
        const row = Math.floor(fx.hole / 3);
        const decay = Math.max(0, 1 - fx.t / 0.55);
        return (
          <group key={`vibe-${fi}`}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8]
              .filter((h) => h !== fx.hole && Math.abs((h % 3) - col) <= 1 && Math.abs(Math.floor(h / 3) - row) <= 1)
              .map((h) => {
                const [hx, hz] = HOLES[h] ?? [0, -2.5];
                return [0.7, 2.8, 5.0].map((a, k) => (
                  <mesh
                    key={`${h}-${k}`}
                    position={[
                      hx + Math.cos(a + h) * 0.98 + Math.sin(sim.phase * 70 + h * 3 + k) * 0.028 * decay,
                      0.07 + Math.abs(Math.sin(sim.phase * 55 + k * 2 + h)) * 0.05 * decay,
                      hz + Math.sin(a + h) * 0.98,
                    ]}
                    rotation={[k, a, 0]}
                  >
                    <dodecahedronGeometry args={[0.055 + (k % 2) * 0.02, 0]} />
                    <meshStandardMaterial color="#a8a29e" roughness={1} />
                  </mesh>
                ));
              })}
          </group>
        );
      })}
      {/* Panggilan bintang Power-Up: lubang lain berdenyut emas sangat samar */}
      {sim.powerPulseT > 0 &&
        HOLES.map(([hx, hz], h) =>
          h === sim.powerPulseHole ? null : (
            <mesh key={`power-pulse-${h}`} position={[hx, 0.1, hz]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.78, 0.94, 32]} />
              <meshBasicMaterial
                color="#facc15"
                transparent
                opacity={0.28 * Math.sin(Math.min(1, sim.powerPulseT / 0.95) * Math.PI)}
                side={2}
                depthWrite={false}
              />
            </mesh>
          ),
        )}
      {/* Jejak bintang kecil ayunan Palu Emas, cepat memudar */}
      {sim.goldenTrailFx.map((fx, fi) => {
        const [fxX, fxZ] = HOLES[fx.hole] ?? [0, -2.5];
        return (
          <group key={`golden-trail-${fi}`}>
            {[0, 1, 2, 3, 4, 5, 6].map((k) => {
              const age = fx.t - k * 0.045;
              if (age < 0) return null;
              const fade = Math.max(0, 1 - age / 0.5);
              const a = fx.seed + k * 0.55;
              return (
                <mesh
                  key={k}
                  position={[
                    fxX + 0.5 + Math.cos(a) * (0.35 + k * 0.13),
                    2.55 - k * 0.24 + Math.sin(a) * 0.14,
                    fxZ + 0.55 + Math.sin(a) * 0.3,
                  ]}
                  rotation={[0, sim.phase * 9 + k, 0]}
                >
                  <octahedronGeometry args={[0.055 * fade + 0.012, 0]} />
                  <meshBasicMaterial color="#fde68a" transparent opacity={0.95 * fade} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Cincin kursor target; membesar & menghijau saat Charged Bonk penuh */}
      <mesh position={[cursorPos[0], 0.06, cursorPos[1]]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry
          args={[
            0.68 + (sim.goldenT > 0 ? 0.2 : 0) + (sim.charging ? Math.min(1, sim.chargeT / 0.6) * 0.16 : 0),
            0.82 + (sim.goldenT > 0 ? 0.2 : 0) + (sim.charging ? Math.min(1, sim.chargeT / 0.6) * 0.16 : 0),
            28,
          ]}
        />
        <meshBasicMaterial
          color={sim.goldenT > 0 ? '#facc15' : sim.charging && sim.chargeT >= 0.6 ? '#22c55e' : '#f97316'}
          transparent
          opacity={0.9}
          side={2}
          depthWrite={false}
        />
      </mesh>
      {sim.occs.map((occ) => {
        const occHolePos = HOLES[occ.hole] ?? [0, -2.5];
        const isHead = occ.kind === 'golem' || occ.kind === 'helmetGolem' || occ.kind === 'miniGolem';
        const pulse = 0.5 + 0.5 * Math.sin(sim.phase * 6);
        return (
          <group key={`${occ.hole}-${occ.kind}`}>
            
            {/* Cincin sorot berdenyut di lubang kepala aktif: pemain
                langsung tahu lubang mana yang harus diketuk. */}
            {isHead && occ.state !== 'falling' && occ.state !== 'anticipate' && (
              <mesh position={[occHolePos[0], 0.09, occHolePos[1]]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.94 + pulse * 0.16, 1.12 + pulse * 0.16, 36]} />
                <meshBasicMaterial color="#a3e635" transparent opacity={0.7 + pulse * 0.3} side={2} depthWrite={false} />
              </mesh>
            )}
            {(occ.kind === 'golem' || occ.kind === 'helmetGolem') &&
              occ.state !== 'anticipate' &&
              (() => {
                // Squash-and-stretch: tertekan lalu melenting saat
                // menyembul; gepeng sesaat sesudah terpukul.
                const e = occ.emerge;
                const squash = Math.sin(Math.min(1, e) * Math.PI);
                const flat = occ.bonked ? 0.55 : 1;
                const sy = (1 - 0.18 * (1 - e) + 0.2 * squash) * flat;
                const sxz = (1 + 0.14 * (1 - e) - 0.07 * squash) * (occ.bonked ? 1.18 : 1);
                // Mata berkedip sekali sesaat sesudah muncul penuh.
                const blink =
                  occ.state === 'up' && occ.t > 0.15 && occ.t < 0.45
                    ? Math.sin(((occ.t - 0.15) / 0.3) * Math.PI)
                    : occ.state === 'falling'
                      ? Math.min(1, (1 - occ.emerge) * 1.6)
                      : 0;
                // Nyawa rendah: sesekali kepala sedikit oleng saat
                // menyembul lalu tegak kembali (visual saja).
                const wobble =
                  hpFrac < 0.35 &&
                  occ.state !== 'falling' &&
                  (occ.hole + Math.floor(occ.spawnT)) % 2 === 0
                    ? Math.sin(Math.min(1, occ.t / 1.1) * Math.PI * 2.2) *
                      0.09 *
                      Math.max(0, 1 - occ.t / 1.1) *
                      occ.emerge
                    : 0;
                return (
                  <group position={[occHolePos[0], (occ.laughT??0)>0 ? Math.abs(Math.sin(sim.phase*22))*0.07*((occ.laughT??0)/0.65) : 0, occHolePos[1]]}
                    rotation={[0, (occ.state==='rising' ? (1-e)*0.55+Math.sin(e*Math.PI*3)*0.08 : occ.state==='falling'&&occ.bonked ? (1-e)*0.6 : 0) + ((occ.shakeT ?? 0) > 0 ? Math.sin((0.95 - (occ.shakeT ?? 0)) * 11) * 0.22 * Math.min(1, (occ.shakeT ?? 0) / 0.5) : 0), ((occ.laughT??0)>0?Math.sin(sim.phase*22)*0.07*((occ.laughT??0)/0.65):0)+(occ.state==='rising'?Math.sin(e*Math.PI*4)*0.045:0)+wobble]}
                    scale={[sxz, sy, sxz]}>
                    <GolemMonster
                      position={[0, 0.02, 0]}
                      phase={sim.phase}
                      emergeProgress={hpFrac<0.35&&occ.state==='rising'?Math.pow(occ.emerge,1.35):occ.emerge}
                      combatState={visual}
                      enrageIntensity={free ? 0 : enrageIntensity(sim.boss)}
                      isFriendly={false}
                      scale={1.05}
                    />
                    {(blink > 0.05 || squint01 > 0.08) &&
                      [-0.17, 0.17].map((ex, i) => (
                        <mesh
                          key={i}
                          position={[ex, 1.68, 0.44]}
                          rotation={[0, 0, (i === 0 ? -1 : 1) * squint01 * 0.38]}
                          scale={[1, Math.max(blink, squint01 * 0.8), 1]}
                        >
                          <boxGeometry args={[0.2, 0.14, 0.05]} />
                          <meshStandardMaterial color="#57534e" roughness={1} />
                        </mesh>
                      ))}
                    {/* Mata melirik kiri-kanan sekali sebelum menetap */}
                    {occ.state==='up'&&occ.t<0.85&&[-0.17,0.17].map((ex,i)=>(
                      <mesh key={`glance-${i}`} position={[ex+Math.sin(Math.min(1,occ.t/0.85)*Math.PI*2)*0.07,1.68,0.47]}>
                        <sphereGeometry args={[0.045,10,8]} /><meshBasicMaterial color="#fb923c"/></mesh>))}
                    {/* Mata menyilang sesudah Palu Emas */}
                    {(occ.crossEyeT??0)>0&&[-0.17,0.17].map((ex,i)=>(
                      <group key={`cross-${i}`} position={[ex,1.68,0.48]}>
                        {[0.7,-0.7].map((r,k)=>(<mesh key={k} rotation={[0,0,r]}><boxGeometry args={[0.16,0.035,0.03]} /><meshBasicMaterial color="#1c1917"/></mesh>))}
                      </group>))}
                    {/* Pupil menatap posisi palu; mata membesar kaget saat palu mendekat */}
                    {(occ.crossEyeT ?? 0) <= 0 && (occ.state !== 'falling' || (occ.startleEyeT ?? 0) > 0) && (() => {
                      const dxH = sim.hammerX + 0.5 - occHolePos[0];
                      const dzH = sim.hammerZ + 0.6 - occHolePos[1];
                      const distH = Math.hypot(dxH, dzH);
                      const startle = Math.max(0, Math.min(1, (2.1 - distH) / 1.5));
                      let lookX = Math.max(-0.065, Math.min(0.065, dxH * 0.035));
                      let lookY = Math.max(-0.045, Math.min(0.045, -dzH * 0.02));
                      // Bintang Power-Up ada: mata Golem yang sedang muncul
                      // melirik sebentar ke arah bintang lalu kembali.
                      const starOcc = sim.occs.find((o) => o.kind === 'powerup' && o.state !== 'falling');
                      if (starOcc && starOcc.hole !== occ.hole) {
                        const glance01 = Math.sin(Math.min(1, Math.max(0, (sim.phase % 3.4) / 1.1)) * Math.PI);
                        const [stX, stZ] = HOLES[starOcc.hole] ?? occHolePos;
                        const toStarX = Math.max(-0.07, Math.min(0.07, (stX - occHolePos[0]) * 0.04));
                        const toStarY = Math.max(-0.04, Math.min(0.05, (occHolePos[1] - stZ) * 0.018 + 0.03));
                        lookX = lookX * (1 - glance01) + toStarX * glance01;
                        lookY = lookY * (1 - glance01) + toStarY * glance01;
                      }
                      // Kena pukul: mata membesar sesaat seperti kaget lalu normal
                      const bonkStartle =
                        (occ.startleEyeT ?? 0) > 0
                          ? Math.sin(Math.min(1, (0.5 - (occ.startleEyeT ?? 0)) / 0.42) * Math.PI) * 0.95
                          : 0;
                      const eyeScale = (1 + startle * 0.75 + bonkStartle) * Math.min(1, Math.max(occ.emerge, bonkStartle > 0 ? 0.75 : 0) * 1.6);
                      if (eyeScale <= 0.05) return null;
                      return [-0.16, 0.16].map((ex, i) => (
                        <group key={`pupil-${i}`} position={[ex, 1.9, 0.4]} scale={eyeScale}>
                          <mesh scale={[1, 0.82, 0.4]}>
                            <sphereGeometry args={[0.085, 12, 10]} />
                            <meshBasicMaterial color="#fff7ed" />
                          </mesh>
                          <mesh position={[lookX / Math.max(0.4, eyeScale), lookY / Math.max(0.4, eyeScale), 0.035]}>
                            <sphereGeometry args={[0.04, 10, 8]} />
                            <meshBasicMaterial color="#1c1917" />
                          </mesh>
                        </group>
                      ));
                    })()}
                    {/* Muncul lagi dari lubang yang sama: senyum lebar + mata berbinar sebentar */}
                    {occ.repeatHole && occ.state === 'up' && occ.t < 1.5 && (() => {
                      const grin01 = Math.sin(Math.min(1, occ.t / 1.5) * Math.PI);
                      if (grin01 <= 0.04) return null;
                      return (
                        <group>
                          <mesh position={[0, 1.7, 0.4]} rotation={[0, 0, Math.PI]} scale={[1, 0.72, 1]}>
                            <torusGeometry args={[0.17 * grin01 + 0.03, 0.032, 8, 20, Math.PI]} />
                            <meshBasicMaterial color="#fff7ed" transparent opacity={0.95 * grin01} depthWrite={false} />
                          </mesh>
                          {[-0.16, 0.16].map((ex, i) => (
                            <mesh key={`sparkle-eye-${i}`} position={[ex, 1.97, 0.44]} rotation={[0, sim.phase * 9 + i * 2, 0]}>
                              <octahedronGeometry args={[0.055 * grin01 + 0.01, 0]} />
                              <meshBasicMaterial color="#fde68a" transparent opacity={0.95 * grin01} depthWrite={false} />
                            </mesh>
                          ))}
                        </group>
                      );
                    })()}
                    
                    {/* Kena Palu Emas: kilau emas singkat di helm/kepala */}
                    {(occ.helmetGlintT ?? 0) > 0 && (() => {
                      const g01 = Math.min(1, (occ.helmetGlintT ?? 0) / 0.75);
                      return (
                        <group>
                          <mesh position={[-0.06, 2.12, 0.24]} scale={[1.2, 0.4, 0.85]} rotation={[0.35, 0, -0.2]}>
                            <sphereGeometry args={[0.36, 16, 10]} />
                            <meshBasicMaterial color="#facc15" transparent opacity={0.55 * g01} depthWrite={false} />
                          </mesh>
                          {[0, 1, 2].map((k) => (
                            <mesh key={`helm-glint-${k}`} position={[-0.26 + k * 0.26, 2.28 + Math.sin(sim.phase * 12 + k * 2) * 0.05, 0.42]} rotation={[0, sim.phase * 10 + k, 0]}>
                              <octahedronGeometry args={[0.06 * g01 + 0.012, 0]} />
                              <meshBasicMaterial color="#fff7cc" transparent opacity={0.95 * g01} depthWrite={false} />
                            </mesh>
                          ))}
                        </group>
                      );
                    })()}
                    
                    
                    {/* Dent helm tingkat sesi: makin banyak seiring pukulan kena,
                        bertahan antar kemunculan sampai Golem kalah */}
                    {/* Pukulan keras: helm (dent-nya) berputar sedikit lalu lurus lagi */}
                    <group rotation={[0, (occ.helmetSpinT ?? 0) > 0 ? Math.sin((1 - (occ.helmetSpinT ?? 0) / 0.7) * Math.PI) * 0.85 : 0, 0]}>
                    {Array.from({length:Math.min(12, sim.helmetDents)}).map((_,i)=>{
                      const a=i*2.4; return (<mesh key={`dent-${i}`} position={[Math.cos(a)*0.3,2.02-(i%3)*0.13,0.28+Math.sin(a)*0.18]} scale={[1,0.45,0.6]} rotation={[0.4,a,0]}>
                        <sphereGeometry args={[0.09,10,8]} /><meshStandardMaterial color="#292524" roughness={1}/></mesh>);})}
                    </group>
                    {(occ.helmetSpinT ?? 0) > 0 && (
                      <mesh position={[0, 2.18, 0.18]} rotation={[Math.PI / 2.4, 0, sim.phase * 9]}>
                        <torusGeometry args={[0.42, 0.018, 6, 28, Math.PI * 1.25]} />
                        <meshBasicMaterial color="#e7e5e4" transparent opacity={0.65 * Math.min(1, (occ.helmetSpinT ?? 0) / 0.35)} depthWrite={false} />
                      </mesh>
                    )}
                    {/* Nyawa rendah: retakan bercahaya oranye berdenyut + mata setengah terpejam */}
                    {hpFrac<0.35&&(<>
                      {[0,1,2].map(k=>(<mesh key={`glowcrack-${k}`} position={[-0.2+k*0.2,1.95-k*0.16,0.45]} rotation={[0,0,0.6-k*0.5]}>
                        <boxGeometry args={[0.28,0.028,0.02]} /><meshBasicMaterial color="#f97316" transparent opacity={(0.35+0.35*Math.sin(sim.phase*3.2+k))*occ.emerge}/></mesh>))}
                      {occ.state==='rising'&&[-0.17,0.17].map((ex,i)=>(<mesh key={`sleepy-${i}`} position={[ex,1.72,0.46]}><boxGeometry args={[0.19,0.09,0.04]} /><meshStandardMaterial color="#57534e" roughness={1}/></mesh>))}
                    </>)}
                    {/* Debu kecil jatuh dari helm/kepala saat muncul */}
                    {occ.state==='rising'&&[0,1,2,3].map(k=>{const cyc=(sim.phase*1.8+k/4)%1; return (
                      <mesh key={`helmdust-${k}`} position={[-0.3+k*0.2,2.05-cyc*0.75,0.35]}><sphereGeometry args={[0.035+cyc*0.04,7,7]} />
                      <meshBasicMaterial color="#d6d3d1" transparent opacity={0.55*(1-cyc)} depthWrite={false}/></mesh>);})}
                    {/* Muncul dari lubang tengah: kedua tangan batu kecil
                        terangkat sebentar seperti pose "tada" */}
                    {occ.hole === 4 && occ.state !== 'falling' && occ.t > 0.18 && occ.t < 1.25 && (() => {
                      const tada01 = Math.sin(Math.min(1, (occ.t - 0.18) / 1.07) * Math.PI) * occ.emerge;
                      if (tada01 <= 0.04) return null;
                      return [-1, 1].map((side) => (
                        <group
                          key={`tada-${side}`}
                          position={[side * (0.52 + tada01 * 0.22), 1.35 + tada01 * 0.72, 0.28]}
                          rotation={[0, 0, side * (-0.35 - tada01 * 0.45 + Math.sin(sim.phase * 14 + side) * 0.08 * tada01)]}
                          scale={0.4 + tada01 * 0.6}
                        >
                          <mesh position={[0, -0.18, 0]} castShadow>
                            <capsuleGeometry args={[0.055, 0.24, 3, 8]} />
                            <meshStandardMaterial color="#78716c" roughness={1} />
                          </mesh>
                          <mesh scale={[1, 0.8, 1.1]} castShadow>
                            <dodecahedronGeometry args={[0.14, 0]} />
                            <meshStandardMaterial color="#8a7a68" roughness={1} />
                          </mesh>
                          {[-0.08, 0, 0.08].map((fx, fi) => (
                            <mesh key={fi} position={[fx, 0.15, 0.04]} rotation={[0, 0, fx * 2.6]} castShadow>
                              <capsuleGeometry args={[0.03, 0.09, 3, 8]} />
                              <meshStandardMaterial color="#8a7a68" roughness={1} />
                            </mesh>
                          ))}
                        </group>
                      ));
                    })()}
                    {/* Kena pukul 2x cepat di lubang sama: kemunculan ini
                        menggosok kepala sebentar sebelum menetap */}
                    {occ.rubHead && occ.state !== 'falling' && occ.t > 0.25 && occ.t < 1.6 && (() => {
                      const rub01 = Math.sin(Math.min(1, (occ.t - 0.25) / 1.35) * Math.PI) * occ.emerge;
                      if (rub01 <= 0.04) return null;
                      const orbit = sim.phase * 11;
                      return (
                        <group
                          position={[0.16 + Math.cos(orbit) * 0.13 * rub01, 2.18 + Math.sin(orbit * 1.3) * 0.045, 0.3 + Math.sin(orbit) * 0.09 * rub01]}
                          rotation={[0.4, 0, -0.5 + Math.sin(orbit) * 0.35]}
                          scale={0.45 + rub01 * 0.55}
                        >
                          <mesh position={[0.16, -0.22, -0.05]} rotation={[0, 0, -0.7]} castShadow>
                            <capsuleGeometry args={[0.055, 0.26, 3, 8]} />
                            <meshStandardMaterial color="#78716c" roughness={1} />
                          </mesh>
                          <mesh scale={[1, 0.72, 1.15]} castShadow>
                            <dodecahedronGeometry args={[0.15, 0]} />
                            <meshStandardMaterial color="#8a7a68" roughness={1} />
                          </mesh>
                          {[-0.09, 0, 0.09].map((fx, fi) => (
                            <mesh key={fi} position={[fx - 0.1, -0.06, fx * 1.3]} rotation={[0, 0, 1.2]} castShadow>
                              <capsuleGeometry args={[0.032, 0.1, 3, 8]} />
                              <meshStandardMaterial color="#8a7a68" roughness={1} />
                            </mesh>
                          ))}
                        </group>
                      );
                    })()}
                    
                    
                    
                    {/* Diam di lubang: sesekali meniup debu dari tangan batu kecilnya */}
                    {occ.state === 'up' && occ.hole !== 4 && !occ.rubHead &&
                      (occ.hole + Math.floor(occ.spawnT)) % 3 === 0 &&
                      occ.t > 0.85 && occ.t < 1.5 && (() => {
                        const blow01 = Math.sin(((occ.t - 0.85) / 0.65) * Math.PI);
                        if (blow01 <= 0.04) return null;
                        return (
                          <group>
                            <group position={[0.36, 1.6, 0.46]} rotation={[0.3, 0, -0.4]} scale={0.4 + blow01 * 0.6}>
                              <mesh scale={[1, 0.72, 1.15]} castShadow>
                                <dodecahedronGeometry args={[0.14, 0]} />
                                <meshStandardMaterial color="#8a7a68" roughness={1} />
                              </mesh>
                              {[-0.08, 0, 0.08].map((fx, fi) => (
                                <mesh key={fi} position={[-0.11, 0.04, fx * 1.3]} rotation={[0, 0, 1.15]} castShadow>
                                  <capsuleGeometry args={[0.03, 0.09, 3, 8]} />
                                  <meshStandardMaterial color="#8a7a68" roughness={1} />
                                </mesh>
                              ))}
                            </group>
                            {[0, 1, 2].map((k) => {
                              const cyc = (sim.phase * 1.7 + k / 3) % 1;
                              return (
                                <mesh
                                  key={`blow-dust-${k}`}
                                  position={[0.42 + cyc * 0.34, 1.68 + cyc * 0.1, 0.52 + cyc * 0.16]}
                                >
                                  <sphereGeometry args={[0.03 + cyc * 0.055, 8, 8]} />
                                  <meshBasicMaterial color="#e7e5e4" transparent opacity={0.55 * (1 - cyc) * blow01} depthWrite={false} />
                                </mesh>
                              );
                            })}
                          </group>
                        );
                      })()}
                    
                    {/* Nyawa rendah: sesekali bersin kecil, debu keluar dari hidung */}
                    {hpFrac < 0.35 && occ.state === 'up' && occ.dur - occ.t < 0.55 &&
                      (occ.hole + Math.floor(occ.spawnT)) % 2 === 1 && (() => {
                        const sneeze01 = Math.sin(Math.min(1, Math.max(0, (0.55 - (occ.dur - occ.t)) / 0.55)) * Math.PI);
                        if (sneeze01 <= 0.04) return null;
                        return (
                          <group>
                            {[-1, 1].map((side) => (
                              <mesh key={`nose-${side}`} position={[side * 0.07, 1.8, 0.5]} rotation={[0, 0, side * 0.5]}>
                                <boxGeometry args={[0.11, 0.028, 0.02]} />
                                <meshBasicMaterial color="#292524" transparent opacity={0.8 * sneeze01} depthWrite={false} />
                              </mesh>
                            ))}
                            {[0, 1, 2, 3].map((k) => {
                              const cyc = (sim.phase * 2.3 + k / 4) % 1;
                              return (
                                <mesh
                                  key={`sneeze-dust-${k}`}
                                  position={[
                                    Math.sin(k * 2.4) * 0.12 * cyc,
                                    1.78 - cyc * 0.22,
                                    0.55 + cyc * 0.42,
                                  ]}
                                >
                                  <sphereGeometry args={[0.035 + cyc * 0.075, 8, 8]} />
                                  <meshBasicMaterial color="#e7e5e4" transparent opacity={0.6 * (1 - cyc) * sneeze01} depthWrite={false} />
                                </mesh>
                              );
                            })}
                          </group>
                        );
                      })()}
                    
                    
                    {/* Kena 3x beruntun di lubang sama: mata berputar pusing
                        + bintang kecil melayang di atas helm */}
                    {(occ.dizzyT ?? 0) > 0 && (() => {
                      const d01 = Math.min(1, (occ.dizzyT ?? 0) / 0.95);
                      return (
                        <group>
                          {[-0.16, 0.16].map((ex, i) => (
                            <mesh
                              key={`dizzy-eye-${i}`}
                              position={[
                                ex + Math.cos(sim.phase * 13 + i * Math.PI) * 0.045,
                                1.9 + Math.sin(sim.phase * 13 + i * Math.PI) * 0.045,
                                0.48,
                              ]}
                              rotation={[0, sim.phase * 13 + i, 0]}
                            >
                              <octahedronGeometry args={[0.05, 0]} />
                              <meshBasicMaterial color="#fde68a" transparent opacity={0.95 * d01} depthWrite={false} />
                            </mesh>
                          ))}
                          {[0, 1, 2].map((k) => {
                            const a = sim.phase * 5.2 + (k * Math.PI * 2) / 3;
                            return (
                              <mesh
                                key={`dizzy-star-${k}`}
                                position={[Math.cos(a) * 0.34, 2.52 + Math.sin(sim.phase * 7 + k * 2) * 0.06, 0.2 + Math.sin(a) * 0.2]}
                                rotation={[0, sim.phase * 9 + k, 0]}
                                scale={[1, 1, 0.45]}
                              >
                                <octahedronGeometry args={[0.065, 0]} />
                                <meshBasicMaterial color="#fde68a" transparent opacity={0.95 * d01} depthWrite={false} />
                              </mesh>
                            );
                          })}
                        </group>
                      );
                    })()}
                    
                    {/* Kena Palu Emas: mata berputar spiral kecil sebentar
                        (tambahan dari mata menyilang yang sudah ada) */}
                    {(occ.spiralEyeT ?? 0) > 0 && (() => {
                      const s01 = Math.min(1, (occ.spiralEyeT ?? 0) / 0.85);
                      return [-0.16, 0.16].map((ex, i) => (
                        <group key={`spiral-eye-${i}`} position={[ex, 1.9, 0.52]}>
                          {[0.055, 0.095].map((r, k) => (
                            <mesh key={k} rotation={[0, 0, sim.phase * (9 + k * 4) * (i ? -1 : 1) + k * 1.4]}>
                              <torusGeometry args={[r, 0.014, 5, 18, Math.PI * 1.45]} />
                              <meshBasicMaterial color="#f59e0b" transparent opacity={0.95 * s01} depthWrite={false} />
                            </mesh>
                          ))}
                          <mesh position={[Math.cos(sim.phase * 13 + i * Math.PI) * 0.05, Math.sin(sim.phase * 13 + i * Math.PI) * 0.05, 0.01]}>
                            <sphereGeometry args={[0.028, 8, 8]} />
                            <meshBasicMaterial color="#1c1917" transparent opacity={0.95 * s01} depthWrite={false} />
                          </mesh>
                        </group>
                      ));
                    })()}
                    {/* Nyawa rendah: sesekali menguap lebar sesudah menyembul,
                        sebelum menetap di lubang */}
                    {hpFrac < 0.35 && occ.state === 'up' && occ.t > 0.34 && occ.t < 1.05 &&
                      (occ.hole + Math.floor(occ.spawnT)) % 2 === 1 && (() => {
                        const yawn01 = Math.sin(((occ.t - 0.34) / 0.71) * Math.PI);
                        if (yawn01 <= 0.04) return null;
                        return (
                          <group position={[0, 1.64, 0.42]}>
                            <mesh scale={[0.9, 0.3 + yawn01 * 1.3, 0.35]}>
                              <sphereGeometry args={[0.17, 14, 10]} />
                              <meshBasicMaterial color="#292524" />
                            </mesh>
                            <mesh position={[0, -0.06 - yawn01 * 0.06, 0.04]} scale={[1, 0.5, 0.4]}>
                              <sphereGeometry args={[0.095, 12, 8]} />
                              <meshBasicMaterial color="#f472b6" transparent opacity={0.9 * yawn01} depthWrite={false} />
                            </mesh>
                            {[-0.16, 0.16].map((ex, i) => (
                              <mesh key={`yawn-eye-${i}`} position={[ex, 0.27, 0.05]} rotation={[0, 0, i === 0 ? 0.35 : -0.35]}>
                                <boxGeometry args={[0.17, 0.03, 0.02]} />
                                <meshBasicMaterial color="#292524" transparent opacity={0.85 * yawn01} depthWrite={false} />
                              </mesh>
                            ))}
                          </group>
                        );
                      })()}
                  </group>
                );
              })()}
            {occ.kind === 'helmetGolem' && occ.state !== 'anticipate' && (
              <group
                position={[occHolePos[0], 2.05 - (1 - occ.emerge) * 1.85, occHolePos[1]]}
                rotation={[
                  0,
                  (occ.helmetSpinT ?? 0) > 0
                    ? Math.sin((1 - (occ.helmetSpinT ?? 0) / 0.7) * Math.PI) * 0.7
                    : 0,
                  (1 - occ.emerge) * 0.16 +
                    lowHpTilt +
                    ((occ.helmetSpinT ?? 0) > 0
                      ? Math.sin((1 - (occ.helmetSpinT ?? 0) / 0.7) * Math.PI * 2) * 0.16
                      : 0) +
                    (occ.bonked ? Math.sin(sim.phase * 28) * 0.09 * occ.emerge : 0),
                ]}
                scale={1.3}
              >
                <SpikedObsidianHelmet helmetCracked={sim.charging && sim.chargeT >= 0.3} crackStage={crackStage} liftProgress={occ.helmetLiftT <= 0 ? 1 : 0} phase={sim.phase} />
              </group>
            )}
            {occ.kind === 'bomb' && occ.state !== 'anticipate' && (
              <group position={[occHolePos[0], 0.45, occHolePos[1]]} scale={1.5}>
                <MagmaBombDecoy position={[0, 0, 0]} emergeProgress={occ.emerge} dangerPulse={occ.emerge} phase={sim.phase} />
              </group>
            )}
            {occ.kind === 'miniGolem' && occ.state !== 'anticipate' && (
              /* Anak buah = aset MiniGolem ASLI pemain, menyembul dari lubang */
              <group
                position={[occHolePos[0], -0.85 + occ.emerge * 0.9, occHolePos[1]]}
                scale={occ.bonked ? [1.45, 0.66, 1.45] : 1.2}
              >
                <MiniGolem animPhase={sim.phase} />
              </group>
            )}
            {occ.kind === 'reward' && occ.state !== 'anticipate' && (() => {
              const bounce = Math.abs(Math.sin(occ.t * 5.2)) * 0.28 * occ.emerge;
              const by = 0.35 + occ.emerge * 1.1 + bounce;
              // Bola emas sesekali memantul lebih tinggi sekali, lalu
              // kembali ke pola pantulan biasa (visual saja)
              const highCyc = occ.t % 3.6;
              const highExtra =
                highCyc > 2.35 && highCyc < 3.05
                  ? Math.sin(((highCyc - 2.35) / 0.7) * Math.PI) * 0.58 * occ.emerge
                  : 0;
              return (<group>
                <RewardBall kind={occ.rewardKind ?? 'mystery'} position={[occHolePos[0], by, occHolePos[1]]} phase={sim.phase} scale={0.8 + occ.emerge * 0.35} />
                
                
                {/* Bola emas memantul: jejak debu emas kecil di titik pantulan */}
                {(() => {
                  const age = ((occ.t * 5.2) % Math.PI) / 5.2;
                  if (age > 0.5 || occ.emerge < 0.5) return null;
                  const p01 = age / 0.5;
                  return [0, 1, 2, 3, 4].map((k) => {
                    const a = (k / 5) * Math.PI * 2 + occ.hole;
                    const dist = 0.08 + p01 * 0.34;
                    return (
                      <mesh
                        key={`gold-bounce-dust-${k}`}
                        position={[
                          occHolePos[0] + 0.42 + Math.cos(a) * dist,
                          0.14 + Math.sin(p01 * Math.PI) * 0.12,
                          occHolePos[1] + 0.18 + Math.sin(a) * dist,
                        ]}
                      >
                        <sphereGeometry args={[0.035 + p01 * 0.045, 8, 8]} />
                        <meshBasicMaterial color="#facc15" transparent opacity={0.75 * (1 - p01) * occ.emerge} depthWrite={false} />
                      </mesh>
                    );
                  });
                })()}
                <mesh
                  position={[occHolePos[0] + 0.3, by + 0.42 + highExtra * 0.5, occHolePos[1] + 0.12]}
                  rotation={[0.25, -0.35, 0.9]}
                >
                  <torusGeometry args={[0.34, 0.014, 5, 22, Math.PI * 0.85]} />
                  <meshBasicMaterial color="#facc15" transparent opacity={0.55 * occ.emerge} depthWrite={false} />
                </mesh>
                {[0,1,2,3].map(k=>{const cyc=(sim.phase*1.5+k/4)%1; return (
                  <mesh key={`cling-${k}`} position={[occHolePos[0]+Math.cos(sim.phase*3+k*1.57)*0.55, by+0.25-cyc*0.7, occHolePos[1]+Math.sin(sim.phase*3+k*1.57)*0.4]} rotation={[0,sim.phase*7+k,0]}>
                    <octahedronGeometry args={[0.05*(1-cyc*0.4),0]} /><meshBasicMaterial color="#fde68a" transparent opacity={0.95*(1-cyc)} depthWrite={false}/></mesh>);})}
                {/* Jejak bintang kecil tertinggal di udara, jatuh pelan lalu memudar */}
                {[0, 1, 2, 3, 4, 5].map((k) => {
                  const cyc = (sim.phase * 0.55 + k / 6) % 1;
                  return (
                    <mesh
                      key={`reward-trail-${k}`}
                      position={[
                        occHolePos[0] + 0.42 + Math.sin(k * 2.3 + occ.hole) * 0.14 * cyc,
                        by + 0.3 - cyc * 1.05,
                        occHolePos[1] + 0.18 + Math.cos(k * 1.9) * 0.1 * cyc,
                      ]}
                      rotation={[0, sim.phase * 6 + k, 0]}
                    >
                      <octahedronGeometry args={[0.05 * (1 - cyc * 0.55) + 0.008, 0]} />
                      <meshBasicMaterial color="#fde68a" transparent opacity={0.9 * (1 - cyc) * occ.emerge} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>); })()}
            {occ.kind === 'powerup' && occ.state !== 'anticipate' && (
              <group position={[occHolePos[0], 0, occHolePos[1]]}>
                {/* Lubang bintang berdenyut emas pelan */}
                <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry
                    args={[
                      0.72 + Math.sin(sim.phase * 3.2) * 0.09,
                      0.92 + Math.sin(sim.phase * 3.2) * 0.11,
                      36,
                    ]}
                  />
                  <meshBasicMaterial
                    color="#facc15"
                    transparent
                    opacity={(0.4 + Math.sin(sim.phase * 3.2) * 0.22) * occ.emerge}
                    side={2}
                    depthWrite={false}
                  />
                </mesh>
              </group>
            )}
            {occ.kind === 'powerup' && occ.state !== 'anticipate' && (
              <group
                position={[occHolePos[0], 0.3 + occ.emerge * 1.15 + Math.sin(sim.phase * 4) * 0.06, occHolePos[1]]}
                rotation={[0, sim.phase * 1.2, 0]}
                scale={(0.85 + occ.emerge * 0.55) * (1 + Math.sin(sim.phase * 3) * 0.07) * (occ.state === 'up' && occ.dur - occ.t < 0.9 ? (Math.sin(sim.phase * 28) > 0 ? 1 : 0.55) : 1)}
              >
                {/* Bintang emas lima sudut */}
                <mesh castShadow>
                  <sphereGeometry args={[0.17, 14, 12]} />
                  <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={1.15} metalness={0.75} roughness={0.18} />
                </mesh>
                {[0, 1, 2, 3, 4].map((i) => {
                  const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
                  return (
                    <mesh
                      key={i}
                      position={[Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0]}
                      rotation={[0, 0, a - Math.PI / 2]}
                      castShadow
                    >
                      <coneGeometry args={[0.13, 0.34, 6]} />
                      <meshStandardMaterial color="#fde047" emissive="#f59e0b" emissiveIntensity={0.9} metalness={0.7} roughness={0.2} />
                    </mesh>
                  );
                })}
                {/* Jejak kilau jatuh dari bintang */}
                {[0, 1, 2].map((i) => {
                  const cyc = (sim.phase * 1.6 + i / 3) % 1;
                  return (
                    <mesh key={`trail-${i}`} position={[Math.sin(sim.phase * 3 + i * 2) * 0.2, -0.25 - cyc * 0.55, Math.cos(sim.phase * 2 + i) * 0.15]}>
                      <octahedronGeometry args={[0.032 * (1 - cyc * 0.6), 0]} />
                      <meshBasicMaterial color="#fbbf24" transparent opacity={0.75 * (1 - cyc)} depthWrite={false} />
                    </mesh>
                  );
                })}
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.43, 0.035, 8, 28]} />
                  <meshBasicMaterial color="#fde68a" transparent opacity={0.9} />
                </mesh>
                <group position={[0, 0, 0.34]}>
                  <mesh position={[0.03, 0.13, 0]} rotation={[0, 0, -0.45]}>
                    <boxGeometry args={[0.09, 0.3, 0.035]} />
                    <meshBasicMaterial color="#fff7cc" />
                  </mesh>
                  <mesh position={[-0.04, -0.13, 0]} rotation={[0, 0, -0.45]}>
                    <boxGeometry args={[0.09, 0.3, 0.035]} />
                    <meshBasicMaterial color="#fff7cc" />
                  </mesh>
                </group>
                {[0, 1, 2, 3].map((i) => {
                  const a = sim.phase * 3 + (i * Math.PI) / 2;
                  return (
                    <mesh key={i} position={[Math.cos(a) * 0.5, Math.sin(sim.phase * 5 + i) * 0.16, Math.sin(a) * 0.5]}>
                      <octahedronGeometry args={[0.055, 0]} />
                      <meshBasicMaterial color="#fde68a" transparent opacity={0.95} />
                    </mesh>
                  );
                })}
              </group>
            )}
            {/* Bintang Power-Up melayang: pantulan awan kecil bergerak
                sangat pelan di permukaannya */}
            {occ.kind === 'powerup' && occ.state !== 'anticipate' && (
              <group
                position={[occHolePos[0], 0.3 + occ.emerge * 1.15 + Math.sin(sim.phase * 4) * 0.06, occHolePos[1] + 0.3]}
                scale={0.85 + occ.emerge * 0.55}
              >
                {[0, 1].map((k) => {
                  const drift = Math.sin(sim.phase * 0.22 + k * 2.6);
                  return (
                    <group key={`star-cloud-${k}`} position={[drift * 0.17, 0.1 - k * 0.17, 0]}>
                      {([[-0.07, 0, 0.055], [0, 0.025, 0.075], [0.07, 0, 0.05]] as Array<[number, number, number]>).map(([cx, cy, r], j) => (
                        <mesh key={j} position={[cx, cy, 0]} scale={[1.25, 0.55, 0.3]}>
                          <sphereGeometry args={[r, 10, 8]} />
                          <meshBasicMaterial
                            color="#ffffff"
                            transparent
                            opacity={0.34 * (1 - Math.abs(drift) * 0.55) * occ.emerge}
                            depthWrite={false}
                          />
                        </mesh>
                      ))}
                    </group>
                  );
                })}
              </group>
            )}
            {/* Bintang Power-Up melayang: kilau bintang kecil sesekali
                jatuh pelan ke lubang tetangga lalu memudar */}
            {occ.kind === 'powerup' && occ.state !== 'anticipate' && (() => {
              const cyc = (sim.phase * 0.4 + occ.hole * 0.23) % 1;
              if (cyc > 0.55) return null;
              const p01 = cyc / 0.55;
              const col = occ.hole % 3;
              const neighbor = occ.hole + (col < 2 ? 1 : -1);
              const [nx, nz] = HOLES[neighbor] ?? occHolePos;
              const starY = 0.3 + occ.emerge * 1.15 + Math.sin(sim.phase * 4) * 0.06;
              return (
                <group
                  position={[
                    occHolePos[0] + (nx - occHolePos[0]) * p01,
                    starY + Math.sin(p01 * Math.PI) * 0.35 - p01 * (starY - 0.28),
                    occHolePos[1] + (nz - occHolePos[1]) * p01,
                  ]}
                  rotation={[0, sim.phase * 8, 0]}
                  scale={1 - p01 * 0.35}
                >
                  <mesh scale={[1, 1, 0.4]}>
                    <octahedronGeometry args={[0.09, 0]} />
                    <meshBasicMaterial color="#fde68a" transparent opacity={0.95 * (1 - p01) * occ.emerge} depthWrite={false} />
                  </mesh>
                  <mesh rotation={[0, 0, Math.PI / 4]} scale={[1, 1, 0.4]}>
                    <octahedronGeometry args={[0.065, 0]} />
                    <meshBasicMaterial color="#fff7cc" transparent opacity={0.9 * (1 - p01) * occ.emerge} depthWrite={false} />
                  </mesh>
                </group>
              );
            })()}
          </group>
        );
      })}
      {/* Efek kena pukul: kilatan bintang + cincin debu dari tepi lubang */}
      {sim.bonkFx.map((fx, fi) => {
        const [fxX, fxZ] = HOLES[fx.hole] ?? [0, -2.5];
        const p01 = Math.min(1, fx.t / 0.55);
        const ringR = (0.55 + p01 * (fx.golden ? 1.5 : 0.95)) * (fx.golden ? 1.35 : 1);
        return (
          <group key={fi}>
            <mesh position={[fxX, 0.14, fxZ]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[ringR * 0.82, ringR, 32]} />
              <meshBasicMaterial
                color={fx.golden ? '#facc15' : '#d6d3d1'}
                transparent
                opacity={0.75 * (1 - p01)}
                side={2}
                depthWrite={false}
              />
            </mesh>
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const a = (i / 6) * Math.PI * 2 + fi;
              return (
                <mesh
                  key={i}
                  position={[
                    fxX + Math.cos(a) * (0.3 + p01 * 0.75),
                    1.35 + Math.sin(p01 * Math.PI) * 0.45 - p01 * 0.3,
                    fxZ + Math.sin(a) * (0.3 + p01 * 0.75),
                  ]}
                  rotation={[0, sim.phase * 6 + i, 0]}
                >
                  <octahedronGeometry args={[0.09 * (1 - p01 * 0.5), 0]} />
                  <meshBasicMaterial color="#fde68a" transparent opacity={1 - p01} />
                </mesh>
              );
            })}
            {[0, 1, 2].map((i) => (
              <mesh
                key={`dust-${i}`}
                position={[fxX + Math.sin(i * 2.4 + fi) * ringR * 0.7, 0.25 + p01 * 0.3, fxZ + Math.cos(i * 2.4 + fi) * ringR * 0.7]}
              >
                <sphereGeometry args={[0.1 + p01 * 0.16, 8, 8]} />
                <meshBasicMaterial color="#d6d3d1" transparent opacity={0.45 * (1 - p01)} depthWrite={false} />
              </mesh>
            ))}
            
            {/* Kena 3x beruntun di lubang yang sama: helm mengeluarkan
                hujan kerikil mungil dari atas yang jatuh dan memudar */}
            {(fx.sameCount ?? 0) >= 3 &&
              [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
                const fall = Math.min(1, Math.max(0, fx.t * 1.35 - (k % 4) * 0.09));
                const a = k * 2.35 + fi;
                return (
                  <mesh
                    key={`gravel-rain-${k}`}
                    position={[
                      fxX + Math.cos(a) * (0.16 + (k % 3) * 0.13),
                      2.75 - fall * fall * 2.45,
                      fxZ + Math.sin(a) * (0.16 + (k % 3) * 0.13),
                    ]}
                    rotation={[fx.t * 8 + k, a, fx.t * 6]}
                  >
                    <dodecahedronGeometry args={[0.04 + (k % 3) * 0.014, 0]} />
                    <meshStandardMaterial color={k % 2 ? '#a8a29e' : '#78716c'} roughness={1} transparent opacity={0.95 * (1 - fall * 0.75)} />
                  </mesh>
                );
              })}
            {/* Percikan batu kecil beterbangan dari titik kena */}
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
              const a = (i / 8) * Math.PI * 2 + fi * 1.7;
              const dist = 0.18 + p01 * (0.75 + (i % 3) * 0.22);
              return (
                <mesh
                  key={`chip-${i}`}
                  position={[
                    fxX + Math.cos(a) * dist,
                    1.15 + Math.sin(p01 * Math.PI) * (0.5 + (i % 4) * 0.13) - p01 * 0.55,
                    fxZ + Math.sin(a) * dist,
                  ]}
                  rotation={[sim.phase * 9 + i, i * 1.3, sim.phase * 7]}
                >
                  <dodecahedronGeometry args={[0.045 + (i % 3) * 0.018, 0]} />
                  <meshStandardMaterial color={i % 2 ? '#a8a29e' : '#78716c'} roughness={1} transparent opacity={1 - p01 * 0.85} />
                </mesh>
              );
            })}
            {/* Retakan tanah halus menyebar dari lubang lalu memudar */}
            {[0.4, 1.5, 2.7, 3.9, 5.2].map((a, i) => {
              const len = (0.35 + p01 * 0.85) * (fx.golden ? 1.3 : 1);
              return (
                <mesh
                  key={`crack-${i}`}
                  position={[
                    fxX + Math.cos(a + fi) * (0.55 + len / 2),
                    0.075,
                    fxZ + Math.sin(a + fi) * (0.55 + len / 2),
                  ]}
                  rotation={[-Math.PI / 2, 0, -(a + fi)]}
                >
                  <planeGeometry args={[len, 0.035 + (i % 2) * 0.02]} />
                  <meshBasicMaterial
                    color="#292524"
                    transparent
                    opacity={0.65 * (1 - p01)}
                    side={2}
                    depthWrite={false}
                  />
                </mesh>
              );
            })}
            {/* Serpihan batu dari helm: jatuh, memantul sekali di lantai, memudar */}
            {[0, 1, 2, 3].map((i) => {
              const a = (i / 4) * Math.PI * 2 + fi * 2.3 + 0.5;
              const dist = 0.2 + p01 * (0.85 + (i % 2) * 0.3);
              const bounceY = p01 < 0.62
                ? 1.55 - (p01 / 0.62) * (p01 / 0.62) * 1.42
                : 0.13 + Math.sin(((p01 - 0.62) / 0.38) * Math.PI) * 0.3;
              return (
                <mesh
                  key={`helmet-shard-${i}`}
                  position={[fxX + Math.cos(a) * dist, bounceY, fxZ + Math.sin(a) * dist]}
                  rotation={[sim.phase * 10 + i * 2, i, sim.phase * 8]}
                >
                  <dodecahedronGeometry args={[0.055 + (i % 2) * 0.02, 0]} />
                  <meshStandardMaterial color="#44403c" roughness={0.9} transparent opacity={1 - p01 * 0.8} />
                </mesh>
              );
            })}
            {[0,1,2].map(i=>{const a=i*2.1+fi; return (
              <mesh key={`slowshard-${i}`} position={[fxX+Math.cos(a)*(0.25+p01*0.5),1.5-p01*p01*1.15,fxZ+Math.sin(a)*(0.25+p01*0.5)]} rotation={[fx.t*2.2+i,a,fx.t*1.7]}>
                <dodecahedronGeometry args={[0.06,0]} /><meshStandardMaterial color="#78716c" roughness={1} transparent opacity={1-p01*0.9}/></mesh>);})}
            
            {/* Serpihan batu kecil terlepas jatuh ke dalam lubang, lalu
                kepulan debu mungil naik dari dalam lubang */}
            {(() => {
              const fall01 = Math.min(1, fx.t / 0.48);
              const puff01 = fx.t > 0.44 ? Math.min(1, (fx.t - 0.44) / 0.5) : 0;
              return (
                <group position={[fxX, 0, fxZ]}>
                  {fx.t < 0.5 && (
                    <mesh
                      position={[
                        0.38 * (1 - fall01),
                        1.65 - fall01 * fall01 * 1.5,
                        0.22 * (1 - fall01),
                      ]}
                      rotation={[fx.t * 11, fx.t * 8, fx.t * 6]}
                    >
                      <dodecahedronGeometry args={[0.07, 0]} />
                      <meshStandardMaterial color="#78716c" roughness={1} />
                    </mesh>
                  )}
                  {puff01 > 0 && puff01 < 1 &&
                    [0, 1, 2].map((k) => (
                      <mesh
                        key={`hole-puff-${k}`}
                        position={[
                          Math.sin(k * 2.3 + fi) * 0.16,
                          0.2 + puff01 * (0.42 + k * 0.07),
                          Math.cos(k * 2.3 + fi) * 0.16,
                        ]}
                      >
                        <sphereGeometry args={[0.07 + puff01 * 0.1, 8, 8]} />
                        <meshBasicMaterial color="#e7e5e4" transparent opacity={0.55 * Math.sin(puff01 * Math.PI)} depthWrite={false} />
                      </mesh>
                    ))}
                </group>
              );
            })()}
            {/* Palu Emas kena: cincin benturan besar + debu bintang */}
            {fx.golden && (
              <group position={[fxX, 0, fxZ]}>
                {/* Cincin kejut tanah berlapis ganda */}
                {[0, 1].map((layer) => {
                  const lp = Math.max(0, Math.min(1, p01 * 1.25 - layer * 0.22));
                  const lr = 0.5 + lp * (1.5 + layer * 0.65);
                  return (
                    <mesh key={`gold-shock-${layer}`} position={[0, 0.1 + layer * 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                      <ringGeometry args={[lr * 0.86, lr, 36]} />
                      <meshBasicMaterial color={layer ? '#fde68a' : '#f59e0b'} transparent opacity={0.8 * (1 - lp)} side={2} depthWrite={false} />
                    </mesh>
                  );
                })}
                {/* Debu berbentuk bintang kecil beterbangan */}
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
                  const a = (i / 8) * Math.PI * 2 + fi * 1.3;
                  const dist = 0.3 + p01 * (0.85 + (i % 3) * 0.2);
                  return (
                    <mesh
                      key={`gold-star-dust-${i}`}
                      position={[Math.cos(a) * dist, 0.45 + Math.sin(p01 * Math.PI) * 0.7 - p01 * 0.35, Math.sin(a) * dist]}
                      rotation={[sim.phase * 7 + i, i, 0]}
                      scale={[1, 1, 0.45]}
                    >
                      <octahedronGeometry args={[0.065 * (1 - p01 * 0.4), 0]} />
                      <meshBasicMaterial color="#fde68a" transparent opacity={0.95 * (1 - p01)} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            )}
          </group>
        );
      })}
      {/* Bintang diambil: ledakan kilau kecil di lubangnya */}
      {sim.starBurstFx.map((fx, fi) => {
        const [fxX, fxZ] = HOLES[fx.hole] ?? [0, -2.5];
        const p01 = Math.min(1, fx.t / 0.65);
        return (
          <group key={`star-burst-${fi}`} position={[fxX, 0, fxZ]}>
            <mesh position={[0, 0.16 + p01 * 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.3 + p01 * 1.05, 0.42 + p01 * 1.2, 36]} />
              <meshBasicMaterial color="#fde68a" transparent opacity={0.85 * (1 - p01)} side={2} depthWrite={false} />
            </mesh>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => {
              const a = (i / 10) * Math.PI * 2 + fi;
              const dist = 0.2 + p01 * 0.95;
              return (
                <mesh
                  key={i}
                  position={[
                    Math.cos(a) * dist,
                    0.9 + Math.sin(p01 * Math.PI) * 0.55 - p01 * 0.25,
                    Math.sin(a) * dist,
                  ]}
                  rotation={[0, sim.phase * 8 + i, 0]}
                >
                  <octahedronGeometry args={[0.06 * (1 - p01 * 0.55), 0]} />
                  <meshBasicMaterial color="#fde68a" transparent opacity={1 - p01} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Bola Hadiah diambil: ledakan bintang kecil berbentuk palu mini */}
      {sim.rewardBurstFx.map((fx, fi) => {
        const [fxX, fxZ] = HOLES[fx.hole] ?? [0, -2.5];
        const p01 = Math.min(1, fx.t / 0.8);
        return (
          <group key={`reward-burst-${fi}`} position={[fxX, 0, fxZ]}>
            {[0, 1, 2, 3, 4, 5].map((k) => {
              const a = (k / 6) * Math.PI * 2 + fi * 0.8;
              const dist = 0.18 + p01 * 0.85;
              return (
                <group
                  key={`mini-hammer-${k}`}
                  position={[
                    Math.cos(a) * dist,
                    1.05 + Math.sin(p01 * Math.PI) * 0.5 - p01 * 0.35,
                    Math.sin(a) * dist,
                  ]}
                  rotation={[0.4, -a, a + sim.phase * 6]}
                  scale={(1 - p01 * 0.45) * 0.9}
                >
                  <mesh position={[0, -0.1, 0]}>
                    <capsuleGeometry args={[0.028, 0.16, 3, 8]} />
                    <meshBasicMaterial color="#b45309" transparent opacity={0.95 * (1 - p01)} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, 0.06, 0]}>
                    <boxGeometry args={[0.24, 0.11, 0.11]} />
                    <meshBasicMaterial color="#facc15" transparent opacity={0.95 * (1 - p01)} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, 0.06, 0.07]} rotation={[0, sim.phase * 8 + k, 0]} scale={[1, 1, 0.4]}>
                    <octahedronGeometry args={[0.055, 0]} />
                    <meshBasicMaterial color="#fff7cc" transparent opacity={0.95 * (1 - p01)} depthWrite={false} />
                  </mesh>
                </group>
              );
            })}
          </group>
        );
      })}
      {/* Bintang diambil: semua lubang berkilau emas sangat samar serentak */}
      {sim.starCelebrateT > 0 &&
        HOLES.map(([hx, hz], h) => {
          const p01 = 1 - sim.starCelebrateT / 0.95;
          return (
            <mesh key={`star-celebrate-${h}`} position={[hx, 0.12, hz]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.72 + p01 * 0.22, 0.88 + p01 * 0.24, 32]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.2 * Math.sin(Math.min(1, p01) * Math.PI)} side={2} depthWrite={false} />
            </mesh>
          );
        })}
      {/* Kombo 10: semua lubang berkilau emas sekali serentak */}
      {sim.combo10T > 0 &&
        HOLES.map(([hx, hz], h) => {
          const p01 = 1 - sim.combo10T / 1.45;
          const shine = Math.sin(Math.min(1, p01) * Math.PI);
          return (
            <group key={`combo10-${h}`} position={[hx, 0, hz]}>
              <mesh position={[0, 0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.68 + p01 * 0.3, 0.88 + p01 * 0.34, 32]} />
                <meshBasicMaterial color="#facc15" transparent opacity={0.75 * shine} side={2} depthWrite={false} />
              </mesh>
              <mesh position={[0.3, 0.42 + shine * 0.25, 0.3]} rotation={[0, sim.phase * 9 + h, 0]} scale={[1, 1, 0.4]}>
                <octahedronGeometry args={[0.085 * shine + 0.012, 0]} />
                <meshBasicMaterial color="#fff7cc" transparent opacity={0.95 * shine} depthWrite={false} />
              </mesh>
            </group>
          );
        })}
      {/* Transisi gelombang: semua lubang berdenyut sekali + debu dari lubang tengah */}
      {sim.wavePulseT > 0 && (() => {
        const p01 = 1 - sim.wavePulseT / 1.1;
        const pulse = Math.sin(Math.min(1, p01) * Math.PI);
        return (
          <group>
            {HOLES.map(([hx, hz], h) => (
              <mesh key={`wave-pulse-${h}`} position={[hx, 0.11, hz]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.7 + pulse * 0.3, 0.86 + pulse * 0.32, 32]} />
                <meshBasicMaterial color="#a3e635" transparent opacity={0.45 * pulse} side={2} depthWrite={false} />
              </mesh>
            ))}
            {[0, 1, 2, 3, 4].map((k) => {
              const a = (k / 5) * Math.PI * 2 + 0.5;
              const dist = 0.2 + p01 * 0.85;
              return (
                <mesh
                  key={`wave-dust-${k}`}
                  position={[Math.cos(a) * dist, 0.22 + Math.sin(p01 * Math.PI) * 0.4, -2.5 + Math.sin(a) * dist]}
                >
                  <sphereGeometry args={[0.1 + p01 * 0.17, 8, 8]} />
                  <meshBasicMaterial color="#d6d3d1" transparent opacity={0.5 * (1 - p01)} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })()}
      {/* Kepala tenggelam: pusaran debu berputar di tepi lubang */}
      {sim.occs
        .filter((o) => o.state === 'falling')
        .map((o, fi) => {
          const [hx, hz] = HOLES[o.hole] ?? [0, -2.5];
          return (
            <group key={`sink-${fi}`}>
              {[0, 1, 2, 3].map((k) => {
                const a = sim.phase * 7 + (k * Math.PI) / 2;
                return (
                  <mesh
                    key={k}
                    position={[hx + Math.cos(a) * 0.72, 0.22 + Math.sin(sim.phase * 5 + k) * 0.08, hz + Math.sin(a) * 0.72]}
                  >
                    <sphereGeometry args={[0.09, 8, 8]} />
                    <meshBasicMaterial color="#d6d3d1" transparent opacity={0.4 * o.emerge} depthWrite={false} />
                  </mesh>
                );
              })}
            </group>
          );
        })}
      {sim.sinkFx.map((fx,fi)=>{const [fxX,fxZ]=HOLES[fx.hole]??[0,-2.5]; const p01=Math.min(1,fx.t/1.1); const a=0.8+fx.hole*1.3; return (
        <group key={`sinkfx-${fi}`} position={[fxX,0,fxZ]}>
          <mesh position={[Math.cos(a)*(0.35+p01*0.85),0.09+Math.sin(p01*Math.PI)*0.08,Math.sin(a)*(0.35+p01*0.85)]} rotation={[fx.t*6,a,fx.t*4]}>
            <dodecahedronGeometry args={[0.07,0]} /><meshStandardMaterial color="#a8a29e" roughness={1} transparent opacity={1-p01}/></mesh>
          {p01>0.25&&[0,1,2].map(k=>{const q=Math.min(1,(p01-0.25)/0.75); return (
            <mesh key={k} position={[Math.sin(k*2.2+fi)*0.35,0.2+q*0.4,Math.cos(k*2.2+fi)*0.35]}>
              <sphereGeometry args={[0.1+q*0.16,8,8]} /><meshBasicMaterial color="#d6d3d1" transparent opacity={0.5*(1-q)} depthWrite={false}/></mesh>);})}
        </group>);})}
      {/* Tenggelam sesudah kena pukul: tangan batu kecil menepuk tepi
          lubang dua kali pelan seperti pamit, dengan kepulan debu mungil */}
      {sim.patFx.map((fx, fi) => {
        const [fxX, fxZ] = HOLES[fx.hole] ?? [0, -2.5];
        const t = fx.t;
        const enter = Math.min(1, t / 0.22);
        const leave = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.23) : 1;
        const show01 = Math.min(enter, leave);
        if (show01 <= 0.03) return null;
        // Dua tepukan pelan: turun menyentuh tepi pada t~0,34 dan t~0,62
        const patDip = Math.max(
          Math.exp(-Math.pow((t - 0.34) / 0.09, 2)),
          Math.exp(-Math.pow((t - 0.62) / 0.09, 2)),
        );
        const handY = 0.34 + (1 - patDip) * 0.3 - (1 - show01) * 0.35;
        return (
          <group key={`pat-${fi}`} position={[fxX, 0, fxZ]}>
            <group
              position={[0.52, handY, 0.62]}
              rotation={[0.3 + patDip * 0.25, -0.4, -0.2]}
              scale={0.55 + show01 * 0.45}
            >
              <mesh castShadow scale={[1, 0.72, 1.15]}>
                <dodecahedronGeometry args={[0.16, 0]} />
                <meshStandardMaterial color="#78716c" roughness={1} />
              </mesh>
              {[-0.1, 0, 0.1].map((fx2, k) => (
                <mesh key={k} position={[-0.12, -0.04, fx2 * 1.35]} rotation={[0, 0, 1.05]} castShadow>
                  <capsuleGeometry args={[0.035, 0.11, 3, 8]} />
                  <meshStandardMaterial color="#8a7a68" roughness={1} />
                </mesh>
              ))}
            </group>
            {patDip > 0.45 &&
              [0, 1, 2].map((k) => (
                <mesh
                  key={`pat-dust-${k}`}
                  position={[0.52 + Math.sin(k * 2.2 + fi) * 0.2, 0.2 + patDip * 0.1, 0.62 + Math.cos(k * 2.2 + fi) * 0.18]}
                >
                  <sphereGeometry args={[0.05 + patDip * 0.045, 8, 8]} />
                  <meshBasicMaterial color="#e7e5e4" transparent opacity={0.5 * (patDip - 0.45)} depthWrite={false} />
                </mesh>
              ))}
          </group>
        );
      })}
      {/* Pukulan meleset: kepulan debu + tepi lubang bergoyang pelan */}
      {sim.missFx.map((fx, fi) => {
        const [fxX, fxZ] = HOLES[fx.hole] ?? [0, -2.5];
        const p01 = Math.min(1, fx.t / 0.6);
        return (
          <group key={`miss-${fi}`}>
            <mesh
              position={[fxX, 0.12, fxZ]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[1 + Math.sin(fx.t * 26) * 0.03 * (1 - p01), 1, 1]}
            >
              <ringGeometry args={[0.62 + p01 * 0.35, 0.78 + p01 * 0.4, 28]} />
              <meshBasicMaterial color="#d6d3d1" transparent opacity={0.55 * (1 - p01)} side={2} depthWrite={false} />
            </mesh>
            {[0, 1, 2].map((k) => (
              <mesh
                key={k}
                position={[fxX + Math.sin(k * 2.2 + fi) * 0.4, 0.25 + p01 * 0.45, fxZ + Math.cos(k * 2.2 + fi) * 0.4]}
              >
                <sphereGeometry args={[0.1 + p01 * 0.13, 8, 8]} />
                <meshBasicMaterial color="#e7e5e4" transparent opacity={0.5 * (1 - p01)} depthWrite={false} />
              </mesh>
            ))}
          </group>
        );
      })}
      {/* Golem pusing free combo (Jurus Hantaman Gempa) */}
      {sim.stunT > 0 && (
        <GolemMonster
          position={[(HOLES[sim.stunHole] ?? [0, 0])[0], 0.02, (HOLES[sim.stunHole] ?? [0, 0])[1]]}
          phase={sim.phase}
          emergeProgress={1}
          combatState="stunned"
          scale={0.95}
        />
      )}
      {/* Pamitan akhir sesi: Golem terakhir melambaikan tangan kecil sekali */}
      {sim.farewellT > 0 && (() => {
        const [fxX, fxZ] = HOLES[sim.farewellHole] ?? [0, -2.5];
        const p01 = 1 - sim.farewellT / 1.5;
        const emerge = p01 < 0.25 ? p01 / 0.25 : p01 > 0.8 ? Math.max(0, 1 - (p01 - 0.8) / 0.2) : 1;
        const wave = Math.sin(p01 * Math.PI * 5) * 0.55 * Math.sin(Math.min(1, p01 / 0.8) * Math.PI);
        // Akhir sesi: Golem terakhir menunduk hormat sebentar sebelum tenggelam
        const bow01 =
          p01 > 0.3 && p01 < 0.78 ? Math.sin(((p01 - 0.3) / 0.48) * Math.PI) : 0;
        return (
          <group position={[fxX, 0, fxZ]}>
            <group position={[0, -bow01 * 0.14, bow01 * 0.2]} rotation={[bow01 * 0.44, 0, 0]}>
              <GolemMonster position={[0, 0.02, 0]} phase={sim.phase} emergeProgress={emerge} combatState="friendly" isFriendly scale={1.0} />
            </group>
            <group position={[0.52, 1.35 * emerge, 0.3]} rotation={[0, 0, -0.7 + wave]}>
              <mesh position={[0, 0.22, 0]} castShadow>
                <capsuleGeometry args={[0.07, 0.3, 3, 8]} />
                <meshStandardMaterial color="#78716c" roughness={1} />
              </mesh>
              <mesh position={[0, 0.48, 0]} scale={[1, 0.8, 1.1]} castShadow>
                <dodecahedronGeometry args={[0.15, 0]} />
                <meshStandardMaterial color="#8a7a68" roughness={1} />
              </mesh>
              {[-0.08, 0, 0.08].map((fx2, k) => (
                <mesh key={k} position={[fx2, 0.62, 0.05]} rotation={[0, 0, fx2 * 2.4]} castShadow>
                  <capsuleGeometry args={[0.032, 0.1, 3, 8]} />
                  <meshStandardMaterial color="#8a7a68" roughness={1} />
                </mesh>
              ))}
            </group>
            {/* Sesudah Golem terakhir tenggelam: semua lubang mengepulkan
                debu kecil berurutan kiri ke kanan seperti riak pamit */}
            {[0, 3, 6, 1, 4, 7, 2, 5, 8].map((h, order) => {
              const start = 0.45 + (order / 9) * 0.42;
              const local = (p01 - start) / 0.16;
              if (local < 0 || local > 1) return null;
              const [hx, hz] = HOLES[h] ?? [0, -2.5];
              return (
                <group key={`farewell-ripple-${h}`} position={[hx - fxX, 0, hz - fxZ]}>
                  <mesh position={[0, 0.13, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[0.3 + local * 0.5, 0.42 + local * 0.58, 28]} />
                    <meshBasicMaterial color="#d6d3d1" transparent opacity={0.55 * Math.sin(local * Math.PI)} side={2} depthWrite={false} />
                  </mesh>
                  {[0, 1, 2].map((k) => (
                    <mesh
                      key={k}
                      position={[Math.sin(k * 2.2 + h) * 0.3, 0.2 + local * 0.35, Math.cos(k * 2.2 + h) * 0.3]}
                    >
                      <sphereGeometry args={[0.08 + local * 0.12, 8, 8]} />
                      <meshBasicMaterial color="#e7e5e4" transparent opacity={0.5 * Math.sin(local * Math.PI)} depthWrite={false} />
                    </mesh>
                  ))}
                </group>
              );
            })}
          </group>
        );
      })()}
      {sim.quakeT > 0 && <QuakeShockwaveRing position={[0, 0.02, 0]} shockProgress={sim.quakeT} stunStarsPhase={sim.phase} />}
      {/* POV dari atas ala whack-a-mole: kamera tinggi memandang ke bawah,
          keenam lubang dan boss terbaca dalam satu bingkai. */}
      <FirstPersonView
        eye={[0, 16.2, 6.6]}
        target={[0, 0, -2.4]}
        shake={sim.hurtT > 0 ? 1 : sim.goldenShakeT > 0 ? 0.3 : 0}
        phase={sim.phase}
      />
      {/* Bayangan palu di lantai: membesar pelan saat antisipasi/menahan
          sebagai penanda arah hantaman, menyusut saat palu menghantam. */}
      {(() => {
        const shX = sim.hammerX + 0.5; // bayangan mengikuti posisi palu sungguhan
        const shZ = sim.hammerZ + 0.6;
        const grow =
          sim.swingT >= 0
            ? 0.55 + hammerLift * 1.5 + strike * 0.25
            : 0.5 + charge01 * 0.55 + Math.sin(sim.phase * 2.2) * 0.03;
        return (
          <group>
            <mesh
              position={[shX - 0.18 + idleTapDip * 0.08, 0.065, shZ - 0.22]}
              rotation={[-Math.PI / 2, 0, -0.5]}
              scale={[grow * 1.35, grow, 1]}
            >
              <circleGeometry args={[0.62, 26]} />
              <meshBasicMaterial
                color="#292524"
                transparent
                opacity={0.16 + charge01 * 0.14 + hammerLift * 0.35 + strike * 0.12}
                depthWrite={false}
              />
            </mesh>
            
          </group>
        );
      })()}
      
      {/* Kepulan debu mungil tiap ketukan palu saat diam */}
      {idleTapDip > 0.55 &&
        [0, 1].map((k) => (
          <mesh
            key={`idle-dust-${k}`}
            position={[sim.hammerX + 0.15 + k * 0.35, 0.18, sim.hammerZ + 0.35 + k * 0.18]}
          >
            <sphereGeometry args={[0.07 + idleTapDip * 0.06, 8, 8]} />
            <meshBasicMaterial color="#d6d3d1" transparent opacity={0.4 * idleTapDip} depthWrite={false} />
          </mesh>
        ))}
      {lean01 > 0.03 && (
        <mesh position={[sim.hammerX + 0.1, 0.07, sim.hammerZ + 0.35]} rotation={[-Math.PI / 2, 0, -0.6]} scale={[1.5, 0.8, 1]}>
          <circleGeometry args={[0.62, 24]} />
          <meshBasicMaterial color="#292524" transparent opacity={0.22 * lean01} depthWrite={false} />
        </mesh>
      )}
      {sim.swingT >= 0 && swing01 > 0.15 && swing01 < 0.85 && (
        <group position={[sim.hammerX + 0.5, hammerY + 0.45, sim.hammerZ + 0.45]}>
          <mesh rotation={[0.45, 0, -0.9 + swing01 * 1.15]}>
            <torusGeometry args={[1.05, 0.022, 6, 32, Math.PI * 0.85]} />
            <meshBasicMaterial color="#f5f5f4" transparent opacity={0.5 * Math.sin(swing01 * Math.PI)} depthWrite={false} />
          </mesh>
          {sim.goldenT > 0 && [0,1,2,3,4].map(k=>{
            const aa=-0.9+swing01*1.15-k*0.16; return (
            <mesh key={`goldtrail-${k}`} position={[Math.cos(aa+1.2)*1.05, Math.sin(aa+1.2)*0.55, 0.1]} rotation={[0,sim.phase*8+k,0]}>
              <octahedronGeometry args={[0.05-k*0.006,0]} /><meshBasicMaterial color="#fde68a" transparent opacity={0.9-k*0.16} depthWrite={false}/></mesh>);})}
        </group>
      )}
      {/* Palu Kakek utuh di dunia permainan: meluncur ke lubang yang dipilih,
          terangkat saat menahan, lalu menghantam dari atas saat dilepas. */}
      <group
        position={[sim.hammerX + 0.5 - lean01 * 0.35, hammerY, sim.hammerZ + 0.6 - lean01 * 0.25]}
        rotation={[-0.72 - charge01 * 0.28 + strike * 0.58 + lean01 * 0.35, -0.18, -0.34 + strike * 0.16 - lean01 * 0.55]}
        scale={1.55}
      >
        <GrandpaHammer chargeLevel={charge01} swingProgress={0.5} golden={Math.max(golden01, specialGlint)} />
        
      </group>
      {/* Kombo mencapai 5: pusaran pita emas singkat mengelilingi gagang palu */}
      {sim.ribbonT > 0 && (() => {
        const r01 = 1 - sim.ribbonT / 0.95;
        const fade = Math.sin(Math.min(1, r01) * Math.PI);
        return (
          <group position={[sim.hammerX + 0.5, hammerY, sim.hammerZ + 0.6]}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => {
              const a = sim.phase * 13 + k * 0.85;
              return (
                <mesh
                  key={`ribbon-${k}`}
                  position={[
                    Math.cos(a) * (0.34 + Math.sin(r01 * Math.PI) * 0.14),
                    -0.85 + k * 0.17 + Math.sin(a) * 0.05,
                    Math.sin(a) * (0.34 + Math.sin(r01 * Math.PI) * 0.14),
                  ]}
                  rotation={[0.5, -a, 0.7]}
                  scale={[1.6, 0.5, 0.35]}
                >
                  <boxGeometry args={[0.17, 0.07, 0.03]} />
                  <meshBasicMaterial color={k % 2 ? '#facc15' : '#fde68a'} transparent opacity={0.92 * fade} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })()}
      
      {/* Palu diam lama bersandar: ujungnya mengepulkan debu sangat kecil
          sekali, lalu semut kecil memanjat gagang sebentar dan turun lagi */}
      {lean01 > 0.5 && sim.idleT > 6.1 && sim.idleT < 6.9 && (() => {
        const puff01 = (sim.idleT - 6.1) / 0.8;
        return [0, 1, 2].map((k) => (
          <mesh
            key={`lean-dust-${k}`}
            position={[
              sim.hammerX + 0.05 + Math.sin(k * 2.2) * (0.12 + puff01 * 0.22),
              0.16 + puff01 * 0.24,
              sim.hammerZ + 0.3 + Math.cos(k * 2.2) * (0.1 + puff01 * 0.18),
            ]}
          >
            <sphereGeometry args={[0.05 + puff01 * 0.08, 8, 8]} />
            <meshBasicMaterial color="#d6d3d1" transparent opacity={0.42 * Math.sin(puff01 * Math.PI)} depthWrite={false} />
          </mesh>
        ));
      })()}
      {lean01 > 0.5 && sim.idleT > 7.0 && sim.idleT < 10.2 && (() => {
        const climb01 = (sim.idleT - 7.0) / 3.2;
        const upDown = Math.sin(climb01 * Math.PI);
        const ax = sim.hammerX + 0.12 + upDown * 0.28;
        const ay = 0.22 + upDown * Math.max(0.4, hammerY - 0.55);
        const az = sim.hammerZ + 0.38 + upDown * 0.18;
        const wiggle = Math.sin(sim.phase * 24) * 0.04;
        return (
          <group position={[ax, ay, az]} rotation={[0.5, 0.4, -0.35 + wiggle]}>
            {[0.08, 0, -0.09].map((oz, k) => (
              <mesh key={k} position={[0, 0, oz]} scale={[0.85, 0.75, 1.15]}>
                <sphereGeometry args={[k === 2 ? 0.05 : 0.037, 8, 8]} />
                <meshStandardMaterial color="#451a03" roughness={0.9} />
              </mesh>
            ))}
            {[-1, 1].map((side) =>
              [0.05, 0, -0.05].map((oz, k) => (
                <mesh
                  key={`${side}-${k}`}
                  position={[side * 0.055, -0.025, oz]}
                  rotation={[0, 0, side * (0.9 + wiggle * (k % 2 ? 1 : -1))]}
                >
                  <capsuleGeometry args={[0.006, 0.07, 2, 5]} />
                  <meshStandardMaterial color="#292524" roughness={1} />
                </mesh>
              )),
            )}
          </group>
        );
      })()}
      {sim.goldenTransitionT > 0 && (
        <group position={[sim.hammerX + 0.5, hammerY, sim.hammerZ + 0.6]}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const a = sim.phase * 9 + (i * Math.PI) / 4;
            const r = 0.75 - golden01 * 0.3;
            return (
              <mesh
                key={i}
                position={[Math.cos(a) * r, Math.sin(sim.phase * 7 + i * 1.7) * 0.42, Math.sin(a) * r]}
                rotation={[0, sim.phase * 8 + i, 0]}
              >
                <octahedronGeometry args={[0.06, 0]} />
                <meshBasicMaterial color="#fde68a" transparent opacity={0.95} depthWrite={false} />
              </mesh>
            );
          })}
          <mesh rotation={[-Math.PI / 2, 0, sim.phase * 3]}>
            <ringGeometry args={[0.55 + golden01 * 0.35, 0.66 + golden01 * 0.4, 32]} />
            <meshBasicMaterial
              color="#facc15"
              transparent
              opacity={0.75 * (1 - golden01 * 0.5)}
              side={2}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}
      {sim.goldenFadeT > 0 && (() => {
        const f01 = sim.goldenFadeT / 0.85;
        return (
          <group position={[sim.hammerX + 0.5, hammerY, sim.hammerZ + 0.6]}>
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const a = sim.phase * 5 + (i * Math.PI) / 3;
              const r = 0.45 + (1 - f01) * 0.4;
              return (
                <mesh
                  key={`golden-fade-${i}`}
                  position={[Math.cos(a) * r, Math.sin(sim.phase * 6 + i * 1.7) * 0.35 - (1 - f01) * 0.3, Math.sin(a) * r]}
                  rotation={[0, sim.phase * 8 + i, 0]}
                >
                  <octahedronGeometry args={[0.055 * f01 + 0.01, 0]} />
                  <meshBasicMaterial color="#fde68a" transparent opacity={0.9 * f01} depthWrite={false} />
                </mesh>
              );
            })}
            <mesh rotation={[-Math.PI / 2, 0, sim.phase * 2]}>
              <ringGeometry args={[0.5 + (1 - f01) * 0.35, 0.6 + (1 - f01) * 0.38, 32]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.6 * f01} side={2} depthWrite={false} />
            </mesh>
          </group>
        );
      })()}
      {/* Palu Emas berakhir: kilau emas pecah menjadi partikel kecil
          yang jatuh ke lantai dan memudar */}
      {sim.goldenEndFx.map((fx, fi) => {
        const p01 = Math.min(1, fx.t / 1.0);
        return (
          <group key={`golden-end-${fi}`}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => {
              const a = (k / 10) * Math.PI * 2 + fi * 1.3;
              const spread = 0.22 + (k % 3) * 0.16;
              const fall = Math.min(1, p01 * (1.05 + (k % 4) * 0.12));
              const y = Math.max(0.14, hammerY + 0.35 - fall * fall * (hammerY + 0.2));
              return (
                <mesh
                  key={`golden-shard-${k}`}
                  position={[
                    fx.x + Math.cos(a) * spread * (0.5 + p01 * 0.8),
                    y,
                    fx.z + Math.sin(a) * spread * (0.5 + p01 * 0.8),
                  ]}
                  rotation={[sim.phase * 7 + k, k * 1.7, sim.phase * 5]}
                  scale={[1, 1, 0.45]}
                >
                  <octahedronGeometry args={[0.055 * (1 - p01 * 0.5) + 0.01, 0]} />
                  <meshBasicMaterial color="#facc15" transparent opacity={0.95 * (1 - p01)} depthWrite={false} />
                </mesh>
              );
            })}
            {p01 > 0.55 &&
              [0, 1, 2, 3].map((k) => {
                const a = k * 1.9 + fi;
                const q = (p01 - 0.55) / 0.45;
                return (
                  <mesh
                    key={`golden-floor-${k}`}
                    position={[fx.x + Math.cos(a) * 0.42, 0.1, fx.z + Math.sin(a) * 0.42]}
                    rotation={[-Math.PI / 2, 0, a]}
                  >
                    <circleGeometry args={[0.07 + q * 0.13, 14]} />
                    <meshBasicMaterial color="#fde68a" transparent opacity={0.55 * Math.sin(Math.min(1, q) * Math.PI)} depthWrite={false} />
                  </mesh>
                );
              })}
          </group>
        );
      })}
      {sim.goldenT > 0 && strike > 0.05 && (
        <mesh
          position={[sim.hammerX + 0.5, hammerY + 0.55, sim.hammerZ + 0.35]}
          rotation={[0.5, 0, -0.6 + strike * 0.5]}
        >
          <torusGeometry args={[0.85, 0.07, 8, 24, Math.PI * 0.9]} />
          <meshBasicMaterial color="#fde68a" transparent opacity={0.55 * strike} depthWrite={false} />
        </mesh>
      )}
      {sim.goldenT > 0 && (
        <group>
          {[0, 1, 2].map((i) => (
            <mesh
              key={i}
              position={[sim.hammerX + 0.5, hammerY - i * 0.16, sim.hammerZ + 0.6 + i * 0.1]}
              rotation={[-Math.PI / 2, 0, sim.phase * 2 + i]}
            >
              <ringGeometry args={[0.42 + i * 0.13 + strike * 0.18, 0.5 + i * 0.13 + strike * 0.18, 28]} />
              <meshBasicMaterial color="#facc15" transparent opacity={(0.5 - i * 0.12) * (0.45 + strike * 0.55)} side={2} depthWrite={false} />
            </mesh>
          ))}
          {[0, 1, 2, 3, 4].map((i) => {
            const a = sim.phase * 4 + (i * Math.PI * 2) / 5;
            return (
              <mesh key={i} position={[sim.hammerX + 0.5 + Math.cos(a) * 0.55, hammerY + Math.sin(sim.phase * 6 + i) * 0.22, sim.hammerZ + 0.6 + Math.sin(a) * 0.55]}>
                <octahedronGeometry args={[0.045, 0]} />
                <meshBasicMaterial color="#fde68a" transparent opacity={0.95} />
              </mesh>
            );
          })}
        </group>
      )}
      <JuiceLayer />
      {sim.status === 'won' && mode === 'cerita' && (
        <>
          <GolemMonster position={[0, 0.02, -3.6]} phase={sim.phase} combatState="friendly" isFriendly scale={0.95} />
          <group position={[4.4, 0, 1.6]} scale={0.9}>
            <RambutanTree healthStage={recoveredCount} phase={sim.phase} />
          </group>
        </>
      )}
    </group>
  );
};
