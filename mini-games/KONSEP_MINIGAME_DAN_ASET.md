# Konsep Mini-Game 5 Wilayah Boss & Spesifikasi Aset 3D (Kebun Raka)

Dokumen ini menjadi acuan utama pengembangan mini-game pertarungan boss bagian dalam beserta spesifikasi aset 3D interaktif di proyek `Game/` (Vite + React + TypeScript + `@react-three/fiber`).

---

## 1. Alur Wilayah & Aturan Pertarungan Seragam

Setiap wilayah kekuasaan monster terbagi menjadi **Bagian Luar** (pertarungan biasa melawan anak buah memakai Sabit atau Palu untuk membuka gerbang) dan **Bagian Dalam** (pertarungan melawan Penguasa Wilayah lewat mini-game khusus).

### Aturan Inti Mini-Game Boss
- **Darah Raka (Stamina Tempur):** `5 Hati`. Setiap terkena serangan, jebakan, atau rintangan mengurangi `1 Hati` disertai jeda kebal (*invulnerability*) `1.2 detik`.
- **Kondisi Kalah (Tanpa Kematian):** Jika `5 Hati` Raka habis (atau syarat gagal khusus wilayah terpenuhi), stamina Raka terkuras, layar meredup lembut, dan Raka kembali ke depan pintu masuk Bagian Dalam untuk mencoba lagi kapan saja tanpa penalti kehilangan barang.
- **Kondisi Menang & Pemulihan Ekosistem:** Saat **Darah Boss mencapai `0 HP`**, boss takluk dan berubah ke mode **Bersahabat (`isFriendly = true`)**. Wilayah berubah status menjadi `pulih`, berkontribusi menyembuhkan Pohon Rambutan kampung, dan membuka panen berkala sumber daya khas wilayah tersebut.
- **Bar Power-Up Raka (`0% - 100%`):** Terisi dari aksi kombo yang berhasil di tiap mini-game. Saat `100%`, tombol **Jurus Spesial (`Spasi` / `Q` / Tombol Aksi Utama)** aktif.
- **Ambang Fase Marah Boss (*Enrage Phase*):** Aktif otomatis saat **Darah Boss `<= 50%`**, ditandai perubahan aura visual pada tubuh boss dan aktifnya *gimmick* serangan baru.

---

## 2. Rancangan Detail 5 Mini-Game Boss

### Boss 1: Slime Besar (Rawa Lendir) - *Tebas Gelembung & Pantul Inti Gel*
- **Posisi & Urutan Buka:** Barat daya (hilir kolam ikan), wilayah ke-1 (terbuka sejak awal).
- **Senjata Utama Raka:** **Sabit**.
- **Mekanik Utama:** Slime Besar di tengah kolam rawa memuntahkan **Gelembung Lendir Beracun** (mengambang mendekati Raka) dan **Bola Gel Padat** (melesat cepat). Raka bergerak kiri-kanan di tepi rawa mengayunkan Sabit untuk memecahkan gelembung sebelum menyentuh Raka, serta menebas tepat waktu Bola Gel Padat agar memantul balik menghantam wajah Slime Besar.
- **Darah Boss:** `600 HP` (pecah gelembung biasa mengikis `10 HP` tekanan boss; pantulan Bola Gel Padat memberi `55 HP` damage).
- **Skill Dasar Raka:** *Tebasan Sabit Cepat* (ayunan horizontal kiri/kanan berjangkauan dekat dengan *cooldown* singkat `0.25 detik`).
- **Skill Power-Up Raka (*Tebasan Pusaran Angin Kebun*):** Terisi penuh setelah memecahkan `10` gelembung tanpa meleset. Sabit melepaskan gelombang angin sabit lebar yang langsung memecahkan seluruh gelembung aktif di layar dan menghempaskan peluru gel terkumpul ke Slime Besar (`120 HP` damage).
- **Gimmick & Power-Up Boss (HP `<= 50%`):**
  1. **Gelembung Induk Membelah:** Gelembung raksasa hijau tua yang saat ditebas 1x akan terbelah menjadi `3` gelembung kecil berkecepatan tinggi.
  2. **Gelembung Hitam Berduri:** Mengandung duri kristal racun; tidak boleh ditebas Sabit biasa (jika ditebas melukai Raka `-1 Hati`), harus dihindari atau disapu menggunakan *Tebasan Pusaran Angin*.

