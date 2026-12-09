export type EncCategory = "karakter" | "monster" | "bangunan";
export interface EncEntry {
  id: string;
  category: EncCategory;
  name: string;
  icon: string;
  lines: string[];
}

const char = (
  id: string, name: string, role: string, place: string, like: string, note: string,
): EncEntry => ({
  id: `karakter-${id}`, category: "karakter", name, icon: "👤",
  lines: [`Peran: ${role}`, `Biasa ditemukan: ${place}`, `Kesukaan: ${like}`, note],
});

export const ENCYCLOPEDIA: EncEntry[] = [
  char("kakek", "Kakek Tono", "Pemilik kebun, mentor Raka", "Kebun Kakek Tono", "Kangkung", "Pohon rambutan raksasa adalah jantung kebunnya."),
  char("nadia", "Nadia", "Sahabat masa kecil Raka", "Berpindah mengikuti jadwal: kebun, taman, jalan kampung", "Bunga", "Dulu bertiga dengan Raka dan Kevin bermain di pohon rambutan."),
  char("kevin", "Kevin", "Rival Raka, anak Sultan", "Kebun dan Kawasan Sultan", "Kangkung", "Gengsinya besar, tapi ia peduli pada pohon rambutan."),
  char("nenek", "Nenek Aminah", "Tetangga kebun", "Teras rumah dekat kebun", "Bunga", "Teh hangatnya terkenal di kampung."),
  char("bima", "Bima", "Anak kampung yang lincah", "Plaza Kampung Tengah", "Permen", "Suka balapan lari dengan Sari."),
  char("sari", "Sari", "Anak kampung", "Plaza Kampung Tengah", "Bunga", "Bonekanya pernah hilang di taman."),
  char("budi", "Pak Budi", "Warga Rumah Warga", "Gang Rumah Warga", "Kangkung", "Petani tekun kampung."),
  char("ratna", "Bu Ratna", "Warga Rumah Warga", "Gang Rumah Warga", "Bunga", "Menjaga bunga taman kampung."),
  char("dimas", "Dimas", "Tukang peralatan", "Gang Rumah Warga", "Kopi", "Membuatkan gembor dan palu untuk Raka."),
  char("putri", "Putri", "Fotografer kampung", "Gang Rumah Warga", "Bunga", "Menyusun album foto kampung."),
  char("hendra", "Pak Hendra", "Sultan kampung", "Teras Rumah Sultan", "Kangkung", "Orang terkaya di kampung, ingin membeli kebun Kakek."),
  char("clara", "Bu Clara", "Istri Pak Hendra", "Halaman Rumah Sultan", "Bunga", "Taman pribadinya penuh permata."),
  char("herman", "Cak Herman", "Penjaga Warung Madura", "Jalan Kampung", "Kangkung", "Warungnya buka 24 jam."),
  char("jaya", "Pak Jaya", "Pemilik Toko Kelontong", "Jalan Kampung", "Kangkung", "Langganan tetap Kakek Tono."),
  char("yuni", "Bu Yuni", "Pemilik Warteg Bahari", "Interior Warteg Bahari", "Kangkung", "Nasi campurnya lauk tumis kangkung."),
  char("slamet", "Mas Slamet", "Penjual Warung Bakso", "Jalan Kampung", "Kangkung", "Bakso sapinya baru mendidih tiap pagi."),
  char("ardi", "Ardi", "Kapster Barbershop", "Interior Barbershop", "Bunga", "Gaya undercut Kevin tren buatannya."),
  char("dewi", "Dewi", "Petugas Laundry Express", "Jalan Kampung", "Bunga", "Cuci kering sehari jadi."),
  char("riko", "Mas Riko", "Penjaga Konter Pulsa", "Jalan Kampung", "Kangkung", "Sinyal di taman lebih kencang katanya."),
  char("maya", "Maya", "Apoteker Apotek Kita", "Jalan Kampung", "Bunga", "Istirahat tetap obat utama katanya."),
  char("rina", "Rina", "Kasir Indomaret", "Interior Indomaret", "Bunga", "Promo beli dua gratis satu andalannya."),
  char("fajar", "Fajar", "Kasir Alfamart", "Jalan Kampung", "Kangkung", "Bersaing promo dengan Rina."),
  ...([
    ["rawa", "Slime Besar", "Rawa Lendir", "Menyumbat aliran air; lemah pada gelembungnya yang dipecahkan", "Gel Slime", "Tebas Gelembung & Pantul Inti Gel"],
    ["tebing", "Golem Batu", "Tebing Batu Karang", "Keras, titik retaknya bercahaya", "Batu Inti", "Gebuk Kepala Golem (Whack-a-Golem)"],
    ["gua-mata", "Cyclops Besar", "Gua Mata Satu", "Cyclops raksasa bermata satu; simpul bercahaya mengelilingi mata besarnya, anak buah mini Cyclops melayang di sisinya menyerap panah", "Kristal Mata", "Panahan Pemecah Perisai Cyclops"],
    ["gua-sayap", "Bat Besar", "Gua Seribu Sayap", "Aktif malam hari, diam raksasa di ujung gua; gelombang ultrasoniknya mengunci jalur", "Guano", "Lari Gua 3 Jalur & Lempar Senjata"],
    ["kawah", "Fire Besar", "Kawah Tanah Merah", "Api abadi, padam oleh air", "Bara Abadi", "Pertahanan Hutan & Duel Jurus Air"],
  ] as const).map(([id, name, region, trait, drop, game]): EncEntry => ({
    id: `monster-${id}`, category: "monster", name, icon: "👹",
    lines: [`Wilayah: ${region}`, `Sifat/kelemahan: ${trait}`, `Hasil jatuhan: ${drop}`, `Mini game boss: ${game}`],
  })),
  ...([
    ["rawa", "Mini Slime", "Rawa Lendir", "Gel Slime"],
    ["tebing", "Mini Golem", "Tebing Batu Karang", "Batu Inti"],
    ["gua-mata", "Mini Cyclops", "Gua Mata Satu", "Kristal Mata"],
    ["gua-sayap", "Mini Bat", "Gua Seribu Sayap", "Guano"],
    ["kawah", "Mini Fire", "Kawah Tanah Merah", "Bara Abadi"],
  ] as const).map(([id, name, region, drop]): EncEntry => ({
    id: `monster-mini-${id}`, category: "monster", name, icon: "👾",
    lines: [`Wilayah: ${region} (bagian luar)`, "Anak buah boss, dilawan dengan senjata", `Hasil jatuhan: ${drop}`],
  })),
  ...([
    ["madura", "Warung Madura", "Jalan Kampung", "Bibit, pupuk, makanan darurat", "24 jam", "Cak Herman"],
    ["kelontong", "Toko Kelontong", "Jalan Kampung", "Bibit, pupuk, pakan, Sabit", "06.00-21.00", "Pak Jaya"],
    ["warteg", "Warteg Bahari", "Jalan Kampung (interior)", "Makanan matang, beli hasil kebun", "06.00-22.00", "Bu Yuni"],
    ["bakso", "Warung Bakso", "Jalan Kampung", "Bakso dan es teh", "09.00-21.00", "Mas Slamet"],
    ["barbershop", "Barbershop", "Jalan Kampung (interior)", "Potong dan ganti warna rambut", "09.00-21.00", "Ardi"],
    ["laundry", "Laundry Express", "Jalan Kampung", "Cuci pakaian", "07.00-20.00", "Dewi"],
    ["konter", "Konter Pulsa", "Jalan Kampung", "Pulsa dan paket data", "08.00-21.00", "Mas Riko"],
    ["apotek", "Apotek Kita", "Jalan Kampung", "Obat dan vitamin", "07.00-21.00", "Maya"],
    ["indomaret", "Indomaret", "Jalan Kampung (interior)", "Camilan dan kebutuhan harian", "06.00-23.00", "Rina"],
    ["alfamart", "Alfamart", "Jalan Kampung", "Camilan dan kebutuhan harian", "06.00-23.00", "Fajar"],
    ["rumah-kakek", "Rumah Kakek", "Kebun Kakek Tono", "Tempat tidur dan beristirahat", "Selalu", "Kakek Tono"],
    ["rumah-warga", "Rumah Warga", "Kampung Tengah", "Lima rumah warga kampung", "-", "Pak Budi, Bu Ratna, Dimas, Putri"],
    ["rumah-sultan", "Rumah Sultan", "Kawasan Sultan", "Rumah terbesar kampung dengan taman permata", "-", "Pak Hendra dan Bu Clara"],
    ["taman", "Taman Kampung", "Kampung Tengah", "Plaza, air mancur, papan pengumuman", "Selalu", "-"],
    ["gerbang", "Gerbang dan Halte Kampung", "Jalan Kampung", "Pintu masuk kampung", "Selalu", "-"],
  ] as const).map(([id, name, map, fn, hours, worker]): EncEntry => ({
    id: `bangunan-${id}`, category: "bangunan", name, icon: "🏠",
    lines: [`Lokasi: ${map}`, `Fungsi: ${fn}`, `Jam buka: ${hours}`, `Pekerja: ${worker}`],
  })),
];

