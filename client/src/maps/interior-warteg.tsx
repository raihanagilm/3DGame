import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { WartegInterior } from "../original-assets/assets/interiors/warteg/WartegInterior";

export const route: MapRoute = {
  id: "interior-warteg", name: "Interior Warteg Bahari",
  width: 20, depth: 15, maxMB: 0.8,
  centerX: 80, centerZ: 0,
  groundColor: 0xb99a68, groundKind: "floor",
  trees: [],
  surround: "interior",
  blurb: "Di dalam Warteg Bahari. Bu Yuni melayani di balik etalase lauk. Pintu keluar di sisi selatan kembali ke Jalan Kampung.",
};

export function MapStaticAssets(_props: MapStaticAssetsProps) {
  return <group><group position={[80, 0, 0]} scale={1.12}><WartegInterior /></group></group>;
}