### Boss 2: Golem Besar (Tebing Batu Karang) - *Gebuk Kepala Golem (Whack-a-Golem)*
- **Posisi & Urutan Buka:** Utara (belakang bukit kebun), wilayah ke-2.
- **Senjata Utama Raka:** **Palu Kakek**.
- **Mekanik Utama:** Arena pelataran tebing memiliki **6 Lubang Terowongan Batu**. Golem Besar menyelam ke bawah tanah dan menyembulkan kepala/bahunya secara acak dari lubang-lubang tersebut. Raka harus mengarahkan dan memukul kepala Golem dengan Palu Kakek sebelum Golem masuk kembali atau sempat melempar kerikil tebing ke Raka.
- **Darah Boss:** `850 HP` (jika Golem dibiarkan nongol penuh tanpa dipukul hingga waktunya habis, Golem melempar batu `-1 Hati` ke Raka).
- **Skill Dasar Raka:**
  - *Pukul Cepat (Bonk):* Ayunan langsung Palu Kakek ke lubang target (`65 HP` damage).
  - *Pukul Tahan (Charged Bonk):* Tahan `0.6 detik` untuk pukulan berat pemecah pelindung (`120 HP` damage).
- **Skill Power-Up Raka (*Hantaman Gempa Penguras Lubang*):** Aktif setelah `5` pukulan tepat beruntun. Palu Kakek berpijar emas dan menghantam lantai tengah arena; guncangannya **mementalkan Golem keluar penuh dari lubang** dan jatuh terduduk pusing berbintang selama `4 detik`, membuka sesi *free combo* pukulan bertubi-tubi.
- **Gimmick & Power-Up Boss:**
  1. **Umpan Lubang (Sejak Awal):** Dari lubang lain ikut menyembul **Bom Batu Magma Merah** (jika terpukul palu akan meledak `-1 Hati`) serta **Mini Golem** (jika dipukul langsung menambah `+30%` bar Power-Up Raka).
  2. **Helm Kerak Obsidian Berduri (HP `<= 50%`):** Golem kadang muncul memakai helm batu berduri tajam. Pukulan biasa akan mental dan melukai Raka (`-1 Hati`); harus dipecahkan dengan *Charged Bonk* atau ditunggu `1 detik` hingga helm terangkat saat Golem mengejek.
  3. **Tipuan Mengintip (*Fake-Out*, HP `<= 50%`):** Mata oranye Golem mengintip singkat di satu lubang untuk memancing ayunan palu kosong, lalu langsung muncul penuh di lubang sebelahnya.

### Boss 3: Cyclops Besar (Gua Mata Satu) - *Lari Gua 3-Jalur & Lempar Senjata*
- **Posisi & Urutan Buka:** Timur (kaki bukit), wilayah ke-4.
- **Alat Tempur Raka:** **Senjata Lempar Lintasan** (Tombak Bambu, Kapak Batu, Kristal Lempar).
- **Mekanik Utama:** Pelari aksi 3 jalur (*kiri, tengah, kanan*) ala *Subway Surfers* tempur. Raka berlari di lorong gua menghadapi Cyclops Besar yang bergerak mengawal di depan lintasan. Raka berpindah jalur, melompati batu rendah, dan menunduk/berguling di bawah stalaktit gantung sambil **memungut senjata lempar di jalur** untuk dilempar ke tubuh dan mata Cyclops.
- **Darah / Skor Serangan Boss:** `1.000 HP` (lemparan biasa `65 HP`; lemparan sejajar lurus dengan jalur Cyclops mengenai mata satu memberi *Critical Hit* `100 HP`).
- **Skill Dasar Raka:** *Geser Kiri/Kanan, Lompat, Guling Tunduk*, dan *Lempar Senjata* otomatis/tombol aksi saat item senjata terambil.
- **Skill Power-Up Raka (*Lari Kilat & Hujan Tombak Kristal*):** Mengumpulkan `5` Kristal Energi di jalur mengaktifkan lari kebal rintangan selama `5 detik` disertai rentetan lemparan tombak cahaya beruntun ke Cyclops.
- **Gimmick & Power-Up Boss (HP `<= 50%`):**
  1. **Sorot Laser Mata Satu:** Mata Cyclops mengisi daya `1.2 detik` (garis bidik tipis di lantai) lalu menembakkan sinar laser ungu-merah yang mengunci penuh `1` jalur selama `3 detik`.
  2. **Lompatan Runtuhan Stalaktit:** Cyclops melompat berpindah jalur dan mengentak lantai sehingga menjatuhkan stalaktit ganda di dua jalur sekaligus.

