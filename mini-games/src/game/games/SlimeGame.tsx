import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { RakaPlayerRig } from '../../assets/characters/RakaPlayerRig';
import { SlimeMonster } from '../../assets/monsters';
import { RakaSickle, SlimeBubble, SlimeGelBall, WindSlashWave, SwampArenaStage } from '../../assets/minigames/slime';
import type { SlimeBubbleVariant } from '../../assets/minigames/slime';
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
  specialReady,
  starsForScore,
  waveScale,
  type BossState,
  type BattleCore,
  type ScoreState,
} from '../engine';

const CFG = gameConfig('slime');
const RAKA_Z = 2.85;
const BOSS_Z = -0.7;

interface Bubble {
  id: number;
  x: number;
  z: number;
  variant: SlimeBubbleVariant;
  speed: number;
  small: boolean;
  pop: number;
}
interface Gel {
  id: number;
  x: number;
  z: number;
  deflected: boolean;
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
  wavePops: number;
  waveQuota: number;
  rakaX: number;
  moving: boolean;
  slashT: number; // -1 diam, 0..0.3 berlangsung
  slashCd: number;
  popStreak: number;
  hurtT: number;
  hitFlashT: number;
  waveFxT: number;
  bubbleTimer: number;
  gelTimer: number;
  nextId: number;
  bubbles: Bubble[];
  gels: Gel[];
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
  wavePops: 0,
  waveQuota: 10,
  rakaX: 0,
  moving: false,
  slashT: -1,
  slashCd: 0,
  popStreak: 0,
  hurtT: 0,
  hitFlashT: 0,
  waveFxT: 0,
  bubbleTimer: 0.8,
  gelTimer: 3.2,
  nextId: 1,
  bubbles: [],
  gels: [],
  message: '',
  messageT: 0,
});

