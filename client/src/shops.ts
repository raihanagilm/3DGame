import type { AnimalKind, ItemId } from "./saveTypes";

/** Tabel jual beli tiap toko. Harga jual toko (stok) dan harga beli toko
 *  (hasil kebun Raka) khas per toko, jadi tempat menjual paling untung
 *  berbeda per item: Kangkung termahal di Warteg, Bunga di Apotek. */
export interface ShopStock {
  id: ItemId;
  price: number;
  eatNow?: boolean;
}
export interface ShopService {
  id: "potong" | "cuci";
  name: string;
  price: number;
  desc: string;
}
export interface ShopCommerce {
  shopName: string;
  stock: ShopStock[];
  /** harga toko membeli item dari tas Raka */
  buyback: Partial<Record<ItemId, number>>;
  services: ShopService[];
}

export interface LivestockOffer {
  kind: AnimalKind;
  name: string;
  price: number;
  desc: string;
}

export const LIVESTOCK_CATALOG: LivestockOffer[] = [
  { kind: "ayam", name: "Ayam", price: 3000, desc: "Menghasilkan Telur Ayam setiap pagi. Tinggal di kandang dekat gudang." },
  { kind: "bebek", name: "Bebek", price: 4000, desc: "Menghasilkan Telur Bebek setiap pagi. Senang dekat bak air kandang." },
  { kind: "kambing", name: "Kambing", price: 12000, desc: "Menghasilkan Susu Kambing setiap 2 hari." },
  { kind: "sapi", name: "Sapi", price: 25000, desc: "Menghasilkan Susu Sapi setiap hari." },
];

export const WEAPON_CATALOG = [
  {
    id: "sabit" as ItemId,
    name: "Sabit",
    price: 15000,
    desc: "Cepat, kerusakan kecil. Mini Slime dan Mini Bat kalah 1 tebasan; mini lain 2-3 tebasan.",
  },
];

export const SHOP_COMMERCE: Record<string, ShopCommerce> = {
  jaya: {
    shopName: "Toko Kelontong",
    stock: [
      { id: "bibit-kangkung", price: 500 },
      { id: "pupuk", price: 800 },
      { id: "bibit-bunga", price: 600 },
      { id: "pakan-ikan", price: 700 },
      { id: "pakan-ternak", price: 700 },
      { id: "sabit", price: 15000 },
    ],
    buyback: { kangkung: 1500, bunga: 1000, pupuk: 400, "telur-bebek": 2000, "telur-emas": 6000, "susu-premium": 12000, ikan: 1400, "batu-inti": 3000, guano: 1500, "bara-abadi": 3500 },
    services: [],
  },
  herman: {
    shopName: "Warung Madura (24 jam)",
    stock: [
      { id: "bibit-kangkung", price: 700 },
      { id: "pupuk", price: 1000 },
      { id: "mie-instan", price: 1200 },
      { id: "kopi", price: 1000 },
      { id: "gula", price: 1500 },
    ],
    buyback: { kangkung: 1300, bunga: 800, "batu-inti": 2500, "bara-abadi": 4000 },
    services: [],
  },
  yuni: {
    shopName: "Warteg Bahari",
    stock: [
      { id: "nasi-rames", price: 3000, eatNow: true },
      { id: "es-teh", price: 1000 },
      { id: "gorengan", price: 800 },
    ],
    buyback: { kangkung: 2200, "telur-ayam": 1800, "susu-kambing": 4000, "susu-sapi": 3500, ikan: 1600, "ikan-langka": 4500, "telur-emas": 5400, "susu-premium": 10500 },
    services: [],
  },
  slamet: {
    shopName: "Warung Bakso",
    stock: [
      { id: "bakso", price: 4000, eatNow: true },
      { id: "es-teh", price: 1000 },
    ],
    buyback: { kangkung: 2000, ikan: 1900, "ikan-langka": 5000 },
    services: [],
  },
  rina: {
    shopName: "Indomaret",
    stock: [
      { id: "roti", price: 1500 },
      { id: "susu", price: 2000 },
      { id: "permen", price: 500 },
      { id: "baterai", price: 2500 },
    ],
    buyback: { bunga: 1200, kangkung: 1200, "telur-ayam": 1500, "susu-kambing": 3500, "susu-sapi": 3000, "gel-slime": 1800, "kristal-mata": 5000 },
    services: [],
  },
  fajar: {
    shopName: "Alfamart",
    stock: [
      { id: "roti", price: 1400 },
      { id: "susu", price: 2100 },
      { id: "mie-instan", price: 1100 },
      { id: "permen", price: 500 },
    ],
    buyback: { bunga: 1100, kangkung: 1250, "susu-kambing": 3700, "susu-sapi": 3200, "kristal-mata": 4500 },
    services: [],
  },
  maya: {
    shopName: "Apotek Kita",
    stock: [
      { id: "obat", price: 3500 },
      { id: "vitamin", price: 2500 },
      { id: "perban", price: 1500 },
      { id: "gel-bunga", price: 1200 },
    ],
    buyback: { bunga: 1800, "gel-slime": 2500 },
    services: [],
  },
  ardi: {
    shopName: "Barbershop",
    stock: [],
    buyback: {},
    services: [
      {
        id: "potong",
        name: "Potong Rambut",
        price: 5000,
        desc: "Potong dan ganti warna rambut Raka. Gratis setelah misi Ardi selesai.",
      },
    ],
  },
  dewi: {
    shopName: "Laundry Express",
    stock: [],
    buyback: {},
    services: [
      {
        id: "cuci",
        name: "Cuci Pakaian",
        price: 4000,
        desc: "Baju berkebun Raka dicuci bersih dan wangi.",
      },
    ],
  },
  riko: {
    shopName: "Konter Pulsa",
    stock: [
      { id: "pulsa", price: 5000 },
      { id: "paket-data", price: 10000 },
      { id: "kartu-perdana", price: 3000 },
    ],
    buyback: {},
    services: [],
  },
};

