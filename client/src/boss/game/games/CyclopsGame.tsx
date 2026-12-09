import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { FirstPersonView } from '../FirstPerson';
import { RakaPlayerRig, THROW_RELEASE_P, throwArmAngle } from '../../assets/characters';
import { BatMonster } from '../../assets/monsters';
import { MiniBat } from '../../../original-assets/monsters/minions/MiniBat';
import { CaveStalactite, CyclopsEyeLaser, LaneBoulder, ThrowableWeapon, THROWABLE_WEAPON_NAMES } from '../../assets/minigames/cyclops';
import type { LaneIndex, ThrowableWeaponType } from '../../assets/minigames/cyclops';
import { CaveCorridorBackground } from '../../assets/backgrounds';
import { RambutanTree } from '../../assets/resources';
import type { GameSceneProps } from '../GameShell';
import type { HudData } from '../Hud';
import { drainEvents } from '../hooks';
import { REF } from '../reference';
import { advanceLaneSlide, advanceRealtime, newLaneSlide, realDt, retargetLaneSlide, type LaneSlide } from '../feel';
import { playSfx } from '../sfx';
import { AmbientParticles, JuiceLayer, SafeFloatingText, emitJuice, emitScreenFx } from '../juice';
import { publishDebug } from '../telemetry';
import { REWARD_COLORS, REWARD_LABELS, grantReward, nextRewardDelay, nextRewardKind, noteRewardSpawn, rewardHudLabel, rewardScoreMultiplier, tickRewards, type RewardKind } from '../reward';
import {
addPower,
bossVisualState,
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

const CFG = gameConfig('bat');
const RAKA_Z = 1.3; // Raka lebih maju ke dalam bingkai (tidak menempel tepi bawah layar)
// Referensi Temple Run/Subway: jalur -2,5/0/+2,5, lari 9 -> 16 unit/dtk
// (+0,3 per 10 detik), baris rintangan tiap 10-14 unit, lompat 0,55 dtk
// setinggi 1,6, meluncur 0,6 dtk, buffer usapan 0,25 dtk, boss diam
// raksasa 32 unit di ujung gua.
const LANE_X = REF.bat.laneX;
const BOSS_Z = RAKA_Z - REF.bat.bossDistance;
const PICKUP_Y = 0.55; // ketinggian konsisten kristal/amunisi di tengah jalur
// Urutan amunisi lempar yang muncul di jalur: senjata pertama yang
// ditemui pemain adalah Kapak Batu, berikutnya bergiliran supaya
// ketiga jenis (kapak/tombak/kristal) semuanya terpakai.
const WEAPON_CYCLE: ThrowableWeaponType[] = ['axe', 'spear', 'crystal'];
const THROW_SECONDS = 0.55; // ancang-ancang + ayun + follow-through
const FLIGHT_SECONDS = 1.0; // senjata meluncur melengkung ke boss
const BOSS_TARGET_Y = 5.4; // tengah badan Bat raksasa di ujung koridor
const AMMO_GLOW: Record<ThrowableWeaponType, string> = {
  axe: '#fbbf24',
  spear: '#4ade80',
  crystal: '#c084fc',
};
// Stalagmit kecil di tepi arena tempat anak buah hinggap sesudah menyerbu.
const MINION_PERCHES: Array<[number, number, number]> = [
  [-3.35, 1.02, -12],
  [3.35, 1.02, -14],
  [-3.35, 1.02, -16.5],
];

/**
 * Bola Hadiah khusus Bat: kunang-kunang bercahaya — orb kecil bersayap
 * bening yang mengepak, berantena, dan berdenyut hangat, sehingga jelas
 * berbeda dari anak buah kelelawar dan dari api/laser.
 */
const BatRewardFirefly: React.FC<{
  kind: RewardKind;
  position: [number, number, number];
  phase: number;
  scale?: number;
  near01?: number;
}> = ({ kind, position, phase, scale = 1, near01 = 0 }) => {
  const color = REWARD_COLORS[kind];
  // Makin dekat ke Raka, kepakan + kedipan kunang-kunang makin cepat.
  const flap = Math.sin(phase * (18 + near01 * 16)) * 0.75;
  const blink = 0.5 + 0.5 * Math.sin(phase * (5 + near01 * 15));
  // Denyut kunang-kunang mengikuti irama cahaya gua (denyut lambat yang
  // sama dengan lumut/kristal dinding), bukan denyut acak sendiri.
  const cavePulse = 0.5 + 0.5 * Math.sin(phase * 2.2);
  const bob = Math.sin(phase * 3.4) * 0.09;
  const sway = Math.sin(phase * 1.7) * 0.16;
  return (
    <group position={[position[0] + sway, position[1] + bob, position[2]]} scale={scale}>
      {/* Sayap bening mengepak cepat di belakang orb */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * 0.3, 0.2, -0.1]}
          rotation={[0.25, side * 0.35, side * (0.55 + flap)]}
          scale={[0.42, 0.17, 0.025]}
        >
          <sphereGeometry args={[1, 14, 10]} />
          <meshBasicMaterial color="#fef9c3" transparent opacity={0.48} depthWrite={false} />
        </mesh>
      ))}
      {/* Orb bercahaya + inti terang */}
      <mesh>
        <sphereGeometry args={[0.27, 20, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.8 + cavePulse * 0.85 + near01 * blink * 1.1} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.02, 0.16]}>
        <sphereGeometry args={[0.13 + Math.sin(phase * 5) * 0.018, 14, 10]} />
        <meshBasicMaterial color="#fffbeb" transparent opacity={0.95} depthWrite={false} />
      </mesh>
      {/* Kepala kecil + antena berujung cahaya */}
      <mesh position={[0, 0.3, 0.1]}>
        <sphereGeometry args={[0.11, 12, 10]} />
        <meshStandardMaterial color="#713f12" roughness={0.7} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={`antenna-${side}`}>
          <mesh position={[side * 0.1, 0.45, 0.1]} rotation={[0, 0, side * -0.55]}>
            <cylinderGeometry args={[0.012, 0.012, 0.26, 6]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
          <mesh position={[side * 0.17, 0.57, 0.1]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshBasicMaterial color="#fde047" transparent opacity={0.9} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {/* Halo denyut + cincin di bawah: penanda hadiah, bukan bahaya */}
      <mesh>
        <sphereGeometry args={[0.4 + cavePulse * 0.1, 18, 14]} />
        <meshBasicMaterial color={color} transparent opacity={0.09 + cavePulse * 0.15 + near01 * blink * 0.18} depthWrite={false} />
      </mesh>
      <mesh position={[0, -0.44, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.26, 0.4, 26]} />
        <meshBasicMaterial color="#fde047" transparent opacity={0.8} side={2} depthWrite={false} />
      </mesh>
      <pointLight color={color} intensity={0.85 + cavePulse * 0.9} distance={2.6} />
    </group>
  );
};

type ObKind = 'boulder' | 'stalactite' | 'weapon' | 'crystal';
interface Ob {
  id: number;
  kind: ObKind;
  lane: LaneIndex;
  z: number;
  weapon: ThrowableWeaponType;
  born: number;
  resolved: boolean;
  swingAge?: number; // putaran 48: ayunan bandul stalaktit sesudah ditundukki
}
interface Proj {
  id: number;
  lane: LaneIndex;
  weapon: ThrowableWeaponType;
  /** Kemajuan terbang 0..1 dari tangan Raka ke boss. */
  flight: number;
  fromX: number;
  fromY: number;
  fromZ: number;
  spearOfLight: boolean;
  hitMinion?: boolean; // proyektil sudah menyenggol satu anak buah (visual)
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
  waveT: number;
  lane: LaneIndex;
  laneX: number;
  slide: LaneSlide; // animasi geser jalur 0,3 dtk easing + lean badan
  lean01: number;
  jumpT: number; // -1 tidak lompat
  rollT: number;
  throwT: number;
  hurtT: number;
  hitFlashT: number;
  scroll: number;
  obs: Ob[];
  projs: Proj[];
  nextRowZ: number;
  rowCount: number;
  nextId: number;
  ammoQueue: ThrowableWeaponType[]; // amunisi sesuai jenisnya, urutan lempar
  weaponSeq: number;
  pendingThrow: { weapon: ThrowableWeaponType; lane: LaneIndex; released: boolean } | null;
  bossReactT: number; // boss berkedip/goyang saat kena lemparan
  autoThrowT: number;
  crystals: number;
  specialT: number; // sisa Lari Kilat
  spearT: number;
  bossLane: LaneIndex;
  // Gimmick boss Bat: bergantian (a) anak buah menyerbu satu jalur,
  // (b) laser menciptakan lubang di lantai satu jalur. Selalu satu
  // jalur saja, telegraf 1,2 detik sebelum aktif.
  gimmickT: number; // hitung mundur gimmick berikutnya
  gimmickNext: 'minion' | 'hole';
  gimmickKind: 'minion' | 'hole' | null;
  gimmickPhase: 'telegraph' | 'active' | null;
  gimmickLane: LaneIndex;
  gimmickZ: number;
  gimmickPhaseT: number;
  gimmickHitDone: boolean;
  holeBeamT: number; // sisa kilatan laser saat lubang tercipta
  holeAge: number; // umur lubang aktif: tepi membara lalu mendingin
  craters: Array<{ lane: LaneIndex; z: number; age: number; dusted?: boolean }>; // kawah lama
  gimmickActiveT: number; // waktu sejak gimmick aktif (kepakan boss)
  quakeT: number;
  message: string;
  messageT: number;
  enrageAnnounced: boolean;
  stepT: number;
  stepAlt: number;
  reward: { kind: RewardKind; lane: LaneIndex; z: number } | null;
  rewardTimer: number;
  firstRewardDone: boolean;
  bufferedJumpT: number; // sisa buffer usapan lompat
  bufferedRollT: number;
  lastRowGap: number; // jarak antar baris rintangan terakhir (telemetri debug)
  // Detail visual saja (tidak mengubah aturan main):
  defeatT: number; // -1 belum; animasi boss kalah sebelum layar hasil
  endReported: boolean;
  minionReturnT: number; // -1 belum; anak buah berputar mengelilingi boss lalu hinggap
  ammoFlashT: number; // kilau senjata baru di tangan Raka
  lastHeldWeapon: ThrowableWeaponType | null;
  laserDimT: number; // mata boss meredup sesudah laser menembak
  dustPuffs: Array<{ x: number; z: number; age: number }>; // debu ujung stalaktit
  bossWingPhase: number; // fase kepakan terintegrasi (pelan saat diam, cepat sebelum menyerang)
  bossWingRate: number; // laju kepakan saat ini (telemetri)
  bossEyeX: number; // -1..1 arah bola mata mengikuti jalur Raka (halus)
  bossHeadYaw: number; // kepala boss menoleh mengikuti jalur Raka (halus)
  hitStreak: number; // lemparan pemain kena beruntun (visual goyah saja)
  bossWobbleT: number; // sisa goyah sesudah 3 kena beruntun
  ammoFx: { weapon: ThrowableWeaponType; age: number; x: number } | null;
  rewardFx: { kind: RewardKind; age: number; x: number } | null;
  rollRecoverT: number; // lompatan kecil pemulihan sesudah bangkit menunduk
  featherTrail: Array<{ x: number; y: number; z: number; age: number; seed: number }>;
  featherSpawnT: number;
  // Detail visual berlapis (visual saja, aturan main tidak berubah):
  hangDebrisT: number; // debu/kerikil jatuh saat boss lepas bergelantungan
  minionSpinT: number[]; // anak buah berputar sekali kena proyektil
  minionFallT: number[]; // -1 belum; anak buah kalah jatuh berasap
  minionHits: number[]; // senggolan proyektil per anak buah (visual)
  shoulderPatT: number; // Raka menepuk debu bahu sesudah menunduk
  staggerT: number; // Raka terhuyung setengah langkah kena serbuan
  footDust: Array<{ x: number; z: number; age: number }>; // debu mungil di kaki
  tauntT: number; // ejekan boss di antara serangan
  tauntCycleT: number; // hitung mundur ejekan berikutnya
  crystalTrail: Array<{ x: number; y: number; z: number; age: number }>;
  crystalTrailSpawnT: number;
  crystalBurstT: number; // ledakan cahaya bintang kristal kena boss
  crystalBurstX: number;
  pocketPatT: number; // tangan menepuk saku saat amunisi habis
  ammoEmptyT: number; // gelembung "..." amunisi habis
  prevAmmoCount: number;
  waveGustT: number; // hembusan angin transisi gelombang
  // Paket detail visual berikutnya (visual saja, aturan main tetap):
  laserSmoke: { lane: LaneIndex; z: number; age: number } | null; // jejak asap jalur laser
  minionScatterT: number; // formasi V menyebar sesaat kena lemparan
  throwFollowT: number; // lengan terulur + badan berputar sesudah melepas
  throwFollowDir: number; // arah jalur lemparan terakhir
  ammoSpinT: number; // senjata baru berputar sekali di tangan
  gustT: number; // hembusan udara saat menunduk melewati stalaktit
  stalactiteDrips: Array<{ x: number; z: number; age: number }>; // tetes ujung stalaktit + percik
  lowHpCycleT: number; // hitung mundur geleng kepala + bulu jatuh (nyawa rendah)
  bossHeadShakeT: number; // sisa gelengan kepala boss nyawa rendah
  waveRingT: number; // cincin debu + kilau mulut gua awal gelombang/serbuan
  serbuanT: number; // pengumuman "SERBUAN DATANG!"
  pebbleShifts: Array<{ x: number; z: number; age: number }>; // kerikil bergeser saat mendarat
  footprints: Array<{ x: number; z: number; age: number; side: number }>; // jejak kaki di debu
  // Paket detail putaran 33 (visual saja):
  pasT: number; // teks "PAS!" sesudah menunduk tepat waktu
  wallHits: Array<{ side: number; age: number; y: number }>; // debu + retak dinding dari serpihan meleset
  waveFlapT: number; // ikon sayap HUD mengepak sekali awal gelombang
  waveExitT: number; // anak buah sisa spiral keluar mulut gua akhir gelombang
  ammoPickupT: number; // Raka berjongkok mengangkat amunisi
  ammoPileFx: { weapon: ThrowableWeaponType; x: number; z: number; age: number } | null;
  lowHpRetreatT: number; // boss nyawa rendah mundur ke langit-langit lalu menukik kembali
  lowHpRetreatCycleT: number;
  // Paket detail putaran 38 (visual saja, aturan main tetap):
  laserSteamT: number; // uap tipis dari mulut boss sesudah laser
  bossCoughT: number; // batuk kecil boss nyawa rendah (kepulan debu mulut)
  bossCoughCycleT: number;
  hitPlusFx: Array<{ x: number; age: number; value: number }>; // angka kecil melayang di titik kena boss
  dustRings: Array<{ x: number; z: number; age: number }>; // cincin debu kaki (menunduk/mendarat)
  bossPerchT: number; // transisi gelombang: boss hinggap di stalagmit merapikan sayap
  heartWingPulseCount: number; // ikon sayap HUD berdenyut tiap Raka kena serangan
  // Paket detail putaran 43 (visual saja, aturan main tetap):
  bossSwoopT: number; // boss menyelinap rendah melintasi gua (busur lebar)
  bossSwoopCycleT: number;
  bossSwoopDir: number;
  wingRipples: Array<{ x: number; age: number; streak: number }>; // riak membran sayap kena lemparan
  ammoSwapT: number; // gaya ganti amunisi: lama dilempar ke atas, baru ditangkap berputar
  ammoSwapFrom: ThrowableWeaponType | null;
  ammoSwapCount: number; // ikon HUD berkedip sekali tiap ganti amunisi
  jumpScratches: Array<{ x: number; z: number; age: number }>; // bekas goresan mendarat
  clutchT: number; // Raka memegangi sisi badan sesudah kena serbuan
  waveLoopT: number; // putaran kemenangan boss antar gelombang
  // Paket detail putaran 48 (visual saja, aturan main tetap):
  hitStarFx: Array<{ x: number; age: number; streak: number }>; // bintang kilau titik kena boss
  doubleLaneT: number; // kibaran kuat sesudah pindah jalur 2x cepat
  lastLaneChangeT: number; // waktu pindah jalur terakhir (deteksi ganda)
  heartShakeT: number; // ikon hati HUD bergetar sebelum hilang
  waveDoneT: number; // pengumuman "GELOMBANG SELESAI!"
  waveArriveT: number; // anak buah baru tiba di awal gelombang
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
  waveT: 0,
  lane: 0,
  laneX: 0,
  slide: newLaneSlide(0),
  lean01: 0,
  jumpT: -1,
  rollT: -1,
  throwT: -1,
  hurtT: 0,
  hitFlashT: 0,
  scroll: 0,
  obs: [],
  projs: [],
  nextRowZ: -24,
  rowCount: 0,
  nextId: 1,
  ammoQueue: [],
  weaponSeq: 0,
  pendingThrow: null,
  bossReactT: 0,
  autoThrowT: 0,
  crystals: 0,
  specialT: 0,
  spearT: 0,
  bossLane: 0,
  gimmickT: 6,
  gimmickNext: 'minion',
  gimmickKind: null,
  gimmickPhase: null,
  gimmickLane: 0,
  gimmickZ: 0,
  gimmickPhaseT: 0,
  gimmickHitDone: false,
  holeBeamT: 0,
  holeAge: 0,
  craters: [],
  gimmickActiveT: 0,
  quakeT: 9,
  message: '',
  messageT: 0,
  enrageAnnounced: false,
  stepT: 0.2,
  stepAlt: 0,
  reward: null,
  rewardTimer: 5.5, // meluncur awal, tiba di pemain +-detik 8
  firstRewardDone: false,
  bufferedJumpT: 0,
  bufferedRollT: 0,
  lastRowGap: 0,
  defeatT: -1,
  endReported: false,
  minionReturnT: -1,
  ammoFlashT: 0,
  lastHeldWeapon: null,
  laserDimT: 0,
  dustPuffs: [],
  bossWingPhase: 0,
  bossWingRate: 0.55,
  bossEyeX: 0,
  bossHeadYaw: 0,
  hitStreak: 0,
  bossWobbleT: 0,
  ammoFx: null,
  rewardFx: null,
  rollRecoverT: 0,
  featherTrail: [],
  featherSpawnT: 0,
  hangDebrisT: 0,
  minionSpinT: [0, 0, 0],
  minionFallT: [-1, -1, -1],
  minionHits: [0, 0, 0],
  shoulderPatT: 0,
  staggerT: 0,
  footDust: [],
  tauntT: 0,
  tauntCycleT: 4.5,
  crystalTrail: [],
  crystalTrailSpawnT: 0,
  crystalBurstT: 0,
  crystalBurstX: 0,
  pocketPatT: 0,
  ammoEmptyT: 0,
  prevAmmoCount: 0,
  waveGustT: 0,
  laserSmoke: null,
  minionScatterT: 0,
  throwFollowT: 0,
  throwFollowDir: 0,
  ammoSpinT: 0,
  gustT: 0,
  stalactiteDrips: [],
  lowHpCycleT: 3.2,
  bossHeadShakeT: 0,
  waveRingT: 0,
  serbuanT: 0,
  pebbleShifts: [],
  footprints: [],
  pasT: 0,
  wallHits: [],
  waveFlapT: 0,
  waveExitT: 0,
  ammoPickupT: 0,
  ammoPileFx: null,
  lowHpRetreatT: 0,
  lowHpRetreatCycleT: 2.6,
  laserSteamT: 0,
  bossCoughT: 0,
  bossCoughCycleT: 2.4,
  hitPlusFx: [],
  dustRings: [],
  bossPerchT: 0,
  heartWingPulseCount: 0,
  bossSwoopT: 0,
  bossSwoopCycleT: 7,
  bossSwoopDir: 1,
  wingRipples: [],
  ammoSwapT: 0,
  ammoSwapFrom: null,
  ammoSwapCount: 0,
  jumpScratches: [],
  clutchT: 0,
  waveLoopT: 0,
  hitStarFx: [],
  doubleLaneT: 0,
  lastLaneChangeT: -9,
  heartShakeT: 0,
  waveDoneT: 0,
  waveArriveT: 0,
});

const randLane = (): LaneIndex => (Math.floor(Math.random() * 3) - 1) as LaneIndex;

// Formasi V kecil anak buah penyerbu: pemimpin di tengah depan, dua
// sayap di belakang kiri-kanan sedikit lebih tinggi. Visual saja.
const MINION_V: Array<[number, number, number]> = [
  [0, 0, 0],
  [-0.85, 0.28, -1.55],
  [0.85, 0.28, -1.55],
];

// Desakan anak buah saat berkumpul: geseran kecil tak serempak.
const telegraphJostle = (phase: number, i: number) =>
  Math.sin(phase * 8.5 + i * 2.45) * 0.1 + Math.sin(phase * 3.7 + i * 4.1) * 0.07;

// Satu baris rintangan menempel kisi 3 jalur: batu berdiri di lantai tengah
// jalur (lompat), stalaktit menggantung di tengah jalur (guling), baris
// ganda selalu menyisakan satu jalur bebas, kristal/amunisi sejajar tengah
// jalur dalam susunan rapi. Pola bergiliran terbaca, bukan acak berserakan.
function makeRow(sim: Sim, z: number, enraged: boolean): Ob[] {
  const row = sim.rowCount;
  sim.rowCount += 1;
  const lane = randLane();
  const mk = (kind: ObKind, l: LaneIndex, dz = 0): Ob => ({
    id: sim.nextId++,
    kind,
    lane: l,
    z: z + dz,
    weapon: kind === 'weapon' ? (WEAPON_CYCLE[sim.weaponSeq++ % WEAPON_CYCLE.length] ?? 'axe') : 'crystal',
    born: sim.t,
    resolved: false,
  });
  // Awal permainan yang adil (20 detik pertama): 10 baris pertama
  // berjarak 14 unit (batas atas referensi, diatur pemanggil), stalaktit
  // pertama baru baris ke-6 (tiba sekitar detik ke-9, setelah 8 detik)
  // dan selalu didahului satu baris kosong penuh, tanpa baris ganda.
  // Baris tidak pernah menutup ketiga jalur: maks 2 jalur terhalang.
  if (row < 10) {
    if (row === 1 || row === 8) return [0, -1.7, -3.4, -5.1].map((dz) => mk('crystal', lane, dz));
    if (row === 3) return [mk('weapon', lane), mk('crystal', lane, -2)];
    if (row === 4) return []; // baris kosong sebelum stalaktit pertama
    if (row === 5 || row === 7) return [mk('stalactite', lane)];
    return [mk('boulder', lane)]; // baris 0, 2, 6, 9: batu rendah (lompat)
  }
  const cycle = row % 6;
  if (cycle === 2) {
    // Deretan kristal rapi di satu jalur.
    return [0, -1.7, -3.4, -5.1].map((dz) => mk('crystal', lane, dz));
  }
  if (cycle === 4) {
    // Amunisi lempar di tengah jalur + kristal di belakangnya.
    return [mk('weapon', lane), mk('crystal', lane, -2)];
  }
  if ((enraged || row >= 17) && cycle === 5) {
    // Baris ganda: dua jalur terhalang, satu jalur bebas selalu tersisa.
    const freeLane = randLane();
    return ([-1, 0, 1] as LaneIndex[])
      .filter((l) => l !== freeLane)
      .map((l, i) => mk(i === 0 ? 'boulder' : 'stalactite', l));
  }
  return [mk(cycle % 2 === 0 ? 'boulder' : 'stalactite', lane)];
}

