import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { ParkTree } from "../original-assets/assets/nature/ParkTree";
import { BACKGROUND_TREES } from "../assetBridge";

export const route: MapRoute = {
  id: "rumah-sultan", name: "Kawasan Sultan",
  width: 60, depth: 40, maxMB: 2,
  centerX: 19, centerZ: 23,
  groundColor: 0x74b34e, groundKind: "grass",
  trees: [[40, 10, 1.3], [44, 23, 1.4], [40, 36, 1.3], [30, 8, 1.2], [30, 38, 1.2]],
  surround: "kampung",
  blurb: "Rumah Sultan dengan halaman luas, gudang, dan kebun kecil tempat Kevin berlatih. Gerbang timur kawasan ini menuju Gua Mata Satu. Ke barat kembali ke Kampung Tengah.",
};

const VARIANTS = ["round", "ketapang", "pine"] as const;

export function MapStaticAssets({ registerOccluder }: MapStaticAssetsProps) {
  const trees = BACKGROUND_TREES.filter(([x, z]) => z >= 13.5 && z < 36.8 && x > 10.5);
  return (
    <group>
      {trees.map(([x, z, scale], i) => (
        <group key={`tree-${i}`} ref={registerOccluder(`tree-sultan-${i}`, { x, z, halfW: 1.55 * scale, halfD: 1.55 * scale })}>
          <ParkTree position={[x, 0, z]} scale={scale * 0.95} variant={VARIANTS[i % VARIANTS.length]} />
        </group>
      ))}
      {route.trees.map(([x, z, scale], i) => (
        <ParkTree key={`ring-${i}`} position={[x, 0, z]} scale={scale} variant={VARIANTS[i % VARIANTS.length]} />
      ))}
    </group>
  );
}