export const ENC_MILESTONE_ITEMS: Record<EncCategory, string> = {
  karakter: "Album Kampung",
  monster: "Trofi Penjaga",
  bangunan: "Peta Emas Kampung",
};

/** Jumlah potongan info entri yang sudah terbuka. Nilai lama `true`
    (simpanan sebelum sistem bertahap) berarti entri terbuka penuh. */
export function encPieces(
  unlocked: Record<string, boolean | number>,
  entry: EncEntry,
): number {
  const v = unlocked[entry.id];
  if (v === true) return entry.lines.length;
  if (typeof v === "number") return Math.max(0, Math.min(entry.lines.length, v));
  return 0;
}

/* Bubble topik "Tentang …" di dialog tiap karakter: memilih topik membuka
   satu potongan info entri terkait, sedikit demi sedikit. Setiap karakter
   bercerita tentang dirinya, orang/tempat yang ia kenal, dan monster atau
   bangunan yang berhubungan dengannya. */
export const ENC_TOPICS: Record<string, string[]> = {
  kakek: ["karakter-kakek", "karakter-nadia", "karakter-kevin", "karakter-nenek", "bangunan-rumah-kakek", "monster-raw a".replace(" ", "")],
  nadia: ["karakter-nadia", "karakter-kevin", "bangunan-taman", "monster-raw a".replace(" ", "")],
  kevin: ["karakter-kevin", "karakter-nadia", "bangunan-rumah-sultan", "monster-gua-mata"],
  nenek: ["karakter-nenek", "karakter-kakek", "bangunan-rumah-warga"],
  bima: ["karakter-bima", "karakter-sari", "bangunan-taman"],
  sari: ["karakter-sari", "karakter-bima", "bangunan-taman"],
  budi: ["karakter-budi", "karakter-ratna", "bangunan-rumah-warga"],
  ratna: ["karakter-ratna", "karakter-budi", "bangunan-taman"],
  dimas: ["karakter-dimas", "karakter-putri", "bangunan-rumah-warga", "monster-tebing"],
  putri: ["karakter-putri", "karakter-dimas", "bangunan-taman"],
  hendra: ["karakter-hendra", "karakter-clara", "karakter-kevin", "bangunan-rumah-sultan"],
  clara: ["karakter-clara", "karakter-hendra", "bangunan-rumah-sultan"],
  herman: ["karakter-herman", "bangunan-madura", "karakter-jaya"],
  jaya: ["karakter-jaya", "bangunan-kelontong", "karakter-herman", "monster-raw a".replace(" ", "")],
  yuni: ["karakter-yuni", "bangunan-warteg", "karakter-slamet"],
  slamet: ["karakter-slamet", "bangunan-bakso", "karakter-yuni"],
  ardi: ["karakter-ardi", "bangunan-barbershop", "karakter-kevin"],
  dewi: ["karakter-dewi", "bangunan-laundry", "bangunan-rumah-sultan"],
  riko: ["karakter-riko", "bangunan-konter", "bangunan-gerbang"],
  maya: ["karakter-maya", "bangunan-apotek", "karakter-nenek", "monster-kawah"],
  rina: ["karakter-rina", "bangunan-indomaret", "karakter-fajar"],
  fajar: ["karakter-fajar", "bangunan-alfamart", "karakter-rina", "monster-gua-sayap"],
};
