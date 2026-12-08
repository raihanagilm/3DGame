// Uji logika inti mini-game Kebun Raka (jalankan: bun run scripts/test-game-logic.ts)
import {
  createBoss,
  createCore,
  createScore,
  damageBoss,
  hitRaka,
  isDefeated,
  isEnraged,
  bossVisualState,
  addPower,
  consumeSpecial,
  scoreSuccess,
  scoreResetStreak,
  comboMultiplier,
  starsForScore,
  waveScale,
  waveUsesEnrageGimmicks,
  makePk,
  gameConfig,
} from '../src/game/engine';
import { GameStore } from '../src/game/store';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) {
    passed += 1;
    console.log(`  LULUS  ${name}`);
  } else {
    failed += 1;
    console.log(`  GAGAL  ${name}`);
  }
}

console.log('== Boss & Enrage (Bagian 1-2) ==');
{
  const boss = createBoss(gameConfig('slime').bossMaxHp); // 600
  check('HP awal Slime 600', boss.hp === 600);
  damageBoss(boss, 10); // pecah gelembung
  check('Pecah gelembung -10 HP -> 590', boss.hp === 590);
  damageBoss(boss, 55); // pantulan gel
  check('Pantulan gel -55 HP -> 535', boss.hp === 535);
  check('Belum enrage di atas 50%', !isEnraged(boss));
  damageBoss(boss, 235);
  check('HP tepat 300 = 50%', boss.hp === 300);
  check('Enrage aktif pada HP <= 50%', isEnraged(boss));
  check('State visual enraged', bossVisualState(boss, {}) === 'enraged');
  damageBoss(boss, 180);
  damageBoss(boss, 120); // jurus spesial
  check('HP mencapai 0', boss.hp === 0 && isDefeated(boss));
  check('Menang -> boss friendly (pulih)', bossVisualState(boss, {}) === 'friendly');
  check('Damage berlebih tidak membuat HP negatif', damageBoss(boss, 50) === 0 && boss.hp === 0);
}
{
  const golem = createBoss(gameConfig('golem').bossMaxHp);
  check('HP Golem 850', golem.hp === 850);
  damageBoss(golem, 65);
  check('Bonk cepat -65', golem.hp === 785);
  damageBoss(golem, 120);
  check('Charged Bonk -120', golem.hp === 665);
  check('HP Cyclops 1000', gameConfig('cyclops').bossMaxHp === 1000);
  check('HP Bat 750', gameConfig('bat').bossMaxHp === 750);
  check('HP Fire 1200', gameConfig('fire').bossMaxHp === 1200);
}

console.log('== Hati Raka & kebal 1,2 detik ==');
{
  const core = createCore();
  check('Mulai 5 hati', core.hearts === 5);
  check('Kena serangan pertama -1', hitRaka(core, 10) && core.hearts === 4);
  check('Kebal: serangan 0,5 dtk kemudian ditolak', !hitRaka(core, 10.5) && core.hearts === 4);
  check('Kebal: serangan 1,19 dtk kemudian ditolak', !hitRaka(core, 11.19) && core.hearts === 4);
  check('Sesudah 1,2 dtk bisa kena lagi', hitRaka(core, 11.21) && core.hearts === 3);
  addPower(core, 40);
  addPower(core, 80);
  check('Bar power-up mentok 100%', core.power === 100);
  check('Jurus spesial terpakai -> power 0', consumeSpecial(core) && core.power === 0);
  check('Jurus spesial tidak bisa dipakai dua kali', !consumeSpecial(core));
}

console.log('== Skor & kombo mode bebas ==');
{
  const s = createScore();
  check('Pengali awal x1', comboMultiplier(s.streak) === 1);
  for (let i = 0; i < 4; i++) scoreSuccess(s, 10);
  check('4 sukses beruntun -> skor 40, pengali naik x2', s.score === 40 && comboMultiplier(s.streak) === 2);
  scoreSuccess(s, 10);
  check('Sukses ke-5 bernilai 20 (x2)', s.score === 60);
  for (let i = 0; i < 11; i++) scoreSuccess(s, 10);
  check('Pengali maksimum x5', comboMultiplier(s.streak) === 5);
  scoreResetStreak(s);
  check('Kena serangan -> kombo reset x1', s.streak === 0 && comboMultiplier(s.streak) === 1);
  check('Bintang: 0 di bawah ambang', starsForScore(100, [1200, 3000, 6000]) === 0);
  check('Bintang: 1', starsForScore(1200, [1200, 3000, 6000]) === 1);
  check('Bintang: 2', starsForScore(3500, [1200, 3000, 6000]) === 2);
  check('Bintang: 3', starsForScore(6000, [1200, 3000, 6000]) === 3);
}

