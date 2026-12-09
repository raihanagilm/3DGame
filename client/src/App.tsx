import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getStoredSession, UnauthorizedError } from "./api";
import { initGame } from "./game";
import { LIVESTOCK_CATALOG, SHOP_COMMERCE, WEAPON_CATALOG } from "./shops";
import { BossMiniGame } from "./BossMiniGame";
import { playSfx, unlockSfx } from "./boss/game/sfx";
import { MainMenu, type MenuItem } from "./MainMenu";
import { ENCYCLOPEDIA, encPieces, type EncCategory } from "./encyclopedia";
import type {
CropId,
Friendship,
GameEvent,
GameHandle,
GameState,
InventoryItem,
ItemId,
NpcId,
QuestSummary,
RegionId,
SkillSummary,
SlotId,
} from "./saveTypes";

type Panel = "none" | "bag" | "save" | "quests" | "shop" | "minigame" | "skills" | "minigames" | "encyclopedia" | "pause" | "howto" | "settings";
type Screen = "menu" | "world";
type MenuView = "main" | "story" | "load";

const SLOT_LABELS: Record<SlotId, string> = {
  "1": "Slot 1",
  "2": "Slot 2",
  "3": "Slot 3",
  autosave: "Autosave",
};
const SLOT_ORDER: SlotId[] = ["1", "2", "3", "autosave"];

const ITEM_META: Record<ItemId, { name: string; desc: string }> = {
  "bibit-kangkung": {
    name: "Bibit Kangkung",
    desc: "Sayur daun, tumbuh 2 hari disiram. Cocok musim hujan. Pilih dari tas untuk menanam.",
  },
  kangkung: {
    name: "Kangkung",
    desc: "Hasil panen. Jual di kotak penjualan dekat gudang, atau beri ke Kakek Tono dan Kevin.",
  },
  "bibit-bayam": { name: "Bibit Bayam", desc: "Sayur daun, tumbuh 2 hari disiram. Cocok musim hujan. Pilih dari tas untuk menanam." },
  bayam: { name: "Bayam", desc: "Hasil panen. Jual di kotak penjualan atau ke toko; Warteg dan Warung Bakso membeli lebih tinggi." },
  "bibit-sawi": { name: "Bibit Sawi", desc: "Sayur daun, tumbuh 3 hari disiram. Cocok musim hujan. Pilih dari tas untuk menanam." },
  sawi: { name: "Sawi", desc: "Hasil panen. Jual di kotak penjualan atau ke toko; Warteg dan Warung Bakso membeli lebih tinggi." },
  "bibit-cabai": { name: "Bibit Cabai", desc: "Sayur buah, tumbuh 5 hari disiram. Cocok Awal Kemarau. Pilih dari tas untuk menanam." },
  cabai: { name: "Cabai", desc: "Hasil panen bernilai tinggi. Jual di kotak penjualan atau ke toko." },
  "bibit-tomat": { name: "Bibit Tomat", desc: "Sayur buah, tumbuh 4 hari disiram. Cocok Awal Kemarau. Pilih dari tas untuk menanam." },
  tomat: { name: "Tomat", desc: "Hasil panen. Jual di kotak penjualan atau ke toko; Warteg dan Warung Bakso membeli lebih tinggi." },
  "bibit-terong": { name: "Bibit Terong", desc: "Sayur buah, tumbuh 4 hari disiram. Cocok Awal Kemarau. Pilih dari tas untuk menanam." },
  terong: { name: "Terong", desc: "Hasil panen. Jual di kotak penjualan atau ke toko." },
  "bibit-wortel": { name: "Bibit Wortel", desc: "Tumbuh 5 hari disiram. Cocok Puncak Kemarau. Pilih dari tas untuk menanam." },
  wortel: { name: "Wortel", desc: "Hasil panen. Jual di kotak penjualan atau ke toko." },
  "bibit-jagung": { name: "Bibit Jagung", desc: "Tumbuh 6 hari disiram. Cocok Puncak Kemarau. Pilih dari tas untuk menanam." },
  jagung: { name: "Jagung", desc: "Hasil panen bernilai tinggi. Jual di kotak penjualan atau ke toko." },
  "bibit-kacang-panjang": { name: "Bibit Kacang Panjang", desc: "Sayur buah, tumbuh 4 hari disiram. Cocok Awal Kemarau. Pilih dari tas untuk menanam." },
  "kacang-panjang": { name: "Kacang Panjang", desc: "Hasil panen. Jual di kotak penjualan atau ke toko." },
  "bibit-timun": { name: "Bibit Timun", desc: "Sayur buah, tumbuh 3 hari disiram. Cocok Awal Kemarau. Pilih dari tas untuk menanam." },
  timun: { name: "Timun", desc: "Hasil panen. Jual di kotak penjualan atau ke toko; Warteg dan Warung Bakso membeli lebih tinggi." },
  "bibit-labu": { name: "Bibit Labu", desc: "Tumbuh 7 hari disiram. Cocok Puncak Kemarau. Pilih dari tas untuk menanam." },
  labu: { name: "Labu", desc: "Hasil panen paling bernilai. Jual di kotak penjualan atau ke toko." },
  bunga: {
    name: "Bunga",
    desc: "Dipetik dari taman bunga. Nadia dan Nenek Aminah menyukainya.",
  },
  pupuk: {
    name: "Pupuk Kompos",
    desc: "Pakai pada petak yang ditanami untuk mempercepat tumbuh 1 tahap.",
  },
  obat: {
    name: "Obat",
    desc: "Dari Apotek Kita. Memulihkan stamina Raka saat dipakai dari tas.",
  },
  "bibit-bunga": { name: "Bibit Bunga", desc: "Tanam di taman bunga kebun yang sudah dipetik supaya mekar lagi." },
  "pakan-ikan": { name: "Pakan Ikan", desc: "Taburkan di tepi kolam ikan kebun." },
  "mie-instan": { name: "Mie Instan", desc: "Makanan darurat. Pakai dari tas, stamina +15." },
  kopi: { name: "Kopi Sachet", desc: "Pakai dari tas, stamina +10." },
  gula: { name: "Gula", desc: "Bahan dapur dari Warung Madura." },
  "nasi-rames": { name: "Nasi Rames", desc: "Dari Warteg Bahari. Pakai dari tas, stamina +30." },
  "es-teh": { name: "Es Teh", desc: "Pakai dari tas, stamina +5." },
  gorengan: { name: "Gorengan", desc: "Pakai dari tas, stamina +8." },
  bakso: { name: "Bakso", desc: "Dari Warung Bakso. Pakai dari tas, stamina +40." },
  roti: { name: "Roti", desc: "Pakai dari tas, stamina +10." },
  susu: { name: "Susu Kotak", desc: "Pakai dari tas, stamina +15." },
  permen: { name: "Permen", desc: "Pakai dari tas, stamina +3." },
  baterai: { name: "Baterai", desc: "Untuk senter dan radio di rumah Kakek." },
  vitamin: { name: "Vitamin", desc: "Dari Apotek Kita. Pakai dari tas, stamina +20." },
  perban: { name: "Perban", desc: "Untuk luka kecil saat berkebun." },
  pulsa: { name: "Pulsa", desc: "Pulsa telepon dari Konter Mas Riko." },
  "paket-data": { name: "Paket Data", desc: "Paket data internet dari Konter Mas Riko." },
  "kartu-perdana": { name: "Kartu Perdana", desc: "Kartu perdana baru dari Konter Mas Riko." },
  "pakan-ternak": { name: "Pakan Ternak", desc: "Beri ke ayam, bebek, kambing, atau sapi di kandang dekat gudang." },
  "telur-ayam": { name: "Telur Ayam", desc: "Hasil ayam kandang. Jual ke Warteg atau Indomaret, atau pakai untuk stamina +8." },
  "telur-bebek": { name: "Telur Bebek", desc: "Hasil bebek kandang. Jual ke Toko Kelontong, atau pakai untuk stamina +10." },
  "susu-kambing": { name: "Susu Kambing", desc: "Hasil kambing kandang. Jual ke Warteg, Indomaret, atau Alfamart." },
  "susu-sapi": { name: "Susu Sapi", desc: "Hasil sapi kandang. Jual ke Warteg, Indomaret, atau Alfamart." },
  "gel-bunga": { name: "Gel Bunga", desc: "Gel wangi dari Apotek Kita. Berikan kepada penguasa Slime di Rawa Lendir." },
  "gel-slime": { name: "Gel Slime", desc: "Sumber daya Rawa Lendir. Pakai pada petak tertanam untuk tumbuh 1 tahap, atau jual." },
  "batu-inti": { name: "Batu Inti", desc: "Sumber daya Tebing Batu Karang. Jual ke Kelontong atau Warung Madura." },
  "kristal-mata": { name: "Kristal Mata", desc: "Sumber daya Gua Mata Satu. Jual ke Indomaret atau Alfamart." },
  guano: { name: "Guano", desc: "Pupuk alami Gua Seribu Sayap. Pakai pada petak tertanam atau jual ke Kelontong." },
  "bara-abadi": { name: "Bara Abadi", desc: "Sumber daya Kawah Tanah Merah. Jual ke Warung Madura atau Kelontong." },
  sabit: { name: "Sabit", desc: "Senjata cepat untuk anak buah monster di bagian luar wilayah. Pilih dari toolbar senjata." },
  palu: { name: "Palu", desc: "Hadiah misi Dimas. Lambat, kerusakan besar, juga memecah bongkahan batu." },
  "makanan-rumahan": { name: "Makanan Rumahan", desc: "Masakan Nenek Aminah. Pakai dari tas, stamina +50." },
  "makanan-mewah": { name: "Makanan Mewah", desc: "Jamuan Bu Clara. Pakai dari tas, stamina +80." },
  "pupuk-bunga": { name: "Pupuk Bunga", desc: "Dari Bu Ratna. Pakai pada petak tertanam untuk tumbuh 1 tahap." },
  "bingkai-foto": { name: "Bingkai Foto", desc: "Koleksi hadiah misi Putri." },
  "layangan-koleksi": { name: "Layangan", desc: "Koleksi hadiah misi Bima." },
  "stiker-bunga": { name: "Stiker Bunga", desc: "Koleksi hadiah misi Sari." },
  ikan: { name: "Ikan", desc: "Hasil memancing di kolam kebun. Jual di Warteg atau Warung Bakso." },
  "ikan-langka": { name: "Ikan Langka", desc: "Tangkapan langka dari kolam kebun, harganya mahal." },
  "telur-emas": { name: "Telur Emas", desc: "Produk istimewa ternak (skill Berternak Lv5+), harga 3x telur biasa." },
  "susu-premium": { name: "Susu Premium", desc: "Produk istimewa ternak (skill Berternak Lv5+), harga 3x susu biasa." },
};