### Boss 4: Bat Besar (Gua Seribu Sayap) - *Panahan Pemecah Perisai Titik Lemah*
- **Posisi & Urutan Buka:** Barat (tebing berlubang), wilayah ke-3 (musim hujan awal).
- **Senjata Utama Raka:** **Busur & Anak Panah Kebun**.
- **Mekanik Utama:** Bat Besar terbang melayang dilindungi **Kubah Perisai Ultrasonik** transparan. Pada dinding kubah muncul **3 hingga 4 Titik Lemah Bercahaya**. Raka membidik dan menembak seluruh titik lemah tersebut sampai **perisai pecah berkeping-keping**. Saat perisai pecah, Bat Besar jatuh melayang rendah dalam kondisi pusing (*exposed* `5 detik`) sehingga Raka bisa memanah tubuhnya langsung untuk menguras darah Boss.
- **Darah Boss:** `750 HP` (+ Kubah Perisai yang aktif melindungi HP utama).
- **Skill Dasar Raka:** *Tembak Panah Cepat* dan *Tarikan Penuh (Charged Arrow)* agar panah melesat lurus cepat tanpa jatuh gravitasi.
- **Skill Power-Up Raka (*Tembakan Tiga Panah Kembar*):** Aktif setelah memecahkan satu siklus titik lemah tanpa meleset; melepaskan `3` anak panah menyebar sekaligus untuk menghancurkan beberapa titik lemah dalam sekali bidik atau memberi *burst damage* besar saat perisai pecah.
- **Gimmick & Power-Up Boss:**
  1. **Regenerasi Perisai:** Setelah jendela `5 detik` terbuka selesai, Bat Besar mengepakkan sayap dan **memulihkan kubah perisainya kembali** dengan susunan titik lemah baru.
  2. **Perisai Berputar & Umpan Kelelawar (HP `<= 50%`):** Titik lemah pada perisai yang baru pulih kini **berputar mengelilingi kubah** (meningkat jadi `5` titik), ditemani titik umpan ungu gelap (jika tertembak akan memulihkan `1` titik lemah) serta kiriman kelelawar kecil yang harus ditembak jatuh sebelum menabrak Raka.

### Boss 5: Fire Besar (Kawah Tanah Merah) - *Pertahanan Hutan & Duel Jurus Air*
- **Posisi & Urutan Buka:** Selatan jauh (balik hutan bambu), wilayah ke-5 (terakhir & tersulit).
- **Alat Tempur Raka:** **Gembor Pusaka Bertekanan (Jurus Air)**.
- **Mekanik Utama:** Fire Besar berdiri di bibir kawah dan melontarkan **Bola Api Melengkung** melewati Raka menuju **5 Rumpun Pohon Hutan Bambu** di belakang Raka, sekaligus menyemburkan api langsung ke Raka. Raka menggunakan Jurus Air untuk menembak padam bola api di udara, menyiram pohon yang sempat tersambar api, dan menembak tubuh Fire Besar untuk menguras HP Boss.
- **Darah Boss & Syarat Tambahan:** Boss `1.200 HP` | Ketahanan Hutan `5 Pohon` (Raka kalah jika `5 Hati` Raka habis **atau** ke-5 pohon hutan terbakar hangus).
- **Skill Dasar Raka:** *Peluru Jet Air* (jarak jauh fokus untuk mencegat bola api di udara & melukai Boss) serta *Sapuan Tirai Air* (memadamkan api pada pohon di belakang).
- **Skill Power-Up Raka (*Jurus Ombak Pasang Kebun*):** Terisi penuh dari kombo mencegat bola api di udara. Raka memanggil gelombang air besar dan guyuran hujan singkat yang **memadamkan seluruh pohon terbakar seketika**, membungkus Fire Besar dalam uap tebal (*stun* `4 detik`), dan memangkas `180 HP` Boss.
- **Gimmick & Power-Up Boss (HP `<= 50%`):**
  1. **Mode Overheat & Hujan Meteor Bara:** Mahkota api Boss berubah kuning-putih dan melontarkan `3` bola api sekaligus ke arah pohon yang berbeda.
  2. **Cincin Bara Pelindung:** Boss memutar cincin batu bara menyala di sekeliling tubuhnya yang menyerap tembakan air biasa; Raka harus memadamkan `3` bara cincin tersebut dulu dengan *Peluru Jet Air* sebelum tubuh utama Boss bisa dilukai kembali.

