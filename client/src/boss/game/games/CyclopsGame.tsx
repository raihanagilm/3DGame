import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { FpCamera } from '../FirstPerson';
import { RakaPlayerRig } from '../../assets/characters/RakaPlayerRig';
import { CyclopsMonster } from '../../assets/monsters';
import { CaveStalactite, CyclopsEyeLaser, LaneBoulder, ThrowableWeapon } from '../../assets/minigames/cyclops';
import type { LaneIndex, ThrowableWeaponType } from '../../assets/minigames/cyclops';
import { CaveCorridorBackground } from '../../assets/backgrounds';
import { RambutanTree } from '../../assets/resources';
import type { GameSceneProps } from '../GameShell';
import type { HudData } from '../Hud';
import { drainEvents } from '../hooks';
import {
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
  waveScale,
  type BossState,
  type BattleCore,
  type ScoreState,
} from '../engine';

const CFG = gameConfig('cyclops');
const RAKA_Z = 2.2;
const BOSS_Z = -13.5; // ujung koridor: boss tampil utuh di tengah bingkai
const WEAPONS: ThrowableWeaponType[] = ['spear', 'axe', 'crystal'];

type ObKind = 'boulder' | 'stalactite' | 'falling' | 'weapon' | 'crystal';
interface Ob {
  id: number;
  kind: ObKind;
  lane: LaneIndex;
  z: number;
  weapon: ThrowableWeaponType;
  born: number;
  resolved: boolean;
}
interface Proj {
  id: number;
  lane: LaneIndex;
  z: number;
  spearOfLight: boolean;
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
  jumpT: number; // -1 tidak lompat
  rollT: number;
  throwT: number;
  hurtT: number;
  hitFlashT: number;
  scroll: number;
  obs: Ob[];
  projs: Proj[];
  spawnTimer: number;
  rowCount: number;
  nextId: number;
  ammo: number;
  autoThrowT: number;
  crystals: number;
  specialT: number; // sisa Lari Kilat
  spearT: number;
  bossLane: LaneIndex;
  bossX: number;
  bossShiftT: number;
  laserState: 'idle' | 'charge' | 'active';
  laserLane: LaneIndex;
  laserT: number;
  laserHitDone: boolean;
  quakeT: number;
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
  waveT: 0,
  lane: 0,
  laneX: 0,
  jumpT: -1,
  rollT: -1,
  throwT: -1,
  hurtT: 0,
  hitFlashT: 0,
  scroll: 0,
  obs: [],
  projs: [],
  spawnTimer: 2,
  rowCount: 0,
  nextId: 1,
  ammo: 0,
  autoThrowT: 0,
  crystals: 0,
  specialT: 0,
  spearT: 0,
  bossLane: 0,
  bossX: 0,
  bossShiftT: 4,
  laserState: 'idle',
  laserLane: 0,
  laserT: 5,
  laserHitDone: false,
  quakeT: 9,
  message: '',
  messageT: 0,
});

const randLane = (): LaneIndex => (Math.floor(Math.random() * 3) - 1) as LaneIndex;

