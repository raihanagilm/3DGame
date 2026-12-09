import React, { useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FirstPersonView, FpHand } from '../FirstPerson';
import { CyclopsMonster } from '../../assets/monsters';
import { MiniCyclops } from '../../../original-assets/monsters/minions/MiniCyclops';
import { ArrowProjectile, CaveArcheryStage, GardenBow, ShieldWeakNode } from '../../assets/minigames/bat';
import { RambutanTree } from '../../assets/resources';
import type { GameSceneProps } from '../GameShell';
import type { HudData } from '../Hud';
import { drainEvents } from '../hooks';
import { REF } from '../reference';
import { advanceRealtime, realDt } from '../feel';
import { playSfx } from '../sfx';
import { AmbientParticles, JuiceLayer, emitJuice, emitScreenFx } from '../juice';
import { fmtDtk, publishDebug } from '../telemetry';
import { REWARD_COLORS, REWARD_LABELS, grantReward, FIRST_REWARD_AT, REWARD_VISIBLE_SECONDS, nextRewardDelay, nextRewardKind, noteRewardSpawn, rewardHudLabel, rewardScoreMultiplier, tickRewards, type RewardKind } from '../reward';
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
type BossState,
type BattleCore,
type ScoreState,
} from '../engine';

const CFG = gameConfig('cyclops');
// Referensi pola Gohma: Cyclops diam raksasa 24 unit dari mata pemain,
// 3-5 simpul diameter 1,0 unit mengelilingi mata (radius kena 1,4x
// visual), telegraf warna 0,5 detik, mata terbuka 5 detik, panah
// melesat 0,15 detik, jeda tembak 0,35 detik, ketuk langsung.
const EYE_Z = 4.8;
// BOSS = Cyclops raksasa ASLI milik pemain (skala 4,5) diam di
// tengah-belakang arena, kaki di lantai, MATA BESARNYA (lokal
// y=1,29, z=0,31) di y=5,81 menjadi pusat cincin simpul.
// Anak buahnya = mini Cyclops ASLI pemain (keputusan final
// 2026-12-09): dua mini Cyclops melayang di sisi boss sebagai
// penghalang tembakan — panah yang kena anak buah terserap.
// (Aset hantu biru bermata satu disimpan, tidak dipasang di sini.)
const BAT_POS: [number, number, number] = [0, 0, EYE_Z - REF.cyclops.bossDistance];
const DOME_POS: [number, number, number] = [0, 5.81, BAT_POS[2] + 1.4];
const BODY_CENTER: [number, number] = [0, 5.81];
// Satu radius kena yang sama untuk SEMUA simpul (termasuk simpul terakhir):
// 1,4x jari-jari visual simpul, sesuai dokumen referensi.
const NODE_HIT_RADIUS = 0.62; // ~1,3x radius visual simpul (0,45 = 65% diameter mata)
// Bidang z cincin simpul di permukaan depan kubah; ketukan penunjuk
// diproyeksikan ke bidang ini memakai kamera sebenarnya (aspek apa pun).
// Cincin simpul ditarik ke tengah kubah agar setiap simpul (termasuk
// cahaya denyutnya) selalu utuh di dalam bingkai aman HP 390x844:
// |x| maks 1,42 + jari-jari visual 0,82 jauh di dalam setengah lebar
// pandang kamera FOV 56 pada bidang simpul.
const NODE_PLANE_Z = DOME_POS[2] + 0.35; // tepat di depan permukaan mata/kepala boss
// Posisi anak buah hantu biru: melayang pelan di kiri-kanan boss,
// sedikit di depan bidang simpul, tidak menutupi cincin simpul.
const minionPos = (i: number, phase: number): [number, number, number] => {
  const side = i === 0 ? -1 : 1;
  return [
    side * (3.05 + Math.sin(phase * 0.45 + i * 2.1) * 0.45),
    3.35 + Math.sin(phase * 0.9 + i * 1.7) * 0.35,
    NODE_PLANE_Z + 1.6,
  ];
};
const SHOT_DMG = 75; // damage tetap setara tarikan penuh lama (ketuk langsung)
const TRIPLE_BURST = 150;

/** Kilau kecil berbentuk mata (putaran 34): garis mata lonjong + pupil,
 *  berkedip sekali lalu memudar; dipakai di titik tumbukan titik lemah
 *  dan sebagai penanda Bola Hadiah kristal mata. Visual saja. */
const EyeGlint: React.FC<{ opacity: number; scale?: number; color?: string }> = ({
  opacity,
  scale = 1,
  color = '#fef9c3',
}) => (
  <group scale={scale}>
    <mesh scale={[1.65, 0.78, 1]}>
      <torusGeometry args={[0.16, 0.028, 8, 30]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} depthTest={false} />
    </mesh>
    <mesh position={[0, 0, 0.012]}>
      <circleGeometry args={[0.062, 16]} />
      <meshBasicMaterial color="#164e63" transparent opacity={opacity} depthWrite={false} depthTest={false} />
    </mesh>
    <mesh position={[0.035, 0.04, 0.02]} scale={0.022}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={opacity} depthWrite={false} depthTest={false} />
    </mesh>
  </group>
);

