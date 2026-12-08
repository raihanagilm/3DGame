# Kebun Raka — Demo Vercel (dengan Database Server)

Versi demo dari game **Kebun Raka Simpan Progress** untuk ditunjukkan ke
teman lewat URL publik Vercel. Demo ini **tetap memakai database server
sungguhan**: Vercel tidak bisa menjalankan file SQLite lokal secara
persisten, jadi databasenya memakai **Turso** (libSQL, kompatibel SQLite,
gratis) yang diakses API route serverless lewat drizzle-orm.

## Cara kerja

- Client memanggil action lewat `POST /api/actions`:
  - **Akun:** `register`, `login`, `logout`, `me`.
  - **Simpanan per akun:** `listSaves`, `getSave`, `saveGame`, `deleteSave`
    (slot 1–3 + autosave, struktur data save sama seperti versi utama).
  - **Mini game mode bebas:** `getMiniGameScores`, `saveMiniGameScore`.
- API route ada di folder `api/` (`actions.ts` + `_lib.ts`): menjalankan
  logika action dengan drizzle-orm + `@libsql/client`, membaca kredensial
  dari environment variables `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN`.
- Tabel `users`, `sessions`, `game_saves`, dan `minigame_scores` dibuat
  otomatis saat cold start (`CREATE TABLE IF NOT EXISTS`), jadi tidak ada
  langkah migrasi manual. Tabel `game_saves` lama (sebelum ada akun)
  dibangun ulang otomatis dengan kolom `user_id`; baris lamanya menjadi
  "warisan" (`user_id` NULL) dan tidak ditampilkan ke akun mana pun.
- **Fallback darurat:** bila env database belum dipasang, API menjawab
  `503 database_not_configured` dan client meniru akun + penyimpanan di
  localStorage browser pemain, dengan kunci terpisah per username, agar
  demo tetap bisa dimainkan. Data fallback hanya ada di browser itu;
  begitu env terpasang dan redeploy, database server menjadi jalur utama.

## Akun dan alur awal

Urutan saat game dibuka:

1. **Loading screen** — logo Kebun Raka, bilah kemajuan, dan tips bermain
   berganti.
2. **Masuk / Buat Akun** — username 3–20 karakter (huruf, angka, garis
   bawah) dan password minimal 6 karakter. Password disimpan sebagai hash
   PBKDF2 (WebCrypto, dengan garam acak), tidak pernah sebagai teks biasa.
   Login menghasilkan token sesi (berlaku 30 hari) yang dikirim client di
   header `Authorization: Bearer <token>`; tanpa token valid, action
   simpanan dan skor menjawab `401`.
3. **Menu Utama** — menampilkan nama akun, dengan pilihan:
   - **Lanjutkan**: memuat simpanan terbaru milik akun itu.
   - **Permainan Baru**: memilih slot 1–3 (menimpa perlu konfirmasi).
   - **Muat Permainan**: daftar slot akun itu dengan pratinjau hari dan
     uang, plus hapus simpanan.
   - **Mini Games**: mode bebas 5 mini game boss (lihat bawah).
   - **Cara Bermain**: ringkasan kontrol.
   - **Keluar Akun**.
4. **Dunia simulasi** baru dimuat sesudah pemain memilih dari menu. Dari
   menu jeda di dalam game (tombol Menu / Esc) ada pilihan Mini Games,
   **Kembali ke Menu Utama**, dan **Keluar Akun**.

Setiap akun punya progress sendiri-sendiri: simpanan, dan rekor mini
game, tersimpan per `user_id` sehingga tidak tercampur antar akun.

## Mini Games (mode bebas)

Dari menu utama atau menu jeda, 5 mini game boss bisa dimainkan bebas
tanpa lewat misi/wilayah monster: Pecah Gelembung Lendir (Slime), Pukul
Titik Retak (Golem), Panahan Sasaran (Cyclops), Lari Gua Seribu Sayap
(Bat), dan Siram Bara (Fire). Bedanya dari versi misi:

- Tujuannya **kejar skor setinggi-tingginya** (sesi berwaktu/gelombang),
  bukan lulus/gagal ambang cerita. Di akhir sesi tampil skor, bintang
  1–3, dan keterangan bila memecahkan rekor pribadi.
- Skor tertinggi per mini game tersimpan **per akun** di tabel
  `minigame_scores` dan ditampilkan sebagai "Rekor: ..." di daftar.
- Mode bebas **tidak mengubah dunia simulasi**: tidak memulihkan
  wilayah, tidak memberi hadiah/item/uang, tidak mengurangi stamina,
  dan tidak menyentuh progres misi.

## Ensiklopedia

Dari menu utama atau menu jeda, menu **Ensiklopedia** berisi tiga
kategori: **Karakter** (22 warga), **Monster** (5 besar + 5 mini), dan
**Bangunan** (10 toko, Rumah Kakek, 5 Rumah Warga, Rumah Sultan, dan
bangunan penting lain). Entri awalnya terkunci (siluet + \"???\") dan
terbuka bertahap:

- bicara pertama kali dengan karakter itu, atau karakter itu
  diceritakan NPC lain dalam percakapan (terbuka sesudah percakapan);
- bertemu monster itu (masuk bagian luar/dalam wilayahnya);
- mengunjungi bangunan itu pertama kali (masuk interior, membuka
  panel tokonya, mengetuk pintunya, atau memasuki map-nya).

Setiap entri yang terbuka memberi hadiah sekali saja: **Rp300 + 10 XP
Komunikasi** dengan pengumuman toast. Tonggak 10 entri per kategori
memberi **Rp2.500**; melengkapi satu kategori memberi **Rp10.000** dan
item kenang-kenangan (Album Kampung / Trofi Penjaga / Peta Emas
Kampung — Peta Emas membuka ikon bangunan di minimap). Data
ensiklopedia tersimpan di dalam data simpanan akun itu sendiri (server
maupun fallback localStorage per akun), jadi tidak tercampur antar
akun.

## Pasang Turso (gratis) — wajib agar simpanan tersimpan di server

1. Buat akun di https://turso.tech lalu buat database baru
   (dashboard: *Create Database*, nama bebas, mis. `kebun-raka`).
2. Ambil dua nilai dari halaman database itu:
   - **Database URL** (bentuknya `libsql://...`) → `TURSO_DATABASE_URL`
   - **Auth Token** (*Create Token*) → `TURSO_AUTH_TOKEN`
3. Di dashboard Vercel: buka proyek ini → *Settings → Environment
   Variables* → tambahkan kedua variabel itu (untuk Production).
4. **Redeploy** proyek (Deployments → Redeploy) agar env terbaca.

Jangan menaruh token di kode atau commit; cukup di Environment Variables.

## Deploy ke Vercel

```bash
vercel login   # sekali, lewat browser
vercel --prod  # deploy produksi, menghasilkan URL publik
```

`vercel.json` mengarahkan build ke `bun install && bun run build` dengan
output statis `client/dist`; folder `api/` otomatis menjadi serverless
functions.

## Uji lokal

```bash
bun install
bun run build
# tanpa database: API menjawab 503 dan client memakai fallback localStorage
bun run serve:local
# dengan database file lokal (libSQL mendukung file:):
TURSO_DATABASE_URL=file:/tmp/kebun-raka-test.db bun run serve:local
```

Catatan: ini snapshot versi live saat dibuat (8 Desember 2026). Perubahan
yang masih dibangun di versi utama — arsitektur map route/teleport, dialog
baru, minimap, dan perbaikan tabrakan objek — belum termasuk di demo ini.
