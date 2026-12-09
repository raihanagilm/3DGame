import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { MiniFire } from "../original-assets/monsters/minions/MiniFire";

export const route: MapRoute = {
  id: "wilayah-kawah-luar", name: "Kawah Tanah Merah - Bagian Luar",
  width: 40, depth: 40, maxMB: 1.5,
  centerX: 260, centerZ: 0,
  groundColor: 0x8a4a35, groundKind: "region",
  trees: [],
  surround: "wilayah",
  blurb: "Bagian luar Kawah Tanah Merah. Anak buah penjaga wilayah berkeliaran di sini; gerbang bagian dalam terbuka setelah mereka dikalahkan atau misi wilayah selesai.",
};

export function MapStaticAssets({ monsters, registerMonster, tick }: MapStaticAssetsProps) {
  return (
    <group>
      {monsters.filter((m) => !m.boss && m.kind === "fire").map((monster) => (
        <group key={monster.id} ref={registerMonster(`monster:${monster.id}`)} position={[monster.x, monster.y, monster.z]} rotation={[0, monster.rotationY, 0]} scale={1.05}>
          <MiniFire animPhase={monster.phase + tick} />
        </group>
      ))}
    </group>
  );
}
