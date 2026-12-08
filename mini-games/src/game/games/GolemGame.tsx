import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CameraWeapon, FpCamera } from '../FirstPerson';
import { GolemMonster } from '../../assets/monsters';
import {
  GrandpaHammer,
  MagmaBombDecoy,
  QuakeShockwaveRing,
  RockBurrowHole,
  SpikedObsidianHelmet,
} from '../../assets/minigames/golem';
import type { BurrowOccupant } from '../../assets/minigames/golem';
import { CliffBackground } from '../../assets/backgrounds';
import { RambutanTree } from '../../assets/resources';
import type { GameSceneProps } from '../GameShell';
import type { HudData } from '../Hud';
import { drainEvents } from '../hooks';
import {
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
// 6 lubang: 3 kolom x 2 baris.
// Grid lubang dimundurkan (coba Raihan: Golem yang muncul terasa
// terlalu dekat ke kamera orang pertama).
const HOLES: Array<[number, number]> = [
  [-1.6, -2.1],
  [0, -2.3],
  [1.6, -2.1],
  [-1.6, -0.5],
  [0, -0.3],
  [1.6, -0.5],
];

type OccKind = 'golem' | 'helmetGolem' | 'miniGolem' | 'bomb' | 'star';
interface Occ {
  hole: number;
  kind: OccKind;
  t: number; // waktu sejak muncul
  dur: number; // lama nongol penuh
  emerge: number; // 0..1
  state: 'rising' | 'up' | 'falling';
  helmetLiftT: number; // waktu helm terangkat (mengejek)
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
  occ: Occ | null;
  peekHole: number; // lubang fake-out yang mengintip, -1 tidak ada
  peekT: number;
  spawnTimer: number;
  starTimer: number; // hitung mundur kemunculan Bintang Power-Up
  goldT: number; // sisa bonus Palu Emas (detik), 0 = tidak aktif
  chargeT: number; // menahan pukulan 0..0.6+
  charging: boolean;
  swingT: number; // -1 diam
  swingCharged: boolean;
  hitStreak: number;
  hitFlashT: number;
  hurtT: number;
  quakeT: number;
  stunT: number; // sisa waktu pusing free combo (jurus)
  stunHole: number;
  rockT: number; // lemparan batu ke Raka 0..1, -1 tidak ada
  message: string;
  messageT: number;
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
  occ: null,
  peekHole: -1,
  peekT: 0,
  spawnTimer: 0.7,
  starTimer: 8,
  goldT: 0,
  chargeT: 0,
  charging: false,
  swingT: -1,
  swingCharged: false,
  hitStreak: 0,
  hitFlashT: 0,
  hurtT: 0,
  quakeT: 0,
  stunT: 0,
  stunHole: -1,
  rockT: -1,
  message: '',
  messageT: 0,
});

