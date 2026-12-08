/* Ensiklopedia Kampung Sukamaju: data entri, aturan buka, dan hadiah.
   Dipakai game.ts (membuka entri + memberi hadiah) dan App.tsx (panel).
   Keadaan terbuka disimpan di dalam data simpanan akun (GameState). */

export type EncCategory = "karakter" | "monster" | "bangunan";

export interface EncField {
  label: string;
  value: string;
}

export interface EncEntry {
  id: string;
  cat: EncCategory;
  icon: string;
  name: string;
  fields: EncField[];
  cara: string; // petunjuk cara membuka, tampil saat terkunci
}

export const ENC_UNLOCK_REWARD = { money: 300, xpKomunikasi: 10 };
/* Ensiklopedia bertahap: tiap potongan info yang terbuka (lewat bubble
   topik "Tentang …" atau kunjungan langsung) memberi hadiah kecil ini.
   Sama dengan versi artifact (Rp75 + 3 XP per potongan). */
export const ENC_PIECE_REWARD = { money: 75, xpKomunikasi: 3 };

export function encEntryById(id: string): EncEntry | undefined {
  return ENCYCLOPEDIA.find((e) => e.id === id);
}

/** Jumlah potongan info entri yang sudah terbuka: entri di `unlocked`
    terbuka penuh; selain itu dari peta `pieces`. */
export function encPiecesOf(
  enc: { unlocked: string[]; pieces?: Record<string, number> } | undefined,
  entry: EncEntry,
): number {
  if (!enc) return 0;
  if (enc.unlocked.indexOf(entry.id) >= 0) return entry.fields.length;
  const n = enc.pieces?.[entry.id];
  return typeof n === "number"
    ? Math.max(0, Math.min(entry.fields.length, n))
    : 0;
}

/* Bubble topik "Tentang …" di dialog tiap karakter: memilih topik membuka
   SATU potongan info entri terkait, sedikit demi sedikit. Setiap karakter
   bercerita tentang dirinya, orang/tempat yang ia kenal, dan monster atau
   bangunan yang berhubungan dengannya. ID entri memakai format versi
   Vercel ("karakter:x", "monster:y", "bangunan:z"). */
export const ENC_TOPICS: Record<string, string[]> = {
  kakek: ["karakter:kakek", "karakter:nadia", "karakter:kevin", "karakter:nenek", "bangunan:rumah-kakek", "monster:slime-besar"],
  nadia: ["karakter:nadia", "karakter:kevin", "bangunan:taman-kampung", "monster:slime-besar"],
  kevin: ["karakter:kevin", "karakter:nadia", "bangunan:rumah-sultan", "monster:cyclops-besar"],
  nenek: ["karakter:nenek", "karakter:kakek", "bangunan:rumah-budi"],
  bima: ["karakter:bima", "karakter:sari", "bangunan:taman-kampung"],
  sari: ["karakter:sari", "karakter:bima", "bangunan:taman-kampung"],
  budi: ["karakter:budi", "karakter:ratna", "bangunan:rumah-budi"],
  ratna: ["karakter:ratna", "karakter:budi", "bangunan:taman-kampung"],
  dimas: ["karakter:dimas", "karakter:putri", "bangunan:rumah-dimas", "monster:golem-besar"],
  putri: ["karakter:putri", "karakter:dimas", "bangunan:taman-kampung"],
  hendra: ["karakter:hendra", "karakter:clara", "karakter:kevin", "bangunan:rumah-sultan"],
  clara: ["karakter:clara", "karakter:hendra", "bangunan:rumah-sultan"],
  herman: ["karakter:herman", "bangunan:warung-madura", "karakter:jaya"],
  jaya: ["karakter:jaya", "bangunan:toko-kelontong", "karakter:herman", "monster:slime-besar"],
  yuni: ["karakter:yuni", "bangunan:warteg-bahari", "karakter:slamet"],
  slamet: ["karakter:slamet", "bangunan:warung-bakso", "karakter:yuni"],
  ardi: ["karakter:ardi", "bangunan:barbershop", "karakter:kevin"],
  dewi: ["karakter:dewi", "bangunan:laundry-express", "bangunan:rumah-sultan"],
  riko: ["karakter:riko", "bangunan:konter-pulsa", "bangunan:gerbang-halte"],
  maya: ["karakter:maya", "bangunan:apotek-kita", "karakter:nenek", "monster:fire-besar"],
  rina: ["karakter:rina", "bangunan:indomaret", "karakter:fajar"],
  fajar: ["karakter:fajar", "bangunan:alfamart", "karakter:rina", "monster:bat-besar"],
};
export const ENC_MILESTONE_COUNT = 10;
export const ENC_MILESTONE_REWARD = 2500;
export const ENC_COMPLETE_REWARD = 10000;
export const ENC_SOUVENIR: Record<EncCategory, string> = {
  karakter: "album-kampung",
  monster: "trofi-penjaga",
  bangunan: "peta-emas",
};
export const ENC_CATEGORY_LABEL: Record<EncCategory, string> = {
  karakter: "Karakter",
  monster: "Monster",
  bangunan: "Bangunan",
};

