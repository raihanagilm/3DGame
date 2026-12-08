/* Uji struktural (kode & CSS) untuk:
   A. Perbaikan modal Mini Games: portal ke <body>, lapisan .modal-top
      (z 200) di atas .front-screen Mode Select (z 60) dan .overlay
      biasa (z 45); menu tersuspensi (pointer-events none + canvas);
      fokus masuk dialog + perangkap Tab + Esc.
   B. Standar baru mini game: POV orang pertama di kelima game (tanpa
      RakaPlayerRig), HUD tanpa tombol panah/AKSI, anti-zoom mobile. */
import { readFileSync } from "node:fs";

const root = new URL("../client/src/", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
let passed = 0;
let failed = 0;
const check = (name, ok) => {
  if (ok) passed++;
  else {
    failed++;
    console.error("GAGAL:", name);
  }
};

const app = read("App.tsx");
const css = read("theme.css");
const zOf = (sel) => {
  const m = css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{[^}]*z-index:\\s*(\\d+)"));
  return m ? Number(m[1]) : null;
};

// --- A. Modal ---
check("MiniGamesScreen memakai createPortal ke document.body", (app.match(/createPortal\(/g) ?? []).length >= 3 && app.includes("document.body"));
check("daftar & hasil Mini Games memakai kelas modal-top", (app.match(/overlay modal-top/g) ?? []).length >= 2);
check("z modal-top (200) > front-screen (60)", (zOf(".overlay.modal-top") ?? 0) > (zOf(".front-screen") ?? 999));
check("z modal-top (200) > overlay biasa (45)", (zOf(".overlay.modal-top") ?? 0) > (zOf(".overlay") ?? 999));
check("menu tersuspensi: kelas suspended mematikan pointer-events", css.includes(".front-screen.suspended { pointer-events: none !important; }"));
check("canvas menu ikut mati saat tersuspensi", css.includes(".front-screen.suspended canvas { pointer-events: none !important; }"));
check("MainMenu menerima navSuspended -> kelas suspended", app.includes('navSuspended ? " suspended"'));
check("arena mini game dari menu juga lewat portal", app.includes('mode="bebas"') && app.indexOf("createPortal(") < app.indexOf('mode="bebas"'));
check("fokus masuk dialog (panel.focus)", app.includes("panel.focus()"));
check("perangkap Tab di dalam dialog", app.includes('e.key !== "Tab"') && app.includes("focusables"));
check("Esc menutup dialog Mini Games", app.includes('if (e.key === "Escape")'));
check("dialog aria-modal", app.includes('aria-modal="true"'));

// --- B. POV + HUD + anti-zoom ---
const games = ["SlimeGame", "GolemGame", "BatGame", "FireGame"];
for (const g of games) {
  const src = read(`boss/game/games/${g}.tsx`);
  check(`${g}: memakai FpCamera (POV orang pertama)`, src.includes("FpCamera"));
  check(`${g}: memakai CameraWeapon`, src.includes("CameraWeapon"));
  check(`${g}: badan Raka TIDAK dirender`, !src.includes("RakaPlayerRig"));
}
{
  // PENGECUALIAN Cyclops: orang ketiga — Raka sebadan tampil berlari,
  // kamera mengikuti dari belakang-atas, tanpa senjata ruang kamera.
  const src = read("boss/game/games/CyclopsGame.tsx");
  check("Cyclops: orang ketiga (RakaPlayerRig tampil)", src.includes("RakaPlayerRig"));
  check("Cyclops: kamera pengikut belakang-atas", src.includes("RAKA_Z + 3.6"));
  check("Cyclops: tanpa CameraWeapon", !src.includes("CameraWeapon"));
  const bg = read("boss/assets/backgrounds/cyclops/CaveCorridorBackground.tsx");
  check("Cyclops: koridor tanpa bidang transparan melintang", !bg.includes("LightShaft") && !bg.includes("MistSheets"));
  check("Cyclops: dekor segmen identik (guliran mulus)", bg.includes("segmentIndex={0}"));
}
const hud = read("boss/game/Hud.tsx");
check("HUD tanpa blok tombol sentuh", !hud.includes("hud-touch") && !hud.includes("touch-btn"));
check("HUD tanpa tombol AKSI", !/>AKSI</.test(hud));
check("HUD tanpa tombol panah (◀▲▼ hilang; ▶ hanya ikon lanjut pada tombol jeda)", !hud.includes("◀") && !hud.includes("▲") && !hud.includes("▼"));
check("HUD: Keluar pindah ke menu jeda (tidak ada tombol Keluar di HUD)", !hud.includes(">Keluar<") && !hud.includes("Keluar\n"));
check("HUD ada ikon jeda kecil", hud.includes("hud-pause"));
const shell = read("boss/game/GameShell.tsx");
check("GameShell anti-zoom: gesturestart dicegah", shell.includes("gesturestart"));
check("GameShell anti-zoom: cubit dicegah", shell.includes("e.touches.length > 1"));
check("GameShell anti-zoom: ketuk ganda dicegah", shell.includes("lastTouchEnd"));
check("CSS arena touch-action none", css.includes("touch-action: none"));
check("CSS HUD melayang di atas arena (position absolute)", css.includes(".boss-minigame .hud {\n    position: absolute"));
check("CSS canvas memenuhi layar", css.includes(".boss-minigame .game-canvas { position: absolute; inset: 0"));
const hooks = read("boss/game/hooks.ts");
const gesture = read("boss/game/gesture.ts");
check("kontrol gestur: usap -> kejadian panah (classifyGesture)", gesture.includes("'ArrowRight'") && gesture.includes("'ArrowLeft'") && gesture.includes("classifyGesture"));
check("kontrol gestur: ketuk -> Tap", gesture.includes("'Tap'"));
check("kontrol gestur: ketuk 2x -> Special", hooks.includes("'Special'"));
check("kontrol gestur: diikat di window (andal di atas canvas)", hooks.includes("window.addEventListener('pointerdown'") && hooks.includes("window.addEventListener('pointerup'"));
const idx = readFileSync(new URL("../client/index.html", import.meta.url), "utf8");
check("viewport terkunci (maximum-scale + user-scalable=no)", idx.includes("maximum-scale=1") && idx.includes("user-scalable=no"));

// --- C. Perbaikan Slime dari coba langsung Raihan (22:56) ---
const slime = read("boss/game/games/SlimeGame.tsx");
const bubble = read("boss/assets/minigames/slime/SlimeBubble.tsx");
const shellSrc = read("boss/game/GameShell.tsx");
check("Slime: boss dimundurkan (BOSS_Z -2.7)", slime.includes("const BOSS_Z = -2.7"));
check("Slime: arena 3 jalur (LANE_X)", slime.includes("const LANE_X = [-1.5, 0, 1.5]"));
check("Slime: maksimal 2 dari 3 jalur terisi (selalu ada jalur aman)", slime.includes("? 2 : 1") && slime.includes("slice(0, laneCount)"));
check("Slime: pindah jalur dari usap/panah", slime.includes("drainEvents(input.current, ['ArrowLeft', 'KeyA'])"));
check("Slime: sabit berayun besar + idle sway + goyang jalur", slime.includes("laneSway") && slime.includes("idleBob") && slime.includes("slashArc * 1.6"));
check("Slime: gelembung normal diperkecil 0.21", bubble.includes("? 0.36 : 0.21"));
check("Slime: sabit mungil di pojok (scale 1.02)", slime.includes("scale={1.02}"));
check("Slime: FOV dilebarkan 56", shellSrc.includes("fov: 56"));

{
  // Golem: POV dari atas + Power-Up ramah (arahan Raihan 23:11).
  const golem = read("boss/game/games/GolemGame.tsx");
  check("Golem: kamera tinggi dari atas (y 6.2)", golem.includes("6.2, 4.2"));
  check("Golem: golem dibiarkan tidak menghukum hati", !golem.includes("melempar batu tebing"));
  check("Golem: meleset tidak menghapus Power-Up", !golem.includes("if (mode === 'cerita') sim.core.power = 0"));
  check("Golem: Power-Up bertambah tetap +20", golem.includes("sim.core.power + 20"));
  const slimeG = read("boss/game/games/SlimeGame.tsx");
  check("Slime: Power-Up tidak terhapus saat terkena/meleset", !slimeG.includes("sim.core.power = 0"));
}

{
  // Tanpa batas waktu sesi (arahan Raihan 23:15): selesai hanya dari
  // HP boss (cerita) atau hati habis / pohon hangus (bebas).
  for (const g of ["SlimeGame", "GolemGame", "CyclopsGame", "BatGame", "FireGame"]) {
    const src = read(`boss/game/games/${g}.tsx`);
    check(`${g}: tidak ada batas waktu sesi`, !/timeLimit|TIME_LIMIT|elapsed\s*>|t\s*>\s*\d{2,}/.test(src));
    check(`${g}: bebas berakhir hanya saat hati habis`, src.includes("sim.core.hearts <= 0"));
  }
  const golem = read("boss/game/games/GolemGame.tsx");
  check("Golem: Bintang Power-Up ada", golem.includes("kind: 'star'") && golem.includes("goldT = 10"));
  check("Golem: Palu Emas x2 + palu berubah emas", golem.includes("golden={sim.goldT > 0}") && golem.includes("? 2 : 1"));
}

console.log(`test-modal-dan-pov: ${passed} lulus, ${failed} gagal`);
if (failed > 0) process.exit(1);
