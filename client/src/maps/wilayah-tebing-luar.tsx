import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { MiniGolem } from "../original-assets/monsters/minions/MiniGolem";

export const route: MapRoute = {
  id: "wilayah-tebing-luar", name: "Tebing Batu Karang - Bagian Luar",
  width: 40, depth: 40, maxMB: 1.5,
  centerX: 170, centerZ: 0,
  groundColor: 0x8a7a68, groundKind: "region",
  trees: [],
  surround: "wilayah",
  blurb: "Bagian luar Tebing Batu Karang. Anak buah penjaga wilayah berkeliaran di sini; gerbang bagian dalam terbuka setelah mereka dikalahkan atau misi wilayah selesai.",
};

export function MapStaticAssets({ monsters, registerMonster, tick }: MapStaticAssetsProps) {
  return (
    <group>
      {monsters.filter((m) => !m.boss && m.kind === "golem").map((monster) => (
        <group key={monster.id} ref={registerMonster(`monster:${monster.id}`)} position={[monster.x, monster.y, monster.z]} rotation={[0, monster.rotationY, 0]} scale={1.05}>
          <MiniGolem animPhase={monster.phase + tick} />
        </group>
      ))}
    </group>
  );
}
