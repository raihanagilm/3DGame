import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { MiniCyclops } from "../original-assets/monsters/minions/MiniCyclops";

export const route: MapRoute = {
  id: "wilayah-gua-mata-luar", name: "Gua Mata Satu - Bagian Luar",
  width: 40, depth: 40, maxMB: 1.5,
  centerX: 200, centerZ: 0,
  groundColor: 0x6b5a73, groundKind: "region",
  trees: [],
  surround: "wilayah",
  blurb: "Bagian luar Gua Mata Satu. Anak buah penjaga wilayah berkeliaran di sini; gerbang bagian dalam terbuka setelah mereka dikalahkan atau misi wilayah selesai.",
};

export function MapStaticAssets({ monsters, registerMonster, tick }: MapStaticAssetsProps) {
  return (
    <group>
      {monsters.filter((m) => !m.boss && m.kind === "cyclops").map((monster) => (
        <group key={monster.id} ref={registerMonster(`monster:${monster.id}`)} position={[monster.x, monster.y, monster.z]} rotation={[0, monster.rotationY, 0]} scale={1.05}>
          <MiniCyclops animPhase={monster.phase + tick} />
        </group>
      ))}
    </group>
  );
}
