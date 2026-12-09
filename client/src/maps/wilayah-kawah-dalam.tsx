import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { FireMonster } from "../original-assets/monsters/FireMonster";

export const route: MapRoute = {
  id: "wilayah-kawah-dalam", name: "Kawah Tanah Merah - Bagian Dalam",
  width: 25, depth: 25, maxMB: 1,
  centerX: 275, centerZ: 0,
  groundColor: 0x8a4a35, groundKind: "region",
  trees: [],
  surround: "wilayah",
  blurb: "Bagian dalam Kawah Tanah Merah, arena penjaga wilayah. Boss dilawan lewat mini game khasnya, bukan senjata.",
};

export function MapStaticAssets({ monsters, registerMonster, tick }: MapStaticAssetsProps) {
  return (
    <group>
      {monsters.filter((m) => m.boss && m.kind === "fire").map((monster) => (
        <group key={monster.id} ref={registerMonster(`monster:${monster.id}`)} position={[monster.x, monster.y, monster.z]} rotation={[0, monster.rotationY, 0]} scale={2.15}>
          <FireMonster animPhase={monster.phase + tick} />
        </group>
      ))}
    </group>
  );
}
