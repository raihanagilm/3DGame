import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { MiniSlime } from "../original-assets/monsters/minions/MiniSlime";

export const route: MapRoute = {
  id: "wilayah-rawa-luar", name: "Rawa Lendir - Bagian Luar",
  width: 40, depth: 40, maxMB: 1.5,
  centerX: 140, centerZ: 0,
  groundColor: 0x4d7c59, groundKind: "region",
  trees: [],
  surround: "wilayah",
  blurb: "Bagian luar Rawa Lendir. Anak buah penjaga wilayah berkeliaran di sini; gerbang bagian dalam terbuka setelah mereka dikalahkan atau misi wilayah selesai.",
};

export function MapStaticAssets({ monsters, registerMonster, tick }: MapStaticAssetsProps) {
  return (
    <group>
      {monsters.filter((m) => !m.boss && m.kind === "slime").map((monster) => (
        <group key={monster.id} ref={registerMonster(`monster:${monster.id}`)} position={[monster.x, monster.y, monster.z]} rotation={[0, monster.rotationY, 0]} scale={1.05}>
          <MiniSlime animPhase={monster.phase + tick} />
        </group>
      ))}
    </group>
  );
}
