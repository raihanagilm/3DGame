import type * as THREE from "three";
import type { MonsterAssetState } from "../assetBridge";

/** Deskripsi route satu map: dimensi geografi persis terkunci,
 *  batas ukuran modul, dan titik tengah map di koordinat dunia. */
export interface MapRoute {
  id: string;
  name: string;
  /** Lebar geografi map (unit), persis angka terkunci. */
  width: number;
  /** Kedalaman geografi map (unit), persis angka terkunci. */
  depth: number;
  /** Batas ukuran modul map ini (MB), diukur saat build. */
  maxMB: number;
  centerX: number;
  centerZ: number;
  groundColor: number;
  groundKind: "grass" | "floor" | "region";
  /** Pohon dekorasi di lahan perluasan map: [x, z, skala]. */
  trees: Array<[number, number, number]>;
  /** Tema lingkungan sekeliling di luar area bermain. */
  surround: "kampung" | "jalan" | "wilayah" | "interior";
  /** Ringkasan panel info saat pemain berada di map ini. */
  blurb: string;
}

export type RegisterOccluder = (
  id: string,
  box: { x: number; z: number; halfW: number; halfD: number },
) => (group: THREE.Group | null) => void;

export interface MapStaticAssetsProps {
  registerOccluder: RegisterOccluder;
  tick: number;
  monsters: MonsterAssetState[];
  registerMonster: (id: string) => (group: THREE.Group | null) => void;
}