export const RunnerGame: React.FC<GameSceneProps> = ({ mode, paused, input, recoveredCount, onHud, onEnd }) => {
  const simRef = useRef<Sim | null>(null);
  if (!simRef.current) simRef.current = newSim();
  const sim = simRef.current;
  const [, setTick] = useState(0);
  const hudJson = useRef('');

  useFrame((_, rawDt) => {
    if (!paused) {
      sim.phase += realDt(rawDt);
      if (sim.status === 'playing') advanceRealtime(rawDt, (dt) => { if (sim.status === 'playing') step(dt); });
      else if (sim.status === 'won' && sim.defeatT >= 0 && !sim.endReported) {
        // Animasi boss kalah diputar dulu; layar hasil menyusul.
        sim.defeatT += realDt(rawDt);
        if (sim.defeatT >= 2.6) reportEnd('won');
      }
    }
    setTick((t) => t + 1);
    pushHud();
  });

  function logRows(z: number, gap: number, obs: Ob[]) {
    sim.lastRowGap = gap;
    if (typeof window === 'undefined') return;
    const w = window as unknown as { __kebunRakaBatRows?: Array<Record<string, unknown>> };
    const row = sim.rowCount - 1;
    if (row === 0 || !w.__kebunRakaBatRows) w.__kebunRakaBatRows = [];
    w.__kebunRakaBatRows.push({
      row,
      t: Number(sim.t.toFixed(2)),
      z: Number(z.toFixed(2)),
      gap: Number(gap.toFixed(2)),
      kinds: obs.map((o) => o.kind),
      lanes: obs.map((o) => o.lane),
    });
    if (w.__kebunRakaBatRows.length > 200) w.__kebunRakaBatRows.splice(0, 50);
  }

  function hurt(msg: string, kind?: 'minion') {
    if (sim.specialT > 0) return; // Lari Kilat: kebal rintangan
    if (hitRaka(sim.core, sim.t)) {
      playSfx('hurt');
      emitScreenFx('hurt');
      emitJuice({ x: sim.laneX, y: 1, z: RAKA_Z, kind: 'rock', color: '#fca5a5' });
      sim.hurtT = 0.35;
      sim.heartWingPulseCount += 1; // ikon sayap di samping hati HUD berdenyut sekali
      sim.heartShakeT = 0.75; // putaran 48: hati yang berkurang bergetar sekali sebelum hilang
      if (kind === 'minion') {
        // Terhuyung setengah langkah ke belakang + debu kecil di kaki.
        sim.staggerT = 0.45;
        sim.clutchT = 0.9; // memegangi sisi badan sebentar sambil terhuyung
        sim.footDust.push({ x: sim.laneX, z: RAKA_Z + 0.25, age: 0 });
      }
      sim.hitStreak = 0;
      scoreResetStreak(sim.score);
      sim.message = msg;
      sim.messageT = 2.2;
    }
  }

  // Posisi tangan kanan Raka di dunia mengikuti sudut lengan lempar
  // (rig menghadap -z ke boss; tangan kanan di sisi kiri layar).
  function throwHandPos(armAngle: number): [number, number, number] {
    const jumpY = sim.jumpT >= 0 ? Math.sin(Math.min(1, sim.jumpT) * Math.PI) * (REF.bat.jumpHeight - 0.73) : 0;
    return [
      sim.laneX - 0.37,
      jumpY + 0.82 - 0.42 * Math.cos(armAngle),
      RAKA_Z + 0.42 * Math.sin(armAngle),
    ];
  }

  function logThrow(event: string, weapon: ThrowableWeaponType) {
    if (typeof window === 'undefined') return;
    const w = window as unknown as { __kebunRakaBatThrows?: Array<Record<string, unknown>> };
    if (!w.__kebunRakaBatThrows) w.__kebunRakaBatThrows = [];
    w.__kebunRakaBatThrows.push({ t: Number(sim.t.toFixed(2)), at: Date.now(), event, weapon, lane: sim.lane, score: sim.score.score });
    if (w.__kebunRakaBatThrows.length > 100) w.__kebunRakaBatThrows.splice(0, 40);
  }

  // Ketuk melempar: mulai ancang-ancang dulu — senjata masih di tangan
  // Raka dan baru lepas di titik THROW_RELEASE_P (lihat step), lalu
  // meluncur melengkung ke boss. Jenis senjata yang dilempar persis
  // amunisi yang sedang dipegang (antrean pickup).
  function startThrow() {
    const weapon = sim.ammoQueue.shift();
    if (!weapon) return;
    sim.pendingThrow = { weapon, lane: sim.lane, released: false };
    sim.throwT = 0;
    logThrow('ancang-ancang', weapon);
  }

  function releaseThrow() {
    const pending = sim.pendingThrow;
    if (!pending || pending.released) return;
    pending.released = true;
    playSfx('throw');
    // Tindak lanjut lemparan: lengan tetap terulur sebentar dan badan
    // sedikit berputar mengikuti arah lempar (visual saja).
    sim.throwFollowT = 0.45;
    sim.throwFollowDir = pending.lane;
    const [fromX, fromY, fromZ] = throwHandPos(throwArmAngle(THROW_RELEASE_P));
    sim.projs.push({
      id: sim.nextId++,
      lane: pending.lane,
      weapon: pending.weapon,
      flight: 0,
      fromX,
      fromY,
      fromZ,
      spearOfLight: false,
    });
    logThrow('lepas-dari-tangan', pending.weapon);
  }

  function projPos(p: Proj): [number, number, number] {
    const f = Math.min(1, p.flight);
    const targetX = p.lane * 0.9;
    return [
      p.fromX + (targetX - p.fromX) * f,
      p.fromY + (BOSS_TARGET_Y - p.fromY) * f + Math.sin(f * Math.PI) * 1.5,
      p.fromZ + (BOSS_Z + 1.4 - p.fromZ) * f,
    ];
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
      sim.message = 'Bat MARAH!';
      sim.messageT = 2.6;
    }
    const baseSpeed = Math.min(
      REF.bat.runSpeedMax,
      REF.bat.runSpeedStart + (sim.t / 10) * REF.bat.runSpeedGainPer10s,
    );
    const speed = baseSpeed * (sim.specialT > 0 ? 1.12 : 1) * (sim.core.speedT > 0 ? 1.15 : 1);
    sim.scroll += speed * dt;
    sim.hitFlashT = Math.max(0, sim.hitFlashT - dt);
    sim.hurtT = Math.max(0, sim.hurtT - dt);
    sim.laserDimT = Math.max(0, sim.laserDimT - dt);
    sim.ammoFlashT = Math.max(0, sim.ammoFlashT - dt);
    if (sim.minionReturnT >= 0) {
      // Berputar mengelilingi boss -> hinggap di stalagmit (kaki bergeser,
      // sayap dirapikan) -> kembali ke mulut gua. Visual saja.
      sim.minionReturnT += dt;
      if (sim.minionReturnT > 4.2) sim.minionReturnT = -1;
    }
    // Kepakan boss: berirama pelan saat diam, makin cepat sesaat sebelum
    // menyerang (telegraf / hitung mundur gimmick menipis), lalu melambat.
    const attackSoon01 =
      sim.gimmickPhase === 'telegraph'
        ? 1 - Math.max(0, sim.gimmickPhaseT) / 1.2
        : !sim.gimmickKind && sim.gimmickT < 1.6
          ? 1 - Math.max(0, sim.gimmickT) / 1.6
          : 0;
    sim.bossWingRate =
      sim.defeatT >= 0
        ? 0.25
        : sim.bossWobbleT > 0
          ? 0.35
          : 0.55 + attackSoon01 * 1.25 + (sim.gimmickPhase === 'active' ? 0.45 : 0);
    sim.bossWingPhase += dt * sim.bossWingRate;
    sim.bossWobbleT = Math.max(0, sim.bossWobbleT - dt);
    sim.rollRecoverT = Math.max(0, sim.rollRecoverT - dt);
    // Detail visual berlapis: semua timer hanya menggerakkan efek.
    sim.hangDebrisT = Math.max(0, sim.hangDebrisT - dt);
    sim.shoulderPatT = Math.max(0, sim.shoulderPatT - dt);
    sim.staggerT = Math.max(0, sim.staggerT - dt);
    sim.tauntT = Math.max(0, sim.tauntT - dt);
    sim.crystalBurstT = Math.max(0, sim.crystalBurstT - dt);
    sim.pocketPatT = Math.max(0, sim.pocketPatT - dt);
    sim.ammoEmptyT = Math.max(0, sim.ammoEmptyT - dt);
    sim.waveGustT = Math.max(0, sim.waveGustT - dt);
    sim.minionScatterT = Math.max(0, sim.minionScatterT - dt);
    sim.throwFollowT = Math.max(0, sim.throwFollowT - dt);
    sim.ammoSpinT = Math.max(0, sim.ammoSpinT - dt);
    sim.gustT = Math.max(0, sim.gustT - dt);
    sim.bossHeadShakeT = Math.max(0, sim.bossHeadShakeT - dt);
    sim.waveRingT = Math.max(0, sim.waveRingT - dt);
    sim.serbuanT = Math.max(0, sim.serbuanT - dt);
    sim.pasT = Math.max(0, sim.pasT - dt);
    sim.waveFlapT = Math.max(0, sim.waveFlapT - dt);
    sim.waveExitT = Math.max(0, sim.waveExitT - dt);
    sim.ammoPickupT = Math.max(0, sim.ammoPickupT - dt);
    sim.lowHpRetreatT = Math.max(0, sim.lowHpRetreatT - dt);
    sim.laserSteamT = Math.max(0, sim.laserSteamT - dt);
    sim.bossCoughT = Math.max(0, sim.bossCoughT - dt);
    sim.bossPerchT = Math.max(0, sim.bossPerchT - dt);
    sim.bossSwoopT = Math.max(0, sim.bossSwoopT - dt);
    sim.ammoSwapT = Math.max(0, sim.ammoSwapT - dt);
    sim.clutchT = Math.max(0, sim.clutchT - dt);
    sim.waveLoopT = Math.max(0, sim.waveLoopT - dt);
    sim.doubleLaneT = Math.max(0, sim.doubleLaneT - dt);
    sim.heartShakeT = Math.max(0, sim.heartShakeT - dt);
    sim.waveDoneT = Math.max(0, sim.waveDoneT - dt);
    sim.waveArriveT = Math.max(0, sim.waveArriveT - dt);
    for (const hs of sim.hitStarFx) hs.age += dt;
    sim.hitStarFx = sim.hitStarFx.filter((hs) => hs.age < 0.95);
    for (const r of sim.wingRipples) r.age += dt;
    sim.wingRipples = sim.wingRipples.filter((r) => r.age < 0.9);
    for (const sc of sim.jumpScratches) { sc.age += dt; sc.z += speed * dt; }
    sim.jumpScratches = sim.jumpScratches.filter((sc) => sc.age < 1.4 && sc.z < RAKA_Z + 3);
    // Boss menyelinap rendah sesekali di antara serangan (visual saja,
    // bukan serangan baru): busur lebar melintasi gua lalu kembali.
    if (!sim.gimmickKind && sim.defeatT < 0 && sim.bossPerchT <= 0 && sim.waveGustT <= 0 && sim.waveLoopT <= 0) {
      sim.bossSwoopCycleT -= dt;
      if (sim.bossSwoopCycleT <= 0 && sim.gimmickT > 3.4) {
        sim.bossSwoopCycleT = 9 + Math.random() * 4;
        sim.bossSwoopDir *= -1;
        sim.bossSwoopT = 2.2;
      } else if (sim.bossSwoopCycleT <= 0) sim.bossSwoopCycleT = 0.5;
    }
    for (const fx of sim.hitPlusFx) fx.age += dt;
    sim.hitPlusFx = sim.hitPlusFx.filter((fx) => fx.age < 0.95);
    for (const ring of sim.dustRings) { ring.age += dt; ring.z += speed * dt * 0.35; }
    sim.dustRings = sim.dustRings.filter((ring) => ring.age < 0.65);
    // Nyawa rendah: sesekali batuk kecil (visual saja, timing serangan tetap).
    if (mode === 'cerita' && sim.boss.hp > 0 && sim.boss.hp < CFG.bossMaxHp * 0.35 && !sim.gimmickKind && sim.defeatT < 0) {
      sim.bossCoughCycleT -= dt;
      if (sim.bossCoughCycleT <= 0) {
        sim.bossCoughCycleT = 3.1 + Math.random() * 1.7;
        sim.bossCoughT = 0.8;
      }
    }
    for (const wh of sim.wallHits) wh.age += dt;
    sim.wallHits = sim.wallHits.filter((wh) => wh.age < 2.6);
    if (sim.ammoPileFx) {
      sim.ammoPileFx.age += dt;
      sim.ammoPileFx.z += speed * dt;
      if (sim.ammoPileFx.age > 0.85) sim.ammoPileFx = null;
    }
    // Nyawa rendah: sesekali mundur ke langit-langit lalu menukik
    // kembali di antara serangan (visual saja, timing tetap).
    if (mode === 'cerita' && sim.boss.hp > 0 && sim.boss.hp < CFG.bossMaxHp * 0.35 && !sim.gimmickKind && sim.defeatT < 0) {
      sim.lowHpRetreatCycleT -= dt;
      if (sim.lowHpRetreatCycleT <= 0) {
        sim.lowHpRetreatCycleT = 4.2 + Math.random() * 1.8;
        sim.lowHpRetreatT = 1.7;
      }
    }
    if (sim.laserSmoke) {
      sim.laserSmoke.age += dt;
      sim.laserSmoke.z += speed * dt;
      if (sim.laserSmoke.age > 1.4) sim.laserSmoke = null;
    }
    for (const d of sim.stalactiteDrips) { d.age += dt; d.z += speed * dt; }
    sim.stalactiteDrips = sim.stalactiteDrips.filter((d) => d.age < 0.85);
    for (const pb of sim.pebbleShifts) { pb.age += dt; pb.z += speed * dt; }
    sim.pebbleShifts = sim.pebbleShifts.filter((pb) => pb.age < 0.8);
    for (const fp of sim.footprints) { fp.age += dt; fp.z += speed * dt; }
    sim.footprints = sim.footprints.filter((fp) => fp.age < 3.2 && fp.z < RAKA_Z + 3);
    // Fase nyawa rendah boss: sesekali menggelengkan kepala dan
    // menjatuhkan satu bulu yang melayang turun pelan lalu memudar.
    if (mode === 'cerita' && sim.boss.hp > 0 && sim.boss.hp < CFG.bossMaxHp * 0.35 && sim.defeatT < 0) {
      sim.lowHpCycleT -= dt;
      if (sim.lowHpCycleT <= 0) {
        sim.lowHpCycleT = 3.4 + Math.random() * 1.6;
        sim.bossHeadShakeT = 0.7;
        sim.featherTrail.push({
          x: (Math.random() < 0.5 ? -1 : 1) * (2.2 + Math.random() * 1.4),
          y: 5.6,
          z: BOSS_Z + 2,
          age: 0,
          seed: sim.phase * 3,
        });
      }
    }
    sim.minionSpinT = sim.minionSpinT.map((v) => Math.max(0, v - dt));
    sim.minionFallT = sim.minionFallT.map((v) => (v >= 0 ? v + dt : v));
    for (const d of sim.footDust) { d.age += dt; d.z += speed * dt * 0.35; }
    sim.footDust = sim.footDust.filter((d) => d.age < 0.7);
    for (const c of sim.crystalTrail) c.age += dt;
    sim.crystalTrail = sim.crystalTrail.filter((c) => c.age < 0.5);
    // Ejekan boss di antara serangan (visual saja): sayap terbuka lebar,
    // cincin raungan, anak buah latar berkicau serentak.
    if (!sim.gimmickKind && sim.defeatT < 0) {
      sim.tauntCycleT -= dt;
      if (sim.tauntCycleT <= 0 && sim.gimmickT > 2.4 && sim.waveGustT <= 0) {
        sim.tauntT = 1.6;
        sim.tauntCycleT = 7 + Math.random() * 3;
      } else if (sim.tauntCycleT <= 0) sim.tauntCycleT = 0.4;
    }
    // Amunisi mencapai 0: tepuk saku sekali + gelembung "...".
    const ammoCount = sim.ammoQueue.length + (sim.pendingThrow ? 1 : 0);
    if (sim.prevAmmoCount > 0 && ammoCount === 0) {
      sim.pocketPatT = 0.8;
      sim.ammoEmptyT = 1.5;
    }
    sim.prevAmmoCount = ammoCount;
    if (sim.ammoFx) {
      sim.ammoFx.age += dt;
      if (sim.ammoFx.age > 0.75) sim.ammoFx = null;
    }
    if (sim.rewardFx) {
      sim.rewardFx.age += dt;
      if (sim.rewardFx.age > 1.7) sim.rewardFx = null; // rasi bintang memudar perlahan
    }
    // Bola mata + kepala boss mengikuti jalur Raka dengan gerak pelan;
    // saat telegraf laser, kepala menoleh lebih tegas ke jalur Raka.
    const eyeTarget = Math.max(-1, Math.min(1, sim.laneX / 2.5));
    const eyeK = 1 - Math.exp(-dt * 3.2);
    sim.bossEyeX += (eyeTarget - sim.bossEyeX) * eyeK;
    const laserTelegraph = sim.gimmickKind === 'hole' && sim.gimmickPhase === 'telegraph';
    const yawTarget = eyeTarget * (laserTelegraph ? 0.34 : 0.13);
    sim.bossHeadYaw += (yawTarget - sim.bossHeadYaw) * (1 - Math.exp(-dt * (laserTelegraph ? 4.5 : 2.4)));
    // Jejak bulu anak buah yang menukik: jatuh pelan lalu memudar.
    for (const feather of sim.featherTrail) {
      feather.age += dt;
      feather.y = Math.max(0.12, feather.y - dt * 0.55);
      feather.x += Math.sin(sim.phase * 3 + feather.seed) * dt * 0.22;
      feather.z += speed * dt * 0.32;
    }
    sim.featherTrail = sim.featherTrail.filter((feather) => feather.age < 1.6 && feather.z < RAKA_Z + 2);
    for (const puff of sim.dustPuffs) { puff.age += dt; puff.z += speed * dt; }
    sim.dustPuffs = sim.dustPuffs.filter((puff) => puff.age < 0.9);
    // Senjata baru di tangan (amunisi berganti/terambil): kilau singkat.
    const heldNow = sim.pendingThrow?.weapon ?? sim.ammoQueue[0] ?? null;
    if (heldNow !== sim.lastHeldWeapon) {
      if (heldNow) {
        sim.ammoFlashT = 0.5;
        // Berganti amunisi: amunisi lama dilempar ke atas sebentar,
        // yang baru ditangkap dengan putaran kecil di tangan.
        if (sim.lastHeldWeapon && sim.lastHeldWeapon !== heldNow) {
          sim.ammoSwapT = 0.6;
          sim.ammoSwapFrom = sim.lastHeldWeapon;
          sim.ammoSwapCount += 1;
          sim.ammoSpinT = Math.max(sim.ammoSpinT, 0.45);
        }
        // Berganti amunisi di tengah rantai lemparan: senjata baru
        // berputar sekali di tangan Raka (visual saja).
        if (sim.throwT >= 0 || sim.throwFollowT > 0) sim.ammoSpinT = 0.45;
      }
      sim.lastHeldWeapon = heldNow;
    }
    sim.messageT = Math.max(0, sim.messageT - dt);
    if (sim.messageT === 0) sim.message = '';

    // Kendali jalur, lompat, guling.
    const laneBefore48 = sim.lane;
    if (drainEvents(input.current, ['ArrowLeft', 'KeyA', 'SwipeLeft'])) sim.lane = Math.max(-1, sim.lane - 1) as LaneIndex;
    if (drainEvents(input.current, ['ArrowRight', 'KeyD', 'SwipeRight'])) sim.lane = Math.min(1, sim.lane + 1) as LaneIndex;
    if (sim.lane !== laneBefore48) {
      // Pindah jalur dua kali cepat: rambut/pakaian berkibar lebih kuat.
      if (sim.t - sim.lastLaneChangeT < 0.55) sim.doubleLaneT = 0.7;
      sim.lastLaneChangeT = sim.t;
    }
    // Buffer usapan 0,25 detik: usapan sedikit lebih awal tetap dihitung
    // begitu Raka mendarat / selesai meluncur.
    if (drainEvents(input.current, ['ArrowUp', 'KeyW', 'SwipeUp'])) sim.bufferedJumpT = REF.bat.swipeBufferSeconds;
    if (drainEvents(input.current, ['ArrowDown', 'KeyS', 'SwipeDown'])) sim.bufferedRollT = REF.bat.swipeBufferSeconds;
    sim.bufferedJumpT = Math.max(0, sim.bufferedJumpT - dt);
    sim.bufferedRollT = Math.max(0, sim.bufferedRollT - dt);
    if (sim.bufferedJumpT > 0 && sim.jumpT < 0 && sim.rollT < 0) {
      sim.bufferedJumpT = 0;
      sim.jumpT = 0;
      playSfx('jump');
    }
    if (sim.bufferedRollT > 0 && sim.rollT < 0 && sim.jumpT < 0) {
      sim.bufferedRollT = 0;
      sim.rollT = 0;
      playSfx('roll');
    }
    if (drainEvents(input.current, ['KeyJ', 'Tap'])) {
      if (sim.ammoQueue.length > 0 && sim.throwT < 0) startThrow();
    }
    if (drainEvents(input.current, ['Space', 'KeyQ', 'DoubleTap']) && sim.core.power >= 100 && sim.specialT <= 0) {
      sim.crystals = 0;
      sim.core.power = 0;
      sim.specialT = 5; // Lari Kilat & Hujan Tombak Kristal: 5 detik
      playSfx('special');
      emitScreenFx('special');
      emitJuice({ x: sim.laneX, y: 1.35, z: RAKA_Z, text: 'LARI KILAT!', kind: 'crystal', color: '#e9d5ff' });
      sim.message = 'Lari Kilat & Hujan Tombak Kristal!';
      sim.messageT = 2.4;
    }
    // Geser jalur: animasi meluncur 0,3 dtk easing masuk-keluar dengan
    // badan miring ke arah geser (keputusan rasa pemain, lebih lambat
    // dan terbaca daripada sentakan 0,18 dtk sebelumnya).
    retargetLaneSlide(sim.slide, sim.laneX, LANE_X[sim.lane + 1] ?? 0);
    const slid = advanceLaneSlide(sim.slide, dt);
    sim.laneX = slid.x;
    sim.lean01 = slid.lean01;
    if (sim.jumpT >= 0) {
      sim.jumpT += dt / (sim.core.speedT > 0 ? 0.45 : REF.bat.jumpSeconds);
      if (sim.jumpT >= 1) {
        sim.jumpT = -1;
        // Mendarat: kerikil kecil di lantai bergeser sedikit + debu kaki.
        sim.pebbleShifts.push({ x: sim.laneX, z: RAKA_Z, age: 0 });
        sim.footDust.push({ x: sim.laneX, z: RAKA_Z + 0.2, age: 0 });
        sim.dustRings.push({ x: sim.laneX, z: RAKA_Z + 0.1, age: 0 }); // cincin debu mendarat
        sim.jumpScratches.push({ x: sim.laneX, z: RAKA_Z + 0.15, age: 0 }); // bekas goresan mendarat
      }
    }
    if (sim.rollT >= 0) {
      sim.rollT += dt / (sim.core.speedT > 0 ? 0.48 : REF.bat.slideSeconds);
      if (sim.rollT >= 1) {
        sim.rollT = -1;
        sim.rollRecoverT = 0.34; // bangkit dari menunduk: lompatan kecil pemulihan
      }
    }
    sim.bossReactT = Math.max(0, sim.bossReactT - dt);
    if (sim.throwT >= 0) {
      sim.throwT += dt / THROW_SECONDS;
      if (sim.pendingThrow && !sim.pendingThrow.released && sim.throwT >= THROW_RELEASE_P) releaseThrow();
      if (sim.throwT >= 1) {
        sim.throwT = -1;
        sim.pendingThrow = null;
      }
    }
    const airborne = sim.jumpT >= 0 && Math.sin(Math.min(1, sim.jumpT) * Math.PI) > 0.35;
    const rolling = sim.rollT >= 0;
    // Langkah lari berirama mengikuti kecepatan (senyap saat melompat).
    sim.stepT -= dt;
    if (sim.stepT <= 0) {
      sim.stepT = sim.specialT > 0 ? 0.23 : 0.31;
      sim.stepAlt += 1;
      if (!airborne) {
        playSfx('step', sim.stepAlt);
        // Jejak kaki di debu, bergantian kiri-kanan, memudar beberapa detik.
        if (sim.rollT < 0) {
          // Kepulan debu kecil berirama di kaki yang menapak.
          sim.footDust.push({ x: sim.laneX + (sim.stepAlt % 2 === 0 ? -0.16 : 0.16), z: RAKA_Z + 0.28, age: 0 });
          if (sim.footDust.length > 14) sim.footDust.splice(0, sim.footDust.length - 14);
          sim.footprints.push({
            x: sim.laneX + (sim.stepAlt % 2 === 0 ? -0.14 : 0.14),
            z: RAKA_Z + 0.15,
            age: 0,
            side: sim.stepAlt % 2 === 0 ? -1 : 1,
          });
          if (sim.footprints.length > 26) sim.footprints.splice(0, sim.footprints.length - 26);
        }
      }
    }

    // Boss tetap utuh di tengah ujung koridor; lemparan dari jalur tengah
    // mengenai mata (Critical), jalur samping kena badan.

    // Baris rintangan pada kisi tetap: baris pertama langsung terlihat di
    // z=-10 (tiba +-1,4 dtk), berikutnya berjarak 10-14 unit kepala-ke-
    // kepala. nextRowZ adalah posisi kepala baris berikutnya dan ikut
    // bergerak bersama dunia, jadi jaraknya tidak pernah melar/menyusut.
    if (sim.obs.length === 0 && sim.rowCount === 0) {
      // Dua baris pertama berjarak 14 unit (batas atas referensi).
      for (const z of [-10, -24]) {
        const obs = makeRow(sim, z, enraged);
        sim.obs.push(...obs);
        logRows(z, REF.bat.obstacleRowGapMax, obs);
      }
      sim.nextRowZ = -38;
    }
    sim.nextRowZ += speed * dt;
    if (sim.nextRowZ > -26) {
      // 10 baris pertama selalu berjarak 14 unit; sesudahnya 10-14 unit.
      const gap =
        sim.rowCount <= 10
          ? REF.bat.obstacleRowGapMax
          : REF.bat.obstacleRowGapMin +
            Math.random() * (REF.bat.obstacleRowGapMax - REF.bat.obstacleRowGapMin);
      const obs = makeRow(sim, sim.nextRowZ, enraged);
      sim.obs.push(...obs);
      logRows(sim.nextRowZ, gap, obs);
      sim.nextRowZ -= gap;
    }

    // Gerak & tabrakan rintangan.
    for (const ob of sim.obs) {
      ob.z += speed * dt;
      if (ob.swingAge !== undefined) ob.swingAge += dt;
      if (!ob.resolved && ob.z > RAKA_Z - 0.35 && ob.z < RAKA_Z + 0.45 && Math.abs(sim.laneX - (LANE_X[ob.lane + 1] ?? 0)) < 0.85) {
        ob.resolved = true;
        if (ob.kind === 'weapon') {
          if (sim.ammoQueue.length < 3) sim.ammoQueue.push(ob.weapon);
          playSfx('pickup');
          sim.ammoFx = { weapon: ob.weapon, age: 0, x: LANE_X[ob.lane + 1] ?? 0 };
          sim.ammoPickupT = 0.72; // berjongkok + mengangkat amunisi
          sim.ammoPileFx = {
            weapon: ob.weapon,
            x: (LANE_X[ob.lane + 1] ?? 0) + (ob.lane === 1 ? -0.62 : 0.62),
            z: ob.z + 0.15,
            age: 0,
          };
          emitJuice({
            x: (LANE_X[ob.lane + 1] ?? 0),
            y: 0.95,
            z: RAKA_Z,
            text: `+${THROWABLE_WEAPON_NAMES[ob.weapon].toUpperCase()}`,
            kind: 'gold',
            color: AMMO_GLOW[ob.weapon],
            scale: 0.82,
            duration: 1.05,
          });
          sim.message = `${THROWABLE_WEAPON_NAMES[ob.weapon]} terambil! Ketuk untuk melempar ke Bat.`;
          sim.messageT = 1.6;
        } else if (ob.kind === 'crystal') {
          sim.crystals += 1;
          addPower(sim.core, 20); // kristal +6% Power-Up (skala lambat bersama)
          playSfx('pickup');
          emitJuice({ x: (LANE_X[ob.lane + 1] ?? 0), y: 0.85, z: RAKA_Z, text: `KRISTAL ${Math.min(5, sim.crystals)}/5`, kind: 'crystal', color: '#e9d5ff' });
          if (mode === 'bebas') scoreSuccess(sim.score, 20);
          sim.message =
            sim.crystals >= 5
              ? 'Kristal Energi penuh & tersimpan — ketuk 2x / Spasi untuk Lari Kilat.'
              : `Kristal Energi ${sim.crystals}/5 · tersimpan`;
          sim.messageT = 1.8;
        } else if (ob.kind === 'boulder') {
          if (!airborne) hurt('Menabrak batu rendah! Lompat (▲) untuk melewatinya. -1 Hati');
        } else {
          if (!rolling) hurt('Terkena stalaktit! Guling tunduk (▼) untuk menghindar. -1 Hati');
          else {
            sim.dustPuffs.push({ x: LANE_X[ob.lane + 1] ?? 0, z: ob.z, age: 0 });
            sim.shoulderPatT = 0.6; // berhasil menunduk: tepuk debu bahu sekali
            // Hembusan udara mengibarkan rambut/pakaian; ujung stalaktit
            // meneteskan air yang memercik kecil di lantai (visual saja).
            sim.gustT = 0.65;
            sim.pasT = 0.95; // teks kecil "PAS!" di atas Raka
            sim.dustRings.push({ x: sim.laneX, z: RAKA_Z + 0.1, age: 0 }); // cincin debu kaki saat menunduk
            sim.stalactiteDrips.push({ x: LANE_X[ob.lane + 1] ?? 0, z: ob.z, age: 0 });
            ob.swingAge = 0; // stalaktit berayun pelan seperti bandul lalu berhenti
          }
        }
      }
      if (!ob.resolved && ob.z > RAKA_Z + 0.6) {
        ob.resolved = true;
        if ((ob.kind === 'boulder' || ob.kind === 'stalactite') && mode === 'bebas') {
          scoreSuccess(sim.score, 10); // berhasil menghindari rintangan
        }
      }
    }
    sim.obs = sim.obs.filter((o) => o.z < 5);

    // Bola Hadiah di satu jalur: ambil dengan berlari menabraknya.
    if (!sim.reward) {
      sim.rewardTimer -= dt;
      if (sim.rewardTimer <= 0) {
        // Pertama dijamin jalur tengah agar mudah diambil; berikutnya acak.
        const lane: LaneIndex = sim.firstRewardDone ? randLane() : 0;
        sim.firstRewardDone = true;
        sim.reward = { kind: nextRewardKind(), lane, z: -20 };
        noteRewardSpawn('bat', sim.t);
        sim.message = 'Bola Hadiah di depan — tabrak untuk mengambilnya!';
        sim.messageT = 2.2;
      }
    } else {
      sim.reward.z += speed * dt;
      if (sim.reward.z > RAKA_Z - 0.35 && sim.reward.z < RAKA_Z + 0.5 && Math.abs(sim.laneX - (LANE_X[sim.reward.lane + 1] ?? 0)) < 0.95) {
        sim.rewardFx = { kind: sim.reward.kind, age: 0, x: LANE_X[sim.reward.lane + 1] ?? 0 };
        const resolved = grantReward(sim.core, sim.reward.kind, { x: (LANE_X[sim.reward.lane + 1] ?? 0), y: 1, z: RAKA_Z });
        sim.message = `Bola Hadiah: ${REWARD_LABELS[resolved]}`;
        sim.messageT = 2.2;
        sim.reward = null;
        sim.rewardTimer = nextRewardDelay();
      } else if (sim.reward.z > RAKA_Z + 0.8) {
        sim.reward = null;
        sim.rewardTimer = nextRewardDelay();
      }
    }

    // Lempar hanya saat pemain mengetuk (lihat kendali di atas), supaya
    // pemain bisa memilih jalur tengah untuk Critical Hit.
    // Hujan tombak cahaya selama Lari Kilat.
    if (sim.specialT > 0) {
      sim.specialT = Math.max(0, sim.specialT - dt);
      sim.spearT -= dt;
      if (sim.spearT <= 0) {
        sim.spearT = 0.4;
        // Hujan kristal cahaya juga berangkat dari tangan Raka.
        const [fromX, fromY, fromZ] = throwHandPos(3.55);
        sim.projs.push({
          id: sim.nextId++,
          lane: sim.bossLane,
          weapon: 'crystal',
          flight: 0,
          fromX,
          fromY,
          fromZ,
          spearOfLight: true,
        });
      }
    }

    // Senjata terbang melengkung dari tangan Raka ke badan Bat di
    // ujung koridor; kena = boss berkedip/goyang + angka damage di
    // titik kenanya.
    for (const p of sim.projs) {
      p.flight += dt / FLIGHT_SECONDS;
      // Kristal meninggalkan jejak cahaya samar yang bertahan sejenak.
      if (p.weapon === 'crystal' && p.flight < 1) {
        sim.crystalTrailSpawnT -= dt;
        if (sim.crystalTrailSpawnT <= 0) {
          sim.crystalTrailSpawnT = 0.035;
          const [tx, ty, tz] = projPos(p);
          sim.crystalTrail.push({ x: tx, y: ty, z: tz, age: 0 });
          if (sim.crystalTrail.length > 60) sim.crystalTrail.splice(0, sim.crystalTrail.length - 60);
        }
      }
      // Proyektil menyenggol anak buah penyerbu di udara (visual saja:
      // proyektil tetap melanjutkan ke boss, aturan kena tidak berubah).
      // Kena sekali: berputar + satu bulu jatuh; kena lagi: kalah jatuh.
      if (!p.hitMinion && sim.gimmickKind === 'minion' && sim.gimmickPhase === 'active') {
        const [px, py, pz] = projPos(p);
        for (let i = 0; i < 3; i += 1) {
          if ((sim.minionFallT[i] ?? -1) >= 0) continue;
          const vo = MINION_V[i] ?? MINION_V[0] ?? [0, 0, 0];
          const mx = (LANE_X[sim.gimmickLane + 1] ?? 0) + vo[0];
          const my = 1.05 + vo[1] + Math.sin(sim.phase * 5 + i * 2.2) * 0.28;
          const mz = sim.gimmickZ + vo[2];
          if (Math.abs(px - mx) < 1.05 && Math.abs(py - my) < 1.35 && Math.abs(pz - mz) < 1.15) {
            p.hitMinion = true;
            // Formasi V menyebar sebentar lalu berkumpul lagi.
            sim.minionScatterT = 0.7;
            sim.minionHits[i] = (sim.minionHits[i] ?? 0) + 1;
            sim.featherTrail.push({ x: mx, y: my, z: mz, age: 0, seed: sim.phase * 3 + i * 2.4 });
            if ((sim.minionHits[i] ?? 0) >= 2) sim.minionFallT[i] = 0;
            else sim.minionSpinT[i] = 0.55;
            break;
          }
        }
      }
      if (p.flight >= 1) {
        p.flight = 2; // selesai, dibuang di bawah
        const crit = !p.spearOfLight && p.lane === sim.bossLane;
        playSfx(crit ? 'crit' : 'hit');
        sim.bossReactT = 0.5;
        if (p.weapon === 'crystal') {
          sim.crystalBurstT = 0.55; // ledakan cahaya kecil berbentuk bintang
          sim.crystalBurstX = p.lane * 0.9;
        }
        // Tiga lemparan pemain kena beruntun: boss terhuyung sesaat
        // (sayap terkulai, kepala menggeleng, bulu rontok lebih banyak).
        // Visual saja — tanpa stun, pola serangan tidak berubah.
        if (!p.spearOfLight) {
          sim.hitStreak += 1;
          // Kilau titik kena menumpuk jadi bintang kecil; kena ketiga
          // beruntun membuatnya berkilau lebih terang sesaat.
          sim.hitStarFx.push({ x: p.lane * 0.9, age: 0, streak: Math.min(3, sim.hitStreak) });
          if (sim.hitStarFx.length > 5) sim.hitStarFx.splice(0, sim.hitStarFx.length - 5);
          if (sim.hitStreak >= 3) {
            sim.hitStreak = 0;
            sim.bossWobbleT = 1.15;
            emitJuice({ x: 0, y: BOSS_TARGET_Y + 1.65, z: BOSS_Z + 1.9, text: 'BAT GOYAH!', kind: 'crystal', color: '#fda4af', scale: 0.95, duration: 1.05 });
          }
        }
        sim.hitFlashT = Math.max(sim.hitFlashT, 0.3);
        // Riak kecil di membran sayap menyebar lalu memudar; kena
        // beruntun meninggalkan kilau samar berlapis di tepi sayap.
        if (!p.spearOfLight) {
          sim.wingRipples.push({ x: p.lane * 0.9, age: 0, streak: Math.min(3, sim.hitStreak + 1) });
          if (sim.wingRipples.length > 6) sim.wingRipples.splice(0, sim.wingRipples.length - 6);
        }
        logThrow('kena-boss', p.weapon);
        // Lemparan meleset (visual saja): hanya serpihan yang
        // terdefleksi anak buah penyerbu — serpihan itu tidak kena
        // boss dan menghantam dinding gua (debu + retak samar
        // memudar). Proyektil utama tetap melengkung ke boss sesuai
        // aturan terkunci; damage/skor/timing tidak berubah.
        if (p.hitMinion) sim.wallHits.push({ side: p.lane === 0 ? 1 : p.lane, age: 0, y: BOSS_TARGET_Y + 0.4 });
        const hitX = p.lane * 0.9;
        emitJuice({ x: hitX, y: BOSS_TARGET_Y, z: BOSS_Z + 1.7, kind: 'crystal', color: crit ? '#fde68a' : '#e9d5ff' });
        if (mode === 'cerita') {
          const dmg = p.spearOfLight ? 50 : crit ? 100 : 65;
          sim.hitPlusFx.push({ x: hitX, age: 0, value: -dmg });
          damageBoss(sim.boss, dmg);
          emitJuice({ x: hitX, y: BOSS_TARGET_Y + 0.9, z: BOSS_Z + 1.9, text: crit ? `CRIT -${dmg}` : `-${dmg}`, kind: 'crystal', color: crit ? '#fde68a' : '#e9d5ff' });
          if (crit) {
            sim.message = 'Critical Hit! Lemparan mengenai Bat Besar: 100 HP';
            sim.messageT = 1.8;
          }
        } else {
          const gained = scoreSuccess(sim.score, p.spearOfLight ? 50 : crit ? 100 : 50);
          sim.hitPlusFx.push({ x: hitX, age: 0, value: gained });
          emitJuice({ x: hitX, y: BOSS_TARGET_Y + 0.9, z: BOSS_Z + 1.9, text: crit ? `CRIT +${gained}` : `+${gained}`, kind: 'crystal', color: crit ? '#fde68a' : '#e9d5ff' });
          if (crit) {
            sim.message = 'Critical Hit! Kena Bat Besar!';
            sim.messageT = 1.6;
          }
        }
      }
    }
    sim.projs = sim.projs.filter((p) => p.flight < 2);

    // Gimmick boss Bat (permintaan pemain): bergantian anak buah
    // menyerbu satu jalur dan laser yang menciptakan lubang di lantai
    // satu jalur. Aturan ramah: telegraf 1,2 detik (boss bercahaya +
    // penanda jalur menyala), tidak pernah menutup semua jalur, kena
    // -1 hati dengan masa kebal singkat dari hitRaka.
    sim.holeBeamT = Math.max(0, sim.holeBeamT - dt);
    for (const c of sim.craters) {
      c.z += speed * dt;
      c.age += dt;
      // Raka melewati kawah yang sudah dingin: debu mungil di kakinya.
      if (!c.dusted && c.age > 3 && Math.abs(c.z - RAKA_Z) < 0.45 && Math.abs(sim.laneX - (LANE_X[c.lane + 1] ?? 0)) < 0.85) {
        c.dusted = true;
        sim.footDust.push({ x: sim.laneX, z: RAKA_Z + 0.2, age: 0 });
      }
    }
    sim.craters = sim.craters.filter((c) => c.z < RAKA_Z + 3.5);
    if (!sim.gimmickKind) {
      sim.gimmickT -= dt;
      if (sim.gimmickT <= 0) {
        sim.gimmickKind = sim.gimmickNext;
        sim.gimmickNext = sim.gimmickNext === 'minion' ? 'hole' : 'minion';
        sim.gimmickPhase = 'telegraph';
        sim.gimmickPhaseT = 1.2;
        sim.gimmickLane = randLane();
        sim.gimmickHitDone = false;
        sim.gimmickZ = sim.gimmickKind === 'minion' ? BOSS_Z + 3 : RAKA_Z - 16;
        playSfx('roar');
        if (sim.gimmickKind === 'minion') {
          playSfx('crit'); // kicau anak buah berkumpul
          // Anak buah baru tiba: pekikan boss, cincin debu mengembang
          // dari mulut gua dan mulut gua berkilau samar sebentar.
          sim.waveRingT = 1.25;
        }
        sim.hangDebrisT = 0.95; // boss lepas dari tempat bergelantungan
        sim.tauntT = 0;
        if (sim.gimmickKind === 'minion') {
          sim.minionSpinT = [0, 0, 0];
          sim.minionFallT = [-1, -1, -1];
          sim.minionHits = [0, 0, 0];
        }
        // Pengumuman fase boss: teks pendek, muat utuh di bingkai aman
        // HP/tablet (menyusut/turun baris di HUD bila perlu).
        sim.message =
          sim.gimmickKind === 'minion'
            ? `Serbuan jalur ${sim.gimmickLane + 2} — pindah!`
            : `Laser jalur ${sim.gimmickLane + 2} — hindari!`;
        sim.messageT = 2.2;
      }
    } else if (sim.gimmickPhase === 'telegraph') {
      sim.gimmickPhaseT -= dt;
      if (sim.gimmickPhaseT <= 0) {
        sim.gimmickPhase = 'active';
        sim.gimmickActiveT = 0;
        if (sim.gimmickKind === 'hole') {
          sim.holeBeamT = 0.5;
          // Jejak asap tipis tertinggal di sepanjang jalur tembakan.
          sim.laserSmoke = { lane: sim.gimmickLane, z: sim.gimmickZ, age: 0 };
          sim.laserDimT = 0.9; // jeda visual: mata meredup sesudah menembak
          sim.laserSteamT = 0.95; // uap tipis keluar dari mulut boss sebentar
          sim.holeAge = 0;
          playSfx('laser');
          emitJuice({ x: LANE_X[sim.gimmickLane + 1] ?? 0, y: 0.5, z: sim.gimmickZ, kind: 'rock', color: '#f0abfc' });
        } else {
          playSfx('throw');
          // Pengumuman serbuan (teks bingkai-aman, menyusut otomatis).
          sim.serbuanT = 1.6;
        }
      }
    } else {
      sim.gimmickActiveT += dt;
      sim.holeAge += dt;
      // Aktif: anak buah terbang menyerbu ke arah pemain lebih cepat dari
      // dunia; lubang ikut mengalir bersama lantai menuju pemain.
      sim.gimmickZ += (sim.gimmickKind === 'minion' ? speed + 6.5 : speed) * dt;
      // Anak buah menukik meninggalkan jejak bulu kecil yang jatuh pelan.
      if (sim.gimmickKind === 'minion') {
        sim.featherSpawnT -= dt;
        if (sim.featherSpawnT <= 0) {
          sim.featherSpawnT = 0.13;
          for (let i = 0; i < 3; i += 1) {
            const vo = MINION_V[i] ?? MINION_V[0] ?? [0, 0, 0];
            sim.featherTrail.push({
              x: (LANE_X[sim.gimmickLane + 1] ?? 0) + vo[0],
              y: 0.95 + vo[1] + Math.sin(sim.phase * 5 + i * 2.2) * 0.28,
              z: sim.gimmickZ + vo[2],
              age: 0,
              seed: sim.phase * 3 + i * 2.4,
            });
          }
          if (sim.featherTrail.length > 42) sim.featherTrail.splice(0, sim.featherTrail.length - 42);
        }
      }
      const laneMatch = Math.abs(sim.laneX - (LANE_X[sim.gimmickLane + 1] ?? 0)) < 0.85;
      if (!sim.gimmickHitDone && laneMatch && Math.abs(sim.gimmickZ - RAKA_Z) < 0.45) {
        if (sim.gimmickKind === 'minion') {
          sim.gimmickHitDone = true;
          hurt('Ditabrak kelelawar penyerbu Bat! Pindah jalur untuk menghindar. -1 Hati', 'minion');
        } else if (!airborne) {
          sim.gimmickHitDone = true;
          hurt('Terperosok lubang laser Bat! Hindari atau lompat melewatinya. -1 Hati');
        }
      }
      if (sim.gimmickZ > RAKA_Z + 1.2) {
        // Lubang lama tertinggal sebagai kawah gelap yang mendingin.
        if (sim.gimmickKind === 'hole') {
          sim.craters.push({ lane: sim.gimmickLane, z: sim.gimmickZ, age: sim.holeAge });
        } else {
          // Sesudah menyerbu: berputar mengelilingi boss sekali, lalu
          // kembali hinggap di mulut gua (visual saja).
          sim.minionReturnT = 0;
        }
        sim.gimmickKind = null;
        sim.gimmickPhase = null;
        sim.gimmickT = (enraged ? 6.5 : 8.5) + Math.random() * 3;
      }
    }
    if (enraged) {
      // Hentakan Bat: baris ganda berikutnya datang lebih rapat polanya
      // (tetap pada kisi baris, satu jalur bebas selalu tersisa).
      sim.quakeT -= dt;
      if (sim.quakeT <= 0) {
        sim.quakeT = 9 + Math.random() * 3;
        playSfx('chargedBonk');
        emitJuice({ x: 0, y: 0.5, z: BOSS_Z + 1, kind: 'rock', color: '#d6d3d1' });
        sim.message = 'Bat mengepak keras!';
        sim.messageT = 2;
      }
    }

    // Gelombang mode bebas: naik tiap 25 detik.
    if (free) {
      sim.waveT += dt;
      if (sim.waveT >= 25) {
        sim.waveT = 0;
        const bonus = 150 * sim.wave;
        sim.score.score += bonus * rewardScoreMultiplier(sim.core);
        sim.wave += 1;
        sim.message = `Bonus gelombang +${bonus}!`;
        sim.messageT = 2.6;
        playSfx('wave');
        emitJuice({ x: sim.laneX, y: 1.7, z: RAKA_Z - 1, text: `GELOMBANG ${sim.wave}`, kind: 'crystal', color: '#fef08a' });
        sim.waveGustT = 1.5; // boss mengepak sekali, angin meniup debu lantai
        playSfx('roar'); // pekikan boss di awal gelombang
        sim.waveRingT = 1.25; // cincin debu + kilau mulut gua
        sim.waveFlapT = 0.95; // ikon sayap HUD mengepak sekali
        sim.waveExitT = 1.9; // anak buah sisa spiral keluar mulut gua
        sim.bossPerchT = 2.1; // boss hinggap di stalagmit merapikan sayap, lalu lepas landas
        sim.waveLoopT = 2.4; // putaran kemenangan melingkar + pekikan gema lembut
        sim.waveDoneT = 1.8; // pengumuman "GELOMBANG SELESAI!" di antara gelombang
        sim.waveArriveT = 1.7; // anak buah baru tiba: kepakan keras + debu mulut gua
        sim.tauntT = 0;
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
      sim.defeatT = 0;
      sim.message = 'Bat Besar kalah!';
      sim.messageT = 2.6;
      return; // reportEnd dipanggil sesudah animasi kalah selesai
    }
    reportEnd(kind);
  }

  function reportEnd(kind: 'won' | 'lost') {
    if (sim.endReported) return;
    sim.endReported = true;
    const free = mode === 'bebas';
    onEnd({
      gameId: 'bat',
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

  function flipSmoothTelemetry(s2: Sim) {
    return !s2.gimmickKind && s2.gimmickT >= 1.2 && s2.defeatT < 0;
  }

  function pushHud() {
    const ahead = sim.obs
      .filter((o) => (o.kind === 'boulder' || o.kind === 'stalactite') && o.z < RAKA_Z + 0.6)
      .sort((a, b) => b.z - a.z);
    const nearest = ahead[0];
    const rowObs = nearest ? ahead.filter((o) => Math.abs(o.z - nearest.z) < 0.6) : [];
    const next = nearest ? ahead.find((o) => o.z < nearest.z - 0.6) : undefined;
    publishDebug('bat', sim.t, [
      `Status Raka: ${sim.jumpT >= 0 ? `LOMPAT (${sim.jumpT.toFixed(2)})` : sim.rollT >= 0 ? `MENUNDUK/guling (${sim.rollT.toFixed(2)})` : 'lari'} · jalur ${sim.lane + 2} · amunisi ${sim.ammoQueue.map((w) => THROWABLE_WEAPON_NAMES[w]).join(', ') || 'kosong'}`,
      nearest
        ? `Baris rintangan terdekat: ${rowObs.map((o) => `${o.kind} jalur ${o.lane + 2}`).join(' + ')} · jarak ${(RAKA_Z - nearest.z).toFixed(1)} unit · Jarak antar baris: ${sim.lastRowGap > 0 ? `${sim.lastRowGap.toFixed(1)} unit` : '—'}`
        : `Baris rintangan terdekat: — · Jarak antar baris: ${sim.lastRowGap > 0 ? `${sim.lastRowGap.toFixed(1)} unit` : '—'}`,
      next ? `Baris berikutnya: ${next.kind} jalur ${next.lane + 2} · jarak ${(RAKA_Z - next.z).toFixed(1)} unit` : 'Baris berikutnya: —',
      sim.reward ? `Bola Hadiah aktif: jalur ${sim.reward.lane + 2} · jarak ${(RAKA_Z - sim.reward.z).toFixed(1)} unit` : 'Bola Hadiah aktif: —',
      sim.gimmickKind
        ? `Gimmick boss: ${sim.gimmickKind === 'minion' ? 'anak buah menyerbu' : 'laser lubang'} jalur ${sim.gimmickLane + 2} · ${sim.gimmickPhase === 'telegraph' ? `telegraf sisa ${sim.gimmickPhaseT.toFixed(2)} dtk` : `aktif z=${sim.gimmickZ.toFixed(1)}`}`
        : `Gimmick boss: berikutnya ${sim.gimmickNext === 'minion' ? 'anak buah' : 'laser lubang'} dalam ${Math.max(0, sim.gimmickT).toFixed(1)} dtk`,
    ]);
    // Telemetri verifikasi probe: keadaan lari + rintangan yang mendekat.
    if (typeof window !== 'undefined') {
      (window as unknown as { __kebunRakaBatState?: unknown }).__kebunRakaBatState = {
        t: Number(sim.t.toFixed(2)),
        hearts: sim.core.hearts,
        lane: sim.lane,
        status: sim.status,
        wave: sim.wave,
        obs: sim.obs
          .filter((o) => o.kind === 'boulder' || o.kind === 'stalactite')
          .map((o) => ({ kind: o.kind, lane: o.lane, z: Number(o.z.toFixed(2)) })),
        ammo: [...sim.ammoQueue],
        throwT: Number(sim.throwT.toFixed(2)),
        pendingThrow: sim.pendingThrow ? { ...sim.pendingThrow } : null,
        projs: sim.projs.map((pr) => ({ weapon: pr.weapon, flight: Number(pr.flight.toFixed(2)), lane: pr.lane })),
        weaponPickups: sim.obs
          .filter((o) => o.kind === 'weapon')
          .map((o) => ({ weapon: o.weapon, lane: o.lane, z: Number(o.z.toFixed(2)) })),
        reward: sim.reward ? { lane: sim.reward.lane, z: Number(sim.reward.z.toFixed(2)) } : null,
        bossHp: sim.boss.hp,
        lowHp: mode === 'cerita' && sim.boss.hp > 0 && sim.boss.hp < CFG.bossMaxHp * 0.35,
        defeatT: Number(sim.defeatT.toFixed(2)),
        minionReturnT: Number(sim.minionReturnT.toFixed(2)),
        bossWingRate: Number(sim.bossWingRate.toFixed(2)),
        bossEyeX: Number(sim.bossEyeX.toFixed(2)),
        bossHeadYaw: Number(sim.bossHeadYaw.toFixed(2)),
        hitStreak: sim.hitStreak,
        bossWobbleT: Number(sim.bossWobbleT.toFixed(2)),
        featherTrail: sim.featherTrail.length,
        rewardStyle: 'kunang-kunang',
        lowHeartPulse: sim.core.hearts === 1 && sim.status === 'playing',
        laserAimLine:
          sim.gimmickKind === 'hole' && sim.gimmickPhase === 'telegraph' && sim.gimmickPhaseT <= 0.28,
        detailFx: {
          hangDebrisT: Number(sim.hangDebrisT.toFixed(2)),
          tauntT: Number(sim.tauntT.toFixed(2)),
          waveGustT: Number(sim.waveGustT.toFixed(2)),
          ammoEmptyT: Number(sim.ammoEmptyT.toFixed(2)),
          shoulderPatT: Number(sim.shoulderPatT.toFixed(2)),
          staggerT: Number(sim.staggerT.toFixed(2)),
          crystalTrail: sim.crystalTrail.length,
          crystalBurstT: Number(sim.crystalBurstT.toFixed(2)),
          minionSpinT: sim.minionSpinT.map((v) => Number(v.toFixed(2))),
          minionFallT: sim.minionFallT.map((v) => Number(v.toFixed(2))),
          minionHits: [...sim.minionHits],
          footDust: sim.footDust.length,
          laserSmoke: sim.laserSmoke !== null,
          minionScatterT: Number(sim.minionScatterT.toFixed(2)),
          throwFollowT: Number(sim.throwFollowT.toFixed(2)),
          ammoSpinT: Number(sim.ammoSpinT.toFixed(2)),
          gustT: Number(sim.gustT.toFixed(2)),
          stalactiteDrips: sim.stalactiteDrips.length,
          bossHeadShakeT: Number(sim.bossHeadShakeT.toFixed(2)),
          waveRingT: Number(sim.waveRingT.toFixed(2)),
          serbuanT: Number(sim.serbuanT.toFixed(2)),
          pebbleShifts: sim.pebbleShifts.length,
          footprints: sim.footprints.length,
          pasT: Number(sim.pasT.toFixed(2)),
          wallHits: sim.wallHits.length,
          waveFlapT: Number(sim.waveFlapT.toFixed(2)),
          waveExitT: Number(sim.waveExitT.toFixed(2)),
          ammoPickupT: Number(sim.ammoPickupT.toFixed(2)),
          ammoPileFx: sim.ammoPileFx !== null,
          lowHpRetreatT: Number(sim.lowHpRetreatT.toFixed(2)),
          laserSteamT: Number(sim.laserSteamT.toFixed(2)),
          bossCoughT: Number(sim.bossCoughT.toFixed(2)),
          hitPlusFx: sim.hitPlusFx.length,
          dustRings: sim.dustRings.length,
          bossPerchT: Number(sim.bossPerchT.toFixed(2)),
          heartWingPulseCount: sim.heartWingPulseCount,
          rewardOrbit: sim.reward !== null && sim.reward.z > -3.6 && sim.reward.z < -0.35,
          bossFloorShadow: true,
          bossEars: true,
          minionDarkEyes: sim.gimmickKind === 'minion' && sim.gimmickPhase === 'telegraph',
          bossSwoopT: Number(sim.bossSwoopT.toFixed(2)),
          scoutLane: sim.gimmickKind === 'minion' && sim.gimmickPhase === 'telegraph' ? sim.gimmickLane : null,
          wingRipples: sim.wingRipples.length,
          ammoSwapT: Number(sim.ammoSwapT.toFixed(2)),
          ammoSwapCount: sim.ammoSwapCount,
          jumpScratches: sim.jumpScratches.length,
          clutchT: Number(sim.clutchT.toFixed(2)),
          waveLoopT: Number(sim.waveLoopT.toFixed(2)),
          laserWarn: sim.gimmickKind === 'hole' && sim.gimmickPhase === 'telegraph' && sim.gimmickPhaseT <= 0.55,
          round48: {
            hitStars: sim.hitStarFx.length,
            doubleLaneT: Number(sim.doubleLaneT.toFixed(2)),
            heartShakeT: Number(sim.heartShakeT.toFixed(2)),
            waveDoneT: Number(sim.waveDoneT.toFixed(2)),
            waveArriveT: Number(sim.waveArriveT.toFixed(2)),
            roarDust: sim.gimmickKind === 'minion' && sim.gimmickPhase === 'telegraph',
            bossHanging: flipSmoothTelemetry(sim),
          },
          rewardPerch: sim.reward !== null && sim.reward.z > -0.35 && sim.reward.z < 0.75,
        },
      };
    }
    const free = mode === 'bebas';
    const hud: HudData = {
      mode,
      bossName: CFG.boss,
      bossHp: sim.boss.hp,
      bossMaxHp: CFG.bossMaxHp,
      hearts: sim.core.hearts,
      invulnerable: isInvulnerable(sim.core, sim.t),
      power: sim.core.power,
      specialLabel: 'Jurus: Lari Kilat Kristal',
      score: sim.score.score,
      multiplier: Math.min(5, 1 + Math.floor(sim.score.streak / 4)),
      streak: sim.score.streak,
      wave: sim.wave,
      elapsed: Math.floor(sim.t),
      rewardLabel: rewardHudLabel(sim.core),
      ammoIcon: (() => {
        const held = sim.pendingThrow?.weapon ?? sim.ammoQueue[0];
        const next = sim.pendingThrow ? sim.ammoQueue[0] : sim.ammoQueue[1];
        return held
          ? {
              kind: held,
              label: THROWABLE_WEAPON_NAMES[held],
              count: sim.ammoQueue.length + (sim.pendingThrow ? 1 : 0),
              nextKind: next ?? ('none' as const),
              nextLabel: next ? THROWABLE_WEAPON_NAMES[next] : undefined,
              swapPulse: sim.ammoSwapCount,
            }
          : { kind: 'none' as const, label: 'Amunisi', count: 0, nextKind: 'none' as const, swapPulse: sim.ammoSwapCount };
      })(),
      lowHeartPulse: sim.core.hearts === 1 && sim.status === 'playing',
      batHeartWingPulse: sim.heartWingPulseCount,
      compactMessage: true,
      message: sim.message,
      subInfo: free
        ? `Kristal ${Math.min(5, Math.round(sim.core.power / 20))}/5 tersimpan • Hindari rintangan +10`
        : 'Lempar jalur tengah = Critical 100 HP • Lainnya 65 HP',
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
    attacking: sim.gimmickKind !== null,
  });
  const scrollOffset = sim.scroll % 6;
  // Boss diam bergelantungan terbalik di atap; saat telegraf ia berputar
  // turun melayang tegak untuk menyerang, lalu kembali bergelantungan.
  const flip01 =
    sim.gimmickPhase === 'telegraph'
      ? Math.max(0, Math.min(1, sim.gimmickPhaseT / 1.2))
      : sim.gimmickPhase === 'active'
        ? 0
        : sim.gimmickT < 1.2
          ? Math.max(0, Math.min(1, (1.2 - sim.gimmickT) / 1.2))
          : 1;
  const flipSmoothRaw = flip01 * flip01 * (3 - 2 * flip01);
  // Fase nyawa rendah boss (visual saja): <35% HP di mode cerita.
  const lowHp = mode === 'cerita' && sim.boss.hp > 0 && sim.boss.hp < CFG.bossMaxHp * 0.35;
  const defeat01 = sim.defeatT >= 0 ? Math.min(1, sim.defeatT / 2.6) : 0;
  const defeatEase = defeat01 * defeat01 * (3 - 2 * defeat01);
  // Saat kalah boss berputar tegak lalu melayang turun ke lantai.
  const flipSmoothBase = sim.defeatT >= 0 ? flipSmoothRaw * Math.max(0, 1 - sim.defeatT / 1.0) : flipSmoothRaw;
  const defeatDrop = defeatEase * 3.3;
  const defeatShrink = sim.defeatT > 2.0 ? Math.max(0.06, 1 - ((sim.defeatT - 2.0) / 0.6) * 0.94) : 1;
  const throwStep = sim.throwT >= 0 ? Math.sin(Math.min(1, sim.throwT) * Math.PI) * 0.3 : 0;
  // Di antara serangan boss melayang pelan mengikuti angka delapan kecil
  // di ujung gua (x = sin, y = sin 2x), mereda saat menyerang/kalah agar
  // boss raksasa selalu utuh di bingkai aman.
  const figureEight01 = sim.defeatT >= 0 ? 0 : sim.gimmickKind ? 0.18 : 1;
  const figureEightX = Math.sin(sim.phase * 0.55) * 0.3 * figureEight01;
  const figureEightY = Math.sin(sim.phase * 1.1) * 0.15 * figureEight01;
  // Goyah sesudah 3 kena beruntun: amplop meluruh, tanpa stun.
  const wobble01 = sim.bossWobbleT > 0 ? Math.min(1, sim.bossWobbleT / 1.15) : 0;
  const wobbleTilt = Math.sin(sim.phase * 13) * 0.11 * wobble01;
  const wobbleDip = -Math.sin(wobble01 * Math.PI) * 0.22;
  // Telegraf laser: bidikan mengunci 0..1 selama telegraf; garis bidik
  // tipis hanya muncul pada sepersekian detik terakhir.
  const laserLock01 =
    sim.gimmickKind === 'hole' && sim.gimmickPhase === 'telegraph'
      ? 1 - Math.max(0, sim.gimmickPhaseT) / 1.2
      : 0;
  const laserAimLine01 =
    sim.gimmickKind === 'hole' && sim.gimmickPhase === 'telegraph' && sim.gimmickPhaseT <= 0.28
      ? 0.35 + (1 - Math.max(0, sim.gimmickPhaseT) / 0.28) * 0.65
      : 0;
  const recoverHop =
    sim.rollRecoverT > 0 ? Math.sin((1 - sim.rollRecoverT / 0.34) * Math.PI) * 0.17 : 0;
  // Mundur ke langit-langit (nyawa rendah): naik + menjauh lalu menukik
  // kembali; amplop sinus, boss tetap utuh di bingkai aman.
  const retreat01 = sim.lowHpRetreatT > 0 ? Math.sin((1 - sim.lowHpRetreatT / 1.7) * Math.PI) : 0;
  // Transisi gelombang: boss hinggap sebentar (menurun) di stalagmit.
  const perch01 = sim.bossPerchT > 0 ? Math.sin(Math.min(1, Math.max(0, 1 - sim.bossPerchT / 2.1)) * Math.PI) : 0;
  const bossDive01 =
    sim.gimmickPhase === 'telegraph'
      ? Math.sin((1 - Math.max(0, sim.gimmickPhaseT) / 1.2) * Math.PI)
      : sim.gimmickPhase === 'active' && sim.gimmickActiveT < 0.6
        ? Math.sin((sim.gimmickActiveT / 0.6) * Math.PI)
        : retreat01;
  // Putaran 43: boss menyelinap rendah dalam busur lebar (visual saja)
  // dan putaran kemenangan antar gelombang. Keduanya membuat boss
  // berputar tegak dari posisi bergelantungan lalu kembali.
  const swoopP = sim.bossSwoopT > 0 ? 1 - sim.bossSwoopT / 2.2 : 0;
  const swoopEnv = sim.bossSwoopT > 0 ? Math.sin(swoopP * Math.PI) : 0;
  const swoopX = sim.bossSwoopDir * Math.sin(swoopP * Math.PI) * 1.45;
  const loopP = sim.waveLoopT > 0 ? 1 - sim.waveLoopT / 2.4 : 0;
  const loopEnv = sim.waveLoopT > 0 ? Math.sin(loopP * Math.PI) : 0;
  const loopX = Math.sin(loopP * Math.PI * 2) * 1.2 * loopEnv;
  const loopY = ((1 - Math.cos(loopP * Math.PI * 2)) / 2) * 0.85 * loopEnv;
  const flipSmooth = flipSmoothBase * (1 - Math.max(swoopEnv, loopEnv) * 0.92);

  return (
    <group>
      <group position={[0, 0, scrollOffset]} scale={[1, 1.55, 1]}>
        <CaveCorridorBackground phase={sim.phase} segmentCount={7} />
      </group>
      {/* Bayangan sayap boss di lantai ujung gua: mengikuti gerak
          terbang boss; membesar sebentar saat boss menukik. */}
      {sim.defeatT < 0 && (
        <group position={[figureEightX + swoopX + loopX, 0.04, BOSS_Z + 3.1 - retreat01 * 0.8 + swoopEnv * 1.1]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1 + bossDive01 * 0.45, 1.5 + bossDive01 * 0.5, 1]}>
            <circleGeometry args={[1.55, 26]} />
            <meshBasicMaterial color="#09090b" transparent opacity={0.34 + bossDive01 * 0.2} depthWrite={false} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={`boss-floor-wing-${side}`}
              position={[side * (2.1 + Math.sin(sim.bossWingPhase * 6.28) * 0.35), 0.012, Math.sin(sim.bossWingPhase * 6.28 + side) * 0.3]}
              rotation={[-Math.PI / 2, 0, side * (0.5 + Math.sin(sim.bossWingPhase * 6.28) * 0.22)]}
              scale={[(1.9 + bossDive01 * 0.7), 0.62 + bossDive01 * 0.25, 1]}
            >
              <circleGeometry args={[1, 20]} />
              <meshBasicMaterial color="#09090b" transparent opacity={0.3 + bossDive01 * 0.18} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
      {/* Menyelinap rendah: jejak angin tipis + debu lantai mengikuti busur */}
      {sim.bossSwoopT > 0 && (
        <group>
          {[1, 2, 3, 4].map((k) => {
            const tp = Math.max(0, swoopP - k * 0.055);
            const tx = sim.bossSwoopDir * Math.sin(tp * Math.PI) * 1.45;
            const ty = 4.4 - Math.sin(tp * Math.PI) * 1.5;
            return (
              <mesh key={`swoop-wind-${k}`} position={[tx, ty, BOSS_Z + 2.2 + Math.sin(tp * Math.PI) * 1.2]} rotation={[0, 0, sim.bossSwoopDir * 0.35]}>
                <boxGeometry args={[1.15 - k * 0.16, 0.045, 0.045]} />
                <meshBasicMaterial color="#e0f2fe" transparent opacity={0.4 * swoopEnv * (1 - k * 0.18)} depthWrite={false} />
              </mesh>
            );
          })}
          {[0, 1, 2, 3, 4].map((k) => {
            const dp = Math.max(0, swoopP - k * 0.045);
            const dx = sim.bossSwoopDir * Math.sin(dp * Math.PI) * 1.45 + (k - 2) * 0.55;
            return (
              <mesh key={`swoop-dust-${k}`} position={[dx, 0.16 + k * 0.05, BOSS_Z + 4.3 + Math.sin(dp * Math.PI) * 1.0]} scale={0.22 + k * 0.13}>
                <sphereGeometry args={[1, 9, 7]} />
                <meshBasicMaterial color="#d6d3d1" transparent opacity={0.34 * swoopEnv * (1 - k * 0.16)} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      )}
      {/* Putaran kemenangan: sayap terbentang lebar + cincin pekikan gema */}
      {sim.waveLoopT > 0 && (
        <group>
          {[-1, 1].map((side) => (
            <mesh
              key={`loop-wing-${side}`}
              position={[loopX + side * 3.15, 5.35 + loopY + Math.sin(sim.phase * 3.2) * 0.14, BOSS_Z + 1.1]}
              rotation={[0, 0, side * (0.18 + Math.sin(sim.phase * 3.2) * 0.1)]}
              scale={[2.15 * loopEnv + 0.01, 0.52, 0.07]}
            >
              <sphereGeometry args={[1, 16, 10]} />
              <meshBasicMaterial color="#4c1d95" transparent opacity={0.4 * loopEnv} depthWrite={false} />
            </mesh>
          ))}
          {[0, 1].map((k) => {
            const ep = Math.min(1, Math.max(0, loopP * 1.5 - k * 0.28));
            return ep > 0 ? (
              <mesh key={`loop-echo-${k}`} position={[loopX, 4.75 + loopY, BOSS_Z + 2.1 + ep * 2.2]}>
                <torusGeometry args={[0.45 + ep * 2.3, 0.035, 8, 36]} />
                <meshBasicMaterial color="#fda4af" transparent opacity={0.5 * (1 - ep) * loopEnv} depthWrite={false} />
              </mesh>
            ) : null;
          })}
        </group>
      )}
      {/* Gugusan kristal langit-langit di atas boss: berdenyut mengikuti
          irama kepakan; berkilau lebih terang saat boss menyerang. */}
      {sim.defeatT < 0 &&
        ([[-2.3, 8.05, 0.3], [-1.45, 8.35, 0.42], [-0.55, 8.15, 0.3], [0.35, 8.45, 0.5], [1.25, 8.2, 0.34], [2.15, 8.05, 0.28]] as Array<[number, number, number]>).map(([cx, cy, cs], i) => {
          const pulse = 0.5 + 0.5 * Math.sin(sim.bossWingPhase * Math.PI * 2 + i * 0.85);
          const attackGlow = sim.gimmickKind ? 1 : 0;
          return (
            <group key={`ceil-crystal-${i}`} position={[cx, cy, BOSS_Z + 1.2]}>
              <mesh rotation={[0.35, i * 1.3, 0.25]} scale={[1, 1.7, 1]}>
                <octahedronGeometry args={[cs * (0.9 + pulse * 0.16), 0]} />
                <meshStandardMaterial color="#a78bfa" emissive="#8b5cf6" emissiveIntensity={0.45 + pulse * 0.9 + attackGlow * 1.5} roughness={0.2} />
              </mesh>
              <mesh scale={[cs * 2.1, cs * 2.7, cs * 2.1]}>
                <sphereGeometry args={[1, 12, 9]} />
                <meshBasicMaterial color="#c4b5fd" transparent opacity={0.07 + pulse * 0.1 + attackGlow * 0.16} depthWrite={false} />
              </mesh>
            </group>
          );
        })}
      {/* Riak membran sayap tiap lemparan kena; kena beruntun berlapis
          kilau samar di tepi sayap. */}
      {sim.wingRipples.map((r, i) => {
        const p01 = r.age / 0.9;
        const side = r.x >= 0 ? 1 : -1;
        const wx = side * (2.35 + Math.abs(r.x) * 0.5) * (1 - flipSmooth * 2) + swoopX + loopX;
        const wy = 5.55 + flipSmooth * 0.35 - swoopEnv * 1.1 + loopY;
        return (
          <group key={`wing-ripple-${i}`} position={[wx, wy, BOSS_Z + 1.65]}>
            {[0, 1].map((ring) => {
              const rp = Math.min(1, Math.max(0, p01 * 1.35 - ring * 0.3));
              return rp > 0 ? (
                <mesh key={ring} scale={[1.35, 0.72, 1]}>
                  <ringGeometry args={[0.14 + rp * 0.95, 0.2 + rp * 0.95, 30]} />
                  <meshBasicMaterial color="#e9d5ff" transparent opacity={0.65 * (1 - rp) * (1 - ring * 0.35)} side={2} depthWrite={false} />
                </mesh>
              ) : null;
            })}
            {r.streak >= 2 &&
              [0, 1, 2].map((layer) => (
                <mesh
                  key={`edge-glow-${layer}`}
                  position={[side * (0.85 + layer * 0.34) * (1 - flipSmooth * 2), 0.42 - layer * 0.3, -0.04]}
                  rotation={[0, 0, side * (0.5 + layer * 0.22)]}
                  scale={[0.75, 0.11, 0.04]}
                >
                  <sphereGeometry args={[1, 12, 8]} />
                  <meshBasicMaterial color="#f0abfc" transparent opacity={0.34 * (1 - p01) * Math.min(1, r.streak / 3) * (1 - layer * 0.25)} depthWrite={false} />
                </mesh>
              ))}
          </group>
        );
      })}
      {/* Boss raksasa sebagai latar hidup di ujung koridor */}
      <group
        position={[
          figureEightX + swoopX + loopX + Math.sin(sim.phase * 30) * 0.18 * Math.min(1, sim.bossReactT / 0.5),
          flipSmooth * 11.44 - defeatDrop + figureEightY + wobbleDip + retreat01 * 1.05 - perch01 * 0.55 - swoopEnv * 1.25 + loopY +
            (sim.gimmickKind === 'minion' && sim.gimmickPhase === 'telegraph'
              ? Math.abs(Math.sin((1 - Math.max(0, sim.gimmickPhaseT) / 1.2) * Math.PI * 2)) * 0.22
              : 0),
          -retreat01 * 1.6 + swoopEnv * 1.3 + Math.sin(loopP * Math.PI * 2) * 0.7 * loopEnv,
        ]}
        rotation={[
          0,
          sim.bossReactT > 0 ? Math.sin(sim.phase * 24) * 0.14 * Math.min(1, sim.bossReactT / 0.5) : 0,
          flipSmooth * Math.PI +
            Math.sin(sim.phase * 26) * 0.03 * Math.min(1, sim.bossReactT / 0.5) +
            flipSmooth * Math.sin(sim.phase * 1.4) * 0.04 +
            wobbleTilt +
            sim.bossSwoopDir * swoopEnv * 0.32 + Math.cos(loopP * Math.PI * 2) * 0.28 * loopEnv +
            defeatEase * 0.14,
        ]}
        scale={[
          (sim.gimmickKind === 'minion' && sim.gimmickPhase === 'telegraph'
            ? 1 + Math.sin((1 - Math.max(0, sim.gimmickPhaseT) / 1.2) * Math.PI * 4) * 0.07
            : sim.gimmickPhase === 'active' && sim.gimmickActiveT < 0.45
              ? 0.93 + (sim.gimmickActiveT / 0.45) * 0.07
              : 1) *
            (1 - flipSmooth * 0.1) * (1 - defeatEase * 0.2) * defeatShrink,
          defeatShrink,
          defeatShrink,
        ]}
      >
      <BatMonster
        position={[0, 1.1, BOSS_Z]}
        rotationY={
          (sim.bossHeadYaw +
            Math.sin(sim.phase * 16) * 0.16 * wobble01 +
            // Nyawa rendah: sesekali menggelengkan kepala.
            (sim.bossHeadShakeT > 0
              ? Math.sin(sim.phase * 22) * 0.2 * (sim.bossHeadShakeT / 0.7)
              : 0)) *
          (1 - flipSmooth * 2)
        }
        phase={sim.bossWingPhase}
        scale={4.6}
        combatState={sim.bossReactT > 0 ? 'hit' : free ? (sim.gimmickKind !== null ? 'attack' : 'idle') : visual}
        enrageIntensity={free ? (sim.wave >= 3 ? 0.8 : 0) : enrageIntensity(sim.boss)}
        isFriendly={sim.status === 'won' && sim.defeatT > 2.4}
      />
      {/* Telinga boss: menunjuk ke jalur Raka saat Raka pindah jalur;
          bergetar sebentar sebelum memerintah serbuan (telegraf
          tambahan, timing serangan tetap). */}
      {[-1, 1].map((side) => {
        const earTremble =
          sim.gimmickKind === 'minion' && sim.gimmickPhase === 'telegraph'
            ? Math.sin(sim.phase * 42 + side * 2) * 0.09 * (1 - Math.max(0, sim.gimmickPhaseT) / 1.2)
            : 0;
        return (
          <group
            key={`boss-ear-${side}`}
            position={[side * 0.58, 7.62, BOSS_Z + 0.55]}
            rotation={[0, 0, side * -0.28 + sim.bossEyeX * 0.42 * (1 - flipSmooth * 2) + earTremble]}
          >
            <mesh position={[0, 0.42, 0]} scale={[0.34, 1, 0.16]}>
              <coneGeometry args={[0.42, 1.05, 10]} />
              <meshStandardMaterial color="#312e81" roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.36, 0.09]} scale={[0.18, 0.72, 0.08]}>
              <coneGeometry args={[0.34, 0.9, 8]} />
              <meshBasicMaterial color="#f9a8d4" transparent opacity={0.85} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* Bola mata boss bergerak pelan mengikuti jalur Raka; saat
          telegraf laser mata menyala makin terang seiring bidikan
          mengunci ke jalur Raka. */}
      {[-0.42, 0.42].map((ex, i) => (
        <group key={`boss-eye-${i}`}>
          {laserLock01 > 0 && (
            <mesh position={[ex, 7.22, BOSS_Z + 1.3]}>
              <sphereGeometry args={[0.17 + laserLock01 * 0.15, 14, 10]} />
              <meshBasicMaterial
                color="#f0abfc"
                transparent
                opacity={0.3 + laserLock01 * 0.62}
                depthWrite={false}
              />
            </mesh>
          )}
          <mesh
            position={[
              ex + sim.bossEyeX * 0.14 * (1 - flipSmooth * 2),
              7.22,
              BOSS_Z + 1.42,
            ]}
          >
            <sphereGeometry args={[0.075, 10, 8]} />
            <meshBasicMaterial color={laserLock01 > 0 ? '#fdf4ff' : '#1e1b4b'} transparent opacity={0.92} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {/* Sesaat sebelum memerintah serbuan: mata boss menyipit dan
          menyala; sesudah perintah (aktif) mata kembali rileks. */}
      {sim.gimmickKind === 'minion' &&
        sim.gimmickPhase === 'telegraph' &&
        [-0.42, 0.42].map((ex, i) => {
          const cmd01 = 1 - Math.max(0, sim.gimmickPhaseT) / 1.2;
          return (
            <mesh
              key={`cmd-eye-${i}`}
              position={[ex + sim.bossEyeX * 0.14 * (1 - flipSmooth * 2), 7.22, BOSS_Z + 1.38]}
              scale={[1.5, 0.38, 0.6]}
            >
              <sphereGeometry args={[0.16 + cmd01 * 0.07, 12, 10]} />
              <meshBasicMaterial
                color="#fb7185"
                transparent
                opacity={0.35 + cmd01 * 0.6}
                depthWrite={false}
              />
            </mesh>
          );
        })}
      {/* Goyah: sayap terkulai sebentar di sisi badan */}
      {wobble01 > 0 &&
        [-1, 1].map((side) => (
          <mesh
            key={`wobble-droop-${side}`}
            position={[side * 3.05, 4.55 - (1 - wobble01) * 0.2, BOSS_Z + 0.18]}
            rotation={[0, 0, side * (0.62 + Math.sin(sim.phase * 11 + side) * 0.12)]}
            scale={[1.95, 0.4, 0.08]}
          >
            <sphereGeometry args={[1, 14, 10]} />
            <meshBasicMaterial color="#312e81" transparent opacity={wobble01 * 0.42} depthWrite={false} />
          </mesh>
        ))}
      {/* Fase nyawa rendah (visual saja): sobekan tepi sayap, mata
          menyala lebih terang, dada terengah cepat, kepakan lebih lebar
          saat menyerang. Koordinat mengikuti badan boss asli. */}
      {lowHp && (
        <group>
          {[-1, 1].map((side) =>
            [2.3, 3.4, 4.5].map((wx, k) => (
              <mesh
                key={`tear-${side}-${k}`}
                position={[side * wx, 4.95 - k * 0.14, BOSS_Z + 0.35]}
                rotation={[0, 0, side * (0.5 + Math.sin(sim.phase * 9 + k * 1.8 + side) * 0.22)]}
                scale={[0.09, 0.42 + k * 0.08, 0.03]}
              >
                <coneGeometry args={[1, 1, 5]} />
                <meshBasicMaterial color="#c7d2fe" transparent opacity={0.75} depthWrite={false} />
              </mesh>
            )),
          )}
          {[-0.42, 0.42].map((ex, i) => (
            <mesh key={`loweye-${i}`} position={[ex, 7.22, BOSS_Z + 1.32]}>
              <sphereGeometry args={[0.17 + Math.sin(sim.phase * 7) * 0.03, 12, 10]} />
              <meshBasicMaterial color="#fb7185" transparent opacity={0.85} depthWrite={false} />
            </mesh>
          ))}
          <mesh
            position={[0, 5.45, BOSS_Z + 1.18]}
            scale={[0.88 + Math.sin(sim.phase * 7.5) * 0.13, 0.72 + Math.sin(sim.phase * 7.5) * 0.1, 0.34]}
          >
            <sphereGeometry args={[1, 16, 12]} />
            <meshBasicMaterial color="#4338ca" transparent opacity={0.5} depthWrite={false} />
          </mesh>
          {/* Tepi sayap berkilau samar di fase nyawa rendah */}
          {[-1, 1].map((side) => (
            <mesh
              key={`wingedge-${side}`}
              position={[side * 4.55, 5.85 + Math.sin(sim.phase * 6.5 + side) * 0.3, BOSS_Z + 0.22]}
              rotation={[0, 0, side * (0.42 + Math.sin(sim.phase * 6.5) * 0.18)]}
              scale={[1.65, 0.09, 0.05]}
            >
              <sphereGeometry args={[1, 14, 8]} />
              <meshBasicMaterial
                color="#fda4af"
                transparent
                opacity={0.32 + Math.sin(sim.phase * 5.2 + side * 2) * 0.16}
                depthWrite={false}
              />
            </mesh>
          ))}
          {/* Tepi sobekan sayap berkilau samar di titik-titik sobeknya */}
          {[-1, 1].map((side) =>
            [2.3, 3.4, 4.5].map((wx, k) => (
              <mesh
                key={`tear-glint-${side}-${k}`}
                position={[side * wx, 4.78 - k * 0.14 + Math.sin(sim.phase * 9 + k * 1.8 + side) * 0.06, BOSS_Z + 0.42]}
                rotation={[sim.phase * 3 + k, sim.phase * 2, 0]}
              >
                <octahedronGeometry args={[0.055 + Math.sin(sim.phase * 6 + k * 2 + side) * 0.02, 0]} />
                <meshBasicMaterial color="#fda4af" transparent opacity={0.55 + Math.sin(sim.phase * 6 + k * 2 + side) * 0.35} depthWrite={false} />
              </mesh>
            )),
          )}
          {sim.gimmickKind !== null &&
            [-1, 1].map((side) => (
              <mesh
                key={`wideflap-${side}`}
                position={[side * 3.7, 5.7 + Math.sin(sim.phase * 6.5) * 0.55, BOSS_Z + 0.1]}
                rotation={[0, 0, side * (0.25 + Math.sin(sim.phase * 6.5) * 0.4)]}
                scale={[1.9, 0.5, 0.08]}
              >
                <sphereGeometry args={[1, 14, 10]} />
                <meshBasicMaterial color="#7c3aed" transparent opacity={0.22} depthWrite={false} />
              </mesh>
            ))}
          {/* Urat membran sayap berkilau samar di fase nyawa rendah */}
          {[-1, 1].map((side) =>
            [0, 1, 2, 3].map((k) => (
              <mesh
                key={`wing-vein-${side}-${k}`}
                position={[side * (2.15 + k * 0.62), 5.62 - k * 0.17 + Math.sin(sim.phase * 6.5 + side) * 0.14, BOSS_Z + 0.48]}
                rotation={[0, 0, side * (0.62 - k * 0.13)]}
                scale={[0.72, 0.028, 0.03]}
              >
                <sphereGeometry args={[1, 10, 7]} />
                <meshBasicMaterial
                  color="#fb7185"
                  transparent
                  opacity={0.2 + Math.max(0, Math.sin(sim.phase * 4.6 + k * 1.4 + side * 2)) * 0.42}
                  depthWrite={false}
                />
              </mesh>
            )),
          )}
          {/* Terengah: lidah pendek terjulur sesekali (visual saja) */}
          {(() => {
            const cyc = sim.t % 4.2;
            const env = cyc < 1.05 ? Math.sin((cyc / 1.05) * Math.PI) : 0;
            return env > 0.03 ? (
              <group>
                <mesh position={[0, 4.58 - env * 0.1, BOSS_Z + 1.92]} rotation={[0.55 + Math.sin(sim.phase * 9) * 0.08, 0, 0]} scale={[0.55, 1, 0.28]}>
                  <coneGeometry args={[0.17, 0.52 * env + 0.08, 9]} />
                  <meshStandardMaterial color="#f472b6" roughness={0.55} transparent opacity={0.95 * env} />
                </mesh>
                {[0, 1].map((k) => (
                  <mesh key={`pant-${k}`} position={[(k - 0.5) * 0.34, 4.42 - env * 0.16, BOSS_Z + 2.15 + env * 0.25]} scale={0.09 + env * 0.17}>
                    <sphereGeometry args={[1, 9, 7]} />
                    <meshBasicMaterial color="#e7e5e4" transparent opacity={0.32 * env} depthWrite={false} />
                  </mesh>
                ))}
              </group>
            ) : null;
          })()}
        </group>
      )}
      {/* Nyawa rendah di antara serangan: sayap terkulai sebentar */}
      {lowHp && !sim.gimmickKind && sim.defeatT < 0 &&
        [-1, 1].map((side) => (
          <mesh
            key={`lowhp-droop-${side}`}
            position={[side * 3.0, 4.35 + Math.sin(sim.phase * 2.2 + side) * 0.08, BOSS_Z + 0.18]}
            rotation={[0, 0, side * (0.78 + Math.sin(sim.phase * 3.1 + side) * 0.07)]}
            scale={[1.85, 0.38, 0.08]}
          >
            <sphereGeometry args={[1, 14, 10]} />
            <meshBasicMaterial color="#312e81" transparent opacity={0.4} depthWrite={false} />
          </mesh>
        ))}
      {/* Nyawa rendah: batuk kecil, kepulan debu dari mulut (visual saja) */}
      {lowHp && sim.bossCoughT > 0 &&
        [0, 1, 2, 3].map((k) => {
          const p01 = 1 - sim.bossCoughT / 0.8;
          const local = Math.min(1, Math.max(0, p01 * 1.35 - k * 0.1));
          return local > 0 ? (
            <mesh
              key={`boss-cough-${k}`}
              position={[
                figureEightX + (k - 1.5) * 0.14 * local,
                4.72 + figureEightY - Math.sin(local * Math.PI) * 0.12 + local * 0.18,
                BOSS_Z + 2.0 + local * 0.8,
              ]}
              scale={0.11 + local * 0.3}
            >
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial color="#d6d3d1" transparent opacity={0.4 * (1 - local)} roughness={1} depthWrite={false} />
            </mesh>
          ) : null;
        })}
      {/* Boss kalah: mata meredup bertahap + sayap terkulai */}
      {sim.defeatT >= 0 && (
        <group>
          {[-0.42, 0.42].map((ex, i) => (
            <mesh key={`dimeye-${i}`} position={[ex, 7.22, BOSS_Z + 1.34]}>
              <sphereGeometry args={[0.2, 12, 10]} />
              <meshBasicMaterial color="#0f172a" transparent opacity={defeatEase * 0.88} depthWrite={false} />
            </mesh>
          ))}
          {[-1, 1].map((side) => (
            <mesh
              key={`droop-${side}`}
              position={[side * 3.1, 4.6 - defeatEase * 0.5, BOSS_Z + 0.15]}
              rotation={[0, 0, side * (0.55 + defeatEase * 0.45)]}
              scale={[2.0, 0.42, 0.08]}
            >
              <sphereGeometry args={[1, 14, 10]} />
              <meshBasicMaterial color="#312e81" transparent opacity={defeatEase * 0.4} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
      {sim.bossReactT > 0 && (
        <mesh position={[0, BOSS_TARGET_Y, BOSS_Z + 1.2]}>
          <sphereGeometry args={[2.3, 18, 14]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.3 * Math.min(1, sim.bossReactT / 0.5)} depthWrite={false} />
        </mesh>
      )}
      </group>
      {/* Boss kalah menghilang: kepulan asap tipis + percikan bulu kecil */}
      {sim.defeatT >= 0 && (
        <group>
          {[0, 1, 2, 3, 4].map((k) => {
            const cyc = (sim.defeatT * 0.55 + k * 0.21) % 1;
            return (
              <mesh
                key={`defeatsmoke-${k}`}
                position={[Math.sin(k * 2.3) * 1.5, 4.6 - defeatDrop + cyc * 1.5, BOSS_Z + 1.6]}
                scale={0.55 + cyc * 1.15}
              >
                <sphereGeometry args={[1, 12, 10]} />
                <meshStandardMaterial
                  color="#a8a29e"
                  transparent
                  opacity={0.34 * (1 - cyc) * Math.min(1, Math.max(0, (sim.defeatT - 1.1) / 0.7))}
                  roughness={1}
                  depthWrite={false}
                />
              </mesh>
            );
          })}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
            const fall = Math.min(1, Math.max(0, (sim.defeatT - k * 0.12) / 1.9));
            return (
              <mesh
                key={`feather-${k}`}
                position={[
                  Math.sin(k * 2.7 + sim.phase * 1.6) * (0.8 + fall * 1.6),
                  6.1 - fall * 5.2,
                  BOSS_Z + 1.8,
                ]}
                rotation={[sim.phase * 2 + k, 0, k * 1.3]}
                scale={[1, 0.4, 0.18]}
              >
                <sphereGeometry args={[0.16, 8, 6]} />
                <meshBasicMaterial color="#3b0764" transparent opacity={0.9 * (1 - defeat01 * 0.55)} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      )}
      {/* Tempat boss bergelantungan: lingkaran bayangan samar di
          langit-langit tepat di atasnya; saat lepas landas untuk
          menyerang, debu dan 2-3 kerikil kecil jatuh lalu memudar. */}
      {flipSmooth > 0.55 && sim.defeatT < 0 && (
        <group position={[figureEightX, 6.62, BOSS_Z + 0.7]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[2.15, 30]} />
            <meshBasicMaterial color="#09090b" transparent opacity={0.34 * flipSmooth} side={2} depthWrite={false} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
            <ringGeometry args={[2.15, 2.42, 30]} />
            <meshBasicMaterial color="#1c1917" transparent opacity={0.5 * flipSmooth} side={2} depthWrite={false} />
          </mesh>
        </group>
      )}
      {sim.hangDebrisT > 0 && (
        <group>
          {[0, 1, 2, 3, 4, 5].map((k) => {
            const p01 = 1 - sim.hangDebrisT / 0.95;
            const fall = Math.min(1, Math.max(0, p01 * 1.25 - k * 0.07));
            return (
              <mesh
                key={`hangdust-${k}`}
                position={[Math.sin(k * 2.4) * 1.25, 6.55 - fall * fall * 2.6, BOSS_Z + 0.7 + Math.cos(k * 1.9) * 0.8]}
                scale={0.09 + fall * 0.22}
              >
                <sphereGeometry args={[1, 9, 7]} />
                <meshBasicMaterial color="#d6d3d1" transparent opacity={0.42 * (1 - p01)} depthWrite={false} />
              </mesh>
            );
          })}
          {[0, 1, 2].map((k) => {
            const p01 = 1 - sim.hangDebrisT / 0.95;
            const fall = Math.min(1, Math.max(0, p01 * 1.35 - k * 0.12));
            return (
              <mesh
                key={`hangpebble-${k}`}
                position={[(k - 1) * 0.85, 6.5 - fall * fall * 3.4, BOSS_Z + 0.9 + k * 0.35]}
                rotation={[sim.phase * 5 + k, 0, k * 1.7]}
              >
                <dodecahedronGeometry args={[0.11, 0]} />
                <meshStandardMaterial color="#78716c" roughness={1} transparent opacity={1 - p01 * 0.85} />
              </mesh>
            );
          })}
        </group>
      )}
      {/* Mata menyala samar saat bergelantungan terbalik */}
      {flipSmooth > 0.7 &&
        [-0.38, 0.38].map((ex, i) => (
          <mesh key={i} position={[ex, 6.35, BOSS_Z + 1.7]}>
            <sphereGeometry args={[0.11, 10, 8]} />
            <meshBasicMaterial color="#f43f5e" transparent opacity={0.55 + Math.sin(sim.phase * 3) * 0.2} depthWrite={false} />
          </mesh>
        ))}
      {/* Boss diam bergelantungan: ekor bergoyang pelan; sesekali kaki
          belakang menggaruk sayapnya sekali (visual saja). */}
      {flipSmooth > 0.7 && sim.defeatT < 0 && (() => {
        const scratchCyc = sim.t % 9;
        const scratch = scratchCyc < 1.25 ? Math.sin((scratchCyc / 1.25) * Math.PI) : 0;
        return (
          <group>
            {[0, 1, 2].map((k) => (
              <mesh
                key={`hang-tail-${k}`}
                position={[
                  figureEightX + Math.sin(sim.phase * 1.7 - k * 0.65) * (0.1 + k * 0.13),
                  6.28 - k * 0.3,
                  BOSS_Z + 1.15,
                ]}
                rotation={[0.25, 0, Math.sin(sim.phase * 1.7 - k * 0.65) * 0.4]}
                scale={[0.55 - k * 0.1, 1, 0.22]}
              >
                <coneGeometry args={[0.17, 0.42, 8]} />
                <meshStandardMaterial color="#312e81" roughness={0.9} transparent opacity={0.92 * flipSmooth} />
              </mesh>
            ))}
            {scratch > 0.03 && (
              <group>
                <mesh
                  position={[figureEightX + 1.55 - scratch * 0.35, 5.95 + Math.sin(sim.phase * 17) * 0.09 * scratch, BOSS_Z + 1.35]}
                  rotation={[0.3, 0, -0.95 + Math.sin(sim.phase * 17) * 0.3 * scratch]}
                >
                  <cylinderGeometry args={[0.07, 0.09, 0.85, 8]} />
                  <meshStandardMaterial color="#312e81" roughness={0.9} transparent opacity={0.95 * scratch} />
                </mesh>
                <mesh position={[figureEightX + 1.95 - scratch * 0.3, 6.28 + Math.sin(sim.phase * 17) * 0.07 * scratch, BOSS_Z + 1.4]}>
                  <sphereGeometry args={[0.13, 9, 8]} />
                  <meshStandardMaterial color="#4a044e" roughness={0.85} transparent opacity={0.95 * scratch} />
                </mesh>
                <mesh
                  position={[figureEightX + 2.35, 6.05, BOSS_Z + 1.2]}
                  rotation={[0, 0, 0.45 + Math.sin(sim.phase * 17) * 0.05 * scratch]}
                  scale={[1.15, 0.34, 0.07]}
                >
                  <sphereGeometry args={[1, 12, 9]} />
                  <meshBasicMaterial color="#4c1d95" transparent opacity={0.4 * scratch} depthWrite={false} />
                </mesh>
              </group>
            )}
          </group>
        );
      })()}
      {/* Raungan: mulut membuka + cincin suara mengembang */}
      {sim.gimmickKind === 'minion' && sim.gimmickPhase === 'telegraph' && (
        <group>
          <mesh position={[0, 4.75, BOSS_Z + 1.75]} scale={[1, 1.25, 0.35]}>
            <sphereGeometry args={[0.42, 16, 12]} />
            <meshBasicMaterial color="#450a0a" />
          </mesh>
          {[0, 1].map((k) => {
            const cyc = (sim.phase * 1.1 + k * 0.5) % 1;
            return (
              <mesh key={k} position={[0, 4.9, BOSS_Z + 2 + cyc * 1.6]}>
                <torusGeometry args={[0.5 + cyc * 1.5, 0.035, 8, 36]} />
                <meshBasicMaterial color="#fda4af" transparent opacity={0.6 * (1 - cyc)} depthWrite={false} />
              </mesh>
            );
          })}
          {/* Raungan mengguncang gua: debu halus jatuh dari langit-langit
              seperti hujan tipis sesaat di sekitar boss. */}
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => {
            const cyc = (sim.phase * 0.85 + k * 0.19) % 1;
            return (
              <mesh
                key={`roar-dust-rain-${k}`}
                position={[Math.sin(k * 2.39) * 2.9, 6.45 - cyc * cyc * 3.9, BOSS_Z + 1.1 + ((k * 37) % 5) * 0.55]}
                scale={[0.035, 0.09 + cyc * 0.05, 0.035]}
              >
                <sphereGeometry args={[1, 7, 6]} />
                <meshBasicMaterial color="#e7e5e4" transparent opacity={0.55 * Math.sin(cyc * Math.PI)} depthWrite={false} />
              </mesh>
            );
          })}
          {/* Stalaktit kecil di dekat boss bergetar halus sebentar. */}
          {[-2.85, -1.85, 1.85, 2.85].map((sx, i) => (
            <group
              key={`roar-stalactite-${i}`}
              position={[sx, 6.6, BOSS_Z + 1.35]}
              rotation={[Math.sin(sim.phase * 46 + i * 2.1) * 0.018, 0, Math.sin(sim.phase * 52 + i * 1.7) * 0.028]}
            >
              <mesh position={[0, -0.42, 0]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[0.2, 0.85, 7]} />
                <meshStandardMaterial color="#44403c" roughness={1} />
              </mesh>
            </group>
          ))}
        </group>
      )}
      {/* Ejekan di antara serangan / kepakan transisi gelombang: kedua
          sayap terbuka lebar sekali; ejekan ditambah cincin raungan
          samar yang mengembang (anak buah latar menjawab berkicau). */}
      {(sim.tauntT > 0 || sim.waveGustT > 0) && sim.defeatT < 0 && (() => {
        const taunting = sim.tauntT > 0;
        const p01 = taunting ? 1 - sim.tauntT / 1.6 : 1 - sim.waveGustT / 1.5;
        const env = Math.sin(Math.min(1, Math.max(0, p01)) * Math.PI);
        const mouthY = 4.75 + flipSmooth * 1.45;
        return (
          <group>
            {[-1, 1].map((side) => (
              <mesh
                key={`spreadwing-${side}`}
                position={[figureEightX + side * (3.15 + env * 0.55), 5.35 + flipSmooth * 0.35 + env * 0.55, BOSS_Z + 0.15]}
                rotation={[0, 0, side * (0.18 - env * 0.42)]}
                scale={[2.05, 0.46, 0.08]}
              >
                <sphereGeometry args={[1, 14, 10]} />
                <meshBasicMaterial color="#4c1d95" transparent opacity={0.34 * env} depthWrite={false} />
              </mesh>
            ))}
            {taunting &&
              [0, 1].map((k) => {
                const cyc = Math.min(1, Math.max(0, p01 * 1.25 - k * 0.22));
                return cyc > 0 ? (
                  <mesh key={`tauntring-${k}`} position={[figureEightX, mouthY, BOSS_Z + 1.95 + cyc * 1.7]}>
                    <torusGeometry args={[0.45 + cyc * 1.9, 0.035, 8, 36]} />
                    <meshBasicMaterial color="#c4b5fd" transparent opacity={0.6 * (1 - cyc)} depthWrite={false} />
                  </mesh>
                ) : null;
              })}
          </group>
        );
      })()}
      {/* Debu gua berjatuhan dari atap saat boss menyerang */}
      {sim.gimmickPhase === 'active' &&
        [0, 1, 2, 3, 4].map((k) => {
          const cyc = (sim.phase * 0.8 + k * 0.23) % 1;
          return (
            <mesh
              key={`ceildust-${k}`}
              position={[Math.sin(k * 2.4) * 2.2, 6.6 - cyc * 3.4, BOSS_Z + 2.5 + (k % 3)]}
            >
              <sphereGeometry args={[0.05 + cyc * 0.05, 7, 6]} />
              <meshBasicMaterial color="#d6d3d1" transparent opacity={0.5 * (1 - cyc)} depthWrite={false} />
            </mesh>
          );
        })}
      {/* Kena lemparan: percik bulu + cincin kejut di titik kena */}
      {sim.bossReactT > 0 && (
        <group>
          <mesh position={[0, BOSS_TARGET_Y, BOSS_Z + 1.9]}>
            <torusGeometry
              args={[0.5 + (1 - sim.bossReactT / 0.5) * 1.3, 0.045, 8, 36]}
            />
            <meshBasicMaterial
              color="#fda4af"
              transparent
              opacity={0.85 * Math.min(1, sim.bossReactT / 0.5)}
              depthWrite={false}
            />
          </mesh>
          {[0, 1, 2, 3, 4, 5].map((k) => {
            const p01 = 1 - Math.min(1, sim.bossReactT / 0.5);
            const a = (k / 6) * Math.PI * 2 + k;
            return (
              <mesh
                key={k}
                position={[
                  Math.cos(a) * (0.4 + p01 * 1.1),
                  BOSS_TARGET_Y + Math.sin(a) * (0.4 + p01 * 0.8) - p01 * p01 * 0.7,
                  BOSS_Z + 1.9,
                ]}
                rotation={[0, 0, a + sim.phase * 4]}
                scale={[1, 0.45, 0.2]}
              >
                <sphereGeometry args={[0.13, 8, 6]} />
                <meshBasicMaterial color="#3b0764" transparent opacity={0.9 * (1 - p01)} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      )}
      {/* Goyah: bulu rontok lebih banyak, jatuh berputar pelan */}
      {wobble01 > 0 &&
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => {
          const fall = (1 - wobble01 + k * 0.09) % 1;
          return (
            <mesh
              key={`wobble-feather-${k}`}
              position={[
                figureEightX + Math.sin(k * 2.6 + sim.phase * 2.2) * (0.7 + fall * 1.5),
                6.4 - fall * 3.6,
                BOSS_Z + 2,
              ]}
              rotation={[sim.phase * 3 + k, 0, k * 1.4]}
              scale={[1, 0.42, 0.18]}
            >
              <sphereGeometry args={[0.15, 8, 6]} />
              <meshBasicMaterial color="#4c1d95" transparent opacity={0.9 * wobble01} depthWrite={false} />
            </mesh>
          );
        })}
      {/* Telegraf gimmick: boss bercahaya merah berdenyut */}
      {sim.gimmickPhase === 'telegraph' && (
        <mesh position={[0, 3.6, BOSS_Z + 1.2]}>
          <sphereGeometry args={[2.6 + Math.sin(sim.phase * 10) * 0.25, 18, 14]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.16 + 0.08 * Math.sin(sim.phase * 10)} depthWrite={false} />
        </mesh>
      )}
      {/* Sesudah laser menembak: mata boss meredup sebentar */}
      {sim.laserDimT > 0 &&
        [-0.42, 0.42].map((ex, i) => (
          <mesh key={`laserdim-${i}`} position={[ex + figureEightX, 7.22 + figureEightY, BOSS_Z + 1.45]}>
            <sphereGeometry args={[0.24, 12, 10]} />
            <meshBasicMaterial color="#1e1b4b" transparent opacity={(sim.laserDimT / 0.9) * 0.8} depthWrite={false} />
          </mesh>
        ))}
      {/* Pemanasan laser: mulut boss menyala dan percikan kecil
          berkumpul di mulut sebelum menembak. */}
      {sim.gimmickKind === 'hole' && sim.gimmickPhase === 'telegraph' && (
        <group>
          {/* Dada boss mengembang pelan seperti menarik napas sebelum menembak */}
          <mesh
            position={[figureEightX, 5.35 + figureEightY, BOSS_Z + 1.05]}
            scale={[0.95 + laserLock01 * 0.38 + Math.sin(sim.phase * 5) * 0.03, 0.8 + laserLock01 * 0.3, 0.4]}
          >
            <sphereGeometry args={[1, 16, 12]} />
            <meshBasicMaterial color="#6d28d9" transparent opacity={0.22 + laserLock01 * 0.3} depthWrite={false} />
          </mesh>
          {/* Percikan kecil berkumpul di kedua sudut mulut */}
          {[-1, 1].map((side) =>
            [0, 1, 2].map((k) => {
              const cyc = (sim.phase * 2.1 + k / 3 + (side > 0 ? 0.5 : 0)) % 1;
              return (
                <mesh
                  key={`mouth-corner-${side}-${k}`}
                  position={[
                    figureEightX + side * (0.52 - cyc * 0.24),
                    4.62 + figureEightY + Math.sin(cyc * Math.PI) * 0.14,
                    BOSS_Z + 1.95,
                  ]}
                >
                  <sphereGeometry args={[0.03 + cyc * 0.035, 7, 6]} />
                  <meshBasicMaterial color="#f5d0fe" transparent opacity={0.35 + cyc * 0.6} depthWrite={false} />
                </mesh>
              );
            }),
          )}
          <mesh position={[figureEightX, 4.75 + figureEightY, BOSS_Z + 1.8]} scale={[1, 1.2, 0.4]}>
            <sphereGeometry args={[0.3 + laserLock01 * 0.34, 16, 12]} />
            <meshBasicMaterial
              color="#f0abfc"
              transparent
              opacity={0.3 + laserLock01 * 0.65}
              depthWrite={false}
            />
          </mesh>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
            const cyc = (sim.phase * 1.6 + k / 8) % 1;
            const a = k * 2.4 + sim.phase * 3.2;
            const r = (1 - cyc) * (0.85 + laserLock01 * 0.5);
            return (
              <mesh
                key={`mouth-spark-${k}`}
                position={[
                  figureEightX + Math.cos(a) * r,
                  4.75 + figureEightY + Math.sin(a) * r * 0.8,
                  BOSS_Z + 1.95,
                ]}
              >
                <sphereGeometry args={[0.035 + cyc * 0.045, 7, 6]} />
                <meshBasicMaterial
                  color="#fdf4ff"
                  transparent
                  opacity={0.25 + cyc * 0.7}
                  depthWrite={false}
                />
              </mesh>
            );
          })}
        </group>
      )}
      {/* Sesudah laser: uap tipis keluar dari mulut boss sebentar */}
      {sim.laserSteamT > 0 &&
        [0, 1, 2, 3].map((k) => {
          const p01 = 1 - sim.laserSteamT / 0.95;
          const local = Math.min(1, Math.max(0, p01 * 1.3 - k * 0.12));
          return local > 0 ? (
            <mesh
              key={`mouth-steam-${k}`}
              position={[
                figureEightX + Math.sin(k * 2.1 + sim.phase * 2) * 0.16 * local,
                4.7 + figureEightY + local * 0.75,
                BOSS_Z + 2.0 + local * 0.55,
              ]}
              scale={0.13 + local * 0.34}
            >
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial color="#e7e5e4" transparent opacity={0.34 * (1 - local)} roughness={1} depthWrite={false} />
            </mesh>
          ) : null;
        })}
      {/* Jejak asap tipis di sepanjang jalur tembakan laser, memudar */}
      {sim.laserSmoke &&
        (() => {
          const smoke = sim.laserSmoke;
          const fade = Math.max(0, 1 - smoke.age / 1.4);
          const tx = LANE_X[smoke.lane + 1] ?? 0;
          return (
            <group>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => {
                const f = k / 9;
                return (
                  <mesh
                    key={`laser-smoke-${k}`}
                    position={[
                      tx * f + Math.sin(sim.phase * 2 + k * 1.8) * 0.09 * smoke.age,
                      4.75 + (0.35 - 4.75) * f + smoke.age * 0.22,
                      BOSS_Z + 1.9 + (smoke.z - (BOSS_Z + 1.9)) * f,
                    ]}
                    scale={0.14 + f * 0.16 + smoke.age * 0.3}
                  >
                    <sphereGeometry args={[1, 9, 7]} />
                    <meshStandardMaterial
                      color="#d6d3d1"
                      transparent
                      opacity={0.3 * fade}
                      roughness={1}
                      depthWrite={false}
                    />
                  </mesh>
                );
              })}
            </group>
          );
        })()}
      {/* Awal gelombang / anak buah tiba: cincin debu kecil mengembang
          dari mulut gua; mulut gua berkilau samar sebentar. */}
      {sim.waveRingT > 0 &&
        (() => {
          const p01 = 1 - sim.waveRingT / 1.25;
          return (
            <group>
              <mesh position={[0, 3.9, BOSS_Z + 2.1 + p01 * 1.6]}>
                <torusGeometry args={[0.9 + p01 * 3.1, 0.09 + p01 * 0.12, 8, 40]} />
                <meshBasicMaterial color="#d6d3d1" transparent opacity={0.42 * (1 - p01)} depthWrite={false} />
              </mesh>
              <mesh position={[0, 0.06, BOSS_Z + 3.4]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.7 + p01 * 2.6, 1.0 + p01 * 2.6, 36]} />
                <meshBasicMaterial
                  color="#e7e5e4"
                  transparent
                  opacity={0.36 * (1 - p01)}
                  side={2}
                  depthWrite={false}
                />
              </mesh>
              <mesh position={[0, 4.75, BOSS_Z + 1.95]} scale={[1.6, 1.25, 0.4]}>
                <sphereGeometry args={[0.55 + Math.sin(p01 * Math.PI) * 0.35, 16, 12]} />
                <meshBasicMaterial
                  color="#fda4af"
                  transparent
                  opacity={0.4 * Math.sin(Math.min(1, p01) * Math.PI)}
                  depthWrite={false}
                />
              </mesh>
            </group>
          );
        })()}
      {/* Pengumuman serbuan: teks bingkai-aman yang menyusut otomatis
          agar muat utuh di bingkai aman HP/tablet. */}
      {sim.serbuanT > 0 &&
        (() => {
          const p01 = 1 - sim.serbuanT / 1.6;
          const env = p01 < 0.15 ? p01 / 0.15 : p01 > 0.75 ? Math.max(0, (1 - p01) / 0.25) : 1;
          return (
            <SafeFloatingText
              text="SERBUAN DATANG!"
              color="#fda4af"
              position={[0, 3.55, -6.5]}
              opacity={env}
              baseHeight={0.62}
            />
          );
        })()}
      {/* Pengumuman "AWAS, LASER!" sesaat sebelum laser ditembakkan:
          teks bingkai-aman menyusut otomatis, muat utuh HP/tablet. */}
      {sim.gimmickKind === 'hole' && sim.gimmickPhase === 'telegraph' && sim.gimmickPhaseT <= 0.55 &&
        (() => {
          const p01 = 1 - Math.max(0, sim.gimmickPhaseT) / 0.55;
          const env = p01 < 0.18 ? p01 / 0.18 : 1;
          return (
            <SafeFloatingText
              text="AWAS, LASER!"
              color="#f0abfc"
              position={[0, 3.55, -6.5]}
              opacity={env}
              baseHeight={0.62}
            />
          );
        })()}
      {/* Transisi gelombang: boss hinggap di stalagmit, merapikan satu
          sayap dengan paruh, lalu lepas landas dengan kepulan debu. */}
      {sim.bossPerchT > 0 &&
        (() => {
          const p01 = 1 - sim.bossPerchT / 2.1;
          const groom = Math.sin(Math.min(1, Math.max(0, (p01 - 0.18) / 0.55)) * Math.PI);
          const takeoff = Math.min(1, Math.max(0, (p01 - 0.78) / 0.22));
          return (
            <group>
              <mesh position={[0, 1.55, BOSS_Z + 2.4]} castShadow>
                <coneGeometry args={[0.85, 3.1, 9]} />
                <meshStandardMaterial color="#57534e" roughness={1} transparent opacity={0.35 + perch01 * 0.65} />
              </mesh>
              <mesh position={[0, 3.12, BOSS_Z + 2.4]} scale={[0.55, 0.16, 0.55]}>
                <sphereGeometry args={[1, 12, 9]} />
                <meshStandardMaterial color="#3f6212" roughness={1} transparent opacity={0.35 + perch01 * 0.65} />
              </mesh>
              {/* Satu sayap terlipat ke paruh saat merapikan */}
              <mesh
                position={[figureEightX + 1.15 - groom * 0.55, 5.15 + figureEightY - perch01 * 0.55 + groom * 0.25, BOSS_Z + 1.7]}
                rotation={[0, 0, 0.85 - groom * 0.75 + Math.sin(sim.phase * 7) * 0.08 * groom]}
                scale={[1.25, 0.3, 0.07]}
              >
                <sphereGeometry args={[1, 14, 10]} />
                <meshBasicMaterial color="#4c1d95" transparent opacity={0.5 * perch01} depthWrite={false} />
              </mesh>
              <mesh
                position={[figureEightX + 0.62 - groom * 0.2, 4.85 + figureEightY - perch01 * 0.55 + Math.sin(sim.phase * 9) * 0.06 * groom, BOSS_Z + 1.95]}
                rotation={[0.6, 0, -0.9]}
              >
                <coneGeometry args={[0.11, 0.4, 8]} />
                <meshStandardMaterial color="#f59e0b" roughness={0.7} transparent opacity={perch01} />
              </mesh>
              {takeoff > 0 &&
                [0, 1, 2, 3, 4].map((k) => (
                  <mesh
                    key={`perch-dust-${k}`}
                    position={[(k - 2) * 0.42 * (0.4 + takeoff), 3.05 + takeoff * 0.35, BOSS_Z + 2.4 + Math.sin(k * 2.2) * 0.3]}
                    scale={0.14 + takeoff * 0.4}
                  >
                    <sphereGeometry args={[1, 9, 7]} />
                    <meshBasicMaterial color="#d6d3d1" transparent opacity={0.45 * (1 - takeoff)} depthWrite={false} />
                  </mesh>
                ))}
            </group>
          );
        })()}
      {/* Penanda jalur gimmick menyala selama telegraf */}
      {sim.gimmickPhase === 'telegraph' && (
        <mesh position={[LANE_X[sim.gimmickLane + 1] ?? 0, 0.03, (BOSS_Z + RAKA_Z) / 2]}>
          <boxGeometry args={[1.7, 0.02, RAKA_Z - BOSS_Z]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.22 + 0.14 * Math.sin(sim.phase * 10)} depthWrite={false} />
        </mesh>
      )}
      {/* Anak buah penyerbu: berkumpul mengepak di mulut gua jalur
          tujuan saat telegraf, lalu menyelam satu per satu
          bergelombang dengan kepakan berbeda-beda. */}
      {sim.gimmickKind === 'minion' && (
        <group>
          {[0, 1, 2].map((i) => {
            const laneX = LANE_X[sim.gimmickLane + 1] ?? 0;
            const telegraph = sim.gimmickPhase === 'telegraph';
            // Berkumpul di mulut gua: saling berdesakan, posisi bergeser
            // kecil bergantian seperti berebut tempat (visual saja).
            const jostle = telegraphJostle(sim.phase, i);
            const gatherX = laneX + (i - 1) * 0.85 + jostle;
            // Formasi V kecil; kena lemparan: menyebar sebentar lalu
            // berkumpul lagi (amplop sinus dari minionScatterT).
            const vo = MINION_V[i] ?? MINION_V[0] ?? [0, 0, 0];
            const scatterEnv =
              sim.minionScatterT > 0 ? Math.sin((1 - sim.minionScatterT / 0.7) * Math.PI) : 0;
            const formX = laneX + vo[0] * (1 + scatterEnv * 0.95);
            const diveZ = sim.gimmickZ + vo[2] - scatterEnv * (i === 0 ? 0.15 : 0.55);
            const diveY =
              1.05 + vo[1] + scatterEnv * (i === 0 ? 0.14 : 0.38) +
              Math.sin(sim.phase * 5 + i * 2.2) * 0.28;
            // Sayap terlipat saat menukik turun, terbuka lebar saat naik.
            const fold01 = telegraph ? 0 : Math.max(0, -Math.cos(sim.phase * 5 + i * 2.2));
            const spinT = sim.minionSpinT[i] ?? 0;
            const fallT = sim.minionFallT[i] ?? -1;
            const fall01 = fallT >= 0 ? Math.min(1, fallT / 0.85) : 0;
            const cuitP = telegraph
              ? Math.min(1, Math.max(0, (1.2 - Math.max(0, sim.gimmickPhaseT) - i * 0.16) / 0.55))
              : 0;
            const cuitEnv = Math.sin(cuitP * Math.PI);
            // Pengintai jalur: anak buah pertama terbang lebih dulu
            // mengitari jalur target sekali, lalu kembali ke mulut gua
            // sebelum gelombang menyerbu (visual saja).
            const scoutQ = telegraph ? Math.min(1, (1 - Math.max(0, sim.gimmickPhaseT) / 1.2) / 0.75) : 0;
            const isScout = telegraph && i === 0;
            const scoutPos: [number, number, number] = [
              laneX + Math.sin(scoutQ * Math.PI * 2) * 1.05,
              2.5 - Math.sin(scoutQ * Math.PI) * 0.85,
              sim.gimmickZ + 0.2 + ((1 - Math.cos(scoutQ * Math.PI * 2)) / 2) * 6.2,
            ];
            // Mata anak buah di kegelapan berkedip serentak sekali
            // sebelum menyerbu.
            const blinkEnv =
              telegraph && sim.gimmickPhaseT <= 0.65 && sim.gimmickPhaseT >= 0.42
                ? Math.sin(((0.65 - sim.gimmickPhaseT) / 0.23) * Math.PI)
                : 0;
            return (
              <group key={i}>
                {/* Mata anak buah di kegelapan: dua titik bercahaya di
                    mulut gua sebelum menyerbu; anak buah melesat
                    keluar dari titik itu saat aktif. */}
                {telegraph &&
                  [-1, 1].map((es) => (
                    <mesh
                      key={`dark-eye-${es}`}
                      position={[
                        (isScout ? scoutPos[0] : gatherX) + es * 0.16,
                        (isScout ? scoutPos[1] + 0.22 : 2.72),
                        (isScout ? scoutPos[2] : sim.gimmickZ + (i % 2) * 0.7) + 0.62,
                      ]}
                      scale={[1, 1 - blinkEnv * 0.88, 1]}
                    >
                      <sphereGeometry args={[0.055 + Math.sin(sim.phase * 9 + i * 2 + es) * 0.014, 8, 8]} />
                      <meshBasicMaterial color="#fde047" transparent opacity={0.95 - blinkEnv * 0.55} depthWrite={false} />
                    </mesh>
                  ))}
                {/* Satu anak buah sesekali membersihkan paruhnya di batu
                    mulut gua selagi berkumpul (visual saja). */}
                {telegraph && i === 1 && sim.gimmickPhaseT > 0.35 && sim.gimmickPhaseT < 1.05 && (
                  <group position={[gatherX + 0.52, 2.08, sim.gimmickZ + 0.85]}>
                    <mesh scale={[1.15, 0.75, 1]}>
                      <dodecahedronGeometry args={[0.3, 0]} />
                      <meshStandardMaterial color="#57534e" roughness={1} />
                    </mesh>
                    <mesh
                      position={[-0.34 + Math.sin(sim.phase * 16) * 0.07, 0.34 + Math.abs(Math.cos(sim.phase * 16)) * 0.05, 0.08]}
                      rotation={[0.4, 0, 1.15 + Math.sin(sim.phase * 16) * 0.35]}
                    >
                      <coneGeometry args={[0.07, 0.3, 8]} />
                      <meshStandardMaterial color="#f59e0b" roughness={0.65} />
                    </mesh>
                    {[0, 1].map((k) => (
                      <mesh key={`beak-dust-${k}`} position={[-0.18 + k * 0.14, 0.24 + Math.sin(sim.phase * 16 + k * 2) * 0.05, 0.14]} scale={0.045 + k * 0.02}>
                        <sphereGeometry args={[1, 8, 7]} />
                        <meshBasicMaterial color="#e7e5e4" transparent opacity={0.55} depthWrite={false} />
                      </mesh>
                    ))}
                  </group>
                )}
                {/* Jejak angin pengintai selama mengitari jalur target */}
                {isScout &&
                  scoutQ > 0.03 &&
                  scoutQ < 0.97 &&
                  [1, 2, 3].map((k) => {
                    const tq = Math.max(0, scoutQ - k * 0.045);
                    return (
                      <mesh
                        key={`scout-wind-${k}`}
                        position={[
                          laneX + Math.sin(tq * Math.PI * 2) * 1.05,
                          2.5 - Math.sin(tq * Math.PI) * 0.85,
                          sim.gimmickZ + 0.2 + ((1 - Math.cos(tq * Math.PI * 2)) / 2) * 6.2 - 0.45,
                        ]}
                      >
                        <boxGeometry args={[0.04, 0.04, 0.55]} />
                        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.42 - k * 0.11} depthWrite={false} />
                      </mesh>
                    );
                  })}
                {/* Kicau sebelum menyerbu: gelembung "cuit" mengembang
                    lalu hilang di atas tiap anak buah yang berkumpul.
                    Teks memakai SafeFloatingText (muat utuh bingkai aman). */}
                {telegraph && cuitEnv > 0.04 && (
                  <group>
                    <mesh
                      position={[gatherX, 3.55 + cuitEnv * 0.18, sim.gimmickZ + (i % 2) * 0.7]}
                      scale={[0.85 * cuitEnv + 0.1, 0.52 * cuitEnv + 0.08, 0.16]}
                    >
                      <sphereGeometry args={[1, 14, 10]} />
                      <meshBasicMaterial color="#f5f3ff" transparent opacity={0.88 * cuitEnv} depthWrite={false} />
                    </mesh>
                    <mesh
                      position={[gatherX, 3.55 + cuitEnv * 0.18 - 0.48 * cuitEnv, sim.gimmickZ + (i % 2) * 0.7]}
                      rotation={[Math.PI, 0, 0]}
                    >
                      <coneGeometry args={[0.14, 0.3, 8]} />
                      <meshBasicMaterial color="#f5f3ff" transparent opacity={0.88 * cuitEnv} depthWrite={false} />
                    </mesh>
                    <SafeFloatingText
                      text="cuit"
                      color="#4c1d95"
                      position={[gatherX, 3.55 + cuitEnv * 0.18, sim.gimmickZ + (i % 2) * 0.7 + 0.22]}
                      opacity={cuitEnv}
                      baseHeight={0.52 * cuitEnv + 0.12}
                    />
                  </group>
                )}
                {/* Jejak angin tipis di belakang anak buah selama menyerbu */}
                {!telegraph &&
                  [0, 1, 2].map((k) => (
                    <mesh
                      key={`wind-${k}`}
                      position={[
                        formX + (k - 1) * 0.26,
                        diveY + 0.35 + Math.sin(sim.phase * 8 + k * 2 + i) * 0.05,
                        diveZ - 0.6 - k * 0.5,
                      ]}
                    >
                      <boxGeometry args={[0.045, 0.045, 0.75]} />
                      <meshBasicMaterial color="#e0f2fe" transparent opacity={0.38 - k * 0.11} depthWrite={false} />
                    </mesh>
                  ))}
                {/* Kepulan debu sayap sangat kecil tertinggal di udara
                    di belakang anak buah selama menyerbu. */}
                {!telegraph &&
                  fallT < 0 &&
                  [0, 1, 2].map((k) => {
                    const cyc = (sim.phase * 2.3 + k / 3 + i * 0.37) % 1;
                    return (
                      <mesh
                        key={`wingdust-${k}`}
                        position={[
                          formX + (k - 1) * 0.3,
                          diveY + 0.25 + Math.sin(sim.phase * 7 + k * 2 + i) * 0.08,
                          diveZ - 0.55 - cyc * 1.15,
                        ]}
                        scale={0.06 + cyc * 0.15}
                      >
                        <sphereGeometry args={[1, 8, 7]} />
                        <meshBasicMaterial color="#e7e5e4" transparent opacity={0.34 * (1 - cyc)} depthWrite={false} />
                      </mesh>
                    );
                  })}
                <group
                  position={[
                    isScout ? scoutPos[0] : telegraph ? gatherX : formX,
                    (isScout ? scoutPos[1] : telegraph ? 2.5 + Math.sin(sim.phase * 7 + i * 2.1) * 0.18 : diveY) - 0.45 - fall01 * fall01 * 1.15,
                    isScout ? scoutPos[2] : telegraph ? sim.gimmickZ + (i % 2) * 0.7 : diveZ,
                  ]}
                  rotation={[
                    (telegraph ? 0 : 0.35 + fold01 * 0.45) + fall01 * 2.4,
                    0,
                    Math.sin(sim.phase * 6 + i * 2) * 0.12 +
                      (spinT > 0 ? (1 - spinT / 0.55) * Math.PI * 2 : 0),
                  ]}
                  scale={
                    fallT > 1.25
                      ? [0.001, 0.001, 0.001]
                      : [
                          1.55 * (1 - fold01 * 0.38) * (1 - fall01 * 0.35),
                          1.55 * (1 - fall01 * 0.35),
                          1.55 * (1 - fall01 * 0.35),
                        ]
                  }
                >
                  {/* Anak buah penyerbu = aset MiniBat ASLI pemain, lengkap
                      termasuk tangan dan kaki kecilnya */}
                  <MiniBat animPhase={sim.phase * (fold01 > 0.5 ? 0.7 : 1.7 + i * 0.35) + i * 1.7} />
                  {[-1, 1].map((side) => (
                    <mesh key={`atk-hand-${side}`} position={[side * 0.3, 0.48, 0.16]}>
                      <sphereGeometry args={[0.07, 8, 8]} />
                      <meshStandardMaterial color="#701a75" roughness={0.8} />
                    </mesh>
                  ))}
                  {[-1, 1].map((side) => (
                    <mesh key={`atk-foot-${side}`} position={[side * 0.13, 0.05, 0.1]} scale={[1, 0.55, 1.5]}>
                      <sphereGeometry args={[0.07, 8, 8]} />
                      <meshStandardMaterial color="#4a044e" roughness={0.85} />
                    </mesh>
                  ))}
                </group>
                {/* Anak buah kalah: jatuh dengan kepulan asap kecil. */}
                {fallT >= 0 &&
                  fallT < 1.35 &&
                  [0, 1, 2].map((k) => {
                    const cyc = Math.min(1, Math.max(0, fallT / 1.1 - k * 0.14));
                    return (
                      <mesh
                        key={`fallsmoke-${k}`}
                        position={[
                          formX + (k - 1) * 0.28 * cyc,
                          diveY - 0.35 - fall01 * 1.0 + cyc * 0.35,
                          diveZ + 0.15,
                        ]}
                        scale={0.14 + cyc * 0.34}
                      >
                        <sphereGeometry args={[1, 9, 7]} />
                        <meshStandardMaterial color="#a8a29e" transparent opacity={0.4 * (1 - cyc)} roughness={1} depthWrite={false} />
                      </mesh>
                    );
                  })}
                <mesh
                  position={[
                    isScout ? scoutPos[0] : telegraph ? gatherX : formX,
                    isScout ? scoutPos[1] : telegraph ? 2.5 : diveY,
                    isScout ? scoutPos[2] : telegraph ? sim.gimmickZ + (i % 2) * 0.7 : diveZ,
                  ]}
                >
                  <sphereGeometry args={[0.8, 14, 10]} />
                  <meshBasicMaterial color="#f43f5e" transparent opacity={telegraph ? 0.2 : 0.1 * (1 - fall01)} depthWrite={false} />
                </mesh>
              </group>
            );
          })}
        </group>
      )}
      {/* Selesai gelombang: anak buah tersisa terbang keluar lewat
          mulut gua membentuk spiral kecil lalu menghilang; debu tipis
          tertinggal sebentar di udara. */}
      {sim.waveExitT > 0 &&
        [0, 1, 2].map((i) => {
          const p01 = 1 - sim.waveExitT / 1.9;
          const ang = p01 * Math.PI * 4 + i * ((Math.PI * 2) / 3);
          const rad = 2.6 * (1 - p01 * 0.75);
          const ex = Math.cos(ang) * rad;
          const ey = 2.2 + p01 * 2.6 + Math.sin(ang * 2) * 0.25;
          const ez = -9 - p01 * 15;
          return (
            <group key={`wave-exit-${i}`}>
              <group position={[ex, ey, ez]} rotation={[0, Math.sin(ang) * 0.7, Math.cos(ang) * 0.35]} scale={1.25 * (1 - p01 * 0.55)}>
                <MiniBat animPhase={sim.phase * 1.8 + i * 1.7} />
                {[-1, 1].map((side) => (
                  <mesh key={`exit-hand-${side}`} position={[side * 0.3, 0.48, 0.16]}>
                    <sphereGeometry args={[0.07, 8, 8]} />
                    <meshStandardMaterial color="#701a75" roughness={0.8} />
                  </mesh>
                ))}
              </group>
              {[0, 1, 2].map((k) => (
                <mesh
                  key={`exit-dust-${k}`}
                  position={[ex + Math.sin(ang - k * 0.7) * 0.4, ey - 0.25 - k * 0.12, ez + 0.7 + k * 0.75]}
                  scale={0.13 + k * 0.1 + p01 * 0.16}
                >
                  <sphereGeometry args={[1, 9, 7]} />
                  <meshBasicMaterial color="#e7e5e4" transparent opacity={0.34 * (1 - p01) * (1 - k * 0.25)} depthWrite={false} />
                </mesh>
              ))}
            </group>
          );
        })}
      {/* Stalagmit kecil tepi arena: tempat anak buah hinggap */}
      {MINION_PERCHES.map(([px, py, pz], i) => (
        <group key={`perch-rock-${i}`} position={[px, 0, pz]}>
          <mesh position={[0, py / 2, 0]} castShadow>
            <coneGeometry args={[0.42, py, 8]} />
            <meshStandardMaterial color="#57534e" roughness={1} />
          </mesh>
          <mesh position={[0.08, py - 0.04, 0.05]} scale={[0.3, 0.12, 0.3]}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color="#3f6212" roughness={1} />
          </mesh>
        </group>
      ))}
      {/* Jejak bulu anak buah yang menukik: jatuh pelan dan memudar */}
      {sim.featherTrail.map((feather, i) => (
        <mesh
          key={`feather-trail-${i}`}
          position={[feather.x, feather.y, feather.z]}
          rotation={[sim.phase * 2.4 + feather.seed, 0, feather.seed]}
          scale={[1, 0.42, 0.18]}
        >
          <sphereGeometry args={[0.11, 8, 6]} />
          <meshBasicMaterial
            color="#701a75"
            transparent
            opacity={0.85 * Math.max(0, 1 - feather.age / 1.6)}
            depthWrite={false}
          />
        </mesh>
      ))}
      {/* Sesudah menyerbu: anak buah berputar mengelilingi boss, hinggap
          sebentar di stalagmit kecil (kaki bergeser, sayap dirapikan),
          lalu kembali ke mulut gua. Visual saja. */}
      {sim.minionReturnT >= 0 &&
        [0, 1, 2].map((i) => (
          <mesh
            key={`ceiling-circle-${i}`}
            position={[(i - 1) * 3.3, 6.42, -13 - i * 1.5]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[0.42, 0.58, 24]} />
            <meshBasicMaterial color="#292524" transparent opacity={0.65} side={2} depthWrite={false} />
          </mesh>
        ))}
      {sim.minionReturnT >= 0 &&
        [0, 1, 2].map((i) => {
          const rt = sim.minionReturnT;
          const smooth = (v: number) => {
            const c = Math.max(0, Math.min(1, v));
            return c * c * (3 - 2 * c);
          };
          const orbit01 = Math.min(1, rt / 1.2);
          const ang = orbit01 * Math.PI * 2 + i * ((Math.PI * 2) / 3);
          // Spiral kecil yang menyempit saat kembali sesudah menyerbu.
          const orbitRad = 3.1 - orbit01 * 0.85;
          const orbitPos: [number, number, number] = [
            Math.cos(ang) * orbitRad,
            4.9 + orbit01 * 0.55 + Math.sin(ang * 2) * 0.35,
            BOSS_Z + 3.2 + Math.sin(ang) * 1.1,
          ];
          const perch = MINION_PERCHES[i] ?? MINION_PERCHES[0] ?? [0, 1, -12];
          const perchPos: [number, number, number] = [perch[0], perch[1] - 0.08, perch[2]];
          const mouthPos: [number, number, number] = [(i - 1) * 3.3, 6.15, -13 - i * 1.5];
          const toPerch = smooth((rt - 1.2) / 0.7);
          const toMouth = smooth((rt - 3.1) / 1.1);
          const groom01 =
            rt >= 1.9 && rt <= 3.1 ? Math.sin(((rt - 1.9) / 1.2) * Math.PI) : 0;
          const pos: [number, number, number] = [0, 1, 2].map((axis) => {
            const atPerch =
              (orbitPos[axis] ?? 0) + ((perchPos[axis] ?? 0) - (orbitPos[axis] ?? 0)) * toPerch;
            return atPerch + ((mouthPos[axis] ?? 0) - atPerch) * toMouth;
          }) as [number, number, number];
          const groomSide = Math.sin(sim.phase * 2.1 + i * 2.3) > 0 ? 1 : -1;
          return (
            <group
              key={`return-${i}`}
              position={pos}
              rotation={[
                0,
                Math.sin(ang) * 0.8 * (1 - toPerch) + groom01 * Math.sin(sim.phase * 3.2 + i) * 0.22,
                toMouth * Math.PI + groom01 * Math.sin(sim.phase * 4.4 + i * 1.6) * 0.1,
              ]}
              scale={1.35 * (1 - toMouth * 0.25)}
            >
              {/* Anak buah = aset MiniBat ASLI pemain, lengkap */}
              <MiniBat animPhase={sim.phase * (1.6 - groom01 * 1.25 - toMouth * 0.5) + i * 1.7} />
              {/* Tangan kecil di sisi badan; saat hinggap satu tangan
                  merapikan sayap bergantian kiri-kanan */}
              {[-1, 1].map((side) => (
                <mesh
                  key={`minion-hand-${side}`}
                  position={[
                    side * 0.3,
                    0.48 + (groom01 > 0 && side === groomSide ? 0.22 + Math.sin(sim.phase * 9 + i) * 0.07 : 0),
                    0.16,
                  ]}
                >
                  <sphereGeometry args={[0.07, 8, 8]} />
                  <meshStandardMaterial color="#701a75" roughness={0.8} />
                </mesh>
              ))}
              {/* Kaki kecil; saat hinggap bergeser bergantian di stalagmit */}
              {[-1, 1].map((side) => (
                <mesh
                  key={`minion-foot-${side}`}
                  position={[
                    side * 0.13 + groom01 * Math.sin(sim.phase * 10 + i * 2 + (side > 0 ? Math.PI : 0)) * 0.055,
                    0.05 + groom01 * Math.max(0, Math.sin(sim.phase * 10 + i * 2 + (side > 0 ? 0 : Math.PI))) * 0.045,
                    0.1,
                  ]}
                  scale={[1, 0.55, 1.5]}
                >
                  <sphereGeometry args={[0.07, 8, 8]} />
                  <meshStandardMaterial color="#4a044e" roughness={0.85} />
                </mesh>
              ))}
              {/* Baru hinggap di lingkaran langit-langit: mengibaskan
                  debu dari sayapnya sekali sebelum gelombang berikutnya. */}
              {rt >= 3.15 && rt <= 3.85 &&
                [0, 1, 2, 3, 4, 5].map((k) => {
                  const shake01 = (rt - 3.15) / 0.7;
                  const side = k % 2 === 0 ? -1 : 1;
                  return (
                    <mesh
                      key={`wing-shake-dust-${k}`}
                      position={[
                        side * (0.35 + shake01 * 0.45),
                        0.55 + Math.sin(shake01 * Math.PI) * 0.22 - shake01 * 0.3,
                        0.05 + (k - 2.5) * 0.09,
                      ]}
                      scale={0.05 + shake01 * 0.13}
                    >
                      <sphereGeometry args={[1, 8, 7]} />
                      <meshBasicMaterial color="#e7e5e4" transparent opacity={0.55 * (1 - shake01)} depthWrite={false} />
                    </mesh>
                  );
                })}
              {/* Hinggap: paruh membersihkan sayap + ekor bergoyang pelan */}
              {groom01 > 0.05 && (
                <group>
                  <mesh
                    position={[groomSide * 0.34, 0.62 + Math.sin(sim.phase * 8 + i * 2) * 0.09, 0.24]}
                    rotation={[0.7, 0, groomSide * -0.9]}
                  >
                    <coneGeometry args={[0.06, 0.22, 8]} />
                    <meshStandardMaterial color="#f59e0b" roughness={0.7} transparent opacity={groom01} />
                  </mesh>
                  <mesh
                    position={[Math.sin(sim.phase * 3.4 + i * 1.8) * 0.14, 0.16, -0.34]}
                    rotation={[1.15, 0, Math.sin(sim.phase * 3.4 + i * 1.8) * 0.45]}
                    scale={[0.5, 1, 0.18]}
                  >
                    <coneGeometry args={[0.16, 0.5, 8]} />
                    <meshStandardMaterial color="#4a044e" roughness={0.9} transparent opacity={groom01} />
                  </mesh>
                </group>
              )}
            </group>
          );
        })}
      {/* Laser lubang: garis bidik saat telegraf, sinar saat menghantam */}
      {sim.gimmickKind === 'hole' && (
        <CyclopsEyeLaser
          laneIndex={sim.gimmickLane}
          origin={[0, 6.2, BOSS_Z]}
          length={Math.max(1, sim.gimmickZ - BOSS_Z)}
          // Garis bidik tipis hanya sepersekian detik terakhir sebelum
          // laser menembak; penanda jalur + cincin sasaran (telegraf
          // lama) tetap tampil selama telegraf.
          laserCharge={laserAimLine01}
          laserActive={sim.holeBeamT > 0}
          phase={sim.phase}
        />
      )}
      {/* Penanda sasaran lubang (telegraf) / lubang menganga (aktif) */}
      {sim.gimmickKind === 'hole' && (
        <group position={[LANE_X[sim.gimmickLane + 1] ?? 0, 0, sim.gimmickZ]}>
          {sim.gimmickPhase === 'telegraph' ? (
            <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.75 + Math.sin(sim.phase * 10) * 0.12, 0.98 + Math.sin(sim.phase * 10) * 0.12, 28]} />
              <meshBasicMaterial color="#ef4444" transparent opacity={0.9} side={2} depthWrite={false} />
            </mesh>
          ) : (
            <group>
              <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.45, 1]}>
                <circleGeometry args={[0.82, 26]} />
                <meshBasicMaterial color="#09090b" depthWrite={false} />
              </mesh>
              <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.45, 1]}>
                <ringGeometry args={[0.82, 1.0, 26]} />
                <meshBasicMaterial
                  color={sim.holeAge < 1.2 ? '#f97316' : sim.holeAge < 2.5 ? '#b45309' : '#44403c'}
                  transparent
                  opacity={0.9}
                  side={2}
                  depthWrite={false}
                />
              </mesh>
              {/* Kawah bekas laser menyala redup beberapa detik sesudah
                  tembakan, lalu asap tipis melingkar naik sebentar. */}
              {sim.holeAge < 3.2 && (
                <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.45, 1]}>
                  <circleGeometry args={[0.72, 24]} />
                  <meshBasicMaterial
                    color="#f97316"
                    transparent
                    opacity={0.34 * Math.max(0, 1 - sim.holeAge / 3.2) * (0.75 + Math.sin(sim.phase * 6) * 0.25)}
                    depthWrite={false}
                  />
                </mesh>
              )}
              {sim.holeAge > 0.5 &&
                sim.holeAge < 4.2 &&
                [0, 1, 2, 3].map((k) => {
                  const cyc = (sim.phase * 0.5 + k * 0.25) % 1;
                  const ang = sim.phase * 2.6 + k * 1.7 + cyc * 4.2;
                  return (
                    <mesh
                      key={`spiral-smoke-${k}`}
                      position={[
                        Math.cos(ang) * (0.14 + cyc * 0.3),
                        0.22 + cyc * 1.05,
                        Math.sin(ang) * (0.2 + cyc * 0.42),
                      ]}
                      scale={0.11 + cyc * 0.24}
                    >
                      <sphereGeometry args={[1, 9, 7]} />
                      <meshStandardMaterial
                        color="#d6d3d1"
                        transparent
                        opacity={0.3 * (1 - cyc) * Math.max(0, 1 - (sim.holeAge - 0.5) / 3.7)}
                        roughness={1}
                        depthWrite={false}
                      />
                    </mesh>
                  );
                })}
              {/* Titik tumbukan laser: bunga api kecil memercik, memantul
                  sekali ke lantai, lalu padam. */}
              {sim.holeAge < 0.8 &&
                [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
                  const a = k * 0.85 + 0.4;
                  const bounce = Math.abs(Math.sin(sim.holeAge * 9 + k * 0.7)) * Math.max(0, 0.5 - sim.holeAge * 0.55);
                  return (
                    <mesh
                      key={`laser-spark-${k}`}
                      position={[
                        Math.cos(a) * (0.25 + sim.holeAge * 1.15),
                        0.07 + bounce,
                        Math.sin(a) * (0.36 + sim.holeAge * 1.6),
                      ]}
                    >
                      <sphereGeometry args={[0.035 * (1 - sim.holeAge / 0.8) + 0.012, 7, 6]} />
                      <meshBasicMaterial color="#fde68a" transparent opacity={0.95 * (1 - sim.holeAge / 0.8)} depthWrite={false} />
                    </mesh>
                  );
                })}
              {/* Asap lubang naik membentuk pusaran mungil lalu hilang */}
              {sim.holeAge > 0.35 && sim.holeAge < 2.3 &&
                [0, 1, 2, 3, 4, 5].map((k) => {
                  const cyc = ((sim.holeAge - 0.35) / 1.95 + k / 6) % 1;
                  const ang = sim.phase * 5.2 + k * ((Math.PI * 2) / 6) + cyc * 5.5;
                  return (
                    <mesh
                      key={`laser-vortex-${k}`}
                      position={[Math.cos(ang) * (0.1 + cyc * 0.3), 0.18 + cyc * 1.15, Math.sin(ang) * (0.14 + cyc * 0.42)]}
                      scale={0.09 + cyc * 0.2}
                    >
                      <sphereGeometry args={[1, 9, 7]} />
                      <meshStandardMaterial
                        color="#e7e5e4"
                        transparent
                        opacity={0.42 * (1 - cyc) * Math.min(1, (sim.holeAge - 0.35) / 0.3)}
                        roughness={1}
                        depthWrite={false}
                      />
                    </mesh>
                  );
                })}
              {/* Bara kecil di tepi membara, padam saat mendingin */}
              {sim.holeAge < 2.5 &&
                [0.7, 2.4, 3.9, 5.6].map((a, i) => {
                  const cyc = (sim.phase * 1.8 + i * 0.27) % 1;
                  return (
                    <mesh
                      key={`ember-${i}`}
                      position={[Math.cos(a) * 0.92, 0.08 + cyc * 0.4, Math.sin(a) * 1.32]}
                    >
                      <sphereGeometry args={[0.035 * (1 - cyc * 0.6), 6, 6]} />
                      <meshBasicMaterial
                        color="#fb923c"
                        transparent
                        opacity={0.9 * (1 - cyc) * Math.max(0, 1 - sim.holeAge / 2.5)}
                        depthWrite={false}
                      />
                    </mesh>
                  );
                })}
              {[0.4, 2.2, 4.1, 5.5].map((a, i) => (
                <mesh key={i} position={[Math.cos(a) * 1.05, 0.05, Math.sin(a) * 1.45]} rotation={[0, -a, 0]}>
                  <boxGeometry args={[0.5, 0.03, 0.07]} />
                  <meshBasicMaterial color="#292524" depthWrite={false} />
                </mesh>
              ))}
              {/* Jahitan pijar bekas laser mendingin bertahap: oranye,
                  lalu merah gelap, lalu hitam; bara kecil meletup
                  sesekali sebelum padam. */}
              {[-0.55, -0.28, 0, 0.28, 0.55].map((off, k) => (
                <mesh
                  key={`laser-seam-${k}`}
                  position={[off, 0.065, Math.sin(k * 2.4) * 0.34]}
                  rotation={[0, 0.5 + Math.sin(k * 1.9) * 0.55, 0]}
                >
                  <boxGeometry args={[0.34, 0.022, 0.075]} />
                  <meshBasicMaterial
                    color={sim.holeAge < 1.2 ? '#f97316' : sim.holeAge < 2.6 ? '#991b1b' : '#09090b'}
                    transparent
                    opacity={0.95}
                    depthWrite={false}
                  />
                </mesh>
              ))}
              {sim.holeAge < 2.6 &&
                [0, 1, 2].map((k) => {
                  const cyc = (sim.phase * 1.35 + k * 0.37) % 1;
                  const pop = cyc < 0.16 ? Math.sin((cyc / 0.16) * Math.PI) : 0;
                  return pop > 0.03 ? (
                    <mesh key={`seam-ember-${k}`} position={[(k - 1) * 0.34, 0.1 + pop * 0.24, Math.sin(k * 2.7) * 0.4]}>
                      <sphereGeometry args={[0.032 + pop * 0.035, 7, 6]} />
                      <meshBasicMaterial color="#fb923c" transparent opacity={0.95 * pop * Math.max(0, 1 - sim.holeAge / 2.6)} depthWrite={false} />
                    </mesh>
                  ) : null;
                })}
              {/* Retakan halus menjalar keluar kawah, lalu memudar */}
              {sim.holeAge < 2.4 &&
                [0.15, 1.05, 1.9, 2.8, 3.65, 4.55, 5.45].map((a, i) => {
                  const spread = Math.min(1, sim.holeAge / 0.8);
                  const len = (0.45 + (i % 3) * 0.22) * spread;
                  const fade = sim.holeAge < 1.2 ? 1 : Math.max(0, 1 - (sim.holeAge - 1.2) / 1.2);
                  return (
                    <mesh
                      key={`finecrack-${i}`}
                      position={[
                        Math.cos(a) * (1.0 + len / 2),
                        0.055,
                        Math.sin(a) * (1.42 + len / 2),
                      ]}
                      rotation={[0, -a, 0]}
                    >
                      <boxGeometry args={[len, 0.018, 0.03]} />
                      <meshBasicMaterial color="#e7e5e4" transparent opacity={0.75 * fade} depthWrite={false} />
                    </mesh>
                  );
                })}
            </group>
          )}
        </group>
      )}
      {/* Kawah lama: gelap mendingin, tetap beda dari lantai utuh */}
      {sim.craters.map((c, i) => (
        <group key={`crater-${i}`} position={[LANE_X[c.lane + 1] ?? 0, 0, c.z]}>
          <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.45, 1]}>
            <circleGeometry args={[0.82, 26]} />
            <meshBasicMaterial color="#111113" depthWrite={false} />
          </mesh>
          <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.45, 1]}>
            <ringGeometry args={[0.82, 1.0, 26]} />
            <meshBasicMaterial color="#3f3f46" transparent opacity={0.85} side={2} depthWrite={false} />
          </mesh>
          {c.age < 4.5 && (
            <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.45, 1]}>
              <circleGeometry args={[0.7, 24]} />
              <meshBasicMaterial
                color="#ea580c"
                transparent
                opacity={0.26 * Math.max(0, 1 - c.age / 4.5) * (0.75 + Math.sin(sim.phase * 5 + i) * 0.25)}
                depthWrite={false}
              />
            </mesh>
          )}
          {/* Jahitan pijar kawah lama ikut mendingin sampai hitam */}
          {[-0.5, -0.25, 0, 0.25, 0.5].map((off, k) => (
            <mesh key={`crater-seam-${k}`} position={[off, 0.065, Math.sin(k * 2.4 + i) * 0.34]} rotation={[0, 0.5 + Math.sin(k * 1.9) * 0.55, 0]}>
              <boxGeometry args={[0.32, 0.022, 0.07]} />
              <meshBasicMaterial color={c.age < 3 ? '#f97316' : c.age < 5 ? '#991b1b' : '#09090b'} transparent opacity={0.92} depthWrite={false} />
            </mesh>
          ))}
          {c.age < 5 &&
            [0, 1].map((k) => {
              const cyc = (sim.phase * 1.2 + k * 0.43 + i * 0.31) % 1;
              const pop = cyc < 0.15 ? Math.sin((cyc / 0.15) * Math.PI) : 0;
              return pop > 0.03 ? (
                <mesh key={`crater-ember-${k}`} position={[(k - 0.5) * 0.5, 0.1 + pop * 0.2, Math.sin(k * 3.1 + i) * 0.38]}>
                  <sphereGeometry args={[0.03 + pop * 0.03, 7, 6]} />
                  <meshBasicMaterial color="#fb923c" transparent opacity={0.9 * pop * Math.max(0, 1 - c.age / 5)} depthWrite={false} />
                </mesh>
              ) : null;
            })}
          {/* Asap tipis melingkar naik sebentar sesudah kawah mendingin */}
          {c.age > 2.2 &&
            c.age < 6 &&
            [0, 1, 2].map((k) => {
              const cyc = (sim.phase * 0.55 + k * 0.34 + i * 0.31) % 1;
              return (
                <mesh
                  key={k}
                  position={[
                    Math.cos(sim.phase * 2.6 + k * 1.7 + cyc * 4.2) * (0.12 + cyc * 0.28),
                    0.25 + cyc * 0.95,
                    Math.sin(sim.phase * 2.6 + k * 1.7 + cyc * 4.2) * (0.17 + cyc * 0.4),
                  ]}
                  scale={0.14 + cyc * 0.22}
                >
                  <sphereGeometry args={[1, 9, 7]} />
                  <meshStandardMaterial
                    color="#a8a29e"
                    transparent
                    opacity={0.32 * (1 - cyc) * Math.max(0, 1 - (c.age - 2.2) / 3.8)}
                    roughness={1}
                    depthWrite={false}
                  />
                </mesh>
              );
            })}
        </group>
      ))}
      {/* Kelelawar kecil latar beterbangan melingkar jauh di belakang;
          menoleh serentak ke boss saat raungan serbuan, dan berkicau
          serentak sebagai balasan ejekan boss (visual saja). */}
      {[-3.6, 3.6, -3.1].map((x, i) => {
        const bx = x + Math.cos(sim.phase * 0.7 + i * 2.1) * 0.55;
        const by = 3.2 + Math.sin(sim.phase * 2 + i * 2.1) * 0.4;
        const bz = -8 - i * 7 + Math.sin(sim.phase * 0.7 + i * 2.1) * 0.8;
        const chirpEnv = sim.tauntT > 0 ? Math.sin(Math.min(1, Math.max(0, 1 - sim.tauntT / 1.6)) * Math.PI) : 0;
        return (
          <group key={`mini-${i}`}>
            <group
              position={[bx, by, bz]}
              rotation={[
                0,
                sim.gimmickKind === 'minion' && sim.gimmickPhase === 'telegraph'
                  ? x < 0
                    ? 0.7
                    : -0.7
                  : Math.sin(sim.phase * 0.7 + i * 2.1) * 0.5,
                0,
              ]}
              scale={1.15}
            >
              <MiniBat animPhase={sim.phase + i} />
            </group>
            {chirpEnv > 0.05 && (
              <group>
                <mesh position={[bx, by + 1.0, bz]} scale={[0.55 * chirpEnv + 0.08, 0.36 * chirpEnv + 0.06, 0.13]}>
                  <sphereGeometry args={[1, 12, 9]} />
                  <meshBasicMaterial color="#f5f3ff" transparent opacity={0.85 * chirpEnv} depthWrite={false} />
                </mesh>
                <SafeFloatingText
                  text="cuit"
                  color="#4c1d95"
                  position={[bx, by + 1.0, bz + 0.18]}
                  opacity={chirpEnv}
                  baseHeight={0.34 * chirpEnv + 0.08}
                />
              </group>
            )}
          </group>
        );
      })}
      {/* Kedalaman gua: lapisan kedua stalaktit jauh di latar belakang
          bergoyang sangat pelan; sesekali siluet kelelawar kecil
          melintas jauh di latar. */}
      {(
        [
          [-4.1, 2.6, -25],
          [-3.2, 1.8, -27.5],
          [3.3, 2.2, -26],
          [4.2, 3.0, -24.5],
          [-1.9, 1.35, -28.5],
          [2.0, 1.5, -28],
        ] as Array<[number, number, number]>
      ).map(([sx, len, sz], i) => (
        <group
          key={`far-stalactite-${i}`}
          position={[sx, 6.65, sz]}
          rotation={[0, 0, Math.sin(sim.phase * 0.32 + i * 1.9) * 0.022]}
        >
          <mesh position={[0, -len / 2, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.52, len, 7]} />
            <meshStandardMaterial color="#292524" roughness={1} />
          </mesh>
        </group>
      ))}
      {(() => {
        const cyc = (sim.t % 13) / 13;
        if (cyc >= 0.27) return null;
        const p01 = cyc / 0.27;
        const dir = Math.floor(sim.t / 13) % 2 === 0 ? 1 : -1;
        const bx = dir * (-4.6 + p01 * 9.2);
        const by = 5.15 + Math.sin(p01 * Math.PI * 3) * 0.28;
        const flap = Math.sin(sim.phase * 13) * 0.65;
        return (
          <group position={[bx, by, -26.5]} scale={0.85}>
            <mesh scale={[0.32, 0.42, 0.22]}>
              <sphereGeometry args={[1, 10, 8]} />
              <meshBasicMaterial color="#0c0a09" />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh
                key={side}
                position={[side * 0.55, 0.12 + flap * 0.18, 0]}
                rotation={[0, 0, side * (0.25 + flap * 0.55)]}
                scale={[0.62, 0.16, 0.04]}
              >
                <sphereGeometry args={[1, 10, 8]} />
                <meshBasicMaterial color="#0c0a09" />
              </mesh>
            ))}
          </group>
        );
      })()}
      {/* Suasana gua berlapis: seberkas cahaya dari retakan langit-langit
          bergerak sangat pelan di atas lantai dengan partikel debu
          beterbangan di dalam berkas; tetesan air dari stalaktit jatuh
          ke genangan kecil dan membentuk riak yang mengembang lalu
          hilang; bayangan sayap boss di dinding; lumut bercahaya redup. */}
      {(() => {
        const shaftX = Math.sin(sim.phase * 0.07) * 1.55;
        const shaftZ = -12.5 + Math.cos(sim.phase * 0.052) * 1.8;
        return (
          <group>
            {/* Retakan langit-langit sumber berkas */}
            {[0, 1, 2, 3].map((k) => (
              <mesh
                key={`ceil-crack-${k}`}
                position={[shaftX + 0.85 + (k - 1.5) * 0.34, 6.52, shaftZ + Math.sin(k * 2.2) * 0.22]}
                rotation={[0, k * 0.7, 0]}
              >
                <boxGeometry args={[0.42, 0.03, 0.07]} />
                <meshBasicMaterial color="#fef9c3" transparent opacity={0.75} depthWrite={false} />
              </mesh>
            ))}
            {/* Berkas miring dari retakan ke lantai */}
            <mesh position={[shaftX + 0.42, 3.25, shaftZ]} rotation={[0, 0, 0.13]}>
              <cylinderGeometry args={[0.45, 0.85, 6.6, 18, 1, true]} />
              <meshBasicMaterial color="#fef3c7" transparent opacity={0.045} depthWrite={false} side={2} />
            </mesh>
            <mesh position={[shaftX, 0.035, shaftZ]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.5, 1]}>
              <circleGeometry args={[0.85, 26]} />
              <meshBasicMaterial color="#fde68a" transparent opacity={0.08} depthWrite={false} />
            </mesh>
            {/* Partikel debu beterbangan di dalam berkas */}
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => {
              const drift = (sim.phase * 0.045 + k * 0.13) % 1;
              return (
                <mesh
                  key={`shaft-dust-${k}`}
                  position={[
                    shaftX + 0.75 - drift * 0.85 + Math.sin(sim.phase * 0.9 + k * 2.4) * 0.32,
                    6.1 - drift * 5.7,
                    shaftZ + Math.cos(sim.phase * 0.7 + k * 1.9) * 0.42,
                  ]}
                >
                  <sphereGeometry args={[0.032, 7, 6]} />
                  <meshBasicMaterial
                    color="#fef9c3"
                    transparent
                    opacity={0.65 * Math.sin(drift * Math.PI)}
                    depthWrite={false}
                  />
                </mesh>
              );
            })}
          </group>
        );
      })()}
      {/* Siluet kelelawar kecil melintas di depan berkas cahaya;
          bayangannya melintas di lantai gua. */}
      {(() => {
        const cyc = (sim.t % 17) / 17;
        if (cyc >= 0.16) return null;
        const p01 = cyc / 0.16;
        const dir = Math.floor(sim.t / 17) % 2 === 0 ? 1 : -1;
        const shaftX = Math.sin(sim.phase * 0.07) * 1.55;
        const shaftZ = -12.5 + Math.cos(sim.phase * 0.052) * 1.8;
        const bx = shaftX + dir * (-2.6 + p01 * 5.2);
        const by = 3.6 + Math.sin(p01 * Math.PI * 2.5) * 0.35;
        const flap = Math.sin(sim.phase * 14) * 0.7;
        return (
          <group>
            <group position={[bx, by, shaftZ + 0.6]} scale={0.95}>
              <mesh scale={[0.3, 0.4, 0.2]}>
                <sphereGeometry args={[1, 10, 8]} />
                <meshBasicMaterial color="#0c0a09" />
              </mesh>
              {[-1, 1].map((side) => (
                <mesh
                  key={side}
                  position={[side * 0.52, 0.1 + flap * 0.16, 0]}
                  rotation={[0, 0, side * (0.25 + flap * 0.55)]}
                  scale={[0.58, 0.15, 0.04]}
                >
                  <sphereGeometry args={[1, 10, 8]} />
                  <meshBasicMaterial color="#0c0a09" />
                </mesh>
              ))}
            </group>
            <mesh position={[bx + 0.35, 0.045, shaftZ + 0.9]} rotation={[-Math.PI / 2, 0, dir * 0.4]} scale={[1.5, 0.55, 1]}>
              <circleGeometry args={[0.55, 18]} />
              <meshBasicMaterial color="#09090b" transparent opacity={0.38 * Math.sin(p01 * Math.PI)} depthWrite={false} />
            </mesh>
          </group>
        );
      })()}
      {([[-3.4, -7], [3.5, -12], [-3.2, -17], [2.9, -5]] as Array<[number, number]>).map(([dx, dz], i) => {
        const cyc = (sim.phase * 0.42 + i * 0.27) % 1;
        const falling = cyc < 0.8;
        const ripple01 = falling ? 0 : (cyc - 0.8) / 0.2;
        return (
          <group key={`drip-${i}`}>
            {/* Genangan kecil di lantai bawah stalaktit */}
            <mesh position={[dx, 0.028, dz]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.45, 1]}>
              <circleGeometry args={[0.42, 22]} />
              <meshStandardMaterial color="#0c4a6e" roughness={0.15} metalness={0.35} transparent opacity={0.82} />
            </mesh>
            {falling && (
              <mesh position={[dx, 6.25 - (cyc / 0.8) * 6.05, dz]} scale={[0.045, 0.11, 0.045]}>
                <sphereGeometry args={[1, 8, 8]} />
                <meshBasicMaterial color="#7dd3fc" transparent opacity={0.85} depthWrite={false} />
              </mesh>
            )}
            {/* Riak memantulkan kilau kristal ungu di genangan */}
            {!falling && (
              <mesh position={[dx + 0.12, 0.06, dz + 0.1]} rotation={[sim.phase * 3 + i, sim.phase * 2, 0]}>
                <octahedronGeometry args={[0.07 * (1 - ripple01 * 0.5), 0]} />
                <meshBasicMaterial color="#c084fc" transparent opacity={0.9 * (1 - ripple01)} depthWrite={false} />
              </mesh>
            )}
            {!falling &&
              [0, 1].map((ring) => {
                const r01 = Math.max(0, Math.min(1, ripple01 - ring * 0.28));
                return r01 > 0 ? (
                  <mesh key={ring} position={[dx, 0.045, dz]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.45, 1]}>
                    <ringGeometry args={[0.05 + r01 * 0.34, 0.085 + r01 * 0.34, 20]} />
                    <meshBasicMaterial
                      color="#bae6fd"
                      transparent
                      opacity={0.85 * (1 - r01)}
                      side={2}
                      depthWrite={false}
                    />
                  </mesh>
                ) : null;
              })}
          </group>
        );
      })}
      {flipSmooth < 0.6 &&
        [-1, 1].map((side) => (
          <mesh
            key={`wingshadow-${side}`}
            position={[
              side * 4.32,
              3.5 + Math.sin(sim.phase * 0.85 + side) * 0.4,
              -15 + Math.sin(sim.phase * 0.5 + side * 2) * 1.6,
            ]}
            rotation={[0, 0, side * (0.3 + Math.sin(sim.phase * 0.85) * 0.18)]}
            scale={[0.07, 0.55, 1.8]}
          >
            <sphereGeometry args={[1, 14, 10]} />
            <meshBasicMaterial color="#09090b" transparent opacity={0.3 * (1 - flipSmooth)} depthWrite={false} />
          </mesh>
        ))}
      {/* Cahaya mulut gua di ujung koridor berdenyut sangat pelan
          seperti napas gua (di belakang boss raksasa). */}
      <mesh position={[0, 4.1, BOSS_Z - 1.15]} scale={[1, 1.12, 1]}>
        <circleGeometry args={[3.15 + Math.sin(sim.phase * 0.55) * 0.14, 36]} />
        <meshBasicMaterial
          color="#fde68a"
          transparent
          opacity={0.1 + (0.5 + 0.5 * Math.sin(sim.phase * 0.55)) * 0.09}
          depthWrite={false}
        />
      </mesh>
      {/* Aliran air kecil di kedua tepi gua: pita air tipis dengan
          kilau yang mengalir pelan ke arah Raka. */}
      {[-1, 1].map((side) => (
        <group key={`edge-stream-${side}`}>
          <mesh position={[side * 3.82, 0.035, -10]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.34, 26]} />
            <meshStandardMaterial color="#0c4a6e" roughness={0.15} metalness={0.35} transparent opacity={0.78} />
          </mesh>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
            const flowZ = -21 + ((sim.scroll * 0.55 + k * 3.1 + (side > 0 ? 1.4 : 0)) % 24);
            return (
              <mesh key={`stream-glint-${k}`} position={[side * 3.82 + Math.sin(k * 2.2 + sim.phase) * 0.06, 0.055, flowZ]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.5, 1.8, 1]}>
                <circleGeometry args={[0.09, 12]} />
                <meshBasicMaterial color="#bae6fd" transparent opacity={0.35 + Math.max(0, Math.sin(sim.phase * 2.2 + k * 1.9)) * 0.45} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      ))}
      {/* Lumut lantai di tepi jalur bergoyang sebentar saat Raka lewat
          di dekatnya, lalu kembali diam. */}
      {([-3.05, -1.28, 1.28, 3.05] as number[]).map((mx, i) => {
        const near01 = Math.max(0, 1 - Math.abs(sim.laneX - mx) / 1.5);
        const sway = Math.sin(sim.phase * 7 + i * 1.8) * (0.04 + near01 * 0.3);
        return (
          <group key={`floor-moss-${i}`} position={[mx, 0, RAKA_Z - 0.55 + (i % 2) * 1.15]} rotation={[sway * 0.7, 0, sway]}>
            {[0, 1, 2].map((k) => (
              <mesh key={k} position={[(k - 1) * 0.13, 0.11 + (k % 2) * 0.05, (k - 1) * 0.07]} rotation={[0.18, 0, (k - 1) * 0.35]}>
                <coneGeometry args={[0.075, 0.3 + (k % 2) * 0.12, 7]} />
                <meshStandardMaterial color="#166534" emissive="#22c55e" emissiveIntensity={0.14 + near01 * 0.4} roughness={1} />
              </mesh>
            ))}
            <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.35, 1]}>
              <circleGeometry args={[0.24, 16]} />
              <meshStandardMaterial color="#14532d" roughness={1} transparent opacity={0.9} />
            </mesh>
          </group>
        );
      })}
      {/* Jamur bercahaya di dinding berdenyut mengikuti irama kepakan boss */}
      {([[-4.28, 0.85, -6.5], [4.28, 1.5, -9.5], [-4.28, 1.9, -13.5], [4.28, 0.8, -15.5], [-4.28, 1.2, -19]] as Array<[number, number, number]>).map(([mx, my, mz], i) => {
        const pulse = 0.5 + 0.5 * Math.sin(sim.bossWingPhase * Math.PI * 2 + i * 0.9);
        return (
          <group key={`glow-mushroom-${i}`} position={[mx, my, mz]}>
            <mesh position={[mx < 0 ? 0.1 : -0.1, -0.14, 0]} rotation={[0, 0, mx < 0 ? -0.5 : 0.5]}>
              <cylinderGeometry args={[0.045, 0.065, 0.3, 7]} />
              <meshStandardMaterial color="#e7e5e4" roughness={0.9} />
            </mesh>
            <mesh scale={[0.24 + pulse * 0.05, 0.15 + pulse * 0.035, 0.24 + pulse * 0.05]}>
              <sphereGeometry args={[1, 12, 9]} />
              <meshStandardMaterial color="#155e75" emissive="#22d3ee" emissiveIntensity={0.35 + pulse * 1.15} roughness={0.5} />
            </mesh>
            <mesh scale={[0.34 + pulse * 0.12, 0.22 + pulse * 0.07, 0.34 + pulse * 0.12]}>
              <sphereGeometry args={[1, 12, 9]} />
              <meshBasicMaterial color="#67e8f9" transparent opacity={0.08 + pulse * 0.14} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* Aliran air tipis merambat turun di dinding + jejak basah berkilau */}
      {[-1, 1].map((side) => {
        const cyc = (sim.phase * 0.11 + (side > 0 ? 0.45 : 0)) % 1;
        const headY = 5.6 - cyc * 4.6;
        return (
          <group key={`wall-stream-${side}`}>
            <mesh position={[side * 4.3, (5.7 + headY) / 2, side < 0 ? -11.5 : -14.5]} scale={[0.035, Math.max(0.1, (5.7 - headY) / 2), 0.09]}>
              <sphereGeometry args={[1, 8, 8]} />
              <meshBasicMaterial color="#bae6fd" transparent opacity={0.4} depthWrite={false} />
            </mesh>
            <mesh position={[side * 4.3, headY, side < 0 ? -11.5 : -14.5]} scale={[0.055, 0.13, 0.075]}>
              <sphereGeometry args={[1, 8, 8]} />
              <meshBasicMaterial color="#e0f2fe" transparent opacity={0.85} depthWrite={false} />
            </mesh>
            {[0, 1, 2].map((k) => (
              <mesh
                key={`wet-glint-${k}`}
                position={[side * 4.29, 5.3 - k * 1.35 - cyc * 0.4, (side < 0 ? -11.5 : -14.5) + (k - 1) * 0.16]}
                scale={[0.03, 0.42, 0.07]}
              >
                <sphereGeometry args={[1, 8, 8]} />
                <meshBasicMaterial color="#7dd3fc" transparent opacity={0.16 + Math.max(0, Math.sin(sim.phase * 2.4 + k * 2 + side)) * 0.22} depthWrite={false} />
              </mesh>
            ))}
          </group>
        );
      })}
      {([[-4.25, 1.25, -8], [4.25, 2.5, -11], [-4.25, 2.7, -15], [4.25, 1.1, -17]] as Array<[number, number, number]>).map(([mx, my, mz], i) => (
        <mesh key={`moss-${i}`} position={[mx, my, mz]} scale={[0.1, 0.42, 0.75]}>
          <sphereGeometry args={[1, 12, 10]} />
          <meshStandardMaterial
            color="#14532d"
            emissive="#22c55e"
            emissiveIntensity={0.22 + Math.max(0, Math.sin(sim.phase * 0.35 + i * 1.9)) * 0.3}
            roughness={1}
          />
        </mesh>
      ))}
      {/* Kristal gua berkilau redup di dinding */}
      {[-3.95, 3.95].map((x, side) =>
        [-4, -10, -16].map((z, k) => (
          <mesh key={`${side}-${k}`} position={[x, 1.6 + (k % 2) * 1.1, z]} rotation={[0.4, k, 0.3]}>
            <octahedronGeometry args={[0.22, 0]} />
            <meshStandardMaterial
              color="#a78bfa"
              emissive="#7c3aed"
              emissiveIntensity={0.35 + Math.max(0, Math.sin(sim.phase * 1.8 + k * 2 + side * 3)) * 0.7}
              roughness={0.25}
            />
          </mesh>
        )),
      )}
      {/* Stalagmit kecil di lantai antar jalur */}
      {[-1.25, 1.25].map((x, side) =>
        [-5, -11, -17].map((z, k) => (
          <mesh key={`stag-${side}-${k}`} position={[x, 0.3, z + side * 2]} castShadow>
            <coneGeometry args={[0.24, 0.62 + (k % 2) * 0.22, 7]} />
            <meshStandardMaterial color="#57534e" roughness={1} />
          </mesh>
        )),
      )}
      {sim.obs.filter((ob) => ob.z < RAKA_Z + 0.35).map((ob) => {
        if (ob.kind === 'boulder')
          return <LaneBoulder key={ob.id} laneIndex={ob.lane} position={[(LANE_X[ob.lane + 1] ?? 0), 0, ob.z]} scale={1.7} />;
        if (ob.kind === 'weapon') {
          // Amunisi utama di tengah jalur + tumpukan kecil di tepi jalur
          // dengan kilau sesuai jenisnya (kapak emas, tombak hijau,
          // kristal ungu). Tumpukan digeser ke arah tengah arena pada
          // jalur samping agar selalu utuh di bingkai aman.
          const laneX = LANE_X[ob.lane + 1] ?? 0;
          const pileSide = ob.lane === 1 ? -1 : 1;
          const pileX = laneX + pileSide * 0.62;
          const glowColor = AMMO_GLOW[ob.weapon];
          return (
            <group key={ob.id}>
              <ThrowableWeapon weaponType={ob.weapon} position={[laneX, PICKUP_Y, ob.z]} isPickup spinPhase={sim.phase} phase={sim.phase} scale={1.15} />
              <group position={[pileX, 0, ob.z + 0.15]}>
                <mesh position={[0, 0.07, 0]} scale={[1.15, 0.42, 1]}>
                  <dodecahedronGeometry args={[0.3, 0]} />
                  <meshStandardMaterial color="#44403c" roughness={1} />
                </mesh>
                <ThrowableWeapon weaponType={ob.weapon} position={[-0.14, 0.34, 0]} rotation={[0.2, 0.6, -0.5]} phase={sim.phase} scale={0.52} />
                <ThrowableWeapon weaponType={ob.weapon} position={[0.16, 0.3, 0.08]} rotation={[-0.15, -0.4, 0.55]} phase={sim.phase} scale={0.46} />
                <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.34, 0.44, 22]} />
                  <meshBasicMaterial
                    color={glowColor}
                    transparent
                    opacity={0.5 + Math.sin(sim.phase * 4 + ob.id) * 0.22}
                    side={2}
                    depthWrite={false}
                  />
                </mesh>
                {[0, 1, 2].map((k) => {
                  const a = sim.phase * 2.6 + k * ((Math.PI * 2) / 3) + ob.id;
                  return (
                    <mesh key={k} position={[Math.cos(a) * 0.34, 0.42 + Math.sin(sim.phase * 5 + k * 2) * 0.1, Math.sin(a) * 0.2]}>
                      <octahedronGeometry args={[0.045, 0]} />
                      <meshBasicMaterial color={glowColor} transparent opacity={0.9} depthWrite={false} />
                    </mesh>
                  );
                })}
              </group>
            </group>
          );
        }
        if (ob.kind === 'crystal')
          return <ThrowableWeapon key={ob.id} weaponType="crystal" position={[(LANE_X[ob.lane + 1] ?? 0), PICKUP_Y, ob.z]} isPickup spinPhase={sim.phase} phase={sim.phase} />;
        // Stalaktit menunduk MENEMPEL langit-langit gua (atap y~6,5):
        // pangkal menyambung ke atap tanpa celah udara, ujung berhenti
        // di y=1,5 (celah cukup untuk Raka berguling), selebar satu
        // jalur, dengan bayangan + cincin penanda di lantai.
        // Stalaktit baru tumbuh dari atap saat muncul di kejauhan
        // (penuh jauh sebelum tiba di Raka; aturan menunduk tetap sama).
        const grow01 = Math.max(0.3, Math.min(1, (ob.z + 27) / 6));
        return (
          <group key={ob.id} position={[(LANE_X[ob.lane + 1] ?? 0), 0, ob.z]}>
            <group
              position={[0, 6.55, 0]}
              rotation={[
                Math.sin(sim.phase * 1.6 + ob.id) * 0.012 +
                  (ob.swingAge !== undefined && ob.swingAge < 2.4
                    ? Math.sin(ob.swingAge * 4.6) * 0.045 * Math.exp(-ob.swingAge * 1.35)
                    : 0),
                0,
                Math.sin(sim.phase * 1.3 + ob.id * 1.7) * 0.02 +
                  (ob.swingAge !== undefined && ob.swingAge < 2.4
                    ? Math.sin(ob.swingAge * 5.1 + 0.7) * 0.06 * Math.exp(-ob.swingAge * 1.35)
                    : 0),
              ]}
            >
              <group scale={[1.5, grow01, 1.5]}>
                <group position={[0, -6.55, 0]}>
                  <CaveStalactite laneIndex={ob.lane} position={[0, 0, 0]} ceilY={6.55} length={5.05} dropProgress={0} />
                </group>
              </group>
            </group>
            {/* Retakan kecil di langit-langit saat stalaktit tumbuh */}
            {grow01 < 1 &&
              [0.3, 1.5, 2.7, 3.9, 5.1].map((a, i) => (
                <mesh
                  key={`ceilcrack-${i}`}
                  position={[Math.cos(a) * 0.55, 6.47, Math.sin(a) * 0.55]}
                  rotation={[0, -a, 0]}
                >
                  <boxGeometry args={[0.55 * grow01 + 0.15, 0.02, 0.035]} />
                  <meshBasicMaterial color="#0c0a09" transparent opacity={0.85 * (1 - grow01) + 0.1} depthWrite={false} />
                </mesh>
              ))}
            {/* Debu menetes dari ujung stalaktit */}
            {[0, 1].map((k) => {
              const cyc = (sim.phase * 0.9 + k * 0.5 + (ob.id % 5) * 0.17) % 1;
              return (
                <mesh key={k} position={[Math.sin(ob.id + k) * 0.15, 1.45 - cyc * 1.25, 0]}>
                  <sphereGeometry args={[0.03 + cyc * 0.02, 6, 6]} />
                  <meshBasicMaterial color="#d6d3d1" transparent opacity={0.55 * (1 - cyc)} depthWrite={false} />
                </mesh>
              );
            })}
            {/* Ujung berkilau samar: jalur menunduk terbaca */}
            <mesh position={[0, 1.52, 0]}>
              <sphereGeometry args={[0.09, 10, 8]} />
              <meshBasicMaterial
                color="#fde68a"
                transparent
                opacity={0.35 + Math.sin(sim.phase * 4 + ob.id) * 0.2}
                depthWrite={false}
              />
            </mesh>
            {/* Kerah batu di pangkal: sambungan visual ke atap */}
            <mesh position={[0, 6.35, 0]} scale={[1.25, 0.55, 1.25]}>
              <dodecahedronGeometry args={[0.55, 0]} />
              <meshStandardMaterial color="#57493a" roughness={1} />
            </mesh>
            {/* Bayangan bergerak di lantai mengikuti stalaktit saat
                mendekat (makin besar/pekat + bergeser), cincin telegraf. */}
            {(() => {
              const near01 = Math.max(0, Math.min(1, (ob.z + 18) / 19));
              return (
                <mesh
                  position={[Math.sin(sim.phase * 1.3 + ob.id * 1.7) * 0.1 * near01, 0.03, -0.35 + near01 * 0.5]}
                  rotation={[-Math.PI / 2, 0, 0]}
                  scale={[0.8 + near01 * 0.45, 1.15 + near01 * 0.6, 1]}
                >
                  <circleGeometry args={[0.62, 22]} />
                  <meshBasicMaterial color="#0c0a09" transparent opacity={0.28 + near01 * 0.24} depthWrite={false} />
                </mesh>
              );
            })()}
            {/* Ujung meneteskan air ke genangan mungil beriak di lantai */}
            {(() => {
              const cyc = (sim.phase * 0.55 + (ob.id % 7) * 0.19) % 1;
              const fall01 = Math.min(1, cyc / 0.62);
              const ripple01 = Math.max(0, (cyc - 0.62) / 0.38);
              return (
                <group>
                  <mesh position={[0.18, 0.032, 0.3]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.4, 1]}>
                    <circleGeometry args={[0.24, 18]} />
                    <meshStandardMaterial color="#0c4a6e" roughness={0.15} metalness={0.3} transparent opacity={0.75} />
                  </mesh>
                  {fall01 < 1 && (
                    <mesh position={[0.18, 1.46 - fall01 * fall01 * 1.4, 0.3]} scale={[0.04, 0.1, 0.04]}>
                      <sphereGeometry args={[1, 8, 8]} />
                      <meshBasicMaterial color="#7dd3fc" transparent opacity={0.9} depthWrite={false} />
                    </mesh>
                  )}
                  {ripple01 > 0 &&
                    [0, 1].map((ring) => {
                      const r01 = Math.max(0, Math.min(1, ripple01 - ring * 0.3));
                      return r01 > 0 ? (
                        <mesh key={`puddle-ripple-${ring}`} position={[0.18, 0.048, 0.3]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.4, 1]}>
                          <ringGeometry args={[0.04 + r01 * 0.17, 0.07 + r01 * 0.17, 18]} />
                          <meshBasicMaterial color="#bae6fd" transparent opacity={0.85 * (1 - r01)} side={2} depthWrite={false} />
                        </mesh>
                      ) : null;
                    })}
                </group>
              );
            })()}
            <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.5, 1]}>
              <ringGeometry args={[0.62, 0.78, 22]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.75} side={2} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {/* Hembusan debu tipis dari ujung stalaktit yang berhasil ditundukki */}
      {sim.dustPuffs.map((puff, i) => (
        <group key={`dustpuff-${i}`} position={[puff.x, 1.5, puff.z]}>
          {[0, 1, 2].map((k) => (
            <mesh
              key={k}
              position={[(k - 1) * 0.22 * (0.4 + puff.age), puff.age * 0.25 - k * 0.06, puff.age * 0.5]}
              scale={0.12 + puff.age * 0.4}
            >
              <sphereGeometry args={[1, 9, 7]} />
              <meshBasicMaterial color="#d6d3d1" transparent opacity={0.45 * Math.max(0, 1 - puff.age / 0.9)} depthWrite={false} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Jejak cahaya kristal bertahan sejenak lalu memudar. */}
      {sim.crystalTrail.map((c, i) => (
        <mesh key={`crystal-trail-${i}`} position={[c.x, c.y, c.z]} rotation={[sim.phase * 4 + i, sim.phase * 3, 0]}>
          <octahedronGeometry args={[0.13 * (1 - c.age / 0.5) + 0.03, 0]} />
          <meshBasicMaterial color="#c084fc" transparent opacity={0.75 * Math.max(0, 1 - c.age / 0.5)} depthWrite={false} />
        </mesh>
      ))}
      {/* Lemparan kena: kilau menumpuk menjadi bintang kecil yang
          bertahan sebentar; kena 3x beruntun berkilau lebih terang. */}
      {sim.hitStarFx.map((hs, i) => {
        const p01 = hs.age / 0.95;
        const bright = hs.streak >= 3;
        const env = Math.sin(Math.min(1, p01) * Math.PI);
        const base = (0.16 + hs.streak * 0.055) * (bright ? 1.45 : 1);
        return (
          <group key={`hit-star-${i}`} position={[hs.x, BOSS_TARGET_Y + p01 * 0.22, BOSS_Z + 2.02]} rotation={[0, 0, sim.phase * (bright ? 3.4 : 1.8) + i]}>
            <mesh>
              <octahedronGeometry args={[base * (0.75 + env * 0.45), 0]} />
              <meshBasicMaterial color={bright ? '#fef08a' : '#f5d0fe'} transparent opacity={(bright ? 1 : 0.82) * (1 - p01 * 0.75)} depthWrite={false} />
            </mesh>
            {[0, Math.PI / 2].map((a, k) => (
              <mesh key={k} rotation={[0, 0, a]} scale={[1, 0.16, 0.16]}>
                <sphereGeometry args={[base * (2.1 + env * (bright ? 1.5 : 0.8)), 10, 7]} />
                <meshBasicMaterial color={bright ? '#fde047' : '#e9d5ff'} transparent opacity={(bright ? 0.95 : 0.65) * env} depthWrite={false} />
              </mesh>
            ))}
            {bright && (
              <mesh scale={[1.7, 1.7, 0.5]}>
                <sphereGeometry args={[base, 12, 9]} />
                <meshBasicMaterial color="#fef9c3" transparent opacity={0.5 * env} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}
      {/* Kristal mengenai boss: ledakan cahaya kecil berbentuk bintang. */}
      {sim.crystalBurstT > 0 &&
        (() => {
          const p01 = 1 - sim.crystalBurstT / 0.55;
          return (
            <group position={[sim.crystalBurstX, BOSS_TARGET_Y, BOSS_Z + 1.95]}>
              <mesh>
                <sphereGeometry args={[0.22 + p01 * 0.3, 12, 10]} />
                <meshBasicMaterial color="#f5d0fe" transparent opacity={0.85 * (1 - p01)} depthWrite={false} />
              </mesh>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
                const a = (k / 8) * Math.PI * 2;
                const len = 0.45 + p01 * 0.95;
                return (
                  <mesh
                    key={k}
                    position={[Math.cos(a) * len * 0.62, Math.sin(a) * len * 0.62, 0]}
                    rotation={[0, 0, a - Math.PI / 2]}
                  >
                    <coneGeometry args={[0.09 * (1 - p01 * 0.5), len, 5]} />
                    <meshBasicMaterial color="#e879f9" transparent opacity={0.9 * (1 - p01)} depthWrite={false} />
                  </mesh>
                );
              })}
            </group>
          );
        })()}
      {/* Serpihan lemparan yang meleset menghantam dinding gua: kepulan debu
          kecil + bekas retak samar yang memudar perlahan. */}
      {sim.wallHits.map((wh, i) => {
        const dust01 = Math.min(1, wh.age / 0.7);
        const crackFade = Math.max(0, 1 - wh.age / 2.6);
        return (
          <group key={`wall-hit-${i}`} position={[wh.side * 4.28, wh.y, BOSS_Z + 1.6]}>
            {[0, 1, 2, 3].map((k) => (
              <mesh
                key={`wall-dust-${k}`}
                position={[-wh.side * (0.12 + dust01 * 0.35), (k - 1.5) * 0.2 + dust01 * 0.22, (k % 2 - 0.5) * 0.4]}
                scale={0.1 + dust01 * 0.26}
              >
                <sphereGeometry args={[1, 9, 7]} />
                <meshBasicMaterial color="#d6d3d1" transparent opacity={0.45 * (1 - dust01)} depthWrite={false} />
              </mesh>
            ))}
            {[0.4, 1.5, 2.6, 3.8, 5.0].map((a, k) => (
              <mesh
                key={`wall-crack-${k}`}
                position={[0, Math.sin(a) * 0.34, Math.cos(a) * 0.34]}
                rotation={[a, 0, 0]}
              >
                <boxGeometry args={[0.025, 0.62, 0.035]} />
                <meshBasicMaterial color="#e7e5e4" transparent opacity={0.6 * crackFade} depthWrite={false} />
              </mesh>
            ))}
          </group>
        );
      })}
      {sim.projs.map((p) => {
        const f = Math.min(1, p.flight);
        const targetX = p.lane * 0.9;
        const [x, y, z] = projPos(p);
        return (
          <group key={p.id}>
            {/* Jejak gerak: kapak/tombak/kristal meninggalkan sisa lintasan */}
            {(p.weapon === 'crystal' ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 4, 5]).map((k) => {
              const tf = Math.max(0, f - k * (p.weapon === 'crystal' ? 0.03 : 0.04));
              // Jejak tipis sesuai amunisi: kapak berputar (titik lebar
              // bergeser melengkung), tombak lurus (titik kecil segaris),
              // kristal kilau pelangi sangat tipis.
              const rainbow = ['#fda4af', '#fdba74', '#fde68a', '#86efac', '#67e8f9', '#a5b4fc', '#f0abfc', '#fda4af'];
              const sway = p.weapon === 'axe' ? Math.sin(tf * Math.PI * 6) * 0.14 : 0;
              return (
                <mesh
                  key={k}
                  position={[
                    p.fromX + (targetX - p.fromX) * tf + sway,
                    p.fromY + (BOSS_TARGET_Y - p.fromY) * tf + Math.sin(tf * Math.PI) * 1.5 + (p.weapon === 'axe' ? Math.cos(tf * Math.PI * 6) * 0.1 : 0),
                    p.fromZ + (BOSS_Z + 1.4 - p.fromZ) * tf,
                  ]}
                  scale={p.weapon === 'spear' ? [0.55, 0.55, 2.4] : p.weapon === 'axe' ? [1.5, 0.7, 1] : [1, 1, 1]}
                >
                  <sphereGeometry args={[Math.max(0.02, 0.09 - k * 0.014), 8, 8]} />
                  <meshBasicMaterial
                    color={p.weapon === 'crystal' ? (rainbow[k - 1] ?? '#67e8f9') : p.weapon === 'axe' ? '#d6d3d1' : '#a7f3d0'}
                    transparent
                    opacity={p.weapon === 'crystal' ? Math.max(0.04, 0.34 - k * 0.04) : Math.max(0.05, 0.52 - k * 0.1)}
                    depthWrite={false}
                  />
                </mesh>
              );
            })}
            <ThrowableWeapon
              weaponType={p.weapon}
              position={[x, y, z]}
              flight={f}
              phase={sim.phase}
              scale={1.3}
            />
          </group>
        );
      })}
      {/* Angka kecil melayang sebentar dari titik kena boss (teks
          bingkai-aman, menyusut otomatis; nilai sesuai skor/damage). */}
      {sim.hitPlusFx.map((fx, i) => {
        const p01 = fx.age / 0.95;
        const env = p01 < 0.15 ? p01 / 0.15 : p01 > 0.7 ? Math.max(0, (1 - p01) / 0.3) : 1;
        return (
          <SafeFloatingText
            key={`hit-plus-${i}`}
            text={fx.value >= 0 ? `+${fx.value}` : `${fx.value}`}
            color={fx.value >= 0 ? '#fde68a' : '#fda4af'}
            position={[Math.max(-1.6, Math.min(1.6, fx.x)), BOSS_TARGET_Y + 0.55 + p01 * 0.8, BOSS_Z + 2.1]}
            opacity={env}
            baseHeight={0.5}
          />
        );
      })}
      {/* Orang ketiga (pengecualian Lari Gua): kamera di belakang-atas,
          Raka kelihatan sebadan sedang berlari seperti endless runner. */}
      <group
        position={[
          sim.laneX,
          (sim.jumpT >= 0 ? Math.sin(Math.min(1, sim.jumpT) * Math.PI) * (REF.bat.jumpHeight - 0.73) : 0) +
            recoverHop -
            (sim.ammoPickupT > 0 && sim.jumpT < 0 && sim.rollT < 0
              ? Math.sin((1 - sim.ammoPickupT / 0.72) * Math.PI) * 0.2
              : 0),
          RAKA_Z - throwStep +
            (sim.staggerT > 0 ? Math.sin((1 - sim.staggerT / 0.45) * Math.PI) * 0.38 : 0),
        ]}
        // Melempar: tubuh condong ke depan mengikuti arah lemparan.
        // Kena serbuan: terhuyung setengah langkah ke belakang.
        rotation={[
          -throwStep * 0.9 -
            (sim.staggerT > 0 ? Math.sin((1 - sim.staggerT / 0.45) * Math.PI) * 0.16 : 0),
          // Sesudah melepas proyektil badan sedikit berputar mengikuti
          // arah lempar, lalu kembali lurus.
          sim.throwFollowT > 0
            ? Math.sin((1 - sim.throwFollowT / 0.45) * Math.PI) *
              (sim.throwFollowDir === 0 ? 0.14 : sim.throwFollowDir * 0.26)
            : 0,
          -sim.lean01 * 0.3 + (sim.clutchT > 0 ? Math.sin((1 - sim.clutchT / 0.9) * Math.PI) * 0.15 : 0),
        ]}
      >
      <RakaPlayerRig
        position={[0, 0, 0]}
        rotationY={Math.PI - sim.lean01 * 0.38}
        actionState={sim.jumpT >= 0 ? 'jump' : sim.rollT >= 0 ? 'roll' : sim.throwT >= 0 ? 'throw' : 'run'}
        actionProgress={sim.jumpT >= 0 ? sim.jumpT : sim.rollT >= 0 ? sim.rollT : sim.throwT >= 0 ? sim.throwT : 0}
        phase={sim.phase}
        scale={1.12}
      />
      </group>
      {/* Tindak lanjut lemparan: lengan tetap terulur sebentar ke arah
          lempar sesudah proyektil lepas (visual saja). */}
      {sim.throwFollowT > 0 &&
        (() => {
          const env = Math.sin((1 - sim.throwFollowT / 0.45) * Math.PI);
          return (
            <group position={[sim.laneX, 0, RAKA_Z]}>
              <mesh
                position={[-0.37 + sim.throwFollowDir * 0.1 * env, 1.28, -0.34]}
                rotation={[Math.PI / 2 - 0.28, 0, sim.throwFollowDir * 0.22 * env]}
              >
                <cylinderGeometry args={[0.055, 0.065, 0.58, 8]} />
                <meshStandardMaterial color="#b45309" roughness={0.85} transparent opacity={0.35 + env * 0.65} />
              </mesh>
              <mesh position={[-0.37 + sim.throwFollowDir * 0.16 * env, 1.42, -0.62]}>
                <sphereGeometry args={[0.085, 10, 8]} />
                <meshStandardMaterial color="#f2c094" roughness={0.8} transparent opacity={0.35 + env * 0.65} />
              </mesh>
              {/* Bayangan gerak samar lengan sesudah melempar */}
              {[1, 2].map((k) => (
                <mesh
                  key={`arm-ghost-${k}`}
                  position={[-0.37 + sim.throwFollowDir * 0.1 * env, 1.28 + k * 0.13, -0.34 + k * 0.17]}
                  rotation={[Math.PI / 2 - 0.28 - k * 0.38, 0, sim.throwFollowDir * 0.22 * env]}
                >
                  <cylinderGeometry args={[0.055, 0.065, 0.58, 8]} />
                  <meshBasicMaterial color="#fde68a" transparent opacity={0.3 * env * (1 - k * 0.32)} depthWrite={false} />
                </mesh>
              ))}
            </group>
          );
        })()}
      {/* Melompat: rambut dan pakaian Raka berkibar sebentar */}
      {sim.jumpT >= 0 &&
        (() => {
          const jumpY = Math.sin(Math.min(1, sim.jumpT) * Math.PI) * (REF.bat.jumpHeight - 0.73);
          const env = Math.sin(Math.min(1, sim.jumpT) * Math.PI);
          return (
            <group position={[sim.laneX, jumpY, RAKA_Z]}>
              {[0, 1, 2].map((k) => (
                <mesh
                  key={`jump-hair-${k}`}
                  position={[(k - 1) * 0.13, 1.66 + Math.sin(sim.phase * 21 + k * 2.1) * 0.05 * env, 0.3 + env * 0.16]}
                  rotation={[1.0 + Math.sin(sim.phase * 23 + k) * 0.5 * env, 0, (k - 1) * 0.45]}
                  scale={[0.11, 0.32, 0.03]}
                >
                  <boxGeometry args={[1, 1, 1]} />
                  <meshStandardMaterial color="#1c1917" roughness={0.9} side={2} transparent opacity={0.35 + env * 0.65} />
                </mesh>
              ))}
              {[-1, 1].map((side) => (
                <mesh
                  key={`jump-cloth-${side}`}
                  position={[side * 0.37, 0.8 + Math.sin(sim.phase * 19 + side * 2) * 0.08 * env, 0.38 + env * 0.14]}
                  rotation={[0.85 + Math.sin(sim.phase * 21 + side) * 0.55 * env, side * 0.4, side * 0.65]}
                  scale={[0.22, 0.38, 0.025]}
                >
                  <boxGeometry args={[1, 1, 1]} />
                  <meshStandardMaterial color={side < 0 ? '#c8643c' : '#14b8a6'} roughness={0.85} side={2} transparent opacity={0.35 + env * 0.65} />
                </mesh>
              ))}
            </group>
          );
        })()}
      {/* Pindah jalur cepat: bayangan gerak samar di belakang Raka */}
      {Math.abs(sim.lean01) > 0.25 && (
        <group position={[sim.laneX - sim.lean01 * 0.55, 0, RAKA_Z + 0.22]} rotation={[0, 0, -sim.lean01 * 0.22]}>
          <mesh position={[0, 0.85, 0]} scale={[0.34, 0.62, 0.24]}>
            <sphereGeometry args={[1, 12, 10]} />
            <meshBasicMaterial color="#a5f3fc" transparent opacity={Math.min(0.34, Math.abs(sim.lean01) * 0.3)} depthWrite={false} />
          </mesh>
          <mesh position={[0, 1.62, 0]}>
            <sphereGeometry args={[0.24, 12, 10]} />
            <meshBasicMaterial color="#a5f3fc" transparent opacity={Math.min(0.34, Math.abs(sim.lean01) * 0.3)} depthWrite={false} />
          </mesh>
        </group>
      )}
      {/* Bayangan Raka meregang di puncak lompatan */}
      {sim.jumpT >= 0 &&
        (() => {
          const env = Math.sin(Math.min(1, sim.jumpT) * Math.PI);
          return (
            <mesh position={[sim.laneX, 0.045, RAKA_Z + env * 0.38]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.62 + env * 0.55, 1.05 + env * 1.15, 1]}>
              <circleGeometry args={[0.52, 22]} />
              <meshBasicMaterial color="#09090b" transparent opacity={0.34 - env * 0.13} depthWrite={false} />
            </mesh>
          );
        })()}
      {/* Bekas goresan kecil di lantai tempat Raka mendarat */}
      {sim.jumpScratches.map((sc, i) => (
        <group key={`jump-scratch-${i}`} position={[sc.x, 0.05, sc.z]}>
          {[-0.16, 0, 0.16].map((off, k) => (
            <mesh key={k} position={[off, 0, k * 0.05]} rotation={[0, off * 1.6, 0]}>
              <boxGeometry args={[0.035, 0.018, 0.42]} />
              <meshBasicMaterial color="#1c1917" transparent opacity={0.65 * Math.max(0, 1 - sc.age / 1.4)} depthWrite={false} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Kena serbuan: Raka memegangi sisi badan sebentar sambil
          terhuyung kecil, lalu kembali berlari (visual saja). */}
      {sim.clutchT > 0 &&
        (() => {
          const env = Math.sin(Math.min(1, 1 - sim.clutchT / 0.9) * Math.PI);
          return (
            <group position={[sim.laneX, 0, RAKA_Z + (sim.staggerT > 0 ? Math.sin((1 - sim.staggerT / 0.45) * Math.PI) * 0.38 : 0)]}>
              <mesh position={[0.3, 0.98, 0.3]} rotation={[0.25, 0, 1.05 - env * 0.25]}>
                <cylinderGeometry args={[0.055, 0.065, 0.46, 8]} />
                <meshStandardMaterial color="#b45309" roughness={0.85} transparent opacity={0.35 + env * 0.65} />
              </mesh>
              <mesh position={[0.34, 0.78, 0.34]}>
                <sphereGeometry args={[0.09, 10, 8]} />
                <meshStandardMaterial color="#f2c094" roughness={0.8} transparent opacity={0.35 + env * 0.65} />
              </mesh>
              {[0, 1, 2].map((k) => (
                <mesh key={`clutch-star-${k}`} position={[0.42 + Math.sin(sim.phase * 9 + k * 2.1) * 0.12, 1.05 + k * 0.14, 0.36]}>
                  <octahedronGeometry args={[0.04, 0]} />
                  <meshBasicMaterial color="#fde047" transparent opacity={0.85 * env} depthWrite={false} />
                </mesh>
              ))}
            </group>
          );
        })()}
      {/* Cincin debu kecil mengembang di kaki (menunduk/mendarat) */}
      {sim.dustRings.map((ring, i) => {
        const p01 = ring.age / 0.65;
        return (
          <mesh key={`dust-ring-${i}`} position={[ring.x, 0.05, ring.z]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.35, 1]}>
            <ringGeometry args={[0.16 + p01 * 0.5, 0.24 + p01 * 0.5, 26]} />
            <meshBasicMaterial color="#e7e5e4" transparent opacity={0.55 * (1 - p01)} side={2} depthWrite={false} />
          </mesh>
        );
      })}
      {/* Pindah jalur dua kali cepat: rambut dan pakaian berkibar
          lebih kuat sebentar (visual saja). */}
      {sim.doubleLaneT > 0 &&
        (() => {
          const env = Math.sin((1 - sim.doubleLaneT / 0.7) * Math.PI);
          return (
            <group position={[sim.laneX, 0, RAKA_Z]}>
              {[0, 1, 2, 3].map((k) => (
                <mesh
                  key={`double-hair-${k}`}
                  position={[(k - 1.5) * 0.12, 1.64 + Math.sin(sim.phase * 30 + k * 2.1) * 0.08 * env, 0.32 + env * 0.26]}
                  rotation={[1.25 + Math.sin(sim.phase * 32 + k) * 0.75 * env, 0, (k - 1.5) * 0.55]}
                  scale={[0.12, 0.42, 0.03]}
                >
                  <boxGeometry args={[1, 1, 1]} />
                  <meshStandardMaterial color="#1c1917" roughness={0.9} side={2} transparent opacity={env} />
                </mesh>
              ))}
              {[-1, 1].map((side) => (
                <mesh
                  key={`double-cloth-${side}`}
                  position={[side * 0.4, 0.76 + Math.sin(sim.phase * 27 + side * 2) * 0.12 * env, 0.42 + env * 0.22]}
                  rotation={[1.05 + Math.sin(sim.phase * 29 + side) * 0.8 * env, side * 0.5, side * 0.85]}
                  scale={[0.27, 0.48, 0.025]}
                >
                  <boxGeometry args={[1, 1, 1]} />
                  <meshStandardMaterial color={side < 0 ? '#c8643c' : '#14b8a6'} roughness={0.85} side={2} transparent opacity={env} />
                </mesh>
              ))}
              {[-1, 1].map((side) => (
                <mesh key={`double-wind-${side}`} position={[side * 0.62, 1.05, 0.5]} rotation={[0, 0, side * 0.25]}>
                  <boxGeometry args={[0.5 * env + 0.05, 0.035, 0.035]} />
                  <meshBasicMaterial color="#e0f2fe" transparent opacity={0.65 * env} depthWrite={false} />
                </mesh>
              ))}
            </group>
          );
        })()}
      {/* Hembusan udara stalaktit: rambut/pakaian Raka berkibar sebentar */}
      {sim.gustT > 0 &&
        (() => {
          const env = Math.sin((1 - sim.gustT / 0.65) * Math.PI);
          return (
            <group position={[sim.laneX, 0, RAKA_Z]}>
              {[0, 1, 2].map((k) => (
                <mesh
                  key={`hair-gust-${k}`}
                  position={[(k - 1) * 0.13, 1.62 + Math.sin(sim.phase * 20 + k * 2.1) * 0.05 * env, 0.3 + env * 0.14]}
                  rotation={[0.9 + Math.sin(sim.phase * 22 + k) * 0.5 * env, 0, (k - 1) * 0.4]}
                  scale={[0.11, 0.3, 0.03]}
                >
                  <boxGeometry args={[1, 1, 1]} />
                  <meshStandardMaterial color="#1c1917" roughness={0.9} side={2} transparent opacity={env} />
                </mesh>
              ))}
              {[-1, 1].map((side) => (
                <mesh
                  key={`cloth-gust-${side}`}
                  position={[side * 0.36, 0.78 + Math.sin(sim.phase * 18 + side * 2) * 0.08 * env, 0.38 + env * 0.12]}
                  rotation={[0.8 + Math.sin(sim.phase * 20 + side) * 0.55 * env, side * 0.4, side * 0.6]}
                  scale={[0.22, 0.36, 0.025]}
                >
                  <boxGeometry args={[1, 1, 1]} />
                  <meshStandardMaterial
                    color={side < 0 ? '#c8643c' : '#14b8a6'}
                    roughness={0.85}
                    side={2}
                    transparent
                    opacity={env}
                  />
                </mesh>
              ))}
            </group>
          );
        })()}
      {/* Tetes air ujung stalaktit memercik kecil di lantai saat lewat */}
      {sim.stalactiteDrips.map((d, i) => {
        const fall01 = Math.min(1, d.age / 0.42);
        const splash01 = Math.max(0, Math.min(1, (d.age - 0.42) / 0.4));
        return (
          <group key={`stal-drip-${i}`} position={[d.x, 0, d.z]}>
            {fall01 < 1 && (
              <mesh position={[0, 1.48 - fall01 * fall01 * 1.42, 0]} scale={[0.045, 0.11, 0.045]}>
                <sphereGeometry args={[1, 8, 8]} />
                <meshBasicMaterial color="#7dd3fc" transparent opacity={0.9} depthWrite={false} />
              </mesh>
            )}
            {splash01 > 0 && (
              <group>
                {[0, 1].map((ring) => {
                  const r01 = Math.max(0, Math.min(1, splash01 - ring * 0.32));
                  return r01 > 0 ? (
                    <mesh key={`double-ripple-${ring}`} position={[0, 0.045 + ring * 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.45, 1]}>
                      <ringGeometry args={[0.05 + r01 * 0.3, 0.09 + r01 * 0.3, 20]} />
                      <meshBasicMaterial color="#bae6fd" transparent opacity={0.85 * (1 - r01) * (1 - ring * 0.3)} side={2} depthWrite={false} />
                    </mesh>
                  ) : null;
                })}
                {[0, 1, 2, 3].map((k) => (
                  <mesh
                    key={k}
                    position={[
                      Math.cos(k * 1.7) * splash01 * 0.22,
                      0.05 + Math.sin(splash01 * Math.PI) * 0.14,
                      Math.sin(k * 1.7) * splash01 * 0.3,
                    ]}
                  >
                    <sphereGeometry args={[0.03, 7, 6]} />
                    <meshBasicMaterial color="#7dd3fc" transparent opacity={0.9 * (1 - splash01)} depthWrite={false} />
                  </mesh>
                ))}
              </group>
            )}
          </group>
        );
      })}
      {/* Kerikil kecil bergeser sedikit saat Raka mendarat */}
      {sim.pebbleShifts.map((pb, i) => {
        const p01 = Math.min(1, pb.age / 0.8);
        const shift = Math.sin(Math.min(1, pb.age / 0.35) * Math.PI * 0.5);
        return (
          <group key={`pebbles-${i}`} position={[pb.x, 0, pb.z]}>
            {[0, 1, 2, 3, 4].map((k) => {
              const a = k * 1.35 + i;
              return (
                <mesh
                  key={k}
                  position={[
                    Math.cos(a) * (0.22 + shift * 0.16),
                    0.045 + Math.sin(Math.min(1, pb.age / 0.3) * Math.PI) * 0.05,
                    Math.sin(a) * (0.22 + shift * 0.16),
                  ]}
                  rotation={[k, a, 0]}
                >
                  <dodecahedronGeometry args={[0.055, 0]} />
                  <meshStandardMaterial color="#78716c" roughness={1} transparent opacity={1 - p01 * 0.55} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Jejak kaki Raka di debu, memudar setelah beberapa detik */}
      {sim.footprints.map((fp, i) => (
        <mesh
          key={`footprint-${i}`}
          position={[fp.x, 0.032, fp.z]}
          rotation={[-Math.PI / 2, 0, fp.side * 0.14]}
          scale={[0.55, 1.25, 1]}
        >
          <circleGeometry args={[0.13, 14]} />
          <meshBasicMaterial
            color="#292524"
            transparent
            opacity={0.4 * Math.max(0, 1 - fp.age / 3.2)}
            depthWrite={false}
          />
        </mesh>
      ))}
      {/* Debu mungil di kaki (terhuyung / melewati kawah dingin). */}
      {sim.footDust.map((d, i) => (
        <group key={`footdust-${i}`} position={[d.x, 0.08, d.z]}>
          {[0, 1, 2].map((k) => (
            <mesh
              key={k}
              position={[(k - 1) * 0.2 * (0.5 + d.age), d.age * 0.22, 0.12 + d.age * 0.4]}
              scale={0.08 + d.age * 0.3}
            >
              <sphereGeometry args={[1, 8, 7]} />
              <meshBasicMaterial color="#d6d3d1" transparent opacity={0.42 * Math.max(0, 1 - d.age / 0.7)} depthWrite={false} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Sesudah berhasil menunduk melewati stalaktit: Raka menepuk
          debu di bahunya sekali. */}
      {sim.shoulderPatT > 0 &&
        (() => {
          const p01 = 1 - sim.shoulderPatT / 0.6;
          const pat = Math.sin(Math.min(1, p01) * Math.PI);
          return (
            <group position={[sim.laneX, 0, RAKA_Z]}>
              <mesh position={[0.42, 1.3 - pat * 0.1, 0.28]} rotation={[0.35, 0, 0.85 - pat * 0.3]}>
                <cylinderGeometry args={[0.055, 0.065, 0.42, 8]} />
                <meshStandardMaterial color="#b45309" roughness={0.85} />
              </mesh>
              <mesh position={[0.3, 1.36 - pat * 0.24, 0.3]}>
                <sphereGeometry args={[0.085, 10, 8]} />
                <meshStandardMaterial color="#f2c094" roughness={0.8} />
              </mesh>
              {pat > 0.72 &&
                [0, 1, 2].map((k) => (
                  <mesh
                    key={k}
                    position={[0.3 + (k - 1) * 0.13, 1.2 + (pat - 0.72) * 0.5, 0.34]}
                    scale={0.04 + (pat - 0.72) * 0.12}
                  >
                    <sphereGeometry args={[1, 8, 7]} />
                    <meshBasicMaterial color="#e7e5e4" transparent opacity={0.55 * (1 - pat)} depthWrite={false} />
                  </mesh>
                ))}
            </group>
          );
        })()}
      {/* Amunisi habis: tangan menepuk saku sekali. */}
      {sim.pocketPatT > 0 &&
        (() => {
          const p01 = 1 - sim.pocketPatT / 0.8;
          const pat = Math.sin(Math.min(1, p01) * Math.PI);
          return (
            <group position={[sim.laneX, 0, RAKA_Z]}>
              <mesh position={[-0.36, 0.66, 0.26]} rotation={[0.15, 0, 0.12]}>
                <boxGeometry args={[0.2, 0.16, 0.05]} />
                <meshStandardMaterial color="#334155" roughness={0.9} />
              </mesh>
              <mesh position={[-0.44 + pat * 0.08, 0.92 - pat * 0.24, 0.3]} rotation={[0.3, 0, -0.5 + pat * 0.3]}>
                <cylinderGeometry args={[0.055, 0.065, 0.4, 8]} />
                <meshStandardMaterial color="#b45309" roughness={0.85} />
              </mesh>
              <mesh position={[-0.36, 0.8 - pat * 0.13, 0.32]}>
                <sphereGeometry args={[0.085, 10, 8]} />
                <meshStandardMaterial color="#f2c094" roughness={0.8} />
              </mesh>
            </group>
          );
        })()}
      {/* Gelembung "..." amunisi habis: kecil, di atas Raka, teks
          SafeFloatingText + pusat digeser ke tengah agar muat utuh
          di bingkai aman HP/tablet. */}
      {sim.ammoEmptyT > 0 &&
        (() => {
          const p01 = 1 - sim.ammoEmptyT / 1.5;
          const env = p01 < 0.18 ? p01 / 0.18 : p01 > 0.8 ? Math.max(0, (1 - p01) / 0.2) : 1;
          const bx = Math.max(-1.85, Math.min(1.85, sim.laneX * 0.8));
          return (
            <group>
              <mesh position={[bx, 2.08, RAKA_Z]} scale={[0.34 * env + 0.05, 0.24 * env + 0.04, 0.12]}>
                <sphereGeometry args={[1, 14, 10]} />
                <meshBasicMaterial color="#f8fafc" transparent opacity={0.92 * env} depthWrite={false} />
              </mesh>
              <mesh position={[bx - 0.08, 1.86, RAKA_Z]} rotation={[Math.PI, 0, 0.25]}>
                <coneGeometry args={[0.07, 0.18, 8]} />
                <meshBasicMaterial color="#f8fafc" transparent opacity={0.92 * env} depthWrite={false} />
              </mesh>
              <SafeFloatingText
                text="..."
                color="#334155"
                position={[bx, 2.08, RAKA_Z + 0.16]}
                opacity={env}
                baseHeight={0.26 * env + 0.06}
              />
            </group>
          );
        })()}
      {/* Menunduk/guling: debu kecil di kaki + pakaian berkibar sebentar */}
      {sim.rollT >= 0 && (
        <group position={[sim.laneX, 0, RAKA_Z]}>
          {[0, 1, 2, 3, 4].map((k) => {
            const cyc = (sim.phase * 2.6 + k * 0.21) % 1;
            return (
              <mesh
                key={`roll-dust-${k}`}
                position={[(k - 2) * 0.17, 0.07 + cyc * 0.24, 0.3 + cyc * 0.55]}
                scale={0.09 + cyc * 0.2}
              >
                <sphereGeometry args={[1, 9, 7]} />
                <meshBasicMaterial color="#d6d3d1" transparent opacity={0.42 * (1 - cyc)} depthWrite={false} />
              </mesh>
            );
          })}
          {[-1, 1].map((side) => (
            <mesh
              key={`cloth-flutter-${side}`}
              position={[
                side * 0.34,
                0.72 + Math.sin(sim.phase * 16 + side * 2) * 0.07,
                0.34,
              ]}
              rotation={[
                0.7 + Math.sin(sim.phase * 18 + side) * 0.45,
                side * 0.35,
                side * (0.5 + Math.sin(sim.phase * 15) * 0.3),
              ]}
              scale={[0.2, 0.34, 0.025]}
            >
              <boxGeometry args={[1, 1, 1]} />
              <meshStandardMaterial color={side < 0 ? '#c8643c' : '#14b8a6'} roughness={0.85} side={2} />
            </mesh>
          ))}
        </group>
      )}
      {/* Kilau singkat sesuai jenis amunisi yang baru diambil */}
      {sim.ammoFx &&
        (() => {
          const p01 = Math.min(1, sim.ammoFx.age / 0.75);
          const color = AMMO_GLOW[sim.ammoFx.weapon];
          return (
            <group position={[sim.ammoFx.x, 0.85, RAKA_Z]}>
              <mesh rotation={[Math.PI / 2.3, 0, sim.phase * 7]}>
                <torusGeometry args={[0.22 + p01 * 0.5, 0.028, 8, 32]} />
                <meshBasicMaterial color={color} transparent opacity={0.9 * (1 - p01)} depthWrite={false} />
              </mesh>
              {[0, 1, 2, 3, 4, 5].map((k) => {
                const a = (k / 6) * Math.PI * 2 + sim.phase * 3;
                return (
                  <mesh
                    key={k}
                    position={[Math.cos(a) * (0.18 + p01 * 0.42), Math.sin(a) * (0.18 + p01 * 0.42), 0]}
                  >
                    <octahedronGeometry args={[0.05 * (1 - p01 * 0.5), 0]} />
                    <meshBasicMaterial color={color} transparent opacity={0.95 * (1 - p01)} depthWrite={false} />
                  </mesh>
                );
              })}
            </group>
          );
        })()}
      {/* Kunang-kunang hadiah diambil: kilau kecil menyebar sebentar */}
      {sim.rewardFx &&
        (() => {
          const p01 = Math.min(1, sim.rewardFx.age / 0.85); // kilau awal; rasi menyusul lebih lama
          const color = REWARD_COLORS[sim.rewardFx.kind];
          return (
            <group position={[sim.rewardFx.x, 0.9, RAKA_Z]}>
              <mesh>
                <sphereGeometry args={[0.2 + p01 * 0.55, 16, 12]} />
                <meshBasicMaterial color={color} transparent opacity={0.38 * (1 - p01)} depthWrite={false} />
              </mesh>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
                const a = (k / 8) * Math.PI * 2 + k;
                return (
                  <mesh
                    key={k}
                    position={[
                      Math.cos(a) * (0.15 + p01 * 0.6),
                      Math.sin(a) * (0.15 + p01 * 0.45) + p01 * 0.25,
                      0,
                    ]}
                  >
                    <sphereGeometry args={[0.045, 8, 8]} />
                    <meshBasicMaterial color="#fef08a" transparent opacity={0.95 * (1 - p01)} depthWrite={false} />
                  </mesh>
                );
              })}
              {/* Kilau menyebar berbentuk sayap kecil saat diambil */}
              {[-1, 1].map((side) =>
                [0, 1].map((layer) => (
                  <mesh
                    key={`reward-wing-${side}-${layer}`}
                    position={[side * (0.22 + p01 * (0.5 + layer * 0.22)), 0.14 + p01 * 0.26 - layer * 0.13, -layer * 0.03]}
                    rotation={[0, 0, side * (0.35 + layer * 0.28 + p01 * 0.45)]}
                    scale={[0.42 + p01 * 0.3 - layer * 0.1, 0.13 - layer * 0.03, 0.04]}
                  >
                    <sphereGeometry args={[1, 12, 9]} />
                    <meshBasicMaterial color={layer === 0 ? '#fef9c3' : color} transparent opacity={(0.8 - layer * 0.25) * (1 - p01)} depthWrite={false} />
                  </mesh>
                )),
              )}
              {[-1, 1].map((side) => (
                <mesh
                  key={`reward-wing-${side}`}
                  position={[side * (0.25 + p01 * 0.55), 0.18 + p01 * 0.3, 0]}
                  rotation={[0, 0, side * (0.45 + p01 * 0.5)]}
                  scale={[0.5 + p01 * 0.35, 0.16, 0.04]}
                >
                  <sphereGeometry args={[1, 12, 9]} />
                  <meshBasicMaterial color="#fef9c3" transparent opacity={0.8 * (1 - p01)} depthWrite={false} />
                </mesh>
              ))}
              {/* Jejak cahaya membentuk busur kilau kecil saat diambil */}
              {[0, 1, 2, 3, 4, 5, 6].map((k) => {
                const f = k / 6;
                const appear = Math.min(1, Math.max(0, p01 * 1.6 - f * 0.55));
                return appear > 0 ? (
                  <mesh
                    key={`reward-arc-${k}`}
                    position={[-0.55 + f * 1.1, 0.55 + Math.sin(f * Math.PI) * 0.62, 0.06]}
                  >
                    <octahedronGeometry args={[0.045 * appear, 0]} />
                    <meshBasicMaterial color="#fef08a" transparent opacity={0.95 * appear * (1 - p01)} depthWrite={false} />
                  </mesh>
                ) : null;
              })}
              {/* Kunang-kunang meledak menjadi rasi bintang kecil yang
                  memudar perlahan: titik bintang + garis penghubung. */}
              {(() => {
                const cp = Math.min(1, sim.rewardFx.age / 1.7);
                const grow = Math.min(1, cp / 0.3);
                const fade = Math.max(0, 1 - cp);
                const pts: Array<[number, number]> = [
                  [-0.55, 0.32], [-0.28, 0.62], [0.05, 0.45], [0.34, 0.78],
                  [0.58, 0.4], [0.22, 0.12], [-0.18, 0.05],
                ];
                return (
                  <group position={[0, cp * 0.3, 0]}>
                    {pts.slice(0, -1).map((pt, k) => {
                      const nx = pts[k + 1] ?? pt;
                      const dx = (nx[0] - pt[0]) * grow;
                      const dy = (nx[1] - pt[1]) * grow;
                      const len = Math.hypot(dx, dy);
                      return (
                        <mesh
                          key={`const-line-${k}`}
                          position={[(pt[0] + nx[0]) / 2 * grow, (pt[1] + nx[1]) / 2 * grow, 0]}
                          rotation={[0, 0, Math.atan2(dy, dx)]}
                        >
                          <boxGeometry args={[len, 0.016, 0.016]} />
                          <meshBasicMaterial color="#fef9c3" transparent opacity={0.75 * fade} depthWrite={false} />
                        </mesh>
                      );
                    })}
                    {pts.map((pt, k) => (
                      <mesh key={`const-star-${k}`} position={[pt[0] * grow, pt[1] * grow, 0]}>
                        <octahedronGeometry args={[0.05 + (k % 3) * 0.014, 0]} />
                        <meshBasicMaterial
                          color={k % 2 === 0 ? '#fef08a' : color}
                          transparent
                          opacity={0.95 * fade}
                          depthWrite={false}
                        />
                      </mesh>
                    ))}
                  </group>
                );
              })()}
            </group>
          );
        })()}
      {/* Jejak ayun lengan penuh mengikuti lemparan */}
      {sim.throwT >= 0 &&
        [1, 2, 3, 4].map((k) => {
          const tp = Math.max(0, Math.min(1, sim.throwT) - k * 0.07);
          const hp = throwHandPos(throwArmAngle(tp));
          return (
            <mesh key={`armarc-${k}`} position={[hp[0], hp[1], hp[2] - throwStep]}>
              <sphereGeometry args={[0.055 - k * 0.008, 8, 8]} />
              <meshBasicMaterial color="#fde68a" transparent opacity={0.55 - k * 0.11} depthWrite={false} />
            </mesh>
          );
        })}
      {/* Kilau singkat saat senjata baru terlihat di tangan */}
      {sim.ammoFlashT > 0 && (sim.pendingThrow || sim.ammoQueue[0]) && (
        <group position={[sim.laneX - 0.4, 0.85, RAKA_Z - throwStep]}>
          <mesh>
            <sphereGeometry args={[0.3 + (0.5 - sim.ammoFlashT) * 0.55, 14, 10]} />
            <meshBasicMaterial color="#fef08a" transparent opacity={(sim.ammoFlashT / 0.5) * 0.4} depthWrite={false} />
          </mesh>
          <mesh rotation={[Math.PI / 2.4, 0, sim.phase * 6]}>
            <torusGeometry args={[0.34 + (0.5 - sim.ammoFlashT) * 0.4, 0.025, 8, 32]} />
            <meshBasicMaterial color="#fde047" transparent opacity={(sim.ammoFlashT / 0.5) * 0.9} depthWrite={false} />
          </mesh>
        </group>
      )}
      {/* Gaya ganti amunisi: amunisi lama dilempar ke atas sebentar
          lalu menghilang saat yang baru ditangkap berputar di tangan. */}
      {sim.ammoSwapT > 0 && sim.ammoSwapFrom &&
        (() => {
          const p01 = 1 - sim.ammoSwapT / 0.6;
          const arc = Math.sin(p01 * Math.PI);
          return (
            <group position={[sim.laneX - 0.4 - arc * 0.22, 0.85 + arc * 0.95, RAKA_Z + 0.05]}>
              <ThrowableWeapon weaponType={sim.ammoSwapFrom} position={[0, 0, 0]} rotation={[p01 * Math.PI * 2, 0, -0.3]} phase={sim.phase} scale={0.66 * (1 - p01 * 0.35)} />
              <mesh>
                <sphereGeometry args={[0.24 + arc * 0.14, 12, 9]} />
                <meshBasicMaterial color={AMMO_GLOW[sim.ammoSwapFrom]} transparent opacity={0.32 * arc} depthWrite={false} />
              </mesh>
            </group>
          );
        })()}
      {sim.pendingThrow && !sim.pendingThrow.released && sim.throwT >= 0 ? (
        // Senjata menempel di tangan selama ancang-ancang sampai lepas.
        <ThrowableWeapon
          weaponType={sim.pendingThrow.weapon}
          position={(() => { const hp = throwHandPos(throwArmAngle(Math.min(1, sim.throwT))); return [hp[0], hp[1], hp[2] - throwStep] as [number, number, number]; })()}
          rotation={[throwArmAngle(Math.min(1, sim.throwT)) * 0.62, 0, -0.2]}
          phase={sim.phase}
          scale={0.82 * (1 + sim.ammoFlashT * 0.35)}
        />
      ) : sim.ammoQueue[0] ? (
        <ThrowableWeapon
          weaponType={sim.ammoQueue[0]}
          position={[sim.laneX - 0.4, 0.78 + Math.abs(Math.cos(sim.phase * 9)) * 0.05 + recoverHop, RAKA_Z + 0.08 - throwStep]}
          rotation={[
            0.55,
            0,
            // Senjata baru berputar sekali di tangan saat berganti
            // amunisi di tengah rantai lemparan.
            -0.25 + (sim.ammoSpinT > 0 ? (1 - sim.ammoSpinT / 0.45) * Math.PI * 2 : 0),
          ]}
          phase={sim.phase}
          scale={0.8 * (1 + sim.ammoFlashT * 0.35)}
        />
      ) : null}
      {/* Teks kecil "PAS!" melayang di atas Raka sesudah menunduk
          tepat waktu; SafeFloatingText menyusut otomatis agar muat
          utuh di bingkai aman HP/tablet, pusat digeser ke tengah. */}
      {sim.pasT > 0 &&
        (() => {
          const p01 = 1 - sim.pasT / 0.95;
          const env = p01 < 0.15 ? p01 / 0.15 : p01 > 0.7 ? Math.max(0, (1 - p01) / 0.3) : 1;
          return (
            <SafeFloatingText
              text="PAS!"
              color="#fde047"
              position={[Math.max(-1.7, Math.min(1.7, sim.laneX * 0.78)), 2.05 + p01 * 0.35, RAKA_Z]}
              opacity={env}
              baseHeight={0.42}
            />
          );
        })()}
      {/* Ikon sayap kecil di samping penghitung gelombang (area HUD
          atas): mengepak sekali tiap gelombang baru dimulai. */}
      {free && sim.waveFlapT > 0 &&
        (() => {
          const p01 = 1 - sim.waveFlapT / 0.95;
          const flap = Math.sin(p01 * Math.PI * 2) * Math.sin(p01 * Math.PI);
          return (
            <group position={[-2.05, 4.35, -5.5]}>
              {[-1, 1].map((side) => (
                <mesh
                  key={`hud-wing-${side}`}
                  position={[side * 0.34, flap * 0.12, 0]}
                  rotation={[0, 0, side * (0.35 + flap * 0.65)]}
                  scale={[0.42, 0.15, 0.04]}
                >
                  <sphereGeometry args={[1, 12, 9]} />
                  <meshBasicMaterial color="#c4b5fd" transparent opacity={0.95 * Math.sin(p01 * Math.PI)} depthWrite={false} />
                </mesh>
              ))}
              <mesh>
                <sphereGeometry args={[0.11, 10, 8]} />
                <meshBasicMaterial color="#7c3aed" transparent opacity={0.95 * Math.sin(p01 * Math.PI)} depthWrite={false} />
              </mesh>
            </group>
          );
        })()}
      {/* HUD: hati yang berkurang bergetar sekali sebentar sebelum
          menghilang (area HUD atas kanan, visual saja). */}
      {sim.heartShakeT > 0 &&
        (() => {
          const p01 = 1 - sim.heartShakeT / 0.75;
          const shake = Math.sin(sim.phase * 55) * 0.09 * (1 - p01);
          const fade = p01 < 0.55 ? 1 : Math.max(0, 1 - (p01 - 0.55) / 0.45);
          return (
            <group
              position={[2.05 + shake, 4.35 + Math.cos(sim.phase * 49) * 0.05 * (1 - p01), -5.5]}
              rotation={[0, 0, Math.sin(sim.phase * 55) * 0.32 * (1 - p01)]}
              scale={0.9 + Math.sin(p01 * Math.PI) * 0.35}
            >
              {[-1, 1].map((side) => (
                <mesh key={`hud-heart-lobe-${side}`} position={[side * 0.13, 0.11, 0]}>
                  <sphereGeometry args={[0.16, 12, 10]} />
                  <meshBasicMaterial color="#dc2626" transparent opacity={fade} depthWrite={false} />
                </mesh>
              ))}
              <mesh position={[0, -0.12, 0]} rotation={[Math.PI, 0, 0]} scale={[1, 1, 0.55]}>
                <coneGeometry args={[0.25, 0.44, 12]} />
                <meshBasicMaterial color="#dc2626" transparent opacity={fade} depthWrite={false} />
              </mesh>
            </group>
          );
        })()}
      {/* Pengumuman "GELOMBANG SELESAI!" di antara gelombang: teks
          bingkai-aman menyusut otomatis, muat utuh HP/tablet. */}
      {free && sim.waveDoneT > 0 &&
        (() => {
          const p01 = 1 - sim.waveDoneT / 1.8;
          const env = p01 < 0.14 ? p01 / 0.14 : p01 > 0.78 ? Math.max(0, (1 - p01) / 0.22) : 1;
          return (
            <SafeFloatingText
              text="GELOMBANG SELESAI!"
              color="#fef08a"
              position={[0, 3.55, -6.5]}
              opacity={env}
              baseHeight={0.6}
            />
          );
        })()}
      {/* Awal gelombang: anak buah baru tiba dari mulut gua dengan
          kepakan keras dan kepulan debu kecil (visual saja). */}
      {free && sim.waveArriveT > 0 &&
        [0, 1, 2].map((i) => {
          const p01 = 1 - sim.waveArriveT / 1.7;
          const ease = p01 * p01 * (3 - 2 * p01);
          const ax = (i - 1) * (0.7 + ease * 2.1);
          const ay = 3.4 - ease * 0.9 + Math.sin(sim.phase * 11 + i * 2.2) * 0.16;
          const az = BOSS_Z + 2.6 + ease * 9.5;
          return (
            <group key={`wave-arrive-${i}`}>
              <group position={[ax, ay - 0.45, az]} rotation={[0.3, (i - 1) * -0.35, Math.sin(sim.phase * 13 + i * 2) * 0.18]} scale={1.45 * (0.7 + ease * 0.3)}>
                <MiniBat animPhase={sim.phase * 3.1 + i * 1.7} />
                {[-1, 1].map((side) => (
                  <mesh key={`arrive-hand-${side}`} position={[side * 0.3, 0.48, 0.16]}>
                    <sphereGeometry args={[0.07, 8, 8]} />
                    <meshStandardMaterial color="#701a75" roughness={0.8} />
                  </mesh>
                ))}
              </group>
              {[0, 1, 2].map((k) => (
                <mesh
                  key={`arrive-dust-${k}`}
                  position={[ax + Math.sin(k * 2.4 + i) * 0.4, ay - 0.55 - k * 0.14, az - 0.8 - k * 0.85]}
                  scale={0.13 + k * 0.11 + p01 * 0.14}
                >
                  <sphereGeometry args={[1, 9, 7]} />
                  <meshBasicMaterial color="#e7e5e4" transparent opacity={0.42 * (1 - p01) * (1 - k * 0.24)} depthWrite={false} />
                </mesh>
              ))}
            </group>
          );
        })}
      {/* Raka mengangkat amunisi yang diambil dengan kilau singkat;
          tumpukan amunisi di tepi jalur berkurang satu demi satu. */}
      {sim.ammoPickupT > 0 && sim.ammoFx &&
        (() => {
          const p01 = 1 - sim.ammoPickupT / 0.72;
          const lift = Math.sin(Math.min(1, p01) * Math.PI);
          return (
            <group position={[sim.laneX - 0.3, 0.35 + lift * 0.75, RAKA_Z - 0.35]}>
              <ThrowableWeapon weaponType={sim.ammoFx.weapon} position={[0, 0, 0]} rotation={[0.3, sim.phase * 4, -0.4]} phase={sim.phase} scale={0.62} />
              <mesh>
                <sphereGeometry args={[0.2 + lift * 0.22, 12, 10]} />
                <meshBasicMaterial color={AMMO_GLOW[sim.ammoFx.weapon]} transparent opacity={0.45 * lift} depthWrite={false} />
              </mesh>
            </group>
          );
        })()}
      {sim.ammoPileFx &&
        (() => {
          const pile = sim.ammoPileFx;
          const remaining = pile.age < 0.28 ? 2 : pile.age < 0.56 ? 1 : 0;
          return (
            <group position={[pile.x, 0, pile.z]}>
              <mesh position={[0, 0.07, 0]} scale={[1.15, 0.42, 1]}>
                <dodecahedronGeometry args={[0.3, 0]} />
                <meshStandardMaterial color="#44403c" roughness={1} />
              </mesh>
              {remaining >= 1 && (
                <ThrowableWeapon weaponType={pile.weapon} position={[-0.14, 0.34, 0]} rotation={[0.2, 0.6, -0.5]} phase={sim.phase} scale={0.52} />
              )}
              {remaining >= 2 && (
                <ThrowableWeapon weaponType={pile.weapon} position={[0.16, 0.3, 0.08]} rotation={[-0.15, -0.4, 0.55]} phase={sim.phase} scale={0.46} />
              )}
            </group>
          );
        })()}
      <FirstPersonView
        eye={[sim.laneX * 0.55, 3.2, 7.7]}
        target={[sim.laneX * 0.75, 1.05, -9]}
        shake={sim.hurtT > 0 ? 1 : 0}
        phase={sim.phase}
        bob={0}
      />
      {/* Kunang-kunang hadiah melayang meninggalkan jejak cahaya kecil
          berbentuk hati yang cepat memudar (kilau sayap saat diambil
          tetap seperti sebelumnya). */}
      {sim.reward &&
        sim.reward.z > -13 &&
        (() => {
          const reward = sim.reward;
          return [1, 2, 3, 4, 5].map((k) => {
            const hx =
              (LANE_X[reward.lane + 1] ?? 0) * (reward.z - k * 0.4 < -4 ? 1 : 0.85) +
              Math.sin(sim.phase * 3.4 - k) * 0.1;
            const hy = 0.8 + Math.sin(sim.phase * 3.4 - k * 0.8) * 0.09;
            const hz = reward.z - k * 0.42;
            const hs = Math.max(0.35, 1 - k * 0.14);
            const fade = Math.max(0.06, 0.72 - k * 0.13);
            return (
              <group key={`firefly-heart-trail-${k}`} position={[hx, hy, hz]} scale={hs} rotation={[0, 0, Math.sin(sim.phase * 4 - k) * 0.16]}>
                {[-1, 1].map((side) => (
                  <mesh key={side} position={[side * 0.055, 0.045, 0]}>
                    <sphereGeometry args={[0.065, 9, 8]} />
                    <meshBasicMaterial color="#fda4af" transparent opacity={fade} depthWrite={false} />
                  </mesh>
                ))}
                <mesh position={[0, -0.045, 0]} rotation={[Math.PI, 0, 0]} scale={[1, 1, 0.5]}>
                  <coneGeometry args={[0.105, 0.19, 10]} />
                  <meshBasicMaterial color="#fda4af" transparent opacity={fade} depthWrite={false} />
                </mesh>
              </group>
            );
          });
        })()}
      {sim.reward &&
        (() => {
          const reward = sim.reward;
          const lanePos: [number, number, number] = [
            (LANE_X[reward.lane + 1] ?? 0) * (reward.z < -4 ? 1 : Math.max(0.72, 1 - (reward.z + 4) * 0.045)),
            0.8,
            reward.z,
          ];
          // Mendekati Raka: kunang-kunang mengorbit sekali mengelilingi
          // Raka sebelum bisa diambil (visual saja; jalur/z logis
          // pengambilan tidak berubah, posisi kembali ke jalur sesudahnya).
          const orbit01 = Math.max(0, Math.min(1, (reward.z + 3.6) / 3.25));
          const orbiting = reward.z > -3.6 && reward.z < -0.35;
          const ang = orbit01 * Math.PI * 2 - Math.PI / 2;
          const blend = orbiting ? Math.sin(orbit01 * Math.PI) : 0;
          const orbitPos: [number, number, number] = [
            lanePos[0] + (sim.laneX + Math.cos(ang) * 0.85 - lanePos[0]) * blend,
            lanePos[1] + (1.05 + Math.sin(ang * 2) * 0.18 - lanePos[1]) * blend,
            lanePos[2] + (RAKA_Z - 0.55 + Math.sin(ang) * 0.55 - lanePos[2]) * blend,
          ];
          // Mendekati Raka di jalur yang sama: hinggap sebentar di bahu
          // Raka sebelum bisa diambil, lalu kembali ke jalur.
          const perch01 =
            reward.z > -0.35 && reward.z < 0.75 && Math.abs(sim.laneX - (LANE_X[reward.lane + 1] ?? 0)) < 0.95
              ? Math.sin(((reward.z + 0.35) / 1.1) * Math.PI)
              : 0;
          const pos: [number, number, number] = [
            orbitPos[0] + (sim.laneX + 0.44 - orbitPos[0]) * perch01,
            orbitPos[1] + (1.54 - orbitPos[1]) * perch01,
            orbitPos[2] + (RAKA_Z + 0.08 - orbitPos[2]) * perch01,
          ];
          return (
            <BatRewardFirefly
              kind={reward.kind}
              position={pos}
              phase={sim.phase}
              scale={reward.z > 0 ? 0.88 : 1}
              near01={Math.max(0, Math.min(1, (reward.z + 9) / 10))}
            />
          );
        })()}
      {/* Transisi gelombang: hembusan angin meniup debu melintasi
          lantai gua dari belakang ke depan. */}
      {sim.waveGustT > 0 &&
        (() => {
          const p01 = 1 - sim.waveGustT / 1.5;
          return (
            <group>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => {
                const local = Math.min(1, Math.max(0, p01 * 1.35 - (k % 4) * 0.09));
                const z = -23 + local * 27;
                const x = (-3.3 + (k % 6) * 1.32 + Math.sin(k * 2.7) * 0.25) * (z < -4 ? 1 : 0.72);
                return (
                  <mesh
                    key={`gust-${k}`}
                    position={[x, 0.14 + ((k * 37) % 5) * 0.07, z]}
                    scale={[0.16, 0.07, 0.85]}
                  >
                    <sphereGeometry args={[1, 9, 7]} />
                    <meshBasicMaterial
                      color="#e7e5e4"
                      transparent
                      opacity={0.34 * Math.sin(local * Math.PI)}
                      depthWrite={false}
                    />
                  </mesh>
                );
              })}
            </group>
          );
        })()}
      {/* Kunang-kunang gua latar: sesekali berkumpul di sekitar berkas
          cahaya lalu menyebar lagi. */}
      {(() => {
        const shaftX = Math.sin(sim.phase * 0.07) * 1.55;
        const shaftZ = -12.5 + Math.cos(sim.phase * 0.052) * 1.8;
        const cyc = (sim.t % 11) / 11;
        const gather = cyc < 0.48 ? Math.sin((cyc / 0.48) * Math.PI) : 0;
        return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => {
          const bx = Math.sin(k * 2.39) * 3.4;
          const by = 1.1 + ((k * 37) % 5) * 0.62 + Math.sin(sim.phase * 1.7 + k * 2.2) * 0.22;
          const bz = -5 - ((k * 53) % 14);
          const ga = sim.phase * 0.9 + k * ((Math.PI * 2) / 12);
          const gx = shaftX + Math.cos(ga) * (0.55 + (k % 3) * 0.24);
          const gy = 2.75 + Math.sin(ga * 2 + k) * 0.55;
          const gz = shaftZ + Math.sin(ga) * 0.7;
          const blink = 0.45 + 0.55 * Math.max(0, Math.sin(sim.phase * 3.1 + k * 2.7));
          return (
            <mesh
              key={`cave-firefly-${k}`}
              position={[bx + (gx - bx) * gather, by + (gy - by) * gather, bz + (gz - bz) * gather]}
            >
              <sphereGeometry args={[0.045 + gather * 0.02, 8, 7]} />
              <meshBasicMaterial color="#fde047" transparent opacity={(0.35 + gather * 0.6) * blink} depthWrite={false} />
            </mesh>
          );
        });
      })()}
      {/* Perpisahan sesudah boss kalah (mode cerita): anak buah terbang
          melingkar sekali mengelilingi asap boss yang memudar sebelum
          menghilang, sebelum layar hasil. */}
      {sim.defeatT >= 0 &&
        mode === 'cerita' &&
        [0, 1, 2].map((i) => {
          const ang = sim.defeatT * 2.45 + i * ((Math.PI * 2) / 3);
          const rad = 2.7 - Math.min(1, sim.defeatT / 2.6) * 0.7;
          const fade = sim.defeatT > 2.0 ? Math.max(0.05, 1 - ((sim.defeatT - 2.0) / 0.6) * 0.95) : 1;
          return (
            <group
              key={`farewell-${i}`}
              position={[Math.cos(ang) * rad, 4.15 + Math.sin(ang * 2) * 0.4, BOSS_Z + 2.3 + Math.sin(ang) * 1.05]}
              rotation={[0, Math.sin(ang) * 0.8, Math.cos(ang) * 0.3]}
              scale={1.3 * fade}
            >
              <MiniBat animPhase={sim.phase * 1.5 + i * 1.7} />
              {[-1, 1].map((side) => (
                <mesh key={`farewell-hand-${side}`} position={[side * 0.3, 0.48, 0.16]}>
                  <sphereGeometry args={[0.07, 8, 8]} />
                  <meshStandardMaterial color="#701a75" roughness={0.8} />
                </mesh>
              ))}
            </group>
          );
        })}
      <AmbientParticles color="#ddd6fe" count={30} center={[0, 2.2, -8]} spread={[7, 3.6, 20]} size={0.035} opacity={0.5} />
      <JuiceLayer />
      {sim.status === 'won' && mode === 'cerita' && (
        <group position={[3.4, 0, 0.6]} scale={0.8}>
          <RambutanTree healthStage={recoveredCount} phase={sim.phase} />
        </group>
      )}
    </group>
  );
};
