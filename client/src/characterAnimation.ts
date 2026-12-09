import * as THREE from "three";
import type {
AnimalAssetState,
PersonAnimationState,
} from "./assetBridge";

/*
 * Animasi prosedural untuk aset asli user. Engine hanya mengirim mode,
 * fase langkah, kecepatan, dan kemiringan belok; modul ini menggerakkan
 * grup kepala/badan/lengan/kaki yang sudah ada di komponen aset, tiap
 * frame, dengan blend halus antar keadaan. Bentuk dan warna model tidak
 * diubah sama sekali.
 */

const reducedMotion =
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const motionScale = reducedMotion ? 0.35 : 1;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
function damp(current: number, target: number, rate: number, dt: number) {
  if (dt <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}
function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
function part(root: THREE.Object3D, name: string): THREE.Object3D | null {
  return root.getObjectByName(name) ?? null;
}

/* ================= Manusia (NPC + Raka) ================= */

interface PersonRig {
  body: THREE.Object3D | null;
  head: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  torso: THREE.Object3D | null;
  torsoBaseScale: THREE.Vector3;
  hips: THREE.Object3D | null;
  cane: THREE.Object3D | null;
  headBaseY: number;
}

export interface PersonAnimBlend {
  group: THREE.Group | null;
  rig: PersonRig | null;
  walk: number;
  sit: number;
  talk: number;
  work: number;
}

export function createPersonAnimBlend(): PersonAnimBlend {
  return { group: null, rig: null, walk: 0, sit: 0, talk: 0, work: 0 };
}

function buildPersonRig(group: THREE.Group): PersonRig {
  const torso = part(group, "anim-torso");
  const head = part(group, "anim-head");
  const hips = part(group, "anim-hips");
  return {
    body: part(group, "anim-body"),
    head,
    armL: part(group, "anim-arm-left"),
    armR: part(group, "anim-arm-right"),
    legL: part(group, "anim-leg-left"),
    legR: part(group, "anim-leg-right"),
    torso,
    torsoBaseScale: torso ? torso.scale.clone() : new THREE.Vector3(1, 1, 1),
    /* Hanya panggul mesh yang diputar; grup rok berporos di tanah. */
    hips: hips && (hips as THREE.Mesh).isMesh ? hips : null,
    cane: part(group, "anim-cane"),
    headBaseY: head ? head.position.y : 1.24,
  };
}

export function applyPersonPose(
  state: PersonAnimBlend,
  group: THREE.Group | undefined,
  anim: PersonAnimationState,
  time: number,
  dt: number,
  actionAnim = 0,
) {
  if (!group) return;
  if (state.group !== group || !state.rig) {
    state.group = group;
    state.rig = buildPersonRig(group);
  }
  const rig = state.rig;

  const walkTarget =
    anim.mode === "walk" ? clamp(0.3 + anim.speedRatio * 0.85, 0, 1) : 0;
  const sitTarget = anim.mode === "sit" ? 1 : 0;
  const talkTarget = anim.mode === "talk" ? clamp(anim.talkAmount, 0, 1) : 0;
  const workTarget = anim.mode === "work" ? clamp(anim.workAmount, 0, 1) : 0;
  state.walk = damp(state.walk, walkTarget, 7, dt);
  state.sit = damp(state.sit, sitTarget, 3.4, dt);
  state.talk = damp(state.talk, talkTarget, 6, dt);
  state.work = damp(state.work, workTarget, 4, dt);
  const walk = state.walk;
  const sit = state.sit;
  const talk = state.talk;
  const work = state.work;
  const idle = (1 - walk) * (1 - sit);

  const seed = anim.seed;
  const phase = anim.phase;
  const swing = Math.sin(phase);
  const swingCos = Math.cos(phase);
  const breath = Math.sin(time * (1.25 + (seed % 1) * 0.45) + seed * 2.1);
  const weightShift = Math.sin(time * 0.37 + seed * 1.7);
  const bounceMul = anim.style === "kid" ? 1.4 : 1;

  /* --- Kaki: melangkah bergantian, berlawanan fase --- */
  const legAmp = (0.3 + 0.36 * anim.speedRatio) * walk * (reducedMotion ? 0.6 : 1);
  let legLX = swing * legAmp;
  let legRX = -swing * legAmp;
  let legLZ = swingCos * 0.03 * walk;
  let legRZ = -swingCos * 0.03 * walk;
  /* Duduk: kaki menekuk ke depan dari poros pinggul. */
  legLX = lerp(legLX, -1.02, sit);
  legRX = lerp(legRX, -0.96, sit);
  legLZ = lerp(legLZ, -0.07, sit);
  legRZ = lerp(legRZ, 0.07, sit);

  /* --- Lengan: berayun berlawanan dengan kaki sefase --- */
  const armAmp = legAmp * 0.72 * (anim.style === "kid" ? 1.15 : 1);
  const idleSway = Math.sin(time * 1.1 + seed * 2.6) * 0.035 * idle;
  let armLX = -swing * armAmp + idleSway;
  let armRX = swing * armAmp - idleSway;
  let armLZ = -0.3 + swingCos * 0.035 * walk + weightShift * 0.02 * idle;
  let armRZ = 0.3 - swingCos * 0.035 * walk - weightShift * 0.02 * idle;

  /* Gaya khas per karakter saat diam. */
  if (anim.style === "cane") {
    const hold = idle * 0.9 + talk * 0.5;
    armLX = lerp(armLX, -0.34, clamp(hold, 0, 1));
    armLZ = lerp(armLZ, -0.18, clamp(hold, 0, 1));
  } else if (anim.style === "confident") {
    armLX = lerp(armLX, -0.3, idle);
    armLZ = lerp(armLZ, -0.64, idle);
  } else if (anim.style === "worker") {
    /* Tangan kiri menahan properti toko; tangan kanan yang bekerja. */
    const hold = clamp(Math.max(work, talk * 0.7, idle * 0.55), 0, 1);
    armLX = lerp(armLX, -0.42, hold);
    armLZ = lerp(armLZ, -0.2, hold);
  }

  /* Duduk: lengan rileks ke depan, menumpu di sisi badan. */
  armLX = lerp(armLX, -0.38, sit);
  armRX = lerp(armRX, -0.38, sit);
  armLZ = lerp(armLZ, -0.18, sit);
  armRZ = lerp(armRZ, 0.18, sit);

  /* Bicara: gestur satu tangan sesekali, mengikuti baris kalimat. */
  const gestureEnv =
    talk * (0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(time * 0.85 + seed * 1.9)), 2));
  armRX = lerp(armRX, -0.72 + Math.sin(time * 4.4 + seed) * 0.16, gestureEnv);
  armRZ = lerp(armRZ, 0.48 + Math.cos(time * 3.7 + seed) * 0.08, gestureEnv);
  armLX = lerp(armLX, -0.18, talk * 0.4);

  /* Kegiatan pekerja toko, dengan jeda alami antar gerakan. */
  const workEnv =
    work * smoothstep(-0.25, 0.55, Math.sin(time * 0.5 + seed * 2));
  let workLean = 0;
  let workHeadX = 0;
  let workHeadY = 0;
  let workYaw = 0;
  if (workEnv > 0.001) {
    if (anim.workKind === "stir") {
      armRX = lerp(armRX, -0.78 + Math.sin(time * 3.4 + seed) * 0.18, workEnv);
      armRZ = lerp(armRZ, 0.34 + Math.cos(time * 3.4 + seed) * 0.16, workEnv);
      workLean = 0.07; workHeadX = 0.14;
    } else if (anim.workKind === "snip") {
      armRX = lerp(armRX, -0.88 + Math.sin(time * 5.2 + seed) * 0.08, workEnv);
      armRZ = lerp(armRZ, 0.52 + Math.cos(time * 5.2 + seed) * 0.07, workEnv);
      workLean = 0.04; workHeadX = 0.1; workHeadY = -0.12;
    } else if (anim.workKind === "fold") {
      armLX = lerp(armLX, -0.62 + Math.sin(time * 2.8 + seed) * 0.18, workEnv);
      armRX = lerp(armRX, -0.62 - Math.sin(time * 2.8 + seed) * 0.18, workEnv);
      armLZ = lerp(armLZ, -0.12, workEnv);
      armRZ = lerp(armRZ, 0.12, workEnv);
      workLean = 0.06; workHeadX = 0.13;
    } else if (anim.workKind === "scan") {
      armRX = lerp(armRX, -0.58 + Math.sin(time * 6 + seed) * 0.07, workEnv);
      armRZ = lerp(armRZ, 0.28, workEnv);
      workLean = 0.03; workHeadX = 0.16;
    } else {
      /* arrange / menyapu / menata barang */
      armRX = lerp(armRX, -0.82 + Math.sin(time * 2.6 + seed) * 0.3, workEnv);
      armRZ = lerp(armRZ, 0.3 + Math.cos(time * 1.3 + seed) * 0.12, workEnv);
      armLX = lerp(armLX, -0.35 + Math.cos(time * 2.6 + seed) * 0.12, workEnv * 0.7);
      workLean = 0.08; workHeadX = 0.12;
      workYaw = Math.sin(time * 1.3 + seed) * 0.05;
    }
  }

  /* Aksi Raka (cangkul/siram/pukul): ayunan tangan kanan besar. */
  if (actionAnim > 0) {
    const actionSwing = Math.sin((1 - actionAnim) * Math.PI);
    armRX += actionSwing * -1.15;
    armRZ += actionSwing * 0.25;
  }

  if (rig.legL) rig.legL.rotation.set(legLX, 0, legLZ);
  if (rig.legR) rig.legR.rotation.set(legRX, 0, legRZ);
  if (rig.armL) rig.armL.rotation.set(armLX, 0, armLZ);
  if (rig.armR) rig.armR.rotation.set(armRX, 0, armRZ);
  if (rig.cane) {
    rig.cane.rotation.set(
      swing * 0.05 * walk + breath * 0.01 * idle,
      0,
      weightShift * 0.015 * idle,
    );
  }
  if (rig.hips) {
    rig.hips.rotation.set(0, -swing * 0.04 * walk, swing * 0.05 * walk + weightShift * 0.015 * idle);
  }
  if (rig.torso) {
    const b = breath * idle * motionScale;
    rig.torso.scale.set(
      rig.torsoBaseScale.x * (1 + b * 0.012),
      rig.torsoBaseScale.y * (1 + b * 0.008),
      rig.torsoBaseScale.z * (1 + b * 0.014),
    );
  }

  /* --- Badan: denyut langkah, condong, miring saat belok, napas --- */
  const leanX =
    (walk * (0.035 + 0.075 * anim.speedRatio) +
      talk * 0.035 +
      workEnv * workLean -
      sit * 0.03 +
      breath * 0.008 * idle) *
    motionScale;
  const yawSway = swing * 0.045 * walk + workEnv * workYaw;
  const bob =
    (Math.abs(Math.sin(phase)) * 0.045 * walk * bounceMul +
      breath * 0.011 * idle) *
      motionScale +
    sit * 0.1;
  if (rig.body) {
    rig.body.position.set(weightShift * 0.018 * idle * motionScale, bob, 0);
    rig.body.rotation.set(
      leanX,
      yawSway,
      anim.turnLean * 0.1 * walk * motionScale +
        weightShift * 0.018 * idle * motionScale,
    );
  }

  /* --- Kepala: stabil saat jalan, menoleh saat diam, mengangguk bicara --- */
  const lookLayer =
    Math.sin(time * 0.31 + seed) * 0.55 + Math.sin(time * 0.83 + seed * 2) * 0.25;
  const glance =
    Math.pow(Math.max(0, Math.sin(time * 0.21 + seed * 2.3)), 10) *
    (seed % 2 < 1 ? -1 : 1);
  const headLookY =
    idle * (1 - talk * 0.85) * (1 - work * 0.75) *
    (lookLayer * 0.2 + glance * 0.38) *
    motionScale;
  const talkNod =
    talk *
    (Math.sin(time * 5.2 + seed) * 0.5 + Math.sin(time * 2.7 + seed) * 0.5) *
    0.045 *
    motionScale;
  if (rig.head) {
    rig.head.rotation.set(
      -leanX * 0.55 +
        Math.sin(phase * 2) * 0.028 * walk * motionScale +
        talkNod +
        workEnv * workHeadX -
        sit * 0.02 +
        breath * 0.012 * idle * motionScale,
      headLookY - yawSway * 0.65 + workEnv * workHeadY,
      -anim.turnLean * 0.045 * walk * motionScale -
        swing * 0.03 * walk * motionScale +
        weightShift * 0.02 * idle * motionScale +
        (anim.style === "confident" ? 0.045 * idle : 0),
    );
    rig.head.position.y =
      rig.headBaseY + breath * 0.006 * idle * motionScale - sit * 0.01;
  }
}