export const SlimeGame: React.FC<GameSceneProps> = ({ mode, paused, input, recoveredCount, onHud, onEnd }) => {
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
        // Animasi pecah berlanjut sesudah selesai.
        for (const b of sim.bubbles) if (b.pop > 0) b.pop = Math.min(1, b.pop + dt * 2.4);
        sim.bubbles = sim.bubbles.filter((b) => b.pop < 1);
      }
    }
    setTick((t) => t + 1);
    pushHud();
  });

  function hurt(bySpiked: boolean) {
    if (hitRaka(sim.core, sim.t)) {
      sim.hurtT = 0.35;
      sim.popStreak = 0;
      sim.core.power = 0;
      scoreResetStreak(sim.score);
      sim.message = bySpiked ? 'Gelembung berduri melukai Raka! Hindari atau sapu dengan Jurus Pusaran Angin.' : 'Raka terkena lendir! -1 Hati';
      sim.messageT = 2.2;
    }
  }

  function popBubble(b: Bubble, bySpecial: boolean) {
    b.pop = 0.001;
    if (mode === 'cerita') {
      if (b.variant === 'mother') {
        // Membelah menjadi 3 gelembung kecil cepat (gimmick fase marah).
        for (let i = -1; i <= 1; i++) {
          sim.bubbles.push({ id: sim.nextId++, x: b.x + i * 0.35, z: b.z, variant: 'normal', speed: b.speed * 1.5, small: true, pop: 0 });
        }
      }
      if (!bySpecial) {
        sim.popStreak += 1;
        sim.core.power = Math.min(100, sim.popStreak * 10);
      }
    } else {
      scoreSuccess(sim.score, b.variant === 'mother' ? 20 : 10);
      sim.wavePops += 1;
      if (b.variant === 'mother') {
        for (let i = -1; i <= 1; i++) {
          sim.bubbles.push({ id: sim.nextId++, x: b.x + i * 0.35, z: b.z, variant: 'normal', speed: b.speed * 1.5, small: true, pop: 0 });
        }
      }
      addPower(sim.core, 10);
    }
  }

  function doSlash() {
    if (sim.slashCd > 0 || sim.slashT >= 0) return;
    sim.slashT = 0;
    sim.slashCd = 0.25; // cooldown Tebasan Sabit Cepat dokumen
    let hitAny = false;
    for (const b of sim.bubbles) {
      if (b.pop > 0) continue;
      if (b.z > 1.0 && b.z < 3.0 && Math.abs(b.x - sim.rakaX) <= 0.95) {
        hitAny = true;
        if (b.variant === 'spiked') {
          b.pop = 0.001;
          hurt(true);
        } else {
          popBubble(b, false);
          if (mode === 'cerita') {
            damageBoss(sim.boss, 10);
            sim.hitFlashT = 0.15;
          }
        }
      }
    }
    for (const g of sim.gels) {
      if (!g.deflected && g.z > 1.1 && g.z < 3.0 && Math.abs(g.x - sim.rakaX) <= 0.95) {
        hitAny = true;
        g.deflected = true;
        if (mode === 'bebas') scoreSuccess(sim.score, 50);
        addPower(sim.core, 15);
      }
    }
    if (!hitAny && mode === 'cerita') {
      // Tebasan meleset memutus rentetan pengisi Jurus Pusaran Angin.
      sim.popStreak = 0;
      sim.core.power = 0;
    }
  }

  function doSpecial() {
    if (!consumeSpecial(sim.core)) return;
    sim.waveFxT = 0.001;
    sim.popStreak = 0;
    let popped = 0;
    for (const b of sim.bubbles) {
      if (b.pop === 0) {
        b.pop = 0.001;
        popped += 1;
        if (mode === 'bebas') {
          scoreSuccess(sim.score, b.variant === 'mother' ? 20 : 10);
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

  function step(dt: number) {
    sim.t += dt;
    const free = mode === 'bebas';
    const ws = waveScale(sim.wave);
    const enraged = free ? sim.wave >= 3 : isEnraged(sim.boss);
    sim.slashCd = Math.max(0, sim.slashCd - dt);
    sim.hurtT = Math.max(0, sim.hurtT - dt);
    sim.hitFlashT = Math.max(0, sim.hitFlashT - dt);
    sim.messageT = Math.max(0, sim.messageT - dt);
    if (sim.messageT === 0) sim.message = '';
    if (sim.waveFxT > 0) sim.waveFxT = Math.min(1, sim.waveFxT + dt * 1.8);
    if (sim.waveFxT >= 1) sim.waveFxT = 0;
    if (sim.slashT >= 0) {
      sim.slashT += dt;
      if (sim.slashT >= 0.3) sim.slashT = -1;
    }

    // Gerak Raka kiri-kanan di tepi rawa.
    const keys = input.current.keys;
    let move = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) move -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) move += 1;
    if (input.current.pointer.down) {
      const target = input.current.pointer.nx * 2.4;
      move = Math.abs(target - sim.rakaX) > 0.1 ? Math.sign(target - sim.rakaX) : 0;
    }
    sim.rakaX = Math.max(-2.3, Math.min(2.3, sim.rakaX + move * 3.4 * dt));
    sim.moving = move !== 0;

    if (drainEvents(input.current, ['KeyJ', 'PointerDown', 'TouchAction'])) doSlash();
    if (drainEvents(input.current, ['Space', 'KeyQ', 'Special'])) doSpecial();

    // Spawn gelembung.
    sim.bubbleTimer -= dt;
    if (sim.bubbleTimer <= 0) {
      const interval = (enraged ? 1.05 : 1.5) * (free ? ws.spawnFactor : 1);
      sim.bubbleTimer = interval * (0.85 + Math.random() * 0.3);
      let variant: SlimeBubbleVariant = 'normal';
      const r = Math.random();
      if (free) {
        if (sim.wave >= 3 && r < 0.2) variant = 'spiked';
        else if (sim.wave >= 2 && r < 0.36) variant = 'mother';
      } else if (enraged) {
        if (r < 0.22) variant = 'spiked';
        else if (r < 0.4) variant = 'mother';
      }
      sim.bubbles.push({
        id: sim.nextId++,
        x: Math.max(-2.2, Math.min(2.2, sim.rakaX + (Math.random() - 0.5) * 2.4)),
        z: BOSS_Z + 0.3,
        variant,
        speed: (0.95 + Math.random() * 0.25) * (free ? ws.speed : enraged ? 1.3 : 1),
        small: false,
        pop: 0,
      });
    }
    // Spawn Bola Gel Padat.
    sim.gelTimer -= dt;
    if (sim.gelTimer <= 0) {
      sim.gelTimer = 4.2 * (free ? ws.spawnFactor : 1) * (0.9 + Math.random() * 0.2);
      sim.gels.push({ id: sim.nextId++, x: sim.rakaX + (Math.random() - 0.5) * 0.8, z: BOSS_Z + 0.3, deflected: false });
    }

    // Gerak gelembung & gel.
    for (const b of sim.bubbles) {
      if (b.pop > 0) {
        b.pop = Math.min(1, b.pop + dt * 2.4);
        continue;
      }
      b.z += b.speed * dt;
      if (b.z >= RAKA_Z + 0.2) {
        b.pop = 1;
        if (Math.abs(b.x - sim.rakaX) < 0.55) hurt(b.variant === 'spiked');
      }
    }
    sim.bubbles = sim.bubbles.filter((b) => b.pop < 1);
    for (const g of sim.gels) {
      if (g.deflected) {
        g.z -= 5.2 * dt;
        if (g.z <= BOSS_Z + 0.35) {
          g.z = -999;
          if (mode === 'cerita') {
            damageBoss(sim.boss, 55); // Pantulan Bola Gel Padat: 55 HP
            sim.hitFlashT = 0.18;
          }
        }
      } else {
        g.z += 2.6 * (free ? ws.speed : 1) * dt;
        if (g.z >= RAKA_Z + 0.15) {
          g.z = -999;
          if (Math.abs(g.x - sim.rakaX) < 0.55) hurt(false);
        }
      }
    }
    sim.gels = sim.gels.filter((g) => g.z > -100);

    // Gelombang mode bebas.
    if (free && sim.wavePops >= sim.waveQuota) {
      const bonus = 150 * sim.wave;
      sim.score.score += bonus;
      sim.wave += 1;
      sim.wavePops = 0;
      sim.waveQuota = Math.round((8 + sim.wave * 2) * waveScale(sim.wave).density);
      sim.message = `Gelombang ${sim.wave - 1} selesai! Bonus +${bonus}. Gelombang ${sim.wave} lebih cepat!`;
      sim.messageT = 2.6;
    }

    // Akhir sesi.
    if (mode === 'cerita' && isDefeated(sim.boss)) finish('won');
    else if (sim.core.hearts <= 0) finish('lost');
  }

  function finish(kind: 'won' | 'lost') {
    if (sim.ended) return;
    sim.ended = true;
    sim.status = kind === 'won' ? 'won' : 'lost';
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
      message: sim.message,
      subInfo: free
        ? `Pecahkan ${sim.wavePops}/${sim.waveQuota} gelembung untuk naik gelombang`
        : `Pecah gelembung = 10 HP • Pantulan gel = 55 HP • Jurus = 120 HP`,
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
    attacking: sim.bubbleTimer < 0.25 && sim.status === 'playing',
  });
  const rakaState = sim.status === 'lost' || sim.hurtT > 0 ? 'hurt' : sim.slashT >= 0 ? 'slash' : sim.moving ? 'run' : 'idle';

  return (
    <group>
      <SwampArenaStage phase={sim.phase} pollutionLevel={sim.status === 'won' ? 0.12 : enraged ? 0.9 : 0.65} />
      <SlimeMonster
        position={[0, 0.12, BOSS_Z]}
        phase={sim.phase}
        scale={1.7}
        combatState={free ? (sim.status === 'lost' ? 'idle' : enraged ? 'enraged' : visual === 'friendly' ? 'idle' : visual) : visual}
        enrageIntensity={free ? (enraged ? 0.8 : 0) : enrageIntensity(sim.boss)}
        isFriendly={sim.status === 'won'}
      />
      {sim.bubbles.map((b) => (
        <SlimeBubble
          key={b.id}
          position={[b.x, 0.62 + Math.sin(sim.phase * 3 + b.id) * 0.07, b.z]}
          variant={b.variant}
          growth={1}
          popProgress={b.pop}
          phase={sim.phase}
        />
      ))}
      {sim.gels.map((g) => (
        <SlimeGelBall key={g.id} position={[g.x, 0.6, g.z]} isDeflected={g.deflected} phase={sim.phase} />
      ))}
      {sim.waveFxT > 0 && <WindSlashWave position={[sim.rakaX, 0.7, RAKA_Z - 0.25]} slashArc={sim.waveFxT} />}
      <group position={[sim.rakaX, 0.12, RAKA_Z]}>
        <RakaPlayerRig
          actionState={rakaState}
          actionProgress={sim.slashT >= 0 ? sim.slashT / 0.3 : 0}
          phase={sim.phase}
          rotationY={Math.PI}
        />
        <group position={[0.38, 0.78, -0.15]} rotation={[0, Math.PI, 0]}>
          <RakaSickle slashArc={sim.slashT >= 0 ? sim.slashT / 0.3 : 0} charged={specialReady(sim.core)} />
        </group>
      </group>
      {sim.status === 'won' && mode === 'cerita' && (
        <group position={[3.4, 0, 2.4]} scale={0.75}>
          <RambutanTree healthStage={recoveredCount} phase={sim.phase} />
        </group>
      )}
    </group>
  );
};
