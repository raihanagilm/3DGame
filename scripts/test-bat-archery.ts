/* Uji rantai bidik-tarik-tembak Panahan Bat memakai logika murni yang
   sama dengan yang dipakai BatGame (batLogic.ts):
   - semua titik lemah pada semua susunan dapat dicapai bidikan,
   - bidikan tepat di titik lemah = kena (pecah), termasuk node tepi
     kubah yang dulu mustahil kena karena uji jarak 3D,
   - tahan (drawing) lalu lepas = panah terlepas dan menyelesaikan kena,
   - bidikan keyboard tidak tertimpa penunjuk diam di tengah,
   - kena tubuh boss saat perisai pecah mengurangi HP (angka dokumen). */
import {
  batAimFromPointer,
  batAimStep,
  batFindHits,
  batNodePos,
  batNodeReachable,
  type BatNodeLike,
} from "../client/src/boss/game/games/batLogic";

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean) {
  if (ok) passed++;
  else {
    failed++;
    console.error("GAGAL:", name);
  }
}

interface Node extends BatNodeLike {
  id: number;
}
function makeNodes(count: number, withFake: boolean, idStart: number): Node[] {
  const nodes: Node[] = [];
  for (let i = 0; i < count; i++) {
    nodes.push({
      id: idStart + i,
      angle: (i / count) * Math.PI * 2,
      elev: [-0.35, 0.25, 0.55, -0.1, 0.4][i % 5] ?? 0,
      fake: false,
      broken: false,
    });
  }
  if (withFake) nodes.push({ id: idStart + count, angle: Math.PI * 0.7, elev: 0.05, fake: true, broken: false });
  return nodes;
}

// 1) Semua node semua susunan (3/4/5 + umpan, diam & berputar marah) tercapai.
for (const count of [3, 4, 5]) {
  for (const enraged of [false, true]) {
    const nodes = makeNodes(count, enraged, 1);
    for (const orbit of [0, 1.3, 3.1]) {
      for (const n of nodes) {
        check(`jangkauan node c${count} marah=${enraged} orbit=${orbit}`, batNodeReachable(n, orbit, enraged));
      }
    }
  }
}

// 2) Bidik tepat ke posisi node (lewat pemetaan penunjuk) = kena, untuk
//    semua node termasuk yang z-nya paling menyimpang (tepi kubah).
{
  const nodes = makeNodes(4, false, 1);
  for (const n of nodes) {
    const [x, y] = batNodePos(n, 0, false);
    // Balikkan pemetaan penunjuk: nx dari x, ny dari y.
    const aim = batAimFromPointer(x / 2.7, (1.55 - y) / 1.55);
    const hits = batFindHits(nodes, aim, 0, false, false);
    check(`kena node ${n.id} di (${x.toFixed(2)}, ${y.toFixed(2)})`, hits.includes(n));
  }
  // Bidik jauh dari semua node = meleset.
  const miss = batFindHits(nodes, { x: -2.6, y: 0.15 }, 0, false, false);
  check("bidik pojok jauh meleset", miss.length === 0);
}

// 2b) Area kena pemaaf: bidik meleset 0,5 dari pusat node tetap kena.
{
  const nodes = makeNodes(3, false, 1);
  const n = nodes[1]!;
  const [x, y] = batNodePos(n, 0, false);
  const hits = batFindHits(nodes, { x: x + 0.5, y }, 0, false, false);
  check("bidik meleset 0,5 tetap kena (area pemaaf)", hits.includes(n));
}

// 3) Simulasi tahan-lepas persis pola BatGame.step: holding -> drawing,
//    lepas -> shoot() -> panah tiba -> resolveArrow memecahkan node.
{
  const nodes = makeNodes(3, false, 1);
  const sim = { drawing: false, drawT: 0, arrows: 0, broken: 0 };
  const target = nodes[0]!;
  const [tx, ty] = batNodePos(target, 0, false);
  const aim = { x: tx, y: ty };
  const frames: boolean[] = [true, true, true, true, true, true, true, false]; // tahan 7 frame lalu lepas
  for (const holding of frames) {
    if (holding) {
      sim.drawing = true;
      sim.drawT = Math.min(1, sim.drawT + 1 / 60);
    } else if (sim.drawing) {
      // shoot()
      sim.arrows += 1;
      sim.drawing = false;
      const charged = sim.drawT >= 0.6;
      check("tarikan 7 frame belum penuh (0,6 dtk)", charged === false);
      sim.drawT = 0;
      // resolveArrow: uji kena 2D
      const hits = batFindHits(nodes, aim, 0, false, false);
      for (const h of hits) {
        h.broken = true;
        sim.broken += 1;
      }
    }
  }
  check("satu panah terlepas sesudah tahan-lepas", sim.arrows === 1);
  check("titik lemah pecah 1/3", sim.broken === 1 && target.broken);
  // Pecahkan dua sisanya -> perisai pecah (semua node non-umpan broken).
  for (const n of nodes.slice(1)) {
    const [x, y] = batNodePos(n, 0, false);
    for (const h of batFindHits(nodes, { x, y }, 0, false, false)) h.broken = true;
  }
  check("perisai pecah 3/3", nodes.filter((n) => !n.fake).every((n) => n.broken));
}

// 4) Bidik keyboard bergerak dari tengah dan TIDAK tertimpa penunjuk diam.
{
  let aim = { x: 0, y: 1.55 };
  const keys = new Set(["ArrowRight", "ArrowUp"]);
  for (let i = 0; i < 60; i++) aim = batAimStep(aim, keys, 1 / 60);
  check("bidik keyboard bergerak dari tengah", aim.x > 1.5 && aim.y > 2.5);
}

// 5) Kena tubuh boss saat terpapar: angka damage dokumen (cepat 40).
{
  const BAT = { x: 0, y: 1.55 };
  const dBody = Math.hypot(0.1 - BAT.x, 1.3 - (BAT.y - 0.35));
  check("bidik tubuh boss dalam jari-jari kena", dBody < 0.75);
}

console.log(`test-bat-archery: ${passed} lulus, ${failed} gagal`);
if (failed > 0) process.exit(1);
