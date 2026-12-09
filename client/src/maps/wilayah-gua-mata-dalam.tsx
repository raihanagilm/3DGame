import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { CyclopsMonster } from "../original-assets/monsters/CyclopsMonster";

export const route: MapRoute = {
  id: "wilayah-gua-mata-dalam", name: "Gua Mata Satu - Bagian Dalam",
  width: 25, depth: 25, maxMB: 1,
  centerX: 215, centerZ: 0,
  groundColor: 0x6b5a73, groundKind: "region",
  trees: [],
  surround: "wilayah",
  blurb: "Bagian dalam Gua Mata Satu, arena penjaga wilayah. Boss dilawan lewat mini game khasnya, bukan senjata.",
};

export function MapStaticAssets({ monsters, registerMonster, tick }: MapStaticAssetsProps) {
  return (
    <group>
      {monsters.filter((m) => m.boss && m.kind === "cyclops").map((monster) => (
        <group key={monster.id} ref={registerMonster(`monster:${monster.id}`)} position={[monster.x, monster.y, monster.z]} rotation={[0, monster.rotationY, 0]} scale={2.15}>
          <CyclopsMonster animPhase={monster.phase + tick} />
        </group>
      ))}
    </group>
  );
}
