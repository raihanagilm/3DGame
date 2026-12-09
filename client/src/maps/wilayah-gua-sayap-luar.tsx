import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { MiniBat } from "../original-assets/monsters/minions/MiniBat";

export const route: MapRoute = {
  id: "wilayah-gua-sayap-luar", name: "Gua Seribu Sayap - Bagian Luar",
  width: 40, depth: 40, maxMB: 1.5,
  centerX: 230, centerZ: 0,
  groundColor: 0x4b4257, groundKind: "region",
  trees: [],
  surround: "wilayah",
  blurb: "Bagian luar Gua Seribu Sayap. Anak buah penjaga wilayah berkeliaran di sini; gerbang bagian dalam terbuka setelah mereka dikalahkan atau misi wilayah selesai.",
};

export function MapStaticAssets({ monsters, registerMonster, tick }: MapStaticAssetsProps) {
  return (
    <group>
      {monsters.filter((m) => !m.boss && m.kind === "bat").map((monster) => (
        <group key={monster.id} ref={registerMonster(`monster:${monster.id}`)} position={[monster.x, monster.y, monster.z]} rotation={[0, monster.rotationY, 0]} scale={1.05}>
          <MiniBat animPhase={monster.phase + tick} />
        </group>
      ))}
    </group>
  );
}
