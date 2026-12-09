import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { createRoot, extend } from "@react-three/fiber";
import * as THREE from "three";
import {
assetBridge,
type AssetTransform,
} from "./assetBridge";
import { getMapModule } from "./maps/loadMap";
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
applyAnimalPose,
applyPersonPose,
createAnimalAnimBlend,
createPersonAnimBlend,
type AnimalAnimBlend,
type PersonAnimBlend,
} from "./characterAnimation";
import { SkyDome } from "./original-assets/assets/landscape/SkyDome";
import { RakaCharacter } from "./original-assets/components/RakaCharacter";
import { Chicken, Cow, Duck, Goat } from "./original-assets/livestock";

/* Tiap map adalah modul/scene terpisah di registri statis; hanya
 * komponen map aktif yang dipasang dan dirender pada satu waktu.
 * Tidak ada dynamic import blob (tidak didukung Muse Spaces). */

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
  { id: "nenek", Component: NenekAminah, position: [-8.75, 0.35, -3.2], rotationY: 0.35 },
  { id: "kevin", Component: Kevin, position: [3.6, 0, -2.2], rotationY: -0.9 },
  { id: "bima", Component: Bima, position: [1.15, 0, 23], rotationY: 0 },
  { id: "sari", Component: Sari, position: [-1.85, 0, 23], rotationY: 0 },
  { id: "budi", Component: PakBudi, position: [-12.15, 0, 16.2], rotationY: Math.PI / 2 },
  { id: "ratna", Component: BuRatna, position: [-12.15, 0, 20.8], rotationY: Math.PI / 2 },
  { id: "dimas", Component: Dimas, position: [-12.15, 0, 25.4], rotationY: Math.PI / 2 },
  { id: "putri", Component: Putri, position: [-12.15, 0, 30], rotationY: Math.PI / 2 },
  { id: "hendra", Component: PakHendra, position: [14.9, 0, 25.4], rotationY: -Math.PI / 2 },
  { id: "clara", Component: BuClara, position: [15.1, 0, 19.9], rotationY: -Math.PI / 2 },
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


/* Map pemilik tiap karakter: hanya karakter milik map aktif yang
 * dipasang ke scene. Karakter map lain dilepas sepenuhnya (unmount),
 * bukan disembunyikan, jadi tidak ada sisa badan yang bocor. */
function personMap(id: string, x: number, z: number): string {
  if (id === "yuni") return "interior-warteg";
  if (id === "ardi") return "interior-barbershop";
  if (id === "rina") return "interior-indomaret";
  if (x > 60 && x < 72) return "interior-warteg";
  if (x >= 88 && x < 104) return "interior-barbershop";
  if (x >= 104 && x < 120) return "interior-indomaret";
  if (x >= 120 && x < 136) return "interior-rumah-kakek";
  if (z < 13.5) return "kebun";
  if (z < 36.8) return x > 10.5 ? "rumah-sultan" : "taman";
  return "jalan";
}

type OccluderBox = { x: number; z: number; halfW: number; halfD: number };
type RegisterOccluder = (id: string, box: OccluderBox) => (group: THREE.Group | null) => void;

function applyTransform(group: THREE.Group | undefined, transform: AssetTransform) {
  if (!group) return;
  group.position.set(transform.x, transform.y, transform.z);
  group.rotation.y = transform.rotationY;
  group.visible = transform.visible;
}

