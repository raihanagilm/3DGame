export interface AssetTransform {
  x: number;
  y: number;
  z: number;
  rotationY: number;
  visible: boolean;
}

export type PersonAnimationMode = "idle" | "walk" | "sit" | "talk" | "work";

export interface PersonAnimationState {
  mode: PersonAnimationMode;
  /** Fase langkah dalam radian; maju mengikuti jarak tempuh nyata. */
  phase: number;
  /** 0..1 relatif terhadap kecepatan jalan normal NPC. */
  speedRatio: number;
  /** -1..1, positif saat berbelok ke kiri. */
  turnLean: number;
  /** Benih deterministik agar ritme idle tiap NPC berbeda. */
  seed: number;
  /** Kekuatan gestur bicara 0..1. */
  talkAmount: number;
  /** Kekuatan gerakan kegiatan pekerja toko 0..1. */
  workAmount: number;
  style: "villager" | "kid" | "cane" | "confident" | "worker";
  workKind: "arrange" | "stir" | "snip" | "fold" | "scan" | "none";
}

export interface PersonAssetState extends AssetTransform {
  animation: PersonAnimationState;
}

export interface PlayerAssetState extends AssetTransform {
  walkPhase: number;
  speedRatio: number;
  actionAnim: number;
  moving: boolean;
  turnLean: number;
}

export interface AnimalAssetState extends AssetTransform {
  id: string;
  kind: "ayam" | "bebek" | "kambing" | "sapi";
  variant: "anak" | "jantan" | "betina";
  phase: number;
  speedRatio: number;
  moving: boolean;
  turnLean: number;
  seed: number;
}

export interface MonsterAssetState extends AssetTransform {
  id: string;
  kind: "slime" | "golem" | "cyclops" | "bat" | "fire";
  boss: boolean;
  phase: number;
}

/**
 * Jembatan transformasi antara engine game imperatif dan komponen aset
 * asli React Three Fiber. Engine menulis keadaan terbaru tiap frame;
 * OriginalAssets menerapkannya ke group aset tanpa React state 60 fps.
 */
export const assetBridge = {
  time: 0,
  people: {} as Record<string, PersonAssetState>,
  player: {
    x: 0,
    y: 0,
    z: 0.95,
    rotationY: 0,
    visible: true,
    walkPhase: 0,
    speedRatio: 0,
    actionAnim: 0,
    moving: false,
    turnLean: 0,
  } as PlayerAssetState,
  animals: [] as AnimalAssetState[],
  animalsVersion: 0,
  monsters: [] as MonsterAssetState[],
  activeZones: ["kebun"] as string[],
  /** Map route aktif; hanya scene map ini yang dipasang/dirender. */
  activeMap: "kebun",
  /** ID NPC yang badannya benar-benar terpasang di scene map aktif.
   *  Label/penanda/gelembung hanya boleh tampil untuk ID di daftar ini. */
  mountedPeople: [] as string[],
  zonesVersion: 0,
  /** Posisi Raka + NPC dekat: bangunan/pohon yang menutupi mereka
   *  dari kamera selatan dibuat semi-transparan oleh OriginalAssets. */
  occluderTargets: [] as Array<{ x: number; z: number }>,
  sync: null as null | (() => void),
};

/** Pohon latar: [x, z, skala]. Jarak tanam >= lebar tajuk + 0,5. */
export const BACKGROUND_TREES: Array<[number, number, number]> = [
  [-16.5, -8, 1.25], [16.8, -7.5, 1.35], [-17, 2, 1.1],
  [17.2, 3, 1.15], [-11, -12.5, 1.4], [12, -12.8, 1.3],
  [0.5, -14.5, 1.5], [-18, 9, 1.2], [18.5, 10, 1.25],
  [-9.8, 14.6, 1.15], [8.8, 19.2, 1.25], [-8.8, 32.8, 1.05],
  [9.2, 27.8, 1.1], [-1.5, 14.8, 0.95], [-7.8, 24.5, 1.2],
  [29.8, 55.2, 1.15], [-19.6, 33.5, 1.1], [16.5, 35.4, 1.05],
];

/** Bangku plaza Taman: menghadap tengah plaza, berjarak dari objek lain. */
export const TAMAN_BENCHES: Array<[number, number, number]> = [
  [-0.35, 19.9, 0],
  [-0.35, 26.1, Math.PI],
  [-2.7, 21.2, 0.6],
  [2.6, 25.6, -2.5],
];

/** Petak bunga aset asli: [x, z, lebar, dalam]. */
export const ASSET_FLOWER_BEDS: Array<[number, number, number, number]> = [
  [8.2, 2.6, 3.4, 1.3],
  [8.6, 6.8, 3, 1.2],
  [20.8, 6.2, 3.4, 1.3],
  [24, 9.6, 3, 1.2],
  [-8.2, 28.2, 2.6, 1.1],
  [8.4, 25.0, 2.6, 1.1],
  [7.4, 31.0, 2.6, 1.1],
];
