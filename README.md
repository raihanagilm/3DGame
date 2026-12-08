# Kebun Raka — 3DGame

Game simulasi kampung 3D bergaya Harvest Moon: Raka (14 tahun) menghidupkan
kembali kebun Kakek Tono selama satu tahun (4 musim × 30 hari). Dibangun
dengan React + React Three Fiber, memakai aset 3D asli buatan Raihan.

Live demo: https://kebun-raka.vercel.app/

## Struktur repo

| Lokasi | Isi |
|---|---|
| `client/` | Client game utama (React Three Fiber): dunia simulasi 17 map route/teleport, dialog bergaya percakapan, misi, toko, ternak, skill, menu awal Mode Select, Mini Games Bebas, Ensiklopedia. |
| `api/` | API serverless Vercel (`actions.ts` + `_lib.ts`): akun (register/login/sesi), simpanan per akun, dan skor mini game, memakai drizzle-orm + Turso (libSQL). |
| `scripts/` | `local-server.ts` — server lokal (Bun) untuk menjalankan game + API di laptop tanpa Vercel. |
| `mini-games/` | Proyek standalone mini game boss 3D (Vite + React + TS + React Three Fiber): aset Tahap 1, background Tahap 2, dan logika Tahap 3 — 5 boss (Slime, Golem, Cyclops, Bat, Fire) dengan Mode Cerita sesuai `mini-games/KONSEP_MINIGAME_DAN_ASET.md` dan Mode Bebas Kejar Skor. |
| `vercel.json` | Konfigurasi deploy Vercel untuk paket utama (root repo ini adalah root proyek Vercel). |
| `Dockerfile`, `docker-compose.yml` | Cara menjalankan paket utama di laptop dengan Docker (lihat bawah). |

Paket utama sengaja ditaruh di **root repo** (bukan subfolder) supaya
`vercel.json`, folder `api/`, dan build client tetap persis seperti paket
yang sudah ter-deploy dan terverifikasi live.

## Menjalankan lokal (tanpa Docker)

```bash
bun install
bun run build
bun run serve:local   # http://localhost:4173
```

Tanpa database, API menjawab `503 database_not_configured` dan client
memakai fallback localStorage per akun di browser. Untuk database file
lokal (persisten):

```bash
TURSO_DATABASE_URL=file:./kebun-raka.db bun run serve:local
```

## Docker

```bash
docker compose up --build   # http://localhost:4173
```

Database libSQL file disimpan di volume `kebun-raka-data`
(`/data/kebun-raka.db` di dalam container), jadi simpanan tidak hilang
saat container dibuat ulang.

> Catatan: Dockerfile ini **belum bisa diuji build-nya di VM
> pengembangan** (Docker tidak terpasang di sana). Silakan laporkan bila
> `docker compose up --build` gagal di laptop.

## Deploy ke Vercel

```bash
vercel --prod
```

`vercel.json` mengarahkan build ke `bun install && bun run build` dengan
output statis `client/dist`; folder `api/` otomatis menjadi serverless
functions.

## Pasang Turso (gratis) — wajib agar simpanan tersimpan di server

1. Buat akun di https://turso.tech lalu buat database baru.
2. Ambil **Database URL** (`libsql://...`) dan **Auth Token**.
3. Di dashboard Vercel: proyek → *Settings → Environment Variables* →
   tambahkan `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN` (Production).
4. **Redeploy** agar env terbaca.

Jangan menaruh token di kode atau commit; cukup di Environment Variables.
Selama env belum dipasang, API production menjawab
`503 database_not_configured` dan client memakai fallback localStorage.

## Cara kerja singkat

- Client memanggil action lewat `POST /api/actions`:
  - **Akun:** `register`, `login`, `logout`, `me` (password hash PBKDF2,
    token sesi 30 hari lewat header `Authorization: Bearer <token>`).
  - **Simpanan per akun:** `listSaves`, `getSave`, `saveGame`,
    `deleteSave` (slot 1–3 + autosave).
  - **Mini game mode bebas:** `getMiniGameScores`, `saveMiniGameScore`.
- Tabel `users`, `sessions`, `game_saves`, `minigame_scores` dibuat
  otomatis (`CREATE TABLE IF NOT EXISTS`), tanpa migrasi manual.
- Alur awal: loading screen → Masuk/Buat Akun → **Mode Select**
  (Mode Cerita, Mini Games Bebas, Ensiklopedia, Pengaturan, Cara Bermain,
  Keluar Akun) → dunia simulasi. Dari menu jeda, **Kembali ke Menu Utama**
  meng-autosave lalu melepas dunia dan mendarat lagi di Mode Select.
- **Mini Games Bebas** tidak mengubah dunia simulasi: tidak memulihkan
  wilayah, tidak memberi hadiah/uang, tidak mengurangi stamina.
- **Ensiklopedia** (Karakter 22, Monster 10, Bangunan 21) terbuka
  bertahap lewat percakapan dan kunjungan; setiap entri baru memberi
  Rp300 + 10 XP Komunikasi sekali saja.

## Status snapshot (8 Desember 2026)

Commit ini adalah snapshot sampai **Mode Select**. Yang **belum**
termasuk di sini:

- Hasil **penyambungan mini game 3D baru** (dari `mini-games/`) ke game
  utama dan **ensiklopedia bertahap lewat bubble topik dialog** —
  pekerjaan itu masih berjalan di versi artifact dan belum selesai,
  jadi game utama di repo ini masih memakai mini game panel lama.
- Env Turso production belum diisi, jadi akun/simpanan live masih
  fallback localStorage per browser.
