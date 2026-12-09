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