function kar(
  npc: string,
  icon: string,
  name: string,
  peran: string,
  lokasi: string,
  kesukaan: string,
  catatan: string,
): EncEntry {
  return {
    id: "karakter:" + npc,
    cat: "karakter",
    icon,
    name,
    fields: [
      { label: "Peran", value: peran },
      { label: "Lokasi biasa", value: lokasi },
      { label: "Kesukaan", value: kesukaan },
      { label: "Catatan", value: catatan },
    ],
    cara: "Bicara pertama kali dengan " + name + ".",
  };
}

function mon(
  key: string,
  icon: string,
  name: string,
  wilayah: string,
  sifat: string,
  jatuhan: string,
  miniGame: string,
  boss: boolean,
): EncEntry {
  return {
    id: "monster:" + key,
    cat: "monster",
    icon,
    name,
    fields: [
      { label: "Wilayah", value: wilayah },
      { label: "Sifat / kelemahan", value: sifat },
      { label: "Jatuhan", value: jatuhan },
      { label: "Mini game", value: miniGame },
    ],
    cara: boss
      ? "Masuk ke bagian dalam " + wilayah + " dan temui " + name + "."
      : "Masuk ke bagian luar " + wilayah + " dan temui " + name + ".",
  };
}

function bang(
  key: string,
  icon: string,
  name: string,
  map: string,
  fungsi: string,
  jam: string,
  pekerja: string,
  cara: string,
): EncEntry {
  return {
    id: "bangunan:" + key,
    cat: "bangunan",
    icon,
    name,
    fields: [
      { label: "Map", value: map },
      { label: "Fungsi", value: fungsi },
      { label: "Jam buka", value: jam },
      { label: "Pekerja", value: pekerja },
    ],
    cara,
  };
}

