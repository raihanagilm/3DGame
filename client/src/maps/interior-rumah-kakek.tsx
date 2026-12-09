import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";

export const route: MapRoute = {
  id: "interior-rumah-kakek", name: "Interior Rumah Kakek",
  width: 20, depth: 15, maxMB: 0.8,
  centerX: 128, centerZ: 0,
  groundColor: 0x8a6844, groundKind: "floor",
  trees: [],
  surround: "interior",
  blurb: "Di dalam Rumah Kakek Tono. Tempat tidur di sisi barat untuk beristirahat sampai pagi. Pintu keluar di sisi selatan kembali ke kebun.",
};

export function MapStaticAssets(_props: MapStaticAssetsProps) {
  return <group></group>;
}