/** Tabel tanaman kebun: harga bibit, lama tumbuh (hari disiram),
 *  harga jual dasar hasil panen, dan musim cocoknya. Di luar musim
 *  cocok tanaman tumbuh 1 hari lebih lama, bukan gagal. */
export interface CropDef {
  id: string;
  name: string;
  seedPrice: number;
  sellPrice: number;
  days: number;
  seasons: string[];
}
export const CROP_TABLE: CropDef[] = [
  { id: "kangkung", name: "Kangkung", seedPrice: 500, sellPrice: 1500, days: 2, seasons: ["Awal Hujan", "Puncak Hujan"] },
  { id: "bayam", name: "Bayam", seedPrice: 250, sellPrice: 1200, days: 2, seasons: ["Awal Hujan", "Puncak Hujan"] },
  { id: "sawi", name: "Sawi", seedPrice: 300, sellPrice: 1400, days: 3, seasons: ["Awal Hujan", "Puncak Hujan"] },
  { id: "timun", name: "Timun", seedPrice: 400, sellPrice: 1800, days: 3, seasons: ["Awal Kemarau"] },
  { id: "kacang-panjang", name: "Kacang Panjang", seedPrice: 450, sellPrice: 2000, days: 4, seasons: ["Awal Kemarau"] },
  { id: "tomat", name: "Tomat", seedPrice: 600, sellPrice: 2800, days: 4, seasons: ["Awal Kemarau"] },
  { id: "terong", name: "Terong", seedPrice: 550, sellPrice: 2500, days: 4, seasons: ["Awal Kemarau"] },
  { id: "wortel", name: "Wortel", seedPrice: 500, sellPrice: 2400, days: 5, seasons: ["Puncak Kemarau"] },
  { id: "cabai", name: "Cabai", seedPrice: 700, sellPrice: 3500, days: 5, seasons: ["Awal Kemarau"] },
  { id: "jagung", name: "Jagung", seedPrice: 800, sellPrice: 4000, days: 6, seasons: ["Puncak Kemarau"] },
  { id: "labu", name: "Labu", seedPrice: 900, sellPrice: 4500, days: 7, seasons: ["Puncak Kemarau"] },
];

/* Stok bibit + harga beli hasil panen per toko mengikuti pola lama:
   Toko Kelontong lengkap harga dasar, Warung Madura sebagian bibit
   lebih mahal dan membeli lebih murah, Warteg & Warung Bakso membeli
   sayur paling tinggi, Indomaret/Alfamart membeli sebagian lebih
   murah. Kangkung mempertahankan harga lamanya di tiap toko. */
(function applyCropCommerce() {
  const round50 = (n: number) => Math.max(50, Math.round(n / 50) * 50);
  const jaya = SHOP_COMMERCE.jaya;
  const herman = SHOP_COMMERCE.herman;
  const yuni = SHOP_COMMERCE.yuni;
  const slamet = SHOP_COMMERCE.slamet;
  const rina = SHOP_COMMERCE.rina;
  const fajar = SHOP_COMMERCE.fajar;
  if (!jaya || !herman || !yuni || !slamet || !rina || !fajar) return;
  const hermanSeeds = new Set(["bayam", "sawi", "timun", "cabai", "tomat"]);
  for (const crop of CROP_TABLE) {
    const seedId = `bibit-${crop.id}` as ItemId;
    const cropId = crop.id as ItemId;
    if (crop.id !== "kangkung") {
      jaya.stock.push({ id: seedId, price: crop.seedPrice });
      if (hermanSeeds.has(crop.id)) {
        herman.stock.push({ id: seedId, price: round50(crop.seedPrice * 1.4) });
      }
      jaya.buyback[cropId] = crop.sellPrice;
      herman.buyback[cropId] = round50(crop.sellPrice * 0.87);
      yuni.buyback[cropId] = round50(crop.sellPrice * 1.45);
      slamet.buyback[cropId] = round50(crop.sellPrice * 1.33);
    }
    if (["bayam", "sawi", "tomat", "timun"].includes(crop.id)) {
      rina.buyback[cropId] = round50(crop.sellPrice * 0.8);
      fajar.buyback[cropId] = round50(crop.sellPrice * 0.83);
    }
  }
})();
