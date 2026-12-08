import {
  Component,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Raka } from "./original-assets/assets/characters/Raka";
import { ParkTree } from "./original-assets/assets/nature/ParkTree";
import { FlowerBed } from "./original-assets/assets/nature/FlowerBed";
import {
  RollingHills,
  getHillHeight,
} from "./original-assets/assets/landscape/RollingHills";
import {
  SkyDome,
  StylizedCloud,
} from "./original-assets/assets/landscape/SkyDome";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  api,
  getStoredSession,
  UnauthorizedError,
  type MiniGameScore,
} from "./api";
import { initGame } from "./game";
import { MINIGAMES, starString, starsForScore } from "./minigames";
import {
  ENCYCLOPEDIA,
  ENCYCLOPEDIA_TOTALS,
  ENC_CATEGORY_LABEL,
  encPiecesOf,
  type EncCategory,
} from "./encyclopedia";
import { LIVESTOCK_CATALOG, SHOP_COMMERCE, WEAPON_CATALOG } from "./shops";
import { BossMiniGame } from "./BossMiniGame";
import type {
Friendship,
GameEvent,
GameHandle,
GameState,
InventoryItem,
ItemId,
NpcId,
QuestSummary,
RegionId,
SlotId,
} from "./saveTypes";

type Panel =
  | "none"
  | "bag"
  | "save"
  | "quests"
  | "shop"
  | "minigame"
  | "pause";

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
    desc: "Tanam di petak yang sudah dicangkul. Berkurang 1 tiap menanam.",
  },
  kangkung: {
    name: "Kangkung",
    desc: "Hasil panen. Jual di kotak penjualan dekat gudang, atau beri ke Kakek Tono dan Kevin.",
  },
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
  "album-kampung": { name: "Album Kampung", desc: "Kenang-kenangan: kategori Karakter Ensiklopedia lengkap." },
  "trofi-penjaga": { name: "Trofi Penjaga", desc: "Kenang-kenangan: kategori Monster Ensiklopedia lengkap." },
  "peta-emas": { name: "Peta Emas Kampung", desc: "Kenang-kenangan: kategori Bangunan lengkap. Membuka ikon bangunan di minimap." },
  "layangan-koleksi": { name: "Layangan", desc: "Koleksi hadiah misi Bima." },
  "stiker-bunga": { name: "Stiker Bunga", desc: "Koleksi hadiah misi Sari." },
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
  if (id === "bibit-kangkung")
    return (
      <svg {...common}>
        <path d="M12 21 V11" />
        <path d="M12 11 q-6 0 -7 -6 q6 0 7 6" />
        <path d="M12 9 q0 -6 6 -7 q0 6 -6 7" />
      </svg>
    );
  if (id === "kangkung")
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
function hearts(n: number) {
  return "♥".repeat(n) + "♡".repeat(10 - n);
}

interface GameScreenProps {
  username: string;
  startMode: "load" | "fresh";
  startSlot: SlotId | null;
  onExitToMenu: () => void;
  onLogout: () => void;
}