console.log('== Gelombang mode bebas ==');
{
  const w1 = waveScale(1);
  const w5 = waveScale(5);
  const w10 = waveScale(10);
  check('Gelombang 1 = kecepatan dasar', w1.speed === 1 && w1.spawnFactor === 1);
  check('Kecepatan naik tiap gelombang', w5.speed > w1.speed && w10.speed > w5.speed);
  check('Spawn makin padat (faktor turun, lantai 0,45)', w10.spawnFactor < w5.spawnFactor && w10.spawnFactor >= 0.45);
  check('Gimmick marah masuk di gelombang tinggi (>=3)', waveUsesEnrageGimmicks(3) && !waveUsesEnrageGimmicks(2));
}

console.log('== Format PK (Bagian 4) ==');
{
  const pk = makePk('wlyh', new Date(2026, 11, 8), () => 0.4102);
  check("PK contoh 'wlyh202612084102'", pk === 'wlyh202612084102');
  check('PK catatan format ctmg + 8 digit tanggal + 4 digit', /^ctmg\d{12}$/.test(makePk('ctmg', new Date(2026, 11, 8), () => 0.9044)));
}

console.log('== Penyimpanan: cerita vs bebas terpisah ==');
{
  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
  };
  const store = new GameStore(storage);
  check('Seed: 5 wilayah terganggu', store.recoveredCount() === 0 && store.data.wilayah_monster.length === 5);
  check('Seed: 4 senjata dimiliki', store.data.senjata_raka.filter((s) => s.sudah_dimiliki).length === 4);

  const winStory = { gameId: 'slime' as const, mode: 'cerita' as const, hasil: 'menang' as const, sisaHati: 3, durasiDetik: 95, skorAkhir: 0, gelombang: 0, bintang: 0, rekorBaru: false };
  store.recordSession({ ...winStory });
  check('Menang cerita -> wilayah pulih', store.statusWilayah('slime') === 'pulih');
  check('Pohon rambutan naik ke tahap 1', store.recoveredCount() === 1);
  check('Jadwal panen terisi sesudah pulih', store.wilayah('slime').waktu_panen_berikutnya !== null);
  check('Catatan cerita tercatat mode cerita', store.data.catatan_minigame.at(-1)?.mode === 'cerita');

  const freeRun = { gameId: 'golem' as const, mode: 'bebas' as const, hasil: 'pingsan' as const, sisaHati: 0, durasiDetik: 240, skorAkhir: 4200, gelombang: 6, bintang: 2, rekorBaru: false };
  const rec = store.recordSession(freeRun);
  check('Sesi bebas menandai rekor baru', rec.mode === 'bebas' && freeRun.rekorBaru === true);
  check('Rekor bebas Golem = 4200', store.bestFreeScore('golem') === 4200);
  check('Mode bebas TIDAK memulihkan wilayah', store.statusWilayah('golem') === 'terganggu');
  check('Mode bebas TIDAK mengubah pohon', store.recoveredCount() === 1);

  const freeRun2 = { ...freeRun, skorAkhir: 1000, gelombang: 3, rekorBaru: false };
  const rec2 = store.recordSession(freeRun2);
  check('Skor lebih kecil tidak menimpa rekor', store.bestFreeScore('golem') === 4200 && freeRun2.rekorBaru === false && rec2.skor_akhir === 1000);

  const store2 = new GameStore(storage);
  check('Data persisten antar instance (localStorage)', store2.bestFreeScore('golem') === 4200 && store2.statusWilayah('slime') === 'pulih');
}

console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
if (failed > 0) process.exit(1);
