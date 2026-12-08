import React from 'react';
import { RakaPlayerRig } from '../../assets/characters';
import type { RakaActionState } from '../../assets/characters';
import { BatMonster, CyclopsMonster, FireMonster, GolemMonster, SlimeMonster } from '../../assets/monsters';
import type { CombatState } from '../../assets/monsters';
import { RakaSickle, SlimeBubble, SlimeGelBall, SwampArenaStage, WindSlashWave } from '../../assets/minigames/slime';
import type { SlimeBubbleVariant } from '../../assets/minigames/slime';
import { GrandpaHammer, MagmaBombDecoy, QuakeShockwaveRing, RockBurrowHole, SpikedObsidianHelmet } from '../../assets/minigames/golem';
import type { BurrowOccupant } from '../../assets/minigames/golem';
import { CaveLaneSegment, CaveStalactite, CyclopsEyeLaser, LaneBoulder, ThrowableWeapon } from '../../assets/minigames/cyclops';
import type { LaneIndex, ThrowableWeaponType } from '../../assets/minigames/cyclops';
import { ArrowProjectile, CaveArcheryStage, GardenBow, ShieldWeakNode, UltrasonicShieldDome } from '../../assets/minigames/bat';
import { BambooTreeCluster, EmberOrbitRing, FireballMeteor, TidalWaveWall, WaterCasterCan, WaterJetStream } from '../../assets/minigames/fire';
import type { BambooBurnStage } from '../../assets/minigames/fire';
import { CoreStoneItem, EternalEmberItem, EyeCrystalItem, GuanoItem, RambutanTree, SlimeGelItem } from '../../assets/resources';
import { BatCaveBackground, CaveCorridorBackground, CliffBackground, CraterBackground, SwampBackground } from '../../assets/backgrounds';

export type PropValue = number | string | boolean;
export type PropSpec =
  | { kind: 'range'; key: string; label: string; min?: number; max?: number; step?: number; def: number }
  | { kind: 'segmented'; key: string; label: string; options: readonly string[]; def: string }
  | { kind: 'toggle'; key: string; label: string; def: boolean };

export interface AssetEntry {
  id: string;
  name: string;
  group: string;
  note: string;
  props: PropSpec[];
  render: (v: Record<string, PropValue>, phase: number) => React.ReactNode;
}

const r = (key: string, label: string, def = 0, max = 1): PropSpec => ({ kind: 'range', key, label, def, max });
const seg = (key: string, label: string, options: readonly string[], def: string): PropSpec => ({ kind: 'segmented', key, label, options, def });
const tog = (key: string, label: string, def = false): PropSpec => ({ kind: 'toggle', key, label, def });
const n = (v: Record<string, PropValue>, k: string) => v[k] as number;
const s = (v: Record<string, PropValue>, k: string) => v[k] as string;
const b = (v: Record<string, PropValue>, k: string) => v[k] as boolean;

const COMBAT = ['idle', 'attack', 'hit', 'stunned', 'enraged', 'friendly'] as const;
const bossProps = (golem = false): PropSpec[] => [
  seg('combatState', 'combatState', COMBAT, 'idle'),
  r('enrageIntensity', 'enrageIntensity'),
  ...(golem ? [r('emergeProgress', 'emergeProgress', 1)] : []),
  tog('isFriendly', 'isFriendly'),
  { kind: 'range', key: 'scale', label: 'scale', min: 0.5, max: 1.8, step: 0.05, def: 1 },
];
const bossRender =
  (Comp: React.FC<any>, golem = false) =>
  (v: Record<string, PropValue>, phase: number) => (
    <Comp
      phase={phase}
      combatState={s(v, 'combatState') as CombatState}
      enrageIntensity={n(v, 'enrageIntensity')}
      isFriendly={b(v, 'isFriendly')}
      scale={n(v, 'scale')}
      {...(golem ? { emergeProgress: n(v, 'emergeProgress') } : {})}
    />
  );

