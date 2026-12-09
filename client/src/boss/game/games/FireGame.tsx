import React, { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FirstPersonView, FpHand } from '../FirstPerson';
import { FireMonster } from '../../assets/monsters';
import { MiniFire } from '../../../original-assets/monsters/minions/MiniFire';
import { BambooTreeCluster as BambooCluster, EmberOrbitRing, FireballMeteor, TidalWaveWall, WaterCasterCan, WaterJetStream } from '../../assets/minigames/fire';
import type { BambooBurnStage } from '../../assets/minigames/fire';
import { CraterBackground } from '../../assets/backgrounds';
import { RambutanTree } from '../../assets/resources';
import type { GameSceneProps } from '../GameShell';
import type { HudData } from '../Hud';
import { drainEvents } from '../hooks';
import { REF } from '../reference';
import { advanceRealtime, realDt } from '../feel';
import { playSfx, startSpraySfx, stopSpraySfx } from '../sfx';
import { AmbientParticles, JuiceLayer, SafeFloatingText, emitJuice, emitScreenFx } from '../juice';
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
waveScale,
type BossState,
type BattleCore,
type ScoreState,
} from '../engine';

const CFG = gameConfig('fire');
// Referensi Plants vs. Zombies: boss diam raksasa 26 unit di belakang
// barisan, 7 rumpun bambu berjarak +-2,5 unit dalam busur sempit yang
// seluruhnya muat bingkai potret HP (FOV 57), bola api waktu tempuh
// 2,2-2,8 detik dengan bayangan titik jatuh sejak berangkat, api padam
// +-0,9 detik semprotan fokus, hangus dalam 10 detik, jangkauan
// semprotan 12 unit.
const EYE_Z = 6.2;
const EYE_Y = 3.4;
const BOSS_POS: [number, number, number] = [0, 0.1, EYE_Z - REF.fire.bossDistance];
// Dua baris berselang (4 depan + 3 belakang) supaya tiap rumpun punya
// kolom layar sendiri di bingkai potret HP — susunan busur lama menyatu
// jadi 3 gumpalan. Baris belakang diskala lebih besar mengimbangi jarak
// agar ketujuh rumpun sama-sama terbaca tanpa menutupi boss.
const TREE_POS: Array<[number, number]> = [
  [-2.9, -8.6],
  [-0.98, -8.6],
  [0.98, -8.6],
  [2.9, -8.6],
  [-2.0, -13.6],
  [0, -13.6],
  [2.0, -13.6],
];
const TREE_SCALE = [1.45, 1.45, 1.45, 1.45, 1.85, 1.85, 1.85];
// Baris belakang di atas undakan tanah supaya pangkal & pucuknya terangkat
// jelas di atas baris depan dan tidak menyatu dengan badan boss.
const TREE_Y = [0, 0, 0, 0, 0.45, 0.45, 0.45];
const BURN_SECONDS = REF.fire.burnSeconds;
// Kerucut semprotan: inti radius 1,6 memadamkan penuh, tepi sampai 2,4
// memadamkan sebagian (0,45x) sehingga rumpun tetangga ikut tersiram.
const SPRAY_CORE_RADIUS = 1.6;
const SPRAY_EDGE_RADIUS = 2.4;
const SPRAY_EDGE_RATE = 0.45;
// Aturan pemain: pohon terbakar menguras nyawa perlahan (1 pohon =
// 1 hati per ~22 detik; banyak pohon lebih cepat, maks 1 hati per
// 10 detik) dan bekas gosong pulih perlahan ~45 detik sampai sehat.
const DRAIN_SECONDS_PER_HEART = 22;
const DRAIN_MAX_RATE = 1 / 10; // hati per detik, batas tercepat
const RECOVERY_SECONDS = 45;
// Animasi boss kalah sebelum layar hasil: menyusut jadi bara, asap
// tipis + hujan abu, lingkaran gosong memudar, baru hasil tampil.
const DEFEAT_SECONDS = 3.4;

interface Tree {
  stage: BambooBurnStage;
  burnT: number;
  douseT: number;
  /** Kesehatan rumpun 0..1: turun saat terbakar, pulih perlahan
   *  sesudah dipadamkan; terbakar lagi mulai dari kondisi lemahnya. */
  health01: number;
  /** Tunas hijau 0..1 sesudah padam, tumbuh bertahap di ranting. */
  sprout01: number;
  /** Sisa tampil teks "POHON HAMPIR HANGUS!" (detik). */
  warnT: number;
  /** Jeda sebelum peringatan boleh tampil lagi (detik). */
  warnCd: number;
  /** Tanah basah 0..1 sesudah disiram: menggelap lalu mengering. */
  wet01: number;
  /** Umur nyala sejak tersulut: api merambat cabang bawah ke atas. */
  branchT: number;
  /** Tumpukan abu 0..1 di pangkal: naik saat sering terbakar, memudar saat pulih. */
  ash01: number;
  /** Sisa tampil teks PULIH! + kunang-kunang sesudah pulih penuh. */
  pulihT: number;
}
interface FireMinion {
  id: number;
  x: number;
  z: number;
  speed: number;
  douseT: number; // progres siraman sampai padam
  age: number; // umur sejak terbentuk dari nyala panggilan boss
  dyingT: number; // >0 = sedang menciut padam bertahap (bukan hilang seketika)
  hopped: boolean; // sudah melompat kecil kegirangan sekali saat sangat dekat
  hopT: number; // sisa waktu lompatan kegirangan (visual saja)
  bumpT: number; // sisa pantulan visual saat berpapasan anak buah lain
  bumpX: number; // arah pantulan visual (jalur & kecepatan tetap)
  bumpCd: number; // jeda sebelum boleh memantul lagi
}
interface Fireball {
  id: number;
  tree: number;
  t: number;
  dur: number;
  overheat: boolean;
  spawnT: number; // waktu berangkat dari boss (telemetri debug)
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
  aimX: number;
  aimZ: number;
  lastPointerNx: number;
  lastPointerNy: number;
  rakaX: number;
  spraying: boolean;
  trees: Tree[];
  balls: Fireball[];
  volleyTimer: number;
  // Anak buah api berjalan menuju Raka (pengganti tembakan langsung
  // ke pemain yang dihapus atas masukan pemain).
  minions: FireMinion[];
  minionTimer: number;
  minionCallT: number; // >0 = telegraf boss memanggil anak buah
  minionPadam: number;
  emberCount: number;
  ringActive: boolean;
  orbit: number;
  stunT: number;
  dmgAcc: number;
  scoreAcc: number;
  waveFxT: number;
  steamT: number;
  hitFlashT: number;
  hurtT: number;
  nextId: number;
  lostByTrees: boolean;
  message: string;
  messageT: number;
  enrageAnnounced: boolean;
  wasSpraying: boolean;
  sprayLatch: boolean;
  lockTree: number;
  lockAnchorNx: number;
  lockAnchorNy: number;
  manualOverrideT: number;
  bossFxT: number;
  reward: { kind: RewardKind; x: number; z: number; t: number } | null;
  rewardTimer: number;
  drainAcc: number; // akumulasi pengurasan nyawa menuju 1 hati
  padamCount: number; // jumlah PADAM sesi ini (telemetri debug)
  lastPadam: string;
  lastFireballArrival: string; // baris telemetri bola api tiba terakhir
  // Paket detail putaran ke-10 (visual + efek area uap lembut).
  sprayT: number; // lama semburan berjalan (ramp percikan -> deras)
  sprayStopT: number; // lama sejak berhenti (tetesan corong)
  wet01: number; // kilau basah corong gembor
  puddles: Array<{ id: number; x: number; z: number; y: number; r: number; t: number; evap: number }>;
  puddleTimer: number;
  padamFx: Array<{ tree: number; t: number }>; // kilau hijau sesudah PADAM
  bossGrowlT: number; // reaksi geraman boss saat anak buah disiram
  growlCooldown: number;
  defeatT: number; // -1 = belum kalah; >=0 = animasi boss kalah berjalan
  endSent: boolean; // layar hasil sudah dikirim sesudah animasi kalah
  // Detail putaran ini (visual saja, aturan main tidak berubah).
  minionSpawnX: number; // titik bara tempat anak buah akan muncul
  spawnFx: Array<{ x: number; z: number; t: number }>; // kepulan asap kemunculan
  bird: { tree: number; t: number } | null; // burung hinggap di pohon padam
  birdTimer: number;
  rewardFx: Array<{ x: number; z: number; t: number }>; // riak saat Bola Hadiah diambil
  // Paket detail putaran ke-25 (visual saja, aturan main tidak berubah).
  bossSlapT: number; // tepukan tanah boss saat memanggil anak buah
  bossAngerT: number; // boss membesar sesaat sesudah anak buah padam beruntun
  minionPadamStreak: number;
  lastMinionPadamAt: number;
  branches: Array<{ id: number; x: number; z: number; y0: number; gy: number; rot: number; t: number }>;
  branchTimer: number;
  grassFires: Array<{ id: number; x: number; z: number; gy: number; t: number }>;
  grassTimer: number;
  lastWetTree: number; // pohon terakhir disiram (tetesan memantul dari daun)
  wetLeafT: number;
  // Paket detail visual baru (aturan main tidak berubah).
  canLevel01: number; // indikator air gembor: turun saat menyiram, terisi lagi saat berhenti (tidak pernah habis)
  gustT: number; // sisa hembusan angin (daun kering + asap terdorong)
  gustTimer: number;
  gustDir: number;
  coverT: number; // Raka menutupi wajah dengan lengan dekat api besar
  coverCd: number;
  hadBurning: boolean; // pernah ada pohon terbakar sejak pengumuman aman terakhir
  allSafeT: number; // sisa tampil pengumuman SEMUA POHON AMAN!
  igniteFx: Array<{ from: number; to: number; t: number }>; // percikan menyambar dari tetangga terbakar
  // Paket detail putaran ke-35 (visual saja, aturan main tidak berubah).
  bossLookT: number; // boss menoleh ke pohon yang baru padam, mata bara meredup sesaat
  bossLookX: number;
  bossStompT: number; // hentakan kaki boss sesudah dua pohon padam berurutan
  treePadamStreak: number;
  lastTreePadamAt: number;
  wetFootprints: Array<{ id: number; x: number; z: number; t: number; side: number }>; // jejak kaki basah anak buah padam
  prevAimX: number;
  prevAimZ: number;
  canSway: number; // ayunan gembor berjedah saat bidik berpindah cepat
  canSwayV: number;
  tiptoeT: number; // Raka berjinjit sebentar menyiram pohon tinggi
  tiptoeCd: number;
  manyBurnT: number; // pengumuman BANYAK POHON TERBAKAR!
  manyBurnArmed: boolean;
  skyDim01: number; // langit meredup saat semua pohon padam
  everBurned: boolean;
  // Paket detail putaran ini (visual saja, aturan main tidak berubah).
  bumpFx: Array<{ x: number; z: number; t: number }>; // letupan percik anak buah berpapasan
  emberHearts: Array<{ x: number; z: number; t: number }>; // hati bara anak buah padam
  wipeT: number; // Raka menyeka dahi + senyum kecil sesudah pohon padam
  footDustT: number; // kepulan debu kaki saat beralih bidik cepat
  footDustDir: number;
  lastAimTree: number; // pohon terdekat bidikan terakhir (deteksi alih bidik)
  groundFx: Array<{ x: number; z: number; y: number; t: number }>; // debu + lingkaran basah di tanah kering
  groundFxTimer: number;
  hatSparkT: number; // percikan besar mendarat di topi Raka lalu padam berasap
  hatSparkTimer: number;
  // Paket detail putaran ke-45 (visual saja, aturan main tidak berubah).
  bossNosePuffT: number; // asap hidung dua kali sebelum tangan memanggil terangkat
  bossMouthEmberT: number; // boss diam meniup bara kecil ke atas dari mulut
  bossMouthEmberTimer: number;
  bossHandWaveT: number; // boss diam mengibaskan satu tangan pelan
  bossHandWaveTimer: number;
  bossHandWaveSide: number;
  leafEmbers: Array<{ id: number; x: number; z: number; gy: number; y0: number; t: number }>;
  leafEmberTimer: number;
  steamCloudFx: Array<{ tree: number; t: number }>; // awan uap pohon baru padam -> tetesan jatuh
  meredaT: number; // pengumuman API MEREDA!
  meredaArmed: boolean; // siap muncul sesudah jumlah terbakar mencapai 4+
  whiteRings: Array<{ id: number; x: number; z: number; y: number; r: number; t: number }>;
  // Paket detail putaran ke-50 (visual saja, aturan main tidak berubah).
  satuT: number; // pengumuman TINGGAL SATU POHON!
  prevBurning: number; // jumlah terbakar langkah sebelumnya
  rakaFootprints: Array<{ id: number; x: number; z: number; t: number; side: number; kind: 'basah' | 'gosong' }>;
  rakaStepTimer: number;
  rakaStepSide: number;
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
  aimX: 0,
  aimZ: -10.5,
  lastPointerNx: 0,
  lastPointerNy: 0,
  rakaX: 0,
  spraying: false,
  trees: TREE_POS.map(() => ({ stage: 'healthy' as BambooBurnStage, burnT: 0, douseT: 0, health01: 1, sprout01: 0, warnT: 0, warnCd: 0, wet01: 0, branchT: 0, ash01: 0, pulihT: 0 })),
  balls: [],
  volleyTimer: 2.2,
  minions: [],
  minionTimer: 5,
  minionCallT: 0,
  minionPadam: 0,
  emberCount: 0,
  ringActive: false,
  orbit: 0,
  stunT: 0,
  dmgAcc: 0,
  scoreAcc: 0,
  waveFxT: 0,
  steamT: 0,
  hitFlashT: 0,
  hurtT: 0,
  nextId: 1,
  lostByTrees: false,
  message: '',
  messageT: 0,
  enrageAnnounced: false,
  wasSpraying: false,
  sprayLatch: false,
  lockTree: -1,
  lockAnchorNx: 0,
  lockAnchorNy: 0,
  manualOverrideT: 0,
  bossFxT: 0,
  reward: null,
  rewardTimer: FIRST_REWARD_AT,
  drainAcc: 0,
  padamCount: 0,
  lastPadam: '—',
  lastFireballArrival: '',
  sprayT: 0,
  sprayStopT: 9,
  wet01: 0,
  puddles: [],
  puddleTimer: 0,
  padamFx: [],
  bossGrowlT: 0,
  growlCooldown: 0,
  defeatT: -1,
  endSent: false,
  minionSpawnX: 0,
  spawnFx: [],
  bird: null,
  birdTimer: 6,
  rewardFx: [],
  bossSlapT: 0,
  bossAngerT: 0,
  minionPadamStreak: 0,
  lastMinionPadamAt: -99,
  branches: [],
  branchTimer: 2.4,
  grassFires: [],
  grassTimer: 1.6,
  lastWetTree: -1,
  wetLeafT: 0,
  canLevel01: 1,
  gustT: 0,
  gustTimer: 7,
  gustDir: 1,
  coverT: 0,
  coverCd: 0,
  hadBurning: false,
  allSafeT: 0,
  igniteFx: [],
  bossLookT: 0,
  bossLookX: 0,
  bossStompT: 0,
  treePadamStreak: 0,
  lastTreePadamAt: -99,
  wetFootprints: [],
  prevAimX: 0,
  prevAimZ: -10.5,
  canSway: 0,
  canSwayV: 0,
  tiptoeT: 0,
  tiptoeCd: 0,
  manyBurnT: 0,
  manyBurnArmed: true,
  skyDim01: 0,
  everBurned: false,
  bumpFx: [],
  emberHearts: [],
  wipeT: 0,
  footDustT: 0,
  footDustDir: 1,
  lastAimTree: -1,
  groundFx: [],
  groundFxTimer: 0,
  hatSparkT: 0,
  hatSparkTimer: 6,
  bossNosePuffT: 0,
  bossMouthEmberT: 0,
  bossMouthEmberTimer: 3.5,
  bossHandWaveT: 0,
  bossHandWaveTimer: 6,
  bossHandWaveSide: 1,
  leafEmbers: [],
  leafEmberTimer: 1.4,
  steamCloudFx: [],
  meredaT: 0,
  meredaArmed: false,
  whiteRings: [],
  satuT: 0,
  prevBurning: 0,
  rakaFootprints: [],
  rakaStepTimer: 0.4,
  rakaStepSide: 1,
});

const ballPos = (b: Fireball): [number, number, number] => {
  const [tx, tz] = TREE_POS[b.tree] ?? [0, 0];
  const t = Math.min(1, b.t);
  return [
    BOSS_POS[0] + (tx - BOSS_POS[0]) * t,
    5.4 + Math.sin(t * Math.PI) * 3.4 + (1.1 - 5.4) * t,
    BOSS_POS[2] + (tz - BOSS_POS[2]) * t,
  ];
};

/**
 * Bola Hadiah khusus Fire: bola air bening berkilau dengan tetesan
 * kecil mengorbit dan menetes di sekelilingnya — jelas berbeda dari
 * api oranye dan anak buah api biru bertopeng. Inti berwarna di tengah
 * tetap menunjukkan jenis hadiahnya.
 */