export const ENCYCLOPEDIA: EncEntry[] = [
  /* ---------------- Karakter (22) ---------------- */
  kar("kakek", "🧓", "Kakek Tono", "Pemilik Kebun Kakek Tono, mentor Raka", "Kebun, di rumah dan sekitar pohon rambutan", "Kangkung segar", "Memberi Raka ujian satu tahun: hidupkan kembali kebun dan pohon rambutan raksasa, atau kebun terancam dijual."),
  kar("nadia", "🌸", "Nadia", "Sahabat masa kecil Raka", "Pagi di kebun dekat kolam, siang di taman, sore di Jalan Kampung, petang dekat rumahnya", "Bunga", "Teman trio Raka dan Kevin sejak kecil. Rajin berkeliling kampung mengikuti jadwal hariannya."),
  kar("nenek", "👵", "Nenek Aminah", "Tetangga tertua kampung", "Teras rumahnya di Kampung Tengah", "Bunga", "Sering duduk di teras. Ramuan dan obat dari Apotek Kita membantunya tetap sehat."),
  kar("kevin", "🧢", "Kevin", "Rival Raka, anak Pak Hendra dan Bu Clara", "Kawasan Sultan dan kebun kecilnya", "Kangkung", "Sering menantang Raka membuktikan siapa yang paling bisa merawat kebun. Diam-diam peduli pada pohon rambutan."),
  kar("bima", "🪁", "Bima", "Anak kampung, penggemar layangan", "Taman Kampung", "Permen dan layangan", "Bermain di taman hampir setiap sore bersama Sari."),
  kar("sari", "🎀", "Sari", "Anak kampung, teman Bima", "Taman Kampung", "Permen dan bunga", "Ceria dan suka membantu; sering meminta tolong hal-hal kecil kepada Raka."),
  kar("rina", "🛒", "Rina", "Kasir Indomaret", "Indomaret, Jalan Kampung", "Roti dan susu kotak", "Ramah dan teliti. Toko tempatnya bekerja punya interior yang bisa dimasuki."),
  kar("fajar", "🛒", "Fajar", "Kasir Alfamart", "Alfamart, Jalan Kampung", "Mie instan", "Suka membandingkan harga toko sebelah dengan nada bercanda."),
  kar("maya", "💊", "Maya", "Apoteker Apotek Kita", "Apotek Kita, Jalan Kampung", "Bunga", "Membuat Gel Bunga yang dibutuhkan Slime Besar. Menjual obat dan vitamin."),
  kar("ardi", "✂️", "Ardi", "Tukang cukur Barbershop", "Barbershop, Jalan Kampung", "Kopi sachet", "Potongannya rapi; gaya rambut Raka bisa diganti di tempatnya."),
  kar("dewi", "🧺", "Dewi", "Penjaga Laundry Express", "Laundry Express, Jalan Kampung", "Es teh", "Cucian warga selalu selesai tepat waktu di tangannya."),
  kar("herman", "🌙", "Cak Herman", "Pemilik Warung Madura", "Warung Madura, Jalan Kampung", "Kopi sachet", "Warungnya buka 24 jam, penyelamat warga yang lapar tengah malam."),
  kar("jaya", "🏪", "Pak Jaya", "Pemilik Toko Kelontong", "Toko Kelontong, Jalan Kampung", "Gula dan kopi", "Menjual bibit, pupuk, dan Sabit. Tempat Raka menjual banyak hasil kebun."),
  kar("yuni", "🍛", "Bu Yuni", "Pemilik Warteg Bahari", "Warteg Bahari, Jalan Kampung", "Sayur segar", "Harga beli kangkungnya paling tinggi di kampung. Nasi ramesnya mengenyangkan."),
  kar("slamet", "🍜", "Mas Slamet", "Penjual bakso", "Warung Bakso, Jalan Kampung", "Es teh", "Baksonya memberi stamina besar. Gerobaknya selalu ramai sore hari."),
  kar("riko", "📱", "Mas Riko", "Penjaga Konter Pulsa", "Konter Pulsa, Jalan Kampung", "Paket data", "Menjual pulsa dan paket data. Berdiri di sisi konter yang terlihat kamera."),
  kar("budi", "🐈", "Pak Budi", "Warga Kampung Tengah", "Rumahnya di barat taman", "Kangkung", "Kucing oranyenya sering berkeliaran dan tidur di taman."),
  kar("ratna", "🍳", "Bu Ratna", "Warga Kampung Tengah", "Rumahnya di barat taman", "Bunga", "Jago masak; memperhatikan Bima dan Sari yang bermain di taman."),
  kar("dimas", "💪", "Dimas", "Warga Kampung Tengah, suka membantu", "Rumahnya di barat taman", "Kangkung", "Kuat mengangkat barang berat. Memberi Raka Palu lewat misinya."),
  kar("putri", "🌼", "Putri", "Warga Kampung Tengah", "Rumahnya di barat taman", "Bunga", "Sering mendengar cerita Nadia tentang kebun dan pohon rambutan."),
  kar("hendra", "🏠", "Pak Hendra", "Pemilik Rumah Sultan, ayah Kevin", "Kawasan Sultan", "Makanan mewah", "Pengusaha sukses kampung. Sikapnya keras, tetapi sebenarnya menguji keseriusan Raka menjaga warisan Kakek Tono."),
  kar("clara", "🌹", "Bu Clara", "Ibu Kevin", "Kawasan Sultan", "Bunga", "Lembut dan penyayang; sering menengahi Kevin dan Pak Hendra."),

  /* ---------------- Monster (5 besar + 5 mini) ---------------- */
  mon("slime-besar", "🟢", "Slime Besar", "Rawa Lendir", "Baik hati; lendir tubuhnya menyumbat aliran air. Lemah terhadap wangi Gel Bunga.", "Gel Slime", "Tebas Gelembung & Pantul Inti Gel", true),
  mon("mini-slime", "🟢", "Mini Slime", "Rawa Lendir (bagian luar)", "Lincah dan berkelompok; bisa dikalahkan dengan Sabit atau Palu.", "Gel Slime (kadang-kadang)", "—", false),
  mon("golem-besar", "🪨", "Golem Besar", "Tebing Batu Karang", "Tubuhnya sekeras karang; titik retaknya adalah kelemahannya. Tangannya terlalu besar untuk membersihkan saluran irigasi.", "Batu Inti", "Gebuk Kepala Golem (Whack-a-Golem)", true),
  mon("mini-golem", "🪨", "Mini Golem", "Tebing Batu Karang (bagian luar)", "Keras kepala dan lambat; hati-hati dengan ayunan batunya.", "Batu Inti (kadang-kadang)", "—", false),
  mon("cyclops-besar", "👁️", "Cyclops Besar", "Gua Mata Satu", "Satu mata yang tajam; hanya lapar dan gelisah, bukan jahat. Suka Kangkung.", "Kristal Mata", "Lari Gua 3-Jalur & Lempar Senjata", true),
  mon("mini-cyclops", "👁️", "Mini Cyclops", "Gua Mata Satu (bagian luar)", "Mengawasi gua dengan mata kecilnya; jarak aman adalah kunci.", "Kristal Mata (kadang-kadang)", "—", false),
  mon("bat-besar", "🦇", "Bat Besar", "Gua Seribu Sayap", "Pemimpin kelelawar; anak-anaknya pulang mengikuti bunyi lonceng angin. Aktif malam hari.", "Guano", "Panahan Pemecah Perisai Titik Lemah", true),
  mon("mini-bat", "🦇", "Mini Bat", "Gua Seribu Sayap (bagian luar)", "Terbang berputar dan sulit ditebak; lebih aktif saat malam.", "Guano (kadang-kadang)", "—", false),
  mon("fire-besar", "🔥", "Fire Besar", "Kawah Tanah Merah", "Tubuh bara yang panas; menyejukkan diri dengan Es Teh. Menjaga hutan bambu dari api liar.", "Bara Abadi", "Pertahanan Hutan & Duel Jurus Air", true),
  mon("mini-fire", "🔥", "Mini Fire", "Kawah Tanah Merah (bagian luar)", "Percikan api berjalan; jangan didekati tanpa senjata.", "Bara Abadi (kadang-kadang)", "—", false),

  /* ---------------- Bangunan (21) ---------------- */
  bang("indomaret", "🏪", "Indomaret", "Jalan Kampung", "Minimarket: roti, susu, permen, baterai; membeli hasil kebun", "06.00–22.00", "Rina", "Masuk ke interior Indomaret lewat pintunya di Jalan Kampung."),
  bang("alfamart", "🏪", "Alfamart", "Jalan Kampung", "Minimarket: roti, susu, mie instan, permen; membeli hasil kebun", "06.00–22.00", "Fajar", "Buka panel toko Alfamart dari Fajar di Jalan Kampung."),
  bang("warung-madura", "🌙", "Warung Madura", "Jalan Kampung", "Warung 24 jam: bibit, pupuk, mie instan, kopi, gula", "24 jam", "Cak Herman", "Buka panel toko Warung Madura dari Cak Herman."),
  bang("toko-kelontong", "🏪", "Toko Kelontong", "Jalan Kampung", "Bibit, pupuk, pakan, dan Sabit; membeli banyak hasil kebun dan ternak", "06.00–21.00", "Pak Jaya", "Buka panel toko Toko Kelontong dari Pak Jaya."),
  bang("warteg-bahari", "🍛", "Warteg Bahari", "Jalan Kampung", "Makanan siap santap; harga beli kangkung tertinggi", "10.00–21.00", "Bu Yuni", "Masuk ke interior Warteg Bahari lewat pintunya di Jalan Kampung."),
  bang("warung-bakso", "🍜", "Warung Bakso", "Jalan Kampung", "Bakso dan es teh; membeli kangkung", "10.00–21.00", "Mas Slamet", "Buka panel toko Warung Bakso dari Mas Slamet."),
  bang("apotek-kita", "💊", "Apotek Kita", "Jalan Kampung", "Obat, vitamin, perban, dan Gel Bunga; membeli bunga paling mahal", "07.00–21.00", "Maya", "Buka panel toko Apotek Kita dari Maya."),
  bang("barbershop", "💈", "Barbershop", "Jalan Kampung", "Potong rambut dan ganti gaya/warna rambut Raka", "09.00–20.00", "Ardi", "Masuk ke interior Barbershop lewat pintunya di Jalan Kampung."),
  bang("laundry-express", "🧺", "Laundry Express", "Jalan Kampung", "Jasa cuci pakaian warga", "07.00–20.00", "Dewi", "Buka panel layanan Laundry Express dari Dewi."),
  bang("konter-pulsa", "📱", "Konter Pulsa", "Jalan Kampung", "Pulsa, paket data, dan kartu perdana", "08.00–21.00", "Mas Riko", "Buka panel toko Konter Pulsa dari Mas Riko."),
  bang("rumah-kakek", "🏡", "Rumah Kakek", "Kebun Kakek Tono", "Tempat tinggal Kakek Tono dan tempat Raka tidur memulihkan stamina", "Selalu terbuka untuk Raka", "Kakek Tono", "Masuk ke dalam Rumah Kakek lewat pintunya di kebun."),
  bang("rumah-budi", "🏠", "Rumah Pak Budi", "Kampung Tengah", "Rumah warga di barat taman", "—", "Pak Budi", "Ketuk pintu Rumah Pak Budi di barat taman."),
  bang("rumah-ratna", "🏠", "Rumah Bu Ratna", "Kampung Tengah", "Rumah warga di barat taman", "—", "Bu Ratna", "Ketuk pintu Rumah Bu Ratna di barat taman."),
  bang("rumah-dimas", "🏠", "Rumah Dimas", "Kampung Tengah", "Rumah warga di barat taman", "—", "Dimas", "Ketuk pintu Rumah Dimas di barat taman."),
  bang("rumah-putri", "🏠", "Rumah Putri", "Kampung Tengah", "Rumah warga di barat taman", "—", "Putri", "Ketuk pintu Rumah Putri di barat taman."),
  bang("rumah-nadia", "🏠", "Rumah Nadia", "Kampung Tengah", "Rumah keluarga Nadia di selatan deretan rumah warga", "—", "Nadia", "Ketuk pintu Rumah Nadia di Kampung Tengah."),
  bang("rumah-sultan", "🏰", "Rumah Sultan", "Kawasan Sultan", "Rumah besar Pak Hendra: halaman luas, gudang, dan kebun kecil Kevin", "—", "Pak Hendra, Bu Clara, Kevin", "Masuk ke Kawasan Sultan lewat gerbang timur taman."),
  bang("gudang-kebun", "🛖", "Gudang Kebun", "Kebun Kakek Tono", "Menyimpan alat dan kotak penjualan hasil panen kebun", "Selalu terbuka", "Kakek Tono", "Kunjungi Gudang Kebun di area kebun."),
  bang("taman-kampung", "⛲", "Taman Kampung", "Kampung Tengah", "Ruang bermain warga: air mancur, bangku, dan petak bunga", "Selalu terbuka", "Warga kampung", "Kunjungi Taman Kampung di Kampung Tengah."),
  bang("gerbang-halte", "🚌", "Gerbang & Halte Kampung", "Jalan Kampung", "Pintu masuk kampung dan tempat menunggu kendaraan", "Selalu terbuka", "—", "Kunjungi Gerbang & Halte di Jalan Kampung."),
  bang("papan-pengumuman", "📌", "Papan Pengumuman", "Kampung Tengah", "Pengumuman festival, jadwal warga, dan misi harian", "Selalu terbuka", "Warga kampung", "Baca Papan Pengumuman di Kampung Tengah."),
];

