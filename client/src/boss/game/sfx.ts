import { getCurrentSessionT } from './telemetry';

// SFX mini game Kebun Raka: sintesis WebAudio murni, tanpa berkas audio luar.
// Satu modul bersama untuk kelima permainan. Volume dijaga wajar lewat master
// gain + kompresor ringan; pilihan bisu tersimpan di localStorage.

export type SfxName =
  | 'menu'
  | 'slash'
  | 'pop'
  | 'gel'
  | 'spiked'
  | 'roar'
  | 'bonk'
  | 'chargedBonk'
  | 'powerup'
  | 'goldenClink'
  | 'bomb'
  | 'helmetClang'
  | 'helmetCrack'
  | 'step'
  | 'jump'
  | 'roll'
  | 'throw'
  | 'crit'
  | 'laser'
  | 'draw'
  | 'arrow'
  | 'glass'
  | 'shieldBreak'
  | 'miss'
  | 'douse'
  | 'ignite'
  | 'charred'
  | 'meteor'
  | 'splash'
  | 'steam'
  | 'pickup'
  | 'reward'
  | 'hit'
  | 'hurt'
  | 'combo'
  | 'special'
  | 'wave'
  | 'win'
  | 'lose';

const MUTE_KEY = 'kebun-raka-minigame-muted';

let audioCtx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
try {
  muted = typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1';
} catch {
  muted = false;
}

let sprayNodes: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

export const isSfxMuted = () => muted;

export function setSfxMuted(value: boolean) {
  muted = value;
  publishAudioState();
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    // Penyimpanan tidak tersedia: pilihan tetap berlaku selama sesi ini.
  }
  if (muted) stopSpraySfx();
}

// Kait verifikasi: keadaan AudioContext bisa dibaca probe/audit.
function publishAudioState() {
  if (typeof window === 'undefined') return;
  const state = audioCtx ? audioCtx.state : 'none';
  (window as unknown as { __kebunRakaAudioState?: string }).__kebunRakaAudioState = state;
  (window as unknown as { __kebunRakaAudioStateAt?: number }).__kebunRakaAudioStateAt = Date.now();
  (window as unknown as { __kebunRakaAudioMuted?: boolean }).__kebunRakaAudioMuted = muted;
}

export const sfxAudioState = (): string => (audioCtx ? audioCtx.state : 'none');

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
      const comp = audioCtx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 6;
      master = audioCtx.createGain();
      master.gain.value = 0.32;
      master.connect(comp);
      comp.connect(audioCtx.destination);
      audioCtx.addEventListener('statechange', publishAudioState);
    }
    if (audioCtx.state !== 'running') {
      void audioCtx.resume().then(publishAudioState).catch(publishAudioState);
    }
    publishAudioState();
    return audioCtx;
  } catch {
    return null;
  }
}

/** Panggil dari gestur pengguna pertama agar AudioContext boleh berbunyi. */
export function unlockSfx() {
  ensureCtx();
}

if (typeof window !== 'undefined') {
  const unlock = () => unlockSfx();
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('touchend', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true });
  publishAudioState();
}

interface ToneOpts {
  f: number;
  f2?: number;
  delay?: number;
  d?: number;
  type?: OscillatorType;
  v?: number;
}

function tone({ f, f2, delay = 0, d = 0.16, type = 'sine', v = 0.16 }: ToneOpts) {
  if (muted) return;
  const ctx = ensureCtx();
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t0);
  if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + d);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(v, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + d + 0.03);
}

interface NoiseOpts {
  delay?: number;
  d?: number;
  filter?: number;
  filter2?: number;
  type?: BiquadFilterType;
  v?: number;
  q?: number;
}

function noise({ delay = 0, d = 0.2, filter = 1200, filter2, type = 'lowpass', v = 0.14, q = 0.8 }: NoiseOpts) {
  if (muted) return;
  const ctx = ensureCtx();
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * d));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const biquad = ctx.createBiquadFilter();
  biquad.type = type;
  biquad.Q.value = q;
  biquad.frequency.setValueAtTime(filter, t0);
  if (filter2) biquad.frequency.exponentialRampToValueAtTime(Math.max(40, filter2), t0 + d);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(v, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  source.connect(biquad);
  biquad.connect(gain);
  gain.connect(master);
  source.start(t0);
}

function notes(freqs: number[], step = 0.09, type: OscillatorType = 'triangle', v = 0.16) {
  freqs.forEach((f, i) => tone({ f, delay: i * step, d: 0.22, type, v }));
}

let sfxWindowStart = 0;
let sfxWindowCount = 0;

// SFX terakhir untuk overlay telemetri debug: stempel utama durasi sesi
// (jam permainan), jam dinding hanya pelengkap.
let lastSfx: { name: SfxName; at: number; muted: boolean; sessionT: number | null } | null = null;
export const getLastSfx = () => lastSfx;

