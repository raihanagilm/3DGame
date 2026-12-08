import React, { useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { CameraWeapon, FpCamera } from '../FirstPerson';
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
/** Tiga jalur ala Subway Surfers (rancangan Raihan 23:08): pemain
    berpindah jalur dengan usap/kiri-kanan; gelembung & bola gel
    mengalir sepanjang jalurnya masing-masing. */
const LANE_X = [-1.5, 0, 1.5];
const BOSS_Z = -2.7; // dimundurkan dari coba Raihan: boss lama terlalu dekat ke kamera

interface Bubble {
  id: number;
  lane: number; // indeks jalur 0..2 (x = LANE_X[lane])
  x: number;
  z: number;
  variant: SlimeBubbleVariant;
  speed: number;
  small: boolean;
  pop: number;
}
interface Gel {
  id: number;
  lane: number;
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
  lane: number; // -1 kiri, 0 tengah, 1 kanan
  moving: boolean;
  slashT: number; // -1 diam, 0..0.3 berlangsung
  slashCd: number;
  popStreak: number;
  hurtT: number;
  hitFlashT: number;
  waveFxT: number;
  floaters: Array<{ id: number; x: number; z: number; text: string; t: number }>;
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
  lane: 0,
  moving: false,
  slashT: -1,
  slashCd: 0,
  popStreak: 0,
  hurtT: 0,
  hitFlashT: 0,
  waveFxT: 0,
  floaters: [],
  bubbleTimer: 0.8,
  gelTimer: 3.2,
  nextId: 1,
  bubbles: [],
  gels: [],
  message: '',
  messageT: 0,
});

const floaterTextures = new Map<string, THREE.CanvasTexture>();
function floaterTexture(text: string): THREE.CanvasTexture {
  const hit = floaterTextures.get(text);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(20,40,10,0.85)';
  ctx.strokeText(text, 128, 64);
  ctx.fillStyle = '#fef08a';
  ctx.fillText(text, 128, 64);
  const tex = new THREE.CanvasTexture(cv);
  floaterTextures.set(text, tex);
  return tex;
}

/** Angka skor melayang naik lalu memudar di titik gelembung pecah. */
const ScoreFloater: React.FC<{ x: number; y: number; z: number; text: string; t: number }> = ({ x, y, z, text, t }) => (
  <sprite position={[x, y + t * 0.7, z]} scale={[0.95, 0.48, 1]}>
    <spriteMaterial map={floaterTexture(text)} transparent opacity={1 - t} depthWrite={false} />
  </sprite>
);

