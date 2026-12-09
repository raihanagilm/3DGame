import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { WarungMadura } from "../original-assets/assets/buildings/WarungMadura";
import { TokoKelontong } from "../original-assets/assets/buildings/TokoKelontong";
import { WartegBahari } from "../original-assets/assets/buildings/WartegBahari";
import { WarungBakso } from "../original-assets/assets/buildings/WarungBakso";
import { Barbershop } from "../original-assets/assets/buildings/Barbershop";
import { LaundryExpress } from "../original-assets/assets/buildings/LaundryExpress";
import { KonterPulsa } from "../original-assets/assets/buildings/KonterPulsa";
import { ApotekKita } from "../original-assets/assets/buildings/ApotekKita";
import { Indomaret } from "../original-assets/assets/buildings/Indomaret";
import { Alfamart } from "../original-assets/assets/buildings/Alfamart";
import { ParkTree } from "../original-assets/assets/nature/ParkTree";
import { AsphaltRoad, KanstinCurb, StreetLamp } from "../original-assets/assets/street/StreetElements";
import { BACKGROUND_TREES } from "../assetBridge";

export const route: MapRoute = {
  id: "jalan", name: "Jalan Kampung",
  width: 100, depth: 30, maxMB: 3,
  centerX: 0, centerZ: 46,
  groundColor: 0x6fae4a, groundKind: "grass",
  trees: [[-44, 52, 1.2], [44, 52, 1.2], [-44, 40, 1.1], [44, 40, 1.1]],
  surround: "jalan",
  blurb: "Deretan sepuluh toko kampung di sepanjang jalan raya, dengan Gerbang Kampung dan halte di ujung timur. Masuk ke Warteg, Barbershop, atau Indomaret lewat pintunya. Ke utara lewat celah toko kembali ke Kampung Tengah.",
};

const SHOP_COMPONENTS = [WarungMadura, TokoKelontong, WartegBahari, WarungBakso, Barbershop, LaundryExpress, KonterPulsa, ApotekKita, Indomaret, Alfamart];
const VARIANTS = ["round", "ketapang", "pine"] as const;

export function MapStaticAssets({ registerOccluder }: MapStaticAssetsProps) {
  const trees = BACKGROUND_TREES.filter(([, z]) => z >= 36.8);
  return (
    <group>
      {trees.map(([x, z, scale], i) => (
        <group key={`tree-${i}`} ref={registerOccluder(`tree-jalan-${i}`, { x, z, halfW: 1.55 * scale, halfD: 1.55 * scale })}>
          <ParkTree position={[x, 0, z]} scale={scale * 0.95} variant={VARIANTS[i % VARIANTS.length]} />
        </group>
      ))}
      {route.trees.map(([x, z, scale], i) => (
        <ParkTree key={`ring-${i}`} position={[x, 0, z]} scale={scale} variant={VARIANTS[(i + 1) % VARIANTS.length]} />
      ))}
      {SHOP_COMPONENTS.map((Shop, i) => {
        const cx = -32.4 + i * 7.2;
        return (
          <group key={`shop-${i}`}>
            <group ref={registerOccluder(`shop-${i}`, { x: cx, z: 39.2, halfW: 2.35, halfD: 2.15 })} position={[cx, 0, 39.2]} scale={1.45}>
              <Shop />
            </group>
            {i < SHOP_COMPONENTS.length - 1 && i !== 5 && (
              <ParkTree position={[cx + 3.6, 0, 40.7]} scale={0.42} variant={VARIANTS[i % VARIANTS.length]} />
            )}
          </group>
        );
      })}
      <group position={[-20, 0, 0]}>
        <AsphaltRoad z={45.4} width={40} depth={4.8} />
        <KanstinCurb z={42.95} length={40} />
        <KanstinCurb z={47.85} length={40} />
      </group>
      <group position={[20, 0, 0]}>
        <AsphaltRoad z={45.4} width={40} depth={4.8} />
        <KanstinCurb z={42.95} length={40} />
        <KanstinCurb z={47.85} length={40} />
      </group>
      {[-28.8, -14.4, 0, 14.4, 28.8].map((x) => (
        <StreetLamp key={`lamp-${x}`} position={[x, 0, 48.35]} rotationY={Math.PI} />
      ))}
    </group>
  );
}
