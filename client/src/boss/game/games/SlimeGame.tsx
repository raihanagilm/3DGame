import React, { useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { FirstPersonView, FpHand } from '../FirstPerson';
import { SlimeMonster } from '../../assets/monsters';
import { MiniSlime } from '../../../original-assets/monsters/minions/MiniSlime';
import { RakaShovel, SlimeBubble, SlimeGelBall, WindSlashWave, SwampArenaStage } from '../../assets/minigames/slime';
import type { SlimeBubbleVariant } from '../../assets/minigames/slime';
import { RambutanTree } from '../../assets/resources';
import type { GameSceneProps } from '../GameShell';
import type { HudData } from '../Hud';
import { drainEvents } from '../hooks';
import { REF } from '../reference';
import { playSfx } from '../sfx';
import { AmbientParticles, JuiceLayer, SafeFloatingText, emitJuice, emitScreenFx } from '../juice';
import { advanceLaneSlide, advanceRealtime, breathScale, newLaneSlide, realDt, retargetLaneSlide, type LaneSlide } from '../feel';
import { fmtDtk, publishDebug } from '../telemetry';
import { RewardBall, grantReward, nextRewardDelay, nextRewardKind, noteRewardSpawn, rewardHudLabel, rewardScoreMultiplier, tickRewards, type RewardKind } from '../reward';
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
specialReady,
starsForScore,
waveScale,
type BossState,
type BattleCore,
type ScoreState,
} from '../engine';

const CFG = gameConfig('slime');
const RAKA_Z = 2.85;
// Angka referensi Subway Surfers: jalur -2,5/0/+2,5, boss diam 28 unit di
// ujung (skala diperbesar mengimbangi jarak agar tetap raksasa), gelembung
// maks selebar 1,6 unit dengan waktu tempuh 3,75 -> 1,6 detik.
const BOSS_Z = RAKA_Z - REF.slime.bossDistance;
const SPAWN_Z = BOSS_Z + 3.2; // tepat di depan mulut boss raksasa
const TRAVEL_DIST = RAKA_Z - SPAWN_Z;
const LANE_CENTER_Z = (RAKA_Z + SPAWN_Z) / 2;
const LANE_LENGTH = TRAVEL_DIST + 1.5;
const LANE_X = [...REF.slime.laneX];
// Titik tetesan gel dari langit-langit (dipakai render + cek kena gelembung).
const CEILING_DRIPS: Array<[number, number]> = [
  [-3.05, -15.2],
  [-1.75, -9.8],
  [-0.35, -5.1],
  [1.15, -12.4],
  [2.5, -7.2],
  [3.25, -2.3],
];

interface Bubble {
  id: number;
  lane: number; // 0..2
  rowId: number;
  safeLane: number; // jalur aman yang dijamin untuk baris kedatangan ini
  x: number;
  z: number;
  variant: SlimeBubbleVariant;
  speed: number;
  spawnT: number; // waktu berangkat dari mulut boss (telemetri debug)
  small: boolean;
  pop: number;
  goldT?: number; // kilau emas sesaat saat muncul (kombo 10), visual saja
  escaped?: boolean; // lolos sampai ujung jalur tanpa kena tebasan
  crown?: boolean; // ditebas tepat di tengah jalurnya: percikan mahkota gel
  starGel?: boolean; // ditebas tepat di atas garis tebasan: bintang gel berputar
  poisonWarned?: boolean; // pengumuman HATI-HATI, RACUN! sudah tampil untuk gelembung ini
  dripHitT?: number; // sisa goyang sesudah tetesan langit-langit mengenainya
  pulsePhase: number; // fase denyut mengikuti detak boss, dipercepat dekat ujung jalur (visual saja)
}
interface Gel {
  id: number;
  lane: number;
  rowId: number;
  safeLane: number;
  x: number;
  z: number;
  speed: number;
  spawnT: number;
  deflected: boolean;
}
type ShotKind = SlimeBubbleVariant | 'gel';
interface PendingShot {
  lane: number;
  kind: ShotKind;
}
interface PendingRow {
  rowId: number;
  safeLane: number;
  speed: number;
  shots: PendingShot[];
}
interface FloatEffect {
  id: number;
  x: number;
  y: number;
  z: number;
  t: number;
  text: string;
  color: string;
  scale?: number; // pengali ukuran teks (kombo tinggi); tetap dijepit bingkai aman
}

// Angka skor melayang di titik ayunan sekop: ukuran wajar dan
// selalu muat utuh di bingkai aman HP (SafeFloatingText).
const FloatingScore: React.FC<{ effect: FloatEffect }> = ({ effect }) => {
  const rise = Math.min(1, effect.t / 1.35);
  return (
    <SafeFloatingText
      text={effect.text}
      color={effect.color}
      position={[effect.x, effect.y + rise * 0.8, effect.z]}
      opacity={rise < 0.65 ? 1 : 1 - ((rise - 0.65) / 0.35) * 0.9}
      baseHeight={0.42 * (effect.scale ?? 1)}
    />
  );
};

// Angka penghitung HUD digambar sebagai segmen geometris kecil di ruang
// viewmodel, jadi selalu muat utuh di bingkai aman HP/tablet.
const HUD_DIGIT_SEGS: Record<string, number[]> = {
  '0': [1, 1, 1, 1, 1, 1, 0], '1': [0, 1, 1, 0, 0, 0, 0],
  '2': [1, 1, 0, 1, 1, 0, 1], '3': [1, 1, 1, 1, 0, 0, 1],
  '4': [0, 1, 1, 0, 0, 1, 1], '5': [1, 0, 1, 1, 0, 1, 1],
  '6': [1, 0, 1, 1, 1, 1, 1], '7': [1, 1, 1, 0, 0, 0, 0],
  '8': [1, 1, 1, 1, 1, 1, 1], '9': [1, 1, 1, 1, 0, 1, 1],
};
const HudDigit: React.FC<{ digit: string; x: number }> = ({ digit, x }) => {
  const segs = HUD_DIGIT_SEGS[digit] ?? HUD_DIGIT_SEGS['0']!;
  const w = 0.008; const h = 0.015; const th = 0.0022;
  const pos: Array<[number, number, number, number]> = [
    [0, h / 2, w, th], [w / 2, h / 4, th, h / 2], [w / 2, -h / 4, th, h / 2],
    [0, -h / 2, w, th], [-w / 2, -h / 4, th, h / 2], [-w / 2, h / 4, th, h / 2],
    [0, 0, w, th],
  ];
  return (
    <group position={[x, 0, 0]}>
      {pos.map(([px, py, pw, ph], i) => (segs[i] ? (
        <mesh key={i} position={[px, py, 0]}>
          <boxGeometry args={[pw, ph, 0.003]} />
          <meshBasicMaterial color="#dcfce7" transparent opacity={0.96} depthWrite={false} />
        </mesh>
      ) : null))}
    </group>
  );
};

interface Sim {
  phase: number;
  t: number;
  status: 'playing' | 'won' | 'lost';
  ended: boolean;
  core: BattleCore;
  boss: BossState;
  score: ScoreState;
  wave: number;
  wavePops: number;
  waveQuota: number;
  rakaX: number;
  lane: number; // -1 | 0 | 1
  moving: boolean;
  slide: LaneSlide; // animasi geser jalur 0,3 dtk easing (rasa sama dgn Bat)
  lean01: number;
  slashT: number; // -1 diam, 0..0,63 berlangsung (tahan tengah 0,25 dtk)
  slashCd: number;
  popStreak: number;
  hurtT: number;
  hitFlashT: number;
  bossReactT: number; // boss berkedip/bergoyang saat gelembungnya ditebas
  aimDir: number; // arah bidik otomatis sabit: -1 kiri, 0 tengah, 1 kanan
  slashConnected: boolean; // ayunan ini sudah mengenai sesuatu
  slashHits: number;
  hitRecoilT: number; // hentakan tangan/sekop sesaat sesudah ayunan kena
  missWindT: number; // hembusan angin tipis sesudah ayunan dipastikan meleset
  waveFxT: number;
  bubbleTimer: number;
  pending: PendingRow | null;
  pendingT: number; // sisa telegraf pembentukan gelembung di mulut boss
  rowSeq: number;
  lastSafeLane: number;
  nextId: number;
  bubbles: Bubble[];
  gels: Gel[];
  effects: FloatEffect[];
  message: string;
  messageT: number;
  enrageAnnounced: boolean;
  reward: { kind: RewardKind; lane: number; x: number; z: number } | null;
  rewardTimer: number;
  firstRewardDone: boolean;
  lastArrival: string; // baris telemetri gelembung tiba terakhir
  gelOnShovelT: number; // sisa gel menempel di ujung sekop
  puddles: Array<{ x: number; z: number; t: number; mother: boolean; escape?: boolean; poison?: boolean }>;
  comboLane: number;
  comboCount: number;
  comboT: number;
  slideDustT: number;
  wasMoving: boolean;
  defeatT: number; // -1 belum kalah; 0..DEFEAT_TOTAL animasi boss kalah
  resultSent: boolean;
  poisonAnnouncedWave: number; // gelombang terakhir pengumuman racun tampil
  poisonAnnounceT: number;
  wipeT: number; // -1 diam; 0..1,15 Raka menyeka keringat
  wipeCooldown: number;
  grip01: number; // genggaman sekop makin erat saat gelembung mendekat
  bossBlinkT: number; // kedip cepat boss sesudah gelembungnya ditebas pemain
  bossLaughT: number; // goyang tertawa boss saat gelembung lolos ke ujung jalur
  waveAnnounceT: number; // teks kecil GELOMBANG N melayang di atas arena
  waveAnnounceN: number;
  comboFlashT: number; // kilau emas sekop saat kombo mencapai 5+
  idleEmptyT: number;
  bossBurpT: number; // -1 diam; 0..1,5 boss menelan gelembung kecil lalu bersendawa (awal gelombang)
  comboSmileT: number; // Raka tersenyum lebar sebentar saat kombo mencapai 7+
  scoreMilestoneT: number; // teks kecil "1000 POIN!" melayang saat skor melewati kelipatan 1000
  scoreMilestoneN: number;
  lastScoreMilestone: number;
  rewardPopFx: { x: number; z: number; t: number } | null; // gelembung mungil Bola Hadiah pecah satu per satu // lama diam di jalur kosong (sekop disandarkan sebentar)
  warmupT: number; // -1 diam; 0..1,4 pemanasan boss di awal gelombang (visual saja)
  motherAnnouncedWave: number; // gelombang terakhir pengumuman gelembung ibu tampil
  motherAnnounceT: number;
  goldNextArmed: boolean; // kombo mencapai 10: gelembung berikutnya berkilau emas saat muncul
  faceSplashT: number; // -1 diam; percikan balik ke wajah boss + usapan tangan gel
  faceSplashX: number;
  faceSplashZ: number;
  poisonShovelGlowT: number; // uap racun menempel: sekop berkilau hijau pudar sebentar
  noseCoverT: number; // Raka menutup hidung saat gelembung beracun mendekat
  noseCoverBubbleId: number;
  footprints: Array<{ x: number; z: number; t: number; rot: number }>; // jejak kaki gel saat pindah jalur
  waveDoneT: number; // -1 diam; 0..1,7 perayaan gelombang selesai + boss menguap/menggosok mata
  faceWipeT: number; // -1 diam; 0..0,95 percikan gel kena wajah Raka: kedip + usap pipi
  faceWipeCooldown: number;
  lastLaneChangeT: number; // waktu pindah jalur terakhir (deteksi dua kali cepat)
  shovelSpinT: number; // sisa putaran gaya sekop sesudah dua pindah jalur cepat
  bossNodT: number; // sisa boss menoleh + mengangguk puas saat gelembung lolos
  bossNodDir: number; // arah jalur gelembung yang lolos (-1/0/1)
  hudBubblePulseT: number; // sisa denyut ikon gelembung HUD saat gelembung baru muncul
  wetMarks: Array<{ x: number; z: number; t: number; mother: boolean }>; // kilau basah sesudah genangan menguap
  floorStains: Array<{ x: number; z: number; t: number; r: number; mother: boolean; poison: boolean }>; // noda bekas pecah menumpuk tipis, memudar penuh antar gelombang
  bossReliefT: number; // -1 diam; boss menghela napas lega + mengusap dahi saat gelombang hampir selesai
  bossReliefWave: number; // gelombang terakhir usapan dahi lega tampil (sekali per gelombang)
  bossSoapT: number; // -1 diam; boss meniup gelembung sabun hiasan saat diam (tanpa hitbox/skor)
  bossSoapCooldown: number;
  bossDripT: number; // -1 diam; tetesan langit-langit jatuh ke kepala boss
  bossDripCooldown: number;
  breathEyesT: number; // Raka menahan napas + menutup mata sesudah racun pecah di dekatnya
  shovelMintGlowT: number; // sekop berkilau hijau pudar sesudah 3 tebasan beruntun tanpa meleset
  poisonWarnT: number; // pengumuman HATI-HATI, RACUN! (sekali per gelembung beracun)
  waveEscapes: number; // gelembung lolos/racun ditebas gelombang ini (penghitung sisa HUD)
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
  wavePops: 0,
  waveQuota: 10,
  rakaX: 0,
  lane: 0,
  moving: false,
  slide: newLaneSlide(0),
  lean01: 0,
  slashT: -1,
  slashCd: 0,
  popStreak: 0,
  hurtT: 0,
  hitFlashT: 0,
  bossReactT: 0,
  aimDir: 0,
  slashConnected: false,
  slashHits: 0,
  hitRecoilT: 0,
  missWindT: 0,
  waveFxT: 0,
  bubbleTimer: 0.75,
  pending: null,
  pendingT: 0,
  rowSeq: 0,
  lastSafeLane: 1,
  nextId: 1,
  bubbles: [],
  gels: [],
  effects: [],
  message: '',
  messageT: 0,
  enrageAnnounced: false,
  reward: null,
  rewardTimer: 4.5, // meluncur awal, tiba di pemain +-detik 8,4
  firstRewardDone: false,
  lastArrival: '',
  gelOnShovelT: 0,
  puddles: [],
  comboLane: -9,
  comboCount: 0,
  comboT: 0,
  slideDustT: 0,
  wasMoving: false,
  defeatT: -1,
  resultSent: false,
  poisonAnnouncedWave: 0,
  poisonAnnounceT: 0,
  wipeT: -1,
  wipeCooldown: 4,
  grip01: 0,
  bossBlinkT: 0,
  bossLaughT: 0,
  waveAnnounceT: 1.8, // gelombang pertama ikut diumumkan saat mulai
  waveAnnounceN: 1,
  comboFlashT: 0,
  idleEmptyT: 0,
  bossBurpT: 0, // gelombang pertama: boss menelan + bersendawa kecil (visual saja)
  comboSmileT: 0,
  scoreMilestoneT: 0,
  scoreMilestoneN: 0,
  lastScoreMilestone: 0,
  rewardPopFx: null,
  warmupT: 0, // gelombang pertama ikut pemanasan
  motherAnnouncedWave: 0,
  motherAnnounceT: 0,
  goldNextArmed: false,
  faceSplashT: -1,
  faceSplashX: 0,
  faceSplashZ: 0,
  poisonShovelGlowT: 0,
  noseCoverT: 0,
  noseCoverBubbleId: -1,
  footprints: [],
  waveDoneT: -1,
  faceWipeT: -1,
  faceWipeCooldown: 0,
  lastLaneChangeT: -9,
  shovelSpinT: 0,
  bossNodT: 0,
  bossNodDir: 0,
  hudBubblePulseT: 0,
  wetMarks: [],
  floorStains: [],
  bossReliefT: -1,
  bossReliefWave: 0,
  bossSoapT: -1,
  bossSoapCooldown: 2.5,
  bossDripT: -1,
  bossDripCooldown: 5,
  breathEyesT: 0,
  shovelMintGlowT: 0,
  poisonWarnT: 0,
  waveEscapes: 0,
});

// Ayunan sabit terbaca di layar: menyapu 0,14 dtk ke pose tengah, pose
// tengah DITAHAN 0,48 dtk (0,14-0,62) dengan busur tebasan terang terlihat
// (tertangkap di satu frame layar), lalu follow-through kembali ke pose
// istirahat. Total 0,95 dtk. Selama pose ditahan busur tebasan AKTIF:
// gelembung yang masuk jangkauan di tengah ayunan ikut tertebas.
const SLASH_TOTAL = 0.95;
const SLASH_HOLD_END = 0.62;
// Disiplin jalur tebasan (keputusan pemain 2026-12-09): tebasan HANYA
// kena di jalur aktif pemain. Lebar wilayah kena = lebar satu jalur
// (2,5 unit, batas di tengah antara jalur aktif dan tetangganya, jadi
// setengah lebar 1,25 dari pusat jalur aktif); jangkauan ke depan
// tetap lega supaya tebasan enak di dalam jalurnya sendiri.
const SLASH_Z_MIN = -3.0;
const SLASH_Z_MAX = 3.45;
const SLASH_X_RANGE = 1.25;
const smooth01 = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
// Animasi boss kalah sebelum layar hasil: mengempis + gelembung kecil
// pecah satu per satu, lalu pecah jadi genangan besar yang menguap.
const DEFEAT_TOTAL = 3.6;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
// Umur genangan gel (visual saja): genangan gelembung ibu lebih besar
// dan menguap lebih lama daripada genangan biasa/lolos.
const puddleLife = (pd: { mother: boolean; escape?: boolean }, freeMode = true) =>
  freeMode && pd.mother ? (pd.escape ? 5.6 : 5.0) : pd.escape ? 4.4 : 3.2;
function mixHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + ((pb[i] ?? v) - v) * clamp01(t)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
function slashSwing(t: number): number {
  if (t < 0) return 0;
  if (t < 0.14) return -0.15 + 0.85 * smooth01(t / 0.14); // sapuan ke tengah
  if (t < SLASH_HOLD_END) return 0.7 + 0.1 * ((t - 0.14) / (SLASH_HOLD_END - 0.14)); // tahan pose tengah
  const x = (t - SLASH_HOLD_END) / (SLASH_TOTAL - SLASH_HOLD_END);
  return 0.8 * (1 - smooth01(x)) + Math.sin(Math.min(1, x) * Math.PI) * 0.18;
}

// Boss dianggap diam untuk lidah gel: tidak sedang telegraf melepas gelembung.
function bossIdleTongue(sim: Sim): boolean {
  return sim.pending === null && sim.status === 'playing' && sim.defeatT < 0;
}