function GameScreen({
  username,
  startMode,
  startSlot,
  onExitToMenu,
  onLogout,
}: GameScreenProps) {
  const queryClient = useQueryClient();
  const gameRef = useRef<GameHandle | null>(null);
  const [panel, setPanel] = useState<Panel>("none");
  // Menu utama sudah mengurus Lanjutkan/Muat, jadi banner lanjutkan di
  // dalam game tidak dipakai lagi.
  const [continueDismissed, setContinueDismissed] = useState(true);
  const [freeGamesOpen, setFreeGamesOpen] = useState(false);
  const [encOpen, setEncOpen] = useState(false);
  const [inventory, setInventory] = useState<InventoryItem[]>([
    { id: "bibit-kangkung", qty: 10 },
  ]);
  const [friendship, setFriendship] = useState<Friendship>({
    kakek: 0,
    nadia: 0,
    nenek: 0,
    kevin: 0,
  });
  const [quests, setQuests] = useState<QuestSummary[]>([]);
  const [money, setMoney] = useState(25000);
  const [shop, setShop] = useState<{ npc: string; tab: "buy" | "sell" | "livestock" | "weapons" } | null>(null);
  const [bossRegion, setBossRegion] = useState<RegionId | null>(null);
  const [shopMsg, setShopMsg] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<ItemId | null>(null);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [areaBanner, setAreaBanner] = useState<string | null>(null);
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
  const showContinue = !continueDismissed && !!latestSave && panel === "none";

  const saveMutation = useMutation({
    mutationFn: (args: { slot: SlotId; state: GameState }) => api.saveGame(args),
    onSuccess: (_data, args) => {
      setContinueDismissed(true);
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
  const continueRef = useRef(showContinue);
  continueRef.current = showContinue;
  const saveMutateRef = useRef(saveMutation.mutate);
  saveMutateRef.current = saveMutation.mutate;

  useEffect(() => {
    if (gameRef.current) return;
    const handleEvent = (event: GameEvent) => {
      if (event.type === "state") {
        setInventory(event.inventory);
        setFriendship(event.friendship);
        setQuests(event.quests);
        setMoney(event.money);
      } else if (event.type === "shop") {
        /* Ensiklopedia: membuka panel toko membuka entri bangunannya. */
        gameRef.current?.encyclopediaVisitShop?.(event.npc);
        setShop({ npc: event.npc, tab: event.tab });
        setShopMsg(null);
        setPanel("shop");
      } else if (event.type === "minigame") {
        setBossRegion(event.region);
        setPanel("minigame");
      } else if (event.type === "area") {
        setAreaBanner(event.name);
        if (areaTimer.current) window.clearTimeout(areaTimer.current);
        areaTimer.current = window.setTimeout(() => setAreaBanner(null), 2800);
      } else if (event.type === "autosave") {
        saveMutateRef.current({ slot: "autosave", state: event.state });
      } else if (event.type === "key") {
        if (continueRef.current && event.key !== "escape") return;
        if (event.key === "bag") {
          setPanel((p) => (p === "bag" ? "none" : p === "none" ? "bag" : p));
        } else if (event.key === "quests") {
          setPanel((p) => (p === "quests" ? "none" : p === "none" ? "quests" : p));
        } else if (event.key === "escape") {
          if (panelRef.current !== "none") {
            setPanel("none");
            setConfirmKey(null);
          } else if (continueRef.current) {
            setContinueDismissed(true);
          } else {
            setPanel("pause");
          }
        }
      }
    };
    gameRef.current = initGame({ onEvent: handleEvent }) as GameHandle;
  }, []);

  const paused =
    panel !== "none" || showContinue || savesQuery.isPending || freeGamesOpen || encOpen;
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
      setContinueDismissed(true);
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

  // Lepas scene 3D sepenuhnya saat keluar dari layar game (ke menu utama /
  // keluar akun): dunia simulasi hanya dipasang sesudah pemain memilih
  // dari menu utama.
  useEffect(() => {
    return () => {
      gameRef.current?.destroy();
      gameRef.current = null;
    };
  }, []);

  // Terapkan pilihan dari menu utama sekali saat layar game dipasang:
  // muat slot terpilih, atau mulai permainan baru di slot terpilih.
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const game = gameRef.current;
    if (!game || !startSlot) return;
    if (startMode === "load") {
      void doLoad(startSlot);
    } else {
      game.newGame();
      saveMutateRef.current({ slot: startSlot, state: game.snapshot() });
      game.toast(`Permainan baru dimulai di ${SLOT_LABELS[startSlot]}.`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const exitToMenu = () => {
    const game = gameRef.current;
    if (game) {
      // Simpan autosave terakhir sebelum kembali ke menu utama.
      saveMutateRef.current({ slot: "autosave", state: game.snapshot() });
    }
    onExitToMenu();
  };

  const useFertilizer = () => {
    if (gameRef.current?.useFertilizer()) closePanel();
  };

  const shopData = shop ? SHOP_COMMERCE[shop.npc] : undefined;
  const selectedMeta = selectedItem ? ITEM_META[selectedItem] : null;
  const selectedQty = selectedItem
    ? (inventory.find((it) => it.id === selectedItem)?.qty ?? 0)
    : 0;

  return (
    <div className="game-root">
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
            <span className="label">Bibit / Kangkung</span>
            <span className="value" id="hud-harvest">
              10 / 0
            </span>
          </div>
        </div>
      </header>

      <section id="objective" className={`plate${infoCollapsed ? " collapsed" : ""}`}>
        <div className="objective-head">
          <h1 id="objective-title">Kebun Kakek Tono</h1>
          {infoCollapsed && (() => {
            const main = quests.find((q) => q.category === "main" && q.status === "active");
            return main ? (
              <span className="objective-summary">
                ★ Tahap {main.stage + 1}/{main.totalStages}
              </span>
            ) : null;
          })()}
          <button
            id="info-toggle"
            aria-label={infoCollapsed ? "Tampilkan info" : "Sembunyikan info"}
            aria-expanded={!infoCollapsed}
            onClick={(e) => { e.currentTarget.blur(); toggleInfo(); }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M2 12 q4 -6 10 -6 q6 0 10 6 q-4 6 -10 6 q-6 0 -10 -6" />
              <circle cx="12" cy="12" r="3" />
              {infoCollapsed && <path d="M4 4 L20 20" />}
            </svg>
          </button>
        </div>
        <p>
          Hidupkan lagi kebun ini. Cangkul petak, tanam kangkung dari tas,
          siram tiap hari, panen, lalu jual di kotak dekat gudang. Pohon
          rambutan raksasa di tengah menunggu kebunnya subur lagi. Lewat
          gerbang selatan ada Kampung Tengah dan Jalan Kampung.
        </p>
        <div className="progress" id="objective-progress">
          Tujuan: panen kangkung pertamamu.
        </div>
        {quests.find((q) => q.category === "main" && q.status === "active") && (
          <div className="main-quest-hud">
            ★ Misi Utama:{" "}
            {quests.find((q) => q.category === "main" && q.status === "active")?.title}
            {" — "}
            {quests.find((q) => q.category === "main" && q.status === "active")?.objective}
          </div>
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
        <button
          className="plate side-btn"
          aria-label="Buka menu jeda"
          onClick={(e) => {
            e.currentTarget.blur();
            setPanel("pause");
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
            <path d="M4 7 h16 M4 12 h16 M4 17 h16" />
          </svg>
          <span>Menu</span>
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
          disembunyikan dengan tombol mata. Toolbar alat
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
        <button className="tool" data-tool="bibit" aria-label="Alat bibit kangkung">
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
            Bicara
          </button>
          <button id="quest-btn" className="buy-btn" style={{ display: "none" }}>
            Misi
          </button>
          <button id="quest-accept-btn" className="buy-btn" style={{ display: "none" }}>
            Ambil Misi
          </button>
          <button id="gift-btn" style={{ display: "none" }}>
            Beri Kangkung
          </button>
          <button id="buy-btn-1" className="buy-btn" style={{ display: "none" }}>
            Beli
          </button>
          <button id="buy-btn-2" className="buy-btn" style={{ display: "none" }}>
            Jual
          </button>
          <span id="topic-btns" className="topic-btns" />
          <button id="dialog-close" className="btn small" aria-label="Nanti saja, tutup dialog">
            Nanti saja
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

      {showContinue && latestSave && (
        <div className="overlay">
          <div className="panel plate" role="dialog" aria-label="Lanjutkan permainan">
            <div className="panel-head">
              <h2>Kebun Kakek Tono</h2>
              <button
                className="btn small"
                aria-label="Tutup pilihan lanjutkan"
                onClick={() => setContinueDismissed(true)}
              >
                ✕ Tutup
              </button>
            </div>
            <p className="panel-sub">
              Ada progress tersimpan di {SLOT_LABELS[latestSave.slot]}: Hari
              ke-{latestSave.day}, uang {formatRp(latestSave.money)}, disimpan{" "}
              {formatSavedAt(latestSave.updated_at)}.
            </p>
            <div className="panel-actions">
              <button
                className="btn primary"
                disabled={busySlot !== null}
                onClick={() => void doLoad(latestSave.slot)}
              >
                Lanjutkan
              </button>
              <button
                className="btn"
                onClick={() => {
                  gameRef.current?.newGame();
                  setContinueDismissed(true);
                }}
              >
                Permainan Baru
              </button>
              <button
                className="btn"
                onClick={() => {
                  setContinueDismissed(true);
                  setPanel("save");
                }}
              >
                Pilih Slot Simpan
              </button>
              <button className="btn" onClick={() => setContinueDismissed(true)}>
                Tutup
              </button>
            </div>
          </div>
        </div>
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
                      <span className="quest-from">{formatRp(w.price)}</span>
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
                        Beli {formatRp(w.price)}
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
                      <span className="quest-from">{formatRp(stock.price)}</span>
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
                        Beli {formatRp(stock.price)}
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
                      <span className="quest-from">{formatRp(svc.price)}</span>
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
                        {svc.name} {formatRp(svc.price)}
                      </button>
                    </div>
                  </div>
                ))}
              {shop.tab === "sell" &&
                Object.entries(shopData.buyback).map(([id, price]) => {
                  const itemId = id as ItemId;
                  const qty = inventory.find((it) => it.id === itemId)?.qty ?? 0;
                  const shownPrice =
                    shop.npc === "jaya" && itemId === "kangkung" &&
                    quests.find((q) => q.npc === "jaya")?.status === "done"
                      ? 1800
                      : price;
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

      {panel === "minigame" && bossRegion && (
        <BossMiniGame
          region={bossRegion}
          mode="cerita"
          recoveredCount={
            Object.values(gameRef.current?.snapshot().regions ?? {}).filter(
              (r) => r?.status === "pulih",
            ).length
          }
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

      {panel === "quests" && (
        <div className="overlay">
          <div className="panel plate" role="dialog" aria-label="Panel misi">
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
            <p className="panel-sub">
              Panel ini hanya berisi misi aktif, Misi Utama di atas dan Misi
              Biasa di bawah. Misi tidak pernah terambil otomatis: bicara
              dengan pemberi berpenanda ★! emas atau ! kuning lalu tekan
              Ambil Misi.
            </p>
              <div className="quest-list">
              {(["main", "side"] as const).map((category) => {
                const active = quests.filter(
                  (q) => q.status === "active" && q.category === category,
                );
                return (
                  <div key={category} className="quest-section">
                    <h3 className={category === "main" ? "quest-section-main" : ""}>
                      {category === "main" ? "★ Misi Utama" : "Misi Biasa"}
                    </h3>
                    {active.length === 0 && (
                      <p className="panel-sub">
                        {category === "main"
                          ? "Belum ada Misi Utama aktif. Pemberi Misi Utama berpenanda ★! emas."
                          : "Belum ada Misi Biasa aktif. Pemberi Misi Biasa berpenanda ! kuning."}
                      </p>
                    )}
                    {active.map((q) => (
                      <div key={q.npc} className={`quest-row ${q.status} ${q.category}`}>
                        <div className="quest-head">
                          <span className="quest-mark" aria-hidden="true">
                            {q.category === "main" ? "★?" : "?"}
                          </span>
                          <strong>{q.title}</strong>
                          <span className="quest-from">
                            {q.name} · tahap {Math.min(q.stage, q.totalStages)}/{q.totalStages}
                          </span>
                        </div>
                        <p>{q.objective}</p>
                        {q.stages && (
                          <div className="main-stage-list">
                            {q.stages.map((stage, i) => (
                              <div key={i} className={`main-stage ${stage.status}`}>
                                <span>{stage.status === "done" ? "✓" : stage.status === "active" ? "★" : "🔒"}</span>
                                <span>{stage.title}</span>
                                <small>{stage.chapter}</small>
                              </div>
                            ))}
                          </div>
                        )}
                        <span className="quest-reward">Hadiah: {q.reward}</span>
                        <span className="quest-progress">{q.progress}</span>
                        <div className="shop-actions">
                          <button
                            className="btn small"
                            aria-label={`Lepas misi ${q.title}`}
                            onClick={() => gameRef.current?.releaseQuest(q.npc)}
                          >
                            Lepas Misi
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
            <div className="panel-actions">
              <button className="btn" onClick={closePanel}>Tutup</button>
            </div>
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

      {panel === "pause" && (
        <div className="overlay">
          <div className="panel plate" role="dialog" aria-label="Menu jeda">
            <div className="panel-head">
              <h2>Menu Jeda</h2>
              <button className="btn small" onClick={closePanel} aria-label="Tutup menu jeda">
                ✕ Tutup
              </button>
            </div>
            <p className="panel-sub">Masuk sebagai <strong>{username}</strong></p>
            <div className="front-menu-list">
              <button className="btn primary" onClick={closePanel}>
                Lanjut Bermain
              </button>
              <button
                className="btn"
                onClick={() => {
                  closePanel();
                  setFreeGamesOpen(true);
                }}
              >
                Mini Games
              </button>
              <button
                className="btn"
                onClick={() => {
                  closePanel();
                  setEncOpen(true);
                }}
              >
                Ensiklopedia
              </button>
              <button className="btn" onClick={exitToMenu}>
                Kembali ke Menu Utama
              </button>
              <button className="btn danger" onClick={onLogout}>
                Keluar Akun
              </button>
            </div>
          </div>
        </div>
      )}

      {freeGamesOpen && (
        <MiniGamesScreen onBack={() => setFreeGamesOpen(false)} />
      )}

      {encOpen && (
        <EncyclopediaPanel
          unlocked={gameRef.current?.snapshot().encyclopedia?.unlocked ?? []}
          pieces={gameRef.current?.snapshot().encyclopedia?.pieces ?? {}}
          onClose={() => setEncOpen(false)}
        />
      )}
    </div>
  );
}

/* ================= Alur awal: loading, akun, menu utama ================= */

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

type MenuView = "modes" | "story" | "new" | "load" | "settings" | "help";

/* ---------- Ilustrasi Mode Select: Raka asli di bawah pohon rambutan ---------- */

class IllusBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function RakaWaveScene() {
  const [phase, setPhase] = useState(0);
  const acc = useRef(0);
  useFrame((_, delta) => {
    acc.current += delta;
    if (acc.current > 0.05) {
      const step = acc.current;
      acc.current = 0;
      setPhase((p) => p + step);
    }
  });
  return (
    <>
      <SkyDome timeSeconds={phase * 0.35} />
      <Raka
        position={[1.55, getHillHeight(1.55, 1.05), 1.05]}
        rotationY={-0.32}
        wavePhase={phase}
      />
    </>
  );
}

function MenuIllustration() {
  return (
    <div className="ms-illus" aria-hidden="true">
      <IllusBoundary fallback={<div className="ms-illus-fallback">🌱</div>}>
        <Canvas
          dpr={[1, 1.75]}
          camera={{ position: [0.3, 2.3, 9.6], fov: 40 }}
          gl={{ antialias: true }}
        >
          <ambientLight intensity={0.85} />
          <directionalLight position={[6, 10, 5]} intensity={1.35} />
          <group position={[0, -0.7, 0]}>
            <RakaWaveScene />
            <RollingHills />
            <ParkTree
              position={[-1.85, getHillHeight(-1.85, -0.85), -0.85]}
              scale={1.2}
              variant="round"
            />
            <ParkTree
              position={[3.6, getHillHeight(3.6, -1.7), -1.7]}
              scale={0.85}
              variant="ketapang"
            />
            <FlowerBed
              position={[0.1, getHillHeight(0.1, 2.35), 2.35]}
              width={2.2}
            />
            <StylizedCloud position={[-4.6, 6.6, -6]} scale={1.15} />
            <StylizedCloud position={[4.9, 7.5, -7]} scale={0.9} />
          </group>
        </Canvas>
      </IllusBoundary>
      <div className="ms-illus-caption">
        Raka di bawah pohon rambutan Kebun Kakek Tono
      </div>
    </div>
  );
}

/* ---------- Layar Mode Select (menu utama) ---------- */

interface MenuBoard {
  id: string;
  label: string;
  sub?: string;
  desc: string;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

function MainMenu({
  username,
  onStart,
  onOpenMiniGames,
  onLogout,
  navSuspended,
}: {
  username: string;
  onStart: (mode: "load" | "fresh", slot: SlotId) => void;
  onOpenMiniGames: () => void;
  onLogout: () => void;
  navSuspended?: boolean;
}) {
  const queryClient = useQueryClient();
  const [view, setView] = useState<MenuView>("modes");
  const [hi, setHi] = useState(0);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [encUnlocked, setEncUnlocked] = useState<{ unlocked: string[]; pieces: Record<string, number> } | null>(null);
  const [infoPref, setInfoPref] = useState<string | null>(() => {
    try {
      return localStorage.getItem("kebun-raka-info-collapsed");
    } catch {
      return null;
    }
  });

  const savesQuery = useQuery({
    queryKey: ["saves"],
    queryFn: () => api.listSaves({}),
  });
  const saves = savesQuery.data?.saves ?? [];
  const latestSave = [...saves].sort((a, b) =>
    b.updated_at.localeCompare(a.updated_at),
  )[0];
  const deleteMutation = useMutation({
    mutationFn: (slot: SlotId) => api.deleteSave({ slot }),
    onSuccess: () => {
      setConfirmKey(null);
      void queryClient.invalidateQueries({ queryKey: ["saves"] });
    },
  });

  const openEncyclopedia = async () => {
    /* Ensiklopedia mengikuti simpanan terbaru akun ini (autosave
       didahulukan, lalu slot manual terbaru). */
    const auto = saves.find((s) => s.slot === "autosave");
    const target = auto ?? latestSave;
    if (!target) {
      setEncUnlocked({ unlocked: [], pieces: {} });
      return;
    }
    try {
      const res = await api.getSave({ slot: target.slot });
      setEncUnlocked({
        unlocked: res.save?.state.encyclopedia?.unlocked ?? [],
        pieces: res.save?.state.encyclopedia?.pieces ?? {},
      });
    } catch {
      setEncUnlocked({ unlocked: [], pieces: {} });
    }
  };

  const goView = (v: MenuView, startHi = 0) => {
    setView(v);
    setHi(startHi);
    setConfirmKey(null);
  };

  const setInfoPrefStored = (v: "1" | "0") => {
    try {
      localStorage.setItem("kebun-raka-info-collapsed", v);
    } catch { /* abaikan */ }
    setInfoPref(v);
  };

  const latestDesc = latestSave
    ? `${SLOT_LABELS[latestSave.slot]}: Hari ke-${latestSave.day} · ${formatRp(latestSave.money)} · disimpan ${formatSavedAt(latestSave.updated_at)}`
    : null;

  const boards: MenuBoard[] =
    view === "modes"
      ? [
          {
            id: "cerita",
            label: "Mode Cerita",
            sub: latestSave
              ? `Lanjutkan: Hari ke-${latestSave.day} · ${formatRp(latestSave.money)}`
              : "Kisah Ujian Warisan Kakek Tono",
            desc: latestSave
              ? `Masuk ke dunia simulasi kebun Kakek Tono. Simpanan terakhir ${latestDesc} — lanjutkan dari sana, atau mulai permainan baru.`
              : "Masuk ke dunia simulasi: hidupkan kembali kebun Kakek Tono dan selesaikan Ujian Warisan selama satu tahun.",
            onSelect: () => goView("story", latestSave ? 0 : 1),
          },
          {
            id: "minigames",
            label: "Mini Games Bebas",
            sub: "5 permainan · kejar skor & rekor",
            desc: "Lima mini game boss dalam mode bebas, tanpa misi dan tanpa mengubah kebunmu — main sepuasnya untuk mengejar skor dan memecahkan rekor akunmu.",
            onSelect: onOpenMiniGames,
          },
          {
            id: "ensiklopedia",
            label: "Ensiklopedia",
            sub: "Karakter · Monster · Bangunan",
            desc: "Buku catatan Kampung Sukamaju: entri karakter, monster, dan bangunan yang terbuka dari cerita warga dan kunjunganmu. Entri baru memberi hadiah.",
            onSelect: () => void openEncyclopedia(),
          },
          {
            id: "pengaturan",
            label: "Pengaturan",
            sub: "Panel info & akun",
            desc: "Atur keadaan awal panel info di dalam game dan kelola akunmu.",
            onSelect: () => goView("settings"),
          },
          {
            id: "bantuan",
            label: "Cara Bermain",
            sub: "Kontrol & panduan berkebun",
            desc: "Kontrol, cara berkebun, berdagang, dan menyelesaikan misi — semua dijelaskan di sini.",
            onSelect: () => goView("help"),
          },
          {
            id: "keluar",
            label: "Keluar Akun",
            danger: true,
            desc: `Keluar dari akun ${username}. Semua progress, simpanan, dan rekor tetap tersimpan aman di akun ini.`,
            onSelect: onLogout,
          },
        ]
      : view === "story"
        ? [
            {
              id: "lanjutkan",
              label: "Lanjutkan",
              sub: latestSave
                ? `Hari ke-${latestSave.day} · ${formatRp(latestSave.money)} · ${SLOT_LABELS[latestSave.slot]}`
                : savesQuery.isPending
                  ? "Memuat simpanan…"
                  : "Belum ada simpanan",
              desc: latestSave
                ? `Muat simpanan terbaru akun ini — ${latestDesc}.`
                : "Belum ada simpanan di akun ini. Mulai Permainan Baru dulu, ya.",
              disabled: !latestSave,
              onSelect: () => latestSave && onStart("load", latestSave.slot),
            },
            {
              id: "baru",
              label: "Permainan Baru",
              sub: "Mulai dari hari pertama",
              desc: "Mulai kisah dari hari pertama. Pilih slot yang kosong, atau timpa slot lama setelah konfirmasi.",
              onSelect: () => goView("new"),
            },
            {
              id: "muat",
              label: "Muat Permainan",
              sub: "Slot 1–3 & Autosave",
              desc: "Lihat semua slot simpanan akun ini, muat yang kamu mau, atau hapus yang sudah tidak perlu.",
              onSelect: () => goView("load"),
            },
            {
              id: "kembali",
              label: "Kembali",
              desc: "Kembali ke daftar mode.",
              onSelect: () => goView("modes"),
            },
          ]
        : [];

  const boardsRef = useRef(boards);
  boardsRef.current = boards;
  const hiRef = useRef(hi);
  hiRef.current = hi;
  const viewRef = useRef(view);
  viewRef.current = view;

  useEffect(() => {
    if (navSuspended) return;
    const onKey = (e: KeyboardEvent) => {
      if (encUnlocked !== null) {
        if (e.key === "Escape") setEncUnlocked(null);
        return;
      }
      const v = viewRef.current;
      if (e.key === "Escape") {
        if (v === "story" || v === "settings" || v === "help") goView("modes");
        else if (v === "new" || v === "load") goView("story", 1);
        return;
      }
      if (v !== "modes" && v !== "story") return;
      const list = boardsRef.current;
      if (list.length === 0) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const dir = e.key === "ArrowDown" ? 1 : -1;
        setHi((h) => {
          let next = h;
          for (let i = 0; i < list.length; i++) {
            next = (next + dir + list.length) % list.length;
            if (!list[next]?.disabled) break;
          }
          return next;
        });
      } else if (e.key === "Enter" || e.key === " ") {
        const target = e.target as HTMLElement | null;
        /* Tombol yang sedang fokus menangani Enter/Spasi sendiri. */
        if (target && target.closest("button")) return;
        e.preventDefault();
        const board = list[hiRef.current];
        if (board && !board.disabled) board.onSelect();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navSuspended, encUnlocked]);

  const slotRow = (slot: SlotId, forNewGame: boolean) => {
    const preview = saves.find((s) => s.slot === slot);
    const overwriteConfirm = confirmKey === `new-${slot}`;
    const deleteConfirm = confirmKey === `del-${slot}`;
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
          {forNewGame ? (
            <button
              className="btn primary small"
              onClick={() => {
                if (preview && !overwriteConfirm) {
                  setConfirmKey(`new-${slot}`);
                } else {
                  onStart("fresh", slot);
                }
              }}
            >
              {preview ? (overwriteConfirm ? "Timpa & Mulai?" : "Mulai Baru") : "Mulai Baru"}
            </button>
          ) : (
            <>
              <button
                className="btn primary small"
                disabled={!preview}
                onClick={() => preview && onStart("load", slot)}
              >
                Muat
              </button>
              {deleteConfirm ? (
                <button
                  className="btn danger small"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(slot)}
                >
                  Hapus?
                </button>
              ) : (
                <button
                  className="btn small"
                  disabled={!preview}
                  onClick={() => setConfirmKey(`del-${slot}`)}
                >
                  Hapus
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  const viewDesc: Partial<Record<MenuView, string>> = {
    new: "Permainan Baru — pilih slot untuk memulai kisah dari hari pertama.",
    load: "Muat Permainan — pilih simpanan yang ingin dimuat ke dunia simulasi.",
    settings: "Pengaturan — panel info dalam game dan akunmu.",
    help: "Cara Bermain — kontrol dan panduan berkebun.",
  };
  const descText =
    view === "modes" || view === "story"
      ? (boards[hi]?.desc ?? "")
      : (viewDesc[view] ?? "");

  return (
    <div className={`front-screen modeselect-screen${navSuspended ? " suspended" : ""}`} aria-hidden={navSuspended || undefined}>
      <div className="ms-layout">
        <div className="ms-main">
          <div className="ms-left">
            <header className="ms-header">
              <div className="ms-eyebrow">🌱 Kebun Raka</div>
              <h1 className="ms-title">Mode Select</h1>
              <p className="ms-player">
                Pemain: <strong>{username}</strong>
              </p>
            </header>

            {(view === "modes" || view === "story") && (
              <div className="ms-boards" role="menu" aria-label="Pilih mode permainan">
                {boards.map((b, i) => (
                  <button
                    key={b.id}
                    type="button"
                    role="menuitem"
                    className={`ms-board${i === hi ? " selected" : ""}${b.danger ? " danger" : ""}`}
                    disabled={b.disabled}
                    aria-current={i === hi ? "true" : undefined}
                    onMouseEnter={() => setHi(i)}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      b.onSelect();
                    }}
                  >
                    {i === hi && <span className="ms-tri top" aria-hidden="true" />}
                    <span className="ms-board-label">{b.label}</span>
                    {b.sub && <span className="ms-board-sub">{b.sub}</span>}
                    {i === hi && <span className="ms-tri bottom" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}

            {view === "new" && (
              <div className="ms-panel plate">
                <div className="front-back-row">
                  <button className="btn small" onClick={() => goView("story", 1)}>
                    ← Kembali
                  </button>
                </div>
                <h2 className="front-heading">Permainan Baru</h2>
                <p className="front-note">
                  Pilih slot untuk memulai. Slot yang sudah berisi akan
                  ditimpa setelah konfirmasi.
                </p>
                <div className="save-list">
                  {(["1", "2", "3"] as SlotId[]).map((slot) => slotRow(slot, true))}
                </div>
              </div>
            )}

            {view === "load" && (
              <div className="ms-panel plate">
                <div className="front-back-row">
                  <button className="btn small" onClick={() => goView("story", 2)}>
                    ← Kembali
                  </button>
                </div>
                <h2 className="front-heading">Muat Permainan</h2>
                <div className="save-list">
                  {SLOT_ORDER.map((slot) => slotRow(slot, false))}
                </div>
              </div>
            )}

            {view === "settings" && (
              <div className="ms-panel plate">
                <div className="front-back-row">
                  <button className="btn small" onClick={() => goView("modes", 3)}>
                    ← Kembali
                  </button>
                </div>
                <h2 className="front-heading">Pengaturan</h2>
                <div className="ms-setting-row">
                  <div className="ms-setting-info">
                    <strong>Panel info dalam game</strong>
                    <p className="front-note">
                      Keadaan awal panel tujuan di kiri atas saat masuk dunia
                      simulasi. Di dalam game panel tetap bisa dibuka-tutup
                      dengan tombol mata.
                    </p>
                  </div>
                  <div className="save-btns">
                    <button
                      className={`btn small${infoPref === "1" ? " primary" : ""}`}
                      onClick={() => setInfoPrefStored("1")}
                    >
                      Terlipat
                    </button>
                    <button
                      className={`btn small${infoPref === "0" ? " primary" : ""}`}
                      onClick={() => setInfoPrefStored("0")}
                    >
                      Terbuka
                    </button>
                  </div>
                </div>
                <p className="front-note">
                  {infoPref === null
                    ? "Saat ini: otomatis — terlipat di layar kecil, terbuka di layar lebar."
                    : "Pilihan tersimpan di browser ini dan dipakai setiap masuk dunia simulasi."}
                </p>
                <div className="ms-setting-row">
                  <div className="ms-setting-info">
                    <strong>Akun</strong>
                    <p className="front-note">
                      Masuk sebagai {username}. Progress, simpanan, rekor
                      mini game, dan ensiklopedia terikat ke akun ini.
                    </p>
                  </div>
                  <button className="btn danger small" onClick={onLogout}>
                    Keluar Akun
                  </button>
                </div>
              </div>
            )}

            {view === "help" && (
              <div className="ms-panel plate">
                <div className="front-back-row">
                  <button className="btn small" onClick={() => goView("modes", 4)}>
                    ← Kembali
                  </button>
                </div>
                <h2 className="front-heading">Cara Bermain</h2>
                <div className="front-help">
                  <p><strong>Bergerak:</strong> WASD / tombol panah, atau joystick di layar sentuh.</p>
                  <p><strong>Aksi & bicara:</strong> tombol E / Spasi, atau tombol AKSI.</p>
                  <p><strong>Tas:</strong> tombol B. <strong>Misi:</strong> tombol L. <strong>Menu jeda:</strong> tombol Esc atau tombol Menu.</p>
                  <p><strong>Berkebun:</strong> cangkul petak, tanam bibit dari tas, siram tiap hari, lalu panen dan jual hasilmu.</p>
                  <p><strong>Tidur:</strong> masuk rumah Kakek dan tidur untuk berganti hari; progress tersimpan otomatis (autosave).</p>
                  <p><strong>Tujuan:</strong> hidupkan kembali kebun dan pohon rambutan raksasa lewat Misi Utama Ujian Warisan.</p>
                </div>
              </div>
            )}
          </div>

          <MenuIllustration />
        </div>

        <footer className="ms-descbar">
          <p className="ms-desc" role="status">
            {descText}
          </p>
          <div className="ms-hints" aria-hidden="true">
            {(view === "modes" || view === "story") && (
              <>
                <span className="ms-hint"><b>↑↓</b> Pilih</span>
                <span className="ms-hint"><b>Enter</b> OK</span>
              </>
            )}
            {view !== "modes" && (
              <span className="ms-hint"><b>Esc</b> Kembali</span>
            )}
          </div>
        </footer>
      </div>

      {encUnlocked !== null && (
        <EncyclopediaPanel
          unlocked={encUnlocked.unlocked}
          pieces={encUnlocked.pieces}
          onClose={() => setEncUnlocked(null)}
        />
      )}
    </div>
  );
}

function EncyclopediaPanel({
  unlocked,
  pieces = {},
  onClose,
}: {
  unlocked: string[];
  /** Ensiklopedia bertahap: potongan info terbuka per entri. */
  pieces?: Record<string, number>;
  onClose: () => void;
}) {
  const [cat, setCat] = useState<EncCategory>("karakter");
  const unlockedSet = new Set(unlocked);
  const encState = { unlocked, pieces };
  const totalAll = ENCYCLOPEDIA.length;
  const totalOpen = ENCYCLOPEDIA.filter((e) => unlockedSet.has(e.id)).length;
  const pct = totalAll ? Math.round((totalOpen / totalAll) * 100) : 0;
  const cats: EncCategory[] = ["karakter", "monster", "bangunan"];
  return (
    <div className="overlay">
      <div className="panel plate enc-panel" role="dialog" aria-label="Ensiklopedia Kampung Sukamaju">
        <div className="panel-head">
          <h2>📖 Ensiklopedia</h2>
          <button className="btn small" onClick={onClose} aria-label="Tutup ensiklopedia">
            ✕ Tutup
          </button>
        </div>
        <p className="panel-sub">
          Terbuka penuh {totalOpen} dari {totalAll} entri ({pct}%). Info
          entri terbuka sedikit demi sedikit: tanya warga lewat bubble
          “Tentang …” di percakapan atau kunjungi langsung tempatnya —
          tiap potongan memberi hadiah Rp75. Sepuluh entri lengkap dalam
          satu kategori memberi bonus Rp2.500; kategori yang lengkap
          memberi Rp10.000 dan item kenang-kenangan.
        </p>
        <div className="enc-tabs">
          {cats.map((c) => {
            const open = ENCYCLOPEDIA.filter(
              (e) => e.cat === c && unlockedSet.has(e.id),
            ).length;
            return (
              <button
                key={c}
                className={"btn small" + (cat === c ? " primary" : "")}
                onClick={() => setCat(c)}
              >
                {ENC_CATEGORY_LABEL[c]} ({open}/{ENCYCLOPEDIA_TOTALS[c]})
              </button>
            );
          })}
        </div>
        <div className="enc-grid">
          {ENCYCLOPEDIA.filter((e) => e.cat === cat).map((entry) => {
            const open = unlockedSet.has(entry.id);
            const pieceCount = encPiecesOf(encState, entry);
            const partial = !open && pieceCount > 0;
            return (
              <div key={entry.id} className={"enc-card" + (open ? "" : " locked")}>
                <div className="enc-card-head">
                  <span className={"enc-icon" + (open || partial ? "" : " silhouette")} aria-hidden="true">
                    {entry.icon}
                  </span>
                  <strong>{open || partial ? entry.name : "???"}</strong>
                </div>
                {open || partial ? (
                  <>
                    <dl className="enc-fields">
                      {entry.fields.map((f, i) =>
                        i < pieceCount ? (
                          <div key={f.label}>
                            <dt>{f.label}</dt>
                            <dd>{f.value}</dd>
                          </div>
                        ) : (
                          <div key={f.label} className="enc-field locked">
                            <dt>{f.label}</dt>
                            <dd>???</dd>
                          </div>
                        ),
                      )}
                    </dl>
                    {partial && (
                      <p className="enc-partial-note">
                        Info terbuka {pieceCount}/{entry.fields.length} — tanya lagi lewat bubble “Tentang {entry.name}”.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="enc-hint">🔒 {entry.cara}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MiniGamesScreen({ onBack }: { onBack: () => void }) {
  const queryClient = useQueryClient();
  const scoresQuery = useQuery({
    queryKey: ["minigame-scores"],
    queryFn: () => api.getMiniGameScores(),
  });
  const scores: MiniGameScore[] = scoresQuery.data?.scores ?? [];
  const [playing, setPlaying] = useState<RegionId | null>(null);
  const [result, setResult] = useState<{
    region: RegionId;
    score: number;
    stars: number;
    isRecord: boolean;
    best: number;
  } | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  /* Fokus masuk ke dialog saat terbuka, Tab berputar di dalam dialog,
     dan Esc menutup. Tanpa ini fokus keyboard tertinggal di papan menu
     di belakang modal (bug lama: Tab tidak pernah mencapai tombol). */
  useEffect(() => {
    if (playing) return;
    const panel = panelRef.current;
    if (!panel) return;
    panel.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (result) setResult(null);
        else onBack();
        return;
      }
      if (e.key !== "Tab") return;
      const focusables = panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      );
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (active === first || active === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [playing, result, onBack]);

  const handleFinishScore = async (score: number) => {
    const region = playing;
    setPlaying(null);
    if (!region) return;
    const meta = MINIGAMES.find((m) => m.region === region)!;
    try {
      const r = await api.saveMiniGameScore({ game: region, score });
      setResult({
        region,
        score: r.score,
        stars: r.stars,
        isRecord: r.is_record,
        best: r.best_score,
      });
      void queryClient.invalidateQueries({ queryKey: ["minigame-scores"] });
    } catch {
      const previous = scores.find((s) => s.game === region);
      setResult({
        region,
        score,
        stars: starsForScore(meta, score),
        isRecord: score > (previous?.best_score ?? 0),
        best: Math.max(score, previous?.best_score ?? 0),
      });
    }
  };

  if (playing) {
    const record = scores.find((s) => s.game === playing);
    /* Arena dirender lewat portal ke <body>: di atas semua lapisan menu
       dan canvas ilustrasi 3D. */
    return createPortal(
      <BossMiniGame
        region={playing}
        mode="bebas"
        previousBest={record?.best_score ?? 0}
        onFinish={(_won, score) => void handleFinishScore(score)}
        onExit={() => setPlaying(null)}
      />,
      document.body,
    );
  }

  if (result) {
    const meta = MINIGAMES.find((m) => m.region === result.region)!;
    return createPortal(
      <div className="overlay modal-top">
        <div
          className="panel plate"
          role="dialog"
          aria-modal="true"
          aria-label="Hasil mini game"
          tabIndex={-1}
          ref={panelRef}
        >
          <div className="panel-head">
            <h2>{meta.title}</h2>
            <button
              className="btn small"
              onClick={() => setResult(null)}
              aria-label="Kembali ke daftar mini games"
            >
              ✕ Tutup
            </button>
          </div>
          <div className="minigame-result">
            <p className="minigame-result-score">Skor: {result.score}</p>
            <p className="minigame-result-stars">{starString(result.stars)}</p>
            <p>
              {result.isRecord
                ? "Rekor baru! Ini skor tertinggimu di mini game ini."
                : `Rekor kamu: ${result.best}`}
            </p>
          </div>
          <div className="front-menu-list">
            <button
              className="btn primary"
              onClick={() => {
                setResult(null);
                setPlaying(result.region);
              }}
            >
              Main Lagi
            </button>
            <button className="btn" onClick={() => setResult(null)}>
              Daftar Mini Games
            </button>
            <button className="btn" onClick={onBack}>
              Menu Utama
            </button>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div className="overlay modal-top">
      <div
        className="panel plate"
        role="dialog"
        aria-modal="true"
        aria-label="Daftar mini games mode bebas"
        tabIndex={-1}
        ref={panelRef}
      >
        <div className="panel-head">
          <h2>Mini Games — Mode Bebas</h2>
          <button className="btn small" onClick={onBack} aria-label="Kembali ke menu">
            ✕ Kembali
          </button>
        </div>
        <p className="panel-sub">
          Mini game boss 3D baru, mode bebas kejar skor bergelombang dengan
          kombo sampai x5. Mode ini tidak mengubah kebun, misi, stamina,
          atau uangmu; rekor tersimpan di akunmu.
        </p>
        <div className="minigame-list">
          {MINIGAMES.map((meta) => {
            const record = scores.find((s) => s.game === meta.region);
            return (
              <div key={meta.region} className="minigame-row">
                <div className="minigame-info">
                  <strong>{meta.title}</strong>
                  <span className="minigame-boss">{meta.boss}</span>
                  <span>{meta.desc}</span>
                  <span className="minigame-record">
                    {record
                      ? `Rekor: ${record.best_score} · ${starString(record.stars)}`
                      : "Rekor: belum ada — jadilah yang pertama!"}
                  </span>
                  <span className="minigame-thresholds">
                    Bintang: ★ {meta.starThresholds[0]} · ★★ {meta.starThresholds[1]} · ★★★ {meta.starThresholds[2]}
                  </span>
                </div>
                <button
                  className="btn primary small"
                  onClick={() => setPlaying(meta.region)}
                >
                  Main
                </button>
              </div>
            );
          })}
        </div>
        <div className="panel-actions">
          <button className="btn" onClick={onBack}>
            Kembali
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function App() {
  const [phase, setPhase] = useState<"loading" | "auth" | "menu" | "game">(
    "loading",
  );
  const [bootReady, setBootReady] = useState(false);
  const [username, setUsername] = useState<string | null>(null);
  const [gameStart, setGameStart] = useState<{
    mode: "load" | "fresh";
    slot: SlotId;
    session: number;
  } | null>(null);
  const [menuGamesOpen, setMenuGamesOpen] = useState(false);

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
  }, []);

  const handleLogout = () => {
    void api.logout().catch(() => undefined);
    setUsername(null);
    setGameStart(null);
    setMenuGamesOpen(false);
    setPhase("auth");
  };

  if (phase === "loading") {
    return (
      <LoadingScreen
        ready={bootReady}
        onFinish={() => setPhase(username ? "menu" : "auth")}
      />
    );
  }

  if (phase === "auth" || !username) {
    return (
      <AuthScreen
        onAuthed={(name) => {
          setUsername(name);
          setPhase("menu");
        }}
      />
    );
  }

  if (phase === "game" && gameStart) {
    return (
      <GameScreen
        key={gameStart.session}
        username={username}
        startMode={gameStart.mode}
        startSlot={gameStart.slot}
        onExitToMenu={() => setPhase("menu")}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <>
      <MainMenu
        username={username}
        onStart={(mode, slot) => {
          setGameStart({ mode, slot, session: Date.now() });
          setPhase("game");
        }}
        onOpenMiniGames={() => setMenuGamesOpen(true)}
        onLogout={handleLogout}
        navSuspended={menuGamesOpen}
      />
      {menuGamesOpen && (
        <MiniGamesScreen onBack={() => setMenuGamesOpen(false)} />
      )}
    </>
  );
}