export const ASSET_CATALOG: AssetEntry[] = [
  {
    id: 'raka-rig', name: 'RakaPlayerRig', group: 'Karakter', note: 'Karakter asli user (RakaCharacter) dengan pose prosedural per actionState.',
    props: [
      seg('actionState', 'actionState', ['idle', 'slash', 'hammerSwing', 'run', 'jump', 'roll', 'throw', 'bowAim', 'waterCast', 'hurt'], 'idle'),
      r('actionProgress', 'actionProgress'),
      { kind: 'range', key: 'scale', label: 'scale', min: 0.6, max: 1.6, step: 0.05, def: 1 },
    ],
    render: (v, phase) => <RakaPlayerRig phase={phase} actionState={s(v, 'actionState') as RakaActionState} actionProgress={n(v, 'actionProgress')} scale={n(v, 'scale')} />,
  },
  { id: 'boss-slime', name: 'SlimeMonster (Boss)', group: 'Boss Monster', note: 'Perluasan SlimeMonster asli user + prop tempur seragam.', props: bossProps(), render: bossRender(SlimeMonster) },
  { id: 'boss-golem', name: 'GolemMonster (Boss)', group: 'Boss Monster', note: 'Perluasan GolemMonster asli user; emergeProgress menyembulkan dari lubang.', props: bossProps(true), render: bossRender(GolemMonster, true) },
  { id: 'boss-cyclops', name: 'CyclopsMonster (Boss)', group: 'Boss Monster', note: 'Perluasan CyclopsMonster asli user + prop tempur seragam.', props: bossProps(), render: bossRender(CyclopsMonster) },
  { id: 'boss-bat', name: 'BatMonster (Boss)', group: 'Boss Monster', note: 'Perluasan BatMonster asli user + prop tempur seragam.', props: bossProps(), render: bossRender(BatMonster) },
  { id: 'boss-fire', name: 'FireMonster (Boss)', group: 'Boss Monster', note: 'Perluasan FireMonster asli user + prop tempur seragam.', props: bossProps(), render: bossRender(FireMonster) },

  {
    id: 'sickle', name: 'RakaSickle', group: 'Slime — Rawa Lendir', note: 'Sabit Raka dengan busur tebasan slashArc.',
    props: [r('slashArc', 'slashArc'), tog('charged', 'charged (jurus siap)')],
    render: (v) => <RakaSickle position={[0, 0.7, 0]} slashArc={n(v, 'slashArc')} charged={b(v, 'charged')} />,
  },
  {
    id: 'bubble', name: 'SlimeBubble', group: 'Slime — Rawa Lendir', note: 'Gelembung biasa / induk membelah / hitam berduri.',
    props: [seg('variant', 'variant', ['normal', 'mother', 'spiked'], 'normal'), r('growth', 'growth', 1), r('popProgress', 'popProgress')],
    render: (v, phase) => <SlimeBubble position={[0, 0.8, 0]} phase={phase} variant={s(v, 'variant') as SlimeBubbleVariant} growth={n(v, 'growth')} popProgress={n(v, 'popProgress')} />,
  },
  {
    id: 'gelball', name: 'SlimeGelBall', group: 'Slime — Rawa Lendir', note: 'Bola Gel Padat; isDeflected memantulkan balik ke boss.',
    props: [tog('isDeflected', 'isDeflected')],
    render: (v, phase) => <SlimeGelBall position={[0, 0.7, 0]} phase={phase} isDeflected={b(v, 'isDeflected')} />,
  },
  {
    id: 'windslash', name: 'WindSlashWave', group: 'Slime — Rawa Lendir', note: 'Gelombang Tebasan Pusaran Angin Kebun (jurus spesial).',
    props: [r('slashArc', 'slashArc (kemajuan gelombang)', 0.4)],
    render: (v) => <WindSlashWave position={[0, 0.6, 0]} slashArc={n(v, 'slashArc')} />,
  },
  {
    id: 'swamp-stage', name: 'SwampArenaStage', group: 'Slime — Rawa Lendir', note: 'Panggung kolam rawa di atas SwampBackground (Tahap 2); pollutionLevel mengatur lendir tercemar.',
    props: [r('pollutionLevel', 'pollutionLevel', 0.7), r('fogIntensity', 'fogIntensity', 0.55), r('lightLevel', 'lightLevel', 0.6)],
    render: (v, phase) => <SwampArenaStage phase={phase} pollutionLevel={n(v, 'pollutionLevel')} fogIntensity={n(v, 'fogIntensity')} lightLevel={n(v, 'lightLevel')} />,
  },

  {
    id: 'hammer', name: 'GrandpaHammer', group: 'Golem — Tebing Karang', note: 'Palu Kakek: chargeLevel untuk Charged Bonk, swingProgress ayunan.',
    props: [r('chargeLevel', 'chargeLevel'), r('swingProgress', 'swingProgress')],
    render: (v) => <GrandpaHammer position={[0, 0.75, 0]} chargeLevel={n(v, 'chargeLevel')} swingProgress={n(v, 'swingProgress')} />,
  },
  {
    id: 'burrow', name: 'RockBurrowHole', group: 'Golem — Tebing Karang', note: 'Lubang tebing dengan penghuni & mata mengintip (fake-out).',
    props: [seg('occupant', 'occupant', ['none', 'golem', 'helmetGolem', 'miniGolem', 'bomb'], 'none'), r('emergeProgress', 'emergeProgress'), r('peekProgress', 'peekProgress')],
    render: (v, phase) => <RockBurrowHole phase={phase} occupant={s(v, 'occupant') as BurrowOccupant} emergeProgress={n(v, 'emergeProgress')} peekProgress={n(v, 'peekProgress')} />,
  },
  {
    id: 'helmet', name: 'SpikedObsidianHelmet', group: 'Golem — Tebing Karang', note: 'Helm obsidian berduri fase marah; helmetCracked menampilkan retakan.',
    props: [tog('helmetCracked', 'helmetCracked'), r('liftProgress', 'liftProgress (helm terangkat)')],
    render: (v, phase) => <SpikedObsidianHelmet position={[0, 0.8, 0]} phase={phase} helmetCracked={b(v, 'helmetCracked')} liftProgress={n(v, 'liftProgress')} />,
  },
  {
    id: 'magmabomb', name: 'MagmaBombDecoy', group: 'Golem — Tebing Karang', note: 'Bom Batu Magma Merah: umpan berbahaya, jangan dipukul.',
    props: [r('emergeProgress', 'emergeProgress', 1), r('dangerPulse', 'dangerPulse', 0.5)],
    render: (v, phase) => <MagmaBombDecoy position={[0, 0.35, 0]} phase={phase} emergeProgress={n(v, 'emergeProgress')} dangerPulse={n(v, 'dangerPulse')} />,
  },
  {
    id: 'quake', name: 'QuakeShockwaveRing', group: 'Golem — Tebing Karang', note: 'Gelombang Hantaman Gempa Penguras Lubang.',
    props: [r('shockProgress', 'shockProgress', 0.45)],
    render: (v, phase) => <QuakeShockwaveRing shockProgress={n(v, 'shockProgress')} stunStarsPhase={phase} />,
  },

  {
    id: 'lane', name: 'CaveLaneSegment', group: 'Cyclops — Gua Mata Satu', note: 'Segmen lorong 3-jalur tileable.',
    props: [{ kind: 'range', key: 'segmentIndex', label: 'segmentIndex', min: 0, max: 6, step: 1, def: 0 }],
    render: (v) => <CaveLaneSegment segmentIndex={n(v, 'segmentIndex')} position={[0, 0.05, 2.4]} />,
  },
  {
    id: 'stalactite', name: 'CaveStalactite', group: 'Cyclops — Gua Mata Satu', note: 'Stalaktit gantung; dropProgress menjatuhkannya.',
    props: [seg('laneIndex', 'laneIndex', ['-1', '0', '1'], '0'), r('dropProgress', 'dropProgress'), tog('cracked', 'cracked')],
    render: (v) => <CaveStalactite laneIndex={parseInt(s(v, 'laneIndex'), 10) as LaneIndex} dropProgress={n(v, 'dropProgress')} cracked={b(v, 'cracked')} />,
  },
  {
    id: 'boulder', name: 'LaneBoulder', group: 'Cyclops — Gua Mata Satu', note: 'Batu rendah rintangan lompat di jalur.',
    props: [seg('laneIndex', 'laneIndex', ['-1', '0', '1'], '1')],
    render: (v) => <LaneBoulder laneIndex={parseInt(s(v, 'laneIndex'), 10) as LaneIndex} />,
  },
  {
    id: 'throwable', name: 'ThrowableWeapon', group: 'Cyclops — Gua Mata Satu', note: 'Tombak Bambu / Kapak Batu / Kristal Lempar di jalur.',
    props: [seg('weaponType', 'weaponType', ['spear', 'axe', 'crystal'], 'spear'), r('spinPhase', 'spinPhase'), tog('isPickup', 'isPickup (di jalur)', true)],
    render: (v, phase) => <ThrowableWeapon position={[0, 0.6, 0]} phase={phase} weaponType={s(v, 'weaponType') as ThrowableWeaponType} spinPhase={n(v, 'spinPhase')} isPickup={b(v, 'isPickup')} />,
  },
  {
    id: 'laser', name: 'CyclopsEyeLaser', group: 'Cyclops — Gua Mata Satu', note: 'Laser Mata Satu: laserCharge telegraph, laserActive mengunci jalur.',
    props: [seg('laneIndex', 'laneIndex', ['-1', '0', '1'], '0'), r('laserCharge', 'laserCharge'), tog('laserActive', 'laserActive')],
    render: (v, phase) => <CyclopsEyeLaser phase={phase} laneIndex={parseInt(s(v, 'laneIndex'), 10) as LaneIndex} origin={[0, 1.5, 2.6]} length={6} laserCharge={n(v, 'laserCharge')} laserActive={b(v, 'laserActive')} />,
  },

  {
    id: 'bow', name: 'GardenBow', group: 'Bat — Gua Seribu Sayap', note: 'Busur Kebun; drawTension menarik tali & menekuk lengan.',
    props: [r('drawTension', 'drawTension')],
    render: (v) => <GardenBow position={[0, 0.8, 0]} drawTension={n(v, 'drawTension')} />,
  },
  {
    id: 'arrow', name: 'ArrowProjectile', group: 'Bat — Gua Seribu Sayap', note: 'Anak panah tunggal / tiga kembar / tarikan penuh.',
    props: [tog('triple', 'triple (tiga kembar)'), tog('charged', 'charged')],
    render: (v, phase) => <ArrowProjectile position={[0, 0.8, 0]} rotationY={Math.PI / 2} phase={phase} triple={b(v, 'triple')} charged={b(v, 'charged')} />,
  },
  {
    id: 'dome', name: 'UltrasonicShieldDome', group: 'Bat — Gua Seribu Sayap', note: 'Kubah perisai: shieldIntegrity & shatterProgress.',
    props: [r('shieldIntegrity', 'shieldIntegrity', 1), r('shatterProgress', 'shatterProgress')],
    render: (v, phase) => (
      <group>
        <BatMonster phase={phase} scale={0.8} />
        <UltrasonicShieldDome position={[0, 1.0, 0]} phase={phase} shieldIntegrity={n(v, 'shieldIntegrity')} shatterProgress={n(v, 'shatterProgress')} />
      </group>
    ),
  },
  {
    id: 'weaknode', name: 'ShieldWeakNode', group: 'Bat — Gua Seribu Sayap', note: 'Titik lemah kubah; isFakeDecoy = umpan ungu gelap.',
    props: [r('orbitAngle', 'orbitAngle', 0.6, Math.PI * 2), tog('isFakeDecoy', 'isFakeDecoy'), tog('nodeBroken', 'nodeBroken')],
    render: (v, phase) => <ShieldWeakNode position={[0, 1.0, 0]} phase={phase} orbitAngle={n(v, 'orbitAngle')} orbitRadius={0} isFakeDecoy={b(v, 'isFakeDecoy')} nodeBroken={b(v, 'nodeBroken')} />,
  },
  {
    id: 'archery-stage', name: 'CaveArcheryStage', group: 'Bat — Gua Seribu Sayap', note: 'Panggung arena panahan gua di atas BatCaveBackground (Tahap 2).',
    props: [r('lightLevel', 'lightLevel', 0.45), r('fogIntensity', 'fogIntensity', 0.4)],
    render: (v, phase) => <CaveArcheryStage phase={phase} lightLevel={n(v, 'lightLevel')} fogIntensity={n(v, 'fogIntensity')} />,
  },

  {
    id: 'watercan', name: 'WaterCasterCan', group: 'Fire — Kawah Tanah Merah', note: 'Gembor Pusaka Bertekanan; waterPressure = tekanan jurus air.',
    props: [r('waterPressure', 'waterPressure', 0.5)],
    render: (v, phase) => <WaterCasterCan position={[0, 0.6, 0]} phase={phase} waterPressure={n(v, 'waterPressure')} />,
  },
  {
    id: 'waterjet', name: 'WaterJetStream', group: 'Fire — Kawah Tanah Merah', note: 'Peluru Jet Air fokus atau Sapuan Tirai Air (curtain).',
    props: [r('waterPressure', 'waterPressure', 0.6), tog('curtain', 'curtain (tirai air)')],
    render: (v, phase) => <WaterJetStream position={[0, 0.8, 1.2]} phase={phase} waterPressure={n(v, 'waterPressure')} curtain={b(v, 'curtain')} />,
  },
  {
    id: 'tidal', name: 'TidalWaveWall', group: 'Fire — Kawah Tanah Merah', note: 'Jurus Ombak Pasang Kebun + semburan uap (steamBurst).',
    props: [r('waveProgress', 'waveProgress', 0.4), r('steamBurst', 'steamBurst')],
    render: (v, phase) => <TidalWaveWall position={[0, 0, 1.4]} phase={phase} waveProgress={n(v, 'waveProgress')} steamBurst={n(v, 'steamBurst')} />,
  },
  {
    id: 'fireball', name: 'FireballMeteor', group: 'Fire — Kawah Tanah Merah', note: 'Bola api boss; overheatMode = inti kuning-putih.',
    props: [tog('overheatMode', 'overheatMode'), { kind: 'range', key: 'scale', label: 'scale', min: 0.6, max: 2.2, step: 0.1, def: 1.4 }],
    render: (v, phase) => <FireballMeteor position={[0, 0.9, 0]} phase={phase} overheatMode={b(v, 'overheatMode')} scale={n(v, 'scale')} />,
  },
  {
    id: 'bamboo', name: 'BambooTreeCluster', group: 'Fire — Kawah Tanah Merah', note: 'Satu dari 5 pohon bambu yang dijaga: healthy / burning / charred.',
    props: [seg('burnStage', 'burnStage', ['healthy', 'burning', 'charred'], 'healthy')],
    render: (v, phase) => <BambooTreeCluster phase={phase} burnStage={s(v, 'burnStage') as BambooBurnStage} />,
  },
  {
    id: 'emberring', name: 'EmberOrbitRing', group: 'Fire — Kawah Tanah Merah', note: 'Cincin Bara Pelindung: emberCount 0..3 bara menyala.',
    props: [{ kind: 'range', key: 'emberCount', label: 'emberCount', min: 0, max: 3, step: 1, def: 3 }, tog('orbitPlay', 'orbit berputar (pakai fase)', true)],
    render: (v, phase) => <EmberOrbitRing position={[0, 0.1, 0]} phase={phase} emberCount={n(v, 'emberCount')} orbitAngle={b(v, 'orbitPlay') ? phase * 0.9 : 0.6} />,
  },

  {
    id: 'bg-swamp', name: 'SwampBackground — Rawa Lendir', group: 'Background Arena — Tahap 2', note: 'Latar rawa lengkap: kolam kehijauan, bakau, kabut hijau; pratinjau menampilkan SwampArenaStage + SlimeMonster + Raka.',
    props: [r('fogIntensity', 'fogIntensity', 0.55), r('lightLevel', 'lightLevel', 0.6), r('pollutionLevel', 'pollutionLevel', 0.7)],
    render: (v, phase) => (
      <group>
        <SwampBackground phase={phase} fogIntensity={n(v, 'fogIntensity')} lightLevel={n(v, 'lightLevel')} pollutionLevel={n(v, 'pollutionLevel')} />
        <SwampArenaStage phase={phase} pollutionLevel={n(v, 'pollutionLevel')} hideBackground />
        <SlimeMonster position={[0, 0.05, -1]} phase={phase} scale={1.15} />
        <RakaPlayerRig position={[0, 0.05, 2.85]} rotationY={Math.PI} phase={phase} actionState="slash" actionProgress={0.45} scale={0.95} />
      </group>
    ),
  },
  {
    id: 'bg-cliff', name: 'CliffBackground — Tebing Batu Karang', group: 'Background Arena — Tahap 2', note: 'Latar tebing sore: dinding berlapis, jurang berkabut, debu; pratinjau menampilkan lubang-lubang Golem + GolemMonster menyembul.',
    props: [r('dustLevel', 'dustLevel', 0.5), r('lightLevel', 'lightLevel', 0.75), r('fogIntensity', 'fogIntensity (jurang)', 0.15), r('emergeProgress', 'emergeProgress Golem', 1)],
    render: (v, phase) => (
      <group>
        <CliffBackground phase={phase} dustLevel={n(v, 'dustLevel')} lightLevel={n(v, 'lightLevel')} fogIntensity={n(v, 'fogIntensity')} />
        <RockBurrowHole position={[-1.5, 0.02, 0.9]} phase={phase} occupant="none" emergeProgress={0} />
        <RockBurrowHole position={[1.5, 0.02, 0.9]} phase={phase} occupant="bomb" emergeProgress={0.8} />
        <RockBurrowHole position={[0, 0.02, -1.3]} phase={phase} occupant="none" emergeProgress={0} />
        <group position={[0, 0.02, -1.3]}>
          <GolemMonster phase={phase} emergeProgress={n(v, 'emergeProgress')} scale={0.9} />
        </group>
        <RakaPlayerRig position={[0, 0.05, 2.9]} rotationY={Math.PI} phase={phase} actionState="hammerSwing" actionProgress={0.4} scale={0.95} />
      </group>
    ),
  },
  {
    id: 'bg-cave-runner', name: 'CaveCorridorBackground — Gua Mata Satu', group: 'Background Arena — Tahap 2', note: 'Lorong gua tileable memanjang ke -Z, stalaktit, berkas cahaya celah, ujung bercahaya; Cyclops mengawal di depan lintasan.',
    props: [r('lightLevel', 'lightLevel', 0.45), r('fogIntensity', 'fogIntensity', 0.55), { kind: 'range', key: 'segmentCount', label: 'segmentCount', min: 2, max: 7, step: 1, def: 5 }],
    render: (v, phase) => (
      <group>
        <CaveCorridorBackground phase={phase} lightLevel={n(v, 'lightLevel')} fogIntensity={n(v, 'fogIntensity')} segmentCount={n(v, 'segmentCount')} />
        <CyclopsMonster position={[0, 0.05, -10.5]} phase={phase} scale={1.5} />
        <ThrowableWeapon position={[1.1, 0.55, -3.4]} phase={phase} weaponType="spear" spinPhase={0.4} isPickup />
        <RakaPlayerRig position={[0, 0.05, 2.2]} rotationY={Math.PI} phase={phase} actionState="run" scale={0.95} />
      </group>
    ),
  },
  {
    id: 'bg-bat-cave', name: 'BatCaveBackground — Gua Seribu Sayap', group: 'Background Arena — Tahap 2', note: 'Gua panahan: dinding berlubang sarang, siluet kelelawar, cahaya dingin; pratinjau menampilkan CaveArcheryStage + BatMonster berkubah perisai.',
    props: [r('lightLevel', 'lightLevel', 0.45), r('fogIntensity', 'fogIntensity', 0.4), r('shieldIntegrity', 'shieldIntegrity', 1)],
    render: (v, phase) => (
      <group>
        <BatCaveBackground phase={phase} lightLevel={n(v, 'lightLevel')} fogIntensity={n(v, 'fogIntensity')} />
        <CaveArcheryStage phase={phase} hideBackground />
        <BatMonster position={[0, 1.15, -0.6]} phase={phase} scale={0.85} />
        <UltrasonicShieldDome position={[0, 1.15, -0.6]} phase={phase} shieldIntegrity={n(v, 'shieldIntegrity')} shatterProgress={0} />
        <RakaPlayerRig position={[0, 0.05, 2.5]} rotationY={Math.PI} phase={phase} actionState="bowAim" scale={0.95} />
      </group>
    ),
  },
  {
    id: 'bg-crater', name: 'CraterBackground — Kawah Tanah Merah', group: 'Background Arena — Tahap 2', note: 'Bibir kawah, kolam lava berpijar, abu beterbangan, dan 5 rumpun bambu di belakang Raka; pratinjau menampilkan FireMonster.',
    props: [r('lavaGlow', 'lavaGlow', 0.7), r('ashLevel', 'ashLevel', 0.5), r('lightLevel', 'lightLevel', 0.55), r('fogIntensity', 'fogIntensity (asap)', 0.4)],
    render: (v, phase) => (
      <group>
        <CraterBackground phase={phase} lavaGlow={n(v, 'lavaGlow')} ashLevel={n(v, 'ashLevel')} lightLevel={n(v, 'lightLevel')} fogIntensity={n(v, 'fogIntensity')} />
        <FireMonster position={[0, 0.1, -2.6]} phase={phase} scale={1.2} enrageIntensity={n(v, 'lavaGlow') * 0.5} />
        <RakaPlayerRig position={[0, 0.05, 2.4]} rotationY={Math.PI} phase={phase} actionState="waterCast" scale={0.95} />
      </group>
    ),
  },

  { id: 'item-gel', name: 'SlimeGelItem — Gel Slime', group: 'Sumber Daya Wilayah', note: 'Panen berkala Rawa Lendir sesudah pulih.', props: [], render: (_v, phase) => <SlimeGelItem position={[0, 0.35, 0]} phase={phase} scale={1.6} /> },
  { id: 'item-core', name: 'CoreStoneItem — Batu Inti', group: 'Sumber Daya Wilayah', note: 'Panen berkala Tebing Batu Karang.', props: [], render: (_v, phase) => <CoreStoneItem position={[0, 0.35, 0]} phase={phase} scale={1.6} /> },
  { id: 'item-eye', name: 'EyeCrystalItem — Kristal Mata', group: 'Sumber Daya Wilayah', note: 'Panen berkala Gua Mata Satu.', props: [], render: (_v, phase) => <EyeCrystalItem position={[0, 0.35, 0]} phase={phase} scale={1.6} /> },
  { id: 'item-guano', name: 'GuanoItem — Guano', group: 'Sumber Daya Wilayah', note: 'Panen berkala Gua Seribu Sayap.', props: [], render: () => <GuanoItem position={[0, 0.35, 0]} scale={1.6} /> },
  { id: 'item-ember', name: 'EternalEmberItem — Bara Abadi', group: 'Sumber Daya Wilayah', note: 'Panen berkala Kawah Tanah Merah.', props: [], render: (_v, phase) => <EternalEmberItem position={[0, 0.35, 0]} phase={phase} scale={1.6} /> },
  {
    id: 'rambutan', name: 'RambutanTree', group: 'Sumber Daya Wilayah', note: 'Pohon jantung kebun: healthStage 0 kering sampai 5 berbuah.',
    props: [{ kind: 'range', key: 'healthStage', label: 'healthStage', min: 0, max: 5, step: 1, def: 3 }],
    render: (v, phase) => <group scale={0.62}><RambutanTree phase={phase} healthStage={n(v, 'healthStage')} /></group>,
  },
];

export function defaultValues(entry: AssetEntry): Record<string, PropValue> {
  const out: Record<string, PropValue> = {};
  for (const p of entry.props) out[p.key] = p.def;
  return out;
}
