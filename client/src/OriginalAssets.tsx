import { memo, useCallback, useEffect, useRef, useState } from "react";
import { createRoot, extend } from "@react-three/fiber";
import * as THREE from "three";
import {
  assetBridge,
  ASSET_FLOWER_BEDS,
  BACKGROUND_TREES,
  TAMAN_BENCHES,
  type AssetTransform,
} from "./assetBridge";
import {
  Alfamart,
  ApotekKita,
  Barbershop,
  Indomaret,
  KonterPulsa,
  LaundryExpress,
  TokoKelontong,
  WartegBahari,
  WarungBakso,
  WarungMadura,
} from "./original-assets/assets/buildings";
import {
  Bima,
  BuClara,
  BuRatna,
  Dimas,
  KakekTono,
  Kevin,
  Nadia,
  NenekAminah,
  PakBudi,
  PakHendra,
  Putri,
  Sari,
} from "./original-assets/assets/characters";
import {
  AbangBakso,
  Apoteker,
  IbuWarteg,
  KapsterBarber,
  KasirAlfamart,
  KasirIndomaret,
  PemilikKelontong,
  PenjagaKonter,
  PenjagaMadura,
  PetugasLaundry,
} from "./original-assets/assets/characters/workers";
import {
  BarbershopInterior,
  IndomaretInterior,
  WartegInterior,
} from "./original-assets/assets/interiors";
import { RollingHills, SkyDome } from "./original-assets/assets/landscape";
import {
  CityPark,
  FishPond,
  FlowerBed,
  ParkBench,
  ParkBird,
  ParkTree,
} from "./original-assets/assets/nature";
import {
  AsphaltRoad,
  KanstinCurb,
  StreetLamp,
} from "./original-assets/assets/street/StreetElements";
import { RakaCharacter } from "./original-assets/components/RakaCharacter";
import { Chicken, Cow, Duck, Goat } from "./original-assets/livestock";
import {
  BatMonster,
  CyclopsMonster,
  FireMonster,
  GolemMonster,
  MiniBat,
  MiniCyclops,
  MiniFire,
  MiniGolem,
  MiniSlime,
  SlimeMonster,
} from "./original-assets/monsters";

// R3F v9: daftarkan katalog THREE agar JSX aset asli
// (<sphereGeometry>, <meshStandardMaterial>, dst.) dikenali.
extend(THREE as never);

type PersonComponent = React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}>;

const PEOPLE: Array<{
  id: string;
  Component: PersonComponent;
  position: [number, number, number];
  rotationY: number;
}> = [
  { id: "kakek", Component: KakekTono, position: [2.75, 0, 0.75], rotationY: -0.7 },
  { id: "nadia", Component: Nadia, position: [8.2, 0, 0.2], rotationY: 0 },
  { id: "nenek", Component: NenekAminah, position: [-7.95, 0.35, -3.15], rotationY: 0.35 },
  { id: "kevin", Component: Kevin, position: [3.6, 0, -2.2], rotationY: -0.9 },
  { id: "bima", Component: Bima, position: [1.15, 0, 23], rotationY: 0 },
  { id: "sari", Component: Sari, position: [-1.85, 0, 23], rotationY: 0 },
  { id: "budi", Component: PakBudi, position: [-12.15, 0, 16.2], rotationY: Math.PI / 2 },
  { id: "ratna", Component: BuRatna, position: [-12.15, 0, 20.8], rotationY: Math.PI / 2 },
  { id: "dimas", Component: Dimas, position: [-12.15, 0, 25.4], rotationY: Math.PI / 2 },
  { id: "putri", Component: Putri, position: [-12.15, 0, 30], rotationY: Math.PI / 2 },
  { id: "hendra", Component: PakHendra, position: [14.2, 0, 23.55], rotationY: -Math.PI / 2 },
  { id: "clara", Component: BuClara, position: [14.2, 0, 22.45], rotationY: -Math.PI / 2 },
  { id: "herman", Component: PenjagaMadura, position: [-33.95, 0, 41.5], rotationY: 0 },
  { id: "jaya", Component: PemilikKelontong, position: [-26.75, 0, 41.5], rotationY: 0 },
  { id: "yuni", Component: IbuWarteg, position: [81.15, 0, -2.95], rotationY: 0 },
  { id: "slamet", Component: AbangBakso, position: [-12.35, 0, 41.5], rotationY: 0 },
  { id: "ardi", Component: KapsterBarber, position: [98.85, 0, -1.15], rotationY: -0.5 },
  { id: "dewi", Component: PetugasLaundry, position: [2.05, 0, 41.5], rotationY: 0 },
  { id: "riko", Component: PenjagaKonter, position: [9.25, 0, 41.5], rotationY: 0 },
  { id: "maya", Component: Apoteker, position: [16.45, 0, 41.5], rotationY: 0 },
  { id: "rina", Component: KasirIndomaret, position: [109.27, 0, -2.65], rotationY: 0 },
  { id: "fajar", Component: KasirAlfamart, position: [30.85, 0, 41.5], rotationY: 0 },
];