/* ================= Hewan ternak ================= */

interface AnimalRig {
  body: THREE.Object3D | null;
  head: THREE.Object3D | null;
  headBase: THREE.Vector3;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  legs: Array<THREE.Object3D | null>;
  wingL: THREE.Object3D | null;
  wingR: THREE.Object3D | null;
  wingBaseZL: number;
  wingBaseZR: number;
  tail: THREE.Object3D | null;
  tailBaseRot: THREE.Euler;
}

export interface AnimalAnimBlend {
  group: THREE.Group | null;
  rig: AnimalRig | null;
  walk: number;
}

export function createAnimalAnimBlend(): AnimalAnimBlend {
  return { group: null, rig: null, walk: 0 };
}

function buildAnimalRig(group: THREE.Group): AnimalRig {
  const head = part(group, "anim-head");
  const wingL = part(group, "anim-wing-left");
  const wingR = part(group, "anim-wing-right");
  const tail = part(group, "anim-tail");
  return {
    body: part(group, "anim-body"),
    head,
    headBase: head ? head.position.clone() : new THREE.Vector3(),
    legL: part(group, "anim-leg-left"),
    legR: part(group, "anim-leg-right"),
    legs: [0, 1, 2, 3].map((i) => part(group, `anim-leg-${i}`)),
    wingL,
    wingR,
    wingBaseZL: wingL ? wingL.rotation.z : -0.15,
    wingBaseZR: wingR ? wingR.rotation.z : 0.15,
    tail,
    tailBaseRot: tail ? tail.rotation.clone() : new THREE.Euler(),
  };
}

