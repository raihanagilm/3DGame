import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CameraWeapon, FpCamera } from '../FirstPerson';
import { FireMonster } from '../../assets/monsters';
import { EmberOrbitRing, FireballMeteor, TidalWaveWall, WaterCasterCan, WaterJetStream } from '../../assets/minigames/fire';
import type { BambooBurnStage } from '../../assets/minigames/fire';
import { CraterBackground } from '../../assets/backgrounds';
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
  waveScale,
  type BossState,
  type BattleCore,
  type ScoreState,
} from '../engine';

const CFG = gameConfig('fire');
const BOSS_POS: [number, number, number] = [0, 0.1, -4.4]; // dimundurkan (boss terlalu dekat)
const TREE_X = [-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6]; // 7 rumpun lebih rimbun (coba Raihan)
const TREE_Z = 1.05; // garis rumpun di depan bawah bingkai (POV orang pertama)
const BURN_SECONDS = 7;

interface Tree {
  stage: BambooBurnStage;
  burnT: number;
  douseT: number;
}
interface Fireball {
  id: number;
  tree: number;
  t: number;
  dur: number;
  overheat: boolean;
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
  rakaX: number;
  spraying: boolean;
  trees: Tree[];
  balls: Fireball[];
  volleyTimer: number;
  breathState: 'idle' | 'telegraph' | 'fire';
  breathT: number;
  breathTargetX: number;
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
  aimZ: -1,
  rakaX: 0,
  spraying: false,
  trees: TREE_X.map(() => ({ stage: 'healthy' as BambooBurnStage, burnT: 0, douseT: 0 })),
  balls: [],
  volleyTimer: 2.2,
  breathState: 'idle',
  breathT: 6,
  breathTargetX: 0,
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
});

const ballPos = (b: Fireball): [number, number, number] => {
  const tx = TREE_X[b.tree] ?? 0;
  const t = Math.min(1, b.t);
  return [
    BOSS_POS[0] + (tx - BOSS_POS[0]) * t,
    1.2 + Math.sin(t * Math.PI) * 2.3 + (TREE_Z * 0 + (0.4 - 1.2)) * t,
    BOSS_POS[2] + (TREE_Z - BOSS_POS[2]) * t,
  ];
};

