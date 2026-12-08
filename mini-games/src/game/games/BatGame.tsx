import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CameraWeapon, FpCamera } from '../FirstPerson';
import { ARROW_PLANE_Z, BAT_POS, DOME_R, batAimFromPointer, batAimStep, batFindHits, batNodePos } from './batLogic';
import { BatMonster } from '../../assets/monsters';
import { ArrowProjectile, CaveArcheryStage, GardenBow, ShieldWeakNode, UltrasonicShieldDome } from '../../assets/minigames/bat';
import { RambutanTree } from '../../assets/resources';
import type { GameSceneProps } from '../GameShell';
import type { HudData } from '../Hud';
import { drainEvents } from '../hooks';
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

const CFG = gameConfig('bat');
const QUICK_DMG = 40;
const CHARGED_DMG = 75;
const TRIPLE_BURST = 150;

interface Node {
  id: number;
  angle: number; // sudut dasar pada kubah
  elev: number; // -0.5..0.6 ketinggian relatif
  fake: boolean;
  broken: boolean;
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
  exposedT: number; // sisa jendela terpapar
  nodes: Node[];
  cycleMisses: number;
  aimX: number;
  aimY: number;
  lastNx: number;
  lastNy: number;
  drawing: boolean;
  drawT: number;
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
}

function makeNodes(count: number, withFake: boolean, idStart: number): Node[] {
  const nodes: Node[] = [];
  for (let i = 0; i < count; i++) {
    nodes.push({
      id: idStart + i,
      angle: (i / count) * Math.PI * 2,
      elev: [-0.35, 0.25, 0.55, -0.1, 0.4][i % 5] ?? 0,
      fake: false,
      broken: false,
    });
  }
  if (withFake) {
    nodes.push({ id: idStart + count, angle: Math.PI * 0.7, elev: 0.05, fake: true, broken: false });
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
  exposedT: 0,
  nodes: makeNodes(3, false, 1),
  cycleMisses: 0,
  aimX: 0,
  aimY: 1.55,
  lastNx: 0,
  lastNy: 0,
  drawing: false,
  drawT: 0,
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
});