export function applyAnimalPose(
  state: AnimalAnimBlend,
  group: THREE.Group | undefined,
  animal: AnimalAssetState,
  time: number,
  dt: number,
) {
  if (!group) return;
  if (state.group !== group || !state.rig) {
    state.group = group;
    state.rig = buildAnimalRig(group);
  }
  const rig = state.rig;
  const bird = animal.kind === "ayam" || animal.kind === "bebek";
  const walkTarget = animal.moving
    ? clamp(0.3 + animal.speedRatio * 0.85, 0, 1)
    : 0;
  state.walk = damp(state.walk, walkTarget, 7, dt);
  const walk = state.walk;
  const idle = 1 - walk;
  const seed = animal.seed;
  const phase = animal.phase;
  const swing = Math.sin(phase);
  const breath = Math.sin(time * 1.6 + seed * 2.2);

  /* Kaki: unggas bergantian; berkaki empat diagonal berpasangan. */
  if (bird) {
    if (rig.legL) rig.legL.rotation.set(swing * 0.55 * walk, 0, 0);
    if (rig.legR) rig.legR.rotation.set(-swing * 0.55 * walk, 0, 0);
  } else {
    rig.legs.forEach((leg, i) => {
      if (!leg) return;
      const dir = i === 0 || i === 3 ? 1 : -1;
      leg.rotation.set(swing * 0.42 * walk * dir, 0, 0);
    });
  }

  /* Badan: denyut langkah, goyang khas unggas, napas saat diam. */
  const bob =
    (Math.abs(Math.sin(phase)) * (bird ? 0.035 : 0.02) * walk +
      breath * 0.006 * idle) *
    motionScale;
  if (rig.body) {
    rig.body.position.set(0, bob, 0);
    rig.body.rotation.set(
      (bird ? 0.04 : 0.015) * walk * motionScale,
      swing * 0.03 * walk,
      (bird ? swing * 0.09 : swing * 0.025) * walk * motionScale +
        animal.turnLean * 0.06 * walk * motionScale,
    );
  }

  /* Kepala: menoleh, mematuk/merumput sesekali, maju-mundur saat jalan. */
  const graze =
    Math.pow(Math.max(0, Math.sin(time * 0.27 + seed * 2)), 8) * idle;
  const headLookY =
    idle *
    (Math.sin(time * 0.42 + seed) * 0.3 + Math.sin(time * 1.1 + seed * 3) * 0.12) *
    motionScale;
  if (rig.head) {
    rig.head.rotation.set(
      Math.sin(phase * 2) * 0.05 * walk * motionScale +
        graze * (bird ? 0.65 : 0.5) * motionScale +
        breath * 0.015 * idle * motionScale,
      headLookY,
      swing * 0.03 * walk * motionScale,
    );
    rig.head.position.set(
      rig.headBase.x,
      rig.headBase.y - graze * 0.08 + Math.abs(Math.sin(phase)) * 0.015 * walk,
      rig.headBase.z + (bird ? swing * 0.025 * walk : 0) - graze * 0.03,
    );
  }

  /* Sayap mengepak sesekali; ekor bergoyang terus dengan ritme sendiri. */
  const flapEnv =
    Math.pow(Math.max(0, Math.sin(time * 0.19 + seed * 1.6)), 12) * idle +
    walk * 0.25;
  const flap = Math.sin(time * 10 + seed) * 0.28 * flapEnv * motionScale;
  if (rig.wingL) {
    rig.wingL.rotation.set(0, 0, rig.wingBaseZL - flap - swing * 0.06 * walk);
  }
  if (rig.wingR) {
    rig.wingR.rotation.set(0, 0, rig.wingBaseZR + flap + swing * 0.06 * walk);
  }
  if (rig.tail) {
    rig.tail.rotation.set(
      rig.tailBaseRot.x + Math.sin(time * 2.2 + seed) * 0.04 * idle * motionScale,
      rig.tailBaseRot.y,
      rig.tailBaseRot.z +
        Math.sin(time * (animal.moving ? 5 : 2.6) + seed) *
          (0.18 + 0.18 * walk) *
          motionScale,
    );
  }
}
