import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { RollingHills } from "../original-assets/assets/landscape/RollingHills";
import { ParkTree } from "../original-assets/assets/nature/ParkTree";
import { FlowerBed } from "../original-assets/assets/nature/FlowerBed";
import { FishPond } from "../original-assets/assets/nature/FishPond";
import { CityPark } from "../original-assets/assets/nature/CityPark";
import { ParkBench } from "../original-assets/assets/nature/ParkBench";
import { ParkBird } from "../original-assets/assets/nature/ParkBird";
import { BACKGROUND_TREES, ASSET_FLOWER_BEDS, TAMAN_BENCHES } from "../assetBridge";

export const route: MapRoute = {
  id: "taman", name: "Kampung Tengah",
  width: 70, depth: 50, maxMB: 2.5,
  centerX: -2, centerZ: 25,
  groundColor: 0x6fae4a, groundKind: "grass",
  trees: [[-30, 8, 1.3], [-30, 25, 1.2], [-30, 42, 1.3], [26, 10, 1.2], [24, 40, 1.25], [-20, 44, 1.2], [28, 25, 1.3]],
  surround: "kampung",
  blurb: "Taman Kampung dan deretan Rumah Warga. Warga berkumpul di plaza, papan pengumuman ada di dekat bangku taman. Ke selatan lewat celah toko menuju Jalan Kampung, ke timur gerbang Kawasan Sultan, ke utara kembali ke Kebun Kakek.",
};

const VARIANTS = ["round", "ketapang", "pine"] as const;
const inTaman = (x: number, z: number) => z >= 13.5 && z < 36.8 && x <= 10.5;

export function MapStaticAssets({ registerOccluder, tick }: MapStaticAssetsProps) {
  const trees = BACKGROUND_TREES.filter(([x, z]) => inTaman(x, z));
  return (
    <group>
      <group position={[0, -0.55, -43]} scale={[1.35, 1, 1.05]}>
        <RollingHills />
      </group>
      {trees.map(([x, z, scale], i) => (
        <group key={`tree-${i}`} ref={registerOccluder(`tree-taman-${i}`, { x, z, halfW: 1.55 * scale, halfD: 1.55 * scale })}>
          <ParkTree position={[x, 0, z]} scale={scale * 0.95} variant={VARIANTS[i % VARIANTS.length]} />
        </group>
      ))}
      {route.trees.map(([x, z, scale], i) => (
        <ParkTree key={`ring-${i}`} position={[x, 0, z]} scale={scale} variant={VARIANTS[(i + 2) % VARIANTS.length]} />
      ))}
      {ASSET_FLOWER_BEDS.filter(([x, z]) => inTaman(x, z)).map(([x, z, w, d], i) => (
        <FlowerBed key={`flower-${i}`} position={[x, 0, z]} width={w} depth={d} />
      ))}
      <CityPark position={[-1, 0, 32.5]} birdAnimPhase={0.4} />
      {TAMAN_BENCHES.map(([x = 0, z = 0, rotationY = 0], i) => (
        <group key={`bench-${i}`} position={[x, 0, z]} rotation={[0, rotationY, 0]} scale={1.25}>
          <ParkBench />
        </group>
      ))}
      <ParkBird position={[-0.35, 0.72, 19.9]} rotationY={0.6} wingFlap={0.12} color="#38BDF8" />
      <ParkBird position={[2.6, 0.72, 25.6]} rotationY={-0.8} wingFlap={0.12} color="#F59E0B" />
      <FishPond position={[-5.5, 0, 18.5]} scale={0.88} timeSeconds={tick} />
    </group>
  );
}
