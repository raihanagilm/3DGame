// Angka jarak/kecepatan referensi gameplay (dokumen
// Referensi_Gameplay_Mini_Game_Kebun_Raka.md, diteliti 2026-12-08).
// Yang ditiru hanya gameplay dan jaraknya; semua aset visual tetap aset
// 3D buatan Raihan. Pengecualian keputusan Raihan menang atas referensi:
// tanpa batas waktu sesi, Power-Up ramah, panahan ketuk langsung, dan
// boss (kecuali Golem) diam raksasa di paling belakang.

export const REF = {
  // Slime — Subway Surfers: 3 jalur, boss diam di ujung.
  slime: {
    laneX: [-2.5, 0, 2.5],
    bossDistance: 28, // 26-30 unit dari pemain
    bubbleMaxDiameter: 1.6,
    bubbleTravelStart: 3.75, // 3,5-4 detik gelombang awal
    bubbleTravelMin: 1.6, // menyusut bertahap, tidak pernah di bawah 1,2
    maxDangerLanes: 2, // maks 2 dari 3 jalur per tembakan
    laneChangeSeconds: 0.18, // 0,15-0,2 detik
    fov: 57, // 56-58
  },
  // Golem — Whack-a-Mole: papan 6 lubang, tanpa hukuman karena lambat.
  golem: {
    headUpStart: 1.6, // detik, menyusut ke 0,9 seiring gelombang
    headUpEnd: 0.9,
    spawnIntervalStart: 1.2, // detik, menyusut ke 0,6
    spawnIntervalEnd: 0.6,
    maxHeadsStart: 2, // naik ke 3 dari 6 lubang
    maxHeadsEnd: 4, // 9 lubang: maks 4 kepala bersamaan di gelombang tinggi
    holeSpacing: 2.6, // 2,2-2,6 unit tengah-ke-tengah; kisi 3x3 mengisi bingkai HP
    powerStarUp: 3.25, // Bintang Power-Up menyembul 3-3,5 detik
    powerStarEveryMin: 9, // tiap 9-14 detik
    powerStarEveryMax: 14,
    fov: 56,
  },
  // Bat — Temple Run/Subway: lari gua 3 jalur orang ketiga.
  bat: {
    laneX: [-2.5, 0, 2.5],
    runSpeedStart: 9, // unit/detik
    runSpeedGainPer10s: 0.3,
    runSpeedMax: 16,
    obstacleRowGapMin: 10, // baris rintangan tiap 10-14 unit
    obstacleRowGapMax: 14,
    jumpSeconds: 0.55,
    jumpHeight: 1.6,
    slideSeconds: 0.6,
    swipeBufferSeconds: 0.25,
    bossDistance: 32, // 30-35 unit di ujung gua
    fov: 57,
  },
  // Cyclops — pola Gohma (Zelda): simpul pecah, mata terbuka.
  cyclops: {
    nodeCountMin: 3, // 3-5 simpul mengelilingi mata
    nodeCountMax: 5,
    nodeDiameter: 1.0, // 0,9-1,1 unit
    nodeHitRadiusFactor: 1.4, // radius kena 1,4x visual
    telegraphSeconds: 0.5, // telegraf warna sebelum pola berubah
    eyeOpenSeconds: 5,
    arrowTravelSeconds: 0.15, // 0,12-0,18 detik
    shotCooldownSeconds: 0.35,
    bossDistance: 24, // 22-26 unit
    fov: 56,
  },
  // Fire — Plants vs. Zombies: pertahanan siram 7 rumpun.
  fire: {
    fireballTravelMin: 2.2, // 2,2-2,8 detik, bayangan titik jatuh sejak berangkat
    fireballTravelMax: 2.8,
    douseSeconds: 0.9, // api kecil padam +-0,9 detik semprotan fokus
    burnSeconds: 10, // rumpun hangus dalam 10 detik (dilonggarkan dari 7 agar sempat dipadamkan)
    treeCount: 7,
    treeSpacingMin: 2.5, // antar rumpun 2,5-3 unit
    treeSpacingMax: 3,
    sprayRange: 12,
    bossDistance: 26, // 24-28 unit
    fov: 57,
  },
  // Dunia utama — Stardew Valley: petak dan gerak 8 arah.
  main: {
    tileSize: 1, // petak 1x1 unit
    walkSpeed: 3.2, // unit/detik
    runSpeed: 4.6, // unit/detik
    diagonalFactor: 0.7071,
    interactRadius: 1.6,
  },
} as const;

// Kait verifikasi: angka terpasang bisa dibaca probe/audit dari jendela.
if (typeof window !== 'undefined') {
  (window as unknown as { __kebunRakaReference?: typeof REF }).__kebunRakaReference = REF;
}