/** Dekorasi rawa statis di sisi luar jalur (deterministik). */
const REEDS: Array<{ x: number; z: number; h: number }> = Array.from({ length: 12 }, (_, i) => ({
  x: (i % 2 === 0 ? -1 : 1) * (2.75 + (i % 3) * 0.45),
  z: -2.9 + i * 0.55,
  h: 0.7 + ((i * 37) % 10) / 22,
}));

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
    for (const f of sim.floaters) f.t += dt / 0.9;
    sim.floaters = sim.floaters.filter((f) => f.t < 1);
      }
    }
    setTick((t) => t + 1);
    pushHud();
  });

  function hurt(bySpiked: boolean) {
    if (hitRaka(sim.core, sim.t)) {
      sim.hurtT = 0.35;
      sim.popStreak = 0;
      // Power-Up ramah: terkena serangan tidak menghapus bar Jurus.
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
        for (let i = 0; i < 3; i++) {
          sim.bubbles.push({ id: sim.nextId++, lane: b.lane, x: b.x, z: b.z - (i + 1) * 0.7, variant: 'normal', speed: b.speed * 1.15, small: true, pop: 0 });
        }
      }
      if (!bySpecial) {
        sim.popStreak += 1;
        // Power-Up bertambah tetap dan tidak terhapus oleh meleset.
        sim.core.power = Math.min(100, sim.core.power + 10);
      }
    } else {
      const pts = b.variant === 'mother' ? 20 : 10;
      scoreSuccess(sim.score, pts);
      sim.floaters.push({ id: sim.nextId++, x: b.x, z: b.z, text: `+${pts}`, t: 0 });
      sim.wavePops += 1;
      if (b.variant === 'mother') {
        for (let i = 0; i < 3; i++) {
          sim.bubbles.push({ id: sim.nextId++, lane: b.lane, x: b.x, z: b.z - (i + 1) * 0.7, variant: 'normal', speed: b.speed * 1.15, small: true, pop: 0 });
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
      if (b.z > 1.0 && b.z < 3.0 && b.lane === sim.lane + 1) {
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
      if (!g.deflected && g.z > 1.1 && g.z < 3.0 && g.lane === sim.lane + 1) {
        hitAny = true;
        g.deflected = true;
        if (mode === 'bebas') {
          scoreSuccess(sim.score, 50);
          sim.floaters.push({ id: sim.nextId++, x: g.x, z: g.z, text: '+50', t: 0 });
        }
        addPower(sim.core, 15);
      }
    }
    if (!hitAny && mode === 'cerita') {
      // Tebasan meleset hanya memutus rentetan; bar Power-Up utuh.
      sim.popStreak = 0;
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

    // Pindah jalur: usap kiri/kanan atau tombol panah/A/D (kejadian
    // diskret). Posisi x menyusul target jalur dengan lerp cepat
    // sehingga kamera dan sabit bergeser MULUS mengikuti jalur.
    if (drainEvents(input.current, ['ArrowLeft', 'KeyA'])) sim.lane = Math.max(-1, sim.lane - 1);
    if (drainEvents(input.current, ['ArrowRight', 'KeyD'])) sim.lane = Math.min(1, sim.lane + 1);
    const laneTargetX = LANE_X[sim.lane + 1] ?? 0;
    const prevX = sim.rakaX;
    sim.rakaX += (laneTargetX - sim.rakaX) * Math.min(1, dt * 11);
    if (Math.abs(laneTargetX - sim.rakaX) < 0.01) sim.rakaX = laneTargetX;
    sim.moving = Math.abs(sim.rakaX - prevX) > 0.001;

    if (drainEvents(input.current, ['KeyJ', 'Tap', 'PointerDown'])) doSlash();
    if (drainEvents(input.current, ['Space', 'KeyQ', 'Special'])) doSpecial();

    // Spawn gelembung.
    sim.bubbleTimer -= dt;
    if (sim.bubbleTimer <= 0) {
      const rhythm = free ? Math.max(0.62, 1 - (sim.wave - 1) * 0.07) : 1;
      const interval = (enraged ? 1.05 : 1.5) * (free ? ws.spawnFactor : 1) * rhythm;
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
      // Satu gelembung per jalur terpilih; maksimal 2 dari 3 jalur
      // terisi bersamaan sehingga selalu ada jalur aman untuk pindah.
      const laneCount = (free ? sim.wave >= 2 : enraged) && Math.random() < 0.45 ? 2 : 1;
      const lanes = [0, 1, 2].sort(() => Math.random() - 0.5).slice(0, laneCount);
      for (const lane of lanes) {
        sim.bubbles.push({
          id: sim.nextId++,
          lane,
          x: LANE_X[lane] ?? 0,
          z: BOSS_Z + 0.3,
          variant,
          speed: (0.95 + Math.random() * 0.25) * (free ? ws.speed : enraged ? 1.3 : 1),
          small: false,
          pop: 0,
        });
      }
    }
    // Spawn Bola Gel Padat.
    sim.gelTimer -= dt;
    if (sim.gelTimer <= 0) {
      sim.gelTimer = 4.2 * (free ? ws.spawnFactor : 1) * (0.9 + Math.random() * 0.2);
      const gelLane = Math.floor(Math.random() * 3);
      sim.gels.push({ id: sim.nextId++, lane: gelLane, x: LANE_X[gelLane] ?? 0, z: BOSS_Z + 0.3, deflected: false });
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
    for (const f of sim.floaters) f.t += dt / 0.9;
    sim.floaters = sim.floaters.filter((f) => f.t < 1);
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
    attacking: sim.bubbleTimer < 0.5 && sim.status === 'playing',
  });
  const slashArc = sim.slashT >= 0 ? sim.slashT / 0.3 : 0;
  // Goyangan sabit: napas diam (idle sway) + kemiringan mengikuti
  // perpindahan jalur (bersisa selama x belum mencapai target jalur).
  const laneSway = ((LANE_X[sim.lane + 1] ?? 0) - sim.rakaX) * 0.16;
  const idleBob = Math.sin(sim.phase * 1.8) * 0.012;
  const idleTilt = Math.sin(sim.phase * 1.3) * 0.03;

  return (
    <group>
      {/* POV orang pertama: kamera setinggi mata mengikuti gerak Raka. */}
      <FpCamera
        getPos={() => [sim.rakaX * 0.85, 1.5, 3.9]}
        getTarget={() => [sim.rakaX * 0.25, 0.7, BOSS_Z]}
      />
      <SwampArenaStage phase={sim.phase} pollutionLevel={sim.status === 'won' ? 0.12 : enraged ? 0.9 : 0.65} />
      {/* Garis pemisah 3 jalur di permukaan rawa + penanda jalur aktif */}
      {[-0.75, 0.75].map((x) => (
        <mesh key={x} position={[x, 0.02, (BOSS_Z + RAKA_Z) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.07, RAKA_Z - BOSS_Z + 1.6]} />
          <meshBasicMaterial color="#bef264" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      ))}
      {[-2.28, 2.28].map((x) => (
        <mesh key={x} position={[x, 0.02, (BOSS_Z + RAKA_Z) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.09, RAKA_Z - BOSS_Z + 1.6]} />
          <meshBasicMaterial color="#a3e635" transparent opacity={0.55} depthWrite={false} />
        </mesh>
      ))}
      <mesh position={[sim.rakaX, 0.015, RAKA_Z + 0.55]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.3, 0.5]} />
        <meshBasicMaterial color="#a3e635" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      <SlimeMonster
        position={[0, 0.12, BOSS_Z]}
        phase={sim.phase}
        scale={2.6}
        combatState={free ? (sim.status === 'lost' ? 'idle' : enraged ? 'enraged' : visual === 'friendly' ? 'idle' : visual) : visual}
        enrageIntensity={free ? (enraged ? 0.8 : 0) : enrageIntensity(sim.boss)}
        isFriendly={sim.status === 'won'}
      />
      {/* Penanda jarak melintang jalur (garis tipis tiap zona) */}
      {[-1.2, 0.3, 1.8].map((z) => (
        <mesh key={z} position={[0, 0.018, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[4.7, 0.055]} />
          <meshBasicMaterial color="#ecfccb" transparent opacity={0.16} depthWrite={false} />
        </mesh>
      ))}
      {/* Dekorasi rawa di sisi luar jalur: rumpun ilalang + batu */}
      {REEDS.map((r, i) => (
        <group key={i} position={[r.x, 0, r.z]}>
          {[-0.09, 0, 0.09].map((dx, k) => (
            <mesh key={k} position={[dx, r.h / 2, 0]} rotation={[0, 0, dx * 1.6]}>
              <cylinderGeometry args={[0.016, 0.026, r.h, 5]} />
              <meshStandardMaterial color="#4d7c0f" roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[0.3 * Math.sign(r.x), 0.09, 0.15]}>
            <dodecahedronGeometry args={[0.14, 0]} />
            <meshStandardMaterial color="#57534e" roughness={1} />
          </mesh>
        </group>
      ))}
      {/* Telegraf: gelembung terbentuk di mulut boss sebelum ditembak */}
      {sim.status === 'playing' && sim.bubbleTimer < 0.5 && (
        <SlimeBubble
          position={[0, 1.85, BOSS_Z + 1.0]}
          variant="normal"
          growth={Math.max(0.08, 1 - sim.bubbleTimer / 0.5)}
          popProgress={0}
          phase={sim.phase}
        />
      )}
      {sim.bubbles.map((b) => {
        const by = 0.62 + Math.sin(sim.phase * 3 + b.id) * 0.07;
        const baseR = (b.variant === 'mother' ? 0.36 : 0.21) * (b.small ? 0.6 : 1);
        return (
          <group key={b.id}>
            {/* Jalur bahaya + bayangan jarak: strip di jalur gelembung
                dari posisinya sampai pemain — peringatan terbaca sejak
                gelembung berangkat; jalur tanpa strip = jalur aman. */}
            {b.pop === 0 && (
              <mesh position={[b.x, 0.022, (b.z + RAKA_Z) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.95, Math.max(0.1, RAKA_Z - b.z)]} />
                <meshBasicMaterial
                  color={b.variant === 'spiked' ? '#f87171' : '#facc15'}
                  transparent
                  opacity={b.variant === 'spiked' ? 0.22 : 0.13}
                  depthWrite={false}
                />
              </mesh>
            )}
            {/* Jejak partikel lendir di belakang gelembung */}
            {b.pop === 0 &&
              [0.3, 0.55, 0.8].map((off, i) => (
                <mesh key={i} position={[b.x, by - 0.08 - i * 0.03, b.z - off]}>
                  <sphereGeometry args={[baseR * (0.5 - i * 0.12), 8, 8]} />
                  <meshBasicMaterial color="#4ade80" transparent opacity={0.22 - i * 0.05} depthWrite={false} />
                </mesh>
              ))}
            <SlimeBubble position={[b.x, by, b.z]} variant={b.variant} growth={b.small ? 0.6 : 1} popProgress={b.pop} phase={sim.phase} />
            {/* Cipratan gel saat pecah */}
            {b.pop > 0 &&
              [0, 1, 2, 3, 4, 5].map((k) => {
                const ang = (k / 6) * Math.PI * 2 + b.id;
                const rr = b.pop * 0.55;
                return (
                  <mesh key={k} position={[b.x + Math.cos(ang) * rr, by + Math.sin(b.pop * Math.PI) * 0.28, b.z + Math.sin(ang) * rr]}>
                    <sphereGeometry args={[0.05 * (1 - b.pop * 0.5), 6, 6]} />
                    <meshBasicMaterial color="#86efac" transparent opacity={1 - b.pop} depthWrite={false} />
                  </mesh>
                );
              })}
          </group>
        );
      })}
      {sim.floaters.map((f) => (
        <ScoreFloater key={f.id} x={f.x} y={1.0} z={f.z} text={f.text} t={f.t} />
      ))}
      {sim.gels.map((g) => (
        <SlimeGelBall key={g.id} position={[g.x, 0.6, g.z]} isDeflected={g.deflected} phase={sim.phase} />
      ))}
      {sim.waveFxT > 0 && <WindSlashWave position={[sim.rakaX, 0.7, RAKA_Z - 0.25]} slashArc={sim.waveFxT} />}
      {/* Badan Raka tidak dirender: hanya sabit + tangan di tepi bawah
          layar (ruang kamera); tebasan melintasi layar saat slashArc. */}
      <CameraWeapon
        position={[
          0.55 - Math.sin(slashArc * Math.PI) * 0.52,
          -0.47 + Math.sin(slashArc * Math.PI) * 0.16 + idleBob,
          -0.72,
        ]}
        rotation={[
          0.25 - slashArc * 0.35,
          Math.PI + 0.35 - slashArc * 0.55,
          -0.5 + slashArc * 1.6 + laneSway + idleTilt,
        ]}
        scale={1.02}
      >
        <RakaSickle slashArc={slashArc} charged={specialReady(sim.core)} />
      </CameraWeapon>
      {sim.status === 'won' && mode === 'cerita' && (
        <group position={[3.4, 0, 2.4]} scale={0.75}>
          <RambutanTree healthStage={recoveredCount} phase={sim.phase} />
        </group>
      )}
    </group>
  );
};