export const BatGame: React.FC<GameSceneProps> = ({ mode, paused, input, recoveredCount, onHud, onEnd }) => {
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
      else if (sim.shatterT >= 0) sim.shatterT = Math.min(1, sim.shatterT + dt * 1.8);
    }
    setTick((t) => t + 1);
    pushHud();
  });

  function nodePos(n: Node): [number, number, number] {
    const enraged = mode === 'bebas' ? sim.wave >= 3 : isEnraged(sim.boss);
    return batNodePos(n, sim.orbit, enraged);
  }

  function hurt(msg: string) {
    if (hitRaka(sim.core, sim.t)) {
      sim.hurtT = 0.35;
      scoreResetStreak(sim.score);
      sim.message = msg;
      sim.messageT = 2.2;
    }
  }

  function shoot() {
    const charged = sim.drawT >= 0.6;
    const triple = sim.tripleReady;
    sim.tripleReady = false;
    sim.arrows.push({
      id: sim.nextId++,
      from: [-0.3, 0.85, 2.3],
      to: [sim.aimX, sim.aimY, ARROW_PLANE_Z],
      t: 0,
      dur: charged ? 0.14 : 0.2,
      charged,
      triple,
      resolved: false,
    });
    sim.drawing = false;
    sim.drawT = 0;
  }

  function resolveArrow(a: Arrow) {
    const target: [number, number, number] = a.to;
    // Kelelawar kecil lebih dulu (target bergerak).
    for (const mb of sim.miniBats) {
      if (Math.hypot(mb.x - target[0], mb.y - target[1]) < 0.42 && mb.z > -0.5) {
        mb.z = -999;
        if (mode === 'bebas') scoreSuccess(sim.score, 40);
        addPower(sim.core, 10);
        sim.message = 'Kelelawar kecil tertembak jatuh!';
        sim.messageT = 1.5;
        return;
      }
    }
    if (sim.shieldUp) {
      // Cari titik lemah terdekat dari titik bidik (triple: hingga 3 node).
      // Uji 2D pada bidang kubah — lihat batLogic.ts untuk riwayat bug-nya.
      const enragedNow = mode === 'bebas' ? sim.wave >= 3 : isEnraged(sim.boss);
      const hits = batFindHits(sim.nodes, { x: target[0], y: target[1] }, sim.orbit, enragedNow, a.triple)
        .map((n) => ({ n }));
      if (hits.length === 0) {
        sim.cycleMisses += 1;
        scoreResetStreak(sim.score);
        sim.message = 'Meleset! Bidik titik lemah bercahaya pada kubah.';
        sim.messageT = 1.6;
        return;
      }
      for (const { n } of hits) {
        if (n.fake) {
          // Titik umpan ungu: memulihkan 1 titik lemah yang sudah pecah.
          const brokenReal = sim.nodes.find((x) => x.broken && !x.fake);
          if (brokenReal) brokenReal.broken = false;
          sim.cycleMisses += 1;
          sim.message = 'Itu titik umpan! Satu titik lemah pulih kembali.';
          sim.messageT = 1.8;
        } else {
          n.broken = true;
          addPower(sim.core, 25);
          if (mode === 'bebas') scoreSuccess(sim.score, 50);
        }
      }
      if (sim.nodes.filter((n) => !n.fake).every((n) => n.broken)) {
        sim.shieldUp = false;
        sim.shatterT = 0;
        sim.exposedT = 5; // jendela terpapar 5 detik
        if (sim.cycleMisses === 0) {
          sim.tripleReady = true;
          sim.core.power = 100;
          sim.message = 'Perisai pecah tanpa meleset! Tembakan Tiga Panah Kembar siap — tembak sekarang!';
        } else {
          sim.message = 'Perisai pecah! Panah tubuh Bat Besar sekarang (5 detik)!';
        }
        sim.messageT = 2.4;
        sim.cycleMisses = 0;
      }
      return;
    }
    // Perisai turun: bidik tubuh Bat.
    const dBody = Math.hypot(target[0] - BAT_POS[0], target[1] - (BAT_POS[1] - 0.35));
    if (dBody < 0.75) {
      if (mode === 'cerita') {
        damageBoss(sim.boss, a.triple ? TRIPLE_BURST : a.charged ? CHARGED_DMG : QUICK_DMG);
        sim.hitFlashT = 0.15;
      } else {
        scoreSuccess(sim.score, a.triple ? 120 : a.charged ? 60 : 30);
      }
    } else {
      scoreResetStreak(sim.score);
    }
  }

  function regenShield() {
    const free = mode === 'bebas';
    const enraged = free ? sim.wave >= 3 : isEnraged(sim.boss);
    if (free) sim.wave += 1;
    const count = enraged ? 5 : Math.min(4, 3 + (free ? Math.floor((sim.wave - 1) / 2) : 0));
    sim.nodes = makeNodes(count, enraged, sim.nextId);
    sim.nextId += count + 1;
    sim.shieldUp = true;
    sim.shatterT = -1;
    sim.message = enraged
      ? 'Perisai pulih dan BERPUTAR — 5 titik lemah + titik umpan ungu!'
      : 'Bat Besar memulihkan kubah perisainya dengan susunan titik lemah baru.';
    sim.messageT = 2.2;
  }

  function doSpecial() {
    if (!consumeSpecial(sim.core)) return;
    sim.tripleReady = true;
    sim.message = 'Tembakan Tiga Panah Kembar siap! Lepaskan satu tembakan menyebar.';
    sim.messageT = 2;
  }

  function step(dt: number) {
    sim.t += dt;
    const free = mode === 'bebas';
    const enraged = free ? sim.wave >= 3 : isEnraged(sim.boss);
    sim.hitFlashT = Math.max(0, sim.hitFlashT - dt);
    sim.hurtT = Math.max(0, sim.hurtT - dt);
    sim.messageT = Math.max(0, sim.messageT - dt);
    if (sim.messageT === 0) sim.message = '';
    sim.orbit += dt * (enraged ? 0.85 : 0.3);
    if (sim.shatterT >= 0 && sim.shatterT < 1) sim.shatterT = Math.min(1, sim.shatterT + dt * 1.8);

    // Bidik: seret penunjuk di arena menggerakkan titik bidik;
    // keyboard menggeser halus. Keduanya lewat helper batAim*.
    const p = input.current.pointer;
    // Bidik mengikuti penunjuk HANYA saat penunjuk benar-benar bergerak;
    // tanpa ini bidikan keyboard selalu tertimpa posisi penunjuk diam
    // di tengah (0,0) — separuh penyebab "titik bidik diam di tengah".
    if (p.nx !== sim.lastNx || p.ny !== sim.lastNy) {
      const aimP = batAimFromPointer(p.nx, p.ny);
      sim.aimX = aimP.x;
      sim.aimY = aimP.y;
      sim.lastNx = p.nx;
      sim.lastNy = p.ny;
    }
    const keys = input.current.keys;
    const aimK = batAimStep({ x: sim.aimX, y: sim.aimY }, keys, dt);
    sim.aimX = aimK.x;
    sim.aimY = aimK.y;

    // Tarik busur: tahan J / penunjuk; lepas untuk menembak.
    drainEvents(input.current, ['PointerDown', 'PointerUp', 'KeyJ']);
    const holding = keys.has('KeyJ') || p.down;
    if (holding) {
      sim.drawing = true;
      sim.drawT = Math.min(1, sim.drawT + dt);
    } else if (sim.drawing) {
      shoot();
    }
    if (drainEvents(input.current, ['Space', 'KeyQ', 'Special'])) doSpecial();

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
      sim.exposedT -= dt;
      if (sim.exposedT <= 0 && !(mode === 'cerita' && isDefeated(sim.boss))) {
        const bonusWave = free ? 150 * sim.wave : 0;
        if (free) {
          sim.score.score += bonusWave;
          sim.message = `Siklus selesai! Bonus gelombang +${bonusWave}`;
          sim.messageT = 2;
        }
        regenShield();
      }
    }

    // Kelelawar kecil (gimmick fase marah / gelombang >= 2 bebas).
    const batsActive = free ? sim.wave >= 2 : enraged;
    if (batsActive) {
      sim.miniTimer -= dt;
      if (sim.miniTimer <= 0) {
        sim.miniTimer = 4.5 + Math.random() * 2;
        sim.miniBats.push({ id: sim.nextId++, x: (Math.random() - 0.5) * 2.4, y: 1.1 + Math.random() * 0.9, z: -1.2, speed: 0.85 });
      }
    }
    for (const mb of sim.miniBats) {
      mb.z += mb.speed * dt;
      mb.x += Math.sin(sim.phase * 3 + mb.id) * 0.25 * dt;
      if (mb.z >= 2.4) {
        mb.z = -999;
        hurt('Kelelawar kecil menabrak Raka! -1 Hati');
      }
    }
    sim.miniBats = sim.miniBats.filter((m) => m.z > -100);

    if (mode === 'cerita' && isDefeated(sim.boss)) finish('won');
    else if (sim.core.hearts <= 0) finish('lost');
  }

  function finish(kind: 'won' | 'lost') {
    if (sim.ended) return;
    sim.ended = true;
    sim.status = kind === 'won' ? 'won' : 'lost';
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

  function pushHud() {
    const realNodes = sim.nodes.filter((n) => !n.fake);
    const broken = realNodes.filter((n) => n.broken).length;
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
      message: sim.message,
      subInfo: sim.shieldUp
        ? `Titik lemah pecah ${broken}/${realNodes.length} • Tahan di arena 0,6 dtk = Tarikan Penuh (${CHARGED_DMG} HP)`
        : `PERISAI PECAH — panah tubuh Bat! ${Math.max(0, sim.exposedT).toFixed(1)} dtk • Cepat ${QUICK_DMG} / Penuh ${CHARGED_DMG} HP`,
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

  return (
    <group>
      {/* POV orang pertama: kamera setinggi mata menghadap kubah Bat. */}
      <FpCamera getPos={() => [0, 1.5, 3.4]} getTarget={() => [0, 1.35, BAT_POS[2]]} />
      <CaveArcheryStage phase={sim.phase} />
      <BatMonster
        position={BAT_POS}
        phase={sim.phase}
        scale={1.25}
        combatState={free ? (sim.shieldUp ? 'idle' : 'stunned') : visual}
        enrageIntensity={free ? (sim.wave >= 3 ? 0.8 : 0) : enrageIntensity(sim.boss)}
        isFriendly={sim.status === 'won'}
      />
      {sim.shieldUp && (
        <UltrasonicShieldDome position={BAT_POS} shieldIntegrity={integrity} shatterProgress={0} phase={sim.phase} radius={DOME_R} />
      )}
      {!sim.shieldUp && sim.shatterT >= 0 && (
        <UltrasonicShieldDome position={BAT_POS} shieldIntegrity={0} shatterProgress={sim.shatterT} phase={sim.phase} radius={DOME_R} />
      )}
      {sim.shieldUp &&
        sim.nodes.map((n) => {
          const pos = nodePos(n);
          return <ShieldWeakNode key={n.id} position={pos} isFakeDecoy={n.fake} nodeBroken={n.broken} phase={sim.phase} />;
        })}
      {/* Kelelawar kecil penyerang */}
      {sim.miniBats.map((mb) => (
        <BatMonster key={mb.id} position={[mb.x, mb.y, mb.z]} phase={sim.phase} scale={0.38} combatState="attack" />
      ))}
      {/* Panah terbang */}
      {sim.arrows.map((a) => {
        const t = Math.min(1, a.t);
        const pos: [number, number, number] = [
          a.from[0] + (a.to[0] - a.from[0]) * t,
          a.from[1] + (a.to[1] - a.from[1]) * t - (a.charged ? 0 : Math.sin(t * Math.PI) * -0.06),
          a.from[2] + (a.to[2] - a.from[2]) * t,
        ];
        const rotY = Math.atan2(a.to[0] - a.from[0], a.to[2] - a.from[2]);
        return <ArrowProjectile key={a.id} position={pos} rotationY={rotY} triple={a.triple} charged={a.charged} phase={sim.phase} />;
      })}
      {/* Titik bidik */}
      <group position={[sim.aimX, sim.aimY, BAT_POS[2] + 0.62]}>
        <mesh rotation={[0, 0, Math.PI / 4]}>
          <ringGeometry args={[0.09, 0.115, 4]} />
          <meshBasicMaterial color="#dc2626" transparent opacity={0.9} side={2} depthWrite={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.02, 8, 8]} />
          <meshBasicMaterial color="#dc2626" depthWrite={false} />
        </mesh>
      </group>
      {/* Badan Raka tidak dirender: hanya busur + tangan di tepi bawah
          kiri layar (ruang kamera), menarik sesuai drawT. */}
      <CameraWeapon
        position={[-0.34, -0.32, -0.65]}
        rotation={[0.5, Math.PI, 0]}
        scale={1.5}
      >
        <GardenBow drawTension={sim.drawing ? Math.min(1, sim.drawT / 0.6) : sim.tripleReady ? 1 : 0} />
      </CameraWeapon>
      {sim.status === 'won' && mode === 'cerita' && (
        <group position={[2.9, 0, 1.6]} scale={0.7}>
          <RambutanTree healthStage={recoveredCount} phase={sim.phase} />
        </group>
      )}
    </group>
  );
};
