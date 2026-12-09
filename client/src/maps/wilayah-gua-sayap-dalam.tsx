import type { MapRoute, MapStaticAssetsProps } from "./routeTypes";
import { BatMonster } from "../original-assets/monsters/BatMonster";

export const route: MapRoute = {
  id: "wilayah-gua-sayap-dalam", name: "Gua Seribu Sayap - Bagian Dalam",
  width: 25, depth: 25, maxMB: 1,
  centerX: 245, centerZ: 0,
  groundColor: 0x4b4257, groundKind: "region",
  trees: [],
  surround: "wilayah",
  blurb: "Bagian dalam Gua Seribu Sayap, arena penjaga wilayah. Boss dilawan lewat mini game khasnya, bukan senjata.",
};

export function MapStaticAssets({ monsters, registerMonster, tick }: MapStaticAssetsProps) {
  return (
    <group>
      {monsters.filter((m) => m.boss && m.kind === "bat").map((monster) => (
        <group key={monster.id} ref={registerMonster(`monster:${monster.id}`)} position={[monster.x, monster.y, monster.z]} rotation={[0, monster.rotationY, 0]} scale={2.15}>
          <BatMonster animPhase={monster.phase + tick} />
        </group>
      ))}
    </group>
  );
}