const USABLE_ITEMS: ItemId[] = [
  "obat", "vitamin", "nasi-rames", "bakso", "es-teh", "gorengan", "roti",
  "susu", "permen", "mie-instan", "kopi", "bibit-bunga", "pakan-ikan",
  "pakan-ternak", "telur-ayam", "telur-bebek", "susu-kambing", "susu-sapi",
  "gel-slime", "guano", "pupuk", "pupuk-bunga", "makanan-rumahan", "makanan-mewah",
];

const NPC_NAMES: Record<NpcId, string> = {
  kakek: "Kakek Tono",
  nadia: "Nadia",
  nenek: "Nenek Aminah",
  kevin: "Kevin",
  bima: "Bima",
  sari: "Sari",
  rina: "Rina (Indomaret)",
  fajar: "Fajar (Alfamart)",
  maya: "Maya (Apotek Kita)",
  ardi: "Ardi (Barbershop)",
  dewi: "Dewi (Laundry Express)",
  herman: "Cak Herman (Warung Madura)",
  jaya: "Pak Jaya (Toko Kelontong)",
  yuni: "Bu Yuni (Warteg Bahari)",
  slamet: "Mas Slamet (Warung Bakso)",
  riko: "Mas Riko (Konter Pulsa)",
  budi: "Pak Budi",
  ratna: "Bu Ratna",
  dimas: "Dimas",
  putri: "Putri",
  hendra: "Pak Hendra",
  clara: "Bu Clara",
};

function ItemIcon({ id }: { id: ItemId }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    "aria-hidden": true,
  };
  if (id.startsWith("bibit-") && id !== "bibit-bunga")
    return (
      <svg {...common}>
        <path d="M12 21 V11" />
        <path d="M12 11 q-6 0 -7 -6 q6 0 7 6" />
        <path d="M12 9 q0 -6 6 -7 q0 6 -6 7" />
      </svg>
    );
  if (["kangkung","bayam","sawi","cabai","tomat","terong","wortel","jagung","kacang-panjang","timun","labu"].includes(id))
    return (
      <svg {...common}>
        <path d="M7 21 q-1 -8 3 -14 M12 21 q0 -9 2 -15 M17 21 q1 -7 -2 -12" />
        <path d="M10 7 q-4 -3 -6 0 q3 3 6 0 M14 6 q1 -4 5 -4 q0 4 -5 4" />
      </svg>
    );
  if (id === "bunga")
    return (
      <svg {...common}>
        <circle cx="12" cy="9" r="2.2" />
        <path d="M12 3.5 a2.4 2.4 0 1 1 0.1 0 M6 7 a2.4 2.4 0 1 1 0.1 0 M18 7 a2.4 2.4 0 1 1 0.1 0 M8 12.5 a2.4 2.4 0 1 1 0.1 0 M16 12.5 a2.4 2.4 0 1 1 0.1 0" />
        <path d="M12 14 v7" />
      </svg>
    );
  if (id === "obat")
    return (
      <svg {...common}>
        <path d="M9 3 h6 M10 3 v4 l-2 3 v10 a1 1 0 0 0 1 1 h6 a1 1 0 0 0 1 -1 V10 l-2 -3 V3" />
        <path d="M12 12 v6 M9 15 h6" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M6 9 h12 l-1.5 11 h-9 Z" />
      <path d="M9 9 q3 -5 6 0" />
      <path d="M9.5 14 q2.5 -2 5 0" />
    </svg>
  );
}