const SHOP_COMPONENTS = [
  WarungMadura,
  TokoKelontong,
  WartegBahari,
  WarungBakso,
  Barbershop,
  LaundryExpress,
  KonterPulsa,
  ApotekKita,
  Indomaret,
  Alfamart,
];


const TREE_VARIANTS = ["round", "ketapang", "pine"] as const;

function zoneForPoint(x: number, z: number): string {
  if (z < 13.5) return "kebun";
  if (z < 36.8) return x > 10.5 ? "rumah-sultan" : "taman-rumah-warga";
  return x < 0 ? "jalan-barat" : "jalan-timur";
}

function personZone(id: string, x: number, z: number): string {
  if (id === "yuni") return "interior-warteg";
  if (id === "ardi") return "interior-barbershop";
  if (id === "rina") return "interior-indomaret";
  return zoneForPoint(x, z);
}

type OccluderBox = { x: number; z: number; halfW: number; halfD: number };
type RegisterOccluder = (id: string, box: OccluderBox) => (group: THREE.Group | null) => void;

const StaticAssets = memo(function StaticAssets({
  zones,
  registerOccluder,
}: {
  zones: string[];
  registerOccluder: RegisterOccluder;
}) {
  const has = (zone: string) => zones.includes(zone);
  return (
    <group>
      {(has("kebun") || has("taman-rumah-warga")) && (
        <group position={[0, -0.55, -43]} scale={[1.35, 1, 1.05]}>
          <RollingHills />
        </group>
      )}

      {BACKGROUND_TREES.filter(([x, z]) => has(zoneForPoint(x, z))).map(([x, z, scale], i) => (
        <group
          key={`tree-${i}`}
          ref={registerOccluder(`tree-${i}`, {
            x, z, halfW: 1.55 * scale, halfD: 1.55 * scale,
          })}
        >
          <ParkTree
            position={[x, 0, z]}
            scale={scale * 0.95}
            variant={TREE_VARIANTS[i % TREE_VARIANTS.length]}
          />
        </group>
      ))}

      {ASSET_FLOWER_BEDS.filter(([x, z]) => has(zoneForPoint(x, z))).map(([x, z, w, d], i) => (
        <FlowerBed key={`flower-${i}`} position={[x, 0, z]} width={w} depth={d} />
      ))}
      {has("taman-rumah-warga") && (
        <CityPark position={[-1, 0, 32.5]} birdAnimPhase={0.4} />
      )}

      {has("taman-rumah-warga") && TAMAN_BENCHES.map(([x = 0, z = 0, rotationY = 0], i) => (
        <group key={`bench-${i}`} position={[x, 0, z]} rotation={[0, rotationY, 0]} scale={1.25}>
          <ParkBench />
        </group>
      ))}

      {has("taman-rumah-warga") && (
        <>
          <ParkBird position={[-0.35, 0.72, 19.9]} rotationY={0.6} wingFlap={0.12} color="#38BDF8" />
          <ParkBird position={[2.6, 0.72, 25.6]} rotationY={-0.8} wingFlap={0.12} color="#F59E0B" />
        </>
      )}

      {SHOP_COMPONENTS.map((Shop, i) => {
        if (!has(i < 5 ? "jalan-barat" : "jalan-timur")) return null;
        const cx = -32.4 + i * 7.2;
        return (
          <group key={`shop-${i}`}>
            <group
              ref={registerOccluder(`shop-${i}`, { x: cx, z: 39.2, halfW: 2.35, halfD: 2.15 })}
              position={[cx, 0, 39.2]}
              scale={1.45}
            >
              <Shop />
            </group>
            {i < SHOP_COMPONENTS.length - 1 && i !== 5 && (
              <ParkTree
                position={[cx + 3.6, 0, 40.7]}
                scale={0.42}
                variant={TREE_VARIANTS[i % TREE_VARIANTS.length]}
              />
            )}
          </group>
        );
      })}

      {has("jalan-barat") && (
        <group position={[-20, 0, 0]}>
          <AsphaltRoad z={45.4} width={40} depth={4.8} />
          <KanstinCurb z={42.95} length={40} />
          <KanstinCurb z={47.85} length={40} />
        </group>
      )}
      {has("jalan-timur") && (
        <group position={[20, 0, 0]}>
          <AsphaltRoad z={45.4} width={40} depth={4.8} />
          <KanstinCurb z={42.95} length={40} />
          <KanstinCurb z={47.85} length={40} />
        </group>
      )}
      {[-28.8, -14.4, 0, 14.4, 28.8]
        .filter((x) => has(x < 0 ? "jalan-barat" : "jalan-timur"))
        .map((x) => (
          <StreetLamp key={`lamp-${x}`} position={[x, 0, 48.35]} rotationY={Math.PI} />
        ))}

      {has("interior-warteg") && (
        <group position={[80, 0, 0]} scale={1.12}>
          <WartegInterior />
        </group>
      )}
      {has("interior-barbershop") && (
        <group position={[96, 0, 0]} scale={1.25}>
          <BarbershopInterior />
        </group>
      )}
      {has("interior-indomaret") && (
        <group position={[112, 0, 0]} scale={0.88}>
          <IndomaretInterior />
        </group>
      )}
    </group>
  );
});

