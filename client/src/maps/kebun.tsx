import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { RollingHills } from "../original-assets/assets/landscape/RollingHills";
import { ParkTree } from "../original-assets/assets/nature/ParkTree";
import { FlowerBed } from "../original-assets/assets/nature/FlowerBed";
import { FishPond } from "../original-assets/assets/nature/FishPond";
import { BACKGROUND_TREES, ASSET_FLOWER_BEDS } from "../assetBridge";

export const route: MapRoute = {
  id: "kebun", name: "Kebun Kakek Tono",
  width: 60, depth: 50, maxMB: 2.5,
  centerX: 0, centerZ: 0,
  groundColor: 0x6fae4a, groundKind: "grass",
  trees: [[-24, -18, 1.3], [-12, -21, 1.4], [0, -22, 1.5], [12, -21, 1.3], [24, -18, 1.35], [-26, -6, 1.2], [26, -6, 1.25], [-26, 6, 1.15], [26, 8, 1.2]],
  surround: "kampung",
  blurb: "Hidupkan lagi kebun ini. Cangkul petak, tanam bibit sayuran dari tas, siram tiap hari, panen, lalu jual di kotak dekat gudang. Pohon rambutan raksasa di tengah menunggu kebunnya subur lagi. Lewat gerbang selatan ada Kampung Tengah dan Jalan Kampung.",
};

const VARIANTS = ["round", "ketapang", "pine"] as const;

export function MapStaticAssets({ registerOccluder, tick }: MapStaticAssetsProps) {
  const trees = BACKGROUND_TREES.filter(([, z]) => z < 13.5);
  return (
    <group>
      <group position={[0, -0.55, -43]} scale={[1.35, 1, 1.05]}>
        <RollingHills />
      </group>
      {trees.map(([x, z, scale], i) => (
        <group key={`tree-${i}`} ref={registerOccluder(`tree-kebun-${i}`, { x, z, halfW: 1.55 * scale, halfD: 1.55 * scale })}>
          <ParkTree position={[x, 0, z]} scale={scale * 0.95} variant={VARIANTS[i % VARIANTS.length]} />
        </group>
      ))}
      {route.trees.map(([x, z, scale], i) => (
        <ParkTree key={`ring-${i}`} position={[x, 0, z]} scale={scale} variant={VARIANTS[(i + 1) % VARIANTS.length]} />
      ))}
      {ASSET_FLOWER_BEDS.filter(([, z]) => z < 13.5).map(([x, z, w, d], i) => (
        <FlowerBed key={`flower-${i}`} position={[x, 0, z]} width={w} depth={d} />
      ))}
      <FishPond position={[8.9, 0, -5.9]} scale={1.45} timeSeconds={tick} />
    </group>
  );
}
