import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { IndomaretInterior } from "../original-assets/assets/interiors/indomaret/IndomaretInterior";

export const route: MapRoute = {
  id: "interior-indomaret", name: "Interior Indomaret",
  width: 20, depth: 15, maxMB: 0.8,
  centerX: 112, centerZ: 0,
  groundColor: 0x9db3a8, groundKind: "floor",
  trees: [],
  surround: "interior",
  blurb: "Di dalam Indomaret. Rina menjaga kasir, rak dan chiller berderet rapi. Pintu keluar di sisi selatan kembali ke Jalan Kampung.",
};

export function MapStaticAssets(_props: MapStaticAssetsProps) {
  return <group><group position={[112, 0, 0]} scale={0.88}><IndomaretInterior /></group></group>;
}