function applyTransform(group: THREE.Group | undefined, transform: AssetTransform) {
  if (!group) return;
  group.position.set(transform.x, transform.y, transform.z);
  group.rotation.y = transform.rotationY;
  group.visible = transform.visible;
}

const PeopleAssets = memo(function PeopleAssets({
  zones,
  register,
}: {
  zones: string[];
  register: (id: string) => (group: THREE.Group | null) => void;
}) {
  return (
    <>
      {PEOPLE.filter(({ id, position }) => {
        const current = assetBridge.people[id];
        const x = current ? current.x : position[0];
        const z = current ? current.z : position[2];
        return zones.includes(personZone(id, x, z));
      }).map(({ id, Component, position, rotationY }) => (
        <group key={id} ref={register(`person:${id}`)} position={position} rotation={[0, rotationY, 0]}>
          <Component wavePhase={0} />
        </group>
      ))}
    </>
  );
}, (prev, next) => prev.zones.join("|") === next.zones.join("|") && prev.register === next.register);

export function OriginalAssets() {
  const groupsRef = useRef(new Map<string, THREE.Group>());
  const skyRef = useRef<THREE.Group>(null);
  const lastTickRef = useRef(0);
  const [tick, setTick] = useState(0);
  const [animalsVersion, setAnimalsVersion] = useState(assetBridge.animalsVersion);
  const [zonesVersion, setZonesVersion] = useState(assetBridge.zonesVersion);

  const register = useCallback((id: string) => (group: THREE.Group | null) => {
    if (group) groupsRef.current.set(id, group);
    else groupsRef.current.delete(id);
  }, []);

  type OccluderEntry = {
    box: OccluderBox;
    fade: number;
    mats: Array<{ m: THREE.Material; opacity: number; transparent: boolean }>;
  };
  const occludersRef = useRef(new Map<string, OccluderEntry>());
  const registerOccluder = useCallback<RegisterOccluder>((id, box) => (group) => {
    if (!group) {
      occludersRef.current.delete(id);
      return;
    }
    const mats: OccluderEntry["mats"] = [];
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.material) {
        const cloned = (mesh.material as THREE.Material).clone();
        mesh.material = cloned;
        mats.push({ m: cloned, opacity: cloned.opacity, transparent: cloned.transparent });
      }
    });
    occludersRef.current.set(id, { box, fade: 1, mats });
  }, []);
  const lastSyncTimeRef = useRef(0);

  useEffect(() => {
    const sync = () => {
      for (const person of PEOPLE) {
        const transform = assetBridge.people[person.id];
        if (transform) applyTransform(groupsRef.current.get(`person:${person.id}`), transform);
      }
      applyTransform(groupsRef.current.get("player"), assetBridge.player);
      for (const animal of assetBridge.animals) {
        applyTransform(groupsRef.current.get(`animal:${animal.id}`), animal);
      }
      for (const monster of assetBridge.monsters) {
        applyTransform(groupsRef.current.get(`monster:${monster.id}`), monster);
      }
      if (skyRef.current) {
        skyRef.current.position.set(assetBridge.player.x, 0, assetBridge.player.z);
      }
      /* Bangunan/pohon yang menutupi Raka/NPC dibuat semi-transparan. */
      const dtSync = Math.min(0.05, Math.max(0, assetBridge.time - lastSyncTimeRef.current));
      lastSyncTimeRef.current = assetBridge.time;
      for (const occ of occludersRef.current.values()) {
        const blocked = assetBridge.occluderTargets.some(
          (t) =>
            Math.abs(t.x - occ.box.x) < occ.box.halfW - 0.1 &&
            t.z < occ.box.z + occ.box.halfD - 0.15 &&
            t.z > occ.box.z - occ.box.halfD - 2.8,
        );
        const target = blocked ? 0.3 : 1;
        occ.fade += (target - occ.fade) * Math.min(1, dtSync * 7);
        if (Math.abs(occ.fade - target) < 0.01) occ.fade = target;
        for (const entry of occ.mats) {
          entry.m.opacity = entry.opacity * occ.fade;
          entry.m.transparent = occ.fade < 0.98 || entry.transparent;
          entry.m.depthWrite = occ.fade > 0.9;
        }
      }
      if (assetBridge.animalsVersion !== animalsVersion) {
        setAnimalsVersion(assetBridge.animalsVersion);
      }
      if (assetBridge.zonesVersion !== zonesVersion) {
        setZonesVersion(assetBridge.zonesVersion);
      }
      if (assetBridge.time - lastTickRef.current >= 1 / 6) {
        lastTickRef.current = assetBridge.time;
        setTick(assetBridge.time);
      }
    };
    assetBridge.sync = sync;
    sync();
    return () => {
      if (assetBridge.sync === sync) assetBridge.sync = null;
    };
  }, [animalsVersion, zonesVersion]);

  const player = assetBridge.player;
  const swing = Math.sin(player.walkPhase) * 0.42 * Math.pow(player.speedRatio, 0.7);
  const actionSwing =
    player.actionAnim > 0 ? Math.sin((1 - player.actionAnim) * Math.PI) * -1.15 : 0;

  return (
    <group>
      <group ref={skyRef}>
        <SkyDome timeSeconds={tick} />
      </group>
      <StaticAssets zones={assetBridge.activeZones} registerOccluder={registerOccluder} />
      {assetBridge.activeZones.includes("kebun") && (
        <FishPond position={[8.9, 0, -5.9]} scale={1.45} timeSeconds={tick} />
      )}
      {assetBridge.activeZones.includes("taman-rumah-warga") && (
        <FishPond position={[-5.5, 0, 18.5]} scale={0.88} timeSeconds={tick} />
      )}

      <PeopleAssets zones={assetBridge.activeZones} register={register} />

      <group ref={register("player")} position={[player.x, player.y, player.z]} rotation={[0, player.rotationY, 0]}>
        <RakaCharacter
          pose={{
            position: [0, 0, 0],
            scale: [1.02, 1.02, 1.02],
            bodySpinY: 0,
            bodyTiltX: 0.045 * player.speedRatio,
            headTiltX: 0,
            headTiltZ: Math.sin(player.walkPhase) * 0.025 * player.speedRatio,
            leftArmZ: -0.16,
            rightArmZ: 0.16,
            leftArmX: -swing * 0.8,
            rightArmX: swing * 0.8 + actionSwing,
            leftLegX: swing,
            rightLegX: -swing,
            thrusterIntensity: 0,
            celebrationProgress: 0,
            isHappy: false,
          }}
        />
      </group>

      {(assetBridge.activeZones.includes("kebun") ? assetBridge.animals : []).map((animal) => {
        const variant =
          animal.variant === "anak" ? "child" : animal.variant === "jantan" ? "male" : "female";
        const phase = animal.phase + tick * 0.35;
        const scale = animal.kind === "sapi" ? 0.95 : animal.kind === "kambing" ? 1.05 : 1.15;
        return (
          <group
            key={`${animalsVersion}-${animal.id}`}
            ref={register(`animal:${animal.id}`)}
            position={[animal.x, animal.y, animal.z]}
            rotation={[0, animal.rotationY, 0]}
            scale={scale}
          >
            {animal.kind === "ayam" && <Chicken variant={variant} animPhase={phase} />}
            {animal.kind === "bebek" && <Duck variant={variant} animPhase={phase} />}
            {animal.kind === "kambing" && <Goat variant={variant} animPhase={phase} />}
            {animal.kind === "sapi" && <Cow variant={variant} animPhase={phase} />}
          </group>
        );
      })}

      {assetBridge.monsters.filter((monster) => {
        const regionId = monster.id.split(":")[0] ?? "";
        return assetBridge.activeZones.includes(
          `wilayah-${regionId}-${monster.boss ? "dalam" : "luar"}`,
        );
      }).map((monster) => {
        const phase = monster.phase + tick;
        const scale = monster.boss ? 2.15 : 1.05;
        return (
          <group
            key={monster.id}
            ref={register(`monster:${monster.id}`)}
            position={[monster.x, monster.y, monster.z]}
            rotation={[0, monster.rotationY, 0]}
            scale={scale}
          >
            {monster.boss && monster.kind === "slime" && <SlimeMonster animPhase={phase} />}
            {monster.boss && monster.kind === "golem" && <GolemMonster animPhase={phase} />}
            {monster.boss && monster.kind === "cyclops" && <CyclopsMonster animPhase={phase} />}
            {monster.boss && monster.kind === "bat" && <BatMonster animPhase={phase} />}
            {monster.boss && monster.kind === "fire" && <FireMonster animPhase={phase} />}
            {!monster.boss && monster.kind === "slime" && <MiniSlime animPhase={phase} />}
            {!monster.boss && monster.kind === "golem" && <MiniGolem animPhase={phase} />}
            {!monster.boss && monster.kind === "cyclops" && <MiniCyclops animPhase={phase} />}
            {!monster.boss && monster.kind === "bat" && <MiniBat animPhase={phase} />}
            {!monster.boss && monster.kind === "fire" && <MiniFire animPhase={phase} />}
          </group>
        );
      })}
    </group>
  );
}

export function mountOriginalAssets(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
) {
  const root = createRoot(renderer.domElement);
  void root
    .configure({
      gl: renderer,
      scene,
      camera,
      frameloop: "never",
      size: { width: window.innerWidth, height: window.innerHeight, top: 0, left: 0 },
      dpr: [1, 1.5],
      shadows: true,
    })
    .then(() => {
      root.render(<OriginalAssets />);
    });
  return {
    unmount: () => root.unmount(),
  };
}
