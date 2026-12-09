import type { ComponentType } from "react";
import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import * as kebun from "./kebun";
import * as kampungTengah from "./kampung-tengah";
import * as kawasanSultan from "./kawasan-sultan";
import * as jalanKampung from "./jalan-kampung";
import * as interiorWarteg from "./interior-warteg";
import * as interiorBarbershop from "./interior-barbershop";
import * as interiorIndomaret from "./interior-indomaret";
import * as interiorRumahKakek from "./interior-rumah-kakek";
import * as rawaLuar from "./wilayah-rawa-luar";
import * as rawaDalam from "./wilayah-rawa-dalam";
import * as tebingLuar from "./wilayah-tebing-luar";
import * as tebingDalam from "./wilayah-tebing-dalam";
import * as guaMataLuar from "./wilayah-gua-mata-luar";
import * as guaMataDalam from "./wilayah-gua-mata-dalam";
import * as guaSayapLuar from "./wilayah-gua-sayap-luar";
import * as guaSayapDalam from "./wilayah-gua-sayap-dalam";
import * as kawahLuar from "./wilayah-kawah-luar";
import * as kawahDalam from "./wilayah-kawah-dalam";

export interface MapModule {
  route: MapRoute;
  MapStaticAssets: ComponentType<MapStaticAssetsProps>;
}

/*
 * Route map seperti halaman web, dengan cara yang didukung Muse
 * Spaces: tiap map adalah modul/scene terpisah dalam kode, terdaftar
 * statis di tabel ini, dan hanya map aktif yang dipasang (mount) dan
 * dirender pada satu waktu. Tidak ada dynamic import() URL blob dan
 * tidak ada file chunk terpisah yang dimuat runtime; platform ini
 * menerbitkan satu bundle klien. Ringan dicapai karena scene map
 * lain tidak terpasang, bukan karena unduhan terpisah.
 */
export const MAP_MODULES: Record<string, MapModule> = {
  "kebun": kebun,
  "taman": kampungTengah,
  "rumah-sultan": kawasanSultan,
  "jalan": jalanKampung,
  "interior-warteg": interiorWarteg,
  "interior-barbershop": interiorBarbershop,
  "interior-indomaret": interiorIndomaret,
  "interior-rumah-kakek": interiorRumahKakek,
  "wilayah-rawa-luar": rawaLuar,
  "wilayah-rawa-dalam": rawaDalam,
  "wilayah-tebing-luar": tebingLuar,
  "wilayah-tebing-dalam": tebingDalam,
  "wilayah-gua-mata-luar": guaMataLuar,
  "wilayah-gua-mata-dalam": guaMataDalam,
  "wilayah-gua-sayap-luar": guaSayapLuar,
  "wilayah-gua-sayap-dalam": guaSayapDalam,
  "wilayah-kawah-luar": kawahLuar,
  "wilayah-kawah-dalam": kawahDalam,
};

/** Tabel route map: id, nama, dimensi terkunci, dan batas ukuran modul. */
export const MAP_ROUTE_INDEX: Array<{
  id: string; name: string; width: number; depth: number; maxMB: number;
}> = Object.values(MAP_MODULES).map(({ route }) => ({
  id: route.id,
  name: route.name,
  width: route.width,
  depth: route.depth,
  maxMB: route.maxMB,
}));

export function getMapModule(mapId: string): MapModule {
  return MAP_MODULES[mapId] ?? kebun;
}

/**
 * Ambil modul satu map dari registri statis. Tetap async agar alur
 * teleport (fade + nama map tujuan) tidak berubah, tetapi tidak ada
 * unduhan, fetch, atau dynamic import apa pun di runtime.
 */
export function loadMapModule(mapId: string): Promise<MapModule> {
  return Promise.resolve(getMapModule(mapId));
}
