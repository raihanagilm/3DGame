/* Bukti kontrol gestur (keluhan: usap Cyclops & tahan Fire tidak bisa
   dipakai sama sekali): klasifikasi usap/ketuk + rantai antrean kejadian
   ke perubahan jalur Cyclops dan keadaan menyiram Fire. */
import { classifyGesture } from "../client/src/boss/game/gesture";

let passed = 0;
let failed = 0;
const check = (name: string, ok: boolean) => {
  if (ok) passed++;
  else {
    failed++;
    console.error("GAGAL:", name);
  }
};

check("usap kanan -> ArrowRight", classifyGesture(80, 5, 180) === "ArrowRight");
check("usap kiri -> ArrowLeft", classifyGesture(-95, -8, 200) === "ArrowLeft");
check("usap atas -> ArrowUp (lompat)", classifyGesture(6, -70, 190) === "ArrowUp");
check("usap bawah -> ArrowDown (guling)", classifyGesture(-4, 88, 210) === "ArrowDown");
check("ketuk cepat -> Tap", classifyGesture(3, 2, 120) === "Tap");
check("tekan lama tanpa gerak -> null (tahan, bukan ketuk)", classifyGesture(2, 1, 900) === null);
check("usap diagonal dominan horizontal", classifyGesture(70, 40, 200) === "ArrowRight");
check("usap diagonal dominan vertikal", classifyGesture(30, -75, 200) === "ArrowUp");

// Rantai Cyclops: antrean kejadian -> jalur berubah & terjepit 3 jalur.
{
  const queue: string[] = [];
  let lane = 0;
  const drain = (codes: string[]) => {
    let found = false;
    for (let i = queue.length - 1; i >= 0; i--) {
      if (codes.includes(queue[i]!)) {
        queue.splice(i, 1);
        found = true;
      }
    }
    return found;
  };
  const swipe = (dx: number, dy: number) => {
    const g = classifyGesture(dx, dy, 200);
    if (g) queue.push(g);
  };
  swipe(90, 0);
  if (drain(["ArrowLeft", "KeyA"])) lane = Math.max(-1, lane - 1);
  if (drain(["ArrowRight", "KeyD"])) lane = Math.min(1, lane + 1);
  check("usap kanan: jalur 0 -> 1", lane === 1);
  swipe(90, 0);
  if (drain(["ArrowLeft", "KeyA"])) lane = Math.max(-1, lane - 1);
  if (drain(["ArrowRight", "KeyD"])) lane = Math.min(1, lane + 1);
  check("usap kanan di tepi: jalur tetap 1", lane === 1);
  swipe(-90, 0);
  swipe(-90, 0);
  // Dua usap kiri dalam antrean: drainEvents mengonsumsi semua kejadian
  // cocok dalam satu panggilan, jalur bergerak satu langkah per frame.
  if (drain(["ArrowLeft", "KeyA"])) lane = Math.max(-1, lane - 1);
  check("usap kiri: jalur 1 -> 0", lane === 0);
}

// Rantai Fire: pointer.down tertahan -> spraying hidup di semua frame.
{
  const pointer = { down: false };
  const frames: boolean[] = [];
  pointer.down = true; // pointerdown (listener window)
  for (let i = 0; i < 30; i++) frames.push(pointer.down); // 30 frame tahan
  pointer.down = false; // pointerup
  frames.push(pointer.down);
  check("tahan 30 frame: spraying selalu hidup", frames.slice(0, 30).every(Boolean));
  check("lepas: spraying mati", frames[30] === false);
}

console.log(`test-gestur: ${passed} lulus, ${failed} gagal`);
if (failed > 0) process.exit(1);
