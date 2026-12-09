import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { SlimeMonster } from "../original-assets/monsters/SlimeMonster";

export const route: MapRoute = {
  id: "wilayah-rawa-dalam", name: "Rawa Lendir - Bagian Dalam",
  width: 25, depth: 25, maxMB: 1,
  centerX: 155, centerZ: 0,
  groundColor: 0x4d7c59, groundKind: "region",
  trees: [],
  surround: "wilayah",
  blurb: "Bagian dalam Rawa Lendir, arena penjaga wilayah. Boss dilawan lewat mini game khasnya, bukan senjata.",
};

export function MapStaticAssets({ monsters, registerMonster, tick }: MapStaticAssetsProps) {
  return (
    <group>
      {monsters.filter((m) => m.boss && m.kind === "slime").map((monster) => (
        <group key={monster.id} ref={registerMonster(`monster:${monster.id}`)} position={[monster.x, monster.y, monster.z]} rotation={[0, monster.rotationY, 0]} scale={2.15}>
          <SlimeMonster animPhase={monster.phase + tick} />
        </group>
      ))}
    </group>
  );
}