export const ENCYCLOPEDIA_INDEX: Record<string, { cat: EncCategory; name: string }> = {};
export const ENCYCLOPEDIA_TOTALS: Record<EncCategory, number> = { karakter: 0, monster: 0, bangunan: 0 };
for (const e of ENCYCLOPEDIA) {
  ENCYCLOPEDIA_INDEX[e.id] = { cat: e.cat, name: e.name };
  ENCYCLOPEDIA_TOTALS[e.cat] += 1;
}

/* Bicara pertama kali dengan NPC membuka entri karakternya sendiri. */
export const ENC_NPC_DIRECT: Record<string, string> = {};
for (const e of ENCYCLOPEDIA) {
  if (e.cat === "karakter") ENC_NPC_DIRECT[e.id.slice("karakter:".length)] = e.id;
}
/* Ketuk pintu rumah membuka entri bangunannya. */
export const ENC_KNOCK_BUILDING: Record<string, string> = {
  budi: "bangunan:rumah-budi",
  ratna: "bangunan:rumah-ratna",
  dimas: "bangunan:rumah-dimas",
  putri: "bangunan:rumah-putri",
  "rumah-nadia": "bangunan:rumah-nadia",
  papan: "bangunan:papan-pengumuman",
};

/* Entri yang diceritakan NPC tertentu: terbuka sesudah percakapan. */
export const ENC_MENTIONS: Record<string, string[]> = {
  kakek: ["karakter:kevin", "karakter:hendra", "monster:slime-besar", "bangunan:rumah-sultan"],
  nadia: ["karakter:kevin", "monster:cyclops-besar"],
  kevin: ["karakter:hendra", "karakter:clara"],
  hendra: ["karakter:clara"],
  nenek: ["karakter:kakek"],
  ratna: ["karakter:bima", "karakter:sari"],
  putri: ["karakter:nadia"],
  yuni: ["karakter:herman"],
  papan: ["bangunan:toko-kelontong", "bangunan:warung-madura", "bangunan:warteg-bahari", "karakter:budi"],
};