---

## 3. Spesifikasi Katalog Aset 3D & State Props (`Game/src/assets/`)

Seluruh komponen 3D dibangun modular (`< 250` baris/file), tanpa *hardcoded timer* internal, dan dikendalikan lewat prop terstandar (`0.0` sampai `1.0`) agar siap dipakai di *Asset Inspector* maupun *Game Loop* `60 FPS`.

### A. Aset Karakter & 5 Monster Boss (`characters/` & `monsters/`)
- **Raka (`RakaPlayerRig.tsx`):** Mendukung state `actionState` (`idle` | `slash` | `hammerSwing` | `run` | `jump` | `roll` | `throw` | `bowAim` | `waterCast` | `hurt`).
- **5 Boss (`SlimeMonster`, `GolemMonster`, `CyclopsMonster`, `BatMonster`, `FireMonster`):** Diperluas dari aset dasar dengan prop seragam:
  - `combatState`: `'idle' | 'attack' | 'hit' | 'stunned' | 'enraged' | 'friendly'`
  - `emergeProgress` (`0..1`, khusus Golem saat menyembul/terpental dari lubang)
  - `enrageIntensity` (`0..1`, meningkatkan pijar material *emissive* & kecepatan animasi saat HP `<= 50%`)
  - `isFriendly` (`boolean`, mengubah mata galak/taring menjadi ekspresi tenang bersahabat saat wilayah pulih).

### B. Aset Spesifik per Mini-Game (`minigames/`)

| Wilayah / Folder | Komponen Aset 3D | State Props Interaktif Utama |
|---|---|---|
| **1. Rawa Lendir** (`minigames/slime/`) | `RakaSickle.tsx` (Sabit), `SlimeBubble.tsx` (Biasa/Induk/Berduri), `SlimeGelBall.tsx`, `WindSlashWave.tsx`, `SwampArenaStage.tsx` | `variant: 'normal' \| 'mother' \| 'spiked'`, `growth (0..1)`, `popProgress (0..1)`, `slashArc (0..1)`, `isDeflected` |
| **2. Tebing Karang** (`minigames/golem/`) | `GrandpaHammer.tsx` (Palu Kakek), `RockBurrowHole.tsx` (Lubang Tebing), `SpikedObsidianHelmet.tsx`, `MagmaBombDecoy.tsx`, `QuakeShockwaveRing.tsx` | `chargeLevel (0..1)`, `swingProgress (0..1)`, `occupant: 'none' \| 'golem' \| 'helmetGolem' \| 'miniGolem' \| 'bomb'`, `helmetCracked`, `stunStarsPhase` |
| **3. Gua Mata Satu** (`minigames/cyclops/`) | `CaveLaneSegment.tsx` (3-Jalur Tileable), `CaveStalactite.tsx`, `LaneBoulder.tsx`, `ThrowableWeapon.tsx` (Tombak/Kapak/Kristal), `CyclopsEyeLaser.tsx` | `laneIndex (-1 \| 0 \| 1)`, `weaponType: 'spear' \| 'axe' \| 'crystal'`, `laserCharge (0..1)`, `laserActive`, `spinPhase` |
| **4. Gua Seribu Sayap** (`minigames/bat/`) | `GardenBow.tsx`, `ArrowProjectile.tsx` (Tunggal/Tiga Kembar), `UltrasonicShieldDome.tsx`, `ShieldWeakNode.tsx`, `CaveArcheryStage.tsx` | `drawTension (0..1)`, `shieldIntegrity (0..1)`, `shatterProgress (0..1)`, `orbitAngle`, `isFakeDecoy`, `nodeBroken` |
| **5. Kawah Merah** (`minigames/fire/`) | `WaterCasterCan.tsx` (Gembor Jurus Air), `WaterJetStream.tsx`, `TidalWaveWall.tsx`, `FireballMeteor.tsx`, `BambooTreeCluster.tsx`, `EmberOrbitRing.tsx` | `burnStage: 'healthy' \| 'burning' \| 'charred'`, `waterPressure (0..1)`, `overheatMode`, `emberCount (0..3)`, `steamBurst (0..1)` |