const PeopleAssets = memo(function PeopleAssets({
  activeMap,
  register,
}: {
  activeMap: string;
  register: (id: string) => (group: THREE.Group | null) => void;
}) {
  const visiblePeople = PEOPLE.filter(({ id, position }) => {
        const current = assetBridge.people[id];
        if (current && !current.visible) return false;
        const x = current ? current.x : position[0];
        const z = current ? current.z : position[2];
        return personMap(id, x, z) === activeMap;
      });
  assetBridge.mountedPeople = visiblePeople.map((person) => person.id);
  return (
    <>
      {visiblePeople.map(({ id, Component, position, rotationY }) => (
        <group key={id} ref={register(`person:${id}`)} position={position} rotation={[0, rotationY, 0]}>
          <group name="anim-body">
            <Component wavePhase={0} />
          </group>
        </group>
      ))}
    </>
  );
}); /* tanpa memo-compare: filter map dievaluasi tiap render agar
 * karakter berpindah map (jadwal Nadia) langsung lepas/pasang. */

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
  const personAnimRef = useRef(new Map<string, PersonAnimBlend>());
  const animalAnimRef = useRef(new Map<string, AnimalAnimBlend>());
  const playerAnimRef = useRef(createPersonAnimBlend());

  useEffect(() => {
    const sync = () => {
      const dtSync = Math.min(0.05, Math.max(0, assetBridge.time - lastSyncTimeRef.current));
      lastSyncTimeRef.current = assetBridge.time;
      for (const person of PEOPLE) {
        const transform = assetBridge.people[person.id];
        const group = groupsRef.current.get(`person:${person.id}`);
        if (transform) {
          applyTransform(group, transform);
          let blend = personAnimRef.current.get(person.id);
          if (!blend) {
            blend = createPersonAnimBlend();
            personAnimRef.current.set(person.id, blend);
          }
          applyPersonPose(blend, group, transform.animation, assetBridge.time, dtSync);
        }
      }
      applyTransform(groupsRef.current.get("player"), assetBridge.player);
      applyPersonPose(
        playerAnimRef.current,
        groupsRef.current.get("player"),
        {
          mode: assetBridge.player.speedRatio > 0.03 ? "walk" : "idle",
          phase: assetBridge.player.walkPhase,
          speedRatio: assetBridge.player.speedRatio,
          turnLean: assetBridge.player.turnLean,
          seed: 2.7,
          talkAmount: 0,
          workAmount: 0,
          style: "villager",
          workKind: "none",
        },
        assetBridge.time,
        dtSync,
        assetBridge.player.actionAnim,
      );
      for (const animal of assetBridge.animals) {
        const group = groupsRef.current.get(`animal:${animal.id}`);
        applyTransform(group, animal);
        let blend = animalAnimRef.current.get(animal.id);
        if (!blend) {
          blend = createAnimalAnimBlend();
          animalAnimRef.current.set(animal.id, blend);
        }
        applyAnimalPose(blend, group, animal, assetBridge.time, dtSync);
      }
      for (const monster of assetBridge.monsters) {
        applyTransform(groupsRef.current.get(`monster:${monster.id}`), monster);
      }
      if (skyRef.current) {
        skyRef.current.position.set(assetBridge.player.x, 0, assetBridge.player.z);
      }
      /* Bangunan/pohon yang menutupi Raka/NPC dibuat semi-transparan. */
      for (const occ of occludersRef.current.values()) {
        const blocked = assetBridge.occluderTargets.some(
          (t) =>
            Math.abs(t.x - occ.box.x) < occ.box.halfW - 0.1 &&
            t.z < occ.box.z - occ.box.halfD + 0.9 &&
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
      {(() => {
        const MapAssets = getMapModule(assetBridge.activeMap).MapStaticAssets;
        return (
          <MapAssets
            key={assetBridge.activeMap}
            registerOccluder={registerOccluder}
            tick={tick}
            monsters={assetBridge.monsters}
            registerMonster={register}
          />
        );
      })()}

      <PeopleAssets activeMap={assetBridge.activeMap} register={register} />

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

      {(assetBridge.activeMap === "kebun" ? assetBridge.animals : []).map((animal) => {
        const variant =
          animal.variant === "anak" ? "child" : animal.variant === "jantan" ? "male" : "female";
        const phase = 0; /* pose hewan digerakkan langsung tiap frame */
        const scale = animal.kind === "sapi" ? 0.95 : animal.kind === "kambing" ? 1.05 : 1.15;
        return (
          <group
            key={`${animalsVersion}-${animal.id}`}
            ref={register(`animal:${animal.id}`)}
            position={[animal.x, animal.y, animal.z]}
            rotation={[0, animal.rotationY, 0]}
            scale={scale}
          >
            <group name="anim-body">
              {animal.kind === "ayam" && <Chicken variant={variant} animPhase={phase} />}
              {animal.kind === "bebek" && <Duck variant={variant} animPhase={phase} />}
              {animal.kind === "kambing" && <Goat variant={variant} animPhase={phase} />}
              {animal.kind === "sapi" && <Cow variant={variant} animPhase={phase} />}
            </group>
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