function formatRp(n: number) {
  return "Rp" + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
function formatSavedAt(iso: string) {
  return new Date(iso).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
function clockNow() {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}.${mm}`;
}
const CROP_ITEMS = new Set(["kangkung", "bayam", "sawi", "cabai", "tomat", "terong", "wortel", "jagung", "kacang-panjang", "timun", "labu", "bunga"]);
const ANIMAL_ITEMS = new Set(["telur-ayam", "telur-bebek", "susu-kambing", "susu-sapi", "telur-emas", "susu-premium"]);
const FISH_ITEMS = new Set(["ikan", "ikan-langka"]);
function sellPriceFinal(skills: SkillSummary[], itemId: string, base: number) {
  const lv = (id: string) => skills.find((sk) => sk.id === id)?.level ?? 1;
  const pct = CROP_ITEMS.has(itemId) ? lv("bertani") * 2
    : ANIMAL_ITEMS.has(itemId) ? lv("berternak") * 2
    : FISH_ITEMS.has(itemId) ? lv("memancing") * 2 : 0;
  return Math.round(base * (1 + pct / 100));
}
function buyPriceFinal(skills: SkillSummary[], base: number) {
  const lv = skills.find((sk) => sk.id === "komunikasi")?.level ?? 1;
  return Math.max(1, Math.round(base * (1 - Math.min(10, lv - 1) / 100)));
}
function hearts(n: number) {
  return "♥".repeat(n) + "♡".repeat(10 - n);
}

function GameApp({
  username,
  onLogout,
}: {
  username: string;
  onLogout: () => void;
}) {
  const queryClient = useQueryClient();
  const gameRef = useRef<GameHandle | null>(null);
  const [panel, setPanel] = useState<Panel>("none");
  const [screen, setScreen] = useState<Screen>("menu");
  const [menuView, setMenuView] = useState<MenuView>("main");
  const [confirmNew, setConfirmNew] = useState(false);
  const [exiting, setExiting] = useState(false);
  const pendingEntryRef = useRef<{ kind: "new" } | { kind: "load"; slot: SlotId } | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([
    { id: "bibit-kangkung", qty: 10 },
    { id: "bibit-bayam", qty: 5 },
  ]);
  const [friendship, setFriendship] = useState<Friendship>({
    kakek: 0,
    nadia: 0,
    nenek: 0,
    kevin: 0,
  });
  const [quests, setQuests] = useState<QuestSummary[]>([]);
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [questTab, setQuestTab] = useState<"main" | "side" | "daily">("side");
  const [selectedQuest, setSelectedQuest] = useState<string | null>(null);
  const [minigameRecords, setMinigameRecords] = useState<Record<string, number>>({});
  const [freeGame, setFreeGame] = useState<RegionId | null>(null);
  const [encUnlocked, setEncUnlocked] = useState<Record<string, boolean | number>>({});
  const [recoveredRegions, setRecoveredRegions] = useState(0);
  const [encTab, setEncTab] = useState<EncCategory>("karakter");
  const [freeResult, setFreeResult] = useState<{ region: RegionId; score: number; stars: number; isRecord: boolean } | null>(null);
  const [money, setMoney] = useState(25000);
  const [shop, setShop] = useState<{ npc: string; tab: "buy" | "sell" | "livestock" | "weapons" } | null>(null);
  const [bossRegion, setBossRegion] = useState<RegionId | null>(null);
  const [shopMsg, setShopMsg] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<ItemId | null>(null);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [areaBanner, setAreaBanner] = useState<string | null>(null);
  const [currentArea, setCurrentArea] = useState<{ name: string; blurb: string }>({
    name: "Kebun Kakek Tono",
    blurb:
      "Hidupkan lagi kebun ini. Cangkul petak, tanam bibit sayuran dari tas, siram tiap hari, panen, lalu jual di kotak dekat gudang. Pohon rambutan raksasa di tengah menunggu kebunnya subur lagi. Lewat gerbang selatan ada Kampung Tengah dan Jalan Kampung.",
  });
  const [infoCollapsed, setInfoCollapsed] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem("kebun-raka-info-collapsed");
      if (stored !== null) return stored === "1";
    } catch { /* abaikan */ }
    return typeof window !== "undefined" && window.innerWidth < 720;
  });
  const [minimapBig, setMinimapBig] = useState(false);
  const toggleInfo = () => {
    setInfoCollapsed((v) => {
      try { localStorage.setItem("kebun-raka-info-collapsed", v ? "0" : "1"); } catch { /* abaikan */ }
      return !v;
    });
  };
  const areaTimer = useRef<number | null>(null);

  const savesQuery = useQuery({
    queryKey: ["saves"],
    queryFn: () => api.listSaves({}),
  });
  const saves = savesQuery.data?.saves ?? [];
  const latestSave = [...saves].sort((a, b) =>
    b.updated_at.localeCompare(a.updated_at),
  )[0];

  const saveMutation = useMutation({
    mutationFn: (args: { slot: SlotId; state: GameState }) => api.saveGame(args),
    onSuccess: (_data, args) => {
      setSaveStatus(`Tersimpan ✓ jam ${clockNow()} (${SLOT_LABELS[args.slot]})`);
      void queryClient.invalidateQueries({ queryKey: ["saves"] });
    },
    onError: (error) => {
      console.error("saveGame gagal", error);
      setSaveStatus("Gagal menyimpan. Coba lagi dari menu Simpan.");
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (slot: SlotId) => api.deleteSave({ slot }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["saves"] });
    },
    onError: () => {
      setSaveStatus("Gagal menghapus simpanan. Coba lagi.");
    },
  });

  const panelRef = useRef(panel);
  panelRef.current = panel;
  const freeGameRef = useRef(freeGame);
  freeGameRef.current = freeGame;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Saat mini game berjalan, Escape milik menu jeda permainan.
      if (freeGameRef.current || panelRef.current === "minigame") return;
      if (panelRef.current !== "none") setPanel("none");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const profileQuery = useQuery({
    queryKey: ["profile-save", latestSave?.slot, latestSave?.updated_at],
    queryFn: () => api.getSave({ slot: latestSave!.slot }),
    enabled: screen === "menu" && !!latestSave,
  });
  useEffect(() => {
    const state = profileQuery.data?.save?.state;
    if (screen !== "menu" || !state) return;
    if (state.minigameRecords) setMinigameRecords(state.minigameRecords);
    if (state.encyclopedia) setEncUnlocked(state.encyclopedia.unlocked);
    if (state.regions) {
      setRecoveredRegions(
        Object.values(state.regions).filter((r) => r?.status === "pulih").length,
      );
    }
  }, [screen, profileQuery.data]);

  const saveMutateRef = useRef(saveMutation.mutate);
  saveMutateRef.current = saveMutation.mutate;

  useEffect(() => {
    if (screen !== "world" || gameRef.current) return;
    const handleEvent = (event: GameEvent) => {
      if (event.type === "state") {
        setInventory(event.inventory);
        setFriendship(event.friendship);
        setQuests(event.quests);
        setMoney(event.money);
        if (event.skills) setSkills(event.skills);
        if (event.minigameRecords) setMinigameRecords(event.minigameRecords);
        if (event.encyclopedia) setEncUnlocked(event.encyclopedia);
        if (typeof event.recovered === "number") setRecoveredRegions(event.recovered);
      } else if (event.type === "shop") {
        setShop({ npc: event.npc, tab: event.tab });
        setShopMsg(null);
        setPanel("shop");
      } else if (event.type === "minigame") {
        setBossRegion(event.region);
        setPanel("minigame");
      } else if (event.type === "area") {
        setCurrentArea({
          name: event.name,
          blurb: event.blurb ?? "",
        });
        setAreaBanner(event.name);
        if (areaTimer.current) window.clearTimeout(areaTimer.current);
        areaTimer.current = window.setTimeout(() => setAreaBanner(null), 2800);
      } else if (event.type === "autosave") {
        saveMutateRef.current({ slot: "autosave", state: event.state });
      } else if (event.type === "key") {
        if (event.key === "bag") {
          setPanel((p) => (p === "bag" ? "none" : p === "none" ? "bag" : p));
        } else if (event.key === "quests") {
          setPanel((p) => (p === "quests" ? "none" : p === "none" ? "quests" : p));
        } else if (event.key === "escape") {
          if (panelRef.current !== "none") {
            setPanel("none");
            setConfirmKey(null);
          } else {
            setPanel("pause");
          }
        }
      }
    };
    const game = initGame({ onEvent: handleEvent }) as GameHandle;
    gameRef.current = game;
    const pending = pendingEntryRef.current;
    pendingEntryRef.current = null;
    if (pending?.kind === "new") {
      game.newGame();
    } else if (pending?.kind === "load") {
      const slot = pending.slot;
      void (async () => {
        try {
          const result = await api.getSave({ slot });
          if (result.save && gameRef.current === game) {
            game.restore(result.save.state as GameState);
            setSaveStatus(`Dimuat dari ${SLOT_LABELS[slot]} ✓`);
            game.toast(
              `Progress dimuat dari ${SLOT_LABELS[slot]}. Hari ke-${result.save.state.day}, ${result.save.state.season}.`,
              3800,
            );
          }
        } catch {
          setSaveStatus("Gagal memuat simpanan. Coba lagi dari menu Simpan.");
        }
      })();
    }
  }, [screen]);

  const paused = screen === "world" && panel !== "none";
  useEffect(() => {
    gameRef.current?.setPaused(paused);
    if (!paused) gameRef.current?.grabFocus();
  }, [paused]);

  const closePanel = () => {
    setPanel("none");
    setConfirmKey(null);
  };

  const doSave = async (slot: SlotId) => {
    const game = gameRef.current;
    if (!game) return;
    setBusySlot(`save-${slot}`);
    try {
      await saveMutation.mutateAsync({ slot, state: game.snapshot() });
      game.toast(`Progress tersimpan di ${SLOT_LABELS[slot]}.`);
      closePanel();
    } catch {
      /* onError sudah menampilkan status */
    } finally {
      setBusySlot(null);
      setConfirmKey(null);
    }
  };

  const doLoad = async (slot: SlotId) => {
    const game = gameRef.current;
    if (!game) return;
    setBusySlot(`load-${slot}`);
    try {
      const result = await api.getSave({ slot });
      if (result.save) {
        game.restore(result.save.state as GameState);
        setSaveStatus(`Dimuat dari ${SLOT_LABELS[slot]} ✓`);
        game.toast(
          `Progress dimuat dari ${SLOT_LABELS[slot]}. Hari ke-${result.save.state.day}, ${result.save.state.season}.`,
          3800,
        );
      } else {
        setSaveStatus(`Slot ${SLOT_LABELS[slot]} kosong.`);
      }
      closePanel();
    } catch {
      setSaveStatus("Gagal memuat simpanan. Coba lagi.");
    } finally {
      setBusySlot(null);
    }
  };

  const doDelete = async (slot: SlotId) => {
    setBusySlot(`delete-${slot}`);
    try {
      await deleteMutation.mutateAsync(slot);
      setSaveStatus(`Simpanan ${SLOT_LABELS[slot]} dihapus.`);
    } catch {
      /* onError sudah menampilkan status */
    } finally {
      setBusySlot(null);
      setConfirmKey(null);
    }
  };

  const useFertilizer = () => {
    if (gameRef.current?.useFertilizer()) closePanel();
  };

  const enterWorld = (entry: { kind: "new" } | { kind: "load"; slot: SlotId }) => {
    pendingEntryRef.current = entry;
    setConfirmNew(false);
    setPanel("none");
    setSaveStatus(null);
    setScreen("world");
  };

  const exitToMainMenu = async () => {
    const game = gameRef.current;
    if (!game || exiting) return;
    setExiting(true);
    try {
      await saveMutation.mutateAsync({ slot: "autosave", state: game.snapshot() });
    } catch {
      setExiting(false);
      return; // onError sudah menampilkan status; tetap di dunia supaya progress tidak hilang
    }
    game.destroy();
    gameRef.current = null;
    setPanel("none");
    setConfirmKey(null);
    setFreeGame(null);
    setBossRegion(null);
    setMenuView("main");
    setScreen("menu");
    setExiting(false);
  };

  const encOpened = ENCYCLOPEDIA.filter((e) => encPieces(encUnlocked, e) >= e.lines.length).length;
  const menuHeading = menuView === "story" ? "Mode Cerita" : menuView === "load" ? "Muat Permainan" : "Pilih Mode";
  const menuItems: MenuItem[] =
    menuView === "main"
      ? [
          { id: "story", label: "Mode Cerita", desc: "Masuk ke dunia simulasi Kebun Kakek Tono: berkebun, berteman dengan warga, dan pulihkan lima wilayah monster." },
          { id: "minigames", label: "Mini Games Bebas", desc: "Lima permainan bebas tanpa batas waktu, kejar skor setinggi-tingginya tanpa mengubah progres cerita." },
          { id: "encyclopedia", label: "Ensiklopedia", badge: `${encOpened}/${ENCYCLOPEDIA.length}`, desc: "Kumpulan catatan karakter, monster, dan bangunan yang sudah kamu kenali." },
          { id: "howto", label: "Cara Bermain", desc: "Lihat kontrol dan penjelasan singkat cara bermain Kebun Raka." },
          { id: "settings", label: "Pengaturan", desc: "Atur tampilan awal panel info dan minimap di dunia simulasi." },
          { id: "logout", label: "Keluar Akun", desc: `Keluar dari akun ${username}. Semua progress, simpanan, dan rekor tetap tersimpan aman di akun ini.` },
        ]
      : menuView === "story"
        ? [
            ...(latestSave
              ? [{
                  id: "continue",
                  label: "Lanjutkan",
                  badge: `Hari ke-${latestSave.day}`,
                  desc: `Lanjutkan simpanan terakhir di ${SLOT_LABELS[latestSave.slot]}: Hari ke-${latestSave.day}, uang ${formatRp(latestSave.money)}, disimpan ${formatSavedAt(latestSave.updated_at)}.`,
                }]
              : []),
            {
              id: "new",
              label: confirmNew ? "Yakin? Mulai Baru" : "Permainan Baru",
              desc: confirmNew
                ? "Permainan baru dimulai dari Hari ke-1. Autosave akan tertimpa saat Raka tidur atau kembali ke menu utama. Pilih lagi untuk mulai."
                : "Mulai cerita dari awal sebagai Raka yang baru tiba di kebun Kakek Tono.",
            },
            { id: "load", label: "Muat Permainan", desc: "Pilih salah satu slot simpanan di database untuk dimuat." },
            { id: "back", label: "Kembali", desc: "Kembali ke pilihan mode." },
          ]
        : [
            ...SLOT_ORDER.map((slot) => {
              const preview = saves.find((sv) => sv.slot === slot);
              return {
                id: `load-${slot}`,
                label: SLOT_LABELS[slot],
                badge: preview ? `Hari ke-${preview.day}` : "Kosong",
                desc: preview
                  ? `${SLOT_LABELS[slot]}: Hari ke-${preview.day}, uang ${formatRp(preview.money)}, disimpan ${formatSavedAt(preview.updated_at)}.`
                  : `${SLOT_LABELS[slot]} masih kosong.`,
                disabled: !preview,
              };
            }),
            { id: "back", label: "Kembali", desc: "Kembali ke Mode Cerita." },
          ];

  const handleMenuSelect = (id: string) => {
    setSaveStatus(null);
    if (id === "story") { setConfirmNew(false); setMenuView("story"); }
    else if (id === "logout") { onLogout(); }
    else if (id === "minigames") { unlockSfx(); playSfx("menu"); setFreeResult(null); setPanel("minigames"); }
    else if (id === "encyclopedia") setPanel("encyclopedia");
    else if (id === "howto") setPanel("howto");
    else if (id === "settings") setPanel("settings");
    else if (id === "continue" && latestSave) enterWorld({ kind: "load", slot: latestSave.slot });
    else if (id === "new") {
      if (confirmNew || saves.length === 0) enterWorld({ kind: "new" });
      else setConfirmNew(true);
    }
    else if (id === "load") setMenuView("load");
    else if (id.startsWith("load-")) enterWorld({ kind: "load", slot: id.slice(5) as SlotId });
    else if (id === "back") handleMenuBack();
  };
  const handleMenuBack = () => {
    if (panelRef.current !== "none") { setPanel("none"); return; }
    setConfirmNew(false);
    if (menuView === "load") setMenuView("story");
    else if (menuView === "story") setMenuView("main");
  };

  const shopData = shop ? SHOP_COMMERCE[shop.npc] : undefined;
  const selectedMeta = selectedItem ? ITEM_META[selectedItem] : null;
  const selectedQty = selectedItem
    ? (inventory.find((it) => it.id === selectedItem)?.qty ?? 0)
    : 0;

  return (
    <div className="game-root">
      {screen === "menu" && panel === "none" && (
        <MainMenu
          key={menuView}
          heading={menuHeading}
          items={menuItems}
          status={savesQuery.isPending ? "Memuat data simpan…" : saveStatus}
          onSelect={handleMenuSelect}
          onBack={handleMenuBack}
          suspended={panel !== "none"}
        />
      )}
      {screen === "world" && (
        <>
      <div id="scene" aria-label="Kebun Kakek Tono" />
      <div id="error" role="alert" />

      <header id="hud">
        <div className="group">
          <div className="stat plate">
            <span className="label" id="hud-season">
              Awal Kemarau
            </span>
            <span className="value">
              <span id="hud-day">Hari ke-1</span>{" "}
              <small id="hud-clock">06.00</small>
            </span>
          </div>
          <div className="stat plate" id="stamina-wrap">
            <span className="label">
              Stamina <span id="hud-stamina-num">100</span>
            </span>
            <div id="stamina-bar">
              <div id="stamina-fill" />
            </div>
          </div>
        </div>
        <div className="group">
          <div className="stat plate">
            <span className="label">Uang</span>
            <span className="value" id="hud-money">
              Rp25.000
            </span>
          </div>
          <div className="stat plate">
            <span className="label">Bibit / Hasil Panen</span>
            <span className="value" id="hud-harvest">
              10 / 0
            </span>
          </div>
        </div>
      </header>

      <section id="objective" className={`plate${infoCollapsed ? " collapsed" : ""}`}>
        <div
          className="objective-head"
          onClick={infoCollapsed ? toggleInfo : undefined}
          role={infoCollapsed ? "button" : undefined}
          aria-label={infoCollapsed ? "Buka panel info" : undefined}
        >
          <h1 id="objective-title">{currentArea.name}</h1>
          {infoCollapsed && (
            <span className="objective-summary">
              • Tujuan:{" "}
              {quests.find((q) => q.category === "main" && q.status === "active")
                ?.objective ?? "panen kangkung pertamamu"}
            </span>
          )}
          <button
            id="info-toggle"
            aria-label={infoCollapsed ? "Buka panel info" : "Minimize panel info"}
            aria-expanded={!infoCollapsed}
            onClick={(e) => { e.stopPropagation(); e.currentTarget.blur(); toggleInfo(); }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <path d="M5 12 H19" />
              {infoCollapsed && <path d="M12 5 V19" />}
            </svg>
          </button>
        </div>
        {!infoCollapsed && (
          <>
            <p>{currentArea.blurb}</p>
            <div className="progress" id="objective-progress">
              Tujuan:{" "}
              {quests.find((q) => q.category === "main" && q.status === "active")
                ?.objective ?? "panen kangkung pertamamu."}
            </div>
            {quests.find((q) => q.category === "main" && q.status === "active") && (
              <div className="main-quest-hud">
                ★ Misi Utama:{" "}
                {quests.find((q) => q.category === "main" && q.status === "active")?.title}
                {" — "}
                {quests.find((q) => q.category === "main" && q.status === "active")?.objective}
              </div>
            )}
          </>
        )}
      </section>

      <button
        id="minimap-wrap"
        className={`plate${minimapBig ? " big" : ""}`}
        aria-label={minimapBig ? "Perkecil minimap" : "Perbesar minimap"}
        onClick={(e) => { e.currentTarget.blur(); setMinimapBig((v) => !v); }}
      >
        <canvas id="minimap" aria-label="Minimap kampung" />
      </button>

      <div id="side-buttons">
        <button
          id="help-btn"
          className="plate side-btn"
          aria-label="Bantuan kontrol"
        >
          ?
        </button>
        <button
          className="plate side-btn"
          aria-label="Buka menu jeda"
          onClick={(e) => {
            e.currentTarget.blur();
            setPanel("pause");
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7 h16 M4 12 h16 M4 17 h16" />
          </svg>
          <span>Menu</span>
        </button>
        <button
          className="plate side-btn"
          aria-label="Buka tas Raka"
          onClick={(e) => {
            e.currentTarget.blur();
            setPanel("bag");
          }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M5 8 h14 l-1.2 12 H6.2 Z" />
            <path d="M9 8 V6 a3 3 0 0 1 6 0 v2" />
          </svg>
          <span>Tas</span>
        </button>
        <button
          className="plate side-btn"
          aria-label="Buka panel misi"
          onClick={(e) => {
            e.currentTarget.blur();
            setPanel("quests");
          }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 3 h13 v18 H6 Z" />
            <path d="M9 8 h7 M9 12 h7 M9 16 h4" />
          </svg>
          <span>Misi</span>
        </button>
        <button
          className="plate side-btn"
          aria-label="Buka panel skill Raka"
          onClick={(e) => {
            e.currentTarget.blur();
            setPanel("skills");
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M12 3 l2.5 5.5 L20 9.5 l-4 4 1 5.5 -5 -2.8 -5 2.8 1 -5.5 -4 -4 5.5 -1 Z" />
          </svg>
          <span>Skill</span>
        </button>
        <button
          className="plate side-btn"
          aria-label="Buka menu Mini Games"
          onClick={(e) => {
            e.currentTarget.blur();
            unlockSfx();
            playSfx("menu");
            setFreeResult(null);
            setPanel("minigames");
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 9 h12 a4 4 0 0 1 4 4 v1 a3 3 0 0 1 -5.4 1.8 L15 14 H9 l-1.6 1.8 A3 3 0 0 1 2 14 v-1 a4 4 0 0 1 4 -4 Z" />
            <path d="M7 12 v3 M5.5 13.5 h3" />
          </svg>
          <span>Mini Games</span>
        </button>
        <button
          className="plate side-btn"
          aria-label="Buka Ensiklopedia"
          onClick={(e) => {
            e.currentTarget.blur();
            setPanel("encyclopedia");
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 4 h7 v16 H4 Z M13 4 h7 v16 h-7 Z" />
          </svg>
          <span>Ensiklopedia</span>
        </button>
        <button
          className="plate side-btn"
          aria-label="Buka menu simpan dan muat progress"
          onClick={(e) => {
            e.currentTarget.blur();
            setPanel("save");
          }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M5 4 h11 l3 3 v13 H5 Z" />
            <path d="M8 4 v5 h7 V4 M8 20 v-6 h8 v6" />
          </svg>
          <span>Simpan</span>
        </button>
      </div>

      <aside id="help" className="plate" role="dialog" aria-label="Bantuan cara bermain">
        <div className="panel-head">
          <h2>Cara Bermain</h2>
          <button id="help-close-x" className="btn small" aria-label="Tutup bantuan">
            ✕ Tutup
          </button>
        </div>
        <table>
          <tbody>
            <tr>
              <td>WASD / Panah</td>
              <td>Berjalan (8 arah)</td>
            </tr>
            <tr>
              <td>Joystick</td>
              <td>Berjalan di layar sentuh</td>
            </tr>
            <tr>
              <td>1 – 4 / Q</td>
              <td>Ganti alat</td>
            </tr>
            <tr>
              <td>E / Spasi</td>
              <td>Pakai alat, bicara, petik, jual, tidur</td>
            </tr>
            <tr>
              <td>B / I</td>
              <td>Buka tas Raka (100 slot)</td>
            </tr>
            <tr>
              <td>L</td>
              <td>Buka panel misi</td>
            </tr>
            <tr>
              <td>Esc</td>
              <td>Tutup dialog atau panel yang terbuka</td>
            </tr>
            <tr>
              <td>U / Bebas</td>
              <td>Keluar dari posisi terjebak ke titik kosong terdekat</td>
            </tr>
            <tr>
              <td>! / ?</td>
              <td>Tanda di atas kepala: misi baru / misi berjalan</td>
            </tr>
            <tr>
              <td>Ketuk pintu</td>
              <td>Penghuni rumah warga menjawab</td>
            </tr>
            <tr>
              <td>Tombol AKSI</td>
              <td>Sama seperti E</td>
            </tr>
          </tbody>
        </table>
        <p>
          Petak yang dihadapi Raka ditandai garis kuning. Tanaman hanya tumbuh
          kalau disiram hari itu. Menanam mengurangi Bibit Kangkung di tas,
          panen masuk tas lalu dijual di kotak penjualan dekat gudang. Petik
          Bunga di taman, ambil Pupuk Kompos di tumpukan kompos, dan ajak
          bicara Kakek Tono, Nadia, Nenek Aminah, Kevin, dan warga kampung.
          Nadia pagi di kebun dekat kolam, siang di Taman Kampung, sore di
          Jalan Kampung dekat Toko Kelontong, petang dekat rumahnya.
          Beli bibit dan pupuk di Toko Kelontong atau Warung Madura, makan di
          Warteg untuk memulihkan stamina, dan beli obat di Apotek Kita.
          Indomaret, Warteg, Barbershop, dan Rumah Kakek bisa dimasuki.
          Peta terpisah per map seperti route web: hanya map aktif yang
          dimuat, pindah map lewat gerbang/pintu bertanda nama tujuan
          dengan teleport dan layar memudar. Minimap di pojok kanan atas
          bisa diketuk untuk membesar; panel info di kiri atas bisa
          dilipat dengan tombol minus di pojoknya. Toolbar alat
          hanya muncul saat petak tanaman menjadi target, alat yang disarankan
          diberi garis hijau. Beli ayam, bebek, kambing, dan sapi di tab Hewan
          Toko Kelontong; hewan tinggal di kandang selatan gudang, bisa dielus,
          diberi Pakan Ternak, dan diambil hasilnya. Lima wilayah monster
          mengelilingi kampung: Rawa Lendir terbuka sejak awal, wilayah lain
          terbuka berurutan setelah wilayah sebelumnya pulih.
          Bagian luar wilayah dihuni anak buah mini ber-HP; lawan dengan Sabit
          dari tab Senjata Kelontong atau Palu hadiah Dimas. Gerbang dalam
          terbuka setelah 4 anak buah hari itu kalah atau misi wilayah selesai.
          Boss di bagian dalam dilawan lewat mini game khasnya. Progress bisa
          disimpan di 3 slot dan tersimpan otomatis tiap Raka tidur.
        </p>
        <div className="panel-actions">
          <button id="free-btn" className="btn primary">
            Bebas
          </button>
          <button id="help-close" className="btn">
            Tutup
          </button>
        </div>
      </aside>

      {saveStatus && (
        <div id="save-status" className="plate" role="status">
          {saveStatus}
        </div>
      )}
      {savesQuery.isPending && (
        <div id="save-status" className="plate" role="status">
          Memuat data simpan…
        </div>
      )}

      {areaBanner && (
        <div id="area-banner" role="status">
          {areaBanner}
        </div>
      )}
      <div id="toast" className="plate" role="status" />
      <div id="prompt" className="plate" />
      <div id="focus-hint" className="plate" role="status">
        Klik area kebun dulu untuk mengaktifkan keyboard, lalu pakai{" "}
        <b>WASD / panah</b> untuk berjalan dan <b>E</b> untuk aksi.
      </div>

      <nav id="toolbar" className="plate" aria-label="Alat berkebun">
        <button className="tool active" data-tool="cangkul" aria-label="Alat cangkul">
          <span className="tkey">1</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M14 3 L6 15" />
            <path d="M14 3 q6 0 7 5 q-4 1 -7 -2" />
            <path d="M4 20 q3 -2 6 0" />
          </svg>
          <span className="tname">Cangkul</span>
        </button>
        <button className="tool" data-tool="bibit" aria-label="Alat bibit, ketuk lagi untuk ganti jenis bibit">
          <span className="tkey">2</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M12 21 V11" />
            <path d="M12 11 q-6 0 -7 -6 q6 0 7 6" />
            <path d="M12 9 q0 -6 6 -7 q0 6 -6 7" />
          </svg>
          <span className="tname">Bibit</span>
        </button>
        <button className="tool" data-tool="gembor" aria-label="Alat gembor">
          <span className="tkey">3</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M7 10 h9 l-1 10 H8 Z" />
            <path d="M16 12 l5 -4" />
            <path d="M21 5 v3 M18.5 6.5 h5" />
            <path d="M7 13 q-3 -1 -3 -4" />
          </svg>
          <span className="tname">Gembor</span>
        </button>
        <button className="tool" data-tool="tangan" aria-label="Alat tangan untuk panen">
          <span className="tkey">4</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M8 21 v-8 M8 13 V6 M12 13 V4 M16 13 V6 M20 14 v-6" />
            <path d="M8 15 q0 6 6 6 q6 0 6 -7" />
          </svg>
          <span className="tname">Panen</span>
        </button>
      </nav>

      <nav id="weapon-toolbar" className="plate" aria-label="Toolbar senjata" aria-hidden="true">
        <button className="weapon-btn" data-weapon="sabit" aria-label="Pilih senjata Sabit">
          <span className="tkey">5</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M5 20 L13 12" />
            <path d="M13 12 q7 -1 6 -8 q-6 1 -7 6" />
          </svg>
          <span className="tname">Sabit</span>
        </button>
        <button className="weapon-btn" data-weapon="palu" aria-label="Pilih senjata Palu">
          <span className="tkey">6</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 21 L15 12" />
            <path d="M12 5 h8 v6 h-8 Z" />
          </svg>
          <span className="tname">Palu</span>
        </button>
      </nav>

      <div id="joystick" aria-label="Joystick gerak">
        <div id="stick" />
      </div>
      <button id="action-btn">
        AKSI<small>E / Spasi</small>
      </button>

      <div id="dialog" role="dialog" aria-label="Dialog warga">
        <div className="dialog-choices">
          <button id="talk-btn" className="buy-btn" style={{ display: "none" }}>
            Ngobrol lagi yuk.
          </button>
          <button id="quest-btn" className="buy-btn" style={{ display: "none" }}>
            Ada yang bisa kubantu?
          </button>
          <button id="quest-accept-btn" className="buy-btn" style={{ display: "none" }}>
            Siap, aku bantu.
          </button>
          <button id="gift-btn" className="buy-btn" style={{ display: "none" }}>
            Ini kubawakan untukmu.
          </button>
          <button id="buy-btn-1" className="buy-btn" style={{ display: "none" }}>
            Boleh lihat dagangannya?
          </button>
          <button id="buy-btn-2" className="buy-btn" style={{ display: "none" }}>
            Aku mau jual hasil kebunku.
          </button>
          <div id="topic-btns" className="topic-btns" />
          <button id="dialog-close" className="btn small" aria-label="Sampai nanti, tutup dialog" style={{ display: "none" }}>
            Sampai nanti ya.
          </button>
        </div>
        <div className="dialog-box plate">
          <div className="dialog-head">
            <span className="who" id="dialog-who">
              Kakek Tono
            </span>
            <span className="hearts" id="dialog-hearts" />
            <button id="dialog-close-x" className="btn small dialog-close-x" aria-label="Tutup dialog">
              ✕
            </button>
          </div>
          <div className="line" id="dialog-line" />
          <span id="dialog-next" aria-hidden="true">▼</span>
        </div>
      </div>

      <div id="fade">
        <div className="big" id="fade-title">
          Hari ke-2
        </div>
        <div className="small" id="fade-text" />
      </div>
        </>
      )}

      {panel === "bag" && (
        <div className="overlay">
          <div className="panel plate bag-panel" role="dialog" aria-label="Tas Raka">
            <div className="panel-head">
              <h2>Tas Raka</h2>
              <span className="slot-count">
                terpakai {inventory.length} / 100 slot
              </span>
              <button className="btn small" onClick={closePanel} aria-label="Tutup tas">
                ✕ Tutup
              </button>
            </div>
            <div className="bag-grid" aria-label="Isi tas, 100 slot">
              {Array.from({ length: 100 }, (_, i) => {
                const item = inventory[i];
                if (!item)
                  return <div key={i} className="bag-cell empty" aria-hidden="true" />;
                return (
                  <button
                    key={i}
                    className={`bag-cell filled${selectedItem === item.id ? " selected" : ""}`}
                    aria-label={`${ITEM_META[item.id].name}, jumlah ${item.qty}`}
                    onClick={() => setSelectedItem(item.id)}
                  >
                    <ItemIcon id={item.id} />
                    <span className="bag-qty">×{item.qty}</span>
                  </button>
                );
              })}
            </div>
            {selectedMeta && selectedItem ? (
              <div className="item-detail">
                <div>
                  <strong>
                    {selectedMeta.name} ×{selectedQty}
                  </strong>
                  <p>{selectedMeta.desc}</p>
                </div>
                {selectedItem.startsWith("bibit-") && selectedItem !== "bibit-bunga" && selectedQty > 0 && (
                  <button
                    className="btn primary"
                    aria-label={`Pilih ${selectedMeta.name} untuk ditanam`}
                    onClick={() => {
                      gameRef.current?.selectSeed(selectedItem.slice(6) as CropId);
                      closePanel();
                    }}
                  >
                    Pilih Bibit Ini
                  </button>
                )}
                {selectedItem === "pupuk" && selectedQty > 0 && (
                  <button className="btn primary" onClick={useFertilizer}>
                    Pakai Pupuk
                  </button>
                )}
                {USABLE_ITEMS.includes(selectedItem) && selectedQty > 0 && (
                  <button
                    className="btn primary"
                    onClick={() => {
                      if (gameRef.current?.useItem(selectedItem)) closePanel();
                    }}
                  >
                    Pakai
                  </button>
                )}
              </div>
            ) : (
              <p className="panel-sub">
                Ketuk item untuk melihat keterangan. Item yang sama menumpuk
                jadi satu slot.
              </p>
            )}
            <div className="friendship-list">
              {(Object.keys(NPC_NAMES) as NpcId[])
                .filter(
                  (id) =>
                    ["kakek", "nadia", "nenek", "kevin"].includes(id) ||
                    (friendship[id] ?? 0) > 0,
                )
                .map((id) => (
                  <div key={id} className="friendship-row">
                    <span>{NPC_NAMES[id]}</span>
                    <span className="hearts">
                      {hearts(friendship[id] ?? 0)} {friendship[id] ?? 0}/10
                    </span>
                  </div>
                ))}
            </div>
            <div className="panel-actions">
              <button className="btn" onClick={closePanel}>Tutup</button>
            </div>
          </div>
        </div>
      )}

      {panel === "shop" && shop && shopData && (
        <div className="overlay">
          <div className="panel plate" role="dialog" aria-label={`Toko ${shopData.shopName}`}>
            <div className="panel-head">
              <h2>{shopData.shopName}</h2>
              <span className="slot-count">Uang {formatRp(money)}</span>
              <button className="btn small" onClick={closePanel} aria-label="Tutup toko">
                ✕ Tutup
              </button>
            </div>
            <div className="shop-tabs" role="tablist" aria-label="Tab toko">
              <button
                className={`btn small${shop.tab === "buy" ? " primary" : ""}`}
                role="tab"
                aria-selected={shop.tab === "buy"}
                onClick={() => setShop({ ...shop, tab: "buy" })}
              >
                Beli
              </button>
              <button
                className={`btn small${shop.tab === "sell" ? " primary" : ""}`}
                role="tab"
                aria-selected={shop.tab === "sell"}
                onClick={() => setShop({ ...shop, tab: "sell" })}
              >
                Jual
              </button>
              {shop.npc === "jaya" && (
                <button
                  className={`btn small${shop.tab === "livestock" ? " primary" : ""}`}
                  role="tab"
                  aria-selected={shop.tab === "livestock"}
                  onClick={() => setShop({ ...shop, tab: "livestock" })}
                >
                  Hewan
                </button>
              )}
              {shop.npc === "jaya" && (
                <button
                  className={`btn small${shop.tab === "weapons" ? " primary" : ""}`}
                  role="tab"
                  aria-selected={shop.tab === "weapons"}
                  onClick={() => setShop({ ...shop, tab: "weapons" })}
                >
                  Senjata
                </button>
              )}
            </div>
            {shopMsg && (
              <p className="panel-sub" role="status">
                {shopMsg}
              </p>
            )}
            <div className="quest-list">
              {shop.tab === "weapons" &&
                WEAPON_CATALOG.map((w) => (
                  <div key={w.id} className="quest-row">
                    <div className="quest-head">
                      <strong>{w.name}</strong>
                      <span className="quest-from">{formatRp(buyPriceFinal(skills, w.price))}</span>
                    </div>
                    <p>{w.desc}</p>
                    <div className="shop-actions">
                      <button
                        className="btn small primary"
                        aria-label={`Beli ${w.name}`}
                        onClick={() => {
                          const r = gameRef.current?.buyItem(shop.npc, w.id, false);
                          if (r) setShopMsg(r.message);
                        }}
                      >
                        Beli {formatRp(buyPriceFinal(skills, w.price))}
                      </button>
                    </div>
                  </div>
                ))}
              {shop.tab === "livestock" &&
                LIVESTOCK_CATALOG.map((offer) => (
                  <div key={offer.kind} className="quest-row">
                    <div className="quest-head">
                      <strong>{offer.name}</strong>
                      <span className="quest-from">{formatRp(offer.price)}</span>
                    </div>
                    <p>{offer.desc}</p>
                    <div className="shop-actions">
                      {(["anak", "jantan", "betina"] as const).map((variant) => (
                        <button
                          key={variant}
                          className="btn small primary"
                          aria-label={`Beli ${offer.name} ${variant}`}
                          onClick={() => {
                            const r = gameRef.current?.buyAnimal(offer.kind, variant);
                            if (r) setShopMsg(r.message);
                          }}
                        >
                          Beli {variant}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              {shop.tab === "buy" &&
                shopData.stock.map((stock) => (
                  <div key={stock.id} className="quest-row">
                    <div className="quest-head">
                      <strong>{ITEM_META[stock.id].name}</strong>
                      <span className="quest-from">{formatRp(buyPriceFinal(skills, stock.price))}</span>
                    </div>
                    <p>{ITEM_META[stock.id].desc}</p>
                    <div className="shop-actions">
                      <button
                        className="btn small primary"
                        aria-label={`Beli ${ITEM_META[stock.id].name}`}
                        onClick={() => {
                          const r = gameRef.current?.buyItem(shop.npc, stock.id, false);
                          if (r) setShopMsg(r.message);
                        }}
                      >
                        Beli {formatRp(buyPriceFinal(skills, stock.price))}
                      </button>
                      {stock.eatNow && (
                        <button
                          className="btn small"
                          aria-label={`Makan ${ITEM_META[stock.id].name} di tempat`}
                          onClick={() => {
                            const r = gameRef.current?.buyItem(shop.npc, stock.id, true);
                            if (r) setShopMsg(r.message);
                          }}
                        >
                          Makan di tempat
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              {shop.tab === "buy" &&
                shopData.services.map((svc) => (
                  <div key={svc.id} className="quest-row">
                    <div className="quest-head">
                      <strong>{svc.name}</strong>
                      <span className="quest-from">{formatRp(buyPriceFinal(skills, svc.price))}</span>
                    </div>
                    <p>{svc.desc}</p>
                    <div className="shop-actions">
                      <button
                        className="btn small primary"
                        aria-label={`Pakai layanan ${svc.name}`}
                        onClick={() => {
                          const r = gameRef.current?.buyService(shop.npc, svc.id);
                          if (r) setShopMsg(r.message);
                        }}
                      >
                        {svc.name} {formatRp(buyPriceFinal(skills, svc.price))}
                      </button>
                    </div>
                  </div>
                ))}
              {shop.tab === "sell" &&
                Object.entries(shopData.buyback).map(([id, price]) => {
                  const itemId = id as ItemId;
                  const qty = inventory.find((it) => it.id === itemId)?.qty ?? 0;
                  const shownPrice = sellPriceFinal(
                    skills,
                    itemId,
                    shop.npc === "jaya" && itemId === "kangkung" &&
                      quests.find((q) => q.npc === "jaya")?.status === "done"
                      ? 1800
                      : (price ?? 0),
                  );
                  return (
                    <div key={id} className="quest-row">
                      <div className="quest-head">
                        <strong>{ITEM_META[itemId].name}</strong>
                        <span className="quest-from">
                          {formatRp(shownPrice ?? 0)} · punya {qty}
                        </span>
                      </div>
                      <p>{ITEM_META[itemId].desc}</p>
                      <div className="shop-actions">
                        <button
                          className="btn small primary"
                          disabled={qty <= 0}
                          aria-label={`Jual 1 ${ITEM_META[itemId].name}`}
                          onClick={() => {
                            const r = gameRef.current?.sellItem(shop.npc, itemId, false);
                            if (r) setShopMsg(r.message);
                          }}
                        >
                          Jual 1
                        </button>
                        <button
                          className="btn small"
                          disabled={qty <= 0}
                          aria-label={`Jual semua ${ITEM_META[itemId].name}`}
                          onClick={() => {
                            const r = gameRef.current?.sellItem(shop.npc, itemId, true);
                            if (r) setShopMsg(r.message);
                          }}
                        >
                          Jual semua
                        </button>
                      </div>
                    </div>
                  );
                })}
              {shop.tab === "sell" && Object.keys(shopData.buyback).length === 0 && (
                <p className="panel-sub">Toko ini tidak membeli hasil kebun.</p>
              )}
            </div>
            <div className="panel-actions">
              <button className="btn" onClick={closePanel}>Tutup</button>
            </div>
          </div>
        </div>
      )}

      {panel === "minigames" && !freeGame && createPortal((
        <div className="overlay modal-top" role="dialog" aria-label="Menu Mini Games">
          <div className="plate panel">
            <div className="panel-head">
              <h2>Mini Games</h2>
              <button className="btn small" aria-label="Kembali ke permainan" onClick={closePanel}>
                ✕ Kembali
              </button>
            </div>
            <p className="panel-sub">
              Mode bebas kejar skor setinggi-tingginya: gelombang tanpa
              akhir, kombo sampai x5, rekor tersimpan terpisah. Tidak
              mengubah misi, wilayah, stamina, atau hadiah apa pun.
            </p>
            {freeResult && (
              <p className="panel-sub" role="status">
                Skor terakhir: {freeResult.score} · {"★".repeat(freeResult.stars)}
                {"☆".repeat(3 - freeResult.stars)}
                {freeResult.isRecord ? " · Rekor baru!" : ""}
              </p>
            )}
            <div className="quest-list mini-list">
              {([
                { id: "rawa" as RegionId, name: "Tebas Gelembung & Pantul Inti Gel — Slime (Rawa Lendir)" },
                { id: "tebing" as RegionId, name: "Gebuk Kepala Golem — Whack-a-Golem (Tebing Batu Karang)" },
                { id: "gua-sayap" as RegionId, name: "Lari Gua 3 Jalur & Lempar Senjata — Bat (Gua Seribu Sayap)" },
                { id: "gua-mata" as RegionId, name: "Panahan Pemecah Perisai — Cyclops (Gua Mata Satu)" },
                { id: "kawah" as RegionId, name: "Pertahanan Hutan & Duel Jurus Air — Fire (Kawah Tanah Merah)" },
              ]).map((g) => (
                <div key={g.id} className="quest-row">
                  <div className="quest-head">
                    <strong>{g.name}</strong>
                    <span className="quest-from">Rekor: {minigameRecords[g.id] ?? 0}</span>
                  </div>
                  <div className="shop-actions">
                    <button
                      className="btn small primary"
                      aria-label={`Main bebas ${g.name}`}
                      onClick={() => { unlockSfx(); playSfx("menu"); setFreeResult(null); setFreeGame(g.id); }}
                    >
                      Main
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ), document.body)}
      {panel === "minigames" && freeGame && (
        <BossMiniGame
          region={freeGame}
          mode="bebas"
          previousBest={minigameRecords[freeGame] ?? 0}
          recoveredCount={recoveredRegions}
          onExit={() => setFreeGame(null)}
          onFinish={(_won, score) => {
            const thresholds: Record<string, [number, number, number]> = {
              rawa: [1200, 3000, 6000], tebing: [1500, 3500, 7000],
              "gua-sayap": [1200, 3000, 6000], "gua-mata": [1500, 3500, 7000],
              kawah: [1500, 3500, 7500],
            };
            const t = thresholds[freeGame] ?? [10, 20, 30];
            const stars = score >= t[2] ? 3 : score >= t[1] ? 2 : score >= t[0] ? 1 : 0;
            const isRecord = score > (minigameRecords[freeGame] ?? 0);
            if (gameRef.current) {
              gameRef.current.setMinigameRecord(freeGame, score);
            } else if (isRecord) {
              setMinigameRecords((r) => ({ ...r, [freeGame]: score }));
              const profileState = profileQuery.data?.save?.state;
              if (profileState && latestSave) {
                void api.saveGame({
                  slot: latestSave.slot,
                  state: {
                    ...(profileState as GameState),
                    minigameRecords: { ...(profileState.minigameRecords ?? {}), [freeGame]: score },
                  },
                }).then(() => queryClient.invalidateQueries({ queryKey: ["saves"] }))
                  .catch(() => setSaveStatus("Rekor gagal disimpan ke database."));
              }
            }
            setFreeResult({ region: freeGame, score, stars, isRecord });
            setFreeGame(null);
          }}
        />
      )}

      {panel === "minigame" && bossRegion && (
        <BossMiniGame
          region={bossRegion}
          mode="cerita"
          recoveredCount={recoveredRegions}
          onExit={() => {
            setBossRegion(null);
            setPanel("none");
          }}
          onFinish={(won) => {
            gameRef.current?.completeBossGame(bossRegion, won);
            setBossRegion(null);
            setPanel("none");
          }}
        />
      )}

      {panel === "encyclopedia" && (
        <div className="overlay" role="dialog" aria-label="Ensiklopedia">
          <div className="plate panel quest-panel">
            <div className="panel-head">
              <h2>Ensiklopedia</h2>
              <span className="slot-count">
                {encOpened}/{ENCYCLOPEDIA.length} lengkap ·{" "}
                {Math.round((encOpened / ENCYCLOPEDIA.length) * 100)}%
              </span>
              <button className="btn small" aria-label="Tutup Ensiklopedia" onClick={closePanel}>
                ✕ Tutup
              </button>
            </div>
            <div className="quest-tabs" role="tablist" aria-label="Kategori Ensiklopedia" style={{ flexDirection: "row", marginTop: 12 }}>
              {([
                { id: "karakter" as EncCategory, label: "Karakter" },
                { id: "monster" as EncCategory, label: "Monster" },
                { id: "bangunan" as EncCategory, label: "Bangunan" },
              ]).map((c) => {
                const total = ENCYCLOPEDIA.filter((e) => e.category === c.id).length;
                const opened = ENCYCLOPEDIA.filter(
                  (e) => e.category === c.id &&
                    encPieces(encUnlocked, e) >= e.lines.length,
                ).length;
                return (
                  <button
                    key={c.id}
                    role="tab"
                    aria-selected={encTab === c.id}
                    className={`quest-tab${encTab === c.id ? " active" : ""}`}
                    style={{ flex: 1, textAlign: "center" }}
                    onClick={() => setEncTab(c.id)}
                  >
                    {c.label} {opened}/{total}
                  </button>
                );
              })}
            </div>
            <div className="quest-list">
              {ENCYCLOPEDIA.filter((e) => e.category === encTab).map((e) => {
                const pieces = encPieces(encUnlocked, e);
                const full = pieces >= e.lines.length;
                return (
                  <div key={e.id} className={`quest-row${pieces > 0 ? "" : " locked"}`}>
                    <div className="quest-head">
                      <span aria-hidden="true">{pieces > 0 ? e.icon : "❓"}</span>
                      <strong>{pieces > 0 ? e.name : "???"}</strong>
                      <span className="quest-from">
                        {pieces}/{e.lines.length} info
                      </span>
                    </div>
                    {e.lines.slice(0, pieces).map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                    {!full && (
                      <p>
                        {pieces === 0
                          ? "Belum dikenal. Tanya warga lewat bubble “Tentang …” di dialog, atau temui langsung."
                          : "Masih ada info tersembunyi. Tanya lagi lewat bubble “Tentang …” untuk membuka potongan berikutnya."}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {panel === "skills" && (
        <div className="overlay" role="dialog" aria-label="Panel skill Raka">
          <div className="plate panel">
            <div className="panel-head">
              <h2>Skill Raka</h2>
              <button className="btn small" aria-label="Tutup panel skill" onClick={closePanel}>
                ✕ Tutup
              </button>
            </div>
            <p className="panel-sub">
              Naik level butuh 100 × level saat ini. XP dari aktivitas skill
              itu dan menyelesaikan misi yang relevan.
            </p>
            <div className="quest-list">
              {skills.map((sk) => (
                <div key={sk.id} className="quest-row">
                  <div className="quest-head">
                    <strong>{sk.name}</strong>
                    <span className="quest-from">Lv{sk.level}/10</span>
                  </div>
                  <div className="skill-xp-bar" aria-label={`XP ${sk.name} ${sk.xp} dari ${sk.xpNext || "maks"}`}>
                    <div
                      className="skill-xp-fill"
                      style={{ width: `${sk.xpNext ? Math.min(100, (sk.xp / sk.xpNext) * 100) : 100}%` }}
                    />
                  </div>
                  <span className="quest-progress">
                    {sk.xpNext ? `XP ${sk.xp}/${sk.xpNext} ke Lv${sk.level + 1}` : "Level maksimum"}
                  </span>
                  {sk.effects.map((fx) => (
                    <span key={fx} className="quest-reward">{fx}</span>
                  ))}
                </div>
              ))}
              {skills.length === 0 && <p className="panel-sub">Memuat skill...</p>}
            </div>
          </div>
        </div>
      )}

      {panel === "quests" && (
        <div className="overlay">
          <div className="panel plate quest-panel" role="dialog" aria-label="Panel misi">
            <div className="panel-head">
              <h2>Misi</h2>
              <span className="slot-count">
                aktif {quests.filter((q) => q.status === "active").length} · selesai{" "}
                {quests.filter((q) => q.status === "done").length}/{quests.length}
              </span>
              <button className="btn small" onClick={closePanel} aria-label="Tutup panel misi">
                ✕ Tutup
              </button>
            </div>
            {(() => {
              const cats = [
                { id: "main" as const, label: "Misi Utama", icon: "★" },
                { id: "side" as const, label: "Misi Biasa", icon: "!" },
                { id: "daily" as const, label: "Misi Harian", icon: "◆" },
              ];
              const list = quests.filter((q) => q.category === questTab);
              const order = (q: QuestSummary) =>
                q.status === "active" ? 0 : q.locked ? 2 : q.status === "done" ? 3 : 1;
              const sorted = [...list].sort((a, b) => order(a) - order(b));
              const selected =
                sorted.find((q) => q.npc === selectedQuest) ?? sorted[0];
              const statusLabel = (q: QuestSummary) =>
                q.locked ? "Terkunci"
                : q.status === "active" ? "Sedang Berlangsung"
                : q.status === "done" ? "Selesai" : "Tersedia";
              return (
                <div className="quest-menu">
                  <div className="quest-left">
                    <div className="quest-tabs" role="tablist" aria-label="Kategori misi">
                      {cats.map((c) => (
                        <button
                          key={c.id}
                          role="tab"
                          aria-selected={questTab === c.id}
                          className={`quest-tab${questTab === c.id ? " active" : ""}`}
                          onClick={() => { setQuestTab(c.id); setSelectedQuest(null); }}
                        >
                          <span aria-hidden="true">{c.icon}</span> {c.label}
                        </button>
                      ))}
                    </div>
                    <div className="quest-list quest-menu-list">
                      {sorted.map((q) => (
                        <button
                          key={q.npc}
                          className={`quest-menu-item${selected?.npc === q.npc ? " selected" : ""}${q.locked ? " locked" : ""}${q.status === "done" ? " done" : ""}`}
                          aria-label={`Lihat detail misi ${q.title}`}
                          onClick={() => setSelectedQuest(q.npc)}
                        >
                          <span className="quest-menu-mark" aria-hidden="true">
                            {q.locked ? "🔒" : q.status === "active" ? "?" : q.status === "done" ? "✓" : q.category === "main" ? "★!" : "!"}
                          </span>
                          <span className="quest-menu-text">
                            <strong>{q.title}</strong>
                            <small>
                              {q.kindLabel ? `${q.kindLabel} · ` : ""}{statusLabel(q)} · {q.name} · {q.giverMap ?? ""} · {q.distanceM ?? 0}m
                            </small>
                          </span>
                        </button>
                      ))}
                      {sorted.length === 0 && (
                        <p className="panel-sub">Belum ada misi di kategori ini.</p>
                      )}
                    </div>
                  </div>
                  <div className="quest-detail">
                    {selected ? (
                      <>
                        <h3>{selected.title}</h3>
                        <p className="quest-detail-giver">
                          📍 {selected.name} · {selected.giverMap ?? ""}
                          {selected.chapter ? ` · ${selected.chapter}` : ""}
                        </p>
                        <div className="quest-steps">
                          {selected.kindLabel && <p>Jenis tujuan: {selected.kindLabel}</p>}
                          <p>▶ {selected.objective}</p>
                          {selected.progress && <p>▶ {selected.progress}</p>}
                          {selected.locked && selected.lockReason && (
                            <p>🔒 {selected.lockReason}</p>
                          )}
                        </div>
                        {selected.description && (
                          <p className="quest-detail-desc">{selected.description}</p>
                        )}
                        <p className="quest-reward-title">Hadiah:</p>
                        <div className="reward-cards">
                          {(selected.rewardCards ?? []).map((card) => (
                            <div key={card.label} className="reward-card">
                              <span className="reward-card-label">{card.label}</span>
                              <span className="reward-card-amount">{card.amount}</span>
                            </div>
                          ))}
                        </div>
                        <div className="shop-actions">
                          {!selected.locked &&
                            (selected.status === "available" || selected.status === "offered") && (
                              <button
                                className="btn small primary"
                                aria-label={`Ambil misi ${selected.title}`}
                                onClick={() => gameRef.current?.acceptQuestFromPanel(selected.npc)}
                              >
                                Ambil Misi
                              </button>
                            )}
                          {selected.status === "active" && !selected.tracked && (
                            <button
                              className="btn small primary"
                              aria-label={`Ikuti misi ${selected.title}`}
                              onClick={() => gameRef.current?.setTrackedQuest(selected.npc)}
                            >
                              Ikuti
                            </button>
                          )}
                          {selected.status === "active" && selected.tracked && (
                            <button
                              className="btn small"
                              aria-label={`Berhenti mengikuti misi ${selected.title}`}
                              onClick={() => gameRef.current?.setTrackedQuest("")}
                            >
                              Berhenti Ikuti
                            </button>
                          )}
                          {selected.status === "active" && selected.category !== "main" && (
                            <button
                              className="btn small"
                              aria-label={`Lepas misi ${selected.title}`}
                              onClick={() => gameRef.current?.releaseQuest(selected.npc)}
                            >
                              Lepas Misi
                            </button>
                          )}
                        </div>
                      </>
                    ) : (
                      <p className="panel-sub">Pilih misi di daftar untuk melihat detailnya.</p>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {panel === "save" && (
        <div className="overlay">
          <div className="panel plate" role="dialog" aria-label="Simpan dan muat progress">
            <div className="panel-head">
              <h2>Simpan Progress</h2>
              <button className="btn small" onClick={closePanel} aria-label="Tutup menu simpan">
                ✕ Tutup
              </button>
            </div>
            <p className="panel-sub">
              Tersimpan di database. Autosave terisi sendiri setiap Raka tidur
              dan ganti hari.
            </p>
            {savesQuery.isError ? (
              <div className="panel-actions">
                <p className="panel-sub">Data simpan gagal dimuat.</p>
                <button className="btn" onClick={() => void savesQuery.refetch()}>
                  Coba Lagi
                </button>
              </div>
            ) : (
              <div className="save-list">
                {SLOT_ORDER.map((slot) => {
                  const preview = saves.find((s) => s.slot === slot);
                  const saveConfirm = confirmKey === `save-${slot}`;
                  const deleteConfirm = confirmKey === `delete-${slot}`;
                  return (
                    <div key={slot} className="save-row">
                      <div className="save-info">
                        <strong>{SLOT_LABELS[slot]}</strong>
                        <span>
                          {preview
                            ? `Hari ke-${preview.day} · ${formatRp(preview.money)} · ${formatSavedAt(preview.updated_at)}`
                            : "Kosong"}
                        </span>
                      </div>
                      <div className="save-btns">
                        {slot !== "autosave" &&
                          (saveConfirm ? (
                            <button
                              className="btn primary small"
                              disabled={busySlot !== null}
                              onClick={() => void doSave(slot)}
                            >
                              Timpa?
                            </button>
                          ) : (
                            <button
                              className="btn small"
                              disabled={busySlot !== null}
                              onClick={() =>
                                preview ? setConfirmKey(`save-${slot}`) : void doSave(slot)
                              }
                            >
                              Simpan
                            </button>
                          ))}
                        <button
                          className="btn small"
                          disabled={!preview || busySlot !== null}
                          onClick={() => void doLoad(slot)}
                        >
                          Muat
                        </button>
                        {deleteConfirm ? (
                          <button
                            className="btn danger small"
                            disabled={busySlot !== null}
                            onClick={() => void doDelete(slot)}
                          >
                            Hapus?
                          </button>
                        ) : (
                          <button
                            className="btn small"
                            disabled={!preview || busySlot !== null}
                            onClick={() => setConfirmKey(`delete-${slot}`)}
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="panel-actions">
              <button className="btn" onClick={closePanel}>Tutup</button>
            </div>
          </div>
        </div>
      )}
      {panel === "pause" && screen === "world" && (
        <div className="overlay">
          <div className="panel plate" role="dialog" aria-label="Menu jeda">
            <div className="panel-head">
              <h2>Menu</h2>
              <button className="btn small" onClick={closePanel} aria-label="Tutup menu jeda">
                ✕ Tutup
              </button>
            </div>
            <p className="panel-sub">
              Permainan dijeda. Kembali ke Menu Utama akan menyimpan progress
              ke Autosave dulu, lalu keluar dari dunia simulasi ke menu awal.
            </p>
            <div className="panel-actions">
              <button className="btn primary" onClick={closePanel}>
                Lanjutkan Bermain
              </button>
              <button className="btn" onClick={() => setPanel("save")}>
                Simpan Progress
              </button>
              <button className="btn" onClick={() => setPanel("howto")}>
                Cara Bermain
              </button>
              <button
                className="btn danger"
                disabled={exiting}
                onClick={() => void exitToMainMenu()}
              >
                {exiting ? "Menyimpan…" : "Kembali ke Menu Utama"}
              </button>
            </div>
          </div>
        </div>
      )}

      {panel === "howto" && (
        <div className="overlay">
          <div className="panel plate" role="dialog" aria-label="Cara Bermain">
            <div className="panel-head">
              <h2>Cara Bermain</h2>
              <button className="btn small" onClick={closePanel} aria-label="Tutup Cara Bermain">
                ✕ Tutup
              </button>
            </div>
            <div className="quest-list">
              {[
                ["Berjalan", "WASD / tombol panah, atau joystick di layar sentuh."],
                ["Aksi", "E / Spasi / tombol AKSI untuk memakai alat, bicara, memetik, menjual, dan tidur."],
                ["Alat", "Tombol 1-4 atau Q untuk berganti cangkul, bibit, gembor, dan tangan."],
                ["Tas & Misi", "B / I membuka tas 100 slot, L membuka panel misi."],
                ["Berkebun", "Cangkul petak, pilih bibit dari tas (Kangkung, Bayam, Sawi, Cabai, Tomat, Terong, Wortel, Jagung, Kacang Panjang, Timun, Labu; tombol 2 lagi untuk ganti jenis), siram tiap hari, panen, lalu jual di kotak penjualan atau ke toko. Tiap jenis punya lama tumbuh dan musim cocok; luar musim tumbuh 1 hari lebih lama. Bibit lengkap di Toko Kelontong, sebagian di Warung Madura."],
                ["Misi Beragam", "Misi bukan cuma antar sayur: ada panen jenis tertentu, kumpulkan sumber daya wilayah, kalahkan anak buah, rawat ternak, sampaikan pesan, belikan barang dari toko tertentu, dan beri hadiah kesukaan. Jenis tujuannya tertulis di panel Misi (L)."],
                ["Warga & Misi", "Tanda ! di atas kepala berarti misi baru, ? berarti misi sedang berjalan. Garis jejak di tanah menuntun ke target misi yang diikuti."],
                ["Pindah Map", "Lewat gerbang atau pintu bertanda nama tujuan, tekan E untuk teleport ke map berikutnya."],
                ["Menu Jeda", "Tombol Menu atau Esc membuka menu jeda, termasuk Kembali ke Menu Utama sesudah autosave."],
                ["Terjebak", "Tombol U / Bebas memindahkan Raka ke titik kosong terdekat."],
              ].map(([title, body]) => (
                <div key={title} className="quest-row">
                  <div className="quest-head"><strong>{title}</strong></div>
                  <p>{body}</p>
                </div>
              ))}
            </div>
            <div className="panel-actions">
              <button className="btn" onClick={closePanel}>Tutup</button>
            </div>
          </div>
        </div>
      )}

      {panel === "settings" && (
        <div className="overlay">
          <div className="panel plate" role="dialog" aria-label="Pengaturan">
            <div className="panel-head">
              <h2>Pengaturan</h2>
              <button className="btn small" onClick={closePanel} aria-label="Tutup Pengaturan">
                ✕ Tutup
              </button>
            </div>
            <p className="panel-sub">Pengaturan tampilan awal di dunia simulasi.</p>
            <div className="panel-actions">
              <button
                className="btn"
                aria-label="Atur panel info awal"
                onClick={toggleInfo}
              >
                Panel Info Awal: {infoCollapsed ? "Terlipat" : "Terbuka"}
              </button>
              <button
                className="btn"
                aria-label="Atur ukuran minimap awal"
                onClick={() => setMinimapBig((v) => !v)}
              >
                Minimap Awal: {minimapBig ? "Besar" : "Kecil"}
              </button>
              <button className="btn primary" onClick={closePanel}>Selesai</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

/* =====================================================================
   Lapisan khas Vercel: gerbang awal Loading -> Masuk/Buat Akun -> Game.
   GameApp di atas adalah game hasil porting dari artifact; gerbang ini
   mempertahankan sistem akun/sesi paket Vercel (token di localStorage,
   verifikasi api.me, fallback localStorage di api.ts).
   ===================================================================== */

const LOADING_TIPS = [
  "Siram tanaman setiap hari supaya tumbuh subur dan cepat panen.",
  "Tekan E atau tombol AKSI untuk bicara dengan warga dan memakai benda.",
  "Jual kangkung di Warteg Bahari untuk harga terbaik.",
  "Tidur di rumah Kakek untuk berganti hari; progress tersimpan otomatis.",
  "Buka menu Mini Games untuk main bebas dan mengejar rekor skor.",
  "Selesaikan Misi Utama agar kebun Kakek Tono tidak jadi dijual.",
];

function LoadingScreen({
  ready,
  onFinish,
}: {
  ready: boolean;
  onFinish: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const [tipIdx, setTipIdx] = useState(0);
  const finishedRef = useRef(false);

  useEffect(() => {
    const t = window.setInterval(
      () => setTipIdx((i) => (i + 1) % LOADING_TIPS.length),
      2400,
    );
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => {
      setProgress((p) => {
        const cap = ready ? 100 : 86;
        if (p >= cap) return p;
        return Math.min(cap, p + Math.max(0.6, (cap - p) * 0.07));
      });
    }, 100);
    return () => window.clearInterval(t);
  }, [ready]);

  useEffect(() => {
    if (progress >= 100 && !finishedRef.current) {
      finishedRef.current = true;
      const t = window.setTimeout(onFinish, 400);
      return () => window.clearTimeout(t);
    }
  }, [progress, onFinish]);

  return (
    <div className="front-screen loading-screen">
      <div className="front-card plate">
        <div className="front-logo" aria-hidden="true">🌱</div>
        <h1 className="front-title">Kebun Raka</h1>
        <p className="front-subtitle">Simulasi kebun Kakek Tono</p>
        <div
          className="front-progress"
          role="progressbar"
          aria-valuenow={Math.floor(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="front-progress-fill"
            style={{ width: `${Math.floor(progress)}%` }}
          />
        </div>
        <p className="front-progress-text">
          Memuat… {Math.floor(progress)}%
        </p>
        <p className="front-tip">Tips: {LOADING_TIPS[tipIdx]}</p>
      </div>
    </div>
  );
}

function AuthScreen({
  onAuthed,
}: {
  onAuthed: (username: string) => void;
}) {
  const [mode, setMode] = useState<"masuk" | "daftar">("masuk");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result =
        mode === "masuk"
          ? await api.login({ username: username.trim(), password })
          : await api.register({ username: username.trim(), password });
      onAuthed(result.user.username);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan. Coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="front-screen">
      <div className="front-card plate">
        <h1 className="front-title small">Kebun Raka</h1>
        <div className="front-tabs" role="tablist" aria-label="Masuk atau buat akun">
          <button
            className={`btn${mode === "masuk" ? " primary" : ""}`}
            onClick={() => {
              setMode("masuk");
              setError(null);
            }}
          >
            Masuk
          </button>
          <button
            className={`btn${mode === "daftar" ? " primary" : ""}`}
            onClick={() => {
              setMode("daftar");
              setError(null);
            }}
          >
            Buat Akun
          </button>
        </div>
        <form className="front-form" onSubmit={submit}>
          <label>
            Username
            <input
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="3-20 huruf, angka, atau _"
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={mode === "masuk" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              required
            />
          </label>
          {error && (
            <p className="front-error" role="alert">
              {error}
            </p>
          )}
          <button className="btn primary front-submit" type="submit" disabled={busy}>
            {busy
              ? "Memproses…"
              : mode === "masuk"
                ? "Masuk"
                : "Buat Akun & Masuk"}
          </button>
        </form>
        <p className="front-note">
          Setiap akun punya progress dan rekor mini game sendiri. Bila
          database server belum terpasang, akun tersimpan di browser ini.
        </p>
      </div>
    </div>
  );
}

export function App() {
  const [phase, setPhase] = useState<"loading" | "auth" | "app">("loading");
  const [bootReady, setBootReady] = useState(false);
  const [username, setUsername] = useState<string | null>(null);
  const [session, setSession] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = getStoredSession();
      if (stored) {
        try {
          const me = await api.me();
          if (!cancelled) setUsername(me.user.username);
        } catch (err) {
          if (err instanceof UnauthorizedError && !cancelled) {
            setUsername(null);
          }
        }
      }
      if (!cancelled) setBootReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [session]);

  const handleLogout = () => {
    void api.logout().catch(() => undefined);
    setUsername(null);
    setSession((s) => s + 1);
    setPhase("auth");
  };

  if (phase === "loading") {
    return (
      <LoadingScreen
        ready={bootReady}
        onFinish={() => setPhase(username ? "app" : "auth")}
      />
    );
  }

  if (phase === "auth" || !username) {
    return (
      <AuthScreen
        onAuthed={(name) => {
          setUsername(name);
          setPhase("app");
        }}
      />
    );
  }

  return (
    <GameApp
      key={session}
      username={username}
      onLogout={handleLogout}
    />
  );
}