### C. Aset 5 Sumber Daya Khas / Panen Wilayah Pulih (`resources/`)
- `SlimeGelItem.tsx` (**Gel Slime**), `CoreStoneItem.tsx` (**Batu Inti**), `EyeCrystalItem.tsx` (**Kristal Mata**), `GuanoItem.tsx` (**Guano**), `EternalEmberItem.tsx` (**Bara Abadi**), ditambah `RambutanTree.tsx` (`healthStage: 0..5` sesuai jumlah wilayah yang sudah pulih).

---

## 4. Konsep Antarmuka HUD, Penyimpanan Data & Arsitektur `Game/`

### Prinsip UI & HUD (Light Mode & Anti-Slop)
- **HUD Tempur Bersih:** Menggunakan permukaan terang `#FFFFFF` / `#F8FAFC` pada panel informasi utama dan indikator teks murni dengan bobot tipografi tegas serta ikon vektor satu warna (tanpa *pill/badge* latar warna pastel, tanpa efek *neon sci-fi*, dan tanpa *spinner* mentah; transisi muat aset memakai *skeleton* berdimensi presisi).
- **Telegraphing 3D Langsung di Arena:** Informasi kritis (jalur laser Cyclops, pijar merah Bom Magma Golem, retakan perisai Bat, dan asap pohon terbakar Fire) divisualisasikan langsung pada objek 3D agar mata pemain tetap fokus ke aksi permainan.

### Skema Entitas Penyimpanan Progres (Bahasa Indonesia, Format PK `<prefix><YYYYMMDD><4_digit>`)
- **`wilayah_monster`**: `id_wilayah` (misal `wlyh202612084102`), `nama_wilayah`, `urutan_musim`, `status_wilayah` (`terganggu` | `gerbang_terbuka` | `pulih`), `waktu_panen_berikutnya`.
- **`senjata_raka`**: `id_senjata` (misal `snjt202612087319`), `jenis_senjata` (`sabit` | `palu` | `busur` | `gembor_pusaka`), `sudah_dimiliki`, `sumber_perolehan`.
- **`catatan_minigame`**: `id_catatan` (misal `ctmg202612089044`), `id_wilayah` (FK), `hasil_akhir` (`menang` | `pingsan`), `sisa_hati_raka`, `durasi_detik`, `tanggal_main`.

### Struktur Folder Proyek `Game/`
```text
Game/
├── KONSEP_MINIGAME_DAN_ASET.md
└── src/
    ├── assets/
    │   ├── textures/        # Cache CanvasTexture singleton (ramah draw-call & memori)
    │   ├── characters/      # RakaPlayerRig & aksesoris aksi
    │   ├── monsters/        # 5 Boss Monster dengan state tempur & mode bersahabat
    │   ├── minigames/       # slime/, golem/, cyclops/, bat/, fire/
    │   └── resources/       # 5 Sumber daya khas + Pohon Rambutan
    ├── components/
    │   ├── studio/          # UI Asset Studio & State Slider Inspector (Light Mode)
    │   └── common/          # Komponen kontrol bersama & Smart Skeleton
    └── scenes/              # Panggung pratinjau interaktif tiap wilayah mini-game
```
