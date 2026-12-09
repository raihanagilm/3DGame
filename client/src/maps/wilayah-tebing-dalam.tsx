import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { GolemMonster } from "../original-assets/monsters/GolemMonster";

export const route: MapRoute = {
  id: "wilayah-tebing-dalam", name: "Tebing Batu Karang - Bagian Dalam",
  width: 25, depth: 25, maxMB: 1,
  centerX: 185, centerZ: 0,
  groundColor: 0x8a7a68, groundKind: "region",
  trees: [],
  surround: "wilayah",
  blurb: "Bagian dalam Tebing Batu Karang, arena penjaga wilayah. Boss dilawan lewat mini game khasnya, bukan senjata.",
};

export function MapStaticAssets({ monsters, registerMonster, tick }: MapStaticAssetsProps) {
  return (
    <group>
      {monsters.filter((m) => m.boss && m.kind === "golem").map((monster) => (
        <group key={monster.id} ref={registerMonster(`monster:${monster.id}`)} position={[monster.x, monster.y, monster.z]} rotation={[0, monster.rotationY, 0]} scale={2.15}>
          <GolemMonster animPhase={monster.phase + tick} />
        </group>
      ))}
    </group>
  );
}
