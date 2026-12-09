// Kurva rasa bermain bersama: easing, ayunan senjata dengan antisipasi +
// follow-through, dan peredaman berbasis delta-time agar gerakan tidak kaku.

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);

export const easeInOutCubic = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

/** Peredaman eksponensial bebas frame-rate: makin besar rate makin sigap. */
export const damp = (current: number, target: number, rate: number, dt: number): number =>
  current + (target - current) * (1 - Math.exp(-rate * Math.max(0, dt)));

/**
 * Ayunan senjata 0..1 -> -0.18..1.06..0: antisipasi mundur sebentar,
 * menyapu cepat, overshoot kecil, lalu mantap kembali ke posisi siap.
 */
export const anticipationSwing = (t: number): number => {
  const x = clamp01(t);
  if (x < 0.16) return -0.18 * easeOutCubic(x / 0.16);
  if (x < 0.52) return -0.18 + 1.24 * easeInOutCubic((x - 0.16) / 0.36);
  if (x < 0.72) return 1.06 - 0.1 * easeOutCubic((x - 0.52) / 0.2);
  return 0.96 * (1 - easeInOutCubic((x - 0.72) / 0.28));
};

/** Napas boss: skala berdenyut pelan, lebih cepat saat enrage. */
export const breathScale = (phase: number, enraged: boolean): number =>
  1 + Math.sin(phase * (enraged ? 2.6 : 1.5)) * (enraged ? 0.022 : 0.014);

/**
 * Waktu game mengikuti waktu nyata: delta frame asli (elapsed) dipakai
 * penuh, bukan dipotong per frame. Di HP lambat (mis. 5 fps, delta 0,2
 * dtk) langkah simulasi dipecah menjadi sub-langkah <=1/30 dtk agar
 * tabrakan tidak menembus, tetapi total waktu yang dimajukan tetap sama
 * dengan waktu nyata — durasi HUD 30 detik berarti 30 detik sungguhan.
 * Frame yang tertahan (HP sangat lambat / render ter-throttle) dikejar
 * penuh pada frame berikutnya; batas 60 detik hanya pengaman jeda ekstrem.
 */
export const realDt = (rawDt: number): number =>
  Math.min(Math.max(rawDt, 0), 60);

export function advanceRealtime(rawDt: number, step: (dt: number) => void): number {
  const total = realDt(rawDt);
  if (total <= 0) return 0;
  const subSteps = Math.min(1800, Math.max(1, Math.ceil(total / (1 / 30))));
  const dt = total / subSteps;
  for (let i = 0; i < subSteps; i += 1) step(dt);
  return total;
}

/**
 * Animasi geser jalur (keputusan rasa pemain 2026-12-09): satu jalur
 * ditempuh ~0,3 detik dengan easing masuk-keluar — lebih lambat dan
 * lebih terbaca daripada standar referensi 0,15-0,2 detik yang terasa
 * menyentak. lean01 (-1..1) memberi miring badan ke arah geser yang
 * memuncak di tengah geseran lalu kembali tegak.
 */
export const LANE_SLIDE_SECONDS = 0.3;

export interface LaneSlide {
  from: number;
  to: number; // tujuan LANGKAH yang sedang berjalan (maks satu jalur)
  t: number; // 0..1, 1 = langkah selesai
  dir: number; // -1 kiri, 1 kanan, 0 diam
  final: number; // tujuan akhir antrean (bisa dua jalur dari posisi awal)
  dwell: number; // jeda singkat terbaca di jalur tengah antar langkah
}

export const newLaneSlide = (x: number): LaneSlide => ({ from: x, to: x, t: 1, dir: 0, final: x, dwell: 0 });

const startStep = (slide: LaneSlide, currentX: number, stepSize: number): void => {
  const delta = slide.final - currentX;
  const step = Math.max(-stepSize, Math.min(stepSize, delta));
  slide.from = currentX;
  slide.to = currentX + step;
  slide.t = 0;
  slide.dir = Math.sign(step);
  slide.dwell = 0;
};

/**
 * Catat tujuan akhir geseran. Pindah jalur WAJIB satu per satu
 * (keputusan pemain 2026-12-09): dari pojok ke pojok Raka berhenti
 * terbaca di jalur tengah dulu — dua langkah berurutan, bukan satu
 * luncuran melintasi dua jalur. Usapan ganda searah menjadi antrean
 * dua langkah; langkah berikutnya mulai sesudah langkah berjalan
 * selesai (+ jeda singkat di tengah).
 */
export function retargetLaneSlide(
  slide: LaneSlide,
  currentX: number,
  targetX: number,
  stepSize: number = 2.5,
): void {
  slide.final = targetX;
  if (slide.t >= 1 && slide.dwell <= 0 && Math.abs(targetX - currentX) > 0.001) {
    startStep(slide, currentX, stepSize);
  }
}

/** Majukan geseran; kembalikan posisi x dan lean01 untuk pose badan. */
export function advanceLaneSlide(
  slide: LaneSlide,
  dt: number,
  seconds: number = LANE_SLIDE_SECONDS,
  stepSize: number = 2.5,
): { x: number; lean01: number; moving: boolean } {
  if (slide.dwell > 0) {
    slide.dwell = Math.max(0, slide.dwell - dt);
    if (slide.dwell <= 0 && Math.abs(slide.final - slide.to) > 0.001) {
      startStep(slide, slide.to, stepSize);
    } else {
      return { x: slide.to, lean01: 0, moving: true };
    }
  }
  if (slide.t >= 1) {
    if (Math.abs(slide.final - slide.to) > 0.001) startStep(slide, slide.to, stepSize);
    else return { x: slide.to, lean01: 0, moving: false };
  }
  slide.t = Math.min(1, slide.t + dt / seconds);
  const e = easeInOutCubic(slide.t);
  const x = slide.from + (slide.to - slide.from) * e;
  const lean01 = slide.dir * Math.sin(Math.PI * slide.t);
  if (slide.t >= 1) {
    slide.dir = 0;
    // Masih ada langkah antrean: berhenti terbaca sebentar di jalur
    // tengah sebelum langkah berikutnya.
    if (Math.abs(slide.final - slide.to) > 0.001) slide.dwell = 0.07;
  }
  return { x, lean01, moving: slide.t < 1 || slide.dwell > 0 };
}