export const FireGame: React.FC<GameSceneProps> = ({ mode, paused, input, recoveredCount, onHud, onEnd }) => {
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
      else {
        if (sim.waveFxT > 0 && sim.waveFxT < 1) sim.waveFxT = Math.min(1, sim.waveFxT + dt * 1.4);
        if (sim.steamT > 0) sim.steamT = Math.min(1, sim.steamT + dt * 0.8);
      }
    }
    setTick((t) => t + 1);
    pushHud();
  });

  function hurt(msg: string) {
    if (hitRaka(sim.core, sim.t)) {
      sim.hurtT = 0.35;
      scoreResetStreak(sim.score);
      sim.message = msg;
      sim.messageT = 2.2;
    }
  }

  function doSpecial() {
    if (!consumeSpecial(sim.core)) return;
    sim.waveFxT = 0.001;
    sim.steamT = 0.001;
    for (const tr of sim.trees) {
      if (tr.stage === 'burning') {
        tr.stage = 'healthy';
        tr.burnT = 0;
        tr.douseT = 0;
      }
    }
    sim.stunT = 4; // boss terbungkus uap: stun 4 detik
    if (mode === 'cerita') {
      damageBoss(sim.boss, 180); // Jurus Ombak Pasang Kebun: 180 HP
      sim.hitFlashT = 0.2;
    } else {
      sim.score.score += 200;
    }
    sim.message = 'Jurus Ombak Pasang Kebun! Semua pohon padam, Fire Besar terselimuti uap!';
    sim.messageT = 2.6;
  }

  function step(dt: number) {
    sim.t += dt;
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

    // Cincin Bara Pelindung muncul saat fase marah dimulai.
    if (enraged && !sim.ringActive && sim.emberCount === 0 && sim.status === 'playing') {
      sim.ringActive = true;
      sim.emberCount = 3;
      sim.message = 'Cincin Bara Pelindung! Padamkan 3 bara cincin sebelum bisa melukai Fire Besar.';
      sim.messageT = 2.6;
    }

    // Bidik & gerak Raka.
    const p = input.current.pointer;
    sim.aimX = Math.max(-3.6, Math.min(3.6, p.nx * 3.7));
    sim.aimZ = Math.max(-3.6, Math.min(4.35, 0.4 - p.ny * 3.9));
    const keys = input.current.keys;
    if (keys.has('KeyA')) sim.aimX = Math.max(-3.6, sim.aimX - 3.4 * dt);
    if (keys.has('KeyD')) sim.aimX = Math.min(3.6, sim.aimX + 3.4 * dt);
    if (keys.has('ArrowUp') || keys.has('KeyW')) sim.aimZ = Math.max(-3.6, sim.aimZ - 3.4 * dt);
    if (keys.has('ArrowDown') || keys.has('KeyS')) sim.aimZ = Math.min(4.35, sim.aimZ + 3.4 * dt);
    sim.rakaX += (Math.max(-3.2, Math.min(3.2, sim.aimX)) - sim.rakaX) * Math.min(1, dt * 4.5);
    drainEvents(input.current, ['PointerDown', 'PointerUp', 'KeyJ']);
    sim.spraying = keys.has('KeyJ') || p.down;
    if (drainEvents(input.current, ['Space', 'KeyQ', 'Special'])) doSpecial();

    const stunned = sim.stunT > 0;

    // Lontaran bola api melengkung ke pohon.
    if (!stunned) {
      sim.volleyTimer -= dt;
      if (sim.volleyTimer <= 0) {
        const volley = enraged ? 3 : free && sim.wave >= 5 ? 3 : free && sim.wave >= 3 ? 2 : 1;
        sim.volleyTimer = (enraged ? 4.4 : 3.4) * (free ? ws.spawnFactor : 1) * (0.9 + Math.random() * 0.2);
        const targets = new Set<number>();
        while (targets.size < volley) targets.add(Math.floor(Math.random() * TREE_X.length));
        for (const tree of targets) {
          sim.balls.push({ id: sim.nextId++, tree, t: 0, dur: 2.3 / (free ? ws.speed : enraged ? 1.2 : 1), overheat: enraged });
        }
        if (enraged) {
          sim.message = 'Mode Overheat! Hujan Meteor Bara — 3 bola api sekaligus!';
          sim.messageT = 1.8;
        }
      }
      // Semburan api langsung ke Raka.
      sim.breathT -= dt;
      if (sim.breathState === 'idle' && sim.breathT <= 0) {
        sim.breathState = 'telegraph';
        sim.breathT = 0.9;
        sim.breathTargetX = sim.rakaX;
      } else if (sim.breathState === 'telegraph' && sim.breathT <= 0) {
        sim.breathState = 'fire';
        sim.breathT = 0.5;
        if (Math.abs(sim.rakaX - sim.breathTargetX) < 0.7) hurt('Terkena semburan api Fire Besar! -1 Hati');
      } else if (sim.breathState === 'fire' && sim.breathT <= 0) {
        sim.breathState = 'idle';
        sim.breathT = 6 + Math.random() * 2;
      }
    }

    // Bola api terbang; cegat dengan jet air di titik bidik.
    for (const b of sim.balls) {
      b.t += dt / b.dur;
      const pos = ballPos(b);
      if (sim.spraying && Math.hypot(pos[0] - sim.aimX, pos[2] - sim.aimZ) < 0.6 && pos[1] < 2.8) {
        b.t = 999;
        addPower(sim.core, 12); // kombo cegatan mengisi Jurus Ombak Pasang
        if (free) scoreSuccess(sim.score, 30);
        sim.message = 'Bola api dicegat di udara!';
        sim.messageT = 1.1;
        continue;
      }
      if (b.t >= 1) {
        const tr = sim.trees[b.tree];
        if (!tr) continue;
        if (tr.stage === 'healthy') {
          tr.stage = 'burning';
          tr.burnT = 0;
          sim.message = `Pohon bambu ${b.tree + 1} terbakar! Siram dengan Sapuan Tirai Air (bidik pohonnya).`;
          sim.messageT = 2.2;
        } else if (tr.stage === 'burning') {
          tr.burnT += 2.5; // sambaran kedua mempercepat hangus
        }
      }
    }
    sim.balls = sim.balls.filter((b) => b.t < 1);

    // Pohon terbakar: padamkan atau hangus.
    let charred = 0;
    sim.trees.forEach((tr, i) => {
      if (tr.stage === 'charred') charred += 1;
      if (tr.stage !== 'burning') return;
      tr.burnT += dt;
      const nearAim = Math.hypot(sim.aimX - (TREE_X[i] ?? 0), sim.aimZ - TREE_Z) < 0.95;
      if (sim.spraying && nearAim) {
        tr.douseT += dt;
        if (tr.douseT >= 0.8) {
          tr.stage = 'healthy';
          tr.burnT = 0;
          tr.douseT = 0;
          if (free) scoreSuccess(sim.score, 40);
          sim.message = `Pohon bambu ${i + 1} padam!`;
          sim.messageT = 1.5;
        }
      } else {
        tr.douseT = Math.max(0, tr.douseT - dt);
      }
      if (tr.burnT >= BURN_SECONDS) {
        tr.stage = 'charred';
        sim.message = `Pohon bambu ${i + 1} HANGUS! Jaga yang tersisa!`;
        sim.messageT = 2.2;
      }
    });

    // Jet air mengenai boss / bara cincin.
    if (sim.spraying) {
      if (sim.ringActive && sim.emberCount > 0) {
        for (let i = 0; i < 3; i++) {
          if (i >= sim.emberCount) break;
          const a = sim.orbit + (i * Math.PI * 2) / 3;
          const ex = BOSS_POS[0] + Math.cos(a) * 0.95;
          const ez = BOSS_POS[2] + Math.sin(a) * 0.95;
          if (Math.hypot(sim.aimX - ex, sim.aimZ - ez) < 0.45) {
            sim.emberCount -= 1;
            if (free) scoreSuccess(sim.score, 40);
            sim.message = sim.emberCount > 0 ? `Satu bara cincin padam! Sisa ${sim.emberCount}.` : 'Cincin bara padam! Fire Besar bisa dilukai lagi.';
            sim.messageT = 1.8;
            if (sim.emberCount === 0) sim.ringActive = false;
            break;
          }
        }
      } else {
        const dBoss = Math.hypot(sim.aimX - BOSS_POS[0], sim.aimZ - BOSS_POS[2]);
        if (dBoss < 1.05 && sim.stunT <= 0) {
          if (mode === 'cerita') {
            sim.dmgAcc += 30 * dt;
            if (sim.dmgAcc >= 10) {
              damageBoss(sim.boss, 10);
              sim.dmgAcc -= 10;
              sim.hitFlashT = 0.1;
            }
          } else {
            sim.scoreAcc += 30 * dt;
            if (sim.scoreAcc >= 10) {
              sim.score.score += 10;
              sim.scoreAcc -= 10;
            }
          }
        }
      }
    }

    // Gelombang bebas: naik tiap 25 detik.
    if (free) {
      // memakai penghitung waktu sesi sebagai gelombang waktu
      const w = 1 + Math.floor(sim.t / 25);
      if (w > sim.wave) {
        const bonus = 150 * sim.wave;
        sim.score.score += bonus;
        sim.wave = w;
        sim.message = `Gelombang ${w - 1} selesai! Bonus +${bonus}. Bola api makin deras!`;
        sim.messageT = 2.6;
      }
    }

    if (mode === 'cerita' && isDefeated(sim.boss)) finish('won');
    else if (sim.core.hearts <= 0) finish('lost');
    else if (charred >= TREE_X.length) {
      sim.lostByTrees = true;
      finish('lost');
    }
  }

  function finish(kind: 'won' | 'lost') {
    if (sim.ended) return;
    sim.ended = true;
    sim.status = kind === 'won' ? 'won' : 'lost';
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
      message: sim.message,
      subInfo: `Pohon: ${TREE_X.length - charred}/${TREE_X.length} berdiri • Terbakar ${burning} • Hangus ${charred}${sim.ringActive ? ` • Cincin bara: ${sim.emberCount}/3` : ''} • Tahan di arena untuk menyiram`,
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
    stunned: sim.stunT > 0,
    attacking: sim.breathState !== 'idle',
  });
  const jetOrigin: [number, number, number] = [sim.rakaX + 0.3, 0.88, 1.95];
  const dx = sim.aimX - jetOrigin[0];
  const dz = sim.aimZ - jetOrigin[2];
  const dist = Math.max(0.6, Math.hypot(dx, dz));
  const jetRotY = Math.atan2(-dx, -dz);
  const curtain = sim.aimZ > 0.6;

  return (
    <group>
      {/* POV orang pertama: kamera setinggi mata mengikuti Raka. */}
      <FpCamera
        getPos={() => [sim.rakaX * 0.9, 1.5, 2.45]}
        getTarget={() => [sim.rakaX * 0.4, 0.85, BOSS_POS[2]]}
      />
      <CraterBackground
        phase={sim.phase}
        lavaGlow={enraged ? 1 : 0.65}
        treeBurnStages={sim.trees.map((t) => t.stage)}
        treeLineZ={TREE_Z}
        treeScale={0.62}
        treeXs={TREE_X}
      />
      <FireMonster
        position={BOSS_POS}
        phase={sim.phase}
        scale={1.5}
        combatState={free ? (sim.stunT > 0 ? 'stunned' : sim.breathState !== 'idle' ? 'attack' : 'idle') : visual}
        enrageIntensity={free ? (enraged ? 0.85 : 0) : enrageIntensity(sim.boss)}
        isFriendly={sim.status === 'won'}
      />
      {sim.ringActive && <EmberOrbitRing position={BOSS_POS} emberCount={sim.emberCount} orbitAngle={sim.orbit} phase={sim.phase} radius={0.95} />}
      {sim.balls.map((b) => (
        <FireballMeteor key={b.id} position={ballPos(b)} overheatMode={b.overheat} phase={sim.phase} />
      ))}
      {/* Semburan api langsung: garis bola api dari boss ke arah Raka */}
      {sim.breathState === 'fire' &&
        [0.25, 0.5, 0.75].map((f, i) => (
          <FireballMeteor
            key={i}
            position={[BOSS_POS[0] + (sim.breathTargetX - BOSS_POS[0]) * f, 0.8, BOSS_POS[2] + (2.1 - BOSS_POS[2]) * f]}
            overheatMode={enraged}
            phase={sim.phase}
            scale={1.2}
          />
        ))}
      {sim.breathState === 'telegraph' && (
        <mesh position={[sim.breathTargetX, 0.03, 2.1]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.5, 0.68, 24]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.55 + Math.sin(sim.phase * 14) * 0.3} side={2} depthWrite={false} />
        </mesh>
      )}
      {/* Titik bidik di tanah */}
      <mesh position={[sim.aimX, 0.04, sim.aimZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.16, 0.22, 20]} />
        <meshBasicMaterial color="#0284c7" transparent opacity={0.85} side={2} depthWrite={false} />
      </mesh>
      {/* Badan Raka tidak dirender: hanya Gembor Pusaka + tangan di
          tepi bawah layar (ruang kamera), miring menyemprot saat aktif. */}
      <CameraWeapon
        position={[0.36, -0.35, -0.62]}
        rotation={[sim.spraying ? 0.35 : 0.1, Math.PI, 0]}
        scale={1.55}
      >
        <WaterCasterCan waterPressure={sim.spraying ? 0.95 : 0.4} phase={sim.phase} />
      </CameraWeapon>
      {sim.spraying && (
        <WaterJetStream position={jetOrigin} rotationY={jetRotY} waterPressure={0.9} length={dist * 1.12} curtain={curtain} phase={sim.phase} />
      )}
      {(sim.waveFxT > 0 || sim.steamT > 0) && (
        <TidalWaveWall position={[BOSS_POS[0], 0, BOSS_POS[2] + 1.6]} waveProgress={sim.waveFxT} steamBurst={sim.steamT} phase={sim.phase} />
      )}
      {sim.status === 'won' && mode === 'cerita' && (
        <group position={[3.8, 0, 1.2]} scale={0.7}>
          <RambutanTree healthStage={recoveredCount} phase={sim.phase} />
        </group>
      )}
    </group>
  );
};