const FireWaterRewardBall: React.FC<{
  kind: RewardKind;
  position: [number, number, number];
  phase: number;
  scale?: number;
  /** 0 baru muncul .. 1 hampir kedaluwarsa: goyangan & tetesan makin deras. */
  expiry01?: number;
}> = ({ kind, position, phase, scale = 1, expiry01 = 0 }) => {
  const core = REWARD_COLORS[kind];
  const urg = Math.max(0, Math.min(1, (expiry01 - 0.62) / 0.38));
  const bob = Math.sin(phase * (3.2 + urg * 6.5) + position[0] * 2) * (0.07 + urg * 0.05);
  // Bola air berdenyut pelan seperti detak jantung saat melayang.
  const heartbeat = Math.pow(Math.max(0, Math.sin(phase * 2.1 + position[0])), 3) + 0.45 * Math.pow(Math.max(0, Math.sin(phase * 2.1 + position[0] + 0.85)), 6);
  return (
    <group position={[position[0] + Math.sin(phase * (2.4 + urg * 9)) * urg * 0.045, position[1] + bob, position[2]]} rotation={[0, 0, Math.sin(phase * (3 + urg * 11)) * (0.03 + urg * 0.17)]} scale={scale * (1 + heartbeat * 0.045)}>
      {/* Bola air bening */}
      <mesh castShadow>
        <sphereGeometry args={[0.3, 24, 18]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.38} roughness={0.05} metalness={0.05} emissive="#0284c7" emissiveIntensity={0.35} depthWrite={false} />
      </mesh>
      {/* Inti hadiah berwarna di dalam air */}
      <mesh scale={1 + Math.sin(phase * 4.5) * 0.08}>
        <sphereGeometry args={[0.135, 16, 12]} />
        <meshStandardMaterial color={core} emissive={core} emissiveIntensity={0.9} roughness={0.3} />
      </mesh>
      {/* Kilau permukaan air */}
      <mesh position={[-0.13, 0.16, 0.24]} rotation={[0.4, -0.5, 0.7]} scale={[1, 0.45, 0.3]}>
        <sphereGeometry args={[0.09, 10, 8]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthWrite={false} />
      </mesh>
      <mesh position={[0.16, -0.1, 0.22]} scale={[1, 0.5, 0.3]}>
        <sphereGeometry args={[0.05, 8, 7]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.75} depthWrite={false} />
      </mesh>
      {/* Tetesan kecil mengorbit di sekeliling bola */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const a = phase * 2.2 + (i / 8) * Math.PI * 2;
        return (
          <mesh
            key={`drop-${i}`}
            position={[Math.cos(a) * 0.44, Math.sin(phase * 3.4 + i * 1.7) * 0.16, Math.sin(a) * 0.44]}
            scale={[1, 1.35, 1]}
          >
            <sphereGeometry args={[0.035 + (i % 3) * 0.008, 8, 7]} />
            <meshStandardMaterial color="#7dd3fc" transparent opacity={0.85} roughness={0.05} emissive="#0369a1" emissiveIntensity={0.5} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Tetesan jatuh dari bawah bola, hilang sebelum tanah;
          makin deras saat hampir kedaluwarsa sebagai penanda */}
      {(urg > 0.25 ? [0, 1, 2, 3, 4, 5] : [0, 1, 2]).map((i) => {
        const fall = (phase * (1.1 + urg * 1.9) + i / (urg > 0.25 ? 6 : 3)) % 1;
        return (
          <mesh key={`drip-${i}`} position={[(i - 1) * 0.12, -0.34 - fall * 0.34, 0]} scale={[1, 1 + fall * 0.9, 1]}>
            <sphereGeometry args={[0.028, 8, 7]} />
            <meshBasicMaterial color="#7dd3fc" transparent opacity={(1 - fall) * 0.85} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Riak ganda di bawah bola: cincin dalam + cincin luar menyusul */}
      {[0, 1].map((i) => {
        const cyc = (phase * 0.9 + i * 0.5) % 1;
        return (
          <group key={`ripple-${i}`}>
            <mesh position={[0, -0.46, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.2 + cyc * 0.3, 0.26 + cyc * 0.3, 28]} />
              <meshBasicMaterial color="#38bdf8" transparent opacity={(1 - cyc) * 0.8} side={2} depthWrite={false} />
            </mesh>
            <mesh position={[0, -0.465, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.13 + cyc * 0.3, 0.17 + cyc * 0.3, 28]} />
              <meshBasicMaterial color="#bae6fd" transparent opacity={(1 - cyc) * 0.65} side={2} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* Pantulan cahaya api oranye berkedip di permukaan bola air */}
      <mesh position={[0.2, 0.05, 0.2]} rotation={[0.2, 0.6, -0.5]} scale={[1, 1.5 + Math.sin(phase * 11) * 0.25, 0.3]}>
        <sphereGeometry args={[0.07, 10, 8]} />
        <meshBasicMaterial color="#fb923c" transparent opacity={0.55 + Math.sin(phase * 9.3) * 0.25} depthWrite={false} />
      </mesh>
      <mesh position={[-0.22, -0.14, 0.16]} scale={[1, 1.3, 0.3]}>
        <sphereGeometry args={[0.045, 8, 7]} />
        <meshBasicMaterial color="#f97316" transparent opacity={0.4 + Math.cos(phase * 7.7) * 0.2} depthWrite={false} />
      </mesh>
      {/* Kilau pelangi tipis memantul di permukaan bola air */}
      {['#f9a8d4', '#fde68a', '#6ee7b7', '#93c5fd'].map((c, i) => (
        <mesh key={`rainbow-${i}`} position={[0, 0, 0.16 - i * 0.012]} rotation={[0.5 + Math.sin(phase * 2 + i) * 0.15, -0.4, phase * 0.7 + i * 0.35]}>
          <torusGeometry args={[0.2 - i * 0.028, 0.008, 6, 28, Math.PI * 0.85]} />
          <meshBasicMaterial color={c} transparent opacity={0.4 + Math.sin(phase * 5 + i * 1.6) * 0.18} depthWrite={false} />
        </mesh>
      ))}
      <pointLight color="#38bdf8" intensity={1.2} distance={2.6} />
    </group>
  );
};

export const FireGame: React.FC<GameSceneProps> = ({ mode, paused, input, recoveredCount, onHud, onEnd }) => {
  const simRef = useRef<Sim | null>(null);
  if (!simRef.current) simRef.current = newSim();
  const sim = simRef.current;
  const size = useThree((st) => st.size);
  const camera = useThree((st) => st.camera);
  const [, setTick] = useState(0);
  const hudJson = useRef('');
  // HUD Fire: penghitung "Pohon terbakar: N/7" berubah warna bertahap
  // oranye ke merah seiring jumlah terbakar; 0 kembali hijau pudar.
  // Ukuran/posisi HUD tidak berubah (tetap muat bingkai aman HP/tablet).
  const burningHudCount = sim.trees.filter((tr) => tr.stage === 'burning').length;
  useEffect(() => {
    const el = document.querySelector<HTMLElement>('.hud-burning-count');
    if (!el) return;
    const colors = ['#a7f3c9', '#fdba74', '#fb923c', '#f97316', '#f4532a', '#ef4444', '#dc2626', '#f87171'];
    el.style.color = colors[Math.min(7, burningHudCount)] ?? '#a7f3c9';
    el.style.textShadow = burningHudCount > 0
      ? `0 0 ${4 + burningHudCount}px rgba(239,68,68,${0.35 + burningHudCount * 0.08}), 0 1px 3px rgba(0,0,0,.65)`
      : '0 1px 3px rgba(0,0,0,.65)';
    // Tepat 6/7 terbakar: penghitung berdenyut merah cepat sekali
    // sebagai peringatan (visual saja); di bawah 6 denyut berhenti.
    let anim: Animation | null = null;
    if (burningHudCount === 6 && typeof el.animate === 'function') {
      anim = el.animate(
        [
          { transform: 'scale(1)', color: '#dc2626' },
          { transform: 'scale(1.14)', color: '#fca5a5' },
          { transform: 'scale(1)', color: '#dc2626' },
        ],
        { duration: 420, iterations: Infinity },
      );
    }
    return () => { anim?.cancel(); el.style.color = ''; el.style.textShadow = ''; el.style.transform = ''; };
  }, [burningHudCount]);

  useFrame((_, rawDt) => {
    const dt = realDt(rawDt);
    if (paused) {
      stopSpraySfx();
      sim.wasSpraying = false;
    }
    if (!paused) {
      sim.phase += dt;
      if (sim.status === 'playing') advanceRealtime(rawDt, (subDt) => { if (sim.status === 'playing') step(subDt); });
      else {
        if (sim.waveFxT > 0 && sim.waveFxT < 1) sim.waveFxT = Math.min(1, sim.waveFxT + dt * 1.4);
        if (sim.steamT > 0) sim.steamT = Math.min(1, sim.steamT + dt * 0.8);
        // Animasi boss kalah berjalan dulu; layar hasil menyusul
        // sesudah bara padam dan lingkaran gosong memudar.
        if (sim.defeatT >= 0 && !sim.endSent) {
          sim.defeatT += dt;
          for (const m of sim.minions) if (m.dyingT > 0) m.dyingT += dt;
          sim.minions = sim.minions.filter((m) => m.dyingT < 1.5);
          if (sim.defeatT >= DEFEAT_SECONDS) {
            sim.endSent = true;
            sendEnd('won');
          }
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
      scoreResetStreak(sim.score);
      sim.message = msg;
      sim.messageT = 2.2;
    }
  }

  function doSpecial() {
    if (!consumeSpecial(sim.core)) return;
    playSfx('special');
    playSfx('steam');
    emitScreenFx('special');
    emitJuice({ x: BOSS_POS[0], y: 6.8, z: BOSS_POS[2] + 2.2, text: mode === 'cerita' ? '-180' : 'OMBAK PASANG!', kind: 'water', color: '#a5f3fc' });
    sim.waveFxT = 0.001;
    sim.steamT = 0.001;
    sim.trees.forEach((tr, ti) => {
      if (tr.stage === 'burning') {
        sim.steamCloudFx.push({ tree: ti, t: 0 });
        sim.padamCount += 1;
        sim.lastPadam = `PADAM (jurus) t=${fmtDtk(sim.t)}`;
        tr.stage = 'healthy';
        tr.health01 = Math.max(0.05, 1 - tr.burnT / BURN_SECONDS);
        tr.burnT = 0;
        tr.douseT = 0;
        tr.sprout01 = 0;
        tr.warnT = 0;
      }
    });
    sim.trees.forEach((tr, i) => { if (tr.stage === 'healthy' && tr.health01 < 1) sim.padamFx.push({ tree: i, t: 0 }); });
    if (sim.minions.length) {
      sim.minionPadam += sim.minions.filter((m) => m.dyingT <= 0).length;
      for (const m of sim.minions) if (m.dyingT <= 0) m.dyingT = 0.0001;
    }
    sim.stunT = 4; // boss terbungkus uap: stun 4 detik
    if (mode === 'cerita') {
      damageBoss(sim.boss, 180); // Jurus Ombak Pasang Kebun: 180 HP
      sim.hitFlashT = 0.2;
    } else {
      sim.score.score += 200 * rewardScoreMultiplier(sim.core);
    }
    sim.message = 'Jurus Ombak Pasang Kebun! Semua pohon padam, Fire Besar terselimuti uap!';
    sim.messageT = 2.6;
  }

  function step(dt: number) {
    sim.t += dt;
    tickRewards(sim.core, dt);
    sim.score.doubleActive = sim.core.doubleT > 0;
    const free = mode === 'bebas';
    const ws = waveScale(sim.wave);
    const enraged = free ? sim.wave >= 3 : isEnraged(sim.boss);
    sim.hitFlashT = Math.max(0, sim.hitFlashT - dt);
    sim.hurtT = Math.max(0, sim.hurtT - dt);
    sim.messageT = Math.max(0, sim.messageT - dt);
    if (sim.messageT === 0) sim.message = '';
    sim.orbit += dt * 1.3;
    sim.stunT = Math.max(0, sim.stunT - dt);
    if (sim.waveFxT > 0 && sim.waveFxT < 1) sim.waveFxT = Math.min(1, sim.waveFxT + dt * 1.4);
    if (sim.waveFxT >= 1) sim.waveFxT = 0;
    if (sim.steamT > 0 && sim.steamT < 1) sim.steamT = Math.min(1, sim.steamT + dt * 0.8);
    if (sim.steamT >= 1) sim.steamT = 0;
    sim.bossGrowlT = Math.max(0, sim.bossGrowlT - dt);
    sim.growlCooldown = Math.max(0, sim.growlCooldown - dt);
    sim.padamFx = sim.padamFx.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t < 1.15);
    sim.spawnFx = sim.spawnFx.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t < 1.3);
    sim.rewardFx = sim.rewardFx.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t < 1.7);
    sim.meredaT = Math.max(0, sim.meredaT - dt);
    sim.satuT = Math.max(0, sim.satuT - dt);
    sim.rakaFootprints = sim.rakaFootprints.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t < 5);
    sim.bossMouthEmberT = Math.max(0, sim.bossMouthEmberT - dt);
    sim.bossHandWaveT = Math.max(0, sim.bossHandWaveT - dt);
    sim.leafEmbers = sim.leafEmbers.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t < 2.6);
    sim.steamCloudFx = sim.steamCloudFx.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t < 3.4);
    sim.whiteRings = sim.whiteRings.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t < 1.7);
    // Boss diam sesekali: meniup bara kecil ke atas (bukan ke pemain)
    // dan mengibaskan satu tangan pelan (visual saja).
    if (sim.stunT <= 0 && sim.minionCallT <= 0 && sim.bossNosePuffT <= 0 && sim.defeatT < 0) {
      sim.bossMouthEmberTimer -= dt;
      if (sim.bossMouthEmberTimer <= 0) { sim.bossMouthEmberT = 1.5; sim.bossMouthEmberTimer = 6 + Math.random() * 5; }
      sim.bossHandWaveTimer -= dt;
      if (sim.bossHandWaveTimer <= 0) { sim.bossHandWaveT = 1.9; sim.bossHandWaveSide = Math.random() < 0.5 ? -1 : 1; sim.bossHandWaveTimer = 8 + Math.random() * 6; }
    }
    // Percikan pohon terbakar jatuh ke daun kering: titik bara kecil
    // menyala sebentar lalu padam sendiri (visual saja, TIDAK menambah
    // pohon terbakar / pengurasan nyawa).
    sim.leafEmberTimer -= dt;
    if (sim.leafEmberTimer <= 0) {
      sim.leafEmberTimer = 1.5 + Math.random() * 1.6;
      const burningIdx = sim.trees.map((tr, i) => (tr.stage === 'burning' ? i : -1)).filter((i) => i >= 0);
      const pick = burningIdx[Math.floor(Math.random() * burningIdx.length)];
      if (pick !== undefined && sim.leafEmbers.length < 6) {
        const [tx, tz] = TREE_POS[pick] ?? [0, 0];
        sim.leafEmbers.push({
          id: sim.nextId++,
          x: Math.max(-4.3, Math.min(4.3, tx + (Math.random() - 0.5) * 1.9)),
          z: Math.max(-15.2, Math.min(-6.2, tz + 0.55 + Math.random() * 0.9)),
          gy: (TREE_Y[pick] ?? 0) + 0.055,
          y0: (TREE_Y[pick] ?? 0) + 2.19 * (TREE_SCALE[pick] ?? 1.45) - 0.3,
          t: 0,
        });
      }
    }
    sim.bossSlapT = Math.max(0, sim.bossSlapT - dt);
    sim.allSafeT = Math.max(0, sim.allSafeT - dt);
    sim.bossLookT = Math.max(0, sim.bossLookT - dt);
    sim.bossStompT = Math.max(0, sim.bossStompT - dt);
    sim.manyBurnT = Math.max(0, sim.manyBurnT - dt);
    sim.tiptoeT = Math.max(0, sim.tiptoeT - dt);
    sim.tiptoeCd = Math.max(0, sim.tiptoeCd - dt);
    sim.wetFootprints = sim.wetFootprints.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t < 4.2);
    sim.bumpFx = sim.bumpFx.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t < 0.55);
    sim.emberHearts = sim.emberHearts.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t < 2.4);
    sim.groundFx = sim.groundFx.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t < 1.15);
    sim.wipeT = Math.max(0, sim.wipeT - dt);
    sim.footDustT = Math.max(0, sim.footDustT - dt);
    sim.hatSparkT = Math.max(0, sim.hatSparkT - dt);
    // Percikan api besar sesekali mendarat di topi Raka (visual saja).
    sim.hatSparkTimer -= dt;
    if (sim.hatSparkTimer <= 0) {
      sim.hatSparkTimer = 8 + Math.random() * 7;
      if (sim.trees.some((tr) => tr.stage === 'burning' && tr.burnT / BURN_SECONDS > 0.3)) sim.hatSparkT = 1.5;
    }
    sim.igniteFx = sim.igniteFx.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t < 0.55);
    // Hembusan angin sesekali: daun kering melintasi arena dan asap
    // terdorong ke samping pelan (visual saja).
    sim.gustT = Math.max(0, sim.gustT - dt);
    sim.gustTimer -= dt;
    if (sim.gustTimer <= 0) {
      sim.gustT = 3.2;
      sim.gustDir = Math.random() < 0.5 ? -1 : 1;
      sim.gustTimer = 12 + Math.random() * 6;
    }
    // Dekat api besar: Raka menutupi wajah sebentar dengan lengan,
    // lalu kembali menyiram (visual saja, semburan tidak berubah).
    sim.coverT = Math.max(0, sim.coverT - dt);
    sim.coverCd = Math.max(0, sim.coverCd - dt);
    const bigBurning = sim.trees.filter((tr) => tr.stage === 'burning' && tr.burnT / BURN_SECONDS > 0.3).length;
    if (bigBurning >= 2 && sim.coverCd <= 0 && sim.coverT <= 0) {
      sim.coverT = 0.9;
      sim.coverCd = 8;
    }
    sim.bossAngerT = Math.max(0, sim.bossAngerT - dt);
    sim.wetLeafT = Math.max(0, sim.wetLeafT - dt);
    // Ranting terbakar patah & jatuh pelan; daun gosong meninggalkan
    // bekas hitam kecil yang memudar (visual saja).
    sim.branches = sim.branches.map((b) => ({ ...b, t: b.t + dt })).filter((b) => b.t < 3.4);
    sim.branchTimer -= dt;
    if (sim.branchTimer <= 0) {
      sim.branchTimer = 2.6 + Math.random() * 1.8;
      const burningIdx = sim.trees.map((tr, i) => (tr.stage === 'burning' ? i : -1)).filter((i) => i >= 0);
      const pick = burningIdx[Math.floor(Math.random() * burningIdx.length)];
      if (pick !== undefined && sim.branches.length < 5) {
        const [tx, tz] = TREE_POS[pick] ?? [0, 0];
        sim.branches.push({
          id: sim.nextId++,
          x: tx + (Math.random() - 0.5) * 0.9,
          z: tz + 0.35 + Math.random() * 0.4,
          y0: (TREE_Y[pick] ?? 0) + 2.19 * (TREE_SCALE[pick] ?? 1.45) - 0.35,
          gy: (TREE_Y[pick] ?? 0) + 0.06,
          rot: Math.random() * Math.PI * 2,
          t: 0,
        });
      }
    }
    // Api kecil merambat ke rumput kering di sekitar pohon terbakar,
    // menyala sebentar lalu padam menjadi abu. Murni visual: TIDAK
    // menambah pohon terbakar dan TIDAK menambah pengurasan nyawa.
    sim.grassFires = sim.grassFires.map((g) => ({ ...g, t: g.t + dt })).filter((g) => g.t < 2.8);
    sim.grassTimer -= dt;
    if (sim.grassTimer <= 0) {
      sim.grassTimer = 1.7 + Math.random() * 1.4;
      const burningIdx = sim.trees.map((tr, i) => (tr.stage === 'burning' ? i : -1)).filter((i) => i >= 0);
      const pick = burningIdx[Math.floor(Math.random() * burningIdx.length)];
      if (pick !== undefined && sim.grassFires.length < 6) {
        const [tx, tz] = TREE_POS[pick] ?? [0, 0];
        const a = Math.random() * Math.PI * 2;
        const r = 1.05 + Math.random() * 0.55;
        sim.grassFires.push({
          id: sim.nextId++,
          x: Math.max(-4.3, Math.min(4.3, tx + Math.cos(a) * r)),
          z: Math.max(-15.2, Math.min(-6.4, tz + Math.sin(a) * r * 0.7 + 0.35)),
          gy: (TREE_Y[pick] ?? 0) + 0.05,
          t: 0,
        });
      }
    }
    // Tanah basah mengering perlahan (~7 detik).
    for (const tr of sim.trees) tr.wet01 = Math.max(0, tr.wet01 - dt / 7);
    // Api merambat antar cabang (branchT), abu menumpuk di pangkal
    // pohon yang sering terbakar lalu memudar saat pulih, dan teks
    // PULIH! memudar sesudah tampil (semua visual saja).
    for (const tr of sim.trees) {
      if (tr.stage === 'burning') {
        tr.branchT += dt;
        tr.ash01 = Math.min(1, tr.ash01 + dt / 16);
      } else if (tr.stage === 'healthy') {
        tr.branchT = 0;
        tr.ash01 = Math.max(0, tr.ash01 - dt / (tr.health01 >= 1 ? 14 : 34));
      }
      tr.pulihT = Math.max(0, tr.pulihT - dt);
    }
    // Burung kecil: sesekali hinggap di pohon yang sudah padam dan
    // sedang pulih, diam sebentar, lalu terbang pergi (visual saja).
    if (sim.bird) {
      sim.bird.t += dt;
      const bt = sim.trees[sim.bird.tree];
      if (sim.bird.t > 6.4 || !bt || bt.stage === 'burning') {
        sim.bird = null;
        sim.birdTimer = 9 + Math.random() * 8;
      }
    } else {
      sim.birdTimer -= dt;
      if (sim.birdTimer <= 0) {
        const candidates = sim.trees
          .map((tr, i) => (tr.stage === 'healthy' && tr.health01 < 0.98 && tr.sprout01 > 0.25 ? i : -1))
          .filter((i) => i >= 0);
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        if (pick !== undefined) sim.bird = { tree: pick, t: 0 };
        else sim.birdTimer = 3;
      }
    }
    // Tunas tumbuh bertahap ~7 detik sesudah padam selama pohon pulih.
    for (const tr of sim.trees) {
      if (tr.stage === 'healthy' && tr.health01 < 1) tr.sprout01 = Math.min(1, tr.sprout01 + dt / 7);
    }
    // Genangan: menguap perlahan, jauh lebih cepat (beruap) bila
    // tersentuh api pohon terbakar / anak buah di dekatnya.
    for (const pd of sim.puddles) {
      pd.t += dt;
      const nearFire =
        sim.trees.some((tr, i) => tr.stage === 'burning' && Math.hypot(pd.x - (TREE_POS[i]?.[0] ?? 99), pd.z - (TREE_POS[i]?.[1] ?? 99)) < 1.7) ||
        sim.minions.some((m) => Math.hypot(pd.x - m.x, pd.z - m.z) < 1.1);
      pd.evap = nearFire ? Math.min(1, pd.evap + dt * 2.2) : Math.max(0, pd.evap - dt * 1.5);
      pd.r -= dt * (nearFire ? 0.55 : 0.045);
    }
    // Genangan yang menguap habis di dekat api meninggalkan lingkaran
    // putih sangat samar sebentar sebelum hilang sepenuhnya.
    for (const pd of sim.puddles) {
      if (pd.r <= 0.08 && pd.evap > 0.3) sim.whiteRings.push({ id: sim.nextId++, x: pd.x, z: pd.z, y: pd.y, r: Math.max(0.16, pd.r + 0.1), t: 0 });
    }
    if (sim.whiteRings.length > 8) sim.whiteRings.splice(0, sim.whiteRings.length - 8);
    sim.puddles = sim.puddles.filter((pd) => pd.r > 0.08 && pd.t < 14);

    // Cincin Bara Pelindung muncul saat fase marah dimulai.
    if (enraged && !sim.ringActive && sim.emberCount === 0 && sim.status === 'playing') {
      if (!sim.enrageAnnounced) {
        sim.enrageAnnounced = true;
        playSfx('roar');
        emitScreenFx('enrage');
      }
      sim.ringActive = true;
      sim.emberCount = 3;
      sim.message = 'Cincin Bara Pelindung! Padamkan 3 bara cincin sebelum bisa melukai Fire Besar.';
      sim.messageT = 2.6;
    }

    // Bidik semprotan: seretan menggerakkan titik bidik dari pohon sayap
    // terdekat sampai boss; keyboard menggeser halus tanpa ditimpa penunjuk.
    const p = input.current.pointer;
    if (p.nx !== sim.lastPointerNx || p.ny !== sim.lastPointerNy) {
      sim.lastPointerNx = p.nx;
      sim.lastPointerNy = p.ny;
      // Sinar dari mata kamera (FOV 57) ke bidang tanah y=1: menahan jari
      // tepat di pohon terbakar menaruh bidikan tepat di pohon itu.
      const eye: [number, number, number] = [sim.rakaX * 0.7, EYE_Y, EYE_Z];
      const fwd = [0 - eye[0], 0.9 - eye[1], -7 - eye[2]];
      const fl = Math.hypot(...fwd);
      const f = fwd.map((v) => v / fl);
      const rRaw = [-(f[2] ?? 0), 0, f[0] ?? 0];
      const rl = Math.hypot(...rRaw) || 1;
      const r = rRaw.map((v) => v / rl);
      const u = [
        (r[1] ?? 0) * (f[2] ?? 0) - (r[2] ?? 0) * (f[1] ?? 0),
        (r[2] ?? 0) * (f[0] ?? 0) - (r[0] ?? 0) * (f[2] ?? 0),
        (r[0] ?? 0) * (f[1] ?? 0) - (r[1] ?? 0) * (f[0] ?? 0),
      ];
      const tanV = Math.tan(((REF.fire.fov / 2) * Math.PI) / 180);
      const aspect = size.height > 0 ? size.width / size.height : 0.462;
      const dir = [0, 1, 2].map(
        (i) => (f[i] ?? 0) + p.nx * tanV * aspect * (r[i] ?? 0) + -p.ny * tanV * (u[i] ?? 0),
      );
      const tHit = (dir[1] ?? 0) < -0.02 ? (1 - eye[1]) / (dir[1] ?? -1) : 42;
      const tx = Math.max(-5.5, Math.min(5.5, eye[0] + (dir[0] ?? 0) * tHit));
      const tz = Math.max(BOSS_POS[2], Math.min(2, eye[2] + (dir[2] ?? 0) * tHit));
      if (p.down) {
        sim.aimX = tx;
        sim.aimZ = tz;
      } else {
        const k = 1 - Math.exp(-dt * 16);
        sim.aimX += (tx - sim.aimX) * k;
        sim.aimZ += (tz - sim.aimZ) * k;
      }
    }
    const keys = input.current.keys;
    if (drainEvents(input.current, ['ArrowLeft', 'KeyA'])) sim.aimX = Math.max(-5.5, sim.aimX - 0.65);
    if (drainEvents(input.current, ['ArrowRight', 'KeyD'])) sim.aimX = Math.min(5.5, sim.aimX + 0.65);
    if (drainEvents(input.current, ['ArrowUp', 'KeyW'])) sim.aimZ = Math.max(BOSS_POS[2], sim.aimZ - 0.9);
    if (drainEvents(input.current, ['ArrowDown', 'KeyS'])) sim.aimZ = Math.min(2, sim.aimZ + 0.9);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) sim.aimX = Math.max(-5.5, sim.aimX - 4.5 * dt);
    if (keys.has('KeyD') || keys.has('ArrowRight')) sim.aimX = Math.min(5.5, sim.aimX + 4.5 * dt);
    if (keys.has('ArrowUp') || keys.has('KeyW')) sim.aimZ = Math.max(BOSS_POS[2], sim.aimZ - 6 * dt);
    if (keys.has('ArrowDown') || keys.has('KeyS')) sim.aimZ = Math.min(2, sim.aimZ + 5 * dt);
    const keyAiming =
      keys.has('KeyA') || keys.has('ArrowLeft') || keys.has('KeyD') || keys.has('ArrowRight') ||
      keys.has('ArrowUp') || keys.has('KeyW') || keys.has('ArrowDown') || keys.has('KeyS');
    if (keyAiming) {
      sim.lockTree = -1;
      sim.manualOverrideT = 0.9;
    }
    sim.rakaX += (Math.max(-1.6, Math.min(1.6, sim.aimX * 0.4)) - sim.rakaX) * (1 - Math.exp(-dt * 5.5));
    drainEvents(input.current, ['PointerDown', 'PointerUp']);
    // J sekali = semprot terus (kait aksesibilitas), J lagi = berhenti.
    // Sentuh tetap tahan-untuk-menyiram seperti biasa.
    if (drainEvents(input.current, ['KeyJ'])) sim.sprayLatch = !sim.sprayLatch;
    sim.spraying = sim.sprayLatch || keys.has('KeyJ') || p.down;
    if (sim.spraying && !sim.wasSpraying) {
      startSpraySfx();
      // Jangkar bidik manual = titik tekan awal; geseran besar dari sini
      // dianggap pemain mengambil alih bidikan dari bantuan kunci.
      sim.lockAnchorNx = p.nx;
      sim.lockAnchorNy = p.ny;
      sim.manualOverrideT = 0;
    }
    if (!sim.spraying && sim.wasSpraying) stopSpraySfx();
    sim.wasSpraying = sim.spraying;
    // Ramp semburan: percikan awal kecil -> deras (~0,35 dtk);
    // sesudah berhenti corong tetap basah lalu menetes sebentar.
    // Indikator air gembor murni visual: turun perlahan saat menyiram
    // (tidak pernah habis, berhenti di 22%) dan terisi kembali saat
    // berhenti menyiram. Aturan semburan tidak berubah.
    sim.canLevel01 = sim.spraying
      ? Math.max(0.22, sim.canLevel01 - dt / 16)
      : Math.min(1, sim.canLevel01 + dt / 5);
    // Berpindah bidik cepat: gembor berayun dengan jeda kecil (pegas
    // tertinggal dari gerakan bidik) dan air indikator ikut bergoyang.
    {
      const aimVelX = dt > 0 ? Math.max(-9, Math.min(9, (sim.aimX - sim.prevAimX) / dt)) : 0;
      sim.prevAimX = sim.aimX;
      sim.prevAimZ = sim.aimZ;
      // Beralih bidik cepat ke pohon lain: kaki Raka menggeser dengan
      // kepulan debu kecil (visual saja, bidikan tetap manual penuh).
      {
        let nearestTree = -1;
        let nearestDist = 2.4;
        TREE_POS.forEach(([tx, tz], ti) => {
          const d = Math.hypot(sim.aimX - tx, sim.aimZ - tz);
          if (d < nearestDist) { nearestDist = d; nearestTree = ti; }
        });
        if (nearestTree >= 0 && sim.lastAimTree >= 0 && nearestTree !== sim.lastAimTree && Math.abs(aimVelX) > 2.6) {
          sim.footDustT = 0.65;
          sim.footDustDir = aimVelX > 0 ? 1 : -1;
        }
        if (nearestTree >= 0) sim.lastAimTree = nearestTree;
      }
      const swayTarget = Math.max(-0.09, Math.min(0.09, -aimVelX * 0.016));
      sim.canSwayV += ((swayTarget - sim.canSway) * 42 - sim.canSwayV * 7.5) * dt;
      sim.canSway += sim.canSwayV * dt;
      // Menyiram pohon tinggi (baris belakang): Raka berjinjit sebentar.
      if (sim.spraying && sim.aimZ < -11.5 && sim.tiptoeCd <= 0 && sim.tiptoeT <= 0) {
        sim.tiptoeT = 0.95;
        sim.tiptoeCd = 3.2;
      }
    }
    if (sim.spraying) {
      sim.sprayT += dt;
      sim.sprayStopT = 0;
      sim.wet01 = Math.min(1, sim.wet01 + dt * 5);
      const wetIdx = TREE_POS.findIndex(([tx, tz]) => Math.hypot(sim.aimX - tx, sim.aimZ - tz) < SPRAY_EDGE_RADIUS);
      if (wetIdx >= 0) { sim.lastWetTree = wetIdx; sim.wetLeafT = 1.25; }
      sim.puddleTimer -= dt;
      if (sim.puddleTimer <= 0) {
        sim.puddleTimer = 0.38;
        const gy = sim.aimZ < -11.5 ? 0.48 : 0.045;
        const near = sim.puddles.find((pd) => Math.hypot(pd.x - sim.aimX, pd.z - sim.aimZ) < 0.8);
        if (near) near.r = Math.min(0.85, near.r + 0.14);
        else sim.puddles.push({ id: sim.nextId++, x: sim.aimX, z: sim.aimZ, y: gy, r: 0.34, t: 0, evap: 0 });
        if (sim.puddles.length > 10) sim.puddles.shift();
      }
      // Semburan mengenai tanah kering (jauh dari pohon/genangan):
      // kepulan debu tipis + lingkaran basah gelap mengembang sebentar.
      sim.groundFxTimer -= dt;
      if (sim.groundFxTimer <= 0) {
        sim.groundFxTimer = 0.42;
        const onTree = TREE_POS.some(([tx, tz]) => Math.hypot(sim.aimX - tx, sim.aimZ - tz) < SPRAY_EDGE_RADIUS);
        const onPuddle = sim.puddles.some((pd) => Math.hypot(pd.x - sim.aimX, pd.z - sim.aimZ) < pd.r + 0.35);
        if (!onTree && !onPuddle && sim.aimZ > BOSS_POS[2] + 1.5) {
          sim.groundFx.push({ x: sim.aimX, z: sim.aimZ, y: sim.aimZ < -11.5 ? 0.48 : 0.045, t: 0 });
          if (sim.groundFx.length > 6) sim.groundFx.shift();
        }
      }
      // Jejak kaki Raka: langkah kecil saat menyiram meninggalkan
      // jejak basah yang mengering, atau debu hitam di tanah gosong.
      sim.rakaStepTimer -= dt;
      if (sim.rakaStepTimer <= 0) {
        sim.rakaStepTimer = 0.85;
        sim.rakaStepSide = -sim.rakaStepSide;
        const scorchedGround = sim.trees.some((tr) => tr.stage === 'charred') || sim.trees.filter((tr) => tr.stage === 'burning').length >= 3;
        const wetGround = sim.puddles.length > 0 || sim.trees.some((tr) => tr.wet01 > 0.25);
        sim.rakaFootprints.push({
          id: sim.nextId++,
          x: sim.rakaX + sim.rakaStepSide * 0.34,
          z: 2.9 + (sim.rakaStepSide > 0 ? 0.22 : 0),
          t: 0,
          side: sim.rakaStepSide,
          kind: scorchedGround && !wetGround ? 'gosong' : 'basah',
        });
        if (sim.rakaFootprints.length > 14) sim.rakaFootprints.splice(0, sim.rakaFootprints.length - 14);
      }
    } else {
      sim.sprayT = 0;
      sim.sprayStopT += dt;
      sim.wet01 = Math.max(0, sim.wet01 - dt * 0.35);
    }
    // Bantuan bidik: selama semprotan ditahan, bidikan mengunci rumpun
    // TERBAKAR terdekat dan menetap tepat di sana sampai padam (lalu
    // lanjut ke rumpun terbakar berikutnya). Menggeser jari jauh dari
    // titik tekan (>~15% lebar layar) atau memakai tombol panah
    // melepas kunci ~0,9 detik agar bidik manual tetap bisa dipakai.
    sim.manualOverrideT = Math.max(0, sim.manualOverrideT - dt);
    if (!sim.spraying) {
      sim.lockTree = -1;
    } else {
      if (
        sim.lockTree >= 0 &&
        (Math.abs(p.nx - sim.lockAnchorNx) > 0.3 || Math.abs(p.ny - sim.lockAnchorNy) > 0.38)
      ) {
        sim.lockTree = -1;
        sim.manualOverrideT = 0.9;
      }
      // BIDIK MANUAL PENUH (keputusan pemain): tidak ada auto-aim /
      // snap ke rumpun terbakar. Air jatuh persis di titik sentuh
      // pemain; rumpun padam hanya bila titik itu benar-benar kena.
      sim.lockTree = -1;
    }
    sim.bossFxT = Math.max(0, sim.bossFxT - dt);
    if (drainEvents(input.current, ['Space', 'KeyQ', 'DoubleTap'])) doSpecial();

    const stunned = sim.stunT > 0;

    // Lontaran bola api melengkung ke pohon.
    if (!stunned) {
      sim.volleyTimer -= dt;
      if (sim.volleyTimer <= 0) {
        // Maksimal 2 bola per voli di gelombang/fase awal; 3 bola hanya
        // di gelombang bebas lanjut (6+). Jeda antar voli dilonggarkan
        // dari 3,4 menjadi 4,6 detik (5,6 untuk voli 3 bola) supaya
        // satu titik siraman sempat mengejar rumpun yang terbakar.
        const volley = free ? (sim.wave >= 6 ? 3 : sim.wave >= 3 ? 2 : 1) : enraged ? 2 : 1;
        sim.volleyTimer =
          (volley >= 3 ? 5.6 : enraged ? 4.8 : 4.6) * (free ? ws.spawnFactor : 1) * (0.92 + Math.random() * 0.16);
        // Sasaran diutamakan rumpun sehat, lalu yang terbakar; rumpun
        // hangus tidak ditembak lagi selama masih ada pilihan lain.
        const healthy = sim.trees.map((tr, i) => (tr.stage === 'healthy' ? i : -1)).filter((i) => i >= 0);
        const burningIdx = sim.trees.map((tr, i) => (tr.stage === 'burning' ? i : -1)).filter((i) => i >= 0);
        const pool = [...healthy, ...burningIdx];
        const targets = new Set<number>();
        while (targets.size < Math.min(volley, pool.length)) {
          const pick = pool[Math.floor(Math.random() * pool.length)];
          if (pick !== undefined) targets.add(pick);
        }
        for (const tree of targets) {
          const travel = Math.max(
            REF.fire.fireballTravelMin,
            Math.min(
              REF.fire.fireballTravelMax,
              (free ? 2.8 - (sim.wave - 1) * 0.12 : enraged ? 2.35 : 2.7) + (Math.random() - 0.5) * 0.2,
            ),
          );
          sim.balls.push({ id: sim.nextId++, tree, t: 0, dur: travel, overheat: enraged, spawnT: sim.t });
        }
        if (enraged) {
          playSfx('meteor');
          emitJuice({ x: BOSS_POS[0], y: 7.4, z: BOSS_POS[2] + 2, text: 'METEOR BARA!', kind: 'fire', color: '#fdba74' });
          sim.message = `Mode Overheat! Hujan Meteor Bara — ${volley} bola api sekaligus!`;
          sim.messageT = 1.8;
        }
      }
      // Anak buah api: boss TIDAK menembak Raka langsung lagi. Ia
      // memanggil anak buah api kecil yang BERJALAN di tanah menuju
      // Raka; siram sampai padam sebelum mencapainya.
      if (sim.bossNosePuffT > 0) {
        // Telegraf awal: boss meniupkan asap tipis dari hidung dua
        // kali SEBELUM mengangkat tangan memanggil anak buah.
        sim.bossNosePuffT -= dt;
        if (sim.bossNosePuffT <= 0) {
          sim.minionCallT = 1.0; // telegraf: boss mengangkat kedua tangan memanggil
          sim.bossSlapT = 0.62;
          playSfx('roar');
          sim.message = 'Fire Besar memanggil anak buahnya!';
          sim.messageT = 1.6;
        }
      } else if (sim.minionCallT > 0) {
        sim.minionCallT -= dt;
        if (sim.minionCallT <= 0) {
          const speed = Math.min(2.3, 1.55 + (free ? (sim.wave - 1) * 0.12 : 0) + (enraged ? 0.25 : 0));
          sim.spawnFx.push({ x: sim.minionSpawnX, z: -15.5, t: 0 });
          sim.minions.push({
            id: sim.nextId++,
            x: sim.minionSpawnX,
            z: -15.5,
            speed,
            douseT: 0,
            age: 0,
            dyingT: 0,
            hopped: false,
            hopT: 0,
            bumpT: 0,
            bumpX: 0,
            bumpCd: 0,
          });
          playSfx('ignite');
          sim.message = 'Anak buah api berjalan menuju Raka — siram sampai padam!';
          sim.messageT = 2.2;
        }
      } else {
        sim.minionTimer -= dt;
        if (sim.minionTimer <= 0 && sim.minions.length < (enraged ? 3 : 2)) {
          sim.bossNosePuffT = 0.95; // dua tiupan asap hidung dulu, baru tangan terangkat
          sim.minionSpawnX = (Math.random() - 0.5) * 4.4;
          sim.minionTimer = (enraged ? 7 : 9) + Math.random() * 3;
        }
      }
    }

    // Bola api terbang; cegat dengan jet air di titik bidik.
    for (const b of sim.balls) {
      b.t += dt / b.dur;
      const pos = ballPos(b);
      if (sim.spraying && Math.hypot(pos[0] - sim.aimX, pos[2] - sim.aimZ) < 1.15 && pos[1] < 4.6) {
        b.t = 999;
        addPower(sim.core, 12); // kombo cegatan mengisi Jurus Ombak Pasang
        if (mode === 'cerita' && !sim.ringActive) {
          damageBoss(sim.boss, 25);
          sim.hitFlashT = 0.12;
        }
        playSfx('splash');
        const gained = free ? scoreSuccess(sim.score, 30) : 0;
        emitJuice({ x: pos[0], y: pos[1], z: pos[2], text: free ? `+${gained}` : 'CEGAT!', kind: 'water', color: '#a5f3fc' });
        sim.message = 'Bola api dicegat di udara!';
        sim.messageT = 1.1;
        continue;
      }
      if (b.t >= 1) {
        // Tiba di rumpun sasaran: catat waktu tempuh terjadwal bola ini
        // (tiba = berangkat + durasi terbang) untuk overlay debug;
        // tolok ukur referensi 2,2-2,8 detik.
        sim.lastFireballArrival = `Bola api tiba terakhir: berangkat t=${fmtDtk(b.spawnT)} tiba t=${fmtDtk(b.spawnT + b.dur)} tempuh ${fmtDtk(b.dur)}`;
        const tr = sim.trees[b.tree];
        if (!tr) continue;
        if (tr.stage === 'healthy') {
          // Percikan kecil menyambar sebentar dari pohon tetangga yang
          // sedang terbakar (visual saja; tidak menambah pohon
          // terbakar maupun pengurasan nyawa).
          let nearestBurning = -1;
          let nearestDist = 99;
          sim.trees.forEach((other, j) => {
            if (j === b.tree || other.stage !== 'burning') return;
            const [ox, oz] = TREE_POS[j] ?? [99, 99];
            const [mx, mz] = TREE_POS[b.tree] ?? [0, 0];
            const d = Math.hypot(mx - ox, mz - oz);
            if (d < nearestDist) { nearestDist = d; nearestBurning = j; }
          });
          if (nearestBurning >= 0) sim.igniteFx.push({ from: nearestBurning, to: b.tree, t: 0 });
          tr.stage = 'burning';
          tr.branchT = 0; // api mulai dari cabang bawah, merambat ke atas
          tr.pulihT = 0;
          tr.sprout01 = 0;
          // Pohon yang belum pulih penuh lebih cepat hangus: sisa
          // waktu bakar mengikuti kesehatannya saat terbakar lagi.
          tr.burnT = (1 - tr.health01) * BURN_SECONDS;
          playSfx('ignite');
          const [tx, tz] = TREE_POS[b.tree] ?? [0, 0];
          emitJuice({ x: tx, y: (TREE_Y[b.tree] ?? 0) + 2.19 * (TREE_SCALE[b.tree] ?? 1.45) + 0.25, z: tz, text: 'TERBAKAR!', kind: 'fire', color: '#fdba74', scale: 1.6, duration: 0.85 });
          sim.message = `Pohon bambu ${b.tree + 1} terbakar! Siram dengan Sapuan Tirai Air (bidik pohonnya).`;
          sim.messageT = 2.2;
        } else if (tr.stage === 'burning') {
          tr.burnT += 2.5; // sambaran kedua mempercepat hangus
        }
      }
    }
    sim.balls = sim.balls.filter((b) => b.t < 1);

    // Dua anak buah berpapasan: saling memantul pelan dengan letupan
    // percik kecil (visual saja; jalur dan kecepatan tetap).
    for (let a = 0; a < sim.minions.length; a++) {
      for (let b = a + 1; b < sim.minions.length; b++) {
        const ma = sim.minions[a];
        const mb = sim.minions[b];
        if (!ma || !mb || ma.dyingT > 0 || mb.dyingT > 0 || ma.bumpCd > 0 || mb.bumpCd > 0) continue;
        if (Math.hypot(ma.x - mb.x, ma.z - mb.z) < 0.85) {
          const dir = ma.x <= mb.x ? -1 : 1;
          ma.bumpT = 0.45; ma.bumpX = dir; ma.bumpCd = 1.4;
          mb.bumpT = 0.45; mb.bumpX = -dir; mb.bumpCd = 1.4;
          sim.bumpFx.push({ x: (ma.x + mb.x) / 2, z: (ma.z + mb.z) / 2, t: 0 });
          playSfx('ignite');
        }
      }
    }
    // Anak buah berjalan menuju Raka; siraman di titiknya memadamkan.
    for (const m of sim.minions) {
      m.bumpT = Math.max(0, m.bumpT - dt);
      m.bumpCd = Math.max(0, m.bumpCd - dt);
      if (m.dyingT > 0) {
        // Menciut bertahap sampai padam; tidak lagi bergerak/menyerang.
        m.dyingT += dt;
        continue;
      }
      m.age += dt;
      m.hopT = Math.max(0, m.hopT - dt);
      // Sudah sangat dekat dengan pemain: melompat kecil kegirangan
      // sekali, lalu kembali berjalan mendekat (visual saja).
      if (!m.hopped && m.z > 1.6) { m.hopped = true; m.hopT = 0.55; }
      // Disiram: tubuh mengecil dan mundur sebentar menjauhi Raka.
      const sprayed = sim.spraying && Math.hypot(sim.aimX - m.x, sim.aimZ - m.z) < 1.55;
      // Boss menggeram bereaksi saat anak buahnya disiram (reaksi
      // visual saja; boss tetap tidak menembak pemain).
      if (sprayed && sim.growlCooldown <= 0) {
        sim.bossGrowlT = 0.95;
        sim.growlCooldown = 2.6;
        playSfx('roar');
      }
      m.z += (sprayed ? -m.speed * 1.5 : m.speed) * dt;
      m.x += Math.max(-0.3 * dt, Math.min(0.3 * dt, (sim.rakaX - m.x) * dt));
      if (sim.spraying && Math.hypot(sim.aimX - m.x, sim.aimZ - m.z) < 1.55) {
        m.douseT += dt;
        if (m.douseT >= 0.7) {
          // Padam bertahap: menciut mengecil (bukan hilang seketika)
          // dan meninggalkan genangan kecil yang menguap perlahan.
          m.dyingT = 0.0001;
          // Hati bara kecil tertinggal, melayang naik lalu memudar.
          sim.emberHearts.push({ x: m.x, z: m.z, t: 0 });
          // Jejak kaki basah kecil berurutan tertinggal, menguap perlahan.
          for (let fk = 0; fk < 6; fk++) {
            sim.wetFootprints.push({ id: sim.nextId++, x: m.x + (fk % 2 === 0 ? -0.17 : 0.17), z: m.z - 0.22 - fk * 0.3, t: -fk * 0.22, side: fk % 2 === 0 ? -1 : 1 });
          }
          if (sim.wetFootprints.length > 36) sim.wetFootprints.splice(0, sim.wetFootprints.length - 36);
          sim.puddles.push({ id: sim.nextId++, x: m.x, z: m.z, y: m.z < -11.5 ? 0.48 : 0.045, r: 0.36, t: 0, evap: 0 });
          if (sim.puddles.length > 10) sim.puddles.shift();
          sim.minionPadam += 1;
          // Beberapa anak buah padam berturut-turut: boss membesar
          // sedikit sesaat seperti marah (visual saja, tetap tidak
          // menembak bola api ke pemain).
          sim.minionPadamStreak = sim.t - sim.lastMinionPadamAt < 7 ? sim.minionPadamStreak + 1 : 1;
          sim.lastMinionPadamAt = sim.t;
          if (sim.minionPadamStreak >= 2) { sim.bossAngerT = 1.15; sim.minionPadamStreak = 0; playSfx('roar'); }
          addPower(sim.core, 12);
          playSfx('douse');
          const gained = free ? scoreSuccess(sim.score, 40) : 0;
          emitJuice({ x: m.x, y: 1.3, z: m.z, text: free ? `PADAM +${gained}` : 'PADAM!', kind: 'water', color: '#a5f3fc', scale: 1.8, duration: 1.3 });
          sim.message = 'Anak buah api padam tersiram!';
          sim.messageT = 1.6;
          continue;
        }
      } else {
        m.douseT = Math.max(0, m.douseT - dt * 0.5);
      }
      if (m.z >= 3.3) {
        if (Math.abs(m.x - sim.rakaX) < 1.45) hurt('Anak buah api mencapai Raka! -1 Hati');
        m.z = 999;
      }
    }
    sim.minions = sim.minions.filter((m) => m.z < 100 && m.dyingT < 1.5);

    // Pohon terbakar: padamkan atau hangus. Pohon bekas terbakar
    // pulih perlahan (gosong memudar, ketahanan ikut kembali).
    let charred = 0;
    let burningCount = 0;
    sim.trees.forEach((tr, i) => {
      const [wtx, wtz] = TREE_POS[i] ?? [99, 99];
      if (sim.spraying && Math.hypot(sim.aimX - wtx, sim.aimZ - wtz) < SPRAY_EDGE_RADIUS) tr.wet01 = 1;
      tr.warnT = Math.max(0, tr.warnT - dt);
      tr.warnCd = Math.max(0, tr.warnCd - dt);
      if (tr.stage === 'charred') charred += 1;
      if (tr.stage === 'healthy' && tr.health01 < 1) {
        tr.health01 = Math.min(1, tr.health01 + dt / RECOVERY_SECONDS);
        // Pulih sepenuhnya: teks PULIH! + kunang-kunang di tajuk.
        if (tr.health01 >= 1) tr.pulihT = 2.4;
      }
      if (tr.stage !== 'burning') return;
      burningCount += 1;
      tr.burnT += dt;
      // Hampir hangus (sisa <30% waktu bakar): tampilkan peringatan
      // singkat di atas pohon; jeda 5 detik sebelum boleh tampil lagi.
      if (tr.burnT / BURN_SECONDS >= 0.7 && tr.warnT <= 0 && tr.warnCd <= 0) {
        tr.warnT = 1.8;
        tr.warnCd = 5;
      }
      tr.health01 = Math.max(0, 1 - tr.burnT / BURN_SECONDS);
      const [tx, tz] = TREE_POS[i] ?? [0, 0];
      const aimDist = Math.hypot(sim.aimX - tx, sim.aimZ - tz);
      // Kerucut semprotan: inti penuh, tepi sebagian untuk tetangga.
      const sprayRate = aimDist < SPRAY_CORE_RADIUS ? 1 : aimDist < SPRAY_EDGE_RADIUS ? SPRAY_EDGE_RATE : 0;
      // Uap berlapis menyentuh api tetangga: mengecilkan apinya
      // sedikit (efek area lembut 0,12x) selama tetangga disiram.
      const steamRate =
        sprayRate === 0 && sim.spraying
          ? sim.trees.some((other, j) => {
              if (j === i || other.stage !== 'burning') return false;
              const [ox, oz] = TREE_POS[j] ?? [99, 99];
              return Math.hypot(sim.aimX - ox, sim.aimZ - oz) < SPRAY_CORE_RADIUS && Math.hypot(tx - ox, tz - oz) < 3.1;
            })
            ? 0.12
            : 0
          : 0;
      const effRate = sprayRate + steamRate;
      if (sim.spraying && effRate > 0) {
        tr.douseT += dt * effRate;
        if (tr.douseT >= (sim.core.speedT > 0 ? 0.55 : REF.fire.douseSeconds)) {
          sim.padamCount += 1;
          sim.lastPadam = `PADAM rumpun ${i + 1} t=${fmtDtk(sim.t)}`;
          tr.stage = 'healthy';
          // Tidak langsung sehat: bekas gosong pulih perlahan dari
          // kesehatan yang tersisa saat api padam.
          tr.health01 = Math.max(0.05, 1 - tr.burnT / BURN_SECONDS);
          tr.burnT = 0;
          tr.douseT = 0;
          tr.sprout01 = 0;
          tr.warnT = 0;
          sim.padamFx.push({ tree: i, t: 0 });
          sim.steamCloudFx.push({ tree: i, t: 0 });
          sim.wipeT = 0.95; // Raka menyeka dahi sekali + senyum kecil
          // Boss menoleh sebentar ke pohon yang baru padam; dua pohon
          // padam berurutan membuatnya menghentakkan kaki sekali.
          sim.bossLookT = 1.15;
          sim.bossLookX = tx;
          sim.treePadamStreak = sim.t - sim.lastTreePadamAt < 8 ? sim.treePadamStreak + 1 : 1;
          sim.lastTreePadamAt = sim.t;
          if (sim.treePadamStreak >= 2) { sim.bossStompT = 1.25; sim.treePadamStreak = 0; }
          playSfx('douse');
          if (mode === 'cerita' && !sim.ringActive) {
            damageBoss(sim.boss, 20);
            sim.hitFlashT = 0.12;
          }
          const gained = free ? scoreSuccess(sim.score, 40) : 0;
          emitJuice({ x: tx, y: (TREE_Y[i] ?? 0) + 2.19 * (TREE_SCALE[i] ?? 1.45) + 0.55, z: tz, text: free ? `PADAM +${gained}` : 'PADAM!', kind: 'water', color: '#bbf7d0', scale: 1.15, duration: 1.5 });
          sim.message = free ? `PADAM +${gained} — pohon bambu ${i + 1} padam!` : `Pohon bambu ${i + 1} padam!`;
          sim.messageT = 1.5;
        }
      } else {
        tr.douseT = Math.max(0, tr.douseT - dt);
      }
      if (tr.burnT >= BURN_SECONDS) {
        tr.stage = 'charred';
        tr.warnT = 0;
        tr.health01 = 0;
        playSfx('charred');
        emitScreenFx('enrage');
        emitJuice({ x: tx, y: (TREE_Y[i] ?? 0) + 2.19 * (TREE_SCALE[i] ?? 1.45) + 0.55, z: tz, text: 'HANGUS!', kind: 'fire', color: '#fca5a5', scale: 1.9, duration: 1.3 });
        sim.message = `Pohon bambu ${i + 1} HANGUS! Jaga yang tersisa!`;
        sim.messageT = 2.2;
      }
    });

    // Pohon terbakar menguras nyawa perlahan terus-menerus sampai
    // semua api padam (pengurasan berhenti saat itu juga; akumulasi
    // yang sudah terjadi tidak hilang). Anak buah yang mencapai
    // Raka tetap mengurangi 1 hati seperti biasa.
    if (burningCount > 0 && sim.core.hearts > 0) {
      const rate = Math.min(DRAIN_MAX_RATE, burningCount / DRAIN_SECONDS_PER_HEART);
      sim.drainAcc += dt * rate;
      if (sim.drainAcc >= 1) {
        sim.drainAcc -= 1;
        sim.core.hearts -= 1;
        sim.hurtT = 0.35;
        playSfx('hurt');
        emitScreenFx('hurt');
        sim.message = 'Pohon terbakar menguras 1 hati! Padamkan apinya!';
        sim.messageT = 2.2;
      }
    }

    // Semua pohon padam sesudah ada yang terbakar: pengumuman sekali.
    if (burningCount > 0) sim.hadBurning = true;
    else if (sim.hadBurning && charred < sim.trees.length) {
      sim.hadBurning = false;
      sim.allSafeT = 2.2;
    }
    // Pengumuman BANYAK POHON TERBAKAR! sekali saat mencapai 4 pohon;
    // hanya muncul lagi sesudah turun di bawah 4 lalu naik lagi.
    {
      const burningNow = sim.trees.filter((tr) => tr.stage === 'burning').length;
      if (burningNow > 0) sim.everBurned = true;
      if (burningNow >= 4 && sim.manyBurnArmed) {
        sim.manyBurnT = 2.4;
        sim.manyBurnArmed = false;
      } else if (burningNow < 4) {
        sim.manyBurnArmed = true;
      }
      // API MEREDA! sekali saat terbakar turun dari 4+ menjadi 2-;
      // hanya muncul lagi sesudah naik ke 4 lalu turun lagi.
      if (burningNow >= 4) sim.meredaArmed = true;
      else if (burningNow <= 2 && sim.meredaArmed) {
        sim.meredaArmed = false;
        sim.meredaT = 2.4;
      }
      // TINGGAL SATU POHON! sekali saat jumlah terbakar turun
      // menjadi 1 sesudah sebelumnya lebih dari 1.
      if (sim.prevBurning > 1 && burningNow === 1) sim.satuT = 2.4;
      sim.prevBurning = burningNow;
      // Langit latar meredup sedikit saat semua pohon padam, kembali
      // terang saat api menyala lagi (visual saja).
      const dimTarget = sim.everBurned && burningNow === 0 ? 1 : 0;
      sim.skyDim01 += (dimTarget - sim.skyDim01) * Math.min(1, dt * 0.9);
    }

    // Bara cincin melayang di tengah arena (dalam jangkauan semprotan
    // 12 unit); boss 26 unit di belakang tidak bisa disiram langsung —
    // ia dilukai lewat cegatan bola api & pohon yang dipadamkan.
    if (sim.spraying && sim.ringActive && sim.emberCount > 0) {
      for (let i = 0; i < 3; i++) {
        if (i >= sim.emberCount) break;
        const a = sim.orbit + (i * Math.PI * 2) / 3;
        const ex = Math.cos(a) * 3.2;
        const ez = -10.5 + Math.sin(a) * 3.2;
        if (Math.hypot(sim.aimX - ex, sim.aimZ - ez) < 1.25) {
          sim.emberCount -= 1;
          playSfx('douse');
          const gained = free ? scoreSuccess(sim.score, 40) : 0;
          emitJuice({ x: ex, y: 1.6, z: ez, text: free ? `+${gained}` : 'BARA PADAM', kind: 'water', color: '#a5f3fc' });
          sim.message = sim.emberCount > 0 ? `Satu bara cincin padam! Sisa ${sim.emberCount}.` : 'Cincin bara padam! Cegatan & siraman kembali melukai Fire Besar.';
          sim.messageT = 1.8;
          if (sim.emberCount === 0) sim.ringActive = false;
          break;
        }
      }
    }

    // Bola Hadiah melayang di depan barisan bambu (z=-5,0, jauh di depan
    // rumpun depan z=-8,6), besar dan utuh di bingkai aman HP 390x844:
    // |x|=1,45 menaruh pusatnya di sekitar NDC x=+-0,52 dan y=1,25 dekat
    // tengah vertikal layar, jadi tidak tertutup bambu/gembor/HUD bawah.
    // Ketinggian dekat bidang bidik y=1 agar menahan jari tepat di bola
    // menaruh titik siraman dalam radius ambil 1,6. Siram untuk mengambil.
    if (!sim.reward) {
      sim.rewardTimer -= dt;
      if (sim.rewardTimer <= 0) {
        const side = Math.random() < 0.5 ? -1 : 1;
        sim.reward = { kind: nextRewardKind(), x: side * 1.45, z: -5.0, t: 0 };
        noteRewardSpawn('fire', sim.t);
        sim.message = 'Bola Hadiah muncul di sayap arena — siram untuk mengambilnya!';
        sim.messageT = 2.2;
      }
    } else {
      sim.reward.t += dt;
      if (sim.spraying && Math.hypot(sim.aimX - sim.reward.x, sim.aimZ - sim.reward.z) < 1.6) {
        sim.rewardFx.push({ x: sim.reward.x, z: sim.reward.z, t: 0 });
        const resolved = grantReward(sim.core, sim.reward.kind, { x: sim.reward.x, y: 1.35, z: sim.reward.z });
        sim.message = `Bola Hadiah: ${REWARD_LABELS[resolved]}`;
        sim.messageT = 2.2;
        sim.reward = null;
        sim.rewardTimer = nextRewardDelay();
      } else if (sim.reward.t > REWARD_VISIBLE_SECONDS) {
        sim.reward = null;
        sim.rewardTimer = nextRewardDelay();
        sim.message = 'Bola Hadiah lewat — yang berikutnya menyusul!';
        sim.messageT = 2.2;
      }
    }

    // Gelombang bebas: naik tiap 25 detik.
    if (free) {
      // memakai penghitung waktu sesi sebagai gelombang waktu
      const w = 1 + Math.floor(sim.t / 25);
      if (w > sim.wave) {
        const bonus = 150 * sim.wave;
        sim.score.score += bonus * rewardScoreMultiplier(sim.core);
        sim.wave = w;
        sim.message = `Gelombang ${w - 1} selesai! Bonus +${bonus}. Bola api makin deras!`;
        sim.messageT = 2.6;
        playSfx('wave');
        emitJuice({ x: 0, y: 2.1, z: -2.4, text: `GELOMBANG ${w}`, kind: 'fire', color: '#fef08a' });
      }
    }

    if (mode === 'cerita' && isDefeated(sim.boss)) finish('won');
    else if (sim.core.hearts <= 0) finish('lost');
    else if (charred >= sim.trees.length) {
      sim.lostByTrees = true;
      finish('lost');
    }
  }

  function finish(kind: 'won' | 'lost') {
    if (sim.ended) return;
    stopSpraySfx();
    sim.wasSpraying = false;
    sim.spraying = false;
    playSfx(kind === 'won' ? 'win' : 'lose');
    sim.ended = true;
    sim.status = kind === 'won' ? 'won' : 'lost';
    if (kind === 'won') {
      // Boss mengecil menjadi bara kecil lalu padam (asap tipis,
      // hujan abu, lingkaran gosong memudar) sebelum layar hasil.
      sim.defeatT = 0;
      sim.balls = [];
      for (const m of sim.minions) if (m.dyingT <= 0) m.dyingT = 0.0001;
      sim.message = 'Fire Besar mengecil menjadi bara... lalu padam. Hutan selamat!';
      sim.messageT = DEFEAT_SECONDS;
      return;
    }
    sendEnd(kind);
  }

  function sendEnd(kind: 'won' | 'lost') {
    const free = mode === 'bebas';
    onEnd({
      gameId: 'fire',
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
    const douseNeed = sim.core.speedT > 0 ? 0.55 : REF.fire.douseSeconds;
    const burningTrees = sim.trees.map((tr, i) => ({ tr, i })).filter(({ tr }) => tr.stage === 'burning');
    publishDebug('fire', sim.t, [
      `Siraman: ${sim.spraying ? 'menyiram' : 'diam'} · bidik (${sim.aimX.toFixed(1)}, ${sim.aimZ.toFixed(1)})${sim.lockTree >= 0 ? ` · terkunci rumpun ${sim.lockTree + 1}` : ''}`,
      ...(burningTrees.length
        ? burningTrees.map(({ tr, i }) => `Rumpun ${i + 1} TERBAKAR: hangus dalam ${fmtDtk(Math.max(0, BURN_SECONDS - tr.burnT))} · progres padam ${Math.min(100, Math.round((tr.douseT / douseNeed) * 100))}% (${tr.douseT.toFixed(2)}/${douseNeed.toFixed(2)} dtk)`)
        : ['Rumpun terbakar: tidak ada']),
      `PADAM total: ${sim.padamCount} · terakhir: ${sim.lastPadam}`,
      burningTrees.length
        ? `Pengurasan nyawa: ${burningTrees.length} pohon terbakar · progres ${Math.round(sim.drainAcc * 100)}% menuju -1 hati`
        : `Pengurasan nyawa: berhenti (tidak ada pohon terbakar) · akumulasi ${Math.round(sim.drainAcc * 100)}%`,
      `Pemulihan pohon: ${sim.trees.map((tr) => Math.round(tr.health01 * 100)).join('/')} %`, 
      sim.lastFireballArrival || 'Bola api tiba terakhir: —',
      `Anak buah api: ${sim.minions.length} berjalan${sim.minions.length ? ` · terdekat z=${Math.max(...sim.minions.map((m) => m.z)).toFixed(1)}` : ''} · padam tersiram ${sim.minionPadam} · tembakan langsung ke Raka: tidak ada`,
      sim.reward ? `Bola Hadiah aktif di (${sim.reward.x.toFixed(2)}, ${sim.reward.z.toFixed(1)})` : 'Bola Hadiah aktif: —',
      `Detail: genangan ${sim.puddles.length} · tunas ${sim.trees.map((tr) => Math.round(tr.sprout01 * 100)).join('/')} % · ramp semburan ${Math.round(Math.min(1, sim.sprayT / 0.35) * 100)}% · geraman boss ${sim.bossGrowlT > 0 ? 'aktif' : '—'}`,
      `DetailApi: angin ${(Math.sin(sim.phase * 0.11) * 0.85 + Math.sin(sim.phase * 0.043 + 1.7) * 0.15).toFixed(2)} · pohon terbakar ${burningTrees.length}/7 · panggil anak buah ${sim.minionCallT > 0 ? `tangan terangkat di x=${sim.minionSpawnX.toFixed(1)}` : '—'} · burung ${sim.bird ? `pohon ${sim.bird.tree + 1} t=${sim.bird.t.toFixed(1)}` : '—'} · tanah basah ${sim.trees.map((tr) => Math.round(tr.wet01 * 100)).join('/')} % · riak hadiah ${sim.rewardFx.length}`,
      `Detail25: ranting jatuh ${sim.branches.length} · api rumput ${sim.grassFires.length} (visual, tanpa pengurasan tambahan) · tepuk boss ${sim.bossSlapT > 0 ? 'aktif' : '—'} · boss marah ${sim.bossAngerT > 0 ? sim.bossAngerT.toFixed(2) : '—'} · pohon hampir hangus ${sim.trees.some((tr) => tr.stage === 'burning' && tr.burnT / BURN_SECONDS >= 0.7) ? 'ya' : 'tidak'}`,
      `Detail45: asap hidung boss ${sim.bossNosePuffT > 0 ? sim.bossNosePuffT.toFixed(2) : '—'} · bara mulut ${sim.bossMouthEmberT > 0 ? 'aktif' : '—'} · kibas tangan ${sim.bossHandWaveT > 0 ? 'aktif' : '—'} · bara daun kering ${sim.leafEmbers.length} (visual) · awan uap ${sim.steamCloudFx.length} · API MEREDA ${sim.meredaT > 0 ? sim.meredaT.toFixed(2) : '—'} (siap ${sim.meredaArmed ? 'ya' : 'tidak'}) · lingkaran putih ${sim.whiteRings.length}`,
      `Detail50: TINGGAL SATU POHON ${sim.satuT > 0 ? sim.satuT.toFixed(2) : '—'} · jejak kaki Raka ${sim.rakaFootprints.length} · denyut HUD 6/7 ${burningTrees.length === 6 ? 'aktif' : '—'} · awan asap arena ${burningTrees.length >= 2 ? 'ada' : '—'}`,
      `Detail15: HP boss ${sim.boss.hp}/${CFG.bossMaxHp} · nyawa rendah ${Math.round(Math.max(0, Math.min(1, (0.35 - sim.boss.hp / CFG.bossMaxHp) / 0.35)) * 100)}% · animasi kalah ${sim.defeatT < 0 ? '—' : `${sim.defeatT.toFixed(2)}/${DEFEAT_SECONDS} dtk`} · anak buah menciut ${sim.minions.filter((m) => m.dyingT > 0).length} · peringatan pohon ${sim.trees.map((tr, i) => (tr.warnT > 0 ? i + 1 : null)).filter(Boolean).join(',') || '—'}`, 
    ]);
    const burning = sim.trees.filter((t) => t.stage === 'burning').length;
    const charred = sim.trees.filter((t) => t.stage === 'charred').length;
    const hud: HudData = {
      mode,
      bossName: CFG.boss,
      bossHp: sim.boss.hp,
      bossMaxHp: CFG.bossMaxHp,
      hearts: sim.core.hearts,
      invulnerable: isInvulnerable(sim.core, sim.t),
      power: sim.core.power,
      specialLabel: 'Jurus: Ombak Pasang Kebun',
      score: sim.score.score,
      multiplier: Math.min(5, 1 + Math.floor(sim.score.streak / 4)),
      streak: sim.score.streak,
      wave: sim.wave,
      elapsed: Math.floor(sim.t),
      rewardLabel: rewardHudLabel(sim.core),
      burningTrees: { count: burning, total: sim.trees.length, nearCharred: sim.trees.some((tr) => tr.stage === 'burning' && tr.burnT / BURN_SECONDS >= 0.7) },
      drainLabel: burning > 0 ? 'Pohon terbakar menguras nyawa!' : undefined,
      drain01: sim.drainAcc,
      message: sim.message,
      subInfo: `Pohon: ${sim.trees.length - charred}/${sim.trees.length} berdiri • Terbakar ${burning} • Hangus ${charred}${sim.ringActive ? ` • Cincin bara: ${sim.emberCount}/3` : ''}${sim.lockTree >= 0 ? ` • Bidik terkunci pohon ${sim.lockTree + 1}` : ''} • Tahan untuk menyiram`,
    };
    if (typeof window !== 'undefined') {
      (window as unknown as { __kebunRakaFireState?: unknown }).__kebunRakaFireState = {
        berdiri: sim.trees.length - charred,
        terbakar: burning,
        hangus: charred,
        hati: sim.core.hearts,
        skor: sim.score.score,
        gelombang: sim.wave,
        lockTree: sim.lockTree,
        spraying: sim.spraying,
        aimX: sim.aimX,
        aimZ: sim.aimZ,
        reward: sim.reward
          ? {
              x: sim.reward.x,
              z: sim.reward.z,
              t: Number(sim.reward.t.toFixed(2)),
              // Posisi layar (NDC) bola untuk verifikasi probe bingkai aman.
              ndc: (() => {
                camera.updateMatrixWorld();
                const v = new THREE.Vector3(sim.reward.x, 1.25, sim.reward.z).project(camera);
                return { x: Number(v.x.toFixed(3)), y: Number(v.y.toFixed(3)) };
              })(),
            }
          : null,
        stages: sim.trees.map((t) => t.stage),
        douse: sim.trees.map((t) => Math.round(t.douseT * 100) / 100),
        health: sim.trees.map((t) => Math.round(t.health01 * 100) / 100),
        drainAcc: Math.round(sim.drainAcc * 100) / 100,
        puddles: sim.puddles.length,
        sprouts: sim.trees.map((t) => Math.round(t.sprout01 * 100) / 100),
        bossGrowl: Math.round(sim.bossGrowlT * 100) / 100,
        sprayRamp: Math.round(Math.min(1, sim.sprayT / 0.35) * 100) / 100,
        padamFx: sim.padamFx.length,
        bossHp: sim.boss.hp,
        bossLow01: Math.round(Math.max(0, Math.min(1, (0.35 - sim.boss.hp / CFG.bossMaxHp) / 0.35)) * 100) / 100,
        defeatT: sim.defeatT < 0 ? -1 : Math.round(sim.defeatT * 100) / 100,
        endSent: sim.endSent,
        status: sim.status,
        minionsDying: sim.minions.filter((m) => m.dyingT > 0).length,
        warnTrees: sim.trees.map((tr, i) => (tr.warnT > 0 ? i + 1 : 0)).filter(Boolean),
        burningLabel: `Pohon terbakar: ${burning}/${sim.trees.length}`,
        wind01: Math.round((Math.sin(sim.phase * 0.11) * 0.85 + Math.sin(sim.phase * 0.043 + 1.7) * 0.15) * 100) / 100,
        minionCallT: Math.round(sim.minionCallT * 100) / 100,
        minionSpawnX: Math.round(sim.minionSpawnX * 100) / 100,
        spawnFx: sim.spawnFx.length,
        bird: sim.bird ? { tree: sim.bird.tree + 1, t: Math.round(sim.bird.t * 100) / 100 } : null,
        wet: sim.trees.map((tr) => Math.round(tr.wet01 * 100) / 100),
        rewardFx: sim.rewardFx.length,
        branches: sim.branches.length,
        grassFires: sim.grassFires.length,
        bossSlapT: Math.round(sim.bossSlapT * 100) / 100,
        bossAngerT: Math.round(sim.bossAngerT * 100) / 100,
        nearCharred: sim.trees.some((tr) => tr.stage === 'burning' && tr.burnT / BURN_SECONDS >= 0.7),
        canLevel01: Math.round(sim.canLevel01 * 100) / 100,
        gustT: Math.round(sim.gustT * 100) / 100,
        allSafeT: Math.round(sim.allSafeT * 100) / 100,
        igniteFx: sim.igniteFx.length,
        coverT: Math.round(sim.coverT * 100) / 100,
        manyBurnT: Math.round(sim.manyBurnT * 100) / 100,
        manyBurnArmed: sim.manyBurnArmed,
        bossLookT: Math.round(sim.bossLookT * 100) / 100,
        bossStompT: Math.round(sim.bossStompT * 100) / 100,
        wetFootprints: sim.wetFootprints.length,
        canSway: Math.round(sim.canSway * 1000) / 1000,
        tiptoeT: Math.round(sim.tiptoeT * 100) / 100,
        skyDim01: Math.round(sim.skyDim01 * 100) / 100,
        branchT: sim.trees.map((tr) => Math.round(tr.branchT * 100) / 100),
        ash: sim.trees.map((tr) => Math.round(tr.ash01 * 100) / 100),
        pulihTrees: sim.trees.map((tr, i) => (tr.pulihT > 0 ? i + 1 : 0)).filter(Boolean),
        bumpFx: sim.bumpFx.length,
        emberHearts: sim.emberHearts.length,
        wipeT: Math.round(sim.wipeT * 100) / 100,
        footDustT: Math.round(sim.footDustT * 100) / 100,
        groundFx: sim.groundFx.length,
        hatSparkT: Math.round(sim.hatSparkT * 100) / 100,
        rewardExpiry01: sim.reward ? Math.round((sim.reward.t / REWARD_VISIBLE_SECONDS) * 100) / 100 : null,
        bossNosePuffT: Math.round(sim.bossNosePuffT * 100) / 100,
        bossMouthEmberT: Math.round(sim.bossMouthEmberT * 100) / 100,
        bossHandWaveT: Math.round(sim.bossHandWaveT * 100) / 100,
        leafEmbers: sim.leafEmbers.length,
        steamCloudFx: sim.steamCloudFx.length,
        meredaT: Math.round(sim.meredaT * 100) / 100,
        meredaArmed: sim.meredaArmed,
        whiteRings: sim.whiteRings.length,
        satuT: Math.round(sim.satuT * 100) / 100,
        rakaFootprints: sim.rakaFootprints.length,
        hudPulse6: burning === 6,
        hudBurningColor: ['#a7f3c9', '#fdba74', '#fb923c', '#f97316', '#f4532a', '#ef4444', '#dc2626', '#f87171'][Math.min(7, burning)] ?? null,
      };
    }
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
    stunned: sim.stunT > 0,
    attacking: sim.minionCallT > 0,
  });
  // Fase nyawa rendah (mode cerita): mulai di bawah 35% HP, makin
  // dalam makin menyusut/meredup. Mode bebas tidak menguras HP boss.
  const bossHp01 = Math.max(0, sim.boss.hp / CFG.bossMaxHp);
  const bossLow01 = mode === 'cerita' && sim.defeatT < 0 ? Math.max(0, Math.min(1, (0.35 - bossHp01) / 0.35)) : 0;
  const bossDefeat01 = sim.defeatT < 0 ? 0 : Math.min(1, sim.defeatT / 2.6);
  // Asal semburan = corong gembor kanan bawah yang terlihat; titik
  // jatuh = penanda bidik yang sama persis (aimX/aimZ).
  const sprayIntensity = sim.spraying ? Math.min(1, sim.sprayT / 0.35) : 0;
  // Membidik pohon tinggi (baris belakang): corong terangkat sedikit.
  const highAim01 = Math.max(0, Math.min(1, (-sim.aimZ - 9.5) / 4.2));
  const jetOrigin: [number, number, number] = [sim.rakaX * 0.7 + 0.62, 2.5 + highAim01 * 0.16 * sprayIntensity, EYE_Z - 1.35];
  const aimOnTree = TREE_POS.some(([tx, tz]) => Math.hypot(sim.aimX - tx, sim.aimZ - tz) < 1.15);
  const jetTarget: [number, number, number] = [
    sim.aimX,
    aimOnTree ? 1.7 : 0.35,
    sim.aimZ,
  ];
  // Angin berubah sangat pelan (periode ~1 menit): lidah api condong.
  const gust01 = sim.gustT > 0 ? Math.sin(Math.PI * Math.min(1, (3.2 - sim.gustT) / 3.2)) * sim.gustDir : 0;
  const wind01 = Math.max(-1, Math.min(1, Math.sin(sim.phase * 0.11) * 0.85 + Math.sin(sim.phase * 0.043 + 1.7) * 0.15 + gust01 * 0.9));
  // Uap tebal dari siraman tetangga / siraman sendiri meredupkan api.
  const steamDimFor = (i: number): number => {
    const tr = sim.trees[i];
    if (!tr || tr.stage !== 'burning' || !sim.spraying) return 0;
    const [tx, tz] = TREE_POS[i] ?? [99, 99];
    if (Math.hypot(sim.aimX - tx, sim.aimZ - tz) < SPRAY_EDGE_RADIUS) return 0.8;
    const nearSprayed = sim.trees.some((other, j) => {
      if (j === i || other.stage !== 'burning') return false;
      const [ox, oz] = TREE_POS[j] ?? [99, 99];
      return Math.hypot(sim.aimX - ox, sim.aimZ - oz) < SPRAY_CORE_RADIUS && Math.hypot(tx - ox, tz - oz) < 3.1;
    });
    return nearSprayed ? 1 : 0;
  };
  const bigFire = sim.trees.some((tr) => tr.stage === 'burning' && tr.burnT / BURN_SECONDS > 0.3);
  const bigFireCount = sim.trees.filter((tr) => tr.stage === 'burning' && tr.burnT / BURN_SECONDS > 0.3).length;
  const aimOnCharred = sim.spraying && sim.trees.some((tr, i) => {
    const [tx, tz] = TREE_POS[i] ?? [99, 99];
    return tr.stage === 'charred' && Math.hypot(sim.aimX - tx, sim.aimZ - tz) < SPRAY_EDGE_RADIUS;
  });
  const bossAngerScale = 1 + (sim.bossAngerT > 0 ? Math.sin(Math.PI * (1 - sim.bossAngerT / 1.15)) * 0.07 : 0);
  const burningCountView = sim.trees.filter((tr) => tr.stage === 'burning').length;
  const cover01 = sim.coverT > 0 ? Math.sin(Math.PI * (1 - sim.coverT / 0.9)) : 0;
  const bossLook01 = sim.bossLookT > 0 ? Math.sin(Math.PI * (1 - sim.bossLookT / 1.15)) : 0;
  const bossStomp01 = sim.bossStompT > 0 ? 1 - sim.bossStompT / 1.25 : 0;
  const tiptoe01 = sim.tiptoeT > 0 ? Math.sin(Math.PI * (1 - sim.tiptoeT / 0.95)) : 0;
  const wipe01 = sim.wipeT > 0 ? 1 - sim.wipeT / 0.95 : 0;
  const wipeLift = sim.wipeT > 0 ? Math.sin(Math.PI * wipe01) : 0;
  const wipeSweepX = wipe01 < 0.7 ? (wipe01 / 0.7) * 0.38 : 0.38 * (1 - (wipe01 - 0.7) / 0.3);
  // Raka melirik sebentar ke boss saat boss menggeram, lalu kembali membidik.
  const glance01 = sim.bossGrowlT > 0 ? Math.sin(Math.PI * (1 - sim.bossGrowlT / 0.95)) : 0;
  // Bingkai tepi layar (ruang viewmodel orang pertama) untuk denyut
  // oranye sangat pelan saat 5+ pohon terbakar (visual saja).
  const fpAspect = size.height > 0 ? size.width / size.height : 0.462;
  const fpHalfH = Math.tan((REF.fire.fov / 2) * Math.PI / 180) * 0.62;
  const fpHalfW = fpHalfH * fpAspect;
  const fpVmScale = fpAspect < 0.75 ? 0.82 : 1;
  const fpVmX = Math.min(0.34, fpHalfW * 0.68);
  const fpVmY = -fpHalfH * 0.88;
  const edgeL = (-fpHalfW - fpVmX) / fpVmScale;
  const edgeR = (fpHalfW - fpVmX) / fpVmScale;
  const edgeT = (fpHalfH - fpVmY) / fpVmScale;
  const edgeB = (-fpHalfH - fpVmY) / fpVmScale;
  const curtain = sim.trees.some((tr, i) => {
    const [tx, tz] = TREE_POS[i] ?? [0, 0];
    return tr.stage === 'burning' && Math.hypot(sim.aimX - tx, sim.aimZ - tz) < SPRAY_EDGE_RADIUS;
  });

  return (
    <group>
      <group scale={[1.7, 1.35, 1.9]} position={[0, 0, -7]}>
        <CraterBackground phase={sim.phase} lavaGlow={enraged ? 1 : 0.65} treeBurnStages={[]} treePositions={[]} />
      </group>
      {/* Langit latar memerah samar saat ada api besar */}
      {bigFireCount > 0 && (
        <mesh position={[0, 7.5, BOSS_POS[2] - 5]} renderOrder={-1}>
          <planeGeometry args={[36, 17]} />
          <meshBasicMaterial color="#dc2626" transparent opacity={Math.min(0.17, 0.05 + bigFireCount * 0.035) * (0.85 + Math.sin(sim.phase * 2.3) * 0.15)} depthWrite={false} />
        </mesh>
      )}
      {/* Langit meredup sedikit saat semua pohon padam */}
      {sim.skyDim01 > 0.02 && (
        <mesh position={[0, 7.5, BOSS_POS[2] - 4.8]} renderOrder={-1}>
          <planeGeometry args={[36, 17]} />
          <meshBasicMaterial color="#1e3a5f" transparent opacity={sim.skyDim01 * 0.2} depthWrite={false} />
        </mesh>
      )}
      {/* Semua pohon padam: bintang kecil muncul pelan di langit latar */}
      {sim.skyDim01 > 0.03 && burningCountView === 0 && Array.from({ length: 26 }, (_, k) => {
        const sx = -3.4 + ((k * 1.37) % 6.8);
        const sy = 6.4 + ((k * 0.83) % 2.6);
        const tw = 0.45 + Math.max(0, Math.sin(sim.phase * (1.1 + (k % 4) * 0.35) + k * 2.3)) * 0.55;
        return (
          <group key={`calm-star-${k}`} position={[sx, sy, BOSS_POS[2] - 4.4]}>
            <mesh>
              <sphereGeometry args={[0.035 + (k % 3) * 0.012, 7, 6]} />
              <meshBasicMaterial color="#fef9c3" transparent opacity={sim.skyDim01 * tw * 0.95} depthWrite={false} />
            </mesh>
            <mesh scale={[2.6, 0.35, 0.35]}>
              <sphereGeometry args={[0.03, 7, 6]} />
              <meshBasicMaterial color="#e0f2fe" transparent opacity={sim.skyDim01 * tw * 0.4} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* 7 rumpun bambu yang dijaga (posisi busur referensi) */}
      {/* Undakan tanah baris belakang */}
      <mesh position={[0, 0.2, -13.6]} receiveShadow>
        <boxGeometry args={[6.4, 0.45, 2.2]} />
        <meshStandardMaterial color="#8a4a2b" roughness={1} />
      </mesh>
      <mesh position={[0, 0.44, -13.6]} receiveShadow>
        <boxGeometry args={[6.4, 0.06, 2.2]} />
        <meshStandardMaterial color="#65a30d" roughness={1} />
      </mesh>
      {TREE_POS.map(([tx, tz], i) => (
        <group key={i} position={[tx, TREE_Y[i] ?? 0, tz]} scale={TREE_SCALE[i] ?? 1.45}>
          <BambooCluster burnStage={sim.trees[i]?.stage ?? 'healthy'} phase={sim.phase} burn01={Math.min(1, (sim.trees[i]?.burnT ?? 0) / BURN_SECONDS)} douse01={Math.min(1, (sim.trees[i]?.douseT ?? 0) / REF.fire.douseSeconds)} scorch01={1 - (sim.trees[i]?.health01 ?? 1)} sprout01={sim.trees[i]?.sprout01 ?? 0} wind01={wind01} steamDim01={steamDimFor(i)} />
        </group>
      ))}
      {/* Detail putaran 35 per pohon: inti api berdetak + bunga api
          putih panas + lidah api menjilat; gosong bergerigi menjalar
          naik + serpihan kulit jatuh; daun bertepi oranye lalu hitam
          jatuh berpercik; bayangan api bergoyang; pemulihan bercak
          dari pangkal ke atas. Semua visual saja. */}
      {sim.trees.map((tr, i) => {
        const [tx, tz] = TREE_POS[i] ?? [0, 0];
        const baseY = TREE_Y[i] ?? 0;
        const cy = baseY + 2.19 * (TREE_SCALE[i] ?? 1.45);
        const burn01 = Math.min(1, tr.burnT / BURN_SECONDS);
        const scorch01 = tr.stage === 'charred' ? 1 : 1 - tr.health01;
        const sway = Math.sin(sim.phase * 6.3 + i * 1.9) * 0.14 + wind01 * 0.22;
        const heartbeat = Math.pow(Math.max(0, Math.sin(sim.phase * 2.4 + i * 1.3)), 3) + 0.5 * Math.pow(Math.max(0, Math.sin(sim.phase * 2.4 + i * 1.3 + 0.85)), 6);
        const sparkCyc = (sim.phase * 0.21 + i * 0.37) % 1;
        const lickCyc = (sim.phase * 0.29 + i * 0.53) % 1;
        const lick01 = lickCyc < 0.26 ? Math.sin(Math.PI * (lickCyc / 0.26)) : 0;
        const lickSide = i % 2 === 0 ? 1 : -1;
        return (
          <group key={`detail35-tree-${i}`}>
            {tr.stage === 'burning' && (
              <group>
                {/* Bayangan api bergoyang di tanah mengikuti lidah api */}
                <mesh position={[tx - sway * 1.5, baseY + 0.04, tz + 0.55]} rotation={[-Math.PI / 2, 0, sway * 0.8]} scale={[1.5, 0.75, 1]}>
                  <circleGeometry args={[0.85, 20]} />
                  <meshBasicMaterial color="#1c0a02" transparent opacity={0.3 + heartbeat * 0.1} depthWrite={false} />
                </mesh>
                {/* Bayangan goyang di batang */}
                <mesh position={[tx - sway * 0.55, baseY + 1.15, tz + 0.3]} rotation={[0, 0, sway * 0.5]} scale={[0.55, 1.9, 0.3]}>
                  <sphereGeometry args={[0.32, 10, 8]} />
                  <meshBasicMaterial color="#1c0a02" transparent opacity={0.28} depthWrite={false} />
                </mesh>
                {/* Inti kuning-putih berdenyut seperti detak jantung */}
                <mesh position={[tx + sway * 0.4, cy - 0.32, tz + 0.18]} scale={[1 + heartbeat * 0.22, 1.45 + heartbeat * 0.4, 1]}>
                  <coneGeometry args={[0.21, 0.62, 10]} />
                  <meshBasicMaterial color="#fff7cc" transparent opacity={0.92} depthWrite={false} />
                </mesh>
                <mesh position={[tx + sway * 0.4, cy - 0.48, tz + 0.2]} scale={1 + heartbeat * 0.3}>
                  <sphereGeometry args={[0.17, 12, 9]} />
                  <meshBasicMaterial color="#fde047" transparent opacity={0.9} depthWrite={false} />
                </mesh>
                {/* Bunga api putih panas meletup kecil lalu padam */}
                {sparkCyc < 0.13 && (
                  <group position={[tx + Math.sin(i * 7.1) * 0.24, cy - 0.1 + sparkCyc * 1.4, tz + 0.22]}>
                    <mesh scale={0.5 + sparkCyc * 6}>
                      <sphereGeometry args={[0.07, 10, 8]} />
                      <meshBasicMaterial color="#ffffff" transparent opacity={(1 - sparkCyc / 0.13) * 0.95} depthWrite={false} />
                    </mesh>
                    {[0, 1, 2, 3].map((k) => {
                      const a = (k / 4) * Math.PI * 2 + i;
                      const out = sparkCyc * 2.6;
                      return (
                        <mesh key={`hotspark-${k}`} position={[Math.cos(a) * out, Math.sin(a) * out * 0.7, 0]}>
                          <sphereGeometry args={[0.028 * (1 - sparkCyc / 0.13) + 0.006, 6, 5]} />
                          <meshBasicMaterial color="#fef08a" transparent opacity={(1 - sparkCyc / 0.13) * 0.95} depthWrite={false} />
                        </mesh>
                      );
                    })}
                  </group>
                )}
                {/* Lidah api luar menjilat udara ke samping sesekali */}
                {lick01 > 0.03 && (
                  <mesh
                    position={[tx + lickSide * (0.28 + lick01 * 0.34), cy - 0.22 + lick01 * 0.14, tz + 0.16]}
                    rotation={[0, 0, lickSide * -(1.15 - lick01 * 0.35)]}
                    scale={[1, 0.7 + lick01 * 0.9, 0.55]}
                  >
                    <coneGeometry args={[0.13, 0.72, 8]} />
                    <meshBasicMaterial color="#dc2626" transparent opacity={0.72 * lick01} depthWrite={false} />
                  </mesh>
                )}
                {/* Daun tajuk: tepi oranye menyala, menghitam, jatuh,
                    berpercik kecil saat menyentuh tanah */}
                {[0, 1, 2, 3].map((k) => {
                  const cyc = (sim.phase * 0.16 + k * 0.27 + i * 0.19) % 1;
                  const ox = Math.sin(k * 2.6 + i * 1.7) * 0.5;
                  const fall01 = cyc < 0.34 ? 0 : Math.min(1, (cyc - 0.34) / 0.5);
                  const ly = cy - 0.15 - fall01 * fall01 * (cy - baseY - 0.25);
                  const glow01 = cyc < 0.34 ? Math.sin(Math.PI * (cyc / 0.34)) : 0;
                  return (
                    <group key={`burnleaf-${k}`}>
                      <mesh
                        position={[tx + ox + Math.sin(sim.phase * 2.4 + k * 2 + i) * 0.09 * fall01 + wind01 * fall01 * 0.3, ly, tz + 0.24]}
                        rotation={[sim.phase * (1.4 + k * 0.3) * fall01, k * 1.9, fall01 * 2.6]}
                        scale={[1, 1.5, 0.4]}
                      >
                        <coneGeometry args={[0.075, 0.2, 5]} />
                        <meshBasicMaterial color={cyc < 0.34 ? '#365314' : '#1c1917'} transparent opacity={cyc > 0.92 ? (1 - cyc) / 0.08 : 0.95} depthWrite={false} />
                      </mesh>
                      {glow01 > 0.05 && (
                        <mesh position={[tx + ox, ly, tz + 0.26]} scale={[1.35, 1.9, 0.35]}>
                          <coneGeometry args={[0.085, 0.22, 5]} />
                          <meshBasicMaterial color="#f97316" transparent opacity={glow01 * 0.85} depthWrite={false} />
                        </mesh>
                      )}
                      {fall01 > 0.9 && cyc < 0.97 && (
                        <mesh position={[tx + ox + wind01 * 0.3, baseY + 0.09, tz + 0.24]} scale={0.6 + (fall01 - 0.9) * 5}>
                          <sphereGeometry args={[0.05, 8, 6]} />
                          <meshBasicMaterial color="#fbbf24" transparent opacity={(1 - (fall01 - 0.9) / 0.1) * 0.9} depthWrite={false} />
                        </mesh>
                      )}
                    </group>
                  );
                })}
              </group>
            )}
            {/* Pola gosong bergerigi menjalar ke atas batang */}
            {scorch01 > 0.04 && [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
              const h01 = k / 7;
              if (h01 > Math.max(scorch01, tr.stage === 'burning' ? burn01 : 0) + 0.12) return null;
              const zig = (k % 2 === 0 ? -1 : 1) * 0.09;
              return (
                <mesh key={`charzig-${k}`} position={[tx + zig, baseY + 0.28 + h01 * (cy - baseY - 0.65), tz + 0.3]} rotation={[0, 0, zig * 3.2]}>
                  <boxGeometry args={[0.17, 0.3, 0.05]} />
                  <meshBasicMaterial color="#17110d" transparent opacity={0.78} depthWrite={false} />
                </mesh>
              );
            })}
            {/* Serpihan kulit kayu gosong jatuh pelan, padam di tanah */}
            {(tr.stage === 'burning' || tr.stage === 'charred') && [0, 1, 2].map((k) => {
              const cyc = (sim.phase * 0.24 + k * 0.37 + i * 0.23) % 1;
              const fy = baseY + 0.3 + (1 - cyc) * (cy - baseY - 0.9);
              return (
                <mesh
                  key={`barkflake-${k}`}
                  position={[tx + Math.sin(k * 2.9 + i) * 0.2 + Math.sin(sim.phase * 2 + k * 2.4) * 0.06, fy, tz + 0.34]}
                  rotation={[sim.phase * 1.8 + k, k * 2.1, sim.phase * 1.3]}
                >
                  <boxGeometry args={[0.09, 0.14, 0.025]} />
                  <meshBasicMaterial color={cyc > 0.85 ? '#44403c' : '#292018'} transparent opacity={cyc > 0.9 ? (1 - cyc) / 0.1 : 0.92} depthWrite={false} />
                </mesh>
              );
            })}
            {/* Pulih: warna kulit kembali bertahap pangkal ke atas
                dalam bercak-bercak */}
            {tr.stage === 'healthy' && tr.health01 < 0.99 && tr.health01 > 0.04 && [0, 1, 2, 3, 4, 5].map((k) => {
              const h01 = k / 5;
              if (h01 > tr.health01 + 0.08) return null;
              const patch01 = Math.max(0, Math.min(1, (tr.health01 - h01) * 3.2));
              return (
                <mesh
                  key={`recoverpatch-${k}`}
                  position={[tx + Math.sin(k * 2.7 + i * 1.4) * 0.13, baseY + 0.3 + h01 * (cy - baseY - 0.75), tz + 0.31]}
                  scale={[1, 1.5, 0.35]}
                >
                  <sphereGeometry args={[0.11 * (0.5 + patch01 * 0.6), 9, 7]} />
                  <meshBasicMaterial color={k % 2 ? '#65a30d' : '#a16207'} transparent opacity={patch01 * 0.8} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Detail45 per pohon: lidah api berbentuk tangan kecil meraih
          ke atas; api pangkal menjilat rumput sebentar; tunas tanah di
          pangkal pohon pulih bergoyang; daun tajuk berkilau hijau saat
          pulih penuh. Semua visual saja. */}
      {sim.trees.map((tr, i) => {
        const [tx, tz] = TREE_POS[i] ?? [0, 0];
        const baseY = TREE_Y[i] ?? 0;
        const cy = baseY + 2.19 * (TREE_SCALE[i] ?? 1.45);
        const handCyc = (sim.phase * 0.14 + i * 0.31) % 1;
        const hand01 = tr.stage === 'burning' && handCyc < 0.3 ? Math.sin(Math.PI * (handCyc / 0.3)) : 0;
        const baseCyc = (sim.phase * 0.19 + i * 0.47) % 1;
        const base01 = tr.stage === 'burning' && baseCyc < 0.34 ? Math.sin(Math.PI * (baseCyc / 0.34)) : 0;
        const baseSide = i % 2 === 0 ? 1 : -1;
        const recovering = tr.stage === 'healthy' && tr.health01 < 1 && tr.sprout01 > 0.04;
        return (
          <group key={`detail45-tree-${i}`}>
            {hand01 > 0.03 && (
              <group position={[tx + Math.sin(i * 2.4) * 0.2, cy - 0.28 + hand01 * 0.34, tz + 0.24]} scale={hand01}>
                <mesh scale={[1, 1.5, 0.65]}>
                  <coneGeometry args={[0.11, 0.42, 8]} />
                  <meshBasicMaterial color="#f97316" transparent opacity={0.88 * hand01} depthWrite={false} />
                </mesh>
                {[-0.11, -0.04, 0.04, 0.11].map((fx, k) => (
                  <mesh key={`flame-finger-${k}`} position={[fx, 0.3 + (k % 2) * 0.05, 0.01]} rotation={[0, 0, fx * 2.6]} scale={[1, 1.6, 0.6]}>
                    <coneGeometry args={[0.032, 0.2, 6]} />
                    <meshBasicMaterial color={k % 2 ? '#fde047' : '#fb923c'} transparent opacity={0.95 * hand01} depthWrite={false} />
                  </mesh>
                ))}
                <mesh position={[baseSide * 0.14, 0.08, 0.01]} rotation={[0, 0, baseSide * -1.0]} scale={[1, 1.4, 0.6]}>
                  <coneGeometry args={[0.03, 0.16, 6]} />
                  <meshBasicMaterial color="#f97316" transparent opacity={0.9 * hand01} depthWrite={false} />
                </mesh>
              </group>
            )}
            {base01 > 0.03 && (
              <group>
                <mesh
                  position={[tx + baseSide * (0.3 + base01 * 0.42), baseY + 0.16 - base01 * 0.05, tz + 0.42]}
                  rotation={[0, 0, baseSide * -(1.25 - base01 * 0.3)]}
                  scale={[1, 0.55 + base01 * 0.85, 0.55]}
                >
                  <coneGeometry args={[0.1, 0.62, 8]} />
                  <meshBasicMaterial color="#dc2626" transparent opacity={0.7 * base01} depthWrite={false} />
                </mesh>
                <mesh
                  position={[tx + baseSide * (0.28 + base01 * 0.36), baseY + 0.14, tz + 0.46]}
                  rotation={[0, 0, baseSide * -(1.2 - base01 * 0.3)]}
                  scale={[1, 0.45 + base01 * 0.7, 0.55]}
                >
                  <coneGeometry args={[0.06, 0.46, 7]} />
                  <meshBasicMaterial color="#fbbf24" transparent opacity={0.9 * base01} depthWrite={false} />
                </mesh>
                {[0, 1, 2, 3].map((k) => (
                  <mesh key={`base-grass-${k}`} position={[tx + baseSide * (0.62 + k * 0.13), baseY + 0.07, tz + 0.5 + (k % 2) * 0.1]} rotation={[0.25, k, baseSide * (0.3 + base01 * 0.45)]} scale={[1, 1 + base01 * 0.4, 0.45]}>
                    <coneGeometry args={[0.035, 0.17, 5]} />
                    <meshBasicMaterial color={base01 > 0.55 ? '#a16207' : '#65a30d'} transparent opacity={0.95} depthWrite={false} />
                  </mesh>
                ))}
              </group>
            )}
            {recovering && [-0.62, -0.34, 0.36, 0.64].map((ox, k) => {
              const sway = Math.sin(sim.phase * 1.9 + k * 1.6 + i) * 0.16;
              const grow = Math.min(1, tr.sprout01 * (0.75 + k * 0.12));
              return (
                <group key={`ground-sprout-${k}`} position={[tx + ox, baseY + 0.04, tz + 0.52 + (k % 2) * 0.16]} rotation={[0, k * 1.4, sway]} scale={grow}>
                  <mesh position={[0, 0.09, 0]}>
                    <cylinderGeometry args={[0.014, 0.02, 0.18, 6]} />
                    <meshBasicMaterial color="#65a30d" transparent opacity={0.95} depthWrite={false} />
                  </mesh>
                  <mesh position={[-0.055, 0.19, 0]} rotation={[0.2, 0, 0.85]} scale={[1, 1.45, 0.45]}>
                    <coneGeometry args={[0.045, 0.14, 6]} />
                    <meshBasicMaterial color="#4ade80" transparent opacity={0.97} depthWrite={false} />
                  </mesh>
                  <mesh position={[0.055, 0.21, 0]} rotation={[0.2, 0, -0.85]} scale={[1, 1.45, 0.45]}>
                    <coneGeometry args={[0.045, 0.14, 6]} />
                    <meshBasicMaterial color="#86efac" transparent opacity={0.97} depthWrite={false} />
                  </mesh>
                </group>
              );
            })}
            {tr.pulihT > 0 && (
              <group>
                <mesh position={[tx, cy - 0.05, tz + 0.18]} scale={[1.25, 0.85, 0.6]}>
                  <sphereGeometry args={[0.52, 14, 10]} />
                  <meshBasicMaterial color="#4ade80" transparent opacity={Math.min(1, tr.pulihT) * (0.16 + Math.max(0, Math.sin(sim.phase * 5 + i)) * 0.14)} depthWrite={false} />
                </mesh>
                {[-0.42, -0.16, 0.14, 0.42].map((ox, k) => (
                  <mesh key={`canopy-shine-${k}`} position={[tx + ox, cy - 0.08 + (k % 2) * 0.17, tz + 0.34]} rotation={[0, 0, sim.phase * 2.4 + k * 1.3]} scale={[1.8, 0.32, 0.32]}>
                    <octahedronGeometry args={[0.07, 0]} />
                    <meshBasicMaterial color="#bbf7d0" transparent opacity={Math.min(1, tr.pulihT) * (0.45 + Math.max(0, Math.sin(sim.phase * 6 + k * 1.9)) * 0.55)} depthWrite={false} />
                  </mesh>
                ))}
              </group>
            )}
          </group>
        );
      })}
      {/* Cincin tanah lembut di tiap rumpun agar ketujuhnya terhitung
          jelas dalam satu bingkai HP */}
      {TREE_POS.map(([tx, tz], i) => (
        <mesh key={`ring-${i}`} position={[tx, (TREE_Y[i] ?? 0) + 0.05, tz]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.8, 0.98, 28]} />
          <meshBasicMaterial
            color={sim.trees[i]?.stage === 'charred' ? '#44403c' : '#a3e635'}
            transparent
            opacity={0.65}
            side={2}
            depthWrite={false}
          />
        </mesh>
      ))}
      {/* Tanah basah di sekitar pohon yang baru disiram: gelap lalu kering */}
      {TREE_POS.map(([tx, tz], i) => {
        const wet = sim.trees[i]?.wet01 ?? 0;
        if (wet <= 0.02) return null;
        return (
          <mesh key={`wet-${i}`} position={[tx, (TREE_Y[i] ?? 0) + 0.035, tz]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.25, 0.85, 1]}>
            <circleGeometry args={[0.95, 24]} />
            <meshBasicMaterial color="#292018" transparent opacity={wet * 0.5} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Bekas gosong di tanah: pekat saat hangus/terbakar, memudar
          perlahan saat pohon di dekatnya pulih (health01 naik). */}
      {TREE_POS.map(([tx, tz], i) => {
        const tr = sim.trees[i];
        if (!tr) return null;
        const scorch = tr.stage === 'charred' ? 0.85 : 1 - tr.health01;
        if (scorch <= 0.03) return null;
        return (
          <mesh key={`scorch-${i}`} position={[tx, (TREE_Y[i] ?? 0) + 0.028, tz]} rotation={[-Math.PI / 2, 0, i * 0.7]} scale={[1.35, 0.9, 1]}>
            <circleGeometry args={[0.95, 24]} />
            <meshBasicMaterial color="#1c1410" transparent opacity={scorch * 0.62} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Pohon hangus total: batang gosong tetap berdiri, asap tipis
          mengepul pelan dari pucuknya. Pohon yang pulih: tunas hijau
          kecil muncul dari ujung ranting + kilau hijau singkat. */}
      {sim.trees.map((tr, i) => {
        const [tx, tz] = TREE_POS[i] ?? [0, 0];
        const cy = (TREE_Y[i] ?? 0) + 2.19 * (TREE_SCALE[i] ?? 1.45);
        if (tr.stage === 'charred') {
          return (
            <group key={`charred-smoke-${i}`}>
              {[0, 1, 2, 3].map((k) => {
                const rise = (sim.phase * 0.22 + k / 4 + i * 0.17) % 1;
                return (
                  <mesh key={k} position={[tx + Math.sin(k * 2.1 + sim.phase * 0.8) * 0.1 + wind01 * rise * 0.7, cy + 0.15 + rise * 1.5, tz]} scale={0.12 + rise * 0.3}>
                    <sphereGeometry args={[1, 9, 7]} />
                    <meshStandardMaterial color="#a8a29e" transparent opacity={(1 - rise) * 0.38} roughness={1} depthWrite={false} />
                  </mesh>
                );
              })}
            </group>
          );
        }
        if (tr.stage === 'healthy' && tr.sprout01 > 0.03 && tr.health01 < 1) {
          const grow = Math.min(1, tr.sprout01);
          return (
            <group key={`sprout-tips-${i}`}>
              {[-0.42, -0.15, 0.18, 0.45].map((ox, k) => (
                <group key={k} position={[tx + ox, cy - 0.12 + (k % 2) * 0.16, tz + 0.12]} scale={grow}>
                  <mesh position={[0, 0.07, 0]} rotation={[0.3, k * 1.7, ox * 0.8]} scale={[1, 1.5, 0.45]}>
                    <coneGeometry args={[0.055, 0.16, 6]} />
                    <meshBasicMaterial color="#4ade80" transparent opacity={0.95} depthWrite={false} />
                  </mesh>
                  <mesh position={[0.05, 0.04, 0.02]} rotation={[0.2, k, -0.9]} scale={[1, 1.3, 0.45]}>
                    <coneGeometry args={[0.04, 0.12, 6]} />
                    <meshBasicMaterial color="#86efac" transparent opacity={0.95} depthWrite={false} />
                  </mesh>
                </group>
              ))}
              {/* Kilau hijau singkat menyertai tunas yang baru muncul */}
              {tr.sprout01 < 0.45 && (
                <mesh position={[tx, cy + 0.05, tz]} scale={0.5 + tr.sprout01 * 1.4}>
                  <sphereGeometry args={[0.4, 12, 9]} />
                  <meshBasicMaterial color="#4ade80" transparent opacity={(0.45 - tr.sprout01) * 0.55} depthWrite={false} />
                </mesh>
              )}
            </group>
          );
        }
        return null;
      })}
      {/* Genangan air di tanah titik siraman; beruap saat kena api */}
      {sim.puddles.map((pd) => (
        <group key={`puddle-${pd.id}`}>
          <mesh position={[pd.x, pd.y, pd.z]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[pd.r, 22]} />
            <meshBasicMaterial color="#0369a1" transparent opacity={0.42} depthWrite={false} />
          </mesh>
          <mesh position={[pd.x, pd.y + 0.012, pd.z]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[pd.r * (0.55 + ((sim.phase * 0.7 + pd.id * 0.3) % 1) * 0.4), pd.r * (0.62 + ((sim.phase * 0.7 + pd.id * 0.3) % 1) * 0.4), 22]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.5} side={2} depthWrite={false} />
          </mesh>
          {(() => {
            // Pantulan cahaya api terdekat di permukaan genangan.
            let nearest = 99;
            sim.trees.forEach((tr, i) => {
              if (tr.stage !== 'burning') return;
              const [tx, tz] = TREE_POS[i] ?? [99, 99];
              nearest = Math.min(nearest, Math.hypot(pd.x - tx, pd.z - tz));
            });
            sim.minions.forEach((m) => { nearest = Math.min(nearest, Math.hypot(pd.x - m.x, pd.z - m.z)); });
            const glow = Math.max(0, 1 - nearest / 4.5);
            if (glow <= 0.03) return null;
            return [0, 1, 2].map((k) => (
              <mesh
                key={`refl-${k}`}
                position={[pd.x + Math.sin(sim.phase * 7 + k * 2.1 + pd.id) * pd.r * 0.35, pd.y + 0.018, pd.z + (k - 1) * pd.r * 0.32]}
                rotation={[-Math.PI / 2, 0, 0.25]}
                scale={[1.6, 0.32, 1]}
              >
                <circleGeometry args={[pd.r * 0.3, 14]} />
                <meshBasicMaterial color={k === 1 ? '#fbbf24' : '#f97316'} transparent opacity={glow * (0.34 + Math.sin(sim.phase * 9 + k * 2.4) * 0.16)} depthWrite={false} />
              </mesh>
            ));
          })()}
          {pd.evap > 0.05 &&
            [0, 1, 2, 3].map((k) => {
              const bub = (sim.phase * 2.6 + k * 0.27 + pd.id * 0.4) % 1;
              return (
                <mesh key={`bub-${k}`} position={[pd.x + Math.sin(k * 2.7 + pd.id) * pd.r * 0.55, pd.y + 0.03 + bub * 0.05, pd.z + Math.cos(k * 2.1) * pd.r * 0.5]}>
                  <sphereGeometry args={[0.02 + bub * 0.025, 7, 6]} />
                  <meshBasicMaterial color="#e0f2fe" transparent opacity={(1 - bub) * 0.8 * pd.evap} depthWrite={false} />
                </mesh>
              );
            })}
          {pd.evap > 0.05 &&
            [0, 1, 2].map((k) => {
              const rise = (sim.phase * 1.2 + k * 0.34 + pd.id) % 1;
              return (
                <mesh key={k} position={[pd.x + Math.sin(k * 2.3 + sim.phase * 3) * pd.r * 0.5 + Math.sin(sim.phase * 23 + k * 2.7) * 0.035 * pd.evap, pd.y + 0.18 + rise * 0.75, pd.z + Math.cos(sim.phase * 19 + k) * 0.02 * pd.evap]} scale={0.09 + rise * 0.17}>
                  <sphereGeometry args={[1, 8, 7]} />
                  <meshStandardMaterial color="#f8fafc" transparent opacity={(1 - rise) * 0.55 * pd.evap} roughness={1} depthWrite={false} />
                </mesh>
              );
            })}
          {/* Genangan mendesis kena percikan api: gelembung uap kecil
              berurutan naik lalu pecah di udara */}
          {pd.evap > 0.08 && [0, 1, 2, 3].map((k) => {
            const cyc = (sim.phase * 1.5 + k * 0.25 + pd.id * 0.31) % 1;
            const pop01 = cyc > 0.82 ? (cyc - 0.82) / 0.18 : 0;
            return (
              <group key={`hiss-bubble-${k}`}>
                {pop01 <= 0 && (
                  <mesh position={[pd.x + Math.sin(k * 2.9 + pd.id) * pd.r * 0.45, pd.y + 0.06 + cyc * 0.55, pd.z + Math.cos(k * 2.3) * pd.r * 0.4]} scale={0.65 + cyc * 0.8}>
                    <sphereGeometry args={[0.055, 10, 8]} />
                    <meshBasicMaterial color="#e0f2fe" transparent opacity={0.55 * pd.evap} depthWrite={false} />
                  </mesh>
                )}
                {pop01 > 0 && (
                  <mesh position={[pd.x + Math.sin(k * 2.9 + pd.id) * pd.r * 0.45, pd.y + 0.62, pd.z + Math.cos(k * 2.3) * pd.r * 0.4]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[0.03 + pop01 * 0.09, 0.055 + pop01 * 0.1, 16]} />
                    <meshBasicMaterial color="#f8fafc" transparent opacity={(1 - pop01) * 0.7 * pd.evap} side={2} depthWrite={false} />
                  </mesh>
                )}
              </group>
            );
          })}
          {/* Uap tanah basah naik membentuk lingkaran kecil yang
              mengembang perlahan lalu hilang */}
          {[0, 1].map((k) => {
            const cyc = (sim.phase * 0.45 + k * 0.5 + pd.id * 0.23) % 1;
            return (
              <mesh key={`steamring-${k}`} position={[pd.x + wind01 * cyc * 0.35, pd.y + 0.14 + cyc * 0.85, pd.z]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.1 + cyc * pd.r * 0.85, 0.16 + cyc * pd.r * 0.9, 24]} />
                <meshBasicMaterial color="#f8fafc" transparent opacity={(1 - cyc) * 0.4} side={2} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      ))}
      {/* Ranting terbakar patah, jatuh pelan, padam berasap kecil;
          bekas hitam daun gosong memudar perlahan di tanah */}
      {sim.branches.map((b) => {
        const fall01 = Math.min(1, b.t / 1.5);
        const y = b.y0 + (b.gy + 0.05 - b.y0) * fall01 * fall01;
        const landed = b.t >= 1.5;
        const fade = b.t < 2.2 ? 1 : Math.max(0, 1 - (b.t - 2.2) / 1.2);
        return (
          <group key={`branch-${b.id}`}>
            <group position={[b.x + Math.sin(b.t * 2.1 + b.rot) * 0.08 * (1 - fall01), y, b.z]} rotation={[fall01 * 2.4 + b.rot, b.rot, fall01 * 1.7]} >
              <mesh rotation={[0, 0, Math.PI / 2.3]}>
                <cylinderGeometry args={[0.028, 0.04, 0.72, 7]} />
                <meshStandardMaterial color={landed ? '#292524' : '#78350f'} roughness={1} transparent opacity={fade} />
              </mesh>
              {[0, 1].map((k) => (
                <mesh key={k} position={[(k ? 0.2 : -0.18), 0.08, 0.03 * k]} rotation={[0.4, k * 2.2, k ? -0.8 : 0.8]} scale={[1, 0.35, 1.4]}>
                  <coneGeometry args={[0.07, 0.2, 5]} />
                  <meshBasicMaterial color={landed ? '#1c1917' : '#365314'} transparent opacity={fade} depthWrite={false} />
                </mesh>
              ))}
              {!landed && (
                <mesh position={[0.3, 0.1, 0]} scale={[1, 1.4 + Math.sin(sim.phase * 14 + b.id) * 0.3, 1]}>
                  <coneGeometry args={[0.055, 0.2, 7]} />
                  <meshBasicMaterial color="#f97316" transparent opacity={0.9} depthWrite={false} />
                </mesh>
              )}
            </group>
            {landed && [0, 1, 2].map((k) => {
              const rise = Math.min(1, (b.t - 1.5) / 1.3 + k * 0.12);
              return (
                <mesh key={`bsmoke-${k}`} position={[b.x + Math.sin(k * 2.4) * 0.12 + wind01 * rise * 0.3, b.gy + 0.12 + rise * 0.55, b.z]} scale={0.09 + rise * 0.16}>
                  <sphereGeometry args={[1, 8, 7]} />
                  <meshStandardMaterial color="#a8a29e" transparent opacity={(1 - rise) * 0.5} roughness={1} depthWrite={false} />
                </mesh>
              );
            })}
            {landed && (
              <mesh position={[b.x, b.gy + 0.012, b.z]} rotation={[-Math.PI / 2, 0, b.rot]} scale={[1.5, 0.8, 1]}>
                <circleGeometry args={[0.3, 16]} />
                <meshBasicMaterial color="#0c0a09" transparent opacity={0.55 * fade} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}
      {/* Api kecil merambat ke rumput kering: menyala sebentar lalu
          padam menjadi abu (visual saja, tanpa pengurasan tambahan) */}
      {sim.grassFires.map((g) => {
        const grow = Math.min(1, g.t / 0.45);
        const die = g.t < 1.5 ? 1 : Math.max(0, 1 - (g.t - 1.5) / 0.7);
        const flame = grow * die;
        return (
          <group key={`grass-${g.id}`} position={[g.x, g.gy, g.z]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
              <circleGeometry args={[0.3, 16]} />
              <meshBasicMaterial color={flame > 0.05 ? '#44403c' : '#a8a29e'} transparent opacity={g.t < 2.1 ? 0.6 : Math.max(0, 0.6 * (1 - (g.t - 2.1) / 0.7))} depthWrite={false} />
            </mesh>
            {flame > 0.03 && [0, 1, 2, 3, 4].map((k) => {
              const a = (k / 5) * Math.PI * 2 + g.id;
              const h = flame * (0.34 + (k % 3) * 0.1) * (0.85 + Math.sin(sim.phase * 13 + k * 2 + g.id) * 0.25);
              return (
                <group key={k} position={[Math.cos(a) * 0.13, 0, Math.sin(a) * 0.1]} rotation={[wind01 * 0.25, 0, Math.sin(sim.phase * 9 + k) * 0.18]}>
                  <mesh position={[0, h * 0.5, 0]} scale={[1, h / 0.4, 1]}>
                    <coneGeometry args={[0.075, 0.4, 7]} />
                    <meshBasicMaterial color="#dc2626" transparent opacity={0.6 * flame} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, h * 0.38, 0.015]} scale={[1, (h * 0.75) / 0.32, 1]}>
                    <coneGeometry args={[0.05, 0.32, 7]} />
                    <meshBasicMaterial color="#f97316" transparent opacity={0.9 * flame} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, h * 0.26, 0.03]} scale={[1, (h * 0.5) / 0.22, 1]}>
                    <coneGeometry args={[0.028, 0.22, 6]} />
                    <meshBasicMaterial color="#fde047" transparent opacity={0.95 * flame} depthWrite={false} />
                  </mesh>
                </group>
              );
            })}
          </group>
        );
      })}
      {/* Percikan jatuh ke daun kering: titik bara menyala sebentar
          lalu padam sendiri (visual saja) */}
      {sim.leafEmbers.map((f) => {
        const fall01 = Math.min(1, f.t / 0.75);
        const landed = f.t >= 0.75;
        const glow01 = landed ? Math.max(0, 1 - (f.t - 0.75) / 1.65) : 0;
        const flick = 0.65 + Math.max(0, Math.sin(sim.phase * 15 + f.id * 2.4)) * 0.35;
        return (
          <group key={`leafember-${f.id}`}>
            <mesh position={[f.x, f.gy + 0.012, f.z]} rotation={[-Math.PI / 2, 0, f.id]} scale={[1.5, 0.75, 1]}>
              <circleGeometry args={[0.17, 12]} />
              <meshBasicMaterial color="#92400e" transparent opacity={landed ? 0.75 * Math.max(0, 1 - (f.t - 1.9) / 0.7) : 0.8} depthWrite={false} />
            </mesh>
            {!landed && (
              <mesh position={[f.x - (1 - fall01) * 0.35, f.y0 + (f.gy + 0.05 - f.y0) * fall01 * fall01, f.z - (1 - fall01) * 0.2]} scale={[1, 1.7, 1]}>
                <sphereGeometry args={[0.04, 7, 6]} />
                <meshBasicMaterial color="#fbbf24" transparent opacity={0.95} depthWrite={false} />
              </mesh>
            )}
            {landed && glow01 > 0.02 && (
              <group position={[f.x, f.gy + 0.045, f.z]}>
                <mesh scale={[1.6, 0.45, 1]}>
                  <sphereGeometry args={[0.085, 10, 7]} />
                  <meshBasicMaterial color="#ea580c" transparent opacity={glow01 * flick * 0.9} depthWrite={false} />
                </mesh>
                <mesh position={[0.02, 0.025, 0.02]} scale={[1.4, 0.5, 1]}>
                  <sphereGeometry args={[0.045, 8, 6]} />
                  <meshBasicMaterial color="#fde047" transparent opacity={glow01 * flick} depthWrite={false} />
                </mesh>
                {[0, 1].map((k) => {
                  const rise = Math.min(1, (f.t - 0.75) / 1.4 + k * 0.2);
                  return (
                    <mesh key={`leafember-smoke-${k}`} position={[Math.sin(k * 2.3) * 0.06 + wind01 * rise * 0.22, 0.1 + rise * 0.42, 0]} scale={0.05 + rise * 0.1}>
                      <sphereGeometry args={[1, 8, 7]} />
                      <meshStandardMaterial color="#a8a29e" transparent opacity={(1 - rise) * glow01 * 0.45} roughness={1} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            )}
          </group>
        );
      })}
      {/* Lingkaran putih samar bekas genangan menguap di dekat api */}
      {sim.whiteRings.map((f) => {
        const p01 = f.t / 1.7;
        return (
          <mesh key={`whitering-${f.id}`} position={[f.x, f.y + 0.016, f.z]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[f.r * (0.82 + p01 * 0.35), f.r * (0.95 + p01 * 0.38), 24]} />
            <meshBasicMaterial color="#f8fafc" transparent opacity={(1 - p01) * 0.34} side={2} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Asap api besar naik membentuk pusaran kecil berputar pelan */}
      {sim.trees.map((tr, i) => {
        if (tr.stage !== 'burning' || tr.burnT / BURN_SECONDS <= 0.3) return null;
        const [tx, tz] = TREE_POS[i] ?? [0, 0];
        const cy = (TREE_Y[i] ?? 0) + 2.19 * (TREE_SCALE[i] ?? 1.45);
        return (
          <group key={`vortex-${i}`}>
            {[0, 1, 2, 3, 4, 5].map((k) => {
              const rise = (sim.phase * 0.32 + k / 6 + i * 0.21) % 1;
              const a = sim.phase * 1.5 + k * 1.05 + rise * 4.2;
              const r = 0.14 + rise * 0.5;
              return (
                <mesh key={k} position={[tx + Math.cos(a) * r + wind01 * rise * 0.45, cy + 0.25 + rise * 1.7, tz + Math.sin(a) * r * 0.7]} scale={0.16 + rise * 0.34}>
                  <sphereGeometry args={[1, 9, 7]} />
                  <meshStandardMaterial color="#78716c" transparent opacity={(1 - rise) * 0.42} roughness={1} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Kilau hijau singkat di atas pohon yang baru padam total */}
      {sim.padamFx.map((f, fi) => {
        const [tx, tz] = TREE_POS[f.tree] ?? [0, 0];
        const cy = (TREE_Y[f.tree] ?? 0) + 2.19 * (TREE_SCALE[f.tree] ?? 1.45);
        const fade = 1 - f.t / 1.15;
        return (
          <group key={`padamfx-${fi}`} position={[tx, cy, tz]}>
            <mesh scale={0.5 + f.t * 1.5}>
              <sphereGeometry args={[0.42, 14, 10]} />
              <meshBasicMaterial color="#4ade80" transparent opacity={fade * 0.32} depthWrite={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -cy + 0.08, 0]} scale={0.6 + f.t * 1.7}>
              <ringGeometry args={[0.5, 0.62, 26]} />
              <meshBasicMaterial color="#86efac" transparent opacity={fade * 0.75} side={2} depthWrite={false} />
            </mesh>
            {[0, 1, 2, 3, 4].map((k) => {
              const a = (k / 5) * Math.PI * 2 + f.t * 2.4;
              return (
                <mesh key={k} position={[Math.cos(a) * (0.25 + f.t * 0.4), -0.25 + f.t * 0.65, Math.sin(a) * 0.25]}>
                  <octahedronGeometry args={[0.05, 0]} />
                  <meshBasicMaterial color="#bbf7d0" transparent opacity={fade} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Uap pohon baru padam: awan kecil naik melayang, pecah menjadi
          tetesan yang jatuh kembali dan memercik pelan di tanah */}
      {sim.steamCloudFx.map((f, fi) => {
        const [tx, tz] = TREE_POS[f.tree] ?? [0, 0];
        const baseY = TREE_Y[f.tree] ?? 0;
        const cy = baseY + 2.19 * (TREE_SCALE[f.tree] ?? 1.45);
        const rise01 = Math.min(1, f.t / 1.5);
        const cloudY = cy + 0.25 + rise01 * 1.05;
        const cloudX = tx + wind01 * rise01 * 0.55;
        const cloudFade = f.t < 1.7 ? Math.min(1, f.t * 3) : Math.max(0, 1 - (f.t - 1.7) / 0.9);
        const drop01 = Math.max(0, Math.min(1, (f.t - 1.75) / 1.05));
        return (
          <group key={`steamcloud-fx-${fi}`}>
            {cloudFade > 0.02 && [0, 1, 2, 3].map((k) => (
              <mesh
                key={`cloud-${k}`}
                position={[cloudX + (k - 1.5) * 0.3 * (0.55 + rise01 * 0.6), cloudY + Math.sin(k * 2.2) * 0.09, tz + (k % 2) * 0.14 - 0.07]}
                scale={(0.24 + rise01 * 0.3) * (k === 1 || k === 2 ? 1.2 : 0.9)}
              >
                <sphereGeometry args={[1, 10, 8]} />
                <meshStandardMaterial color="#f8fafc" transparent opacity={cloudFade * 0.5} roughness={1} depthWrite={false} />
              </mesh>
            ))}
            {/* Uap sesekali membentuk siluet daun kecil sesaat sebelum
                pecah menjadi tetesan yang jatuh memercik pelan */}
            {f.t > 0.85 && f.t < 2.15 && (() => {
              const leaf01 = Math.sin(Math.PI * Math.min(1, (f.t - 0.85) / 1.3));
              return (
                <group position={[cloudX + Math.sin(sim.phase * 1.6 + fi) * 0.12, cloudY + 0.32, tz + 0.22]} rotation={[0.25, 0, -0.55 + Math.sin(sim.phase * 2 + fi) * 0.16]} scale={leaf01}>
                  <mesh scale={[0.62, 1.5, 0.28]}>
                    <coneGeometry args={[0.17, 0.52, 9]} />
                    <meshStandardMaterial color="#f0fdf4" transparent opacity={leaf01 * 0.62} roughness={1} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, -0.02, 0.045]}>
                    <cylinderGeometry args={[0.012, 0.012, 0.46, 6]} />
                    <meshBasicMaterial color="#bbf7d0" transparent opacity={leaf01 * 0.75} depthWrite={false} />
                  </mesh>
                </group>
              );
            })()}
            {drop01 > 0 && [0, 1, 2, 3, 4, 5].map((k) => {
              const local = Math.max(0, Math.min(1, drop01 * 1.25 - k * 0.05));
              const dx = (k - 2.5) * 0.24;
              const dy = cloudY - local * local * (cloudY - baseY - 0.08);
              return (
                <group key={`cloud-drop-${k}`}>
                  {local < 0.96 && (
                    <mesh position={[cloudX + dx, dy, tz + 0.18]} scale={[1, 1.55, 1]}>
                      <sphereGeometry args={[0.042, 8, 7]} />
                      <meshBasicMaterial color="#7dd3fc" transparent opacity={0.92} depthWrite={false} />
                    </mesh>
                  )}
                  {local > 0.82 && (
                    <mesh position={[cloudX + dx, baseY + 0.07, tz + 0.18]} rotation={[-Math.PI / 2, 0, 0]}>
                      <ringGeometry args={[0.04 + (local - 0.82) * 0.85, 0.085 + (local - 0.82) * 0.9, 18]} />
                      <meshBasicMaterial color="#bae6fd" transparent opacity={(1 - (local - 0.82) / 0.18) * 0.85} side={2} depthWrite={false} />
                    </mesh>
                  )}
                </group>
              );
            })}
          </group>
        );
      })}
      <group
        position={[BOSS_POS[0], BOSS_POS[1] + (bossStomp01 > 0 ? Math.sin(Math.min(1, bossStomp01 * 1.6) * Math.PI) * 0.22 : 0), BOSS_POS[2]]}
        rotation={[0, bossLook01 * Math.max(-0.32, Math.min(0.32, sim.bossLookX * 0.09)), 0]}
        scale={bossAngerScale}
      >
      <FireMonster
        position={[0, 0, 0]}
        phase={sim.phase}
        scale={4.5}
        combatState={sim.defeatT >= 0 ? 'idle' : free ? (sim.stunT > 0 ? 'stunned' : sim.minionCallT > 0 ? 'attack' : 'idle') : visual}
        enrageIntensity={free ? (enraged ? 0.85 : 0) : enrageIntensity(sim.boss)}
        isFriendly={sim.status === 'won' && sim.defeatT >= DEFEAT_SECONDS}
        growl01={Math.min(1, sim.bossGrowlT / 0.55)}
        call01={sim.minionCallT > 0 ? Math.sin(Math.PI * Math.max(0, Math.min(1, 1 - sim.minionCallT))) : 0}
        lowHp01={bossLow01}
        defeat01={bossDefeat01}
      />
      </group>
      {/* Mata boss mengikuti titik bidik pemain: pupil bergerak
          mengikuti arah corong gembor (visual saja). */}
      {sim.defeatT < 0 && [-0.495, 0.495].map((ex, ei) => {
        const lookX = Math.max(-1, Math.min(1, sim.aimX / 4.5)) * 0.14;
        const lookY = Math.max(-1, Math.min(1, (-sim.aimZ - 10.5) / 6)) * 0.09;
        return (
          <mesh key={`boss-pupil-${ei}`} position={[ex + lookX, 5.95 + lookY, BOSS_POS[2] + 1.42]}>
            <sphereGeometry args={[0.085, 10, 8]} />
            <meshBasicMaterial color="#1c0a02" transparent opacity={0.9} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Mata bara boss meredup sesaat saat menoleh ke pohon padam,
          lalu menyala lagi; hentakan kaki: cincin bara kecil
          mengembang di tanah sekitarnya lalu memudar (visual saja) */}
      {bossLook01 > 0.03 && [-0.495, 0.495].map((ex, ei) => (
        <mesh key={`boss-eye-dim-${ei}`} position={[ex + bossLook01 * Math.max(-0.2, Math.min(0.2, sim.bossLookX * 0.05)), 5.95, BOSS_POS[2] + 1.46]} scale={1.5}>
          <sphereGeometry args={[0.11, 10, 8]} />
          <meshBasicMaterial color="#1c0a02" transparent opacity={bossLook01 * 0.62} depthWrite={false} />
        </mesh>
      ))}
      {bossStomp01 > 0 && (
        <group>
          <mesh position={[0, 0.08, BOSS_POS[2] + 2.9]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.5 + bossStomp01 * 3.1, 0.72 + bossStomp01 * 3.25, 36]} />
            <meshBasicMaterial color="#f97316" transparent opacity={(1 - bossStomp01) * 0.85} side={2} depthWrite={false} />
          </mesh>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
            const a = (k / 8) * Math.PI * 2 + 0.3;
            const out = 0.6 + bossStomp01 * 2.9;
            return (
              <mesh key={`stomp-ember-${k}`} position={[Math.cos(a) * out, 0.14 + Math.sin(bossStomp01 * Math.PI) * 0.35, BOSS_POS[2] + 2.9 + Math.sin(a) * out * 0.62]}>
                <sphereGeometry args={[0.06 * (1 - bossStomp01 * 0.5), 7, 6]} />
                <meshBasicMaterial color={k % 2 ? '#fbbf24' : '#ea580c'} transparent opacity={(1 - bossStomp01) * 0.95} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      )}
      {/* Boss menggeram: bara kecil beterbangan ke atas dari bahunya */}
      {sim.bossGrowlT > 0 && [-1.65, 1.65].map((sx, si) => (
        <group key={`growl-shoulder-${si}`}>
          {[0, 1, 2, 3, 4].map((k) => {
            const rise = (sim.phase * 1.6 + k / 5 + si * 0.3) % 1;
            return (
              <mesh key={k} position={[sx + Math.sin(k * 2.6 + sim.phase * 3) * 0.22 + wind01 * rise * 0.3, 4.35 + rise * 1.5, BOSS_POS[2] + 0.7]}>
                <sphereGeometry args={[0.06 * (1 - rise * 0.55), 7, 6]} />
                <meshBasicMaterial color={k % 2 ? '#fbbf24' : '#ea580c'} transparent opacity={(1 - rise) * Math.min(1, sim.bossGrowlT / 0.4) * 0.95} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      ))}
      {/* Telegraf awal panggilan: dua tiupan asap tipis dari hidung
          boss sebelum tangannya terangkat memanggil */}
      {sim.bossNosePuffT > 0 && [0, 1].map((puff) => {
        const local = (0.95 - sim.bossNosePuffT) - puff * 0.42;
        if (local < 0 || local > 0.52) return null;
        const p01 = local / 0.52;
        return [-0.17, 0.17].map((nx, ni) => (
          <group key={`nose-puff-${puff}-${ni}`}>
            {[0, 1, 2].map((k) => {
              const out = Math.max(0, p01 - k * 0.14);
              return (
                <mesh
                  key={k}
                  position={[nx + Math.sign(nx) * out * 0.38 + wind01 * out * 0.25, 5.48 - out * 0.22 + k * 0.07, BOSS_POS[2] + 1.5 + out * 0.85]}
                  scale={0.1 + out * 0.34}
                >
                  <sphereGeometry args={[1, 9, 7]} />
                  <meshStandardMaterial color="#d6d3d1" transparent opacity={(1 - p01) * 0.5} roughness={1} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        ));
      })}
      {/* Boss diam: meniup bara kecil dari mulut KE ATAS (bukan ke
          pemain), meletup kecil lalu padam */}
      {sim.bossMouthEmberT > 0 && (() => {
        const p01 = 1 - sim.bossMouthEmberT / 1.5;
        const pop01 = p01 > 0.58 ? Math.min(1, (p01 - 0.58) / 0.24) : 0;
        return (
          <group>
            {p01 <= 0.72 && (
              <mesh position={[Math.sin(p01 * 7) * 0.12 + wind01 * p01 * 0.3, 5.12 + p01 * 1.75, BOSS_POS[2] + 1.52]} scale={[1, 1.45, 1]}>
                <sphereGeometry args={[0.09 * (1 - p01 * 0.35), 9, 7]} />
                <meshBasicMaterial color="#fbbf24" transparent opacity={0.95 * (1 - pop01)} depthWrite={false} />
              </mesh>
            )}
            {pop01 > 0 && [0, 1, 2, 3, 4, 5].map((k) => {
              const a = (k / 6) * Math.PI * 2 + 0.4;
              return (
                <mesh key={`mouth-pop-${k}`} position={[Math.cos(a) * pop01 * 0.42 + wind01 * 0.2, 6.28 + Math.sin(a) * pop01 * 0.3, BOSS_POS[2] + 1.52]}>
                  <sphereGeometry args={[0.045 * (1 - pop01 * 0.65), 7, 6]} />
                  <meshBasicMaterial color={k % 2 ? '#fde047' : '#fb923c'} transparent opacity={(1 - pop01) * 0.95} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })()}
      {/* Boss diam: mengibaskan satu tangan pelan, bara kecil
          beterbangan dari telapaknya (visual saja) */}
      {sim.bossHandWaveT > 0 && (() => {
        const p01 = 1 - sim.bossHandWaveT / 1.9;
        const lift = Math.sin(Math.PI * Math.min(1, p01 * 1.15));
        const side = sim.bossHandWaveSide;
        const hx = side * (2.58 + lift * 0.34 + Math.sin(p01 * Math.PI * 4) * 0.16 * lift);
        const hy = 2.42 + lift * 1.05;
        return (
          <group>
            <mesh position={[hx, hy, BOSS_POS[2] + 0.75]} scale={[1, 1.18, 0.8]}>
              <sphereGeometry args={[0.34, 12, 10]} />
              <meshBasicMaterial color="#fb923c" transparent opacity={0.32 * lift} depthWrite={false} />
            </mesh>
            {[0, 1, 2, 3, 4, 5, 6].map((k) => {
              const cyc = (p01 * 1.6 + k / 7) % 1;
              return (
                <mesh
                  key={`wave-ember-${k}`}
                  position={[hx + side * cyc * 0.55 + Math.sin(k * 2.5) * 0.14, hy + 0.18 + Math.sin(cyc * Math.PI) * 0.42 - cyc * 0.3, BOSS_POS[2] + 0.85]}
                >
                  <sphereGeometry args={[0.05 * (1 - cyc * 0.55), 7, 6]} />
                  <meshBasicMaterial color={k % 2 ? '#fbbf24' : '#ea580c'} transparent opacity={(1 - cyc) * lift * 0.95} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })()}
      {/* Boss menepuk tanah sekali saat memanggil: cincin debu +
          bara beterbangan dari tangannya (bukan tembakan ke pemain) */}
      {sim.bossSlapT > 0 && (() => {
        const p = 1 - sim.bossSlapT / 0.62;
        const sx = 2.35;
        const sz = BOSS_POS[2] + 2.6;
        return (
          <group>
            <mesh position={[sx, 0.07, sz]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.35 + p * 1.5, 0.55 + p * 1.6, 30]} />
              <meshBasicMaterial color="#d6a35c" transparent opacity={(1 - p) * 0.8} side={2} depthWrite={false} />
            </mesh>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => {
              const a = (k / 10) * Math.PI * 2 + 0.4;
              const out = p * (0.9 + (k % 3) * 0.35);
              return (
                <mesh key={`slap-ember-${k}`} position={[sx + Math.cos(a) * out, 0.15 + Math.sin(Math.min(1, p * 1.15) * Math.PI) * (0.7 + (k % 4) * 0.22), sz + Math.sin(a) * out * 0.7]}>
                  <sphereGeometry args={[0.055 * (1 - p * 0.5), 7, 6]} />
                  <meshBasicMaterial color={k % 2 ? '#fbbf24' : '#ea580c'} transparent opacity={(1 - p) * 0.95} depthWrite={false} />
                </mesh>
              );
            })}
            {[0, 1, 2].map((k) => (
              <mesh key={`slap-dust-${k}`} position={[sx + (k - 1) * 0.55 * p, 0.2 + p * 0.5, sz]} scale={0.22 + p * 0.5}>
                <sphereGeometry args={[1, 9, 7]} />
                <meshStandardMaterial color="#a8a29e" transparent opacity={(1 - p) * 0.4} roughness={1} depthWrite={false} />
              </mesh>
            ))}
          </group>
        );
      })()}
      {/* Animasi boss kalah: kepulan asap tipis, hujan abu kecil, dan
          lingkaran tanah gosong yang memudar perlahan sebelum hasil. */}
      {sim.defeatT >= 0 && (
        <group>
          <mesh
            position={[BOSS_POS[0], 0.06, BOSS_POS[2] + 0.8]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={0.6 + bossDefeat01 * 1.5}
          >
            <circleGeometry args={[1.7, 30]} />
            <meshBasicMaterial
              color="#1c0a02"
              transparent
              opacity={0.55 * Math.min(1, sim.defeatT / 0.9) * (sim.defeatT < 2.5 ? 1 : Math.max(0.12, 1 - (sim.defeatT - 2.5) / 0.9))}
              depthWrite={false}
            />
          </mesh>
          {[0, 1, 2, 3, 4, 5, 6].map((k) => {
            const rise = (sim.defeatT * 0.42 + k * 0.17) % 1;
            const smokeWindow = Math.min(1, sim.defeatT / 0.7) * (sim.defeatT < 2.4 ? 1 : Math.max(0, 1 - (sim.defeatT - 2.4) / 1.0));
            return (
              <mesh
                key={`defeat-smoke-${k}`}
                position={[
                  BOSS_POS[0] + Math.sin(k * 2.3 + sim.phase * 1.4) * (0.35 + rise * 0.8),
                  0.5 + rise * 2.6,
                  BOSS_POS[2] + 0.7 + Math.cos(k * 1.9) * 0.3,
                ]}
                scale={0.35 + rise * 0.95}
              >
                <sphereGeometry args={[1, 10, 8]} />
                <meshStandardMaterial color="#a8a29e" transparent opacity={(1 - rise) * 0.4 * smokeWindow} roughness={1} depthWrite={false} />
              </mesh>
            );
          })}
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map((k) => {
            const fall = (sim.defeatT * (0.32 + (k % 3) * 0.07) + k * 0.23) % 1;
            const ashWindow = Math.min(1, Math.max(0, (sim.defeatT - 0.5) / 0.6)) * (sim.defeatT < 2.7 ? 1 : Math.max(0, 1 - (sim.defeatT - 2.7) / 0.7));
            return (
              <mesh
                key={`defeat-ash-${k}`}
                position={[
                  BOSS_POS[0] + Math.sin(k * 3.7) * 2.1 + Math.sin(sim.phase * 1.8 + k) * 0.16,
                  4.4 - fall * 4.3,
                  BOSS_POS[2] + 0.8 + Math.cos(k * 2.9) * 1.1,
                ]}
                rotation={[sim.phase * 1.6 + k, k * 1.3, 0]}
              >
                <boxGeometry args={[0.07, 0.02, 0.05]} />
                <meshBasicMaterial color="#d6d3d1" transparent opacity={(1 - fall * 0.5) * 0.75 * ashWindow} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      )}
      {sim.ringActive && (
        <group>
          <EmberOrbitRing position={[0, 0.7, -10.5]} emberCount={sim.emberCount} orbitAngle={sim.orbit} phase={sim.phase} radius={3.2} />
          {[0, 1, 2].map((i) =>
            i < sim.emberCount ? (
              <mesh
                key={i}
                position={[Math.cos(sim.orbit + (i * Math.PI * 2) / 3) * 3.2, 1.5, -10.5 + Math.sin(sim.orbit + (i * Math.PI * 2) / 3) * 3.2]}
              >
                <sphereGeometry args={[0.3, 12, 10]} />
                <meshBasicMaterial color="#fb923c" transparent opacity={0.85} />
              </mesh>
            ) : null,
          )}
        </group>
      )}
      {sim.balls.map((b) => {
        const [tx, tz] = TREE_POS[b.tree] ?? [0, 0];
        const shadowR = 0.35 + Math.min(1, b.t) * 0.75;
        return (
          <group key={b.id}>
            {/* Bayangan titik jatuh terlihat sejak bola berangkat */}
            <mesh position={[tx, 0.06, tz]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[shadowR, 24]} />
              <meshBasicMaterial color="#450a0a" transparent opacity={0.45 + Math.min(1, b.t) * 0.35} depthWrite={false} />
            </mesh>
            <mesh position={[tx, 0.07, tz]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[shadowR * 0.82, shadowR, 24]} />
              <meshBasicMaterial color="#f97316" transparent opacity={0.9} side={2} depthWrite={false} />
            </mesh>
            <group position={ballPos(b)} scale={1.7}>
              <FireballMeteor position={[0, 0, 0]} overheatMode={b.overheat} phase={sim.phase} />
            </group>
          </group>
        );
      })}
      {/* Telegraf panggilan: boss menyala, lingkaran api di kakinya */}
      {sim.minionCallT > 0 && (
        <group>
          <mesh position={[sim.minionSpawnX, 0.05, -15.5]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.8 + Math.sin(sim.phase * 12) * 0.15, 1.05 + Math.sin(sim.phase * 12) * 0.15, 28]} />
            <meshBasicMaterial color="#f97316" transparent opacity={0.85} side={2} depthWrite={false} />
          </mesh>
          {/* Bara di tanah menyala makin terang sebelum anak buah muncul */}
          {[0, 1, 2, 3, 4, 5].map((k) => {
            const grow = 1 - sim.minionCallT;
            return (
              <mesh key={`call-ember-${k}`} position={[sim.minionSpawnX + Math.sin(k * 2.4) * 0.34, 0.07 + grow * 0.1, -15.5 + Math.cos(k * 1.9) * 0.26]}>
                <sphereGeometry args={[0.05 + grow * 0.07 + Math.sin(sim.phase * 13 + k) * 0.012, 8, 7]} />
                <meshBasicMaterial color={k % 2 ? '#fbbf24' : '#ea580c'} transparent opacity={0.55 + grow * 0.45} depthWrite={false} />
              </mesh>
            );
          })}
          {[0, 1, 2].map((k) => {
            const rise = (sim.phase * 0.9 + k * 0.33) % 1;
            return (
              <mesh key={`call-smoke-${k}`} position={[sim.minionSpawnX + Math.sin(k * 2.2 + sim.phase * 2) * 0.18 + wind01 * rise * 0.3, 0.25 + rise * 0.8, -15.5]} scale={0.12 + rise * 0.22}>
                <sphereGeometry args={[1, 8, 7]} />
                <meshStandardMaterial color="#a8a29e" transparent opacity={(1 - rise) * 0.4} roughness={1} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      )}
      {/* Kepulan asap tipis saat anak buah muncul dari bara */}
      {sim.spawnFx.map((f, fi) => (
        <group key={`spawnfx-${fi}`}>
          {[0, 1, 2, 3, 4].map((k) => {
            const rise = Math.min(1, f.t / 1.15 + k * 0.06);
            return (
              <mesh
                key={k}
                position={[f.x + Math.sin(k * 2.5) * (0.15 + rise * 0.3) + wind01 * rise * 0.35, 0.2 + rise * 1.05, f.z + Math.cos(k * 2) * 0.15]}
                scale={0.14 + rise * 0.3}
              >
                <sphereGeometry args={[1, 9, 7]} />
                <meshStandardMaterial color="#a8a29e" transparent opacity={(1 - rise) * 0.5} roughness={1} depthWrite={false} />
              </mesh>
            );
          })}
          <mesh position={[f.x, 0.045, f.z]} rotation={[-Math.PI / 2, 0, 0]} scale={0.7 + f.t * 0.9}>
            <ringGeometry args={[0.42, 0.55, 24]} />
            <meshBasicMaterial color="#fb923c" transparent opacity={Math.max(0, 0.8 - f.t * 0.7)} side={2} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {/* Anak buah = aset MiniFire ASLI pemain (monsters.zip), terbentuk
          dari nyala panggilan boss lalu BERJALAN menuju Raka dengan
          goyangan langkah; kena siraman berdesis beruap + menyusut. */}
      {sim.minions.map((m) => {
        const dying = m.dyingT > 0;
        // Menciut bertahap saat padam: mengecil halus sampai habis.
        const dying01 = dying ? Math.min(1, m.dyingT / 0.75) : 0;
        const shrink = (1 - Math.min(1, m.douseT / 0.7) * 0.45) * (1 - dying01 * dying01 * 0.96);
        // Melewati dekat pohon terbakar: tubuh menyala lebih terang
        // sesaat seperti menyerap panas, lalu kembali normal.
        let heat01 = 0;
        if (!dying) {
          sim.trees.forEach((tr, ti) => {
            if (tr.stage !== 'burning') return;
            const [tx, tz] = TREE_POS[ti] ?? [99, 99];
            heat01 = Math.max(heat01, Math.max(0, 1 - Math.hypot(m.x - tx, m.z - tz) / 2.3));
          });
        }
        const charcoal01 = dying ? Math.max(0, Math.min(1, (m.dyingT - 0.55) / 0.95)) : 0;
        // Makin dekat ke pemain, mata makin menyala terang.
        const proximity01 = Math.max(0, Math.min(1, (m.z + 15.5) / 18.8));
        // Tubuh bergoyang seperti api menari saat berjalan mendekat.
        const dance = dying ? 0 : 0.55 + proximity01 * 0.45;
        const hop01 = m.hopT > 0 ? Math.sin(Math.PI * (1 - m.hopT / 0.55)) : 0;
        const bob = Math.abs(Math.sin(sim.phase * 7 + m.id * 2)) * 0.09 + Math.sin(sim.phase * 9 + m.id * 2) * 0.035 * dance + hop01 * 0.38;
        const squashY = 1 + Math.sin(sim.phase * 9 + m.id * 2) * 0.09 * dance;
        const nearPulse = proximity01 > 0.55 && !dying ? 1 + Math.sin(sim.phase * 10 + m.id * 2) * 0.06 * proximity01 : 1;
        const bodyScale = 1.55 * shrink * (0.35 + 0.65 * Math.min(1, m.age / 0.45)) * nearPulse;
        return (
          <group key={m.id}>
            {!dying && (
              <mesh position={[m.x, 0.04, m.z]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.55, 0.72, 24]} />
                <meshBasicMaterial color="#ef4444" transparent opacity={0.55 + Math.sin(sim.phase * 9 + m.id) * 0.3} side={2} depthWrite={false} />
              </mesh>
            )}
            <group
              position={[m.x + (m.bumpT > 0 ? m.bumpX * Math.sin(Math.PI * (1 - m.bumpT / 0.45)) * 0.24 : 0), bob + (1 - Math.min(1, m.age / 0.45)) * -0.35 - dying01 * 0.22, m.z]}
              rotation={[
                Math.sin(sim.phase * 8.2 + m.id * 2) * 0.1 * dance,
                Math.sin(sim.phase * 7 + m.id * 2) * 0.14,
                Math.sin(sim.phase * 9 + m.id * 2) * 0.17 * dance,
              ]}
              scale={[bodyScale, bodyScale * squashY, bodyScale]}
            >
              <MiniFire animPhase={sim.phase * 1.7 + m.id} />
              {/* Pijar mata menguat saat mendekati pemain */}
              {!dying &&
                [-0.065, 0.065].map((ex, ei) => (
                  <group key={`eye-${ei}`}>
                    <mesh position={[ex, 0.65, 0.225]} scale={0.8 + proximity01 * 1.15}>
                      <sphereGeometry args={[0.045, 10, 8]} />
                      <meshBasicMaterial color="#22d3ee" transparent opacity={0.14 + proximity01 * 0.4} depthWrite={false} />
                    </mesh>
                    <mesh position={[ex, 0.65, 0.235]} scale={0.65 + proximity01 * 0.85}>
                      <sphereGeometry args={[0.032, 10, 8]} />
                      <meshBasicMaterial color="#ecfeff" transparent opacity={0.35 + proximity01 * 0.65} depthWrite={false} />
                    </mesh>
                  </group>
                ))}
            </group>
            {heat01 > 0.04 && (
              <group position={[m.x, 0.72 + bob, m.z]}>
                <mesh scale={[1, 1.28, 0.85]}>
                  <sphereGeometry args={[0.52, 14, 11]} />
                  <meshBasicMaterial color="#f97316" transparent opacity={heat01 * (0.2 + Math.max(0, Math.sin(sim.phase * 9 + m.id * 2)) * 0.16)} depthWrite={false} />
                </mesh>
                <mesh position={[0, 0.08, 0.18]} scale={[1, 1.3, 0.6]}>
                  <sphereGeometry args={[0.3, 12, 9]} />
                  <meshBasicMaterial color="#fde047" transparent opacity={heat01 * 0.34} depthWrite={false} />
                </mesh>
                {[0, 1, 2].map((k) => {
                  const rise = (sim.phase * 1.5 + k / 3 + (m.id % 4) * 0.2) % 1;
                  return (
                    <mesh key={`heat-ember-${k}`} position={[Math.sin(k * 2.6 + sim.phase * 3) * 0.3, 0.35 + rise * 0.65, 0.1]}>
                      <sphereGeometry args={[0.04 * (1 - rise * 0.5), 7, 6]} />
                      <meshBasicMaterial color="#fbbf24" transparent opacity={(1 - rise) * heat01 * 0.95} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            )}
            {/* Padam total: berubah jadi batu bara kecil yang
                menggelinding sebentar lalu memudar dengan asap tipis */}
            {charcoal01 > 0 && (() => {
              const rollDir = m.id % 2 === 0 ? 1 : -1;
              const rollX = m.x + rollDir * charcoal01 * 0.85;
              const fade = 1 - Math.max(0, (charcoal01 - 0.62) / 0.38);
              return (
                <group>
                  <group position={[rollX, 0.17, m.z + charcoal01 * 0.22]} rotation={[charcoal01 * 5.2, 0, rollDir * charcoal01 * 4.4]}>
                    <mesh scale={[1, 0.88, 0.92]}>
                      <dodecahedronGeometry args={[0.19, 0]} />
                      <meshStandardMaterial color="#292524" roughness={1} transparent opacity={fade} />
                    </mesh>
                    <mesh position={[0.07, 0.08, 0.1]} scale={[1, 0.6, 0.6]}>
                      <sphereGeometry args={[0.07, 8, 6]} />
                      <meshBasicMaterial color="#ea580c" transparent opacity={fade * (1 - charcoal01) * 0.9} depthWrite={false} />
                    </mesh>
                  </group>
                  {[0, 1, 2].map((k) => {
                    const rise = Math.min(1, charcoal01 * 1.25 + k * 0.14);
                    return (
                      <mesh key={`charcoal-smoke-${k}`} position={[rollX - rollDir * k * 0.14 + wind01 * rise * 0.25, 0.34 + rise * 0.55, m.z + charcoal01 * 0.22]} scale={0.08 + rise * 0.16}>
                        <sphereGeometry args={[1, 8, 7]} />
                        <meshStandardMaterial color="#a8a29e" transparent opacity={(1 - rise) * fade * 0.5} roughness={1} depthWrite={false} />
                      </mesh>
                    );
                  })}
                </group>
              );
            })()}
            {/* Jejak bara kaki kiri-kanan bergantian di tanah: menyala
                sebentar lalu padam sendiri di belakang langkahnya */}
            {!dying && [0, 1, 2, 3, 4, 5].map((k) => {
              const cyc = (sim.phase * 0.85 + k / 6 + (m.id % 5) * 0.13) % 1;
              const foot = k % 2 === 0 ? -0.19 : 0.19;
              return (
                <group key={`trail-${k}`}>
                  <mesh position={[m.x + foot, 0.05, m.z - 0.35 - cyc * 1.9]} rotation={[-Math.PI / 2, 0, foot]}>
                    <circleGeometry args={[0.085 + cyc * 0.05, 10]} />
                    <meshBasicMaterial
                      color={cyc < 0.35 ? '#fb923c' : cyc < 0.65 ? '#b45309' : '#44403c'}
                      transparent
                      opacity={0.85 * (1 - cyc)}
                      depthWrite={false}
                    />
                  </mesh>
                  {cyc < 0.3 && (
                    <mesh position={[m.x + foot, 0.09, m.z - 0.35 - cyc * 1.9]}>
                      <sphereGeometry args={[0.035 * (1 - cyc / 0.3), 6, 5]} />
                      <meshBasicMaterial color="#fde68a" transparent opacity={0.9 * (1 - cyc / 0.3)} depthWrite={false} />
                    </mesh>
                  )}
                </group>
              );
            })}
            {/* Disiram: mundur meninggalkan jejak asap tipis di depannya */}
            {m.douseT > 0.03 &&
              [0, 1, 2, 3].map((k) => {
                const cyc = (sim.phase * 0.9 + k * 0.25 + m.id * 0.2) % 1;
                return (
                  <mesh
                    key={`smoketrail-${k}`}
                    position={[m.x + Math.sin(k * 2.4 + sim.phase * 2) * 0.16, 0.35 + cyc * 0.55, m.z + 0.35 + cyc * 1.25]}
                    scale={0.11 + cyc * 0.2}
                  >
                    <sphereGeometry args={[1, 8, 7]} />
                    <meshStandardMaterial color="#a8a29e" transparent opacity={(1 - cyc) * 0.42} roughness={1} depthWrite={false} />
                  </mesh>
                );
              })}
            {(m.douseT > 0.03 || dying) &&
              [0, 1, 2, 3, 4].map((k) => {
                const rise = (sim.phase * 1.35 + k * 0.2 + m.id) % 1;
                return (
                  <mesh key={k} position={[m.x + Math.sin(k * 2.2 + sim.phase * 4) * 0.22, 0.9 + rise * 0.85, m.z]} scale={0.13 + rise * 0.2}>
                    <sphereGeometry args={[1, 9, 7]} />
                    <meshStandardMaterial color="#f8fafc" transparent opacity={(1 - rise) * 0.6} roughness={1} depthWrite={false} />
                  </mesh>
                );
              })}
            {/* Mendekati pemain: percikan kecil ke SAMPING (bukan ke pemain) */}
            {!dying && proximity01 > 0.55 && [0, 1, 2, 3, 4, 5].map((k) => {
              const cyc = (sim.phase * 1.5 + k / 6 + m.id * 0.17) % 1;
              const side = k % 2 === 0 ? -1 : 1;
              return (
                <mesh key={`side-spark-${k}`} position={[m.x + side * (0.42 + cyc * 0.55), 0.75 + Math.sin(cyc * Math.PI) * 0.3 - cyc * 0.35, m.z + Math.sin(k * 2.3) * 0.12]}>
                  <sphereGeometry args={[0.035 * (1 - cyc * 0.6), 6, 5]} />
                  <meshBasicMaterial color={k % 3 === 0 ? '#fde68a' : '#fb923c'} transparent opacity={(1 - cyc) * 0.9} depthWrite={false} />
                </mesh>
              );
            })}
            {/* Disiram: gelembung uap kecil naik lalu pecah di udara
                sambil tubuhnya mengecil */}
            {(m.douseT > 0.03 || dying) && [0, 1, 2, 3, 4, 5].map((k) => {
              const cyc = (sim.phase * 1.15 + k / 6 + m.id * 0.19) % 1;
              const pop = cyc > 0.85 ? (1 - cyc) / 0.15 : 1;
              return (
                <mesh key={`steam-bubble-${k}`} position={[m.x + Math.sin(k * 2.8 + sim.phase * 2) * 0.3, 0.75 + cyc * 1.25, m.z + Math.cos(k * 2.2) * 0.14]} scale={0.7 + cyc * 0.9}>
                  <sphereGeometry args={[0.07, 10, 8]} />
                  <meshBasicMaterial color="#e0f2fe" transparent opacity={0.5 * pop} depthWrite={false} />
                </mesh>
              );
            })}
            {m.douseT > 0.03 && !dying && (
              <mesh position={[m.x, 1.55, m.z]}>
                <ringGeometry args={[0.3, 0.42, 24, 1, 0, Math.min(1, m.douseT / 0.7) * Math.PI * 2]} />
                <meshBasicMaterial color="#38bdf8" transparent opacity={0.95} side={2} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}
      {/* Anak buah melewati genangan/tanah basah: uap kecil mengepul
          dari kakinya tiap langkah (visual saja) */}
      {sim.minions.filter((m) => m.dyingT <= 0).map((m) => {
        const onWet =
          sim.puddles.some((pd) => Math.hypot(pd.x - m.x, pd.z - m.z) < pd.r + 0.45) ||
          sim.trees.some((tr, ti) => tr.wet01 > 0.2 && Math.hypot((TREE_POS[ti]?.[0] ?? 99) - m.x, (TREE_POS[ti]?.[1] ?? 99) - m.z) < 1.25);
        if (!onWet) return null;
        return [0, 1].map((foot) => {
          const cyc = (sim.phase * 1.7 + foot * 0.5 + (m.id % 4) * 0.21) % 1;
          return (
            <mesh
              key={`minion-wetsteam-${m.id}-${foot}`}
              position={[m.x + (foot === 0 ? -0.19 : 0.19), 0.12 + cyc * 0.42, m.z - 0.08]}
              scale={0.09 + cyc * 0.17}
            >
              <sphereGeometry args={[1, 8, 7]} />
              <meshStandardMaterial color="#f8fafc" transparent opacity={(1 - cyc) * 0.62} roughness={1} depthWrite={false} />
            </mesh>
          );
        });
      })}
      {/* Jejak kaki basah anak buah yang padam total, menguap perlahan */}
      {sim.wetFootprints.filter((f) => f.t >= 0).map((f) => {
        const fade = Math.max(0, 1 - f.t / 4.2);
        const gy = f.z < -11.5 ? 0.5 : 0.055;
        return (
          <group key={`wetfoot-${f.id}`}>
            <mesh position={[f.x, gy, f.z]} rotation={[-Math.PI / 2, 0, f.side * 0.25]} scale={[0.75, 1.5, 1]}>
              <circleGeometry args={[0.11, 12]} />
              <meshBasicMaterial color="#164e63" transparent opacity={fade * 0.62} depthWrite={false} />
            </mesh>
            {f.t < 1.6 && (
              <mesh position={[f.x, gy + 0.1 + f.t * 0.22, f.z]} scale={0.07 + f.t * 0.09}>
                <sphereGeometry args={[1, 8, 7]} />
                <meshStandardMaterial color="#f8fafc" transparent opacity={fade * 0.42} roughness={1} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}
      {/* Cincin peringatan di pohon terbakar agar mudah ditemukan & disiram */}
      {sim.trees.map((tr, i) => {
        if (tr.stage !== 'burning') return null;
        const [tx, tz] = TREE_POS[i] ?? [0, 0];
        return (
          <mesh key={i} position={[tx, (TREE_Y[i] ?? 0) + 0.06, tz]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.95, 1.16, 28]} />
            <meshBasicMaterial
              color="#ef4444"
              transparent
              opacity={0.55 + Math.sin(sim.phase * 9) * 0.35}
              side={2}
              depthWrite={false}
            />
          </mesh>
        );
      })}
      {/* Ikon api kecil berdenyut di atas pohon yang terbakar */}
      {sim.trees.map((tr, i) => {
        if (tr.stage !== 'burning') return null;
        const [tx, tz] = TREE_POS[i] ?? [0, 0];
        const iy = (TREE_Y[i] ?? 0) + 2.19 * (TREE_SCALE[i] ?? 1.45) + 0.55 + Math.sin(sim.phase * 6 + i) * 0.07;
        // Makin dekat hangus, kedip ikon makin cepat dan makin tegas.
        const urgency01 = Math.max(0, Math.min(1, (tr.burnT / BURN_SECONDS - 0.5) / 0.5));
        const blinkRate = 7 + urgency01 * 17;
        const blink = urgency01 > 0.05 ? (Math.sin(sim.phase * blinkRate + i * 1.7) > -0.25 ? 1 : 0.22) : 1;
        const iconScale = 1 + urgency01 * 0.35;
        return (
          <group key={`fireicon-${i}`} position={[tx, iy, tz]} scale={iconScale}>
            <mesh scale={[1, 1.35 + Math.sin(sim.phase * 9 + i) * 0.15, 1]}>
              <coneGeometry args={[0.17, 0.42, 8]} />
              <meshBasicMaterial color={urgency01 > 0.6 ? '#ef4444' : '#f97316'} transparent opacity={0.95 * blink} depthWrite={false} />
            </mesh>
            <mesh position={[0, -0.05, 0.03]} scale={[1, 1.3, 1]}>
              <coneGeometry args={[0.09, 0.26, 8]} />
              <meshBasicMaterial color="#fde047" transparent opacity={0.98 * blink} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* Teks peringatan singkat di atas pohon paling kritis; lebar &
          posisi dijepit SafeFloatingText agar muat utuh di bingkai
          aman HP/tablet (menyusut otomatis dekat tepi). */}
      {(() => {
        let warnIdx = -1;
        let worst = -1;
        sim.trees.forEach((tr, i) => {
          if (tr.stage === 'burning' && tr.warnT > 0 && tr.burnT > worst) {
            worst = tr.burnT;
            warnIdx = i;
          }
        });
        if (warnIdx < 0) return null;
        const tr = sim.trees[warnIdx];
        const [tx, tz] = TREE_POS[warnIdx] ?? [0, 0];
        const ty = (TREE_Y[warnIdx] ?? 0) + 2.19 * (TREE_SCALE[warnIdx] ?? 1.45) + 1.12;
        const fade = Math.min(1, (1.8 - (tr?.warnT ?? 0)) * 5, (tr?.warnT ?? 0) * 2.5);
        return (
          <SafeFloatingText
            text="POHON HAMPIR HANGUS!"
            color="#fca5a5"
            position={[tx, ty, tz]}
            baseHeight={0.36}
            opacity={Math.max(0, fade)}
          />
        );
      })()}
      {/* Cincin progres padam di atas rumpun yang sedang disiram:
          busur biru terisi mengikuti douse ~0,9 detik sampai PADAM */}
      {sim.trees.map((tr, i) => {
        if (tr.stage !== 'burning' || tr.douseT <= 0.01) return null;
        const [tx, tz] = TREE_POS[i] ?? [0, 0];
        const need = sim.core.speedT > 0 ? 0.55 : REF.fire.douseSeconds;
        const prog = Math.max(0.02, Math.min(1, tr.douseT / need));
        const cy = (TREE_Y[i] ?? 0) + 2.19 * (TREE_SCALE[i] ?? 1.45) + 0.62;
        const r = i >= 4 ? 0.52 : 0.46;
        return (
          <group key={`douse-${i}`} position={[tx, cy, tz]}>
            <mesh renderOrder={20}>
              <ringGeometry args={[r * 0.78, r, 36]} />
              <meshBasicMaterial color="#0c4a6e" transparent opacity={0.75} side={2} depthTest={false} depthWrite={false} />
            </mesh>
            <mesh renderOrder={21} rotation={[0, 0, Math.PI / 2]}>
              <ringGeometry args={[r * 0.78, r, 36, 1, 0, -prog * Math.PI * 2]} />
              <meshBasicMaterial color="#38bdf8" transparent opacity={0.98} side={2} depthTest={false} depthWrite={false} />
            </mesh>
            <mesh renderOrder={21} position={[0, 0, 0.01]}>
              <circleGeometry args={[r * 0.34, 20]} />
              <meshBasicMaterial color="#e0f2fe" transparent opacity={0.95} depthTest={false} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* Burung kecil hinggap di dahan pohon yang sudah padam lalu pergi */}
      {sim.bird && (() => {
        const [tx, tz] = TREE_POS[sim.bird.tree] ?? [0, 0];
        const perch: [number, number, number] = [tx + 0.32, (TREE_Y[sim.bird.tree] ?? 0) + 2.19 * (TREE_SCALE[sim.bird.tree] ?? 1.45) - 0.28, tz + 0.18];
        const bt = sim.bird.t;
        const side = sim.bird.tree % 2 === 0 ? -1 : 1;
        let pos: [number, number, number];
        let flying = false;
        if (bt < 1.6) {
          const k = bt / 1.6; const e = 1 - Math.pow(1 - k, 2); flying = true;
          pos = [perch[0] + side * (3.4 * (1 - e)), perch[1] + 1.5 * (1 - e) + Math.sin(k * Math.PI) * 0.35, perch[2] + 1.2 * (1 - e)];
        } else if (bt < 4.8) {
          const hop = Math.max(0, Math.sin((bt - 1.6) * 3.2)) * 0.035;
          pos = [perch[0] + Math.sin((bt - 1.6) * 0.9) * 0.05, perch[1] + hop, perch[2]];
        } else {
          const k = Math.min(1, (bt - 4.8) / 1.6); const e = k * k; flying = true;
          pos = [perch[0] - side * 3.6 * e, perch[1] + 1.7 * e + Math.sin(k * Math.PI) * 0.3, perch[2] + 1.4 * e];
        }
        const flap = flying ? Math.sin(sim.phase * 22) * 0.95 : 0.12;
        const peck = !flying ? Math.max(0, Math.sin((bt - 1.6) * 2.4)) * 0.35 : 0;
        return (
          <group position={pos} rotation={[peck * 0.5, side * 0.5, 0]} scale={1.15}>
            <mesh scale={[1, 0.88, 1.3]}>
              <sphereGeometry args={[0.085, 12, 10]} />
              <meshStandardMaterial color="#38bdf8" roughness={0.7} />
            </mesh>
            <mesh position={[0, -0.025, 0.045]} scale={[0.82, 0.72, 1]}>
              <sphereGeometry args={[0.07, 10, 8]} />
              <meshStandardMaterial color="#fef9c3" roughness={0.8} />
            </mesh>
            <group position={[0, 0.075, 0.09]} rotation={[peck, 0, 0]}>
              <mesh>
                <sphereGeometry args={[0.055, 11, 9]} />
                <meshStandardMaterial color="#0284c7" roughness={0.65} />
              </mesh>
              <mesh position={[0, -0.008, 0.075]} rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.02, 0.07, 7]} />
                <meshStandardMaterial color="#f59e0b" roughness={0.6} />
              </mesh>
              {[-0.032, 0.032].map((ex, ei) => (
                <mesh key={ei} position={[ex, 0.018, 0.042]}>
                  <sphereGeometry args={[0.011, 7, 6]} />
                  <meshBasicMaterial color="#0f172a" />
                </mesh>
              ))}
            </group>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.085, 0.03, -0.01]} rotation={[0, 0, s * (0.25 + flap)]} scale={[1, 0.32, 1.25]}>
                <sphereGeometry args={[0.085, 10, 8]} />
                <meshStandardMaterial color="#0369a1" roughness={0.7} />
              </mesh>
            ))}
            <mesh position={[0, 0.01, -0.14]} rotation={[0.5, 0, 0]} scale={[0.75, 0.22, 1]}>
              <coneGeometry args={[0.055, 0.16, 7]} />
              <meshStandardMaterial color="#075985" roughness={0.75} />
            </mesh>
            {!flying && [-0.03, 0.03].map((lx, li) => (
              <mesh key={li} position={[lx, -0.1, 0.02]}>
                <cylinderGeometry args={[0.008, 0.008, 0.07, 6]} />
                <meshStandardMaterial color="#92400e" roughness={0.9} />
              </mesh>
            ))}
          </group>
        );
      })()}
      {/* Daun kering beterbangan pelan saat ada api besar */}
      {bigFire && [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => {
        const drift = (sim.phase * (0.045 + (k % 3) * 0.012) + k * 0.137) % 1;
        const lx = -4.6 + drift * 9.2 + wind01 * drift * 1.2;
        const ly = 0.5 + ((k * 0.53) % 2.4) + Math.sin(sim.phase * 1.8 + k * 2.2) * 0.28;
        const lz = -12.5 + ((k * 1.71) % 9);
        return (
          <mesh key={`dryleaf-${k}`} position={[lx, ly, lz]} rotation={[sim.phase * (1.1 + k * 0.17) + k, k * 1.4, sim.phase * 0.9 + k * 2]}>
            <coneGeometry args={[0.055, 0.16, 4]} />
            <meshBasicMaterial color={k % 3 === 0 ? '#d97706' : k % 3 === 1 ? '#b45309' : '#92400e'} transparent opacity={0.9} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Hembusan angin: daun kering melintasi arena searah angin,
          asap ikut terdorong ke samping (wind01) — visual saja */}
      {sim.gustT > 0 && [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => {
        const prog = Math.min(1, (3.2 - sim.gustT) / 3.2 + (k % 4) * 0.06);
        const lx = sim.gustDir * (-5.2 + prog * 10.4) + Math.sin(k * 2.3) * 0.4;
        const ly = 0.45 + ((k * 0.61) % 2.6) + Math.sin(sim.phase * 3.2 + k * 2.1) * 0.3;
        const lz = -13 + ((k * 1.93) % 10);
        return (
          <mesh key={`gust-leaf-${k}`} position={[lx, ly, lz]} rotation={[sim.phase * (2.2 + k * 0.2), k * 1.3, sim.phase * 1.8 + k]}>
            <coneGeometry args={[0.06, 0.18, 4]} />
            <meshBasicMaterial color={k % 3 === 0 ? '#d97706' : k % 3 === 1 ? '#a16207' : '#92400e'} transparent opacity={0.92} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Percikan menyambar dari pohon tetangga terbakar ke pohon yang
          baru menyala (visual saja, bukan pohon terbakar tambahan) */}
      {sim.igniteFx.map((f, fi) => {
        const [fx, fz] = TREE_POS[f.from] ?? [0, 0];
        const [tx2, tz2] = TREE_POS[f.to] ?? [0, 0];
        const fy = (TREE_Y[f.from] ?? 0) + 2.19 * (TREE_SCALE[f.from] ?? 1.45);
        const ty2 = (TREE_Y[f.to] ?? 0) + 2.19 * (TREE_SCALE[f.to] ?? 1.45);
        const head = Math.min(1, f.t / 0.4);
        return (
          <group key={`ignite-spark-${fi}`}>
            {[0, 1, 2, 3, 4, 5].map((k) => {
              const tt = head - k * 0.09;
              if (tt < 0) return null;
              return (
                <mesh key={k} position={[fx + (tx2 - fx) * tt, fy + (ty2 - fy) * tt + Math.sin(tt * Math.PI) * 0.55, fz + (tz2 - fz) * tt]}>
                  <sphereGeometry args={[0.055 * (1 - k * 0.13), 7, 6]} />
                  <meshBasicMaterial color={k === 0 ? '#fef08a' : '#fb923c'} transparent opacity={(1 - f.t / 0.55) * 0.95} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Pengumuman semua pohon padam; teks bingkai-aman menyusut
          otomatis agar muat utuh di layar HP/tablet */}
      {sim.allSafeT > 0 && (
        <SafeFloatingText
          text="SEMUA POHON AMAN!"
          color="#86efac"
          position={[0, 3.4, -8.6]}
          baseHeight={0.55}
          opacity={Math.max(0, Math.min(1, (2.2 - sim.allSafeT) * 4, sim.allSafeT * 2))}
        />
      )}
      {/* Pengumuman banyak pohon terbakar; teks bingkai-aman menyusut
          otomatis agar muat utuh di bingkai aman HP/tablet */}
      {sim.manyBurnT > 0 && (
        <SafeFloatingText
          text="BANYAK POHON TERBAKAR!"
          color="#fdba74"
          position={[0, 3.95, -8.6]}
          baseHeight={0.5}
          opacity={Math.max(0, Math.min(1, (2.4 - sim.manyBurnT) * 4, sim.manyBurnT * 2))}
        />
      )}
      {/* Pengumuman API MEREDA! teks bingkai-aman menyusut otomatis
          agar muat utuh di bingkai HP/tablet */}
      {sim.meredaT > 0 && (
        <SafeFloatingText
          text="API MEREDA!"
          color="#86efac"
          position={[0, 3.4, -8.6]}
          baseHeight={0.55}
          opacity={Math.max(0, Math.min(1, (2.4 - sim.meredaT) * 4, sim.meredaT * 2))}
        />
      )}
      {/* Pengumuman TINGGAL SATU POHON! teks bingkai-aman menyusut
          otomatis agar muat utuh di bingkai HP/tablet */}
      {sim.satuT > 0 && (
        <SafeFloatingText
          text="TINGGAL SATU POHON!"
          color="#fde68a"
          position={[0, 3.4, -8.6]}
          baseHeight={0.52}
          opacity={Math.max(0, Math.min(1, (2.4 - sim.satuT) * 4, sim.satuT * 2))}
        />
      )}
      {/* Titik bidik di tanah */}
      <mesh position={[sim.aimX, (sim.lockTree >= 4 ? 0.45 : 0) + 0.07, sim.aimZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.34, 0.48, 24]} />
        <meshBasicMaterial color="#0284c7" transparent opacity={0.85} side={2} depthWrite={false} />
      </mesh>
      {/* Orang pertama: gembor + tangan di tepi bawah; kamera berputar
          mengikuti bidikan (ke pohon bambu di belakang saat membidik bawah) */}
      <FirstPersonView
        eye={[sim.rakaX * 0.7, EYE_Y + tiptoe01 * 0.11, EYE_Z]}
        target={[sim.aimX * 0.3 * (1 - glance01 * 0.72), 0.9 + glance01 * 0.62, -7]}
        shake={sim.hurtT > 0 ? 1 : 0}
        phase={sim.phase}
        turnSpeed={7}
      >
        {/* Menyiram deras: Raka menunduk sedikit, gembor miring
            mengikuti arah bidik, tangan & pijakan melebar. */}
        <group
          position={[sim.aimX * 0.012 * sprayIntensity + sim.canSway, -0.055 * sprayIntensity + highAim01 * 0.035 * sprayIntensity + tiptoe01 * 0.045, 0]}
          rotation={[0.15 + sprayIntensity * (0.16 + highAim01 * 0.15) + (sim.spraying ? Math.sin(sim.phase * 26) * 0.02 : Math.sin(sim.phase * 1.7) * 0.015) + (!sim.spraying && sim.sprayStopT < 0.55 ? Math.sin(sim.sprayStopT * 26) * 0.09 * (1 - sim.sprayStopT / 0.55) : 0), Math.PI - sim.aimX * 0.045, (sim.spraying ? Math.cos(sim.phase * 22) * 0.015 : 0) - sim.aimX * 0.035 * (0.4 + sprayIntensity) + sim.canSway * 2.4 + (!sim.spraying && sim.sprayStopT < 0.55 ? Math.cos(sim.sprayStopT * 22) * 0.07 * (1 - sim.sprayStopT / 0.55) : 0)]}
          scale={0.5}
        >
          <WaterCasterCan waterPressure={sim.spraying ? 0.95 : 0.4} phase={sim.phase} wet01={sim.wet01} drip01={!sim.spraying && sim.sprayStopT < 1.1 ? 1 - sim.sprayStopT / 1.1 : 0} spray01={sim.spraying ? Math.min(1, sim.sprayT / 0.35) : 0} />
        </group>
        {/* Indikator air visual di badan gembor: turun perlahan saat
            menyiram, terisi kembali saat berhenti (tidak pernah habis) */}
        <group position={[-0.115, -0.01, 0.06]}>
          <mesh>
            <cylinderGeometry args={[0.011, 0.011, 0.13, 10]} />
            <meshBasicMaterial color="#e0f2fe" transparent opacity={0.35} depthWrite={false} />
          </mesh>
          <mesh position={[sim.canSway * 0.35, -0.06 + sim.canLevel01 * 0.06, 0]} rotation={[0, 0, sim.canSway * 3.2]}>
            <cylinderGeometry args={[0.0075, 0.0075, Math.max(0.008, sim.canLevel01 * 0.12), 8]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.95} depthWrite={false} />
          </mesh>
          {/* Permukaan air indikator bergoyang mengikuti ayunan gembor */}
          <mesh position={[sim.canSway * 0.5 - highAim01 * sprayIntensity * 0.012, -0.06 + sim.canLevel01 * 0.12 - highAim01 * sprayIntensity * 0.014 + Math.sin(sim.phase * 9) * highAim01 * sprayIntensity * 0.003, 0.002]} rotation={[0, 0, sim.canSway * 4.5 - highAim01 * sprayIntensity * 0.55]} scale={[1.5, 0.4, 0.6]}>
            <sphereGeometry args={[0.008, 8, 6]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.95} depthWrite={false} />
          </mesh>
          {[-0.04, 0, 0.04].map((ty, ti) => (
            <mesh key={`gauge-tick-${ti}`} position={[0.016, ty, 0]}>
              <boxGeometry args={[0.012, 0.004, 0.004]} />
              <meshBasicMaterial color="#fef9c3" transparent opacity={0.9} depthWrite={false} />
            </mesh>
          ))}
        </group>
        {/* Ikon tetesan air di samping indikator gembor: berdenyut
            saat menyiram deras */}
        {(() => {
          const deras = sim.spraying && sim.sprayT > 0.35;
          const pulse = deras ? 1 + Math.sin(sim.phase * 10) * 0.28 : 1;
          return (
            <group position={[-0.155, 0.085, 0.06]} scale={pulse}>
              <mesh scale={[1, 1.45, 0.7]}>
                <coneGeometry args={[0.016, 0.04, 10]} />
                <meshBasicMaterial color="#38bdf8" transparent opacity={deras ? 1 : 0.75} depthWrite={false} />
              </mesh>
              <mesh position={[0, -0.018, 0]} scale={[1, 0.9, 0.7]}>
                <sphereGeometry args={[0.016, 10, 8]} />
                <meshBasicMaterial color="#0284c7" transparent opacity={deras ? 1 : 0.75} depthWrite={false} />
              </mesh>
              <mesh position={[-0.006, -0.012, 0.008]}>
                <sphereGeometry args={[0.005, 7, 6]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.95} depthWrite={false} />
              </mesh>
            </group>
          );
        })()}
        {/* Badan gembor berkilau basah saat menyiram */}
        {sim.wet01 > 0.05 && (
          <mesh position={[0, 0.01, 0.045]} scale={[1, 0.92, 0.6]}>
            <sphereGeometry args={[0.115, 14, 10]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={sim.wet01 * (0.2 + Math.sin(sim.phase * 13) * 0.08)} depthWrite={false} />
          </mesh>
        )}
        {/* Keringat kecil menetes dari dahi saat banyak pohon terbakar */}
        {burningCountView >= 3 && [0, 1, 2].map((k) => {
          const fall = (sim.phase * 0.55 + k / 3) % 1;
          return (
            <mesh key={`sweat-${k}`} position={[-0.16 + k * 0.035, 0.66 - fall * fall * 0.3, 0.02]} scale={[1, 1 + fall * 0.8, 1]}>
              <sphereGeometry args={[0.012, 7, 6]} />
              <meshBasicMaterial color="#bae6fd" transparent opacity={(1 - fall) * 0.9} depthWrite={false} />
            </mesh>
          );
        })}
        {/* Senyum kecil Raka sesaat sesudah pohon padam (menyeka dahi) */}
        {wipeLift > 0.04 && (
          <mesh position={[-0.14, 0.3, 0.02]} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[0.038, 0.007, 6, 18, Math.PI]} />
            <meshBasicMaterial color="#7c2d12" transparent opacity={wipeLift * 0.9} depthWrite={false} />
          </mesh>
        )}
        {/* Kepulan debu kecil di kaki saat beralih bidik cepat */}
        {sim.footDustT > 0 && [0, 1, 2, 3, 4].map((k) => {
          const p01 = 1 - sim.footDustT / 0.65;
          return (
            <mesh
              key={`footdust-${k}`}
              position={[-0.14 + sim.footDustDir * (0.05 + p01 * 0.16) + Math.sin(k * 2.4) * 0.05, -0.36 + p01 * 0.07 + (k % 3) * 0.015, 0.03]}
              scale={0.02 + p01 * 0.045}
            >
              <sphereGeometry args={[1, 8, 7]} />
              <meshStandardMaterial color="#d6a35c" transparent opacity={(1 - p01) * 0.55} roughness={1} depthWrite={false} />
            </mesh>
          );
        })}
        {/* Percikan api besar mendarat di topi Raka, padam berasap tipis */}
        {sim.hatSparkT > 0 && (() => {
          const p01 = 1 - sim.hatSparkT / 1.5;
          const landed = p01 >= 0.42;
          return (
            <group>
              <mesh position={[-0.16, 0.76, 0.02]} scale={[2.3, 0.22, 1]}>
                <sphereGeometry args={[0.09, 14, 8]} />
                <meshStandardMaterial color="#C8643C" roughness={0.8} transparent opacity={Math.min(1, sim.hatSparkT * 3)} />
              </mesh>
              {!landed && (
                <mesh position={[-0.1 + Math.sin(p01 * 9) * 0.03, 1.02 - (p01 / 0.42) * 0.24, 0.03]} scale={[1, 1.6, 1]}>
                  <coneGeometry args={[0.016, 0.05, 7]} />
                  <meshBasicMaterial color="#fbbf24" transparent opacity={0.95} depthWrite={false} />
                </mesh>
              )}
              {landed && (
                <group>
                  <mesh position={[-0.1, 0.79, 0.03]}>
                    <sphereGeometry args={[0.014 * (1 - (p01 - 0.42) / 0.58) + 0.004, 7, 6]} />
                    <meshBasicMaterial color="#ea580c" transparent opacity={1 - (p01 - 0.42) / 0.58} depthWrite={false} />
                  </mesh>
                  {[0, 1].map((k) => {
                    const rise = Math.min(1, (p01 - 0.42) / 0.58 + k * 0.18);
                    return (
                      <mesh key={`hatsmoke-${k}`} position={[-0.1 + Math.sin(k * 2.2 + sim.phase * 2) * 0.02, 0.82 + rise * 0.16, 0.03]} scale={0.018 + rise * 0.035}>
                        <sphereGeometry args={[1, 8, 7]} />
                        <meshStandardMaterial color="#d6d3d1" transparent opacity={(1 - rise) * 0.6} roughness={1} depthWrite={false} />
                      </mesh>
                    );
                  })}
                </group>
              )}
            </group>
          );
        })()}
        {/* 5+ pohon terbakar: tepi layar berdenyut oranye sangat
            pelan (visual saja, bukan hukuman) */}
        {burningCountView >= 5 && (() => {
          const pulse = 0.1 + (0.5 + Math.sin(sim.phase * 1.15) * 0.5) * 0.14;
          const th = 0.035 / fpVmScale;
          const midX = (edgeL + edgeR) / 2;
          const midY = (edgeT + edgeB) / 2;
          const w = edgeR - edgeL;
          const h = edgeT - edgeB;
          return (
            <group position={[0, 0, 0.03]}>
              <mesh position={[edgeL + th / 2, midY, 0]}><planeGeometry args={[th, h]} /><meshBasicMaterial color="#f97316" transparent opacity={pulse} depthWrite={false} /></mesh>
              <mesh position={[edgeR - th / 2, midY, 0]}><planeGeometry args={[th, h]} /><meshBasicMaterial color="#f97316" transparent opacity={pulse} depthWrite={false} /></mesh>
              <mesh position={[midX, edgeT - th / 2, 0]}><planeGeometry args={[w, th]} /><meshBasicMaterial color="#fb923c" transparent opacity={pulse * 0.9} depthWrite={false} /></mesh>
              <mesh position={[midX, edgeB + th / 2, 0]}><planeGeometry args={[w, th]} /><meshBasicMaterial color="#ea580c" transparent opacity={pulse * 0.9} depthWrite={false} /></mesh>
            </group>
          );
        })()}
        {/* Boss menggeram: mata Raka melirik sebentar ke arah boss
            (pupil naik ke tengah) lalu kembali membidik */}
        {glance01 > 0.03 && [-0.195, -0.095].map((ex, ei) => (
          <group key={`raka-eye-${ei}`} position={[ex, 0.47, 0.02]}>
            <mesh scale={[1, 0.72, 0.4]}>
              <sphereGeometry args={[0.032, 10, 8]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={glance01 * 0.92} depthWrite={false} />
            </mesh>
            <mesh position={[(0.018 - ei * 0.006) * glance01 + sim.aimX * 0.004 * (1 - glance01), 0.014 * glance01, 0.014]}>
              <sphereGeometry args={[0.013, 8, 7]} />
              <meshBasicMaterial color="#1c1917" transparent opacity={glance01} depthWrite={false} />
            </mesh>
          </group>
        ))}
        {/* Menyiram pohon tinggi: topi Raka sedikit miring ke belakang */}
        {sim.spraying && highAim01 > 0.42 && sim.hatSparkT <= 0 && (
          <group position={[-0.16, 0.76 + highAim01 * sprayIntensity * 0.018, 0.02]} rotation={[-0.3 * highAim01 * sprayIntensity, 0, 0.05 * highAim01 * sprayIntensity]}>
            <mesh scale={[2.3, 0.22, 1]}>
              <sphereGeometry args={[0.09, 14, 8]} />
              <meshStandardMaterial color="#C8643C" roughness={0.8} transparent opacity={0.92} />
            </mesh>
            <mesh position={[0, 0.035, -0.01]} scale={[1.15, 0.55, 0.9]}>
              <sphereGeometry args={[0.085, 12, 8]} />
              <meshStandardMaterial color="#b4552f" roughness={0.8} transparent opacity={0.92} />
            </mesh>
          </group>
        )}
        <FpHand side="right" position={[0.04 + 0.045 * sprayIntensity, -0.08 - 0.03 * sprayIntensity, 0.1]} scale={0.94} />
        {/* Dekat api besar Raka menutupi wajah sebentar dengan lengan
            kiri, lalu kembali memegang gembor menyiram */}
        <FpHand
          side="left"
          position={[-0.2 - 0.07 * sprayIntensity + cover01 * 0.13 + wipeSweepX * wipeLift, -0.12 - 0.035 * sprayIntensity + cover01 * 0.42 + wipeLift * 0.62, 0.05 + cover01 * 0.04]}
          rotation={[0, 0, cover01 * 0.95 + wipeLift * 0.7]}
          scale={0.88}
        />
        {/* Ujung sepatu menapak lebih lebar saat menyiram deras */}
        {[-1, 1].map((s) => (
          <group key={`shoe-${s}`} position={[(s < 0 ? -0.34 : 0.06) + s * 0.055 * sprayIntensity + (sim.footDustT > 0 ? sim.footDustDir * Math.sin(Math.PI * (1 - sim.footDustT / 0.65)) * 0.035 : 0), -0.335 - 0.012 * sprayIntensity + tiptoe01 * 0.035 + (sim.footDustT > 0 && s === sim.footDustDir ? Math.sin(Math.PI * (1 - sim.footDustT / 0.65)) * 0.02 : 0), 0.02 - tiptoe01 * 0.02]} rotation={[0.35 + tiptoe01 * 0.55, s * (0.18 + sprayIntensity * 0.22), 0]}>
            <mesh scale={[1, 0.55, 1.7]}>
              <sphereGeometry args={[0.055, 10, 8]} />
              <meshStandardMaterial color="#7c2d12" roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.018, -0.055]} scale={[0.9, 0.5, 1]}>
              <sphereGeometry args={[0.045, 9, 7]} />
              <meshStandardMaterial color="#f5efe6" roughness={0.85} />
            </mesh>
          </group>
        ))}
      </FirstPersonView>
      {sim.spraying && (
        <WaterJetStream from={jetOrigin} to={jetTarget} waterPressure={0.9} curtain={curtain} phase={sim.phase} intensity01={Math.min(1, sim.sprayT / 0.35)} />
      )}
      {/* Busur air berkilau keemasan saat melewati cahaya api */}
      {sim.spraying && (curtain || bigFire) && (() => {
        const dist = Math.hypot(jetTarget[0] - jetOrigin[0], jetTarget[2] - jetOrigin[2]);
        const arcH = Math.min(2.6, 0.7 + dist * 0.16);
        return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => {
          const t = 0.42 + ((sim.phase * 0.9 + k / 10) % 1) * 0.56;
          const flick = 0.5 + Math.sin(sim.phase * 17 + k * 2.6) * 0.5;
          return (
            <mesh
              key={`arc-glitter-${k}`}
              position={[
                jetOrigin[0] + (jetTarget[0] - jetOrigin[0]) * t + Math.sin(k * 3.1) * 0.09,
                jetOrigin[1] + (jetTarget[1] - jetOrigin[1]) * t + Math.sin(t * Math.PI) * arcH + Math.cos(k * 2.2) * 0.07,
                jetOrigin[2] + (jetTarget[2] - jetOrigin[2]) * t,
              ]}
              rotation={[0, 0, sim.phase * 6 + k]}
              scale={[1.7, 0.45, 0.45]}
            >
              <octahedronGeometry args={[0.045 + flick * 0.035, 0]} />
              <meshBasicMaterial color={k % 3 === 0 ? '#ffffff' : '#fbbf24'} transparent opacity={0.35 + flick * 0.6} depthWrite={false} />
            </mesh>
          );
        });
      })()}
      {/* Semburan melewati lidah api: tetesan menguap di udara jadi
          kepulan uap mungil sebelum titik bidik (visual saja; titik
          bidik & efek memadamkan tetap sama) */}
      {sim.spraying && (() => {
        const dx = jetTarget[0] - jetOrigin[0];
        const dz = jetTarget[2] - jetOrigin[2];
        const len2 = dx * dx + dz * dz || 1;
        const dist = Math.sqrt(len2);
        const arcH = Math.min(2.6, 0.7 + dist * 0.16);
        let crossT = -1;
        sim.trees.forEach((tr, ti) => {
          if (tr.stage !== 'burning') return;
          const [tx, tz] = TREE_POS[ti] ?? [99, 99];
          const tProj = ((tx - jetOrigin[0]) * dx + (tz - jetOrigin[2]) * dz) / len2;
          if (tProj < 0.28 || tProj > 0.94) return;
          const px = jetOrigin[0] + dx * tProj;
          const pz = jetOrigin[2] + dz * tProj;
          if (Math.hypot(tx - px, tz - pz) < 1.55 && (crossT < 0 || tProj < crossT)) crossT = tProj;
        });
        if (crossT < 0) return null;
        const arcPos = (t: number): [number, number, number] => [
          jetOrigin[0] + dx * t,
          jetOrigin[1] + (jetTarget[1] - jetOrigin[1]) * t + Math.sin(t * Math.PI) * arcH,
          jetOrigin[2] + dz * t,
        ];
        return (
          <group>
            {[0, 1, 2, 3, 4, 5].map((k) => {
              const travel = (sim.phase * 1.35 + k / 6) % 1;
              const t = crossT - 0.16 + travel * 0.3;
              const evaporating = t >= crossT - 0.02;
              const pos = arcPos(Math.max(0.05, Math.min(0.98, t)));
              if (!evaporating) {
                return (
                  <mesh key={`evap-drop-${k}`} position={pos} scale={[1, 1.5, 1]}>
                    <sphereGeometry args={[0.045, 8, 7]} />
                    <meshBasicMaterial color="#7dd3fc" transparent opacity={0.92} depthWrite={false} />
                  </mesh>
                );
              }
              const puff01 = Math.min(1, (t - (crossT - 0.02)) / 0.16);
              return (
                <mesh key={`evap-puff-${k}`} position={[pos[0] + wind01 * puff01 * 0.25, pos[1] + puff01 * 0.42, pos[2]]} scale={0.09 + puff01 * 0.24}>
                  <sphereGeometry args={[1, 9, 7]} />
                  <meshStandardMaterial color="#f8fafc" transparent opacity={(1 - puff01) * 0.66} roughness={1} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })()}
      {/* Tetesan besar memantul dari daun basah sesudah menyiram */}
      {sim.lastWetTree >= 0 && sim.wetLeafT > 0 && (() => {
        const [tx, tz] = TREE_POS[sim.lastWetTree] ?? [0, 0];
        const cy = (TREE_Y[sim.lastWetTree] ?? 0) + 2.19 * (TREE_SCALE[sim.lastWetTree] ?? 1.45) - 0.25;
        const strength = Math.min(1, sim.wetLeafT / 0.7);
        return [0, 1, 2, 3, 4, 5].map((k) => {
          const cyc = (sim.phase * 1.25 + k / 6 + sim.lastWetTree * 0.13) % 1;
          const a = (k / 6) * Math.PI * 2 + 0.5;
          return (
            <mesh
              key={`leaf-bounce-${k}`}
              position={[tx + Math.cos(a) * (0.3 + cyc * 0.55), cy + Math.sin(cyc * Math.PI) * 0.42 - cyc * cyc * 0.75, tz + Math.sin(a) * (0.25 + cyc * 0.4)]}
              scale={[1, 1.45, 1]}
            >
              <sphereGeometry args={[0.055 * (1 - cyc * 0.35), 9, 7]} />
              <meshBasicMaterial color="#bae6fd" transparent opacity={(1 - cyc) * 0.9 * strength} depthWrite={false} />
            </mesh>
          );
        });
      })()}
      {/* Semburan mengenai pohon hangus: kepulan uap tebal sebentar */}
      {aimOnCharred && [0, 1, 2, 3, 4, 5, 6].map((k) => {
        const rise = (sim.phase * 0.85 + k / 7) % 1;
        return (
          <mesh
            key={`charred-steam-${k}`}
            position={[sim.aimX + Math.sin(k * 2.3 + sim.phase * 2.4) * (0.22 + rise * 0.4), jetTarget[1] + 0.2 + rise * 1.7, sim.aimZ + Math.cos(k * 1.9) * 0.2]}
            scale={0.3 + rise * 0.62}
          >
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color="#f1f5f9" transparent opacity={(1 - rise) * 0.62} roughness={1} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Semburan berakhir dengan tetesan jatuh dari corong */}
      {!sim.spraying && sim.sprayStopT < 0.9 &&
        [0, 1, 2, 3].map((k) => {
          const fall = Math.min(1, sim.sprayStopT * 1.6 + k * 0.14);
          return (
            <mesh key={`enddrip-${k}`} position={[jetOrigin[0] + (k - 1.5) * 0.09, jetOrigin[1] - fall * fall * 1.9, jetOrigin[2] - fall * 0.5]} scale={[1, 1 + fall, 1]}>
              <sphereGeometry args={[0.04 * (1 - sim.sprayStopT / 0.9) + 0.012, 7, 6]} />
              <meshBasicMaterial color="#7dd3fc" transparent opacity={0.85 * (1 - sim.sprayStopT / 0.9)} depthWrite={false} />
            </mesh>
          );
        })}
      {/* Raka mengibaskan tetesan air dari gembor sekali saat berhenti */}
      {!sim.spraying && sim.sprayStopT < 0.55 && [0, 1, 2, 3, 4, 5].map((k) => {
        const cyc = Math.min(1, sim.sprayStopT / 0.55 + k * 0.05);
        const a = -0.7 + k * 0.28;
        return (
          <mesh
            key={`shake-off-${k}`}
            position={[jetOrigin[0] + Math.sin(a) * cyc * 0.85, jetOrigin[1] + 0.08 + Math.sin(cyc * Math.PI) * 0.34 - cyc * cyc * 0.8, jetOrigin[2] - cyc * 0.55]}
            scale={[1, 1.4, 1]}
          >
            <sphereGeometry args={[0.04 * (1 - cyc * 0.4), 8, 6]} />
            <meshBasicMaterial color="#7dd3fc" transparent opacity={(1 - cyc) * 0.9} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Uap berlapis mengepul di titik air kena api (pohon/anak buah) */}
      {sim.spraying && (curtain || sim.minions.some((m) => Math.hypot(sim.aimX - m.x, sim.aimZ - m.z) < 1.55)) &&
        [0, 1, 2, 3, 4, 5].map((k) => {
          const layer = k % 3;
          const rise = (sim.phase * (1.05 - layer * 0.2) + Math.floor(k / 3) * 0.5 + layer * 0.16) % 1;
          return (
            <mesh
              key={`aimsteam-${k}`}
              position={[
                sim.aimX + Math.sin(k * 2.2 + sim.phase * 3) * (0.16 + layer * 0.15 + rise * 0.18),
                jetTarget[1] + 0.15 + rise * (1.15 + layer * 0.3),
                sim.aimZ + Math.cos(k * 1.8) * 0.16,
              ]}
              scale={0.13 + layer * 0.07 + rise * (0.24 + layer * 0.12)}
            >
              <sphereGeometry args={[1, 9, 7]} />
              <meshStandardMaterial color={layer === 0 ? '#ffffff' : '#e2e8f0'} transparent opacity={(1 - rise) * (0.6 - layer * 0.15)} roughness={1} depthWrite={false} />
            </mesh>
          );
        })}
      {/* Awan uap kecil melayang pelan ke samping sebelum hilang */}
      {sim.spraying && (curtain || sim.minions.some((m) => Math.hypot(sim.aimX - m.x, sim.aimZ - m.z) < 1.55)) &&
        [0, 1, 2].map((k) => {
          const drift = (sim.phase * 0.32 + k * 0.36) % 1;
          return (
            <group key={`steamcloud-${k}`} position={[sim.aimX + (wind01 * 1.1 + 0.45) * drift * drift, jetTarget[1] + 1.35 + drift * 0.85, sim.aimZ]}>
              {[0, 1, 2].map((j) => (
                <mesh key={j} position={[(j - 1) * 0.22 * (0.5 + drift), Math.sin(j * 2.1) * 0.06, (j % 2) * 0.1 - 0.05]} scale={(0.2 + drift * 0.34) * (j === 1 ? 1.25 : 0.9)}>
                  <sphereGeometry args={[1, 10, 8]} />
                  <meshStandardMaterial color="#f8fafc" transparent opacity={(1 - drift) * 0.34} roughness={1} depthWrite={false} />
                </mesh>
              ))}
            </group>
          );
        })}
      {(sim.waveFxT > 0 || sim.steamT > 0) && (
        <group position={[BOSS_POS[0], 0, BOSS_POS[2] + 3.4]} scale={2.1}>
          <TidalWaveWall position={[0, 0, 0]} waveProgress={sim.waveFxT} steamBurst={sim.steamT} phase={sim.phase} />
        </group>
      )}
      {/* Riak air mengembang lalu memudar saat Bola Hadiah diambil */}
      {sim.rewardFx.map((f, fi) => (
        <group key={`rewardfx-${fi}`} position={[f.x, 1.02, f.z]}>
          {/* Riak lingkaran ganda: cincin luar lalu cincin dalam menyusul */}
          {[0, 1].map((k) => {
            const local = Math.max(0, Math.min(1, f.t / 1.05 - k * 0.2));
            if (local <= 0) return null;
            return (
              <mesh key={k} rotation={[-Math.PI / 2, 0, 0]} position={[0, k * 0.05, 0]}>
                <ringGeometry args={[0.18 + local * 0.95, 0.26 + local * 0.95, 30]} />
                <meshBasicMaterial color={k === 1 ? '#bae6fd' : '#38bdf8'} transparent opacity={(1 - local) * 0.85} side={2} depthWrite={false} />
              </mesh>
            );
          })}
          {[0, 1, 2, 3, 4, 5].map((k) => {
            const a = (k / 6) * Math.PI * 2;
            const out = Math.min(1, f.t / 0.8);
            return (
              <mesh key={`rd-${k}`} position={[Math.cos(a) * out * 0.55, 0.12 + Math.sin(out * Math.PI) * 0.3, Math.sin(a) * out * 0.55]} scale={[1, 1.4, 1]}>
                <sphereGeometry args={[0.035 * (1 - out * 0.5), 8, 7]} />
                <meshBasicMaterial color="#7dd3fc" transparent opacity={(1 - out) * 0.9} depthWrite={false} />
              </mesh>
            );
          })}
          {/* Tetesan memercik membentuk bintang kecil yang cepat memudar */}
          {f.t < 0.6 && (
            <group position={[0, 0.28, 0]} rotation={[0, 0, f.t * 2.2]}>
              {[0, 1, 2, 3].map((k) => (
                <mesh key={`star-arm-${k}`} rotation={[0, 0, (k / 4) * Math.PI]} scale={[1 + f.t * 1.6, 0.16, 0.16]}>
                  <octahedronGeometry args={[0.3, 0]} />
                  <meshBasicMaterial color="#e0f2fe" transparent opacity={(1 - f.t / 0.6) * 0.85} depthWrite={false} />
                </mesh>
              ))}
              {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
                const a = (k / 8) * Math.PI * 2;
                const out = Math.min(1, f.t / 0.45);
                return (
                  <mesh key={`star-drop-${k}`} position={[Math.cos(a) * out * 0.5, Math.sin(a) * out * 0.5, 0]} scale={[1, 1.35, 1]}>
                    <sphereGeometry args={[0.032, 7, 6]} />
                    <meshBasicMaterial color="#7dd3fc" transparent opacity={(1 - f.t / 0.6) * 0.95} depthWrite={false} />
                  </mesh>
                );
              })}
            </group>
          )}
        </group>
      ))}
      {/* Pelangi kecil sesaat di atas titik ambil Bola Hadiah */}
      {sim.rewardFx.map((f, fi) => {
        if (f.t < 0.12 || f.t > 1.65) return null;
        const p01 = (f.t - 0.12) / 1.53;
        const fade = Math.sin(Math.PI * Math.min(1, p01));
        return (
          <group key={`reward-rainbow-${fi}`} position={[f.x, 1.18 + p01 * 0.22, f.z]}>
            {['#f87171', '#fb923c', '#fde047', '#4ade80', '#38bdf8', '#a78bfa'].map((c, k) => (
              <mesh key={`rainbow-arc-${k}`} position={[0, 0, -k * 0.012]}>
                <torusGeometry args={[0.52 - k * 0.055, 0.026, 7, 30, Math.PI]} />
                <meshBasicMaterial color={c} transparent opacity={fade * 0.82} depthWrite={false} />
              </mesh>
            ))}
          </group>
        );
      })}
      {sim.reward && <FireWaterRewardBall kind={sim.reward.kind} position={[sim.reward.x, 1.25, sim.reward.z]} phase={sim.phase} scale={2.2} expiry01={sim.reward.t / REWARD_VISIBLE_SECONDS} />}
      {/* Bola Hadiah bola air: jejak tetesan jatuh & memercik di tanah */}
      {sim.reward && (() => { const rw = sim.reward; return [0, 1, 2, 3, 4].map((k) => {
        const fall = (sim.phase * 0.85 + k / 5) % 1;
        const dx = Math.sin(k * 2.7) * 0.22;
        const dz = Math.cos(k * 2.1) * 0.16;
        return (
          <group key={`reward-trail-${k}`}>
            <mesh position={[rw.x + dx, 0.92 - fall * fall * 0.82, rw.z + dz]} scale={[1, 1 + fall * 1.1, 1]}>
              <sphereGeometry args={[0.04, 8, 7]} />
              <meshBasicMaterial color="#7dd3fc" transparent opacity={fall > 0.92 ? 0 : 0.9} depthWrite={false} />
            </mesh>
            {fall > 0.82 && (
              <group>
                <mesh position={[rw.x + dx, 0.06, rw.z + dz]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.05 + (fall - 0.82) * 1.1, 0.1 + (fall - 0.82) * 1.15, 18]} />
                  <meshBasicMaterial color="#38bdf8" transparent opacity={(1 - (fall - 0.82) / 0.18) * 0.85} side={2} depthWrite={false} />
                </mesh>
                {/* Riak kedua menyusul di dalam riak pertama */}
                <mesh position={[rw.x + dx, 0.065, rw.z + dz]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.02 + (fall - 0.82) * 0.75, 0.055 + (fall - 0.82) * 0.8, 18]} />
                  <meshBasicMaterial color="#bae6fd" transparent opacity={(1 - (fall - 0.82) / 0.18) * 0.8} side={2} depthWrite={false} />
                </mesh>
              </group>
            )}
          </group>
        );
      }); })()}

      {/* Bola Hadiah melayang sesekali meneteskan satu tetesan besar
          yang jatuh ke tanah dan membentuk riak */}
      {sim.reward && (() => {
        const rw = sim.reward;
        const cyc = (sim.phase * 0.36) % 1;
        if (cyc > 0.62) return null;
        const fall01 = Math.min(1, cyc / 0.42);
        const ripple01 = Math.max(0, Math.min(1, (cyc - 0.42) / 0.2));
        return (
          <group>
            {fall01 < 1 && (
              <group position={[rw.x, 0.86 - fall01 * fall01 * 0.76, rw.z]}>
                <mesh scale={[1, 1.55, 1]}>
                  <sphereGeometry args={[0.075, 11, 9]} />
                  <meshBasicMaterial color="#38bdf8" transparent opacity={0.94} depthWrite={false} />
                </mesh>
                <mesh position={[-0.028, 0.035, 0.045]}>
                  <sphereGeometry args={[0.022, 8, 6]} />
                  <meshBasicMaterial color="#ffffff" transparent opacity={0.95} depthWrite={false} />
                </mesh>
              </group>
            )}
            {ripple01 > 0 && (
              <group>
                <mesh position={[rw.x, 0.065, rw.z]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.08 + ripple01 * 0.42, 0.14 + ripple01 * 0.45, 24]} />
                  <meshBasicMaterial color="#38bdf8" transparent opacity={(1 - ripple01) * 0.9} side={2} depthWrite={false} />
                </mesh>
                <mesh position={[rw.x, 0.07, rw.z]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.03 + ripple01 * 0.26, 0.07 + ripple01 * 0.28, 24]} />
                  <meshBasicMaterial color="#bae6fd" transparent opacity={(1 - ripple01) * 0.85} side={2} depthWrite={false} />
                </mesh>
              </group>
            )}
          </group>
        );
      })()}
      {/* ===== Paket detail putaran ini (visual saja) ===== */}
      {/* 1+2+3+9 per pohon: api merambat cabang bawah->atas (padam
          urutan terbalik), lidah api terakhir kebiruan, cincin panas
          bergetar di api besar, tumpukan abu di pangkal. */}
      {sim.trees.map((tr, i) => {
        const [tx, tz] = TREE_POS[i] ?? [0, 0];
        const baseY = TREE_Y[i] ?? 0;
        const cy = baseY + 2.19 * (TREE_SCALE[i] ?? 1.45);
        const douseNeed = sim.core.speedT > 0 ? 0.55 : REF.fire.douseSeconds;
        const douse01 = Math.min(1, tr.douseT / douseNeed);
        const bigFireTree = tr.stage === 'burning' && tr.burnT / BURN_SECONDS > 0.3;
        return (
          <group key={`detail-next-tree-${i}`}>
            {tr.ash01 > 0.03 && (
              <group position={[tx, baseY + 0.03, tz]}>
                <mesh scale={[1.25, 0.32 + tr.ash01 * 0.3, 0.9]}>
                  <coneGeometry args={[0.42 + tr.ash01 * 0.3, 0.3, 14]} />
                  <meshStandardMaterial color="#a8a29e" roughness={1} transparent opacity={0.35 + tr.ash01 * 0.5} />
                </mesh>
                <mesh position={[0.3, 0.01, 0.18]} scale={[1, 0.3, 0.8]}>
                  <coneGeometry args={[0.24 + tr.ash01 * 0.16, 0.2, 11]} />
                  <meshStandardMaterial color="#78716c" roughness={1} transparent opacity={0.3 + tr.ash01 * 0.45} />
                </mesh>
              </group>
            )}
            {tr.stage === 'burning' && [0, 1, 2, 3].map((k) => {
              // Cabang bawah tersulut dulu, menyusul ke atas; saat
              // disiram cabang atas padam dulu (urutan terbalik).
              const litAt = k * 0.3;
              const spread01 = Math.max(0, Math.min(1, (tr.branchT - litAt) / 0.22));
              const survive01 = Math.max(0, Math.min(1, ((4 - k) / 4 - douse01) * 4));
              const lit01 = spread01 * survive01;
              if (lit01 <= 0.03) return null;
              const pop01 = tr.branchT > litAt && tr.branchT < litAt + 0.3
                ? Math.sin(Math.PI * ((tr.branchT - litAt) / 0.3)) : 0;
              const side = k % 2 === 0 ? -1 : 1;
              const by = baseY + 0.75 + k * ((cy - baseY - 1.05) / 3);
              const flick = 0.85 + Math.sin(sim.phase * (11 + k * 2) + i * 2 + k * 1.7) * 0.22;
              return (
                <group key={`branchfire-${k}`} position={[tx + side * (0.3 + k * 0.05), by, tz + 0.24]}>
                  <mesh scale={[lit01, lit01 * flick * (1 + pop01 * 0.5), lit01]}>
                    <coneGeometry args={[0.13, 0.44, 8]} />
                    <meshBasicMaterial color="#dc2626" transparent opacity={0.62 * lit01} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, -0.03, 0.02]} scale={[lit01, lit01 * flick, lit01]}>
                    <coneGeometry args={[0.09, 0.34, 8]} />
                    <meshBasicMaterial color="#f97316" transparent opacity={0.9 * lit01} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, -0.06, 0.04]} scale={[lit01, lit01 * flick, lit01]}>
                    <coneGeometry args={[0.05, 0.22, 7]} />
                    <meshBasicMaterial color="#fde047" transparent opacity={0.95 * lit01} depthWrite={false} />
                  </mesh>
                  {pop01 > 0.05 && [0, 1, 2, 3].map((j) => {
                    const a = (j / 4) * Math.PI * 2 + k;
                    return (
                      <mesh key={`branchpop-${j}`} position={[Math.cos(a) * pop01 * 0.22, pop01 * 0.16, Math.sin(a) * 0.06]}>
                        <sphereGeometry args={[0.03 * (1 - pop01 * 0.6), 6, 5]} />
                        <meshBasicMaterial color="#fef08a" transparent opacity={(1 - pop01) * 0.95} depthWrite={false} />
                      </mesh>
                    );
                  })}
                </group>
              );
            })}
            {/* Lidah api terakhir: sisa api menyusut jadi jilatan kecil
                kebiruan berkedip pelan sebelum mati */}
            {tr.stage === 'burning' && douse01 > 0.68 && (
              <group position={[tx + Math.sin(sim.phase * 2.2 + i) * 0.05, cy - 0.42, tz + 0.26]}>
                <mesh scale={[1, 0.75 + Math.sin(sim.phase * 3.1 + i * 1.4) * 0.3, 0.7]}>
                  <coneGeometry args={[0.075, 0.3, 8]} />
                  <meshBasicMaterial color="#38bdf8" transparent opacity={0.35 + Math.max(0, Math.sin(sim.phase * 2.6 + i)) * 0.5} depthWrite={false} />
                </mesh>
                <mesh position={[0, -0.05, 0.02]} scale={[1, 0.8 + Math.cos(sim.phase * 2.8 + i) * 0.25, 0.7]}>
                  <coneGeometry args={[0.04, 0.18, 7]} />
                  <meshBasicMaterial color="#bae6fd" transparent opacity={0.5 + Math.max(0, Math.cos(sim.phase * 2.6 + i)) * 0.45} depthWrite={false} />
                </mesh>
              </group>
            )}
            {/* Cincin panas: udara bergetar samar naik di sekitar api besar */}
            {bigFireTree && [0, 1, 2].map((k) => {
              const rise = (sim.phase * 0.55 + k / 3 + i * 0.19) % 1;
              const wob = Math.sin(sim.phase * 17 + k * 2.4 + i) * 0.045;
              return (
                <mesh
                  key={`heatrings-${k}`}
                  position={[tx + wob, baseY + 0.5 + rise * (cy - baseY), tz + 0.12]}
                  rotation={[-Math.PI / 2 + Math.sin(sim.phase * 13 + k) * 0.06, 0, 0]}
                  scale={[1 + wob * 1.6, 0.72, 1]}
                >
                  <ringGeometry args={[0.72 + rise * 0.4, 0.82 + rise * 0.42, 30]} />
                  <meshBasicMaterial color="#fdba74" transparent opacity={(1 - rise) * 0.16} side={2} depthWrite={false} />
                </mesh>
              );
            })}
            {/* 7. Pulih penuh: teks PULIH! bingkai-aman + kunang-kunang */}
            {tr.pulihT > 0 && (
              <group>
                <SafeFloatingText
                  text="PULIH!"
                  color="#86efac"
                  position={[tx, cy + 0.72 + (2.4 - tr.pulihT) * 0.16, tz]}
                  baseHeight={0.34}
                  opacity={Math.max(0, Math.min(1, (2.4 - tr.pulihT) * 4, tr.pulihT * 1.6))}
                />
                {[0, 1, 2, 3, 4, 5].map((k) => {
                  const a = sim.phase * (1.1 + (k % 3) * 0.25) + k * 1.05 + i;
                  const blink = 0.35 + Math.max(0, Math.sin(sim.phase * 3.4 + k * 2.1)) * 0.65;
                  return (
                    <mesh
                      key={`pulih-firefly-${k}`}
                      position={[tx + Math.cos(a) * (0.55 + (k % 3) * 0.16), cy - 0.1 + Math.sin(sim.phase * 2.2 + k * 1.8) * 0.3, tz + 0.3 + Math.sin(a) * 0.22]}
                    >
                      <sphereGeometry args={[0.035, 8, 7]} />
                      <meshBasicMaterial color="#fde047" transparent opacity={blink * Math.min(1, tr.pulihT)} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            )}
          </group>
        );
      })}
      {/* 4. Boss nyawa rendah lanjutan: retakan lava menyala oranye;
          mahkota menyusut jadi satu nyala lilin saat sangat rendah.
          Boss tetap TIDAK menembak bola api ke pemain. */}
      {bossLow01 > 0.03 && sim.defeatT < 0 && (
        <group>
          {[[-0.72, 3.9, 0.55], [-0.3, 3.35, -0.7], [0.28, 3.7, 0.4], [0.74, 3.15, -0.55], [-0.52, 2.65, -0.35], [0.08, 2.9, 0.75], [0.58, 2.45, 0.3], [-0.12, 4.35, -0.45]].map(([cx = 0, cyy = 0, cr = 0], k) => (
            <group key={`boss-lavacrack-${k}`} position={[cx, cyy, BOSS_POS[2] + 1.52]} rotation={[0, 0, cr]}>
              <mesh>
                <boxGeometry args={[0.09, 0.72, 0.03]} />
                <meshBasicMaterial color="#f97316" transparent opacity={bossLow01 * (1 - bossLow01 * 0.62) * (0.55 + Math.sin(sim.phase * 3.2 + k * 1.6) * 0.3)} depthWrite={false} />
              </mesh>
              <mesh position={[0.1, -0.3, 0.005]} rotation={[0, 0, 0.8]}>
                <boxGeometry args={[0.06, 0.4, 0.03]} />
                <meshBasicMaterial color="#fbbf24" transparent opacity={bossLow01 * (1 - bossLow01 * 0.62) * (0.45 + Math.cos(sim.phase * 2.7 + k) * 0.3)} depthWrite={false} />
              </mesh>
            </group>
          ))}
          {bossHp01 < 0.13 && (() => {
            // Mahkota lilin hampir padam: sesekali berkedip menyusut
            // dalam-dalam lalu menyala lagi (visual saja).
            const dip = Math.pow(Math.max(0, Math.sin(sim.phase * 1.35 + 0.6)), 10);
            const candle = 1 - dip * 0.72;
            return (
            <group position={[Math.sin(sim.phase * 7.3) * dip * 0.09, 7.02 - dip * 0.1, BOSS_POS[2] + 0.35]} rotation={[0, 0, Math.sin(sim.phase * 6.1) * dip * 0.35]}>
              <mesh scale={[0.75 + candle * 0.25, (0.8 + Math.sin(sim.phase * 4.4) * 0.22) * candle, 0.75]}>
                <coneGeometry args={[0.14, 0.52, 9]} />
                <meshBasicMaterial color="#f97316" transparent opacity={0.35 + candle * 0.55} depthWrite={false} />
              </mesh>
              <mesh position={[0, -0.08, 0.03]} scale={[0.8 + candle * 0.2, (0.85 + Math.cos(sim.phase * 5.1) * 0.2) * candle, 0.75]}>
                <coneGeometry args={[0.075, 0.34, 8]} />
                <meshBasicMaterial color="#fef08a" transparent opacity={0.4 + candle * 0.57} depthWrite={false} />
              </mesh>
              <pointLight color="#fb923c" intensity={(1.1 + Math.sin(sim.phase * 4.4) * 0.35) * candle} distance={3.2} />
            </group>
            );
          })()}
        </group>
      )}
      {/* 5. Letupan percik anak buah berpapasan + hati bara padam */}
      {sim.bumpFx.map((f, fi) => {
        const p01 = f.t / 0.55;
        return (
          <group key={`bumpfx-${fi}`} position={[f.x, 0.95, f.z]}>
            {[0, 1, 2, 3, 4, 5].map((k) => {
              const a = (k / 6) * Math.PI * 2 + fi;
              return (
                <mesh key={k} position={[Math.cos(a) * p01 * 0.42, Math.sin(p01 * Math.PI) * 0.22 - p01 * 0.12, Math.sin(a) * p01 * 0.3]}>
                  <sphereGeometry args={[0.04 * (1 - p01 * 0.6), 7, 6]} />
                  <meshBasicMaterial color={k % 2 ? '#fbbf24' : '#fb923c'} transparent opacity={(1 - p01) * 0.95} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {sim.emberHearts.map((f, fi) => {
        const p01 = f.t / 2.4;
        const fade = Math.min(1, f.t * 5) * (1 - p01);
        return (
          <group key={`emberheart-${fi}`} position={[f.x + Math.sin(sim.phase * 2.4 + fi * 2) * 0.08, 0.85 + p01 * 1.25, f.z]} scale={1 - p01 * 0.35}>
            {[-0.07, 0.07].map((ox, k) => (
              <mesh key={k} position={[ox, 0.05, 0]}>
                <sphereGeometry args={[0.085, 10, 8]} />
                <meshBasicMaterial color="#f97316" transparent opacity={fade * 0.95} depthWrite={false} />
              </mesh>
            ))}
            <mesh position={[0, -0.07, 0]} rotation={[0, 0, Math.PI]} scale={[1, 1.15, 0.75]}>
              <coneGeometry args={[0.13, 0.24, 10]} />
              <meshBasicMaterial color="#ea580c" transparent opacity={fade * 0.95} depthWrite={false} />
            </mesh>
            <mesh position={[0, 0.02, 0.05]} scale={[0.7, 0.9, 0.5]}>
              <sphereGeometry args={[0.07, 9, 7]} />
              <meshBasicMaterial color="#fde047" transparent opacity={fade * 0.9} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* 9. Semburan di tanah kering: debu tipis + lingkaran basah */}
      {sim.groundFx.map((f, fi) => {
        const p01 = f.t / 1.15;
        return (
          <group key={`groundfx-${fi}`} position={[f.x, f.y, f.z]}>
            <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.22 + p01 * 0.55, 22]} />
              <meshBasicMaterial color="#292018" transparent opacity={(1 - p01) * 0.55} depthWrite={false} />
            </mesh>
            {[0, 1, 2, 3].map((k) => {
              const a = (k / 4) * Math.PI * 2 + fi * 1.3;
              return (
                <mesh
                  key={`grounddust-${k}`}
                  position={[Math.cos(a) * (0.12 + p01 * 0.4), 0.08 + Math.sin(p01 * Math.PI) * 0.22, Math.sin(a) * (0.1 + p01 * 0.3)]}
                  scale={0.09 + p01 * 0.2}
                >
                  <sphereGeometry args={[1, 8, 7]} />
                  <meshStandardMaterial color="#d6a35c" transparent opacity={(1 - p01) * 0.42} roughness={1} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* 11. Kunang-kunang kuning melayang pelan di tepi arena */}
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => {
        const side = k % 2 === 0 ? -1 : 1;
        const flee01 = bigFireCount > 0 ? Math.pow(Math.max(0, Math.sin(sim.phase * 0.55 + k * 1.35)), 2) : 0;
        const fx = side * (3.7 + (k % 3) * 0.35 + flee01 * 0.55) + Math.sin(sim.phase * 0.45 + k * 2.1) * 0.28;
        const fy = 0.7 + (k % 4) * 0.45 + Math.sin(sim.phase * 0.9 + k * 1.7) * 0.22 + flee01 * 0.35;
        const fz = -6.2 - (k % 6) * 1.45 + Math.cos(sim.phase * 0.35 + k) * 0.3;
        const blink = 0.25 + Math.max(0, Math.sin(sim.phase * 1.9 + k * 2.6)) * 0.75;
        return (
          <group key={`arena-firefly-${k}`} position={[fx, fy, fz]}>
            <mesh>
              <sphereGeometry args={[0.04, 8, 7]} />
              <meshBasicMaterial color="#fde047" transparent opacity={blink * 0.95} depthWrite={false} />
            </mesh>
            <mesh scale={2.1}>
              <sphereGeometry args={[0.04, 8, 7]} />
              <meshBasicMaterial color="#fef08a" transparent opacity={blink * 0.22} depthWrite={false} />
            </mesh>
          </group>
        );
      })}

      {/* ===== Paket detail putaran ke-50 (visual saja) ===== */}
      {/* 1. Akar membara: bara merambat di akar permukaan sesaat
          sesudah tersulut, berkilau oranye lalu meredup sebelum naik */}
      {sim.trees.map((tr, i) => {
        if (tr.stage !== 'burning' || tr.branchT > 1.6) return null;
        const [tx, tz] = TREE_POS[i] ?? [0, 0];
        const baseY = TREE_Y[i] ?? 0;
        return (
          <group key={`root-ember-${i}`}>
            {[0, 1, 2, 3, 4].map((k) => {
              const a = (k / 5) * Math.PI * 2 + i * 0.7;
              const spread = Math.max(0, Math.min(1, (tr.branchT - k * 0.14) / 0.5));
              const glow = spread * Math.max(0, 1 - Math.max(0, tr.branchT - 0.85) / 0.75);
              if (glow <= 0.02) return null;
              return (
                <group key={`root-${k}`} position={[tx, baseY + 0.055, tz]} rotation={[0, -a, 0]}>
                  <mesh position={[0.42 * spread + 0.12, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.55]}>
                    <cylinderGeometry args={[0.035, 0.055, 0.85 * spread + 0.1, 7]} />
                    <meshBasicMaterial color="#7c2d12" transparent opacity={0.85} depthWrite={false} />
                  </mesh>
                  <mesh position={[0.18 + spread * 0.62, 0.015, 0]} scale={[1.7, 0.5, 1]}>
                    <sphereGeometry args={[0.075, 9, 7]} />
                    <meshBasicMaterial color={k % 2 ? '#fbbf24' : '#f97316'} transparent opacity={glow * (0.65 + Math.sin(sim.phase * 13 + k * 2.1) * 0.3)} depthWrite={false} />
                  </mesh>
                </group>
              );
            })}
          </group>
        );
      })}
      {/* 2. Semburan menundukkan api: lidah api membungkuk menjauhi
          arah air lalu kembali tegak; tetesan memercik jadi uap mungil */}
      {sim.spraying && sim.trees.map((tr, i) => {
        if (tr.stage !== 'burning') return null;
        const [tx, tz] = TREE_POS[i] ?? [0, 0];
        if (Math.hypot(sim.aimX - tx, sim.aimZ - tz) >= SPRAY_EDGE_RADIUS) return null;
        const cy = (TREE_Y[i] ?? 0) + 2.19 * (TREE_SCALE[i] ?? 1.45);
        const bowDir = tx >= sim.aimX ? 1 : -1;
        const bow = Math.sin(Math.min(1, sim.sprayT / 0.4) * Math.PI * 0.5) * (0.55 + Math.sin(sim.phase * 9 + i) * 0.14);
        return (
          <group key={`flame-bow-${i}`}>
            {[0, 1, 2].map((k) => (
              <mesh
                key={`bow-tongue-${k}`}
                position={[tx + bowDir * (0.1 + bow * (0.22 + k * 0.1)), cy - 0.34 + k * 0.13, tz + 0.3]}
                rotation={[0.5 * bow, 0, bowDir * -bow * (0.75 + k * 0.16)]}
                scale={[1, 1 - bow * 0.22, 0.65]}
              >
                <coneGeometry args={[0.12 - k * 0.025, 0.55 - k * 0.09, 8]} />
                <meshBasicMaterial color={k === 2 ? '#fde047' : k === 1 ? '#f97316' : '#dc2626'} transparent opacity={0.78} depthWrite={false} />
              </mesh>
            ))}
            {[0, 1, 2, 3].map((k) => {
              const cyc = (sim.phase * 1.9 + k * 0.25 + i * 0.17) % 1;
              return (
                <mesh
                  key={`bow-steam-${k}`}
                  position={[tx + bowDir * (0.16 + cyc * 0.3), cy - 0.28 + cyc * 0.5, tz + 0.34]}
                  scale={0.05 + cyc * 0.13}
                >
                  <sphereGeometry args={[1, 8, 7]} />
                  <meshStandardMaterial color="#f8fafc" transparent opacity={(1 - cyc) * 0.65} roughness={1} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* 3. Daun hijau tersisa mengerut & menggulung pelan sebelum
          menghitam lalu jatuh dari tajuk yang terbakar */}
      {sim.trees.map((tr, i) => {
        if (tr.stage !== 'burning') return null;
        const [tx, tz] = TREE_POS[i] ?? [0, 0];
        const baseY = TREE_Y[i] ?? 0;
        const cy = baseY + 2.19 * (TREE_SCALE[i] ?? 1.45);
        return [0, 1, 2].map((k) => {
          const cyc = (sim.phase * 0.11 + k * 0.34 + i * 0.23) % 1;
          const curl01 = Math.min(1, cyc / 0.55);
          const fall01 = cyc < 0.62 ? 0 : Math.min(1, (cyc - 0.62) / 0.32);
          const ox = Math.sin(k * 2.8 + i * 1.9) * 0.52;
          const ly = cy + 0.12 - fall01 * fall01 * (cy - baseY - 0.1);
          return (
            <mesh
              key={`curl-leaf-${i}-${k}`}
              position={[tx + ox + wind01 * fall01 * 0.35, ly, tz + 0.3]}
              rotation={[curl01 * 2.4 + fall01 * sim.phase * 1.6, k * 1.7, curl01 * 1.9]}
              scale={[1 - curl01 * 0.55, 1.5 - curl01 * 0.75, 0.4]}
            >
              <coneGeometry args={[0.085, 0.24, 6]} />
              <meshBasicMaterial color={cyc < 0.45 ? '#4d7c0f' : cyc < 0.62 ? '#365314' : '#1c1917'} transparent opacity={cyc > 0.95 ? (1 - cyc) / 0.05 : 0.96} depthWrite={false} />
            </mesh>
          );
        });
      })}
      {/* 4. Kulit gosong mengelupas saat pulih: serpihan jatuh pelan
          ke tanah dan padam dengan asap tipis */}
      {sim.trees.map((tr, i) => {
        if (tr.stage !== 'healthy' || tr.health01 >= 0.99 || tr.health01 <= 0.04) return null;
        const [tx, tz] = TREE_POS[i] ?? [0, 0];
        const baseY = TREE_Y[i] ?? 0;
        const cy = baseY + 2.19 * (TREE_SCALE[i] ?? 1.45);
        return [0, 1, 2].map((k) => {
          const cyc = (sim.phase * 0.17 + k * 0.36 + i * 0.21) % 1;
          const fy = baseY + 0.35 + (1 - cyc) * (cy - baseY - 1.0);
          const landed = cyc > 0.88;
          return (
            <group key={`peel-bark-${i}-${k}`}>
              <mesh
                position={[tx + Math.sin(k * 2.6 + i) * 0.22 + Math.sin(sim.phase * 1.7 + k * 2) * 0.05, landed ? baseY + 0.07 : fy, tz + 0.38]}
                rotation={[sim.phase * 1.4 + k, k * 2.0, sim.phase * 1.1]}
              >
                <boxGeometry args={[0.1, 0.15, 0.025]} />
                <meshBasicMaterial color="#292018" transparent opacity={cyc > 0.96 ? (1 - cyc) / 0.04 : 0.94} depthWrite={false} />
              </mesh>
              {landed && (
                <mesh position={[tx + Math.sin(k * 2.6 + i) * 0.22 + wind01 * (cyc - 0.88) * 1.4, baseY + 0.16 + (cyc - 0.88) * 2.2, tz + 0.38]} scale={0.05 + (cyc - 0.88) * 0.8}>
                  <sphereGeometry args={[1, 8, 7]} />
                  <meshStandardMaterial color="#a8a29e" transparent opacity={(1 - (cyc - 0.88) / 0.12) * 0.5} roughness={1} depthWrite={false} />
                </mesh>
              )}
            </group>
          );
        });
      })}
      {/* 5. Pemanggilan berlapis: boss meniup bara kecil dari mulut
          ke tanah di dekatnya (BUKAN ke pemain); bara membesar lalu
          anak buah bangkit dari bara berasap tipis (spawnFx) */}
      {sim.minionCallT > 0 && (() => {
        const p01 = 1 - sim.minionCallT;
        const sx = sim.minionSpawnX;
        const ex = sx * p01;
        const ez = (BOSS_POS[2] + 1.52) + (-15.5 - (BOSS_POS[2] + 1.52)) * p01;
        return (
          <group>
            {[0, 1, 2, 3].map((k) => {
              const tp = Math.max(0, p01 - k * 0.07);
              return (
                <mesh
                  key={`call-blow-${k}`}
                  position={[sx * tp, 5.12 + (0.18 - 5.12) * tp * tp + Math.sin(tp * Math.PI) * 0.55, (BOSS_POS[2] + 1.52) + (-15.5 - (BOSS_POS[2] + 1.52)) * tp]}
                  scale={1 + p01 * 1.6 - k * 0.18}
                >
                  <sphereGeometry args={[0.085, 9, 7]} />
                  <meshBasicMaterial color={k === 0 ? '#fde047' : '#f97316'} transparent opacity={0.95 - k * 0.2} depthWrite={false} />
                </mesh>
              );
            })}
            {p01 > 0.72 && (
              <group position={[ex, 0.14, ez]}>
                <mesh scale={[1.5, 0.55, 1.2]}>
                  <sphereGeometry args={[0.16 + (p01 - 0.72) * 0.55, 11, 8]} />
                  <meshBasicMaterial color="#ea580c" transparent opacity={0.85} depthWrite={false} />
                </mesh>
                <mesh position={[0, 0.06, 0.05]} scale={[1.3, 0.6, 1]}>
                  <sphereGeometry args={[0.1 + (p01 - 0.72) * 0.35, 10, 8]} />
                  <meshBasicMaterial color="#fde047" transparent opacity={0.95} depthWrite={false} />
                </mesh>
              </group>
            )}
          </group>
        );
      })()}
      {/* 6. Anak buah sangat dekat pemain: uap panas tipis naik dari
          tubuhnya dan mengabur sebentar (visual saja) */}
      {sim.minions.filter((m) => m.dyingT <= 0 && m.z > 0.4).map((m) => (
        <group key={`minion-heatsteam-${m.id}`}>
          {[0, 1, 2, 3].map((k) => {
            const rise = (sim.phase * 1.25 + k * 0.25 + m.id * 0.19) % 1;
            return (
              <mesh
                key={k}
                position={[m.x + Math.sin(k * 2.5 + sim.phase * 3) * (0.16 + rise * 0.3), 1.05 + rise * 1.15, m.z + Math.cos(k * 2.1) * 0.12]}
                scale={0.14 + rise * 0.34}
              >
                <sphereGeometry args={[1, 9, 7]} />
                <meshStandardMaterial color="#fff7ed" transparent opacity={(1 - rise) * 0.42} roughness={1} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      ))}
      {/* 7. Bola air dekat api besar: jejak uap dingin tipis; tetesan
          memercik lebih kecil di tanah basah */}
      {sim.reward && bigFire && (() => {
        const rw = sim.reward;
        const wetBelow = sim.puddles.some((pd) => Math.hypot(pd.x - rw.x, pd.z - rw.z) < pd.r + 0.6);
        return (
          <group>
            {[0, 1, 2, 3, 4].map((k) => {
              const cyc = (sim.phase * 0.8 + k * 0.2) % 1;
              return (
                <mesh
                  key={`reward-coldsteam-${k}`}
                  position={[rw.x + Math.sin(sim.phase * 2 + k * 2.2) * 0.2 + wind01 * cyc * 0.4, 1.05 + cyc * 0.75, rw.z - 0.25 - cyc * 0.5]}
                  scale={0.1 + cyc * 0.22}
                >
                  <sphereGeometry args={[1, 9, 7]} />
                  <meshStandardMaterial color="#e0f2fe" transparent opacity={(1 - cyc) * 0.45} roughness={1} depthWrite={false} />
                </mesh>
              );
            })}
            {wetBelow && [0, 1, 2].map((k) => {
              const cyc = (sim.phase * 1.4 + k * 0.33) % 1;
              return (
                <mesh key={`reward-wetsplash-${k}`} position={[rw.x + Math.sin(k * 2.6) * 0.24, 0.07, rw.z + Math.cos(k * 2.2) * 0.18]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.025 + cyc * 0.07, 0.045 + cyc * 0.075, 16]} />
                  <meshBasicMaterial color="#bae6fd" transparent opacity={(1 - cyc) * 0.8} side={2} depthWrite={false} />
                </mesh>
              );
            })}
          </group>
        );
      })()}
      {/* 9. Jejak kaki Raka: basah mengering bertahap / debu hitam
          gosong memudar */}
      {sim.rakaFootprints.map((f) => {
        const fade = Math.max(0, 1 - f.t / 5);
        return (
          <group key={`raka-foot-${f.id}`}>
            <mesh position={[f.x, 0.055, f.z]} rotation={[-Math.PI / 2, 0, f.side * 0.3]} scale={[0.8, 1.55, 1]}>
              <circleGeometry args={[0.13, 12]} />
              <meshBasicMaterial color={f.kind === 'basah' ? '#164e63' : '#0c0a09'} transparent opacity={fade * (f.kind === 'basah' ? 0.6 : 0.72)} depthWrite={false} />
            </mesh>
            {f.kind === 'gosong' && f.t < 1.4 && [0, 1, 2].map((k) => (
              <mesh key={k} position={[f.x + Math.sin(k * 2.4 + f.id) * 0.12, 0.1 + f.t * 0.16 + k * 0.03, f.z]} scale={0.05 + f.t * 0.07}>
                <sphereGeometry args={[1, 8, 7]} />
                <meshStandardMaterial color="#292524" transparent opacity={(1 - f.t / 1.4) * 0.5} roughness={1} depthWrite={false} />
              </mesh>
            ))}
          </group>
        );
      })}
      {/* 11. Asap beberapa api bergabung jadi awan asap kecil di atas
          arena, melayang pelan memantulkan cahaya oranye dari bawah */}
      {burningCountView >= 2 && (
        <group position={[Math.sin(sim.phase * 0.14) * 0.7 + wind01 * 0.5, 5.55 + Math.sin(sim.phase * 0.4) * 0.14, -11.2]}>
          {[0, 1, 2, 3, 4].map((k) => (
            <mesh key={`arena-smoke-${k}`} position={[(k - 2) * 0.72, Math.sin(k * 2.1 + sim.phase * 0.5) * 0.13, (k % 2) * 0.35 - 0.17]} scale={[1.25, 0.62, 0.9]}>
              <sphereGeometry args={[0.52 + (k % 3) * 0.1, 11, 8]} />
              <meshStandardMaterial color="#57534e" transparent opacity={0.34 + Math.min(0.2, burningCountView * 0.035)} roughness={1} depthWrite={false} />
            </mesh>
          ))}
          {[0, 1, 2, 3].map((k) => (
            <mesh key={`arena-smoke-glow-${k}`} position={[(k - 1.5) * 0.8, -0.3, 0.22]} scale={[1.3, 0.4, 0.7]}>
              <sphereGeometry args={[0.42, 10, 8]} />
              <meshBasicMaterial color="#f97316" transparent opacity={0.16 + Math.max(0, Math.sin(sim.phase * 2.6 + k * 1.8)) * 0.14} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
      <AmbientParticles color="#fdba74" count={30} center={[0, 2.2, -9]} spread={[10, 4, 16]} size={0.04} opacity={0.52} />
      <JuiceLayer />
      {sim.status === 'won' && mode === 'cerita' && (
        <group position={[4.4, 0, 1.2]} scale={0.85}>
          <RambutanTree healthStage={recoveredCount} phase={sim.phase} />
        </group>
      )}
    </group>
  );
};
