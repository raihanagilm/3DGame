import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { BarbershopInterior } from "../original-assets/assets/interiors/barbershop/BarbershopInterior";

export const route: MapRoute = {
  id: "interior-barbershop", name: "Interior Barbershop",
  width: 20, depth: 15, maxMB: 0.8,
  centerX: 96, centerZ: 0,
  groundColor: 0x9db3a8, groundKind: "floor",
  trees: [],
  surround: "interior",
  blurb: "Di dalam Barbershop. Ardi menunggu di stasiun potongnya. Pintu keluar di sisi selatan kembali ke Jalan Kampung.",
};

export function MapStaticAssets(_props: MapStaticAssetsProps) {
  return <group><group position={[96, 0, 0]} scale={1.25}><BarbershopInterior /></group></group>;
}