export const GolemGame: React.FC<GameSceneProps> = ({ mode, paused, input, recoveredCount, onHud, onEnd }) => {
  const simRef = useRef<Sim | null>(null);
  if (!simRef.current) simRef.current = newSim();
  const sim = simRef.current;
  const [, setTick] = useState(0);
  const hudJson = useRef('');

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    if (!paused) {
      sim.phase += dt;
      if (sim.status === 'playing') step(dt);
    }
    setTick((t) => t + 1);
    pushHud();
  });

  function hurt(msg: string) {
    if (hitRaka(sim.core, sim.t)) {
      sim.hurtT = 0.35;
      sim.hitStreak = 0;
      // Power-Up RAMAH (arahan Raihan): bar tidak pernah berkurang
      // karena terkena/keliru — hanya bertambah dan terpakai oleh Jurus.
      scoreResetStreak(sim.score);
      sim.message = msg;
      sim.messageT = 2.2;
    }
  }

  function spawn() {
    const free = mode === 'bebas';
    const enraged = free ? sim.wave >= 4 : isEnraged(sim.boss);
    const ws = waveScale(sim.wave);
    // Fake-out dulu (fase marah): mata mengintip di satu lubang, Golem muncul di sebelahnya.
    if (enraged && sim.peekHole < 0 && Math.random() < 0.35) {
      sim.peekHole = Math.floor(Math.random() * 6);
      sim.peekT = 0.55;
      return;
    }
    const hole = Math.floor(Math.random() * 6);
    const r = Math.random();
    let kind: OccKind = 'golem';
    if (r < 0.15) kind = 'bomb';
    else if (r < 0.35) kind = 'miniGolem';
    else if (enraged && r < 0.62) kind = 'helmetGolem';
    const dur = (kind === 'golem' || kind === 'helmetGolem' ? 1.5 : 1.15) / (free ? ws.speed : enraged ? 1.25 : 1);
    sim.occ = { hole, kind, t: 0, dur, emerge: 0, state: 'rising', helmetLiftT: kind === 'helmetGolem' ? 1.0 : -1 };
  }

  function bonk(charged: boolean) {
    if (sim.swingT >= 0) return;
    sim.swingT = 0;
    sim.swingCharged = charged;
    const occ = sim.occ;
    // Selama pusing jurus: gebuk bebas ke lubang Golem pusing.
    if (sim.stunT > 0) {
      const mult = sim.goldT > 0 ? 2 : 1;
      if (mode === 'cerita') {
        damageBoss(sim.boss, (charged ? 120 : 65) * mult);
        sim.hitFlashT = 0.15;
      } else {
        scoreSuccess(sim.score, (charged ? 90 : 50) * mult);
        sim.waveHits += 1;
      }
      return;
    }
    const goldArea = sim.goldT > 0;
    const holeDist = occ
      ? Math.abs((occ.hole % 3) - (sim.cursor % 3)) + Math.abs(Math.floor(occ.hole / 3) - Math.floor(sim.cursor / 3))
      : 99;
    if (!occ || occ.state === 'falling' || occ.emerge < 0.55 || (goldArea ? holeDist > 1 : occ.hole !== sim.cursor)) {
      // Pukulan meleset hanya memutus rentetan SKOR; progres Power-Up
      // tidak ikut terhapus (aturan ramah Raihan).
      sim.hitStreak = 0;
      scoreResetStreak(sim.score);
      return;
    }
    if (occ.kind === 'star') {
      // Bintang Power-Up tergebuk: Palu Emas 10 detik (skor & damage
      // Bonk x2, area gebuk lebih besar, palu berubah emas bercahaya).
      // Melewatkannya tanpa penalti apa pun.
      sim.occ = null;
      sim.goldT = 10;
      sim.message = '⭐ Bintang Power-Up! PALU EMAS 10 detik — gebukan x2 dan area lebih besar!';
      sim.messageT = 2.4;
      return;
    }
    if (occ.kind === 'bomb') {
      sim.occ = null;
      hurt('Bom Batu Magma meledak! -1 Hati');
      return;
    }
    if (occ.kind === 'miniGolem') {
      sim.occ = null;
      sim.core.power = Math.min(100, sim.core.power + 30); // Mini Golem: +30% power-up
      if (mode === 'bebas') scoreSuccess(sim.score, 30);
      sim.message = 'Mini Golem! Power-Up +30%';
      sim.messageT = 1.6;
      return;
    }
    if (occ.kind === 'helmetGolem') {
      const lifted = occ.helmetLiftT <= 0;
      if (!charged && !lifted) {
        sim.occ = null;
        hurt('Pukulan mental dari Helm Obsidian Berduri! -1 Hati. Pakai Charged Bonk atau tunggu helm terangkat.');
        return;
      }
      // Charged Bonk memecahkan helm; pukulan biasa saat helm terangkat juga kena.
    }
    // Kena Golem (pengali Palu Emas x2 untuk damage & skor).
    const mult = sim.goldT > 0 ? 2 : 1;
    sim.occ = null;
    sim.hitStreak += 1;
    // Power-Up bertambah tetap +20 per pukulan tepat dan TIDAK pernah
    // berkurang oleh waktu/meleset/terkena; 100% tersimpan sampai Jurus
    // dipakai (aturan ramah Raihan, berlaku semua mode).
    sim.core.power = Math.min(100, sim.core.power + 20);
    if (mode === 'cerita') {
      damageBoss(sim.boss, (charged ? 120 : 65) * mult);
      sim.hitFlashT = 0.15;
    } else {
      scoreSuccess(sim.score, (charged ? 90 : 50) * mult);
      sim.waveHits += 1;
    }
  }

  function doSpecial() {
    if (!consumeSpecial(sim.core)) return;
    // Hantaman Gempa: Golem terlempar keluar penuh & pusing 4 detik.
    sim.quakeT = 0.001;
    sim.stunT = 4;
    sim.stunHole = Math.floor(Math.random() * 6);
    sim.occ = null;
    sim.hitStreak = 0;
    sim.message = 'Hantaman Gempa Penguras Lubang! Gebuk Golem pusing sepuasnya!';
    sim.messageT = 2.4;
  }

  function step(dt: number) {
    sim.t += dt;
    const free = mode === 'bebas';
    const ws = waveScale(sim.wave);
    sim.hitFlashT = Math.max(0, sim.hitFlashT - dt);
    sim.hurtT = Math.max(0, sim.hurtT - dt);
    sim.messageT = Math.max(0, sim.messageT - dt);
    if (sim.messageT === 0) sim.message = '';
    if (sim.quakeT > 0) sim.quakeT = Math.min(1, sim.quakeT + dt * 1.6);
    if (sim.quakeT >= 1) sim.quakeT = 0;
    if (sim.swingT >= 0) {
      sim.swingT += dt;
      if (sim.swingT >= 0.32) sim.swingT = -1;
    }
    if (sim.stunT > 0) sim.stunT = Math.max(0, sim.stunT - dt);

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
    if (take(['ArrowDown', 'KeyS'])) sim.cursor = Math.min(1, row + 1) * 3 + col;
    if (input.current.pointer.down) {
      const nx = input.current.pointer.nx;
      const ny = input.current.pointer.ny;
      const c = Math.max(0, Math.min(2, Math.floor(((nx + 1) / 2) * 3)));
      const r = ny < -0.05 ? 0 : 1;
      sim.cursor = r * 3 + c;
    }

    // Pukulan: tahan J / penunjuk untuk Charged Bonk (0,6 dtk), lepas untuk memukul.
    drainEvents(input.current, ['KeyJ', 'PointerDown', 'PointerUp']);
    const holding = input.current.keys.has('KeyJ') || input.current.pointer.down;
    if (holding && sim.swingT < 0) {
      sim.charging = true;
      sim.chargeT += dt;
    } else if (sim.charging && !holding) {
      bonk(sim.chargeT >= 0.6);
      sim.charging = false;
      sim.chargeT = 0;
    }
    if (drainEvents(input.current, ['Space', 'KeyQ', 'Special'])) doSpecial();

    // Fake-out berlangsung.
    if (sim.peekT > 0) {
      sim.peekT -= dt;
      if (sim.peekT <= 0) {
        const adj = (sim.peekHole + (Math.random() < 0.5 ? 1 : 5)) % 6;
        sim.peekHole = -1;
        const enragedDur = 1.3 / (free ? ws.speed : 1.25);
        sim.occ = { hole: adj, kind: 'golem', t: 0, dur: enragedDur, emerge: 0, state: 'rising', helmetLiftT: -1 };
      }
    }

    // Siklus penghuni lubang.
    if (sim.goldT > 0) sim.goldT = Math.max(0, sim.goldT - dt);
    if (!sim.occ && sim.stunT <= 0 && sim.peekT <= 0) {
      sim.starTimer -= dt;
      sim.spawnTimer -= dt;
      if (sim.starTimer <= 0) {
        // Bintang Power-Up menyembul beberapa detik di satu lubang.
        sim.occ = { hole: Math.floor(Math.random() * 6), kind: 'star', t: 0, dur: 3.2, emerge: 0, state: 'rising', helmetLiftT: -1 };
        sim.starTimer = 9 + Math.random() * 5;
        sim.spawnTimer = Math.max(sim.spawnTimer, 0.4);
      } else if (sim.spawnTimer <= 0) {
        spawn();
        sim.spawnTimer = (free ? 0.55 * ws.spawnFactor : 0.55) * (0.8 + Math.random() * 0.5);
      }
    }
    const occ = sim.occ;
    if (occ) {
      occ.t += dt;
      if (occ.state === 'rising') {
        occ.emerge = Math.min(1, occ.emerge + dt * 3.2);
        if (occ.emerge >= 1) occ.state = 'up';
      } else if (occ.state === 'up') {
        if (occ.helmetLiftT > 0) occ.helmetLiftT -= dt;
        if (occ.t - 0.31 >= occ.dur) {
          // Dibiarkan nongol penuh: Golem masuk kembali TANPA hukuman.
          // Pemain tidak kehilangan hati hanya karena lambat memukul
          // (aturan ramah Raihan); hati hanya berkurang oleh bom/helm.
          occ.state = 'falling';
        }
      } else {
        occ.emerge = Math.max(0, occ.emerge - dt * 3.4);
        if (occ.emerge <= 0) sim.occ = null;
      }
    }
    if (sim.rockT >= 0) {
      sim.rockT += dt * 2.4;
      if (sim.rockT >= 1) sim.rockT = -1;
    }

    if (free && sim.waveHits >= sim.waveQuota) {
      const bonus = 150 * sim.wave;
      sim.score.score += bonus;
      sim.wave += 1;
      sim.waveHits = 0;
      sim.waveQuota = Math.round((10 + sim.wave * 2) * waveScale(sim.wave).density);
      sim.message = `Gelombang ${sim.wave - 1} selesai! Bonus +${bonus}. Lubang makin cepat!`;
      sim.messageT = 2.6;
    }

    if (mode === 'cerita' && isDefeated(sim.boss)) finish('won');
    else if (sim.core.hearts <= 0) finish('lost');
  }

  function finish(kind: 'won' | 'lost') {
    if (sim.ended) return;
    sim.ended = true;
    sim.status = kind === 'won' ? 'won' : 'lost';
    const free = mode === 'bebas';
    onEnd({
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
      message: sim.message,
      subInfo:
        (sim.goldT > 0 ? `⭐ PALU EMAS ${sim.goldT.toFixed(1)} dtk • ` : '') +
        (free
          ? `Gebuk ${sim.waveHits}/${sim.waveQuota} Golem untuk naik gelombang • Tahan di arena = Charged Bonk`
          : `Bonk 65 HP • Charged Bonk (tahan 0,6 dtk) 120 HP • Mini Golem +30% Power • Jauhi bom!`),
    };
    const json = JSON.stringify(hud);
    if (json !== hudJson.current) {
      hudJson.current = json;
      onHud(hud);
    }
  }

  const free = mode === 'bebas';
  const visual = bossVisualState(sim.boss, { hitFlash: sim.hitFlashT > 0, stunned: sim.stunT > 0 });
  const occ = sim.occ;
  const occHolePos = occ ? HOLES[occ.hole] : null;
  const cursorPos = HOLES[sim.cursor] ?? HOLES[0] ?? [0, 0];
  const swingP = sim.swingT >= 0 ? sim.swingT / 0.32 : 0;
  const chargeLv = sim.charging ? Math.min(1, sim.chargeT / 0.6) : 0;

  return (
    <group>
      {/* POV orang pertama: kamera mata sedikit mengikuti kursor lubang. */}
      <FpCamera
        getPos={() => [(cursorPos[0] ?? 0) * 0.18, 6.2, 4.2]}
        getTarget={() => [(cursorPos[0] ?? 0) * 0.3, 0, -1.1]}
      />
      <CliffBackground phase={sim.phase} />
      {HOLES.map(([x, z], i) => (
        <RockBurrowHole
          key={i}
          position={[x, 0, z]}
          occupant={(occ && occ.hole === i ? occ.kind : 'none') as BurrowOccupant}
          emergeProgress={occ && occ.hole === i ? occ.emerge : 0}
          peekProgress={sim.peekHole === i ? Math.min(1, sim.peekT * 2.4) : 0}
          phase={sim.phase}
        />
      ))}
      {/* Cincin kursor target */}
      <mesh position={[cursorPos[0], 0.06, cursorPos[1]]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.52, 0.62, 28]} />
        <meshBasicMaterial color="#f97316" transparent opacity={0.85} side={2} depthWrite={false} />
      </mesh>
      {occ && occHolePos && (
        <group>
          <GolemMonster
            position={[occHolePos[0], 0.02, occHolePos[1]]}
            phase={sim.phase}
            emergeProgress={occ.emerge}
            combatState={visual}
            enrageIntensity={free ? 0 : enrageIntensity(sim.boss)}
            isFriendly={false}
            scale={0.92}
          />
          {occ.kind === 'helmetGolem' && (
            <group position={[occHolePos[0], 1.62 - (1 - occ.emerge) * 1.43, occHolePos[1]]}>
              <SpikedObsidianHelmet helmetCracked={sim.charging && sim.chargeT >= 0.3} liftProgress={occ.helmetLiftT <= 0 ? 1 : 0} phase={sim.phase} />
            </group>
          )}
          {occ.kind === 'bomb' && <MagmaBombDecoy position={[occHolePos[0], 0.35, occHolePos[1]]} emergeProgress={occ.emerge} dangerPulse={occ.emerge} phase={sim.phase} />}
          {occ.kind === 'star' && (
            <group position={[occHolePos[0], 0.15 + occ.emerge * 0.55, occHolePos[1]]}>
              {/* Bintang Power-Up emas bercahaya: jelas beda dari bom
                  (hitam) dan helm (obsidian) — oktahedron emas berputar
                  dengan halo cahaya. */}
              <group rotation={[sim.phase * 0.6, sim.phase * 1.4, 0]}>
                <mesh castShadow>
                  <octahedronGeometry args={[0.3, 0]} />
                  <meshStandardMaterial color="#fbbf24" metalness={0.85} roughness={0.2} emissive="#f59e0b" emissiveIntensity={1.1} />
                </mesh>
              </group>
              <mesh scale={1.8}>
                <sphereGeometry args={[0.3, 14, 12]} />
                <meshBasicMaterial color="#fde68a" transparent opacity={0.2} depthWrite={false} />
              </mesh>
              <pointLight intensity={2.2} distance={2.6} color="#fbbf24" />
            </group>
          )}
          {occ.kind === 'miniGolem' && (
            <GolemMonster
              position={[occHolePos[0], 0.02, occHolePos[1]]}
              phase={sim.phase}
              emergeProgress={occ.emerge}
              combatState="idle"
              scale={0.42}
            />
          )}
        </group>
      )}
      {/* Golem pusing free combo (Jurus Hantaman Gempa) */}
      {sim.stunT > 0 && (
        <GolemMonster
          position={[(HOLES[sim.stunHole] ?? [0, 0])[0], 0.02, (HOLES[sim.stunHole] ?? [0, 0])[1]]}
          phase={sim.phase}
          emergeProgress={1}
          combatState="stunned"
          scale={0.92}
        />
      )}
      {sim.quakeT > 0 && <QuakeShockwaveRing position={[0, 0.02, 0]} shockProgress={sim.quakeT} stunStarsPhase={sim.phase} />}
      {/* Batu lemparan Golem menuju Raka */}
      {sim.rockT >= 0 && occHolePos && (
        <mesh position={[occHolePos[0] * (1 - sim.rockT), 0.7 + Math.sin(sim.rockT * Math.PI) * 0.7, occHolePos[1] + (2.6 - occHolePos[1]) * sim.rockT]}>
          <dodecahedronGeometry args={[0.11, 0]} />
          <meshStandardMaterial color="#57534e" roughness={1} />
        </mesh>
      )}
      {/* Badan Raka tidak dirender: hanya Palu Kakek + tangan di tepi
          bawah layar; palu terangkat saat charged dan menghantam ke
          bawah saat swing. */}
      <CameraWeapon
        position={[0.3, -0.34 - swingP * 0.12 + chargeLv * 0.05, -0.68]}
        rotation={[-0.9 + chargeLv * 0.35 + swingP * 1.5, 0.15, 0.1]}
        scale={1.05}
      >
        <GrandpaHammer chargeLevel={chargeLv} swingProgress={swingP} golden={sim.goldT > 0} />
      </CameraWeapon>
      {sim.status === 'won' && mode === 'cerita' && (
        <>
          <GolemMonster position={[0, 0.02, -1.3]} phase={sim.phase} combatState="friendly" isFriendly scale={0.92} />
          <group position={[3.6, 0, 1.8]} scale={0.75}>
            <RambutanTree healthStage={recoveredCount} phase={sim.phase} />
          </group>
        </>
      )}
    </group>
  );
};