export const CyclopsGame: React.FC<GameSceneProps> = ({ mode, paused, input, recoveredCount, onHud, onEnd }) => {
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
    if (sim.specialT > 0) return; // Lari Kilat: kebal rintangan
    if (hitRaka(sim.core, sim.t)) {
      sim.hurtT = 0.35;
      scoreResetStreak(sim.score);
      sim.message = msg;
      sim.messageT = 2.2;
    }
  }

  function throwWeapon(spearOfLight: boolean) {
    sim.projs.push({ id: sim.nextId++, lane: sim.lane, z: RAKA_Z - 0.4, spearOfLight });
    sim.throwT = 0;
  }

  function step(dt: number) {
    sim.t += dt;
    const free = mode === 'bebas';
    const ws = waveScale(sim.wave);
    const enraged = free ? sim.wave >= 3 : isEnraged(sim.boss);
    const speed = 5.2 * (free ? ws.speed : enraged ? 1.12 : 1) * (sim.specialT > 0 ? 1.15 : 1);
    sim.scroll += speed * dt;
    sim.hitFlashT = Math.max(0, sim.hitFlashT - dt);
    sim.hurtT = Math.max(0, sim.hurtT - dt);
    sim.messageT = Math.max(0, sim.messageT - dt);
    if (sim.messageT === 0) sim.message = '';

    // Kendali jalur, lompat, guling.
    if (drainEvents(input.current, ['ArrowLeft', 'KeyA'])) sim.lane = Math.max(-1, sim.lane - 1) as LaneIndex;
    if (drainEvents(input.current, ['ArrowRight', 'KeyD'])) sim.lane = Math.min(1, sim.lane + 1) as LaneIndex;
    if (drainEvents(input.current, ['ArrowUp', 'KeyW']) && sim.jumpT < 0 && sim.rollT < 0) sim.jumpT = 0;
    if (drainEvents(input.current, ['ArrowDown', 'KeyS']) && sim.rollT < 0 && sim.jumpT < 0) sim.rollT = 0;
    if (drainEvents(input.current, ['KeyJ', 'Tap'])) {
      if (sim.ammo > 0) {
        sim.ammo -= 1;
        throwWeapon(false);
      }
    }
    sim.laneX += (sim.lane * 1.1 - sim.laneX) * Math.min(1, dt * 11);
    if (sim.jumpT >= 0) {
      sim.jumpT += dt / 0.55;
      if (sim.jumpT >= 1) sim.jumpT = -1;
    }
    if (sim.rollT >= 0) {
      sim.rollT += dt / 0.5;
      if (sim.rollT >= 1) sim.rollT = -1;
    }
    if (sim.throwT >= 0) {
      sim.throwT += dt / 0.35;
      if (sim.throwT >= 1) sim.throwT = -1;
    }
    const airborne = sim.jumpT >= 0 && Math.sin(Math.min(1, sim.jumpT) * Math.PI) > 0.35;
    const rolling = sim.rollT >= 0;

    // Boss berpindah jalur berkala.
    sim.bossShiftT -= dt;
    if (sim.bossShiftT <= 0) {
      sim.bossShiftT = 3.5 + Math.random() * 1.5;
      sim.bossLane = randLane();
    }
    sim.bossX += (sim.bossLane * 1.1 - sim.bossX) * Math.min(1, dt * 3.2);

    // Spawn per BARIS pada kisi 3 jalur (rapi & terbaca): jarak antar
    // baris tetap diukur dari jarak tempuh, semua isi baris sejajar di
    // z yang sama, kristal/amunisi membentuk garis lurus di tengah
    // jalur pada ketinggian konsisten. Pola berputar teratur:
    // rintangan tunggal -> pasangan (satu jalur selalu bebas) ->
    // amunisi -> garis kristal -> rintangan tunggal -> pasangan.
    sim.spawnTimer -= speed * dt;
    if (sim.spawnTimer <= 0) {
      sim.spawnTimer += 5.4 * (free ? ws.spawnFactor : 1);
      const rowKind = sim.rowCount % 6;
      sim.rowCount += 1;
      const z0 = -21;
      const push = (kind: ObKind, lane: LaneIndex, dz = 0) => {
        sim.obs.push({
          id: sim.nextId++,
          kind,
          lane,
          z: z0 + dz,
          weapon: WEAPONS[Math.floor(Math.random() * WEAPONS.length)] ?? 'spear',
          born: sim.t,
          resolved: false,
        });
      };
      if (rowKind === 2) {
        push('weapon', randLane());
      } else if (rowKind === 3) {
        const lane = randLane();
        // Garis kristal lurus sejajar jalur: 3 kristal berurutan.
        push('crystal', lane, 0);
        push('crystal', lane, -1.35);
        push('crystal', lane, -2.7);
      } else if (rowKind === 1 || rowKind === 5) {
        // Pasangan: dua jalur terisi, satu jalur selalu bebas dilewati.
        const freeLane = randLane();
        const kinds: ObKind[] = rowKind === 1 ? ['boulder', 'stalactite'] : ['stalactite', 'boulder'];
        let ki = 0;
        ([-1, 0, 1] as LaneIndex[]).forEach((l) => {
          if (l !== freeLane) push(kinds[ki++] ?? 'boulder', l);
        });
      } else {
        push(Math.random() < 0.5 ? 'boulder' : 'stalactite', randLane());
      }
    }

    // Gerak & tabrakan rintangan.
    for (const ob of sim.obs) {
      ob.z += speed * dt;
      if (!ob.resolved && ob.z > RAKA_Z - 0.35 && ob.z < RAKA_Z + 0.45 && ob.lane === sim.lane) {
        ob.resolved = true;
        if (ob.kind === 'weapon') {
          sim.ammo = Math.min(3, sim.ammo + 1);
          sim.message = 'Senjata terambil! Ketuk arena untuk melempar.';
          sim.messageT = 1.4;
        } else if (ob.kind === 'crystal') {
          sim.crystals += 1;
          sim.core.power = Math.min(100, (sim.crystals / 5) * 100);
          if (mode === 'bebas') scoreSuccess(sim.score, 20);
          sim.message = `Kristal Energi ${sim.crystals}/5`;
          sim.messageT = 1.4;
          if (sim.crystals >= 5) {
            sim.crystals = 0;
            sim.core.power = 0;
            sim.specialT = 5; // Lari Kilat & Hujan Tombak Kristal: 5 detik
            sim.message = 'Lari Kilat & Hujan Tombak Kristal!';
            sim.messageT = 2.4;
          }
        } else if (ob.kind === 'boulder') {
          if (!airborne) hurt('Menabrak batu rendah! Lompat (▲) untuk melewatinya. -1 Hati');
        } else {
          if (!rolling) hurt('Terkena stalaktit! Guling tunduk (▼) untuk menghindar. -1 Hati');
        }
      }
      if (!ob.resolved && ob.z > RAKA_Z + 0.6) {
        ob.resolved = true;
        if ((ob.kind === 'boulder' || ob.kind === 'stalactite' || ob.kind === 'falling') && mode === 'bebas') {
          scoreSuccess(sim.score, 10); // berhasil menghindari rintangan
        }
      }
    }
    sim.obs = sim.obs.filter((o) => o.z < 5);

    // Lempar otomatis berkala selama ada amunisi (dokumen: otomatis/tombol).
    sim.autoThrowT -= dt;
    if (sim.ammo > 0 && sim.autoThrowT <= 0) {
      sim.autoThrowT = 0.55;
      sim.ammo -= 1;
      throwWeapon(false);
    }
    // Hujan tombak cahaya selama Lari Kilat.
    if (sim.specialT > 0) {
      sim.specialT = Math.max(0, sim.specialT - dt);
      sim.spearT -= dt;
      if (sim.spearT <= 0) {
        sim.spearT = 0.4;
        sim.projs.push({ id: sim.nextId++, lane: sim.bossLane, z: RAKA_Z - 0.4, spearOfLight: true });
      }
    }

    // Proyektil menuju boss.
    for (const p of sim.projs) {
      p.z -= 14 * dt;
      if (p.z <= BOSS_Z + 0.5) {
        p.z = -999;
        const crit = !p.spearOfLight && p.lane === sim.bossLane;
        if (mode === 'cerita') {
          damageBoss(sim.boss, p.spearOfLight ? 50 : crit ? 100 : 65);
          sim.hitFlashT = 0.15;
          if (crit) {
            sim.message = 'Critical Hit! Lemparan mengenai mata satu: 100 HP';
            sim.messageT = 1.8;
          }
        } else {
          scoreSuccess(sim.score, p.spearOfLight ? 50 : crit ? 100 : 50);
          if (crit) {
            sim.message = 'Critical Hit! Kena mata Cyclops!';
            sim.messageT = 1.6;
          }
        }
      }
    }
    sim.projs = sim.projs.filter((p) => p.z > -100);

    // Laser Mata Satu (fase marah / gelombang tinggi).
    if (enraged) {
      sim.laserT -= dt;
      if (sim.laserState === 'idle' && sim.laserT <= 0) {
        sim.laserState = 'charge';
        sim.laserLane = randLane();
        sim.laserT = 1.2; // pengisian 1,2 detik dengan garis bidik
        sim.laserHitDone = false;
      } else if (sim.laserState === 'charge' && sim.laserT <= 0) {
        sim.laserState = 'active';
        sim.laserT = 3; // mengunci 1 jalur selama 3 detik
      } else if (sim.laserState === 'active') {
        if (!sim.laserHitDone && sim.lane === sim.laserLane) {
          sim.laserHitDone = true;
          hurt('Terkena Sorot Laser Mata Satu! -1 Hati');
        }
        if (sim.laserT <= 0) {
          sim.laserState = 'idle';
          sim.laserT = 5 + Math.random() * 2;
        }
      }
      // Lompatan runtuhan stalaktit ganda.
      sim.quakeT -= dt;
      if (sim.quakeT <= 0) {
        sim.quakeT = 8 + Math.random() * 3;
        const lanes = ([-1, 0, 1] as LaneIndex[]).filter((l) => l !== randLane()).slice(0, 2);
        for (const l of lanes) {
          sim.obs.push({ id: sim.nextId++, kind: 'falling', lane: l, z: -9, weapon: 'spear', born: sim.t, resolved: false });
        }
        sim.message = 'Cyclops menghentak lantai — stalaktit runtuh di dua jalur!';
        sim.messageT = 2;
      }
    }

    // Gelombang mode bebas: naik tiap 25 detik.
    if (free) {
      sim.waveT += dt;
      if (sim.waveT >= 25) {
        sim.waveT = 0;
        const bonus = 150 * sim.wave;
        sim.score.score += bonus;
        sim.wave += 1;
        sim.message = `Gelombang ${sim.wave - 1} selesai! Bonus +${bonus}. Lari makin cepat!`;
        sim.messageT = 2.6;
      }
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
      gameId: 'cyclops',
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
      specialLabel: 'Kristal Energi (otomatis di 5)',
      score: sim.score.score,
      multiplier: Math.min(5, 1 + Math.floor(sim.score.streak / 4)),
      streak: sim.score.streak,
      wave: sim.wave,
      elapsed: Math.floor(sim.t),
      message: sim.message,
      subInfo: free
        ? `Amunisi lempar: ${sim.ammo} • Kristal ${Math.round(sim.core.power / 20)}/5 • Hindari rintangan +10`
        : `Lempar sejajar jalur Cyclops = Critical 100 HP • Lainnya 65 HP • Amunisi: ${sim.ammo}`,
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
    attacking: sim.laserState !== 'idle',
  });
  const scrollOffset = sim.scroll % 6;

  return (
    <group>
      <group position={[0, 0, scrollOffset]}>
        <CaveCorridorBackground phase={sim.phase} segmentCount={7} />
      </group>
      {/* Boss mengawal di depan lintasan */}
      <CyclopsMonster
        position={[sim.bossX, 0, BOSS_Z]}
        phase={sim.phase}
        scale={1.28}
        combatState={free ? (sim.laserState !== 'idle' ? 'attack' : 'idle') : visual}
        enrageIntensity={free ? (sim.wave >= 3 ? 0.8 : 0) : enrageIntensity(sim.boss)}
        isFriendly={sim.status === 'won'}
      />
      <CyclopsEyeLaser
        laneIndex={sim.laserLane}
        origin={[sim.bossX, 1.55, BOSS_Z]}
        length={15.2}
        laserCharge={sim.laserState === 'charge' ? 1 - Math.max(0, sim.laserT) / 1.2 : 0}
        laserActive={sim.laserState === 'active'}
        phase={sim.phase}
      />
      {sim.obs.map((ob) => {
        if (ob.kind === 'boulder') return <LaneBoulder key={ob.id} laneIndex={ob.lane} position={[ob.lane * 1.1, 0, ob.z]} />;
        if (ob.kind === 'weapon')
          return <ThrowableWeapon key={ob.id} weaponType={ob.weapon} position={[ob.lane * 1.1, 0.5, ob.z]} isPickup spinPhase={sim.phase} phase={sim.phase} />;
        if (ob.kind === 'crystal')
          return <ThrowableWeapon key={ob.id} weaponType="crystal" position={[ob.lane * 1.1, 0.5, ob.z]} isPickup spinPhase={sim.phase} phase={sim.phase} />;
        const drop = ob.kind === 'falling' ? Math.min(1, Math.max(0, (sim.t - ob.born) / 0.9)) : 0;
        return <CaveStalactite key={ob.id} laneIndex={ob.lane} position={[ob.lane * 1.1, 0, ob.z]} dropProgress={drop} cracked={ob.kind === 'falling'} />;
      })}
      {sim.projs.map((p) => (
        <ThrowableWeapon
          key={p.id}
          weaponType={p.spearOfLight ? 'crystal' : 'spear'}
          position={[p.lane * 1.1, 0.95, p.z]}
          spinPhase={sim.phase * 2}
          phase={sim.phase}
        />
      ))}
      {/* PENGECUALIAN Cyclops (arahan Raihan): POV ORANG KETIGA — Raka
          kelihatan sebadan berlari dari belakang-atas; kamera mengikuti
          jalurnya dari belakang, naik saat lompat, turun saat guling. */}
      <FpCamera
        follow={14}
        getPos={() => [
          sim.laneX * 0.75,
          2.7 + (sim.jumpT >= 0 ? Math.sin(Math.min(1, sim.jumpT) * Math.PI) * 0.3 : 0) - (sim.rollT >= 0 ? 0.35 : 0),
          RAKA_Z + 3.6,
        ]}
        getTarget={() => [sim.laneX * 0.85, 0.95, -6]}
      />
      <group position={[sim.laneX, 0, RAKA_Z]}>
        <RakaPlayerRig
          actionState={
            sim.status === 'lost' || sim.hurtT > 0
              ? 'hurt'
              : sim.rollT >= 0
                ? 'roll'
                : sim.jumpT >= 0
                  ? 'jump'
                  : sim.throwT >= 0
                    ? 'throw'
                    : 'run'
          }
          actionProgress={sim.jumpT >= 0 ? sim.jumpT : sim.rollT >= 0 ? sim.rollT : sim.throwT >= 0 ? sim.throwT : 0}
          phase={sim.phase}
          rotationY={Math.PI}
        />
      </group>
      {sim.status === 'won' && mode === 'cerita' && (
        <group position={[2.6, 0, 0.6]} scale={0.7}>
          <RambutanTree healthStage={recoveredCount} phase={sim.phase} />
        </group>
      )}
    </group>
  );
};