/** Awal sesi mini game baru: SFX sesi sebelumnya tidak boleh terbawa. */
export function resetLastSfx() {
  lastSfx = null;
  if (typeof window !== 'undefined') {
    (window as unknown as { __kebunRakaLastSfx?: string }).__kebunRakaLastSfx = undefined;
    (window as unknown as { __kebunRakaLastSfxAt?: number }).__kebunRakaLastSfxAt = undefined;
  }
}

export function playSfx(name: SfxName, level = 1) {
  lastSfx = { name, at: Date.now(), muted, sessionT: getCurrentSessionT() };
  if (typeof window !== 'undefined') {
    (window as unknown as { __kebunRakaLastSfx?: string }).__kebunRakaLastSfx = muted ? `${name}:muted` : name;
    (window as unknown as { __kebunRakaLastSfxAt?: number }).__kebunRakaLastSfxAt = Date.now();
  }
  publishAudioState();
  if (muted) return;
  // Kejar-waktu sesudah frame tertahan bisa memicu ratusan bunyi sekaligus.
  const now = performance.now();
  if (now - sfxWindowStart > 100) { sfxWindowStart = now; sfxWindowCount = 0; }
  sfxWindowCount += 1;
  if (sfxWindowCount > 24) return;
  switch (name) {
    case 'menu':
      tone({ f: 660, f2: 880, d: 0.07, type: 'triangle', v: 0.1 });
      break;
    case 'slash':
      noise({ d: 0.16, filter: 2600, filter2: 700, type: 'bandpass', v: 0.16, q: 1.4 });
      break;
    case 'pop':
      tone({ f: 540, f2: 170, d: 0.13, v: 0.2 });
      noise({ d: 0.08, filter: 2400, type: 'highpass', v: 0.06 });
      break;
    case 'gel':
      notes([880, 1318], 0.06, 'triangle', 0.14);
      break;
    case 'spiked':
      tone({ f: 170, f2: 70, d: 0.24, type: 'square', v: 0.12 });
      noise({ d: 0.18, filter: 900, type: 'bandpass', v: 0.1 });
      break;
    case 'roar':
      tone({ f: 95, f2: 52, d: 0.75, type: 'sawtooth', v: 0.14 });
      tone({ f: 64, f2: 44, d: 0.8, type: 'triangle', v: 0.16 });
      noise({ d: 0.6, filter: 420, type: 'lowpass', v: 0.08 });
      break;
    case 'bonk':
      tone({ f: 115, f2: 55, d: 0.16, v: 0.24 });
      noise({ d: 0.12, filter: 520, type: 'lowpass', v: 0.16 });
      break;
    case 'chargedBonk':
      tone({ f: 78, f2: 38, d: 0.34, v: 0.3 });
      noise({ d: 0.28, filter: 380, type: 'lowpass', v: 0.2 });
      tone({ f: 196, f2: 98, d: 0.2, type: 'triangle', v: 0.1 });
      break;
    case 'powerup':
      notes([659, 880, 1175, 1568], 0.085, 'triangle', 0.17);
      break;
    case 'goldenClink':
      notes([1568, 2093], 0.045, 'triangle', 0.12);
      break;
    case 'bomb':
      tone({ f: 58, f2: 30, d: 0.65, v: 0.32 });
      noise({ d: 0.6, filter: 340, filter2: 90, type: 'lowpass', v: 0.26 });
      break;
    case 'helmetClang':
      tone({ f: 1244, d: 0.18, type: 'square', v: 0.07 });
      tone({ f: 1866, d: 0.14, type: 'triangle', v: 0.09 });
      noise({ d: 0.1, filter: 3200, type: 'highpass', v: 0.05 });
      break;
    case 'helmetCrack':
      noise({ d: 0.24, filter: 1900, filter2: 500, type: 'bandpass', v: 0.18, q: 1.2 });
      tone({ f: 220, f2: 90, d: 0.2, type: 'triangle', v: 0.12 });
      break;
    case 'step':
      noise({ d: 0.055, filter: level % 2 ? 620 : 760, type: 'lowpass', v: 0.045 });
      break;
    case 'jump':
      tone({ f: 300, f2: 640, d: 0.18, type: 'triangle', v: 0.12 });
      break;
    case 'roll':
      noise({ d: 0.24, filter: 650, filter2: 300, type: 'lowpass', v: 0.1 });
      break;
    case 'throw':
      noise({ d: 0.18, filter: 900, filter2: 2100, type: 'bandpass', v: 0.11, q: 1.3 });
      break;
    case 'crit':
      notes([1568, 2093, 2637], 0.055, 'triangle', 0.15);
      break;
    case 'laser':
      tone({ f: 840, f2: 1680, d: 0.42, type: 'sawtooth', v: 0.055 });
      tone({ f: 420, f2: 840, d: 0.42, type: 'square', v: 0.03 });
      break;
    case 'draw':
      noise({ d: 0.28, filter: 520, filter2: 920, type: 'bandpass', v: 0.045, q: 2 });
      tone({ f: 175, f2: 235, d: 0.28, type: 'sawtooth', v: 0.025 });
      break;
    case 'arrow':
      noise({ d: 0.16, filter: 2800, filter2: 1200, type: 'bandpass', v: 0.13, q: 1.5 });
      break;
    case 'glass':
      noise({ d: 0.34, filter: 3600, type: 'highpass', v: 0.14 });
      notes([1760, 2349, 1568], 0.045, 'triangle', 0.08);
      break;
    case 'shieldBreak':
      noise({ d: 0.55, filter: 3200, filter2: 900, type: 'highpass', v: 0.18 });
      notes([1318, 1760, 2349, 1047], 0.06, 'triangle', 0.1);
      tone({ f: 130, f2: 65, d: 0.35, v: 0.16 });
      break;
    case 'miss':
      noise({ d: 0.14, filter: 420, filter2: 240, type: 'bandpass', v: 0.07 });
      break;
    case 'douse':
      noise({ d: 0.55, filter: 1500, filter2: 500, type: 'bandpass', v: 0.15, q: 0.7 });
      noise({ d: 0.45, filter: 3200, type: 'highpass', v: 0.05 });
      break;
    case 'ignite':
      noise({ d: 0.5, filter: 450, filter2: 1300, type: 'bandpass', v: 0.14 });
      tone({ f: 92, f2: 150, d: 0.4, type: 'triangle', v: 0.08 });
      break;
    case 'charred':
      noise({ d: 0.75, filter: 750, filter2: 220, type: 'bandpass', v: 0.16, q: 1.1 });
      tone({ f: 196, f2: 82, d: 0.55, type: 'triangle', v: 0.1 });
      break;
    case 'meteor':
      noise({ d: 0.55, filter: 1800, filter2: 260, type: 'bandpass', v: 0.13, q: 0.9 });
      tone({ f: 140, f2: 55, d: 0.55, type: 'sawtooth', v: 0.06 });
      break;
    case 'splash':
      noise({ d: 0.3, filter: 1100, filter2: 420, type: 'lowpass', v: 0.15 });
      break;
    case 'steam':
      noise({ d: 0.7, filter: 2600, filter2: 900, type: 'highpass', v: 0.1 });
      break;
    case 'pickup':
      notes([784, 1047], 0.07, 'triangle', 0.14);
      break;
    case 'reward':
      notes([784, 988, 1175, 1568], 0.08, 'triangle', 0.17);
      noise({ d: 0.35, filter: 3200, type: 'highpass', v: 0.05 });
      break;
    case 'hit':
      tone({ f: 230, f2: 135, d: 0.1, type: 'triangle', v: 0.15 });
      noise({ d: 0.08, filter: 900, type: 'lowpass', v: 0.08 });
      break;
    case 'hurt':
      tone({ f: 185, f2: 88, d: 0.27, type: 'square', v: 0.13 });
      noise({ d: 0.18, filter: 700, type: 'lowpass', v: 0.1 });
      break;
    case 'combo': {
      const base = 523 * Math.pow(1.122, Math.max(0, Math.min(4, level - 1)));
      notes([base, base * 1.335], 0.07, 'triangle', 0.15);
      break;
    }
    case 'special':
      notes([392, 587, 880, 1175], 0.075, 'triangle', 0.17);
      noise({ d: 0.45, filter: 700, filter2: 2800, type: 'bandpass', v: 0.1, q: 1.2 });
      break;
    case 'wave':
      notes([523, 784], 0.1, 'triangle', 0.15);
      break;
    case 'win':
      notes([523, 659, 784, 1047], 0.13, 'triangle', 0.17);
      break;
    case 'lose':
      notes([392, 330, 262, 196], 0.16, 'triangle', 0.14);
      break;
  }
}

/** Semprotan air berkelanjutan Fire selama tombol/tahan aktif. */
export function startSpraySfx() {
  if (muted) return;
  const ctx = ensureCtx();
  if (!ctx || !master || sprayNodes) return;
  const len = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1500;
  filter.Q.value = 0.55;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.11, ctx.currentTime + 0.08);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start();
  sprayNodes = { source, gain };
}

export function stopSpraySfx() {
  if (!sprayNodes || !audioCtx) return;
  const { source, gain } = sprayNodes;
  sprayNodes = null;
  try {
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.07);
    source.stop(audioCtx.currentTime + 0.09);
  } catch {
    // Node sudah berhenti.
  }
}