/* Memasuki map membuka entri bangunan/monster terkait. */
export const ENC_MAP_UNLOCKS: Record<string, string[]> = {
  kebun: ["bangunan:gudang-kebun"],
  taman: ["bangunan:taman-kampung"],
  jalan: ["bangunan:gerbang-halte"],
  "rumah-sultan": ["bangunan:rumah-sultan"],
  "interior-rumah-kakek": ["bangunan:rumah-kakek"],
  "interior-warteg": ["bangunan:warteg-bahari"],
  "interior-indomaret": ["bangunan:indomaret"],
  "interior-barbershop": ["bangunan:barbershop"],
  "wilayah-rawa-luar": ["monster:mini-slime"],
  "wilayah-rawa-dalam": ["monster:slime-besar"],
  "wilayah-tebing-luar": ["monster:mini-golem"],
  "wilayah-tebing-dalam": ["monster:golem-besar"],
  "wilayah-gua-mata-luar": ["monster:mini-cyclops"],
  "wilayah-gua-mata-dalam": ["monster:cyclops-besar"],
  "wilayah-gua-sayap-luar": ["monster:mini-bat"],
  "wilayah-gua-sayap-dalam": ["monster:bat-besar"],
  "wilayah-kawah-luar": ["monster:mini-fire"],
  "wilayah-kawah-dalam": ["monster:fire-besar"],
};

/* Membuka panel toko membuka entri bangunannya (toko tanpa interior). */
export const ENC_SHOP_UNLOCKS: Record<string, string> = {
  jaya: "bangunan:toko-kelontong",
  herman: "bangunan:warung-madura",
  yuni: "bangunan:warteg-bahari",
  slamet: "bangunan:warung-bakso",
  rina: "bangunan:indomaret",
  fajar: "bangunan:alfamart",
  maya: "bangunan:apotek-kita",
  ardi: "bangunan:barbershop",
  dewi: "bangunan:laundry-express",
  riko: "bangunan:konter-pulsa",
};