/** Interpolasi warna hex untuk kilau kubah biru -> ungu samar. */
const lerpHex = (a: string, b: string, k: number): string => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const mix = pa.map((v, i) => Math.round(v + ((pb[i] ?? v) - v) * Math.max(0, Math.min(1, k))));
  return `#${mix.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

interface Node {
  id: number;
  x: number; // posisi ACAK di permukaan perisai seluruh badan
  y: number;
  fake: boolean;
  broken: boolean;
  brokenAt?: number; // fase saat pecah (animasi serpihan)
  bornAt?: number; // fase saat muncul (mekar cahaya berlapis, putaran 39)
}
interface Arrow {
  id: number;
  from: [number, number, number];
  to: [number, number, number];
  t: number;
  dur: number;
  charged: boolean;
  triple: boolean;
  resolved: boolean;
  /** Simpul yang terkunci bantuan bidik saat ketukan dilepas; panah ini
   *  wajib memecahkannya selama simpul itu belum pecah. */
  nodeId: number | null;
}
interface MiniBat {
  id: number;
  x: number;
  y: number;
  z: number;
  speed: number;
}

interface Sim {
  phase: number;
  t: number;
  status: 'playing' | 'won' | 'lost';
  ended: boolean;
  core: BattleCore;
  boss: BossState;
  score: ScoreState;
  wave: number; // = siklus perisai pada mode bebas
  shieldUp: boolean;
  shatterT: number; // -1 tidak pecah
  reformT: number; // 0..1 animasi perisai terbentuk kembali
  exposedT: number; // sisa jendela terpapar
  nodes: Node[];
  cycleMisses: number;
  aimX: number;
  aimY: number;
  lastPointerNx: number;
  lastPointerNy: number;
  shotCd: number;
  /** Ketukan sah yang datang saat jeda tembak: disimpan, bukan dibuang,
   *  lalu ditembakkan begitu jeda selesai. */
  pendingShot: [number, number] | null;
  lastPointerDownT: number;
  /** Anggaran gerak bidik tombol-tahan per frame nyata (anti melesat). */
  holdAimBudget: number;
  arrows: Arrow[];
  miniBats: MiniBat[];
  miniTimer: number;
  nextId: number;
  hitFlashT: number;
  hurtT: number;
  orbit: number;
  tripleReady: boolean;
  message: string;
  messageT: number;
  enrageAnnounced: boolean;
  laserT: number; // hitung mundur laser mata enrage
  laserX: number;
  laserY: number;
  laserCharge: number; // 0 diam, >0 mengisi lalu menembak
  reward: { kind: RewardKind; x: number; y: number; z: number; t: number; spin: number } | null;
  rewardTimer: number;
  lastShot: string; // hasil tembakan terakhir (telemetri debug)
  lastMissJuiceT: number; // anti teks MELESET bertumpuk
  // Anak buah mini Cyclops MENYERANG aktif (keputusan pemain):
  minionAlive: [boolean, boolean];
  minionRespawnT: [number, number];
  minionAtkT: number; // hitung mundur serangan berikutnya
  minionAtkIdx: number; // anak buah yang menyerang (-1 tidak ada)
  minionTelegraphT: number; // sisa telegraf sebelum meludah
  spit: { fx: number; fy: number; fz: number; t: number; dur: number; idx: number; big: boolean } | null;
  // Detail visual putaran 24 (tanpa mengubah aturan main):
  lastSpitter: number; // anak buah yang terakhir meludah (-1 belum ada)
  minionDeepBreath: boolean; // ludahan beruntun: napas dalam + pipi memerah
  nodeHitStreak: number; // pukulan titik lemah beruntun tanpa meleset
  bossGroanT: number; // sisa animasi mengerang + mundur setengah langkah
  shardLanded: boolean; // serpihan terbesar sudah menyentuh tanah
  groundShards: Array<{ x: number; z: number; born: number; seed: number }>;
  nodeJumpFx: Array<{ fx: number; fy: number; fz: number; tx: number; ty: number; tz: number; born: number }>;
  eyeCloseAnnounced: boolean; // pengumuman MATA MENUTUP sekali per siklus
  wonAtPhase: number; // fase saat boss kalah (animasi anak buah pergi)
  // Detail visual saja (tidak mengubah aturan main):
  fadingScars: Array<{ x: number; y: number; z: number; born: number }>; // bekas kilau titik lemah lama
  spitSplats: Array<{ x: number; z: number; age: number }>; // noda lendir ludah yang meleset
  minionBreathT: [number, number]; // sisa tarikan napas sesudah meludah
  // Detail visual putaran 19 (tanpa mengubah aturan main):
  stuckArrows: Array<{ x: number; y: number; z: number; age: number; seed: number }>;
  hitFx: Array<{ x: number; y: number; z: number; born: number }>; // garis tepi terang + serpihan cahaya titik lemah
  domeShakeT: number; // getar layar sangat kecil saat kubah kena panah
  spitDrops: Array<{ x: number; y: number; z: number; vx: number; vy: number; age: number }>;
  hissPuffs: Array<{ x: number; z: number; age: number }>; // desis tetesan ludah di tanah
  spitDropT: number;
  rewardFx: { x: number; y: number; z: number; age: number; color: string } | null;
  shieldWeakAnnounced: boolean; // pengumuman PERISAI MELEMAH sekali per siklus
  // Paket detail visual putaran 29 (visual saja, aturan main tetap):
  domeDents: Array<{ x: number; y: number; z: number; born: number }>; // lekukan + riak kubah kena panah
  crackWebs: Array<{ x: number; y: number; z: number; born: number; seed: number }>; // jaring retak halus bekas titik lemah
  nodeAfterimages: Array<{ x: number; y: number; z: number; born: number }>; // bayangan sisa titik lemah berpindah
  domeNearBreakAnnounced: boolean; // pengumuman KUBAH HAMPIR PECAH sekali per siklus
  browFurrow: number; // 0 rileks .. 1 alis mengerut saat boss membidik
  tearStage: number; // sepertiga nyawa yang sudah dilewati (air mata)
  tears: Array<{ born: number; side: number }>; // tetes air mata boss
  minionJoyT: [number, number]; // sisa lompat kegirangan anak buah
  minionDroopT: [number, number]; // sisa menunduk lesu anak buah
  bowstringT: number; // sisa getaran tali busur sesudah panah dilepas
  eyeIconBlinkT: number; // sisa kedip ikon mata HUD sesudah titik lemah kena
  // Paket detail visual putaran 34 (visual saja, aturan main tetap):
  spitOnRakaT: number; // sisa percikan lendir ludah di pakaian Raka
  rakaArmShakeT: number; // sisa kibasan lengan Raka sesudah kena ludah
  minionSwapped: boolean; // dua anak buah sudah bertukar sisi
  minionSwapT: number; // sisa lompatan tukar posisi anak buah
  groundArrows: Array<{ x: number; z: number; age: number; seed: number }>; // panah meleset menancap di tanah
  aimSquintT: number; // sisa Raka memejamkan satu mata saat membidik
  aimSquintTimer: number; // hitung mundur pejaman mata berikutnya
  nodeMoveAnnounceT: number; // sisa pengumuman TITIK LEMAH PINDAH
  pendingEnd: { atPhase: number; payload: Parameters<GameSceneProps['onEnd']>[0] } | null; // hasil ditunda animasi kalah
  // Paket detail visual putaran 39 (visual saja, aturan main tetap):
  lastPlayerShotPhase: number; // fase tembakan pemain terakhir (ketuk kaki boss saat diam)
  eyeCoverT: number; // sisa boss menutupi mata sesudah panah meleset tipis
  goldThreads: Array<{ x: number; y: number; z: number; born: number }>; // benang emas titik kena -> busur
  quiverArrows: number; // anak panah visual di tabung punggung Raka
  domeSpitStains: Array<{ x: number; y: number; z: number; fx: number; fy: number; born: number; seed: number }>; // noda ludah mendesis di kubah
  spit2: { fx: number; fy: number; fz: number; t: number; dur: number; idx: number; big: boolean } | null; // ludah kedua volley sinkron
  minionVolley: boolean; // telegraf berjalan adalah volley dua anak buah
  minionAttackCount: number; // hitungan serangan anak buah (volley sesekali)
  minionResumePending: boolean; // anak buah akan menyerang lagi sesudah mata menutup
  minionAttackAnnounced: number; // hitungan pengumuman ANAK BUAH MENYERANG!
  // Paket detail visual putaran berikutnya (visual saja):
  pupilX: number; // pupil boss mengikuti posisi/bidikan Raka perlahan (-1..1)
  pupilY: number;
  eyeLockAnnounced: boolean; // pengumuman MATA MENGUNCI! sekali per siklus
  domeHue01: number; // kilau kubah biru -> ungu samar seiring pukulan siklus ini
  domeHoldT: number; // sisa boss memegangi kubah saat hampir pecah
  bowGustT: number; // sisa hembusan angin busur sesudah panah dilepas
  // Paket detail visual putaran 49 (visual saja, aturan main tetap):
  petalFx: Array<{ x: number; y: number; z: number; born: number; seed: number }>; // percikan kelopak jatuh seperti daun
  helpStone: { fx: number; fy: number; fz: number; tx: number; ty: number; born: number; idx: number } | null; // batu bantuan anak buah ke kubah
  helpStoneTimer: number;
  whisperT: number; // sisa anak buah berbisik sebelum volley serentak
  whisperForCount: number; // serangan volley yang sudah dibisikkan
  domeDimT: number; // sisa kubah meredup sesudah mata menutup/kubah pulih
  siklusAnnounceAt: number; // fase pengumuman SIKLUS BARU! (-1 tidak ada)
  siklusBaruAnnounced: number;
}

function makeNodes(count: number, withFake: boolean, idStart: number): Node[] {
  // Titik lemah ACAK tersebar di permukaan perisai SELURUH BADAN boss
  // (atas/tengah/bawah/kiri/kanan), diacak ulang tiap perisai pulih.
  // Batasan: di dalam elips perisai, tidak menutupi mata, jarak antar
  // simpul >= 1,5 agar tidak tumpang tindih, selalu di bingkai aman HP.
  const nodes: Node[] = [];
  const total = count + (withFake ? 1 : 0);
  let guard = 0;
  while (nodes.length < total && guard < 600) {
    guard += 1;
    const x = (Math.random() * 2 - 1) * 3.4;
    const y = 0.8 + Math.random() * 7.1;
    const inShield = (x / 3.7) ** 2 + ((y - 4.1) / 4.3) ** 2 <= 1;
    const coversEye = Math.hypot(x - DOME_POS[0], y - DOME_POS[1]) < 1.25;
    const tooClose = nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 1.55);
    if (!inShield || coversEye || tooClose) continue;
    nodes.push({
      id: idStart + nodes.length,
      x, y,
      fake: nodes.length >= count,
      broken: false,
      bornAt: 0,
    });
  }
  return nodes;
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
  shieldUp: true,
  shatterT: -1,
  reformT: 1,
  exposedT: 0,
  nodes: makeNodes(3, false, 1),
  cycleMisses: 0,
  aimX: 0,
  aimY: 5.77,
  lastPointerNx: 0,
  lastPointerNy: 0,
  shotCd: 0,
  pendingShot: null,
  lastPointerDownT: -10,
  holdAimBudget: 0,
  arrows: [],
  miniBats: [],
  miniTimer: 6,
  nextId: 100,
  hitFlashT: 0,
  hurtT: 0,
  orbit: 0,
  tripleReady: false,
  message: '',
  messageT: 0,
  enrageAnnounced: false,
  laserT: 5,
  laserX: 0,
  laserY: 5.77,
  laserCharge: 0,
  reward: null,
  rewardTimer: FIRST_REWARD_AT,
  lastShot: '—',
  lastMissJuiceT: -10,
  minionAlive: [true, true],
  minionRespawnT: [0, 0],
  minionAtkT: 5,
  minionAtkIdx: -1,
  minionTelegraphT: 0,
  spit: null,
  lastSpitter: -1,
  minionDeepBreath: false,
  nodeHitStreak: 0,
  bossGroanT: 0,
  shardLanded: false,
  groundShards: [],
  nodeJumpFx: [],
  eyeCloseAnnounced: false,
  wonAtPhase: -1,
  fadingScars: [],
  spitSplats: [],
  minionBreathT: [0, 0],
  stuckArrows: [],
  hitFx: [],
  domeShakeT: 0,
  spitDrops: [],
  hissPuffs: [],
  spitDropT: 0,
  rewardFx: null,
  shieldWeakAnnounced: false,
  domeDents: [],
  crackWebs: [],
  nodeAfterimages: [],
  domeNearBreakAnnounced: false,
  browFurrow: 0,
  tearStage: 0,
  tears: [],
  minionJoyT: [0, 0],
  minionDroopT: [0, 0],
  bowstringT: 0,
  eyeIconBlinkT: 0,
  spitOnRakaT: 0,
  rakaArmShakeT: 0,
  minionSwapped: false,
  minionSwapT: 0,
  groundArrows: [],
  aimSquintT: 0,
  aimSquintTimer: 2.4,
  nodeMoveAnnounceT: 0,
  pendingEnd: null,
  lastPlayerShotPhase: 0,
  eyeCoverT: 0,
  goldThreads: [],
  quiverArrows: 8,
  domeSpitStains: [],
  spit2: null,
  minionVolley: false,
  minionAttackCount: 0,
  minionResumePending: false,
  minionAttackAnnounced: 0,
  pupilX: 0,
  pupilY: 0,
  eyeLockAnnounced: false,
  domeHue01: 0,
  domeHoldT: 0,
  bowGustT: 0,
  petalFx: [],
  helpStone: null,
  helpStoneTimer: 6,
  whisperT: 0,
  whisperForCount: -1,
  domeDimT: 0,
  siklusAnnounceAt: -1,
  siklusBaruAnnounced: 0,
});

export const ArcheryGame: React.FC<GameSceneProps> = ({ mode, paused, input, recoveredCount, onHud, onEnd }) => {
  const simRef = useRef<Sim | null>(null);
  if (!simRef.current) simRef.current = newSim();
  const sim = simRef.current;
  const camera = useThree((s) => s.camera);
  const [, setTick] = useState(0);
  const hudJson = useRef('');

  useFrame((_, rawDt) => {
    // Sesudah boss kalah (mode cerita) fase visual tetap berjalan walau
    // overlay hasil menjeda permainan, supaya anak buah terlihat
    // menunduk lalu berjalan pergi; logika permainan tetap berhenti.
    if (!paused || sim.status === 'won') {
      sim.phase += realDt(rawDt);
      // Gerak bidik tombol-tahan dibatasi per frame nyata: pada frame
      // lambat yang mengejar waktu game berdetik-detik, bidikan tidak
      // melesat ke tepi arena hanya karena tombol sempat tertahan.
      sim.holdAimBudget = Math.min(realDt(rawDt), 0.05);
      if (sim.status === 'playing') advanceRealtime(rawDt, (dt) => { if (sim.status === 'playing') step(dt); });
      else if (sim.shatterT >= 0) sim.shatterT = Math.min(1, sim.shatterT + realDt(rawDt) * 1.8);
    }
    // Layar hasil mode cerita muncul sesudah animasi boss kalah
    // (duduk ke tanah + kubah jadi kunang-kunang) selesai sebentar.
    if (sim.pendingEnd && sim.phase >= sim.pendingEnd.atPhase) {
      const payload = sim.pendingEnd.payload;
      sim.pendingEnd = null;
      onEnd(payload);
    }
    setTick((t) => t + 1);
    pushHud();
  });

  function nodePos(n: Node): [number, number, number] {
    // Simpul menempel di permukaan depan perisai seluruh badan; z
    // mengikuti tonjolan elips perisai, dengan denyut melayang halus.
    const bulge = Math.sqrt(Math.max(0, 1 - (n.x / 4.3) ** 2 - ((n.y - 4.1) / 5.0) ** 2)) * 1.9;
    return [n.x, n.y + Math.sin(sim.phase * 2 + n.id * 1.7) * 0.05, NODE_PLANE_Z - 0.9 + bulge];
  }

  // Anak buah panik saat nyawa boss rendah (visual saja): sesekali
  // berlari kecil mondar-mandir di tepi arena, lalu kembali menyerang.
  // Posisi visual ini dipakai juga untuk deteksi kena & asal ludah,
  // supaya yang terlihat selalu sama dengan yang bisa ditembak.
  function minionPanic01(gi: number): number {
    const lowHpNow = sim.boss.hp > 0 && sim.boss.hp < CFG.bossMaxHp * 0.35;
    if (!sim.shieldUp || !lowHpNow) return 0;
    const cycle = (sim.phase * 0.14 + gi * 0.5) % 1;
    return cycle < 0.4 ? Math.sin((cycle / 0.4) * Math.PI) : 0;
  }
  function minionVisualPos(gi: number): [number, number, number] {
    // Putaran 34: saat boss menutup mata (perisai pulih) dua anak buah
    // saling bertukar posisi dengan lompatan kecil; visual saja, pola
    // serangan tetap dan posisi kena/ludah mengikuti posisi visual ini.
    const targetIdx = sim.minionSwapped ? 1 - gi : gi;
    let base = minionPos(targetIdx, sim.phase);
    if (sim.minionSwapT > 0) {
      const swapK = Math.min(1, Math.max(0, 1 - sim.minionSwapT / 1.1));
      const easeK = swapK * swapK * (3 - 2 * swapK);
      const from = minionPos(1 - targetIdx, sim.phase);
      base = [
        from[0] + (base[0] - from[0]) * easeK,
        from[1] + (base[1] - from[1]) * easeK + Math.sin(swapK * Math.PI) * (gi === 0 ? 0.85 : 0.35),
        from[2] + (base[2] - from[2]) * easeK + Math.sin(swapK * Math.PI) * (gi === 0 ? 0.55 : -0.55),
      ];
    }
    // Berbisik sebelum volley: dua anak buah mendekatkan kepala
    // sebentar (geser kecil ke tengah, tidak menutupi titik lemah).
    if (sim.whisperT > 0) {
      const wEnv = Math.sin((1 - sim.whisperT / 1.4) * Math.PI);
      const wSide = targetIdx === 0 ? -1 : 1;
      base = [base[0] - wSide * 0.3 * wEnv, base[1] + 0.14 * wEnv, base[2]];
    }
    const panic = minionPanic01(gi);
    if (panic <= 0) return base;
    const side = targetIdx === 0 ? -1 : 1;
    return [
      base[0] + side * 0.3 * panic + Math.sin(sim.phase * 7 + gi * 2.1) * 0.45 * panic,
      base[1] - 0.85 * panic + Math.abs(Math.sin(sim.phase * 9 + gi * 1.7)) * 0.18 * panic,
      base[2],
    ];
  }
  // Menguap lebar sesekali saat boss diam (putaran 34, visual saja).
  function yawn01At(phase: number): number {
    if (!sim.shieldUp || sim.status !== 'playing') return 0;
    const yawnCycle = phase % 26;
    return yawnCycle > 20 && yawnCycle < 23.4
      ? Math.sin(((yawnCycle - 20) / 3.4) * Math.PI)
      : 0;
  }

  // Reaksi anak buah (visual saja): melompat kegirangan sekali saat
  // ludahannya mengenai Raka, menunduk lesu sebentar saat meleset.
  function minionJoy01(gi: number): number {
    const t = sim.minionJoyT[gi] ?? 0;
    return t > 0 ? Math.sin((1 - t / 0.75) * Math.PI) : 0;
  }
  function minionDroop01(gi: number): number {
    const t = sim.minionDroopT[gi] ?? 0;
    return t > 0 ? Math.sin((1 - t / 1.0) * Math.PI) : 0;
  }

  function hurt(msg: string): boolean {
    if (hitRaka(sim.core, sim.t)) {
      playSfx('hurt');
      emitScreenFx('hurt');
      sim.hurtT = 0.35;
      scoreResetStreak(sim.score);
      sim.message = msg;
      sim.messageT = 2.2;
      return true;
    }
    return false;
  }

  function shoot() {
    if (sim.shotCd > 0) return;
    sim.shotCd = sim.core.speedT > 0 ? 0.22 : REF.cyclops.shotCooldownSeconds;
    sim.bowstringT = 0.5; // tali busur bergetar sebentar sesudah panah dilepas
    sim.bowGustT = 0.75; // hembusan angin kecil dari busur menggerakkan rumput
    sim.lastPlayerShotPhase = sim.phase;
    // Anak panah di tabung punggung berkurang satu demi satu secara
    // visual; terisi lagi di antara gelombang (regenShield).
    sim.quiverArrows = Math.max(0, sim.quiverArrows - 1);
    playSfx('arrow');
    const charged = true; // ketuk langsung: damage tarikan penuh
    const triple = sim.tripleReady;
    sim.tripleReady = false;
    // Bantuan bidik pemaaf yang sama untuk semua simpul: bidikan di dekat
    // titik lemah diarahkan tepat ke titik bercahaya itu dan simpulnya
    // terkunci pada panah ini, jadi ketukan sah selalu tercatat pecah —
    // tidak ada kondisi tersembunyi yang menolaknya sebagai meleset.
    let lockedNodeId: number | null = null;
    // Ketukan yang memang mengarah ke Bola Hadiah tidak boleh dibelokkan
    // bantuan bidik ke simpul terdekat: bola itu yang harus terambil.
    const nodeInAssistRange =
      sim.shieldUp &&
      sim.nodes.some((n) => {
        if (n.broken) return false;
        const pos = nodePos(n);
        return Math.hypot(pos[0] - sim.aimX, pos[1] - sim.aimY) < 1.0;
      });
    const aimingAtReward =
      !nodeInAssistRange &&
      sim.reward !== null && Math.hypot(sim.reward.x - sim.aimX, sim.reward.y - sim.aimY) < 1.15;
    if (sim.shieldUp && !aimingAtReward) {
      let bestD = 1.0;
      for (const n of sim.nodes) {
        if (n.broken) continue;
        const pos = nodePos(n);
        const d = Math.hypot(pos[0] - sim.aimX, pos[1] - sim.aimY);
        if (d < bestD) {
          bestD = d;
          lockedNodeId = n.id;
          sim.aimX = pos[0];
          sim.aimY = pos[1];
        }
      }
    }
    sim.arrows.push({
      id: sim.nextId++,
      from: [-0.3, 1.05, 3.5],
      to: [sim.aimX, sim.aimY, NODE_PLANE_Z],
      t: 0,
      dur: REF.cyclops.arrowTravelSeconds,
      charged,
      triple,
      resolved: false,
      nodeId: lockedNodeId,
    });
  }

  // Panah yang meleset keluar kubah/badan jatuh dan menancap sebentar
  // di tanah dengan getaran kecil lalu memudar (putaran 34, visual saja).
  function dropGroundArrow(target: [number, number, number]) {
    sim.groundArrows.push({
      x: Math.max(-4.1, Math.min(4.1, target[0])),
      z: NODE_PLANE_Z + 1.3 + Math.max(0, Math.min(3.2, (8.4 - target[1]) * 0.38)),
      age: 0,
      seed: sim.phase * 5.3 + sim.nextId,
    });
    sim.groundArrows = sim.groundArrows.slice(-5);
  }

  function resolveArrow(a: Arrow) {
    const target: [number, number, number] = a.to;
    // Ketukan yang mengenai simpul (terkunci bantuan bidik atau di dalam
    // radius kena yang sama untuk semua simpul) selalu diproses sebagai
    // kena simpul lebih dulu; Bola Hadiah/kelelawar kecil tidak boleh
    // menyela dan mengubahnya jadi meleset.
    const nodePriority =
      sim.shieldUp &&
      sim.nodes.some(
        (n) =>
          !n.broken &&
          (n.id === a.nodeId ||
            Math.hypot(nodePos(n)[0] - target[0], nodePos(n)[1] - target[1]) < NODE_HIT_RADIUS),
      );
    // Bola Hadiah ditembak dengan ketuk langsung.
    if (!nodePriority && sim.reward && Math.hypot(sim.reward.x - target[0], sim.reward.y - target[1]) < 1.15) {
      sim.rewardFx = { x: sim.reward.x, y: sim.reward.y, z: sim.reward.z, age: 0, color: REWARD_COLORS[sim.reward.kind] };
      const resolved = grantReward(sim.core, sim.reward.kind, { x: sim.reward.x, y: sim.reward.y, z: sim.reward.z });
      sim.lastShot = `kena Bola Hadiah (${REWARD_LABELS[resolved]}) t=${fmtDtk(sim.t)}`;
      sim.message = `Bola Hadiah: ${REWARD_LABELS[resolved]}`;
      sim.messageT = 2.2;
      sim.reward = null;
      sim.rewardTimer = nextRewardDelay();
      return;
    }
    // Anak buah mini Cyclops bisa DITEMBAK JATUH (skor kecil, boss
    // memanggil pengganti sesudah jeda); proyektil ludahnya juga bisa
    // ditembak di udara.
    // Ludah utama maupun ludah kedua volley sinkron sama-sama bisa
    // ditembak jatuh di udara.
    for (const sp of nodePriority ? [] : [sim.spit, sim.spit2]) {
      if (!sp) continue;
      const k = Math.min(1, sp.t / sp.dur);
      const sx = sp.fx + (0 - sp.fx) * k;
      const sy = sp.fy + (2.3 - sp.fy) * k;
      if (Math.hypot(sx - target[0], sy - target[1]) < 0.85) {
        // Ludah yang ditembak jatuh memercik di tanah jadi noda lendir.
        sim.spitSplats.push({ x: sx, z: sp.fz + (4.6 - sp.fz) * k, age: 0 });
        sim.minionDroopT[sp.idx] = 1.0; // ludahannya gagal: menunduk lesu
        if (sim.spit === sp) sim.spit = null;
        if (sim.spit2 === sp) sim.spit2 = null;
        playSfx('hit');
        emitJuice({ x: sx, y: sy, z: NODE_PLANE_Z, text: mode === 'bebas' ? '+20' : 'KENA!', kind: 'crystal', color: '#a3e635' });
        if (mode === 'bebas') scoreSuccess(sim.score, 20);
        sim.lastShot = `proyektil anak buah ditembak jatuh t=${fmtDtk(sim.t)}`;
        return;
      }
    }
    if (!nodePriority) {
      for (let gi = 0; gi < 2; gi += 1) {
        if (!sim.minionAlive[gi]) continue;
        const gp = minionVisualPos(gi);
        if (Math.hypot(gp[0] - target[0], gp[1] + 0.75 - target[1]) < 0.95) {
          sim.minionAlive[gi] = false;
          sim.minionRespawnT[gi] = 6;
          if (sim.minionAtkIdx === gi) { sim.minionAtkIdx = -1; sim.minionTelegraphT = 0; sim.minionVolley = false; }
          else if (sim.minionVolley) sim.minionVolley = false; // volley batal: tinggal satu anak buah
          playSfx('hit');
          emitJuice({ x: gp[0], y: gp[1] + 1.3, z: gp[2], text: mode === 'bebas' ? 'ANAK BUAH JATUH +40' : 'ANAK BUAH JATUH!', kind: 'crystal', color: '#a3e635', scale: 1.5, duration: 1.1 });
          if (mode === 'bebas') scoreSuccess(sim.score, 40);
          addPower(sim.core, 10);
          sim.lastShot = `anak buah mini Cyclops ditembak jatuh t=${fmtDtk(sim.t)}`;
          sim.message = 'Anak buah Cyclops jatuh! Boss akan memanggil pengganti.';
          sim.messageT = 1.8;
          return;
        }
      }
    }
    // Kelelawar kecil (target bergerak), kecuali panah ini mengenai simpul.
    for (const mb of nodePriority ? [] : sim.miniBats) {
      if (Math.hypot(mb.x - target[0], mb.y - target[1]) < 0.8 && mb.z > -6) {
        const [mx, my, mz] = [mb.x, mb.y, mb.z];
        mb.z = -999;
        playSfx('hit');
        emitJuice({ x: mx, y: my, z: mz, text: mode === 'bebas' ? '+40' : 'KENA!', kind: 'crystal', color: '#e9d5ff' });
        if (mode === 'bebas') scoreSuccess(sim.score, 40);
        sim.lastShot = `kena kelelawar kecil t=${fmtDtk(sim.t)}`;
        addPower(sim.core, 10);
        sim.message = 'Kelelawar kecil tertembak jatuh!';
        sim.messageT = 1.5;
        return;
      }
    }
    if (sim.shieldUp) {
      // Cari titik lemah terdekat dari titik bidik (triple: hingga 3 node).
      // Jarak bidik diukur pada bidang permukaan kubah (x-y): bidikan tepat
      // di titik lemah yang terlihat selalu kena.
      const candidates = sim.nodes
        .filter((n) => !n.broken)
        .map((n) => {
          const pos = nodePos(n);
          return { n, d: Math.hypot(pos[0] - target[0], pos[1] - target[1]) };
        })
        .sort((x, y) => x.d - y.d);
      // Simpul terkunci dari ketukan selalu kena; simpul lain memakai
      // radius kena yang sama persis (NODE_HIT_RADIUS) tanpa kecuali.
      const locked = a.nodeId != null ? candidates.find((c) => c.n.id === a.nodeId) : undefined;
      const hits = a.triple
        ? candidates.filter((c) => c.d < 1.9 || c === locked).slice(0, 3)
        : locked
          ? [locked]
          : candidates.filter((c) => c.d < NODE_HIT_RADIUS).slice(0, 1);
      if (hits.length === 0) {
        // Panah yang mengenai kubah (bukan titik lemah) menancap sebentar,
        // bergoyang kecil, lalu jatuh memudar; layar bergetar sangat kecil.
        if ((target[0] / 4.3) ** 2 + ((target[1] - 4.1) / 5.0) ** 2 <= 1) {
          sim.stuckArrows.push({ x: target[0], y: target[1], z: target[2] + 0.15, age: 0, seed: sim.phase * 7 + sim.nextId });
          sim.stuckArrows = sim.stuckArrows.slice(-6);
          // Kubah membentuk lekukan kecil sesaat di titik tumbukan
          // lalu memantul kembali, disertai cincin riak kecil.
          sim.domeDents.push({ x: target[0], y: target[1], z: target[2] + 0.18, born: sim.phase });
          sim.domeDents = sim.domeDents.slice(-5);
          sim.domeShakeT = 0.18;
        } else {
          dropGroundArrow(target);
        }
        // Panah meleset tipis melewati dekat mata: boss menutupi mata
        // sebentar dengan tangan lalu menurunkannya (visual saja).
        if (Math.hypot(target[0] - DOME_POS[0], target[1] - DOME_POS[1]) < 2.0) sim.eyeCoverT = 1.1;
        sim.lastShot = `meleset t=${fmtDtk(sim.t)}`;
        sim.cycleMisses += 1;
        sim.nodeHitStreak = 0;
        scoreResetStreak(sim.score);
        playSfx('miss');
        if (sim.t - sim.lastMissJuiceT > 0.9) {
          sim.lastMissJuiceT = sim.t;
          emitJuice({ x: target[0], y: target[1] + 0.65, z: target[2], text: 'MELESET', kind: 'crystal', color: '#cbd5e1', scale: 0.8, duration: 0.8 });
        }
        sim.message = 'Meleset! Bidik simpul bercahaya di perisai Cyclops.';
        sim.messageT = 1.6;
        return;
      }
      for (const { n } of hits) {
        const [nx, ny, nz] = nodePos(n);
        if (n.fake) {
          playSfx('spiked');
          emitJuice({ x: nx, y: ny, z: nz, text: 'UMPAN!', kind: 'crystal', color: '#f0abfc' });
          // Titik umpan ungu: memulihkan 1 titik lemah yang sudah pecah.
          const brokenReal = sim.nodes.find((x) => x.broken && !x.fake);
          if (brokenReal) {
            // Titik lemah lama yang pulih/berpindah meninggalkan bekas
            // kilau redup yang memudar perlahan di kubah.
            const bp = nodePos(brokenReal);
            sim.fadingScars.push({ x: bp[0], y: bp[1], z: bp[2] + 0.55, born: sim.phase });
            brokenReal.broken = false;
            brokenReal.brokenAt = undefined;
            brokenReal.bornAt = sim.phase; // muncul lagi dengan mekar cahaya
          }
          sim.cycleMisses += 1;
          sim.nodeHitStreak = 0;
          sim.lastShot = `kena titik umpan t=${fmtDtk(sim.t)}`;
          sim.message = 'Itu titik umpan! Satu titik lemah pulih kembali.';
          sim.messageT = 1.8;
        } else {
          n.broken = true;
          n.brokenAt = sim.phase;
          sim.hitFx.push({ x: nx, y: ny, z: nz + 0.62, born: sim.phase });
          // Percikan cahaya berbentuk kelopak jatuh pelan seperti daun.
          sim.petalFx.push({ x: nx, y: ny, z: nz + 0.68, born: sim.phase, seed: n.id * 1.93 });
          sim.petalFx = sim.petalFx.slice(-5);
          // Bekas pukulan meninggalkan jaring retak halus yang
          // memudar perlahan (bukan hilang langsung).
          sim.crackWebs.push({ x: nx, y: ny, z: nz + 0.6, born: sim.phase, seed: n.id * 1.37 });
          sim.crackWebs = sim.crackWebs.slice(-8);
          // Benang emas tipis sesaat dari titik kena ke busur Raka, dan
          // satu tetes air mata kecil mengalir dari sudut mata boss.
          sim.goldThreads.push({ x: nx, y: ny, z: nz + 0.62, born: sim.phase });
          sim.goldThreads = sim.goldThreads.slice(-4);
          sim.tears.push({ born: sim.phase, side: n.id % 2 ? -1 : 1 });
          sim.tears = sim.tears.slice(-3);
          sim.eyeIconBlinkT = 0.55; // ikon mata HUD berkedip sekali
          sim.lastShot = `kena simpul t=${fmtDtk(sim.t)}`;
          addPower(sim.core, 25);
          playSfx('glass');
          const gained = mode === 'bebas' ? scoreSuccess(sim.score, 50) : 0;
          emitJuice({ x: nx, y: ny, z: nz, text: mode === 'bebas' ? `+${gained}` : 'PECAH!', kind: 'crystal', color: '#a5f3fc' });
          // Pengumuman fase singkat; SafeFloatingText menyusutkan teks
          // agar selalu muat utuh di bingkai aman HP/tablet.
          const brokenCount = sim.nodes.filter((x) => !x.fake && x.broken).length;
          const realCount = sim.nodes.filter((x) => !x.fake).length;
          if (brokenCount === 1 && realCount > 1) {
            emitJuice({ x: 0, y: DOME_POS[1] + 1.55, z: NODE_PLANE_Z, text: 'PERISAI RETAK!', kind: 'crystal', color: '#fde68a', scale: 1.05, duration: 1.1 });
          }
          // Retakan mencapai setengah jalan menuju pecah: pengumuman
          // singkat sekali per siklus; SafeFloatingText menyusutkan /
          // menurunkan baris teks agar muat utuh di bingkai aman HP.
          if (!sim.shieldWeakAnnounced && brokenCount < realCount && brokenCount * 2 >= realCount) {
            sim.shieldWeakAnnounced = true;
            emitJuice({ x: 0, y: DOME_POS[1] + 1.55, z: NODE_PLANE_Z, text: 'PERISAI MELEMAH!', kind: 'crystal', color: '#fda4af', scale: 0.95, duration: 1.25 });
          }
          // Tersisa SATU titik lemah terakhir sebelum kubah pecah:
          // pengumuman sekali per siklus (perbaikan putaran 34 —
          // kondisi lama tiga perempat tidak pernah terpenuhi pada
          // siklus tiga titik lemah). Teks bingkai-aman
          // SafeFloatingText menyusut otomatis agar muat utuh di
          // bingkai HP/tablet.
          if (!sim.domeNearBreakAnnounced && realCount >= 2 && brokenCount === realCount - 1) {
            sim.domeNearBreakAnnounced = true;
            sim.domeHoldT = 1.6; // boss memegangi kubah sebentar seperti menahan
            emitJuice({ x: 0, y: DOME_POS[1] + 2.25, z: NODE_PLANE_Z, text: 'KUBAH HAMPIR PECAH!', kind: 'crystal', color: '#fb7185', scale: 0.9, duration: 1.3 });
          }
          // Tiga pukulan titik lemah beruntun: boss mengerang (mulut
          // membuka, uap hidung), kubah bergetar kuat, boss mundur
          // setengah langkah. Visual saja, pola serangan tidak berubah.
          sim.nodeHitStreak += 1;
          if (sim.nodeHitStreak >= 3) {
            sim.nodeHitStreak = 0;
            sim.bossGroanT = 1.4;
            playSfx('roar');
          }
        }
      }
      if (sim.nodes.filter((n) => !n.fake).every((n) => n.broken)) {
        playSfx('shieldBreak');
        emitScreenFx('special');
        emitJuice({ x: DOME_POS[0], y: DOME_POS[1] + 1.55, z: NODE_PLANE_Z, text: 'MATA TERBUKA!', kind: 'crystal', color: '#a5f3fc', scale: 1.15, duration: 1.2 });
        sim.shieldUp = false;
        sim.shatterT = 0;
        sim.shardLanded = false;
        // Jaring retak bekas pukulan menetap samar sampai kubah pecah;
        // sesudah pecah bekasnya ikut hilang bersama kubah.
        sim.crackWebs = [];
        sim.domeSpitStains = [];
        sim.eyeCloseAnnounced = false;
        sim.eyeLockAnnounced = false;
        // Sisa serpihan kecil berkilau di tanah sebentar sesudah pecah.
        sim.groundShards = Array.from({ length: 14 }, (_, i) => ({
          x: Math.sin(i * 12.9898 + sim.phase) * 3.3,
          z: NODE_PLANE_Z - 0.3 + ((i * 29) % 7) * 0.42,
          born: sim.phase,
          seed: i * 1.71,
        }));
        sim.exposedT = REF.cyclops.eyeOpenSeconds; // mata terbuka 5 detik
        if (sim.cycleMisses === 0) {
          sim.tripleReady = true;
          sim.core.power = 100;
          sim.message = 'Semua simpul pecah tanpa meleset! Mata Cyclops terbuka — Tiga Panah Kembar siap!';
        } else {
          sim.message = 'Mata Cyclops terbuka! Panah matanya sekarang (5 detik)!';
        }
        sim.messageT = 2.4;
        sim.cycleMisses = 0;
      }
      return;
    }
    // Perisai turun: bidik tubuh Bat.
    const dBody = Math.hypot(target[0] - BODY_CENTER[0], target[1] - BODY_CENTER[1]);
    if (dBody < 2.1) {
      sim.lastShot = `kena mata/badan Cyclops t=${fmtDtk(sim.t)}`;
      playSfx('hit');
      if (mode === 'cerita') {
        const dmg = a.triple ? TRIPLE_BURST : SHOT_DMG;
        damageBoss(sim.boss, dmg);
        sim.hitFlashT = 0.15;
        emitJuice({ x: target[0], y: target[1], z: target[2], text: `-${dmg}`, kind: 'crystal', color: '#fde68a' });
      } else {
        const gained = scoreSuccess(sim.score, a.triple ? 120 : 60);
        emitJuice({ x: target[0], y: target[1], z: target[2], text: `+${gained}`, kind: 'crystal', color: '#fde68a' });
      }
    } else {
      dropGroundArrow(target);
      // Meleset tipis di dekat mata terbuka: boss menutupi mata sebentar.
      if (Math.hypot(target[0] - DOME_POS[0], target[1] - DOME_POS[1]) < 2.6) sim.eyeCoverT = 1.1;
      sim.lastShot = `meleset t=${fmtDtk(sim.t)}`;
      scoreResetStreak(sim.score);
      playSfx('miss');
      if (sim.t - sim.lastMissJuiceT > 0.9) {
          sim.lastMissJuiceT = sim.t;
          emitJuice({ x: target[0], y: target[1] + 0.65, z: target[2], text: 'MELESET', kind: 'crystal', color: '#cbd5e1', scale: 0.8, duration: 0.8 });
        }
    }
  }

  function regenShield() {
    const free = mode === 'bebas';
    const enraged = free ? sim.wave >= 3 : isEnraged(sim.boss);
    if (free) sim.wave += 1;
    const count = enraged ? REF.cyclops.nodeCountMax : Math.min(4, REF.cyclops.nodeCountMin + (free ? Math.floor((sim.wave - 1) / 2) : 0));
    // Titik lemah lama yang berpindah tempat meninggalkan bekas kilau
    // redup di kubah baru, memudar perlahan.
    for (const old of sim.nodes.filter((n) => !n.fake)) {
      const op = nodePos(old);
      sim.fadingScars.push({ x: op[0], y: op[1], z: op[2] + 0.55, born: sim.phase });
      // Titik lemah yang berpindah meninggalkan bayangan sisa samar
      // di posisi lama yang memudar dalam sekejap.
      sim.nodeAfterimages.push({ x: op[0], y: op[1], z: op[2] + 0.43, born: sim.phase });
    }
    sim.nodeAfterimages = sim.nodeAfterimages.slice(-6);
    sim.fadingScars = sim.fadingScars.slice(-8);
    // Titik lemah berpindah lebih hidup: yang lama mengecil berputar
    // cepat lalu melompat ke posisi baru (percikan + mekar cahaya).
    const oldNodePos = sim.nodes.filter((n) => !n.fake).map((n) => nodePos(n));
    sim.nodes = makeNodes(count, enraged, sim.nextId);
    for (const n of sim.nodes) n.bornAt = sim.phase; // mekar cahaya saat muncul
    sim.crackWebs = [];
    sim.domeSpitStains = [];
    sim.quiverArrows = 8; // tabung punggung terisi lagi di antara gelombang
    sim.minionResumePending = true; // anak buah menyerang lagi sesudah mata menutup
    sim.nodeJumpFx = sim.nodes
      .filter((n) => !n.fake)
      .map((n, i) => {
        const from = oldNodePos[i % Math.max(1, oldNodePos.length)] ?? nodePos(n);
        const to = nodePos(n);
        return { fx: from[0], fy: from[1], fz: from[2] + 0.55, tx: to[0], ty: to[1], tz: to[2] + 0.55, born: sim.phase };
      });
    sim.nextId += count + 1;
    sim.shieldUp = true;
    sim.shatterT = -1;
    sim.reformT = 0;
    sim.shieldWeakAnnounced = false;
    sim.domeNearBreakAnnounced = false;
    sim.eyeLockAnnounced = false;
    sim.stuckArrows = [];
    // Boss menutup mata: anak buah saling bertukar posisi dengan
    // lompatan kecil (visual saja, pola serangan tetap).
    sim.minionSwapped = !sim.minionSwapped;
    sim.minionSwapT = 1.1;
    // Pengumuman titik lemah berpindah posisi; SafeFloatingText
    // menyusut otomatis agar muat utuh di bingkai aman HP/tablet.
    sim.nodeMoveAnnounceT = 1.25;
    // Mata baru menutup & kubah terbentuk lagi: kubah meredup sesaat
    // lalu kembali normal; pengumuman SIKLUS BARU! menyusul sesudah
    // pengumuman titik lemah pindah memudar (teks bingkai-aman
    // SafeFloatingText lewat emitJuice, menyusut otomatis).
    sim.domeDimT = 1.15;
    sim.siklusAnnounceAt = sim.phase + 1.45;
    emitJuice({ x: 0, y: DOME_POS[1] + 2.5, z: NODE_PLANE_Z, text: 'TITIK LEMAH PINDAH!', kind: 'crystal', color: '#a5f3fc', scale: 0.9, duration: 1.25 });
    if (free) {
      playSfx('wave');
      emitJuice({ x: DOME_POS[0], y: DOME_POS[1] + 1.7, z: NODE_PLANE_Z, text: `GELOMBANG ${sim.wave}`, kind: 'crystal', color: '#fef08a' });
    }
    sim.message = enraged
      ? 'Perisai pulih — 5 titik lemah acak + titik umpan ungu!'
      : 'Perisai Cyclops pulih; titik lemah acak tersebar di badannya.';
    sim.messageT = 2.2;
  }

  function doSpecial() {
    if (!consumeSpecial(sim.core)) return;
    playSfx('special');
    emitScreenFx('special');
    emitJuice({ x: sim.aimX, y: sim.aimY + 0.4, z: NODE_PLANE_Z, text: 'TIGA PANAH!', kind: 'crystal', color: '#fde68a' });
    sim.tripleReady = true;
    sim.message = 'Tembakan Tiga Panah Kembar siap! Lepaskan satu tembakan menyebar.';
    sim.messageT = 2;
  }

  function step(dt: number) {
    sim.t += dt;
    tickRewards(sim.core, dt);
    sim.score.doubleActive = sim.core.doubleT > 0;
    sim.shotCd = Math.max(0, sim.shotCd - dt);
    // Ketukan sah saat jeda tembak tidak dibuang: ditembakkan begitu jeda
    // selesai, ke titik ketuk aslinya.
    if (sim.pendingShot && sim.shotCd <= 0) {
      const [px, py] = sim.pendingShot;
      sim.pendingShot = null;
      sim.aimX = px;
      sim.aimY = py;
      shoot();
    }
    const free = mode === 'bebas';
    const enraged = free ? sim.wave >= 3 : isEnraged(sim.boss);
    if (enraged && !sim.enrageAnnounced) {
      sim.enrageAnnounced = true;
      playSfx('roar');
      emitScreenFx('enrage');
      sim.message = 'Cyclops MARAH! Laser mata mengunci bidikanmu — geser titik bidik!';
      sim.messageT = 2.6;
    }
    sim.hitFlashT = Math.max(0, sim.hitFlashT - dt);
    sim.hurtT = Math.max(0, sim.hurtT - dt);
    for (const splat of sim.spitSplats) splat.age += dt;
    sim.spitSplats = sim.spitSplats.filter((splat) => splat.age < 4.5);
    sim.fadingScars = sim.fadingScars.filter((scar) => sim.phase - scar.born < 3.2);
    sim.domeDents = sim.domeDents.filter((dent) => sim.phase - dent.born < 0.65);
    // Jaring retak bekas pukulan TIDAK memudar hilang: menetap samar
    // sampai kubah pecah (dibersihkan saat kubah hancur/pulih).
    sim.eyeCoverT = Math.max(0, sim.eyeCoverT - dt);
    sim.goldThreads = sim.goldThreads.filter((th) => sim.phase - th.born < 0.75);
    sim.domeSpitStains = sim.domeSpitStains.filter((st) => sim.phase - st.born < 3.4);
    sim.nodeAfterimages = sim.nodeAfterimages.filter((ghost) => sim.phase - ghost.born < 0.9);
    sim.tears = sim.tears.filter((tear) => sim.phase - tear.born < 3.8);
    sim.minionJoyT = [
      Math.max(0, (sim.minionJoyT[0] ?? 0) - dt),
      Math.max(0, (sim.minionJoyT[1] ?? 0) - dt),
    ];
    sim.minionDroopT = [
      Math.max(0, (sim.minionDroopT[0] ?? 0) - dt),
      Math.max(0, (sim.minionDroopT[1] ?? 0) - dt),
    ];
    sim.bowstringT = Math.max(0, sim.bowstringT - dt);
    sim.petalFx = sim.petalFx.filter((fx) => sim.phase - fx.born < 2.3);
    sim.whisperT = Math.max(0, sim.whisperT - dt);
    sim.domeDimT = Math.max(0, sim.domeDimT - dt);
    if (sim.siklusAnnounceAt >= 0 && sim.phase >= sim.siklusAnnounceAt) {
      sim.siklusAnnounceAt = -1;
      sim.siklusBaruAnnounced += 1;
      emitJuice({ x: 0, y: DOME_POS[1] + 2.5, z: NODE_PLANE_Z, text: 'SIKLUS BARU!', kind: 'crystal', color: '#fef08a', scale: 0.95, duration: 1.25 });
    }
    // Nyawa boss rendah: sesekali satu anak buah melempar batu kecil
    // ke kubah sebagai "bantuan" (bukan ke Raka); batu memantul dari
    // kubah lalu jatuh memudar. Visual saja.
    const bossLowNow = mode === 'cerita'
      ? sim.boss.hp > 0 && sim.boss.hp < CFG.bossMaxHp * 0.35
      : sim.wave >= 4;
    if (sim.helpStone && sim.phase - sim.helpStone.born > 1.9) sim.helpStone = null;
    if (bossLowNow && sim.shieldUp && sim.status === 'playing' && !sim.helpStone) {
      sim.helpStoneTimer -= dt;
      if (sim.helpStoneTimer <= 0) {
        const aliveIdx = [0, 1].filter((gi) => sim.minionAlive[gi]);
        if (aliveIdx.length > 0) {
          const idx = aliveIdx[Math.floor(Math.random() * aliveIdx.length)] ?? 0;
          const gp = minionVisualPos(idx);
          const side = gp[0] > 0 ? 1 : -1;
          sim.helpStone = { fx: gp[0], fy: gp[1] + 0.8, fz: gp[2], tx: side * 3.55, ty: 2.35, born: sim.phase, idx };
        }
        sim.helpStoneTimer = 7 + Math.random() * 4;
      }
    }
    // Sebelum volley serentak berikutnya: dua anak buah berbisik
    // sebentar lalu kembali ke posisi serang sebelum telegraf mulai.
    if (
      sim.shieldUp && sim.status === 'playing' &&
      sim.minionAlive[0] && sim.minionAlive[1] &&
      sim.minionAtkIdx < 0 && !sim.spit && !sim.spit2 &&
      (sim.minionAttackCount + 1) % 4 === 0 &&
      sim.whisperForCount !== sim.minionAttackCount + 1 &&
      sim.minionAtkT <= 2.1 && sim.minionAtkT > 1.2
    ) {
      sim.whisperForCount = sim.minionAttackCount + 1;
      sim.whisperT = 1.4;
    }
    sim.bowGustT = Math.max(0, sim.bowGustT - dt);
    sim.domeHoldT = Math.max(0, sim.domeHoldT - dt);
    // Pupil boss bergerak pelan mengikuti posisi/bidikan Raka.
    const pupilTx = Math.max(-1, Math.min(1, sim.aimX / 4));
    const pupilTy = Math.max(-1, Math.min(1, (sim.aimY - DOME_POS[1]) / 3));
    const pupilK = Math.min(1, dt * 2.1);
    sim.pupilX += (pupilTx - sim.pupilX) * pupilK;
    sim.pupilY += (pupilTy - sim.pupilY) * pupilK;
    // Kilau kubah berubah sangat pelan biru -> ungu samar seiring
    // titik lemah yang pecah dalam siklus ini; siklus baru (semua
    // titik lemah utuh lagi) mengembalikannya ke biru normal.
    const realNow = sim.nodes.filter((n) => !n.fake);
    const hueTarget = realNow.length ? realNow.filter((n) => n.broken).length / realNow.length : 0;
    sim.domeHue01 += (hueTarget - sim.domeHue01) * Math.min(1, dt * 0.55);
    sim.eyeIconBlinkT = Math.max(0, sim.eyeIconBlinkT - dt);
    sim.spitOnRakaT = Math.max(0, sim.spitOnRakaT - dt);
    sim.rakaArmShakeT = Math.max(0, sim.rakaArmShakeT - dt);
    sim.minionSwapT = Math.max(0, sim.minionSwapT - dt);
    sim.nodeMoveAnnounceT = Math.max(0, sim.nodeMoveAnnounceT - dt);
    for (const ga of sim.groundArrows) ga.age += dt;
    sim.groundArrows = sim.groundArrows.filter((ga) => ga.age < 2.3);
    // Saat membidik Raka memejamkan satu mata sebentar secara berkala.
    if (sim.aimSquintT > 0) sim.aimSquintT = Math.max(0, sim.aimSquintT - dt);
    else if (sim.status === 'playing') {
      sim.aimSquintTimer -= dt;
      if (sim.aimSquintTimer <= 0) {
        sim.aimSquintT = 0.55;
        sim.aimSquintTimer = 4.8;
      }
    }
    sim.hitFx = sim.hitFx.filter((fx) => sim.phase - fx.born < 1.4);
    sim.domeShakeT = Math.max(0, sim.domeShakeT - dt);
    sim.bossGroanT = Math.max(0, sim.bossGroanT - dt);
    sim.groundShards = sim.groundShards.filter((s) => sim.phase - s.born < 3.2);
    sim.nodeJumpFx = sim.nodeJumpFx.filter((fx) => sim.phase - fx.born < 1.1);
    for (const sa of sim.stuckArrows) sa.age += dt;
    sim.stuckArrows = sim.stuckArrows.filter((sa) => sa.age < 1.7);
    if (sim.rewardFx) { sim.rewardFx.age += dt; if (sim.rewardFx.age > 0.9) sim.rewardFx = null; }
    for (const puff of sim.hissPuffs) puff.age += dt;
    sim.hissPuffs = sim.hissPuffs.filter((puff) => puff.age < 0.8);
    // Tetesan ludah jatuh dari busur ludahan lalu mendesis di tanah.
    for (const drop of sim.spitDrops) {
      drop.age += dt;
      drop.vy -= dt * 5.5;
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;
      drop.z += dt * 1.4;
      if (drop.y <= 0.06 && drop.age < 9) {
        drop.age = 99;
        sim.hissPuffs.push({ x: drop.x, z: drop.z, age: 0 });
      }
    }
    sim.spitDrops = sim.spitDrops.filter((drop) => drop.age < 2.5);
    sim.minionBreathT = [
      Math.max(0, (sim.minionBreathT[0] ?? 0) - dt),
      Math.max(0, (sim.minionBreathT[1] ?? 0) - dt),
    ];
    sim.messageT = Math.max(0, sim.messageT - dt);
    if (sim.messageT === 0) sim.message = '';
    sim.orbit += dt * (enraged ? 0.9 : 0.5);
    // Laser mata enrage: mengunci titik bidik sesaat; geser bidikan untuk lolos.
    if (enraged && sim.status === 'playing') {
      if (sim.laserCharge > 0) {
        sim.laserCharge += dt;
        if (sim.laserCharge >= 1.1) {
          sim.laserCharge = 0;
          sim.laserT = 5 + Math.random() * 2;
          playSfx('laser');
          if (Math.hypot(sim.aimX - sim.laserX, sim.aimY - sim.laserY) < 0.85) hurt('Terkena laser mata Cyclops! -1 Hati');
        }
      } else {
        sim.laserT -= dt;
        if (sim.laserT <= 0) { sim.laserCharge = 0.001; sim.laserX = sim.aimX; sim.laserY = sim.aimY; }
      }
    }
    if (sim.shatterT >= 0 && sim.shatterT < 1) sim.shatterT = Math.min(1, sim.shatterT + dt * 1.8);
    // Serpihan kubah terbesar menyentuh tanah: getar layar sangat
    // kecil dan singkat, sekali saja per pecahan.
    if (!sim.shieldUp && sim.shatterT >= 0.62 && !sim.shardLanded) {
      sim.shardLanded = true;
      sim.domeShakeT = Math.max(sim.domeShakeT, 0.22);
    }
    if (sim.reformT < 1) sim.reformT = Math.min(1, sim.reformT + dt * 1.4);

    // Bidik: seretan menggerakkan titik bidik menjangkau seluruh kubah;
    // keyboard menggeser halus dan tidak ditimpa posisi penunjuk diam.
    // Pemetaan penunjuk -> titik bidik memakai unproyeksi kamera sebenarnya
    // (FOV 56, aspek layar apa pun) ke bidang cincin simpul: mengetuk
    // simpul yang terlihat selalu menaruh bidikan tepat di simpul itu,
    // termasuk simpul samping/terakhir. Skala tetap khas satu aspek layar
    // membuat simpul samping bergeser dari bidikan dan selalu meleset.
    const p = input.current.pointer;
    const pointerAim = (): [number, number] => {
      camera.updateMatrixWorld();
      const ray = new THREE.Vector3(p.nx, -p.ny, 0.5).unproject(camera).sub(camera.position);
      const t = ray.z !== 0 ? (NODE_PLANE_Z - camera.position.z) / ray.z : -1;
      if (t > 0) {
        return [
          Math.max(-4.6, Math.min(4.6, camera.position.x + ray.x * t)),
          Math.max(0.4, Math.min(8.4, camera.position.y + ray.y * t)),
        ];
      }
      return [
        Math.max(-4.6, Math.min(4.6, p.nx * 4.25)),
        Math.max(0.4, Math.min(8.4, 2.89 - p.ny * 9.23)),
      ];
    };
    if (p.nx !== sim.lastPointerNx || p.ny !== sim.lastPointerNy) {
      sim.lastPointerNx = p.nx;
      sim.lastPointerNy = p.ny;
      const [tx, ty] = pointerAim();
      if (p.down) {
        // Seretan/ketukan: bidikan menempel jari tanpa tertinggal.
        sim.aimX = tx;
        sim.aimY = ty;
      } else {
        const aimK = 1 - Math.exp(-dt * 18);
        sim.aimX += (tx - sim.aimX) * aimK;
        sim.aimY += (ty - sim.aimY) * aimK;
      }
    }
    const keys = input.current.keys;
    // Ketukan keyboard tunggal menggeser bidikan selangkah (aksesibilitas).
    if (drainEvents(input.current, ['ArrowLeft', 'KeyA'])) sim.aimX = Math.max(-4.6, sim.aimX - 0.5);
    if (drainEvents(input.current, ['ArrowRight', 'KeyD'])) sim.aimX = Math.min(4.6, sim.aimX + 0.5);
    if (drainEvents(input.current, ['ArrowUp', 'KeyW'])) sim.aimY = Math.min(8.4, sim.aimY + 0.5);
    if (drainEvents(input.current, ['ArrowDown', 'KeyS'])) sim.aimY = Math.max(0.4, sim.aimY - 0.5);
    const holdDt = Math.min(dt, sim.holdAimBudget);
    sim.holdAimBudget = Math.max(0, sim.holdAimBudget - holdDt);
    if (keys.has('ArrowLeft') || keys.has('KeyA')) sim.aimX = Math.max(-4.6, sim.aimX - 4.6 * holdDt);
    if (keys.has('ArrowRight') || keys.has('KeyD')) sim.aimX = Math.min(4.6, sim.aimX + 4.6 * holdDt);
    if (keys.has('ArrowUp') || keys.has('KeyW')) sim.aimY = Math.min(8.4, sim.aimY + 4.6 * holdDt);
    if (keys.has('ArrowDown') || keys.has('KeyS')) sim.aimY = Math.max(0.4, sim.aimY - 4.6 * holdDt);

    // Ketuk langsung: bidikan dipindah seketika ke titik ketuk lalu panah
    // melesat ke situ (tanpa tahan-tarik, tanpa bidikan tertinggal).
    // Satu ketukan menghasilkan PointerDown lalu Tap; Tap yang menyusul
    // PointerDown yang sama bukan tembakan kedua. Ketukan saat jeda
    // tembak disimpan sebagai pendingShot, bukan dibuang.
    drainEvents(input.current, ['PointerUp']);
    const pointerDown = drainEvents(input.current, ['PointerDown']);
    const tap = drainEvents(input.current, ['Tap']);
    if (pointerDown) sim.lastPointerDownT = sim.t;
    if (pointerDown || (tap && sim.t - sim.lastPointerDownT > 0.45)) {
      const [tx, ty] = pointerAim();
      sim.aimX = tx;
      sim.aimY = ty;
      if (sim.shotCd > 0) sim.pendingShot = [tx, ty];
      else shoot();
    } else if (drainEvents(input.current, ['KeyJ'])) {
      if (sim.shotCd > 0) sim.pendingShot = [sim.aimX, sim.aimY];
      else shoot();
    }
    if (drainEvents(input.current, ['Space', 'KeyQ', 'DoubleTap'])) doSpecial();

    // Panah terbang.
    for (const a of sim.arrows) {
      a.t += dt / a.dur;
      if (a.t >= 1 && !a.resolved) {
        a.resolved = true;
        resolveArrow(a);
      }
    }
    sim.arrows = sim.arrows.filter((a) => a.t < 1.15);

    // Jendela terpapar berakhir -> perisai pulih.
    if (!sim.shieldUp && sim.status === 'playing') {
      // Mata terbuka: anak buah berhenti menyerang (telegraf dibatalkan).
      sim.minionAtkIdx = -1;
      sim.minionTelegraphT = 0;
      sim.minionVolley = false;
      sim.exposedT -= dt;
      // Pengumuman MATA MENGUNCI! sesaat sebelum mata terbuka penuh;
      // SafeFloatingText menyusutkan teks agar muat utuh di bingkai
      // aman HP/tablet.
      if (!sim.eyeLockAnnounced && sim.exposedT <= REF.cyclops.eyeOpenSeconds - 0.45) {
        sim.eyeLockAnnounced = true;
        emitJuice({ x: 0, y: DOME_POS[1] + 2.35, z: NODE_PLANE_Z, text: 'MATA MENGUNCI!', kind: 'crystal', color: '#fde68a', scale: 0.9, duration: 1.0 });
      }
      // Pengumuman mata menutup kembali, sekali per siklus;
      // SafeFloatingText menyusutkan teks agar muat utuh di bingkai
      // aman HP/tablet.
      if (!sim.eyeCloseAnnounced && sim.exposedT <= 0.9 && !(mode === 'cerita' && isDefeated(sim.boss))) {
        sim.eyeCloseAnnounced = true;
        emitJuice({ x: DOME_POS[0], y: DOME_POS[1] + 1.55, z: NODE_PLANE_Z, text: 'MATA MENUTUP!', kind: 'crystal', color: '#fda4af', scale: 1.05, duration: 1.1 });
      }
      if (sim.exposedT <= 0 && !(mode === 'cerita' && isDefeated(sim.boss))) {
        const bonusWave = free ? 150 * sim.wave : 0;
        if (free) {
          sim.score.score += bonusWave * rewardScoreMultiplier(sim.core);
          sim.message = `Siklus selesai! Bonus gelombang +${bonusWave}`;
          sim.messageT = 2;
        }
        regenShield();
      }
    }

    // Anak buah mini Cyclops MENYERANG aktif & adil: satu menyerang
    // pada satu waktu, telegraf menyala 1 detik, lalu meludah
    // proyektil ke pemain (tempuh 1,6 dtk, bisa ditembak di udara).
    // Saat mata boss terbuka anak buah berhenti menyerang.
    for (let gi = 0; gi < 2; gi += 1) {
      if (!sim.minionAlive[gi]) {
        const left = (sim.minionRespawnT[gi] ?? 0) - dt;
        sim.minionRespawnT[gi] = left;
        if (left <= 0) sim.minionAlive[gi] = true;
      }
    }
    if (sim.spit || sim.spit2) {
      // Ludah utama dan ludah kedua volley sinkron berjalan bersamaan
      // dengan irama yang sama; keduanya tiba serentak sehingga hati
      // yang berkurang tetap satu (kebal sesaat sesudah kena).
      sim.spitDropT -= dt;
      for (const sp of [sim.spit, sim.spit2]) {
        if (!sp) continue;
        sp.t += dt;
        if (sim.spitDropT <= 0) {
          const kk = Math.min(1, sp.t / sp.dur);
          sim.spitDrops.push({
            x: sp.fx + (0 - sp.fx) * kk,
            y: sp.fy + (2.3 - sp.fy) * kk + Math.sin(kk * Math.PI) * (sp.big ? 1.4 : 0.85) - 0.25,
            z: sp.fz + (4.6 - sp.fz) * kk,
            vx: (sp.fx > 0 ? -1 : 1) * 0.35,
            vy: -0.2,
            age: 0,
          });
          sim.spitDrops = sim.spitDrops.slice(-18);
        }
        if (sp.t >= sp.dur) {
          const spitterIdx = sp.idx;
          if (sim.spit === sp) sim.spit = null;
          if (sim.spit2 === sp) sim.spit2 = null;
          // Ludah yang tidak kena (mis. Raka sedang kebal) memercik di
          // tanah dan meninggalkan noda lendir berkilau yang menguap.
          if (hurt('Ludahan anak buah Cyclops mengenai Raka! -1 Hati')) {
            sim.minionJoyT[spitterIdx] = 0.75; // kena: melompat kecil kegirangan sekali
            // Percikan lendir hijau menempel di pakaian Raka dan memudar
            // pelan; Raka mengibaskan lengan sekali sesudah kena ludah.
            sim.spitOnRakaT = 3.4;
            sim.rakaArmShakeT = 0.75;
          } else {
            sim.minionDroopT[spitterIdx] = 1.0; // meleset: menunduk lesu sebentar
            sim.spitSplats.push({ x: sp.fx > 0 ? 0.85 : -0.85, z: 2.4, age: 0 });
          }
        }
      }
      if (sim.spitDropT <= 0) sim.spitDropT = 0.16;
    } else if (sim.minionTelegraphT > 0) {
      sim.minionTelegraphT -= dt;
      if (sim.minionTelegraphT <= 0 && sim.minionAtkIdx >= 0 && sim.minionAlive[sim.minionAtkIdx]) {
        const gp = minionVisualPos(sim.minionAtkIdx);
        sim.spit = { fx: gp[0], fy: gp[1] + 0.85, fz: gp[2], t: 0, dur: 1.6, idx: sim.minionAtkIdx, big: sim.minionDeepBreath };
        // Volley sinkron: anak buah satunya meludah serentak dengan
        // telegraf pipi mengembang bersamaan (irama serangan tetap).
        if (sim.minionVolley) {
          const other = 1 - sim.minionAtkIdx;
          if (sim.minionAlive[other]) {
            const op = minionVisualPos(other);
            sim.spit2 = { fx: op[0], fy: op[1] + 0.85, fz: op[2], t: 0, dur: 1.6, idx: other, big: false };
            sim.minionBreathT[other] = 0.95;
          }
          sim.minionVolley = false;
        }
        // Sesekali setetes ludah nyasar mengenai kubah dan meninggalkan
        // noda mendesis kecil yang menguap (visual saja).
        if (sim.minionAttackCount % 2 === 1) {
          const side = gp[0] > 0 ? 1 : -1;
          sim.domeSpitStains.push({
            x: side * 3.05,
            y: 2.55 + (sim.minionAttackCount % 3) * 0.55,
            z: NODE_PLANE_Z + 0.25,
            fx: gp[0],
            fy: gp[1] + 0.85,
            born: sim.phase + 0.35,
            seed: sim.minionAttackCount * 1.37,
          });
          sim.domeSpitStains = sim.domeSpitStains.slice(-4);
        }
        sim.lastSpitter = sim.minionAtkIdx;
        playSfx('spiked');
        // Sesudah meludah anak buah menarik napas sebentar (dada
        // mengembang) sebelum ludahan berikutnya.
        sim.minionBreathT[sim.minionAtkIdx] = sim.minionDeepBreath ? 1.25 : 0.95;
        sim.minionAtkIdx = -1;
        sim.minionAtkT = Math.max(4.2, 6.5 - (free ? (sim.wave - 1) * 0.45 : 0));
      }
    } else if (sim.shieldUp && sim.status === 'playing') {
      sim.minionAtkT -= dt;
      if (sim.minionAtkT <= 0) {
        const alive = [0, 1].filter((gi) => sim.minionAlive[gi]);
        if (alive.length > 0) {
          sim.minionAtkIdx = alive[Math.floor(Math.random() * alive.length)] ?? 0;
          sim.minionAttackCount += 1;
          // Sesekali (tiap serangan keempat, dua-duanya hidup) kedua
          // anak buah meludah serentak: volley sinkron.
          sim.minionVolley = sim.minionAttackCount % 4 === 0 && alive.length === 2;
          // Meludah dua kali berturut-turut: napas lebih dalam, pipi
          // memerah, ludah kedua lebih besar dan melengkung lebih tinggi.
          sim.minionDeepBreath = sim.lastSpitter === sim.minionAtkIdx;
          sim.minionTelegraphT = 1;
          // Serangan pertama sesudah mata boss menutup: pengumuman
          // bingkai-aman SafeFloatingText (lewat emitJuice) yang
          // menyusut otomatis agar muat utuh di layar HP/tablet.
          if (sim.minionResumePending) {
            sim.minionResumePending = false;
            sim.minionAttackAnnounced += 1;
            emitJuice({ x: 0, y: DOME_POS[1] + 2.5, z: NODE_PLANE_Z, text: 'ANAK BUAH MENYERANG!', kind: 'crystal', color: '#a3e635', scale: 0.95, duration: 1.3 });
          }
          playSfx('roar');
          sim.message = 'Anak buah Cyclops bersiap meludah — tembak dia atau proyektilnya!';
          sim.messageT = 1.6;
        } else {
          sim.minionAtkT = 2;
        }
      }
    }
    for (const mb of sim.miniBats) {
      mb.z += mb.speed * dt;
      if (mb.z >= 3.2) mb.z = -999;
    }
    sim.miniBats = sim.miniBats.filter((m) => m.z > -100);

    // Bola Hadiah melayang di atas bahu kubah (tidak menutupi titik
    // lemah), besar dan utuh di dalam bingkai aman HP 390x844 serta di
    // DEPAN permukaan kubah agar tidak tertutup kubah: |x|=2,2 dan
    // y=5,15 menaruh pusatnya sekitar NDC (+-0,56, +0,28), jauh dari
    // rim kubah dan tepi layar. Jarak pusat bola ke cincin simpul
    // (pusat 0,3,32 r=1,42) minimal 1,44 unit > radius ambil 1,15,
    // jadi ketukan ke simpul mana pun tidak pernah masuk radius bola
    // dan garis bidik ke semua simpul selalu bersih; bantuan bidik
    // simpul juga selalu menang atas bola (lihat shoot()).
    if (!sim.reward) {
      sim.rewardTimer -= dt;
      if (sim.rewardTimer <= 0) {
        const side = Math.random() < 0.5 ? -1 : 1;
        sim.reward = { kind: nextRewardKind(), x: side * 3.3, y: 8.2, z: DOME_POS[2] + 3.2, t: 0, spin: 0 };
        noteRewardSpawn('cyclops', sim.t);
        sim.message = 'Bola Hadiah muncul di atas kubah — ketuk untuk mengambilnya!';
        sim.messageT = 2.2;
      }
    } else {
      sim.reward.t += dt;
      // Putaran kristal makin cepat saat bidikan Raka mendekatinya
      // (sudut diakumulasi agar tidak melompat).
      const rewardAimDist = Math.hypot(sim.reward.x - sim.aimX, sim.reward.y - sim.aimY);
      const rewardNear01 = Math.min(1, Math.max(0, 1 - rewardAimDist / 4.2));
      sim.reward.spin += dt * (1.15 + rewardNear01 * 3.2);
      if (sim.reward.t > REWARD_VISIBLE_SECONDS) {
        sim.reward = null;
        sim.rewardTimer = nextRewardDelay();
        sim.message = 'Bola Hadiah lewat — yang berikutnya menyusul!';
        sim.messageT = 2.2;
      }
    }

    // Alis tunggal mengerut saat boss membidik/menargetkan (mengunci
    // laser mata, atau mengunci pandangan saat mata baru terbuka),
    // lalu rileks kembali. Visual saja.
    const bossTargeting =
      sim.laserCharge > 0 ||
      (!sim.shieldUp && sim.exposedT > REF.cyclops.eyeOpenSeconds - 1.1);
    sim.browFurrow += ((bossTargeting ? 1 : 0) - sim.browFurrow) * Math.min(1, dt * 3.5);
    // Nyawa boss turun melewati tiap sepertiga: satu tetes air mata
    // kecil mengalir dari sudut mata dan jatuh ke tanah (visual saja).
    if (mode === 'cerita') {
      const tearThresholds = [2 / 3, 1 / 3];
      while (
        sim.tearStage < tearThresholds.length &&
        sim.boss.hp <= CFG.bossMaxHp * (tearThresholds[sim.tearStage] ?? 0)
      ) {
        sim.tears.push({ born: sim.phase + sim.tearStage * 0.7, side: sim.tearStage === 0 ? -1 : 1 });
        sim.tearStage += 1;
      }
    }
    if (mode === 'cerita' && isDefeated(sim.boss)) finish('won');
    else if (sim.core.hearts <= 0) finish('lost');
  }

  function finish(kind: 'won' | 'lost') {
    if (sim.ended) return;
    playSfx(kind === 'won' ? 'win' : 'lose');
    sim.ended = true;
    sim.status = kind === 'won' ? 'won' : 'lost';
    if (kind === 'won') {
      // Anak buah berhenti menyerang, lalu menunduk dan berjalan pergi.
      sim.wonAtPhase = sim.phase;
      sim.spit = null;
      sim.spit2 = null;
      sim.minionVolley = false;
      sim.minionAtkIdx = -1;
      sim.minionTelegraphT = 0;
    }
    const free = mode === 'bebas';
    const payload: Parameters<GameSceneProps['onEnd']>[0] = {
      gameId: 'cyclops',
      mode,
      hasil: kind === 'won' ? 'menang' : 'pingsan',
      sisaHati: sim.core.hearts,
      durasiDetik: sim.t,
      skorAkhir: free ? sim.score.score : 0,
      gelombang: free ? sim.wave : 0,
      bintang: free ? starsForScore(sim.score.score, CFG.starThresholds) : 0,
      rekorBaru: false,
    };
    // Mode cerita boss kalah: boss duduk perlahan ke tanah dan kubah
    // yang pecah menjadi kunang-kunang dulu, baru layar hasil tampil.
    if (kind === 'won' && mode === 'cerita') {
      sim.pendingEnd = { atPhase: sim.phase + 3.0, payload };
    } else {
      onEnd(payload);
    }
  }

  function pushHud() {
    const lowHp = sim.boss.hp > 0 && sim.boss.hp < CFG.bossMaxHp * 0.35;
    const realNodes = sim.nodes.filter((n) => !n.fake);
    const brokenNow = realNodes.filter((n) => n.broken).length;
    const nearestNodeDist = sim.reward
      ? Math.min(...sim.nodes.filter((n) => !n.broken).map((n) => Math.hypot(nodePos(n)[0] - (sim.reward?.x ?? 0), nodePos(n)[1] - (sim.reward?.y ?? 0))), 99)
      : null;
    publishDebug('cyclops', sim.t, [
      `Simpul pecah: ${brokenNow}/${realNodes.length}`,
      `Tembakan terakhir: ${sim.lastShot}`,
      `Mata Cyclops: ${sim.shieldUp ? 'tertutup (perisai naik)' : `TERBUKA · sisa ${fmtDtk(Math.max(0, sim.exposedT))}`}`,
      sim.reward
        ? `Bola Hadiah aktif di (${sim.reward.x.toFixed(1)}, ${sim.reward.y.toFixed(2)}): jarak ke simpul terdekat ${nearestNodeDist !== null && nearestNodeDist < 90 ? nearestNodeDist.toFixed(2) : '—'} unit (radius ambil 1.15)`
        : 'Bola Hadiah aktif: —',
    ]);
    const broken = realNodes.filter((n) => n.broken).length;
    // Telemetri verifikasi probe: posisi layar (NDC) tiap simpul dan Bola
    // Hadiah, hitungan pecah, dan sisa jendela mata terbuka.
    if (typeof window !== 'undefined') {
      camera.updateMatrixWorld();
      const project = (pos: [number, number, number]) => {
        const v = new THREE.Vector3(pos[0], pos[1], pos[2]).project(camera);
        return { x: Number(v.x.toFixed(3)), y: Number(v.y.toFixed(3)) };
      };
      const remaining = realNodes.filter((n) => !n.broken);
      (window as unknown as { __kebunRakaCyclopsNodes?: unknown }).__kebunRakaCyclopsNodes = {
        t: Number(sim.t.toFixed(2)),
        broken,
        total: realNodes.length,
        shieldUp: sim.shieldUp,
        exposedT: Number(Math.max(0, sim.exposedT).toFixed(2)),
        nodes: sim.nodes.map((n) => ({
          id: n.id,
          fake: n.fake,
          broken: n.broken,
          last: remaining.length === 1 && remaining[0]?.id === n.id,
          ...project(nodePos(n)),
        })),
        reward: sim.reward ? project([sim.reward.x, sim.reward.y, sim.reward.z]) : null,
        spitSplats: sim.spitSplats.length,
        fadingScars: sim.fadingScars.length,
        minionPanic: [Number(minionPanic01(0).toFixed(2)), Number(minionPanic01(1).toFixed(2))],
        minionBreath: sim.minionBreathT.map((v) => Number(v.toFixed(2))),
        stuckArrows: sim.stuckArrows.length,
        spitDrops: sim.spitDrops.length,
        shieldWeakAnnounced: sim.shieldWeakAnnounced,
        nodeHitStreak: sim.nodeHitStreak,
        bossGroan: Number(sim.bossGroanT.toFixed(2)),
        groundShards: sim.groundShards.length,
        nodeJumpFx: sim.nodeJumpFx.length,
        minionDeepBreath: sim.minionAtkIdx >= 0 && sim.minionDeepBreath,
        spitBig: sim.spit?.big ?? false,
        eyeCloseAnnounced: sim.eyeCloseAnnounced,
        wonExitT: sim.wonAtPhase >= 0 ? Number((sim.phase - sim.wonAtPhase).toFixed(2)) : -1,
        rewardStyle: 'kristal-mata',
        lowHp,
        domeDents: sim.domeDents.length,
        crackWebs: sim.crackWebs.length,
        nodeAfterimages: sim.nodeAfterimages.length,
        domeNearBreakAnnounced: sim.domeNearBreakAnnounced,
        browFurrow: Number(sim.browFurrow.toFixed(2)),
        tears: sim.tears.length,
        minionJoy: sim.minionJoyT.map((v) => Number(v.toFixed(2))),
        minionDroop: sim.minionDroopT.map((v) => Number(v.toFixed(2))),
        bowstring: Number(sim.bowstringT.toFixed(2)),
        eyeIconBlink: Number(sim.eyeIconBlinkT.toFixed(2)),
        spitOnRaka: Number(sim.spitOnRakaT.toFixed(2)),
        rakaArmShake: Number(sim.rakaArmShakeT.toFixed(2)),
        minionSwapped: sim.minionSwapped,
        minionSwap: Number(sim.minionSwapT.toFixed(2)),
        groundArrows: sim.groundArrows.length,
        aimSquint: Number(sim.aimSquintT.toFixed(2)),
        nodeMoveAnnounce: Number(sim.nodeMoveAnnounceT.toFixed(2)),
        yawn: Number(yawn01At(sim.phase).toFixed(2)),
        pendingEnd: sim.pendingEnd !== null,
        // Telemetri paket detail putaran 39:
        crackWebsPersist: sim.crackWebs.length,
        nodeBloom: sim.nodes.filter((n) => !n.broken && sim.phase - (n.bornAt ?? 0) < 0.9).length,
        eyeReflection: !sim.shieldUp && sim.exposedT < REF.cyclops.eyeOpenSeconds - 0.9,
        domeSpitStains: sim.domeSpitStains.length,
        minionVolley: sim.minionVolley,
        spitCount: (sim.spit ? 1 : 0) + (sim.spit2 ? 1 : 0),
        idleSeconds: Number((sim.phase - sim.lastPlayerShotPhase).toFixed(2)),
        footTap: sim.shieldUp && sim.phase - sim.lastPlayerShotPhase > 6,
        eyeCover: Number(sim.eyeCoverT.toFixed(2)),
        goldThreads: sim.goldThreads.length,
        quiverArrows: sim.quiverArrows,
        shatterFloorWave: !sim.shieldUp && sim.shatterT >= 0 ? Number(Math.min(1, sim.shatterT).toFixed(2)) : -1,
        rewardBlink: sim.reward ? Number((sim.phase % 3.6 < 0.28 ? Math.sin(((sim.phase % 3.6) / 0.28) * Math.PI) : 0).toFixed(2)) : 0,
        rewardSpin: sim.reward ? Number(sim.reward.spin.toFixed(2)) : 0,
        browTwitch: lowHp ? Number((Math.pow(Math.max(0, Math.sin(sim.phase * 1.9)), 12) * Math.sin(sim.phase * 34)).toFixed(2)) : 0,
        crackOrangeGlow: lowHp && sim.crackWebs.length > 0,
        grassWind: Number(Math.sin(sim.phase * 2.3).toFixed(2)),
        birdActive: sim.phase % 26 < 7,
        birdX: Number((-3.9 + ((sim.phase % 26) / 7) * 7.8).toFixed(2)),
        sunBeamShift: Number((Math.sin(sim.phase * 0.035) * 0.55).toFixed(2)),
        minionResumePending: sim.minionResumePending,
        minionAttackAnnounced: sim.minionAttackAnnounced,
        pupil: [Number(sim.pupilX.toFixed(2)), Number(sim.pupilY.toFixed(2))],
        eyeSquint: Number((sim.arrows.some((a) => a.t > 0.4 && a.t < 1) ? 1 : 0).toFixed(2)),
        eyeLockAnnounced: sim.eyeLockAnnounced,
        domeHue01: Number(sim.domeHue01.toFixed(2)),
        spitGlints: sim.spitSplats.length,
        minionPeek: !sim.shieldUp,
        domeHold: Number(sim.domeHoldT.toFixed(2)),
        bowGust: Number(sim.bowGustT.toFixed(2)),
        nodeCracks: sim.nodes.filter((n) => !n.broken && sim.phase - (n.bornAt ?? 0) < 1.15).length,
        rewardEyeTrail: sim.reward !== null,
        eyeRub: lowHp && sim.shieldUp && sim.phase % 9 > 5 && sim.phase % 9 < 7.2,
        domeVibration: sim.boss.hp > 0 && sim.boss.hp < CFG.bossMaxHp * 0.18,
        domeDew: sim.shieldUp ? 10 : 0,
        hudCrackLines: broken,
        // Telemetri paket detail putaran 49:
        petalFx: sim.petalFx.length,
        eyeScarPulse: sim.nodes.filter((n) => !n.fake && n.broken).length,
        helpStone: sim.helpStone !== null,
        browRaise: Number((sim.shieldUp && sim.phase % 17 > 9 && sim.phase % 17 < 11.2 ? Math.sin(((sim.phase % 17 - 9) / 2.2) * Math.PI) : 0).toFixed(2)),
        heavyBreath: Number((sim.shieldUp && sim.phase % 19 > 13 && sim.phase % 19 < 15.2 ? Math.sin(((sim.phase % 19 - 13) / 2.2) * Math.PI) : 0).toFixed(2)),
        spitDomeGlint: [sim.spit, sim.spit2].some((sp) => sp !== null && sp.t / sp.dur > 0.06 && sp.t / sp.dur < 0.34),
        shatterRing: !sim.shieldUp && sim.shatterT >= 0 && sim.shatterT < 0.7,
        rewardExpiry: sim.reward ? Number(Math.max(0, REWARD_VISIBLE_SECONDS - sim.reward.t).toFixed(2)) : -1,
        hudLastEyePulse: sim.shieldUp && remaining.length === 1,
        cloudDim: Number((sim.phase % 34 > 18 && sim.phase % 34 < 24 ? Math.sin(((sim.phase % 34 - 18) / 6) * Math.PI) : 0).toFixed(2)),
        bowButterfly: sim.phase % 24 > 10 && sim.phase % 24 < 16.5,
        siklusBaruAnnounced: sim.siklusBaruAnnounced,
        whisper: Number(sim.whisperT.toFixed(2)),
        bossSmileNod: sim.status === 'won' && mode === 'cerita',
        rakaBreathHold: sim.status === 'playing' && sim.phase - sim.lastPlayerShotPhase > 4 && sim.phase % 7 > 4 && sim.phase % 7 < 5.8,
        bowstringShadow: Number(sim.bowstringT.toFixed(2)),
        eclipseClose: !sim.shieldUp && sim.exposedT < 0.9,
        domeDim: Number(sim.domeDimT.toFixed(2)),
      };
    }
    // Ikon mata kecil di samping penghitung titik lemah; berkedip
    // sekali (mata menutup sesaat) tiap titik lemah kena panah.
    // Satu titik lemah terakhir: ikon mata berdenyut emas pelan.
    const lastNodeLeft = sim.shieldUp && realNodes.filter((n) => !n.broken).length === 1;
    const eyeIcon = sim.eyeIconBlinkT > 0.18 && sim.eyeIconBlinkT < 0.38
      ? '◡'
      : lastNodeLeft && Math.sin(sim.phase * 2.6) > 0
        ? '🌟👁'
        : '👁';
    // Ikon retak kecil di samping penghitung: satu garis retak baru
    // tiap titik lemah kena panah dalam siklus ini, kosong lagi saat
    // siklus baru (broken kembali 0).
    const crackIcon = broken === 0 ? '○' : `🕸${'╱╲╱╲╱'.slice(0, broken)}`;
    const hud: HudData = {
      mode,
      bossName: CFG.boss,
      bossHp: sim.boss.hp,
      bossMaxHp: CFG.bossMaxHp,
      hearts: sim.core.hearts,
      invulnerable: isInvulnerable(sim.core, sim.t),
      power: sim.core.power,
      specialLabel: 'Jurus: Tiga Panah Kembar',
      score: sim.score.score,
      multiplier: Math.min(5, 1 + Math.floor(sim.score.streak / 4)),
      streak: sim.score.streak,
      wave: sim.wave,
      elapsed: Math.floor(sim.t),
      rewardLabel: rewardHudLabel(sim.core),
      message: sim.message,
      subInfo: sim.shieldUp
        ? `${eyeIcon} Titik lemah pecah ${broken}/${realNodes.length} ${crackIcon} • Ketuk langsung titik lemah untuk menembak`
        : sim.exposedT <= REF.cyclops.telegraphSeconds
          ? `${eyeIcon} Titik lemah pecah ${broken}/${realNodes.length} ${crackIcon} • Mata akan tertutup — simpul baru muncul! ${Math.max(0, sim.exposedT).toFixed(1)} dtk`
          : `${eyeIcon} Titik lemah pecah ${broken}/${realNodes.length} ${crackIcon} • MATA TERBUKA — ketuk mata Cyclops! ${Math.max(0, sim.exposedT).toFixed(1)} dtk • Damage ${SHOT_DMG} HP`,
    };
    const json = JSON.stringify(hud);
    if (json !== hudJson.current) {
      hudJson.current = json;
      onHud(hud);
    }
  }

  const free = mode === 'bebas';
  const visual = bossVisualState(sim.boss, {
    hitFlash: sim.hitFlashT > 0,
    stunned: !sim.shieldUp,
  });
  const realNodes = sim.nodes.filter((n) => !n.fake);
  const integrity = realNodes.length ? (realNodes.length - realNodes.filter((n) => n.broken).length) / realNodes.length : 0;
  const hp01 = Math.max(0, Math.min(1, sim.boss.hp / Math.max(1, CFG.bossMaxHp)));
  const lowHp = hp01 < 0.35;
  const veryLowHp = hp01 < 0.18;
  // Kubah bernapas sangat pelan mengikuti napas boss; nyawa rendah:
  // kubah berkedip halus sesekali (visual saja).
  const yawn01 = yawn01At(sim.phase);
  // Nyawa rendah: kubah berdenyut tidak teratur sesekali (visual saja);
  // saat boss menguap kubah berdenyut pelan sekali mengikuti uapannya.
  const domeIrregular = lowHp
    ? Math.pow(Math.max(0, Math.sin(sim.phase * 0.83 + 1.1)), 6) * Math.sin(sim.phase * 15.7) * 0.011
    : 0;
  const domeBreath = 1 + Math.sin(sim.phase * 0.9) * 0.013 + yawn01 * 0.02 + domeIrregular;
  const domeFlicker = lowHp && Math.sin(sim.phase * 2.7) > 0.86 ? 0.45 + Math.abs(Math.sin(sim.phase * 26)) * 0.55 : 1;
  // Nyawa rendah: mata berkedip pelan seperti kelelahan (visual saja).
  const tiredBlink01 = lowHp && sim.boss.hp > 0
    ? Math.pow(Math.max(0, Math.sin(sim.phase * (Math.PI * 2 / 3.6))), 3)
    : 0;
  // Gestur diam boss bergiliran dalam siklus 18 detik (visual saja).
  const idleCycle = sim.phase % 18;
  const scratch01 = sim.shieldUp && idleCycle > 2 && idleCycle < 4.6 ? Math.sin(((idleCycle - 2) / 2.6) * Math.PI) : 0;
  const sniff01 = sim.shieldUp && idleCycle > 7 && idleCycle < 8.6 ? Math.sin(((idleCycle - 7) / 1.6) * Math.PI) : 0;
  const tap01 = sim.shieldUp && idleCycle > 12 && idleCycle < 15 ? Math.sin(((idleCycle - 12) / 3) * Math.PI) : 0;
  // Cahaya arena meredup perlahan sesekali: kunang-kunang makin tampak.
  const dim01 = 0.5 + 0.5 * Math.sin(sim.phase * 0.07 + 1.4);
  // Mengerang sesudah 3 pukulan beruntun: kurva buka-tutup mulut/uap
  // dan mundur setengah langkah lalu kembali (visual saja).
  const groan01 = sim.bossGroanT > 0 ? Math.sin((1 - sim.bossGroanT / 1.4) * Math.PI) : 0;
  const bossRetreat = groan01 * 0.45;
  const wonExitT = sim.status === 'won' && mode === 'cerita' && sim.wonAtPhase >= 0 ? sim.phase - sim.wonAtPhase : -1;
  // Boss kalah (mode cerita): duduk perlahan ke tanah sebelum layar hasil.
  const wonSit01 = wonExitT >= 0 ? Math.min(1, wonExitT / 2.4) : 0;
  const wonSitEase = wonSit01 * wonSit01 * (3 - 2 * wonSit01);
  // Anak buah saat boss kalah: menunduk sebentar, berjalan pergi
  // perlahan ke tepi arena, lalu menghilang dalam kepulan asap kecil.
  const minionExit = (gi: number) => {
    if (wonExitT < 0) return null;
    const side = gi === 0 ? -1 : 1;
    const bow01 = wonExitT < 0.9 ? Math.sin((wonExitT / 0.9) * Math.PI) : 0;
    const walkK = Math.min(1, Math.max(0, (wonExitT - 0.9) / 2.5));
    return {
      bow01,
      walkK,
      gone: wonExitT > 3.45,
      pos: [
        side * (3.55 + walkK * 2.85),
        1.05 - bow01 * 0.22 + (walkK > 0 && walkK < 1 ? Math.abs(Math.sin(sim.phase * 6 + gi * 2)) * 0.09 : 0),
        minionPos(gi, sim.phase)[2],
      ] as [number, number, number],
    };
  };
  // Telegraf ludah: anak buah penyerang, atau keduanya saat volley
  // sinkron (pipi mengembang bersamaan).
  const telegraphing = (gi: number) =>
    sim.minionTelegraphT > 0 &&
    (sim.minionAtkIdx === gi || (sim.minionVolley && sim.minionAlive[gi]));
  // Nyawa rendah: alis tunggal berkedut sesekali (visual saja).
  const browTwitch01 = lowHp
    ? Math.pow(Math.max(0, Math.sin(sim.phase * 1.9)), 12) * Math.sin(sim.phase * 34) * 0.05
    : 0;
  // Pemain lama tidak menembak: boss mengetuk-ngetuk kaki mengikuti
  // irama pelan (visual saja).
  const idleSeconds = sim.phase - sim.lastPlayerShotPhase;
  const footTapEnv = sim.shieldUp && sim.status === 'playing' && idleSeconds > 6
    ? Math.min(1, (idleSeconds - 6) / 1.2)
    : 0;
  const footTapLift = Math.max(0, Math.sin(sim.phase * 4.2)) * 0.17 * footTapEnv;
  // Sesekali seekor burung kecil melintas di langit latar.
  const birdCycle = sim.phase % 26;
  const birdActive = birdCycle < 7;
  const birdX = -3.9 + (birdCycle / 7) * 7.8;
  const birdY = 8.35 + Math.sin(birdCycle * 1.7) * 0.16;
  // Panah pemain melayang mendekat: mata boss sedikit menyipit sebentar.
  const arrowApproach01 = sim.arrows.reduce((best, a) => {
    if (a.t <= 0.4 || a.t >= 1.05) return best;
    return Math.max(best, Math.sin(Math.min(1, (a.t - 0.4) / 0.6) * Math.PI));
  }, 0);
  // Nyawa rendah: boss sesekali menggosok mata dengan punggung tangan
  // (hanya saat perisai naik, tidak menutupi jendela mata terbuka).
  const eyeRubCycle = sim.phase % 9;
  const eyeRub01 = lowHp && sim.boss.hp > 0 && sim.shieldUp && eyeRubCycle > 5 && eyeRubCycle < 7.2
    ? Math.sin(((eyeRubCycle - 5) / 2.2) * Math.PI)
    : 0;
  const bowGust01 = sim.bowGustT > 0 ? Math.sin((1 - sim.bowGustT / 0.75) * Math.PI) : 0;
  const domeTint = lerpHex('#60a5fa', '#c084fc', sim.domeHue01);
  // Putaran 49: alis satu sisi terangkat miring saat boss diam;
  // napas berat sesekali menggerakkan rumput di depannya.
  const browRaise01 = sim.shieldUp && sim.status === 'playing' && sim.phase % 17 > 9 && sim.phase % 17 < 11.2
    ? Math.sin(((sim.phase % 17 - 9) / 2.2) * Math.PI) : 0;
  const heavyBreath01 = sim.shieldUp && sim.status === 'playing' && sim.phase % 19 > 13 && sim.phase % 19 < 15.2
    ? Math.sin(((sim.phase % 19 - 13) / 2.2) * Math.PI) : 0;
  // Awan kecil lewat menutupi matahari: arena meredup sesaat.
  const cloudCycle = sim.phase % 34;
  const cloudDim01 = cloudCycle > 18 && cloudCycle < 24 ? Math.sin(((cloudCycle - 18) / 6) * Math.PI) : 0;
  const cloudX = cloudCycle > 16 && cloudCycle < 26 ? -4.2 + ((cloudCycle - 16) / 10) * 8.4 : 99;
  // Raka membidik lama: sesekali menahan napas (dada berhenti).
  const aimIdle = sim.phase - sim.lastPlayerShotPhase;
  const breathCycle = sim.phase % 7;
  const breathHold01 = sim.status === 'playing' && aimIdle > 4 && breathCycle > 4 && breathCycle < 5.8
    ? Math.sin(((breathCycle - 4) / 1.8) * Math.PI) : 0;
  const breathPhase = breathHold01 > 0 ? sim.phase - (breathCycle - 4) : sim.phase;
  const whisper01 = sim.whisperT > 0 ? Math.sin((1 - sim.whisperT / 1.4) * Math.PI) : 0;

  return (
    <group>
      <group scale={2.2} position={[0, 0, -9]}>
        <CaveArcheryStage phase={sim.phase} />
      </group>
      {/* BOSS Cyclops raksasa asli di tengah-belakang arena; mata
          besarnya pusat cincin simpul. */}
      <group
        position={[0, -1.12 * wonSitEase, -bossRetreat]}
        rotation={[-0.07 * wonSitEase - yawn01 * 0.035 + (wonExitT > 0.35 && wonExitT < 2.3 ? Math.sin((wonExitT - 0.35) * 4.4) * 0.055 * Math.sin(((wonExitT - 0.35) / 1.95) * Math.PI) : 0), sim.hitFlashT > 0 && !sim.shieldUp ? Math.sin(sim.phase * 26) * 0.06 : 0, 0]}
        scale={[1, 1 - 0.1 * wonSitEase, 1]}
      >
      <CyclopsMonster
        position={BAT_POS}
        phase={sim.phase}
        scale={4.5}
        combatState={free ? (sim.shieldUp ? 'idle' : 'stunned') : visual}
        enrageIntensity={free ? (sim.wave >= 3 ? 0.8 : 0) : enrageIntensity(sim.boss)}
        isFriendly={sim.status === 'won'}
      />
      </group>
      {/* Mengerang: mulut membuka + uap keluar dari hidung */}
      {groan01 > 0.02 && (
        <group position={[0, -1.12 * wonSitEase, -bossRetreat]}>
          <mesh position={[0, 4.48, NODE_PLANE_Z - 0.08]} scale={[0.52, 0.14 + groan01 * 0.34, 0.16]}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshStandardMaterial color="#450a0a" roughness={0.9} />
          </mesh>
          {[-0.34, 0.34].map((nx, ni) =>
            [0, 1, 2].map((pi) => {
              const pk = ((1 - sim.bossGroanT / 1.4) * 1.6 + pi * 0.33) % 1;
              return (
                <mesh
                  key={`groan-steam-${ni}-${pi}`}
                  position={[nx + Math.sign(nx) * pk * 0.35, 4.95 - pk * 0.55, NODE_PLANE_Z + 0.15 + pk * 0.8]}
                  scale={0.12 + pk * 0.3}
                >
                  <sphereGeometry args={[1, 10, 8]} />
                  <meshBasicMaterial color="#f8fafc" transparent opacity={0.55 * groan01 * (1 - pk)} depthWrite={false} />
                </mesh>
              );
            }),
          )}
        </group>
      )}
      {/* Boss kalah (mode cerita): senyum kecil + anggukan pelan
          mengakui kekalahan sebelum layar hasil (anggukan di rotasi
          grup boss di atas). */}
      {wonExitT > 0.3 && (
        <group position={[0, -1.12 * wonSitEase, 0]}>
          <mesh position={[0, 4.52, NODE_PLANE_Z + 0.02]} rotation={[0, 0, Math.PI + 0.5]} scale={Math.min(1, (wonExitT - 0.3) / 0.7)}>
            <torusGeometry args={[0.34, 0.045, 8, 26, 2.1]} />
            <meshBasicMaterial color="#450a0a" transparent opacity={0.9} depthWrite={false} />
          </mesh>
          {[-0.42, 0.42].map((cx, ci) => (
            <mesh key={`smile-cheek-${ci}`} position={[cx, 4.62, NODE_PLANE_Z]} scale={[0.16, 0.1, 0.06]}>
              <sphereGeometry args={[1, 12, 9]} />
              <meshBasicMaterial color="#f9a8d4" transparent opacity={0.55 * Math.min(1, (wonExitT - 0.3) / 0.7)} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
      {/* Boss diam menguap lebar sesekali: mulut membuka lebar, lidah
          terlihat, kelopak mata berat turun; kubah berdenyut pelan
          sekali selama menguap (lihat domeBreath). Visual saja. */}
      {yawn01 > 0.02 && (
        <group>
          <mesh position={[0, 4.42, NODE_PLANE_Z - 0.08]} scale={[0.6, 0.16 + yawn01 * 0.34, 0.16]}>
            <sphereGeometry args={[1, 18, 12]} />
            <meshStandardMaterial color="#450a0a" roughness={0.9} />
          </mesh>
          <mesh position={[0, 4.42 - yawn01 * 0.24, NODE_PLANE_Z + 0.02]} scale={[0.36, 0.1 + yawn01 * 0.08, 0.1]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color="#be123c" roughness={0.75} />
          </mesh>
          <mesh
            position={[DOME_POS[0], DOME_POS[1] + 0.52 - yawn01 * 0.38, NODE_PLANE_Z - 0.06]}
            scale={[0.98, 0.34 + yawn01 * 0.22, 0.26]}
          >
            <sphereGeometry args={[1, 20, 14]} />
            <meshStandardMaterial color="#4d7c0f" roughness={0.85} />
          </mesh>
        </group>
      )}
      {/* Nyawa rendah: kelopak mata turun pelan berkedip kelelahan di
          balik kubah (di belakang bidang titik lemah). Visual saja. */}
      {sim.shieldUp && tiredBlink01 > 0.04 && (
        <mesh
          position={[DOME_POS[0], DOME_POS[1] + 0.58 - tiredBlink01 * 0.52, NODE_PLANE_Z - 0.06]}
          scale={[0.98, 0.3 + tiredBlink01 * 0.3, 0.26]}
        >
          <sphereGeometry args={[1, 20, 14]} />
          <meshStandardMaterial color="#4d7c0f" roughness={0.85} />
        </mesh>
      )}
      {/* Pupil boss bergerak pelan mengikuti posisi Raka di balik kubah;
          panah yang melayang mendekat membuat mata sedikit menyipit.
          Di area mata saja, titik lemah selalu berjarak dari mata. */}
      {sim.shieldUp && sim.status === 'playing' && (
        <group position={[0, -1.12 * wonSitEase, 0]}>
          <mesh position={[DOME_POS[0] + sim.pupilX * 0.24, DOME_POS[1] + sim.pupilY * 0.17, NODE_PLANE_Z - 0.02]}>
            <circleGeometry args={[0.15, 20]} />
            <meshBasicMaterial color="#111827" transparent opacity={0.88} depthWrite={false} />
          </mesh>
          <mesh position={[DOME_POS[0] + sim.pupilX * 0.24 + 0.05, DOME_POS[1] + sim.pupilY * 0.17 + 0.06, NODE_PLANE_Z]}>
            <circleGeometry args={[0.045, 12]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.95} depthWrite={false} />
          </mesh>
          {arrowApproach01 > 0.03 && (
            <mesh
              position={[DOME_POS[0], DOME_POS[1] + 0.62 - arrowApproach01 * 0.34, NODE_PLANE_Z + 0.02]}
              scale={[1.02, 0.3 + arrowApproach01 * 0.24, 0.26]}
            >
              <sphereGeometry args={[1, 20, 14]} />
              <meshStandardMaterial color="#4d7c0f" roughness={0.85} transparent opacity={0.35 + arrowApproach01 * 0.65} />
            </mesh>
          )}
        </group>
      )}
      {/* Nyawa rendah: boss menggosok mata dengan punggung tangan
          (tangan rata + buku jari menyapu pelan di depan mata). */}
      {eyeRub01 > 0.03 && (
        <group position={[0, -1.12 * wonSitEase, 0]}>
          <mesh
            position={[1.9 - eyeRub01 * 1.15, DOME_POS[1] - 1.15 + eyeRub01 * 1.05, NODE_PLANE_Z + 0.22]}
            rotation={[0.25, 0, -0.75 + eyeRub01 * 0.45 + Math.sin(sim.phase * 7) * 0.08 * eyeRub01]}
          >
            <capsuleGeometry args={[0.3, 1.2, 6, 10]} />
            <meshStandardMaterial color="#581c87" roughness={0.65} transparent opacity={0.3 + eyeRub01 * 0.7} />
          </mesh>
          <mesh
            position={[DOME_POS[0] + Math.sin(sim.phase * 5.2) * 0.34 * eyeRub01, DOME_POS[1] + 0.08, NODE_PLANE_Z + 0.3]}
            scale={[0.78 * eyeRub01 + 0.01, 0.5 * eyeRub01 + 0.01, 0.26]}
          >
            <sphereGeometry args={[1, 18, 12]} />
            <meshStandardMaterial color="#3b0764" roughness={0.7} transparent opacity={0.3 + eyeRub01 * 0.7} />
          </mesh>
          {[-0.4, -0.14, 0.14, 0.4].map((fx, fi) => (
            <mesh
              key={`eye-rub-knuckle-${fi}`}
              position={[DOME_POS[0] + Math.sin(sim.phase * 5.2) * 0.34 * eyeRub01 + fx * eyeRub01, DOME_POS[1] + 0.42 * eyeRub01, NODE_PLANE_Z + 0.34]}
              scale={0.13 * eyeRub01 + 0.01}
            >
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial color="#3b0764" roughness={0.7} transparent opacity={0.3 + eyeRub01 * 0.7} />
            </mesh>
          ))}
        </group>
      )}
      {/* Kubah hampir pecah: boss memegangi kubah dengan kedua tangan
          sebentar seperti menahan, lalu kubah pecah seperti biasa.
          Tangan di belakang bidang titik lemah, tidak menutupinya. */}
      {sim.shieldUp && sim.domeHoldT > 0 && (() => {
        const hold01 = Math.sin((1 - sim.domeHoldT / 1.6) * Math.PI);
        return (
          <group>
            {[-1, 1].map((side) => (
              <group key={`dome-hold-${side}`}>
                <mesh
                  position={[side * (4.55 - hold01 * 0.75), 3.1 + hold01 * 0.9, NODE_PLANE_Z - 0.55]}
                  rotation={[0, 0, side * (0.85 - hold01 * 0.3)]}
                >
                  <capsuleGeometry args={[0.32, 1.5, 6, 10]} />
                  <meshStandardMaterial color="#581c87" roughness={0.65} transparent opacity={0.25 + hold01 * 0.75} />
                </mesh>
                <mesh
                  position={[side * (3.95 - hold01 * 0.45), 4.35 + hold01 * 0.35, NODE_PLANE_Z - 0.5]}
                  scale={[0.62, 0.85, 0.3]}
                  rotation={[0, 0, side * -0.25]}
                >
                  <sphereGeometry args={[1, 18, 12]} />
                  <meshStandardMaterial color="#3b0764" roughness={0.7} transparent opacity={0.25 + hold01 * 0.75} />
                </mesh>
                {[-0.45, -0.15, 0.15, 0.45].map((fy, fi) => (
                  <mesh
                    key={`dome-hold-finger-${fi}`}
                    position={[side * (3.62 - hold01 * 0.4), 4.7 + fy + hold01 * 0.35, NODE_PLANE_Z - 0.42]}
                    rotation={[0, 0, side * 1.25]}
                    scale={0.55 + hold01 * 0.45}
                  >
                    <capsuleGeometry args={[0.1, 0.34, 5, 8]} />
                    <meshStandardMaterial color="#3b0764" roughness={0.7} transparent opacity={0.25 + hold01 * 0.75} />
                  </mesh>
                ))}
              </group>
            ))}
          </group>
        );
      })()}
      {/* Alis tunggal di atas mata: mengerut saat boss membidik /
          menargetkan, lalu rileks. Di belakang bidang titik lemah,
          tidak menutupi titik lemah mana pun. */}
      <group position={[0, 6.74 - sim.browFurrow * 0.17 - 1.12 * wonSitEase + browTwitch01, NODE_PLANE_Z + 0.02]} rotation={[0, 0, browTwitch01 * 0.7]}>
        {[-1, 1].map((side) => (
          <mesh
            key={`brow-${side}`}
            position={[side * 0.44, side < 0 ? browRaise01 * 0.17 : 0, 0]}
            rotation={[0, 0, side * -(Math.PI / 2 - (0.1 + sim.browFurrow * 0.34)) + (side < 0 ? browRaise01 * 0.38 : 0)]}
          >
            <capsuleGeometry args={[0.13 + sim.browFurrow * 0.02, 0.72, 5, 10]} />
            <meshStandardMaterial color="#4d7c0f" roughness={0.9} />
          </mesh>
        ))}
        {sim.browFurrow > 0.25 && (
          <mesh position={[0, -0.05 * sim.browFurrow, 0.02]} scale={[0.16, 0.12, 0.1]}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color="#365314" roughness={0.9} />
          </mesh>
        )}
      </group>
      {/* Tetes air mata kecil mengalir pelan dari sudut mata, menuruni
          pipi, lalu jatuh ke tanah (visual saja). */}
      {sim.tears.map((tear, ti) => {
        const age = sim.phase - tear.born;
        if (age < 0 || age > 3.8) return null;
        const slideK = Math.min(1, age / 2.1);
        const fallK = Math.min(1, Math.max(0, (age - 2.1) / 1.1));
        const tearX = tear.side * (0.62 - slideK * 0.14);
        const tearY = -1.12 * wonSitEase + (slideK < 1
          ? DOME_POS[1] - 0.28 - slideK * slideK * 1.55
          : DOME_POS[1] - 1.83 - fallK * fallK * (DOME_POS[1] - 1.95));
        return (
          <group key={`tear-${ti}`}>
            <mesh position={[tearX, Math.max(0.14, tearY), NODE_PLANE_Z + 0.12]} scale={[0.075, 0.13 + fallK * 0.08, 0.075]}>
              <sphereGeometry args={[1, 12, 10]} />
              <meshBasicMaterial color="#7dd3fc" transparent opacity={0.92 * (fallK >= 1 ? Math.max(0, 1 - (age - 3.2) / 0.6) : 1)} depthWrite={false} />
            </mesh>
            <mesh position={[tearX - 0.025, Math.max(0.2, tearY) + 0.05, NODE_PLANE_Z + 0.19]} scale={0.028}>
              <sphereGeometry args={[1, 8, 6]} />
              <meshBasicMaterial color="#f0f9ff" transparent opacity={0.95} depthWrite={false} />
            </mesh>
            {fallK >= 1 && age < 3.8 && (
              <mesh position={[tearX, 0.05, NODE_PLANE_Z + 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.08 + (age - 3.2) * 0.35, 0.13 + (age - 3.2) * 0.35, 20]} />
                <meshBasicMaterial color="#7dd3fc" transparent opacity={0.7 * Math.max(0, 1 - (age - 3.2) / 0.6)} side={2} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}
      {/* Nyawa rendah: uap keluar dari hidung boss tiap embusan napas. */}
      {((mode === 'cerita' && lowHp && sim.boss.hp > 0) || (free && sim.wave >= 4)) &&
        (() => {
          const exhaleCycle = sim.phase % 2.6;
          if (exhaleCycle > 1.15) return null;
          const exhale01 = exhaleCycle / 1.15;
          return (
            <group>
              {[-0.34, 0.34].map((nx, ni) =>
                [0, 1, 2].map((pi) => {
                  const pk = Math.min(1, Math.max(0, exhale01 * 1.35 - pi * 0.18));
                  if (pk <= 0) return null;
                  return (
                    <mesh
                      key={`nose-steam-${ni}-${pi}`}
                      position={[nx + Math.sign(nx) * pk * 0.42, 4.92 - pk * 0.5 + Math.sin(pk * Math.PI) * 0.12, NODE_PLANE_Z + 0.12 + pk * 0.85]}
                      scale={0.1 + pk * 0.34}
                    >
                      <sphereGeometry args={[1, 10, 8]} />
                      <meshBasicMaterial color="#f8fafc" transparent opacity={0.5 * Math.sin(pk * Math.PI)} depthWrite={false} />
                    </mesh>
                  );
                }),
              )}
            </group>
          );
        })()}
      {/* Anak buah mini Cyclops ASLI pemain: kecil, melayang di sisi
          boss, menyerap panah yang mengenainya. */}
      {[0, 1].map((gi) =>
        sim.minionAlive[gi] && !(minionExit(gi)?.gone ?? false) ? (
          <group key={gi}>
            {/* Batu kecil tempat anak buah bersembunyi saat mata terbuka */}
            {!sim.shieldUp && (
              <group position={[(gi === 0 ? -1 : 1) * (sim.minionSwapped ? -1 : 1) * 3.55, 0.55, minionPos(gi, sim.phase)[2] + 0.55]}>
                <mesh scale={[1.15, 0.95, 0.8]}>
                  <dodecahedronGeometry args={[0.85, 0]} />
                  <meshStandardMaterial color="#78716c" roughness={1} />
                </mesh>
                <mesh position={[0.25, 0.62, 0.2]} scale={[0.7, 0.3, 0.6]}>
                  <sphereGeometry args={[0.55, 10, 8]} />
                  <meshStandardMaterial color="#4d7c0f" roughness={1} />
                </mesh>
              </group>
            )}
            <group
              position={(() => {
                const basePos =
                  minionExit(gi)?.pos ??
                  (sim.shieldUp
                    ? minionVisualPos(gi)
                    // Mata boss TERBUKA: berjinjit dan mengintip dari
                    // balik batu ke arah tengah (tetap berhenti
                    // menyerang selama mata terbuka).
                    : (() => {
                        const peekSide = (gi === 0 ? -1 : 1) * (sim.minionSwapped ? -1 : 1);
                        const tiptoe = Math.abs(Math.sin(sim.phase * 3.1 + gi * 2.2)) * 0.09;
                        return [peekSide * 3.28, (lowHp ? 0.98 : 1.24) + tiptoe, minionPos(gi, sim.phase)[2]] as [number, number, number];
                      })());
                // Lompat kecil kegirangan / menunduk lesu (visual saja).
                return [
                  basePos[0],
                  basePos[1] + minionJoy01(gi) * 0.42 - minionDroop01(gi) * 0.16,
                  basePos[2],
                ] as [number, number, number];
              })()}
              rotation={[
                // Menunduk sebentar sebelum berjalan pergi; lesu saat
                // ludahan meleset, sedikit mendongak saat kegirangan.
                (minionExit(gi)?.bow01 ?? 0) * 0.55 + minionDroop01(gi) * 0.5 - minionJoy01(gi) * 0.14,
                minionExit(gi)
                  ? (gi === 0 ? -1 : 1) * 1.15 * (minionExit(gi)?.walkK ?? 0)
                  : sim.shieldUp && !telegraphing(gi)
                    ? Math.sin(sim.phase * 0.7 + gi * 2.4) * 0.45
                    : 0,
                // Panik nyawa boss rendah: badan bergoyang cepat.
                (minionPanic01(gi) > 0
                  ? Math.sin(sim.phase * 11 + gi * 2) * 0.18 * minionPanic01(gi)
                  : !sim.shieldUp && !minionExit(gi)
                    ? (gi === 0 ? -1 : 1) * (sim.minionSwapped ? -1 : 1) * -0.22 // condong mengintip
                    : sim.shieldUp && !telegraphing(gi) && Math.sin(sim.phase * 0.35 + gi * 3) > 0.86
                      ? 0.16
                      : 0) +
                  Math.sin(sim.phase * 18 + gi * 2.1) * 0.13 * minionJoy01(gi) -
                  minionDroop01(gi) * 0.07 +
                  // Berbisik: kepala condong ke arah anak buah satunya.
                  (gi === 0 ? -1 : 1) * (sim.minionSwapped ? -1 : 1) * -0.34 * whisper01,
              ]}
              scale={[
                1.5 * (telegraphing(gi) ? 1 + Math.sin(sim.phase * 14) * 0.07 : 1),
                // Mata boss terbuka: badan merunduk, tangan turun.
                // Saat pergi: tegak lagi, menunduk hanya di awal.
                1.5 * (minionExit(gi) ? 1 - (minionExit(gi)?.bow01 ?? 0) * 0.28 : !sim.shieldUp ? (lowHp ? 0.78 : 0.94) : 1) *
                  (1 - minionDroop01(gi) * 0.12 + minionJoy01(gi) * 0.06),
                1.5,
              ]}
            >
              {/* Mini Cyclops asli LENGKAP dengan kedua tangan + gada */}
              <MiniCyclops
                animPhase={
                  minionExit(gi) && (minionExit(gi)?.walkK ?? 0) > 0
                    ? sim.phase * 1.6 + gi * 1.7
                    : !sim.shieldUp
                      ? gi * 1.7
                      : sim.phase * (telegraphing(gi) ? 2.2 : 1) + gi * 1.7
                }
              />
              {/* Tangan menutupi kepala saat bersembunyi */}
              {!sim.shieldUp && !minionExit(gi) &&
                [-0.22, 0.22].map((hx, hi) => (
                  <mesh key={hi} position={[hx, 1.02, 0.18]}>
                    <sphereGeometry args={[0.13, 10, 8]} />
                    <meshStandardMaterial color="#65a30d" roughness={0.8} />
                  </mesh>
                ))}
              {/* Mengintip dengan satu mata dari balik batu + kaki
                  berjinjit saat mata boss terbuka (visual saja). */}
              {!sim.shieldUp && !minionExit(gi) && (
                <group>
                  <mesh position={[(gi === 0 ? 1 : -1) * (sim.minionSwapped ? -1 : 1) * 0.3, 0.86, 0.34]}>
                    <circleGeometry args={[0.13, 18]} />
                    <meshBasicMaterial color="#fef9c3" depthWrite={false} />
                  </mesh>
                  <mesh position={[(gi === 0 ? 1 : -1) * (sim.minionSwapped ? -1 : 1) * 0.3, 0.86, 0.36]}>
                    <circleGeometry args={[0.06, 14]} />
                    <meshBasicMaterial color="#111827" depthWrite={false} />
                  </mesh>
                  {[-0.14, 0.14].map((fx, fi) => (
                    <mesh key={`tiptoe-${fi}`} position={[fx, -0.62 - Math.abs(Math.sin(sim.phase * 3.1 + gi * 2.2 + fi)) * 0.05, 0.1]} rotation={[0.7, 0, 0]} scale={[0.09, 0.2, 0.09]}>
                      <sphereGeometry args={[1, 10, 8]} />
                      <meshStandardMaterial color="#365314" roughness={0.85} />
                    </mesh>
                  ))}
                </group>
              )}
              {/* Panik saat boss nyawa rendah: tangan di kepala sambil
                  berlari kecil mondar-mandir di tepi arena */}
              {minionPanic01(gi) > 0.15 &&
                [-0.24, 0.24].map((hx, hi) => (
                  <mesh key={`panic-hand-${hi}`} position={[hx, 1.04 + Math.abs(Math.sin(sim.phase * 11 + hi)) * 0.05, 0.16]}>
                    <sphereGeometry args={[0.13, 10, 8]} />
                    <meshStandardMaterial color="#65a30d" roughness={0.8} />
                  </mesh>
                ))}
              {/* Sesudah meludah: dada mengembang menarik napas */}
              {(sim.minionBreathT[gi] ?? 0) > 0 && (
                <mesh
                  position={[0, 0.34, 0.26]}
                  scale={[
                    0.3 + Math.sin((1 - (sim.minionBreathT[gi] ?? 0) / 0.95) * Math.PI) * 0.13,
                    0.26 + Math.sin((1 - (sim.minionBreathT[gi] ?? 0) / 0.95) * Math.PI) * 0.09,
                    0.2,
                  ]}
                >
                  <sphereGeometry args={[1, 14, 10]} />
                  <meshStandardMaterial color="#4d7c0f" roughness={0.85} />
                </mesh>
              )}
              {/* Idle: sesekali menunjuk ke arah boss */}
              {sim.shieldUp && !telegraphing(gi) && minionPanic01(gi) <= 0.15 &&
                ((sim.phase / 7 + gi * 0.37) % 1) > 0.72 && ((sim.phase / 7 + gi * 0.37) % 1) < 0.88 && (
                  <group>
                    <mesh
                      position={[(gi === 0 ? 1 : -1) * 0.4, 0.58, 0.22]}
                      rotation={[0, 0, (gi === 0 ? 1 : -1) * -1.2]}
                    >
                      <boxGeometry args={[0.09, 0.56, 0.09]} />
                      <meshStandardMaterial color="#65a30d" roughness={0.8} />
                    </mesh>
                    <mesh position={[(gi === 0 ? 1 : -1) * 0.66, 0.72, 0.22]}>
                      <sphereGeometry args={[0.11, 10, 8]} />
                      <meshStandardMaterial color="#65a30d" roughness={0.8} />
                    </mesh>
                  </group>
                )}
              {/* Telegraf ludah: pipi mengembang, mulut berkilau.
                  Ludahan beruntun: dada mengembang besar menarik napas
                  dalam dan pipi memerah sebentar. */}
              {telegraphing(gi) && (
                <group>
                  {sim.minionDeepBreath && (
                    <mesh
                      position={[0, 0.32, 0.28]}
                      scale={[
                        0.3 + (1 - sim.minionTelegraphT) * 0.24,
                        0.27 + (1 - sim.minionTelegraphT) * 0.16,
                        0.22 + (1 - sim.minionTelegraphT) * 0.1,
                      ]}
                    >
                      <sphereGeometry args={[1, 14, 10]} />
                      <meshStandardMaterial color="#4d7c0f" roughness={0.85} />
                    </mesh>
                  )}
                  {[-0.3, 0.3].map((cx, ci) => (
                    <mesh key={ci} position={[cx, 0.62, 0.34]} scale={1 + (1 - sim.minionTelegraphT) * (sim.minionDeepBreath ? 1.35 : 0.9)}>
                      <sphereGeometry args={[0.14, 10, 8]} />
                      <meshStandardMaterial color={sim.minionDeepBreath ? '#dc2626' : '#65a30d'} roughness={0.7} />
                    </mesh>
                  ))}
                  <mesh position={[0, 0.55, 0.42]}>
                    <sphereGeometry args={[0.09 + (1 - sim.minionTelegraphT) * 0.07, 10, 8]} />
                    <meshBasicMaterial color="#a3e635" transparent opacity={0.85} depthWrite={false} />
                  </mesh>
                </group>
              )}
            </group>
            {telegraphing(gi) && (
              <mesh position={[minionVisualPos(gi)[0], minionVisualPos(gi)[1] + 0.75, minionVisualPos(gi)[2]]}>
                <sphereGeometry args={[0.95, 14, 10]} />
                <meshBasicMaterial color="#a3e635" transparent opacity={0.3 + Math.sin(sim.phase * 14) * 0.14} depthWrite={false} />
              </mesh>
            )}
          </group>
        ) : null,
      )}
      {/* Saat diam, dua anak buah sesekali mengoper batu kecil di
          antara mereka: batu menggelinding rendah di tanah bolak-balik
          (selalu di bawah titik lemah, tidak menutupi apa pun). */}
      {sim.shieldUp && sim.status === 'playing' && sim.minionAlive[0] && sim.minionAlive[1] &&
        sim.minionAtkIdx < 0 && !sim.spit && !sim.spit2 && minionPanic01(0) < 0.15 && minionPanic01(1) < 0.15 &&
        (() => {
          const passCycle = sim.phase % 13;
          if (passCycle < 4.5 || passCycle > 7.9) return null;
          const local = passCycle - 4.5;
          const legK = local < 1.1 ? local / 1.1 : local < 1.65 ? 1 : local < 2.75 ? 1 - (local - 1.65) / 1.1 : 0;
          const easeK = legK * legK * (3 - 2 * legK);
          const stoneX = -3.05 + easeK * 6.1;
          const rolling = (local < 1.1 || (local >= 1.65 && local < 2.75)) ? 1 : 0;
          return (
            <group position={[stoneX, 0.17, BAT_POS[2] + 4.6]} rotation={[0, 0, -easeK * 9 * rolling - easeK * 2]}>
              <mesh scale={[1, 0.85, 0.9]}>
                <dodecahedronGeometry args={[0.16, 0]} />
                <meshStandardMaterial color="#a8a29e" roughness={1} />
              </mesh>
              <mesh position={[0.05, 0.11, 0.05]} scale={[0.09, 0.045, 0.08]}>
                <sphereGeometry args={[1, 8, 6]} />
                <meshStandardMaterial color="#65a30d" roughness={1} />
              </mesh>
            </group>
          );
        })()}
      {/* Kepulan asap kecil saat anak buah menghilang di tepi arena */}
      {wonExitT > 3.05 && wonExitT < 4.3 &&
        [0, 1].map((gi) =>
          sim.minionAlive[gi] ? (
            <group key={`exit-smoke-${gi}`} position={[(gi === 0 ? -1 : 1) * 6.4, 1.35, minionPos(gi, sim.phase)[2]]}>
              {[0, 1, 2, 3].map((pi) => {
                const pk = Math.min(1, Math.max(0, (wonExitT - 3.05) / 1.25));
                const pa = pi * 1.7 + gi;
                return (
                  <mesh key={pi} position={[Math.cos(pa) * pk * 0.55, pk * 0.7 + pi * 0.14, Math.sin(pa) * pk * 0.3]} scale={0.3 + pk * 0.55}>
                    <sphereGeometry args={[1, 10, 8]} />
                    <meshBasicMaterial color="#e7e5e4" transparent opacity={0.6 * (1 - pk)} depthWrite={false} />
                  </mesh>
                );
              })}
            </group>
          ) : null,
        )}
      {/* Berbisik sebelum volley: titik-titik bisikan kecil di antara
          dua anak buah (di sisi arena, tidak menutupi titik lemah). */}
      {whisper01 > 0.05 && sim.minionAlive[0] && sim.minionAlive[1] &&
        [0, 1, 2].map((di) => (
          <mesh
            key={`whisper-dot-${di}`}
            position={[-0.55 + di * 0.55, 4.85 + Math.sin(sim.phase * 6 + di * 1.4) * 0.05, NODE_PLANE_Z + 1.7]}
            scale={0.05 + di * 0.018}
          >
            <sphereGeometry args={[1, 9, 7]} />
            <meshBasicMaterial color="#fef9c3" transparent opacity={0.85 * whisper01} depthWrite={false} />
          </mesh>
        ))}
      {/* Batu bantuan anak buah: melayang ke kubah, memantul dengan
          percikan kecil, lalu jatuh dan memudar. */}
      {sim.helpStone && (() => {
        const hs = sim.helpStone;
        const age = sim.phase - hs.born;
        const travelK = Math.min(1, age / 0.85);
        const bounceK = Math.min(1, Math.max(0, (age - 0.85) / 1.0));
        const side = hs.tx > 0 ? 1 : -1;
        const stoneX = age < 0.85
          ? hs.fx + (hs.tx - hs.fx) * travelK
          : hs.tx + side * bounceK * 0.85;
        const stoneY = age < 0.85
          ? hs.fy + (hs.ty - hs.fy) * travelK + Math.sin(travelK * Math.PI) * 0.55
          : hs.ty + Math.sin(bounceK * Math.PI) * 0.3 - bounceK * bounceK * (hs.ty - 0.2);
        return (
          <group>
            <mesh position={[stoneX, Math.max(0.16, stoneY), NODE_PLANE_Z + 0.75]} rotation={[age * 5, age * 4, 0]} scale={0.14}>
              <dodecahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color="#a8a29e" roughness={1} transparent opacity={age > 1.55 ? Math.max(0, 1 - (age - 1.55) / 0.35) : 1} />
            </mesh>
            {age >= 0.85 && age < 1.35 &&
              [0.6, 2.2, 3.8, 5.3].map((sa, si) => {
                const sk = (age - 0.85) / 0.5;
                return (
                  <mesh key={`help-stone-spark-${si}`} position={[hs.tx + Math.cos(sa) * sk * 0.42, hs.ty + Math.sin(sa) * sk * 0.36, NODE_PLANE_Z + 0.72]} scale={0.04}>
                    <sphereGeometry args={[1, 8, 6]} />
                    <meshBasicMaterial color="#bae6fd" transparent opacity={0.95 * (1 - sk)} depthWrite={false} />
                  </mesh>
                );
              })}
          </group>
        );
      })()}
      {[sim.spit, sim.spit2].map((spEntry, spIdx) =>
        spEntry ? (() => {
          const sp = spEntry;
          const k = Math.min(1, sp.t / sp.dur);
          const spitArc = sp.big ? 1.4 : 0.85; // ludah kedua melengkung lebih tinggi
          const spitPos = (kk: number): [number, number, number] => [
            sp.fx + (0 - sp.fx) * kk,
            sp.fy + (2.3 - sp.fy) * kk + Math.sin(kk * Math.PI) * spitArc,
            sp.fz + (4.6 - sp.fz) * kk,
          ];
          return (
            <group key={`spit-${spIdx}`}>
              {[1, 2, 3].map((d) => (
                <mesh key={d} position={spitPos(Math.max(0, k - d * 0.05))} scale={0.16 - d * 0.03}>
                  <sphereGeometry args={[1, 10, 8]} />
                  <meshBasicMaterial color="#a3e635" transparent opacity={0.55 - d * 0.14} depthWrite={false} />
                </mesh>
              ))}
              <mesh position={spitPos(k)} scale={(0.32 + k * 0.3) * (sp.big ? 1.45 : 1)}>
                <sphereGeometry args={[1, 12, 10]} />
                <meshBasicMaterial color="#84cc16" transparent opacity={0.92} />
              </mesh>
              {/* Gelembung kecil di dalam ludah */}
              {[0, 1, 2].map((bi) => {
                const bp = spitPos(k);
                const ba = sim.phase * 5 + bi * 2.1;
                return (
                  <mesh key={`spit-bubble-${bi}`} position={[bp[0] + Math.cos(ba) * 0.14, bp[1] + Math.sin(ba * 1.3) * 0.13, bp[2] + 0.2]} scale={0.055 + bi * 0.018}>
                    <sphereGeometry args={[1, 8, 6]} />
                    <meshBasicMaterial color="#ecfccb" transparent opacity={0.85} depthWrite={false} />
                  </mesh>
                );
              })}
              {/* Jejak tetesan kedua menyilang busur ludah utama dengan
                  percikan kecil di titik silangnya (visual saja). */}
              {Array.from({ length: 9 }, (_, di) => {
                const dk = di / 8;
                const bow = Math.sin(dk * Math.PI) * (sp.fx > 0 ? 1.15 : -1.15);
                return (
                  <mesh key={`spit-cross-${di}`} position={[sp.fx + (0 - sp.fx) * dk + bow * (dk - 0.5) * 2 * 0.55, sp.fy + (2.3 - sp.fy) * dk + Math.sin(dk * Math.PI) * 0.45, sp.fz + (4.6 - sp.fz) * dk]} scale={0.05}>
                    <sphereGeometry args={[1, 8, 6]} />
                    <meshBasicMaterial color="#bef264" transparent opacity={dk < k ? 0.65 : 0.18} depthWrite={false} />
                  </mesh>
                );
              })}
              {k > 0.42 && k < 0.62 &&
                [0.7, 2.4, 4.1, 5.6].map((sa, si) => {
                  const cp = spitPos(0.5);
                  return (
                    <mesh key={`spit-cross-splash-${si}`} position={[cp[0] + Math.cos(sa) * 0.3, cp[1] + Math.sin(sa) * 0.24, cp[2]]} scale={0.045}>
                      <sphereGeometry args={[1, 8, 6]} />
                      <meshBasicMaterial color="#d9f99d" transparent opacity={0.9} depthWrite={false} />
                    </mesh>
                  );
                })}
              {/* Ludah melewati dekat kubah: pantulan kilau kubah
                  berkilau sesaat di tepi kubah sisi anak buah. */}
              {k > 0.06 && k < 0.34 && (
                <group position={[(sp.fx > 0 ? 1 : -1) * 3.62, 3.55, NODE_PLANE_Z + 0.35]}>
                  <EyeGlint opacity={Math.sin(((k - 0.06) / 0.28) * Math.PI) * 0.9} scale={1.25} color="#bae6fd" />
                </group>
              )}
            </group>
          );
        })() : null,
      )}
      {/* PERISAI SELURUH BADAN: kubah elips kepala sampai kaki.
          Simpul acak menempel di permukaannya; retakan menjalar antar
          simpul tiap satu pecah; hancur berkeping saat mata terbuka;
          terbentuk kembali menyatu saat pulih. */}
      {sim.shieldUp && (() => {
        const broken = realNodes.filter((n) => n.broken);
        const shake =
          (broken.length ? Math.sin(sim.phase * 42) * 0.018 * broken.length : 0) +
          // Nyawa sangat rendah: kubah bergetar halus terus-menerus.
          (veryLowHp ? Math.sin(sim.phase * 47) * 0.017 + Math.sin(sim.phase * 31) * 0.01 : 0) +
          // Kubah bergetar kuat sesaat saat boss mengerang.
          (groan01 > 0 ? Math.sin(sim.phase * 55) * 0.07 * groan01 : 0);
        // Retakan memancarkan cahaya dari dalam kubah yang makin
        // terang menjelang pecah (integritas makin rendah).
        const crackGlow = 1 - integrity;
        const reform = 0.55 + 0.45 * (1 - (1 - sim.reformT) ** 2);
        // Sesudah mata menutup kubah meredup sesaat lalu normal lagi.
        const domeDimFactor = sim.domeDimT > 0 ? 0.42 + 0.58 * (1 - sim.domeDimT / 1.15) : 1;
        return (
          <group position={[shake, veryLowHp ? Math.cos(sim.phase * 41) * 0.013 : 0, 0]}>
            <mesh position={[0, 4.1, NODE_PLANE_Z - 1.1]} scale={[4.3 * reform * domeBreath, 5.0 * reform * domeBreath, 2.0]}>
              <sphereGeometry args={[1, 32, 24]} />
              <meshBasicMaterial color={domeTint} transparent opacity={(0.05 + integrity * 0.07) * sim.reformT * domeFlicker * domeDimFactor} depthWrite={false} />
            </mesh>
            <mesh position={[0, 4.1, NODE_PLANE_Z - 1.1]} scale={[4.3 * reform * domeBreath, 5.0 * reform * domeBreath, 2.0]}>
              <sphereGeometry args={[1, 18, 12]} />
              <meshBasicMaterial color="#c4b5fd" wireframe transparent opacity={0.06 * integrity * sim.reformT * domeFlicker * domeDimFactor} depthWrite={false} />
            </mesh>
            {/* Urat cahaya tipis mengalir pelan seperti pembuluh di dalam
                kubah + pantulan samar arena (langit & bayangan pohon) di
                permukaannya; semua di belakang titik lemah. */}
            {[0.9, 2.2, 3.6, 4.9].map((va, vi) => (
              <mesh key={`vein-${vi}`} position={[0, 4.1, NODE_PLANE_Z - 1.02]} rotation={[0.25 + vi * 0.42, va, 0.35]} scale={[4.18 * reform * domeBreath, 4.86 * reform * domeBreath, 1.9]}>
                <torusGeometry args={[1, 0.006, 5, 72, 4.2]} />
                <meshBasicMaterial color="#67e8f9" transparent opacity={(0.16 + Math.sin(sim.phase * 1.3 + vi * 1.9) * 0.07) * sim.reformT * domeFlicker} depthWrite={false} />
              </mesh>
            ))}
            {Array.from({ length: 10 }, (_, vi) => {
              const va = sim.phase * 0.16 + vi * 0.63;
              return (
                <mesh key={`vein-flow-${vi}`} position={[Math.cos(va) * 3.55 * reform, 4.1 + Math.sin(va * 1.35) * 3.9 * reform, NODE_PLANE_Z - 0.35]} scale={0.045 + Math.sin(sim.phase * 2.4 + vi * 2.2) * 0.014}>
                  <sphereGeometry args={[1, 8, 6]} />
                  <meshBasicMaterial color="#a5f3fc" transparent opacity={0.55 * sim.reformT * domeFlicker} depthWrite={false} />
                </mesh>
              );
            })}
            <mesh position={[-1.15, 6.85, NODE_PLANE_Z - 0.28]} rotation={[0, 0, -0.32]} scale={[2.35, 0.72, 1]}>
              <circleGeometry args={[1, 26]} />
              <meshBasicMaterial color="#bae6fd" transparent opacity={0.1 * sim.reformT} depthWrite={false} />
            </mesh>
            {/* Awan bergerak di atas arena memantulkan cahaya lembut
                yang bergeser pelan di permukaan kubah (di belakang
                titik lemah, tidak menutupinya). */}
            {[0, 1].map((ci) => {
              const cx = Math.sin(sim.phase * 0.06 + ci * 2.8) * 2.1;
              const cy = 6.9 - ci * 1.15 + Math.cos(sim.phase * 0.05 + ci) * 0.25;
              return (
                <group key={`dome-cloud-${ci}`} position={[cx, cy, NODE_PLANE_Z - 0.24]}>
                  {[-0.75, 0, 0.75].map((ox, oi) => (
                    <mesh key={oi} position={[ox, oi === 1 ? 0.16 : 0, 0]} scale={[0.95, 0.42, 1]}>
                      <circleGeometry args={[1, 22]} />
                      <meshBasicMaterial color="#f8fafc" transparent opacity={(0.1 + Math.sin(sim.phase * 0.4 + ci * 2 + oi) * 0.03) * sim.reformT} depthWrite={false} />
                    </mesh>
                  ))}
                </group>
              );
            })}
            {/* Sesekali sehelai daun jatuh dari atas, mendarat di kubah,
                lalu meluncur turun perlahan mengikuti permukaannya. */}
            {(() => {
              const leafCycle = sim.phase % 16;
              if (leafCycle > 7.2) return null;
              const fallK = Math.min(1, leafCycle / 2.2);
              const slideK = Math.min(1, Math.max(0, (leafCycle - 2.2) / 3.8));
              const dropK = Math.min(1, Math.max(0, (leafCycle - 6) / 1.2));
              const lx = 1.55 + Math.sin(leafCycle * 2.1) * 0.28 * (1 - slideK) + slideK * 1.35;
              const ly = 9.6 + (7.85 - 9.6) * fallK * fallK - slideK * 2.65 - dropK * dropK * 2.4;
              const surf = Math.sqrt(Math.max(0, 1 - (lx / 4.3) ** 2 - ((Math.max(0.6, ly) - 4.1) / 5.0) ** 2));
              const lz = NODE_PLANE_Z - 1.1 + surf * 2.0 + 0.16 + dropK * 0.5;
              return (
                <group position={[lx, ly, lz]} rotation={[Math.sin(leafCycle * 3.1) * 0.7, leafCycle * 1.4, Math.cos(leafCycle * 2.3) * 0.8]}>
                  <mesh scale={[0.2, 0.09, 0.03]}>
                    <sphereGeometry args={[1, 10, 8]} />
                    <meshStandardMaterial color="#65a30d" roughness={0.9} transparent opacity={1 - dropK * 0.7} />
                  </mesh>
                  <mesh position={[0.16, -0.05, 0]} rotation={[0, 0, -0.7]}>
                    <cylinderGeometry args={[0.014, 0.014, 0.22, 5]} />
                    <meshStandardMaterial color="#3f6212" roughness={0.9} transparent opacity={1 - dropK * 0.7} />
                  </mesh>
                </group>
              );
            })()}
            {[-2.85, -2.25, 2.45, 3.0].map((tx, ti) => (
              <group key={`dome-reflect-tree-${ti}`} position={[tx, 1.55 + (ti % 2) * 0.35, NODE_PLANE_Z - 0.3]}>
                <mesh position={[0, 0.55, 0]} scale={[0.42, 0.85, 0.05]}>
                  <coneGeometry args={[1, 1.6, 8]} />
                  <meshBasicMaterial color="#14532d" transparent opacity={0.13 * sim.reformT} depthWrite={false} />
                </mesh>
                <mesh position={[0, -0.25, 0]}>
                  <boxGeometry args={[0.11, 0.7, 0.03]} />
                  <meshBasicMaterial color="#3f2d1d" transparent opacity={0.13 * sim.reformT} depthWrite={false} />
                </mesh>
              </group>
            ))}
            {/* Denyut cahaya lembut dari dalam kubah; mata tertutup di
                balik kubah membuat kilainya sedikit lebih redup */}
            <mesh position={[0, 4.1, NODE_PLANE_Z - 1.3]} scale={[3.6 * reform, 4.2 * reform, 1.6]}>
              <sphereGeometry args={[1, 24, 18]} />
              <meshBasicMaterial
                color="#8b5cf6"
                transparent
                opacity={(0.05 + Math.sin(sim.phase * (lowHp ? 5.2 : 2.2)) * 0.03 + crackGlow * 0.17 * (0.8 + Math.sin(sim.phase * 6) * 0.2)) * sim.reformT * 0.78}
                depthWrite={false}
              />
            </mesh>
            {/* Kilau shimmer bergerak pelan menyapu permukaan kubah */}
            {[0, 1].map((band) => (
              <mesh
                key={band}
                position={[0, 4.1, NODE_PLANE_Z - 1.05]}
                rotation={[0.35 + band * 0.7, sim.phase * 0.22 + band * 2.4, 0.2]}
                scale={[4.34 * reform, 5.04 * reform, 2.02]}
              >
                <torusGeometry args={[1, 0.012, 6, 64]} />
                <meshBasicMaterial color={lerpHex('#bae6fd', '#d8b4fe', sim.domeHue01)} transparent opacity={0.2 * sim.reformT} depthWrite={false} />
              </mesh>
            ))}
            {/* Nyawa rendah: kilau merah samar di tepi kubah, mata menyala */}
            {lowHp && (
              <mesh position={[0, 4.1, NODE_PLANE_Z - 1.0]} scale={[4.32 * reform, 5.02 * reform, 1]}>
                <torusGeometry args={[1, 0.014, 6, 72]} />
                <meshBasicMaterial
                  color="#ef4444"
                  transparent
                  opacity={(0.35 + Math.sin(sim.phase * 5.2) * 0.2) * sim.reformT}
                  depthWrite={false}
                />
              </mesh>
            )}
            {/* Embun di permukaan kubah: berkilau saat cahaya menyentuhnya,
                menetes pelan menuruni kubah lalu memudar di tanah.
                Di belakang bidang titik lemah. */}
            {Array.from({ length: 10 }, (_, di) => {
              const cycle = (sim.phase * 0.055 + di * 0.173) % 1;
              const slideK = Math.min(1, cycle / 0.82);
              const groundK = Math.max(0, (cycle - 0.82) / 0.18);
              const baseX = Math.sin(di * 2.399 + 0.7) * 3.1;
              const dewX = baseX * (0.5 + 0.5 * Math.sin(slideK * Math.PI * 0.85));
              const dewY = 7.85 - slideK * slideK * 7.15;
              const surf = Math.sqrt(Math.max(0, 1 - (dewX / 4.3) ** 2 - ((dewY - 4.1) / 5.0) ** 2));
              const dewZ = NODE_PLANE_Z - 1.1 + surf * 2.0 + 0.07;
              const sparkle = Math.pow(Math.max(0, Math.sin(sim.phase * 1.35 + di * 2.71)), 8);
              if (groundK > 0) {
                return (
                  <mesh key={`dome-dew-${di}`} position={[dewX, 0.05, NODE_PLANE_Z + 0.55]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[0.05 + groundK * 0.3, 0.09 + groundK * 0.3, 18]} />
                    <meshBasicMaterial color="#bae6fd" transparent opacity={0.65 * (1 - groundK)} side={2} depthWrite={false} />
                  </mesh>
                );
              }
              return (
                <group key={`dome-dew-${di}`} position={[dewX, Math.max(0.35, dewY), dewZ]}>
                  <mesh scale={[0.045 + sparkle * 0.02, 0.07 + slideK * 0.035, 0.045]}>
                    <sphereGeometry args={[1, 10, 8]} />
                    <meshBasicMaterial color="#bae6fd" transparent opacity={(0.45 + sparkle * 0.55) * sim.reformT} depthWrite={false} />
                  </mesh>
                  {sparkle > 0.4 && (
                    <mesh position={[0.03, 0.045, 0.03]} scale={0.018 + sparkle * 0.02}>
                      <sphereGeometry args={[1, 8, 6]} />
                      <meshBasicMaterial color="#ffffff" transparent opacity={sparkle} depthWrite={false} />
                    </mesh>
                  )}
                </group>
              );
            })}
            {/* Retakan menjalar: garis dari simpul pecah ke simpul lain */}
            {broken.map((n) => {
              const a = nodePos(n);
              return (
                <group key={`cracks-${n.id}`}>
                  {sim.nodes.filter((m) => m.id !== n.id).map((m) => {
                    const b = nodePos(m);
                    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
                    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
                    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
                    const grow = Math.min(1, Math.max(0, (sim.phase - (n.brokenAt ?? sim.phase)) / 0.55));
                    return (
                      <mesh key={m.id} position={[a[0] + (mx - a[0]) * grow, a[1] + (my - a[1]) * grow, Math.max(a[2], b[2]) + 0.08]}
                        rotation={[0, 0, ang]}>
                        <boxGeometry args={[len * grow, 0.035 + crackGlow * 0.045, 0.01]} />
                        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.6 + crackGlow * 0.4} depthWrite={false} depthTest={false} />
                      </mesh>
                    );
                  })}
                  {/* Riak cincin kecil dari titik tumbukan */}
                  {(() => {
                    const rt = Math.min(1, Math.max(0, (sim.phase - (n.brokenAt ?? sim.phase)) / 0.8));
                    return rt < 1 ? (
                      <mesh position={[a[0], a[1], a[2] + 0.35]}>
                        <torusGeometry args={[0.25 + rt * 1.15, 0.035, 8, 40]} />
                        <meshBasicMaterial color="#a5f3fc" transparent opacity={0.85 * (1 - rt)} depthWrite={false} depthTest={false} />
                      </mesh>
                    ) : null;
                  })()}
                  {[0.4, 1.7, 3.0, 4.4, 5.6].map((ra, i) => (
                    <mesh key={`local-${i}`} position={[a[0] + Math.cos(ra) * 0.45, a[1] + Math.sin(ra) * 0.45, a[2] + 0.1]}
                      rotation={[0, 0, ra + Math.PI / 2]}>
                      <boxGeometry args={[0.04, 0.9, 0.01]} />
                      <meshBasicMaterial color="#f0f9ff" transparent opacity={0.9} depthWrite={false} depthTest={false} />
                    </mesh>
                  ))}
                  {/* Jejak pukulan permanen: retakan kecil + bekas kilau
                      redup di titik yang sudah dipukul, tetap terlihat
                      sampai kubah pecah (progres serangan terbaca) */}
                  <mesh position={[a[0], a[1], a[2] + 0.62]}>
                    <torusGeometry args={[0.3, 0.028, 8, 28]} />
                    <meshBasicMaterial color="#bae6fd" transparent opacity={0.65} depthWrite={false} depthTest={false} />
                  </mesh>
                  <mesh position={[a[0], a[1], a[2] + 0.6]}>
                    <circleGeometry args={[0.17, 18]} />
                    <meshBasicMaterial color="#7dd3fc" transparent opacity={0.3 + Math.sin(sim.phase * 2.4 + n.id) * 0.07} depthWrite={false} depthTest={false} />
                  </mesh>
                  {[0.9, 2.6, 4.1].map((ra, i) => (
                    <mesh key={`scar-${i}`} position={[a[0] + Math.cos(ra) * 0.2, a[1] + Math.sin(ra) * 0.2, a[2] + 0.63]}
                      rotation={[0, 0, ra]}>
                      <boxGeometry args={[0.42, 0.028, 0.01]} />
                      <meshBasicMaterial color="#f0f9ff" transparent opacity={0.85} depthWrite={false} depthTest={false} />
                    </mesh>
                  ))}
                  {/* Bekas kilau berbentuk mata kecil berdenyut pelan di
                      titik lemah yang sudah dipukul, sampai siklus berakhir. */}
                  <group position={[a[0], a[1], a[2] + 0.7]}>
                    <EyeGlint opacity={0.38 + Math.sin(sim.phase * 2.3 + n.id * 1.7) * 0.22} scale={0.95 + Math.sin(sim.phase * 2.3 + n.id * 1.7) * 0.1} color="#fef9c3" />
                  </group>
                  {/* Fase retak berat: percikan cahaya kecil sesekali
                      jatuh dari retakan seperti bara (visual saja). */}
                  {crackGlow >= 0.6 &&
                    [0, 1, 2].map((ei) => {
                      const ek = (sim.phase * 0.42 + ei * 0.37 + n.id * 0.19) % 1;
                      return (
                        <mesh
                          key={`crack-ember-${ei}`}
                          position={[
                            a[0] + Math.cos(ei * 2.4 + n.id) * 0.34 + Math.sin(ek * 9 + ei) * 0.05,
                            a[1] + Math.sin(ei * 1.9) * 0.22 - ek * 1.15,
                            a[2] + 0.66,
                          ]}
                          scale={0.032 + (1 - ek) * 0.02}
                        >
                          <sphereGeometry args={[1, 8, 6]} />
                          <meshBasicMaterial
                            color={ei % 2 ? '#fbbf24' : '#fde68a'}
                            transparent
                            opacity={Math.sin(ek * Math.PI) * 0.95}
                            depthWrite={false}
                            depthTest={false}
                          />
                        </mesh>
                      );
                    })}
                </group>
              );
            })}
          </group>
        );
      })()}
      {/* Lekukan kubah kena panah (bukan titik lemah): permukaan
          menjorok sesaat di titik tumbukan lalu memantul kembali,
          disertai cincin riak kecil yang melebar. */}
      {sim.shieldUp && sim.domeDents.map((dent, i) => {
        const age = sim.phase - dent.born;
        const k = Math.min(1, Math.max(0, age / 0.6));
        const depth = Math.sin(k * Math.PI * 1.35) * (1 - k);
        return (
          <group key={`dome-dent-${i}`} position={[dent.x, dent.y, dent.z]}>
            <mesh scale={0.34 + k * 0.14}>
              <circleGeometry args={[1, 24]} />
              <meshBasicMaterial color="#4c1d95" transparent opacity={0.42 * Math.max(0, depth)} depthWrite={false} />
            </mesh>
            <mesh scale={0.2 + k * 0.1}>
              <circleGeometry args={[1, 20]} />
              <meshBasicMaterial color="#2e1065" transparent opacity={0.4 * Math.max(0, depth)} depthWrite={false} />
            </mesh>
            <mesh>
              <torusGeometry args={[0.3 + k * 0.72, 0.028, 8, 36]} />
              <meshBasicMaterial color="#c4b5fd" transparent opacity={0.85 * (1 - k)} depthWrite={false} />
            </mesh>
            <mesh position={[0.1, 0.12, 0.02]} scale={0.09}>
              <circleGeometry args={[1, 14]} />
              <meshBasicMaterial color="#f5f3ff" transparent opacity={0.65 * Math.max(0, depth)} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* Jaring retak halus berbentuk bintang kecil bekas pukulan titik
          lemah: menetap samar sampai kubah pecah, tidak hilang.
          Nyawa rendah boss: tepi retakan berkilau oranye samar. */}
      {sim.shieldUp && sim.crackWebs.map((web, i) => {
        const settle01 = Math.min(1, Math.max(0, (sim.phase - web.born) / 3));
        const webOpacity = 0.85 - settle01 * 0.47; // menetap samar ~0,38
        const orangeGlow = lowHp ? 0.35 + Math.sin(sim.phase * 3.1 + web.seed) * 0.18 : 0;
        return (
          <group key={`crack-web-${i}`} position={[web.x, web.y, web.z]}>
            {[0, 1, 2, 3, 4, 5, 6].map((spoke) => {
              const a = web.seed + (spoke / 7) * Math.PI * 2;
              const bendA = a + (spoke % 2 ? 0.38 : -0.3);
              return (
                <group key={spoke}>
                  <mesh position={[Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0]} rotation={[0, 0, a]}>
                    <boxGeometry args={[0.34, 0.024, 0.01]} />
                    <meshBasicMaterial color="#e0f2fe" transparent opacity={webOpacity} depthWrite={false} />
                  </mesh>
                  <mesh
                    position={[Math.cos(a) * 0.34 + Math.cos(bendA) * 0.14, Math.sin(a) * 0.34 + Math.sin(bendA) * 0.14, 0]}
                    rotation={[0, 0, bendA]}
                  >
                    <boxGeometry args={[0.28, 0.018, 0.01]} />
                    <meshBasicMaterial color="#bae6fd" transparent opacity={webOpacity * 0.85} depthWrite={false} />
                  </mesh>
                </group>
              );
            })}
            <mesh>
              <torusGeometry args={[0.3, 0.016, 6, 30]} />
              <meshBasicMaterial color="#e0f2fe" transparent opacity={webOpacity * 0.7} depthWrite={false} />
            </mesh>
            {orangeGlow > 0.02 && (
              <mesh position={[0, 0, 0.012]}>
                <torusGeometry args={[0.34, 0.022, 6, 30]} />
                <meshBasicMaterial color="#fb923c" transparent opacity={orangeGlow} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}
      {/* Noda ludah yang nyasar mengenai kubah: mendesis kecil lalu
          menguap; tetesannya terlihat meluncur dari anak buah. */}
      {sim.shieldUp && sim.domeSpitStains.map((st, i) => {
        const age = sim.phase - st.born;
        if (age < 0) {
          const dk = Math.min(1, Math.max(0, 1 + age / 0.35));
          return (
            <mesh
              key={`dome-stain-drop-${i}`}
              position={[st.fx + (st.x - st.fx) * dk, st.fy + (st.y - st.fy) * dk + Math.sin(dk * Math.PI) * 0.4, st.z + 1.2 * (1 - dk)]}
              scale={0.09}
            >
              <sphereGeometry args={[1, 10, 8]} />
              <meshBasicMaterial color="#a3e635" transparent opacity={0.95} depthWrite={false} />
            </mesh>
          );
        }
        const evap01 = Math.min(1, age / 3.4);
        return (
          <group key={`dome-stain-${i}`} position={[st.x, st.y, st.z]}>
            <mesh scale={[1 - evap01 * 0.45, 0.78 - evap01 * 0.3, 1]}>
              <circleGeometry args={[0.3, 20]} />
              <meshBasicMaterial color="#65a30d" transparent opacity={0.68 * (1 - evap01)} depthWrite={false} />
            </mesh>
            <mesh position={[-0.08, 0.07, 0.012]} scale={[1, 0.6, 1]}>
              <circleGeometry args={[0.11, 14]} />
              <meshBasicMaterial color="#ecfccb" transparent opacity={0.8 * (1 - evap01)} depthWrite={false} />
            </mesh>
            {[0, 1, 2].map((pi) => {
              const pk = (age * 0.85 + pi * 0.34 + st.seed) % 1;
              return (
                <mesh
                  key={`stain-hiss-${pi}`}
                  position={[Math.sin(pk * 7 + pi * 2.1) * 0.09, 0.1 + pk * 0.5, 0.06]}
                  scale={0.05 + pk * 0.11}
                >
                  <sphereGeometry args={[1, 9, 7]} />
                  <meshBasicMaterial color="#ecfccb" transparent opacity={0.6 * Math.sin(pk * Math.PI) * (1 - evap01)} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Bayangan sisa (afterimage) titik lemah yang berpindah:
          samar di posisi lama, memudar dalam sekejap. */}
      {sim.shieldUp && sim.nodeAfterimages.map((ghost, i) => {
        const k = Math.min(1, Math.max(0, (sim.phase - ghost.born) / 0.9));
        return (
          <group key={`node-afterimage-${i}`} position={[ghost.x, ghost.y, ghost.z]} scale={1 - k * 0.25}>
            <mesh>
              <octahedronGeometry args={[0.42, 0]} />
              <meshBasicMaterial color="#22d3ee" transparent opacity={0.4 * (1 - k)} depthWrite={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.42, 0.5, 26]} />
              <meshBasicMaterial color="#a5f3fc" transparent opacity={0.55 * (1 - k)} side={2} depthWrite={false} />
            </mesh>
            <mesh scale={0.62}>
              <circleGeometry args={[1, 22]} />
              <meshBasicMaterial color="#fef9c3" transparent opacity={0.3 * (1 - k)} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* Bekas kilau redup titik lemah lama yang berpindah, memudar */}
      {sim.shieldUp && sim.fadingScars.map((scar, i) => {
        const age01 = Math.min(1, Math.max(0, (sim.phase - scar.born) / 3.2));
        return (
          <group key={`fading-scar-${i}`} position={[scar.x, scar.y, scar.z]}>
            <mesh>
              <torusGeometry args={[0.26 + age01 * 0.14, 0.022, 8, 26]} />
              <meshBasicMaterial color="#a5f3fc" transparent opacity={0.5 * (1 - age01)} depthWrite={false} depthTest={false} />
            </mesh>
            <mesh>
              <circleGeometry args={[0.14, 16]} />
              <meshBasicMaterial color="#fef9c3" transparent opacity={0.34 * (1 - age01)} depthWrite={false} depthTest={false} />
            </mesh>
          </group>
        );
      })}
      {/* Perisai HANCUR: serpihan seluruh badan jatuh memudar + gelombang kejut */}
      {!sim.shieldUp && sim.shatterT >= 0 && (() => {
        const t = Math.min(1, Math.max(0, sim.shatterT));
        return (
          <group>
            {Array.from({ length: 30 }, (_, i) => {
              const a = (i / 30) * Math.PI * 2 + (i % 5) * 0.37;
              const rr = 0.45 + (i % 4) * 0.22;
              // Serpihan terbesar (i=0) jatuh dari atas tengah kubah;
              // sentuhannya ke tanah memicu getar layar sangat kecil.
              const sx = i === 0 ? 0.4 : Math.cos(a) * 4.1 * rr;
              const sy = i === 0 ? 7.7 : Math.max(0.7, 4.1 + Math.sin(a) * 4.8 * rr);
              // Serpihan jatuh ke tanah, memantul kecil sekali, lalu memudar.
              const groundY = 0.18;
              const fall01 = Math.min(1, t / 0.62);
              const bounce01 = Math.max(0, Math.min(1, (t - 0.62) / 0.38));
              // Serpihan terbesar berputar pelan di udara dulu
              // sebelum jatuh ke tanah.
              const bigFall01 = Math.min(1, Math.max(0, (t - 0.3) / 0.45));
              const shardY = i === 0
                ? t < 0.3
                  ? sy - t * 0.35
                  : t < 0.75
                    ? sy - 0.1 + (groundY - sy + 0.1) * bigFall01 * bigFall01
                    : groundY + Math.sin(Math.min(1, (t - 0.75) / 0.25) * Math.PI) * 0.22
                : t < 0.62
                  ? sy + (groundY - sy) * fall01 * fall01 + Math.sin(a) * t * 0.3
                  : groundY + Math.sin(bounce01 * Math.PI) * 0.34 * (1 - bounce01 * 0.45);
              return (
                <mesh key={`shard-${i}`}
                  position={[sx + Math.cos(a) * t * 0.9, shardY, NODE_PLANE_Z - 0.2 + (i % 3) * 0.3]}
                  rotation={i === 0 ? [t * 1.6, t * 1.3, a + t * 0.9] : [t * 5 + i, t * 4, a]}>
                  <tetrahedronGeometry args={[i === 0 ? 0.58 : 0.16 + (i % 3) * 0.13, 0]} />
                  <meshBasicMaterial color={i % 2 ? '#c4b5fd' : '#67e8f9'} transparent opacity={t < 0.62 ? 0.95 : Math.max(0, 0.95 - (t - 0.62) * 2.3)} depthWrite={false} />
                </mesh>
              );
            })}
            {/* Cahaya dari dalam kubah menyembur keluar sebentar saat
                kubah hancur, sebelum mata berkilat terang */}
            {t < 0.45 && (
              <group>
                <mesh position={[0, 4.1, NODE_PLANE_Z - 0.6]} scale={[1 + t * 7.5, 1.15 + t * 8.5, 1]}>
                  <sphereGeometry args={[0.55, 20, 14]} />
                  <meshBasicMaterial color="#cffafe" transparent opacity={0.34 * (1 - t / 0.45)} depthWrite={false} />
                </mesh>
                {[0.4, 1.5, 2.7, 3.9, 5.1].map((ra, i) => (
                  <mesh key={`burst-ray-${i}`}
                    position={[Math.cos(ra) * (0.8 + t * 3.4), 4.1 + Math.sin(ra) * (0.9 + t * 3.8), NODE_PLANE_Z - 0.2]}
                    rotation={[0, 0, ra]}>
                    <boxGeometry args={[1.5 + t * 2.2, 0.09, 0.02]} />
                    <meshBasicMaterial color="#e0f2fe" transparent opacity={0.55 * (1 - t / 0.45)} depthWrite={false} depthTest={false} />
                  </mesh>
                ))}
              </group>
            )}
            {/* Cahaya dari dalam kubah membentuk cincin cahaya yang
                mengembang naik ke langit sebentar saat kubah hancur. */}
            {t < 0.72 && (
              <mesh position={[0, 4.3 + t * 4.1, NODE_PLANE_Z - 0.5]} rotation={[Math.PI / 2.35, 0, 0]}>
                <torusGeometry args={[0.75 + t * 2.9, 0.055, 8, 52]} />
                <meshBasicMaterial color="#fef9c3" transparent opacity={0.85 * (1 - t / 0.72)} depthWrite={false} />
              </mesh>
            )}
            <mesh position={[DOME_POS[0], DOME_POS[1], NODE_PLANE_Z + 0.3]}>
              <torusGeometry args={[0.6 + t * 3.2, 0.05, 8, 48]} />
              <meshBasicMaterial color="#e0f2fe" transparent opacity={Math.max(0, 0.85 - t)} depthWrite={false} depthTest={false} />
            </mesh>
            {/* Gelombang kejut melingkar mengembang ke seluruh lantai
                arena + debu terangkat sebentar saat kubah hancur. */}
            {[0, 1].map((ring) => {
              const rk = Math.min(1, Math.max(0, t * 1.25 - ring * 0.22));
              if (rk <= 0) return null;
              return (
                <mesh
                  key={`shatter-floor-wave-${ring}`}
                  position={[0, 0.045 + ring * 0.012, BAT_POS[2] + 2.6]}
                  rotation={[-Math.PI / 2, 0, 0]}
                  scale={[1, 0.58, 1]}
                >
                  <ringGeometry args={[0.35 + rk * 3.85, 0.52 + rk * 3.85, 44]} />
                  <meshBasicMaterial color="#bae6fd" transparent opacity={0.65 * (1 - rk)} side={2} depthWrite={false} />
                </mesh>
              );
            })}
            {Array.from({ length: 12 }, (_, di) => {
              const da = (di / 12) * Math.PI * 2 + 0.4;
              const dr = 0.7 + t * 3.1;
              return (
                <mesh
                  key={`shatter-dust-${di}`}
                  position={[Math.cos(da) * dr, 0.16 + Math.sin(Math.min(1, t * 1.3) * Math.PI) * (0.35 + (di % 3) * 0.16), BAT_POS[2] + 2.6 + Math.sin(da) * dr * 0.55]}
                  scale={0.16 + t * 0.4}
                >
                  <sphereGeometry args={[1, 10, 8]} />
                  <meshBasicMaterial color="#d6d3d1" transparent opacity={0.42 * Math.sin(Math.min(1, t * 1.25) * Math.PI)} depthWrite={false} />
                </mesh>
              );
            })}
            <pointLight position={[DOME_POS[0], DOME_POS[1], NODE_PLANE_Z + 1]} color="#a5f3fc" intensity={Math.max(0, 14 * (1 - t))} distance={9} />
          </group>
        );
      })()}
      {/* Sisa serpihan kecil berkilau di tanah sebentar sebelum memudar */}
      {sim.groundShards.map((s, i) => {
        const age01 = Math.min(1, Math.max(0, (sim.phase - s.born) / 3.2));
        const twinkle = 0.55 + Math.max(0, Math.sin(sim.phase * 7 + s.seed * 3)) * 0.45;
        return (
          <mesh key={`ground-shard-${i}`} position={[s.x, 0.14, s.z]} rotation={[s.seed, s.seed * 2, 0]}>
            <tetrahedronGeometry args={[0.13 + (i % 3) * 0.045, 0]} />
            <meshBasicMaterial color={i % 2 ? '#c4b5fd' : '#a5f3fc'} transparent opacity={twinkle * (1 - age01)} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Mata terbuka: cincin sasaran hijau mengelilingi mata raksasa */}
      {!sim.shieldUp && (
        <mesh position={[DOME_POS[0], DOME_POS[1] - 1.12 * wonSitEase, NODE_PLANE_Z - 0.1]}>
          <torusGeometry args={[1.12 + Math.sin(sim.phase * 5) * 0.05, 0.06, 10, 44]} />
          <meshBasicMaterial color="#4ade80" transparent opacity={0.9} depthWrite={false} />
        </mesh>
      )}
      {/* Kelopak terangkat pelan + iris membesar bersinar + kilat mata
          sesaat sesudah perisai hancur */}
      {!sim.shieldUp &&
        (() => {
          const open01 = Math.min(
            1,
            Math.max(0, (REF.cyclops.eyeOpenSeconds - sim.exposedT) / 0.9),
          );
          // Mata menutup bertahap berlapis di akhir jendela terpapar:
          // kelopak atas turun, bulu mata menutup, iris meredup sesaat
          // sebelum tertutup penuh seperti lampu dipadamkan.
          const close01 = Math.min(1, Math.max(0, (0.9 - sim.exposedT) / 0.9));
          // Sebelum terbuka penuh iris berputar pelan seperti mengunci
          // target (pupil bergeser ke arah bidikan); tepat saat terbuka
          // penuh ada kilau putih singkat di tepi iris.
          const openElapsed = Math.max(0, REF.cyclops.eyeOpenSeconds - sim.exposedT);
          const irisAngle = openElapsed < 0.9 ? openElapsed * 0.9 : 0.81 + (openElapsed - 0.9) * 0.05;
          const lockDx = sim.pupilX * 0.2 * (1 - open01 * 0.3); // pupil mengikuti Raka perlahan
          const lockDy = sim.pupilY * 0.14 * (1 - open01 * 0.3);
          const irisGlint = openElapsed > 0.9 && openElapsed < 1.55 ? Math.sin(((openElapsed - 0.9) / 0.65) * Math.PI) : 0;
          const lidY = DOME_POS[1] + 0.55 + open01 * 0.75 - close01 * close01 * 1.05;
          return (
            <group position={[0, -1.12 * wonSitEase, 0]}>
              {/* Sisa kubah saat mata terbuka penuh menjadi sedikit
                  lebih transparan sehingga mata boss terlihat jelas
                  bersinar dari baliknya; cahaya mata memantul samar ke
                  permukaan dalam kubah di sekeliling mata. */}
              <mesh position={[0, 4.1, NODE_PLANE_Z - 1.1]} scale={[4.3, 5.0, 2.0]}>
                <sphereGeometry args={[1, 28, 20]} />
                <meshBasicMaterial
                  color="#a78bfa"
                  transparent
                  opacity={0.052 * (1 - open01 * 0.58) * (1 - close01 * 0.4)}
                  depthWrite={false}
                />
              </mesh>
              <mesh position={[DOME_POS[0], DOME_POS[1], NODE_PLANE_Z - 0.52]} scale={[1.55, 1.28, 1]}>
                <circleGeometry args={[1, 30]} />
                <meshBasicMaterial
                  color="#fde68a"
                  transparent
                  opacity={0.16 * open01 * (1 - close01)}
                  depthWrite={false}
                />
              </mesh>
              <mesh position={[DOME_POS[0], DOME_POS[1], NODE_PLANE_Z - 0.48]}>
                <torusGeometry args={[1.28, 0.035, 8, 44]} />
                <meshBasicMaterial
                  color="#fef3c7"
                  transparent
                  opacity={0.34 * open01 * (1 - close01)}
                  depthWrite={false}
                />
              </mesh>
              <mesh
                position={[
                  DOME_POS[0] + (open01 < 0.35 ? Math.sin(sim.phase * 40) * 0.02 : 0),
                  lidY + (open01 < 0.35 ? Math.sin(sim.phase * 34) * 0.03 : 0),
                  NODE_PLANE_Z - 0.05,
                ]}
                scale={[1.15, 0.55 - open01 * 0.3 + close01 * 0.42, 0.3]}
              >
                <sphereGeometry args={[1, 20, 14]} />
                <meshStandardMaterial color="#4d7c0f" roughness={0.85} />
              </mesh>
              {/* Bulu mata menutup mengikuti kelopak yang turun */}
              {close01 > 0.05 &&
                [-0.72, -0.36, 0, 0.36, 0.72].map((lx, li) => (
                  <mesh
                    key={`lash-${li}`}
                    position={[DOME_POS[0] + lx, lidY - 0.42 - close01 * 0.18, NODE_PLANE_Z + 0.16]}
                    rotation={[0, 0, lx * 0.55 + close01 * (lx < 0 ? 0.5 : lx > 0 ? -0.5 : 0)]}
                  >
                    <coneGeometry args={[0.055, 0.34 + close01 * 0.16, 6]} />
                    <meshStandardMaterial color="#1a2e05" roughness={0.9} />
                  </mesh>
                ))}
              <mesh position={[DOME_POS[0], DOME_POS[1], NODE_PLANE_Z - 0.02]}>
                <circleGeometry
                  args={[
                    (0.34 + open01 * 0.22) * (open01 < 0.3 ? 1 - open01 * 1.1 : 0.67 + (open01 - 0.3) * 0.47),
                    24,
                  ]}
                />
                <meshBasicMaterial
                  color="#fde047"
                  transparent
                  opacity={Math.min(0.95, 0.35 + open01 * 0.4 + Math.min(4, sim.score.streak) * 0.06 + (lowHp ? 0.15 : 0)) * (1 - close01 * close01 * 0.8)}
                  depthWrite={false}
                />
              </mesh>
              {/* Iris bermotif garis radial halus + pupil melebar saat mata
                  terbuka penuh + kilau kecil bergerak di permukaan mata;
                  nyawa rendah: mata berkedut halus. */}
              <group position={[DOME_POS[0] + lockDx + (lowHp ? Math.sin(sim.phase * 23) * 0.035 : 0), DOME_POS[1] + lockDy + (lowHp ? Math.cos(sim.phase * 19) * 0.025 : 0), NODE_PLANE_Z + 0.03]}>
                {Array.from({ length: 14 }, (_, ri) => {
                  const ra = (ri / 14) * Math.PI * 2 + irisAngle;
                  return (
                    <mesh key={`iris-line-${ri}`} position={[Math.cos(ra) * 0.34, Math.sin(ra) * 0.34, 0]} rotation={[0, 0, ra]}>
                      <boxGeometry args={[0.3, 0.022, 0.01]} />
                      <meshBasicMaterial color="#a16207" transparent opacity={0.55 * open01 * (1 - close01)} depthWrite={false} />
                    </mesh>
                  );
                })}
                <mesh position={[0, 0, 0.012]}>
                  <circleGeometry args={[0.1 + open01 * 0.13, 20]} />
                  <meshBasicMaterial color="#111827" transparent opacity={0.92 * (1 - close01 * 0.6)} depthWrite={false} />
                </mesh>
                <mesh position={[Math.cos(sim.phase * 0.9) * 0.3, 0.24 + Math.sin(sim.phase * 1.7) * 0.12, 0.03]} scale={0.07}>
                  <sphereGeometry args={[1, 10, 8]} />
                  <meshBasicMaterial color="#ffffff" transparent opacity={0.9 * open01 * (1 - close01)} depthWrite={false} />
                </mesh>
                {/* Mata terbuka penuh: iris memantulkan siluet kecil
                    Raka (kepala, badan, busur) seperti cermin. */}
                {open01 > 0.75 && close01 < 0.4 && (
                  <group position={[0.17, -0.15, 0.04]} scale={Math.min(1, (open01 - 0.75) / 0.25)}>
                    <mesh position={[0, 0.11, 0]}>
                      <circleGeometry args={[0.045, 14]} />
                      <meshBasicMaterial color="#111827" transparent opacity={0.62 * (1 - close01)} depthWrite={false} />
                    </mesh>
                    <mesh position={[0, -0.03, 0]} scale={[0.055, 0.1, 1]}>
                      <circleGeometry args={[1, 14]} />
                      <meshBasicMaterial color="#111827" transparent opacity={0.62 * (1 - close01)} depthWrite={false} />
                    </mesh>
                    <mesh position={[-0.085, 0.01, 0]} rotation={[0, 0, 0.5]}>
                      <torusGeometry args={[0.11, 0.012, 6, 20, 2.4]} />
                      <meshBasicMaterial color="#111827" transparent opacity={0.62 * (1 - close01)} depthWrite={false} />
                    </mesh>
                  </group>
                )}
              </group>
              {/* Kilau putih singkat di tepi iris saat mata terbuka penuh */}
              {irisGlint > 0.02 && (
                <mesh position={[DOME_POS[0] + lockDx, DOME_POS[1] + lockDy, NODE_PLANE_Z + 0.09]}>
                  <torusGeometry args={[0.54, 0.035, 8, 40]} />
                  <meshBasicMaterial color="#ffffff" transparent opacity={0.95 * irisGlint} depthWrite={false} depthTest={false} />
                </mesh>
              )}
              {/* Cahaya samar bocor dari celah kelopak sebelum padam */}
              {close01 > 0.45 && close01 < 1 && (
                <mesh position={[DOME_POS[0], DOME_POS[1] - 0.08, NODE_PLANE_Z + 0.18]} scale={[0.85, 0.055, 1]}>
                  <circleGeometry args={[1, 22]} />
                  <meshBasicMaterial color="#fde68a" transparent opacity={0.75 * (1 - close01)} depthWrite={false} />
                </mesh>
              )}
              {/* Iris meredup sesaat sebelum mata tertutup penuh */}
              {close01 > 0.35 && (
                <mesh position={[DOME_POS[0], DOME_POS[1], NODE_PLANE_Z + 0.04]}>
                  <circleGeometry args={[0.52, 24]} />
                  <meshBasicMaterial color="#111827" transparent opacity={((close01 - 0.35) / 0.65) * 0.82} depthWrite={false} />
                </mesh>
              )}
              {/* Kilau iris terakhir menyusut seperti gerhana lalu padam
                  saat mata menutup. */}
              {close01 > 0.15 && close01 < 1 && (
                <group position={[DOME_POS[0], DOME_POS[1], NODE_PLANE_Z + 0.16]}>
                  <mesh position={[(close01 - 0.15) * 0.85 - 0.18, 0.1, 0.012]} scale={0.3}>
                    <circleGeometry args={[1, 22]} />
                    <meshBasicMaterial color="#111827" transparent opacity={0.92} depthWrite={false} />
                  </mesh>
                  <mesh position={[0.16, 0.14, 0]} scale={Math.max(0.01, 0.11 * (1 - close01))}>
                    <sphereGeometry args={[1, 10, 8]} />
                    <meshBasicMaterial color="#ffffff" transparent opacity={0.98 * (1 - close01)} depthWrite={false} />
                  </mesh>
                  <mesh>
                    <torusGeometry args={[Math.max(0.02, 0.34 * (1 - close01 * 0.75)), 0.022, 8, 32]} />
                    <meshBasicMaterial color="#fde68a" transparent opacity={0.9 * (1 - close01)} depthWrite={false} />
                  </mesh>
                </group>
              )}
              {/* Panah melayang mendekat: mata terbuka sedikit menyipit */}
              {arrowApproach01 > 0.03 && (
                <mesh
                  position={[DOME_POS[0], DOME_POS[1] + 0.78 - arrowApproach01 * 0.36, NODE_PLANE_Z + 0.1]}
                  scale={[1.08, 0.3 + arrowApproach01 * 0.22, 0.26]}
                >
                  <sphereGeometry args={[1, 20, 14]} />
                  <meshStandardMaterial color="#4d7c0f" roughness={0.85} transparent opacity={0.3 + arrowApproach01 * 0.7} />
                </mesh>
              )}
              {/* Kena di mata: menyipit + berkedip cepat + percik & cincin */}
              {sim.hitFlashT > 0 && (
                <group>
                  <mesh
                    position={[DOME_POS[0], DOME_POS[1] + 0.42, NODE_PLANE_Z + 0.12]}
                    scale={[1.05, 0.34 + Math.abs(Math.sin(sim.phase * 30)) * 0.2, 0.25]}
                  >
                    <sphereGeometry args={[1, 18, 12]} />
                    <meshStandardMaterial color="#4d7c0f" roughness={0.85} />
                  </mesh>
                  <mesh position={[DOME_POS[0], DOME_POS[1], NODE_PLANE_Z + 0.3]}>
                    <torusGeometry args={[0.55 + (0.15 - sim.hitFlashT) * 3.2, 0.04, 8, 40]} />
                    <meshBasicMaterial color="#fef08a" transparent opacity={0.9} depthWrite={false} />
                  </mesh>
                  {[0, 1, 2, 3, 4, 5].map((k) => {
                    const a = (k / 6) * Math.PI * 2 + sim.phase * 3;
                    return (
                      <mesh
                        key={k}
                        position={[
                          DOME_POS[0] + Math.cos(a) * 0.75,
                          DOME_POS[1] + Math.sin(a) * 0.75,
                          NODE_PLANE_Z + 0.3,
                        ]}
                      >
                        <sphereGeometry args={[0.055, 8, 6]} />
                        <meshBasicMaterial color="#fde047" transparent opacity={0.95} depthWrite={false} />
                      </mesh>
                    );
                  })}
                </group>
              )}
              {sim.shatterT >= 0 && sim.shatterT < 0.8 && (
                <mesh position={[DOME_POS[0], DOME_POS[1], NODE_PLANE_Z + 0.25]}>
                  <sphereGeometry args={[0.9, 18, 14]} />
                  <meshBasicMaterial
                    color="#ffffff"
                    transparent
                    opacity={0.85 * Math.sin(Math.min(1, sim.shatterT / 0.8) * Math.PI)}
                    depthWrite={false}
                  />
                </mesh>
              )}
            </group>
          );
        })()}
      {/* Kepulan debu kecil dari hentakan kaki boss saat berjalan */}
      {sim.shieldUp &&
        [-1.15, 1.15].map((fx, i) => {
          const cyc = (sim.phase * 0.8 + i * 0.5) % 1;
          return (
            <mesh key={i} position={[fx, 0.18 + cyc * 0.3, BAT_POS[2] + 1.1]}>
              <sphereGeometry args={[0.22 + cyc * 0.3, 10, 8]} />
              <meshBasicMaterial color="#d6d3d1" transparent opacity={0.3 * (1 - cyc)} depthWrite={false} />
            </mesh>
          );
        })}
      {/* Titik lemah berpindah: lama mengecil + berputar cepat, melompat
          dengan percikan cahaya, posisi baru muncul dengan mekar cahaya */}
      {sim.shieldUp &&
        sim.nodeJumpFx.map((fx, i) => {
          const age = sim.phase - fx.born;
          const shrinkK = Math.min(1, age / 0.32);
          const jumpK = Math.min(1, Math.max(0, (age - 0.22) / 0.42));
          const ringK = Math.min(1, Math.max(0, (age - 0.55) / 0.5));
          const jx = fx.fx + (fx.tx - fx.fx) * jumpK;
          const jy = fx.fy + (fx.ty - fx.fy) * jumpK + Math.sin(jumpK * Math.PI) * 0.85;
          return (
            <group key={`node-jump-${i}`}>
              {shrinkK < 1 && (
                <mesh position={[fx.fx, fx.fy, fx.fz]} rotation={[0, 0, age * 22]} scale={1 - shrinkK * 0.85}>
                  <torusGeometry args={[0.42, 0.05, 8, 26]} />
                  <meshBasicMaterial color="#a5f3fc" transparent opacity={0.9 * (1 - shrinkK)} depthWrite={false} depthTest={false} />
                </mesh>
              )}
              {jumpK > 0 && jumpK < 1 &&
                [0, 1, 2, 3].map((k) => {
                  const tk = Math.max(0, jumpK - k * 0.09);
                  return (
                    <mesh
                      key={k}
                      position={[
                        fx.fx + (fx.tx - fx.fx) * tk,
                        fx.fy + (fx.ty - fx.fy) * tk + Math.sin(tk * Math.PI) * 0.85,
                        fx.fz + (fx.tz - fx.fz) * tk,
                      ]}
                      scale={0.11 - k * 0.02}
                    >
                      <sphereGeometry args={[1, 8, 6]} />
                      <meshBasicMaterial color="#fef9c3" transparent opacity={0.95 - k * 0.2} depthWrite={false} depthTest={false} />
                    </mesh>
                  );
                })}
              {/* Titik lemah baru muncul dengan mekar cahaya kecil
                  berlapis (kelopak membuka), bukan cincin kejut biasa. */}
              {ringK > 0 && ringK < 1 && (
                <group position={[fx.tx, fx.ty, fx.tz]}>
                  {[0, 1].map((layer) =>
                    [0, 1, 2, 3, 4, 5].map((petal) => {
                      const pa = (petal / 6) * Math.PI * 2 + layer * 0.52 + ringK * 0.7;
                      const pr = (0.14 + layer * 0.13) * (0.35 + ringK * 1.5);
                      return (
                        <mesh
                          key={`bloom-${layer}-${petal}`}
                          position={[Math.cos(pa) * pr, Math.sin(pa) * pr, -layer * 0.03]}
                          rotation={[0, 0, pa]}
                          scale={[0.2 + ringK * 0.24, 0.09 + ringK * 0.08, 1]}
                        >
                          <circleGeometry args={[1, 16]} />
                          <meshBasicMaterial
                            color={layer ? '#a5f3fc' : '#fef9c3'}
                            transparent
                            opacity={(layer ? 0.55 : 0.8) * Math.sin(ringK * Math.PI)}
                            depthWrite={false}
                            depthTest={false}
                          />
                        </mesh>
                      );
                    }),
                  )}
                </group>
              )}
              {jumpK >= 1 && ringK < 0.4 && (
                <mesh position={[jx, jy, fx.tz]} scale={0.14}>
                  <sphereGeometry args={[1, 8, 6]} />
                  <meshBasicMaterial color="#ffffff" transparent opacity={0.9 * (1 - ringK / 0.4)} depthWrite={false} depthTest={false} />
                </mesh>
              )}
            </group>
          );
        })}
      {sim.shieldUp &&
        sim.nodes.map((n) => {
          const pos = nodePos(n);
          // Simpul terakhir yang tersisa berdenyut lebih besar dan terang
          // dengan cincin penanda emas agar mudah ditemukan dan diketuk.
          const remaining = sim.nodes.filter((x) => !x.fake && !x.broken);
          const isLast = !n.fake && !n.broken && remaining.length === 1 && remaining[0]?.id === n.id;
          // Denyut mengikuti detak jantung boss: pelan saat tenang,
          // lebih cepat saat nyawa rendah (denyut ganda khas jantung).
          // Ukuran dasar tetap 60-70% diameter mata, tidak tertutup.
          const heartRate = 2.0 + (1 - hp01) * 4.2 + (free ? Math.min(1.6, (sim.wave - 1) * 0.3) : 0);
          const heartPhase = sim.phase * heartRate;
          const beat = Math.min(
            1,
            Math.pow(Math.max(0, Math.sin(heartPhase)), 3) +
              0.45 * Math.pow(Math.max(0, Math.sin(heartPhase - 0.55)), 6),
          );
          const pulse = isLast ? 1.3 + Math.sin(sim.phase * 6) * 0.16 : 1 + beat * 0.085;
          // Baru berpindah: muncul kecil sambil berputar cepat, lalu
          // membesar ke ukuran tetapnya (60-70% diameter mata).
          const reformScale = sim.reformT < 1 ? 0.3 + 0.7 * (1 - (1 - sim.reformT) ** 2) : 1;
          return (
            <group
              key={n.id}
              position={[pos[0], pos[1], pos[2] + 0.55]}
              rotation={[0, 0, sim.reformT < 1 && !n.broken ? (1 - sim.reformT) * 5.5 : 0]}
              scale={3.0 * pulse * (n.broken ? 1 : reformScale)}
            >
              {/* Titik lemah baru muncul dari balik retakan kecil di
                  kubah yang terbuka sebentar lalu menutup lagi sesudah
                  titik lemah keluar (di belakang titik lemah, ukuran
                  tetap 60-70% diameter mata, tidak tertutup apa pun). */}
              {!n.broken && sim.phase - (n.bornAt ?? 0) < 1.15 && (() => {
                const crackAge = Math.max(0, sim.phase - (n.bornAt ?? 0));
                const openK = Math.sin(Math.min(1, crackAge / 1.15) * Math.PI);
                return (
                  <group position={[0, 0, -0.07]}>
                    <mesh scale={[0.035 + openK * 0.075, 0.3, 1]}>
                      <circleGeometry args={[1, 18]} />
                      <meshBasicMaterial color="#1e1b4b" transparent opacity={0.6 * openK} depthWrite={false} />
                    </mesh>
                    {[-1, 1].map((side) =>
                      [0, 1, 2].map((seg) => {
                        const segY = -0.2 + seg * 0.2;
                        const segX = side * (0.05 + openK * 0.085 + (seg % 2) * 0.025);
                        return (
                          <mesh key={`node-crack-${side}-${seg}`} position={[segX, segY, 0.01]} rotation={[0, 0, side * (0.35 + (seg % 2) * 0.4)]}>
                            <boxGeometry args={[0.016, 0.24, 0.01]} />
                            <meshBasicMaterial color="#e0f2fe" transparent opacity={0.9 * openK} depthWrite={false} />
                          </mesh>
                        );
                      }),
                    )}
                  </group>
                );
              })()}
              {n.broken ? (
                <group>
                  {Array.from({ length: 9 }, (_, i) => {
                    const bt = Math.min(1, Math.max(0, (sim.phase - (n.brokenAt ?? sim.phase)) / 0.7));
                    const a = (i / 9) * Math.PI * 2 + n.id;
                    return (
                      <mesh key={i}
                        position={[Math.cos(a) * bt * 0.55, Math.sin(a) * bt * 0.55 - bt * bt * 0.5, bt * 0.2]}
                        rotation={[bt * 6 + i, bt * 5, a]}>
                        <tetrahedronGeometry args={[0.09, 0]} />
                        <meshBasicMaterial color="#67e8f9" transparent opacity={Math.max(0, 1 - bt)} depthWrite={false} depthTest={false} />
                      </mesh>
                    );
                  })}
                </group>
              ) : (
                <ShieldWeakNode position={[0, 0, 0]} isFakeDecoy={n.fake} nodeBroken={false} phase={sim.phase} />
              )}
              {/* Kilau kecil berputar pelan mengelilingi titik lemah aktif */}
              {!n.broken &&
                [0, 1].map((k) => {
                  const oa = sim.phase * 1.6 + n.id * 1.3 + k * Math.PI;
                  return (
                    <mesh key={`orbit-${k}`} position={[Math.cos(oa) * 0.42, Math.sin(oa) * 0.42, 0.12]}>
                      <sphereGeometry args={[0.045, 8, 6]} />
                      <meshBasicMaterial color="#fef9c3" transparent opacity={0.9} depthWrite={false} />
                    </mesh>
                  );
                })}
              {/* Jejak cahaya melintasi kubah saat titik lemah berpindah */}
              {!n.broken && sim.reformT < 1 && (
                <mesh
                  position={[
                    (-pos[0] / 3.0) * (1 - sim.reformT) * 0.5,
                    ((DOME_POS[1] - pos[1]) / 3.0) * (1 - sim.reformT) * 0.5,
                    -0.05,
                  ]}
                  rotation={[0, 0, Math.atan2(DOME_POS[1] - pos[1], -pos[0])]}
                >
                  <boxGeometry args={[Math.hypot(pos[0], DOME_POS[1] - pos[1]) / 3.0, 0.03, 0.01]} />
                  <meshBasicMaterial
                    color="#a5f3fc"
                    transparent
                    opacity={0.65 * (1 - sim.reformT)}
                    depthWrite={false}
                  />
                </mesh>
              )}
              {/* Kilau singkat penanda simpul baru/berpindah tempat */}
              {!n.broken && sim.reformT < 1 && (
                <mesh>
                  <sphereGeometry args={[0.34, 12, 10]} />
                  <meshBasicMaterial
                    color="#fef9c3"
                    transparent
                    opacity={0.55 * (1 - sim.reformT)}
                    depthWrite={false}
                  />
                </mesh>
              )}
              {/* Mekar cahaya berlapis saat titik lemah baru muncul
                  (awal permainan / pulih dari titik umpan). */}
              {!n.broken && sim.phase - (n.bornAt ?? 0) < 0.9 && (() => {
                const bloomK = Math.min(1, Math.max(0, (sim.phase - (n.bornAt ?? 0)) / 0.9));
                return (
                  <group position={[0, 0, -0.04]}>
                    {[0, 1].map((layer) =>
                      [0, 1, 2, 3, 4, 5].map((petal) => {
                        const pa = (petal / 6) * Math.PI * 2 + layer * 0.52 + bloomK * 0.7 + n.id;
                        const pr = (0.05 + layer * 0.045) * (0.35 + bloomK * 1.6);
                        return (
                          <mesh
                            key={`node-bloom-${layer}-${petal}`}
                            position={[Math.cos(pa) * pr, Math.sin(pa) * pr, -layer * 0.012]}
                            rotation={[0, 0, pa]}
                            scale={[0.07 + bloomK * 0.09, 0.032 + bloomK * 0.03, 1]}
                          >
                            <circleGeometry args={[1, 14]} />
                            <meshBasicMaterial
                              color={layer ? '#a5f3fc' : '#fef9c3'}
                              transparent
                              opacity={(layer ? 0.5 : 0.75) * Math.sin(bloomK * Math.PI)}
                              depthWrite={false}
                            />
                          </mesh>
                        );
                      }),
                    )}
                  </group>
                );
              })()}
              {isLast && (
                <>
                  <mesh>
                    <torusGeometry args={[0.3, 0.035, 10, 36]} />
                    <meshBasicMaterial color="#facc15" transparent opacity={0.95} depthWrite={false} />
                  </mesh>
                  <pointLight color="#facc15" intensity={2.2} distance={3} />
                </>
              )}
            </group>
          );
        })}
      {/* Telegraf warna 0,5 detik sebelum mata tertutup / pola berubah */}
      {!sim.shieldUp && sim.exposedT <= REF.cyclops.telegraphSeconds && (
        <mesh position={[DOME_POS[0], DOME_POS[1] - 1.12 * wonSitEase, NODE_PLANE_Z]}>
          <torusGeometry args={[1.15 + Math.sin(sim.phase * 18) * 0.12, 0.11, 10, 36]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.95} depthWrite={false} />
        </mesh>
      )}
      {sim.laserCharge > 0 && (
        <group position={[sim.laserX, sim.laserY, NODE_PLANE_Z]}>
          <mesh>
            <torusGeometry args={[0.65, 0.06, 8, 28]} />
            <meshBasicMaterial color="#ef4444" transparent opacity={0.9} />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.14, 10, 8]} />
            <meshBasicMaterial color="#fca5a5" />
          </mesh>
        </group>
      )}
      {/* Tanpa Cyclops kecil: hanya boss raksasa di tengah arena. */}
      {/* Panah terbang */}
      {sim.arrows.map((a) => {
        const t = Math.min(1, a.t);
        const pos: [number, number, number] = [
          a.from[0] + (a.to[0] - a.from[0]) * t,
          a.from[1] + (a.to[1] - a.from[1]) * t - (a.charged ? 0 : Math.sin(t * Math.PI) * -0.06),
          a.from[2] + (a.to[2] - a.from[2]) * t,
        ];
        const rotY = Math.atan2(-(a.to[0] - a.from[0]), -(a.to[2] - a.from[2]));
        return (
          <group key={a.id}>
            {/* Jejak tipis panah melayang, cepat memudar */}
            {[0.05, 0.1, 0.16, 0.23].map((back, ti) => {
              const tt = t - back;
              if (tt < 0) return null;
              return (
                <mesh
                  key={`arrow-trail-${ti}`}
                  position={[
                    a.from[0] + (a.to[0] - a.from[0]) * tt,
                    a.from[1] + (a.to[1] - a.from[1]) * tt,
                    a.from[2] + (a.to[2] - a.from[2]) * tt,
                  ]}
                  scale={0.055 - ti * 0.011}
                >
                  <sphereGeometry args={[1, 8, 6]} />
                  <meshBasicMaterial color="#fef9c3" transparent opacity={0.55 - ti * 0.13} depthWrite={false} />
                </mesh>
              );
            })}
            <ArrowProjectile position={pos} rotationY={rotY} triple={a.triple} charged={a.charged} phase={sim.phase} />
          </group>
        );
      })}
      {/* Benang emas tipis sesaat menghubungkan titik lemah yang kena
          panah ke busur Raka, lalu memudar. */}
      {sim.goldThreads.map((th, ti) => {
        const age01 = Math.min(1, Math.max(0, (sim.phase - th.born) / 0.75));
        return (
          <group key={`gold-thread-${ti}`}>
            {Array.from({ length: 15 }, (_, pi) => {
              const k = pi / 14;
              return (
                <mesh
                  key={pi}
                  position={[
                    th.x + (-0.3 - th.x) * k,
                    th.y + (1.05 - th.y) * k - Math.sin(k * Math.PI) * 0.32,
                    th.z + (3.5 - th.z) * k,
                  ]}
                  scale={0.026 * (1 - k * 0.35)}
                >
                  <sphereGeometry args={[1, 8, 6]} />
                  <meshBasicMaterial color="#facc15" transparent opacity={0.9 * (1 - age01)} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Titik bidik + cincin indikator kekuatan tarikan */}
      <group position={[sim.aimX, sim.aimY, NODE_PLANE_Z]}>
        <mesh rotation={[0, 0, Math.PI / 4]}>
          <ringGeometry args={[0.2, 0.26, 4]} />
          <meshBasicMaterial color="#dc2626" transparent opacity={0.95} side={2} depthWrite={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.045, 8, 8]} />
          <meshBasicMaterial color="#dc2626" depthWrite={false} />
        </mesh>
        {sim.shotCd > 0 && (
          <mesh>
            <ringGeometry args={[0.32, 0.38, 28]} />
            <meshBasicMaterial color="#facc15" transparent opacity={0.8} side={2} depthWrite={false} />
          </mesh>
        )}
      </group>
      {/* Orang pertama: busur + tangan di tepi bawah kiri */}
      <FirstPersonView
        eye={[sim.aimX * 0.05, 2.1 + (sim.aimY - 5.77) * 0.04, EYE_Z]}
        target={[sim.aimX * 0.12, 5.35 + (sim.aimY - 5.77) * 0.12, DOME_POS[2]]}
        shake={sim.hurtT > 0 ? 1 : sim.domeShakeT > 0 ? 0.3 : 0}
        phase={sim.phase}
        viewSide="left"
      >
        {/* Bahu Raka sedikit terangkat saat panah dilepas lalu rileks
            kembali (mengikuti sisa getaran tali busur). */}
        <group position={[0, 0.14 + Math.sin(breathPhase * 1.7) * 0.006 + (sim.shotCd > 0 ? Math.sin(Math.min(1, sim.shotCd / 0.35) * Math.PI) * 0.02 : 0) + (sim.bowstringT > 0 ? Math.sin((1 - sim.bowstringT / 0.5) * Math.PI) * 0.038 : 0), 0]} rotation={[0.08 + (sim.shotCd > 0 ? Math.sin(Math.min(1, sim.shotCd / 0.35) * Math.PI) * 0.14 : 0), 0.18, 0.06]} scale={0.34}>
          <GardenBow drawTension={sim.tripleReady ? 1 : 0.18} />
          {/* Tali busur bergetar sebentar sesudah panah dilepas */}
          {sim.bowstringT > 0 &&
            [1, -1].map((side) => {
              const decay = sim.bowstringT / 0.5;
              const sway = Math.sin(sim.phase * 95) * 0.075 * decay;
              return (
                <group key={`bowstring-${side}`}>
                  {/* Bayangan gerak tipis tali busur, cepat memudar */}
                  {[1, 2].map((ghost) => (
                    <mesh
                      key={`bowstring-shadow-${ghost}`}
                      position={[sway / 2 - ghost * 0.035 * decay, side * 0.37, 0.085]}
                      rotation={[side * 0.29, 0, Math.atan2(sway, 0.74) * (side > 0 ? 1 : -1)]}
                    >
                      <cylinderGeometry args={[0.006, 0.006, 0.78, 5]} />
                      <meshBasicMaterial color="#bae6fd" transparent opacity={0.38 * decay / ghost} depthWrite={false} />
                    </mesh>
                  ))}
                  <mesh
                    position={[sway / 2, side * 0.37, 0.09]}
                    rotation={[side * 0.29, 0, Math.atan2(sway, 0.74) * (side > 0 ? 1 : -1)]}
                  >
                    <cylinderGeometry args={[0.008, 0.008, 0.78, 5]} />
                    <meshBasicMaterial color="#fefce8" transparent opacity={0.95 * decay} depthWrite={false} />
                  </mesh>
                </group>
              );
            })}
        </group>
        <FpHand
          side="left"
          position={[0, 0.14 + (sim.bowstringT > 0 ? Math.sin((1 - sim.bowstringT / 0.5) * Math.PI) * 0.03 : 0), 0.02]}
          scale={0.8}
        />
        {/* Lengan kanan mengibas sekali sesudah kena ludah anak buah. */}
        <FpHand
          side="right"
          position={[
            0.2 + (sim.rakaArmShakeT > 0 ? Math.sin(sim.phase * 38) * 0.028 * (sim.rakaArmShakeT / 0.75) : 0),
            -0.04 + (sim.bowstringT > 0 ? Math.sin((1 - sim.bowstringT / 0.5) * Math.PI) * 0.03 : 0),
            0.06,
          ]}
          rotation={[0, 0, sim.rakaArmShakeT > 0 ? Math.sin(sim.phase * 34) * 0.35 * (sim.rakaArmShakeT / 0.75) : 0]}
          scale={0.78}
        />
        {/* Tabung panah di punggung Raka (mengintip dari bahu kanan):
            anak panahnya berkurang satu demi satu saat menembak dan
            terisi lagi di antara gelombang. Visual saja. */}
        <group position={[0.24, 0.0, 0.1]} rotation={[0.18, 0, -0.38]}>
          <mesh>
            <cylinderGeometry args={[0.046, 0.04, 0.24, 12]} />
            <meshStandardMaterial color="#92400e" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.046, 0.011, 8, 18]} />
            <meshStandardMaterial color="#5b3a22" roughness={0.9} />
          </mesh>
          {Array.from({ length: sim.quiverArrows }, (_, ai) => {
            const ax = ((ai % 3) - 1) * 0.024;
            const az = (Math.floor(ai / 3) - 1) * 0.022;
            return (
              <group key={`quiver-arrow-${ai}`} position={[ax, 0.16, az]} rotation={[az * 2.2, 0, ax * -2.4]}>
                <mesh>
                  <cylinderGeometry args={[0.005, 0.005, 0.17, 6]} />
                  <meshStandardMaterial color="#d6a35c" roughness={0.8} />
                </mesh>
                <mesh position={[0, 0.1, 0]} rotation={[0, 0, 0.45]} scale={[0.02, 0.045, 0.006]}>
                  <coneGeometry args={[1, 1, 6]} />
                  <meshBasicMaterial color="#fda4af" depthWrite={false} />
                </mesh>
              </group>
            );
          })}
        </group>
        {/* Percikan lendir hijau kecil di pakaian/lengan Raka sesudah
            kena ludah, memudar pelan. */}
        {sim.spitOnRakaT > 0 &&
          ([
            [0.27, -0.13, 0.13, 0.045],
            [0.33, -0.2, 0.11, 0.034],
            [0.22, -0.21, 0.12, 0.028],
            [0.3, -0.27, 0.1, 0.024],
          ] as Array<[number, number, number, number]>).map(([sx, sy, sz, sr], si) => (
            <mesh key={`spit-on-raka-${si}`} position={[sx, sy, sz]} scale={[sr, sr * 0.72, sr * 0.4]}>
              <sphereGeometry args={[1, 10, 8]} />
              <meshBasicMaterial
                color="#65a30d"
                transparent
                opacity={0.9 * Math.min(1, sim.spitOnRakaT / 1.6)}
                depthWrite={false}
              />
            </mesh>
          ))}
        {/* Saat membidik Raka memejamkan satu mata sebentar: bayangan
            kelopak turun sesaat dari sisi atas pandangannya. */}
        {sim.aimSquintT > 0 && (
          <mesh
            position={[0.34, 0.46 - Math.sin((1 - sim.aimSquintT / 0.55) * Math.PI) * 0.09, -0.05]}
            rotation={[0, 0, -0.16]}
            scale={[0.42, 0.13, 1]}
          >
            <circleGeometry args={[1, 24]} />
            <meshBasicMaterial
              color="#3b2314"
              transparent
              opacity={0.4 * Math.sin((1 - sim.aimSquintT / 0.55) * Math.PI)}
              depthWrite={false}
            />
          </mesh>
        )}
        {/* Dada/bahu Raka bernapas pelan; saat membidik lama ia
            menahan napas sebentar sehingga dada berhenti bergerak. */}
        <mesh position={[0.05, -0.36 + Math.sin(breathPhase * 1.7) * 0.012, 0.1]} scale={[0.3, 0.13 + Math.sin(breathPhase * 1.7) * 0.014, 0.1]}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshStandardMaterial color="#C8643C" roughness={0.8} />
        </mesh>
        {/* Kupu-kupu kecil sesekali hinggap di ujung busur lalu pergi */}
        {sim.phase % 24 > 10 && sim.phase % 24 < 16.5 && (() => {
          const bc = sim.phase % 24 - 10;
          const inK = Math.min(1, bc / 1.8);
          const outK = Math.min(1, Math.max(0, (bc - 4.4) / 1.8));
          const perched = bc >= 1.8 && bc < 4.4;
          const easeIn = inK * inK * (3 - 2 * inK);
          const easeOut = outK * outK * (3 - 2 * outK);
          const tip: [number, number, number] = [0.03, 0.43, 0.03];
          const bx = perched ? tip[0] : outK > 0 ? tip[0] + (-0.34 - tip[0]) * easeOut : 0.36 + (tip[0] - 0.36) * easeIn;
          const by = perched ? tip[1] + Math.sin(sim.phase * 2.4) * 0.003 : outK > 0 ? tip[1] + (0.62 - tip[1]) * easeOut + Math.sin(outK * Math.PI) * 0.05 : 0.6 + (tip[1] - 0.6) * easeIn + Math.sin(inK * Math.PI) * 0.04;
          const flap = perched ? 0.5 + Math.sin(sim.phase * 2.6) * 0.25 : Math.sin(sim.phase * 15) * 0.95;
          const fade = Math.min(1, bc / 0.5) * (outK > 0.7 ? Math.max(0, 1 - (outK - 0.7) / 0.3) : 1);
          return (
            <group position={[bx, by, tip[2]]} rotation={[0, perched ? -0.4 : outK > 0 ? -1 : 0.8, 0]}>
              {[-1, 1].map((side) => (
                <mesh key={side} position={[side * 0.028, 0.008, 0]} rotation={[0, side * flap, side * 0.3]} scale={[1, 0.74, 0.16]}>
                  <sphereGeometry args={[0.036, 10, 8]} />
                  <meshBasicMaterial color="#f9a8d4" transparent opacity={0.95 * fade} depthWrite={false} />
                </mesh>
              ))}
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.007, 0.007, 0.07, 6]} />
                <meshBasicMaterial color="#292524" transparent opacity={fade} />
              </mesh>
            </group>
          );
        })()}
      </FirstPersonView>
      {/* Bola Hadiah Cyclops: kristal mata kecil bercahaya melayang
          pelan sambil berputar — jelas beda dari titik lemah & anak buah. */}
      {sim.reward && (() => {
        const rc = REWARD_COLORS[sim.reward.kind];
        const bob = Math.sin(sim.phase * 2.1) * 0.14;
        // Makin dekat bidikan pemain, kristal berdenyut makin cepat
        // dan berkilau makin terang.
        const aimDist = Math.hypot(sim.reward.x - sim.aimX, sim.reward.y - sim.aimY);
        const near01 = Math.min(1, Math.max(0, 1 - aimDist / 4.2));
        const pulseHz = 3.4 + near01 * 7.5;
        const pulse = 0.5 + 0.5 * Math.sin(sim.phase * pulseHz);
        // Kristal berkedip sesekali seperti mata yang mengedip;
        // putarannya (sim.reward.spin) makin cepat saat mendekati Raka.
        const blinkCycle = sim.phase % 3.6;
        // Hampir kedaluwarsa: berkedip makin cepat dan mengecil sedikit.
        const expiryLeft = REWARD_VISIBLE_SECONDS - sim.reward.t;
        const expiry01 = expiryLeft < 2.6 ? Math.min(1, Math.max(0, 1 - expiryLeft / 2.6)) : 0;
        const blink01 = expiry01 > 0
          ? Math.pow(Math.max(0, Math.sin(sim.phase * (7 + expiry01 * 13))), 2)
          : blinkCycle < 0.28 ? Math.sin((blinkCycle / 0.28) * Math.PI) : 0;
        return (
          <group position={[sim.reward.x, sim.reward.y + bob, sim.reward.z]}>
            {/* Jejak kilau kecil berbentuk mata yang memudar saat
                kristal melayang (mengikuti ayunan bobbing-nya). */}
            {[1, 2, 3].map((k) => (
              <group
                key={`reward-eye-trail-${k}`}
                position={[Math.sin(sim.phase * 2.1 - k * 0.85) * 0.13, -0.4 * k, -0.06]}
              >
                <EyeGlint opacity={0.6 / k} scale={0.95 - k * 0.18} color="#fef9c3" />
              </group>
            ))}
            <group rotation={[Math.sin(sim.phase * 0.8) * 0.18, sim.reward.spin, 0]} scale={1.25 * (1 + near01 * pulse * 0.13) * (1 - expiry01 * 0.2)}>
              <mesh scale={[0.72, 1.15, 0.72]}>
                <octahedronGeometry args={[0.42, 0]} />
                <meshStandardMaterial color={rc} emissive={rc} emissiveIntensity={0.85 + near01 * (0.7 + pulse * 0.9)} roughness={0.18} transparent opacity={0.94 - expiry01 * blink01 * 0.55} />
              </mesh>
              <group position={[0, 0.02, 0]} scale={[1, Math.max(0.08, 1 - blink01 * 0.92), 1]}>
                <mesh position={[0, 0, 0.3]}>
                  <circleGeometry args={[0.19, 22]} />
                  <meshBasicMaterial color="#fef9c3" depthWrite={false} />
                </mesh>
                <mesh position={[0, 0, 0.32]}>
                  <circleGeometry args={[0.095, 18]} />
                  <meshBasicMaterial color="#1e293b" depthWrite={false} />
                </mesh>
                <mesh position={[0.07, 0.08, 0.34]} scale={0.04}>
                  <sphereGeometry args={[1, 8, 6]} />
                  <meshBasicMaterial color="#ffffff" depthWrite={false} />
                </mesh>
              </group>
            </group>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.62, 0]}>
              <ringGeometry args={[0.3, 0.44, 28]} />
              <meshBasicMaterial color="#fde047" transparent opacity={0.85} side={2} depthWrite={false} />
            </mesh>
            {/* Kristal baru muncul: kilau kecil berbentuk mata berkedip
                sebentar di atasnya sebagai penanda. */}
            {sim.reward.t < 1.25 && (
              <group position={[0, 0.82, 0.18]}>
                <EyeGlint
                  opacity={Math.sin((sim.reward.t / 1.25) * Math.PI) * 0.95}
                  scale={1.15}
                  color="#fef9c3"
                />
              </group>
            )}
            <mesh scale={0.62 + pulse * (0.07 + near01 * 0.16)}>
              <sphereGeometry args={[1, 16, 12]} />
              <meshBasicMaterial color={rc} transparent opacity={0.14 + near01 * pulse * 0.22} depthWrite={false} />
            </mesh>
            <pointLight color={rc} intensity={1.5 + near01 * (1 + pulse * 2.2)} distance={3 + near01 * 1.5} />
          </group>
        );
      })()}
      {/* Kilau kecil menyebar saat kristal hadiah diambil */}
      {sim.rewardFx && (() => {
        const fk = Math.min(1, sim.rewardFx.age / 0.9);
        return (
          <group position={[sim.rewardFx.x, sim.rewardFx.y, sim.rewardFx.z]}>
            {/* Cahaya menyebar melingkar sebentar saat kristal diambil */}
            <mesh scale={0.35 + fk * 1.9}>
              <circleGeometry args={[1, 30]} />
              <meshBasicMaterial color={sim.rewardFx.color} transparent opacity={0.34 * (1 - fk)} depthWrite={false} />
            </mesh>
            <mesh>
              <torusGeometry args={[0.25 + fk * 1.05, 0.035, 8, 36]} />
              <meshBasicMaterial color={sim.rewardFx.color} transparent opacity={0.9 * (1 - fk)} depthWrite={false} />
            </mesh>
            <mesh>
              <torusGeometry args={[0.12 + fk * 1.65, 0.025, 8, 40]} />
              <meshBasicMaterial color="#fef9c3" transparent opacity={0.75 * (1 - fk)} depthWrite={false} />
            </mesh>
            <pointLight color={sim.rewardFx.color} intensity={7 * (1 - fk)} distance={5} />
            {Array.from({ length: 10 }, (_, i) => {
              const a = (i / 10) * Math.PI * 2;
              return (
                <mesh key={i} position={[Math.cos(a) * fk * 1.15, Math.sin(a) * fk * 1.15, 0.1]} scale={0.06 * (1 - fk * 0.5)}>
                  <sphereGeometry args={[1, 8, 6]} />
                  <meshBasicMaterial color="#fef9c3" transparent opacity={0.95 * (1 - fk)} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })()}
      {/* Gelombang kejut cincin kecil tiap hentakan kaki */}
      {sim.shieldUp &&
        [-1.15, 1.15].map((fx, i) => {
          const cyc = (sim.phase * 0.8 + i * 0.5) % 1;
          return (
            <mesh
              key={`stomp-${i}`}
              position={[fx, 0.05, BAT_POS[2] + 1.1]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <ringGeometry args={[0.3 + cyc * 0.85, 0.38 + cyc * 0.85, 28]} />
              <meshBasicMaterial color="#d6d3d1" transparent opacity={0.4 * (1 - cyc)} side={2} depthWrite={false} />
            </mesh>
          );
        })}
      {/* Retakan tanah halus makin banyak seiring pertarungan */}
      {Array.from({ length: Math.min(10, 2 + sim.wave * 2) }, (_, i) => {
        const a = i * 2.399;
        const rr = 1.6 + (i % 4) * 0.75;
        return (
          <mesh
            key={`gcrack-${i}`}
            position={[Math.cos(a) * rr, 0.035, BAT_POS[2] + 1.6 + Math.sin(a) * rr * 0.55]}
            rotation={[-Math.PI / 2, 0, a]}
          >
            <planeGeometry args={[0.85 + (i % 3) * 0.3, 0.045]} />
            <meshBasicMaterial color="#292524" transparent opacity={0.55} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Batu besar berlumut di tepi arena + rumput bergoyang */}
      {[-4.3, 4.3].map((x, side) => (
        <group key={`rock-${side}`} position={[x, 0.7, BAT_POS[2] + 2.2]}>
          <mesh scale={[1.25, 1.05, 0.95]}>
            <dodecahedronGeometry args={[1.05, 0]} />
            <meshStandardMaterial color="#78716c" roughness={1} />
          </mesh>
          <mesh position={[side === 0 ? 0.35 : -0.35, 0.82, 0.25]} scale={[0.85, 0.32, 0.7]}>
            <sphereGeometry args={[0.7, 12, 8]} />
            <meshStandardMaterial color="#4d7c0f" roughness={1} />
          </mesh>
        </group>
      ))}
      {[-3.4, -2.2, 2.2, 3.4].map((x, i) => (
        <group
          key={`grass-${i}`}
          position={[x, 0, BAT_POS[2] + 3.4 + (i % 2) * 1.6]}
          // Angin membuat rumput bergoyang berombak dari satu sisi
          // arena ke sisi lain (fase mengikuti posisi x).
          rotation={[bowGust01 * 0.3, 0, Math.sin(sim.phase * 2.3 - x * 1.15) * 0.11 + Math.sin(sim.phase * 0.7 - x * 0.5) * 0.04 + bowGust01 * 0.22]}
        >
          {[-0.12, 0, 0.12].map((ox, k) => (
            <mesh key={k} position={[ox, 0.3, 0]} rotation={[0, 0, ox * 1.6]}>
              <coneGeometry args={[0.055, 0.62, 5]} />
              <meshStandardMaterial color="#65a30d" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Rumput di depan Raka: tergerak hembusan angin kecil dari
          busur sesaat panah dilepas, plus garis angin tipisnya. */}
      {[-1.9, -1.15, 1.25, 2.0].map((x, i) => (
        <group
          key={`front-grass-${i}`}
          position={[x, 0, -1.6 + (i % 2) * 0.9]}
          rotation={[bowGust01 * (0.42 - Math.abs(x) * 0.07), 0, Math.sin(sim.phase * 2.1 + i * 1.8) * 0.08 + bowGust01 * 0.18]}
        >
          {[-0.14, 0, 0.14].map((ox, k) => (
            <mesh key={k} position={[ox, 0.34, 0]} rotation={[0, 0, ox * 1.7]}>
              <coneGeometry args={[0.06, 0.72, 5]} />
              <meshStandardMaterial color="#65a30d" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
      {bowGust01 > 0.03 &&
        [0, 1, 2, 3].map((wi) => {
          const gustK = 1 - sim.bowGustT / 0.75;
          return (
            <mesh
              key={`bow-gust-${wi}`}
              position={[-0.55 + wi * 0.36, 1.15 - wi * 0.16, 2.6 - gustK * 3.4 - wi * 0.35]}
              rotation={[Math.PI / 2.25, 0, 0.12]}
            >
              <planeGeometry args={[0.035, 0.85]} />
              <meshBasicMaterial color="#e0f2fe" transparent opacity={0.55 * bowGust01} depthWrite={false} side={2} />
            </mesh>
          );
        })}
      {/* Napas berat boss sesekali: hembusan menggerakkan rumput di
          depannya sebentar (rumput rendah, tidak menutupi titik lemah). */}
      {heavyBreath01 > 0.02 && (
        <group>
          {[-0.34, 0.34].map((nx, ni) =>
            [0, 1, 2].map((pi) => {
              const pk = Math.min(1, Math.max(0, heavyBreath01 * 1.25 - pi * 0.2));
              return (
                <mesh key={`heavy-breath-${ni}-${pi}`} position={[nx + Math.sign(nx) * pk * 0.5, 4.9 - pk * 1.5, NODE_PLANE_Z + 0.2 + pk * 1.5]} scale={0.14 + pk * 0.42}>
                  <sphereGeometry args={[1, 10, 8]} />
                  <meshBasicMaterial color="#f8fafc" transparent opacity={0.5 * heavyBreath01 * (1 - pk * 0.6)} depthWrite={false} />
                </mesh>
              );
            }),
          )}
          {[-1.7, -0.85, 0, 0.85, 1.7].map((gx, gi) => (
            <group key={`breath-grass-${gi}`} position={[gx, 0, BAT_POS[2] + 3.3]} rotation={[heavyBreath01 * (0.55 - Math.abs(gx) * 0.12), 0, Math.sin(sim.phase * 3 + gi) * 0.08 * heavyBreath01]}>
              {[-0.13, 0, 0.13].map((ox, k) => (
                <mesh key={k} position={[ox, 0.34, 0]} rotation={[0, 0, ox * 1.7]}>
                  <coneGeometry args={[0.06, 0.72, 5]} />
                  <meshStandardMaterial color="#65a30d" roughness={0.9} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      )}
      {/* Awan kecil lewat menutupi matahari: arena meredup sesaat
          lalu terang kembali (lapisan redup di belakang boss/kubah,
          titik lemah tetap terlihat utuh). */}
      {cloudDim01 > 0.02 && (
        <mesh position={[0, 4.4, BAT_POS[2] - 0.9]}>
          <planeGeometry args={[11, 9.5]} />
          <meshBasicMaterial color="#1e3a5f" transparent opacity={0.24 * cloudDim01} depthWrite={false} />
        </mesh>
      )}
      {cloudX < 90 && (
        <group position={[cloudX, 8.62, BAT_POS[2] - 0.5]}>
          <mesh position={[2.9 - cloudX, 0.12, -0.15]} scale={0.42}>
            <circleGeometry args={[1, 24]} />
            <meshBasicMaterial color="#fde68a" transparent opacity={0.95} depthWrite={false} />
          </mesh>
          {[-0.62, 0, 0.62].map((ox, oi) => (
            <mesh key={`sun-cloud-${oi}`} position={[ox, oi === 1 ? 0.18 : 0, 0]} scale={[0.78, 0.4, 1]}>
              <circleGeometry args={[1, 22]} />
              <meshBasicMaterial color="#f8fafc" transparent opacity={0.92} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
      {/* Bayangan boss di tanah: membesar-mengecil mengikuti langkahnya,
          bergoyang sangat pelan mengikuti napas saat ia berhenti */}
      <mesh
        position={[
          Math.sin(sim.phase * 0.8) * 0.22 + Math.sin(sim.phase * 0.45) * 0.1,
          0.025,
          BAT_POS[2] + 1.35,
        ]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[
          3.1 * (1 + Math.sin(sim.phase * 1.6) * 0.07 + Math.sin(sim.phase * 0.9) * 0.03),
          1.25 * (1 + Math.cos(sim.phase * 1.6) * 0.06),
          1,
        ]}
      >
        <circleGeometry args={[1, 32]} />
        <meshBasicMaterial color="#0f172a" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      {/* Bercak cahaya hangat matahari menembus celah awan, bergerak
          sangat pelan di tanah */}
      <mesh
        position={[Math.sin(sim.phase * 0.05 + 1.2) * 2.6, 0.032, BAT_POS[2] + 4.4]}
        rotation={[-Math.PI / 2, 0, 0.4]}
        scale={[1.9, 1.05, 1]}
      >
        <circleGeometry args={[1.35, 28]} />
        <meshBasicMaterial color="#fde68a" transparent opacity={0.17 + Math.sin(sim.phase * 0.3) * 0.04} depthWrite={false} />
      </mesh>
      {/* Bunga liar kecil di tepi arena bergoyang pelan */}
      {[-4.05, -3.55, 3.55, 4.05].map((fx, fi) =>
        [-0.28, 0.05, 0.34].map((ox, k) => (
          <group
            key={`flower-${fi}-${k}`}
            position={[fx + ox, 0, BAT_POS[2] + 3.1 + ((fi + k) % 3) * 0.85]}
            rotation={[0, 0, Math.sin(sim.phase * 1.5 + fi * 1.7 + k * 2.1) * 0.13]}
          >
            <mesh position={[0, 0.22, 0]}>
              <cylinderGeometry args={[0.022, 0.03, 0.44, 6]} />
              <meshStandardMaterial color="#4d7c0f" roughness={0.9} />
            </mesh>
            {[0, 1, 2, 3, 4].map((petal) => (
              <mesh
                key={petal}
                position={[Math.cos((petal / 5) * Math.PI * 2) * 0.09, 0.47, Math.sin((petal / 5) * Math.PI * 2) * 0.09]}
                scale={[1, 0.45, 1]}
              >
                <sphereGeometry args={[0.07, 8, 6]} />
                <meshStandardMaterial color={fi % 2 ? '#f9a8d4' : '#fde047'} roughness={0.8} />
              </mesh>
            ))}
            <mesh position={[0, 0.5, 0]}>
              <sphereGeometry args={[0.05, 8, 6]} />
              <meshStandardMaterial color="#f97316" roughness={0.8} />
            </mesh>
          </group>
        )),
      )}
      {/* Kupu-kupu kecil beterbangan jauh di latar belakang */}
      {[0, 1].map((bi) => {
        const bx = (bi === 0 ? -1 : 1) * (3.4 + Math.sin(sim.phase * 0.32 + bi * 2.6) * 0.85);
        const by = 6.4 + Math.sin(sim.phase * 0.9 + bi * 1.9) * 0.55;
        const flap = Math.sin(sim.phase * 13 + bi * 2.2) * 0.95;
        return (
          <group key={`butterfly-${bi}`} position={[bx, by, BAT_POS[2] - 0.6]}>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[side * 0.13, 0, 0]} rotation={[0, side * flap, side * 0.25]} scale={[1, 0.72, 0.16]}>
                <sphereGeometry args={[0.16, 10, 8]} />
                <meshBasicMaterial color={bi === 0 ? '#f9a8d4' : '#93c5fd'} transparent opacity={0.92} depthWrite={false} />
              </mesh>
            ))}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.03, 0.03, 0.3, 6]} />
              <meshBasicMaterial color="#292524" />
            </mesh>
          </group>
        );
      })}
      {/* Noda lendir ludah yang meleset: berkilau lalu menguap perlahan */}
      {sim.spitSplats.map((splat, i) => {
        const evap01 = Math.min(1, splat.age / 4.5);
        const splash01 = Math.min(1, splat.age / 0.45);
        return (
          <group key={`splat-${i}`} position={[splat.x, 0.04, splat.z]}>
            <mesh rotation={[-Math.PI / 2, 0, i * 1.3]} scale={[1 - evap01 * 0.55, 0.72 - evap01 * 0.3, 1]}>
              <circleGeometry args={[0.42, 20]} />
              <meshBasicMaterial color="#65a30d" transparent opacity={0.62 * (1 - evap01)} depthWrite={false} />
            </mesh>
            <mesh position={[-0.12, 0.015, 0.08]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 0.6, 1]}>
              <circleGeometry args={[0.13, 14]} />
              <meshBasicMaterial color="#ecfccb" transparent opacity={0.75 * (1 - evap01)} depthWrite={false} />
            </mesh>
            {/* Jejak kilau kecil memantulkan cahaya kubah (biru-ungu)
                sebentar sebelum noda menguap. */}
            {[0, 1, 2].map((gk) => {
              const glintSparkle = Math.pow(Math.max(0, Math.sin(sim.phase * 2.6 + i * 1.9 + gk * 2.2)), 6);
              return (
                <mesh
                  key={`splat-glint-${gk}`}
                  position={[-0.18 + gk * 0.17, 0.02 + gk * 0.004, -0.12 - gk * 0.16]}
                  rotation={[-Math.PI / 2, 0, 0.5 + gk * 0.35]}
                  scale={[1, 0.32, 1]}
                >
                  <circleGeometry args={[0.16 - gk * 0.035, 16]} />
                  <meshBasicMaterial
                    color={gk % 2 ? '#c4b5fd' : '#67e8f9'}
                    transparent
                    opacity={(0.25 + glintSparkle * 0.65) * Math.max(0, 1 - splat.age / 2.6)}
                    depthWrite={false}
                  />
                </mesh>
              );
            })}
            {splash01 < 1 &&
              [0.5, 1.9, 3.4, 5.0].map((sa, k) => (
                <mesh
                  key={k}
                  position={[Math.cos(sa) * splash01 * 0.55, Math.sin(splash01 * Math.PI) * 0.28, Math.sin(sa) * splash01 * 0.4]}
                >
                  <sphereGeometry args={[0.055, 8, 6]} />
                  <meshBasicMaterial color="#a3e635" transparent opacity={0.9 * (1 - splash01)} depthWrite={false} />
                </mesh>
              ))}
          </group>
        );
      })}
      {/* Bayangan awan bergerak sangat pelan di atas tanah */}
      <mesh
        position={[Math.sin(sim.phase * 0.045) * 3.2, 0.03, BAT_POS[2] + 3.6]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[1.7, 1, 1]}
      >
        <circleGeometry args={[2.1, 28]} />
        <meshBasicMaterial color="#1c1917" transparent opacity={0.16} depthWrite={false} />
      </mesh>
      {/* Fase mata terbuka: sorot cahaya lembut dari mata ke tanah di
          depan boss; tanah berkilau pelan selama mata terbuka. Boss
          menahan napas (dada berhenti) selama fase ini. */}
      {!sim.shieldUp && (
        <group>
          <mesh position={[0, 2.95, NODE_PLANE_Z + 2.1]} rotation={[0.62, 0, 0]} scale={[1.25, 3.1, 1.25]}>
            <coneGeometry args={[1, 1, 24, 1, true]} />
            <meshBasicMaterial color="#fde68a" transparent opacity={0.1 + Math.sin(sim.phase * 2.6) * 0.03} depthWrite={false} side={2} />
          </mesh>
          <mesh position={[0, 0.045, BAT_POS[2] + 4.6]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.7, 1.05, 1]}>
            <circleGeometry args={[1.15, 28]} />
            <meshBasicMaterial color="#fde68a" transparent opacity={0.22 + Math.sin(sim.phase * 2.6) * 0.07} depthWrite={false} />
          </mesh>
          {Array.from({ length: 12 }, (_, i) => {
            const a = i * 2.399;
            const rr = 0.35 + (i % 4) * 0.34;
            return (
              <mesh key={`eye-ground-sparkle-${i}`} position={[Math.cos(a) * rr * 1.35, 0.09 + Math.sin(sim.phase * 3 + i * 1.7) * 0.03, BAT_POS[2] + 4.6 + Math.sin(a) * rr * 0.7]} scale={0.04 + Math.max(0, Math.sin(sim.phase * 4 + i * 2.3)) * 0.035}>
                <sphereGeometry args={[1, 8, 6]} />
                <meshBasicMaterial color="#fef9c3" transparent opacity={0.9} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      )}
      {/* Dada boss: bernapas pelan saat perisai naik, berhenti bergerak
          (menahan napas) saat mata terbuka. */}
      <mesh
        position={[0, 3.45 - 1.12 * wonSitEase, BAT_POS[2] + 1.95]}
        scale={sim.shieldUp ? [1.05 + Math.sin(sim.phase * 0.9) * 0.07, 0.85 + Math.sin(sim.phase * 0.9) * 0.05, 0.42] : [1.08, 0.87, 0.43]}
      >
        <sphereGeometry args={[1, 18, 14]} />
        <meshBasicMaterial color="#7e22ce" transparent opacity={0.32} depthWrite={false} />
      </mesh>
      {/* Gestur diam boss: menggaruk kepala, mengendus udara (hidung
          mengembang), mengetuk jari ke tanah berdebu sangat kecil. */}
      {scratch01 > 0 && (
        <group position={[1.95, 6.15, BAT_POS[2] + 1.55]} rotation={[0, 0, -0.7 + Math.sin(sim.phase * 9) * 0.22 * scratch01]} scale={scratch01}>
          <mesh position={[0, -0.75, 0]}>
            <capsuleGeometry args={[0.34, 1.15, 6, 10]} />
            <meshStandardMaterial color="#581c87" roughness={0.65} />
          </mesh>
          <mesh position={[-0.28, 0.18, 0.12]}>
            <sphereGeometry args={[0.36, 12, 10]} />
            <meshStandardMaterial color="#3b0764" roughness={0.7} />
          </mesh>
        </group>
      )}
      {sniff01 > 0 && (
        <group>
          {[-0.34, 0.34].map((nx, ni) => (
            <mesh key={`nostril-${ni}`} position={[nx, 4.95, NODE_PLANE_Z - 0.12]} scale={[0.17 + sniff01 * 0.1, 0.13 + sniff01 * 0.08, 0.12]}>
              <sphereGeometry args={[1, 12, 10]} />
              <meshStandardMaterial color="#3b0764" roughness={0.7} />
            </mesh>
          ))}
          {[-0.7, 0, 0.7].map((ox, oi) => (
            <mesh key={`sniff-air-${oi}`} position={[ox * (1.25 - sniff01 * 0.55), 4.72, NODE_PLANE_Z + 0.55 - sniff01 * 0.4]} rotation={[Math.PI / 2.4, 0, ox * 0.5]}>
              <boxGeometry args={[0.035, 0.55, 0.02]} />
              <meshBasicMaterial color="#e0f2fe" transparent opacity={0.55 * sniff01} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
      {tap01 > 0 && (() => {
        const tapPhase = Math.abs(Math.sin(sim.phase * 5.2));
        return (
          <group>
            <mesh position={[-2.55, 0.32 + tapPhase * 0.42 * tap01, BAT_POS[2] + 2.5]} rotation={[0.5, 0, 0.35]}>
              <capsuleGeometry args={[0.17, 0.62, 6, 10]} />
              <meshStandardMaterial color="#3b0764" roughness={0.7} />
            </mesh>
            {tapPhase < 0.22 &&
              [0.6, 2.2, 3.9, 5.4].map((da, di) => (
                <mesh key={`tap-dust-${di}`} position={[-2.55 + Math.cos(da) * 0.34, 0.14, BAT_POS[2] + 2.5 + Math.sin(da) * 0.26]} scale={0.13}>
                  <sphereGeometry args={[1, 9, 7]} />
                  <meshBasicMaterial color="#d6d3d1" transparent opacity={0.4 * tap01} depthWrite={false} />
                </mesh>
              ))}
          </group>
        );
      })()}
      {/* Panah meleset tipis dekat mata: boss menutupi mata sebentar
          dengan tangan lalu menurunkannya (tidak menutupi titik lemah,
          yang selalu berjarak dari mata). */}
      {sim.eyeCoverT > 0 && (() => {
        const coverK = Math.sin((1 - sim.eyeCoverT / 1.1) * Math.PI);
        return (
          <group position={[0, -1.12 * wonSitEase, 0]}>
            <mesh
              position={[1.55 - coverK * 0.75, DOME_POS[1] - 0.55 + coverK * 0.5, NODE_PLANE_Z + 0.3]}
              rotation={[0.3, 0, -0.85 + coverK * 0.35]}
            >
              <capsuleGeometry args={[0.3, 1.25, 6, 10]} />
              <meshStandardMaterial color="#581c87" roughness={0.65} transparent opacity={0.35 + coverK * 0.65} />
            </mesh>
            <mesh
              position={[DOME_POS[0] + (1 - coverK) * 0.9, DOME_POS[1] - (1 - coverK) * 0.35, NODE_PLANE_Z + 0.38]}
              scale={[0.82 * coverK + 0.01, 0.62 * coverK + 0.01, 0.3]}
            >
              <sphereGeometry args={[1, 18, 12]} />
              <meshStandardMaterial color="#3b0764" roughness={0.7} transparent opacity={0.35 + coverK * 0.65} />
            </mesh>
            {[-0.42, -0.14, 0.14, 0.42].map((fx, fi) => (
              <mesh
                key={`eye-cover-finger-${fi}`}
                position={[DOME_POS[0] + fx * coverK + (1 - coverK) * 0.9, DOME_POS[1] + 0.52 * coverK - (1 - coverK) * 0.35, NODE_PLANE_Z + 0.42]}
                rotation={[0, 0, fx * 0.5]}
                scale={coverK}
              >
                <capsuleGeometry args={[0.11, 0.34, 5, 8]} />
                <meshStandardMaterial color="#3b0764" roughness={0.7} transparent opacity={0.35 + coverK * 0.65} />
              </mesh>
            ))}
          </group>
        );
      })()}
      {/* Pemain lama tidak menembak: boss mengetuk-ngetuk kaki
          mengikuti irama pelan, debu kecil tiap hentakan. */}
      {footTapEnv > 0.02 && (
        <group>
          <mesh
            position={[1.18, 0.22 + footTapLift, BAT_POS[2] + 1.75]}
            rotation={[-0.25 - footTapLift * 1.6, 0, 0.08]}
            scale={[0.42, 0.24, 0.72]}
          >
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color="#3b0764" roughness={0.7} transparent opacity={0.35 + footTapEnv * 0.65} />
          </mesh>
          {Math.sin(sim.phase * 4.2) < -0.82 &&
            [0.5, 2.0, 3.6, 5.2].map((da, di) => (
              <mesh
                key={`foot-tap-dust-${di}`}
                position={[1.18 + Math.cos(da) * 0.42, 0.13, BAT_POS[2] + 1.85 + Math.sin(da) * 0.3]}
                scale={0.14}
              >
                <sphereGeometry args={[1, 9, 7]} />
                <meshBasicMaterial color="#d6d3d1" transparent opacity={0.42 * footTapEnv} depthWrite={false} />
              </mesh>
            ))}
        </group>
      )}
      {/* Panah menancap di kubah: bergoyang kecil, lalu jatuh memudar */}
      {sim.stuckArrows.map((sa, i) => {
        const fall01 = Math.max(0, Math.min(1, (sa.age - 0.85) / 0.8));
        return (
          <group
            key={`stuck-${i}`}
            position={[sa.x, sa.y - fall01 * fall01 * Math.max(0.4, sa.y - 0.25), sa.z + fall01 * 0.5]}
            rotation={[0.25 + fall01 * 1.15, 0, Math.sin(sim.phase * 17 + sa.seed) * 0.09 * (1 - fall01)]}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.035, 0.035, 1.05, 7]} />
              <meshStandardMaterial color="#92400e" roughness={0.8} transparent opacity={1 - fall01 * 0.85} />
            </mesh>
            <mesh position={[0, 0.06, 0.52]} rotation={[0, 0, 0.5]} scale={[0.16, 0.3, 0.03]}>
              <coneGeometry args={[1, 1, 6]} />
              <meshBasicMaterial color="#fda4af" transparent opacity={1 - fall01 * 0.85} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* Bekas titik lemah dipukul: garis tepi terang memudar perlahan +
          serpihan cahaya kecil beterbangan */}
      {sim.hitFx.map((fx, i) => {
        const fk = Math.min(1, Math.max(0, (sim.phase - fx.born) / 1.4));
        return (
          <group key={`hit-fx-${i}`} position={[fx.x, fx.y, fx.z]}>
            {/* Titik lemah dipukul: kilau kecil berbentuk mata berkedip
                sekali di titik tumbukan sebelum memudar. */}
            {fk < 0.42 && (
              <group position={[0, 0, 0.1]} scale={[1, Math.max(0.12, Math.abs(Math.sin((fk / 0.42) * Math.PI))), 1]}>
                <EyeGlint opacity={Math.sin((fk / 0.42) * Math.PI) * 0.98} scale={1.5} color="#a5f3fc" />
              </group>
            )}
            <mesh>
              <torusGeometry args={[0.42 + fk * 0.22, 0.045, 8, 32]} />
              <meshBasicMaterial color="#fef9c3" transparent opacity={0.95 * (1 - fk)} depthWrite={false} depthTest={false} />
            </mesh>
            {Array.from({ length: 8 }, (_, k) => {
              const a = (k / 8) * Math.PI * 2 + i;
              return (
                <mesh key={k} position={[Math.cos(a) * fk * 0.85, Math.sin(a) * fk * 0.85 - fk * fk * 0.35, 0.08]} rotation={[fk * 5 + k, fk * 4, a]} scale={0.07}>
                  <tetrahedronGeometry args={[1, 0]} />
                  <meshBasicMaterial color="#a5f3fc" transparent opacity={0.95 * (1 - fk)} depthWrite={false} depthTest={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Percikan kelopak cahaya jatuh pelan seperti daun lalu memudar */}
      {sim.petalFx.map((fx, i) => {
        const age = sim.phase - fx.born;
        return (
          <group key={`petal-fx-${i}`} position={[fx.x, fx.y, fx.z]}>
            {[0, 1, 2, 3, 4].map((pi) => {
              const pa = fx.seed + pi * 1.26;
              const fallK = Math.min(1, Math.max(0, (age - pi * 0.12) / 1.9));
              return (
                <mesh
                  key={pi}
                  position={[
                    Math.cos(pa) * (0.18 + fallK * 0.4) + Math.sin(age * 2.6 + pi * 1.9) * 0.14 * fallK,
                    Math.sin(pa) * 0.16 - fallK * fallK * 1.25,
                    0.04,
                  ]}
                  rotation={[age * 1.7 + pi, age * 1.2, pa + age * 0.9]}
                  scale={[0.13, 0.06, 0.02]}
                >
                  <sphereGeometry args={[1, 12, 9]} />
                  <meshBasicMaterial color={pi % 2 ? '#fbcfe8' : '#fef9c3'} transparent opacity={0.92 * Math.sin(Math.min(1, fallK * 1.15) * Math.PI)} depthWrite={false} depthTest={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Tetesan ludah jatuh + desis uap kecil di tanah */}
      {sim.spitDrops.map((drop, i) => (
        <mesh key={`spit-drop-${i}`} position={[drop.x, Math.max(0.08, drop.y), drop.z]} scale={[0.07, 0.11, 0.07]}>
          <sphereGeometry args={[1, 8, 6]} />
          <meshBasicMaterial color="#a3e635" transparent opacity={0.9} depthWrite={false} />
        </mesh>
      ))}
      {sim.hissPuffs.map((puff, i) => {
        const hk = Math.min(1, puff.age / 0.8);
        return (
          <mesh key={`hiss-${i}`} position={[puff.x, 0.12 + hk * 0.42, puff.z]} scale={0.14 + hk * 0.3}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshBasicMaterial color="#ecfccb" transparent opacity={0.55 * (1 - hk)} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Suasana arena: kerikil kecil tersebar + kayu tumbang berlumut di
          tepi arena + kunang-kunang latar saat cahaya meredup */}
      {Array.from({ length: 26 }, (_, i) => {
        const px = Math.sin(i * 12.9898) * 4.35;
        const pz = BAT_POS[2] + 2.4 + ((i * 37) % 11) * 0.72;
        return (
          <mesh key={`pebble-${i}`} position={[px, 0.07, pz]} rotation={[i * 0.7, i * 1.3, 0]} scale={[0.13 + (i % 3) * 0.05, 0.09, 0.11]}>
            <dodecahedronGeometry args={[1, 0]} />
            <meshStandardMaterial color={i % 3 ? '#78716c' : '#a8a29e'} roughness={1} />
          </mesh>
        );
      })}
      <group position={[4.15, 0.42, BAT_POS[2] + 5.6]} rotation={[0, 0.5, Math.PI / 2]}>
        <mesh>
          <cylinderGeometry args={[0.34, 0.4, 2.5, 12]} />
          <meshStandardMaterial color="#5b3a22" roughness={1} />
        </mesh>
        <mesh position={[0, 1.26, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.33, 16]} />
          <meshStandardMaterial color="#c8a165" roughness={0.9} />
        </mesh>
        {[-0.8, -0.15, 0.55].map((my, mi) => (
          <mesh key={`log-moss-${mi}`} position={[0.28, my, 0.12]} scale={[0.22, 0.42, 0.3]}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color="#4d7c0f" roughness={1} />
          </mesh>
        ))}
      </group>
      {Array.from({ length: 14 }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const fx = side * (3.1 + ((i * 29) % 10) * 0.16) + Math.sin(sim.phase * 0.45 + i * 1.9) * 0.45;
        const fy = 1.1 + ((i * 17) % 9) * 0.55 + Math.sin(sim.phase * 0.8 + i * 2.4) * 0.3;
        return (
          <mesh key={`firefly-${i}`} position={[fx, fy, BAT_POS[2] + 1.2 + (i % 4) * 0.9]} scale={0.045 + Math.max(0, Math.sin(sim.phase * 2.2 + i * 1.6)) * 0.03}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshBasicMaterial color="#fde68a" transparent opacity={0.18 + dim01 * 0.72} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Suasana arena: aliran air kecil di tepi kiri arena dengan
          kilau air yang mengalir pelan ke arah pemain. */}
      <group position={[-3.85, 0.03, BAT_POS[2] + 5.7]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.8, 5.2]} />
          <meshBasicMaterial color="#0369a1" transparent opacity={0.72} depthWrite={false} />
        </mesh>
        <mesh position={[0.05, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.46, 5.2]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.75} depthWrite={false} />
        </mesh>
        {Array.from({ length: 7 }, (_, i) => {
          const flowK = (sim.phase * 0.09 + i / 7) % 1;
          return (
            <mesh
              key={`stream-glint-${i}`}
              position={[Math.sin(i * 2.4 + sim.phase * 0.7) * 0.14, 0.025, -2.5 + flowK * 5.0]}
              rotation={[-Math.PI / 2, 0, 0.12]}
            >
              <planeGeometry args={[0.2, 0.55]} />
              <meshBasicMaterial color="#e0f2fe" transparent opacity={0.75 * Math.sin(flowK * Math.PI)} depthWrite={false} />
            </mesh>
          );
        })}
        {[-0.42, 0.42].map((bankX, bi) =>
          [-2.3, -1.2, -0.1, 1.0, 2.1].map((bankZ, zi) => (
            <mesh key={`stream-bank-${bi}-${zi}`} position={[bankX + Math.sin(zi * 3.1 + bi) * 0.05, 0.07, bankZ]} scale={[0.16, 0.1, 0.2]}>
              <dodecahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color={zi % 2 ? '#78716c' : '#a8a29e'} roughness={1} />
            </mesh>
          )),
        )}
      </group>
      {/* Tetesan embun di rumput berkilau saat cahaya menyentuhnya */}
      {Array.from({ length: 18 }, (_, i) => {
        const grassX = [-3.4, -2.2, 2.2, 3.4][i % 4] ?? 0;
        const dewX = grassX + Math.sin(i * 12.9898) * 0.3;
        const dewZ = BAT_POS[2] + 3.4 + (i % 2) * 1.6 + Math.cos(i * 7.3) * 0.35;
        const sparkle = Math.pow(Math.max(0, Math.sin(sim.phase * 0.9 + i * 2.39)), 10);
        return (
          <group key={`dew-${i}`} position={[dewX, 0.4 + (i % 3) * 0.09, dewZ]}>
            <mesh scale={0.032 + sparkle * 0.045}>
              <sphereGeometry args={[1, 10, 8]} />
              <meshBasicMaterial color="#bae6fd" transparent opacity={0.4 + sparkle * 0.6} depthWrite={false} />
            </mesh>
            {sparkle > 0.55 && (
              <mesh position={[0.02, 0.035, 0.02]} scale={0.02 + sparkle * 0.02}>
                <sphereGeometry args={[1, 8, 6]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={sparkle} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}
      {/* Sesekali seekor kupu-kupu hinggap sebentar di atas kubah
          lalu terbang pergi (di belakang bidang titik lemah). */}
      {sim.shieldUp &&
        (() => {
          const perchCycle = sim.phase % 20;
          if (perchCycle > 11) return null;
          const perchPos: [number, number, number] = [2.2, 7.98, NODE_PLANE_Z - 0.3];
          const flyInK = Math.min(1, perchCycle / 3.2);
          const flyOutK = Math.min(1, Math.max(0, (perchCycle - 7) / 3.6));
          const perched = perchCycle >= 3.2 && perchCycle < 7;
          const easeIn = flyInK * flyInK * (3 - 2 * flyInK);
          const easeOut = flyOutK * flyOutK * (3 - 2 * flyOutK);
          const bx = perched
            ? perchPos[0]
            : flyOutK > 0
              ? perchPos[0] + (-4.05 - perchPos[0]) * easeOut
              : 4.05 + (perchPos[0] - 4.05) * easeIn;
          const by = perched
            ? perchPos[1] + Math.sin(sim.phase * 2.2) * 0.015
            : flyOutK > 0
              ? perchPos[1] + (8.45 - perchPos[1]) * easeOut + Math.sin(flyOutK * Math.PI) * 0.35
              : 8.35 + (perchPos[1] - 8.35) * easeIn + Math.sin(flyInK * Math.PI) * 0.3;
          const bz = perchPos[2] + (perched ? 0 : 0.5);
          const fade = Math.min(1, perchCycle / 0.7) * (flyOutK > 0.75 ? Math.max(0, 1 - (flyOutK - 0.75) / 0.25) : 1);
          const flap = perched
            ? 0.55 + Math.sin(sim.phase * 2.4) * 0.22
            : Math.sin(sim.phase * 14) * 0.95;
          return (
            <group position={[bx, by, bz]} rotation={[0, perched ? -0.5 : flyOutK > 0 ? -1.1 : 0.9, 0]}>
              {[-1, 1].map((side) => (
                <mesh key={side} position={[side * 0.13, 0.03, 0]} rotation={[0, side * flap, side * 0.3]} scale={[1, 0.74, 0.16]}>
                  <sphereGeometry args={[0.17, 10, 8]} />
                  <meshBasicMaterial color="#f0abfc" transparent opacity={0.94 * fade} depthWrite={false} />
                </mesh>
              ))}
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.032, 0.032, 0.32, 6]} />
                <meshBasicMaterial color="#292524" transparent opacity={fade} />
              </mesh>
              {[-1, 1].map((side) => (
                <mesh key={`perch-antenna-${side}`} position={[side * 0.06, 0.1, 0.16]} rotation={[0.7, 0, side * -0.5]}>
                  <cylinderGeometry args={[0.008, 0.008, 0.2, 5]} />
                  <meshBasicMaterial color="#292524" transparent opacity={fade} />
                </mesh>
              ))}
            </group>
          );
        })()}
      {/* Boss kalah (mode cerita): kubah yang pecah berubah menjadi
          kunang-kunang kecil yang beterbangan ke atas lalu memudar,
          sebelum layar hasil tampil. */}
      {wonExitT >= 0 &&
        Array.from({ length: 26 }, (_, i) => {
          const a = i * 2.399;
          const rr = 0.35 + ((i * 37) % 10) / 10 * 0.62;
          const startX = Math.cos(a) * 4.0 * rr;
          const startY = Math.max(0.75, 4.1 + Math.sin(a) * 4.6 * rr);
          const rise = wonExitT * (0.55 + ((i * 13) % 7) * 0.1);
          const fadeIn = Math.min(1, wonExitT / 0.45);
          const fadeOut = wonExitT > 2.1 ? Math.max(0, 1 - (wonExitT - 2.1) / 1.25) : 1;
          const twinkle = 0.65 + Math.max(0, Math.sin(sim.phase * 5.5 + i * 1.9)) * 0.55;
          return (
            <group
              key={`defeat-firefly-${i}`}
              position={[
                startX + Math.sin(sim.phase * 1.6 + i * 2.2) * 0.32 * Math.min(1, wonExitT),
                startY + rise,
                NODE_PLANE_Z - 0.25 + ((i % 5) - 2) * 0.28,
              ]}
            >
              <mesh scale={(0.05 + ((i * 7) % 4) * 0.014) * twinkle}>
                <sphereGeometry args={[1, 10, 8]} />
                <meshBasicMaterial color={i % 3 ? '#a5f3fc' : '#fde68a'} transparent opacity={0.95 * fadeIn * fadeOut} depthWrite={false} />
              </mesh>
              <mesh scale={0.16 * twinkle}>
                <sphereGeometry args={[1, 10, 8]} />
                <meshBasicMaterial color={i % 3 ? '#67e8f9' : '#fde68a'} transparent opacity={0.2 * fadeIn * fadeOut} depthWrite={false} />
              </mesh>
            </group>
          );
        })}
      {/* Panah meleset menancap sebentar di tanah: bergoyang kecil
          lalu memudar dan tenggelam perlahan. */}
      {sim.groundArrows.map((ga, i) => {
        const fade01 = Math.min(1, Math.max(0, (ga.age - 1.45) / 0.85));
        const vib = Math.sin(sim.phase * 26 + ga.seed) * 0.07 * Math.max(0, 1 - ga.age / 0.9);
        return (
          <group
            key={`ground-arrow-${i}`}
            position={[ga.x, 0.32 - fade01 * 0.2, ga.z]}
            rotation={[0.5 + vib, 0, 0.22 + vib * 0.7]}
          >
            <mesh>
              <cylinderGeometry args={[0.032, 0.032, 0.95, 7]} />
              <meshStandardMaterial color="#92400e" roughness={0.8} transparent opacity={1 - fade01} />
            </mesh>
            <mesh position={[0, 0.5, 0]} rotation={[0, 0, 0.45]} scale={[0.13, 0.26, 0.03]}>
              <coneGeometry args={[1, 1, 6]} />
              <meshBasicMaterial color="#fda4af" transparent opacity={1 - fade01} depthWrite={false} />
            </mesh>
            <mesh position={[0, -0.5, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.055, 0.16, 7]} />
              <meshStandardMaterial color="#d6d3d1" roughness={0.45} transparent opacity={1 - fade01} />
            </mesh>
          </group>
        );
      })}
      {/* Suasana arena: kabut tipis melayang sangat pelan di tepi arena
          dan berkas sinar matahari pagi lembut menembus kabut dari
          belakang kubah (tidak menutupi titik lemah). */}
      {[-1, 1].map((side) =>
        [0, 1, 2].map((fi) => (
          <mesh
            key={`arena-fog-${side}-${fi}`}
            position={[
              side * (3.85 - fi * 0.28) + Math.sin(sim.phase * 0.07 + fi * 1.9 + side) * 0.32,
              0.55 + fi * 0.42 + Math.sin(sim.phase * 0.11 + fi * 2.3) * 0.08,
              BAT_POS[2] + 3.1 + fi * 1.7,
            ]}
            scale={[1.05 - fi * 0.14, 0.34, 0.7]}
          >
            <sphereGeometry args={[1, 16, 10]} />
            <meshBasicMaterial color="#f1f5f9" transparent opacity={0.13 - fi * 0.025} depthWrite={false} />
          </mesh>
        )),
      )}
      {[-1, 1].map((side) =>
        [0, 1].map((bi) => (
          <mesh
            key={`sun-beam-${side}-${bi}`}
            position={[
              // Berkas cahaya matahari bergeser sangat pelan.
              side * (3.15 + bi * 0.75) + Math.sin(sim.phase * 0.035 + bi * 1.7) * 0.55,
              5.6 - bi * 0.8,
              BAT_POS[2] + 0.75,
            ]}
            rotation={[0, 0, side * 0.52]}
          >
            <planeGeometry args={[0.75 - bi * 0.22, 7.6]} />
            <meshBasicMaterial
              color="#fde68a"
              transparent
              opacity={0.075 - bi * 0.02 + Math.sin(sim.phase * 0.23 + bi * 2.1 + side) * 0.018}
              depthWrite={false}
              side={2}
            />
          </mesh>
        )),
      )}
      {/* Sesekali seekor burung kecil melintas di langit latar,
          selalu utuh di dalam bingkai aman HP/tablet. */}
      {birdActive && (
        <group position={[birdX, birdY, BAT_POS[2] - 0.4]}>
          <mesh scale={[0.3, 0.17, 0.17]}>
            <sphereGeometry args={[1, 12, 9]} />
            <meshBasicMaterial color="#334155" transparent opacity={0.9} depthWrite={false} />
          </mesh>
          <mesh position={[0.3, 0.05, 0]}>
            <sphereGeometry args={[0.11, 10, 8]} />
            <meshBasicMaterial color="#334155" transparent opacity={0.9} depthWrite={false} />
          </mesh>
          <mesh position={[0.44, 0.03, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.045, 0.16, 7]} />
            <meshBasicMaterial color="#f59e0b" transparent opacity={0.95} depthWrite={false} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={`bird-wing-${side}`}
              position={[side * 0.05, 0.1, side * 0.2]}
              rotation={[side * Math.sin(sim.phase * 11) * 0.85, 0, side * 0.25]}
              scale={[0.34, 0.05, 0.42]}
            >
              <sphereGeometry args={[1, 10, 7]} />
              <meshBasicMaterial color="#475569" transparent opacity={0.9} depthWrite={false} />
            </mesh>
          ))}
          <mesh position={[-0.36, 0.02, 0]} rotation={[0, 0, 0.35]} scale={[0.24, 0.05, 0.16]}>
            <sphereGeometry args={[1, 9, 7]} />
            <meshBasicMaterial color="#334155" transparent opacity={0.9} depthWrite={false} />
          </mesh>
        </group>
      )}
      <AmbientParticles color="#ddd6fe" count={28} center={[0, 2.6, -7]} spread={[9, 4.5, 12]} size={0.035} opacity={0.5} />
      <JuiceLayer />
      {sim.status === 'won' && mode === 'cerita' && (
        <group position={[3.8, 0, 1.6]} scale={0.85}>
          <RambutanTree healthStage={recoveredCount} phase={sim.phase} />
        </group>
      )}
    </group>
  );
};