export const SlimeGame: React.FC<GameSceneProps> = ({ mode, paused, input, recoveredCount, onHud, onEnd }) => {
  const simRef = useRef<Sim | null>(null);
  if (!simRef.current) simRef.current = newSim();
  const sim = simRef.current;
  const [, setTick] = useState(0);
  const hudJson = useRef('');
  const viewportSize = useThree((s) => s.size);
  const viewportCamera = useThree((s) => s.camera);

  useFrame((_, rawDt) => {
    const dt = realDt(rawDt);
    if (!paused) {
      sim.phase += dt;
      if (sim.status === 'playing') advanceRealtime(rawDt, (subDt) => { if (sim.status === 'playing') step(subDt); });
      else {
        // Animasi pecah berlanjut sesudah selesai.
        for (const b of sim.bubbles) if (b.pop > 0) b.pop = Math.min(1, b.pop + dt * 2.4);
        sim.bubbles = sim.bubbles.filter((b) => b.pop < 1);
        for (const pd of sim.puddles) pd.t += dt;
        for (const pd of sim.puddles) {
          if (pd.t >= puddleLife(pd, mode === 'bebas')) sim.wetMarks.push({ x: pd.x, z: pd.z, t: 0, mother: pd.mother });
        }
        sim.puddles = sim.puddles.filter((pd) => pd.t < puddleLife(pd, mode === 'bebas'));
        for (const wm of sim.wetMarks) wm.t += dt;
        sim.wetMarks = sim.wetMarks.filter((wm) => wm.t < 1.7).slice(-8);
        for (const e of sim.effects) e.t += dt;
        sim.effects = sim.effects.filter((e) => e.t < 1.4);
        sim.poisonAnnounceT = Math.max(0, sim.poisonAnnounceT - dt);
        sim.motherAnnounceT = Math.max(0, sim.motherAnnounceT - dt);
        sim.messageT = Math.max(0, sim.messageT - dt);
        if (sim.messageT === 0) sim.message = '';
        // Boss kalah: animasi mengempis -> pecah -> genangan menguap
        // berjalan penuh dulu; layar hasil baru dikirim sesudahnya.
        if (sim.status === 'won' && sim.defeatT >= 0) {
          sim.defeatT = Math.min(DEFEAT_TOTAL, sim.defeatT + dt);
          if (sim.defeatT >= DEFEAT_TOTAL && !sim.resultSent) {
            sim.resultSent = true;
            sendResult('won');
          }
        }
      }
    }
    setTick((t) => t + 1);
    pushHud();
  });

  function hurt(bySpiked: boolean) {
    if (hitRaka(sim.core, sim.t)) {
      playSfx(bySpiked ? 'spiked' : 'hurt');
      emitScreenFx('hurt');
      sim.hurtT = 0.35;
      sim.popStreak = 0;
      // Hati boleh berkurang karena bahaya yang kena, tetapi Power-Up tetap tersimpan.
      scoreResetStreak(sim.score);
      sim.message = bySpiked ? 'Gelembung berduri melukai Raka! Hindari atau sapu dengan Jurus Pusaran Angin.' : 'Raka terkena lendir! -1 Hati';
      sim.messageT = 2.2;
    }
  }

  function addEffect(x: number, y: number, z: number, text: string, color = '#fef08a', scale = 1) {
    // Teks besar dijepit ke tengah layar agar tidak terpotong tepi HP
    // saat gelembung di jalur kiri/kanan yang ditebas.
    const cx = Math.max(-1.35, Math.min(1.35, x));
    sim.effects.push({ id: sim.nextId++, x: cx, y, z, t: 0, text, color, scale });
    if (sim.effects.length > 10) sim.effects.splice(0, sim.effects.length - 10);
  }

  function popBubble(b: Bubble, bySpecial: boolean) {
    b.pop = 0.001;
    // Ditebas tepat di tengah jalur: di pusat jalurnya DAN di titik
    // tengah wilayah tebasan di depan Raka (toleransi sempit), percikan
    // gel membentuk mahkota kecil sesaat sebelum jatuh dan menguap.
    if (
      !bySpecial &&
      Math.abs(b.x - (LANE_X[b.lane] ?? 0)) < 0.05 &&
      Math.abs(b.z - (SLASH_Z_MIN + SLASH_Z_MAX) / 2) < 0.45
    ) b.crown = true;
    // Ditebas tepat di atas garis tebasan (busur sekop di z~0,95):
    // percikan gel membentuk bintang kecil yang berputar pelan
    // sebentar sebelum jatuh dan menguap (visual saja).
    if (!bySpecial && Math.abs(b.z - 0.95) < 0.4) b.starGel = true;
    // Tiga tebasan beruntun tanpa meleset: sekop berkilau hijau
    // pudar sebentar (visual saja, tanpa bonus apa pun).
    if (!bySpecial) {
      sim.popStreak += 1;
      if (sim.popStreak >= 3) {
        sim.popStreak = 0;
        sim.shovelMintGlowT = 0.9;
      }
    }
    // Ditebas sangat dekat dengan Raka: percikan gel mengenai wajahnya,
    // ia mengedip lalu mengusap pipi sekali (visual saja).
    if (!bySpecial && b.z > 0.7 && sim.faceWipeT < 0 && sim.faceWipeCooldown <= 0) {
      sim.faceWipeT = 0;
      sim.faceWipeCooldown = 3.5;
    }
    // Gelembung yang ditebas di zona pemain sudah MENCAPAI pemain:
    // catat baris tiba terakhirnya juga (sebelumnya baris ini hanya
    // terisi bila gelembung lolos tanpa ditebas sampai melewati Raka,
    // jadi pemain yang rajin menebas tidak pernah melihatnya terisi).
    if (!bySpecial) {
      sim.lastArrival = `Gelembung tiba terakhir: jalur ${b.lane + 1} berangkat t=${fmtDtk(b.spawnT)} tiba t=${fmtDtk(sim.t)} tempuh ${fmtDtk(sim.t - b.spawnT)}`;
    }
    if (!bySpecial) playSfx('pop');
    // Umpan balik kena yang jelas: semburan partikel ganda di titik pecah
    // dan boss Slime berkedip/bergoyang sebentar.
    emitJuice({ x: b.x, y: 0.9, z: b.z, kind: 'gel', color: b.variant === 'mother' ? '#f0abfc' : '#4ade80' });
    emitJuice({ x: b.x, y: 1.25, z: b.z, kind: 'gel', color: '#fef08a' });
    // Gelembung ibu pecah lebih besar: semburan gel ketiga di tengah.
    if (b.variant === 'mother') emitJuice({ x: b.x, y: 1.05, z: b.z, kind: 'gel', color: '#e879f9' });
    sim.bossReactT = 0.5;
    // Ditebas di ujung jauh busur (paling dekat mulut boss yang bisa
    // dijangkau): percikan gel memantul balik ke wajah boss, lalu boss
    // mengusap wajahnya sebentar. Murni visual.
    if (mode === 'bebas' && !bySpecial && b.z < -1.2 && sim.faceSplashT < 0) {
      sim.faceSplashT = 0;
      sim.faceSplashX = b.x;
      sim.faceSplashZ = b.z;
    }
    if (!bySpecial) sim.bossBlinkT = 0.3; // tersentak: kedua mata berkedip cepat sekali
    sim.hitFlashT = Math.max(sim.hitFlashT, 0.35);
    sim.gelOnShovelT = 1.4;
    sim.puddles.push({ x: b.x, z: b.z, t: 0, mother: b.variant === 'mother', poison: b.variant === 'spiked' });
    if (sim.puddles.length > 8) sim.puddles.splice(0, sim.puddles.length - 8);
    // Bekas pecah di lantai: noda gel samar menumpuk tipis di jalur
    // selama gelombang berjalan, lalu memudar sepenuhnya antar gelombang.
    sim.floorStains.push({ x: b.x, z: b.z + 0.35, t: 0, r: b.variant === 'mother' ? 0.62 : 0.42, mother: b.variant === 'mother', poison: b.variant === 'spiked' });
    if (sim.floorStains.length > 26) sim.floorStains.splice(0, sim.floorStains.length - 26);
    if (!bySpecial) {
      if (b.lane === sim.comboLane && sim.comboT > 0) sim.comboCount += 1;
      else {
        sim.comboLane = b.lane;
        sim.comboCount = 1;
      }
      sim.comboT = 2.2;
      if (mode === 'bebas' && sim.comboCount === 10) sim.goldNextArmed = true; // gelembung berikutnya berkilau emas saat muncul
      if (sim.comboCount >= 5) sim.comboFlashT = 0.7; // sekop berkilau emas sebentar
      if (sim.comboCount >= 7) { sim.comboSmileT = 1.3; sim.comboFlashT = 1.0; } // kombo 7+: Raka tersenyum lebar, kilau emas lebih terang
      if (sim.comboCount >= 2) {
        addEffect(
          b.x, 2.15, b.z, `KOMBO x${sim.comboCount}`,
          sim.comboCount >= 5 ? '#fde047' : '#a5f3fc',
          sim.comboCount >= 5 ? 1.4 : 1, // membesar sedikit; SafeFloatingText menjepitnya utuh
        );
      }
    }
    logBubble('tebas', b.lane, b.variant);
    // Gelembung induk tidak lagi memunculkan anak di tengah arena: semua
    // bahaya wajib berangkat dari boss supaya jarak aman selalu terbaca.
    if (mode === 'cerita') {
      if (!bySpecial) {
        addPower(sim.core, 10);
        addEffect(b.x, 1.3, b.z, 'AYUN SEKOP!');
        sim.message = 'Ayunan sekop kena!';
        sim.messageT = 1.6;
      }
    } else {
      const gained = scoreSuccess(sim.score, b.variant === 'mother' ? 100 : 50);
      sim.wavePops += 1;
      if (!bySpecial) {
        addPower(sim.core, 10);
        addEffect(b.x, 1.3, b.z, `AYUN SEKOP +${gained}`);
        sim.message = `Ayunan sekop kena! +${gained} poin`;
        sim.messageT = 1.6;
      }
    }
  }

  // Resolusi kena busur tebasan (dipanggil saat tebasan dimulai dan terus
  // selama pose tengah ditahan): HANYA target di jalur aktif pemain yang
  // bisa kena — gelembung biasa/induk, bola gel, atau Bola Hadiah di
  // jalur itu. Jalur kiri/kanan tidak pernah ikut tertebas, dan bidik
  // otomatis hanya bekerja di dalam jalur aktif. Gelembung berduri
  // melukai bila ditebas di jalur aktif dan tidak ada target aman kena.
  function resolveSlashHits(): boolean {
    const laneTargetX = LANE_X[sim.lane + 1] ?? 0;
    const inArc = (x: number, z: number) =>
      z > SLASH_Z_MIN && z < SLASH_Z_MAX && Math.abs(x - laneTargetX) <= SLASH_X_RANGE;
    type Target =
      | { kind: 'bubble'; b: Bubble; x: number; z: number }
      | { kind: 'gel'; g: Gel; x: number; z: number }
      | { kind: 'reward'; x: number; z: number };
    const targets: Target[] = [];
    for (const b of sim.bubbles) {
      if (b.pop === 0 && b.variant !== 'spiked' && inArc(b.x, b.z)) targets.push({ kind: 'bubble', b, x: b.x, z: b.z });
    }
    for (const g of sim.gels) {
      if (!g.deflected && inArc(g.x, g.z)) targets.push({ kind: 'gel', g, x: g.x, z: g.z });
    }
    if (sim.reward && inArc(sim.reward.x, sim.reward.z)) {
      targets.push({ kind: 'reward', x: sim.reward.x, z: sim.reward.z });
    }
    let hitAny = false;
    if (targets.length > 0) {
      const dist = (t: Target) => Math.abs(t.z - RAKA_Z) + Math.abs(t.x - laneTargetX) * 0.5;
      targets.sort((a, b2) => dist(a) - dist(b2));
      const nearest = targets[0];
      if (nearest) {
        // Bidik otomatis hanya di dalam jalur aktif (geseran kecil).
        sim.aimDir = Math.max(-0.4, Math.min(0.4, (nearest.x - laneTargetX) / 2.5));
      }
      for (const t of targets) {
        hitAny = true;
        if (t.kind === 'bubble') {
          popBubble(t.b, false);
          if (mode === 'cerita') {
            damageBoss(sim.boss, 10);
            playSfx('hit');
            emitJuice({ x: t.b.x, y: 3.6, z: BOSS_Z + 2.6, text: '-10', kind: 'gel' });
          }
        } else if (t.kind === 'gel') {
          t.g.deflected = true;
          playSfx('gel');
          emitJuice({ x: t.g.x, y: 0.9, z: t.g.z, kind: 'gel', color: '#67e8f9' });
          emitJuice({ x: t.g.x, y: 1.25, z: t.g.z, kind: 'gel', color: '#fef08a' });
          sim.bossReactT = 0.5;
          sim.hitFlashT = Math.max(sim.hitFlashT, 0.35);
          logBubble('tebas', t.g.lane, 'gel');
          if (mode === 'bebas') {
            const gained = scoreSuccess(sim.score, 50);
            addEffect(t.g.x, 1.3, t.g.z, `PANTUL +${gained}`, '#a5f3fc');
            sim.message = `Pantulan kena! +${gained} poin`;
            sim.messageT = 1.6;
          } else {
            addEffect(t.g.x, 1.3, t.g.z, 'PANTUL!', '#a5f3fc');
          }
          addPower(sim.core, 15);
        } else if (sim.reward) {
          grantReward(sim.core, sim.reward.kind, { x: sim.reward.x, y: 1, z: sim.reward.z });
          sim.rewardPopFx = { x: sim.reward.x, z: sim.reward.z, t: 0 }; // gelembung mungil di dalamnya pecah satu per satu
          sim.reward = null;
          sim.rewardTimer = nextRewardDelay();
        }
      }
    }
    if (!hitAny && !sim.slashConnected) {
      for (const b of sim.bubbles) {
        if (b.pop === 0 && b.variant === 'spiked' && Math.abs(b.x - laneTargetX) < 0.6 && inArc(b.x, b.z)) {
          b.pop = 0.001;
          hitAny = true;
          sim.waveEscapes += 1; // penghitung sisa HUD berkurang
          sim.breathEyesT = 0.9; // racun pecah di dekatnya: tahan napas, tutup mata
          if (mode === 'bebas') sim.poisonShovelGlowT = 1.1; // uap racun menempel di sekop sebentar
          hurt(true);
          break;
        }
      }
    }
    if (hitAny) {
      if (!sim.slashConnected) sim.hitRecoilT = 0.3;
      sim.slashConnected = true;
      sim.slashHits += 1;
    }
    return hitAny;
  }

  function doSlash() {
    if (sim.slashCd > 0 || (sim.slashT >= 0 && sim.slashT < SLASH_HOLD_END)) return;
    playSfx('slash');
    sim.slashT = 0;
    sim.slashConnected = false;
    sim.aimDir = 0;
    sim.slashCd = sim.core.speedT > 0 ? 0.18 : 0.32; // cooldown Tebasan Sabit (lebih cepat saat hadiah Kecepatan)
    resolveSlashHits();
  }

  function doSpecial() {
    if (!consumeSpecial(sim.core)) return;
    playSfx('special');
    emitScreenFx('special');
    emitJuice({ x: 0, y: 4, z: BOSS_Z + 2.6, text: mode === 'cerita' ? '-120' : 'PUSARAN!', kind: 'gel', color: '#a5f3fc' });
    sim.waveFxT = 0.001;
    sim.popStreak = 0;
    let popped = 0;
    for (const b of sim.bubbles) {
      if (b.pop === 0) {
        b.pop = 0.001;
        if (mode === 'bebas' && b.variant === 'spiked' && b.z > 0.4) sim.poisonShovelGlowT = 1.1;
        popped += 1;
        if (mode === 'bebas') {
          scoreSuccess(sim.score, b.variant === 'mother' ? 100 : 50);
          sim.wavePops += 1;
        }
      }
    }
    for (const g of sim.gels) if (!g.deflected) g.deflected = true;
    if (mode === 'cerita') {
      damageBoss(sim.boss, 120); // Tebasan Pusaran Angin Kebun: 120 HP
      sim.hitFlashT = 0.2;
    }
    sim.message = `Tebasan Pusaran Angin Kebun! ${popped} gelembung tersapu.`;
    sim.messageT = 2.2;
  }

  // Waktu tempuh gelembung dari mulut boss ke pemain (referensi):
  // 3,75 detik di awal, menyusut bertahap sampai minimum 1,6 detik.
  function bubbleTravel(free: boolean): number {
    if (free) return Math.max(REF.slime.bubbleTravelMin, REF.slime.bubbleTravelStart - (sim.wave - 1) * 0.3);
    const progress = 1 - sim.boss.hp / CFG.bossMaxHp;
    return Math.max(2.2, REF.slime.bubbleTravelStart - progress * 1.55);
  }

  function planRow(free: boolean, enraged: boolean) {
    // Direktur baris kedatangan: maksimal 2 jalur berbahaya pada saat tiba
    // yang sama, selalu ada jalur aman, dan jalur aman berikutnya bergeser
    // maksimal satu jalur sehingga selalu bisa dicapai tepat waktu.
    const safeCandidates = [sim.lastSafeLane - 1, sim.lastSafeLane, sim.lastSafeLane + 1].filter((l) => l >= 0 && l <= 2);
    const safeLane = safeCandidates[Math.floor(Math.random() * safeCandidates.length)] ?? 1;
    const dangerLanes = [0, 1, 2].filter((l) => l !== safeLane);
    const twoChance = free ? (sim.wave >= 6 ? 0.52 : sim.wave >= 3 ? 0.36 : sim.wave >= 2 ? 0.18 : 0) : enraged ? 0.42 : 0.12;
    const count = Math.random() < twoChance ? 2 : 1;
    const chosen = count === 2 ? dangerLanes : [dangerLanes[Math.floor(Math.random() * dangerLanes.length)] ?? 0];
    let gelUsed = false;
    const shots: PendingShot[] = chosen.map((lane) => {
      const r = Math.random();
      let kind: ShotKind = 'normal';
      if (!gelUsed && r < 0.16) {
        kind = 'gel';
        gelUsed = true;
      } else if ((enraged || (free && sim.wave >= 3)) && r < 0.38) {
        kind = 'spiked';
      } else if ((enraged || (free && sim.wave >= 2)) && r < 0.56) {
        kind = 'mother';
      }
      return { lane, kind };
    });
    // Gelembung beracun (berduri) pertama di gelombang ini diumumkan
    // sekali; teksnya dirender bingkai-aman dan menyusut otomatis.
    if (shots.some((s) => s.kind === 'spiked') && sim.poisonAnnouncedWave !== sim.wave) {
      sim.poisonAnnouncedWave = sim.wave;
      sim.poisonAnnounceT = 1.9;
    }
    sim.rowSeq += 1;
    sim.lastSafeLane = safeLane;
    sim.pending = {
      rowId: sim.rowSeq,
      safeLane,
      speed: TRAVEL_DIST / bubbleTravel(free),
      shots,
    };
    sim.pendingT = 0.72; // telegraf: boss mengejang & membentuk gelembung
  }

  function logBubble(event: string, lane: number, kind: string) {
    if (typeof window === 'undefined') return;
    const w = window as unknown as { __kebunRakaSlimeBubbles?: Array<Record<string, unknown>> };
    if (!w.__kebunRakaSlimeBubbles) w.__kebunRakaSlimeBubbles = [];
    w.__kebunRakaSlimeBubbles.push({ t: Number(sim.t.toFixed(2)), at: Date.now(), event, lane, kind, score: sim.score.score, slashHits: sim.slashHits });
    if (w.__kebunRakaSlimeBubbles.length > 200) w.__kebunRakaSlimeBubbles.splice(0, 50);
  }

  function launchRow() {
    const row = sim.pending;
    if (!row) return;
    // Ikon gelembung kecil di HUD berdenyut sekali tiap gelembung baru
    // muncul dari mulut boss.
    if (row.shots.some((shot) => shot.kind !== 'gel')) sim.hudBubblePulseT = 0.45;
    // Pengumuman "GELEMBUNG IBU!" sekali saat gelembung ibu pertama
    // benar-benar muncul di gelombang ini (bukan saat direncanakan).
    if (mode === 'bebas' && row.shots.some((shot) => shot.kind === 'mother') && sim.motherAnnouncedWave !== sim.wave) {
      sim.motherAnnouncedWave = sim.wave;
      sim.motherAnnounceT = 1.9;
    }
    for (const shot of row.shots) logBubble('spawn', shot.lane, shot.kind);
    for (const shot of row.shots) {
      const x = LANE_X[shot.lane] ?? 0;
      if (shot.kind === 'gel') {
        sim.gels.push({
          id: sim.nextId++,
          lane: shot.lane,
          rowId: row.rowId,
          safeLane: row.safeLane,
          x,
          z: SPAWN_Z,
          speed: row.speed * 1.08,
          spawnT: sim.t,
          deflected: false,
        });
      } else {
        sim.bubbles.push({
          id: sim.nextId++,
          lane: shot.lane,
          rowId: row.rowId,
          safeLane: row.safeLane,
          x,
          z: SPAWN_Z,
          variant: shot.kind,
          speed: row.speed,
          spawnT: sim.t,
          small: false,
          pop: 0,
          // Kombo 10 tercapai: gelembung pertama yang keluar sesudahnya
          // berkilau emas sebentar saat muncul (bukan jenis baru).
          goldT: sim.goldNextArmed ? 1.0 : 0,
          pulsePhase: sim.phase * 1.8, // sefase detak boss saat berangkat
        });
        if (sim.goldNextArmed) sim.goldNextArmed = false;
      }
    }
    sim.pending = null;
    sim.pendingT = 0;
  }

  function step(dt: number) {
    sim.t += dt;
    tickRewards(sim.core, dt);
    sim.score.doubleActive = sim.core.doubleT > 0;
    const free = mode === 'bebas';
    const enraged = free ? sim.wave >= 3 : isEnraged(sim.boss);
    if (enraged && !sim.enrageAnnounced) {
      sim.enrageAnnounced = true;
      playSfx('roar');
      emitScreenFx('enrage');
      sim.message = 'Slime Besar MARAH! Gelembung berduri makin sering — ikuti jalur hijau!';
      sim.messageT = 2.6;
    }
    sim.slashCd = Math.max(0, sim.slashCd - dt);
    sim.hitRecoilT = Math.max(0, sim.hitRecoilT - dt);
    sim.missWindT = Math.max(0, sim.missWindT - dt);
    sim.hurtT = Math.max(0, sim.hurtT - dt);
    sim.hitFlashT = Math.max(0, sim.hitFlashT - dt);
    sim.bossReactT = Math.max(0, sim.bossReactT - dt);
    sim.bossBlinkT = Math.max(0, sim.bossBlinkT - dt);
    sim.bossLaughT = Math.max(0, sim.bossLaughT - dt);
    sim.waveAnnounceT = Math.max(0, sim.waveAnnounceT - dt);
    sim.comboFlashT = Math.max(0, sim.comboFlashT - dt);
    sim.comboSmileT = Math.max(0, sim.comboSmileT - dt);
    sim.scoreMilestoneT = Math.max(0, sim.scoreMilestoneT - dt);
    if (sim.bossBurpT >= 0) { sim.bossBurpT += dt; if (sim.bossBurpT >= 1.5) sim.bossBurpT = -1; }
    if (sim.rewardPopFx) { sim.rewardPopFx.t += dt; if (sim.rewardPopFx.t >= 1.35) sim.rewardPopFx = null; }
    // Skor melewati kelipatan 1000: teks kecil melayang di atas arena.
    const milestone = Math.floor(sim.score.score / 1000);
    if (milestone > sim.lastScoreMilestone) {
      sim.lastScoreMilestone = milestone;
      sim.scoreMilestoneN = milestone * 1000;
      sim.scoreMilestoneT = 1.8;
    }
    sim.messageT = Math.max(0, sim.messageT - dt);
    if (sim.messageT === 0) sim.message = '';
    if (sim.waveFxT > 0) sim.waveFxT = Math.min(1, sim.waveFxT + dt * 1.8);
    if (sim.waveFxT >= 1) sim.waveFxT = 0;
    if (sim.slashT >= 0) {
      const prevSlashT = sim.slashT;
      sim.slashT += dt;
      // Busur aktif selama pose tengah ditahan: target yang baru masuk
      // jangkauan di tengah ayunan ikut tertebas (bidikan otomatis).
      if (sim.slashT < SLASH_HOLD_END) resolveSlashHits();
      if (prevSlashT < SLASH_HOLD_END && sim.slashT >= SLASH_HOLD_END && !sim.slashConnected) {
        // Tebasan meleset tidak menghapus Power-Up yang sudah terkumpul.
        sim.popStreak = 0;
        sim.comboCount = 0; sim.comboLane = -9; sim.comboT = 0; // bilah kombo HUD mengosong saat meleset
        sim.missWindT = 0.45;
      }
      if (sim.slashT >= SLASH_TOTAL) sim.slashT = -1;
      if (typeof window !== 'undefined') {
        (window as unknown as { __kebunRakaSickle?: Record<string, unknown> }).__kebunRakaSickle = {
          t: Number(sim.t.toFixed(2)),
          slashT: Number(sim.slashT.toFixed(3)),
          swing: Number(slashSwing(sim.slashT).toFixed(3)),
          aimDir: Number(sim.aimDir.toFixed(2)),
          slashHits: sim.slashHits,
          score: sim.score.score,
        };
      }
    }
    sim.gelOnShovelT = Math.max(0, sim.gelOnShovelT - dt);
    sim.comboT = Math.max(0, sim.comboT - dt);
    sim.slideDustT = Math.max(0, sim.slideDustT - dt);
    sim.poisonAnnounceT = Math.max(0, sim.poisonAnnounceT - dt);
    sim.motherAnnounceT = Math.max(0, sim.motherAnnounceT - dt);
    sim.poisonShovelGlowT = Math.max(0, sim.poisonShovelGlowT - dt);
    sim.noseCoverT = Math.max(0, sim.noseCoverT - dt);
    if (sim.warmupT >= 0) { sim.warmupT += dt; if (sim.warmupT >= 1.4) sim.warmupT = -1; }
    if (sim.faceSplashT >= 0) { sim.faceSplashT += dt; if (sim.faceSplashT >= 1.35) sim.faceSplashT = -1; }
    if (sim.waveDoneT >= 0) { sim.waveDoneT += dt; if (sim.waveDoneT >= 1.7) { sim.waveDoneT = -1; sim.floorStains = []; } } // noda lantai memudar penuh antar gelombang
    if (sim.faceWipeT >= 0) { sim.faceWipeT += dt; if (sim.faceWipeT >= 0.95) sim.faceWipeT = -1; }
    sim.faceWipeCooldown = Math.max(0, sim.faceWipeCooldown - dt);
    sim.shovelSpinT = Math.max(0, sim.shovelSpinT - dt);
    sim.bossNodT = Math.max(0, sim.bossNodT - dt);
    sim.hudBubblePulseT = Math.max(0, sim.hudBubblePulseT - dt);
    sim.breathEyesT = Math.max(0, sim.breathEyesT - dt);
    sim.shovelMintGlowT = Math.max(0, sim.shovelMintGlowT - dt);
    sim.poisonWarnT = Math.max(0, sim.poisonWarnT - dt);
    // Gelombang hampir selesai: boss menghela napas lega dan mengusap
    // dahi sekali dengan tangan gel (sekali per gelombang, timing tetap).
    if (free && sim.wavePops >= sim.waveQuota - 2 && sim.wavePops < sim.waveQuota && sim.bossReliefWave !== sim.wave) {
      sim.bossReliefWave = sim.wave;
      sim.bossReliefT = 0;
    }
    if (sim.bossReliefT >= 0) { sim.bossReliefT += dt; if (sim.bossReliefT >= 1.5) sim.bossReliefT = -1; }
    // Boss diam: sesekali meniup gelembung sabun hiasan dari mulut
    // (bukan gelembung permainan: tanpa hitbox, tanpa skor).
    if (sim.bossSoapT >= 0) {
      sim.bossSoapT += dt;
      if (sim.bossSoapT >= 2.3) { sim.bossSoapT = -1; sim.bossSoapCooldown = 5 + Math.random() * 3; }
    } else if (sim.pending === null) {
      sim.bossSoapCooldown -= dt;
      if (sim.bossSoapCooldown <= 0) sim.bossSoapT = 0;
    }
    // Tetesan gel langit-langit sesekali jatuh tepat ke kepala boss.
    if (sim.bossDripT >= 0) {
      sim.bossDripT += dt;
      if (sim.bossDripT >= 1.6) { sim.bossDripT = -1; sim.bossDripCooldown = 6 + Math.random() * 4; }
    } else {
      sim.bossDripCooldown -= dt;
      if (sim.bossDripCooldown <= 0) sim.bossDripT = 0;
    }
    for (const wm of sim.wetMarks) wm.t += dt;
    sim.wetMarks = sim.wetMarks.filter((wm) => wm.t < 1.7);
    for (const fp of sim.footprints) fp.t += dt;
    sim.footprints = sim.footprints.filter((fp) => fp.t < 1.8);
    for (const st of sim.floorStains) st.t += dt;
    if (!free) sim.floorStains = sim.floorStains.filter((st) => st.t < 14); // mode cerita tanpa gelombang: memudar pelan sendiri
    for (const pd of sim.puddles) pd.t += dt;
    // Genangan yang selesai menguap meninggalkan kilau basah samar di
    // lantai sebentar sebelum hilang sepenuhnya.
    for (const pd of sim.puddles) {
      if (pd.t >= puddleLife(pd, free)) sim.wetMarks.push({ x: pd.x, z: pd.z, t: 0, mother: pd.mother });
    }
    if (sim.wetMarks.length > 8) sim.wetMarks.splice(0, sim.wetMarks.length - 8);
    sim.puddles = sim.puddles.filter((pd) => pd.t < puddleLife(pd, free));
    for (const e of sim.effects) e.t += dt;
    sim.effects = sim.effects.filter((e) => e.t < 1.4);

    // Pindah jalur: usap kiri/kanan atau panah/A-D. Kamera dan sabit
    // bergeser menyamping mengikuti jalur aktif dengan animasi mulus.
    const prevLane = sim.lane;
    if (drainEvents(input.current, ['ArrowLeft', 'KeyA', 'SwipeLeft'])) sim.lane = Math.max(-1, sim.lane - 1);
    if (drainEvents(input.current, ['ArrowRight', 'KeyD', 'SwipeRight'])) sim.lane = Math.min(1, sim.lane + 1);
    if (sim.lane !== prevLane) {
      // Dua pindah jalur cepat berturut-turut: sekop berputar kecil
      // sekali di tangan sebagai gaya (visual saja).
      if (sim.t - sim.lastLaneChangeT <= 0.7) sim.shovelSpinT = 0.55;
      sim.lastLaneChangeT = sim.t;
    }
    if (sim.lane !== prevLane) {
      // Jejak kaki basah samar tertinggal sebentar di lantai jalur yang
      // ditinggalkan dan di jalur tujuan, lalu menguap (visual saja).
      const fromX = LANE_X[prevLane + 1] ?? 0;
      const toX = LANE_X[sim.lane + 1] ?? 0;
      const dir = sim.lane > prevLane ? 1 : -1;
      sim.footprints.push(
        { x: fromX - 0.16, z: RAKA_Z - 0.28, t: 0, rot: dir * 0.35 },
        { x: fromX + dir * 0.55, z: RAKA_Z - 0.12, t: -0.14, rot: dir * 0.35 },
        { x: toX - dir * 0.3, z: RAKA_Z - 0.24, t: -0.26, rot: dir * 0.2 },
        { x: toX + 0.16, z: RAKA_Z + 0.02, t: -0.36, rot: dir * 0.12 },
      );
      if (sim.footprints.length > 12) sim.footprints.splice(0, sim.footprints.length - 12);
    }
    const laneTarget = LANE_X[sim.lane + 1] ?? 0;
    // Geser jalur 0,3 dtk easing masuk-keluar (keputusan rasa pemain):
    // kamera + sabit meluncur terbaca, bukan menyentak.
    retargetLaneSlide(sim.slide, sim.rakaX, laneTarget);
    const slid = advanceLaneSlide(sim.slide, dt, sim.core.speedT > 0 ? 0.22 : 0.3);
    sim.rakaX = slid.x;
    sim.lean01 = slid.lean01;
    sim.moving = slid.moving;
    if (sim.wasMoving && !sim.moving) sim.slideDustT = 0.55; // debu pendaratan
    sim.wasMoving = sim.moving;

    // Reaksi diam Raka: sesekali menyeka keringat hanya saat tidak ada
    // gelembung di jalurnya; sebaliknya genggaman sekop mengerat halus
    // mengikuti gelembung terdekat yang mendekat di jalur aktif.
    const laneBubbleZ = sim.bubbles
      .filter((b) => b.pop === 0 && b.lane === sim.lane + 1)
      .reduce((max, b) => Math.max(max, b.z), -Infinity);
    const gripTarget = laneBubbleZ === -Infinity ? 0 : smooth01((laneBubbleZ + 5) / 7.85);
    // Diam di jalur kosong: sesudah ~1,2 dtk sekop disandarkan sebentar
    // ke lantai lalu diangkat lagi (pose di render); bergerak/mengayun
    // atau ada gelembung sejalur langsung membatalkannya.
    if (!sim.moving && sim.slashT < 0 && laneBubbleZ === -Infinity) sim.idleEmptyT += dt;
    else sim.idleEmptyT = 0;
    sim.grip01 += (gripTarget - sim.grip01) * Math.min(1, dt * 7);
    if (sim.wipeT >= 0) {
      sim.wipeT += dt;
      if (sim.wipeT >= 1.15) {
        sim.wipeT = -1;
        sim.wipeCooldown = 5.5 + Math.random() * 3;
      }
    } else {
      sim.wipeCooldown -= dt;
      if (sim.wipeCooldown <= 0 && laneBubbleZ === -Infinity && sim.slashT < 0 && !sim.moving) {
        sim.wipeT = 0;
      }
    }

    // Tebas: ketuk/gesek di arena atau J. Selama jari menahan dan ada
    // gelembung/bola gel di jangkauan sabit, tebasan berlanjut (cooldown).
    const activeLaneX = LANE_X[sim.lane + 1] ?? 0;
    const targetInRange =
      sim.bubbles.some((b) => b.pop === 0 && b.variant !== 'spiked' && b.z > SLASH_Z_MIN && b.z < SLASH_Z_MAX && Math.abs(b.x - activeLaneX) <= SLASH_X_RANGE) ||
      sim.gels.some((g) => !g.deflected && g.z > SLASH_Z_MIN && g.z < SLASH_Z_MAX && Math.abs(g.x - activeLaneX) <= SLASH_X_RANGE);
    if (
      drainEvents(input.current, ['KeyJ', 'PointerDown', 'Tap']) ||
      (input.current.pointer.down && targetInRange)
    ) {
      doSlash();
    }
    if (drainEvents(input.current, ['Space', 'KeyQ', 'DoubleTap'])) doSpecial();

    // Semua tembakan direncanakan sebagai baris dari mulut boss. Tidak ada
    // gelembung/gel yang muncul di tengah arena atau dekat pemain.
    if (sim.pending) {
      sim.pendingT -= dt;
      if (sim.pendingT <= 0) {
        launchRow();
        const baseInterval = Math.max(1.05, 1.65 - (free ? (sim.wave - 1) * 0.07 : 0) - (enraged ? 0.15 : 0));
        sim.bubbleTimer = baseInterval * (0.92 + Math.random() * 0.16);
      }
    } else {
      sim.bubbleTimer -= dt;
      if (sim.bubbleTimer <= 0) planRow(free, enraged);
    }

    // Gerak gelembung & gel.
    for (const b of sim.bubbles) {
      if (b.pop > 0) {
        b.pop = Math.min(1, b.pop + dt * 2.4);
        continue;
      }
      b.z += b.speed * dt;
      // Denyut mengikuti detak boss; makin dekat ujung jalur makin cepat
      // (visual saja, kecepatan dan timing gelembung tetap).
      b.pulsePhase += dt * 1.8 * (1 + Math.max(0, Math.min(1, (b.z - SPAWN_Z) / (RAKA_Z - SPAWN_Z))) ** 2 * 1.7);
      if (b.goldT && b.goldT > 0) b.goldT = Math.max(0, b.goldT - dt);
      if (b.dripHitT && b.dripHitT > 0) b.dripHitT = Math.max(0, b.dripHitT - dt);
      // Tetesan gel langit-langit jatuh tepat di atas gelembung yang
      // sedang melayang: gelembung bergoyang dan meregang sesaat.
      if (!b.dripHitT) {
        const prog = Math.max(0, Math.min(1, (b.z - SPAWN_Z) / (RAKA_Z - SPAWN_Z)));
        const topY = 1.05 + Math.max(0, 1 - prog / 0.18) * 1.0 + 0.55;
        CEILING_DRIPS.forEach(([dx, dz], di) => {
          if (b.dripHitT) return;
          if (Math.abs(dx - b.x) > 0.5 || Math.abs(dz - b.z) > 0.55) return;
          const cyc = (sim.phase * (0.13 + di * 0.014) + di * 0.23) % 1;
          if (cyc >= 0.58) return;
          const fall01 = Math.min(1, cyc / 0.58);
          const dripY = 6.15 - fall01 * fall01 * 5.92;
          if (Math.abs(dripY - topY) < 0.38) b.dripHitT = 0.5;
        });
      }
      // Gelembung beracun mendekat: Raka menutup hidung sebentar
      // dengan lengan (sekali per gelembung, murni visual).
      // Gelembung beracun mendekati ujung jalur: pengumuman
      // HATI-HATI, RACUN! sekali per gelembung beracun.
      if (b.variant === 'spiked' && b.z > 0.9 && !b.poisonWarned) {
        b.poisonWarned = true;
        sim.poisonWarnT = 1.4;
      }
      if (free && b.variant === 'spiked' && b.z > -3.5 && sim.noseCoverBubbleId !== b.id && sim.noseCoverT <= 0) {
        sim.noseCoverBubbleId = b.id;
        sim.noseCoverT = 1.0;
      }
      if (b.z >= RAKA_Z + 0.2) {
        // Pecah sendiri tetap terlihat berlapis, bukan lenyap seketika;
        // akibat mainnya (termasuk luka bila sejalur) tidak berubah.
        b.pop = 0.001;
        b.escaped = true; // memercik di ujung lantai + noda gel kecil
        sim.waveEscapes += 1; // penghitung sisa HUD berkurang tiap gelembung lolos
        if (b.variant === 'spiked' && Math.abs(b.x - sim.rakaX) < 2.6) sim.breathEyesT = 0.9;
        sim.bossLaughT = 0.95; // boss bergoyang seperti tertawa sebentar
        sim.bossNodT = 0.9; // boss menoleh ke arahnya dan mengangguk kecil puas
        sim.bossNodDir = Math.sign(b.x);
        sim.puddles.push({ x: b.x, z: b.z, t: 0, mother: b.variant === 'mother', escape: true, poison: b.variant === 'spiked' });
        if (sim.puddles.length > 8) sim.puddles.splice(0, sim.puddles.length - 8);
        sim.floorStains.push({ x: b.x, z: RAKA_Z + 0.1, t: 0, r: b.variant === 'mother' ? 0.55 : 0.38, mother: b.variant === 'mother', poison: b.variant === 'spiked' });
        if (sim.floorStains.length > 26) sim.floorStains.splice(0, sim.floorStains.length - 26);
        sim.comboCount = 0; sim.comboLane = -9; sim.comboT = 0; // bilah kombo HUD mengosong saat gelembung lolos
        logBubble('tiba', b.lane, b.variant);
        sim.lastArrival = `Gelembung tiba terakhir: jalur ${b.lane + 1} berangkat t=${fmtDtk(b.spawnT)} tiba t=${fmtDtk(sim.t)} tempuh ${fmtDtk(sim.t - b.spawnT)}`;
        if (free && b.variant === 'spiked' && Math.abs(b.x - sim.rakaX) < 1.6) sim.poisonShovelGlowT = 1.1;
        if (Math.abs(b.x - sim.rakaX) < 0.85) hurt(b.variant === 'spiked');
      }
    }
    sim.bubbles = sim.bubbles.filter((b) => b.pop < 1);
    for (const g of sim.gels) {
      if (g.deflected) {
        g.z -= 17 * dt;
        if (g.z <= SPAWN_Z + 0.15) {
          g.z = -999;
          if (mode === 'cerita') {
            damageBoss(sim.boss, 55); // Pantulan Bola Gel Padat: 55 HP
            sim.hitFlashT = 0.18;
            playSfx('hit');
            emitJuice({ x: g.x, y: 3.8, z: BOSS_Z + 2.6, text: '-55', kind: 'gel', color: '#a5f3fc' });
          }
        }
      } else {
        g.z += g.speed * dt;
        if (g.z >= RAKA_Z + 0.15) {
          g.z = -999;
          if (Math.abs(g.x - sim.rakaX) < 0.85) hurt(false);
        }
      }
    }
    sim.gels = sim.gels.filter((g) => g.z > -100);

    // Bola Hadiah mengalir di satu jalur dari boss; tebas/diambil sejalur,
    // melewatkannya tidak menghukum apa pun.
    if (!sim.reward) {
      sim.rewardTimer -= dt;
      if (sim.rewardTimer <= 0) {
        // Pertama dijamin jalur tengah agar mudah diambil; berikutnya acak.
        const lane = sim.firstRewardDone ? Math.floor(Math.random() * 3) : 1;
        sim.firstRewardDone = true;
        sim.reward = { kind: nextRewardKind(), lane, x: LANE_X[lane] ?? 0, z: SPAWN_Z };
        noteRewardSpawn('slime', sim.t);
        sim.message = 'Bola Hadiah meluncur dari boss — ambil di jalurnya!';
        sim.messageT = 2.2;
      }
    } else {
      sim.reward.z += (TRAVEL_DIST / 3.9) * dt;
      if (sim.reward.z >= RAKA_Z + 0.2) {
        if (Math.abs(sim.reward.x - sim.rakaX) < 0.9) {
          grantReward(sim.core, sim.reward.kind, { x: sim.reward.x, y: 1, z: sim.reward.z });
          sim.rewardPopFx = { x: sim.reward.x, z: sim.reward.z, t: 0 };
        }
        sim.reward = null;
        sim.rewardTimer = nextRewardDelay();
      }
    }

    // Gelombang mode bebas.
    if (free && sim.wavePops >= sim.waveQuota) {
      const bonus = 150 * sim.wave;
      sim.score.score += bonus * rewardScoreMultiplier(sim.core);
      sim.wave += 1;
      sim.wavePops = 0;
      sim.waveEscapes = 0;
      sim.waveQuota = Math.round((8 + sim.wave * 2) * waveScale(sim.wave).density);
      sim.message = `Gelombang ${sim.wave - 1} selesai! Bonus +${bonus}. Gelombang ${sim.wave} lebih cepat!`;
      sim.messageT = 2.6;
      playSfx('wave');
      sim.waveAnnounceN = sim.wave;
      sim.waveAnnounceT = 1.9; // teks kecil GELOMBANG N melayang di atas arena
      sim.waveDoneT = 0; // perayaan antar gelombang + boss menguap/menggosok mata (timing tetap)
      sim.bossBurpT = 0; // awal gelombang baru: boss menelan gelembung kecil lalu bersendawa (visual saja)
      sim.warmupT = 0; // pemanasan gelombang baru: mengembang-mengempis dua kali (timing tetap)
    }

    // Akhir sesi.
    if (mode === 'cerita' && isDefeated(sim.boss)) finish('won');
    else if (sim.core.hearts <= 0) finish('lost');
  }

  function finish(kind: 'won' | 'lost') {
    if (sim.ended) return;
    playSfx(kind === 'won' ? 'win' : 'lose');
    sim.ended = true;
    sim.status = kind === 'won' ? 'won' : 'lost';
    if (kind === 'won') {
      // Animasi boss kalah dulu (mengempis, gelembung kecil pecah satu
      // per satu, genangan besar menguap); hasil dikirim sesudahnya
      // dari useFrame. Gelembung tersisa ikut pecah, telegraf berhenti.
      sim.defeatT = 0;
      sim.pending = null;
      sim.pendingT = 0;
      sim.wipeT = -1;
      for (const b of sim.bubbles) if (b.pop === 0) b.pop = 0.001;
      sim.message = 'Slime Besar kalah! Badannya mengempis dan meleleh jadi genangan gel…';
      sim.messageT = DEFEAT_TOTAL;
      return;
    }
    sendResult(kind);
  }

  function sendResult(kind: 'won' | 'lost') {
    const free = mode === 'bebas';
    onEnd({
      gameId: 'slime',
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
    const travel = (speed: number) => (RAKA_Z + 0.2 - SPAWN_Z) / speed;
    const shots = [
      ...sim.bubbles.filter((b) => b.pop === 0).map((b) => ({ id: b.id, lane: b.lane, kind: b.variant as string, z: b.z, spawnT: b.spawnT, speed: b.speed })),
      ...sim.gels.filter((g) => !g.deflected).map((g) => ({ id: g.id, lane: g.lane, kind: 'gel', z: g.z, spawnT: g.spawnT, speed: g.speed })),
    ].sort((a, b) => b.z - a.z).slice(0, 6);
    publishDebug('slime', sim.t, [
      `Sekop: ${sim.slashT >= 0 ? `mengayun t=${sim.slashT.toFixed(2)}/0.95 swing=${slashSwing(sim.slashT).toFixed(2)}` : 'diam'} · jalur Raka ${sim.lane + 2} · ayunan kena ${sim.slashHits}`,
      ...(shots.length
        ? shots.map((sh) => `Gelembung #${sh.id} ${sh.kind} jalur ${sh.lane + 1}: berangkat t=${fmtDtk(sh.spawnT)} tiba t=${fmtDtk(sh.spawnT + travel(sh.speed))} tempuh ${fmtDtk(travel(sh.speed))} sisa ${fmtDtk(Math.max(0, sh.spawnT + travel(sh.speed) - sim.t))}`)
        : ['Gelembung aktif: tidak ada']),
      sim.lastArrival || 'Gelembung tiba terakhir: —',
      sim.reward ? `Bola Hadiah aktif: jalur ${sim.reward.lane + 1} z=${sim.reward.z.toFixed(1)}` : 'Bola Hadiah aktif: —',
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
      specialLabel: 'Jurus: Tebasan Pusaran Angin',
      score: sim.score.score,
      multiplier: Math.min(5, 1 + Math.floor(sim.score.streak / 4)),
      streak: sim.score.streak,
      wave: sim.wave,
      elapsed: Math.floor(sim.t),
      rewardLabel: rewardHudLabel(sim.core),
      message: sim.message,
      subInfo: free
        ? `Hijau aman • merah berduri • ${sim.wavePops}/${sim.waveQuota} • Tanpa batas waktu`
        : `Hijau aman • merah berduri • Gelembung 10 HP • Pantulan gel 55 HP`,
    };
    const json = JSON.stringify(hud);
    if (json !== hudJson.current) {
      hudJson.current = json;
      onHud(hud);
    }
  }

  const free = mode === 'bebas';
  const enraged = free ? sim.wave >= 3 : isEnraged(sim.boss);
  const visual = bossVisualState(sim.boss, {
    hitFlash: sim.hitFlashT > 0,
    attacking: sim.pending !== null && sim.status === 'playing',
  });
  const activeHazards = [
    ...sim.bubbles.filter((b) => b.pop === 0).map((b) => ({ lane: b.lane, rowId: b.rowId, safeLane: b.safeLane, kind: b.variant as ShotKind })),
    ...sim.gels.filter((g) => !g.deflected).map((g) => ({ lane: g.lane, rowId: g.rowId, safeLane: g.safeLane, kind: 'gel' as ShotKind })),
  ];
  const nextRowId = activeHazards.length > 0 ? Math.min(...activeHazards.map((h) => h.rowId)) : sim.pending?.rowId;
  const nextHazards =
    nextRowId === undefined
      ? []
      : activeHazards.length > 0
        ? activeHazards.filter((h) => h.rowId === nextRowId)
        : (sim.pending?.shots.map((shot) => ({ lane: shot.lane, rowId: nextRowId, safeLane: sim.pending?.safeLane ?? 1, kind: shot.kind })) ?? []);
  const safeLane = nextHazards[0]?.safeLane ?? sim.pending?.safeLane ?? sim.lane + 1;
  const dangerByLane = new Map<number, ShotKind>();
  for (const h of nextHazards) {
    const prev = dangerByLane.get(h.lane);
    if (!prev || h.kind === 'spiked') dangerByLane.set(h.lane, h.kind);
  }
  // Telegraf boss: gelembung mengembang 0,4 detik di mulut sambil
  // berdenyut sebelum meluncur; mulut membuka & badan mencondong.
  const pendingElapsed = sim.pending ? 0.72 - sim.pendingT : 0;
  const pendingGrowth = sim.pending ? smooth01(Math.min(1, pendingElapsed / 0.4)) : 0;
  const telegraph01 = sim.pending ? smooth01(Math.min(1, pendingElapsed / 0.45)) : 0;
  const pendingPulse = 1 + Math.sin(sim.phase * 14) * 0.07 * pendingGrowth;
  const swing = slashSwing(sim.slashT);
  const slashArc01 = Math.max(0, Math.min(1, (swing + 0.15) / 0.95));
  const slashHeld = sim.slashT >= 0.14 && sim.slashT < SLASH_HOLD_END;
  const bossReact01 = Math.max(0, Math.min(1, sim.bossReactT / 0.5));
  // Kedip cepat sekali sesudah gelembung ditebas; goyang tertawa saat
  // gelembung lolos. Keduanya murni visual.
  const bossBlink01 = sim.bossBlinkT > 0 ? Math.sin((1 - sim.bossBlinkT / 0.3) * Math.PI) : 0;
  const bossLaugh01 = sim.bossLaughT > 0 ? Math.sin((1 - sim.bossLaughT / 0.95) * Math.PI) : 0;
  const comboFlash01 = Math.max(0, Math.min(1, sim.comboFlashT / 0.7));
  // Gelembung sangat dekat di jalur aktif: Raka menahan napas (dada
  // berhenti bergerak) dan tepi jalur aktif berdenyut merah muda lembut
  // sebagai peringatan jarak — murni visual, kecepatan tetap.
  const nearestCloseZ = sim.bubbles
    .filter((b) => b.pop === 0 && b.lane === sim.lane + 1)
    .reduce((max, b) => Math.max(max, b.z), -Infinity);
  const breathHold = nearestCloseZ > 0.55 && sim.status === 'playing';
  const laneWarn01 = breathHold ? 0.5 + 0.5 * Math.sin(sim.phase * 4.2) : 0;
  // Antisipasi Raka: gelembung mendekati ujung jalur aktif, Raka
  // menunduk sedikit bersiap (kamera + tangan + dada turun, visual saja).
  const anticipate01 = sim.status === 'playing' && nearestCloseZ > -Infinity
    ? smooth01((nearestCloseZ + 1.2) / 3.9) : 0;
  // Boss di antara gelombang: mengempis sedikit dan menghela napas,
  // badan mengendur sebentar (timing gelombang tetap).
  const sigh01 = free && sim.waveDoneT >= 0 && sim.status === 'playing'
    ? Math.sin(clamp01(sim.waveDoneT / 1.7) * Math.PI) : 0;
  // Perayaan antar gelombang: Raka mengangkat sekop tinggi sambil
  // tersenyum sebentar (visual saja, timing gelombang tetap sama).
  const celebrate01 = free && sim.waveDoneT >= 0 && sim.slashT < 0 && sim.status === 'playing'
    ? Math.sin(clamp01(sim.waveDoneT / 1.4) * Math.PI)
    : 0;
  // Boss menoleh + mengangguk kecil puas saat gelembung lolos.
  const bossNod01 = sim.bossNodT > 0 && sim.status === 'playing'
    ? Math.sin(clamp01(1 - sim.bossNodT / 0.9) * Math.PI)
    : 0;
  const comboSmile01 = Math.max(clamp01(sim.comboSmileT / 1.3), celebrate01);
  const goldStrong = sim.comboCount >= 7 && sim.comboT > 0 ? 1.7 : 1; // kilau emas lebih terang di kombo 7+
  // Lidah gel boss: sesekali menjulur saat diam; bergetar sebentar
  // sesudah gelembungnya ditebas (bossReact01).
  const tongueCycle = (sim.phase % 5.4) / 5.4;
  const tongueIdle01 = bossIdleTongue(sim) ? Math.sin(clamp01(tongueCycle / 0.22) * Math.PI) : 0;
  const tongue01 = Math.max(tongueIdle01, bossReact01 * 0.55);
  const tongueTremble = Math.sin(sim.phase * 46) * 0.09 * bossReact01;

  // Fase nyawa rendah HANYA mode cerita: membaca HP boss yang
  // sebenarnya. Intensitas naik halus di bawah 30% HP. Di mode bebas
  // boss tidak punya HP yang berkurang, jadi keadaan ini tidak pernah
  // diklaim dari progres gelombang.
  const bossHpRatio = CFG.bossMaxHp > 0 ? sim.boss.hp / CFG.bossMaxHp : 1;
  const lowHp01 = !free && sim.status === 'playing' && bossHpRatio <= 0.3
    ? Math.max(0, Math.min(1, (0.3 - bossHpRatio) / 0.3))
    : 0;
  // Nyawa boss benar-benar rendah (khusus cerita, di bawah 15% HP):
  // badan bergetar halus terus-menerus dan gelembung yang dilepas
  // tampil sedikit lebih kecil, hanya pada kondisi ini.
  const storyVeryLowHp01 = !free && sim.status === 'playing' && bossHpRatio <= 0.15
    ? clamp01((0.15 - bossHpRatio) / 0.15)
    : 0;
  // Antisipasi ekstra selama telegraf yang sama: boss mengembang besar
  // pada paruh awal lalu mengempis sedikit sebelum gelembung lepas.
  const anticipation01 = sim.pending ? Math.max(0, Math.min(1, pendingElapsed / 0.72)) : 0;
  const anticipationSwell = sim.pending
    ? Math.sin(Math.min(1, anticipation01 / 0.72) * Math.PI) * 0.055 -
      Math.max(0, anticipation01 - 0.72) * 0.045
    : 0;
  // Gelombang hampir selesai (khusus mode bebas): kuota gelombang
  // hampir habis membuat badan boss bergetar halus — ini getaran
  // "gelombang hampir selesai", BUKAN nyawa boss rendah; boss bebas
  // tidak punya HP yang berkurang dan gelembungnya TIDAK mengecil.
  const waveNearDone01 = free && sim.status === 'playing' && sim.waveQuota > 0
    ? clamp01((sim.wavePops / sim.waveQuota - 0.8) / 0.2)
    : 0;
  // Getaran badan boss dari dua pemicu yang jujur di atas.
  const bossTremble01 = Math.max(storyVeryLowHp01, waveNearDone01);
  // Gelembung mengecil hanya saat nyawa boss cerita benar-benar rendah.
  const lowHpBubbleScale = 1 - storyVeryLowHp01 * 0.12;
  // Pemanasan awal gelombang: boss mengembang besar lalu mengempis
  // dua kali, mata berkedip sekali di tengahnya. Timing gelombang,
  // kecepatan, dan pola gelembung tidak berubah sama sekali.
  const warmup01 = free && sim.warmupT >= 0 && sim.status === 'playing' ? clamp01(sim.warmupT / 1.4) : -1;
  const warmupSwell = warmup01 >= 0
    ? (0.5 - 0.5 * Math.cos(warmup01 * Math.PI * 4)) * Math.sin(warmup01 * Math.PI) * 0.085
    : 0;
  const warmupBlink01 = warmup01 > 0.42 && warmup01 < 0.58
    ? Math.sin(((warmup01 - 0.42) / 0.16) * Math.PI)
    : 0;
  // Reaksi Raka terhadap gelembung beracun terdekat: lengan menutup
  // hidung saat mendekat, mata membesar saat sudah sangat dekat.
  const nearestPoisonZ = sim.bubbles
    .filter((b) => b.pop === 0 && b.variant === 'spiked')
    .reduce((max, b) => Math.max(max, b.z), -Infinity);
  const noseCover01 = free && sim.noseCoverT > 0 && sim.status === 'playing'
    ? Math.sin(clamp01(1 - sim.noseCoverT / 1.0) * Math.PI)
    : 0;
  const eyesWide01 = free && nearestPoisonZ > 0.8 && sim.status === 'playing'
    ? smooth01((nearestPoisonZ - 0.8) / 1.6)
    : 0;
  const poisonGlow01 = free ? clamp01(sim.poisonShovelGlowT / 1.1) : 0;
  const bossPulseRate = 1.8 + lowHp01 * 3.4;
  const bossPulseAmp = 0.016 + lowHp01 * 0.024;
  const hitRecoil01 = Math.max(0, Math.min(1, sim.hitRecoilT / 0.3));
  const missWind01 = Math.max(0, Math.min(1, sim.missWindT / 0.45));
  // AYUNAN MENYENDOK sekop: mata sekop mulai rendah di kiri-bawah,
  // lalu menyapu menyamping melengkung naik ke kanan-atas seperti
  // menyendok/menyabet gelembung sampai pecah — bukan ayunan ke
  // bawah. slashArc01: 0 ancang-ancang rendah, ~0,9 pose akhir
  // ayunan ditahan (mata sekop terangkat), lalu kembali istirahat.
  const scoopA = slashArc01;
  // Ayunan sekop tiga fase: (1) ancang-ancang 0-0,14 dtk sekop terangkat
  // sebentar, (2) menyendok ke depan 0,14-0,62 dengan jejak busur tipis,
  // (3) terangkat kembali ke pose istirahat. Waktu & wilayah kena tidak
  // berubah; hanya pose tangannya yang lebih hidup.
  const windup01 = sim.slashT >= 0 && sim.slashT < 0.14 ? Math.sin((sim.slashT / 0.14) * Math.PI) : 0;
  const scoopPhase01 = sim.slashT >= 0.14 && sim.slashT < SLASH_HOLD_END
    ? (sim.slashT - 0.14) / (SLASH_HOLD_END - 0.14) : -1;
  // Pindah jalur: kaki menapak dengan lompatan kecil di tengah geseran
  // 0,3 dtk yang sama (kamera + tangan ikut terangkat sesaat).
  const hop01 = sim.moving ? Math.sin(Math.PI * Math.min(1, sim.slide.t)) : 0;
  // Diam di jalur kosong: sekop disandarkan sebentar ke lantai lalu
  // diangkat lagi, berulang pelan selama jalur tetap kosong.
  const rest01 = sim.slashT < 0 && !sim.moving
    ? smooth01((sim.idleEmptyT - 1.2) / 0.9) * (0.5 - 0.5 * Math.cos(sim.phase * 1.05))
    : 0;
  // Diam lama di satu jalur: sekop ditancapkan sebentar ke lantai
  // lalu dicabut lagi, berulang pelan (visual saja).
  const plantCycle = sim.idleEmptyT > 3 && sim.slashT < 0 && !sim.moving
    ? (sim.idleEmptyT - 3) % 3 : -1;
  const plant01 = plantCycle >= 0 && plantCycle < 1.2
    ? Math.sin((plantCycle / 1.2) * Math.PI) : 0;
  const scoopRotZ = 1.18 - scoopA * 1.62 - sim.aimDir * scoopA * 0.18 - sim.lean01 * 0.15
    - windup01 * 0.22 + rest01 * 0.38 - celebrate01 * 0.62 + plant01 * 0.3;
  const scoopHandX = -0.02 - scoopA * 0.11 + sim.aimDir * scoopA * 0.04 - hitRecoil01 * 0.018
    + rest01 * 0.02 + celebrate01 * 0.03;
  const scoopHandY = -0.01 - anticipate01 * 0.028 + scoopA * 0.085 + (breathHold ? 0 : Math.sin(sim.phase * 2.1) * 0.006) - hitRecoil01 * 0.022
    + windup01 * 0.045 + hop01 * 0.02 - rest01 * 0.06 + celebrate01 * 0.15 - plant01 * 0.055;
  // Putaran gaya sekop sesudah dua pindah jalur cepat (sekali, visual).
  const shovelSpinAngle = sim.shovelSpinT > 0
    ? smooth01(1 - sim.shovelSpinT / 0.55) * Math.PI * 2
    : 0;
  const shovelVibration = Math.sin(sim.phase * 95) * 0.035 * hitRecoil01;
  // Busur jejak ayunan (ruang layar): segmen dari posisi awal mata
  // sekop sampai posisi sekarang, mengikuti sapuan menyamping.
  const scoopArcLen = 0.2 + scoopA * 1.05;
  const scoopArcRotZ = 2.5 - scoopArcLen;
  // Boss kalah: mengempis perlahan (0-1,9 dtk), pecah (1,9-2,25),
  // genangan besar menguap (2,25-3,6) sebelum layar hasil.
  const defeatActive = sim.status === 'won' && sim.defeatT >= 0;
  const deflate01 = defeatActive ? smooth01(sim.defeatT / 1.9) : 0;
  const bossBurst01 = defeatActive ? smooth01((sim.defeatT - 1.9) / 0.35) : 0;
  const bossEvap01 = defeatActive ? smooth01((sim.defeatT - 2.25) / 1.35) : 0;
  const pendingPoison = sim.pending?.shots.some((s) => s.kind === 'spiked') ?? false;
  // Napas boss untuk denyut gelembung saat boss diam (tanpa telegraf):
  // semua gelembung berdenyut seirama napasnya, tanpa geser fase per id.
  const bossIdle = sim.pending === null && sim.status === 'playing' && !defeatActive;
  const bossBreath = bossIdle ? Math.sin(sim.phase * (enraged ? 2.6 : 1.5)) : 0;
  // Kombo beruntun: kilau jalur aktif dari putih keemasan ke emas terang.
  const comboGlow01 = sim.comboT > 0 ? clamp01((sim.comboCount - 1) / 6) : 0;
  const comboGlowColor = mixHex('#fff3c4', '#ffd60a', comboGlow01);
  const comboRingColor = mixHex('#fef9c3', '#f59e0b', comboGlow01);
  // Seka keringat di ruang kamera, dijepit ke bingkai aman HP/tablet
  // (rumus viewmodel yang sama dengan FirstPersonView).
  const wipe01 = sim.wipeT >= 0 && sim.status === 'playing' ? clamp01(sim.wipeT / 1.15) : -1;
  const camFov = (viewportCamera as { fov?: number }).fov ?? 57;
  const camHalfH = Math.tan((camFov * Math.PI) / 360) * 0.62;
  const camAspect = viewportSize.height > 0 ? viewportSize.width / viewportSize.height : 1;
  const camHalfW = camHalfH * camAspect;
  const vmX = Math.min(0.34, camHalfW * 0.68);
  const vmY = -camHalfH * 0.88;
  const vmScale = camAspect < 0.75 ? 0.82 : 1;
  // Detail putaran 46 (visual saja): usapan dahi lega boss, gelembung
  // sabun hiasan, tetesan ke kepala boss, reaksi tahan napas Raka,
  // kilau hijau pudar sekop, sekop ditancapkan saat diam lama, dan
  // penghitung gelembung tersisa gelombang ini untuk HUD.
  const relief01 = sim.bossReliefT >= 0 && sim.status === 'playing'
    ? Math.sin(clamp01(sim.bossReliefT / 1.5) * Math.PI) : 0;
  const dripShake01 = sim.bossDripT >= 0.85 && sim.status === 'playing'
    ? Math.sin(clamp01((sim.bossDripT - 0.85) / 0.75) * Math.PI) : 0;
  const breathEyes01 = sim.breathEyesT > 0 && sim.status === 'playing'
    ? Math.sin(clamp01(1 - sim.breathEyesT / 0.9) * Math.PI) : 0;
  const chestHold = breathHold || breathEyes01 > 0.03;
  const mintGlow01 = clamp01(sim.shovelMintGlowT / 0.9);
  const waveRemaining = Math.max(0, sim.waveQuota - sim.wavePops - sim.waveEscapes);
  const wipeSweep = wipe01 >= 0 ? smooth01(wipe01) : 0;
  const wipeAbsX = (-0.52 + wipeSweep * 1.04) * camHalfW;
  const wipeAbsY = camHalfH * (0.66 + Math.sin(wipeSweep * Math.PI) * 0.08) -
    (wipe01 >= 0 ? (1 - Math.sin(wipe01 * Math.PI)) * camHalfH * 0.3 : 0);

  return (
    <group>
      <group position={[0, 0, -8]} scale={[2.4, 1, 3.4]}>
        <SwampArenaStage phase={sim.phase} pollutionLevel={defeatActive && bossEvap01 > 0.5 ? 0.12 : enraged ? 0.9 : 0.65} hidePlank hideBackground />
      </group>
      {/* Lintasan rawa panjang dari mulut boss sampai pemain */}
      <mesh position={[0, 0.035, LANE_CENTER_Z]} receiveShadow>
        <boxGeometry args={[8.3, 0.08, LANE_LENGTH + 0.55]} />
        <meshStandardMaterial color="#274e13" roughness={0.55} />
      </mesh>
      {/* Permukaan jalur: hijau = aman, merah = berduri, kuning/cyan = bahaya lain */}
      {LANE_X.map((x, i) => {
        const danger = dangerByLane.get(i);
        const isSafe = i === safeLane && !danger;
        const isActive = i === sim.lane + 1;
        const color = danger === 'spiked' ? '#ef4444' : danger === 'gel' ? '#06b6d4' : danger ? '#f59e0b' : isSafe ? '#22c55e' : '#14532d';
        const opacity = danger === 'spiked' ? 0.44 : danger ? 0.3 : isSafe ? (isActive ? 0.42 : 0.34) : 0.05;
        return (
          <mesh key={i} position={[x, 0.082, LANE_CENTER_Z]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.34, LANE_LENGTH]} />
            <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Kilau samar jalur aktif tepat di depan Raka: mengikuti posisi
          meluncurnya supaya jalur yang bisa dipukul langsung terbaca,
          tanpa menutupi warna aman/bahaya di permukaan jalur. */}
      <group position={[sim.rakaX, 0.1, 1.18]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.45, 1]}>
          <circleGeometry args={[1.08, 36]} />
          <meshBasicMaterial
            color={comboGlowColor}
            transparent
            opacity={0.1 + comboGlow01 * 0.16 + Math.sin(sim.phase * 3.2) * 0.025}
            depthWrite={false}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.5, 1]}>
          <ringGeometry args={[0.78, 0.92, 36]} />
          <meshBasicMaterial
            color={comboRingColor}
            transparent
            opacity={0.2 + comboGlow01 * 0.45 + Math.sin(sim.phase * 3.2) * 0.05}
            side={2}
            depthWrite={false}
          />
        </mesh>
      </group>
      {/* Garis tepi jalur menyala halus */}
      {[-3.75, -1.25, 1.25, 3.75].map((x, i) => (
        <mesh key={i} position={[x, 0.095, LANE_CENTER_Z]}>
          <boxGeometry args={[0.07, 0.018, LANE_LENGTH]} />
          <meshBasicMaterial color={i === 0 || i === 3 ? '#a3e635' : '#fef9c3'} transparent opacity={0.82} />
        </mesh>
      ))}
      {/* Penanda jarak di lantai */}
      {[-19, -15, -11, -7, -3, 1].map((z, i) => (
        <mesh key={i} position={[0, 0.092, z]}>
          <boxGeometry args={[7.5, 0.014, 0.06]} />
          <meshBasicMaterial color="#ecfccb" transparent opacity={0.3} depthWrite={false} />
        </mesh>
      ))}
      {/* Penanda jalur aktif pemain: bingkai kuning + chevron di dekat sabit */}
      {[-1.18, 1.18].map((dx, i) => (
        <mesh key={i} position={[(LANE_X[sim.lane + 1] ?? 0) + dx, 0.105, LANE_CENTER_Z]}>
          <boxGeometry args={[0.09 + laneWarn01 * 0.07, 0.02, LANE_LENGTH]} />
          {/* Peringatan jarak: tepi jalur aktif berdenyut merah muda
              lembut pelan saat gelembung sudah dekat dengan Raka. */}
          <meshBasicMaterial
            color={breathHold ? '#f9a8d4' : '#facc15'}
            transparent
            opacity={breathHold ? 0.45 + laneWarn01 * 0.5 : 0.95}
            depthWrite={false}
          />
        </mesh>
      ))}
      {[0, 1].map((row) => (
        <group key={row} position={[(LANE_X[sim.lane + 1] ?? 0), 0.115, 2.28 - row * 0.42]}>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.19, 0, 0]} rotation={[0, side * 0.62, 0]}>
              <boxGeometry args={[0.42, 0.025, 0.09]} />
              <meshBasicMaterial color="#fde047" transparent opacity={0.95} depthWrite={false} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Chevron hijau jalur aman bila berbeda dari jalur aktif */}
      {safeLane !== sim.lane + 1 && (
        <group position={[(LANE_X[safeLane] ?? 0), 0.112, 1.72]}>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.19, 0, 0]} rotation={[0, side * 0.62, 0]}>
              <boxGeometry args={[0.42, 0.025, 0.09]} />
              <meshBasicMaterial color="#4ade80" transparent opacity={0.95} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
      {/* Dekorasi rawa di luar jalur: alang-alang, akar bakau, teratai */}
      {[-20, -16.5, -13, -9.5, -6, -2.5, 0.5].map((z, i) => (
        <group key={i}>
          {[-4.35, 4.35].map((x, side) => (
            <group key={side} position={[x, 0, z + (side === 0 ? 0 : 0.35)]}>
              {[-0.13, 0, 0.13].map((dx, k) => (
                <mesh key={k} position={[dx, 0.34, 0]} rotation={[0, 0, dx * 1.5]} castShadow>
                  <coneGeometry args={[0.045, 0.68 + ((i + k) % 3) * 0.12, 5]} />
                  <meshStandardMaterial color={k === 1 ? '#65a30d' : '#3f6212'} roughness={1} />
                </mesh>
              ))}
              <mesh position={[side === 0 ? -0.18 : 0.18, 0.2, 0.12]} rotation={[0.35, 0, side === 0 ? 0.55 : -0.55]} castShadow>
                <cylinderGeometry args={[0.035, 0.06, 0.55, 6]} />
                <meshStandardMaterial color="#44403c" roughness={1} />
              </mesh>
            </group>
          ))}
          <mesh position={[i % 2 ? -4.1 : 4.1, 0.09, z + 0.65]} rotation={[-Math.PI / 2, 0, i]}>
            <circleGeometry args={[0.24, 18]} />
            <meshStandardMaterial color="#16a34a" roughness={0.7} />
          </mesh>
        </group>
      ))}
      {/* Tetesan gel sesekali dari langit-langit arena: jatuh, membentuk
          genangan mungil, lalu menguap tanpa memengaruhi permainan. */}
      {CEILING_DRIPS.map(([dx = 0, dz = 0], i) => {
        const cyc = (sim.phase * (0.13 + i * 0.014) + i * 0.23) % 1;
        const fall01 = Math.min(1, cyc / 0.58);
        const puddle01 = Math.max(0, Math.min(1, (cyc - 0.56) / 0.42));
        return (
          <group key={`ceiling-drip-${i}`}>
            {cyc < 0.58 && (
              <mesh
                position={[dx, 6.15 - fall01 * fall01 * 5.92, dz]}
                scale={[0.72, 1.15 + fall01 * 0.9, 0.72]}
              >
                <sphereGeometry args={[0.075, 10, 8]} />
                <meshBasicMaterial color="#86efac" transparent opacity={0.72} depthWrite={false} />
              </mesh>
            )}
            {cyc >= 0.54 && (
              <group position={[dx, 0.116, dz]}>
                <mesh rotation={[-Math.PI / 2, 0, i]} scale={[1, 1.35, 1]}>
                  <circleGeometry args={[0.12 + puddle01 * 0.24, 20]} />
                  <meshBasicMaterial
                    color="#22c55e"
                    transparent
                    opacity={0.34 * (1 - puddle01)}
                    depthWrite={false}
                  />
                </mesh>
                {puddle01 < 0.38 && (
                  <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.3, 1]}>
                    <ringGeometry args={[0.1 + puddle01 * 0.42, 0.14 + puddle01 * 0.46, 22]} />
                    <meshBasicMaterial
                      color="#bbf7d0"
                      transparent
                      opacity={0.42 * (1 - puddle01 / 0.38)}
                      side={2}
                      depthWrite={false}
                    />
                  </mesh>
                )}
                {/* Genangan mungil tetesan langit-langit memantulkan
                    kilau pelangi tipis sebelum menguap. */}
                {['#f9a8d4', '#67e8f9', '#fde68a'].map((rainbow, k) => (
                  <mesh
                    key={`drip-rainbow-${k}`}
                    position={[0, 0.004 + k * 0.002, 0]}
                    rotation={[-Math.PI / 2, 0, sim.phase * 0.4 + k * 2.1 + i]}
                    scale={[1, 1.35, 1]}
                  >
                    <ringGeometry args={[(0.12 + puddle01 * 0.24) * (0.45 + k * 0.18), (0.12 + puddle01 * 0.24) * (0.58 + k * 0.18), 22, 1, 0, 1.8]} />
                    <meshBasicMaterial color={rainbow} transparent opacity={0.3 * (1 - puddle01)} side={2} depthWrite={false} />
                  </mesh>
                ))}
              </group>
            )}
          </group>
        );
      })}
      {/* Stalaktit gel kecil menggantung di langit-langit arena,
          bergoyang sangat pelan; tetesan gel jatuh dari ujungnya
          sesekali dan memercik kecil di lantai. Murni suasana. */}
      {free && [
        [-2.8, -16, 1.25],
        [-1.6, -11, 0.85],
        [-0.4, -18, 1.4],
        [0.9, -13, 0.95],
        [2.2, -9, 0.75],
        [2.9, -17, 1.2],
        [-2.2, -7.5, 0.65],
        [1.7, -19, 1.35],
      ].map(([sx = 0, sz = 0, len = 1], i) => {
        const sway = Math.sin(sim.phase * 0.45 + i * 1.7) * 0.045;
        const dripCyc = (sim.phase * (0.09 + i * 0.011) + i * 0.31) % 1;
        const tipY = 6.45 - len;
        const fall01 = clamp01((dripCyc - 0.55) / 0.4);
        return (
          <group key={`stalactite-${i}`}>
            <group position={[sx, 6.45, sz]} rotation={[0, 0, sway]}>
              <mesh position={[0, -len / 2, 0]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[0.17 + (i % 3) * 0.035, len, 9]} />
                <meshStandardMaterial color={i % 2 ? '#15803d' : '#16a34a'} roughness={0.35} transparent opacity={0.88} />
              </mesh>
              <mesh position={[0.07, -len * 0.32, 0.05]} rotation={[Math.PI, 0, 0.12]}>
                <coneGeometry args={[0.09, len * 0.55, 8]} />
                <meshStandardMaterial color="#4ade80" roughness={0.3} transparent opacity={0.75} />
              </mesh>
              {/* Tetesan membesar di ujung sebelum jatuh */}
              {dripCyc < 0.55 && (
                <mesh position={[0, -len - 0.04, 0]} scale={[0.75, 1 + dripCyc * 0.9, 0.75]}>
                  <sphereGeometry args={[0.045 + dripCyc * 0.05, 10, 8]} />
                  <meshBasicMaterial color="#86efac" transparent opacity={0.85} depthWrite={false} />
                </mesh>
              )}
            </group>
            {dripCyc >= 0.55 && fall01 < 1 && (
              <mesh
                position={[sx + sway * -len, tipY - fall01 * fall01 * (tipY - 0.15), sz]}
                scale={[0.72, 1.2 + fall01 * 0.9, 0.72]}
              >
                <sphereGeometry args={[0.06, 10, 8]} />
                <meshBasicMaterial color="#86efac" transparent opacity={0.8} depthWrite={false} />
              </mesh>
            )}
            {fall01 >= 0.92 && (
              <mesh position={[sx, 0.117, sz]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.35, 1]}>
                <ringGeometry args={[0.06 + (fall01 - 0.92) * 1.6, 0.1 + (fall01 - 0.92) * 1.9, 20]} />
                <meshBasicMaterial color="#bbf7d0" transparent opacity={0.55 * (1 - (fall01 - 0.92) / 0.08)} side={2} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}
      {/* Lumut di dinding tepi arena: untaian menjuntai bergoyang sangat
          pelan + bercak lumut di kaki dinding, di luar jalur tebasan. */}
      {[-4.72, 4.72].map((wx, side) => (
        <group key={`moss-wall-${side}`}>
          {[-18.5, -14.5, -10.5, -6.5, -2.5, 1].map((wz, i) => (
            <group key={`moss-${i}`} position={[wx, 0, wz]}>
              <mesh position={[0, 0.55, 0]} scale={[0.32, 1.1, 1.5]}>
                <sphereGeometry args={[0.55, 12, 9]} />
                <meshStandardMaterial color={i % 2 ? '#365314' : '#3f6212'} roughness={1} />
              </mesh>
              {[-0.45, 0, 0.45].map((dz, k) => (
                <group
                  key={`strand-${k}`}
                  position={[side === 0 ? 0.16 : -0.16, 1.55, dz]}
                  rotation={[0, 0, (side === 0 ? 1 : -1) * (0.05 + Math.sin(sim.phase * 0.55 + i * 1.3 + k * 2.1) * 0.055)]}
                >
                  <mesh position={[0, -0.42, 0]}>
                    <capsuleGeometry args={[0.045, 0.78, 3, 7]} />
                    <meshStandardMaterial color={k === 1 ? '#65a30d' : '#4d7c0f'} roughness={1} />
                  </mesh>
                  <mesh position={[0, -0.88, 0]} scale={[1, 1.35, 1]}>
                    <sphereGeometry args={[0.055, 8, 7]} />
                    <meshBasicMaterial color="#86efac" transparent opacity={0.75} depthWrite={false} />
                  </mesh>
                </group>
              ))}
            </group>
          ))}
        </group>
      ))}
      {/* Suasana arena: kabut tipis di lantai bergerak sangat pelan dan
          seberkas cahaya miring dari celah langit-langit jatuh ke
          lantai, bergeser sangat pelan. Murni suasana. */}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh
          key={`floor-fog-${i}`}
          position={[
            Math.sin(sim.phase * 0.07 + i * 1.9) * 1.5,
            0.18 + (i % 2) * 0.07,
            -16 + i * 4.2,
          ]}
          scale={[2.3, 0.14, 0.85]}
        >
          <sphereGeometry args={[1, 18, 10]} />
          <meshBasicMaterial color="#dcfce7" transparent opacity={0.07 + (i % 3) * 0.015} depthWrite={false} />
        </mesh>
      ))}
      {(() => {
        const beamX = Math.sin(sim.phase * 0.05) * 1.1;
        return (
          <group>
            <mesh position={[beamX - 0.95, 3.3, -9]} rotation={[0, 0, 0.3]}>
              <cylinderGeometry args={[0.32, 1.15, 6.6, 14, 1, true]} />
              <meshBasicMaterial color="#fef9c3" transparent opacity={0.07} depthWrite={false} side={2} />
            </mesh>
            <mesh position={[beamX + 0.15, 0.119, -9]} rotation={[-Math.PI / 2, 0, 0.3]} scale={[1, 1.5, 1]}>
              <circleGeometry args={[1.05, 26]} />
              <meshBasicMaterial color="#fef9c3" transparent opacity={0.13} depthWrite={false} />
            </mesh>
          </group>
        );
      })()}
      {/* Suasana arena: bayangan awan tipis bergerak sangat pelan di
          atas lantai arena, dan lumut dinding sesekali meneteskan
          tetesan gel kecil yang jatuh membentuk riak mungil. */}
      <mesh
        position={[Math.sin(sim.phase * 0.045) * 2.2, 0.121, -8 + Math.sin(sim.phase * 0.03) * 3.2]}
        rotation={[-Math.PI / 2, 0, 0.4]}
        scale={[1.5, 1, 1]}
      >
        <circleGeometry args={[2.3, 30]} />
        <meshBasicMaterial color="#052e16" transparent opacity={0.1} depthWrite={false} />
      </mesh>
      <mesh
        position={[Math.sin(sim.phase * 0.045) * 2.2 + 1.5, 0.122, -8.7 + Math.sin(sim.phase * 0.03) * 3.2]}
        rotation={[-Math.PI / 2, 0, 0.4]}
        scale={[1.4, 1, 1]}
      >
        <circleGeometry args={[1.45, 26]} />
        <meshBasicMaterial color="#052e16" transparent opacity={0.09} depthWrite={false} />
      </mesh>
      {[[-4.45, -12.5], [4.45, -8.5], [-4.45, -4.5], [4.45, -15.5]].map(([mx = 0, mz = 0], i) => {
        const cyc = (sim.phase * (0.11 + i * 0.017) + i * 0.29) % 1;
        const fall01 = clamp01((cyc - 0.5) / 0.38);
        return (
          <group key={`moss-drip-${i}`}>
            {cyc < 0.5 && (
              <mesh position={[mx, 0.72, mz]} scale={[0.75, 1 + cyc * 0.8, 0.75]}>
                <sphereGeometry args={[0.035 + cyc * 0.045, 9, 7]} />
                <meshBasicMaterial color="#86efac" transparent opacity={0.85} depthWrite={false} />
              </mesh>
            )}
            {cyc >= 0.5 && fall01 < 1 && (
              <mesh position={[mx, 0.72 - fall01 * fall01 * 0.58, mz]} scale={[0.72, 1.25 + fall01 * 0.7, 0.72]}>
                <sphereGeometry args={[0.045, 9, 7]} />
                <meshBasicMaterial color="#86efac" transparent opacity={0.85} depthWrite={false} />
              </mesh>
            )}
            {fall01 >= 0.9 && (
              <mesh position={[mx, 0.12, mz]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.35, 1]}>
                <ringGeometry args={[0.05 + (fall01 - 0.9) * 1.1, 0.09 + (fall01 - 0.9) * 1.35, 20]} />
                <meshBasicMaterial color="#bbf7d0" transparent opacity={0.6 * (1 - (fall01 - 0.9) / 0.1)} side={2} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}
      {/* Boss raksasa sebagai latar hidup paling belakang arena */}
      <group
        position={[
          Math.sin(sim.phase * 26) * 0.22 * bossReact01
            + Math.sin(sim.phase * 38) * 0.045 * bossTremble01,
          -deflate01 * 0.12 - sigh01 * 0.14 + Math.abs(Math.sin(sim.phase * 13)) * 0.14 * bossLaugh01
            + Math.sin(sim.phase * 44) * 0.03 * bossTremble01
            - bossNod01 * 0.07,
          telegraph01 * 0.35,
        ]}
        rotation={[
          telegraph01 * 0.055 + bossNod01 * 0.045,
          // Gelembung lolos: boss menoleh ke arah jalurnya sebentar.
          // Tetesan kena kepala: boss menggeleng kecil sekali.
          sim.bossNodDir * bossNod01 * 0.13 + Math.sin(sim.phase * 30) * 0.05 * dripShake01,
          Math.sin(sim.phase * 22) * 0.035 * bossReact01 + deflate01 * 0.05
            + Math.sin(sim.phase * 26) * 0.02 * dripShake01
            + Math.sin(sim.phase * 17) * 0.032 * bossLaugh01
            + Math.sin(sim.phase * 41) * 0.012 * bossTremble01,
        ]}
        scale={[
          (1 + Math.sin(sim.phase * bossPulseRate) * bossPulseAmp + anticipationSwell + warmupSwell) *
            (1 + deflate01 * 0.22) * (1 - bossBurst01 * 0.98) * (1 + sigh01 * 0.055),
          (1 - Math.sin(sim.phase * bossPulseRate) * (bossPulseAmp + 0.004) + anticipationSwell * 1.18 + warmupSwell * 1.25) *
            (1 - deflate01 * 0.82) * (1 - bossBurst01 * 0.9) * (1 - sigh01 * 0.095),
          1,
        ]}
      >
        <SlimeMonster
          position={[0, 0.05, BOSS_Z]}
          phase={sim.phase}
          scale={8.4 * breathScale(sim.phase, enraged) * (1 + Math.sin(sim.phase * 24) * 0.02 * bossReact01)}
          combatState={defeatActive ? 'idle' : free ? (sim.status === 'lost' ? 'idle' : sim.hitFlashT > 0 ? 'hit' : enraged ? 'enraged' : visual === 'friendly' ? 'idle' : visual) : visual}
          enrageIntensity={defeatActive ? 0 : free ? (enraged ? 0.8 : 0) : enrageIntensity(sim.boss)}
          isFriendly={sim.status === 'won' && !defeatActive}
        />
        {/* Mulut membuka lebar selama telegraf melepas gelembung */}
        {telegraph01 > 0.02 && !defeatActive && (
          <group position={[0, 2.23, BOSS_Z + 3.92]}>
            {/* Gelembung beracun akan dilepas: mulut boss menghijau
                sebentar sebagai telegraf jenisnya. */}
            <mesh scale={[1.45, 0.42 + telegraph01 * 0.62, 0.18]}>
              <sphereGeometry args={[1, 24, 16]} />
              <meshBasicMaterial color={pendingPoison ? '#14532d' : '#052e16'} />
            </mesh>
            {pendingPoison && (
              <>
                <mesh position={[0, 0, 0.1]} scale={[1.15, 0.3 + telegraph01 * 0.45, 0.12]}>
                  <sphereGeometry args={[1, 24, 16]} />
                  <meshBasicMaterial
                    color="#4ade80"
                    transparent
                    opacity={0.5 + Math.sin(sim.phase * 12) * 0.22}
                    depthWrite={false}
                  />
                </mesh>
                <mesh position={[0, 0, 0.14]} scale={[1.48, 0.48 + telegraph01 * 0.6, 1]}>
                  <torusGeometry args={[1, 0.07, 8, 40]} />
                  <meshBasicMaterial
                    color="#22c55e"
                    transparent
                    opacity={0.55 + Math.sin(sim.phase * 12) * 0.25}
                    depthWrite={false}
                  />
                </mesh>
              </>
            )}
            {[-1.05, -0.55, 0, 0.55, 1.05].map((fx, i) => (
              <group key={i}>
                <mesh position={[fx, 0.34 + telegraph01 * 0.5, 0.16]} rotation={[Math.PI, 0, 0]}>
                  <coneGeometry args={[0.17, 0.42, 6]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.4} />
                </mesh>
                <mesh position={[fx, -0.34 - telegraph01 * 0.5, 0.16]}>
                  <coneGeometry args={[0.17, 0.42, 6]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.4} />
                </mesh>
              </group>
            ))}
          </group>
        )}
        {/* Pupil mengikuti jalur aktif pemain */}
        {!defeatActive && [-1.43, 1.43].map((ex, i) => (
          <mesh
            key={i}
            position={[ex + sim.lane * 0.24 + sim.bossNodDir * bossNod01 * 0.3, 4.28 - bossNod01 * 0.08, BOSS_Z + 3.78]}
            scale={[0.55, 1.5, 0.4]}
          >
            <sphereGeometry args={[0.16, 10, 8]} />
            <meshBasicMaterial color="#090d16" />
          </mesh>
        ))}
        {/* Kedip cepat kedua mata sesudah gelembungnya ditebas pemain */}
        {bossBlink01 > 0.02 && !defeatActive && [-1.43, 1.43].map((ex, i) => (
          <mesh
            key={`blink-${i}`}
            position={[ex, 4.3, BOSS_Z + 3.86]}
            scale={[0.66, 0.1 + bossBlink01 * 0.52, 0.18]}
          >
            <sphereGeometry args={[1, 18, 12]} />
            <meshBasicMaterial color="#15803d" transparent opacity={0.96} depthWrite={false} />
          </mesh>
        ))}
        {/* Pemanasan gelombang: mata berkedip sekali di tengah
            mengembang-mengempisnya boss. */}
        {warmupBlink01 > 0.02 && !defeatActive && [-1.43, 1.43].map((ex, i) => (
          <mesh
            key={`warmup-blink-${i}`}
            position={[ex, 4.3, BOSS_Z + 3.87]}
            scale={[0.66, 0.1 + warmupBlink01 * 0.52, 0.18]}
          >
            <sphereGeometry args={[1, 18, 12]} />
            <meshBasicMaterial color="#15803d" transparent opacity={0.96} depthWrite={false} />
          </mesh>
        ))}
        {/* Pipi boss mengembang sebentar sebelum melepas gelembung,
            telegraf tambahan selama pembentukan di mulut (timing tetap). */}
        {telegraph01 > 0.02 && !defeatActive && [-1, 1].map((side) => (
          <mesh
            key={`cheek-puff-${side}`}
            position={[side * (2.05 + telegraph01 * 0.22), 2.5 - telegraph01 * 0.12, BOSS_Z + 3.45]}
            scale={[0.75 + telegraph01 * 0.55, 0.6 + telegraph01 * 0.45, 0.55]}
          >
            <sphereGeometry args={[0.62, 18, 13]} />
            <meshBasicMaterial color={pendingPoison ? '#86efac' : '#4ade80'} transparent opacity={0.5 + telegraph01 * 0.4} depthWrite={false} />
          </mesh>
        ))}
        {/* Mata boss berkedip bergantian kiri-kanan saat diam. */}
        {bossIdle && !defeatActive && bossBlink01 <= 0.02 && warmupBlink01 <= 0.02 && [-1.43, 1.43].map((ex, i) => {
          const cyc = (sim.phase + i * 0.42) % 4.6;
          const altBlink01 = cyc < 0.34 ? Math.sin((cyc / 0.34) * Math.PI) : 0;
          return altBlink01 > 0.03 ? (
            <mesh
              key={`alt-blink-${i}`}
              position={[ex, 4.3, BOSS_Z + 3.87]}
              scale={[0.66, 0.08 + altBlink01 * 0.5, 0.18]}
            >
              <sphereGeometry args={[1, 18, 12]} />
              <meshBasicMaterial color="#15803d" transparent opacity={0.96} depthWrite={false} />
            </mesh>
          ) : null;
        })}
        {/* Helaan napas antar gelombang: uap gel tipis keluar dari
            mulut boss yang mengendur lalu menguap. */}
        {sigh01 > 0.05 && [0, 1, 2].map((k) => {
          const lt = clamp01((sim.waveDoneT - 0.25 - k * 0.22) / 1.1);
          return lt > 0 && lt < 1 ? (
            <mesh
              key={`sigh-vapor-${k}`}
              position={[Math.sin(k * 2.1) * 0.35 + lt * 0.3, 1.95 - lt * 0.35, BOSS_Z + 4.1 + lt * 1.1]}
              scale={[1.35, 0.65, 1]}
            >
              <sphereGeometry args={[0.22 + lt * 0.42, 13, 10]} />
              <meshBasicMaterial color="#dcfce7" transparent opacity={0.3 * sigh01 * (1 - lt)} depthWrite={false} />
            </mesh>
          ) : null;
        })}
        {/* Percikan balik menempel di wajah, boss mengusapnya dengan
            "tangan" gel yang menyapu wajah lalu kembali tenang. */}
        {sim.faceSplashT >= 0.45 && !defeatActive && (() => {
          const wipeK = clamp01((sim.faceSplashT - 0.45) / 0.9);
          const sweep = Math.sin(wipeK * Math.PI);
          const handX = -1.7 + wipeK * 3.4;
          return (
            <group>
              {[0, 1, 2, 3, 4].map((k) => (
                <mesh
                  key={`face-splat-${k}`}
                  position={[
                    Math.sin(k * 2.3) * 1.15,
                    3.55 + Math.cos(k * 1.9) * 0.55,
                    BOSS_Z + 3.92,
                  ]}
                  scale={[1.25, 0.8, 0.35]}
                >
                  <sphereGeometry args={[0.17 - k * 0.018, 11, 8]} />
                  <meshBasicMaterial color="#4ade80" transparent opacity={0.85 * (1 - wipeK)} depthWrite={false} />
                </mesh>
              ))}
              <group position={[handX, 3.62 + Math.sin(wipeK * Math.PI * 2) * 0.16, BOSS_Z + 4.08]} rotation={[0, 0, -0.5 + wipeK * 0.9]}>
                <mesh scale={[1.3, 0.85, 0.5]}>
                  <sphereGeometry args={[0.52, 16, 12]} />
                  <meshBasicMaterial color="#22c55e" transparent opacity={0.92 * sweep} depthWrite={false} />
                </mesh>
                {[-0.3, -0.1, 0.1, 0.3].map((fx, k) => (
                  <mesh key={`wipe-finger-${k}`} position={[fx, 0.42, 0.05]} rotation={[0, 0, fx * -0.7]}>
                    <capsuleGeometry args={[0.1, 0.3, 4, 9]} />
                    <meshBasicMaterial color="#16a34a" transparent opacity={0.92 * sweep} depthWrite={false} />
                  </mesh>
                ))}
                <mesh position={[-0.85, -0.55, -0.15]} rotation={[0, 0, 0.85]}>
                  <capsuleGeometry args={[0.24, 1.15, 5, 11]} />
                  <meshBasicMaterial color="#16a34a" transparent opacity={0.88 * sweep} depthWrite={false} />
                </mesh>
              </group>
            </group>
          );
        })()}
        {/* Gelombang hampir selesai: boss menghela napas lega (uap
            tipis dari mulut) dan mengusap dahi sekali dengan tangan
            gel, lalu kembali bersiap. Timing gelombang tetap. */}
        {relief01 > 0.03 && !defeatActive && (() => {
          const sweepK = clamp01((sim.bossReliefT - 0.35) / 0.85);
          const handX = -1.55 + sweepK * 3.1;
          return (
            <group>
              {[0, 1].map((k) => {
                const lt = clamp01((sim.bossReliefT - 0.1 - k * 0.25) / 1.0);
                return lt > 0 && lt < 1 ? (
                  <mesh
                    key={`relief-vapor-${k}`}
                    position={[Math.sin(k * 2.4) * 0.3 + lt * 0.35, 1.9 - lt * 0.3, BOSS_Z + 4.15 + lt * 1.0]}
                    scale={[1.35, 0.65, 1]}
                  >
                    <sphereGeometry args={[0.2 + lt * 0.4, 13, 10]} />
                    <meshBasicMaterial color="#dcfce7" transparent opacity={0.32 * relief01 * (1 - lt)} depthWrite={false} />
                  </mesh>
                ) : null;
              })}
              {sweepK > 0 && sweepK < 1 && (
                <group position={[handX, 5.12 + Math.sin(sweepK * Math.PI) * 0.14, BOSS_Z + 3.55]} rotation={[0, 0, -0.45 + sweepK * 0.8]}>
                  <mesh scale={[1.3, 0.85, 0.5]}>
                    <sphereGeometry args={[0.5, 16, 12]} />
                    <meshBasicMaterial color="#22c55e" transparent opacity={0.92 * Math.sin(sweepK * Math.PI)} depthWrite={false} />
                  </mesh>
                  {[-0.28, -0.09, 0.09, 0.28].map((fx, k) => (
                    <mesh key={`relief-finger-${k}`} position={[fx, 0.4, 0.05]} rotation={[0, 0, fx * -0.7]}>
                      <capsuleGeometry args={[0.095, 0.28, 4, 9]} />
                      <meshBasicMaterial color="#16a34a" transparent opacity={0.92 * Math.sin(sweepK * Math.PI)} depthWrite={false} />
                    </mesh>
                  ))}
                  <mesh position={[0.82, -0.62, -0.15]} rotation={[0, 0, -0.85]}>
                    <capsuleGeometry args={[0.23, 1.1, 5, 11]} />
                    <meshBasicMaterial color="#16a34a" transparent opacity={0.88 * Math.sin(sweepK * Math.PI)} depthWrite={false} />
                  </mesh>
                </group>
              )}
            </group>
          );
        })()}
        {/* Boss diam: meniup satu gelembung sabun kecil dari mulut
            yang melayang naik pelan lalu pecah dengan kilau tipis.
            Murni hiasan: bukan gelembung permainan, tanpa hitbox,
            tanpa skor. */}
        {sim.bossSoapT >= 0 && !defeatActive && (() => {
          const st = sim.bossSoapT;
          const rise01 = clamp01(st / 1.9);
          const sx = Math.sin(st * 2.2) * 0.22;
          const sy = 2.15 + rise01 * 1.55;
          const sz = BOSS_Z + 4.15 + rise01 * 0.55;
          return st < 1.9 ? (
            <group position={[sx, sy, sz]}>
              <mesh>
                <sphereGeometry args={[0.11 + rise01 * 0.17, 16, 12]} />
                <meshBasicMaterial color="#e0f2fe" transparent opacity={0.42} depthWrite={false} />
              </mesh>
              <mesh position={[-0.07, 0.09, 0.16]}>
                <sphereGeometry args={[0.045 + rise01 * 0.04, 10, 8]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthWrite={false} />
              </mesh>
              <mesh rotation={[Math.PI / 2.5, sim.phase * 1.2, 0]}>
                <torusGeometry args={[0.12 + rise01 * 0.18, 0.012, 6, 26]} />
                <meshBasicMaterial color="#f9a8d4" transparent opacity={0.55} depthWrite={false} />
              </mesh>
            </group>
          ) : (
            <group position={[sx, sy, sz]}>
              <mesh>
                <torusGeometry args={[0.24 + (st - 1.9) * 0.8, 0.016, 6, 26]} />
                <meshBasicMaterial color="#e0f2fe" transparent opacity={0.8 * (1 - (st - 1.9) / 0.4)} depthWrite={false} />
              </mesh>
              {[0, Math.PI / 2].map((rot, k) => (
                <mesh key={`soap-spark-${k}`} rotation={[0, 0, rot + st * 2]}>
                  <boxGeometry args={[0.34, 0.02, 0.008]} />
                  <meshBasicMaterial color="#ffffff" transparent opacity={0.85 * (1 - (st - 1.9) / 0.4)} depthWrite={false} />
                </mesh>
              ))}
            </group>
          );
        })()}
        {/* Mulut terbuka tertawa sebentar saat gelembung lolos ke ujung */}
        {bossLaugh01 > 0.03 && !defeatActive && telegraph01 <= 0.02 && (
          <group position={[0, 2.05, BOSS_Z + 3.95]}>
            <mesh scale={[0.85, 0.3 + bossLaugh01 * 0.42, 0.16]}>
              <sphereGeometry args={[1, 22, 14]} />
              <meshBasicMaterial color="#052e16" transparent opacity={0.92} depthWrite={false} />
            </mesh>
            <mesh position={[0, -0.12 - bossLaugh01 * 0.14, 0.08]} scale={[0.5, 0.16, 0.1]}>
              <sphereGeometry args={[1, 16, 10]} />
              <meshBasicMaterial color="#f472b6" transparent opacity={0.85} depthWrite={false} />
            </mesh>
          </group>
        )}
        {/* Lidah gel pendek: sesekali menjulur saat boss diam lalu
            ditarik kembali; bergetar sebentar saat gelembung ditebas. */}
        {tongue01 > 0.03 && !defeatActive && telegraph01 <= 0.02 && (
          <group position={[tongueTremble, 1.92, BOSS_Z + 3.95]} rotation={[0.5 - tongue01 * 0.35, 0, tongueTremble * 1.6]}>
            <mesh position={[0, -0.28 * tongue01, 0.3 * tongue01]} scale={[0.55, 1, 0.32]}>
              <capsuleGeometry args={[0.34, 0.55 * tongue01, 4, 12]} />
              <meshBasicMaterial color="#f472b6" transparent opacity={0.92} depthWrite={false} />
            </mesh>
            <mesh position={[0, -0.62 * tongue01, 0.52 * tongue01]} scale={[1, 0.7, 0.6]}>
              <sphereGeometry args={[0.2, 12, 9]} />
              <meshBasicMaterial color="#f9a8d4" transparent opacity={0.95} depthWrite={false} />
            </mesh>
            {/* Lapisan gel hijau tipis di atas lidah */}
            <mesh position={[0, -0.3 * tongue01 + 0.1, 0.34 * tongue01]} scale={[0.5, 0.9, 0.3]}>
              <capsuleGeometry args={[0.3, 0.45 * tongue01, 4, 10]} />
              <meshBasicMaterial color="#4ade80" transparent opacity={0.35} depthWrite={false} />
            </mesh>
          </group>
        )}
        {/* Di antara gelombang: boss menguap lebar sekali lalu
            menggosok mata dengan "tangan" gel sebelum gelombang
            berikutnya (timing gelombang tetap sama). */}
        {free && sim.waveDoneT >= 0 && !defeatActive && telegraph01 <= 0.02 && (() => {
          const yawn01 = Math.sin(clamp01(sim.waveDoneT / 0.85) * Math.PI);
          const rub01 = Math.sin(clamp01((sim.waveDoneT - 0.8) / 0.85) * Math.PI);
          return (
            <group>
              {yawn01 > 0.03 && (
                <group position={[0, 2.0, BOSS_Z + 3.96]}>
                  <mesh scale={[0.62 + yawn01 * 0.25, 0.2 + yawn01 * 0.62, 0.16]}>
                    <sphereGeometry args={[1, 22, 14]} />
                    <meshBasicMaterial color="#052e16" transparent opacity={0.94} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, -0.18 - yawn01 * 0.3, 0.08]} scale={[0.42, 0.14, 0.1]}>
                    <sphereGeometry args={[1, 16, 10]} />
                    <meshBasicMaterial color="#f472b6" transparent opacity={0.9} depthWrite={false} />
                  </mesh>
                  {[-1, 1].map((side) => (
                    <mesh key={`yawn-eye-${side}`} position={[side * 1.43, 2.32, 0]} scale={[0.62, 0.09 + yawn01 * 0.3, 0.16]}>
                      <sphereGeometry args={[1, 16, 10]} />
                      <meshBasicMaterial color="#15803d" transparent opacity={0.95} depthWrite={false} />
                    </mesh>
                  ))}
                </group>
              )}
              {rub01 > 0.03 && (
                <group
                  position={[
                    1.43 + Math.cos(sim.phase * 9) * 0.22 * rub01,
                    4.3 + Math.sin(sim.phase * 9) * 0.16 * rub01,
                    BOSS_Z + 4.05,
                  ]}
                  rotation={[0, 0, -0.4 + Math.sin(sim.phase * 9) * 0.25 * rub01]}
                >
                  <mesh scale={[1.25, 0.85, 0.5]}>
                    <sphereGeometry args={[0.5, 16, 12]} />
                    <meshBasicMaterial color="#22c55e" transparent opacity={0.92 * rub01} depthWrite={false} />
                  </mesh>
                  {[-0.28, -0.09, 0.09, 0.28].map((fx, k) => (
                    <mesh key={`rub-finger-${k}`} position={[fx, 0.4, 0.05]} rotation={[0, 0, fx * -0.7]}>
                      <capsuleGeometry args={[0.095, 0.28, 4, 9]} />
                      <meshBasicMaterial color="#16a34a" transparent opacity={0.92 * rub01} depthWrite={false} />
                    </mesh>
                  ))}
                  <mesh position={[0.8, -0.6, -0.15]} rotation={[0, 0, -0.85]}>
                    <capsuleGeometry args={[0.23, 1.1, 5, 11]} />
                    <meshBasicMaterial color="#16a34a" transparent opacity={0.88 * rub01} depthWrite={false} />
                  </mesh>
                </group>
              )}
            </group>
          );
        })()}
        {/* Awal gelombang baru: boss "menelan" satu gelembung kecil
            (mengecil masuk mulut) lalu bersendawa kecil — gelembung
            mungil keluar dari mulut dan pecah di udara. Visual saja. */}
        {sim.bossBurpT >= 0 && !defeatActive && (() => {
          const bt = sim.bossBurpT;
          if (bt < 0.65) {
            const k = bt / 0.65; // gelembung kecil tersedot masuk mulut
            return (
              <mesh position={[0.7 * (1 - k), 2.7 - k * 0.45, BOSS_Z + 4.9 - k * 0.85]}>
                <sphereGeometry args={[0.34 * (1 - k * 0.75), 14, 11]} />
                <meshBasicMaterial color="#86efac" transparent opacity={0.75} depthWrite={false} />
              </mesh>
            );
          }
          const k = (bt - 0.65) / 0.85; // sendawa: gelembung mungil keluar lalu pecah
          return k < 0.75 ? (
            <mesh position={[Math.sin(k * 6) * 0.12, 2.25 + k * 0.85, BOSS_Z + 4.15 + k * 0.7]}>
              <sphereGeometry args={[0.13 + k * 0.16, 13, 10]} />
              <meshBasicMaterial color="#dcfce7" transparent opacity={0.8} depthWrite={false} />
            </mesh>
          ) : (
            <mesh position={[Math.sin(4.5) * 0.12, 2.25 + 0.75 * 0.85, BOSS_Z + 4.15 + 0.75 * 0.7]}>
              <torusGeometry args={[0.22 + (k - 0.75) * 0.7, 0.02, 6, 22]} />
              <meshBasicMaterial color="#dcfce7" transparent opacity={0.75 * (1 - (k - 0.75) / 0.25)} depthWrite={false} />
            </mesh>
          );
        })()}
        {/* Nyawa rendah: kelopak menyipit dan tetes gel berkeringat
            mengalir turun dari dahi boss. */}
        {lowHp01 > 0.02 && !defeatActive && (
          <group>
            {[-1.43, 1.43].map((ex, i) => (
              <group key={`squint-${i}`}>
                <mesh
                  position={[ex, 4.62 - lowHp01 * 0.08, BOSS_Z + 3.88]}
                  rotation={[0, 0, i === 0 ? -0.16 : 0.16]}
                  scale={[0.74, 0.19 + lowHp01 * 0.05, 0.16]}
                >
                  <sphereGeometry args={[1, 18, 12]} />
                  <meshBasicMaterial color="#15803d" transparent opacity={0.94} depthWrite={false} />
                </mesh>
                <mesh
                  position={[ex, 3.94 + lowHp01 * 0.08, BOSS_Z + 3.88]}
                  rotation={[0, 0, i === 0 ? 0.13 : -0.13]}
                  scale={[0.7, 0.17 + lowHp01 * 0.05, 0.16]}
                >
                  <sphereGeometry args={[1, 18, 12]} />
                  <meshBasicMaterial color="#16a34a" transparent opacity={0.94} depthWrite={false} />
                </mesh>
              </group>
            ))}
            {[-2.15, -1.35, -0.55, 0.65, 1.45, 2.2].map((sx, i) => {
              const cyc = (sim.phase * (0.42 + lowHp01 * 0.28) + i * 0.19) % 1;
              return (
                <mesh
                  key={`sweat-${i}`}
                  position={[
                    sx + Math.sin(sim.phase * 2 + i) * 0.035,
                    6.02 - cyc * 1.28,
                    BOSS_Z + 3.58 - sx * sx * 0.12,
                  ]}
                  scale={[0.75, 1.35 + cyc * 0.45, 0.75]}
                >
                  <sphereGeometry args={[0.085 + (i % 3) * 0.018, 10, 8]} />
                  <meshBasicMaterial
                    color="#bbf7d0"
                    transparent
                    opacity={lowHp01 * 0.88 * (1 - cyc * 0.55)}
                    depthWrite={false}
                  />
                </mesh>
              );
            })}
          </group>
        )}
        {/* Kedip putih boss saat gelembungnya ditebas */}
        {bossReact01 > 0 && (
          <mesh position={[0, 3.2, BOSS_Z + 1.2]}>
            <sphereGeometry args={[4.6, 20, 16]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.28 * bossReact01} depthWrite={false} />
          </mesh>
        )}
      </group>
      {/* Boss tertawa: tetesan gel kecil menetes dari dagu boss,
          jatuh dan memercik kecil di lantai. */}
      {bossLaugh01 > 0.02 && !defeatActive && [0, 1, 2, 3, 4].map((k) => {
        const lt = (0.95 - sim.bossLaughT - k * 0.13) / 0.62;
        if (lt < 0 || lt > 1.45) return null;
        const dx = (k - 2) * 0.34;
        const dz = BOSS_Z + 4.05 + Math.abs(k - 2) * -0.12;
        return lt < 1 ? (
          <mesh key={`laugh-drip-${k}`} position={[dx, 1.5 - lt * lt * 1.36, dz]} scale={[0.75, 1.25 + lt * 0.7, 0.75]}>
            <sphereGeometry args={[0.075, 10, 8]} />
            <meshBasicMaterial color="#4ade80" transparent opacity={0.9} depthWrite={false} />
          </mesh>
        ) : (
          <mesh key={`laugh-drip-${k}`} position={[dx, 0.118, dz]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.35, 1]}>
            <ringGeometry args={[0.05 + (lt - 1) * 0.5, 0.09 + (lt - 1) * 0.58, 20]} />
            <meshBasicMaterial color="#bbf7d0" transparent opacity={0.7 * (1 - (lt - 1) / 0.45)} side={2} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Tetesan gel dari langit-langit jatuh tepat ke kepala boss:
          memercik kecil di kepalanya dan boss menggeleng kecil
          sekali (rotasi grup boss di atas). Visual saja. */}
      {sim.bossDripT >= 0 && !defeatActive && (() => {
        const dt2 = sim.bossDripT;
        const fall01 = clamp01(dt2 / 0.85);
        return (
          <group>
            {dt2 < 0.85 && (
              <mesh
                position={[0.55, 7.3 - fall01 * fall01 * 1.35, BOSS_Z + 3.05]}
                scale={[0.72, 1.2 + fall01 * 0.9, 0.72]}
              >
                <sphereGeometry args={[0.085, 11, 9]} />
                <meshBasicMaterial color="#86efac" transparent opacity={0.9} depthWrite={false} />
              </mesh>
            )}
            {dt2 >= 0.85 &&
              [0, 1, 2, 3, 4, 5].map((k) => {
                const lt = clamp01((dt2 - 0.85) / 0.6);
                const a = (k / 6) * Math.PI * 2 + 0.4;
                return (
                  <mesh
                    key={`boss-drip-splash-${k}`}
                    position={[
                      0.55 + Math.cos(a) * (0.12 + lt * 0.42),
                      5.98 + Math.sin(lt * Math.PI) * 0.22 - lt * lt * 0.18,
                      BOSS_Z + 3.05 + Math.sin(a) * (0.1 + lt * 0.3),
                    ]}
                    scale={[0.75, 1.3, 0.75]}
                  >
                    <sphereGeometry args={[0.055 * (1 - lt * 0.45), 9, 7]} />
                    <meshBasicMaterial color={k % 2 ? '#bbf7d0' : '#4ade80'} transparent opacity={0.9 * (1 - lt)} depthWrite={false} />
                  </mesh>
                );
              })}
          </group>
        );
      })()}
      {/* Percikan gel kecil memantul balik dari titik tebasan jauh
          menuju wajah boss sebelum diusap bersih. */}
      {sim.faceSplashT >= 0 && sim.faceSplashT < 0.5 && !defeatActive &&
        Array.from({ length: 7 }, (_, k) => {
          const k01 = clamp01(sim.faceSplashT / 0.5);
          const tx = Math.sin(k * 2.3) * 1.15;
          const ty = 3.55 + Math.cos(k * 1.9) * 0.55;
          return (
            <mesh
              key={`face-splash-${k}`}
              position={[
                sim.faceSplashX + (tx - sim.faceSplashX) * k01 + Math.sin(k * 3.1) * 0.2 * (1 - k01),
                1.05 + (ty - 1.05) * k01 + Math.sin(k01 * Math.PI) * 0.7,
                sim.faceSplashZ + (BOSS_Z + 3.92 - sim.faceSplashZ) * k01,
              ]}
              scale={[0.8, 1.25, 0.8]}
            >
              <sphereGeometry args={[0.075 - k * 0.006, 9, 7]} />
              <meshBasicMaterial color={k % 3 === 0 ? '#bbf7d0' : '#4ade80'} transparent opacity={0.9} depthWrite={false} />
            </mesh>
          );
        })}
      {/* Boss kalah: gelembung-gelembung kecil keluar dari badannya dan
          pecah satu per satu selama badan mengempis. */}
      {defeatActive &&
        Array.from({ length: 14 }, (_, i) => {
          const localT = (sim.defeatT - (0.25 + i * 0.11)) / 0.75;
          if (localT < 0 || localT > 1) return null;
          const a = i * 2.39996;
          const bx = Math.cos(a) * (2.5 - deflate01 * 1.1);
          const by = 0.55 + (((i * 37) % 10) / 10) * 3.1 * (1 - deflate01 * 0.68) + localT * 0.55;
          const bz = BOSS_Z + 2.9 + Math.sin(a) * 0.65;
          return localT < 0.78 ? (
            <mesh key={`defeat-bubble-${i}`} position={[bx, by, bz]}>
              <sphereGeometry args={[0.13 + localT * 0.17 + (i % 3) * 0.035, 14, 11]} />
              <meshBasicMaterial color="#86efac" transparent opacity={0.62} depthWrite={false} />
            </mesh>
          ) : (
            <mesh key={`defeat-bubble-${i}`} position={[bx, by, bz]}>
              <torusGeometry args={[0.2 + (localT - 0.78) * 0.85, 0.022, 6, 24]} />
              <meshBasicMaterial
                color="#dcfce7"
                transparent
                opacity={0.75 * (1 - (localT - 0.78) / 0.22)}
                depthWrite={false}
              />
            </mesh>
          );
        })}
      {/* Boss pecah menjadi genangan gel besar yang menguap perlahan. */}
      {defeatActive && bossBurst01 > 0 && (
        <group>
          {sim.defeatT < 2.55 &&
            Array.from({ length: 18 }, (_, i) => {
              const t = clamp01((sim.defeatT - 1.9) / 0.65);
              const a = (i / 18) * Math.PI * 2 + 0.4;
              const dist = 0.5 + t * (2.1 + (i % 4) * 0.35);
              return (
                <mesh
                  key={`defeat-splash-${i}`}
                  position={[
                    Math.cos(a) * dist,
                    0.35 + Math.sin(t * Math.PI) * (0.7 + (i % 3) * 0.3),
                    BOSS_Z + 2.4 + Math.sin(a) * dist * 0.55,
                  ]}
                >
                  <sphereGeometry args={[0.11 * (1 - t * 0.5), 9, 7]} />
                  <meshBasicMaterial color={i % 3 === 0 ? '#bbf7d0' : '#22c55e'} transparent opacity={0.9 * (1 - t)} depthWrite={false} />
                </mesh>
              );
            })}
          <mesh
            position={[0, 0.115, BOSS_Z + 2.4]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[1, 1.35, 1]}
          >
            <circleGeometry args={[0.9 + bossBurst01 * 2.7 - bossEvap01 * 0.8, 36]} />
            <meshBasicMaterial
              color="#16a34a"
              transparent
              opacity={0.6 * bossBurst01 * (1 - bossEvap01 * 0.94)}
              depthWrite={false}
            />
          </mesh>
          <mesh
            position={[0, 0.122, BOSS_Z + 2.4]}
            rotation={[-Math.PI / 2, 0, 0.6]}
            scale={[1, 1.3, 1]}
          >
            <circleGeometry args={[(0.9 + bossBurst01 * 2.7 - bossEvap01 * 0.8) * 0.62, 32]} />
            <meshBasicMaterial
              color="#4ade80"
              transparent
              opacity={0.38 * bossBurst01 * (1 - bossEvap01 * 0.94)}
              depthWrite={false}
            />
          </mesh>
          {/* Uap gel naik selama genangan menguap. */}
          {Array.from({ length: 9 }, (_, i) => {
            const cyc = (sim.phase * 0.55 + i * 0.17) % 1;
            return (
              <mesh
                key={`defeat-vapor-${i}`}
                position={[
                  Math.sin(i * 2.4) * (0.7 + (i % 3) * 0.75),
                  0.25 + cyc * 1.15,
                  BOSS_Z + 2.4 + Math.cos(i * 1.9) * 1.15,
                ]}
                scale={[1.3, 0.7, 1]}
              >
                <sphereGeometry args={[0.22 + cyc * 0.3, 12, 9]} />
                <meshBasicMaterial
                  color="#86efac"
                  transparent
                  opacity={0.2 * bossEvap01 * (1 - cyc) * (1 - bossEvap01 * 0.6)}
                  depthWrite={false}
                />
              </mesh>
            );
          })}
        </group>
      )}
      {/* Pengumuman racun pertama per gelombang: SafeFloatingText
          menyusut otomatis dan dijepit utuh di bingkai aman HP/tablet. */}
      {sim.poisonAnnounceT > 0 && (
        <SafeFloatingText
          text="GELEMBUNG RACUN!"
          color="#4ade80"
          position={[0, 3.35, -7]}
          opacity={clamp01(Math.min((1.9 - sim.poisonAnnounceT) / 0.2, sim.poisonAnnounceT / 0.4))}
          baseHeight={0.85}
        />
      )}
      {/* Pengumuman gelembung ibu pertama per gelombang: SafeFloatingText
          menyusut otomatis dan dijepit utuh di bingkai aman HP/tablet. */}
      {sim.motherAnnounceT > 0 && (
        <SafeFloatingText
          text="GELEMBUNG IBU!"
          color="#f0abfc"
          position={[0, 2.72, -7]}
          opacity={clamp01(Math.min((1.9 - sim.motherAnnounceT) / 0.2, sim.motherAnnounceT / 0.4))}
          baseHeight={0.85}
        />
      )}
      {/* Pengumuman HATI-HATI, RACUN! saat satu gelembung beracun
          mendekati ujung jalur, sekali per gelembung beracun;
          SafeFloatingText menyusutkannya otomatis agar muat utuh
          di bingkai aman HP/tablet. */}
      {sim.poisonWarnT > 0 && sim.status === 'playing' && (
        <SafeFloatingText
          text="HATI-HATI, RACUN!"
          color="#a3e635"
          position={[0, 2.95, -6]}
          opacity={clamp01(Math.min((1.4 - sim.poisonWarnT) / 0.18, sim.poisonWarnT / 0.4))}
          baseHeight={0.68}
        />
      )}
      {/* Pengumuman gelombang: teks kecil melayang sebentar di atas
          arena; SafeFloatingText menyusutkannya otomatis agar muat
          utuh di bingkai aman HP/tablet. */}
      {free && sim.waveAnnounceT > 0 && sim.status === 'playing' && (
        <SafeFloatingText
          text={`GELOMBANG ${sim.waveAnnounceN}`}
          color="#fef08a"
          position={[0, 3.7 - (1 - clamp01(sim.waveAnnounceT / 1.9)) * 0.35, -8]}
          opacity={clamp01(Math.min((1.9 - sim.waveAnnounceT) / 0.25, sim.waveAnnounceT / 0.45))}
          baseHeight={0.6}
        />
      )}
      {/* Perayaan antar gelombang: teks kecil melayang sebentar di
          atas arena; SafeFloatingText menyusutkannya otomatis agar
          muat utuh di bingkai aman HP/tablet. */}
      {free && sim.waveDoneT >= 0 && sim.status === 'playing' && (
        <SafeFloatingText
          text="GELOMBANG SELESAI!"
          color="#86efac"
          position={[0, 2.95 + clamp01(sim.waveDoneT / 1.7) * 0.45, -8]}
          opacity={clamp01(Math.min(sim.waveDoneT / 0.2, (1.7 - sim.waveDoneT) / 0.45))}
          baseHeight={0.55}
        />
      )}
      {/* Skor melewati kelipatan 1000: teks kecil melayang sebentar di
          atas arena; SafeFloatingText menyusutkannya otomatis agar
          muat utuh di bingkai aman HP/tablet. */}
      {sim.scoreMilestoneT > 0 && sim.status === 'playing' && (
        <SafeFloatingText
          text={`${sim.scoreMilestoneN} POIN!`}
          color="#fde047"
          position={[0, 4.35 + (1 - clamp01(sim.scoreMilestoneT / 1.8)) * 0.4, -8]}
          opacity={clamp01(Math.min((1.8 - sim.scoreMilestoneT) / 0.25, sim.scoreMilestoneT / 0.45))}
          baseHeight={0.52}
        />
      )}
      {/* Telegraf: gelembung/gel mengembang berdenyut di mulut boss
          pada jalur yang akan diisi, cincin jalur berdenyut di lantai */}
      {sim.pending?.shots.map((shot, i) => (
        <group key={`pending-${i}`}>
          <mesh
            position={[LANE_X[shot.lane] ?? 0, 0.12, SPAWN_Z + 1.1]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[0.72 + Math.sin(sim.phase * 10) * 0.1, 0.92 + Math.sin(sim.phase * 10) * 0.1, 28]} />
            <meshBasicMaterial
              color={shot.kind === 'spiked' ? '#ef4444' : '#a3e635'}
              transparent
              opacity={0.35 + telegraph01 * 0.5}
              side={2}
              depthWrite={false}
            />
          </mesh>
          {shot.kind === 'gel' ? (
            <SlimeGelBall
              position={[LANE_X[shot.lane] ?? 0, 2.05, SPAWN_Z]}
              phase={sim.phase}
              scale={(0.5 + pendingGrowth * 1.7) * pendingPulse}
            />
          ) : (
            <group
              position={[LANE_X[shot.lane] ?? 0, 2.05, SPAWN_Z]}
              scale={[
                (shot.kind === 'mother' ? 2.1 : 2.6) * pendingPulse * lowHpBubbleScale *
                  (1 - Math.sin(Math.min(1, pendingElapsed / 0.45) * Math.PI) * 0.16),
                (shot.kind === 'mother' ? 2.1 : 2.6) * pendingPulse * lowHpBubbleScale *
                  (1 + Math.sin(Math.min(1, pendingElapsed / 0.45) * Math.PI) * 0.24),
                (shot.kind === 'mother' ? 2.1 : 2.6) * pendingPulse * lowHpBubbleScale,
              ]}
            >
              <SlimeBubble
                position={[0, 0, 0]}
                variant={shot.kind}
                growth={0.15 + pendingGrowth * 0.85}
                phase={sim.phase}
              />
            </group>
          )}
        </group>
      ))}
      {/* Percikan gel kecil di bibir mulut saat gelembung "plop" keluar */}
      {sim.pending && pendingElapsed < 0.3 &&
        [0, 1, 2, 3].map((k) => (
          <mesh
            key={`plop-${k}`}
            position={[
              Math.sin(k * 1.9) * (0.5 + pendingElapsed * 2.2),
              2.1 + Math.cos(k * 2.3) * 0.35 - pendingElapsed * 1.4,
              BOSS_Z + 4.0,
            ]}
          >
            <sphereGeometry args={[0.07 * (1 - pendingElapsed / 0.3), 8, 8]} />
            <meshBasicMaterial color="#4ade80" transparent opacity={0.85 * (1 - pendingElapsed / 0.3)} depthWrite={false} />
          </mesh>
        ))}
      {/* Bekas pecah di lantai: noda gel samar menumpuk tipis di jalur
          (tumpang tindih makin pekat), memudar penuh antar gelombang. */}
      {sim.floorStains.map((st, i) => {
        const waveFade = sim.waveDoneT >= 0 ? Math.max(0, 1 - sim.waveDoneT / 1.7) : 1;
        const ageFade = free ? 1 : Math.max(0, 1 - st.t / 14);
        const appear = Math.min(1, st.t * 3);
        return (
          <group key={`floor-stain-${i}`} position={[st.x, 0.098 + (i % 5) * 0.0012, st.z]}>
            <mesh rotation={[-Math.PI / 2, 0, i * 1.37]} scale={[1, 1.4, 1]}>
              <circleGeometry args={[st.r, 22]} />
              <meshBasicMaterial color={st.poison ? '#65a30d' : st.mother ? '#c026d3' : '#15803d'} transparent opacity={0.16 * waveFade * ageFade * appear} depthWrite={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, i * 2.1]} scale={[1, 1.35, 1]}>
              <circleGeometry args={[st.r * 0.55, 18]} />
              <meshBasicMaterial color={st.poison ? '#84cc16' : '#22c55e'} transparent opacity={0.13 * waveFade * ageFade * appear} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* Genangan gel sisa pecahan: menguap perlahan, gelembung mungil naik */}
      {sim.puddles.map((pd, i) => {
        const life = puddleLife(pd, free);
        const fade = Math.max(0, 1 - pd.t / life);
        const r = (free && pd.mother ? (pd.escape ? 0.55 : 0.85) : pd.escape ? 0.3 : pd.mother ? 0.62 : 0.44) * (0.7 + Math.min(1, pd.t * 2) * 0.3);
        // Mengering: menjelang menguap genangan mengeras sebentar
        // menjadi lapisan bening berkilau, lalu hilang.
        const dry01 = free ? smooth01((pd.t - (life - 0.95)) / 0.95) : 0;
        // Genangan lama sesekali berkilau pelangi tipis sebelum menguap.
        const sheenCycle = Math.sin(sim.phase * 2.1 + pd.x * 1.7 + pd.z * 0.9);
        // Genangan besar gelembung ibu berkilau pelangi lebih lama
        // sebelum menguap; genangan biasa hanya sesekali berkilau.
        const sheen = pd.mother
          ? fade * (0.55 + 0.45 * Math.max(0, sheenCycle))
          : pd.t > 1.4 && sheenCycle > 0.45 ? ((sheenCycle - 0.45) / 0.55) * fade : 0;
        return (
          <group key={`puddle-${i}`}>
            <mesh position={[pd.x, 0.1, pd.z]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.35, 1]}>
              <circleGeometry args={[r, 22]} />
              {/* Genangan gelembung beracun berwarna hijau pudar. */}
              <meshBasicMaterial color={pd.poison ? '#a7f3c9' : '#22c55e'} transparent opacity={(pd.poison ? 0.3 : 0.42) * fade * (1 - dry01 * 0.55)} depthWrite={false} />
            </mesh>
            {dry01 > 0.02 && (
              <group position={[pd.x, 0.108, pd.z]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.35, 1]}>
                  <circleGeometry args={[r * (1 - dry01 * 0.18), 24]} />
                  <meshBasicMaterial color="#e0f2fe" transparent opacity={0.5 * Math.sin(dry01 * Math.PI)} depthWrite={false} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, sim.phase * 0.8 + i]} scale={[1, 1.35, 1]}>
                  <ringGeometry args={[r * 0.55, r * 0.68, 26, 1, 0, 2.2]} />
                  <meshBasicMaterial color="#ffffff" transparent opacity={0.75 * Math.sin(dry01 * Math.PI)} side={2} depthWrite={false} />
                </mesh>
                {[0, 1, 2].map((k) => (
                  <mesh
                    key={`dry-glint-${k}`}
                    position={[Math.cos(k * 2.2 + i) * r * 0.45, 0.004, Math.sin(k * 2.2 + i) * r * 0.5]}
                    rotation={[0, 0, k * 1.1 + sim.phase]}
                  >
                    <boxGeometry args={[r * 0.42, 0.008, 0.012]} />
                    <meshBasicMaterial color="#ffffff" transparent opacity={0.8 * Math.sin(dry01 * Math.PI)} depthWrite={false} />
                  </mesh>
                ))}
              </group>
            )}
            {/* Pola wajah senyum samar di genangan sebentar sebelum menguap. */}
            {pd.t < 1.7 && (
              <group position={[pd.x, 0.112, pd.z]}>
                {[-1, 1].map((side) => (
                  <mesh key={`puddle-eye-${side}`} position={[side * r * 0.34, 0, -r * 0.28]} rotation={[-Math.PI / 2, 0, 0]}>
                    <circleGeometry args={[r * 0.11, 12]} />
                    <meshBasicMaterial color="#052e16" transparent opacity={0.4 * fade * (1 - pd.t / 1.7)} depthWrite={false} />
                  </mesh>
                ))}
                <mesh position={[0, 0, r * 0.05]} rotation={[-Math.PI / 2, 0, Math.PI * 1.08]}>
                  <torusGeometry args={[r * 0.42, r * 0.055, 6, 24, Math.PI * 0.84]} />
                  <meshBasicMaterial color="#052e16" transparent opacity={0.38 * fade * (1 - pd.t / 1.7)} side={2} depthWrite={false} />
                </mesh>
              </group>
            )}
            {sheen > 0.02 &&
              (pd.mother ? ['#f9a8d4', '#67e8f9', '#fde68a', '#c4b5fd'] : ['#f9a8d4', '#67e8f9', '#fde68a']).map((sheenColor, k) => (
                <mesh
                  key={`rainbow-${k}`}
                  position={[pd.x, 0.108 + k * 0.002, pd.z]}
                  rotation={[-Math.PI / 2, 0, sim.phase * 0.3 + k * 2.1]}
                  scale={[1, 1.35, 1]}
                >
                  <ringGeometry args={[r * (0.42 + k * 0.17), r * (0.55 + k * 0.17), 24, 1, 0, 1.9]} />
                  <meshBasicMaterial
                    color={sheenColor}
                    transparent
                    opacity={(pd.mother ? 0.5 : 0.34) * sheen}
                    side={2}
                    depthWrite={false}
                  />
                </mesh>
              ))}
            {[0, 1, 2].map((k) => {
              const cyc = (sim.phase * 0.7 + k * 0.33 + i * 0.21) % 1;
              return (
                <mesh
                  key={k}
                  position={[pd.x + Math.sin(i * 2 + k * 2.2) * r * 0.55, 0.14 + cyc * 0.34, pd.z + Math.cos(k * 1.8) * r * 0.5]}
                >
                  <sphereGeometry args={[0.045 * (1 - cyc * 0.5), 8, 8]} />
                  <meshBasicMaterial color="#bbf7d0" transparent opacity={0.8 * (1 - cyc) * fade} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Kilau basah samar tertinggal di lantai sesudah genangan gel
          menguap, lalu hilang sepenuhnya. */}
      {sim.wetMarks.map((wm, i) => {
        const wmFade = Math.max(0, 1 - wm.t / 1.7);
        const wr = wm.mother ? 0.72 : 0.42;
        return (
          <group key={`wet-mark-${i}`} position={[wm.x, 0.107, wm.z]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.35, 1]}>
              <circleGeometry args={[wr, 22]} />
              <meshBasicMaterial color="#d9f99d" transparent opacity={0.2 * wmFade} depthWrite={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, sim.phase * 0.35 + i]} scale={[1, 1.35, 1]}>
              <ringGeometry args={[wr * 0.5, wr * 0.66, 24, 1, 0, 2.1]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={0.42 * wmFade} side={2} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* Garis seret sekop + debu pendaratan saat pindah jalur */}
      {sim.moving && (
        <mesh position={[sim.rakaX, 0.095, RAKA_Z - 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[Math.max(0.3, Math.abs(sim.lean01) * 1.6), 0.09]} />
          <meshBasicMaterial color="#d9f99d" transparent opacity={0.4} depthWrite={false} />
        </mesh>
      )}
      {/* Jejak kaki gel kecil di jalur yang ditinggalkan, cepat memudar */}
      {sim.footprints.filter((fp) => fp.t >= 0).map((fp, i) => {
        const fpFade = Math.max(0, 1 - fp.t / 1.8);
        return (
          <group key={`footprint-${i}`} position={[fp.x, 0.113, fp.z]} rotation={[0, fp.rot, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[0.72, 1.5, 1]}>
              <circleGeometry args={[0.13, 16]} />
              <meshBasicMaterial color="#16a34a" transparent opacity={0.5 * fpFade} depthWrite={false} />
            </mesh>
            {/* Kilau basah jejak kaki sebelum menguap. */}
            <mesh position={[0.02, 0.003, -0.04]} rotation={[-Math.PI / 2, 0, 0.4]} scale={[0.5, 1.15, 1]}>
              <circleGeometry args={[0.075, 14]} />
              <meshBasicMaterial color="#e0f2fe" transparent opacity={0.55 * fpFade} depthWrite={false} />
            </mesh>
            {[-0.07, 0, 0.07].map((dx, k) => (
              <mesh key={k} position={[dx, 0.002, -0.2]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.035, 10]} />
                <meshBasicMaterial color="#22c55e" transparent opacity={0.5 * fpFade} depthWrite={false} />
              </mesh>
            ))}
          </group>
        );
      })}
      {sim.slideDustT > 0 &&
        [0, 1, 2].map((k) => {
          const p01 = 1 - sim.slideDustT / 0.55;
          return (
            <group key={`dust-${k}`}>
              <mesh
                position={[sim.rakaX + (k - 1) * 0.4 * (0.4 + p01), 0.16 + p01 * 0.22, RAKA_Z - 0.15]}
              >
                <sphereGeometry args={[0.1 + p01 * 0.14, 8, 8]} />
                <meshBasicMaterial color="#d6d3d1" transparent opacity={0.4 * (1 - p01)} depthWrite={false} />
              </mesh>
              {/* Debu gel kecil beterbangan dari kaki Raka saat
                  mendarat di jalur baru, lalu memudar. */}
              {[0, 1].map((j) => (
                <mesh
                  key={`gel-dust-${j}`}
                  position={[
                    sim.rakaX + (k - 1) * 0.34 * (0.3 + p01) + (j === 0 ? -0.14 : 0.14) * p01,
                    0.14 + Math.sin(p01 * Math.PI) * (0.2 + j * 0.09),
                    RAKA_Z - 0.28 + j * 0.22,
                  ]}
                  scale={[0.8, 1.25, 0.8]}
                >
                  <sphereGeometry args={[0.05 * (1 - p01 * 0.4), 9, 7]} />
                  <meshBasicMaterial color={j === 0 ? '#4ade80' : '#bbf7d0'} transparent opacity={0.85 * (1 - p01)} depthWrite={false} />
                </mesh>
              ))}
            </group>
          );
        })}
      {/* Benang gel tipis sesaat menghubungkan dua gelembung berdekatan
          di jalur yang sama; putus begitu salah satu ditebas/pecah. */}
      {(() => {
        const alive = sim.bubbles.filter((b) => b.pop === 0).sort((a, b2) => a.lane - b2.lane || a.z - b2.z);
        const threads: Array<{ key: string; x: number; y: number; z: number; len: number; tilt: number }> = [];
        for (let i = 0; i + 1 < alive.length; i++) {
          const a = alive[i]; const b2 = alive[i + 1];
          if (!a || !b2 || a.lane !== b2.lane) continue;
          const dz = b2.z - a.z;
          if (dz < 0.9 || dz > 4.6) continue;
          const yOf = (bb: Bubble) => 1.05 + Math.max(0, 1 - Math.max(0, Math.min(1, (bb.z - SPAWN_Z) / (RAKA_Z - SPAWN_Z))) / 0.18) * 1.0;
          threads.push({ key: `${a.id}-${b2.id}`, x: (a.x + b2.x) / 2, y: (yOf(a) + yOf(b2)) / 2 - 0.06, z: (a.z + b2.z) / 2, len: dz, tilt: Math.atan2(yOf(b2) - yOf(a), dz) });
        }
        return threads.map((th) => (
          <group key={`gel-thread-${th.key}`} position={[th.x, th.y, th.z]} rotation={[-th.tilt, 0, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.018, 0.018, th.len, 7]} />
              <meshBasicMaterial color="#86efac" transparent opacity={0.55 + Math.sin(sim.phase * 6) * 0.15} depthWrite={false} />
            </mesh>
            {[-0.28, 0, 0.28].map((f, k) => (
              <mesh key={k} position={[0, -0.045 - Math.abs(f) * -0.03, f * th.len]} scale={[0.8, 1.3, 0.8]}>
                <sphereGeometry args={[0.032, 8, 7]} />
                <meshBasicMaterial color="#bbf7d0" transparent opacity={0.75} depthWrite={false} />
              </mesh>
            ))}
          </group>
        ));
      })()}
      {sim.bubbles.map((b) => {
        const progress = Math.max(0, Math.min(1, (b.z - SPAWN_Z) / (RAKA_Z - SPAWN_Z)));
        const shadowR = 0.34 + progress * 0.42;
        const wobbleX = Math.sin(sim.phase * 4 + b.id * 1.7) * 0.025;
        const bubbleY = 1.05 + Math.max(0, 1 - progress / 0.18) * 1.0 + Math.sin(sim.phase * 3 + b.id) * 0.06;
        // Melayang melewati genangan gel di lantai: bayangan genangan
        // samar terpantul di bawahnya dan gelembung sedikit membesar
        // sesaat seperti minum uap (visual saja, timing tetap).
        const puddleNear = b.pop === 0
          ? sim.puddles.reduce((best, pd) => {
              const d = Math.hypot(pd.x - b.x, (pd.z - b.z) * 0.8);
              return Math.max(best, clamp01(1 - d / 1.15));
            }, 0)
          : 0;
        return (
          <group key={b.id}>
            {/* Jejak peringatan berduri sejak berangkat */}
            {b.variant === 'spiked' && b.pop === 0 && (
              <mesh position={[b.x, 0.1, Math.min(RAKA_Z, b.z + 1.7)]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[1.9, 3.4]} />
                <meshBasicMaterial color="#dc2626" transparent opacity={0.2 + progress * 0.16} depthWrite={false} />
              </mesh>
            )}
            {/* Bayangan lembut berlapis mengikuti gelembung yang melayang */}
            <mesh
              position={[b.x + wobbleX * 0.65, 0.101, b.z + 0.08]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[1.18, 1.5, 1]}
            >
              <circleGeometry args={[shadowR * 1.22, 28]} />
              <meshBasicMaterial color="#022c22" transparent opacity={0.15 + progress * 0.08} depthWrite={false} />
            </mesh>
            {/* Bayangan/penanda lantai membesar saat mendekat */}
            <mesh position={[b.x, 0.104, b.z]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[shadowR, 24]} />
              <meshBasicMaterial color={b.variant === 'spiked' ? '#7f1d1d' : '#052e16'} transparent opacity={0.32 + progress * 0.25} depthWrite={false} />
            </mesh>
            <mesh position={[b.x, 0.108, b.z]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[shadowR * 0.82, shadowR, 24]} />
              <meshBasicMaterial color={b.variant === 'spiked' ? '#f87171' : '#bef264'} transparent opacity={0.75} side={2} depthWrite={false} />
            </mesh>
            {puddleNear > 0.05 && (
              <group position={[b.x + wobbleX * 0.6, 0.119, b.z + 0.12]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.45, 1]}>
                  <circleGeometry args={[shadowR * 0.92, 26]} />
                  <meshBasicMaterial
                    color={b.variant === 'mother' ? '#f0abfc' : '#86efac'}
                    transparent
                    opacity={0.34 * puddleNear}
                    depthWrite={false}
                  />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, sim.phase * 0.7 + b.id]} scale={[1, 1.45, 1]}>
                  <ringGeometry args={[shadowR * 0.55, shadowR * 0.7, 26, 1, 0, 2.2]} />
                  <meshBasicMaterial color="#ecfccb" transparent opacity={0.55 * puddleNear} side={2} depthWrite={false} />
                </mesh>
                {[0, 1].map((k) => {
                  const cyc = (sim.phase * 1.1 + k * 0.5 + (b.id % 5) * 0.17) % 1;
                  return (
                    <mesh
                      key={`puddle-vapor-${k}`}
                      position={[Math.sin(sim.phase * 3 + k * 2.2 + b.id) * 0.16, 0.12 + cyc * (bubbleY - 0.35), 0]}
                      scale={[1.3, 0.7, 1]}
                    >
                      <sphereGeometry args={[0.09 + cyc * 0.1, 11, 8]} />
                      <meshBasicMaterial color="#dcfce7" transparent opacity={0.3 * puddleNear * (1 - cyc)} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            )}
            {/* Riak halus lantai jalur mengikuti posisi gelembung:
                cincin mengembang tertinggal di belakangnya lalu memudar. */}
            {b.pop === 0 &&
              [0, 1, 2].map((k) => {
                const cyc = (sim.phase * 1.35 + k / 3 + (b.id % 7) * 0.17) % 1;
                return (
                  <mesh
                    key={`lane-ripple-${k}`}
                    position={[b.x, 0.114, b.z - 0.15 - cyc * 0.85]}
                    rotation={[-Math.PI / 2, 0, 0]}
                    scale={[1, 1.55, 1]}
                  >
                    <ringGeometry args={[0.22 + cyc * 0.72, 0.27 + cyc * 0.78, 30]} />
                    <meshBasicMaterial
                      color={b.variant === 'spiked' ? '#fca5a5' : '#a3e635'}
                      transparent
                      opacity={0.34 * (1 - cyc) * (0.45 + progress * 0.55)}
                      side={2}
                      depthWrite={false}
                    />
                  </mesh>
                );
              })}
            {/* Kilau cahaya: seberkas cahaya dari atas jatuh ke
                gelembung yang melayang dan memantul ke lantai sebagai
                titik cahaya kecil yang bergerak mengikuti gelembung. */}
            {b.pop === 0 && (
              <group>
                <mesh position={[b.x + wobbleX - 0.55, bubbleY + 2.1, b.z]} rotation={[0, 0, 0.24]}>
                  <cylinderGeometry args={[0.07, 0.34, 4.4, 12, 1, true]} />
                  <meshBasicMaterial color="#fef9c3" transparent opacity={0.1 + progress * 0.06} depthWrite={false} side={2} />
                </mesh>
                <mesh position={[b.x + wobbleX + 0.42, 0.116, b.z + 0.3]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.4, 1]}>
                  <circleGeometry args={[0.2 + progress * 0.12, 20]} />
                  <meshBasicMaterial color="#fef9c3" transparent opacity={0.34 + progress * 0.2} depthWrite={false} />
                </mesh>
                <mesh position={[b.x + wobbleX + 0.42, 0.118, b.z + 0.3]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.4, 1]}>
                  <circleGeometry args={[0.09 + progress * 0.05, 16]} />
                  <meshBasicMaterial color="#ffffff" transparent opacity={0.5} depthWrite={false} />
                </mesh>
              </group>
            )}
            {/* Gelembung beracun saat melayang sesekali mengeluarkan
                gelembung mungil hijau dari permukaannya yang naik lalu pecah. */}
            {b.variant === 'spiked' && b.pop === 0 &&
              [0, 1].map((k) => {
                const cyc = (sim.phase * 0.55 + k * 0.5 + (b.id % 5) * 0.19) % 1;
                const px = b.x + Math.sin(b.id * 2.1 + k * 2.4) * 0.34;
                const py = bubbleY + 0.32 + cyc * 0.75;
                return cyc < 0.8 ? (
                  <mesh key={`poison-mini-${k}`} position={[px, py, b.z]}>
                    <sphereGeometry args={[0.055 + cyc * 0.035, 10, 8]} />
                    <meshBasicMaterial color="#4ade80" transparent opacity={0.75 * (1 - cyc * 0.4)} depthWrite={false} />
                  </mesh>
                ) : (
                  <mesh key={`poison-mini-${k}`} position={[px, py, b.z]}>
                    <torusGeometry args={[0.07 + (cyc - 0.8) * 0.35, 0.009, 6, 18]} />
                    <meshBasicMaterial color="#86efac" transparent opacity={0.7 * (1 - (cyc - 0.8) / 0.2)} depthWrite={false} />
                  </mesh>
                );
              })}
            {/* Jejak 2-3 tetes gel: jatuh ke lantai lalu menguap */}
            {b.pop === 0 &&
              [0, 1, 2].map((k) => {
                const cyc = (sim.phase * 1.5 + k / 3 + (b.id % 7) * 0.13) % 1;
                const dropY = 0.95 - cyc * cyc * 0.82;
                const dropZ = b.z - 0.3 - k * 0.34 - cyc * 0.25;
                return (
                  <group key={k}>
                    <mesh
                      position={[b.x + Math.sin(sim.phase * 4 + b.id + k * 2) * 0.08, dropY, dropZ]}
                      scale={[1, 1 + cyc * 0.7, 1]}
                    >
                      <sphereGeometry args={[0.05 * (1 - cyc * 0.45), 8, 8]} />
                      <meshBasicMaterial
                        color={b.variant === 'spiked' ? '#c084fc' : '#86efac'}
                        transparent
                        opacity={0.65 * (1 - cyc * 0.75)}
                      />
                    </mesh>
                    {cyc > 0.78 && (
                      <mesh position={[b.x, 0.115, dropZ]} rotation={[-Math.PI / 2, 0, 0]}>
                        <circleGeometry args={[0.07 + (cyc - 0.78) * 0.5, 14]} />
                        <meshBasicMaterial
                          color={b.variant === 'spiked' ? '#a855f7' : '#4ade80'}
                          transparent
                          opacity={0.4 * (1 - (cyc - 0.78) / 0.22)}
                          depthWrite={false}
                        />
                      </mesh>
                    )}
                  </group>
                );
              })}
            {/* Gelembung beracun meninggalkan jejak uap hijau sangat
                tipis selama melayang menuju pemain. */}
            {b.variant === 'spiked' && b.pop === 0 &&
              [0, 1, 2, 3, 4].map((k) => {
                const cyc = (sim.phase * 0.9 + k / 5 + (b.id % 7) * 0.13) % 1;
                return (
                  <mesh
                    key={`poison-trail-${k}`}
                    position={[
                      b.x + Math.sin(sim.phase * 3 + k * 1.8 + b.id) * 0.13,
                      bubbleY - 0.08 + cyc * 0.38,
                      b.z - 0.45 - k * 0.38 - cyc * 0.3,
                    ]}
                    scale={[1.3, 0.7, 1]}
                  >
                    <sphereGeometry args={[0.13 + cyc * 0.16, 11, 8]} />
                    <meshBasicMaterial
                      color="#22c55e"
                      transparent
                      opacity={0.1 * (1 - cyc)}
                      depthWrite={false}
                    />
                  </mesh>
                );
              })}
            <group
              rotation={[progress * progress * 0.3, 0, Math.sin(sim.phase * 2.4 + b.id) * 0.03]}
              position={[
                b.x + wobbleX,
                // Turun halus dari ketinggian mulut ke ketinggian jalur
                bubbleY,
                b.z,
              ]}
              scale={(() => {
                // Gelembung mengembang sedikit demi sedikit selama
                // melayang dari boss menuju ujung jalur.
                // Gelembung ibu membesar sangat pelan sedikit demi
                // sedikit selama melayang (visual saja).
                const ageGrowth = free && b.variant === 'mother'
                  ? 0.82 + progress * 0.42
                  : 0.88 + progress * 0.24;
                const base = (b.variant === 'mother' ? 2.1 : 2.6) * ageGrowth * lowHpBubbleScale
                  * (1 + puddleNear * 0.07); // membesar sesaat di atas genangan
                // Denyut makin cepat dan terasa saat gelembung sudah
                // lama melayang; ibu tetap sedikit lebih lambat.
                // Denyut mengikuti detak boss (fase bersama sejak
                // berangkat); makin dekat ujung jalur denyutnya makin
                // cepat dan terasa, gelembung condong ke arah Raka
                // (rotasi grup di atas). Visual saja.
                const pulseAmp = (b.variant === 'mother' ? 0.04 : 0.05) + progress * progress * 0.06;
                const wob = Math.sin(b.pulsePhase) * pulseAmp
                  + bossBreath * 0.02;
                const speedStretch = 1 + Math.min(0.24, b.speed * 0.02);
                // Meregang sesaat sebelum pecah, lalu menyusut hilang
                const popStretch = b.pop > 0 && b.pop < 0.2 ? 1 + Math.sin((b.pop / 0.2) * Math.PI) * 0.35 : 1;
                // Kena tetesan langit-langit: bergoyang dan meregang sesaat.
                const drip01 = b.dripHitT ? clamp01(b.dripHitT / 0.5) : 0;
                const dripWob = Math.sin(sim.phase * 30 + b.id) * 0.09 * drip01;
                return [
                  base * (1 + wob + dripWob) * popStretch,
                  base * (1 - wob * 0.7 + Math.abs(dripWob) * 0.8) / Math.sqrt(popStretch),
                  base * speedStretch * popStretch,
                ] as [number, number, number];
              })()}
            >
              <SlimeBubble position={[0, 0, 0]} variant={b.variant} growth={b.small ? 0.72 : 1} popProgress={b.pop} age01={progress} phase={sim.phase} />
              {/* Gelembung ibu: gelembung-gelembung kecil di dalamnya
                  berputar pelan mengelilingi inti saat melayang. */}
              {b.variant === 'mother' && b.pop === 0 && (
                <group rotation={[0.5, 0, 0.25]}>
                  <mesh>
                    <sphereGeometry args={[0.045, 12, 9]} />
                    <meshBasicMaterial color="#fdf4ff" transparent opacity={0.9} depthWrite={false} />
                  </mesh>
                  {[0, 1, 2, 3, 4].map((k) => {
                    const a = sim.phase * 1.5 + k * (Math.PI * 2 / 5);
                    return (
                      <mesh key={`mother-orbit-${k}`} position={[Math.cos(a) * 0.145, Math.sin(a * 2) * 0.035, Math.sin(a) * 0.145]}>
                        <sphereGeometry args={[0.032 + (k % 2) * 0.012, 11, 8]} />
                        <meshBasicMaterial color={k % 2 ? '#f5d0fe' : '#f0abfc'} transparent opacity={0.92} depthWrite={false} />
                      </mesh>
                    );
                  })}
                </group>
              )}
              {/* Kilau pantulan samar sosok Raka (kepala + badan mungil)
                  di permukaan depan gelembung; makin jelas saat dekat. */}
              {b.pop === 0 && (
                <group position={[0.07, -0.02, 0.185]} rotation={[0, 0, Math.sin(sim.phase * 2.2 + b.id) * 0.08]}>
                  <mesh position={[0, 0.055, 0]}>
                    <sphereGeometry args={[0.042, 10, 8]} />
                    <meshBasicMaterial color="#134e4a" transparent opacity={0.14 + progress * 0.2} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, -0.045, 0]}>
                    <capsuleGeometry args={[0.045, 0.075, 3, 8]} />
                    <meshBasicMaterial color="#134e4a" transparent opacity={0.12 + progress * 0.18} depthWrite={false} />
                  </mesh>
                  <mesh position={[0.055, -0.01, 0.012]} rotation={[0, 0, -0.7]}>
                    <capsuleGeometry args={[0.013, 0.07, 3, 6]} />
                    <meshBasicMaterial color="#134e4a" transparent opacity={0.12 + progress * 0.16} depthWrite={false} />
                  </mesh>
                </group>
              )}
              {/* Gelembung ibu: permukaannya memantulkan bayangan boss
                  samar (kubah + dua mata) saat melayang. */}
              {b.variant === 'mother' && b.pop === 0 && (
                <group position={[-0.07, 0.02, 0.165]} rotation={[0, 0, Math.sin(sim.phase * 1.8 + b.id) * 0.06]}>
                  <mesh scale={[1.3, 0.9, 0.35]}>
                    <sphereGeometry args={[0.105, 16, 12]} />
                    <meshBasicMaterial color="#14532d" transparent opacity={0.16 + progress * 0.1} depthWrite={false} />
                  </mesh>
                  {[-1, 1].map((side) => (
                    <mesh key={`mother-boss-eye-${side}`} position={[side * 0.045, 0.025, 0.032]}>
                      <sphereGeometry args={[0.013, 9, 7]} />
                      <meshBasicMaterial color="#052e16" transparent opacity={0.35 + progress * 0.2} depthWrite={false} />
                    </mesh>
                  ))}
                  <mesh position={[0, -0.035, 0.032]} rotation={[0, 0, Math.PI * 1.08]}>
                    <torusGeometry args={[0.04, 0.007, 6, 18, Math.PI * 0.84]} />
                    <meshBasicMaterial color="#052e16" transparent opacity={0.3 + progress * 0.18} depthWrite={false} />
                  </mesh>
                </group>
              )}
              {/* Tetesan yang baru mengenainya memercik kecil di atasnya. */}
              {b.pop === 0 && b.dripHitT !== undefined && b.dripHitT > 0.25 &&
                [0, 1, 2].map((k) => (
                  <mesh
                    key={`drip-hit-splash-${k}`}
                    position={[(k - 1) * 0.09, 0.24 + Math.sin(clamp01((b.dripHitT ?? 0) / 0.5) * Math.PI) * 0.05, 0.05]}
                    scale={[0.75, 1.3, 0.75]}
                  >
                    <sphereGeometry args={[0.022, 8, 7]} />
                    <meshBasicMaterial color="#bbf7d0" transparent opacity={0.85} depthWrite={false} />
                  </mesh>
                ))}
            </group>
            {/* Kombo 10: gelembung berikutnya berkilau emas sebentar
                saat muncul dari mulut boss (visual saja). */}
            {b.pop === 0 && b.goldT !== undefined && b.goldT > 0 && (
              <group position={[b.x + wobbleX, bubbleY, b.z]}>
                <mesh>
                  <sphereGeometry args={[(b.variant === 'mother' ? 0.92 : 0.68) * lowHpBubbleScale, 22, 16]} />
                  <meshBasicMaterial color="#facc15" transparent opacity={0.34 * clamp01(b.goldT ?? 0)} depthWrite={false} />
                </mesh>
                <mesh rotation={[Math.PI / 2.6, sim.phase * 2.4, 0]}>
                  <torusGeometry args={[(b.variant === 'mother' ? 0.95 : 0.71) * lowHpBubbleScale, 0.028, 7, 36]} />
                  <meshBasicMaterial color="#fde047" transparent opacity={0.9 * clamp01(b.goldT ?? 0)} depthWrite={false} />
                </mesh>
                {[0, 1, 2, 3, 4, 5].map((k) => {
                  const a = sim.phase * 5 + k * (Math.PI / 3);
                  const rr = (b.variant === 'mother' ? 1.0 : 0.76) * lowHpBubbleScale;
                  return (
                    <mesh
                      key={`gold-sparkle-${k}`}
                      position={[Math.cos(a) * rr, Math.sin(a * 1.4) * rr * 0.55, Math.sin(a) * rr * 0.5]}
                      rotation={[0, 0, a]}
                    >
                      <boxGeometry args={[0.16, 0.02, 0.008]} />
                      <meshBasicMaterial color="#fef9c3" transparent opacity={clamp01(b.goldT ?? 0)} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            )}
            {/* Gelembung ibu sesekali mengeluarkan satu gelembung
                mungil yang melayang ke dinding, menempel sebentar,
                lalu pecah dengan kilau kecil (visual saja). */}
            {b.variant === 'mother' && b.pop === 0 && (() => {
              const cyc = (sim.phase * 0.22 + (b.id % 7) * 0.23) % 1;
              if (cyc > 0.85) return null;
              const wallX = b.x >= 0 ? 4.5 : -4.5;
              const travel01 = clamp01(cyc / 0.45);
              const stick01 = clamp01((cyc - 0.45) / 0.25);
              const pop01 = clamp01((cyc - 0.7) / 0.15);
              const mx = b.x + (wallX - b.x) * smooth01(travel01);
              const my = bubbleY + Math.sin(travel01 * Math.PI) * 0.35 + stick01 * 0.08;
              return pop01 <= 0 ? (
                <mesh
                  position={[mx, my, b.z]}
                  scale={[1 - stick01 * 0.45, 1 + stick01 * 0.18, 1]}
                >
                  <sphereGeometry args={[0.11, 13, 10]} />
                  <meshBasicMaterial color="#f5d0fe" transparent opacity={0.8} depthWrite={false} />
                </mesh>
              ) : (
                <group position={[wallX, my, b.z]}>
                  <mesh rotation={[0, Math.PI / 2, 0]}>
                    <torusGeometry args={[0.1 + pop01 * 0.28, 0.013, 6, 22]} />
                    <meshBasicMaterial color="#f5d0fe" transparent opacity={0.85 * (1 - pop01)} depthWrite={false} />
                  </mesh>
                  {[0, Math.PI / 2].map((rot, k) => (
                    <mesh key={`mother-wall-spark-${k}`} rotation={[0, 0, rot + pop01 * 2]}>
                      <boxGeometry args={[0.26, 0.016, 0.007]} />
                      <meshBasicMaterial color="#ffffff" transparent opacity={0.9 * (1 - pop01)} depthWrite={false} />
                    </mesh>
                  ))}
                </group>
              );
            })()}
            {/* PECAH DETAIL: tetesan gel beterbangan searah ayunan,
                cincin kejut, sisa gel di lantai memudar */}
            {b.pop > 0.12 && (() => {
              const t = Math.min(1, (b.pop - 0.12) / 0.88);
              const color = b.variant === 'mother' ? '#f0abfc' : '#22c55e';
              const isMother = b.variant === 'mother';
              const count = free && isMother ? 34 : isMother ? 26 : 14;
              const ring2T = clamp01((t - 0.18) / 0.82);
              return (
                <group>
                  {Array.from({ length: count }, (_, i) => {
                    const a = (i / count) * Math.PI * 2 + b.id;
                    const speed = (0.7 + ((i * 53) % 10) / 10 * 1.1) * (free && isMother ? 1.48 : isMother ? 1.28 : 1);
                    return (
                      <mesh key={i} position={[
                        b.x + Math.cos(a) * speed * t * 1.15,
                        1.05 + Math.sin(a * 1.3) * speed * t * 0.8 - t * t * 1.5 + t * 0.7,
                        b.z + t * 1.3 + Math.sin(a) * speed * t * 0.5,
                      ]}>
                        <sphereGeometry args={[(free && isMother ? 0.14 : isMother ? 0.11 : 0.075) * (1 - t * 0.55), 8, 6]} />
                        <meshBasicMaterial color={i % 3 === 0 ? '#ecfccb' : color} transparent opacity={Math.max(0, 0.95 - t)} depthWrite={false} />
                      </mesh>
                    );
                  })}
                  <mesh position={[b.x, 1.05, b.z + t * 0.6]}>
                    <torusGeometry args={[0.35 + t * (free && isMother ? 2.15 : isMother ? 1.85 : 1.5), free && isMother ? 0.06 : isMother ? 0.05 : 0.035, 8, 36]} />
                    <meshBasicMaterial color={color} transparent opacity={Math.max(0, 0.8 - t)} depthWrite={false} />
                  </mesh>
                  {/* Gelembung ibu: cincin kejut kedua mengembang
                      berlapis menyusul cincin pertama. */}
                  {isMother && ring2T > 0 && (
                    <mesh position={[b.x, 1.05, b.z + ring2T * 0.6]}>
                      <torusGeometry args={[0.3 + ring2T * 1.45, 0.035, 8, 36]} />
                      <meshBasicMaterial color="#f5d0fe" transparent opacity={0.65 * (1 - ring2T)} depthWrite={false} />
                    </mesh>
                  )}
                  {/* Ditebas tepat di tengah jalur: percikan gel
                      membentuk mahkota kecil sesaat sebelum jatuh
                      dan menguap. */}
                  {b.crown && t < 0.55 &&
                    Array.from({ length: 9 }, (_, i) => {
                      const a = (i / 9) * Math.PI * 2 + b.id * 0.4;
                      const crownK = t / 0.55;
                      const rad = 0.24 + crownK * 0.22;
                      const cy = 1.08 + Math.sin(crownK * Math.PI) * (i % 2 === 0 ? 0.42 : 0.26) - crownK * crownK * 0.3;
                      return (
                        <group key={`crown-${i}`}>
                          <mesh
                            position={[b.x + Math.cos(a) * rad, cy, b.z + 0.25 + Math.sin(a) * rad * 0.7]}
                            scale={[0.8, 1.35, 0.8]}
                          >
                            <sphereGeometry args={[0.055 * (1 - crownK * 0.4), 9, 7]} />
                            <meshBasicMaterial color={i % 3 === 0 ? '#ecfccb' : color} transparent opacity={0.92 * (1 - crownK * 0.7)} depthWrite={false} />
                          </mesh>
                          {i % 2 === 0 && (
                            <mesh position={[b.x + Math.cos(a) * rad, cy + 0.09, b.z + 0.25 + Math.sin(a) * rad * 0.7]}>
                              <coneGeometry args={[0.035, 0.14 * (1 - crownK * 0.5), 7]} />
                              <meshBasicMaterial color={color} transparent opacity={0.85 * (1 - crownK * 0.7)} depthWrite={false} />
                            </mesh>
                          )}
                        </group>
                      );
                    })}
                  {/* Ditebas tepat di atas garis tebasan: bintang gel
                      kecil berputar pelan sebentar di atas titik
                      tebasan, lalu jatuh dan menguap. */}
                  {b.starGel && t < 0.72 && (() => {
                    const sk = t / 0.72;
                    return (
                      <group
                        position={[b.x, 1.5 - sk * sk * 0.85, b.z + 0.2]}
                        rotation={[0, 0, sim.phase * 2.4 + b.id]}
                        scale={1 - sk * 0.35}
                      >
                        {[0, Math.PI / 3, (2 * Math.PI) / 3].map((rot, i) => (
                          <mesh key={`star-gel-arm-${i}`} rotation={[0, 0, rot]}>
                            <boxGeometry args={[0.62, 0.09, 0.05]} />
                            <meshBasicMaterial
                              color={i === 0 ? '#ecfccb' : color}
                              transparent
                              opacity={0.92 * (1 - sk)}
                              depthWrite={false}
                            />
                          </mesh>
                        ))}
                        <mesh>
                          <sphereGeometry args={[0.11, 12, 9]} />
                          <meshBasicMaterial color={color} transparent opacity={0.95 * (1 - sk)} depthWrite={false} />
                        </mesh>
                        {[0, 1, 2, 3, 4, 5].map((i) => {
                          const a = (i / 6) * Math.PI * 2;
                          return (
                            <mesh key={`star-gel-tip-${i}`} position={[Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0]}>
                              <sphereGeometry args={[0.05, 9, 7]} />
                              <meshBasicMaterial color="#dcfce7" transparent opacity={0.9 * (1 - sk)} depthWrite={false} />
                            </mesh>
                          );
                        })}
                      </group>
                    );
                  })()}
                  {/* Lolos sampai ujung jalur: memercik di ujung lantai
                      (cincin + garis percik rata lantai); noda gel
                      kecilnya tertinggal sebagai genangan escape. */}
                  {b.escaped && (
                    <group>
                      <mesh position={[b.x, 0.12, RAKA_Z + 0.18]} rotation={[-Math.PI / 2, 0, 0]}>
                        <ringGeometry args={[0.14 + t * 0.5, 0.2 + t * 0.56, 26]} />
                        <meshBasicMaterial color="#bbf7d0" transparent opacity={0.75 * (1 - t)} side={2} depthWrite={false} />
                      </mesh>
                      {Array.from({ length: 8 }, (_, i) => {
                        const a = (i / 8) * Math.PI * 2 + b.id * 0.5;
                        const len = (i % 2 === 0 ? 0.55 : 0.36) * (0.4 + t * 0.9);
                        return (
                          <mesh
                            key={`escape-splash-${i}`}
                            position={[
                              b.x + Math.cos(a) * len * 0.55,
                              0.122,
                              RAKA_Z + 0.18 + Math.sin(a) * len * 0.55,
                            ]}
                            rotation={[0, -a, 0]}
                          >
                            <boxGeometry args={[len, 0.018, 0.06]} />
                            <meshBasicMaterial color={color} transparent opacity={0.8 * (1 - t)} depthWrite={false} />
                          </mesh>
                        );
                      })}
                    </group>
                  )}
                  <mesh position={[b.x, 0.112, b.z + 0.5]} rotation={[-Math.PI / 2, 0, b.id]}>
                    <circleGeometry args={[0.55 + t * 0.5, 20]} />
                    <meshBasicMaterial color={color} transparent opacity={Math.max(0, 0.55 - t * 0.55)} depthWrite={false} />
                  </mesh>
                  {/* Percikan menempel sesaat sebagai bintang kecil di
                      lantai, lalu cepat memudar di atas sisa gel. */}
                  {t < 0.62 &&
                    Array.from({ length: 9 }, (_, i) => {
                      const a = (i / 9) * Math.PI * 2 + b.id * 0.7;
                      const len = (i % 2 === 0 ? 0.62 : 0.4) * (0.55 + t * 0.8);
                      return (
                        <mesh
                          key={`star-splash-${i}`}
                          position={[
                            b.x + Math.cos(a) * len * 0.52,
                            0.118,
                            b.z + 0.42 + Math.sin(a) * len * 0.52,
                          ]}
                          rotation={[0, -a, 0]}
                        >
                          <boxGeometry args={[len, 0.018, i % 2 === 0 ? 0.075 : 0.055]} />
                          <meshBasicMaterial
                            color={i % 3 === 0 ? '#dcfce7' : color}
                            transparent
                            opacity={0.72 * (1 - t / 0.62)}
                            depthWrite={false}
                          />
                        </mesh>
                      );
                    })}
                  {/* Gelembung mungil naik dari pecahan lalu ikut pecah
                      menjadi cincin sangat tipis. */}
                  {Array.from({ length: 6 }, (_, i) => {
                    const localT = Math.max(0, Math.min(1, t * 1.18 - i * 0.055));
                    const a = i * 1.13 + b.id;
                    const bx = b.x + Math.cos(a) * (0.16 + i * 0.045) + Math.sin(sim.phase * 5 + i) * 0.025;
                    const by = 0.32 + localT * (0.72 + (i % 3) * 0.14);
                    const bz = b.z + 0.28 + Math.sin(a) * 0.18;
                    return localT < 0.86 ? (
                      <mesh key={`tiny-bubble-${i}`} position={[bx, by, bz]}>
                        <sphereGeometry args={[0.055 + (i % 3) * 0.018, 10, 8]} />
                        <meshBasicMaterial
                          color={b.variant === 'spiked' ? '#86efac' : '#dcfce7'}
                          transparent
                          opacity={0.62 * (1 - localT * 0.45)}
                          depthWrite={false}
                        />
                      </mesh>
                    ) : (
                      <mesh key={`tiny-bubble-${i}`} position={[bx, by, bz]}>
                        <torusGeometry args={[0.07 + (localT - 0.86) * 0.32, 0.008, 6, 18]} />
                        <meshBasicMaterial
                          color="#dcfce7"
                          transparent
                          opacity={0.55 * (1 - (localT - 0.86) / 0.14)}
                          depthWrite={false}
                        />
                      </mesh>
                    );
                  })}
                  {/* Cincin gel rata lantai mengembang sebentar, lalu
                      pecah menjadi tetesan kecil yang jatuh ke lantai
                      dan menguap. */}
                  {t < 0.5 && (
                    <mesh position={[b.x, 0.12, b.z + 0.35]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.35, 1]}>
                      <ringGeometry args={[0.3 + t * 1.5, 0.42 + t * 1.62, 34]} />
                      <meshBasicMaterial
                        color={color}
                        transparent
                        opacity={0.65 * (1 - t / 0.5)}
                        side={2}
                        depthWrite={false}
                      />
                    </mesh>
                  )}
                  {t >= 0.32 &&
                    Array.from({ length: 11 }, (_, i) => {
                      const lt = clamp01((t - 0.32) / 0.68);
                      const a = (i / 11) * Math.PI * 2 + b.id * 0.9;
                      const rad = 0.72 + (i % 3) * 0.16;
                      return (
                        <mesh
                          key={`ring-drop-${i}`}
                          position={[
                            b.x + Math.cos(a) * rad,
                            Math.max(0.13, 0.52 - lt * lt * 0.46),
                            b.z + 0.35 + Math.sin(a) * rad * 0.8,
                          ]}
                          scale={[1, 1 + lt * 0.6, 1]}
                        >
                          <sphereGeometry args={[0.05 * (1 - lt * 0.55), 8, 7]} />
                          <meshBasicMaterial
                            color={i % 3 === 0 ? '#dcfce7' : color}
                            transparent
                            opacity={0.85 * (1 - lt)}
                            depthWrite={false}
                          />
                        </mesh>
                      );
                    })}
                  {/* Pecah di udara: tetesan gel jatuh seperti hujan
                      kecil ke lantai dan membentuk genangan mungil
                      yang menguap. */}
                  {free && Array.from({ length: isMother ? 16 : 10 }, (_, i) => {
                    const lt = clamp01(t * 1.25 - (i % 5) * 0.07);
                    const rx = b.x + Math.sin(i * 2.39 + b.id) * (0.25 + (i % 4) * 0.17) * (isMother ? 1.35 : 1);
                    const rz = b.z + 0.3 + Math.cos(i * 1.91 + b.id) * (0.2 + (i % 3) * 0.16);
                    const ry = 1.05 - lt * lt * 0.92;
                    return (
                      <group key={`burst-rain-${i}`}>
                        {lt < 0.92 && (
                          <mesh position={[rx, Math.max(0.16, ry), rz]} scale={[0.75, 1.35, 0.75]}>
                            <sphereGeometry args={[0.045 * (1 - lt * 0.3), 8, 7]} />
                            <meshBasicMaterial color={i % 3 === 0 ? '#dcfce7' : color} transparent opacity={0.85 * (1 - lt * 0.35)} depthWrite={false} />
                          </mesh>
                        )}
                        {lt >= 0.8 && (
                          <mesh position={[rx, 0.114, rz]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.35, 1]}>
                            <circleGeometry args={[0.05 + (lt - 0.8) * 0.55, 14]} />
                            <meshBasicMaterial color={color} transparent opacity={0.5 * (1 - (lt - 0.8) / 0.2)} depthWrite={false} />
                          </mesh>
                        )}
                      </group>
                    );
                  })}
                  {/* Gelembung ibu saat pecah melepaskan 2-3 gelembung
                      mungil yang melayang naik sebentar lalu pecah
                      sendiri di udara — murni visual, tanpa hitbox,
                      tanpa skor, tanpa memengaruhi jalur. */}
                  {isMother &&
                    Array.from({ length: 2 + (b.id % 2) }, (_, i) => {
                      const lt = clamp01(t * 1.15 - i * 0.09);
                      const px = b.x + (i - 1) * 0.42 + Math.sin(sim.phase * 4 + i * 2) * 0.05;
                      const py = 1.05 + lt * 1.05;
                      return lt < 0.82 ? (
                        <mesh key={`mother-mini-${i}`} position={[px, py, b.z + 0.25]}>
                          <sphereGeometry args={[0.13 + (i % 2) * 0.04, 13, 10]} />
                          <meshBasicMaterial color="#f5d0fe" transparent opacity={0.78 * (1 - lt * 0.35)} depthWrite={false} />
                        </mesh>
                      ) : (
                        <mesh key={`mother-mini-${i}`} position={[px, py, b.z + 0.25]}>
                          <torusGeometry args={[0.14 + (lt - 0.82) * 0.65, 0.014, 6, 22]} />
                          <meshBasicMaterial color="#f5d0fe" transparent opacity={0.8 * (1 - (lt - 0.82) / 0.18)} depthWrite={false} />
                        </mesh>
                      );
                    })}
                  {/* Gelembung beracun saat pecah: uap hijaunya membentuk
                      wajah kecil tersenyum sebentar lalu menguap. */}
                  {b.variant === 'spiked' && t < 0.85 && (
                    <group position={[b.x, 1.15 + t * 0.75, b.z + 0.35]}>
                      {[-1, 1].map((side) => (
                        <mesh key={`poison-face-eye-${side}`} position={[side * 0.17, 0.13, 0]} scale={[1.25, 0.75, 0.6]}>
                          <sphereGeometry args={[0.085, 11, 8]} />
                          <meshBasicMaterial color="#22c55e" transparent opacity={0.5 * Math.sin(clamp01(t / 0.85) * Math.PI)} depthWrite={false} />
                        </mesh>
                      ))}
                      <mesh position={[0, -0.02, 0]} rotation={[0, 0, Math.PI * 1.08]}>
                        <torusGeometry args={[0.2, 0.045, 7, 24, Math.PI * 0.84]} />
                        <meshBasicMaterial color="#4ade80" transparent opacity={0.55 * Math.sin(clamp01(t / 0.85) * Math.PI)} depthWrite={false} />
                      </mesh>
                      <mesh position={[0, 0.02, -0.06]} scale={[1.35, 0.95, 0.6]}>
                        <sphereGeometry args={[0.3, 14, 10]} />
                        <meshBasicMaterial color="#16a34a" transparent opacity={0.16 * Math.sin(clamp01(t / 0.85) * Math.PI)} depthWrite={false} />
                      </mesh>
                    </group>
                  )}
                  {/* Gelembung beracun: uap hijau naik membentuk awan
                      kecil di atas pecahan lalu hilang. */}
                  {b.variant === 'spiked' &&
                    [0, 1, 2].map((i) => {
                      const lt = clamp01(t * 1.05 - i * 0.08);
                      return (
                        <mesh
                          key={`poison-cloud-${i}`}
                          position={[
                            b.x + (i - 1) * 0.3 * (0.5 + lt * 0.7),
                            0.75 + lt * 0.95 + (i === 1 ? 0.16 : 0),
                            b.z + 0.3,
                          ]}
                          scale={[1.35, 0.68, 1]}
                        >
                          <sphereGeometry args={[0.2 + lt * 0.3, 13, 10]} />
                          <meshBasicMaterial
                            color="#16a34a"
                            transparent
                            opacity={0.26 * Math.sin(Math.min(1, lt) * Math.PI)}
                            depthWrite={false}
                          />
                        </mesh>
                      );
                    })}
                  {/* Gelembung beracun meninggalkan kepulan uap hijau
                      tipis yang mengembang dan naik perlahan. */}
                  {b.variant === 'spiked' &&
                    Array.from({ length: 7 }, (_, i) => {
                      const localT = Math.max(0, Math.min(1, t * 1.08 - i * 0.045));
                      const a = i * 0.91 + b.id;
                      return (
                        <mesh
                          key={`poison-vapor-${i}`}
                          position={[
                            b.x + Math.cos(a) * (0.12 + localT * 0.34),
                            0.42 + localT * (0.85 + (i % 3) * 0.18),
                            b.z + 0.3 + Math.sin(a) * (0.1 + localT * 0.22),
                          ]}
                          scale={[1.25, 0.72, 1]}
                        >
                          <sphereGeometry args={[0.14 + localT * 0.24 + (i % 2) * 0.035, 12, 9]} />
                          <meshBasicMaterial
                            color="#22c55e"
                            transparent
                            opacity={0.2 * (1 - localT)}
                            depthWrite={false}
                          />
                        </mesh>
                      );
                    })}
                </group>
              );
            })()}
            {/* Gelembung beracun: uap hijau di atasnya membentuk
                pusaran kecil yang berputar pelan saat melayang. */}
            {b.variant === 'spiked' && b.pop === 0 && (
              <group position={[b.x + wobbleX, bubbleY + 0.62, b.z]}>
                {[0, 1, 2, 3, 4, 5].map((k) => {
                  const cyc = (sim.phase * 0.5 + k / 6 + (b.id % 5) * 0.17) % 1;
                  const a = sim.phase * 2.6 + k * (Math.PI / 3) + cyc * 2.4;
                  const rr = 0.3 * (1 - cyc * 0.72);
                  return (
                    <mesh
                      key={`poison-swirl-${k}`}
                      position={[Math.cos(a) * rr, cyc * 0.55, Math.sin(a) * rr]}
                      scale={[1.3, 0.65, 1]}
                    >
                      <sphereGeometry args={[0.09 + cyc * 0.07, 11, 8]} />
                      <meshBasicMaterial color="#22c55e" transparent opacity={0.34 * (1 - cyc)} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            )}
            {/* Ikon peringatan di atas gelembung berduri */}
            {b.variant === 'spiked' && b.pop === 0 && (
              <group position={[b.x, 2.05 + Math.sin(sim.phase * 5 + b.id) * 0.05, b.z]}>
                <mesh rotation={[0, 0, 0]}>
                  <coneGeometry args={[0.17, 0.3, 3]} />
                  <meshBasicMaterial color="#ef4444" transparent opacity={0.95} />
                </mesh>
                <mesh position={[0, 0.015, 0.035]}>
                  <boxGeometry args={[0.035, 0.13, 0.02]} />
                  <meshBasicMaterial color="#ffffff" />
                </mesh>
                <mesh position={[0, -0.085, 0.035]}>
                  <sphereGeometry args={[0.025, 8, 8]} />
                  <meshBasicMaterial color="#ffffff" />
                </mesh>
              </group>
            )}
          </group>
        );
      })}
      {sim.gels.map((g) => {
        const progress = Math.max(0, Math.min(1, (g.z - SPAWN_Z) / (RAKA_Z - SPAWN_Z)));
        const shadowR = 0.3 + progress * 0.36;
        return (
          <group key={g.id}>
            {!g.deflected && (
              <>
                <mesh position={[g.x, 0.104, g.z]} rotation={[-Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[shadowR, 24]} />
                  <meshBasicMaterial color="#164e63" transparent opacity={0.35 + progress * 0.25} depthWrite={false} />
                </mesh>
                <mesh position={[g.x, 1.05, g.z]} rotation={[sim.phase * 2, 0, 0]}>
                  <torusGeometry args={[0.27, 0.025, 8, 24]} />
                  <meshBasicMaterial color="#67e8f9" transparent opacity={0.85} />
                </mesh>
              </>
            )}
            <SlimeGelBall key={g.id} position={[g.x, 1.05, g.z]} isDeflected={g.deflected} phase={sim.phase} scale={2.1} />
          </group>
        );
      })}
      {/* Anak buah = aset MiniSlime ASLI pemain, melompat-lompat di
          tepi arena mengawal boss (di luar jalur tebasan). */}
      {[-4.7, 4.7].map((x, i) => {
        const hop = Math.abs(Math.sin(sim.phase * 2.6 + i * 2.4));
        return (
          <group key={`mini-slime-${i}`} position={[x, hop * 0.42, -7.5 - i * 5]} scale={[1.25, 1.25 * (1 - hop * 0.18), 1.25]}>
            <MiniSlime animPhase={sim.phase + i * 1.8} />
          </group>
        );
      })}
      {sim.effects.map((e) => (
        <FloatingScore key={e.id} effect={e} />
      ))}
      {sim.waveFxT > 0 && <WindSlashWave position={[sim.rakaX, 0.7, RAKA_Z - 0.25]} slashArc={sim.waveFxT} />}
      {/* Busur ayunan menyendok selebar jalur aktif saja, berpusat di
          jalur itu — sapuan menyamping dari bawah ke atas, tampilan
          cocok dengan wilayah yang benar-benar kena (hanya gelembung
          di jalur aktif). */}
      {sim.slashT >= 0 && sim.slashT < SLASH_HOLD_END && (
        <group position={[(LANE_X[sim.lane + 1] ?? 0), 0.62, 0.95]} scale={[0.62, 1, 1]}>
          <mesh rotation={[0, 0, 0.78 - scoopA * 0.34]}>
            <torusGeometry args={[0.95, 0.045, 8, 36, 1.95]} />
            <meshBasicMaterial color="#a5f3fc" transparent opacity={slashHeld ? 0.8 : 0.5} depthWrite={false} />
          </mesh>
          <mesh rotation={[0, 0, 0.9 - scoopA * 0.34]}>
            <torusGeometry args={[0.78, 0.03, 8, 32, 1.8]} />
            <meshBasicMaterial color="#fef08a" transparent opacity={slashHeld ? 0.65 : 0.4} depthWrite={false} />
          </mesh>
        </group>
      )}
      {/* Orang pertama: hanya tangan + sekop di tepi bawah layar.
          Ayunannya menyendok menyamping dari bawah ke atas. */}
      <FirstPersonView
        eye={[sim.rakaX * 0.82, 2.05 + hop01 * 0.07 - anticipate01 * 0.1, 6.35]}
        target={[sim.rakaX * 0.25, 1.15 - anticipate01 * 0.06, -10]}
        shake={sim.hurtT > 0 ? 1 : 0}
        phase={sim.phase}
        bob={sim.moving ? 0.012 : 0}
      >
        <group
          position={[scoopHandX, scoopHandY, hitRecoil01 * 0.035]}
          rotation={[
            0.1 - scoopA * 0.12 + hitRecoil01 * 0.045,
            -0.18 + scoopA * 0.28 - sim.aimDir * scoopA * 0.2,
            scoopRotZ + shovelVibration,
          ]}
          scale={0.46}
        >
          <FpHand side="right" />
          {/* Genggaman mengerat saat gelembung mendekat di jalur aktif:
              jari-jari menutup rapat melingkari gagang sekop. */}
          {sim.grip01 > 0.03 && (
            <group>
              {[0, 1, 2].map((i) => (
                <group key={`grip-finger-${i}`}>
                  <mesh
                    position={[-0.032 + sim.grip01 * 0.02, -0.028 + i * 0.03, -0.056 + sim.grip01 * 0.016]}
                    rotation={[0.5, 0, 0.25 - sim.grip01 * 0.18]}
                  >
                    <capsuleGeometry args={[0.0135 + sim.grip01 * 0.004, 0.038, 3, 8]} />
                    <meshStandardMaterial color="#f2c79b" roughness={0.55} />
                  </mesh>
                  <mesh
                    position={[-0.045 + sim.grip01 * 0.014, -0.02 + i * 0.03, -0.03]}
                    scale={1 + sim.grip01 * 0.3}
                  >
                    <sphereGeometry args={[0.016, 9, 7]} />
                    <meshStandardMaterial color="#ffe2c6" roughness={0.55} />
                  </mesh>
                </group>
              ))}
              <mesh
                position={[0.05 - sim.grip01 * 0.014, 0.02, -0.032 + sim.grip01 * 0.01]}
                rotation={[0.4, 0, -0.7 + sim.grip01 * 0.25]}
              >
                <capsuleGeometry args={[0.0145 + sim.grip01 * 0.003, 0.04, 3, 8]} />
                <meshStandardMaterial color="#f2c79b" roughness={0.55} />
              </mesh>
            </group>
          )}
          <group position={[0.01, 0.02, -0.02]} rotation={[0, 0, shovelVibration * 1.7 + shovelSpinAngle]}>
            <RakaShovel slashArc={slashArc01} charged={specialReady(sim.core)} />
            {/* Sesudah mengenai gelembung: ujung sekop berkilau basah
                sebentar, lalu gelnya menetes (di bawah). */}
            {sim.gelOnShovelT > 0.85 && (
              <group position={[0, 0.46, 0.045]}>
                <mesh scale={[1.5, 0.55, 0.3]}>
                  <sphereGeometry args={[0.055, 12, 9]} />
                  <meshBasicMaterial
                    color="#ecfccb"
                    transparent
                    opacity={0.75 * clamp01((sim.gelOnShovelT - 0.85) / 0.55)}
                    depthWrite={false}
                  />
                </mesh>
                {[0, Math.PI / 2].map((rot, i) => (
                  <mesh key={`wet-glint-${i}`} rotation={[0, 0, rot + sim.phase * 1.5]}>
                    <boxGeometry args={[0.16, 0.012, 0.006]} />
                    <meshBasicMaterial
                      color="#ffffff"
                      transparent
                      opacity={0.8 * clamp01((sim.gelOnShovelT - 0.85) / 0.55)}
                      depthWrite={false}
                    />
                  </mesh>
                ))}
              </group>
            )}
            {/* Uap racun menempel: sekop berkilau hijau pudar sebentar
                sesudah gelembung beracun pecah di dekat Raka. */}
            {poisonGlow01 > 0.02 && (
              <group position={[0, 0.42, 0.045]}>
                <mesh scale={[1.45, 1.85, 0.35]}>
                  <sphereGeometry args={[0.085, 14, 10]} />
                  <meshBasicMaterial color="#86efac" transparent opacity={0.42 * Math.sin(poisonGlow01 * Math.PI)} depthWrite={false} />
                </mesh>
                {[0, 1, 2].map((i) => {
                  const cyc = (sim.phase * 0.9 + i / 3) % 1;
                  return (
                    <mesh
                      key={`poison-wisp-${i}`}
                      position={[Math.sin(sim.phase * 3 + i * 2.1) * 0.07, 0.05 + cyc * 0.16, 0.02]}
                      scale={[1.3, 0.7, 0.6]}
                    >
                      <sphereGeometry args={[0.035 + cyc * 0.04, 10, 8]} />
                      <meshBasicMaterial color="#4ade80" transparent opacity={0.35 * (1 - cyc) * Math.sin(poisonGlow01 * Math.PI)} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            )}
            {/* Tiga tebasan beruntun tanpa meleset: sekop berkilau
                hijau pudar sebentar (visual saja). */}
            {mintGlow01 > 0.02 && (
              <group position={[0, 0.42, 0.05]}>
                <mesh scale={[1.5, 1.9, 0.35]}>
                  <sphereGeometry args={[0.088, 14, 10]} />
                  <meshBasicMaterial color="#a7f3d0" transparent opacity={0.5 * Math.sin(mintGlow01 * Math.PI)} depthWrite={false} />
                </mesh>
                {[0, 1, 2, 3].map((i) => {
                  const a = sim.phase * 5 + i * 1.7;
                  return (
                    <mesh
                      key={`mint-spark-${i}`}
                      position={[Math.cos(a) * 0.12, Math.sin(a) * 0.17, 0.03]}
                      rotation={[0, 0, a]}
                    >
                      <boxGeometry args={[0.075, 0.01, 0.005]} />
                      <meshBasicMaterial color="#ecfdf5" transparent opacity={0.9 * Math.sin(mintGlow01 * Math.PI)} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            )}
            {/* Sekop ditancapkan ke lantai saat diam lama: cincin gel
                kecil di ujung mata sekop selama tertancap. */}
            {plant01 > 0.03 && (
              <group position={[0, 0.47, 0.045]}>
                <mesh rotation={[Math.PI / 2.4, 0, 0]}>
                  <torusGeometry args={[0.09 + plant01 * 0.05, 0.012, 6, 24]} />
                  <meshBasicMaterial color="#86efac" transparent opacity={0.8 * plant01} depthWrite={false} />
                </mesh>
                {[0, 1, 2].map((i) => (
                  <mesh
                    key={`plant-drop-${i}`}
                    position={[(i - 1) * 0.07 * plant01, -0.05 - plant01 * 0.05, 0.01]}
                    scale={[0.75, 1.3, 0.75]}
                  >
                    <sphereGeometry args={[0.018, 8, 7]} />
                    <meshBasicMaterial color="#bbf7d0" transparent opacity={0.85 * plant01} depthWrite={false} />
                  </mesh>
                ))}
              </group>
            )}
            {/* Pindah jalur: sekop terseret tipis dan berkilau basah
                sebentar selama meluncur dan sesaat sesudah mendarat. */}
            {free && (sim.moving || sim.slideDustT > 0.25) && (
              <group position={[0, 0.44, 0.05]}>
                <mesh scale={[1.5, 0.6, 0.3]}>
                  <sphereGeometry args={[0.055, 12, 9]} />
                  <meshBasicMaterial color="#e0f2fe" transparent opacity={sim.moving ? 0.7 : 0.45} depthWrite={false} />
                </mesh>
                {[0, Math.PI / 2].map((rot, i) => (
                  <mesh key={`drag-glint-${i}`} rotation={[0, 0, rot + sim.phase * 2.2]}>
                    <boxGeometry args={[0.15, 0.011, 0.006]} />
                    <meshBasicMaterial color="#ffffff" transparent opacity={sim.moving ? 0.85 : 0.55} depthWrite={false} />
                  </mesh>
                ))}
                {[0, 1, 2].map((i) => {
                  const cyc = (sim.phase * 2.4 + i / 3) % 1;
                  return (
                    <mesh
                      key={`drag-drop-${i}`}
                      position={[(i - 1) * 0.045, -0.06 - cyc * 0.22, 0.01]}
                      scale={[0.7, 1.3, 0.7]}
                    >
                      <sphereGeometry args={[0.016 * (1 - cyc * 0.4), 8, 7]} />
                      <meshBasicMaterial color="#bae6fd" transparent opacity={0.8 * (1 - cyc)} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            )}
            {/* Kombo 5+: sekop berkilau emas sebentar; kombo 7+ lebih terang. */}
            {comboFlash01 > 0.02 && (
              <group position={[0, 0.4, 0.04]}>
                <mesh scale={[1.35, 1.7, 0.35]}>
                  <sphereGeometry args={[0.085, 14, 10]} />
                  <meshBasicMaterial color="#facc15" transparent opacity={Math.min(0.85, 0.4 * comboFlash01 * goldStrong)} depthWrite={false} />
                </mesh>
                {[0, 1, 2, 3].map((i) => {
                  const a = sim.phase * 6 + i * 1.7;
                  return (
                    <mesh
                      key={`gold-spark-${i}`}
                      position={[Math.cos(a) * 0.11, Math.sin(a) * 0.16, 0.03]}
                      rotation={[0, 0, a]}
                    >
                      <boxGeometry args={[0.07, 0.01, 0.005]} />
                      <meshBasicMaterial color="#fef08a" transparent opacity={Math.min(1, 0.9 * comboFlash01 * goldStrong)} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            )}
            {sim.gelOnShovelT > 0 && (
              <group>
                <mesh position={[0, 0.34, 0.02]} scale={[1, 0.75, 0.6]}>
                  <sphereGeometry args={[0.075 * Math.min(1, sim.gelOnShovelT), 10, 8]} />
                  <meshBasicMaterial color="#4ade80" transparent opacity={0.9} depthWrite={false} />
                </mesh>
                {/* Sisa gel di ujung sekop membentuk wajah kecil
                    tersenyum sebentar sebelum menetes dan menguap. */}
                {sim.gelOnShovelT > 0.5 && (
                  <group position={[0, 0.345, 0.068]}>
                    {[-1, 1].map((side) => (
                      <mesh key={`shovel-gel-eye-${side}`} position={[side * 0.026, 0.016, 0]}>
                        <sphereGeometry args={[0.008, 8, 7]} />
                        <meshBasicMaterial color="#052e16" transparent opacity={0.85} depthWrite={false} />
                      </mesh>
                    ))}
                    <mesh position={[0, -0.004, 0]} rotation={[0, 0, Math.PI * 1.08]}>
                      <torusGeometry args={[0.028, 0.006, 6, 18, Math.PI * 0.84]} />
                      <meshBasicMaterial color="#052e16" transparent opacity={0.85} depthWrite={false} />
                    </mesh>
                  </group>
                )}
                {sim.gelOnShovelT <= 0.4 && (
                  <mesh position={[0.015, 0.3 + (0.4 - sim.gelOnShovelT) * 0.18, 0.04]} scale={[1.3, 0.7, 0.7]}>
                    <sphereGeometry args={[0.035 + (0.4 - sim.gelOnShovelT) * 0.05, 10, 8]} />
                    <meshBasicMaterial color="#bbf7d0" transparent opacity={0.45 * clamp01(sim.gelOnShovelT / 0.4)} depthWrite={false} />
                  </mesh>
                )}
                <mesh
                  position={[0.02, 0.34 - ((sim.phase * 1.6) % 1) * 0.3, 0.03]}
                  scale={[0.7, 1.3, 0.7]}
                >
                  <sphereGeometry args={[0.03, 8, 8]} />
                  <meshBasicMaterial
                    color="#86efac"
                    transparent
                    opacity={0.85 * (1 - ((sim.phase * 1.6) % 1))}
                    depthWrite={false}
                  />
                </mesh>
              </group>
            )}
          </group>
        </group>
        {/* Jejak busur ayunan menyendok di ruang layar: mengikuti
            sapuan mata sekop dari kiri-bawah naik ke kanan-atas,
            paling jelas saat pose akhir ayunan ditahan. */}
        {sim.slashT >= 0 && (
          <group position={[scoopHandX, scoopHandY, -0.07]}>
            <mesh rotation={[0, 0, scoopArcRotZ]}>
              <torusGeometry args={[0.27, slashHeld ? 0.011 : 0.008, 8, 40, scoopArcLen]} />
              <meshBasicMaterial color="#a5f3fc" transparent opacity={slashHeld ? 0.95 : 0.6} depthWrite={false} />
            </mesh>
            <mesh rotation={[0, 0, scoopArcRotZ + 0.12]}>
              <torusGeometry args={[0.215, 0.007, 8, 36, scoopArcLen * 0.85]} />
              <meshBasicMaterial color="#ecfeff" transparent opacity={slashHeld ? 0.85 : 0.5} depthWrite={false} />
            </mesh>
            <mesh rotation={[0, 0, scoopArcRotZ - 0.1]}>
              <torusGeometry args={[0.325, 0.006, 8, 40, scoopArcLen * 0.92]} />
              <meshBasicMaterial color="#fef08a" transparent opacity={slashHeld ? 0.7 : 0.4} depthWrite={false} />
            </mesh>
            {/* Jejak busur sangat tipis yang tertinggal di belakang
                mata sekop selama fase menyendok ke depan. */}
            {scoopPhase01 >= 0 &&
              [0.16, 0.3].map((lag, i) => (
                <mesh key={`scoop-trail-${i}`} rotation={[0, 0, scoopArcRotZ + lag]}>
                  <torusGeometry args={[0.27 - i * 0.035, 0.0035, 6, 40, scoopArcLen * (0.8 - i * 0.14)]} />
                  <meshBasicMaterial
                    color="#e0f2fe"
                    transparent
                    opacity={0.38 * (1 - scoopPhase01 * 0.55) - i * 0.12}
                    depthWrite={false}
                  />
                </mesh>
              ))}
          </group>
        )}
        {/* Dada Raka di tepi bawah layar: naik-turun bernapas pelan;
            saat gelembung sudah sangat dekat ia menahan napas (dada
            berhenti bergerak) sampai gelembung ditebas atau lolos.
            Kombo 7+: senyum lebar + pipi merona sebentar. Semua
            dijepit di tengah bawah bingkai aman HP/tablet. */}
        <group
          position={[
            -vmX / vmScale,
            (-camHalfH * 1.07 - vmY) / vmScale - (anticipate01 * 0.035) / vmScale -
              (chestHold ? 0 : Math.sin(sim.phase * 2.1) * 0.008) / vmScale -
              (Math.sin(sim.phase * 1.7) * 0.004) / vmScale,
            -0.04,
          ]}
        >
          <mesh scale={[1.9, 0.7, 0.5]}>
            <sphereGeometry args={[0.085, 18, 12]} />
            <meshStandardMaterial color="#C8643C" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.038, 0.02]} scale={[1.15, 0.32, 0.4]}>
            <sphereGeometry args={[0.06, 14, 10]} />
            <meshStandardMaterial color="#F5EFE6" roughness={0.72} />
          </mesh>
          {/* Gelembung beracun sudah sangat dekat: mata Raka membesar
              sebentar (putih mata + pupil membesar, alis terangkat). */}
          {eyesWide01 > 0.03 && (
            <group position={[0, 0.135, 0.03]}>
              {[-1, 1].map((side) => (
                <group key={`wide-eye-${side}`} position={[side * 0.048, 0, 0]}>
                  <mesh scale={[0.8 + eyesWide01 * 0.45, 1 + eyesWide01 * 0.75, 0.45]}>
                    <sphereGeometry args={[0.026, 13, 10]} />
                    <meshBasicMaterial color="#ffffff" transparent opacity={0.96} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, 0.002, 0.014]} scale={[1, 1 + eyesWide01 * 0.5, 0.5]}>
                    <sphereGeometry args={[0.011 + eyesWide01 * 0.006, 10, 8]} />
                    <meshBasicMaterial color="#1c1917" transparent opacity={0.97} depthWrite={false} />
                  </mesh>
                  <mesh
                    position={[0, 0.038 + eyesWide01 * 0.018, 0.01]}
                    rotation={[0, 0, side * (0.25 + eyesWide01 * 0.3)]}
                  >
                    <boxGeometry args={[0.045, 0.009, 0.008]} />
                    <meshBasicMaterial color="#292524" transparent opacity={0.92} depthWrite={false} />
                  </mesh>
                </group>
              ))}
            </group>
          )}
          {/* Gelembung beracun pecah di dekatnya: Raka menahan napas
              (dada berhenti, di atas) dan menutup mata sebentar
              lalu kembali bersiap. */}
          {breathEyes01 > 0.03 && eyesWide01 <= 0.03 && (
            <group position={[0, 0.135, 0.032]}>
              {[-1, 1].map((side) => (
                <group key={`closed-eye-${side}`} position={[side * 0.048, 0, 0]}>
                  <mesh rotation={[0, 0, Math.PI * 1.08]}>
                    <torusGeometry args={[0.026, 0.006, 6, 20, Math.PI * 0.84]} />
                    <meshBasicMaterial color="#292524" transparent opacity={0.95 * breathEyes01} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, 0.034, 0.004]} rotation={[0, 0, side * -0.18]}>
                    <boxGeometry args={[0.045, 0.008, 0.007]} />
                    <meshBasicMaterial color="#292524" transparent opacity={0.9 * breathEyes01} depthWrite={false} />
                  </mesh>
                </group>
              ))}
              <mesh position={[0, -0.045, 0.006]} scale={[1.25, 0.55, 0.5]}>
                <sphereGeometry args={[0.016, 10, 8]} />
                <meshBasicMaterial color="#7c2d12" transparent opacity={0.9 * breathEyes01} depthWrite={false} />
              </mesh>
            </group>
          )}
          {comboSmile01 > 0.03 && (
            <group position={[0, 0.078, 0.03]}>
              <mesh rotation={[0, 0, Math.PI * 1.05]}>
                <torusGeometry args={[0.055, 0.009, 7, 24, Math.PI * 0.9]} />
                <meshBasicMaterial color="#7c2d12" transparent opacity={0.95 * Math.sin(comboSmile01 * Math.PI)} depthWrite={false} />
              </mesh>
              {[-1, 1].map((side) => (
                <mesh key={`cheek-${side}`} position={[side * 0.085, 0.005, 0]} scale={[1.25, 0.7, 0.5]}>
                  <sphereGeometry args={[0.026, 11, 8]} />
                  <meshBasicMaterial color="#fda4af" transparent opacity={0.75 * Math.sin(comboSmile01 * Math.PI)} depthWrite={false} />
                </mesh>
              ))}
            </group>
          )}
        </group>
        {/* Gelembung beracun mendekat: Raka menutup hidung sebentar
            dengan lengan kiri lalu kembali bersiap. Dijepit di
            tengah bawah bingkai aman HP/tablet. */}
        {noseCover01 > 0.03 && (
          <group
            position={[
              (-vmX - camHalfW * 0.06) / vmScale,
              (-camHalfH * 0.16 - vmY - (1 - noseCover01) * camHalfH * 0.55) / vmScale,
              0.02,
            ]}
            rotation={[0, 0, 1.42 - noseCover01 * 0.14]}
            scale={0.9 / vmScale}
          >
            <FpHand side="left" />
            {[0, 1, 2].map((k) => {
              const cyc = (sim.phase * 1.1 + k / 3) % 1;
              return (
                <mesh
                  key={`nose-vapor-${k}`}
                  position={[0.1 + cyc * 0.09, -0.05 + k * 0.045, -0.03]}
                  scale={[1.3, 0.7, 0.7]}
                >
                  <sphereGeometry args={[0.02 + cyc * 0.025, 9, 7]} />
                  <meshBasicMaterial color="#4ade80" transparent opacity={0.3 * (1 - cyc) * noseCover01} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        )}
        {/* Raka menyeka keringat dari dahi dengan punggung tangan kiri
            saat tidak ada gelembung di jalurnya; sapuannya dijepit di
            bingkai aman HP/tablet dan memercikkan tetes keringat. */}
        {wipe01 >= 0 && (
          <group
            position={[(wipeAbsX - vmX) / vmScale, (wipeAbsY - vmY) / vmScale, 0.03]}
            rotation={[0, 0, -1.35 + Math.sin(wipeSweep * Math.PI) * 0.18]}
            scale={0.85 / vmScale}
          >
            <FpHand side="left" />
            {[0, 1, 2, 3].map((k) => {
              const flick = clamp01((wipe01 - 0.35 - k * 0.09) / 0.4);
              return flick > 0 && flick < 1 ? (
                <mesh
                  key={`sweat-flick-${k}`}
                  position={[
                    0.05 + flick * (0.1 + k * 0.035),
                    0.04 + Math.sin(flick * Math.PI) * 0.05 - flick * flick * 0.09,
                    -0.02,
                  ]}
                  scale={[0.75, 1.3, 0.75]}
                >
                  <sphereGeometry args={[0.014 * (1 - flick * 0.4), 8, 8]} />
                  <meshBasicMaterial color="#bae6fd" transparent opacity={0.9 * (1 - flick)} depthWrite={false} />
                </mesh>
              ) : null;
            })}
          </group>
        )}
        {/* Ikon gelembung kecil di HUD dekat penghitung gelombang:
            berdenyut sekali tiap gelembung baru muncul dari mulut
            boss. Dijepit di bingkai aman HP/tablet. */}
        {free && sim.status === 'playing' && (() => {
          const pulse01 = sim.hudBubblePulseT > 0
            ? Math.sin(clamp01(1 - sim.hudBubblePulseT / 0.45) * Math.PI)
            : 0;
          const iconR = 0.011 * (1 + pulse01 * 0.5);
          return (
            <group
              position={[
                (-camHalfW * 0.3 - vmX) / vmScale,
                (camHalfH * 0.87 - vmY) / vmScale,
                0.02,
              ]}
              scale={1 / vmScale}
            >
              <mesh>
                <sphereGeometry args={[iconR, 16, 12]} />
                <meshBasicMaterial color="#4ade80" transparent opacity={0.55 + pulse01 * 0.35} depthWrite={false} />
              </mesh>
              <mesh rotation={[Math.PI / 2.4, sim.phase * 0.8, 0]}>
                <torusGeometry args={[iconR * 1.05, 0.0035, 6, 26]} />
                <meshBasicMaterial color="#bbf7d0" transparent opacity={0.75 + pulse01 * 0.25} depthWrite={false} />
              </mesh>
              <mesh position={[-iconR * 0.35, iconR * 0.4, iconR * 0.8]}>
                <sphereGeometry args={[iconR * 0.28, 9, 7]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthWrite={false} />
              </mesh>
              {/* Penghitung kecil gelembung tersisa di gelombang ini
                  di samping ikon gelembung: berkurang tiap gelembung
                  ditebas atau lolos. Angka segmen geometris kecil,
                  muat utuh di bingkai aman HP/tablet. */}
              {(() => {
                const digits = String(waveRemaining).split('');
                const plateW = digits.length * 0.0115 + 0.008;
                return (
                  <group position={[0.016 + plateW / 2, 0, 0]}>
                    <mesh position={[0, 0, -0.002]}>
                      <boxGeometry args={[plateW, 0.022, 0.003]} />
                      <meshBasicMaterial color="#052e16" transparent opacity={0.78} depthWrite={false} />
                    </mesh>
                    {digits.map((d, i) => (
                      <HudDigit key={`wave-left-${i}`} digit={d} x={-plateW / 2 + 0.0095 + i * 0.0115} />
                    ))}
                  </group>
                );
              })()}
            </group>
          );
        })()}
        {/* Percikan gel mengenai wajah Raka: ia mengedipkan mata lalu
            mengusap pipi sekali dengan lengan dan kembali bersiap.
            Semua dijepit di bingkai aman HP/tablet. */}
        {sim.faceWipeT >= 0 && sim.status === 'playing' && (() => {
          const fw01 = clamp01(sim.faceWipeT / 0.95);
          const blink01 = fw01 < 0.28 ? Math.sin((fw01 / 0.28) * Math.PI) : 0;
          const sweep = Math.sin(clamp01((fw01 - 0.18) / 0.72) * Math.PI);
          return (
            <group>
              {blink01 > 0.02 && [-1, 1].map((side) => (
                <mesh
                  key={`face-blink-${side}`}
                  position={[
                    (0 - vmX) / vmScale,
                    (side * camHalfH * (1 - blink01 * 0.22) - vmY) / vmScale,
                    0.05,
                  ]}
                >
                  <boxGeometry args={[(camHalfW * 1.9) / vmScale, (camHalfH * 0.46 * blink01) / vmScale, 0.008]} />
                  <meshBasicMaterial color="#052e16" transparent opacity={0.55 * blink01} depthWrite={false} />
                </mesh>
              ))}
              {[0, 1, 2, 3].map((k) => (
                <mesh
                  key={`face-gel-${k}`}
                  position={[
                    (camHalfW * (0.3 + (k % 2) * 0.22) - vmX) / vmScale,
                    (camHalfH * (0.12 - k * 0.13) - vmY) / vmScale,
                    0.04,
                  ]}
                  scale={[1.2, 0.8, 0.5]}
                >
                  <sphereGeometry args={[(0.02 - k * 0.003) / vmScale, 10, 8]} />
                  <meshBasicMaterial color="#4ade80" transparent opacity={0.8 * (1 - fw01)} depthWrite={false} />
                </mesh>
              ))}
              {sweep > 0.03 && (
                <group
                  position={[
                    (camHalfW * (0.62 - sweep * 0.55) - vmX) / vmScale,
                    (-camHalfH * 0.04 - vmY - (1 - sweep) * camHalfH * 0.4) / vmScale,
                    0.03,
                  ]}
                  rotation={[0, 0, 1.25 - sweep * 0.35]}
                  scale={0.9 / vmScale}
                >
                  <FpHand side="left" />
                </group>
              )}
            </group>
          );
        })()}
        {/* HUD kombo: bilah tipis di bawah skor (kiri atas), terisi
            tiap tebasan kena beruntun di jalur yang sama, mengosong
            saat meleset/gelembung lolos, emas saat kombo 5+. Dijepit
            di bingkai aman HP/tablet. */}
        {free && sim.status === 'playing' && sim.comboCount >= 1 && sim.comboT > 0 && (() => {
          const barW = camHalfW * 0.66;
          const barH = Math.max(0.008, camHalfH * 0.03);
          const fill01 = Math.min(1, sim.comboCount / 10);
          const gold = sim.comboCount >= 5;
          const fade = clamp01(sim.comboT / 0.45);
          return (
            <group
              position={[(-camHalfW * 0.58 - vmX) / vmScale, (camHalfH * 0.7 - vmY) / vmScale, 0.02]}
              scale={1 / vmScale}
            >
              <mesh>
                <boxGeometry args={[barW, barH, 0.004]} />
                <meshBasicMaterial color="#052e16" transparent opacity={0.72 * fade} depthWrite={false} />
              </mesh>
              <mesh position={[-barW / 2 + (barW * fill01) / 2, 0, 0.003]}>
                <boxGeometry args={[Math.max(0.004, barW * fill01), barH * 0.72, 0.004]} />
                <meshBasicMaterial color={gold ? '#facc15' : '#4ade80'} transparent opacity={0.95 * fade} depthWrite={false} />
              </mesh>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => (
                <mesh key={`combo-tick-${k}`} position={[-barW / 2 + (barW * k) / 10, 0, 0.005]}>
                  <boxGeometry args={[0.0035, barH * 0.9, 0.003]} />
                  <meshBasicMaterial color="#ecfccb" transparent opacity={0.55 * fade} depthWrite={false} />
                </mesh>
              ))}
              {gold && (
                <mesh position={[barW / 2 + 0.012, 0, 0.004]} rotation={[0, 0, sim.phase * 2]}>
                  <boxGeometry args={[barH * 1.5, barH * 0.32, 0.003]} />
                  <meshBasicMaterial color="#fef08a" transparent opacity={0.9 * fade} depthWrite={false} />
                </mesh>
              )}
            </group>
          );
        })()}
        {/* Ayunan meleset hanya meninggalkan hembusan angin tipis dari
            ujung sekop; tidak ada hukuman atau perubahan Power-Up. */}
        {missWind01 > 0.02 &&
          [0, 1, 2].map((i) => {
            const drift = 1 - missWind01;
            return (
              <mesh
                key={`miss-wind-${i}`}
                position={[
                  scoopHandX + 0.16 + drift * 0.13 + i * 0.025,
                  scoopHandY + 0.2 - i * 0.045 + drift * 0.035,
                  -0.1 - i * 0.012,
                ]}
                rotation={[0, 0, -0.42 + i * 0.18]}
                scale={[1 + drift * 0.55, 1, 1]}
              >
                <torusGeometry args={[0.085 + i * 0.026, 0.0045, 6, 24, 1.15]} />
                <meshBasicMaterial
                  color="#e0f2fe"
                  transparent
                  opacity={0.5 * missWind01}
                  depthWrite={false}
                />
              </mesh>
            );
          })}
      </FirstPersonView>
      {/* Bola Hadiah Slime: bola bening berisi gelembung mungil yang
          berputar pelan di dalamnya — mudah dibedakan dari gelembung
          biasa maupun gelembung beracun. */}
      {/* Bola Hadiah: bola bening meninggalkan jejak pelangi sangat
          tipis saat melayang. */}
      {sim.reward && ['#f9a8d4', '#fdba74', '#fde68a', '#86efac', '#67e8f9', '#c4b5fd'].map((rainbow, k) => (
        <mesh
          key={`reward-rainbow-${k}`}
          position={[
            sim.reward!.x + Math.sin(sim.phase * 3.2 - k * 0.55) * 0.09,
            0.85 + Math.sin(sim.phase * 3.2 + sim.reward!.x * 2 - k * 0.55) * 0.07,
            sim.reward!.z - 0.42 - k * 0.34,
          ]}
          scale={[1, 0.72, 1]}
        >
          <sphereGeometry args={[0.3 - k * 0.032, 16, 12]} />
          <meshBasicMaterial color={rainbow} transparent opacity={0.16 - k * 0.02} depthWrite={false} />
        </mesh>
      ))}
      {sim.reward && (
        <group
          position={[sim.reward.x, 0.85 + Math.sin(sim.phase * 3.2 + sim.reward.x * 2) * 0.07, sim.reward.z]}
          scale={1 + Math.sin(sim.phase * bossPulseRate) * 0.055}
        >
          <RewardBall kind={sim.reward.kind} position={[0, 0, 0]} phase={sim.phase} scale={0.82} />
          <mesh>
            <sphereGeometry args={[0.46, 26, 19]} />
            <meshBasicMaterial color="#e0f2fe" transparent opacity={0.22} depthWrite={false} />
          </mesh>
          <mesh rotation={[Math.PI / 2.4, sim.phase * 0.7, 0]}>
            <torusGeometry args={[0.46, 0.016, 7, 36]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.75} depthWrite={false} />
          </mesh>
          {[0, 1, 2, 3, 4].map((i) => {
            const a = sim.phase * 1.5 + i * (Math.PI * 2 / 5);
            return (
              <mesh key={`reward-inner-${i}`} position={[Math.cos(a) * 0.3, Math.sin(sim.phase * 2.2 + i * 1.7) * 0.17, Math.sin(a) * 0.3]}>
                <sphereGeometry args={[0.065 + (i % 2) * 0.02, 11, 8]} />
                <meshBasicMaterial color="#dcfce7" transparent opacity={0.85} depthWrite={false} />
              </mesh>
            );
          })}
          {/* Melayang dekat jalur aktif Raka: Bola Hadiah berkilau
              lebih terang supaya mudah diambil tepat waktu. */}
          {sim.reward.lane === sim.lane + 1 && (
            <group>
              <mesh>
                <sphereGeometry args={[0.58 + Math.sin(sim.phase * 6) * 0.045, 24, 17]} />
                <meshBasicMaterial
                  color="#fef08a"
                  transparent
                  opacity={0.3 + Math.sin(sim.phase * 6) * 0.1}
                  depthWrite={false}
                />
              </mesh>
              {[0, 1, 2, 3, 4, 5].map((i) => {
                const a = sim.phase * 4.2 + i * (Math.PI / 3);
                return (
                  <mesh
                    key={`reward-bright-${i}`}
                    position={[Math.cos(a) * 0.62, Math.sin(a * 1.3) * 0.4, Math.sin(a) * 0.3]}
                    rotation={[0, 0, a]}
                  >
                    <boxGeometry args={[0.2, 0.022, 0.008]} />
                    <meshBasicMaterial color="#ffffff" transparent opacity={0.92} depthWrite={false} />
                  </mesh>
                );
              })}
            </group>
          )}
        </group>
      )}
      {/* Bola Hadiah diambil: gelembung mungil di dalamnya pecah satu
          per satu dengan kilau kecil. */}
      {sim.rewardPopFx &&
        [0, 1, 2, 3, 4].map((i) => {
          const lt = clamp01((sim.rewardPopFx!.t - i * 0.16) / 0.5);
          if (lt <= 0) return null;
          const a = i * (Math.PI * 2 / 5) + 0.5;
          const px = sim.rewardPopFx!.x + Math.cos(a) * (0.16 + lt * 0.3);
          // Beterbangan ke atas seperti confetti gel kecil, lalu
          // pecah satu per satu.
          const py = 0.85 + Math.sin(a * 1.3) * 0.14 + lt * 0.85;
          const pz = sim.rewardPopFx!.z + Math.sin(a) * 0.2;
          return lt < 0.6 ? (
            <mesh key={`reward-pop-${i}`} position={[px, py, pz]}>
              <sphereGeometry args={[0.075 * (1 - lt * 0.4), 11, 8]} />
              <meshBasicMaterial color="#fef9c3" transparent opacity={0.9} depthWrite={false} />
            </mesh>
          ) : (
            <group key={`reward-pop-${i}`} position={[px, py, pz]}>
              <mesh>
                <torusGeometry args={[0.07 + (lt - 0.6) * 0.3, 0.01, 6, 20]} />
                <meshBasicMaterial color="#fde047" transparent opacity={0.9 * (1 - (lt - 0.6) / 0.4)} depthWrite={false} />
              </mesh>
              {[0, Math.PI / 2].map((rot, k) => (
                <mesh key={k} rotation={[0, 0, rot + lt * 2]}>
                  <boxGeometry args={[0.17, 0.014, 0.006]} />
                  <meshBasicMaterial color="#ffffff" transparent opacity={0.9 * (1 - (lt - 0.6) / 0.4)} depthWrite={false} />
                </mesh>
              ))}
            </group>
          );
        })}
      {/* Bola Hadiah diambil: kilau kecil berbentuk sekop muncul
          sesaat di titik pengambilan lalu memudar. */}
      {sim.rewardPopFx && (() => {
        const ft = clamp01(sim.rewardPopFx.t / 1.1);
        const fade = Math.sin(ft * Math.PI);
        return (
          <group
            position={[sim.rewardPopFx.x, 1.05 + ft * 0.45, sim.rewardPopFx.z]}
            rotation={[0, 0, -0.65 + ft * 0.35]}
            scale={0.9 + ft * 0.35}
          >
            <mesh position={[0, -0.08, 0]}>
              <capsuleGeometry args={[0.035, 0.42, 4, 10]} />
              <meshBasicMaterial color="#fde047" transparent opacity={0.92 * fade} depthWrite={false} />
            </mesh>
            <mesh position={[0, 0.3, 0]} scale={[1.15, 1.35, 0.35]}>
              <sphereGeometry args={[0.16, 16, 12]} />
              <meshBasicMaterial color="#fef9c3" transparent opacity={0.92 * fade} depthWrite={false} />
            </mesh>
            <mesh position={[0, -0.36, 0]} rotation={[0, 0, Math.PI / 2]}>
              <capsuleGeometry args={[0.03, 0.16, 4, 9]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.92 * fade} depthWrite={false} />
            </mesh>
            {[0, Math.PI / 2].map((rot, k) => (
              <mesh key={`reward-shovel-spark-${k}`} position={[0.2, 0.42, 0.03]} rotation={[0, 0, rot + ft * 2.4]}>
                <boxGeometry args={[0.3, 0.02, 0.008]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.95 * fade} depthWrite={false} />
              </mesh>
            ))}
          </group>
        );
      })()}
      {/* Suasana arena: gelembung mungil latar melayang naik sangat
          pelan di kejauhan dan pecah dengan kilau tipis. */}
      {Array.from({ length: 14 }, (_, i) => {
        const cyc = (sim.phase * (0.045 + (i % 4) * 0.008) + i * 0.173) % 1;
        const bx = Math.sin(i * 2.39) * 4.35;
        const bz = -17.5 + (i % 6) * 2.3;
        const by = 0.35 + cyc * 3.1;
        return cyc < 0.88 ? (
          <mesh key={`bg-bubble-${i}`} position={[bx + Math.sin(sim.phase * 0.7 + i * 1.9) * 0.14, by, bz]}>
            <sphereGeometry args={[0.07 + (i % 3) * 0.035, 12, 9]} />
            <meshBasicMaterial color="#dcfce7" transparent opacity={0.4 * Math.sin(Math.min(1, cyc / 0.88) * Math.PI)} depthWrite={false} />
          </mesh>
        ) : (
          <group key={`bg-bubble-${i}`} position={[bx, by, bz]}>
            <mesh>
              <torusGeometry args={[0.09 + (cyc - 0.88) * 0.9, 0.012, 6, 20]} />
              <meshBasicMaterial color="#ecfccb" transparent opacity={0.8 * (1 - (cyc - 0.88) / 0.12)} depthWrite={false} />
            </mesh>
            {[0, Math.PI / 2].map((rot, k) => (
              <mesh key={k} rotation={[0, 0, rot + sim.phase]}>
                <boxGeometry args={[0.2, 0.014, 0.006]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.85 * (1 - (cyc - 0.88) / 0.12)} depthWrite={false} />
              </mesh>
            ))}
          </group>
        );
      })}
      <AmbientParticles color="#bbf7d0" count={30} center={[0, 1.6, -8]} spread={[9, 3, 20]} size={0.04} opacity={0.5} />
      <JuiceLayer />
      {sim.status === 'won' && mode === 'cerita' && bossEvap01 > 0.55 && (
        <group position={[4.6, 0, 2.4]} scale={0.9}>
          <RambutanTree healthStage={recoveredCount} phase={sim.phase} />
        </group>
      )}
    </group>
  );
};
