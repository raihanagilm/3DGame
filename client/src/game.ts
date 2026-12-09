// @ts-nocheck
// Kebun Raka game engine, ported from the static prototype
// (prototipe-kebun-raka) and extended with inventory, NPCs, and
// snapshot/restore for database saves. DOM HUD lives in App.tsx.
import * as THREE from "three";
import { SHOP_COMMERCE } from "./shops";
import { assetBridge, ASSET_FLOWER_BEDS, BACKGROUND_TREES, TAMAN_BENCHES } from "./assetBridge";
import { mountOriginalAssets } from "./OriginalAssets";
import { loadMapModule, MAP_ROUTE_INDEX } from "./maps/loadMap";
import { ENCYCLOPEDIA, ENC_MILESTONE_ITEMS, ENC_TOPICS, encPieces } from "./encyclopedia";

export function initGame(opts) {
  var onEvent = (opts && opts.onEvent) || function () {};
  var externalPaused = false;
  var destroyed = false;
  var errBox = document.getElementById('error');
  function showError(msg) { errBox.style.display = 'block'; errBox.textContent = 'Ada masalah: ' + msg; }
  window.addEventListener('error', function (e) { if (!destroyed) showError(e.message || 'kesalahan tak dikenal'); });

  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ================= Keadaan permainan ================= */
  var TOOLS = ['cangkul', 'bibit', 'gembor', 'tangan'];
  var TOOL_NAMES = { cangkul: 'Cangkul', bibit: 'Bibit', gembor: 'Gembor', tangan: 'Tangan (Panen)' };
  var COST = { cangkul: 4, bibit: 2, gembor: 3, tangan: 2 };
  var HARVEST_PRICE = 1500; /* harga dasar kotak penjualan gudang */
  /* Tabel tanaman: lama tumbuh (hari disiram), harga jual dasar,
     musim cocok. Di luar musim cocok tumbuh 1 hari lebih lama. */
  var CROPS = {
    'kangkung': { name: 'Kangkung', days: 2, sell: 1500, seasons: ['Awal Hujan', 'Puncak Hujan'], leaf: 0x3fae52, fruit: 0x63d06e },
    'bayam': { name: 'Bayam', days: 2, sell: 1200, seasons: ['Awal Hujan', 'Puncak Hujan'], leaf: 0x2e7d32, fruit: 0x66bb6a },
    'sawi': { name: 'Sawi', days: 3, sell: 1400, seasons: ['Awal Hujan', 'Puncak Hujan'], leaf: 0x7cb342, fruit: 0xc0ca33 },
    'timun': { name: 'Timun', days: 3, sell: 1800, seasons: ['Awal Kemarau'], leaf: 0x43a047, fruit: 0x2e7d32 },
    'kacang-panjang': { name: 'Kacang Panjang', days: 4, sell: 2000, seasons: ['Awal Kemarau'], leaf: 0x388e3c, fruit: 0x81c784 },
    'tomat': { name: 'Tomat', days: 4, sell: 2800, seasons: ['Awal Kemarau'], leaf: 0x2f8a44, fruit: 0xe53935 },
    'terong': { name: 'Terong', days: 4, sell: 2500, seasons: ['Awal Kemarau'], leaf: 0x558b2f, fruit: 0x6a1b9a },
    'wortel': { name: 'Wortel', days: 5, sell: 2400, seasons: ['Puncak Kemarau'], leaf: 0x66bb6a, fruit: 0xfb8c00 },
    'cabai': { name: 'Cabai', days: 5, sell: 3500, seasons: ['Awal Kemarau'], leaf: 0x33691e, fruit: 0xd32f2f },
    'jagung': { name: 'Jagung', days: 6, sell: 4000, seasons: ['Puncak Kemarau'], leaf: 0x7cb342, fruit: 0xfdd835 },
    'labu': { name: 'Labu', days: 7, sell: 4500, seasons: ['Puncak Kemarau'], leaf: 0x689f38, fruit: 0xef6c00 }
  };
  var CROP_IDS = Object.keys(CROPS);
  var selectedSeed = 'kangkung';
  function cropDef(id) { return CROPS[id] || CROPS.kangkung; }
  function seedItemId(cropId) { return 'bibit-' + cropId; }
  function cropNeedDays(cropId) {
    var def = cropDef(cropId);
    return def.days + (def.seasons.indexOf(seasonName()) >= 0 ? 0 : 1);
  }
  function availableSeeds() {
    return CROP_IDS.filter(function (id) { return itemQty(seedItemId(id)) > 0; });
  }
  function currentSeed() {
    if (itemQty(seedItemId(selectedSeed)) > 0) return selectedSeed;
    var avail = availableSeeds();
    return avail.length ? avail[0] : selectedSeed;
  }
  function cycleSeed() {
    var avail = availableSeeds();
    if (avail.length < 2) return currentSeed();
    var i = avail.indexOf(currentSeed());
    selectedSeed = avail[(i + 1) % avail.length];
    return selectedSeed;
  }
  var state = {
    day: 1, minutes: 6 * 60, stamina: 100, money: 25000, harvested: 0, salesTotal: 0,
    tool: 'cangkul', sleeping: false, dialogOpen: false, dialogStep: 0,
    talkedToday: { kakek: false, nadia: false, nenek: false, kevin: false, bima: false, sari: false, rina: false, fajar: false, maya: false, ardi: false, dewi: false, herman: false, jaya: false, yuni: false, slamet: false, riko: false, budi: false, ratna: false, dimas: false, putri: false, hendra: false, clara: false },
    friendship: { kakek: 0, nadia: 0, nenek: 0, kevin: 0, bima: 0, sari: 0, rina: 0, fajar: 0, maya: 0, ardi: 0, dewi: 0, herman: 0, jaya: 0, yuni: 0, slamet: 0, riko: 0, budi: 0, ratna: 0, dimas: 0, putri: 0, hendra: 0, clara: 0 },
    inventory: [{ id: 'bibit-kangkung', qty: 10 }, { id: 'bibit-bayam', qty: 5 }],
    quests: {}, dialogSeen: {}, hairColor: 0,
    firstHarvestDone: false, compostAvailable: true,
    flowerPicked: [false, false], fertilizerMode: false, animals: [], regions: {}, weapon: null,
    minigameRecords: {}, encyclopedia: { unlocked: {}, milestones: {} },
    skills: {
      bertani: { level: 1, xp: 0 }, bertarung: { level: 1, xp: 0 },
      berternak: { level: 1, xp: 0 }, memancing: { level: 1, xp: 0 },
      komunikasi: { level: 1, xp: 0 }
    }
  };
  var ITEM_NAMES = {
    'bibit-kangkung': 'Bibit Kangkung', 'kangkung': 'Kangkung',
    'bibit-bayam': 'Bibit Bayam', 'bayam': 'Bayam',
    'bibit-sawi': 'Bibit Sawi', 'sawi': 'Sawi',
    'bibit-cabai': 'Bibit Cabai', 'cabai': 'Cabai',
    'bibit-tomat': 'Bibit Tomat', 'tomat': 'Tomat',
    'bibit-terong': 'Bibit Terong', 'terong': 'Terong',
    'bibit-wortel': 'Bibit Wortel', 'wortel': 'Wortel',
    'bibit-jagung': 'Bibit Jagung', 'jagung': 'Jagung',
    'bibit-kacang-panjang': 'Bibit Kacang Panjang', 'kacang-panjang': 'Kacang Panjang',
    'bibit-timun': 'Bibit Timun', 'timun': 'Timun',
    'bibit-labu': 'Bibit Labu', 'labu': 'Labu',
    'bunga': 'Bunga', 'pupuk': 'Pupuk Kompos', 'obat': 'Obat',
    'bibit-bunga': 'Bibit Bunga', 'pakan-ikan': 'Pakan Ikan',
    'mie-instan': 'Mie Instan', 'kopi': 'Kopi Sachet', 'gula': 'Gula',
    'nasi-rames': 'Nasi Rames', 'es-teh': 'Es Teh', 'gorengan': 'Gorengan',
    'bakso': 'Bakso', 'roti': 'Roti', 'susu': 'Susu Kotak',
    'permen': 'Permen', 'baterai': 'Baterai', 'vitamin': 'Vitamin',
    'perban': 'Perban', 'pulsa': 'Pulsa', 'paket-data': 'Paket Data',
    'kartu-perdana': 'Kartu Perdana', 'pakan-ternak': 'Pakan Ternak',
    'telur-ayam': 'Telur Ayam', 'telur-bebek': 'Telur Bebek',
    'susu-kambing': 'Susu Kambing', 'susu-sapi': 'Susu Sapi',
    'gel-bunga': 'Gel Bunga', 'gel-slime': 'Gel Slime',
    'batu-inti': 'Batu Inti', 'kristal-mata': 'Kristal Mata',
    'guano': 'Guano', 'bara-abadi': 'Bara Abadi', 'sabit': 'Sabit', 'palu': 'Palu',
    'makanan-rumahan': 'Makanan Rumahan', 'makanan-mewah': 'Makanan Mewah',
    'pupuk-bunga': 'Pupuk Bunga', 'bingkai-foto': 'Bingkai Foto',
    'ikan': 'Ikan', 'ikan-langka': 'Ikan Langka',
    'telur-emas': 'Telur Emas', 'susu-premium': 'Susu Premium',
    'layangan-koleksi': 'Layangan', 'stiker-bunga': 'Stiker Bunga'
  };
  var FOOD_STAMINA = {
    'nasi-rames': 30, 'bakso': 40, 'es-teh': 5, 'gorengan': 8,
    'roti': 10, 'susu': 15, 'permen': 3, 'mie-instan': 15,
    'telur-ayam': 8, 'telur-bebek': 10, 'susu-kambing': 18, 'susu-sapi': 20,
    'kopi': 10, 'vitamin': 20, 'obat': 35,
    'makanan-rumahan': 50, 'makanan-mewah': 80
  };
  function itemQty(id) {
    for (var i = 0; i < state.inventory.length; i++) {
      if (state.inventory[i].id === id) return state.inventory[i].qty;
    }
    return 0;
  }
  function addItem(id, qty) {
    for (var i = 0; i < state.inventory.length; i++) {
      if (state.inventory[i].id === id) { state.inventory[i].qty += qty; return true; }
    }
    if (state.inventory.length >= 100) return false;
    state.inventory.push({ id: id, qty: qty });
    return true;
  }
  function removeItem(id, qty) {
    for (var i = 0; i < state.inventory.length; i++) {
      if (state.inventory[i].id === id) {
        state.inventory[i].qty -= qty;
        if (state.inventory[i].qty <= 0) state.inventory.splice(i, 1);
        return true;
      }
    }
    return false;
  }
  /* ================= Skill & level Raka =================
     5 skill Lv1-10; naik level butuh 100 x level saat ini.
     Efek angka mengikuti dokumen Skill_Level_Kebun_Raka.md. */
  var SKILL_NAMES = {
    bertani: 'Bertani', bertarung: 'Bertarung', berternak: 'Berternak',
    memancing: 'Memancing', komunikasi: 'Komunikasi'
  };
  function skillLevel(id) { return state.skills[id] ? state.skills[id].level : 1; }
  function skillEffects(id) {
    var lv = skillLevel(id), up = lv - 1;
    if (id === 'bertani') return [
      'Aksi tani sekali tekan: ' + farmPatternSize() + ' petak',
      'Peluang panen ganda +' + (up * 3) + '%',
      'Harga jual hasil tanaman +' + (lv * 2) + '%',
      'Biaya stamina tani -' + Math.min(30, up * 3) + '%'
    ];
    if (id === 'bertarung') return [
      'Damage senjata +' + (up * 8) + '%',
      'Peluang kritis x2 +' + (up * 2) + '%',
      'Bantuan mini game boss: +' + Math.floor(up / 3) + ' panah/nyawa bantuan',
      'Stamina kena pukul -' + (up * 3) + '%'
    ];
    if (id === 'berternak') return [
      'Hati hewan naik +' + (up * 10) + '% lebih cepat',
      'Peluang hasil ganda +' + (up * 3) + '%',
      'Harga jual hasil ternak +' + (lv * 2) + '%',
      lv >= 5 ? 'Produk istimewa Telur Emas/Susu Premium (harga 3x) bisa muncul'
        : 'Produk istimewa terbuka di Lv5'
    ];
    if (id === 'memancing') return [
      'Ikan menggigit -' + (up * 5) + '% waktu tunggu',
      'Peluang ikan langka +' + (up * 2) + '%',
      'Harga jual ikan +' + (lv * 2) + '%',
      lv >= 6 ? 'Tangkapan ganda bisa terjadi' : 'Tangkapan ganda terbuka di Lv6'
    ];
    return [
      'Hati pertemanan +' + (up * 5) + '%',
      'Harga beli toko -' + Math.min(10, up) + '%',
      'Peluang bonus uang misi +25% sebesar ' + (up * 2) + '%',
      'Dialog khusus warga terbuka di Lv3/6/9' + (lv >= 3 ? ' (aktif)' : '')
    ];
  }
  function skillSummary() {
    return Object.keys(SKILL_NAMES).map(function (id) {
      var sk = state.skills[id];
      return {
        id: id, name: SKILL_NAMES[id], level: sk.level, xp: sk.xp,
        xpNext: sk.level >= 10 ? 0 : 100 * sk.level,
        effects: skillEffects(id)
      };
    });
  }
  function gainSkillXp(id, amount) {
    var sk = state.skills[id];
    if (!sk || amount <= 0) return;
    sk.xp += amount;
    while (sk.level < 10 && sk.xp >= 100 * sk.level) {
      sk.xp -= 100 * sk.level;
      sk.level += 1;
      toast('Naik Level! Skill ' + SKILL_NAMES[id] + ' sekarang Lv' + sk.level +
        '. Efek baru: ' + skillEffects(id).join('; ') + '.', 3000);
      sfx('panen');
    }
    if (sk.level >= 10) sk.xp = Math.min(sk.xp, 999);
    emitState();
  }
  /* Ensiklopedia bertahap: info entri terbuka sedikit demi sedikit.
     Tiap bubble topik "Tentang …" di dialog karakter (dan tiap kunjungan
     langsung) membuka SATU potongan info berikutnya. Hadiah kecil per
     potongan; tonggak dihitung dari entri yang terbuka penuh. */
  function encEntry(entryId) {
    var found = null;
    ENCYCLOPEDIA.forEach(function (e) { if (e.id === entryId) found = e; });
    return found;
  }
  function unlockEncyclopedia(entryId) {
    if (!state.encyclopedia) state.encyclopedia = { unlocked: {}, milestones: {} };
    var entry = encEntry(entryId);
    if (!entry) return null;
    var before = encPieces(state.encyclopedia.unlocked, entry);
    if (before >= entry.lines.length) return null;
    var after = before + 1;
    state.encyclopedia.unlocked[entryId] = after;
    state.money += 75;
    gainSkillXp('komunikasi', 3);
    toast('Ensiklopedia: ' + entry.name + ' (' + after + '/' + entry.lines.length +
      ') — ' + entry.lines[after - 1] + ' · Hadiah Rp75', 4200);
    if (after >= entry.lines.length) {
      var catEntries = ENCYCLOPEDIA.filter(function (e) { return e.category === entry.category; });
      var opened = catEntries.filter(function (e) {
        return encPieces(state.encyclopedia.unlocked, e) >= e.lines.length;
      }).length;
      var tenKey = entry.category + '-10';
      if (opened >= 10 && !state.encyclopedia.milestones[tenKey]) {
        state.encyclopedia.milestones[tenKey] = true;
        state.money += 2500;
        toast('Tonggak Ensiklopedia: 10 entri ' + entry.category + ' terbuka penuh — Hadiah Rp2.500', 3600);
      }
      var fullKey = entry.category + '-lengkap';
      if (opened >= catEntries.length && !state.encyclopedia.milestones[fullKey]) {
        state.encyclopedia.milestones[fullKey] = true;
        state.money += 10000;
        toast('Kategori ' + entry.category + ' lengkap! Hadiah Rp10.000 + ' +
          ENC_MILESTONE_ITEMS[entry.category] + '.', 4200);
      }
    }
    emitState(); updateHUD();
    return entry.lines[after - 1];
  }
  function farmPatternSize() {
    var lv = skillLevel('bertani');
    return lv >= 10 ? 16 : lv >= 7 ? 9 : lv >= 5 ? 5 : lv >= 3 ? 3 : 1;
  }
  /* Harga akhir sesudah bonus skill: jual hasil tanaman/ternak/ikan naik,
     beli di toko turun oleh Komunikasi. */
  var CROP_ITEMS = { kangkung: true, bayam: true, sawi: true, cabai: true, tomat: true, terong: true, wortel: true, jagung: true, 'kacang-panjang': true, timun: true, labu: true, bunga: true };
  var ANIMAL_ITEMS = {
    'telur-ayam': true, 'telur-bebek': true, 'susu-kambing': true,
    'susu-sapi': true, 'telur-emas': true, 'susu-premium': true
  };
  var FISH_ITEMS = { ikan: true, 'ikan-langka': true };
  function sellPriceWithSkill(itemId, base) {
    var pct = 0;
    if (CROP_ITEMS[itemId]) pct = skillLevel('bertani') * 2;
    else if (ANIMAL_ITEMS[itemId]) pct = skillLevel('berternak') * 2;
    else if (FISH_ITEMS[itemId]) pct = skillLevel('memancing') * 2;
    return Math.round(base * (1 + pct / 100));
  }
  function buyPriceWithSkill(base) {
    var off = Math.min(10, skillLevel('komunikasi') - 1);
    return Math.max(1, Math.round(base * (1 - off / 100)));
  }
  var trackedQuestId = null;
  try { trackedQuestId = localStorage.getItem('kebun-raka-tracked-quest'); } catch (e) { trackedQuestId = null; }
  var lastEmitSig = '';
  function emitState() {
    var payload = {
      inventory: state.inventory.map(function (it) { return { id: it.id, qty: it.qty }; }),
      friendship: Object.assign({}, state.friendship),
      quests: typeof questSummary === 'function' ? questSummary() : [],
      money: state.money,
      skills: skillSummary(),
      minigameRecords: Object.assign({}, state.minigameRecords || {}),
      encyclopedia: JSON.parse(JSON.stringify(state.encyclopedia || { unlocked: {}, milestones: {} })),
      encyclopedia: Object.assign({}, (state.encyclopedia || {}).unlocked || {}),
      recovered: typeof recoveredRegionCount === 'function' ? recoveredRegionCount() : 0
    };
    var sig = JSON.stringify(payload);
    if (sig !== lastEmitSig) {
      lastEmitSig = sig;
      onEvent({ type: 'state', inventory: payload.inventory, friendship: payload.friendship, quests: payload.quests, money: payload.money, skills: payload.skills, minigameRecords: payload.minigameRecords, encyclopedia: payload.encyclopedia, recovered: payload.recovered });
    }
  }
  var SECONDS_PER_GAME_HOUR = 20; /* 06.00-22.00 = sekitar 5 menit 20 detik */

  /* ================= Renderer / scene ================= */
  var container = document.getElementById('scene');
  var renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 720 ? 1.25 : 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  container.appendChild(renderer.domElement);

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbae6fd);
  scene.fog = new THREE.Fog(0xcfe8d8, 42, 150);

  var camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 240);
  var originalAssetsHandle = mountOriginalAssets(renderer, scene, camera);

  var hemi = new THREE.HemisphereLight(0xd8f0ff, 0x6d8f4e, 0.95);
  scene.add(hemi);
  var sun = new THREE.DirectionalLight(0xfff2d8, 2.1);
  sun.position.set(14, 22, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -20; sun.shadow.camera.right = 20;
  sun.shadow.camera.top = 20; sun.shadow.camera.bottom = -20;
  sun.shadow.camera.near = 2; sun.shadow.camera.far = 55;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target); /* frustum bayangan mengikuti Raka (updateCamera) */
  var fill = new THREE.DirectionalLight(0xbfe0ff, 0.35);
  fill.position.set(-10, 12, 14);
  scene.add(fill);

  /* ================= Pembantu material & bentuk ================= */
  function mat(color, rough) {
    return new THREE.MeshStandardMaterial({ color: color, roughness: rough == null ? 0.8 : rough, metalness: 0 });
  }
  function mesh(geo, material, x, y, z, parent) {
    var m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  }
  function box(w, h, d, color, x, y, z, parent, rough) {
    return mesh(new THREE.BoxGeometry(w, h, d), mat(color, rough), x, y, z, parent);
  }
  function ball(r, color, x, y, z, parent, rough) {
    return mesh(new THREE.SphereGeometry(r, 18, 14), mat(color, rough), x, y, z, parent);
  }
  function cyl(rt, rb, h, color, x, y, z, parent, seg) {
    return mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 14), mat(color, 0.8), x, y, z, parent);
  }
  function capsule(r, len, color, x, y, z, parent) {
    return mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat(color, 0.7), x, y, z, parent);
  }
  /* pseudo-acak deterministik supaya tata letak stabil */
  var seed = 1234567;
  function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }

  /* tekstur rumput dari canvas */
  function grassTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#6fae4a'; g.fillRect(0, 0, 256, 256);
    var cols = ['#639f42', '#7cbb55', '#5c9440', '#86c45e', '#74b34e'];
    for (var i = 0; i < 2600; i++) {
      g.fillStyle = cols[i % cols.length];
      g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 5, 2 + rnd() * 7);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(9, 7);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  function signTexture(text) {
    var c = document.createElement('canvas'); c.width = 512; c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = '#7a5230'; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#5c3a21'; g.lineWidth = 10; g.strokeRect(8, 8, 496, 112);
    g.fillStyle = '#fff3d6';
    var fontSize = 52;
    g.font = 'bold ' + fontSize + 'px Trebuchet MS, sans-serif';
    while (g.measureText(text).width > 452 && fontSize > 22) {
      fontSize -= 2;
      g.font = 'bold ' + fontSize + 'px Trebuchet MS, sans-serif';
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 68);
    var tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  var world = new THREE.Group();
  scene.add(world);

  /* Objek yang bisa menutupi Raka/NPC dari kamera selatan: dibuat
     semi-transparan saat karakter berada di belakangnya. */
  var OCCLUDERS = [];
  function registerOccluder(group, x, z, halfW, halfD) {
    var mats = [];
    group.traverse(function (o) {
      if (o.isMesh && o.material) {
        o.material = o.material.clone();
        mats.push({ m: o.material, opacity: o.material.opacity, transparent: o.material.transparent });
      }
    });
    OCCLUDERS.push({ group: group, x: x, z: z, halfW: halfW, halfD: halfD, mats: mats, fade: 1 });
  }
  function occluderBlocked(box, targets) {
    /* Kamera dari selatan: bangunan hanya memudar bila Raka benar-benar
       di belakangnya (sisi utara), bukan saat ia di depan halaman. */
    for (var i = 0; i < targets.length; i++) {
      var t = targets[i];
      if (Math.abs(t.x - box.x) < box.halfW - 0.1 &&
          t.z < box.z - box.halfD + 0.9 &&
          t.z > box.z - box.halfD - 2.8) return true;
    }
    return false;
  }
  function updateOccluders(dt) {
    var targets = [{ x: player.x, z: player.z }];
    OCCLUDERS.forEach(function (occ) {
      var target = occluderBlocked(occ, targets) ? 0.3 : 1;
      occ.fade += (target - occ.fade) * Math.min(1, dt * 7);
      if (Math.abs(occ.fade - target) < 0.01) occ.fade = target;
      occ.mats.forEach(function (entry) {
        entry.m.opacity = entry.opacity * occ.fade;
        entry.m.transparent = occ.fade < 0.98 || entry.transparent;
        entry.m.depthWrite = occ.fade > 0.9;
      });
    });
    return targets;
  }

  /* ================= Tanah, bukit, latar ================= */
  function zoneGround(width, depth, x, z, y) {
    var ground = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(x, y || 0, z);
    ground.receiveShadow = true;
    world.add(ground);
    return ground;
  }
  /* Tanah tiap map dibuat dari deskripsi route modulnya (dimensi
     persis terkunci) saat map itu dipasang. Lihat buildRouteGround. */

  /* Bukit, awan, dan pohon latar memakai RollingHills, SkyDome, dan
     ParkTree asli dari OriginalAssets. Fungsi ini hanya penanda posisi lama. */
  function bgTree(x, z, s, tone) {
    var g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(s);
    g.visible = false;
    return g;
  }
  var clouds = [];

  /* ================= Jalan setapak ================= */
  var stoneMat = mat(0xcbb894, 0.9);
  function steppingStone(x, z, r) {
    var s = mesh(new THREE.CylinderGeometry(r, r * 1.08, 0.07, 9), stoneMat, x, 0.035, z, world);
    s.rotation.y = rnd() * Math.PI;
    s.castShadow = false;
    return s;
  }
  /* jalan: gerbang selatan -> pohon -> rumah & kolam */
  var pathPts = [];
  for (var pz = 9.6; pz >= 0.4; pz -= 0.92) pathPts.push([4.6 + Math.sin(pz * 0.55) * 0.35, pz]);
  for (var px = 4.2; px >= -6.4; px -= 0.92) pathPts.push([px, -0.6 + Math.sin(px * 0.7) * 0.3]);
  pathPts.push([-7.2, -1.4], [-7.9, -2.4], [-8.4, -3.4]);
  for (var qx = 5.2; qx <= 7.6; qx += 0.9) pathPts.push([qx, -1.6 - (qx - 5.2) * 0.55]);
  pathPts.forEach(function (p) { steppingStone(p[0], p[1], 0.34 + rnd() * 0.1); });

  /* ================= Pagar keliling ================= */
  var FENCE = { x: 13.4, zNorth: -9.6, zSouth: 10.2 };
  var postMat = mat(0x8a6844, 0.85), railMat = mat(0xa67c52, 0.85);
  function fenceRun(x1, z1, x2, z2, gateAt) {
    var dx = x2 - x1, dz = z2 - z1;
    var len = Math.hypot(dx, dz), steps = Math.round(len / 1.35);
    var ang = Math.atan2(dx, dz);
    for (var i = 0; i <= steps; i++) {
      var t = i / steps, x = x1 + dx * t, z = z1 + dz * t;
      if (gateAt != null && Math.abs(t - gateAt) < 0.045) continue;
      box(0.13, 0.95, 0.13, 0x8a6844, x, 0.47, z, world).material = postMat;
      var cap = ball(0.09, 0x74552f, x, 0.98, z, world); cap.scale.y = 0.7;
    }
    [0.38, 0.72].forEach(function (h) {
      var rail = mesh(new THREE.BoxGeometry(0.06, 0.11, len), railMat, (x1 + x2) / 2, h, (z1 + z2) / 2, world);
      rail.rotation.y = ang;
    });
  }
  fenceRun(-FENCE.x, FENCE.zNorth, FENCE.x, FENCE.zNorth);
  fenceRun(-FENCE.x, FENCE.zNorth, -FENCE.x, FENCE.zSouth);
  fenceRun(FENCE.x, FENCE.zNorth, FENCE.x, FENCE.zSouth);
  fenceRun(-FENCE.x, FENCE.zSouth, 3.7, FENCE.zSouth);
  fenceRun(5.6, FENCE.zSouth, FENCE.x, FENCE.zSouth);
  /* gerbang kayu */
  var gate = new THREE.Group(); gate.position.set(2.95, 0, FENCE.zSouth - 0.08); gate.rotation.y = 0; world.add(gate); /* daun gerbang terbuka menempel pagar */
  [-0.75, 0, 0.75].forEach(function (gx) { box(0.1, 1.0, 0.06, 0xa67c52, gx, 0.5, 0, gate); });
  box(1.7, 0.11, 0.05, 0x8a6844, 0, 0.78, 0.05, gate);
  box(1.7, 0.11, 0.05, 0x8a6844, 0, 0.3, 0.05, gate);
  var gateSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.58, 0.08),
    new THREE.MeshStandardMaterial({ map: signTexture('KEBUN KAKEK TONO'), roughness: 0.85 })
  );
  gateSign.position.set(4.65, 1.75, FENCE.zSouth - 0.05);
  gateSign.castShadow = true;
  world.add(gateSign);
  box(0.12, 1.9, 0.12, 0x74552f, 3.65, 0.95, FENCE.zSouth, world);
  box(0.12, 1.9, 0.12, 0x74552f, 5.65, 0.95, FENCE.zSouth, world);

  /* ================= Rumah Kakek (barat laut) ================= */
  var HOUSE = { x: -8.6, z: -6.4, w: 5.4, d: 3.9, doorX: -8.6, doorZ: -4.15 };
  (function buildHouse() {
    var g = new THREE.Group(); g.position.set(HOUSE.x, 0, HOUSE.z); world.add(g);
    box(HOUSE.w, 0.35, HOUSE.d + 0.5, 0x9a8a76, 0, 0.17, 0.1, g);               /* pondasi */
    box(HOUSE.w, 2.5, HOUSE.d, 0xf3e5c8, 0, 1.6, 0, g, 0.9);                     /* dinding */
    box(HOUSE.w + 0.15, 0.22, HOUSE.d + 0.15, 0xc8643c, 0, 2.9, 0, g);           /* lis */
    /* atap pelana */
    var roofShape = new THREE.Shape();
    roofShape.moveTo(-HOUSE.w / 2 - 0.55, 0); roofShape.lineTo(HOUSE.w / 2 + 0.55, 0);
    roofShape.lineTo(0, 1.75); roofShape.closePath();
    var roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: HOUSE.d + 0.9, bevelEnabled: false });
    var roof = mesh(roofGeo, mat(0xa44a2e, 0.85), 0, 2.95, -(HOUSE.d + 0.9) / 2, g);
    roof.castShadow = true;
    box(0.5, 0.16, HOUSE.d + 1.0, 0x7c3520, 0, 4.72, 0, g);                      /* bubungan */
    /* pintu + teras */
    box(1.0, 1.95, 0.1, 0x6b4a2f, 0, 1.32, HOUSE.d / 2 + 0.03, g);
    box(0.82, 1.75, 0.06, 0x8a5f3a, 0, 1.32, HOUSE.d / 2 + 0.08, g);
    ball(0.055, 0xf2b04a, 0.3, 1.3, HOUSE.d / 2 + 0.14, g, 0.4);
    box(2.6, 0.14, 1.15, 0xb08a5e, 0, 0.4, HOUSE.d / 2 + 0.62, g);               /* lantai teras */
    box(1.5, 0.13, 0.5, 0x9a7a52, 0, 0.2, HOUSE.d / 2 + 1.35, g);                /* anak tangga */
    [-1.15, 1.15].forEach(function (tx) { cyl(0.06, 0.06, 1.85, 0x74552f, tx, 1.32, HOUSE.d / 2 + 1.05, g); });
    var porchRoof = box(2.9, 0.1, 1.45, 0xa44a2e, 0, 2.32, HOUSE.d / 2 + 0.6, g);
    porchRoof.rotation.x = 0.22;
    /* jendela hangat */
    [-1.75, 1.75].forEach(function (wx) {
      box(1.05, 1.05, 0.08, 0x6b4a2f, wx, 1.85, HOUSE.d / 2 + 0.02, g);
      var win = box(0.88, 0.88, 0.05, 0xffd98a, wx, 1.85, HOUSE.d / 2 + 0.06, g, 0.3);
      win.material = new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffb84d, emissiveIntensity: 0.55, roughness: 0.3 });
      box(0.06, 0.88, 0.06, 0x6b4a2f, wx, 1.85, HOUSE.d / 2 + 0.09, g);
      box(0.88, 0.06, 0.06, 0x6b4a2f, wx, 1.85, HOUSE.d / 2 + 0.09, g);
      box(1.15, 0.16, 0.3, 0xc8643c, wx, 1.24, HOUSE.d / 2 + 0.16, g);           /* pot jendela */
    });
    /* bangku teras + pot tanaman */
    box(1.25, 0.09, 0.42, 0x8a6844, -1.75, 0.78, HOUSE.d / 2 + 0.55, g);
    box(1.25, 0.42, 0.08, 0x8a6844, -1.75, 1.05, HOUSE.d / 2 + 0.36, g);
    [-2.25, -1.25].forEach(function (bx) { box(0.09, 0.42, 0.38, 0x74552f, bx, 0.55, HOUSE.d / 2 + 0.55, g); });
    cyl(0.2, 0.15, 0.34, 0xc8643c, 1.9, 0.62, HOUSE.d / 2 + 0.6, g);
    ball(0.26, 0x3c9142, 1.9, 0.95, HOUSE.d / 2 + 0.6, g, 0.85);
    registerOccluder(g, HOUSE.x, HOUSE.z, HOUSE.w / 2 + 0.5, HOUSE.d / 2 + 0.45);
  })();

  /* ================= Gudang kecil (barat) ================= */
  var SHED = { x: -11.2, z: 1.8, w: 2.6, d: 2.2 };
  (function buildShed() {
    var g = new THREE.Group(); g.position.set(SHED.x, 0, SHED.z); world.add(g);
    box(SHED.w, 1.9, SHED.d, 0x9c7a52, 0, 0.95, 0, g, 0.9);
    for (var i = -2; i <= 2; i++) box(0.07, 1.9, 0.05, 0x84643f, i * 0.5, 0.95, SHED.d / 2 + 0.02, g);
    var roof = box(SHED.w + 0.6, 0.12, SHED.d + 0.7, 0x5d7a52, 0, 2.12, 0, g);
    roof.rotation.z = 0.1;
    box(0.85, 1.45, 0.08, 0x6b4a2f, 0.35, 0.78, SHED.d / 2 + 0.04, g);
    ball(0.045, 0xf2b04a, 0.62, 0.8, SHED.d / 2 + 0.1, g, 0.4);
    /* karung pupuk + ember di samping */
    var sack = ball(0.34, 0xd9c49a, -1.05, 0.3, SHED.d / 2 + 0.45, g, 0.95); sack.scale.y = 0.85;
    cyl(0.22, 0.17, 0.36, 0x14b8a6, 1.25, 0.18, SHED.d / 2 + 0.4, g);
    /* cangkul bersandar */
    var hoe = new THREE.Group(); hoe.position.set(-1.35, 0, 0.4); hoe.rotation.z = 0.35; g.add(hoe);
    cyl(0.03, 0.03, 1.35, 0x8a6844, 0, 0.67, 0, hoe);
    box(0.3, 0.2, 0.04, 0x64748b, 0.1, 1.32, 0, hoe, 0.45);
    registerOccluder(g, SHED.x, SHED.z, SHED.w / 2 + 0.3, SHED.d / 2 + 0.35);
  })();

  /* ================= Kotak penjualan & kompos (dekat gudang) ================= */
  var SHIP_POS = { x: -9.45, z: 3.15 };
  var COMPOST_POS = { x: -11.25, z: -0.75 };
  (function buildShipBox() {
    var g = new THREE.Group(); g.position.set(SHIP_POS.x, 0, SHIP_POS.z); world.add(g);
    box(1.15, 0.72, 0.85, 0xa67c52, 0, 0.36, 0, g, 0.9);
    box(1.25, 0.1, 0.95, 0x8a6844, 0, 0.76, 0, g, 0.9);
    [-0.28, 0, 0.28].forEach(function (dz) { box(1.18, 0.09, 0.06, 0x74552f, 0, 0.36, dz + 0.43, g, 0.9); });
    var sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.3, 0.05),
      new THREE.MeshStandardMaterial({ map: signTexture('JUAL'), roughness: 0.85 })
    );
    sign.position.set(0, 1.02, 0.2); sign.rotation.x = -0.18; sign.castShadow = true;
    g.add(sign);
    box(0.07, 0.5, 0.07, 0x74552f, -0.4, 0.72, 0.12, g);
    box(0.07, 0.5, 0.07, 0x74552f, 0.4, 0.72, 0.12, g);
    /* kangkung contoh di atas kotak */
    [-0.25, 0.05, 0.32].forEach(function (dx) {
      var leaf = ball(0.14, 0x3fae52, dx, 0.88, -0.12, g, 0.65);
      leaf.scale.set(1.5, 0.55, 0.9);
    });
  })();
  (function buildCompost() {
    var g = new THREE.Group(); g.position.set(COMPOST_POS.x, 0, COMPOST_POS.z); world.add(g);
    var mound = ball(0.72, 0x5c4630, 0, 0.18, 0, g, 1);
    mound.scale.set(1.15, 0.55, 1);
    [[-0.35, 0.42, 0.2, 0x6d8f4e], [0.3, 0.46, -0.15, 0x8a6844], [0.05, 0.55, 0.3, 0x74b34e], [-0.15, 0.5, -0.35, 0xd9c49a]].forEach(function (p) {
      var lump = ball(0.22, p[3], p[0], p[1], p[2], g, 1);
      lump.scale.y = 0.6;
    });
    [-0.85, 0.85].forEach(function (dx) { box(0.08, 0.55, 0.08, 0x74552f, dx, 0.27, 0.55, g); });
    box(1.8, 0.09, 0.06, 0x8a6844, 0, 0.42, 0.55, g);
    box(1.8, 0.09, 0.06, 0x8a6844, 0, 0.16, 0.55, g);
  })();


  /* ================= Kandang ternak (selatan gudang) ================= */
  var PEN = { x1: -12.7, x2: -8.7, z1: 4.7, z2: 8.9, gateZ1: 5.6, gateZ2: 7.8 };
  var ANIMAL_TYPES = {
    ayam: { name: 'Ayam', price: 3000, product: 'telur-ayam', interval: 1 },
    bebek: { name: 'Bebek', price: 4000, product: 'telur-bebek', interval: 1 },
    kambing: { name: 'Kambing', price: 12000, product: 'susu-kambing', interval: 2 },
    sapi: { name: 'Sapi', price: 25000, product: 'susu-sapi', interval: 1 }
  };
  (function buildPen() {
    var cx = (PEN.x1 + PEN.x2) / 2, cz = (PEN.z1 + PEN.z2) / 2;
    var dirt = box(PEN.x2 - PEN.x1, 0.05, PEN.z2 - PEN.z1, 0xb99a68, cx, 0.025, cz, world, 1);
    dirt.castShadow = false;
    fenceRun(PEN.x1, PEN.z1, PEN.x2, PEN.z1);
    fenceRun(PEN.x1, PEN.z2, PEN.x2, PEN.z2);
    fenceRun(PEN.x1, PEN.z1, PEN.x1, PEN.z2);
    fenceRun(PEN.x2, PEN.z1, PEN.x2, PEN.gateZ1);
    fenceRun(PEN.x2, PEN.gateZ2, PEN.x2, PEN.z2);
    /* naungan kecil, jerami, dan bak air untuk bebek */
    [[-12.25, 5.15], [-10.55, 5.15]].forEach(function (pt) {
      cyl(0.06, 0.06, 1.55, 0x74552f, pt[0], 0.78, pt[1], world);
    });
    var shade = box(2.15, 0.1, 1.35, 0xa44a2e, -11.4, 1.62, 5.35, world);
    shade.rotation.z = 0.08;
    var hay = ball(0.55, 0xe5c15c, -11.55, 0.22, 7.95, world, 1);
    hay.scale.set(1.25, 0.5, 1);
    box(1.15, 0.28, 0.55, 0x8a6844, -9.45, 0.16, 5.35, world);
    var water = box(1.0, 0.08, 0.42, 0x5ec8f2, -9.45, 0.32, 5.35, world, 0.25);
    water.castShadow = false;
    var sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.42, 0.06),
      new THREE.MeshStandardMaterial({ map: signTexture('KANDANG'), roughness: 0.85 })
    );
    sign.position.set(PEN.x2 + 0.04, 1.18, (PEN.gateZ1 + PEN.gateZ2) / 2);
    sign.rotation.y = Math.PI / 2;
    sign.castShadow = true;
    world.add(sign);
  })();

  function animalScale(variant) {
    return variant === 'anak' ? 0.62 : (variant === 'jantan' ? 1.08 : 0.95);
  }
  function makeAnimalModel(kind, variant) {
    var g = new THREE.Group();
    g.visible = false; /* visual: Chicken/Duck/Goat/Cow asli */
    var male = variant === 'jantan';
    if (kind === 'ayam' || kind === 'bebek') {
      var bodyCol = kind === 'ayam' ? 0xf7f0df : 0xe8eef2;
      var body = ball(0.34, bodyCol, 0, 0.42, 0, g, 0.85);
      body.scale.set(0.9, 0.82, 1.18);
      ball(0.2, bodyCol, 0, 0.72, 0.34, g, 0.85);
      if (kind === 'ayam') {
        var comb = ball(male ? 0.15 : 0.11, 0xd92b2b, 0, 0.94, 0.32, g, 0.7);
        comb.scale.set(0.45, 0.85, 1.05);
        var beak = mesh(new THREE.ConeGeometry(0.09, 0.24, 10), mat(0xf59e0b, 0.65), 0, 0.7, 0.58, g);
        beak.rotation.x = Math.PI / 2;
        [-0.16, 0, 0.16].forEach(function (dx) {
          var tail = mesh(new THREE.ConeGeometry(0.1, 0.42, 8), mat(male ? 0x315f8f : 0xd9c49a, 0.85), dx, 0.66, -0.42, g);
          tail.rotation.x = -0.75; tail.rotation.z = dx * 1.4;
        });
      } else {
        var duckBeak = box(0.28, 0.07, 0.3, 0xf59e0b, 0, 0.69, 0.56, g, 0.65);
        duckBeak.scale.x = 1;
        if (male) ball(0.19, 0x2f7d5a, 0, 0.76, 0.3, g, 0.8);
        var dtail = ball(0.18, bodyCol, 0, 0.58, -0.42, g, 0.85);
        dtail.scale.set(0.9, 0.55, 1.1);
      }
      [-0.13, 0.13].forEach(function (dx) {
        cyl(0.025, 0.025, 0.28, 0xf59e0b, dx, 0.14, 0.05, g, 6);
        box(0.16, 0.035, 0.2, 0xf59e0b, dx, 0.025, 0.12, g);
      });
      ball(0.035, 0x222222, -0.13, 0.78, 0.48, g, 0.4);
      ball(0.035, 0x222222, 0.13, 0.78, 0.48, g, 0.4);
    } else if (kind === 'kambing') {
      var kbody = ball(0.48, 0x9aa0a6, 0, 0.72, 0, g, 0.95);
      kbody.scale.set(0.82, 0.78, 1.25);
      var khead = ball(0.27, 0xb8bec5, 0, 1.02, 0.62, g, 0.9);
      khead.scale.set(0.78, 0.9, 1.05);
      box(0.24, 0.18, 0.28, 0xd7dde3, 0, 0.9, 0.86, g);
      [-0.18, 0.18].forEach(function (dx) {
        var horn = cyl(0.035, 0.055, male ? 0.55 : 0.38, 0xe8dcc3, dx, 1.32, 0.48, g, 8);
        horn.rotation.x = -0.65; horn.rotation.z = dx > 0 ? -0.28 : 0.28;
        var ear = ball(0.13, 0x8b9299, dx * 1.55, 1.05, 0.52, g, 0.9);
        ear.scale.set(1.25, 0.45, 0.65);
      });
      if (male) {
        var beard = mesh(new THREE.ConeGeometry(0.1, 0.34, 8), mat(0x6b7280, 0.95), 0, 0.68, 0.82, g);
        beard.rotation.x = Math.PI;
      }
      [[-0.25, 0.36], [0.25, 0.36], [-0.25, -0.38], [0.25, -0.38]].forEach(function (pt) {
        cyl(0.055, 0.045, 0.58, 0x7d848c, pt[0], 0.3, pt[1], g, 8);
        box(0.13, 0.07, 0.16, 0x4b5563, pt[0], 0.035, pt[1] + 0.03, g);
      });
      var ktail = cyl(0.035, 0.025, 0.42, 0x8b9299, 0, 0.95, -0.62, g, 7);
      ktail.rotation.x = 0.7;
      ball(0.04, 0x222222, -0.14, 1.08, 0.82, g, 0.4);
      ball(0.04, 0x222222, 0.14, 1.08, 0.82, g, 0.4);
    } else { /* sapi */
      var sbody = ball(0.68, 0xf7f3ea, 0, 0.95, 0, g, 0.9);
      sbody.scale.set(0.86, 0.78, 1.28);
      [[-0.42, 1.08, 0.18, 0.3], [0.43, 0.9, -0.3, 0.36], [-0.4, 0.82, -0.48, 0.24]].forEach(function (pt) {
        var patch = ball(pt[3], 0x33383f, pt[0], pt[1], pt[2], g, 0.9);
        patch.scale.set(0.28, 0.72, 1);
      });
      var shead = ball(0.38, 0xf7f3ea, 0, 1.28, 0.82, g, 0.9);
      shead.scale.set(0.85, 0.9, 0.95);
      var muzzle = ball(0.27, 0xf2a7b8, 0, 1.12, 1.12, g, 0.75);
      muzzle.scale.set(1.05, 0.68, 0.72);
      ball(0.045, 0x8a4b5c, -0.11, 1.12, 1.3, g, 0.6);
      ball(0.045, 0x8a4b5c, 0.11, 1.12, 1.3, g, 0.6);
      [-0.34, 0.34].forEach(function (dx) {
        var ear = ball(0.18, 0xf2c4ce, dx, 1.38, 0.72, g, 0.85);
        ear.scale.set(1.3, 0.45, 0.7);
        var horn = cyl(0.035, 0.055, male ? 0.42 : 0.3, 0xe8dcc3, dx * 0.72, 1.58, 0.72, g, 8);
        horn.rotation.z = dx > 0 ? -0.75 : 0.75;
      });
      var collar = mesh(new THREE.TorusGeometry(0.34, 0.045, 8, 20), mat(0xb91c1c, 0.7), 0, 1.05, 0.68, g);
      collar.rotation.x = Math.PI / 2.25;
      ball(0.11, 0xf2b04a, 0, 0.78, 0.88, g, 0.35);
      [[-0.36, 0.48], [0.36, 0.48], [-0.36, -0.52], [0.36, -0.52]].forEach(function (pt) {
        cyl(0.09, 0.075, 0.72, 0xf1eadc, pt[0], 0.38, pt[1], g, 9);
        box(0.18, 0.09, 0.2, 0x4b5563, pt[0], 0.045, pt[1] + 0.03, g);
      });
      var stail = cyl(0.035, 0.025, 0.85, 0xe8e0d0, 0, 0.82, -0.92, g, 7);
      stail.rotation.x = 0.28;
      ball(0.11, 0x33383f, 0, 0.42, -1.02, g, 0.9);
      ball(0.05, 0x222222, -0.2, 1.36, 1.08, g, 0.4);
      ball(0.05, 0x222222, 0.2, 1.36, 1.08, g, 0.4);
    }
    g.scale.setScalar(animalScale(variant));
    return g;
  }
  var animalActors = [];
  function spawnAnimal(data) {
    var root = makeAnimalModel(data.kind, data.variant);
    root.position.set(data.x, 0, data.z);
    world.add(root);
    var actor = {
      data: data, root: root,
      targetX: data.x, targetZ: data.z,
      pause: 1 + (animalActors.length % 5) * 0.7,
      phase: animalActors.length * 1.37,
      moving: false, speedNow: 0, turnLean: 0, seed: animalActors.length * 1.73 + 0.6
    };
    animalActors.push(actor);
    assetBridge.animalsVersion += 1;
    return actor;
  }
  function syncAnimals(list) {
    animalActors.forEach(function (a) { world.remove(a.root); });
    animalActors = [];
    state.animals = (list || []).map(function (a) {
      return {
        id: String(a.id), kind: a.kind, variant: a.variant,
        name: String(a.name || ANIMAL_TYPES[a.kind].name),
        hearts: Math.max(0, Math.min(10, Math.round(a.hearts || 0))),
        lastPettedDay: Math.round(a.lastPettedDay || 0),
        lastFedDay: Math.round(a.lastFedDay || 0),
        productReady: !!a.productReady,
        nextProductDay: Math.max(1, Math.round(a.nextProductDay || (state.day + ANIMAL_TYPES[a.kind].interval))),
        x: Math.max(PEN.x1 + 0.55, Math.min(PEN.x2 - 0.55, a.x)),
        z: Math.max(PEN.z1 + 0.55, Math.min(PEN.z2 - 0.55, a.z)),
        _relocate: true
      };
    });
    state.animals.forEach(function (a) {
      delete a._relocate;
      if (typeof collide === 'function' && collide(a.x, a.z)) {
        outer: for (var gx = PEN.x1 + 0.7; gx < PEN.x2 - 0.5; gx += 0.55) {
          for (var gz = PEN.z1 + 0.7; gz < PEN.z2 - 0.5; gz += 0.55) {
            if (!collide(gx, gz)) { a.x = gx; a.z = gz; break outer; }
          }
        }
      }
    });
    state.animals.forEach(spawnAnimal);
    assetBridge.animalsVersion += 1;
  }
  function updateAnimals(dt, t) {
    var frozen = state.dialogOpen || state.sleeping || externalPaused;
    animalActors.forEach(function (a, idx) {
      var d = a.data;
      a.moving = false;
      var nearPlayer = Math.hypot(player.x - d.x, player.z - d.z) < 1.9;
      if (!frozen && !nearPlayer) {
        if (a.pause > 0) {
          a.pause -= dt;
        } else {
          var dx = a.targetX - d.x, dz = a.targetZ - d.z;
          var len = Math.hypot(dx, dz);
          if (len < 0.12) {
            a.pause = 1.6 + ((idx * 37 + Math.floor(t)) % 5) * 0.65;
            a.targetX = PEN.x1 + 0.65 + rnd() * (PEN.x2 - PEN.x1 - 1.3);
            a.targetZ = PEN.z1 + 0.65 + rnd() * (PEN.z2 - PEN.z1 - 1.3);
            if (d.kind === 'bebek' && idx % 2 === 0) {
              a.targetX = -9.45 + (rnd() - 0.5) * 1.1;
              a.targetZ = 6.05 + rnd() * 0.8;
            }
          } else {
            var maxSpeed = d.kind === 'sapi' ? 0.32 : (d.kind === 'kambing' ? 0.45 : 0.55);
            if (!a.vel) a.vel = { x: 0, z: 0 };
            var wantSpeed = maxSpeed * Math.min(1, len / 0.55);
            var dvx = dx / len * wantSpeed - a.vel.x;
            var dvz = dz / len * wantSpeed - a.vel.z;
            var dvLen = Math.hypot(dvx, dvz), maxDelta = 2.2 * dt;
            if (dvLen > maxDelta && dvLen > 0) { dvx = dvx / dvLen * maxDelta; dvz = dvz / dvLen * maxDelta; }
            a.vel.x += dvx; a.vel.z += dvz;
            var nx2 = d.x + a.vel.x * dt, nz2 = d.z + a.vel.z * dt;
            if (!collide(nx2, d.z, a)) d.x = nx2; else a.vel.x = 0;
            if (!collide(d.x, nz2, a)) d.z = nz2; else a.vel.z = 0;
            var speedNow = Math.hypot(a.vel.x, a.vel.z);
            a.moving = speedNow > 0.03;
            a.phase += dt * (2 + speedNow * ((d.kind === 'ayam' || d.kind === 'bebek') ? 8 : 6));
            a.speedNow = speedNow;
            if (speedNow > 0.03) {
              var want = Math.atan2(a.vel.x, a.vel.z);
              var diff = want - a.root.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              a.root.rotation.y += diff * (1 - Math.exp(-6 * dt));
            }
          }
        }
      }
      if ((frozen || nearPlayer || a.pause > 0) && a.vel) {
        a.vel.x *= Math.exp(-7 * dt); a.vel.z *= Math.exp(-7 * dt);
        if (Math.hypot(a.vel.x, a.vel.z) > 0.02 && !frozen) {
          var ddx = d.x + a.vel.x * dt, ddz = d.z + a.vel.z * dt;
          if (!collide(ddx, d.z, a)) d.x = ddx;
          if (!collide(d.x, ddz, a)) d.z = ddz;
          a.moving = true;
        }
      }
      if (!a.moving) a.speedNow = a.vel ? Math.hypot(a.vel.x, a.vel.z) : 0;
      var animalAngleDelta = a.root.rotation.y -
        (a._lastAngle == null ? a.root.rotation.y : a._lastAngle);
      while (animalAngleDelta > Math.PI) animalAngleDelta -= Math.PI * 2;
      while (animalAngleDelta < -Math.PI) animalAngleDelta += Math.PI * 2;
      a._lastAngle = a.root.rotation.y;
      var animalTurnTarget = dt > 0
        ? Math.max(-1, Math.min(1, animalAngleDelta / dt / 2.4)) : 0;
      a.turnLean += (animalTurnTarget - a.turnLean) * (1 - Math.exp(-7 * dt));
      a.root.position.set(d.x, 0, d.z);
      if (nearPlayer && !a.moving) {
        var face = Math.atan2(player.x - d.x, player.z - d.z);
        var fd = face - a.root.rotation.y;
        while (fd > Math.PI) fd -= Math.PI * 2;
        while (fd < -Math.PI) fd += Math.PI * 2;
        a.root.rotation.y += fd * Math.min(1, dt * 4);
      }
    });
  }
  function nearAnimal() {
    var best = null, bestD = 1.9;
    animalActors.forEach(function (a) {
      var dx = a.data.x - player.x, dz = a.data.z - player.z;
      var d = Math.hypot(dx, dz);
      if (d >= bestD) return;
      var facing = d < 0.85 || (dx / d) * player.faceX + (dz / d) * player.faceZ > 0.15;
      if (facing) { best = a; bestD = d; }
    });
    return best;
  }
  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function animalDisplayName(a) {
    return escapeHtml(a.data.name) + ' (' + ANIMAL_TYPES[a.data.kind].name + ' ' + a.data.variant + ')';
  }
  function animalPrompt(a) {
    var info = ANIMAL_TYPES[a.data.kind];
    if (a.data.productReady) return '<b>E</b> Ambil ' + ITEM_NAMES[info.product] + ' dari ' + animalDisplayName(a);
    if (a.data.lastFedDay !== state.day && itemQty('pakan-ternak') > 0) {
      return '<b>E</b> Beri Pakan Ternak ke ' + animalDisplayName(a) + ' · hati ' + a.data.hearts + '/10';
    }
    if (a.data.lastPettedDay !== state.day) {
      return '<b>E</b> Elus ' + animalDisplayName(a) + ' · hati ' + a.data.hearts + '/10';
    }
    return animalDisplayName(a) + ' · hati ' + a.data.hearts + '/10 · hasil berikutnya hari ke-' + a.data.nextProductDay;
  }
  function feedAnimal(a) {
    if (itemQty('pakan-ternak') <= 0) return false;
    removeItem('pakan-ternak', 1);
    a.data.lastFedDay = state.day;
    a.data.hearts = Math.min(10, a.data.hearts + 1 +
      (Math.random() * 100 < (skillLevel('berternak') - 1) * 10 ? 1 : 0));
    gainSkillXp('berternak', 8);
    questAction('animal-feed');
    player.actionAnim = 1;
    burst(a.data.x, 0.85, a.data.z, 0xfda4af, 12, 1.1, 1.5);
    sfx('panen');
    toast(a.data.name + ' makan Pakan Ternak dengan lahap. Hati ' + a.data.hearts + '/10.', 3600);
    emitState(); updateHUD(); updatePrompt();
    return true;
  }
  function doAnimalAction(a) {
    var info = ANIMAL_TYPES[a.data.kind];
    if (a.data.productReady) {
      if (itemQty(info.product) === 0 && state.inventory.length >= 100) {
        toast('Tas Raka penuh (100 slot). Jual atau pakai item dulu sebelum mengambil ' + ITEM_NAMES[info.product] + '.');
        sfx('salah');
        return;
      }
      var productQty = Math.random() * 100 < (skillLevel('berternak') - 1) * 3 ? 2 : 1;
      addItem(info.product, productQty);
      var specialChance = skillLevel('berternak') >= 10 ? 20
        : skillLevel('berternak') >= 8 ? 15 : skillLevel('berternak') >= 5 ? 10 : 0;
      var specialItem = null;
      if (specialChance && Math.random() * 100 < specialChance) {
        specialItem = (a.data.kind === 'ayam' || a.data.kind === 'bebek')
          ? 'telur-emas' : 'susu-premium';
        addItem(specialItem, 1);
      }
      gainSkillXp('berternak', 15);
      questAction('animal-collect');
      a.data.productReady = false;
      a.data.nextProductDay = state.day + info.interval;
      player.actionAnim = 1;
      burst(a.data.x, 0.9, a.data.z, 0xffd93b, 14, 1.2, 1.6);
      sfx('panen');
      toast('Dapat ' + productQty + ' ' + ITEM_NAMES[info.product] +
        (specialItem ? ' dan 1 ' + ITEM_NAMES[specialItem] + ' istimewa' : '') +
        ' dari ' + a.data.name + ', masuk tas. Hasil berikutnya hari ke-' + a.data.nextProductDay + '.', 3000);
      emitState(); updateHUD(); updatePrompt();
      return;
    }
    if (a.data.lastFedDay !== state.day && itemQty('pakan-ternak') > 0) {
      feedAnimal(a);
      return;
    }
    if (a.data.lastPettedDay !== state.day) {
      a.data.lastPettedDay = state.day;
      a.data.hearts = Math.min(10, a.data.hearts + 1 +
        (Math.random() * 100 < (skillLevel('berternak') - 1) * 10 ? 1 : 0));
      gainSkillXp('berternak', 5);
      player.actionAnim = 1;
      burst(a.data.x, 0.85, a.data.z, 0xfda4af, 10, 1.0, 1.4);
      sfx('bicara');
      toast('Raka mengelus ' + a.data.name + '. Hati ' + a.data.hearts + '/10.', 3400);
      emitState(); updateHUD(); updatePrompt();
      return;
    }
    toast(a.data.name + ' sudah dielus dan diberi perhatian hari ini. Hati ' + a.data.hearts + '/10. Hasil berikutnya hari ke-' + a.data.nextProductDay + '.', 3800);
  }

  /* ================= Taman bunga ================= */
  /* Bed di depan Rumah Kakek sengaja tidak ada: jalur tangga ke jalan
     setapak harus kosong. Sumber bunga tetap di dua bed sisi timur. */
  var FLOWER_BEDS = [
    { x: 8.2, z: 2.6, w: 3.4, d: 1.3 },
    { x: 8.6, z: 6.8, w: 3.0, d: 1.2 }
  ];
  var FLOWER_COLS = [0xf43f5e, 0xfacc15, 0xec4899, 0xffffff, 0xa855f7, 0xfb923c];
  function flower(x, z, s, col) {
    var g = new THREE.Group(); g.position.set(x, 0.22, z); g.scale.setScalar(s); world.add(g);
    cyl(0.016, 0.02, 0.34, 0x2f7d3a, 0, 0.17, 0, g, 6);
    ball(0.035, 0xfacc15, 0, 0.36, 0, g, 0.5);
    for (var i = 0; i < 6; i++) {
      var a = i * Math.PI / 3;
      var p = ball(0.045, col, Math.cos(a) * 0.065, 0.35, Math.sin(a) * 0.065, g, 0.55);
      p.scale.y = 0.45;
    }
  }
  /* Visual kedua bed memakai FlowerBed asli; data di atas untuk petik/collision. */

  /* rumput liar & bunga liar menyebar */
  for (var gi = 0; gi < 130; gi++) {
    var gx = -12.8 + rnd() * 25.6, gz = -9 + rnd() * 18.6;
    if (gx > -3.9 && gx < 3.9 && gz > 1.1 && gz < 7.9) continue;              /* area petak */
    if (Math.hypot(gx - 8.9, gz + 5.9) < 3.4) continue;                        /* kolam */
    if (Math.hypot(gx, gz + 1.2) < 1.6) continue;                               /* pohon */
    var tuft = mesh(new THREE.ConeGeometry(0.09 + rnd() * 0.07, 0.26 + rnd() * 0.22, 6),
      mat(rnd() > 0.5 ? 0x5c9440 : 0x74b34e, 0.9), gx, 0.13, gz, world);
    tuft.castShadow = false;
    if (rnd() > 0.82) flower(gx + 0.15, gz + 0.1, 0.7, FLOWER_COLS[gi % FLOWER_COLS.length]);
  }

  /* ================= Kolam ikan (timur laut) ================= */
  var POND = { x: 8.9, z: -5.9, rx: 2.85, rz: 2.25 };
  var fishes = [];
  var waterMesh;
  /* Visual kolam memakai FishPond + PondFish asli dari OriginalAssets. */

  /* ================= Pohon Rambutan Raksasa (tengah, kering) ================= */
  var TREE = { x: 0, z: -1.2 };
  var canopyMats = [];
  var sproutGroup;
  (function buildTree() {
    var g = new THREE.Group(); g.position.set(TREE.x, 0, TREE.z); world.add(g);
    /* tanah retak di akar */
    var dry = mesh(new THREE.CircleGeometry(1.85, 28), mat(0xb49b62, 0.98), 0, 0.025, 0, g);
    dry.rotation.x = -Math.PI / 2; dry.castShadow = false;
    for (var ci = 0; ci < 9; ci++) {
      var ca = ci / 9 * Math.PI * 2;
      var crack = box(0.85, 0.02, 0.05, 0x8a7346, Math.cos(ca) * 1.05, 0.04, Math.sin(ca) * 1.05, g, 1);
      crack.rotation.y = -ca; crack.castShadow = false;
    }
    /* akar & batang besar */
    for (var ri = 0; ri < 6; ri++) {
      var ra = ri / 6 * Math.PI * 2 + 0.3;
      var root = mesh(new THREE.ConeGeometry(0.24, 1.15, 8), mat(0x6b4a2f, 0.95),
        Math.cos(ra) * 0.62, 0.22, Math.sin(ra) * 0.62, g);
      root.rotation.set(Math.sin(ra) * 1.15, 0, -Math.cos(ra) * 1.15);
    }
    cyl(0.42, 0.72, 2.5, 0x74552f, 0, 1.25, 0, g, 14);
    cyl(0.34, 0.46, 1.5, 0x7d5c36, 0.12, 3.0, -0.05, g, 12);
    /* dahan menjalar */
    var branches = [
      [-1.25, 3.6, 0.3, 0.95], [1.3, 3.7, -0.25, -0.92], [0.35, 3.9, 1.05, 0.25],
      [-0.3, 4.0, -1.0, -0.2], [-0.85, 4.35, -0.55, 0.6], [0.9, 4.4, 0.55, -0.58]
    ];
    branches.forEach(function (b) {
      var br = cyl(0.09, 0.2, 2.1, 0x74552f, b[0], b[1], b[2], g, 9);
      br.rotation.z = b[3];
      br.rotation.x = b[2] * 0.55;
    });
    /* tajuk jarang kecokelatan (kering) */
    var dryCols = [0x8a7a3a, 0x7a6e35, 0x978a4a, 0x6b7a35, 0xa08a4c];
    var clusters = [
      [0, 5.15, 0, 1.35], [-1.85, 4.55, 0.45, 0.95], [1.9, 4.65, -0.35, 0.98],
      [0.55, 4.6, 1.45, 0.85], [-0.5, 4.7, -1.4, 0.88], [-1.15, 5.5, -0.6, 0.8],
      [1.2, 5.55, 0.6, 0.82], [0.1, 6.0, -0.1, 0.78]
    ];
    clusters.forEach(function (c, i) {
      var m = new THREE.MeshStandardMaterial({
        color: dryCols[i % dryCols.length], roughness: 0.9, transparent: true, opacity: 1
      });
      canopyMats.push(m);
      var b = mesh(new THREE.SphereGeometry(c[3], 14, 11), m, c[0], c[1], c[2], g);
      b.scale.set(1.25, 0.68, 1.25);
    });
    /* ranting kering menonjol */
    for (var ti = 0; ti < 10; ti++) {
      var ta = ti / 10 * Math.PI * 2;
      var twig = cyl(0.02, 0.045, 0.95, 0x6b4a2f,
        Math.cos(ta) * 1.95, 4.85 + (ti % 3) * 0.28, Math.sin(ta) * 1.95, g, 6);
      twig.rotation.set(Math.sin(ta) * 0.95, 0, -Math.cos(ta) * 0.95);
    }
    /* ayunan masa kecil: tali lapuk + papan */
    var swing = new THREE.Group(); swing.position.set(1.95, 0, 0.85); g.add(swing);
    [-0.32, 0.32].forEach(function (sx) { cyl(0.018, 0.018, 2.5, 0xb49b62, sx, 3.05, 0, swing, 6); });
    box(0.85, 0.07, 0.34, 0x9c7a52, 0, 1.78, 0, swing, 0.9);
    /* tunas hijau pertama (muncul setelah panen pertama) */
    sproutGroup = new THREE.Group(); sproutGroup.visible = false; g.add(sproutGroup);
    [[-0.9, 4.95, 0.9], [1.05, 5.05, -0.8], [0.2, 5.6, 1.0], [-1.4, 5.2, -0.4], [1.5, 5.3, 0.5]].forEach(function (s) {
      var leaf = ball(0.34, 0x54a84b, s[0], s[1], s[2], sproutGroup, 0.8);
      leaf.scale.set(1.3, 0.65, 1.3);
    });
    /* bangku di bawah pohon */
    box(1.5, 0.1, 0.45, 0x8a6844, -1.95, 0.48, 1.15, g);
    box(1.5, 0.45, 0.09, 0x8a6844, -1.95, 0.78, 0.95, g);
    [-2.55, -1.35].forEach(function (bx) { box(0.1, 0.48, 0.4, 0x74552f, bx, 0.24, 1.15, g); });
  })();

  /* ================= Petak tanaman 6x6 ================= */
  var TILE = 1, GRID = 6; /* petak 1x1 unit (referensi Stardew Valley) */
  var GRID_X0 = -((GRID - 1) * TILE) / 2;   /* -2.65 */
  var GRID_Z0 = 2.15;
  var PLOT_COLS = {
    kosong: 0xbfae7d, tercangkul: 0x7a5230, basah: 0x4e3421
  };
  var plots = [];
  function tilePos(col, row) { return { x: GRID_X0 + col * TILE, z: GRID_Z0 + row * TILE }; }

  function plotStageOf(plot) {
    if (plot.status !== 'tertanam') return -1;
    var need = plot.need || cropDef(plot.crop).days;
    if ((plot.growth || 0) >= need) return 2;
    return (plot.growth || 0) >= Math.ceil(need / 2) ? 1 : 0;
  }
  function syncPlotStage(plot) { plot.stage = plotStageOf(plot); }
  function buildPlant(stage, cropId) {
    var cdef = cropDef(cropId || 'kangkung');
    var g = new THREE.Group();
    var spots = [[-0.26, -0.24], [0.24, -0.28], [0, 0.02], [-0.28, 0.26], [0.27, 0.24]];
    if (stage === 0) { /* tunas */
      spots.forEach(function (s) {
        cyl(0.016, 0.02, 0.17, cdef.leaf, s[0], 0.1, s[1], g, 6);
        [-1, 1].forEach(function (d) {
          var leaf = ball(0.065, cdef.fruit, s[0] + d * 0.06, 0.2, s[1], g, 0.65);
          leaf.scale.set(1.5, 0.4, 0.8); leaf.rotation.z = d * 0.55;
        });
      });
    } else if (stage === 1) { /* sedang */
      spots.forEach(function (s, i) {
        cyl(0.022, 0.028, 0.36, cdef.leaf, s[0], 0.2, s[1], g, 6);
        for (var l = 0; l < 4; l++) {
          var a = l * Math.PI / 2 + i * 0.5;
          var leaf = ball(0.1, l % 2 ? cdef.leaf : cdef.fruit,
            s[0] + Math.cos(a) * 0.11, 0.34 + (l % 2) * 0.07, s[1] + Math.sin(a) * 0.11, g, 0.65);
          leaf.scale.set(1.6, 0.38, 0.85); leaf.rotation.y = -a; leaf.rotation.z = 0.35;
        }
      });
    } else { /* siap panen: bentuk khas tiap jenis, geometri sederhana */
      spots.forEach(function (s, i) {
        cyl(0.026, 0.034, cropId === 'jagung' ? 0.95 : 0.5, cdef.leaf, s[0], cropId === 'jagung' ? 0.5 : 0.27, s[1], g, 6);
        for (var l = 0; l < 6; l++) {
          var a = l * Math.PI / 3 + i * 0.45;
          var h = 0.38 + (l % 3) * 0.13;
          var leaf = ball(0.13, l % 2 ? cdef.leaf : cdef.fruit,
            s[0] + Math.cos(a) * 0.15, h, s[1] + Math.sin(a) * 0.15, g, 0.6);
          leaf.scale.set(1.9, 0.36, 0.9); leaf.rotation.y = -a; leaf.rotation.z = 0.5;
        }
        var tip = ball(0.07, cdef.fruit, s[0], 0.62, s[1], g, 0.55);
        tip.scale.y = 1.5;
        /* buah/umbi khas jenisnya */
        if (cropId === 'tomat' || cropId === 'cabai') {
          var fr = ball(cropId === 'tomat' ? 0.11 : 0.06, cdef.fruit, s[0] + 0.14, 0.42, s[1] + 0.1, g, 0.45);
          if (cropId === 'cabai') { fr.scale.set(0.6, 1.8, 0.6); fr.rotation.z = 0.5; }
        } else if (cropId === 'terong' || cropId === 'timun') {
          var fr2 = ball(0.1, cdef.fruit, s[0] + 0.15, 0.34, s[1], g, 0.45);
          fr2.scale.set(0.75, 1.9, 0.75); fr2.rotation.z = 0.35;
        } else if (cropId === 'wortel') {
          var fr3 = mesh(new THREE.ConeGeometry(0.09, 0.3, 8), mat(cdef.fruit, 0.6), s[0], 0.16, s[1], g);
          fr3.rotation.x = Math.PI;
        } else if (cropId === 'jagung') {
          var fr4 = ball(0.11, cdef.fruit, s[0] + 0.12, 0.78, s[1], g, 0.55);
          fr4.scale.set(0.8, 2.1, 0.8); fr4.rotation.z = -0.3;
        } else if (cropId === 'kacang-panjang') {
          var fr5 = cyl(0.025, 0.025, 0.55, cdef.fruit, s[0] + 0.16, 0.36, s[1], g, 6);
          fr5.rotation.z = 0.12;
        } else if (cropId === 'labu') {
          var fr6 = ball(0.24, cdef.fruit, s[0], 0.2, s[1], g, 0.6);
          fr6.scale.set(1.15, 0.8, 1.15);
        }
      });
    }
    g.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  (function buildPlots() {
    /* bingkai lahan */
    var bedW = GRID * TILE + 0.5, bedD = GRID * TILE + 0.5;
    var bedCx = 0, bedCz = GRID_Z0 + ((GRID - 1) * TILE) / 2;
    box(bedW, 0.09, bedD, 0x8a6844, bedCx, 0.045, bedCz, world, 0.95);
    for (var row = 0; row < GRID; row++) {
      for (var col = 0; col < GRID; col++) {
        var p = tilePos(col, row);
        var g = new THREE.Group(); g.position.set(p.x, 0, p.z); world.add(g);
        var soil = box(TILE - 0.09, 0.14, TILE - 0.09, PLOT_COLS.kosong, 0, 0.1, 0, g, 0.98);
        soil.castShadow = false;
        /* alur cangkulan */
        var furrows = new THREE.Group(); furrows.visible = false; g.add(furrows);
        [-0.28, 0, 0.28].forEach(function (fz) {
          var f = box(TILE - 0.2, 0.05, 0.13, 0x5c3a21, 0, 0.18, fz, furrows, 1);
          f.castShadow = false;
        });
        /* rumput liar di petak kosong */
        var weeds = new THREE.Group(); g.add(weeds);
        for (var w = 0; w < 4; w++) {
          var tuft = mesh(new THREE.ConeGeometry(0.07, 0.22, 6), mat(0x74b34e, 0.9),
            -0.32 + rnd() * 0.64, 0.24, -0.32 + rnd() * 0.64, weeds);
          tuft.castShadow = false;
        }
        plots.push({
          col: col, row: row, x: p.x, z: p.z, group: g, soil: soil,
          furrows: furrows, weeds: weeds, plantGroup: null,
          status: 'kosong', /* kosong | tercangkul | tertanam */
          stage: -1, watered: false, crop: 'kangkung', growth: 0, need: 2
        });
      }
    }
  })();

  function refreshPlot(plot) {
    if (plot.status === 'kosong') {
      plot.soil.material = mat(PLOT_COLS.kosong, 0.98);
      plot.furrows.visible = false; plot.weeds.visible = true;
    } else {
      plot.soil.material = mat(plot.watered ? PLOT_COLS.basah : PLOT_COLS.tercangkul, 0.98);
      plot.furrows.visible = true; plot.weeds.visible = false;
    }
    if (plot.plantGroup) { plot.group.remove(plot.plantGroup); plot.plantGroup = null; }
    if (plot.status === 'tertanam') {
      plot.plantGroup = buildPlant(plot.stage, plot.crop);
      plot.plantGroup.position.y = 0.14;
      plot.group.add(plot.plantGroup);
    }
  }

  /* penanda petak yang dihadapi */
  var highlight = new THREE.Group();
  (function buildHighlight() {
    var m = new THREE.MeshBasicMaterial({ color: 0xffd93b });
    var t = 0.055, s = TILE - 0.02;
    [[0, -s / 2, s, t], [0, s / 2, s, t], [-s / 2, 0, t, s], [s / 2, 0, t, s]].forEach(function (e) {
      var bar = new THREE.Mesh(new THREE.BoxGeometry(e[2], 0.045, e[3]), m);
      bar.position.set(e[0], 0, e[1]);
      highlight.add(bar);
    });
    highlight.position.y = 0.24;
    highlight.visible = false;
    world.add(highlight);
  })();

  /* ================= Karakter chibi (proporsi StylizedPerson) ================= */
  function buildPerson(spec) {
    var root = new THREE.Group();
    root.visible = false; /* visual: karakter asli user dari OriginalAssets */
    var body = new THREE.Group(); root.add(body);
    var skin = spec.skin, top = spec.top, bottom = spec.bottom, accent = spec.accent;

    /* kaki (poros di pinggul) */
    function leg(side) {
      var g = new THREE.Group(); g.position.set(side * 0.14, 0.46, 0); body.add(g);
      cyl(0.105, 0.11, 0.2, bottom, 0, -0.1, 0, g, 12);                    /* celana */
      cyl(0.066, 0.063, 0.14, skin, 0, -0.26, 0, g, 10);                   /* betis */
      cyl(0.072, 0.068, 0.06, 0xffffff, 0, -0.34, 0, g, 10);               /* kaus kaki */
      var shoe = ball(0.105, spec.shoe, 0, -0.4, 0.045, g, 0.55);
      shoe.scale.set(1, 0.7, 1.4);
      var toe = ball(0.085, 0xf5efe6, 0, -0.405, 0.16, g, 0.55);
      toe.scale.set(0.9, 0.52, 0.6);
      return g;
    }
    var legL = leg(-1), legR = leg(1);
    /* panggul & torso kapsul */
    var pelvis = ball(0.26, bottom, 0, 0.48, 0, body, 0.75);
    pelvis.scale.set(1.08, 0.66, 0.92);
    var torso = capsule(0.27, 0.24, top, 0, 0.72, 0, body);
    torso.scale.set(1.06, 1, 0.88);
    box(0.035, 0.4, 0.03, accent, 0, 0.71, 0.235, body, 0.5);              /* ritsleting / kancing */
    var hem = cyl(0.27, 0.28, 0.08, accent, 0, 0.51, 0, body, 18);
    hem.scale.set(1.08, 1, 0.9);

    /* lengan (poros di bahu) */
    function arm(side) {
      var g = new THREE.Group(); g.position.set(side * 0.32, 0.86, 0); body.add(g);
      ball(0.095, top, 0, 0, 0, g, 0.7);
      cyl(0.082, 0.076, 0.26, top, 0, -0.18, 0, g, 12);
      cyl(0.076, 0.072, 0.05, accent, 0, -0.32, 0, g, 12);
      var hand = ball(0.062, skin, 0, -0.4, 0, g, 0.55);
      hand.scale.set(1.05, 0.95, 0.8);
      g.rotation.z = side * 0.16;
      return g;
    }
    var armL = arm(-1), armR = arm(1);

    /* kepala besar chibi */
    var head = new THREE.Group(); head.position.set(0, 1.3, 0); body.add(head);
    var skull = ball(0.37, skin, 0, 0, 0, head, 0.52);
    skull.scale.set(1, 0.94, 0.94);
    [-1, 1].forEach(function (d) {
      var ear = ball(0.078, skin, d * 0.365, -0.04, 0.01, head, 0.55);
      ear.scale.set(0.55, 0.85, 0.65);
      var cheek = ball(0.045, 0xfda4af, d * 0.2, -0.1, 0.31, head, 0.75);
      cheek.scale.set(1.3, 0.7, 0.3); cheek.castShadow = false;
      /* mata */
      var eye = ball(0.052, 0x2b1a10, d * 0.13, -0.01, 0.335, head, 0.25);
      eye.scale.set(1, 1.25, 0.45); eye.castShadow = false;
      var glint = ball(0.016, 0xffffff, d * 0.115, 0.025, 0.365, head, 0.2);
      glint.castShadow = false;
      /* alis */
      var brow = capsule(0.011, 0.055, spec.hair, d * 0.13, 0.1, 0.345, head);
      brow.rotation.z = Math.PI / 2 + d * -0.1; brow.castShadow = false;
    });
    ball(0.02, 0xf2b89b, 0, -0.075, 0.365, head, 0.5).castShadow = false;  /* hidung */
    var mouth = ball(0.045, 0x7f1d1d, 0, -0.16, 0.33, head, 0.4);
    mouth.scale.set(1.25, 0.7, 0.35); mouth.castShadow = false;

    root.scale.setScalar(spec.scale || 1);
    return { root: root, body: body, head: head, armL: armL, armR: armR, legL: legL, legR: legR };
  }

  /* Raka: spec aset user */
  var raka = buildPerson({
    skin: 0xffe2c6, hair: 0x3b261d, top: 0xc8643c, bottom: 0x374151,
    shoe: 0xc8643c, accent: 0xf5efe6, scale: 1.02
  });
  var rakaHairMats = [];
  var RAKA_HAIR_COLORS = [0x3b261d, 0x1a1a22, 0x8a5a2b, 0x2e5a88, 0xc0392b];
  var RAKA_HAIR_NAMES = ['cokelat', 'hitam', 'cokelat muda', 'biru', 'merah'];
  function applyRakaHair() {
    var c = RAKA_HAIR_COLORS[state.hairColor % RAKA_HAIR_COLORS.length];
    rakaHairMats.forEach(function (m) { m.color.setHex(c); });
  }
  (function dressRaka() {
    var head = raka.head;
    /* rambut spiky cokelat */
    var cap = ball(0.385, 0x3b261d, 0, 0.09, -0.045, head, 0.65);
    rakaHairMats.push(cap.material);
    cap.scale.set(1.02, 0.82, 1.0);
    var spikes = [
      [0, 0.42, 0.05, 0.16, 0], [-0.2, 0.38, 0.12, 0.14, 0.5], [0.2, 0.38, 0.1, 0.14, -0.5],
      [-0.33, 0.28, -0.02, 0.12, 0.95], [0.33, 0.28, -0.02, 0.12, -0.95],
      [-0.12, 0.44, -0.16, 0.13, 0.3], [0.14, 0.43, -0.18, 0.13, -0.3], [0, 0.36, 0.26, 0.12, 0]
    ];
    spikes.forEach(function (s) {
      var spike = mesh(new THREE.ConeGeometry(s[3] * 0.62, s[3] * 2.1, 8), mat(0x3b261d, 0.65), s[0], s[1], s[2], head);
      rakaHairMats.push(spike.material);
      spike.rotation.z = s[4];
      spike.rotation.x = -s[2] * 0.7;
    });
    /* goggles teal di dahi */
    var strap = mesh(new THREE.TorusGeometry(0.365, 0.03, 8, 28), mat(0x0f766e, 0.6), 0, 0.27, -0.02, head);
    strap.rotation.x = Math.PI / 2 - 0.22;
    [-1, 1].forEach(function (d) {
      var rim = mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 20), mat(0x14b8a6, 0.45), d * 0.14, 0.31, 0.3, head);
      rim.rotation.x = -0.32;
      var lens = ball(0.09, 0x9adbe8, d * 0.14, 0.31, 0.295, head, 0.15);
      lens.scale.set(1, 1, 0.32);
      lens.material = new THREE.MeshStandardMaterial({
        color: 0x9adbe8, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.85
      });
    });
    box(0.09, 0.045, 0.04, 0x14b8a6, 0, 0.31, 0.32, head, 0.45);
    /* syal teal + tas selempang */
    var scarf = mesh(new THREE.TorusGeometry(0.2, 0.052, 10, 22), mat(0x14b8a6, 0.7), 0, 0.93, 0.01, raka.body);
    scarf.rotation.x = Math.PI / 2 - 0.12;
    var scarfTail = box(0.13, 0.34, 0.04, 0x0f766e, 0.17, 0.8, -0.24, raka.body, 0.7);
    scarfTail.rotation.x = 0.25;
    var strapBag = box(0.07, 0.72, 0.03, 0x92400e, 0, 0.72, 0.245, raka.body, 0.7);
    strapBag.rotation.z = 0.62;
    box(0.3, 0.26, 0.13, 0xb45309, -0.3, 0.55, 0.1, raka.body, 0.75);
    box(0.3, 0.1, 0.14, 0x92400e, -0.3, 0.66, 0.1, raka.body, 0.75);
    ball(0.045, 0xfacc15, -0.3, 0.62, 0.18, raka.body, 0.4);
  })();
  world.add(raka.root);

  /* Kakek Tono: peci putih, jenggot putih, tongkat */
  var kakek = buildPerson({
    skin: 0xeac0a2, hair: 0xe2e8f0, top: 0xf5efe6, bottom: 0x475569,
    shoe: 0x78350f, accent: 0x1e293b, scale: 1.06
  });
  (function dressKakek() {
    var head = kakek.head;
    cyl(0.3, 0.335, 0.24, 0xffffff, 0, 0.34, -0.02, head, 20);             /* peci putih */
    var peciTop = ball(0.3, 0xffffff, 0, 0.45, -0.02, head, 0.7);
    peciTop.scale.y = 0.35;
    var beard = ball(0.24, 0xe8edf2, 0, -0.3, 0.18, head, 0.85);           /* jenggot */
    beard.scale.set(0.95, 1.35, 0.75);
    var mustache = ball(0.11, 0xe8edf2, 0, -0.14, 0.34, head, 0.85);
    mustache.scale.set(1.5, 0.42, 0.5);
    [-1, 1].forEach(function (d) {                                          /* kacamata bulat */
      var rim = mesh(new THREE.TorusGeometry(0.085, 0.014, 6, 18), mat(0x1e293b, 0.4), d * 0.13, -0.01, 0.36, head);
      rim.castShadow = false;
    });
    box(0.08, 0.02, 0.02, 0x1e293b, 0, 0.0, 0.36, head, 0.4);
    /* tongkat di tangan kiri */
    var cane = new THREE.Group(); cane.position.set(-0.42, 0.52, 0.12); kakek.body.add(cane);
    cyl(0.024, 0.02, 1.0, 0x78350f, 0, -0.28, 0, cane, 8);
    var hook = mesh(new THREE.TorusGeometry(0.07, 0.022, 6, 14, Math.PI), mat(0x78350f, 0.7), 0, 0.24, 0.03, cane);
    hook.rotation.y = Math.PI / 2;
    kakek.armL.rotation.x = -0.35;
    kakek.armR.rotation.z = 0.28;
  })();
  var KAKEK_POS = { x: 2.75, z: 0.75 };
  kakek.root.position.set(KAKEK_POS.x, 0, KAKEK_POS.z);
  kakek.root.rotation.y = -0.7; /* menghadap ke arah petak / Raka datang */
  world.add(kakek.root);

  /* Nadia: hijab hijau mint, atasan krem, sahabat masa kecil */
  var nadia = buildPerson({
    skin: 0xf3cda8, hair: 0x2b1a10, top: 0xf7ead1, bottom: 0x2f7d6b,
    shoe: 0xffffff, accent: 0x7fd8be, scale: 1.0
  });
  (function dressNadia() {
    var head = nadia.head;
    var hijab = ball(0.405, 0x7fd8be, 0, 0.05, -0.075, head, 0.75);
    hijab.scale.set(1.02, 1.02, 1.0);
    var drape = cyl(0.3, 0.46, 0.62, 0x7fd8be, 0, -0.42, -0.05, head, 18);
    drape.scale.set(1.05, 1, 0.92);
    var band = mesh(new THREE.TorusGeometry(0.35, 0.028, 8, 24), mat(0x5cbfa4, 0.7), 0, 0.16, 0.06, head);
    band.rotation.x = Math.PI / 2 - 0.5;
    ball(0.05, 0xf43f5e, 0.3, 0.28, 0.24, head, 0.55); /* bros bunga */
  })();
  world.add(nadia.root);

  /* Nenek Aminah: sanggul abu, kacamata bulat, tongkat, di teras rumah */
  var nenek = buildPerson({
    skin: 0xeac0a2, hair: 0xb8c0cc, top: 0x8b7bb8, bottom: 0x4a3f63,
    shoe: 0x5c4630, accent: 0xd9c49a, scale: 0.97
  });
  (function dressNenek() {
    var head = nenek.head;
    var cap = ball(0.385, 0xb8c0cc, 0, 0.1, -0.05, head, 0.8);
    cap.scale.set(1.02, 0.8, 1.0);
    ball(0.17, 0xaab4c2, 0, 0.42, -0.24, head, 0.85); /* sanggul */
    [-1, 1].forEach(function (d) {
      var rim = mesh(new THREE.TorusGeometry(0.085, 0.014, 6, 18), mat(0x78350f, 0.4), d * 0.13, -0.01, 0.36, head);
      rim.castShadow = false;
    });
    box(0.08, 0.02, 0.02, 0x78350f, 0, 0.0, 0.36, head, 0.4);
    var shawl = mesh(new THREE.TorusGeometry(0.24, 0.07, 10, 22), mat(0xd9c49a, 0.85), 0, 0.92, 0.0, nenek.body);
    shawl.rotation.x = Math.PI / 2 - 0.15;
    var cane = new THREE.Group(); cane.position.set(0.42, 0.52, 0.12); nenek.body.add(cane);
    cyl(0.024, 0.02, 1.0, 0x78350f, 0, -0.28, 0, cane, 8);
    var hook = mesh(new THREE.TorusGeometry(0.07, 0.022, 6, 14, Math.PI), mat(0x78350f, 0.7), 0, 0.24, 0.03, cane);
    hook.rotation.y = Math.PI / 2;
    nenek.armR.rotation.x = -0.35;
  })();
  var NENEK_POS = { x: -8.75, z: -3.2 }; /* lantai teras terbuka: jauh dari tiang (-7.45,-3.4), pot (-6.7,-3.8), bangku, dan dinding */
  nenek.root.position.set(NENEK_POS.x, 0.35, NENEK_POS.z); /* di atas lantai teras */
  nenek.root.rotation.y = 0.35;
  world.add(nenek.root);

  /* Kevin: undercut, atasan hitam aksen emas, anak sultan */
  var kevin = buildPerson({
    skin: 0xffe2c6, hair: 0x1a1a22, top: 0x1f2430, bottom: 0x2e3a52,
    shoe: 0xf2b04a, accent: 0xf2b04a, scale: 1.03
  });
  (function dressKevin() {
    var head = kevin.head;
    var top = box(0.62, 0.24, 0.66, 0x1a1a22, 0, 0.34, -0.03, head, 0.6); /* undercut rata di atas */
    top.rotation.x = -0.06;
    var fringe = box(0.6, 0.14, 0.12, 0x1a1a22, 0, 0.26, 0.3, head, 0.6);
    fringe.rotation.x = 0.25;
    [-1, 1].forEach(function (d) {
      var side = ball(0.3, 0x2a2a35, d * 0.24, 0.12, -0.04, head, 0.7);
      side.scale.set(0.55, 0.75, 1.0);
    });
    var chain = mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 22), mat(0xf2b04a, 0.35), 0, 0.94, 0.05, kevin.body);
    chain.rotation.x = Math.PI / 2 - 0.35;
    ball(0.05, 0xf2b04a, 0, 0.8, 0.26, kevin.body, 0.35);
    kevin.armL.rotation.z = -0.5; /* tangan di pinggang, gaya sombong */
    kevin.armL.rotation.x = -0.25;
  })();
  var KEVIN_POS = { x: 3.6, z: -2.2 };
  kevin.root.position.set(KEVIN_POS.x, 0, KEVIN_POS.z);
  kevin.root.rotation.y = -0.9;
  world.add(kevin.root);

  var NPCS = [
    { id: 'kakek', name: 'Kakek Tono', person: kakek, pos: KAKEK_POS, gift: 'kangkung' },
    { id: 'nadia', name: 'Nadia', person: nadia, pos: { x: 8.2, z: 0.2 }, gift: 'bunga' },
    { id: 'nenek', name: 'Nenek Aminah', person: nenek, pos: NENEK_POS, gift: 'bunga', baseY: 0.35 },
    { id: 'kevin', name: 'Kevin', person: kevin, pos: KEVIN_POS, gift: 'kangkung' }
  ];
  nadia.root.position.set(NPCS[1].pos.x, 0, NPCS[1].pos.z);
  /* Jadwal harian Nadia. Ia benar-benar berjalan menyusuri jalan setapak,
     Taman Kampung, lalu Jalan Kampung; tidak teleport antar tempat.
     06.00-10.00 kebun dekat kolam, 10.00-14.00 taman, 14.00-18.00 dekat
     Toko Kelontong, 18.00-21.00 dekat rumahnya, malam kembali ke kebun. */
  /* Rute Nadia menyusuri sisi koridor, bukan badan jalan: offset
     minimal 1,35 unit dari garis tengah rute utama Raka. */
  var NADIA_NODES = {
    kebun: { x: 6.05, z: 1.2 },
    gerbangDalam: { x: 6.05, z: 8.6 },
    gerbangLuar: { x: 6.05, z: 11.2 },
    setapak: { x: 6.05, z: 16.8 },
    tamanMasuk: { x: 6.05, z: 21.0 },
    taman: { x: 6.4, z: 24.9 },
    tamanSelatan: { x: 6.05, z: 27.5 },
    belokRumah: { x: 6.05, z: 33.2 },
    rumah: { x: -12.3, z: 33.2 },
    celahToko: { x: 8.6, z: 33.2 },
    belokJalan: { x: 8.6, z: 44.0 },
    jalurKelontong: { x: -28.2, z: 44.0 },
    kelontong: { x: -27.9, z: 41.6 }
  };
  var NADIA_EDGES = {
    kebun: ['gerbangDalam'],
    gerbangDalam: ['kebun', 'gerbangLuar'],
    gerbangLuar: ['gerbangDalam', 'setapak'],
    setapak: ['gerbangLuar', 'tamanMasuk'],
    tamanMasuk: ['setapak', 'taman', 'tamanSelatan'],
    taman: ['tamanMasuk', 'tamanSelatan'],
    tamanSelatan: ['taman', 'tamanMasuk', 'belokRumah'],
    belokRumah: ['tamanSelatan', 'rumah', 'celahToko'],
    rumah: ['belokRumah'],
    celahToko: ['belokRumah', 'belokJalan'],
    belokJalan: ['celahToko', 'jalurKelontong'],
    jalurKelontong: ['belokJalan', 'kelontong'],
    kelontong: ['jalurKelontong']
  };
  var NADIA_STROLL = {
    kebun: [{ x: 8.2, z: 0.2 }, { x: 6.05, z: 1.2 }, { x: 4.8, z: 3.4 }, { x: 6.8, z: 5.2 }],
    taman: [
      { x: -0.35, z: 27.4 }, { x: -0.35, z: 20.85 }, { x: 2.9, z: 18.8 },
      { x: 3.7, z: 23 }, { x: 2.9, z: 27.4 }, { x: -3.4, z: 27.4 },
      { x: -3.9, z: 23 }
    ],
    kelontong: [{ x: -27.9, z: 41.6 }, { x: -27.9, z: 40.6 }],
    rumah: [{ x: -12.3, z: 33.2 }, { x: -12.3, z: 31.8 }]
  };
  var NADIA_LOOK = {
    kebun: { x: 0.6, z: -0.4 }, taman: { x: -0.35, z: 23 },
    kelontong: { x: -25.2, z: 39.2 }, rumah: { x: -14.4, z: 32.5 }
  };
  /* Bangku utara plaza: Nadia mendekat dari depan, duduk di kursinya,
     lalu berdiri lagi ke titik depan sebelum lanjut berjalan. */
  var NADIA_BENCH = {
    approach: { x: -0.35, z: 20.85 },
    seat: { x: -0.35, z: 19.98 },
    facing: 0
  };
  var nadiaWalk = {
    zone: null, route: [], nextNode: null, strollTarget: 1,
    pause: 0, phase: 0, moving: false,
    sitState: 'none', sitTimer: 0
  };
  function nadiaScheduleZone() {
    if (state.minutes < 10 * 60) return 'kebun';
    if (state.minutes < 14 * 60) return 'taman';
    if (state.minutes < 18 * 60) return 'kelontong';
    if (state.minutes < 21 * 60) return 'rumah';
    return 'kebun';
  }
  function nadiaWhereText() {
    var zone = nadiaScheduleZone();
    if (zone === 'taman') {
      return 'Tidak ada jawaban. Siang begini Nadia biasanya berada di jalan setapak atau Taman Kampung.';
    }
    if (zone === 'kelontong') {
      return 'Tidak ada jawaban. Sore begini Nadia biasanya berada di Jalan Kampung, dekat Toko Kelontong.';
    }
    if (zone === 'rumah') {
      return 'Tidak ada jawaban dari dalam. Petang begini Nadia biasanya berada di Taman Kampung atau di halaman rumahnya ini.';
    }
    return 'Tidak ada jawaban. Nadia sedang berada di Kebun Kakek Tono, di dekat kolam dan taman bunga.';
  }
  function nadiaNearestNode() {
    var pos = NPCS[1].pos, best = 'kebun', bestD = Infinity;
    Object.keys(NADIA_NODES).forEach(function (id) {
      var n = NADIA_NODES[id];
      var d = Math.hypot(pos.x - n.x, pos.z - n.z);
      if (d < bestD) { bestD = d; best = id; }
    });
    return best;
  }
  function planNadiaRoute(zone) {
    var pos = NPCS[1].pos;
    var targetNode = zone;
    var stroll = NADIA_STROLL[zone];
    var nearStroll = stroll.some(function (p) {
      return Math.hypot(pos.x - p.x, pos.z - p.z) < 0.35;
    });
    if (!nadiaWalk.nextNode && nearStroll) {
      nadiaWalk.route = [];
      nadiaWalk.strollTarget = 1;
      nadiaWalk.pause = 1.2;
      return;
    }
    var startNode = nadiaWalk.nextNode || nadiaNearestNode();
    var prev = {};
    var seen = {};
    var queue = [startNode];
    seen[startNode] = true;
    while (queue.length) {
      var cur = queue.shift();
      if (cur === targetNode) break;
      (NADIA_EDGES[cur] || []).forEach(function (next) {
        if (!seen[next]) {
          seen[next] = true;
          prev[next] = cur;
          queue.push(next);
        }
      });
    }
    var path = [];
    var node = targetNode;
    while (node) {
      path.unshift(node);
      if (node === startNode) break;
      node = prev[node];
    }
    nadiaWalk.route = path.map(function (id) {
      return { id: id, x: NADIA_NODES[id].x, z: NADIA_NODES[id].z };
    }).filter(function (wp, i) {
      return i > 0 || Math.hypot(pos.x - wp.x, pos.z - wp.z) > 0.18;
    });
    nadiaWalk.nextNode = nadiaWalk.route.length ? nadiaWalk.route[0].id : null;
    nadiaWalk.strollTarget = 1;
    nadiaWalk.pause = 0;
  }
  function resetNadiaToSchedule() {
    var zone = nadiaScheduleZone();
    var start = NADIA_STROLL[zone][0];
    NPCS[1].pos.x = start.x;
    NPCS[1].pos.z = start.z;
    nadia.root.position.set(start.x, 0, start.z);
    nadiaWalk.zone = zone;
    nadiaWalk.route = [];
    nadiaWalk.nextNode = null;
    nadiaWalk.strollTarget = 1;
    nadiaWalk.pause = 1.2;
    nadiaWalk.moving = false;
    nadiaWalk.sitState = 'none';
    nadiaWalk.sitTimer = 0;
  }
  function nearNpc() {
    var best = null, bestD = 1.95;
    NPCS.concat(typeof EXTRA_TALK !== 'undefined' ? EXTRA_TALK : []).forEach(function (npc) {
      var d = Math.hypot(player.x - npc.pos.x, player.z - npc.pos.z);
      if (d < bestD) { bestD = d; best = npc; }
    });
    return best;
  }
  /* ================= Dunia kampung: taman, rumah, jalan, toko ================= */
  var ALL_NPC_IDS = ['kakek', 'nadia', 'nenek', 'kevin', 'bima', 'sari',
    'rina', 'fajar', 'maya', 'ardi', 'dewi', 'herman', 'jaya', 'yuni',
    'slamet', 'riko', 'budi', 'ratna', 'dimas', 'putri', 'hendra', 'clara'];
  function npcDefaults(val) {
    var o = {};
    ALL_NPC_IDS.forEach(function (id) { o[id] = val; });
    return o;
  }
  var BUILDINGS = []; /* {x,z,w,d} penabrak bangunan */
  var CIRCLE_COLLIDERS = []; /* {x,z,r} pohon, lampu, pilar, dekor wilayah */
  CIRCLE_COLLIDERS.push(
    { x: -9.75, z: -3.4, r: 0.12 }, { x: -7.45, z: -3.4, r: 0.12 }, /* tiang teras Kakek */
    { x: -6.7, z: -3.8, r: 0.3 } /* pot tanaman teras */
  );
  BUILDINGS.push({ x: -10.35, z: -3.85, w: 1.3, d: 0.5 }); /* bangku teras */
  var EXTRA_TALK = []; /* papan pengumuman + pintu rumah yang bisa diketuk */
  var INTERIORS = [];


  function flatBox(w, d, color, x, z, y) {
    var m = box(w, 0.05, d, color, x, y || 0.025, z, world, 0.98);
    m.castShadow = false;
    return m;
  }
  /* Jalan setapak: badan jalan 1,7 unit, koridor bebas objek 2 unit. */
  flatBox(1.7, 3.5, 0xd9c49a, 4.65, 11.75);       /* gerbang kebun -> batas taman */
  flatBox(1.7, 20.5, 0xd9c49a, 4.65, 23.75);      /* taman -> belokan toko */
  flatBox(15, 1.7, 0xd9c49a, -2.5, 23);          /* plaza -> rumah warga */
  flatBox(5.5, 1.7, 0xd9c49a, 7.75, 23);         /* plaza -> batas Rumah Sultan */
  flatBox(3.7, 1.7, 0xd9c49a, 12.35, 23);        /* gerbang -> pintu Rumah Sultan */
  flatBox(1.7, 12, 0xd9c49a, 4.65, 28.8);        /* taman -> belokan toko */
  flatBox(4.2, 1.7, 0xd9c49a, 5.9, 34.6);
  flatBox(1.7, 11.5, 0xd9c49a, 7.2, 40.2);       /* celah renggang antar toko */
  flatBox(1.7, 18.4, 0xd9c49a, -10.9, 25.4);     /* gang depan rumah warga */
  [16.2, 20.8, 25.4, 30, 34.6].forEach(function (doorZ) {
    flatBox(1.9, 1.7, 0xd9c49a, -11.8, doorZ);   /* spur ke tiap pintu warga */
  });
  flatBox(46, 1.7, 0xd9c49a, 5.8, 12.5);      /* jalur selatan kebun ke wilayah barat/timur, sampai area timur Kebun */
  flatBox(1.7, 11, 0xd9c49a, -14.8, 7);          /* Gua Seribu Sayap */
  flatBox(1.7, 20.8, 0xd9c49a, 14.8, 2.1);       /* Gua Mata Satu + Tebing Batu Karang */

  /* ---------- Taman Kampung ---------- */
  var plaza = mesh(new THREE.CircleGeometry(5.2, 36), mat(0xcbb894, 0.95), 0, 0.03, 23, world);
  plaza.rotation.x = -Math.PI / 2;
  plaza.castShadow = false;
  var plazaRing = mesh(new THREE.RingGeometry(5.2, 5.65, 36), mat(0x8a6844, 0.95), 0, 0.035, 23, world);
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.castShadow = false;
  /* Kolam kecil, bangku, dan bed taman memakai FishPond, ParkBench,
     ParkTree, dan FlowerBed asli; collision lama dipertahankan. */
  BUILDINGS.push({ x: -5.5, z: 18.5, w: 3.4, d: 3.4 }); /* kolam taman, di luar koridor */
  TAMAN_BENCHES.forEach(function (b, i) {
    BUILDINGS.push(i < 2
      ? { x: b[0], z: b[1], w: 1.8, d: 0.7 }
      : { x: b[0], z: b[1], w: 1.5, d: 1.0 });
  });
  /* Petak bunga area timur Kebun (di kanan gerbang, dalam 60x50). */
  BUILDINGS.push({ x: 20.8, z: 6.2, w: 3.5, d: 1.4 });
  BUILDINGS.push({ x: 24, z: 9.6, w: 3.1, d: 1.3 });
  ASSET_FLOWER_BEDS.forEach(function (fb) {
    if (fb[1] < 13.5) return; /* bed kebun sudah di FLOWER_BEDS */
    BUILDINGS.push({ x: fb[0], z: fb[1], w: fb[2] + 0.1, d: fb[3] + 0.1 });
  });
  CIRCLE_COLLIDERS.push({ x: -1, z: 31.45, r: 0.55 }); /* air mancur CityPark */
  [[-3.6, 30.6], [1.6, 30.6]].forEach(function (pt) {
    CIRCLE_COLLIDERS.push({ x: pt[0], z: pt[1], r: 0.42 }); /* pohon CityPark */
  });
  BUILDINGS.push({ x: -2.5, z: 33.4, w: 1.5, d: 0.6 });
  BUILDINGS.push({ x: 0.5, z: 33.4, w: 1.5, d: 0.6 });
  BUILDINGS.push({ x: -3.2, z: 34.6, w: 1.7, d: 0.85 });
  BUILDINGS.push({ x: 1.2, z: 34.6, w: 1.7, d: 0.85 });
  CIRCLE_COLLIDERS.push({ x: -3.85, z: 33.25, r: 0.18 }); /* lampu CityPark */
  /* Batang ParkTree asli: semua di sisi koridor, bukan badan jalan. */
  BACKGROUND_TREES.forEach(function (pt) {
    CIRCLE_COLLIDERS.push({ x: pt[0], z: pt[1], r: 0.42 });
  });
  [-28.8, -21.6, -14.4, -7.2, 0, 14.4, 21.6, 28.8].forEach(function (tx) {
    CIRCLE_COLLIDERS.push({ x: tx, z: 40.7, r: 0.34 }); /* pohon celah toko */
  });
  [-28.8, -14.4, 0, 14.4, 28.8].forEach(function (lx) {
    CIRCLE_COLLIDERS.push({ x: lx, z: 48.35, r: 0.2 }); /* lampu jalan trotoar selatan */
  });
  /* papan pengumuman */
  (function buildNoticeBoard() {
    var g = new THREE.Group(); g.position.set(2.4, 0, 19.6); world.add(g);
    [-0.85, 0.85].forEach(function (dx) { box(0.1, 1.7, 0.1, 0x74552f, dx, 0.85, 0, g); });
    box(2.1, 1.15, 0.08, 0x8a6844, 0, 1.35, 0, g, 0.9);
    box(1.9, 0.95, 0.04, 0xfff7e8, 0, 1.35, 0.06, g, 0.9);
    var sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.34, 0.05),
      new THREE.MeshStandardMaterial({ map: signTexture('PENGUMUMAN'), roughness: 0.85 })
    );
    sign.position.set(0, 2.12, 0.03); sign.castShadow = true; g.add(sign);
    var roofB = box(2.3, 0.08, 0.55, 0xa44a2e, 0, 2.36, 0, g);
    roofB.rotation.x = 0.18;
    [[-0.55, 1.55, 0xf43f5e], [0.1, 1.5, 0x2e9fd8], [0.62, 1.58, 0xfacc15], [-0.3, 1.12, 0x63d06e], [0.45, 1.1, 0xec4899]].forEach(function (note) {
      box(0.42, 0.34, 0.02, note[2], note[0], note[1], 0.09, g, 0.9).castShadow = false;
    });
    BUILDINGS.push({ x: 2.4, z: 19.6, w: 2.2, d: 0.5 });
  })();
  EXTRA_TALK.push({
    id: 'papan', name: 'Papan Pengumuman', pos: { x: 2.4, z: 19.6 }, gift: null,
    lines: [
      'PENGUMUMAN KAMPUNG SUKAMAJU. Festival Panen akan diadakan di akhir musim hujan di bawah pohon rambutan Kebun Kakek Tono.',
      'Toko Kelontong Pak Jaya menjual bibit dan pupuk. Warung Madura Cak Herman buka 24 jam. Warteg Bu Yuni buka untuk makan siang dan malam.',
      'Jadwal Nadia: pagi di kebun Kakek Tono dekat kolam, siang di Taman Kampung, sore di Jalan Kampung dekat Toko Kelontong, petang dekat rumahnya di barat taman.',
      'Hadiah setiap misi tertulis di panel Misi (L) dan disebut pemberi misi. Misi wilayah monster memberi sumber daya khas, Rp5.000, dan kemajuan pohon rambutan.',
      'Warga yang menemukan kucing oranye Pak Budi harap melapor ke rumahnya di barat taman.'
    ]
  });

  /* ---------- Pembangun rumah & toko ---------- */
  function signBoard(text, w, x, y, z, parent) {
    var sign = new THREE.Mesh(
      new THREE.BoxGeometry(w, w * 0.25, 0.07),
      new THREE.MeshStandardMaterial({ map: signTexture(text), roughness: 0.85 })
    );
    sign.position.set(x, y, z);
    sign.castShadow = true;
    (parent || world).add(sign);
    return sign;
  }
  function houseFacade(x, z, w, d, color, roofColor, label) {
    var g = new THREE.Group(); g.position.set(x, 0, z); world.add(g);
    box(w, 2.3, d, color, 0, 1.15, 0, g, 0.92);
    var roofShape = new THREE.Shape();
    roofShape.moveTo(-w / 2 - 0.4, 0); roofShape.lineTo(w / 2 + 0.4, 0);
    roofShape.lineTo(0, 1.25); roofShape.closePath();
    var roof = mesh(new THREE.ExtrudeGeometry(roofShape, { depth: d + 0.6, bevelEnabled: false }),
      mat(roofColor, 0.88), 0, 2.3, -(d + 0.6) / 2, g);
    roof.castShadow = true;
    /* pintu menghadap timur (ke taman) */
    box(0.09, 1.7, 0.85, 0x6b4a2f, w / 2 + 0.03, 0.85, 0, g);
    ball(0.045, 0xf2b04a, w / 2 + 0.1, 0.85, 0.28, g, 0.4);
    [-1, 1].forEach(function (side) {
      var win = box(0.07, 0.75, 0.8, 0xffd98a, w / 2 + 0.03, 1.45, side * (d / 2 - 0.65), g, 0.35);
      win.material = new THREE.MeshStandardMaterial({
        color: 0xffd98a, emissive: 0xffb84d, emissiveIntensity: 0.4, roughness: 0.35
      });
    });
    if (label) {
      signBoard(label, 1.9, w / 2 + 0.12, 2.05, 0, g).rotation.y = Math.PI / 2;
      signBoard(label, 1.9, 1.2, 1.72, d / 2 + 0.09, g); /* terbaca dari kamera selatan */
    }
    BUILDINGS.push({ x: x, z: z, w: w, d: d });
    registerOccluder(g, x, z, w / 2 + 0.4, d / 2 + 0.4);
    return g;
  }

  /* rumah warga di barat taman */
  var RESIDENTS = [
    { id: 'budi', name: 'Pak Budi', label: 'RUMAH PAK BUDI', z: 16.2, color: 0xf3e5c8, roof: 0xa44a2e, gift: 'kangkung',
      lines: ['Oh, Raka. Kamu sudah besar. Kakekmu cerita kamu mau menghidupkan kebun lagi.',
        'Kalau lihat kucing oranye berkeliaran, itu kucingku. Dia suka tidur di taman.'] },
    { id: 'ratna', name: 'Bu Ratna', label: 'RUMAH BU RATNA', z: 20.8, color: 0xfde8e8, roof: 0x8b7bb8, gift: 'bunga',
      lines: ['Halo Raka, masuk... eh, Ibu sedang masak. Nanti main ke sini lagi ya.',
        'Taman kampung sekarang rapi. Bima dan Sari main di sana tiap sore.'] },
    { id: 'dimas', name: 'Dimas', label: 'RUMAH DIMAS', z: 25.4, color: 0xdbeafe, roof: 0x2e5a88, gift: 'kangkung',
      lines: ['Raka! Terakhir ketemu kamu masih kecil. Sekarang sudah jadi petani kebun Kakek ya.',
        'Kalau butuh bantuan angkat-angkat, panggil aku saja.'] },
    { id: 'putri', name: 'Putri', label: 'RUMAH PUTRI', z: 30.0, color: 0xe8f5e0, roof: 0x3c9142, gift: 'bunga',
      lines: ['Hai Raka. Nadia sering cerita soal kebun Kakek Tono dan pohon rambutannya.',
        'Semoga festival panen tahun ini jadi diadakan lagi.'] }
  ];
  RESIDENTS.forEach(function (r) {
    houseFacade(-14.8, r.z, 4.2, 2.8, r.color, r.roof, r.label);
    EXTRA_TALK.push({
      id: r.id, name: r.name, pos: { x: -12.15, z: r.z }, gift: r.gift, lines: r.lines, knock: true
    });
  });
  houseFacade(-14.8, 34.6, 4.2, 2.8, 0xe0f2ec, 0x2f7d6b, 'RUMAH NADIA');
  EXTRA_TALK.push({
    id: 'rumah-nadia', name: 'Rumah Nadia', pos: { x: -12.15, z: 34.6 }, gift: null, knock: true,
    lines: ['Tidak ada jawaban.']
  });

  /* Kawasan Sultan: rumah terbesar di game + taman pribadi besar
     berdekorasi permata. Koridor gerbang barat-timur z=23 selalu bersih. */
  (function buildSultanHouse() {
    var g = new THREE.Group(); g.position.set(20, 0, 23); world.add(g);
    /* rumah utama dua tingkat terasa: badan 9 x 6, tinggi 5,4 */
    box(9, 5.4, 6, 0xf7ead1, 0, 2.7, 0, g, 0.9);
    box(9.5, 0.35, 6.5, 0xd4af37, 0, 5.55, 0, g, 0.6);          /* lis emas */
    box(9.3, 0.22, 6.3, 0xd4af37, 0, 2.75, 0, g, 0.6);          /* pemisah lantai emas */
    var roofShape = new THREE.Shape();
    roofShape.moveTo(-5.1, 0); roofShape.lineTo(5.1, 0); roofShape.lineTo(0, 2.3); roofShape.closePath();
    var roof = mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 6.8, bevelEnabled: false }),
      mat(0x7c2d3e, 0.85), 0, 5.7, -3.4, g);
    roof.castShadow = true;
    ball(0.32, 0xd4af37, 0, 8.25, 0, g, 0.35);                  /* bola emas bubungan */
    /* teras berpilar menghadap barat */
    [-2.6, -1.3, 1.3, 2.6].forEach(function (dz) {
      cyl(0.18, 0.2, 3.6, 0xffffff, -5.1, 1.8, dz, g, 14);
      ball(0.16, 0xd4af37, -5.1, 3.72, dz, g, 0.35);
    });
    box(1.3, 0.24, 6.2, 0x8a6d3b, -5.1, 3.85, 0, g, 0.85);
    box(1.5, 0.18, 6.4, 0xe8dcc0, -5.1, 0.09, 0, g, 0.9);       /* lantai teras */
    box(0.12, 2.7, 1.5, 0x4a2f14, -4.53, 1.35, 0, g);           /* pintu utama */
    ball(0.07, 0xf2b04a, -4.62, 1.35, 0.5, g, 0.35);
    [-2.2, 2.2].forEach(function (dz) {
      [1.6, 4.1].forEach(function (wy) {
        var win = box(0.08, 1.15, 1.3, 0xffd98a, -4.53, wy, dz, g, 0.3);
        win.material = new THREE.MeshStandardMaterial({
          color: 0xffd98a, emissive: 0xffb84d, emissiveIntensity: 0.5, roughness: 0.3
        });
      });
    });
    signBoard('RUMAH SULTAN', 3.2, -4.7, 4.6, 0, g).rotation.y = -Math.PI / 2;
    BUILDINGS.push({ x: 20, z: 23, w: 9, d: 6 });
    registerOccluder(g, 20, 23, 4.9, 3.4);
    /* pagar halaman, celah gerbang lebar 3,2 di z=23 */
    for (var fz = 16.5; fz <= 29.5; fz += 0.9) {
      if (Math.abs(fz - 23) < 1.7) continue;
      box(0.09, 0.95, 0.09, 0xd4af37, 13.8, 0.47, fz, world, 0.6);
    }
    box(0.06, 0.09, 4.6, 0xa67c52, 13.8, 0.82, 18.9, world);
    box(0.06, 0.09, 4.6, 0xa67c52, 13.8, 0.82, 27.1, world);
    BUILDINGS.push({ x: 13.8, z: 18.9, w: 0.18, d: 4.6 });
    BUILDINGS.push({ x: 13.8, z: 27.1, w: 0.18, d: 4.6 });
    [-1.8, 1.8].forEach(function (dz) {                          /* tiang gerbang emas */
      cyl(0.16, 0.18, 2.6, 0xffffff, 13.8, 1.3, 23 + dz, world, 12);
      ball(0.24, 0xd4af37, 13.8, 2.8, 23 + dz, world, 0.35);
    });
    flatBox(16, 17, 0xe8dcc0, 21.5, 23, 0.03);                  /* halaman luas */
    flatBox(10, 2.2, 0xd9c49a, 18.5, 23, 0.045);                /* jalan gerbang ke teras */
    /* ===== Taman pribadi besar (utara): pola bunga, air mancur,
       gazebo, pagar tanaman bentuk, lentera, permata ===== */
    var gemCols = [0xe11d63, 0x2563eb, 0x10b981, 0xa855f7, 0xf59e0b, 0x06b6d4];
    function gem(x, z, scale, colIdx) {
      var crystal = mesh(new THREE.OctahedronGeometry(0.32 * scale),
        new THREE.MeshStandardMaterial({
          color: gemCols[colIdx % gemCols.length],
          emissive: gemCols[colIdx % gemCols.length], emissiveIntensity: 0.55,
          roughness: 0.15, metalness: 0.2
        }), x, 0.55 * scale, z, world);
      crystal.castShadow = true;
      cyl(0.2 * scale, 0.26 * scale, 0.22, 0xd4af37, x, 0.11, z, world, 10);
      CIRCLE_COLLIDERS.push({ x: x, z: z, r: 0.34 * scale });
    }
    function flowerBed(cx, cz, w, d, colA, colB) {
      var bed = box(w, 0.32, d, 0x5c4630, cx, 0.16, cz, world, 0.95);
      bed.castShadow = false;
      var nx = Math.max(2, Math.round(w / 0.55)), nz = Math.max(1, Math.round(d / 0.55));
      for (var ix = 0; ix < nx; ix++) for (var iz = 0; iz < nz; iz++) {
        ball(0.17, (ix + iz) % 2 ? colA : colB,
          cx - w / 2 + (ix + 0.5) * (w / nx), 0.45,
          cz - d / 2 + (iz + 0.5) * (d / nz), world, 0.8);
      }
      BUILDINGS.push({ x: cx, z: cz, w: w + 0.1, d: d + 0.1 });
    }
    flowerBed(17.5, 16.5, 4.4, 1.5, 0xf43f5e, 0xffffff);
    flowerBed(17.5, 18.8, 4.4, 1.3, 0xa855f7, 0xfacc15);
    flowerBed(24.5, 19.4, 3.6, 1.5, 0xec4899, 0x06b6d4);
    signBoard('TAMAN PRIBADI', 2.4, 17.5, 1.15, 15.6, world);
    /* air mancur hias */
    cyl(1.15, 1.3, 0.5, 0xe8dcc0, 23.5, 0.25, 16.6, world, 20);
    var fountainWater = cyl(1.0, 1.0, 0.12, 0x38bdf8, 23.5, 0.52, 16.6, world, 20);
    fountainWater.material = new THREE.MeshStandardMaterial({
      color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.2
    });
    cyl(0.14, 0.2, 1.1, 0xd4af37, 23.5, 0.95, 16.6, world, 12);
    ball(0.3, 0x38bdf8, 23.5, 1.7, 16.6, world, 0.3);
    CIRCLE_COLLIDERS.push({ x: 23.5, z: 16.6, r: 1.35 });
    /* gazebo */
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (o) {
      cyl(0.09, 0.09, 2.2, 0xffffff, 27.5 + o[0], 1.1, 17.5 + o[1], world, 10);
    });
    var gazeboRoof = mesh(new THREE.ConeGeometry(1.9, 1.1, 8), mat(0x7c2d3e, 0.85), 27.5, 2.75, 17.5, world);
    gazeboRoof.castShadow = true;
    ball(0.18, 0xd4af37, 27.5, 3.45, 17.5, world, 0.35);
    box(1.6, 0.45, 0.6, 0x8a6844, 27.5, 0.45, 17.5, world, 0.9);
    BUILDINGS.push({ x: 27.5, z: 17.5, w: 2.3, d: 2.3 });
    /* pagar tanaman bentuk + lentera + permata taman */
    [[15.2, 15.2], [20.5, 15.2], [26, 20.6], [15.2, 30.6]].forEach(function (pt) {
      var hedge = ball(0.62, 0x2f7d3a, pt[0], 0.62, pt[1], world, 0.9);
      hedge.scale.y = 1.15;
      CIRCLE_COLLIDERS.push({ x: pt[0], z: pt[1], r: 0.62 });
    });
    [[14.6, 21.2], [14.6, 24.8], [22.5, 21.2], [22.5, 24.8]].forEach(function (pt) {
      cyl(0.05, 0.05, 1.5, 0x374151, pt[0], 0.75, pt[1], world, 8);
      var lamp = ball(0.17, 0xffd98a, pt[0], 1.62, pt[1], world, 0.3);
      lamp.material = new THREE.MeshStandardMaterial({
        color: 0xffd98a, emissive: 0xffb84d, emissiveIntensity: 0.8, roughness: 0.3
      });
      CIRCLE_COLLIDERS.push({ x: pt[0], z: pt[1], r: 0.16 });
    });
    gem(15.6, 17.8, 1.3, 0); gem(20.2, 17.8, 1.1, 1); gem(26.2, 15.4, 1.4, 3);
    gem(21.8, 20.9, 0.9, 2); gem(29.2, 25.6, 1.5, 5);
    /* patung emas */
    box(0.7, 0.9, 0.7, 0xe8dcc0, 28.6, 0.45, 20.2, world, 0.9);
    ball(0.42, 0xd4af37, 28.6, 1.55, 20.2, world, 0.3);
    cyl(0.16, 0.3, 0.7, 0xd4af37, 28.6, 1.05, 20.2, world, 12);
    BUILDINGS.push({ x: 28.6, z: 20.2, w: 0.8, d: 0.8 });
    /* gudang nyata */
    box(2.6, 2.2, 2.2, 0x9c7a52, 26.5, 1.1, 26.8, world, 0.9);
    var gudangRoof = box(3.0, 0.18, 2.6, 0x5d7a52, 26.5, 2.32, 26.8, world, 0.9);
    gudangRoof.rotation.z = 0.06;
    box(0.9, 1.6, 0.1, 0x4a2f14, 26.5, 0.8, 25.65, world);
    signBoard('GUDANG SULTAN', 2.2, 26.5, 1.95, 25.6, world);
    BUILDINGS.push({ x: 26.5, z: 26.8, w: 2.7, d: 2.3 });
    /* kolam hias selatan */
    var pond = cyl(1.5, 1.5, 0.16, 0x38bdf8, 22.5, 0.1, 29.5, world, 24);
    pond.material = new THREE.MeshStandardMaterial({
      color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.3, roughness: 0.2
    });
    CIRCLE_COLLIDERS.push({ x: 22.5, z: 29.5, r: 1.55 });
    gem(20.4, 29.5, 1.0, 1); gem(24.6, 29.5, 1.0, 0);
    /* kebun Kevin: petak tanam sungguhan berbaris */
    [27.4, 29.1].forEach(function (rz) {
      var bed = box(4.2, 0.3, 1.1, 0x6b4a2f, 17.2, 0.15, rz, world, 0.95);
      bed.castShadow = false;
      for (var kx = 0; kx < 6; kx++) {
        ball(0.24, kx % 2 ? 0x3fae52 : 0x63d06e, 15.5 + kx * 0.68, 0.45, rz, world, 0.85);
      }
      BUILDINGS.push({ x: 17.2, z: rz, w: 4.3, d: 1.2 });
    });
    signBoard('KEBUN KEVIN', 2.2, 17.2, 1.05, 30.1, world);
    /* gerbang timur ke Gua Mata Satu */
    [-1.2, 1.2].forEach(function (dz) {
      box(0.4, 3.0, 0.4, 0x8a6d3b, 26.5, 1.5, 23 + dz, world, 0.9);
      ball(0.28, 0xc8643c, 26.5, 3.2, 23 + dz, world, 0.8);
    });
    box(0.35, 0.3, 2.9, 0xa44a2e, 26.5, 2.95, 23, world, 0.88);
    signBoard('GUA MATA SATU', 2.4, 26.5, 2.45, 23, world).rotation.y = -Math.PI / 2;
    CIRCLE_COLLIDERS.push({ x: 26.5, z: 21.8, r: 0.3 }, { x: 26.5, z: 24.2, r: 0.3 });
  })();
  EXTRA_TALK.push({
    id: 'hendra', name: 'Pak Hendra', pos: { x: 14.9, z: 25.4 }, gift: 'kangkung', knock: true,
    lines: ['Oh, cucu Pak Tono. Kevin cerita kamu serius mengurus kebun itu.',
      'Tanah di bukit itu nilainya tinggi, Nak. Tapi saya hormati keputusan kakekmu... untuk sekarang.']
  });
  EXTRA_TALK.push({
    id: 'clara', name: 'Bu Clara', pos: { x: 15.1, z: 19.9 }, gift: 'bunga', knock: true,
    lines: ['Halo Raka. Kevin itu sebenarnya senang kamu kembali, cuma gengsinya besar.',
      'Dulu kalian bertiga tidak terpisahkan di pohon rambutan itu.']
  });

  /* ---------- Jalan Kampung & 10 toko ---------- */
  /* Aspal memakai AsphaltRoad + KanstinCurb + StreetLamp asli. */
  flatBox(40, 1.15, 0xb8b0a0, -20, 42.55, 0.04);       /* trotoar depan toko barat */
  flatBox(40, 1.15, 0xb8b0a0, 20, 42.55, 0.04);        /* trotoar depan toko timur */
  flatBox(40, 1.15, 0xb8b0a0, -20, 48.35, 0.04);       /* trotoar selatan barat */
  flatBox(40, 1.15, 0xb8b0a0, 20, 48.35, 0.04);        /* trotoar selatan timur */
  [43.7, 44.7, 45.7, 46.7].forEach(function (cz) {
    flatBox(1.7, 0.42, 0xf8fafc, 7.2, cz, 0.065);      /* zebra cross celah toko */
  });
  flatBox(3.6, 10.5, 0x3a3f47, 36.8, 50.4, 0.035);     /* jalan ke gerbang */

  var SHOPS = [
    { id: 'madura', name: 'WARUNG MADURA', worker: 'herman', workerName: 'Cak Herman',
      color: 0xf7ead1, accent: 0x2f9e4f, roof: 0x2f9e4f, gift: 'kangkung',
      uniform: 0x2f9e4f, skin: 0xe8b48c,
      lines: ['Warung Madura buka 24 jam, Raka. Butuh apa tengah malam, Cak Herman ada.',
        'Bibit dan pupuk ada, harganya memang sedikit di atas Kelontong. Namanya juga darurat.'] },
    { id: 'kelontong', name: 'TOKO KELONTONG', worker: 'jaya', workerName: 'Pak Jaya',
      color: 0xf3e5c8, accent: 0x8a5f3a, roof: 0xa44a2e, gift: 'kangkung',
      uniform: 0x8a5f3a, skin: 0xeac0a2,
      lines: ['Raka! Kakekmu langganan tetap di sini. Bibit kangkung dan pupuk selalu ready.',
        'Harga untuk cucu Pak Tono harga sahabat.'] },
    { id: 'warteg', name: 'WARTEG BAHARI', worker: 'yuni', workerName: 'Bu Yuni',
      color: 0xfff1d6, accent: 0xe07b39, roof: 0xc8643c, gift: 'kangkung',
      uniform: 0xe07b39, skin: 0xf3cda8, interior: true,
      lines: ['Masuk, Raka. Nasi campur hari ini lauknya ayam goreng dan tumis kangkung.',
        'Makan yang cukup, berkebun itu butuh tenaga.'] },
    { id: 'bakso', name: 'WARUNG BAKSO', worker: 'slamet', workerName: 'Mas Slamet',
      color: 0xfde8e8, accent: 0xc0392b, roof: 0x922b21, gift: 'kangkung',
      uniform: 0xc0392b, skin: 0xe8b48c,
      lines: ['Bakso sapi asli, Raka. Kuahnya baru mendidih.',
        'Nanti kalau kolam Kakek panen ikan, Mas Slamet mau beli untuk bakso ikan.'] },
    { id: 'barbershop', name: 'BARBERSHOP', worker: 'ardi', workerName: 'Ardi',
      color: 0xe8edf2, accent: 0x1f2430, roof: 0x1f2430, gift: 'bunga',
      uniform: 0x1f2430, skin: 0xffe2c6, interior: true,
      lines: ['Potong rambut, Raka? Gaya undercut seperti Kevin lagi tren di kampung.',
        'Duduk dulu, antreannya kosong.'] },
    { id: 'laundry', name: 'LAUNDRY EXPRESS', worker: 'dewi', workerName: 'Dewi',
      color: 0xdbeafe, accent: 0x2e9fd8, roof: 0x2e5a88, gift: 'bunga',
      uniform: 0x2e9fd8, skin: 0xf3cda8,
      lines: ['Laundry Express, cuci kering lipat sehari jadi.',
        'Baju berkebunmu pasti cepat kotor ya, Raka. Bawa saja ke sini.'] },
    { id: 'konter', name: 'KONTER PULSA', worker: 'riko', workerName: 'Mas Riko',
      color: 0xede9fe, accent: 0x7c5cbf, roof: 0x5b4396, gift: 'kangkung',
      uniform: 0x7c5cbf, skin: 0xe8b48c,
      lines: ['Pulsa, paket data, token listrik, semua ada.',
        'Sinyal di kebun Kakek memang susah. Di taman kampung lebih kencang.'] },
    { id: 'apotek', name: 'APOTEK KITA', worker: 'maya', workerName: 'Maya',
      color: 0xe8f5e0, accent: 0x2f9e4f, roof: 0x247a3d, gift: 'bunga',
      uniform: 0xffffff, skin: 0xf3cda8,
      lines: ['Selamat datang di Apotek Kita. Badan pegal habis berkebun, Raka?',
        'Obat dan vitamin ada. Tapi istirahat tetap yang utama.'] },
    { id: 'indomaret', name: 'INDOMARET', worker: 'rina', workerName: 'Rina',
      color: 0xffffff, accent: 0x2e5a88, roof: 0xc0392b, gift: 'bunga',
      uniform: 0x2e5a88, skin: 0xf3cda8, interior: true,
      lines: ['Selamat datang di Indomaret. Silakan, Kak Raka.',
        'Promo minggu ini: beli dua gratis satu untuk camilan.'] },
    { id: 'alfamart', name: 'ALFAMART', worker: 'fajar', workerName: 'Fajar',
      color: 0xfff7e8, accent: 0xc0392b, roof: 0xf2b04a, gift: 'kangkung',
      uniform: 0xc0392b, skin: 0xe8b48c,
      lines: ['Halo, selamat datang di Alfamart.',
        'Rina di sebelah selalu bilang promonya lebih bagus. Padahal kami juga ada.'] }
  ];

  function makeWorker(shop, x, z, faceAngle) {
    var person = buildPerson({
      skin: shop.skin, hair: 0x2b1a10, top: shop.uniform, bottom: 0x374151,
      shoe: 0xffffff, accent: shop.accent, scale: 1.0
    });
    var cap = ball(0.385, 0x2b1a10, 0, 0.09, -0.045, person.head, 0.65);
    cap.scale.set(1.02, 0.8, 1.0);
    cyl(0.3, 0.32, 0.14, shop.accent, 0, 0.36, -0.02, person.head, 16); /* topi kerja */
    box(0.34, 0.05, 0.22, shop.accent, 0, 0.31, 0.34, person.head, 0.6);
    box(0.44, 0.5, 0.04, 0xffffff, 0, 0.68, 0.24, person.body, 0.8);   /* celemek */
    person.root.position.set(x, 0, z);
    person.root.rotation.y = faceAngle;
    world.add(person.root);
    NPCS.push({
      id: shop.worker, name: shop.workerName, person: person,
      pos: { x: x, z: z }, gift: shop.gift, lines: shop.lines
    });
    return person;
  }

  SHOPS.forEach(function (shop, i) {
    var cx = -32.4 + i * 7.2; /* lebar 4,6 + celah tanah 2,6 antar toko */
    shop.cx = cx;
    /* halaman depan dan jalan setapak ke trotoar */
    flatBox(6.3, 2.0, 0xd9c49a, cx, 42.0, 0.045);
    flatBox(1.45, 2.5, 0xe8dcc0, cx, 42.35, 0.055);
    var g = new THREE.Group(); g.position.set(cx, 0, 39.2); g.visible = false; world.add(g); /* visual: bangunan toko asli */
    /* dinding utuh: lebar 4,6, tinggi 2,7, kedalaman 3,6 */
    box(4.6, 2.7, 3.6, shop.color, 0, 1.35, 0, g, 0.92);
    box(4.75, 0.18, 3.75, 0xffffff, 0, 0.09, 0, g, 0.9); /* fondasi */
    /* atap miring dua sisi, tidak menutupi dinding depan */
    var roofFront = box(5.05, 0.16, 2.25, shop.roof, 0, 3.12, 0.92, g, 0.88);
    roofFront.rotation.x = 0.46;
    var roofBack = box(5.05, 0.16, 2.25, shop.roof, 0, 3.12, -0.92, g, 0.88);
    roofBack.rotation.x = -0.46;
    box(5.1, 0.18, 0.28, shop.roof, 0, 3.62, 0, g, 0.88); /* bubungan */
    /* lis dan papan nama terbaca di dinding depan selatan */
    box(4.6, 0.5, 0.12, shop.accent, 0, 2.38, 1.83, g, 0.8);
    signBoard(shop.name, 3.7, 0, 2.38, 1.93, g);
    var awning = box(4.15, 0.09, 0.95, shop.accent, 0, 2.02, 2.18, g, 0.85);
    awning.rotation.x = -0.28;
    /* pintu + jendela etalase menghadap jalan di selatan */
    box(0.95, 1.9, 0.1, 0x4a3f35, 0, 0.95, 1.83, g, 0.7);
    box(0.72, 1.05, 0.06, 0x9adbe8, 0, 1.25, 1.9, g, 0.25);
    ball(0.045, 0xf2b04a, 0.34, 0.95, 1.94, g, 0.35);
    [-1.45, 1.45].forEach(function (dx) {
      box(1.42, 1.32, 0.07, 0xffffff, dx, 1.28, 1.82, g, 0.8);
      var win = box(1.28, 1.16, 0.08, 0xbfe6f5, dx, 1.28, 1.87, g, 0.25);
      win.material = new THREE.MeshStandardMaterial({
        color: 0xbfe6f5, emissive: 0x8fc8e8, emissiveIntensity: 0.35, roughness: 0.25
      });
      box(1.42, 0.09, 0.1, shop.accent, dx, 0.58, 1.88, g, 0.8);
    });
    /* dekor khas tiap toko */
    if (shop.id === 'apotek') {
      box(0.2, 0.66, 0.08, 0x2f9e4f, -1.92, 2.02, 1.92, g, 0.6);
      box(0.66, 0.2, 0.08, 0x2f9e4f, -1.92, 2.02, 1.92, g, 0.6);
    } else if (shop.id === 'barbershop') {
      [0xc0392b, 0xffffff, 0x2e5a88, 0xffffff, 0xc0392b].forEach(function (c, ci) {
        cyl(0.11, 0.11, 0.22, c, 2.02, 0.95 + ci * 0.22, 2.02, g, 12);
      });
    } else if (shop.id === 'laundry') {
      [[-1.85, 1.95], [-1.52, 2.16], [-1.7, 1.68]].forEach(function (b) {
        var bubble = ball(0.16, 0xd6f0ff, b[0], b[1], 1.98, g, 0.2);
        bubble.material = new THREE.MeshStandardMaterial({
          color: 0xd6f0ff, transparent: true, opacity: 0.75, roughness: 0.15
        });
      });
    } else if (shop.id === 'indomaret') {
      box(4.6, 0.16, 0.13, 0xc0392b, 0, 2.68, 1.84, g, 0.8);
      box(4.6, 0.16, 0.13, 0xf2b04a, 0, 2.1, 1.84, g, 0.8);
    } else if (shop.id === 'alfamart') {
      box(4.6, 0.16, 0.13, 0xf2b04a, 0, 2.68, 1.84, g, 0.8);
    } else if (shop.id === 'warteg' || shop.id === 'bakso') {
      box(2.45, 0.68, 0.62, 0xd9c49a, 0, 0.34, 2.32, g, 0.9); /* etalase makanan */
      [-0.78, -0.25, 0.3, 0.82].forEach(function (dx, di) {
        var tray = ball(0.19, [0xe07b39, 0x63d06e, 0xc0392b, 0xf2b04a][di], dx, 0.74, 2.32, g, 0.7);
        tray.scale.y = 0.45;
      });
    }
    BUILDINGS.push({ x: cx, z: 39.2, w: 4.7, d: 3.9 });
    if (!shop.interior) {
      makeWorker(shop, cx - 1.55, 41.5, 0); /* di depan etalase, utuh terlihat kamera */
    }
    /* Celah antar toko diisi ParkTree asli kecil dari OriginalAssets. */
  });

  /* ---------- Interior Indomaret, Warteg, Barbershop ---------- */
  function buildInterior(shop, cx) {
    /* Visual memakai interior asli user; di sini hanya apron lantai,
       batas selatan, dan collision yang diselaraskan dengan aset itu. */
    var room = shop.id === 'warteg'
      ? { w: 9.41, d: 7.17, backZ: -3.53, sideX: 4.65, southZ: 3.58 }
      : shop.id === 'barbershop'
        ? { w: 7.25, d: 5.5, backZ: -2.69, sideX: 3.56, southZ: 2.75 }
        : { w: 9.86, d: 6.69, backZ: -3.3, sideX: 4.88, southZ: 3.34 };
    var apron = box(18, 0.06, 14, shop.id === 'warteg' ? 0xb99a68 : 0x9db3a8,
      cx, -0.04, 0, world, 0.98);
    apron.castShadow = false;
    var threshold = box(2.2, 0.07, 0.8, 0x8a6844, cx, 0.035, room.southZ - 0.35, world, 0.95);
    threshold.castShadow = false;
    signBoard('KELUAR', 1.35, cx + 2.15, 1.15, room.southZ - 0.12, world);
    CIRCLE_COLLIDERS.push({ x: cx + 2.15, z: room.southZ - 0.12, r: 0.14 });
    BUILDINGS.push({ x: cx, z: room.backZ, w: room.w + 0.3, d: 0.35 });
    BUILDINGS.push({ x: cx - room.sideX, z: 0, w: 0.35, d: room.d });
    BUILDINGS.push({ x: cx + room.sideX, z: 0, w: 0.35, d: room.d });
    BUILDINGS.push({ x: cx, z: room.southZ + 0.18, w: room.w + 0.3, d: 0.36 });

    if (shop.id === 'indomaret') {
      BUILDINGS.push({ x: cx - 2.73, z: -1.85, w: 3.0, d: 0.75 });  /* meja kasir */
      BUILDINGS.push({ x: cx - 2.73, z: -3.19, w: 2.73, d: 0.3 });  /* rak belakang kasir */
      BUILDINGS.push({ x: cx + 2.29, z: -2.92, w: 3.17, d: 0.72 }); /* chiller */
      BUILDINGS.push({ x: cx + 0.79, z: -0.4, w: 2.73, d: 0.82 });  /* gondola utara */
      BUILDINGS.push({ x: cx + 0.79, z: 1.45, w: 2.73, d: 0.82 });  /* gondola selatan */
      BUILDINGS.push({ x: cx + 4.58, z: -0.53, w: 0.55, d: 2.4 });  /* rak dinding timur */
      BUILDINGS.push({ x: cx - 4.44, z: 1.14, w: 0.75, d: 0.75 });  /* ATM */
      BUILDINGS.push({ x: cx - 2.82, z: 2.33, w: 1.5, d: 0.8 });    /* freezer */
      BUILDINGS.push({ x: cx + 4.53, z: 1.98, w: 0.65, d: 1.35 });  /* rak galon */
      makeWorker(shop, cx - 2.73, -2.65, 0);
    } else if (shop.id === 'warteg') {
      BUILDINGS.push({ x: cx - 1.51, z: -2.24, w: 4.36, d: 0.9 });  /* etalase lauk */
      BUILDINGS.push({ x: cx + 2.74, z: -1.29, w: 2.24, d: 2.3 });  /* meja makan utara */
      BUILDINGS.push({ x: cx + 2.74, z: 1.74, w: 2.24, d: 2.3 });   /* meja makan selatan */
      BUILDINGS.push({ x: cx - 4.14, z: 1.79, w: 0.75, d: 0.9 });   /* wastafel */
      makeWorker(shop, cx + 1.15, -2.95, 0); /* samping etalase lauk, tidak terjepit dinding */
    } else if (shop.id === 'barbershop') {
      BUILDINGS.push({ x: cx - 1.31, z: -1.65, w: 1.7, d: 2.0 });   /* stasiun potong barat */
      BUILDINGS.push({ x: cx + 1.44, z: -1.65, w: 1.7, d: 2.0 });   /* stasiun potong timur */
      BUILDINGS.push({ x: cx - 2.81, z: 1.06, w: 1.85, d: 0.85 });  /* sofa tunggu */
      CIRCLE_COLLIDERS.push({ x: cx - 3.13, z: -2.19, r: 0.24 });   /* barber pole */
      makeWorker(shop, cx + 2.85, -1.15, -0.5); /* bebas dari stasiun potong */
    }
    INTERIORS.push({
      shopId: shop.id, name: shop.name, cx: cx,
      door: { x: shop.cx, z: 41.55 },
      exitTo: { x: shop.cx, z: 42.15 },
      spawnZ: room.southZ - 0.75,
      exitPromptZ: room.southZ - 1.25
    });
  }
  buildInterior(SHOPS[2], 80);   /* Warteg Bahari */
  buildInterior(SHOPS[4], 96);   /* Barbershop */
  buildInterior(SHOPS[8], 112);  /* Indomaret */

  /* Interior Rumah Kakek: map terpisah, tempat tidur untuk tidur. */
  (function buildInteriorRumahKakek() {
    var cx = 128;
    var apron = box(16, 0.06, 12, 0x8a6844, cx, -0.04, 0, world, 0.98);
    apron.castShadow = false;
    var floor = box(8.4, 0.08, 6.4, 0xd9b98a, cx, 0.0, 0, world, 0.95);
    floor.castShadow = false;
    box(8.4, 2.6, 0.3, 0xf3e5c8, cx, 1.3, -3.2, world, 0.92);      /* dinding utara */
    box(0.3, 2.6, 6.4, 0xf3e5c8, cx - 4.2, 1.3, 0, world, 0.92);
    box(0.3, 2.6, 6.4, 0xf3e5c8, cx + 4.2, 1.3, 0, world, 0.92);
    box(8.4, 0.5, 0.3, 0xf3e5c8, cx, 0.25, 3.2, world, 0.92);      /* dinding selatan rendah */
    signBoard('RUMAH KAKEK', 2.2, cx, 2.0, -3.0, world);
    signBoard('KELUAR', 1.35, cx + 2.4, 1.0, 3.0, world);
    /* tempat tidur barat, meja makan timur, karpet tengah: berjarak */
    box(1.6, 0.45, 2.6, 0x8a5f3a, cx - 2.9, 0.25, -1.2, world, 0.9);
    box(1.45, 0.22, 2.4, 0x7c9a5c, cx - 2.9, 0.55, -1.2, world, 0.95);
    box(1.1, 0.18, 0.6, 0xfff7e8, cx - 2.9, 0.68, -2.15, world, 0.95);
    box(2.0, 0.12, 1.2, 0xa67c52, cx + 2.6, 0.72, -1.6, world, 0.9);
    [[-0.85, -0.45], [0.85, -0.45], [-0.85, 0.45], [0.85, 0.45]].forEach(function (pt) {
      box(0.1, 0.72, 0.1, 0x74552f, cx + 2.6 + pt[0], 0.36, -1.6 + pt[1], world, 0.9);
    });
    var rug = box(2.6, 0.04, 1.8, 0xc8643c, cx, 0.06, 0.6, world, 0.98);
    rug.castShadow = false;
    box(1.4, 1.8, 0.45, 0x6b4a2f, cx + 3.55, 0.9, 1.4, world, 0.9); /* lemari */
    BUILDINGS.push({ x: cx, z: -3.2, w: 8.7, d: 0.35 });
    BUILDINGS.push({ x: cx - 4.2, z: 0, w: 0.35, d: 6.4 });
    BUILDINGS.push({ x: cx + 4.2, z: 0, w: 0.35, d: 6.4 });
    BUILDINGS.push({ x: cx, z: 3.35, w: 8.7, d: 0.35 });
    BUILDINGS.push({ x: cx - 2.9, z: -1.2, w: 1.7, d: 2.7 });  /* tempat tidur */
    BUILDINGS.push({ x: cx + 2.6, z: -1.6, w: 2.1, d: 1.3 });  /* meja */
    BUILDINGS.push({ x: cx + 3.55, z: 1.4, w: 1.5, d: 0.55 }); /* lemari */
  })();

  /* ---------- Gerbang kampung & halte ---------- */
  (function buildGateHalte() {
    [-1.9, 1.9].forEach(function (dx) {
      box(0.45, 3.6, 0.45, 0x8a6844, 36.8 + dx, 1.8, 54.2, world, 0.9);
      ball(0.32, 0xc8643c, 36.8 + dx, 3.8, 54.2, world, 0.8);
    });
    box(4.6, 0.35, 0.4, 0xa44a2e, 36.8, 3.45, 54.2, world, 0.88);
    signBoard('GERBANG KAMPUNG', 4.2, 36.8, 2.95, 54.45, world);
    CIRCLE_COLLIDERS.push({ x: 34.9, z: 54.2, r: 0.34 }, { x: 38.7, z: 54.2, r: 0.34 });
    /* halte */
    var g = new THREE.Group(); g.position.set(33.7, 0, 51.8); world.add(g);
    box(2.6, 0.1, 1.1, 0x2e5a88, 0, 2.15, 0, g, 0.85);
    [-1.15, 1.15].forEach(function (dx) { cyl(0.06, 0.06, 2.1, 0x64748b, dx, 1.05, -0.4, g, 10); });
    box(2.2, 0.09, 0.45, 0x8a6844, 0, 0.55, -0.15, g, 0.9);
    box(2.2, 0.45, 0.08, 0x8a6844, 0, 0.85, -0.38, g, 0.9);
    signBoard('HALTE', 1.5, 0, 1.78, 0.58, g);
    BUILDINGS.push({ x: 33.7, z: 51.8, w: 2.7, d: 1.1 });
    bgTree(31.5, 54.6, 1.15, 2); bgTree(-14, 35.8, 1.1, 0); bgTree(13.5, 35.6, 1.05, 1);
  })();


  /* Batas visual peta utama + papan arah di sisi koridor. */
  (function buildMapBoundariesAndSigns() {
    function hedge(w, d, x, z) {
      var h = box(w, 0.85, d, 0x2f7d3a, x, 0.42, z, world, 0.95);
      h.castShadow = false;
      return h;
    }
    hedge(78, 0.7, 0, -9.45);
    [[-38.7, 2.25, 22.5], [-38.7, 25.15, 23.3], [-38.7, 46.4, 19.2],
     [38.7, 2.25, 22.5], [38.7, 25.15, 23.3], [38.7, 46.4, 19.2]].forEach(function (seg) {
      hedge(0.7, seg[2], seg[0], seg[1]);
    });
    hedge(38.8, 0.7, -19.4, 56.55);
    hedge(35.8, 0.7, 17.9, 56.55);
    hedge(1.2, 0.7, 38.4, 56.55);
    function directionSign(text, x, z, w) {
      box(0.1, 1.05, 0.1, 0x74552f, x, 0.52, z, world);
      signBoard(text, w || 2.1, x, 1.28, z, world);
      CIRCLE_COLLIDERS.push({ x: x, z: z, r: 0.16 });
    }
    directionSign('KAMPUNG TENGAH', 6.9, 21.1, 2.4);
    directionSign('RUMAH WARGA', -8.8, 14.8, 2.1);
    directionSign('KAWASAN SULTAN', 12.2, 21.1, 2.6);
    directionSign('JALAN KAMPUNG', 9.5, 35.9, 2.5);
    directionSign('KEBUN KAKEK', 2.5, 35.9, 2.2);
    directionSign('GERBANG', 34.85, 49.6, 1.8);
    signBoard('RUMAH KAKEK', 2.0, -7.0, 2.0, -4.36, world);
    signBoard('GUDANG', 1.55, -11.2, 1.55, 2.98, world);
    directionSign('KOMPOS', -10.05, -1.95, 1.45);
    directionSign('KOLAM IKAN', 6.6, -3.15, 1.8);
    directionSign('KANDANG', -7.6, 4.9, 1.55);
    directionSign('KAMPUNG TENGAH', 6.35, 9.55, 2.4);
    directionSign('KEBUN KAKEK', 3.0, 14.65, 2.2);
    directionSign('KAMPUNG TENGAH', 5.35, 37.75, 2.4);
    directionSign('KAMPUNG TENGAH', 15.7, 21.35, 2.4);
  })();

  /* ================= Lima wilayah monster ================= */
  var REGIONS = [
    {
      id: 'rawa', name: 'Rawa Lendir', cx: 140, ground: 0x4d7c59, accent: 0x63d06e,
      bossKind: 'slime', bossName: 'Slime Besar', miniName: 'Mini Slime',
      entrance: { x: -17.2, z: 12.5 }, previous: null, lockShort: 'TERBUKA SEJAK AWAL',
      pointLabel: 'Bersihkan gumpalan lendir',
      points: [[-4.2, 2.4], [-3.1, 0.2], [-2.5, -2.2], [2.7, 1.8], [4.1, -0.6]],
      needItem: 'gel-bunga', resource: 'gel-slime',
      mission: 'Bersihkan 5 gumpalan lendir dari aliran air, lalu beri Gel Bunga kepada Slime Besar. Gel Bunga dijual di Apotek Kita.',
      locked: '',
      bossLines: ['Blub... air rawa keruh karena lendirku menyumbat aliran. Aku tidak mau mencemari kolam Kakek Tono.',
        'Bersihkan lima gumpalan lendir itu, lalu beri aku Gel Bunga yang wangi. Aku akan menjaga airnya tetap jernih.'],
      friendlyLines: ['Blub blub! Air rawa sekarang jernih. Gel Slime di tepi rawa boleh kamu ambil setiap hari.',
        'Sampaikan terima kasihku kepada pohon rambutan. Akarnya minum air yang bersih lagi.']
    },
    {
      id: 'tebing', name: 'Tebing Batu Karang', cx: 170, ground: 0x8a7a68, accent: 0x9aa0a6,
      bossKind: 'golem', bossName: 'Golem Besar', miniName: 'Mini Golem',
      entrance: { x: 14.8, z: -8.3 }, previous: 'rawa', lockShort: 'PULIHKAN RAWA LENDIR DULU',
      pointLabel: 'Singkirkan bongkahan batu',
      points: [[-4.4, 2.5], [-3.2, 0.4], [-2.5, -2.0], [2.5, 2.2], [3.4, 0.1], [4.4, -2.1]],
      needItem: null, resource: 'batu-inti',
      mission: 'Singkirkan 6 bongkahan batu dari saluran irigasi, lalu bicara dengan Golem Besar.',
      locked: 'Kakek Tono: Tebing Batu Karang baru aman didatangi setelah Rawa Lendir pulih.',
      bossLines: ['RUMBLE... batu-batu jatuh menutup saluran irigasi. Tanganku terlalu besar untuk memindahkannya tanpa merusak saluran.',
        'Singkirkan enam bongkahan itu pelan-pelan. Setelah air mengalir, tebing ini akan menjagamu.'],
      friendlyLines: ['Air irigasi mengalir lagi. Batu Inti di kaki tebing boleh kamu ambil setiap hari.',
        'Pohon rambutan akan kuat seperti batu karang.']
    },
    {
      id: 'gua-mata', name: 'Gua Mata Satu', cx: 200, ground: 0x6b5a73, accent: 0xa855f7,
      bossKind: 'cyclops', bossName: 'Cyclops Besar', miniName: 'Mini Cyclops',
      entrance: { x: 14.8, z: 1.5 }, previous: 'tebing', lockShort: 'PULIHKAN TEBING BATU KARANG DULU',
      pointLabel: 'Kembalikan keranjang panen',
      points: [[-3.9, 1.6], [-2.7, -1.8], [3.9, 1.2]],
      needItem: 'kangkung', resource: 'kristal-mata',
      mission: 'Kembalikan 3 keranjang panen di dalam gua, lalu beri 1 Kangkung kepada Cyclops Besar.',
      locked: 'Nadia: Gua Mata Satu baru terbuka setelah Tebing Batu Karang pulih.',
      bossLines: ['Aku melihat semuanya dengan satu mata ini, tapi keranjang panen warga tersebar dan membuatku gelisah.',
        'Kembalikan tiga keranjang itu dan beri aku seikat Kangkung. Aku hanya lapar, bukan jahat.'],
      friendlyLines: ['Terima kasih. Kristal Mata di dinding gua boleh kamu ambil setiap hari.',
        'Aku akan mengawasi kampung dari kaki bukit ini.']
    },
    {
      id: 'gua-sayap', name: 'Gua Seribu Sayap', cx: 230, ground: 0x4b4257, accent: 0x7c5cbf,
      bossKind: 'bat', bossName: 'Bat Besar', miniName: 'Mini Bat',
      entrance: { x: -14.8, z: 1.5 }, previous: 'gua-mata', lockShort: 'PULIHKAN GUA MATA SATU DULU',
      pointLabel: 'Gantung lonceng angin',
      points: [[2.9, -1.2], [-2.9, -1.2], [-2.9, 0.9]],
      needItem: null, resource: 'guano',
      mission: 'Gantung 3 lonceng angin di sekitar pohon rambutan kebun, lalu temui Bat Besar di gua pada malam hari (mulai jam 18.00).',
      locked: 'Kakek Tono: Gua Seribu Sayap baru aman setelah Gua Mata Satu pulih.',
      bossLines: ['Kelelawar kecilku tersesat karena malam terlalu sunyi. Lonceng angin di pohon rambutan akan menuntun mereka pulang.',
        'Gantung tiga lonceng angin di sekitar pohon itu, lalu kembali menemuiku malam hari.'],
      friendlyLines: ['Ding... ding... Anak-anakku pulang dengan selamat. Guano di mulut gua boleh kamu ambil setiap hari.',
        'Pupuk alami itu akan membuat tanah pohon rambutan subur.']
    },
    {
      id: 'kawah', name: 'Kawah Tanah Merah', cx: 260, ground: 0x8a4a35, accent: 0xf97316,
      bossKind: 'fire', bossName: 'Fire Besar', miniName: 'Mini Fire',
      entrance: { x: 36.8, z: 55.2 }, previous: 'gua-sayap', lockShort: 'PULIHKAN GUA SERIBU SAYAP DULU',
      pointLabel: 'Alirkan air ke celah uap',
      points: [[-3.9, 1.5], [2.7, -1.7], [4.1, 1.1]],
      needItem: 'es-teh', resource: 'bara-abadi',
      mission: 'Alirkan air ke 3 celah uap, lalu beri 1 Es Teh kepada Fire Besar.',
      locked: 'Nadia: Kawah Tanah Merah baru terbuka setelah Gua Seribu Sayap pulih.',
      bossLines: ['Panas... celah uap membuat tanah merah retak. Aku tidak ingin membakar hutan bambu.',
        'Alirkan air ke tiga celah uap dan beri aku Es Teh. Api yang dijaga baik bisa menghangatkan kampung.'],
      friendlyLines: ['Ah, sejuk. Bara Abadi di tepi kawah boleh kamu ambil setiap hari.',
        'Kehangatan kawah sekarang menjaga akar pohon rambutan dari dingin malam.']
    }
  ];
  var REGION_BY_ID = {};
  REGIONS.forEach(function (r) { REGION_BY_ID[r.id] = r; });
  function defaultRegionState(def) {
    return {
      status: 'terganggu', progress: 0,
      points: def.points.map(function () { return false; }),
      resourceDay: 0, miniHits: 0, miniGone: false,
      gateOpen: false, minionsDefeatedDay: 0, minionsDefeated: 0, rewardPending: false, offered: false, category: 'main'
    };
  }
  function regionState(id) {
    var def = REGION_BY_ID[id];
    if (!state.regions[id]) state.regions[id] = defaultRegionState(def);
    var rs = state.regions[id];
    if (!Array.isArray(rs.points) || rs.points.length !== def.points.length) {
      var old = Array.isArray(rs.points) ? rs.points : [];
      rs.points = def.points.map(function (_p, i) { return !!old[i]; });
    }
    rs.progress = rs.points.filter(Boolean).length;
    if (rs.minionsDefeatedDay !== state.day) {
      rs.minionsDefeatedDay = state.day;
      rs.minionsDefeated = 0;
    }
    rs.gateOpen = !!rs.gateOpen || rs.status === 'pulih' ||
      rs.minionsDefeated >= 4 || rs.progress >= def.points.length;
    return rs;
  }
  function regionUnlocked(def) {
    return !def.previous || regionState(def.previous).status === 'pulih';
  }
  function recoveredRegionCount() {
    return REGIONS.filter(function (r) { return regionState(r.id).status === 'pulih'; }).length;
  }
  function updateTreeHealth() {
    var recovered = recoveredRegionCount();
    var health = Math.min(1, (state.firstHarvestDone ? 0.18 : 0) + recovered * 0.17);
    var dry = [0x8a7a3a, 0x7a6e35, 0x978a4a, 0x6b7a35, 0xa08a4c];
    var green = [0x3c9142, 0x54a84b, 0x2f7d3a, 0x63d06e, 0x74b34e];
    canopyMats.forEach(function (m, i) {
      var a = new THREE.Color(dry[i % dry.length]);
      var b = new THREE.Color(green[i % green.length]);
      m.color.copy(a.lerp(b, health));
    });
    if (sproutGroup) sproutGroup.visible = state.firstHarvestDone || recovered > 0;
  }
  function makeMonster(kind, scale) {
    var g = new THREE.Group();
    g.visible = false; /* visual: boss/minion asli user */
    if (kind === 'slime') {
      var body = ball(0.85, 0x63d06e, 0, 0.62, 0, g, 0.35);
      body.scale.set(1.15, 0.78, 1.05);
      body.material = new THREE.MeshStandardMaterial({
        color: 0x63d06e, roughness: 0.3, transparent: true, opacity: 0.82,
        emissive: 0x1d5c2a, emissiveIntensity: 0.25
      });
      ball(0.34, 0xb7e26b, -0.28, 0.95, 0.28, g, 0.35).scale.y = 0.55;
      ball(0.11, 0x17351f, -0.3, 0.72, 0.78, g, 0.35);
      ball(0.11, 0x17351f, 0.3, 0.72, 0.78, g, 0.35);
      var mouth = mesh(new THREE.TorusGeometry(0.18, 0.035, 8, 18), mat(0x17351f, 0.5), 0, 0.48, 0.82, g);
      mouth.rotation.x = 0.25;
    } else if (kind === 'golem') {
      box(1.35, 1.55, 0.95, 0x7d848c, 0, 1.25, 0, g, 0.95);
      box(0.85, 0.72, 0.78, 0x9aa0a6, 0, 2.35, 0, g, 0.95);
      ball(0.11, 0x5ec8f2, -0.2, 2.42, 0.42, g, 0.3);
      ball(0.11, 0x5ec8f2, 0.2, 2.42, 0.42, g, 0.3);
      [-1, 1].forEach(function (d) {
        var arm = box(0.48, 1.65, 0.55, 0x6b7280, d * 0.95, 1.15, 0, g, 0.95);
        arm.rotation.z = d * 0.12;
        box(0.58, 0.45, 0.62, 0x565d66, d * 1.05, 0.28, 0, g, 0.95);
        box(0.52, 0.85, 0.62, 0x6b7280, d * 0.38, 0.42, 0, g, 0.95);
      });
      var crystal = mesh(new THREE.OctahedronGeometry(0.34, 0),
        new THREE.MeshStandardMaterial({ color: 0x5ec8f2, emissive: 0x1d6f8f, emissiveIntensity: 0.7, roughness: 0.25 }),
        0, 1.45, 0.55, g);
      crystal.rotation.y = 0.4;
    } else if (kind === 'cyclops') {
      var cbody = ball(0.82, 0xc9a06b, 0, 1.05, 0, g, 0.9);
      cbody.scale.set(0.95, 1.15, 0.82);
      ball(0.58, 0xd9b47f, 0, 2.15, 0.08, g, 0.9);
      ball(0.34, 0xffffff, 0, 2.28, 0.52, g, 0.45);
      ball(0.16, 0x5b4396, 0, 2.28, 0.8, g, 0.35);
      ball(0.07, 0x181818, 0, 2.28, 0.94, g, 0.3);
      var horn = mesh(new THREE.ConeGeometry(0.18, 0.62, 10), mat(0xe8dcc3, 0.8), 0, 2.85, 0, g);
      horn.rotation.x = -0.12;
      [-1, 1].forEach(function (d) {
        var arm = cyl(0.17, 0.22, 1.35, 0xc9a06b, d * 0.88, 1.25, 0, g, 10);
        arm.rotation.z = d * 0.28;
        cyl(0.2, 0.24, 0.8, 0xb98d58, d * 0.38, 0.4, 0, g, 10);
      });
      box(0.95, 0.55, 0.18, 0x6b4a2f, 0, 0.78, 0.58, g, 0.9);
    } else if (kind === 'bat') {
      var bbody = ball(0.62, 0x5b4396, 0, 1.35, 0, g, 0.85);
      bbody.scale.set(0.9, 1.05, 0.82);
      ball(0.42, 0x6d55ad, 0, 2.05, 0.08, g, 0.85);
      [-1, 1].forEach(function (d) {
        var ear = mesh(new THREE.ConeGeometry(0.18, 0.58, 8), mat(0x4b357f, 0.85), d * 0.28, 2.55, 0, g);
        ear.rotation.z = d * -0.18;
        var wing = box(1.65, 0.08, 0.85, 0x3f2d66, d * 1.15, 1.72, -0.08, g, 0.9);
        wing.rotation.z = d * 0.32;
        wing.name = d < 0 ? 'wingL' : 'wingR';
        var wing2 = box(1.15, 0.07, 0.62, 0x4b357f, d * 1.55, 1.28, -0.18, g, 0.9);
        wing2.rotation.z = d * -0.22;
      });
      ball(0.09, 0xfacc15, -0.16, 2.12, 0.45, g, 0.35);
      ball(0.09, 0xfacc15, 0.16, 2.12, 0.45, g, 0.35);
      [-0.1, 0.1].forEach(function (dx) {
        var fang = mesh(new THREE.ConeGeometry(0.045, 0.18, 7), mat(0xffffff, 0.5), dx, 1.82, 0.44, g);
        fang.rotation.x = Math.PI;
      });
    } else { /* fire */
      var flame = mesh(new THREE.ConeGeometry(0.82, 2.15, 18),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.85, roughness: 0.45 }),
        0, 1.25, 0, g);
      flame.scale.z = 0.82;
      var inner = mesh(new THREE.ConeGeometry(0.48, 1.45, 16),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.9, roughness: 0.4 }),
        0, 1.02, 0.18, g);
      inner.scale.z = 0.75;
      ball(0.1, 0x431407, -0.24, 1.35, 0.58, g, 0.4);
      ball(0.1, 0x431407, 0.24, 1.35, 0.58, g, 0.4);
      [-1, 1].forEach(function (d) {
        var armF = mesh(new THREE.ConeGeometry(0.2, 0.95, 10),
          new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xc2410c, emissiveIntensity: 0.65, roughness: 0.5 }),
          d * 0.82, 1.05, 0, g);
        armF.rotation.z = d * 1.05;
      });
    }
    g.scale.setScalar(scale || 1);
    return g;
  }
  var regionActors = {};
  function buildRegion(def) {
    var g = new THREE.Group(); g.position.set(def.cx, 0, 0); world.add(g);
    var apron = box(23, 0.06, 17, def.ground, 0, -0.05, 0, g, 0.98);
    apron.castShadow = false;
    var ground = box(14, 0.08, 12, def.ground, 0, 0.01, 0, g, 0.98);
    ground.castShadow = false;
    var outerPath = box(2, 0.05, 11.4, 0xd9c49a, 0, 0.065, 0.1, g, 0.98);
    outerPath.castShadow = false;
    [-6.7, 6.7].forEach(function (bx) {
      box(0.16, 0.75, 11.4, 0x5c4630, bx, 0.38, 0, g, 0.9);
    });
    [-4.05, 4.05].forEach(function (bx) {
      box(5.3, 0.75, 0.16, 0x5c4630, bx, 0.38, 5.7, g, 0.9);
      box(5.3, 0.75, 0.16, 0x5c4630, bx, 0.38, -5.7, g, 0.9);
    });
    signBoard('KELUAR KE KAMPUNG', 2.5, 2.55, 1.12, 5.05, g);
    CIRCLE_COLLIDERS.push({ x: def.cx + 2.55, z: 5.05, r: 0.14 });
    /* latar khas sederhana */
    if (def.id === 'rawa') {
      [[-4.5, -3.8, 2.0], [4.5, -3.8, 2.0]].forEach(function (pt) {
        var pond = mesh(new THREE.CircleGeometry(pt[2], 24), mat(0x2e9fd8, 0.25), pt[0], 0.07, pt[1], g);
        pond.rotation.x = -Math.PI / 2; pond.castShadow = false;
      });
      for (var ri = 0; ri < 12; ri++) {
        var reedX = -5.8 + ri * 1.05;
        if (Math.abs(reedX) < 1.65) continue; /* koridor tengah bersih */
        cyl(0.035, 0.05, 1.1, 0x2f7d3a, reedX, 0.55, -2.7 + (ri % 3) * 0.35, g, 6);
      }
      CIRCLE_COLLIDERS.push(
        { x: def.cx - 4.5, z: -3.8, r: 1.85 },
        { x: def.cx + 4.5, z: -3.8, r: 1.85 }
      );
    } else if (def.id === 'tebing') {
      [[-5.1, -4, 3.6], [-3.4, -4.6, 3.2], [3.4, -4.6, 3.2], [5.1, -4, 3.6]].forEach(function (pt) {
        var rock = mesh(new THREE.DodecahedronGeometry(pt[2] * 0.42, 0), mat(0x7d848c, 0.98), pt[0], pt[2] * 0.32, pt[1], g);
        rock.scale.y = 1.45;
      });
      flatBox(4.6, 0.75, 0x5ec8f2, def.cx - 3.3, 2.75, 0.07);
      flatBox(4.6, 0.75, 0x5ec8f2, def.cx + 3.3, 2.75, 0.07);
      flatBox(2, 0.95, 0xa67c52, def.cx, 2.75, 0.09); /* jembatan papan koridor */
      [[-5.1, -4], [-3.4, -4.6], [3.4, -4.6], [5.1, -4]].forEach(function (pt) {
        CIRCLE_COLLIDERS.push({ x: def.cx + pt[0], z: pt[1], r: 1.25 });
      });
    } else if (def.id === 'gua-mata' || def.id === 'gua-sayap') {
      box(13, 5.2, 0.8, def.id === 'gua-mata' ? 0x5c4a63 : 0x3f374d, 0, 2.6, -5.2, g, 0.98);
      var mouth = ball(2.15, 0x17131f, 0, 1.65, -4.72, g, 1);
      mouth.scale.set(1.25, 0.92, 0.28);
      [[-4.8, -4.4], [4.8, -4.4], [-3.4, -4.7], [3.4, -4.7]].forEach(function (pt) {
        var spike = mesh(new THREE.ConeGeometry(0.42, 2.2, 8), mat(0x6b7280, 0.95), pt[0], 1.05, pt[1], g);
        spike.rotation.x = 0.08;
      });
      [[-4.8, -4.4], [4.8, -4.4], [-3.4, -4.7], [3.4, -4.7]].forEach(function (pt) {
        CIRCLE_COLLIDERS.push({ x: def.cx + pt[0], z: pt[1], r: 0.48 });
      });
      if (def.id === 'gua-mata') {
        [[-5.4, -2.8], [5.4, -2.8], [-4.6, 3.6]].forEach(function (pt) {
          var cry = mesh(new THREE.OctahedronGeometry(0.42, 0),
            new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x7e22ce, emissiveIntensity: 0.55, roughness: 0.3 }),
            pt[0], 0.55, pt[1], g);
          cry.scale.y = 1.7;
        });
      }
    } else if (def.id === 'kawah') {
      [-4.2, 4.2].forEach(function (dx) {
        var crater = mesh(new THREE.CircleGeometry(1.85, 30),
          new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.65, roughness: 0.55 }),
          dx, 0.08, -4.1, g);
        crater.rotation.x = -Math.PI / 2; crater.castShadow = false;
        CIRCLE_COLLIDERS.push({ x: def.cx + dx, z: -4.1, r: 1.7 });
      });
      [[-5, -1.2], [5, -1.2], [-4.2, 3.8], [4.4, 3.6]].forEach(function (pt) {
        var rock2 = mesh(new THREE.DodecahedronGeometry(0.85, 0), mat(0x6b3a2a, 0.98), pt[0], 0.45, pt[1], g);
        rock2.scale.y = 0.8;
        CIRCLE_COLLIDERS.push({ x: def.cx + pt[0], z: pt[1], r: 0.72 });
      });
    }
    signBoard((def.name + ' - LUAR').toUpperCase(), 4.8, 0, 3.15, -4.55, g);
    /* gerbang ke bagian dalam di utara bagian luar */
    var gateGroup = new THREE.Group();
    gateGroup.position.set(def.cx, 0, -4.85);
    world.add(gateGroup);
    [-1.25, 1.25].forEach(function (dx) { box(0.24, 2.7, 0.24, 0x5c4630, dx, 1.35, 0, gateGroup); });
    box(2.9, 0.28, 0.24, 0x74552f, 0, 2.72, 0, gateGroup);
    var gateDoor = box(2.25, 2.25, 0.14, def.accent, 0, 1.15, 0, gateGroup, 0.85);
    signBoard('BAGIAN DALAM', 2.5, 0, 2.25, 0.16, gateGroup);
    /* bagian dalam: boss dan sumber daya */
    var innerCx = def.cx + 15;
    var inner = new THREE.Group(); inner.position.set(innerCx, 0, 0); world.add(inner);
    var innerApron = box(23, 0.06, 17, def.ground, 0, -0.05, 0, inner, 0.98);
    innerApron.castShadow = false;
    var innerGround = box(14, 0.08, 12, def.ground, 0, 0.01, 0, inner, 0.98);
    innerGround.castShadow = false;
    var innerPath = box(2, 0.05, 8.6, 0xd9c49a, 0, 0.065, 1.45, inner, 0.98);
    innerPath.castShadow = false;
    [-6.7, 6.7].forEach(function (bx) {
      box(0.16, 0.75, 11.4, 0x5c4630, bx, 0.38, 0, inner, 0.9);
    });
    [-4.05, 4.05].forEach(function (bx) {
      box(5.3, 0.75, 0.16, 0x5c4630, bx, 0.38, 5.7, inner, 0.9);
    });
    signBoard('KELUAR KE BAGIAN LUAR', 2.7, 2.75, 1.12, 5.05, inner);
    CIRCLE_COLLIDERS.push({ x: innerCx + 2.75, z: 5.05, r: 0.14 });
    box(13, 5.4, 0.8, def.accent, 0, 2.7, -5.25, inner, 0.95);
    signBoard((def.name + ' - DALAM').toUpperCase(), 5.0, 0, 3.35, -4.75, inner);
    [-5.8, 5.8].forEach(function (dx) {
      var pillar = mesh(new THREE.DodecahedronGeometry(0.9, 0), mat(def.accent, 0.9), dx, 0.65, -3.8, inner);
      pillar.scale.y = 1.5;
      CIRCLE_COLLIDERS.push({ x: innerCx + dx, z: -3.8, r: 0.82 });
    });
    var boss = makeMonster(def.bossKind, 1.18);
    boss.position.set(innerCx, 0, -3.15);
    world.add(boss);
    /* anak buah bagian luar */
    var minionHp = (def.bossKind === 'slime' || def.bossKind === 'bat') ? 1 : 3;
    var minions = [[-4.1, 3.1], [-2.7, 0.4], [2.8, 2.8], [4.2, 0.2]].map(function (pt, i) {
      var root = makeMonster(def.bossKind, 0.48);
      root.position.set(def.cx + pt[0], def.bossKind === 'bat' ? 0.55 : 0, pt[1]);
      world.add(root);
      return {
        root: root, x: def.cx + pt[0], z: pt[1],
        homeX: def.cx + pt[0], homeZ: pt[1],
        hp: minionHp, maxHp: minionHp, index: i,
        phase: i * 1.7, targetX: def.cx + pt[0], targetZ: pt[1], pause: i * 0.6
      };
    });
    var mini = minions[0].root;
    var pointMeshes = def.points.map(function (pt, i) {
      var px = def.id === 'gua-sayap' ? pt[0] : def.cx + pt[0];
      var pz = def.id === 'gua-sayap' ? pt[1] : pt[1];
      var pg = new THREE.Group(); pg.position.set(px, 0, pz); world.add(pg);
      if (def.id === 'rawa') {
        var blob = ball(0.42, 0x4ade80, 0, 0.25, 0, pg, 0.35);
        blob.scale.set(1.2, 0.55, 1);
        ball(0.24, 0x86efac, 0.25, 0.42, 0.12, pg, 0.35).scale.y = 0.6;
      } else if (def.id === 'tebing') {
        var stone = mesh(new THREE.DodecahedronGeometry(0.55, 0), mat(0x8b9299, 0.98), 0, 0.42, 0, pg);
        stone.scale.y = 0.85;
      } else if (def.id === 'gua-mata') {
        box(0.78, 0.48, 0.58, 0xa67c52, 0, 0.28, 0, pg, 0.9);
        [-0.2, 0.05, 0.28].forEach(function (dx) {
          ball(0.16, 0x3fae52, dx, 0.58, 0, pg, 0.7).scale.set(1.4, 0.55, 0.9);
        });
      } else if (def.id === 'gua-sayap') {
        cyl(0.035, 0.035, 1.25, 0x8a6844, 0, 0.62, 0, pg, 7);
        var bell = mesh(new THREE.ConeGeometry(0.22, 0.38, 12), mat(0xf2b04a, 0.4), 0, 1.32, 0, pg);
        bell.rotation.x = Math.PI;
        ball(0.07, 0x8a5f3a, 0, 1.08, 0, pg, 0.5);
      } else {
        cyl(0.34, 0.48, 0.35, 0x5c3426, 0, 0.18, 0, pg, 12);
        var steam = ball(0.34, 0xf3f4f6, 0, 0.72, 0, pg, 0.9);
        steam.material = new THREE.MeshStandardMaterial({ color: 0xf3f4f6, transparent: true, opacity: 0.72, roughness: 0.9 });
        steam.scale.y = 1.25;
      }
      return pg;
    });
    var resource = new THREE.Group();
    resource.position.set(def.cx + 19.9, 0, -2.6);
    world.add(resource);
    var gem = mesh(new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({ color: def.accent, emissive: def.accent, emissiveIntensity: 0.55, roughness: 0.3 }),
      0, 0.62, 0, resource);
    gem.scale.y = 1.45;
    cyl(0.38, 0.5, 0.28, 0x6b4a2f, 0, 0.14, 0, resource, 10);
    /* Pintu masuk di peta utama: lengkung di atas koridor, papan
       alasan kunci di sisi jalan agar tidak menghalangi. */
    var entry = new THREE.Group();
    entry.position.set(def.entrance.x, 0, def.entrance.z);
    world.add(entry);
    var archSideways = def.id === 'rawa';
    [-1.35, 1.35].forEach(function (off) {
      var postX = archSideways ? 0 : off;
      var postZ = archSideways ? off : 0;
      box(0.16, 2.55, 0.16, 0x74552f, postX, 1.27, postZ, entry);
      CIRCLE_COLLIDERS.push({
        x: def.entrance.x + postX,
        z: def.entrance.z + postZ,
        r: 0.16
      });
    });
    var archBar = box(3.05, 0.18, 0.16, 0x8a6844, 0, 2.62, 0, entry);
    if (archSideways) archBar.rotation.y = Math.PI / 2;
    var archSign = signBoard(def.name.toUpperCase(), 3.1,
      archSideways ? 0.1 : 0, 2.18, archSideways ? 0 : 0.1, entry);
    if (archSideways) archSign.rotation.y = Math.PI / 2;
    var reasonOffset = def.id === 'kawah'
      ? { x: -2.55, z: 0.35 }
      : def.id === 'rawa'
        ? { x: -0.2, z: 1.9 }
        : def.id === 'gua-sayap'
          ? { x: 2.55, z: 0.35 }
          : { x: 2.55, z: 0.35 };
    box(0.1, 1.05, 0.1, 0x74552f, reasonOffset.x, 0.52, reasonOffset.z, entry);
    signBoard(def.lockShort, 2.65, reasonOffset.x, 1.28, reasonOffset.z, entry);
    CIRCLE_COLLIDERS.push({
      x: def.entrance.x + reasonOffset.x,
      z: def.entrance.z + reasonOffset.z,
      r: 0.16
    });
    ball(0.22, def.accent, -1.75, 0.28, 0.45, entry, 0.55).scale.y = 0.65;
    regionActors[def.id] = { boss: boss, mini: mini, minions: minions, gateDoor: gateDoor, points: pointMeshes, resource: resource, phase: def.cx };
  }
  REGIONS.forEach(buildRegion);
  function refreshRegions() {
    REGIONS.forEach(function (def) {
      var rs = regionState(def.id);
      var actor = regionActors[def.id];
      actor.points.forEach(function (meshObj, i) {
        meshObj.visible = rs.status !== 'pulih' && !rs.points[i];
      });
      actor.gateDoor.visible = !rs.gateOpen;
      actor.minions.forEach(function (m, i) {
        var defeated = i < rs.minionsDefeated;
        m.root.visible = !defeated;
        if (!defeated && m.hp <= 0) m.hp = m.maxHp;
      });
      actor.resource.visible = rs.status === 'pulih' && rs.resourceDay !== state.day;
      var night = state.minutes >= 18 * 60;
      actor.boss.visible = def.bossKind !== 'bat' || night;
    });
    updateTreeHealth();
  }
  function currentRegionInfo() {
    if (player.x <= 130) return null;
    var best = null, bestD = 99, inner = false;
    REGIONS.forEach(function (def) {
      var dOuter = Math.abs(player.x - def.cx);
      var dInner = Math.abs(player.x - (def.cx + 15));
      if (dOuter < bestD) { bestD = dOuter; best = def; inner = false; }
      if (dInner < bestD) { bestD = dInner; best = def; inner = true; }
    });
    return bestD < 8 ? { def: best, inner: inner, cx: best.cx + (inner ? 15 : 0) } : null;
  }
  function currentRegion() {
    var info = currentRegionInfo();
    return info ? info.def : null;
  }
  var attackCooldown = 0;
  var fishingUntil = 0;
  var playerInvuln = 0;
  var pendingBossGame = null;
  function weaponDamage() {
    if (!state.weapon || itemQty(state.weapon) <= 0) return 0;
    var base = state.weapon === 'palu' ? 2 : 1;
    var dmg = base * (1 + (skillLevel('bertarung') - 1) * 0.08);
    if (Math.random() * 100 < (skillLevel('bertarung') - 1) * 2) dmg *= 2;
    return Math.round(dmg * 10) / 10;
  }
  function updateWeaponToolbar() {
    var bar = document.getElementById('weapon-toolbar');
    if (!bar) return;
    var show = !!currentRegion() && !state.dialogOpen && !state.sleeping && !externalPaused;
    bar.classList.toggle('context-visible', show);
    bar.setAttribute('aria-hidden', show ? 'false' : 'true');
    bar.querySelectorAll('.weapon-btn').forEach(function (btn) {
      var id = btn.getAttribute('data-weapon');
      var owned = itemQty(id) > 0;
      btn.classList.toggle('active', state.weapon === id && owned);
      btn.classList.toggle('locked', !owned);
      btn.setAttribute('aria-pressed', state.weapon === id && owned ? 'true' : 'false');
    });
  }
  function setWeapon(id) {
    if (itemQty(id) <= 0) {
      toast(id === 'sabit'
        ? 'Sabit belum dimiliki. Beli di tab Senjata Toko Kelontong seharga Rp15.000.'
        : 'Palu belum dimiliki. Palu adalah hadiah misi Dimas.', 4200);
      sfx('salah');
      return;
    }
    state.weapon = id;
    toast('Senjata dipilih: ' + ITEM_NAMES[id] + '.', 2200);
    updateWeaponToolbar(); updatePrompt();
  }
  function nearRegionThing() {
    var info = currentRegionInfo();
    var region = info ? info.def : null;
    if (region) {
      var rs = regionState(region.id);
      var actor = regionActors[region.id];
      if (!info.inner && Math.hypot(player.x - region.cx, player.z - 5.15) < 1.55) {
        return { type: 'exit', def: region, label: 'Kembali ke kampung' };
      }
      if (info.inner && Math.hypot(player.x - info.cx, player.z - 5.15) < 1.55) {
        return { type: 'exit-inner', def: region, label: 'Keluar ke bagian luar ' + region.name };
      }
      if (!info.inner && Math.hypot(player.x - region.cx, player.z + 4.55) < 1.8) {
        return {
          type: 'gate', def: region,
          label: rs.gateOpen
            ? 'Masuk bagian dalam ' + region.name
            : 'Gerbang dalam terkunci: kalahkan 4 anak buah hari ini (' + rs.minionsDefeated + '/4) atau selesaikan misi wilayah'
        };
      }
      if (!info.inner) {
        var bestMinion = null, bestMinionD = 2.15;
        actor.minions.forEach(function (m, i) {
          if (i < rs.minionsDefeated || m.hp <= 0) return;
          var dx = m.x - player.x, dz = m.z - player.z;
          var d = Math.hypot(dx, dz);
          var facing = d < 0.9 || (dx / d) * player.faceX + (dz / d) * player.faceZ > 0.1;
          if (facing && d < bestMinionD) { bestMinion = m; bestMinionD = d; }
        });
        if (bestMinion) {
          return {
            type: 'minion', def: region, minion: bestMinion,
            label: 'Serang ' + region.miniName + ' HP ' + bestMinion.hp + '/' + bestMinion.maxHp +
              (state.weapon && itemQty(state.weapon) > 0 ? ' dengan ' + ITEM_NAMES[state.weapon] : ' (pilih Sabit/Palu)')
          };
        }
      }
      if (!info.inner && region.id !== 'gua-sayap') {
        for (var i = 0; i < region.points.length; i++) {
          if (rs.points[i] || rs.status === 'pulih') continue;
          var pt = region.points[i];
          if (Math.hypot(player.x - (region.cx + pt[0]), player.z - pt[1]) < 1.65) {
            return { type: 'point', def: region, index: i, label: region.pointLabel + ' (' + rs.progress + '/' + region.points.length + ')' };
          }
        }
      }
      if (info.inner && rs.status === 'pulih' && rs.resourceDay !== state.day &&
          Math.hypot(player.x - (region.cx + 19.9), player.z + 2.6) < 1.75) {
        return { type: 'resource', def: region, label: 'Ambil ' + ITEM_NAMES[region.resource] };
      }
      var bossVisible = region.bossKind !== 'bat' || state.minutes >= 18 * 60;
      if (info.inner && bossVisible && Math.hypot(player.x - (region.cx + 15), player.z + 3.15) < 2.55) {
        return {
          type: 'boss', def: region,
          label: rs.status === 'pulih' ? 'Bicara dengan ' + region.bossName : 'Tantang ' + region.bossName + ' lewat mini game'
        };
      }
      if (info.inner && region.bossKind === 'bat' && state.minutes < 18 * 60 &&
          Math.hypot(player.x - (region.cx + 15), player.z + 3.15) < 2.55) {
        return { type: 'bat-absent', def: region, label: 'Bat Besar hanya muncul malam hari mulai jam 18.00' };
      }
      return null;
    }
    /* lonceng angin di pohon rambutan */
    var sayap = REGION_BY_ID['gua-sayap'];
    var sayapState = regionState('gua-sayap');
    if (regionUnlocked(sayap) && sayapState.status !== 'pulih') {
      for (var j = 0; j < sayap.points.length; j++) {
        if (sayapState.points[j]) continue;
        var bp = sayap.points[j];
        if (Math.hypot(player.x - bp[0], player.z - bp[1]) < 1.55) {
          return { type: 'point', def: sayap, index: j, label: sayap.pointLabel + ' (' + sayapState.progress + '/3)' };
        }
      }
    }
    for (var k = 0; k < REGIONS.length; k++) {
      var def = REGIONS[k];
      if (Math.hypot(player.x - def.entrance.x, player.z - def.entrance.z) < 1.75) {
        return {
          type: 'entrance', def: def,
          label: regionUnlocked(def) ? 'Masuk ' + def.name : def.name + ' terkunci'
        };
      }
    }
    return null;
  }
  function openRegionBossDialog(def, lines) {
    openDialog({
      id: 'monster-' + def.id,
      name: def.bossName + ' — ' + def.name,
      pos: { x: def.cx + 15, z: -3.15 },
      gift: null,
      lines: lines
    });
  }
  function doRegionThing(hit) {
    var def = hit.def;
    var rs = regionState(def.id);
    if (hit.type === 'entrance') {
      if (!regionUnlocked(def)) {
        toast(def.locked, 5200);
        sfx('salah');
        return;
      }
      if (rs.status === 'terganggu') {
        regionOfferDialog(def, true);
        return;
      }
      fadeTeleport('wilayah-' + def.id + '-luar', def.cx, 4.55, Math.PI);
      toast(def.name + '. ' + def.mission + ' Hadiah misi wilayah: ' + ITEM_NAMES[def.resource] + ' x1 + Rp5.000 + kemajuan pohon rambutan.', 6800);
      refreshRegions();
      return;
    }
    if (hit.type === 'exit') {
      if (def.id === 'gua-mata') {
        fadeTeleport('rumah-sultan', 25.2, 23, -Math.PI / 2);
      } else {
        fadeTeleport(mapIdForPoint(def.entrance.x, def.entrance.z),
          def.entrance.x, def.entrance.z + 0.85, 0);
      }
      toast('Kembali ke kampung dari ' + def.name + '.');
      return;
    }
    if (hit.type === 'exit-inner') {
      fadeTeleport('wilayah-' + def.id + '-luar', def.cx, -3.55, 0);
      toast('Kembali ke bagian luar ' + def.name + '.');
      return;
    }
    if (hit.type === 'gate') {
      if (!rs.gateOpen) {
        toast('Gerbang bagian dalam terkunci. Kalahkan 4 ' + def.miniName +
          ' hari ini (' + rs.minionsDefeated + '/4) atau selesaikan misi wilayah: ' + def.mission, 5600);
        sfx('salah');
        return;
      }
      fadeTeleport('wilayah-' + def.id + '-dalam', def.cx + 15, 4.55, Math.PI);
      toast('Bagian dalam ' + def.name + '. ' + def.bossName + ' menunggu. Boss dilawan lewat mini game, bukan senjata.', 5000);
      refreshRegions();
      return;
    }
    if (hit.type === 'minion') {
      if (rs.status === 'terganggu') {
        toast('Misi wilayah ' + def.name + ' belum diambil. Bicara dengan ' + def.bossName + ' atau kembali ke pintu wilayah lalu jawab Siap, aku bantu.', 5600);
        return;
      }
      var damage = weaponDamage();
      if (!damage) {
        toast('Raka belum memilih senjata. Beli Sabit di tab Senjata Toko Kelontong (Rp15.000), atau dapatkan Palu dari misi Dimas.', 5200);
        sfx('salah');
        return;
      }
      if (attackCooldown > 0) return;
      attackCooldown = state.weapon === 'palu' ? 0.8 : 0.35;
      var m = hit.minion;
      m.hp -= damage;
      player.actionAnim = 1;
      burst(m.x, 0.75, m.z, def.accent, 14, 1.3, 1.6);
      sfx(state.weapon === 'palu' ? 'cangkul' : 'panen');
      if (m.hp <= 0) {
        rs.minionsDefeated = Math.min(4, rs.minionsDefeated + 1);
        questAction('minion:' + def.id);
        gainSkillXp('bertarung', 25);
        unlockEncyclopedia('monster-mini-' + def.id);
        rs.minionsDefeatedDay = state.day;
        var dropped = addItem(def.resource, 1);
        if (rs.minionsDefeated >= 4) rs.gateOpen = true;
        toast(def.miniName + ' kalah' + (dropped ? ' dan menjatuhkan 1 ' + ITEM_NAMES[def.resource] + ' masuk tas' : '') +
          '. Anak buah dikalahkan hari ini ' + rs.minionsDefeated + '/4.' +
          (rs.gateOpen ? ' Gerbang bagian dalam terbuka!' : ''), 4600);
        emitState(); updateHUD();
      } else {
        toast(def.miniName + ' terkena ' + ITEM_NAMES[state.weapon] + '. HP tersisa ' + m.hp + '/' + m.maxHp + '.', 2800);
      }
      refreshRegions(); updatePrompt();
      return;
    }
    if (hit.type === 'point') {
      if (rs.status === 'terganggu') {
        toast('Misi wilayah ' + def.name + ' belum diambil. Masuk wilayahnya lalu jawab Siap, aku bantu dulu.', 5600);
        return;
      }
      rs.points[hit.index] = true;
      rs.progress = rs.points.filter(Boolean).length;
      player.actionAnim = 1;
      var px = def.id === 'gua-sayap' ? def.points[hit.index][0] : def.cx + def.points[hit.index][0];
      var pz = def.points[hit.index][1];
      burst(px, 0.8, pz, def.accent, 16, 1.4, 1.7);
      sfx('panen');
      toast(def.pointLabel + ' berhasil (' + rs.progress + '/' + def.points.length + ').' +
        (rs.progress >= def.points.length ? ' Sekarang temui ' + def.bossName + '.' : ''), 4400);
      refreshRegions(); updatePrompt(); emitState();
      return;
    }
    if (hit.type === 'resource') {
      if (itemQty(def.resource) === 0 && state.inventory.length >= 100) {
        toast('Tas Raka penuh (100 slot). Jual atau pakai item dulu.');
        sfx('salah');
        return;
      }
      addItem(def.resource, 1);
      rs.resourceDay = state.day;
      player.actionAnim = 1;
      burst(def.cx + 19.9, 0.9, -2.6, def.accent, 16, 1.3, 1.7);
      sfx('panen');
      toast('Dapat 1 ' + ITEM_NAMES[def.resource] + ' dari ' + def.name + ', masuk tas. Besok bisa diambil lagi.', 4200);
      refreshRegions(); updatePrompt(); emitState(); updateHUD();
      return;
    }
    if (hit.type === 'bat-absent') {
      toast('Bat Besar hanya muncul malam hari mulai jam 18.00. Gantung lonceng angin di pohon rambutan dulu.', 4600);
      return;
    }
    if (hit.type === 'boss') {
      if (rs.rewardPending) {
        if (itemQty(def.resource) <= 0 && state.inventory.length >= 100) {
          toast('Tas Raka penuh (100 slot). Hadiah misi wilayah ' + def.name +
            ' ditahan: kosongkan tas dulu, lalu bicara lagi dengan ' + def.bossName + '.', 6200);
          sfx('salah');
          return;
        }
        rs.rewardPending = false;
        rs.status = 'pulih';
        gainSkillXp('bertarung', 50);
        rs.gateOpen = true;
        rs.resourceDay = state.day;
        addItem(def.resource, 1);
        state.money += 5000;
        updateTreeHealth(); refreshRegions(); emitState(); updateHUD(); updatePrompt();
        toast('Misi selesai! Hadiah: ' + ITEM_NAMES[def.resource] +
          ' x1 + Rp5.000 + kemajuan pohon rambutan. ' + def.name + ' Pulih!', 6800);
        sfx('panen');
        return;
      }
      if (rs.status === 'pulih') {
        openRegionBossDialog(def, def.friendlyLines.slice());
        return;
      }
      if (rs.status === 'terganggu') {
        regionOfferDialog(def, false);
        return;
      }
      pendingBossGame = def.id;
      openRegionBossDialog(def, def.bossLines.concat([
        'Boss tidak dilawan dengan senjata. Menangkan mini game khas ' + def.bossName +
        ' untuk menaklukkannya dan memulihkan ' + def.name + '.',
        'Hadiah misi wilayah: ' + ITEM_NAMES[def.resource] +
        ' x1 + Rp5.000 + kemajuan pohon rambutan.'
      ]));
    }
  }
  function completeBossGame(regionId, won) {
    var def = REGION_BY_ID[regionId];
    if (!def) return;
    var rs = regionState(def.id);
    pendingBossGame = null;
    if (won) {
      if (itemQty(def.resource) <= 0 && state.inventory.length >= 100) {
        rs.rewardPending = true;
        refreshRegions(); emitState(); updateHUD(); updatePrompt();
        toast('Tas Raka penuh (100 slot). Hadiah misi wilayah ' + def.name +
          ' ditahan: kosongkan tas dulu, lalu bicara lagi dengan ' + def.bossName +
          ' untuk menerima hadiahnya. Wilayah belum ditandai pulih.', 6800);
        sfx('salah');
        grabFocus();
        return;
      }
      rs.rewardPending = false;
      rs.status = 'pulih';
      rs.gateOpen = true;
      rs.resourceDay = state.day;
      addItem(def.resource, 1);
      state.money += 5000;
      gainSkillXp('bertarung', 150);
      unlockEncyclopedia('monster-' + def.id);
      updateTreeHealth();
      refreshRegions(); emitState(); updateHUD(); updatePrompt();
      toast('Misi selesai! Hadiah: ' + ITEM_NAMES[def.resource] +
        ' x1 + Rp5.000 + kemajuan pohon rambutan. ' + def.bossName +
        ' takluk dan bersahabat, ' + def.name + ' Pulih (' +
        recoveredRegionCount() + '/5 wilayah pulih).', 6800);
      sfx('panen');
    } else {
      state.stamina = Math.max(1, state.stamina - 20);
      teleport(def.cx, -3.55, 0);
      toast('Mini game kalah. Stamina Raka terkuras 20 dan ia kembali ke pintu bagian dalam. Boleh coba lagi.', 5200);
      sfx('salah');
      updateHUD(); updatePrompt();
    }
    grabFocus();
  }
  function updateRegions(dt, t) {
    attackCooldown = Math.max(0, attackCooldown - dt);
    playerInvuln = Math.max(0, playerInvuln - dt);
    var info = currentRegionInfo();
    REGIONS.forEach(function (def, idx) {
      var actor = regionActors[def.id];
      var rs = regionState(def.id);
      var bob = reducedMotion ? 0 : Math.sin(t * 1.8 + idx * 1.3) * 0.07;
      actor.boss.position.y = (def.bossKind === 'bat' ? 0.45 : 0) + bob;
      actor.minions.forEach(function (m, mi) {
        if (mi < rs.minionsDefeated || m.hp <= 0) { m.root.visible = false; return; }
        m.root.visible = true;
        var frozen = state.dialogOpen || state.sleeping || externalPaused;
        var distP = Math.hypot(player.x - m.x, player.z - m.z);
        var activeHere = info && info.def.id === def.id && !info.inner;
        if (!frozen && activeHere) {
          var tx, tz, speed;
          var side = m.homeX < def.cx ? -1 : 1;
          if (distP < 5.2 && distP > 0.78) {
            /* Anak buah menjaga sisi wilayah; koridor tengah selalu bersih. */
            tx = def.cx + side * Math.max(1.75, Math.min(5.2, Math.abs(player.x - def.cx)));
            tz = player.z; speed = 0.85;
          } else if (distP >= 5.2) {
            if (m.pause > 0) { m.pause -= dt; tx = m.x; tz = m.z; speed = 0; }
            else {
              tx = m.targetX; tz = m.targetZ; speed = 0.42;
              if (Math.hypot(tx - m.x, tz - m.z) < 0.15) {
                m.pause = 1.4 + mi * 0.5;
                m.targetX = def.cx + side * (2.4 + rnd() * 2.6);
                m.targetZ = -1.8 + rnd() * 5.4;
              }
            }
          } else { tx = m.x; tz = m.z; speed = 0; }
          if (!m.vel) m.vel = { x: 0, z: 0 };
          var mdx = tx - m.x, mdz = tz - m.z, mlen = Math.hypot(mdx, mdz);
          var wantVx = 0, wantVz = 0;
          if (speed > 0 && mlen > 0.02) {
            var ws = speed * Math.min(1, mlen / 0.6);
            wantVx = mdx / mlen * ws; wantVz = mdz / mlen * ws;
          }
          var mdvx = wantVx - m.vel.x, mdvz = wantVz - m.vel.z;
          var mdvLen = Math.hypot(mdvx, mdvz), mMaxDelta = 3.2 * dt;
          if (mdvLen > mMaxDelta && mdvLen > 0) { mdvx = mdvx / mdvLen * mMaxDelta; mdvz = mdvz / mdvLen * mMaxDelta; }
          m.vel.x += mdvx; m.vel.z += mdvz;
          var mnx = m.x + m.vel.x * dt, mnz = m.z + m.vel.z * dt;
          if (!collide(mnx, m.z, m)) m.x = mnx; else m.vel.x = 0;
          if (!collide(m.x, mnz, m)) m.z = mnz; else m.vel.z = 0;
          if (side < 0) m.x = Math.min(m.x, def.cx - 1.75);
          else m.x = Math.max(m.x, def.cx + 1.75);
          m.x = Math.max(def.cx - 5.6, Math.min(def.cx + 5.6, m.x));
          m.z = Math.max(-3.4, Math.min(4.4, m.z));
          if (Math.hypot(m.vel.x, m.vel.z) > 0.03) {
            var mWant = Math.atan2(m.vel.x, m.vel.z);
            var mDiff = mWant - m.root.rotation.y;
            while (mDiff > Math.PI) mDiff -= Math.PI * 2;
            while (mDiff < -Math.PI) mDiff += Math.PI * 2;
            m.root.rotation.y += mDiff * (1 - Math.exp(-7 * dt));
          }
          if (distP < 0.82 && playerInvuln <= 0 && rs.status !== 'pulih') {
            playerInvuln = 1.2;
            state.stamina = Math.max(0, state.stamina - 4 * (1 - (skillLevel('bertarung') - 1) * 0.03));
            burst(player.x, 0.9, player.z, 0xf43f5e, 10, 1.1, 1.4);
            sfx('salah');
            toast(def.miniName + ' menyentuh Raka. Stamina -4, sekarang ' + Math.round(state.stamina) + '.', 2600);
            updateHUD();
            if (state.stamina <= 0) {
              toast('Stamina Raka habis. Ia pingsan dan bangun di rumah Kakek besok pagi.', 4600);
              sleep(true);
            }
          }
        }
        m.root.position.set(m.x,
          (def.bossKind === 'bat' ? 0.55 : 0) +
          (reducedMotion ? 0 : Math.abs(Math.sin(t * 3 + idx + mi)) * 0.08), m.z);
      });
      actor.resource.rotation.y += dt * 1.4;
      actor.points.forEach(function (meshObj, i) {
        if (meshObj.visible && !reducedMotion) {
          meshObj.position.y = Math.sin(t * 2.4 + i + idx) * 0.025;
        }
      });
    });
    if (Math.floor(t * 2) !== updateRegions._tick) {
      updateRegions._tick = Math.floor(t * 2);
      refreshRegions();
    }
  }


  /* ---------- Bima & Sari bermain di taman ---------- */
  function makeKid(id, name, top, bottom, skin, gift, lines) {
    var person = buildPerson({
      skin: skin, hair: 0x2b1a10, top: top, bottom: bottom,
      shoe: 0xffffff, accent: 0xffffff, scale: 0.76
    });
    var cap = ball(0.385, 0x2b1a10, 0, 0.09, -0.045, person.head, 0.65);
    cap.scale.set(1.02, 0.8, 1.0);
    if (id === 'sari') {
      [-1, 1].forEach(function (d) {
        ball(0.16, 0x2b1a10, d * 0.38, 0.18, -0.05, person.head, 0.7);
        ball(0.07, 0xf43f5e, d * 0.36, 0.32, 0.05, person.head, 0.55);
      });
    }
    world.add(person.root);
    var npc = { id: id, name: name, person: person, pos: { x: id === 'bima' ? 1.15 : -1.85, z: 23 }, gift: gift, lines: lines };
    NPCS.push(npc);
    return npc;
  }
  var bimaNpc = makeKid('bima', 'Bima', 0x2e9fd8, 0x374151, 0xe8b48c, 'kangkung', [
    'Kak Raka! Ayo main kejar-kejaran keliling taman!',
    'Kata Nadia, Kakak yang merawat kebun Kakek Tono. Hebat!'
  ]);
  var sariNpc = makeKid('sari', 'Sari', 0xec4899, 0x8b7bb8, 0xf3cda8, 'bunga', [
    'Halo Kak Raka! Bunga di taman lagi mekar semua.',
    'Sari suka bunga. Kalau Kakak petik bunga, bagi Sari satu ya.'
  ]);

  /* ---------- Dialog & tawaran toko ---------- */
  var NPC_LINES = {};
  NPCS.forEach(function (npc) { if (npc.lines) NPC_LINES[npc.id] = npc.lines; });
  EXTRA_TALK.forEach(function (npc) { if (npc.lines) NPC_LINES[npc.id] = npc.lines; });

  /* ================= Misi semua karakter (data-driven) =================
     Satu tabel untuk 22 karakter. Tipe tahap: turnin (antar item),
     harvestTotal, harvestDelta, points (kunjungi titik), talkTo (bicara
     ke karakter lain), actionCount (siram/pupuk), waitDay, return. */

  /* Rantai Misi Utama "Ujian Warisan": 4 bab, 28 tahap, 4 musim/120 hari.
     Rantai lama Kakek/Nadia/Kevin/Budi/Hendra menyatu di sini. */
  var MAIN_CHAPTERS = [
    'Bab 1 · Awal Kemarau — Kebun yang Tidur',
    'Bab 2 · Puncak Kemarau — Kemarau Panjang',
    'Bab 3 · Awal Hujan — Hujan Datang',
    'Bab 4 · Puncak Hujan — Panen Raya'
  ];
  var MAIN_SEASONS = ['Awal Kemarau', 'Puncak Kemarau', 'Awal Hujan', 'Puncak Hujan'];
  function mainStage(chapter, title, objective, type, extra, reward) {
    var st = {
      chapter: chapter, season: chapter, title: title, objective: objective, type: type,
      progress: ['Tahap ' + title + ': ' + objective],
      done: ['Tahap ' + title + ' selesai, Raka. Cerita kebun ini maju satu bab lagi.'],
      reward: reward || { money: 3000 }
    };
    Object.keys(extra || {}).forEach(function (k) { st[k] = extra[k]; });
    return st;
  }
  var MAIN_STAGES = [
    mainStage(0, 'Panen Pertama', 'Panen 5 Kangkung dari petakmu, lalu lapor ke Kakek Tono.', 'harvestCrop', { crop: 'kangkung', need: 5 }, { money: 3000 }),
    mainStage(0, 'Sapa Kampung', 'Bicara dengan 8 warga kunci: Nadia, Kevin, Nenek Aminah, Pak Budi, Bu Ratna, Pak Jaya, Bu Yuni, dan Dimas, lalu lapor ke Kakek.', 'talkMany',
      { targets: ['nadia', 'kevin', 'nenek', 'budi', 'ratna', 'jaya', 'yuni', 'dimas'] }, { money: 3000 }),
    mainStage(0, 'Bersihkan Kebun Liar', 'Cabut 10 rumput liar dan perbaiki pagar kebun (11 titik), lalu lapor ke Kakek.', 'points',
      { points: [
        { x: -4, z: 8.6, label: 'Cabut rumput liar' }, { x: -2, z: 8.6, label: 'Cabut rumput liar' },
        { x: 0, z: 8.6, label: 'Cabut rumput liar' }, { x: 2, z: 8.6, label: 'Cabut rumput liar' },
        { x: 4, z: 8.6, label: 'Cabut rumput liar' }, { x: 6, z: 8.6, label: 'Cabut rumput liar' },
        { x: -6, z: 5, label: 'Cabut rumput liar' }, { x: 6.5, z: 5, label: 'Cabut rumput liar' },
        { x: -6, z: -1, label: 'Cabut rumput liar' }, { x: 6.5, z: -1, label: 'Cabut rumput liar' },
        { x: 0, z: 10.2, label: 'Perbaiki pagar kebun' }
      ] }, { money: 4000, items: [{ id: 'pupuk', qty: 2 }] }),
    mainStage(0, 'Air untuk Pohon Tua', 'Siram pohon rambutan pada 5 hari berbeda, lalu lapor ke Kakek.', 'actionCount',
      { action: 'waterTree', need: 5, points: [{ x: 1.7, z: -1.4, label: 'Siram pohon rambutan' }] },
      { items: [{ id: 'pupuk', qty: 3 }] }),
    mainStage(0, 'Bunga untuk Nadia', 'Beri 5 Bunga kesukaan Nadia lewat Kakek.', 'gift', { items: { bunga: 5 } },
      { items: [{ id: 'bibit-bunga', qty: 5 }] }),
    mainStage(0, 'Rawa yang Keruh', 'Pulihkan Rawa Lendir (Slime), lalu lapor ke Kakek.', 'region', { region: 'rawa' }, { money: 5000 }),
    mainStage(0, 'Penilaian Awal', 'Capai total panen 10 kangkung dan lapor penilaian Pak Budi ke Kakek.', 'harvestTotal', { need: 10 }, { money: 10000, unlock: 'izin perluasan petak terbuka' }),
    mainStage(1, 'Lomba Panen Kevin', 'Lomba panen lawan Kevin: panen 3 Kangkung, lalu lapor ke Kakek.', 'harvestCrop', { crop: 'kangkung', need: 3 }, { money: 5000 }),
    mainStage(1, 'Saluran yang Tertutup', 'Pulihkan Tebing Batu Karang (Golem), lalu lapor ke Kakek.', 'region', { region: 'tebing' }, { money: 6000 }),
    mainStage(1, 'Ember demi Ember', 'Antar air ke 3 rumah saat sumur kering, lalu lapor ke Kakek.', 'points',
      { points: [
        { x: -10.9, z: 18.4, label: 'Antar air ke rumah Pak Budi' },
        { x: -10.9, z: 23, label: 'Antar air ke rumah Bu Ratna' },
        { x: 14.6, z: 25.2, label: 'Antar air ke Rumah Sultan' }
      ] }, { money: 5000 }),
    mainStage(1, 'Pupuk Mahal Kevin', 'Buktikan pupuk alami: kumpulkan 2 Gel Slime dari Rawa Lendir untuk pupuk alami, lalu serahkan ke Kakek.', 'collect', { items: { 'gel-slime': 2 } },
      { items: [{ id: 'bibit-kangkung', qty: 10 }] }),
    mainStage(1, 'Panen Bersama Nadia', 'Panen bersama Nadia: panen 3 Bayam (Nadia membantu menyiram), lalu lapor ke Kakek.', 'harvestCrop', { crop: 'bayam', need: 3 }, { money: 4000 }),
    mainStage(1, 'Kebun yang Menghasilkan', 'Capai total panen 30 kangkung dan total penjualan Rp50.000, lalu lapor ke Kakek.', 'harvestSales',
      { need: 30, salesNeed: 50000 }, { money: 10000 }),
    mainStage(1, 'Penilaian Tengah Tahun', 'Lapor ke Kakek: penilaian tengah tahun Pak Budi, pohon sudah bertunas.', 'return', {}, { money: 10000, unlock: 'kemajuan pohon rambutan' }),
    mainStage(2, 'Buah Pertama Dicuri', 'Pulihkan Gua Seribu Sayap (Bat, malam hari), lalu lapor ke Kakek.', 'region', { region: 'gua-sayap' }, { money: 7000 }),
    mainStage(2, 'Parit Penyelamat', 'Gali parit di 4 titik untuk menyelamatkan petak dari banjir, lalu lapor ke Kakek.', 'points',
      { points: [
        { x: -5, z: 9.4, label: 'Gali parit penyelamat' }, { x: -1, z: 9.4, label: 'Gali parit penyelamat' },
        { x: 3, z: 9.4, label: 'Gali parit penyelamat' }, { x: 7, z: 9.4, label: 'Gali parit penyelamat' }
      ] }, { money: 6000 }),
    mainStage(2, 'Keranjang yang Hilang', 'Pulihkan Gua Mata Satu (Cyclops), lalu lapor ke Kakek.', 'region', { region: 'gua-mata' }, { money: 7000 }),
    mainStage(2, 'Ayunan Masa Kecil', 'Perbaiki ayunan bersama Nadia: bawa 1 Pupuk Kompos dan 1 Bunga ke Kakek.', 'turnin',
      { items: { pupuk: 1, bunga: 1 } }, { money: 8000, unlock: 'ayunan masa kecil diperbaiki' }),
    mainStage(2, 'Kevin di Tengah Banjir', 'Bantu Kevin menyelamatkan gudang saat banjir (3 titik), lalu lapor ke Kakek.', 'points',
      { points: [
        { x: 13.2, z: 20.4, label: 'Selamatkan barang gudang Kevin' },
        { x: 14.6, z: 22, label: 'Selamatkan barang gudang Kevin' },
        { x: 13.2, z: 23.6, label: 'Selamatkan barang gudang Kevin' }
      ] }, { money: 7500 }),
    mainStage(2, 'Tawaran Sultan', 'Tolak tawaran Pak Hendra dengan bukti kebun: capai total panen 40 kangkung, lalu lapor ke Kakek.', 'harvestTotal',
      { need: 40 }, { money: 15000, unlock: 'harga jual premium terbuka' }),
    mainStage(2, 'Penilaian Hujan', 'Lapor ke Kakek: penilaian hujan Pak Budi dengan 3 wilayah pulih.', 'regions', { need: 3 }, { money: 10000 }),
    mainStage(3, 'Kakek Sakit', 'Urus kebun sendirian selama 7 hari saat Kakek sakit, lalu lapor ke Kakek.', 'waitDays', { need: 7 }, { money: 8000 }),
    mainStage(3, 'Obat untuk Kakek', 'Belikan 1 Obat dari Apotek Kita (Maya) untuk Kakek, lalu serahkan ke Kakek.', 'buyFor',
      { item: 'obat', shop: 'maya', qty: 1 }, { money: 5000, items: [{ id: 'vitamin', qty: 2 }] }),
    mainStage(3, 'Kawah Terakhir', 'Pulihkan Kawah Tanah Merah (Fire), lalu lapor ke Kakek.', 'region', { region: 'kawah' }, { money: 10000 }),
    mainStage(3, 'Persiapan Festival', 'Kumpulkan 10 Bunga, 10 Kangkung, dan 5 hasil ternak untuk festival, lalu serahkan ke Kakek.', 'festival',
      { items: { bunga: 10, kangkung: 10 }, animalNeed: 5 }, { money: 10000 }),
    mainStage(3, 'Panen Rambutan Pertama', 'Panen rambutan pertama bersama Nadia dan Kevin di pohon rambutan, lalu lapor ke Kakek.', 'points',
      { points: [{ x: 1.7, z: -1.4, label: 'Panen rambutan pertama bersama Nadia dan Kevin' }] },
      { money: 12000, unlock: 'pohon rambutan berbuah' }),
    mainStage(3, 'Tawaran Terakhir Sultan', 'Hadapi tawaran terakhir Pak Hendra dan tolak dengan bukti festival, lalu lapor ke Kakek.', 'return', {}, { money: 15000 }),
    mainStage(3, 'Penilaian Akhir Warisan', 'Penilaian akhir warisan bersama Kakek dan Pak Budi: tentukan ending kebun ini.', 'return', {},
      { money: 20000, unlock: 'warisan kebun Kakek Tono' })
  ];
  var QUESTS = [
    { npc: 'kakek', name: 'Kakek Tono', title: 'Ujian Warisan',
      intro: ['Raka, warisan kebun ini bukan hadiah. Ini ujian, dan Kakek yang menilai.',
        'Tahap pertama sederhana: panen kangkung pertamamu, lalu lapor ke Kakek.'],
      post: ['Kebun ini sudah membuktikan dirinya, Raka. Bab berikutnya di buku Kakek: jaga pohon rambutan sampai berbuah di musim hujan.'],
      stages: MAIN_STAGES },
    { npc: 'nenek', name: 'Nenek Aminah', title: 'Masakan Nenek',
      intro: ['Raka sayang, Nenek mau masak tumis kangkung. Antarkan tiga ikat kangkung dari kebunmu ya.'],
      post: ['Perut kenyang, hati senang. Kapan-kapan Nenek masakkan lagi untukmu, sayang.'],
      stages: [
        { objective: 'Antarkan 3 Kangkung ke Nenek Aminah untuk dimasak.', type: 'turnin', items: { kangkung: 3 },
          progress: ['Tiga ikat saja, sayang. Yang segar dari petakmu itu paling enak.'],
          done: ['Wah, segar sekali. Nenek masak malam ini. Besok pagi datang lagi, ada makanan besar untukmu.'],
          reward: { hearts: 1 } },
        { objective: 'Kembali ke Nenek Aminah besok untuk menerima makanan besar.', type: 'waitDay',
          progress: ['Masakannya belum jadi, sayang. Besok pagi ya, Nenek siapkan yang spesial.'],
          done: ['Ini dia, nasi dan tumis kangkung hasil kebunmu sendiri. Makan yang banyak, Raka.'],
          reward: { hearts: 1, stamina: 100 } }
      ] },
    { npc: 'ratna', name: 'Bu Ratna', title: 'Kelas Bunga',
      intro: ['Halo Raka, Ibu mengajar kelas bunga untuk anak-anak kampung. Bunga segar adalah kesukaan Ibu; berikan lima bunga untuk praktik merangkai ya.'],
      post: ['Kelas bunga Ibu sekarang ramai. Setiap hari Ibu sisihkan pupuk bunga untukmu, ambil saja kalau mampir.'],
      stages: [
        { objective: 'Beri hadiah kesukaan Bu Ratna: 5 Bunga segar untuk kelas merangkai.', type: 'gift', items: { bunga: 5 },
          progress: ['Lima bunga ya, Raka. Warna apa saja, anak-anak pasti senang.'],
          done: ['Cantik-cantik bunganya! Ini pupuk bunga buatan Ibu, tanamanmu pasti suka.'],
          reward: { hearts: 1, item: { id: 'pupuk', qty: 2 } } }
      ] },
    { npc: 'dimas', name: 'Dimas', title: 'Alat Kakek yang Hilang',
      intro: ['Raka! Cangkul cadanganku hilang, terakhir kupakai dekat gudang kebun Kakek. Tolong carikan, nanti kubuatkan gembor yang lebih besar.'],
      post: ['Palu Kakek sudah di tanganmu. Kalau alatmu rusak, bawa saja ke bengkelku.'],
      stages: [
        { objective: 'Cari cangkul cadangan Dimas dekat gudang kebun, lalu kembalikan ke Dimas.', type: 'points',
          points: [{ x: -9.7, z: 1.2, label: 'Ambil cangkul cadangan Dimas' }],
          progress: ['Terakhir di sekitar gudang, Raka. Cangkulnya bergagang merah, gampang dikenali.'],
          done: ['Ketemu! Ini Palu Kakek yang dulu dipakai memecah batu. Sekarang milikmu, Raka. Palu ini lambat tapi pukulannya besar.'],
          reward: { hearts: 1, item: { id: 'palu', qty: 1 } } }
      ] },
    { npc: 'putri', name: 'Putri', title: 'Sesi Foto Kampung',
      intro: ['Hai Raka, aku lagi bikin album foto kampung. Tolong ambilkan foto tiga tempat: pohon rambutan, kolam ikan, dan taman bunga.'],
      post: ['Album fotoku jadi! Foto pohon rambutanmu yang paling banyak disukai warga.'],
      stages: [
        { objective: 'Foto 3 titik: pohon rambutan, kolam ikan, dan taman bunga, lalu kembali ke Putri.', type: 'points',
          points: [
            { x: 1.6, z: -1.2, label: 'Foto pohon rambutan' },
            { x: 5.9, z: -4.6, label: 'Foto kolam ikan' },
            { x: 8.2, z: 4.3, label: 'Foto taman bunga' }
          ],
          progress: ['Tiga titik ya: pohon rambutan, kolam, taman bunga. Cahaya pagi paling bagus, Raka.'],
          done: ['Wah, hasil fotomu bagus semua! Ini upah untuk fotografer kampung kita.'],
          reward: { hearts: 1, money: 5000 } }
      ] },
    { npc: 'bima', name: 'Bima', title: 'Layangan Tersangkut',
      intro: ['Kak Raka! Layanganku tersangkut dekat pohon rambutan Kakek. Tolong ambilkan sebelum sore ya, Kak!'],
      post: ['Layangan Bima terbang lagi! Ayo main petak umpet di taman, Kak. Bima sembunyi, Kakak cari!'],
      stages: [
        { objective: 'Ambil layangan Bima dekat pohon rambutan dan kembalikan sebelum jam 17.00.', type: 'points', beforeHour: 17,
          points: [{ x: 2.4, z: -3.6, label: 'Ambil layangan Bima' }],
          progress: ['Layangannya di dahan dekat pohon rambutan, Kak. Sebelum sore ya, nanti Ibu marah.'],
          done: ['Layangan Bima kembali! Makasih Kak Raka, Kakak memang pahlawan kampung!'],
          reward: { hearts: 1, money: 2000 } }
      ] },
    { npc: 'sari', name: 'Sari', title: 'Boneka Hilang',
      intro: ['Kak Raka, boneka Sari hilang di taman. Terakhir Sari main dekat bangku taman. Tolong carikan ya, Kak.'],
      post: ['Boneka Sari sudah pulang. Ini gambar buatan Sari untuk Kakak, ada stiker bunganya!'],
      stages: [
        { objective: 'Cari boneka Sari dekat bangku Taman Kampung, lalu kembalikan ke Sari.', type: 'points',
          points: [{ x: -2.35, z: 31.7, label: 'Ambil boneka Sari' }],
          progress: ['Bonekanya pakai baju pink, Kak. Di sekitar bangku taman kemarin.'],
          done: ['Boneka Sari! Makasih Kak Raka. Ini stiker bunga untuk Kakak.'],
          reward: { hearts: 1, item: { id: 'bunga', qty: 1 } } }
      ] },
    { npc: 'clara', name: 'Bu Clara', title: 'Jamuan Bu Clara',
      intro: ['Halo Raka, Ibu mau mengadakan jamuan kecil untuk warga. Tolong rawat ternakmu baik-baik supaya hasil ternak untuk jamuan segar: beri pakan atau pungut hasilnya tiga kali.'],
      post: ['Jamuan kemarin hangat sekali, Kevin sampai mau duduk semeja denganmu. Terima kasih, Raka.'],
      stages: [
        { objective: 'Rawat ternak 3 kali (beri pakan atau pungut hasil) untuk jamuan Bu Clara, lalu lapor ke Bu Clara.', type: 'animalCare', need: 3,
          progress: ['Tiga kali rawat ternak ya, Raka. Hasil yang segar membuat jamuan Ibu istimewa.'],
          done: ['Sempurna. Ini makanan mewah dari dapur Ibu untukmu, makan selagi hangat.'],
          reward: { hearts: 1, stamina: 100, money: 5000 } }
      ] },
    { npc: 'jaya', name: 'Pak Jaya', title: 'Stok Toko Kelontong',
      intro: ['Raka, stok sayur di toko Bapak kosong. Antarkan lima ikat kangkung dari kebunmu, setelah itu harga jual panenmu Bapak naikkan.'],
      post: ['Kangkung kebun Kakek Tono sekarang jadi andalan toko Bapak. Harga bagus untukmu selalu.'],
      stages: [
        { objective: 'Antarkan 5 Kangkung ke Pak Jaya di Toko Kelontong.', type: 'turnin', items: { kangkung: 5 },
          progress: ['Lima ikat ya, Raka. Pelanggan sudah menanyakan kangkung segar dari kemarin.'],
          done: ['Nah, stok aman. Mulai sekarang kangkungmu Bapak beli lebih mahal di kotak penjualan.'],
          reward: { hearts: 1, money: 5000 } }
      ] },
    { npc: 'herman', name: 'Cak Herman', title: 'Antar Makanan Malam',
      intro: ['Raka, Cak Herman jaga warung semalaman, perut bunyi terus. Ambilkan makanan dari Warteg Bu Yuni, antarkan ke sini sebelum jam 22.00 ya.'],
      post: ['Warung Madura buka 24 jam, Raka. Butuh apa tengah malam, Cak Herman ada.'],
      stages: [
        { objective: 'Ambil makanan dari Bu Yuni di Warteg Bahari untuk Cak Herman.', type: 'talkTo', target: 'yuni',
          targetLines: ['Oh, makanan untuk Cak Herman? Sudah Bu Yuni siapkan, masih hangat. Antarkan cepat ya, Raka.'],
          progress: ['Makanannya di Warteg Bu Yuni, Raka. Bilang saja untuk Cak Herman.'],
          done: ['Sudah dapat makanannya? Bagus, langsung antarkan ke Cak Herman sebelum jam 22.00.'],
          reward: {} },
        { objective: 'Antarkan makanan Warteg ke Cak Herman di Warung Madura sebelum jam 22.00.', type: 'return', beforeHour: 22,
          progress: ['Cak Herman menunggu di Warung Madura, Raka. Jangan sampai dingin makanannya.'],
          done: ['Alhamdulillah, nasi hangat! Ini upah antar untukmu, Raka.'],
          reward: { hearts: 1, money: 4000 } }
      ] },
    { npc: 'yuni', name: 'Bu Yuni', title: 'Kangkung Pagi Warteg',
      intro: ['Raka, warteg Bu Yuni butuh sawi segar untuk menu pagi. Panen tiga sawi dari kebunmu sebelum jam 10.00 ya, Nak.'],
      post: ['Tumis kangkung warteg sekarang pakai kangkung kebunmu. Pelanggan bilang rasanya beda, lebih segar.'],
      stages: [
        { objective: 'Panen 3 Sawi untuk Bu Yuni di Warteg Bahari sebelum jam 10.00, lalu lapor ke Bu Yuni.', type: 'harvestCrop', crop: 'sawi', need: 3, beforeHour: 10,
          progress: ['Tiga sawi sebelum jam sepuluh ya, Raka. Menu pagi tidak bisa menunggu.'],
          done: ['Pas sekali, masih segar berembun. Ini upahnya, sekalian makan di sini kapan-kapan.'],
          reward: { hearts: 1, money: 6000 } }
      ] },
    { npc: 'slamet', name: 'Mas Slamet', title: 'Sayur untuk Bakso',
      intro: ['Raka, bakso Mas Slamet butuh tomat segar untuk sambalnya. Antarkan tiga tomat dari kebunmu, nanti Mas traktir bakso.'],
      post: ['Bakso plus kangkung kebunmu, kombinasi juara. Mampir lagi ya, Raka.'],
      stages: [
        { objective: 'Antarkan 3 Tomat ke Mas Slamet di Warung Bakso.', type: 'turnin', items: { tomat: 3 },
          progress: ['Tiga tomat ya. Kuah baksonya sudah mendidih, tinggal sambalnya.'],
          done: ['Mantap! Ini bakso traktiran Mas Slamet, makan sampai habis ya.'],
          reward: { hearts: 1, stamina: 60, money: 3000 } }
      ] },
    { npc: 'rina', name: 'Rina', title: 'Paket Jatuh di Indomaret',
      intro: ['Kak Raka, tiga paket jatuh di lorong Indomaret dan raknya berantakan. Tolong ambilkan tiga paket itu, nanti Rina susun raknya.'],
      post: ['Rak Indomaret sekarang rapi. Promo camilan minggu ini jangan sampai kelewatan ya, Kak.'],
      stages: [
        { objective: 'Ambil 3 paket yang jatuh di dalam Indomaret, lalu lapor ke Rina.', type: 'points',
          points: [
            { x: 109.4, z: 0.7, label: 'Ambil paket jatuh di Indomaret' },
            { x: 112, z: 0.7, label: 'Ambil paket jatuh di Indomaret' },
            { x: 114.6, z: 0.7, label: 'Ambil paket jatuh di Indomaret' }
          ],
          progress: ['Paketnya di tiga lorong rak, Kak. Hati-hati, isinya camilan semua.'],
          done: ['Tiga paket lengkap! Makasih Kak Raka, ini jajanan untuk Kakak.'],
          reward: { hearts: 1, stamina: 40, money: 3000 } }
      ] },
    { npc: 'fajar', name: 'Fajar', title: 'Kurir Alfamart',
      intro: ['Kak Raka, paket Fajar direbut anak buah di Rawa Lendir. Tolong kalahkan dua anak buah di bagian luar rawa supaya jalur kurir aman lagi.'],
      post: ['Kurir Alfamart sekarang tepat waktu terus, berkat bantuan Kak Raka kemarin.'],
      stages: [
        { objective: 'Kalahkan 2 anak buah di bagian luar Rawa Lendir, lalu lapor ke Fajar di Alfamart.', type: 'defeatMinions', region: 'rawa', need: 2,
          progress: ['Dua anak buah di luar Rawa Lendir ya, Kak. Jalur kurir harus aman lagi.'],
          done: ['Jalur kurir aman lagi! Ini upah untuk Kak Raka.'],
          reward: { hearts: 1, money: 5000 } }
      ] },
    { npc: 'maya', name: 'Maya', title: 'Obat untuk Nenek',
      intro: ['Raka, stok obat Nenek Aminah habis. Beli satu obat di sini, lalu antarkan ke Nenek di teras rumah Kakek ya.'],
      post: ['Nenek Aminah sekarang sehat terus. Apotek Kita siap kapan kamu butuh obat atau vitamin.'],
      stages: [
        { objective: 'Belikan 1 Obat dari Apotek Kita (Maya), lalu antarkan ke Nenek Aminah.', type: 'talkTo', target: 'nenek', items: { obat: 1 }, shop: 'maya',
          targetLines: ['Oh, obat dari Maya? Terima kasih, Raka. Nenek memang sudah kehabisan. Sampaikan salam Nenek untuk Maya ya.'],
          progress: ['Obatnya bisa dibeli di sini, Raka. Setelah itu antarkan ke Nenek Aminah di kebun.'],
          done: ['Sudah sampai ke Nenek? Bagus. Ini vitamin untukmu, jaga kesehatan juga ya.'],
          reward: { hearts: 1, stamina: 50 } }
      ] },
    { npc: 'ardi', name: 'Ardi', title: 'Bunga untuk Barbershop',
      intro: ['Raka, bunga segar itu kesukaan Ardi untuk vas barbershop. Berikan dua bunga, setelah itu potong rambutmu gratis selamanya.'],
      post: ['Mau ganti warna rambut lagi, Raka? Duduk saja, Ardi yang atur gayanya.'],
      stages: [
        { objective: 'Beri hadiah kesukaan Ardi: 2 Bunga untuk vas Barbershop.', type: 'gift', items: { bunga: 2 },
          progress: ['Dua bunga saja, Raka. Biar pelanggan betah menunggu giliran.'],
          done: ['Vasnya cantik sekarang. Janji Ardi: potong dan ganti warna rambutmu gratis, kapan saja mampir.'],
          reward: { hearts: 1 } }
      ] },
    { npc: 'dewi', name: 'Dewi', title: 'Antar Cucian',
      intro: ['Kak Raka, cucian pelanggan menumpuk. Tolong antarkan ke Rumah Warga dan Rumah Sultan, Dewi bayar jasa antarnya.'],
      post: ['Laundry Express sekarang antar-jemputnya cepat. Baju berkebun Kakak bawa saja ke sini.'],
      stages: [
        { objective: 'Antarkan cucian Dewi ke Rumah Warga dan Rumah Sultan, lalu kembali ke Dewi.', type: 'points',
          points: [
            { x: -10.9, z: 22.6, label: 'Taruh cucian di Rumah Warga' },
            { x: 14.6, z: 25.2, label: 'Taruh cucian di Rumah Sultan' }
          ],
          progress: ['Dua alamat ya, Kak: Rumah Warga di barat taman dan Rumah Sultan di timur taman.'],
          done: ['Dua-duanya sampai, wangi semua. Ini jasa antarnya, Kak Raka.'],
          reward: { hearts: 1, money: 6000 } }
      ] },
    { npc: 'riko', name: 'Mas Riko', title: 'Cek Sinyal Kampung',
      intro: ['Raka, Mas Riko mau memetakan sinyal kampung. Kristal Mata dari Gua Mata Satu bisa jadi penguat sinyal; kumpulkan satu untuk Mas Riko.'],
      post: ['Peta sinyal kampung selesai. Tanya Mas Riko kapan saja untuk info cuaca akurat dan kabar orang tuamu.'],
      stages: [
        { objective: 'Kumpulkan 1 Kristal Mata dari Gua Mata Satu untuk penguat sinyal Mas Riko, lalu serahkan ke Mas Riko.', type: 'collect', items: { 'kristal-mata': 1 },
          progress: ['Satu Kristal Mata dari Gua Mata Satu ya, Raka. Kristalnya memantulkan sinyal dengan baik.'],
          done: ['Kristalnya sempurna! Mulai sekarang info cuaca Mas Riko akurat untukmu, plus ada pesan dari orang tuamu nanti.'],
          reward: { hearts: 1, money: 4000 } }
      ] }
  ];
  var QUEST_BY_NPC = {};
  QUESTS.forEach(function (q) { QUEST_BY_NPC[q.npc] = q; });
  /* Tabel hadiah wajib: setiap tahap misi punya imbalan konkret.
     Tahap terakhir juga memberi +2 hati pemberi misi. */
  var QUEST_REWARD_TABLE = {
    kakek: [{ money: 3000 }, { items: [{ id: 'pupuk', qty: 3 }] },
      { money: 10000, unlock: 'kemajuan pohon rambutan' }],
    nadia: [{ items: [{ id: 'bibit-bunga', qty: 5 }] }, { money: 4000 },
      { money: 8000, unlock: 'ayunan masa kecil diperbaiki' }],
    kevin: [{ money: 5000 }, { items: [{ id: 'bibit-kangkung', qty: 10 }] }, { money: 7500 }],
    nenek: [{ money: 1500 }, { items: [{ id: 'makanan-rumahan', qty: 2 }] }],
    budi: [{ money: 10000, unlock: 'izin perluasan petak terbuka' }],
    ratna: [{ money: 2000, items: [{ id: 'pupuk-bunga', qty: 3 }] }],
    dimas: [{ money: 2000, items: [{ id: 'palu', qty: 1 }] }],
    putri: [{ money: 3000, items: [{ id: 'bingkai-foto', qty: 1 }] }],
    bima: [{ money: 1000, items: [{ id: 'layangan-koleksi', qty: 1 }] }],
    sari: [{ items: [{ id: 'stiker-bunga', qty: 1 }, { id: 'bunga', qty: 2 }] }],
    hendra: [{ money: 15000, unlock: 'harga jual premium terbuka' }],
    clara: [{ money: 5000, items: [{ id: 'makanan-mewah', qty: 2 }] }],
    jaya: [{ money: 4000, unlock: 'harga jual Kangkung di Kelontong naik menjadi Rp1.800' }],
    herman: [{ items: [{ id: 'kopi', qty: 2 }] }, { money: 3000 }],
    yuni: [{ money: 2000, items: [{ id: 'nasi-rames', qty: 2 }] }],
    slamet: [{ money: 2000, items: [{ id: 'bakso', qty: 2 }] }],
    rina: [{ money: 1500, items: [{ id: 'susu', qty: 2 }, { id: 'permen', qty: 3 }] }],
    fajar: [{ money: 4000 }],
    maya: [{ money: 2500, items: [{ id: 'vitamin', qty: 2 }] }],
    ardi: [{ money: 2000, unlock: 'ganti gaya/warna rambut terbuka' }],
    dewi: [{ money: 7000, unlock: 'upah Rp3.500 per rumah untuk dua rumah' }],
    riko: [{ items: [{ id: 'pulsa', qty: 1 }], unlock: 'info cuaca akurat terbuka' }]
  };
  QUESTS.forEach(function (def) {
    if (def.npc === 'kakek') return; /* hadiah 28 tahap ada di MAIN_STAGES */
    var rewards = QUEST_REWARD_TABLE[def.npc] || [];
    def.stages.forEach(function (stage, i) { stage.reward = rewards[i] || { money: 1000 }; });
  });
  function questRewardText(def, stageIndex) {
    var reward = def.stages[stageIndex].reward || {};
    var parts = [];
    if (reward.money) parts.push(formatRp(reward.money));
    (reward.items || []).forEach(function (it) {
      parts.push(ITEM_NAMES[it.id] + ' x' + it.qty);
    });
    if (reward.unlock) parts.push(reward.unlock);
    if (stageIndex >= def.stages.length - 1) parts.push('+2 hati ' + def.name);
    return parts.join(' + ');
  }
  var MAIN_QUEST_NPCS = { kakek: true };
  function questCategory(npcId) {
    if (npcId === 'maya') {
      var main = state.quests.kakek;
      if (main && main.stage === 22 && main.status !== 'done') return 'main';
      return 'side';
    }
    return MAIN_QUEST_NPCS[npcId] ? 'main' : 'side';
  }
  function seasonIndex() {
    return state.day <= 30 ? 0 : state.day <= 60 ? 1 : state.day <= 90 ? 2 : 3;
  }
  function animalProductCount() {
    return ['telur-ayam', 'telur-bebek', 'susu-kambing', 'susu-sapi']
      .reduce(function (sum, id) { return sum + itemQty(id); }, 0);
  }
  /* Misi Biasa terbuka bertahap mengikuti bab Misi Utama (Ujian Warisan):
     kelompok Bab 1 terbuka sejak awal, Bab 2 setelah cerita masuk Bab 2,
     dan seterusnya. Misi yang sudah aktif/selesai tidak pernah dikunci. */
  var SIDE_QUEST_CHAPTER = {
    nenek: 0, ratna: 0, bima: 0, sari: 0,
    dimas: 1, putri: 1, jaya: 1, yuni: 1,
    clara: 2, herman: 2, slamet: 2, rina: 2,
    fajar: 3, maya: 3, ardi: 3, dewi: 3, riko: 3
  };
  function mainChapterReached() {
    var main = state.quests.kakek;
    if (!main) return 0;
    if (main.status === 'done') return 3;
    var st = MAIN_STAGES[Math.min(main.stage, MAIN_STAGES.length - 1)];
    return st ? (st.chapter || 0) : 0;
  }
  function sideQuestLocked(npcId) {
    var chapter = SIDE_QUEST_CHAPTER[npcId];
    if (typeof chapter !== 'number') return false;
    var q = state.quests[npcId];
    if (q && (q.status === 'active' || q.status === 'done')) return false;
    return chapter > mainChapterReached();
  }
  function sideQuestLockReason(npcId) {
    var chapter = SIDE_QUEST_CHAPTER[npcId] || 0;
    return 'Terkunci — selesaikan ' + MAIN_CHAPTERS[chapter - 1] +
      ' pada Misi Utama untuk membuka misi Bab ' + (chapter + 1) + ' ini.';
  }
  function questCategoryLabel(category) {
    return category === 'main' ? 'Misi Utama' : 'Misi Biasa';
  }
  function questState(npcId) {
    if (!state.quests[npcId]) {
      state.quests[npcId] = { category: questCategory(npcId), stage: 0, status: 'available', progress: 0, flags: {}, acceptedDay: 0 };
    }
    state.quests[npcId].category = questCategory(npcId);
    return state.quests[npcId];
  }
  function questStage(def, q) {
    return def.stages[Math.min(q.stage, def.stages.length - 1)];
  }
  function stageCompletable(def, q) {
    var st = questStage(def, q);
    if (st.beforeHour && state.minutes >= st.beforeHour * 60) return false;
    if (st.type === 'turnin') {
      return Object.keys(st.items).every(function (id) { return itemQty(id) >= st.items[id]; });
    }
    if (st.type === 'harvestTotal') return state.harvested >= st.need;
    if (st.type === 'harvestDelta') return state.harvested - (q.flags.base || 0) >= st.need;
    if (st.type === 'points') {
      return st.points.every(function (_p, i) { return q.flags['p' + q.stage + '_' + i]; });
    }
    if (st.type === 'actionCount') return q.progress >= st.need;
    if (st.type === 'talkMany') {
      return st.targets.every(function (id) { return q.flags['talk_' + id]; });
    }
    if (st.type === 'region') return regionState(st.region).status === 'pulih';
    if (st.type === 'regions') return recoveredRegionCount() >= st.need;
    if (st.type === 'harvestSales') {
      return state.harvested >= st.need && (state.salesTotal || 0) >= st.salesNeed;
    }
    if (st.type === 'festival') {
      return Object.keys(st.items).every(function (id) { return itemQty(id) >= st.items[id]; }) &&
        animalProductCount() >= st.animalNeed;
    }
    if (st.type === 'harvestCrop' || st.type === 'defeatMinions' || st.type === 'animalCare') {
      return q.progress >= st.need;
    }
    if (st.type === 'collect' || st.type === 'gift') {
      return Object.keys(st.items).every(function (id) { return itemQty(id) >= st.items[id]; });
    }
    if (st.type === 'buyFor') {
      return !!q.flags['bought_' + st.shop + '_' + st.item] && itemQty(st.item) >= (st.qty || 1);
    }
    if (st.type === 'waitDays') return state.day - q.acceptedDay >= st.need;
    if (st.type === 'waitDay') return state.day > q.acceptedDay;
    if (st.type === 'return') return true;
    return false; /* talkTo selesai lewat dialog target */
  }
  function stageProgressText(def, q) {
    var st = questStage(def, q);
    if (q.status === 'done') return 'Selesai';
    if ((q.status === 'available' || q.status === 'offered') &&
        typeof st.season === 'number' && seasonIndex() < st.season) {
      return 'Terkunci sampai musim ' + MAIN_SEASONS[st.season] + '.';
    }
    if (q.status === 'available' || q.status === 'offered') return 'Ditawarkan. Bicara dengan ' + def.name + ' lalu jawab Siap, aku bantu.';
    var parts = [];
    if (st.type === 'turnin') {
      Object.keys(st.items).forEach(function (id) {
        parts.push(ITEM_NAMES[id] + ' ' + Math.min(itemQty(id), st.items[id]) + '/' + st.items[id]);
      });
    } else if (st.type === 'harvestTotal') {
      parts.push('Panen total ' + Math.min(state.harvested, st.need) + '/' + st.need);
    } else if (st.type === 'harvestDelta') {
      parts.push('Panen ' + Math.min(Math.max(state.harvested - (q.flags.base || 0), 0), st.need) + '/' + st.need);
    } else if (st.type === 'points') {
      var doneCount = st.points.filter(function (_p, i) { return q.flags['p' + q.stage + '_' + i]; }).length;
      parts.push('Titik ' + doneCount + '/' + st.points.length);
    } else if (st.type === 'actionCount') {
      parts.push('Kemajuan ' + Math.min(q.progress, st.need) + '/' + st.need);
    } else if (st.type === 'talkMany') {
      parts.push('Warga disapa ' + st.targets.filter(function (id) { return q.flags['talk_' + id]; }).length + '/' + st.targets.length);
    } else if (st.type === 'region') {
      parts.push(regionState(st.region).status === 'pulih' ? 'Wilayah pulih' : 'Wilayah belum pulih');
    } else if (st.type === 'regions') {
      parts.push('Wilayah pulih ' + recoveredRegionCount() + '/' + st.need);
    } else if (st.type === 'harvestSales') {
      parts.push('Panen total ' + Math.min(state.harvested, st.need) + '/' + st.need);
      parts.push('Penjualan ' + formatRp(Math.min(state.salesTotal || 0, st.salesNeed)) + '/' + formatRp(st.salesNeed));
    } else if (st.type === 'festival') {
      Object.keys(st.items).forEach(function (id) {
        parts.push(ITEM_NAMES[id] + ' ' + Math.min(itemQty(id), st.items[id]) + '/' + st.items[id]);
      });
      parts.push('Hasil ternak ' + Math.min(animalProductCount(), st.animalNeed) + '/' + st.animalNeed);
    } else if (st.type === 'harvestCrop') {
      parts.push('Panen ' + cropDef(st.crop).name + ' ' + Math.min(q.progress, st.need) + '/' + st.need);
    } else if (st.type === 'defeatMinions') {
      parts.push('Anak buah dikalahkan ' + Math.min(q.progress, st.need) + '/' + st.need);
    } else if (st.type === 'animalCare') {
      parts.push('Rawat ternak ' + Math.min(q.progress, st.need) + '/' + st.need);
    } else if (st.type === 'collect' || st.type === 'gift') {
      Object.keys(st.items).forEach(function (id) {
        parts.push(ITEM_NAMES[id] + ' ' + Math.min(itemQty(id), st.items[id]) + '/' + st.items[id]);
      });
    } else if (st.type === 'buyFor') {
      parts.push(q.flags['bought_' + st.shop + '_' + st.item]
        ? ITEM_NAMES[st.item] + ' sudah dibeli, antarkan ke ' + def.name
        : 'Beli ' + ITEM_NAMES[st.item] + ' di ' + (SHOP_COMMERCE[st.shop] ? SHOP_COMMERCE[st.shop].shopName : st.shop));
    } else if (st.type === 'waitDays') {
      parts.push('Hari merawat kebun ' + Math.min(Math.max(state.day - q.acceptedDay, 0), st.need) + '/' + st.need);
    }
    if (st.beforeHour) parts.push('sebelum jam ' + st.beforeHour + '.00');
    return parts.join(' · ');
  }
  /* Misi harian papan: jenis tujuan bergantian mengikuti hari dan
     bab aktif (antar, panen jenis tertentu, kumpulkan sumber daya,
     kalahkan anak buah, rawat ternak, sampaikan pesan, belikan
     barang, beri hadiah kesukaan warga). */
  var DAILY_TEMPLATES = [
    { chapter: 0, type: 'harvestCrop', crop: 'kangkung', need: 2, reward: 2000,
      objective: 'Panen 2 Kangkung hari ini, lalu lapor ke Papan Pengumuman di Taman Kampung.' },
    { chapter: 0, type: 'harvestCrop', crop: 'bayam', need: 2, reward: 2000,
      objective: 'Panen 2 Bayam hari ini, lalu lapor ke Papan Pengumuman di Taman Kampung.' },
    { chapter: 0, type: 'turnin', items: { bunga: 2 }, reward: 2000,
      objective: 'Antarkan 2 Bunga ke Papan Pengumuman untuk hiasan taman kampung.' },
    { chapter: 0, type: 'talkTo', target: 'nadia', reward: 2000,
      objective: 'Sampaikan pesan papan kampung ke Nadia, lalu lapor kembali ke Papan Pengumuman.' },
    { chapter: 0, type: 'buyFor', item: 'bibit-sawi', shop: 'jaya', qty: 1, reward: 2500,
      objective: 'Belikan 1 Bibit Sawi dari Toko Kelontong untuk kebun kampung, lalu serahkan ke Papan Pengumuman.' },
    { chapter: 1, type: 'collect', items: { 'gel-slime': 1 }, reward: 3000,
      objective: 'Kumpulkan 1 Gel Slime dari Rawa Lendir, lalu serahkan ke Papan Pengumuman.' },
    { chapter: 1, type: 'defeatMinions', region: 'rawa', need: 2, reward: 3000,
      objective: 'Kalahkan 2 anak buah di bagian luar Rawa Lendir, lalu lapor ke Papan Pengumuman.' },
    { chapter: 1, type: 'animalCare', need: 2, reward: 3000,
      objective: 'Rawat ternak 2 kali (beri pakan atau pungut hasilnya) di kandang, lalu lapor ke Papan Pengumuman.' },
    { chapter: 1, type: 'harvestCrop', crop: 'sawi', need: 2, reward: 3000,
      objective: 'Panen 2 Sawi hari ini, lalu lapor ke Papan Pengumuman di Taman Kampung.' },
    { chapter: 2, type: 'collect', items: { 'kristal-mata': 1 }, reward: 4000,
      objective: 'Kumpulkan 1 Kristal Mata dari Gua Mata Satu, lalu serahkan ke Papan Pengumuman.' },
    { chapter: 2, type: 'defeatMinions', region: 'gua-mata', need: 2, reward: 4000,
      objective: 'Kalahkan 2 anak buah di bagian luar Gua Mata Satu, lalu lapor ke Papan Pengumuman.' },
    { chapter: 2, type: 'harvestCrop', crop: 'tomat', need: 2, reward: 4000,
      objective: 'Panen 2 Tomat hari ini, lalu lapor ke Papan Pengumuman di Taman Kampung.' },
    { chapter: 2, type: 'buyFor', item: 'obat', shop: 'maya', qty: 1, reward: 4500,
      objective: 'Belikan 1 Obat dari Apotek Kita untuk persediaan kampung, lalu serahkan ke Papan Pengumuman.' },
    { chapter: 3, type: 'collect', items: { 'bara-abadi': 1 }, reward: 5000,
      objective: 'Kumpulkan 1 Bara Abadi dari Kawah Tanah Merah, lalu serahkan ke Papan Pengumuman.' },
    { chapter: 3, type: 'defeatMinions', region: 'kawah', need: 2, reward: 5000,
      objective: 'Kalahkan 2 anak buah di bagian luar Kawah Tanah Merah, lalu lapor ke Papan Pengumuman.' },
    { chapter: 3, type: 'harvestCrop', crop: 'labu', need: 1, reward: 5000,
      objective: 'Panen 1 Labu hari ini, lalu lapor ke Papan Pengumuman di Taman Kampung.' },
    { chapter: 3, type: 'animalCare', need: 3, reward: 5000,
      objective: 'Rawat ternak 3 kali (beri pakan atau pungut hasilnya) di kandang, lalu lapor ke Papan Pengumuman.' }
  ];
  function dailyTemplate() {
    var chapter = mainChapterReached();
    var pool = DAILY_TEMPLATES.filter(function (t) { return t.chapter <= chapter; });
    var idx = Math.abs(state.day * 7 + chapter * 3) % pool.length;
    return pool[idx];
  }
  function dailyStage() {
    var q = questState('papan-harian');
    var tpl = typeof q.flags.tpl === 'number' && DAILY_TEMPLATES[q.flags.tpl]
      ? DAILY_TEMPLATES[q.flags.tpl] : dailyTemplate();
    return tpl;
  }
  function dailyCompletable() {
    var q = dailyQuestState();
    if (q.status !== 'active') return false;
    var tpl = dailyStage();
    if (tpl.type === 'harvestCrop' || tpl.type === 'defeatMinions' || tpl.type === 'animalCare') {
      return q.progress >= tpl.need;
    }
    if (tpl.type === 'turnin' || tpl.type === 'collect') {
      return Object.keys(tpl.items).every(function (id) { return itemQty(id) >= tpl.items[id]; });
    }
    if (tpl.type === 'buyFor') {
      return !!q.flags['bought_' + tpl.shop + '_' + tpl.item] && itemQty(tpl.item) >= (tpl.qty || 1);
    }
    if (tpl.type === 'talkTo') return !!q.flags.talked;
    return false;
  }
  function dailyProgressText() {
    var q = dailyQuestState();
    var tpl = dailyStage();
    if (q.status === 'done') return 'Selesai hari ini';
    if (q.status !== 'active') return 'Belum diambil. Baca Papan Pengumuman.';
    if (tpl.type === 'harvestCrop') return 'Panen ' + cropDef(tpl.crop).name + ' ' + Math.min(q.progress, tpl.need) + '/' + tpl.need;
    if (tpl.type === 'defeatMinions') return 'Anak buah dikalahkan ' + Math.min(q.progress, tpl.need) + '/' + tpl.need;
    if (tpl.type === 'animalCare') return 'Rawat ternak ' + Math.min(q.progress, tpl.need) + '/' + tpl.need;
    if (tpl.type === 'turnin' || tpl.type === 'collect') {
      return Object.keys(tpl.items).map(function (id) {
        return ITEM_NAMES[id] + ' ' + Math.min(itemQty(id), tpl.items[id]) + '/' + tpl.items[id];
      }).join(' · ');
    }
    if (tpl.type === 'buyFor') {
      return q.flags['bought_' + tpl.shop + '_' + tpl.item]
        ? ITEM_NAMES[tpl.item] + ' sudah dibeli, serahkan ke papan'
        : 'Beli ' + ITEM_NAMES[tpl.item] + ' di ' + SHOP_COMMERCE[tpl.shop].shopName;
    }
    if (tpl.type === 'talkTo') return q.flags.talked ? 'Pesan tersampaikan, lapor ke papan' : 'Bicara dengan Nadia';
    return '';
  }
  function dailyQuestState() {
    var q = questState('papan-harian');
    if (q.flags.day !== state.day) {
      q.status = 'available';
      q.stage = 0;
      q.progress = 0;
      q.acceptedDay = 0;
      q.flags = { day: state.day, tpl: DAILY_TEMPLATES.indexOf(dailyTemplate()) };
    }
    return q;
  }
  function npcById(id) {
    var found = null;
    NPCS.concat(EXTRA_TALK).forEach(function (npc) { if (npc.id === id) found = npc; });
    return found;
  }
  function questGiverInfo(npcId) {
    if (npcId === 'papan-harian') {
      return { map: 'Kampung Tengah', dist: Math.round(Math.hypot(player.x - 2.4, player.z - 19.6)) };
    }
    if (npcId.indexOf('wilayah-') === 0) {
      var def = REGION_BY_ID[npcId.slice(8)];
      return def ? { map: def.name, dist: Math.round(Math.hypot(player.x - def.cx, player.z)) }
        : { map: '', dist: 0 };
    }
    var npc = npcById(npcId);
    if (!npc) return { map: '', dist: 0 };
    return {
      map: mapName(npcMapId(npc)),
      dist: Math.round(Math.hypot(player.x - npc.pos.x, player.z - npc.pos.z))
    };
  }
  function rewardCards(reward, npcId) {
    var cards = [];
    if (reward && reward.money) cards.push({ label: 'Uang', amount: formatRp(reward.money) });
    ((reward && reward.items) || []).forEach(function (it) {
      cards.push({ label: ITEM_NAMES[it.id] || it.id, amount: 'x' + it.qty });
    });
    cards.push({ label: 'Hati pertemanan', amount: '+2' });
    cards.push({
      label: 'XP ' + (npcId === 'kakek' ? 'Bertani' : 'Komunikasi'), amount: '+30'
    });
    return cards;
  }
  function questKindLabel(st) {
    if (!st) return 'Misi';
    var labels = {
      turnin: 'Antar Barang', harvestCrop: 'Panen Tanaman', harvestTotal: 'Panen Tanaman',
      harvestDelta: 'Panen Tanaman', harvestSales: 'Panen & Jual', collect: 'Kumpulkan Sumber Daya',
      defeatMinions: 'Kalahkan Anak Buah', animalCare: 'Rawat Ternak', talkTo: 'Sampaikan Pesan',
      talkMany: 'Sampaikan Pesan', buyFor: 'Belikan Barang', gift: 'Beri Hadiah Kesukaan',
      points: 'Jelajahi Titik', region: 'Pulihkan Wilayah', regions: 'Pulihkan Wilayah',
      actionCount: 'Rawat Pohon', festival: 'Kumpulkan untuk Festival',
      waitDay: 'Kembali Besok', waitDays: 'Rawat Kebun', return: 'Lapor Kembali'
    };
    if (st.type === 'talkTo' && st.shop) return 'Belikan Barang';
    return labels[st.type] || 'Misi';
  }
  function questSummary() {
    if (typeof QUESTS === 'undefined') return [];
    var summaries = QUESTS.map(function (def) {
      var q = questState(def.npc);
      var st = questStage(def, q);
      var stageIndex = Math.min(q.stage, def.stages.length - 1);
      var locked = sideQuestLocked(def.npc);
      var giver = questGiverInfo(def.npc);
      return {
        npc: def.npc, category: questCategory(def.npc), name: def.name, title: def.title, status: q.status,
        giverMap: giver.map, distanceM: giver.dist,
        description: (st.intro || []).join(' '),
        rewardCards: rewardCards(st.reward, def.npc),
        locked: locked, lockReason: locked ? sideQuestLockReason(def.npc) : undefined,
        tracked: trackedQuestId === def.npc,
        chapter: def.npc === 'kakek' ? MAIN_CHAPTERS[st.chapter || 0] : undefined,
        stages: def.npc === 'kakek' ? def.stages.map(function (stage, i) {
          return {
            title: (i + 1) + '. ' + stage.title,
            chapter: MAIN_CHAPTERS[stage.chapter || 0],
            status: q.status === 'done' || i < q.stage ? 'done'
              : i === q.stage && q.status === 'active' ? 'active' : 'locked'
          };
        }) : undefined,
        stage: q.stage + 1, totalStages: def.stages.length,
        objective: q.status === 'done' ? 'Misi selesai. Terima kasih sudah membantu ' + def.name + '.'
          : def.npc === 'kakek' ? MAIN_CHAPTERS[st.chapter || 0] + ' · Tahap ' + (q.stage + 1) + '/28 ' + st.title + ': ' + st.objective
          : st.objective,
        progress: stageProgressText(def, q),
        kindLabel: questKindLabel(st),
        reward: questRewardText(def, stageIndex)
      };
    });
    var daily = dailyQuestState();
    var dtpl = dailyStage();
    summaries.push({
      npc: 'papan-harian', category: 'daily', name: 'Papan Pengumuman', title: 'Misi Harian Papan Pengumuman',
      giverMap: 'Kampung Tengah',
      distanceM: Math.round(Math.hypot(player.x - 2.4, player.z - 19.6)),
      description: 'Papan pengumuman kampung meminta bantuan hari ini: ' + dtpl.objective,
      rewardCards: [{ label: 'Uang', amount: formatRp(dtpl.reward) }],
      locked: false, tracked: trackedQuestId === 'papan-harian',
      status: daily.status, stage: 1, totalStages: 1,
      objective: dtpl.objective,
      progress: dailyProgressText(),
      kindLabel: questKindLabel(dtpl),
      reward: formatRp(dtpl.reward)
    });
    REGIONS.forEach(function (def) {
      var rs = regionState(def.id);
      summaries.push({
        npc: 'wilayah-' + def.id, category: 'main', name: def.bossName,
        giverMap: def.name, distanceM: Math.round(Math.hypot(player.x - def.cx, player.z)),
        description: def.mission,
        rewardCards: [
          { label: 'Uang', amount: 'Rp5.000' },
          { label: ITEM_NAMES[def.resource], amount: 'x1' },
          { label: 'XP Bertarung', amount: '+150' }
        ],
        locked: false, tracked: trackedQuestId === 'wilayah-' + def.id,
        title: 'Misi Wilayah ' + def.name,
        status: rs.status === 'pulih' ? 'done' : rs.status === 'berjalan' ? 'active' : rs.offered ? 'offered' : 'available',
        stage: 1, totalStages: 1,
        objective: rs.status === 'pulih'
          ? 'Wilayah pulih. ' + def.bossName + ' sekarang bersahabat.'
          : def.mission,
        progress: rs.rewardPending
          ? 'Hadiah tertahan: kosongkan tas lalu bicara dengan ' + def.bossName + '.'
          : rs.status === 'pulih' ? 'Selesai' : 'Kemajuan titik ' + rs.progress + '/' + def.points.length,
        kindLabel: 'Pulihkan Wilayah',
        reward: ITEM_NAMES[def.resource] + ' x1 + Rp5.000 + kemajuan pohon rambutan'
      });
    });
    return summaries;
  }
  function harvestPrice() {
    return sellPriceWithSkill('kangkung', HARVEST_PRICE);
  }
  function cropSellPrice(cropId) {
    return sellPriceWithSkill(cropId, cropDef(cropId).sell);
  }
  function shopBuybackPrice(npcId, itemId) {
    var shop = SHOP_COMMERCE[npcId];
    if (!shop) return null;
    var price = shop.buyback[itemId];
    if (price == null) return null;
    if (npcId === 'jaya' && itemId === 'kangkung' && questState('jaya').status === 'done') return 1800;
    return price;
  }
  function rewardFitsBag(reward, removedItems) {
    var remaining = {};
    state.inventory.forEach(function (it) { remaining[it.id] = it.qty; });
    if (removedItems) {
      Object.keys(removedItems).forEach(function (id) {
        remaining[id] = (remaining[id] || 0) - removedItems[id];
        if (remaining[id] <= 0) delete remaining[id];
      });
    }
    var slots = Object.keys(remaining).length;
    (reward.items || []).forEach(function (it) {
      if (!remaining[it.id]) { slots += 1; remaining[it.id] = it.qty; }
    });
    return slots <= 100;
  }
  function applyQuestReward(def, reward, isFinal) {
    if (!reward) return;
    if (reward.money) {
      var bonus = Math.random() * 100 < (skillLevel('komunikasi') - 1) * 2
        ? Math.round(reward.money * 0.25) : 0;
      state.money += reward.money + bonus;
      if (bonus) toast('Bonus Komunikasi: hadiah uang misi +' + formatRp(bonus) + '.', 3000);
    }
    gainSkillXp(def.npc === 'kakek' ? 'bertani' : 'komunikasi', 30);
    (reward.items || []).forEach(function (it) { addItem(it.id, it.qty); });
    if (isFinal) {
      state.friendship[def.npc] = Math.min(10, (state.friendship[def.npc] || 0) + 2);
    }
  }
  function startQuestStage(def, q) {
    var st = questStage(def, q);
    q.progress = 0;
    q.acceptedDay = state.day;
    if (st.type === 'harvestDelta') q.flags.base = state.harvested;
  }
  function acceptQuest(def) {
    var q = questState(def.npc);
    q.status = 'active';
    startQuestStage(def, q);
    toast('Misi diambil: ' + def.title + ' dari ' + def.name + '. Hadiah: ' + questRewardText(def, q.stage) + '. Lihat panel Misi (L).', 5200);
    sfx('panen');
    emitState();
  }
  function completeQuestStage(def) {
    var q = questState(def.npc);
    var stageIndex = q.stage;
    var st = questStage(def, q);
    var removedItems = st.type === 'buyFor'
      ? (function () { var o = {}; o[st.item] = st.qty || 1; return o; })()
      : st.items && (st.type === 'turnin' || st.type === 'talkTo' || st.type === 'festival' ||
        st.type === 'collect' || st.type === 'gift') ? st.items : null;
    if (!rewardFitsBag(st.reward, removedItems)) {
      toast('Tas Raka penuh (100 slot). Hadiah misi ' + def.title +
        ' ditahan: kosongkan tas dulu, lalu bicara lagi dengan ' + def.name +
        ' untuk menerima hadiahnya. Misi belum ditandai selesai.', 6200);
      sfx('salah');
      emitState(); updateHUD(); updatePrompt();
      return false;
    }
    if (removedItems) {
      Object.keys(removedItems).forEach(function (id) { removeItem(id, removedItems[id]); });
    }
    var isFinal = stageIndex >= def.stages.length - 1;
    applyQuestReward(def, st.reward, isFinal);
    if (isFinal) {
      q.status = 'done';
      var ending = def.npc === 'kakek'
        ? (recoveredRegionCount() >= 5 && state.harvested >= 40
            ? ' Ending: Raka mewarisi kebun penuh, pohon rambutan berbuah, warga berkumpul di festival.'
            : recoveredRegionCount() >= 3
              ? ' Ending bersyarat: Raka mewarisi kebun dengan syarat terus memulihkan wilayah yang tersisa.'
              : ' Ending: kebun dijual ke Pak Hendra karena wilayah dan panen belum cukup membuktikan warisan.')
        : '';
      toast('Misi selesai! Hadiah: ' + questRewardText(def, stageIndex) + '.' + ending, 9000);
    } else {
      q.stage += 1;
      q.status = 'offered';
      q.progress = 0;
      q.acceptedDay = 0;
      toast('Tahap misi selesai! Hadiah: ' + questRewardText(def, stageIndex) +
        '. Tahap berikutnya ditawarkan oleh ' + def.name +
        ': bicara lagi lalu jawab Siap, aku bantu. Hadiah tahap berikutnya: ' +
        questRewardText(def, q.stage) + '.', 6800);
    }
    sfx('panen');
    emitState();
    updateHUD();
  }
  function releaseQuest(npcId) {
    if (npcId === 'papan-harian') {
      var daily = dailyQuestState();
      if (daily.status !== 'active') return;
      daily.status = 'offered';
      daily.progress = 0;
      daily.acceptedDay = 0;
      daily.flags = { day: state.day, tpl: daily.flags.tpl };
      toast('Misi harian dilepas. Misi kembali ditawarkan di Papan Pengumuman tanpa hukuman.', 4200);
      emitState(); updatePrompt();
      return;
    }
    if (npcId.indexOf('wilayah-') === 0) {
      var regionId = npcId.slice('wilayah-'.length);
      var rdef = REGION_BY_ID[regionId];
      if (!rdef) return;
      var rs = regionState(regionId);
      if (rs.status !== 'berjalan') return;
      rs.status = 'terganggu';
      rs.offered = true;
      rs.points = rdef.points.map(function () { return false; });
      rs.progress = 0;
      rs.minionsDefeated = 0;
      rs.minionsDefeatedDay = state.day;
      rs.gateOpen = false;
      rs.rewardPending = false;
      refreshRegions();
      toast('Misi wilayah ' + rdef.name + ' dilepas. Misi kembali ditawarkan tanpa hukuman.', 4600);
      emitState(); updatePrompt();
      return;
    }
    var def = QUEST_BY_NPC[npcId];
    if (!def) return;
    var q = questState(npcId);
    if (q.status !== 'active') return;
    q.status = 'offered';
    q.progress = 0;
    q.acceptedDay = 0;
    Object.keys(q.flags).forEach(function (key) {
      if (key.indexOf('p' + q.stage + '_') === 0 || key === 'base' || key === 'raceBase' || key.indexOf('bought_') === 0) {
        delete q.flags[key];
      }
    });
    toast('Misi ' + def.title + ' dilepas. Misi kembali ditawarkan oleh ' + def.name + ' tanpa hukuman.', 4600);
    emitState(); updatePrompt();
  }
  function questAction(kind) {
    var dq = dailyQuestState();
    if (dq.status === 'active') {
      var dtpl2 = dailyStage();
      var dCounted =
        (dtpl2.type === 'harvestCrop' && kind === 'harvest:' + dtpl2.crop + ':1') ||
        (dtpl2.type === 'defeatMinions' && kind === 'minion:' + dtpl2.region) ||
        (dtpl2.type === 'animalCare' && (kind === 'animal-feed' || kind === 'animal-collect'));
      if (dCounted && dq.progress < dtpl2.need) {
        dq.progress += 1;
        toast('Misi Harian (' + questKindLabel(dtpl2) + '): ' + dq.progress + '/' + dtpl2.need + '.', 2600);
        emitState();
      }
      if (dtpl2.type === 'buyFor' && kind === 'buy:' + dtpl2.shop + ':' + dtpl2.item) {
        dq.flags['bought_' + dtpl2.shop + '_' + dtpl2.item] = true;
        emitState();
      }
      if (dtpl2.type === 'talkTo' && kind === 'talk:' + dtpl2.target) {
        dq.flags.talked = true;
        emitState();
      }
    }
    QUESTS.forEach(function (def) {
      var q = questState(def.npc);
      if (q.status !== 'active') return;
      var st = questStage(def, q);
      if (st.type === 'talkMany' && kind.indexOf('talk:') === 0) {
        var target = kind.slice(5);
        if (st.targets.indexOf(target) >= 0 && !q.flags['talk_' + target]) {
          q.flags['talk_' + target] = true;
          toast('Misi Utama Sapa Kampung: ' +
            st.targets.filter(function (id) { return q.flags['talk_' + id]; }).length +
            '/' + st.targets.length + ' warga disapa.', 3200);
          emitState();
        }
        return;
      }
      if (st.type === 'actionCount' && st.action === kind && q.progress < st.need) {
        q.progress += 1;
        toast('Misi ' + def.title + ': ' + q.progress + '/' + st.need + '.', 2400);
        emitState();
      }
      var counted = false;
      if (st.type === 'harvestCrop' && kind === 'harvest:' + st.crop + ':1') counted = true;
      if (st.type === 'defeatMinions' && kind === 'minion:' + st.region) counted = true;
      if (st.type === 'animalCare' && (kind === 'animal-feed' || kind === 'animal-collect')) counted = true;
      if (counted && q.progress < st.need) {
        q.progress += 1;
        toast('Misi ' + def.title + ' (' + questKindLabel(st) + '): ' + q.progress + '/' + st.need + '.', 2600);
        emitState();
      }
      if (kind.indexOf('buy:') === 0) {
        var bp = kind.split(':');
        if ((st.type === 'buyFor' && st.shop === bp[1] && st.item === bp[2]) ||
            (st.type === 'talkTo' && st.shop === bp[1] && st.items && st.items[bp[2]])) {
          q.flags['bought_' + bp[1] + '_' + bp[2]] = true;
          emitState();
        }
      }
    });
  }
  function nearQuestPoint() {
    var best = null, bestD = 1.7;
    QUESTS.forEach(function (def) {
      var q = questState(def.npc);
      if (q.status !== 'active') return;
      var st = questStage(def, q);
      if (st.type !== 'points' && !st.points) return;
      st.points.forEach(function (p, i) {
        if (q.flags['p' + q.stage + '_' + i]) return;
        var d = Math.hypot(player.x - p.x, player.z - p.z);
        if (d < bestD) { bestD = d; best = { def: def, q: q, stage: st, point: p, index: i }; }
      });
    });
    return best;
  }
  function doQuestPoint(hit) {
    if (hit.stage.action === 'waterTree') {
      if (hit.q.flags.treeDay === state.day) {
        toast('Pohon rambutan sudah disiram hari ini. Kembali besok untuk siraman berikutnya (' +
          hit.q.progress + '/' + hit.stage.need + ' hari).', 4200);
        return;
      }
      hit.q.flags.treeDay = state.day;
      hit.q.progress = Math.min(hit.stage.need, hit.q.progress + 1);
      player.actionAnim = 1;
      burst(hit.point.x, 0.8, hit.point.z, 0x5ec8f2, 16, 1.4, 1.8);
      sfx('panen');
      toast('Pohon rambutan disiram. Kemajuan ' + hit.q.progress + '/' + hit.stage.need + ' hari berbeda.', 4200);
      emitState(); updatePrompt();
      return;
    }
    hit.q.flags['p' + hit.q.stage + '_' + hit.index] = true;
    player.actionAnim = 1;
    burst(hit.point.x, 0.8, hit.point.z, 0xfacc15, 14, 1.4, 1.8);
    sfx('panen');
    if (stageCompletable(hit.def, hit.q)) {
      toast('Berhasil: ' + hit.point.label + '. Kembali ke ' + hit.def.name + ' untuk menyelesaikan misi ' + hit.def.title + '.', 4600);
    } else {
      toast('Berhasil: ' + hit.point.label + '. ' + stageProgressText(hit.def, hit.q) + '.', 3600);
    }
    emitState();
    updatePrompt();
  }
  /* Interaksi khas setelah misi selesai / saat misi aktif */
  function questPostLines(def, q) {
    if (def.npc === 'ardi') {
      state.hairColor = (state.hairColor + 1) % RAKA_HAIR_COLORS.length;
      applyRakaHair();
      return ['Duduk, Raka. Ardi ganti warna rambutmu jadi ' + RAKA_HAIR_NAMES[state.hairColor] + '. Nah, makin keren. Mampir lagi kalau mau ganti lagi.'];
    }
    if (def.npc === 'ratna') {
      if (q.flags.pupukDay !== state.day) {
        q.flags.pupukDay = state.day;
        addItem('pupuk', 1);
        emitState();
        return ['Ini pupuk bunga jatah hari ini untukmu, Raka. Taburkan di petak yang ditanami ya.'];
      }
      return ['Pupuk bunga hari ini sudah Ibu berikan. Besok mampir lagi ya, Raka.'];
    }
    if (def.npc === 'riko') {
      var cuaca = ['cerah, cocok menyiram pagi-pagi', 'berawan, tanah tidak cepat kering', 'hujan ringan sore nanti, petakmu terbantu'][state.day % 3];
      var pesan = [
        'Pesan dari orang tuamu: mereka bangga kamu merawat kebun Kakek.',
        'Orang tuamu titip salam, katanya jangan lupa makan.',
        'Ibumu bilang pohon rambutan itu favoritmu sejak kecil.'
      ][state.day % 3];
      return ['Info cuaca Mas Riko hari ini: ' + cuaca + '.', pesan];
    }
    if (def.npc === 'kevin') {
      if (typeof q.flags.raceBase !== 'number') {
        q.flags.raceBase = state.harvested;
        return ['Lomba panen lagi, Raka? Panen tiga kangkung, lalu lapor ke aku. Kali ini aku serius.'];
      }
      if (state.harvested - q.flags.raceBase >= 3) {
        q.flags.raceBase = state.harvested;
        state.money += 3000;
        emitState(); updateHUD();
        return ['Kamu panen tiga lagi?! ...Baiklah, ini hadiah lombanya. Besok aku balas.'];
      }
      return ['Lomba masih jalan. Panenmu baru ' + Math.max(state.harvested - q.flags.raceBase, 0) + ' dari tiga. Aku menonton.'];
    }
    if (def.npc === 'budi') {
      return ['Penilaian musim terakhir: total panenmu ' + state.harvested + ' ikat. ' +
        (state.harvested >= 15 ? 'Kebun ini contoh untuk kampung.' : 'Terus rawat, nilainya naik tiap panen.')];
    }
    if (def.npc === 'kakek') {
      var bab = state.harvested >= 15 ? 'Bab terakhir: festival panen di bawah pohon rambutan.'
        : 'Bab berikutnya: jaga pohon rambutan sampai berbuah di musim hujan.';
      return ['Petunjuk pagi dari Kakek: siram sebelum matahari tinggi, Raka.', bab];
    }
    return def.post.slice();
  }
  var pendingQuest = null; /* {def, action:'accept'|'complete'} diterapkan saat dialog tutup */
  function questDialogFor(npc) {
    /* Antar ke karakter target (mis. makanan Herman lewat Bu Yuni) */
    for (var i = 0; i < QUESTS.length; i++) {
      var other = QUESTS[i];
      var oq = questState(other.npc);
      if (oq.status !== 'active') continue;
      var ost = questStage(other, oq);
      if (ost.type === 'talkTo' && ost.target === npc.id) {
        if (ost.items && !Object.keys(ost.items).every(function (id) { return itemQty(id) >= ost.items[id]; })) {
          return { lines: ['Kamu belum membawa yang dibutuhkan untuk ' + other.name + ', Raka. Cek panel Misi (L) ya.'], pending: null };
        }
        if (ost.shop && ost.items && !Object.keys(ost.items).every(function (id) {
          return oq.flags['bought_' + ost.shop + '_' + id];
        })) {
          return { lines: ['Barang itu harus dibeli dulu di ' +
            (SHOP_COMMERCE[ost.shop] ? SHOP_COMMERCE[ost.shop].shopName : ost.shop) +
            ' untuk ' + other.name + ', Raka. Cek panel Misi (L) ya.'], pending: null };
        }
        return { lines: (ost.targetLines || []).concat(ost.done || []).concat(['Hadiahnya: ' + questRewardText(other, oq.stage) + '.']), pending: { def: other, action: 'complete' } };
      }
    }
    var mainQ = questState('kakek');
    if (npc.id === 'nadia' && mainQ.status === 'active' && mainQ.stage === 11 &&
        mainQ.flags.waterDay !== state.day) {
      var wateredCount2 = 0;
      plots.forEach(function (plot) {
        if (plot.status === 'tertanam' && !plot.watered) {
          plot.watered = true; wateredCount2 += 1; refreshPlot(plot);
        }
      });
      if (wateredCount2 > 0) {
        mainQ.flags.waterDay = state.day;
        return { lines: ['Sudah kusiram ' + wateredCount2 + ' petak untuk Panen Bersama kita, Raka. Sekarang giliranmu memanen.'], pending: null };
      }
    }
    if (npc.id === 'kevin' && mainQ.stage > 7) {
      if (typeof mainQ.flags.raceBase !== 'number') {
        mainQ.flags.raceBase = state.harvested;
        return { lines: ['Lomba panen lagi, Raka? Panen tiga kangkung, lalu lapor ke aku. Kali ini aku serius.'], pending: null };
      }
      if (state.harvested - mainQ.flags.raceBase >= 3) {
        mainQ.flags.raceBase = state.harvested;
        state.money += 3000;
        emitState(); updateHUD();
        return { lines: ['Kamu panen tiga lagi?! ...Baiklah, ini hadiah lombanya. Besok aku balas.'], pending: null };
      }
      return { lines: ['Lomba masih jalan. Panenmu baru ' + Math.max(state.harvested - mainQ.flags.raceBase, 0) + ' dari tiga. Aku menonton.'], pending: null };
    }
    var def = QUEST_BY_NPC[npc.id];
    if (!def) return null;
    if (sideQuestLocked(def.npc)) return null; /* belum terbuka: ngobrol biasa saja */
    var q = questState(def.npc);
    var st = questStage(def, q);
    state.dialogSeen[npc.id + ':' + q.status + ':' + q.stage] = true;
    if (q.status === 'available' || q.status === 'offered') {
      q.status = 'offered';
      if (typeof st.season === 'number' && seasonIndex() < st.season) {
        return {
          lines: [
            MAIN_CHAPTERS[st.chapter || 0] + ', tahap ' + (q.stage + 1) + ' dari 28: ' + st.title +
              ' masih terkunci sampai musim ' + MAIN_SEASONS[st.season] + ' tiba.',
            'Selesaikan musim ini dulu, Raka. Bab cerita berikutnya terbuka mengikuti musim.'
          ],
          pending: null
        };
      }
      var offerLines = (q.stage === 0 ? def.intro.slice() : [
        'Soal ' + def.title.toLowerCase() + ', ada tahap berikutnya untukmu: ' + st.objective
      ]);
      if (def.npc === 'kakek') {
        offerLines.unshift(MAIN_CHAPTERS[st.chapter || 0] + ', tahap ' +
          (q.stage + 1) + ' dari 28: ' + st.title + '.');
      }
      offerLines.push('Kalau berhasil, hadiahnya ' + questRewardText(def, q.stage) + '. Bagaimana, mau membantuku?');
      return { lines: offerLines, pending: { def: def, action: 'accept' } };
    }
    if (q.status === 'done') {
      return { lines: questPostLines(def, q), pending: null };
    }
    /* aktif */
    if (stageCompletable(def, q)) {
      return { lines: st.done.concat(['Hadiahnya: ' + questRewardText(def, q.stage) + '.']), pending: { def: def, action: 'complete' } };
    }
    var lines = st.progress.slice();
    lines.push('Tujuan: ' + st.objective + ' (' + stageProgressText(def, q) + ')');
    lines.push('Hadiah misi: ' + questRewardText(def, q.stage) + '.');
    return { lines: lines, pending: null };
  }

  /* Penanda ! (misi baru) dan ? (sedang berjalan) di atas kepala NPC */
  function markerTexture(ch, fill) {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2);
    g.fillStyle = fill; g.fill();
    g.lineWidth = 8; g.strokeStyle = '#4a2f14'; g.stroke();
    g.fillStyle = '#4a2f14';
    g.font = 'bold 76px Trebuchet MS, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ch, 64, 68);
    var tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  var questMarkers = {};
  (function buildQuestMarkers() {
    var bangTex = markerTexture('!', '#facc15');
    var bangGoldTex = markerTexture('★!', '#d4af37');
    var askTex = markerTexture('?', '#bfe6f5');
    var askGoldTex = markerTexture('★?', '#d4af37');
    var byId = {};
    NPCS.concat(EXTRA_TALK).forEach(function (npc) { byId[npc.id] = npc; });
    QUESTS.forEach(function (def) {
      var npc = byId[def.npc];
      if (!npc) return;
      var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: bangTex, transparent: true, depthTest: false }));
      sprite.scale.set(0.55, 0.55, 1);
      sprite.renderOrder = 20;
      sprite.userData.dynamicZone = true;
      world.add(sprite);
      var isMain = questCategory(def.npc) === 'main';
      questMarkers[def.npc] = {
        sprite: sprite, npc: npc,
        bangTex: isMain ? bangGoldTex : bangTex,
        askTex: isMain ? askGoldTex : askTex
      };
    });
  })();
  /* Label nama NPC: sprite depthTest mati, selalu terbaca di atas objek. */
  var nameLabels = [];
  (function buildNameLabels() {
    NPCS.concat(EXTRA_TALK).forEach(function (npc) {
      if (ALL_NPC_IDS.indexOf(npc.id) < 0) return;
      var c = document.createElement('canvas'); c.width = 320; c.height = 72;
      var g = c.getContext('2d');
      g.fillStyle = 'rgba(38,52,34,0.82)';
      g.beginPath();
      if (g.roundRect) g.roundRect(6, 10, 308, 52, 26); else g.rect(6, 10, 308, 52);
      g.fill();
      g.strokeStyle = 'rgba(255,233,168,0.85)'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#fff7e8';
      g.font = 'bold 34px Trebuchet MS, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(npc.name, 160, 38);
      var tex = new THREE.CanvasTexture(c);
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      sprite.scale.set(1.25, 0.28, 1);
      sprite.renderOrder = 19;
      sprite.userData.dynamicZone = true;
      world.add(sprite);
      nameLabels.push({ sprite: sprite, npc: npc });
    });
  })();
  var NPC_LINES = {
    kakek: ['Kebun ini dulu ramai sekali.', 'Siram yang rajin ya, Raka.', 'Pohon rambutan itu saksi masa kecilmu.', 'Pelan-pelan saja, yang penting tekun.'],
    nadia: ['Hai Raka! Jalan-jalan yuk.', 'Air mancur taman adem banget.', 'Dulu kita sering main di sini.', 'Kebun Kakek makin hijau ya!'],
    kevin: ['Hmph, kebunmu lumayan juga.', 'Aku tetap lebih cepat panennya.', 'Jangan kira aku kalah ya.', 'Rambutan itu favoritku juga, tahu.'],
    nenek: ['Sudah makan belum, Nak?', 'Teh hangat enak di teras begini.', 'Hati-hati di jalan ya.', 'Kakekmu bangga padamu.'],
    budi: ['Musim ini harus rajin menyiram.', 'Panen bagus itu soal ketekunan.', 'Kampung kita makin hidup.', 'Jaga kebersihan taman ya.'],
    ratna: ['Bunga di taman lagi mekar.', 'Pagi ini udaranya segar.', 'Raka, jangan lupa istirahat.', 'Kampung ini rumah kita bersama.'],
    dimas: ['Peralatanmu sudah tajam?', 'Kayu bagus itu yang kering.', 'Mampir bengkelku kapan-kapan.', 'Kerja rapi itu kuncinya.'],
    putri: ['Lihat, kupu-kupunya cantik!', 'Aku suka bunga warna pink.', 'Main layangan yuk nanti.', 'Taman ini tempat favoritku.'],
    bima: ['Ayo kejar aku!', 'Aku paling cepat di kampung!', 'Sari, jangan curang ya!', 'Main di plaza seru banget!'],
    sari: ['Bima, tunggu aku!', 'Aku bisa lari lebih cepat!', 'Plaza ini luas sekali.', 'Nanti kita main lagi ya!'],
    hendra: ['Halaman rumahku paling luas.', 'Kebun Kevin harus terawat.', 'Bisnis itu soal kepercayaan.', 'Sultan tidak pernah terburu-buru.'],
    clara: ['Taman pribadiku indah kan?', 'Teh sore memang paling nikmat.', 'Jaga sikap di kawasan ini ya.', 'Bunga-bungaku mekar semua.']
  };
  var WORKER_LINES = ['Selamat datang!', 'Ada yang bisa dibantu?', 'Hari ini ramai ya.', 'Terima kasih sudah mampir.'];
  var bubbleTimer = 0;
  function makeBubbleSprite() {
    var canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 192;
    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, depthTest: false
    }));
    sprite.scale.set(2.5, 0.94, 1);
    sprite.renderOrder = 21;
    sprite.visible = false;
    return { sprite: sprite, canvas: canvas, tex: tex, until: 0, cooldownUntil: 0 };
  }
  function drawBubble(bubble, text) {
    var ctx = bubble.canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 192);
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.strokeStyle = 'rgba(74,47,20,0.55)';
    ctx.lineWidth = 5;
    var x = 16, y = 10, w = 480, h = 132, r = 34;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + 300, y + h); ctx.lineTo(x + 256, y + h + 34); ctx.lineTo(x + 212, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#33302a';
    ctx.font = '700 40px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var words = text.split(' '), lines = [], line = '';
    words.forEach(function (word) {
      if ((line + ' ' + word).trim().length > 20 && line) { lines.push(line); line = word; }
      else line = (line + ' ' + word).trim();
    });
    if (line) lines.push(line);
    lines = lines.slice(0, 3);
    lines.forEach(function (l, i) {
      ctx.fillText(l, 256, 76 + (i - (lines.length - 1) / 2) * 44);
    });
    bubble.tex.needsUpdate = true;
  }
  function updateSpeechBubbles(dt) {
    var now = performance.now() / 1000;
    var visibleCount = 0;
    NPCS.forEach(function (npc) {
      if (!npc.bubble) {
        npc.bubble = makeBubbleSprite();
        npc.bubble.sprite.userData.dynamicZone = true;
        world.add(npc.bubble.sprite);
      }
      npc.bubble.sprite.position.set(npc.pos.x, 3.05, npc.pos.z);
      var show = !state.dialogOpen && npc.bubble.until > now && npcBodyVisible(npc);
      npc.bubble.sprite.visible = show;
      if (show) visibleCount += 1;
    });
    bubbleTimer -= dt;
    if (bubbleTimer > 0 || state.dialogOpen || visibleCount >= 2) return;
    bubbleTimer = 1.1;
    var candidates = NPCS.filter(function (npc) {
      return npc.bubble.cooldownUntil <= now && npc.bubble.until <= now &&
        Math.hypot(player.x - npc.pos.x, player.z - npc.pos.z) < 13 &&
        npcBodyVisible(npc);
    });
    if (!candidates.length) return;
    candidates.sort(function (a, b) {
      return Math.hypot(player.x - a.pos.x, player.z - a.pos.z) -
        Math.hypot(player.x - b.pos.x, player.z - b.pos.z);
    });
    var npc = candidates[Math.floor(Math.random() * Math.min(3, candidates.length))];
    var dist = Math.hypot(player.x - npc.pos.x, player.z - npc.pos.z);
    var text;
    var quest = state.quests[npc.id];
    if (dist < 3.4) text = 'Hai Raka!';
    else if (quest && quest.status === 'active') text = 'Misi dariku jangan lupa ya!';
    else {
      var lines = NPC_LINES[npc.id] || WORKER_LINES;
      text = lines[Math.floor(Math.random() * lines.length)];
    }
    drawBubble(npc.bubble, text);
    npc.bubble.until = now + 3.6;
    npc.bubble.cooldownUntil = now + 16;
    npc.bubble.sprite.visible = true;
  }

  function updateQuestMarkers(t) {
    /* Anti-tumpuk: bila dua NPC berdekatan (mis. Kakek Tono dan Kevin di
       kebun), hanya label nama NPC terdekat ke pemain yang tampil, dan
       penanda misi emas diangkat lebih tinggi supaya tidak menimpa label
       nama NPC di sebelahnya. */
    var visibleLabels = nameLabels.filter(function (label) {
      return npcBodyVisible(label.npc) &&
        Math.hypot(label.npc.pos.x - player.x, label.npc.pos.z - player.z) < 15;
    });
    visibleLabels.sort(function (a, b) {
      return Math.hypot(a.npc.pos.x - player.x, a.npc.pos.z - player.z) -
        Math.hypot(b.npc.pos.x - player.x, b.npc.pos.z - player.z);
    });
    var shown = [];
    nameLabels.forEach(function (label) { label.sprite.visible = false; });
    visibleLabels.forEach(function (label) {
      var crowded = shown.some(function (other) {
        return Math.hypot(other.npc.pos.x - label.npc.pos.x,
          other.npc.pos.z - label.npc.pos.z) < 1.9;
      });
      if (crowded) return;
      shown.push(label);
      label.sprite.visible = true;
      label.sprite.position.set(label.npc.pos.x, 2.02, label.npc.pos.z);
    });
    Object.keys(questMarkers).forEach(function (id) {
      var m = questMarkers[id];
      var q = questState(id);
      m.sprite.visible = q.status !== 'done' && !sideQuestLocked(id) &&
        npcBodyVisible(m.npc);
      if (!m.sprite.visible) return;
      m.sprite.material.map = q.status === 'active' ? m.askTex : m.bangTex;
      var bob = reducedMotion ? 0 : Math.sin((t || 0) * 3 + m.npc.pos.x) * 0.06;
      var neighbourNear = NPCS.some(function (npc) {
        return npc !== m.npc && npcBodyVisible(npc) &&
          Math.hypot(npc.pos.x - m.npc.pos.x, npc.pos.z - m.npc.pos.z) < 1.9;
      });
      m.sprite.position.set(m.npc.pos.x, (neighbourNear ? 2.92 : 2.56) + bob, m.npc.pos.z);
    });
  }


  /* ---------- Nama area & penanda ---------- */
  /* Map pemilik NPC: satu-satunya sumber kebenaran visibilitas karakter.
     NPC hanya boleh tampil di map ini; label, penanda misi, gelembung,
     dan badan 3D semuanya memakai pemeriksaan yang sama. */
  function npcMapId(npc) {
    if (npc.id === 'yuni') return 'interior-warteg';
    if (npc.id === 'ardi') return 'interior-barbershop';
    if (npc.id === 'rina') return 'interior-indomaret';
    var x = npc.pos.x, z = npc.pos.z;
    if (x > 60 && x < 72) return 'interior-warteg';
    if (x >= 88 && x < 104) return 'interior-barbershop';
    if (x >= 104 && x < 120) return 'interior-indomaret';
    if (x >= 120 && x < 136) return 'interior-rumah-kakek';
    if (z < 13.5) return 'kebun';
    if (z < 36.8) return x > 10.5 ? 'rumah-sultan' : 'taman';
    return 'jalan';
  }
  function npcOnActiveMap(npc) { return npcMapId(npc) === currentMap; }
  /* Kesatuan NPC: label/penanda/gelembung hanya tampil bila badan NPC
     benar-benar terpasang di scene map aktif (mountedPeople dari
     OriginalAssets), bukan sekadar koordinatnya jatuh di map aktif. */
  function npcBodyVisible(npc) {
    return npcOnActiveMap(npc) &&
      assetBridge.mountedPeople.indexOf(npc.id) >= 0;
  }
  function currentAreaName() {
    if (currentMap === 'taman' && player.x < -11.2) return 'Rumah Warga';
    if (currentMap === 'jalan' && player.z > 50 && player.x > 30) return 'Gerbang Kampung';
    return mapName(currentMap);
  }
  var MAP_NAMES = {
    'kebun': 'Kebun Kakek Tono',
    'taman': 'Kampung Tengah',
    'rumah-sultan': 'Kawasan Sultan',
    'jalan': 'Jalan Kampung',
    'interior-warteg': 'Interior Warteg Bahari',
    'interior-barbershop': 'Interior Barbershop',
    'interior-indomaret': 'Interior Indomaret',
    'interior-rumah-kakek': 'Interior Rumah Kakek'
  };
  var currentMap = 'kebun';
  var mapFadeUntil = 0;
  function mapIdForPoint(x, z) {
    if (x > 130) {
      var info = currentRegionInfo();
      return info ? 'wilayah-' + info.def.id + (info.inner ? '-dalam' : '-luar') : 'kebun';
    }
    if (x > 60) {
      if (Math.abs(x - 80) < 8) return 'interior-warteg';
      if (Math.abs(x - 96) < 8) return 'interior-barbershop';
      if (Math.abs(x - 112) < 8) return 'interior-indomaret';
      if (Math.abs(x - 128) < 8) return 'interior-rumah-kakek';
      return 'jalan';
    }
    if (z < 13.5) return 'kebun';
    if (z < 36.8) return x > 10.5 ? 'rumah-sultan' : 'taman';
    return 'jalan';
  }
  function mapName(mapId) {
    if (MAP_NAMES[mapId]) return MAP_NAMES[mapId];
    if (mapId.indexOf('wilayah-') === 0) {
      var parts = mapId.split('-');
      var inner = parts[parts.length - 1] === 'dalam';
      var regionId = parts.slice(1, -1).join('-');
      var def = REGION_BY_ID[regionId];
      return def ? def.name + (inner ? ' - Bagian Dalam' : ' - Bagian Luar') : mapId;
    }
    return mapId;
  }

  /* ================= Route map: modul/scene terpisah per map =========
     Tiap map adalah route sendiri seperti halaman web: modulnya
     terdaftar statis (Muse Spaces tidak mendukung dynamic import
     blob), dan hanya scene map aktif yang dipasang/dirender.
     Deskripsi route modul menentukan dimensi geografi persis
     terkunci (tanah selebar width x depth), tema lingkungan
     sekeliling, dan ringkasan panel info. */
  var loadedRoutes = {};   /* mapId -> deskripsi route dari modul map */
  var routeGrounds = {};   /* mapId -> group tanah + lingkungan sekeliling */
  var routeLoading = {};   /* mapId -> Promise pemasangan route */
  document.body.dataset.mapRoutes = JSON.stringify(MAP_ROUTE_INDEX);
  document.body.dataset.mountedMapRoutes = '[]';

  function routeBounds(route) {
    return [
      route.centerX - route.width / 2, route.centerX + route.width / 2,
      route.centerZ - route.depth / 2, route.centerZ + route.depth / 2
    ];
  }
  function currentRoute() { return loadedRoutes[currentMap] || null; }

  /* Area yang BISA diinjak: hanya area bermain bermakna tiap map
     (jalan, halaman, area aktivitas, titik menarik). Tanah latar di
     luarnya visual saja; tepi area bermain diberi pembatas alami
     (semak/pagar tanaman) dan tabrakan berhenti tepat di tepi itu,
     supaya Raka tidak berkeliaran ke lahan kosong yang melelahkan.
     Dimensi route tetap persis terkunci; ini batas injaknya. */
  var PLAY_BOUNDS = {
    'kebun': [-16, 26, -16, 14],
    'taman': [-17, 14, 13, 37],
    'rumah-sultan': [13, 27, 15.5, 30.5],
    'jalan': [-42, 42, 36, 57]
  };
  var PLAY_GAPS = {
    'kebun': [],
    'taman': [[4.65, 13], [7.2, 37], [14, 23]],
    'rumah-sultan': [[13, 23], [27, 23]],
    'jalan': [[7.2, 36]]
  };
  document.body.dataset.playBounds = JSON.stringify(PLAY_BOUNDS);
  function insidePlayBounds(x, z, mapId, pad) {
    var pb = PLAY_BOUNDS[mapId];
    if (!pb) return true;
    pad = pad || 0;
    return x >= pb[0] - pad && x <= pb[1] + pad &&
      z >= pb[2] - pad && z <= pb[3] + pad;
  }

  /* Pohon/semak latar sederhana untuk pembingkai tepi map: dekorasi di
     luar collision, tidak menghalangi jalan. */
  function surroundTree(g, x, z, scale, tone) {
    var trunk = cyl(0.14 * scale, 0.2 * scale, 1.5 * scale, 0x6b4a2f, x, 0.75 * scale, z, g, 7);
    trunk.castShadow = false;
    var greens = [0x2f7d3a, 0x3c9142, 0x357a44, 0x2e6b34];
    var canopy = ball(1.25 * scale, greens[tone % greens.length], x, 2.1 * scale, z, g, 0.9);
    canopy.castShadow = false;
    var canopy2 = ball(0.85 * scale, greens[(tone + 1) % greens.length],
      x + 0.7 * scale, 1.65 * scale, z + 0.3 * scale, g, 0.9);
    canopy2.castShadow = false;
  }
  function surroundBush(g, x, z, scale, tone) {
    var greens = [0x3c9142, 0x4d9e4a, 0x357a44];
    var bush = ball(0.62 * scale, greens[tone % greens.length], x, 0.42 * scale, z, g, 0.92);
    bush.scale.y = 0.72;
    bush.castShadow = false;
  }

  /* Tanah map persis width x depth + lingkungan sekeliling jauh lebih
     luas (hamparan rumput lanjutan lebih gelap, barisan pohon/semak,
     siluet bukit atau atap tetangga / dinding tebing sesuai tema),
     supaya map menapak di lingkungan utuh, bukan pulau melayang di
     atas bidang biru. Lingkungan sekeliling murni dekorasi latar. */

  /* Perindah map dengan teknik murah saja: petak warna tanah datar,
     tepi batu, rumput tepi, petak bunga kecil, lampu taman, papan
     nama, dan pagar tanaman rapi. Semua geometri sederhana, tanpa
     model berat/partikel, ditempatkan di tepi area bermain supaya
     jalan tetap bersih dan tidak terhalang. Hanya map aktif dimuat. */
  function beautifyRouteGround(route, g, b) {
    var seed = 0;
    for (var si = 0; si < route.id.length; si++) seed = (seed * 31 + route.id.charCodeAt(si)) % 9973;
    var rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    var interior = route.surround === 'interior';
    var wilayah = route.surround === 'wilayah';
    var sultan = route.id === 'rumah-sultan';
    var pb = PLAY_BOUNDS[route.id] || [b[0] + 1.2, b[1] - 1.2, b[2] + 1.2, b[3] - 1.2];
    var gaps = PLAY_GAPS[route.id] || [];
    var nearGap = function (x, z, r) {
      return gaps.some(function (gp) { return Math.hypot(x - gp[0], z - gp[1]) < (r || 2.4); });
    };
    /* petak variasi warna tanah datar */
    var patchColors = interior ? [0x000000]
      : wilayah ? [0xffffff, 0x000000]
      : [0x5d9c40, 0x7fbc55, 0x68a848, 0x8fca68];
    var patchCount = interior ? 0 : 24;
    for (var pi = 0; pi < patchCount; pi++) {
      var px = b[0] + 2 + rnd() * (route.width - 4);
      var pz = b[2] + 2 + rnd() * (route.depth - 4);
      var pr = 1.6 + rnd() * 3.2;
      var baseCol = new THREE.Color(wilayah ? route.groundColor : patchColors[pi % patchColors.length]);
      if (wilayah) baseCol.multiplyScalar(pi % 2 ? 1.18 : 0.82);
      var patch = new THREE.Mesh(new THREE.CircleGeometry(pr, 18),
        new THREE.MeshStandardMaterial({ color: baseCol, roughness: 1, transparent: true, opacity: 0.32 }));
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(px, 0.001 + pi * 0.0004, pz);
      patch.scale.set(1, 0.62 + rnd() * 0.5, 1);
      patch.receiveShadow = true;
      patch.castShadow = false;
      g.add(patch);
    }
    if (interior) {
      /* karpet tengah, lis dinding, pot sudut, lampu gantung sederhana */
      var rug = new THREE.Mesh(new THREE.PlaneGeometry(route.width * 0.52, route.depth * 0.44),
        new THREE.MeshStandardMaterial({ color: 0x9c4a3c, roughness: 1 }));
      rug.rotation.x = -Math.PI / 2;
      rug.position.set(route.centerX, 0.012, route.centerZ + 0.6);
      rug.receiveShadow = true;
      g.add(rug);
      var rugInner = new THREE.Mesh(new THREE.PlaneGeometry(route.width * 0.44, route.depth * 0.36),
        new THREE.MeshStandardMaterial({ color: 0xc47b58, roughness: 1 }));
      rugInner.rotation.x = -Math.PI / 2;
      rugInner.position.set(route.centerX, 0.02, route.centerZ + 0.6);
      rugInner.receiveShadow = true;
      g.add(rugInner);
      [[b[0] + 1.1, b[2] + 1.1], [b[1] - 1.1, b[2] + 1.1]].forEach(function (c) {
        cyl(0.34, 0.26, 0.55, 0xb56545, c[0], 0.28, c[1], g, 10).castShadow = false;
        ball(0.48, 0x3c9142, c[0], 0.95, c[1], g, 0.9).castShadow = false;
        ball(0.1, 0xff8fab, c[0] + 0.3, 1.2, c[1] + 0.15, g, 0.7).castShadow = false;
      });
      [-4.5, 0, 4.5].forEach(function (off) {
        cyl(0.03, 0.03, 0.7, 0x5b4632, route.centerX + off, 3.05, route.centerZ, g, 6).castShadow = false;
        var bulb = ball(0.17, 0xffe6a3, route.centerX + off, 2.62, route.centerZ, g, 0.4);
        bulb.material = new THREE.MeshStandardMaterial({ color: 0xffe6a3, emissive: 0xffc766, emissiveIntensity: 0.55, roughness: 0.4 });
        bulb.castShadow = false;
      });
      return;
    }
    /* tepi batu + rumput tepi di sepanjang batas area bermain */
    var stoneColor = wilayah ? 0x8d8578 : 0xb8b0a0;
    var edgePoints = [];
    for (var ex = pb[0] + 0.8; ex <= pb[1] - 0.8; ex += 2.9) {
      edgePoints.push([ex, pb[2] + 0.45]); edgePoints.push([ex, pb[3] - 0.45]);
    }
    for (var ez = pb[2] + 0.8; ez <= pb[3] - 0.8; ez += 2.9) {
      edgePoints.push([pb[0] + 0.45, ez]); edgePoints.push([pb[1] - 0.45, ez]);
    }
    edgePoints.forEach(function (pt, i) {
      if (nearGap(pt[0], pt[1])) return;
      var stone = ball(0.21, stoneColor, pt[0], 0.1, pt[1], g, 0.95);
      stone.scale.set(1.25, 0.55, 0.9);
      stone.castShadow = false;
      if (!wilayah && i % 2 === 0) {
        var tuft = mesh(new THREE.ConeGeometry(0.17, 0.42, 6), mat(i % 4 ? 0x4d9e4a : 0x63b455, 0.95),
          pt[0] + 0.55, 0.2, pt[1] + (pt[1] < route.centerZ ? 0.3 : -0.3), g);
        tuft.castShadow = false;
      }
    });
    /* petak bunga kecil di sudut-sudut area bermain */
    var flowerColors = sultan ? [0xe63950, 0xf7d154, 0xffffff, 0xe63950]
      : wilayah ? [0xcfd8dc, 0xffe6a3]
      : [0xff8fab, 0xf7d154, 0xffffff, 0xb388ff];
    var corners = [
      [pb[0] + 1.7, pb[2] + 1.7], [pb[1] - 1.7, pb[2] + 1.7],
      [pb[0] + 1.7, pb[3] - 1.7], [pb[1] - 1.7, pb[3] - 1.7]
    ];
    corners.forEach(function (c, ci) {
      if (nearGap(c[0], c[1], 3)) return;
      var bed = box(2.2, 0.16, 1.1, sultan ? 0x7a5a3a : 0x6b4a2f, c[0], 0.08, c[1], g, 1);
      bed.castShadow = false;
      for (var fi = 0; fi < 6; fi++) {
        var fx = c[0] - 0.85 + (fi % 3) * 0.85;
        var fz = c[1] - 0.26 + Math.floor(fi / 3) * 0.52;
        ball(0.17, 0x3c9142, fx, 0.28, fz, g, 0.92).castShadow = false;
        ball(0.1, flowerColors[(ci + fi) % flowerColors.length], fx, 0.46, fz, g, 0.7).castShadow = false;
      }
    });
    /* lampu taman di dekat gerbang/sudut (tidak menghalangi jalan) */
    var lampSpots = gaps.length
      ? gaps.map(function (gp) { return [gp[0] + 2.7, gp[1] + (gp[1] <= pb[2] + 0.1 ? 1.1 : gp[1] >= pb[3] - 0.1 ? -1.1 : 1.4)]; })
      : [[pb[0] + 1.4, pb[2] + 3.2], [pb[1] - 1.4, pb[3] - 3.2]];
    lampSpots.forEach(function (lp) {
      var lx = Math.max(pb[0] + 0.7, Math.min(pb[1] - 0.7, lp[0]));
      var lz = Math.max(pb[2] + 0.7, Math.min(pb[3] - 0.7, lp[1]));
      cyl(0.05, 0.07, 1.9, sultan ? 0x8a6d2f : 0x44503f, lx, 0.95, lz, g, 8).castShadow = false;
      var lampBall = ball(0.19, 0xffe6a3, lx, 2.05, lz, g, 0.4);
      lampBall.material = new THREE.MeshStandardMaterial({
        color: 0xffe6a3, emissive: 0xffc766, emissiveIntensity: 0.5, roughness: 0.4 });
      lampBall.castShadow = false;
      cyl(0.26, 0.3, 0.12, sultan ? 0x8a6d2f : 0x44503f, lx, 2.28, lz, g, 8).castShadow = false;
    });
    /* papan nama sederhana di dekat gerbang pertama / tepi masuk */
    var signAt = gaps.length ? [gaps[0][0] - 2.7, gaps[0][1] + (gaps[0][1] <= pb[2] + 0.1 ? 1.2 : -1.2)]
      : [pb[0] + 2.2, pb[3] - 1.6];
    var sx2 = Math.max(pb[0] + 0.9, Math.min(pb[1] - 0.9, signAt[0]));
    var sz2 = Math.max(pb[2] + 0.9, Math.min(pb[3] - 0.9, signAt[1]));
    cyl(0.05, 0.05, 1.25, 0x6b4a2f, sx2 - 0.55, 0.62, sz2, g, 7).castShadow = false;
    cyl(0.05, 0.05, 1.25, 0x6b4a2f, sx2 + 0.55, 0.62, sz2, g, 7).castShadow = false;
    var board = box(1.7, 0.62, 0.09, sultan ? 0x8a6d2f : 0x9c6b3f, sx2, 1.35, sz2, g, 0.9);
    board.castShadow = false;
    var boardFace = box(1.5, 0.42, 0.03, 0xf3e5c8, sx2, 1.35, sz2 + 0.06, g, 0.9);
    boardFace.castShadow = false;
    if (sultan) {
      /* pagar tanaman rapi berpola + petak bunga kotak-kotak mewah */
      for (var hx = pb[0] + 2; hx <= pb[1] - 2; hx += 2.1) {
        if (nearGap(hx, pb[2] + 0.9) || nearGap(hx, pb[3] - 0.9)) continue;
        var hedge1 = box(1.9, 0.62, 0.55, 0x2e6b34, hx, 0.31, pb[2] + 0.9, g, 0.95);
        hedge1.castShadow = false;
        var hedge2 = box(1.9, 0.62, 0.55, 0x357a44, hx, 0.31, pb[3] - 0.9, g, 0.95);
        hedge2.castShadow = false;
      }
      for (var qx = 0; qx < 4; qx++) {
        for (var qz = 0; qz < 2; qz++) {
          var tile = box(0.72, 0.1, 0.72, (qx + qz) % 2 ? 0xe63950 : 0xf7d154,
            pb[0] + 3.4 + qx * 0.8, 0.06, pb[3] - 2.6 + qz * 0.8, g, 0.9);
          tile.castShadow = false;
        }
      }
    }
  }

  function buildRouteGround(route) {
    if (routeGrounds[route.id]) return;
    var g = new THREE.Group();
    g.name = 'route-' + route.id;
    g.userData.dynamicZone = true;
    world.add(g);
    routeGrounds[route.id] = g;
    var b = routeBounds(route);
    var interior = route.surround === 'interior';

    /* hamparan lanjutan di bawah/sekeliling area bermain */
    var apronColor = interior ? 0x4a3b2c
      : route.surround === 'wilayah' ? new THREE.Color(route.groundColor).multiplyScalar(0.72).getHex()
      : 0x55883c;
    var apron = new THREE.Mesh(
      new THREE.PlaneGeometry(route.width + 280, route.depth + 280),
      new THREE.MeshStandardMaterial({ color: apronColor, roughness: 1 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(route.centerX, -0.09, route.centerZ);
    apron.receiveShadow = true;
    g.add(apron);

    /* tanah area bermain: persis dimensi terkunci */
    var groundMat = route.groundKind === 'grass'
      ? new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.95 })
      : mat(route.groundColor, 0.97);
    var ground = new THREE.Mesh(
      new THREE.PlaneGeometry(route.width, route.depth), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(route.centerX, -0.02, route.centerZ);
    ground.receiveShadow = true;
    g.add(ground);

    if (interior) {
      /* dinding ruangan penuh di tepi 20x15: utara/timur/barat tinggi,
         selatan rendah supaya kamera tidak terhalang */
      var wallColor = 0xe8dcc3;
      var north = box(route.width, 3.4, 0.3, wallColor, route.centerX, 1.7, b[2] + 0.15, g, 0.92);
      var west = box(0.3, 3.4, route.depth, wallColor, b[0] + 0.15, 1.7, route.centerZ, g, 0.92);
      var east = box(0.3, 3.4, route.depth, wallColor, b[1] - 0.15, 1.7, route.centerZ, g, 0.92);
      var south = box(route.width, 0.55, 0.3, wallColor, route.centerX, 0.27, b[3] - 0.15, g, 0.92);
      [north, west, east, south].forEach(function (w) { w.castShadow = false; });
      beautifyRouteGround(route, g, b);
      return;
    }

    /* Pembatas alami tepat di tepi AREA BERMAIN (bukan tepi route):
       semak rapat mengelilingi wilayah yang bisa diinjak, celah hanya
       di gerbang teleport resmi. Latar di baliknya tetap terlihat
       sebagai lingkungan, tetapi tidak bisa dimasuki. */
    var pb = PLAY_BOUNDS[route.id];
    if (pb && route.surround !== 'wilayah') {
      var playGaps = PLAY_GAPS[route.id] || [];
      var nearPlayGap = function (x, z) {
        return playGaps.some(function (gp) {
          return Math.hypot(x - gp[0], z - gp[1]) < 2.3;
        });
      };
      var ptone = 0;
      for (var px2 = pb[0]; px2 <= pb[1]; px2 += 1.5) {
        if (!nearPlayGap(px2, pb[2])) surroundBush(g, px2, pb[2], 1.15, ptone++);
        if (!nearPlayGap(px2, pb[3])) surroundBush(g, px2, pb[3], 1.15, ptone++);
      }
      for (var pz2 = pb[2]; pz2 <= pb[3]; pz2 += 1.5) {
        if (!nearPlayGap(pb[0], pz2)) surroundBush(g, pb[0], pz2, 1.15, ptone++);
        if (!nearPlayGap(pb[1], pz2)) surroundBush(g, pb[1], pz2, 1.15, ptone++);
      }
    }

    /* transisi tepi route: pagar tanaman/semak rendah mengelilingi
       batas map, dengan celah di titik teleport yang dikenal */
    var gaps = {
      'kebun': [[4.65, b[3]]],
      'taman': [[4.65, b[2]], [7.2, b[3]], [b[1], 23]],
      'rumah-sultan': [[b[0], 23], [b[1], 23]],
      'jalan': [[7.2, b[2]]]
    }[route.id] || [];
    function nearGap(x, z) {
      return gaps.some(function (gp) { return Math.hypot(x - gp[0], z - gp[1]) < 2.4; });
    }
    var tone = 0;
    var step = 2.6;
    for (var x = b[0] + 1; x <= b[1] - 1; x += step) {
      if (!nearGap(x, b[2])) surroundBush(g, x, b[2] + 0.7, 1.15, tone++);
      if (!nearGap(x, b[3])) surroundBush(g, x, b[3] - 0.7, 1.15, tone++);
    }
    for (var z = b[2] + 1; z <= b[3] - 1; z += step) {
      if (!nearGap(b[0], z)) surroundBush(g, b[0] + 0.7, z, 1.15, tone++);
      if (!nearGap(b[1], z)) surroundBush(g, b[1] - 0.7, z, 1.15, tone++);
    }

    /* barisan pohon rapat di luar tepi + lapisan kedua lebih jauh */
    [3.2, 7.5].forEach(function (off, layer) {
      var s2 = layer === 0 ? 1.25 : 1.7;
      var st = layer === 0 ? 4.4 : 6.2;
      for (var x2 = b[0] - off; x2 <= b[1] + off; x2 += st) {
        surroundTree(g, x2 + (layer ? 2 : 0), b[2] - off, s2, tone++);
        surroundTree(g, x2, b[3] + off, s2, tone++);
      }
      for (var z2 = b[2] - off; z2 <= b[3] + off; z2 += st) {
        surroundTree(g, b[0] - off, z2, s2, tone++);
        surroundTree(g, b[1] + off, z2 + (layer ? 2 : 0), s2, tone++);
      }
    });

    if (route.surround === 'wilayah') {
      /* dinding tebing mengelilingi wilayah, berkabut di kejauhan */
      var cliffColor = new THREE.Color(route.groundColor).multiplyScalar(0.62).getHex();
      [[route.centerX, b[2] - 11, route.width + 26, 4], [route.centerX, b[3] + 11, route.width + 26, 4],
       [b[0] - 11, route.centerZ, 4, route.depth + 26], [b[1] + 11, route.centerZ, 4, route.depth + 26]
      ].forEach(function (w) {
        var cliff = box(w[2], 7.5, w[3], cliffColor, w[0], 3.4, w[1], g, 1);
        cliff.castShadow = false;
      });
    } else {
      /* siluet bukit jauh di utara + atap rumah tetangga samar untuk
         Jalan Kampung / Kampung Tengah */
      [-0.75, -0.35, 0.05, 0.45, 0.85].forEach(function (fx, i) {
        var hill = ball(16 + (i % 3) * 5, 0x4d8f5a,
          route.centerX + fx * (route.width + 60), -4, b[2] - 34 - (i % 2) * 10, g, 1);
        hill.scale.y = 0.42;
        hill.castShadow = false;
      });
      if (route.surround === 'jalan' || route.id === 'taman') {
        for (var hx = b[0] + 4; hx < b[1] - 2; hx += 9.5) {
          var hz = route.surround === 'jalan' ? b[3] + 13 : b[2] - 13;
          var base = box(5.2, 2.6, 4.4, 0xe6d7bd, hx, 1.3, hz, g, 0.95);
          base.castShadow = false;
          var roof = mesh(new THREE.ConeGeometry(4.1, 1.9, 4), mat(0xa44a2e, 0.92), hx, 3.55, hz, g);
          roof.rotation.y = Math.PI / 4;
          roof.scale.z = 0.78;
          roof.castShadow = false;
        }
      }
    }
    beautifyRouteGround(route, g, b);
    /* pohon dekorasi lahan perluasan dari modul map: ikut jadi penabrak */
    route.trees.forEach(function (t) {
      CIRCLE_COLLIDERS.push({ x: t[0], z: t[1], r: 0.42 * t[2] });
    });
  }

  function refreshRouteGroundVisibility() {
    Object.keys(routeGrounds).forEach(function (id) {
      var group = routeGrounds[id];
      if (id === currentMap) {
        if (group.parent !== world) world.add(group);
        group.visible = true;
      } else if (group.parent === world) {
        world.remove(group); /* tanah map lama dilepas dari scene */
      }
    });
  }

  /* Pasang route map dari registri statis (tanpa unduhan/dynamic
     import). Mencatat map yang pernah dipasang ke dataset audit. */
  function loadMapRoute(mapId) {
    if (loadedRoutes[mapId]) return Promise.resolve(loadedRoutes[mapId]);
    if (routeLoading[mapId]) return routeLoading[mapId];
    routeLoading[mapId] = loadMapModule(mapId).then(function (mod) {
      loadedRoutes[mapId] = mod.route;
      buildRouteGround(mod.route);
      refreshRouteGroundVisibility();
      var loaded = JSON.parse(document.body.dataset.mountedMapRoutes || '[]');
      if (loaded.indexOf(mapId) < 0) loaded.push(mapId);
      document.body.dataset.mountedMapRoutes = JSON.stringify(loaded);
      console.info('[Kebun Raka route] modul map dipasang: ' + mapId +
        ' (' + mod.route.width + 'x' + mod.route.depth +
        ', batas ' + mod.route.maxMB + ' MB)');
      return mod.route;
    }).catch(function (err) {
      delete routeLoading[mapId];
      console.error('[Kebun Raka route] gagal memasang modul map ' + mapId, err);
      throw err;
    });
    return routeLoading[mapId];
  }

  /* Teleport antar route map: fade + nama map tujuan, scene map lama
     dilepas dan scene map tujuan dipasang, lalu Raka muncul di titik
     kedatangan map itu. */
  function fadeTeleport(mapId, x, z, angle, after) {
    var fade = document.getElementById('fade');
    var title = document.getElementById('fade-title');
    var text = document.getElementById('fade-text');
    mapFadeUntil = performance.now() + 4000;
    if (fade && title && text) {
      title.textContent = mapName(mapId);
      text.textContent = 'Memuat ' + mapName(mapId) + '...';
      fade.classList.add('show');
    }
    var minWait = new Promise(function (resolve) {
      setTimeout(resolve, reducedMotion ? 60 : 320);
    });
    Promise.all([loadMapRoute(mapId), minWait]).then(function (results) {
      var route = results[0];
      currentMap = mapId;
      mapFadeUntil = performance.now() + 350;
      teleport(x, z, angle);
      refreshRouteGroundVisibility();
      publishOriginalAssets(elapsed);
      if (fade) fade.classList.remove('show');
      onEvent({ type: 'area', name: mapName(mapId), blurb: route ? route.blurb : '' });
      /* Ensiklopedia bangunan: kunjungan pertama membuka entri. */
      var ENC_BY_MAP = {
        'taman': ['bangunan-taman', 'bangunan-rumah-warga'],
        'rumah-sultan': ['bangunan-rumah-sultan'],
        'jalan': ['bangunan-gerbang'],
        'interior-warteg': ['bangunan-warteg'],
        'interior-barbershop': ['bangunan-barbershop'],
        'interior-indomaret': ['bangunan-indomaret'],
        'interior-rumah-kakek': ['bangunan-rumah-kakek']
      };
      (ENC_BY_MAP[mapId] || []).forEach(unlockEncyclopedia);
      if (mapId.indexOf('wilayah-') === 0) {
        var regionId = mapId.replace('wilayah-', '').replace('-luar', '').replace('-dalam', '');
        unlockEncyclopedia('monster-mini-' + regionId);
        if (mapId.indexOf('-dalam') > 0) unlockEncyclopedia('monster-' + regionId);
      }
      if (after) after();
    }).catch(function () {
      mapFadeUntil = 0;
      if (fade) fade.classList.remove('show');
      toast('Gagal memuat ' + mapName(mapId) + '. Coba lagi sebentar lagi.', 4200);
    });
  }
  /* Titik teleport antar map utama: hanya petak gerbang/pintu yang
     persis (gx,gz, radius kecil selebar gerbang). Berjalan menyusuri
     jalan di sekitar gerbang TIDAK memicu teleport; petunjuk konteks
     "E — Ke ..." muncul tepat di petak gerbang dan teleport terjadi
     saat E ditekan. */
  var PORTALS = [
    { from: 'kebun', gx: 4.65, gz: 10.2, radius: 1.15,
      to: 'taman', x: 4.65, z: 15.3, angle: 0, label: 'Kampung Tengah' },
    { from: 'taman', gx: 4.65, gz: 13.9, radius: 1.15,
      to: 'kebun', x: 4.65, z: 8.9, angle: Math.PI, label: 'Kebun Kakek Tono' },
    { from: 'taman', gx: 7.2, gz: 36.5, radius: 1.15,
      to: 'jalan', x: 7.2, z: 38.6, angle: 0, label: 'Jalan Kampung' },
    { from: 'jalan', gx: 7.2, gz: 37.2, radius: 1.15,
      to: 'taman', x: 7.2, z: 35.1, angle: Math.PI, label: 'Kampung Tengah' },
    { from: 'taman', gx: 13.6, gz: 23, radius: 1.2,
      to: 'rumah-sultan', x: 15.4, z: 23, angle: Math.PI / 2, label: 'Kawasan Sultan' },
    { from: 'rumah-sultan', gx: 13.9, gz: 23, radius: 1.2,
      to: 'taman', x: 12.2, z: 23, angle: -Math.PI / 2, label: 'Kampung Tengah' },
    { from: 'rumah-sultan', gx: 26.5, gz: 23, radius: 1.25,
      to: 'wilayah-gua-mata-luar', x: 200, z: 4.55, angle: Math.PI, label: 'Gua Mata Satu',
      locked: function () {
        var def = REGION_BY_ID['gua-mata'];
        return regionUnlocked(def) ? null : def.locked;
      } }
  ];
  function nearestPortal() {
    if (state.dialogOpen || state.sleeping || externalPaused) return null;
    if (performance.now() < mapFadeUntil) return null;
    var best = null, bestD = Infinity;
    for (var i = 0; i < PORTALS.length; i++) {
      var portal = PORTALS[i];
      if (portal.from !== currentMap) continue;
      var d = Math.hypot(player.x - portal.gx, player.z - portal.gz);
      if (d < portal.radius && d < bestD) { best = portal; bestD = d; }
    }
    return best;
  }
  function usePortal(portal) {
    var lockedMsg = portal.locked ? portal.locked() : null;
    if (lockedMsg) {
      toast(lockedMsg, 3000);
      sfx('salah');
      return;
    }
    sfx('bicara');
    fadeTeleport(portal.to, portal.x, portal.z, portal.angle);
  }
  var lastArea = 'Kebun Kakek Tono';
  function checkArea() {
    var area = currentAreaName();
    if (area !== lastArea) {
      lastArea = area;
      var route = currentRoute();
      onEvent({ type: 'area', name: area, blurb: route ? route.blurb : '' });
    }
  }
  function nearInteriorDoor() {
    for (var i = 0; i < INTERIORS.length; i++) {
      var it = INTERIORS[i];
      if (Math.hypot(player.x - it.door.x, player.z - it.door.z) < 1.5) return it;
    }
    return null;
  }
  function currentInterior() {
    if (player.x <= 60) return null;
    for (var i = 0; i < INTERIORS.length; i++) {
      if (Math.abs(player.x - INTERIORS[i].cx) < 8) return INTERIORS[i];
    }
    return null;
  }
  function normalizeAngle(angle) {
    var a = angle % (Math.PI * 2);
    if (a > Math.PI) a -= Math.PI * 2;
    if (a < -Math.PI) a += Math.PI * 2;
    return a;
  }
  function teleport(x, z, angle) {
    angle = normalizeAngle(angle);
    player.x = x; player.z = z; player.angle = angle;
    player.vx = 0; player.vz = 0;
    player.faceX = Math.sin(angle); player.faceZ = Math.cos(angle);
    raka.root.position.set(x, 0, z);
    raka.root.rotation.y = angle;
    camTarget.set(x, 0.8, z);
    checkArea();
    updatePrompt();
  }



  /* ================= Pemain & masukan ================= */
  var player = {
    x: 0, z: 0.95, vx: 0, vz: 0,
    faceX: 0, faceZ: 1, angle: 0, walkPhase: 0, moving: false,
    actionAnim: 0, turnLean: 0
  };
  raka.root.position.set(player.x, 0, player.z);

  var keys = {};
  var joyVec = { x: 0, z: 0, active: false };
  /* Ketukan singkat WASD/panah tetap melangkah sekali, tidak hanya
     tombol yang ditahan lama. */
  var stepDir = { x: 0, z: 0 };
  var stepTime = 0;
  var stuckTime = 0;
  var stuckStart = { x: 0, z: 0 };

  /* Di mode lebar / Space game berjalan di dalam iframe: tombol keyboard
     hanya sampai ke sini kalau dokumen game sedang fokus. Klik di mana pun
     di area game mengambil fokus itu, dan petunjuk tampil selama belum fokus
     supaya pemain tahu kenapa WASD belum merespons. */
  var focusHint = document.getElementById('focus-hint');
  container.tabIndex = -1;
  renderer.domElement.tabIndex = -1;
  function grabFocus() {
    try { window.focus(); } catch (err) { /* abaikan */ }
    try { container.focus({ preventScroll: true }); }
    catch (err) { try { container.focus(); } catch (err2) { /* abaikan */ } }
  }
  function updateFocusHint() {
    var finePointer = !window.matchMedia || window.matchMedia('(pointer: fine)').matches;
    focusHint.classList.toggle('show', finePointer && !document.hasFocus());
  }
  document.addEventListener('pointerdown', function () {
    if (destroyed) return;
    grabFocus();
    setTimeout(updateFocusHint, 0);
  }, true);
  window.addEventListener('focus', function () { if (!destroyed) updateFocusHint(); });
  window.addEventListener('blur', function () {
    keys = {};
    updateFocusHint();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) keys = {};
  });

  /* Baca tombol dari e.code (posisi fisik) supaya tetap jalan di layout
     keyboard apa pun dan saat Caps Lock menyala; e.key jadi cadangan. */
  var CODE_KEYS = {
    KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyE: 'e', KeyQ: 'q',
    Space: ' ', ArrowUp: 'arrowup', ArrowDown: 'arrowdown',
    ArrowLeft: 'arrowleft', ArrowRight: 'arrowright',
    Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4', Digit5: '5', Digit6: '6',
    KeyB: 'b', KeyI: 'i', KeyL: 'l', KeyU: 'u', Escape: 'escape'
  };
  function normalizeKey(e) {
    if (e.code && CODE_KEYS[e.code]) return CODE_KEYS[e.code];
    return (e.key || '').toLowerCase();
  }
  window.addEventListener('keydown', function (e) {
    if (destroyed) return;
    var k = normalizeKey(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) e.preventDefault();
    focusHint.classList.remove('show');
    ensureAudio();
    keys[k] = true;
    if (e.repeat) return;
    if (k === 'w' || k === 'arrowup') { stepDir = { x: 0, z: -1 }; stepTime = 0.3; }
    if (k === 's' || k === 'arrowdown') { stepDir = { x: 0, z: 1 }; stepTime = 0.3; }
    if (k === 'a' || k === 'arrowleft') { stepDir = { x: -1, z: 0 }; stepTime = 0.3; }
    if (k === 'd' || k === 'arrowright') { stepDir = { x: 1, z: 0 }; stepTime = 0.3; }
    if (k === 'b' || k === 'i') { onEvent({ type: 'key', key: 'bag' }); return; }
    if (k === 'l') { onEvent({ type: 'key', key: 'quests' }); return; }
    if (k === 'escape') {
      if (externalPaused) { onEvent({ type: 'key', key: 'escape' }); return; }
      var helpNow = document.getElementById('help');
      if (helpNow && helpNow.classList.contains('open')) {
        helpNow.classList.remove('open');
        grabFocus();
        return;
      }
      if (state.dialogOpen) { closeDialog(true); return; }
      onEvent({ type: 'key', key: 'escape' });
      return;
    }
    if (k === 'u' && !externalPaused && !state.dialogOpen && !state.sleeping) {
      freePlayer(false);
      return;
    }
    if (externalPaused) return;
    if (k === 'e' || k === ' ') doAction();
    if (k === '1') setTool('cangkul');
    if (k === '2') { if (state.tool === 'bibit') { cycleSeed(); updatePrompt(); } else setTool('bibit'); }
    if (k === '3') setTool('gembor');
    if (k === '4') setTool('tangan');
    if (k === '5') setWeapon('sabit');
    if (k === '6') setWeapon('palu');
    if (k === 'q') {
      var i = TOOLS.indexOf(state.tool);
      setTool(TOOLS[(i + 1) % TOOLS.length]);
    }
  }, true);
  window.addEventListener('keyup', function (e) { if (!destroyed) keys[normalizeKey(e)] = false; }, true);

  /* joystick sentuh + mouse */
  var joyEl = document.getElementById('joystick');
  var stickEl = document.getElementById('stick');
  var joyPointer = null;
  function joyMove(e) {
    var r = joyEl.getBoundingClientRect();
    var dx = e.clientX - (r.left + r.width / 2);
    var dy = e.clientY - (r.top + r.height / 2);
    var max = r.width / 2 - 8;
    var len = Math.hypot(dx, dy);
    if (len > max) { dx = dx / len * max; dy = dy / len * max; len = max; }
    stickEl.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    var dead = 7;
    if (len < dead) { joyVec.x = 0; joyVec.z = 0; }
    else {
      var analog = Math.min(1, (len - dead) / Math.max(1, max - dead));
      joyVec.x = dx / len * analog;
      joyVec.z = dy / len * analog;
    }
  }
  joyEl.addEventListener('pointerdown', function (e) {
    ensureAudio();
    joyPointer = e.pointerId;
    joyEl.setPointerCapture(e.pointerId);
    joyVec.active = true;
    joyMove(e);
    e.preventDefault();
  });
  joyEl.addEventListener('pointermove', function (e) { if (e.pointerId === joyPointer) joyMove(e); });
  function joyEnd(e) {
    if (e.pointerId !== joyPointer) return;
    joyPointer = null; joyVec.active = false; joyVec.x = 0; joyVec.z = 0;
    stickEl.style.transform = 'translate(0,0)';
  }
  joyEl.addEventListener('pointerup', joyEnd);
  joyEl.addEventListener('pointercancel', joyEnd);

  /* Tombol yang habis diklik jangan menahan fokus: kalau tidak, Spasi
     berikutnya malah mengklik ulang tombol itu. Kembalikan fokus ke game. */
  document.getElementById('action-btn').addEventListener('click', function (e) {
    ensureAudio(); doAction(); e.currentTarget.blur(); grabFocus();
  });
  document.querySelectorAll('.tool').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      ensureAudio();
      if (btn.getAttribute('data-tool') === 'bibit' && state.tool === 'bibit') { cycleSeed(); updatePrompt(); }
      else setTool(btn.getAttribute('data-tool'));
      e.currentTarget.blur(); grabFocus();
    });
  });
  document.querySelectorAll('.weapon-btn').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      ensureAudio(); setWeapon(btn.getAttribute('data-weapon'));
      e.currentTarget.blur(); grabFocus();
    });
  });
  var helpEl = document.getElementById('help');
  document.getElementById('help-btn').addEventListener('click', function (e) {
    helpEl.classList.toggle('open');
    e.currentTarget.blur(); grabFocus();
  });
  document.getElementById('dialog').addEventListener('click', function () { advanceDialog(); });
  ['dialog-close-x', 'dialog-close'].forEach(function (id) {
    var btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      e.currentTarget.blur();
      closeDialog(true);
    });
  });
  ['help-close-x', 'help-close'].forEach(function (id) {
    var btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      helpEl.classList.remove('open');
      e.currentTarget.blur();
      grabFocus();
    });
  });
  var freeBtn = document.getElementById('free-btn');
  if (freeBtn) {
    freeBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      helpEl.classList.remove('open');
      e.currentTarget.blur();
      freePlayer(false);
    });
  }
  renderer.domElement.addEventListener('pointerdown', ensureAudio);

  /* ================= Suara sederhana ================= */
  var audioCtx = null;
  function ensureAudio() {
    if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    } catch (err) { audioCtx = null; }
  }
  function blip(freq, dur, type, gain, slideTo) {
    if (!audioCtx) return;
    var t = audioCtx.currentTime;
    var osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  function sfx(name) {
    if (name === 'cangkul') blip(140, 0.16, 'triangle', 0.14, 70);
    else if (name === 'bibit') { blip(620, 0.1, 'sine', 0.07); setTimeout(function () { blip(880, 0.12, 'sine', 0.06); }, 70); }
    else if (name === 'gembor') blip(900, 0.35, 'sine', 0.045, 420);
    else if (name === 'panen') { blip(740, 0.1, 'triangle', 0.09); setTimeout(function () { blip(1100, 0.16, 'triangle', 0.09); }, 90); }
    else if (name === 'salah') blip(200, 0.16, 'square', 0.035, 160);
    else if (name === 'bicara') blip(520, 0.09, 'sine', 0.05);
    else if (name === 'tidur') blip(392, 0.5, 'sine', 0.06, 262);
  }

  /* ================= Partikel umpan balik ================= */
  var particles = [];
  var particleGeo = new THREE.SphereGeometry(0.045, 7, 6);
  function burst(x, y, z, color, count, spread, up) {
    for (var i = 0; i < count; i++) {
      var m = new THREE.Mesh(particleGeo, new THREE.MeshBasicMaterial({ color: color, transparent: true }));
      m.position.set(x, y, z);
      scene.add(m);
      particles.push({
        mesh: m, life: 0, maxLife: 0.55 + Math.random() * 0.35,
        vx: (Math.random() - 0.5) * spread, vy: up * (0.6 + Math.random() * 0.8),
        vz: (Math.random() - 0.5) * spread
      });
    }
  }
  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life += dt;
      p.vy -= 5.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.material.opacity = Math.max(0, 1 - p.life / p.maxLife);
      if (p.life >= p.maxLife || p.mesh.position.y < 0.03) {
        scene.remove(p.mesh); p.mesh.material.dispose();
        particles.splice(i, 1);
      }
    }
  }

  /* ================= HUD & pesan ================= */
  var el = {
    day: document.getElementById('hud-day'), clock: document.getElementById('hud-clock'),
    season: document.getElementById('hud-season'), money: document.getElementById('hud-money'),
    harvest: document.getElementById('hud-harvest'), staminaNum: document.getElementById('hud-stamina-num'),
    staminaFill: document.getElementById('stamina-fill'), toast: document.getElementById('toast'),
    prompt: document.getElementById('prompt'), objective: document.getElementById('objective-progress'),
    areaTitle: document.getElementById('objective-title')
  };
  function formatRp(n) { return 'Rp' + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function seasonName() {
    if (state.day <= 30) return 'Awal Kemarau';
    if (state.day <= 60) return 'Puncak Kemarau';
    if (state.day <= 90) return 'Awal Hujan';
    return 'Puncak Hujan';
  }
  function updateHUD() {
    el.day.textContent = 'Hari ke-' + state.day;
    el.season.textContent = seasonName();
    var h = Math.floor(state.minutes / 60), m = Math.floor(state.minutes % 60);
    el.clock.textContent = (h < 10 ? '0' : '') + h + '.' + (m < 10 ? '0' : '') + m;
    el.money.textContent = formatRp(state.money);
    el.harvest.textContent =
      CROP_IDS.reduce(function (sum, id) { return sum + itemQty(seedItemId(id)); }, 0) + ' / ' +
      CROP_IDS.reduce(function (sum, id) { return sum + itemQty(id); }, 0);
    emitState();
    el.staminaNum.textContent = Math.round(state.stamina);
    el.staminaFill.style.width = Math.max(0, state.stamina) + '%';
    el.staminaFill.className = state.stamina <= 15 ? 'critical' : (state.stamina <= 35 ? 'low' : '');
    el.staminaFill.id = 'stamina-fill';
  }
  var toastTimer = null;
  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, Math.min(ms || 2600, 3000));
  }
  function setTool(tool) {
    state.tool = tool;
    state.fertilizerMode = false;
    document.querySelectorAll('.tool').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tool') === tool);
    });
    updatePrompt();
  }
  function suggestedTool(plot) {
    if (!plot) return null;
    if (state.fertilizerMode) return null;
    if (plot.status === 'kosong') return 'cangkul';
    if (plot.status === 'tercangkul') return 'bibit';
    if (plot.stage >= 2) return 'tangan';
    return plot.watered ? null : 'gembor';
  }
  function updateToolbarContext(plot) {
    var toolbar = document.getElementById('toolbar');
    if (!toolbar) return;
    var show = !!plot && !state.dialogOpen && !state.sleeping && !externalPaused;
    toolbar.classList.toggle('context-visible', show);
    toolbar.setAttribute('aria-hidden', show ? 'false' : 'true');
    var suggested = show ? suggestedTool(plot) : null;
    document.querySelectorAll('.tool').forEach(function (btn) {
      var isSuggested = btn.getAttribute('data-tool') === suggested;
      btn.classList.toggle('suggested', isSuggested);
      btn.setAttribute('aria-pressed', btn.getAttribute('data-tool') === state.tool ? 'true' : 'false');
      if (isSuggested) btn.setAttribute('title', 'Saran untuk petak ini');
      else btn.removeAttribute('title');
    });
  }

  /* ================= Interaksi ================= */
  var INTERACT_RADIUS = 1.6; /* radius interaksi (referensi Stardew) */
  function facedPlot() {
    var tx = player.x + player.faceX * 1.02;
    var tz = player.z + player.faceZ * 1.02;
    var col = Math.round((tx - GRID_X0) / TILE);
    var row = Math.round((tz - GRID_Z0) / TILE);
    if (col < 0 || col >= GRID || row < 0 || row >= GRID) return null;
    var plot = plots[row * GRID + col];
    if (Math.abs(plot.x - tx) > TILE * 0.62 || Math.abs(plot.z - tz) > TILE * 0.62) return null;
    if (Math.hypot(plot.x - player.x, plot.z - player.z) > INTERACT_RADIUS) return null;
    return plot;
  }
  function nearKakek() { return Math.hypot(player.x - KAKEK_POS.x, player.z - KAKEK_POS.z) < INTERACT_RADIUS; }
  function nearHouseDoor() { return Math.hypot(player.x - HOUSE.doorX, player.z - HOUSE.doorZ) < INTERACT_RADIUS; }
  function nearShip() { return Math.hypot(player.x - SHIP_POS.x, player.z - SHIP_POS.z) < INTERACT_RADIUS; }
  function nearCompost() { return Math.hypot(player.x - COMPOST_POS.x, player.z - COMPOST_POS.z) < INTERACT_RADIUS; }
  function nearFlowerBed() {
    for (var i = 0; i < FLOWER_BEDS.length; i++) {
      var b = FLOWER_BEDS[i];
      var dx = Math.max(Math.abs(player.x - b.x) - b.w / 2, 0);
      var dz = Math.max(Math.abs(player.z - b.z) - b.d / 2, 0);
      if (Math.hypot(dx, dz) < 1.05) return i;
    }
    return -1;
  }

  function stageName(plot) {
    var nm = cropDef(plot.crop).name;
    return plot.stage >= 2 ? nm + ' siap panen'
      : plot.stage === 1 ? nm + ' sedang tumbuh (' + (plot.growth || 0) + '/' + (plot.need || 2) + ' hari)'
      : 'tunas ' + nm + ' (' + (plot.growth || 0) + '/' + (plot.need || 2) + ' hari)';
  }
  function plotHint(plot) {
    if (!plot) return null;
    if (state.fertilizerMode) {
      if (plot.status === 'tertanam' && plot.stage < 2) return '<b>E</b> Pakai Pupuk Kompos di petak ini';
      if (plot.status === 'tertanam') return 'Sudah siap panen, tidak perlu pupuk.';
      return 'Pupuk dipakai di petak yang sudah ditanami.';
    }
    if (plot.status === 'kosong') {
      return state.tool === 'cangkul'
        ? '<b>E</b> Cangkul petak ini'
        : 'Petak kosong. Pakai <b>Cangkul (1)</b> dulu.';
    }
    if (plot.status === 'tercangkul') {
      if (state.tool === 'bibit') {
        var seedNow = currentSeed();
        var seedQty = itemQty(seedItemId(seedNow));
        return seedQty > 0
          ? '<b>E</b> Tanam ' + ITEM_NAMES[seedItemId(seedNow)] + ' ×' + seedQty +
            ' · ' + cropNeedDays(seedNow) + ' hari' +
            (cropDef(seedNow).seasons.indexOf(seasonName()) >= 0 ? ' · musim cocok' : ' · luar musim +1') +
            ' · <b>2</b> ganti bibit'
          : 'Bibit di tas habis. Beli bibit di Toko Kelontong atau Warung Madura.';
      }
      if (state.tool === 'gembor') return plot.watered ? 'Petak sudah basah.' : '<b>E</b> Siram petak';
      return 'Petak tercangkul. Tanam <b>Bibit (2)</b>.';
    }
    /* tertanam */
    if (plot.stage >= 2) {
      return state.tool === 'tangan'
        ? '<b>E</b> Panen ' + cropDef(plot.crop).name + ' (masuk tas)'
        : cropDef(plot.crop).name + ' siap panen. Pakai <b>Panen (4)</b>.';
    }
    if (state.tool === 'gembor') return plot.watered ? stageName(plot) + ', sudah disiram hari ini.' : '<b>E</b> Siram ' + stageName(plot);
    return stageName(plot) + (plot.watered ? ', sudah disiram.' : ', belum disiram hari ini. Pakai <b>Gembor (3)</b>.');
  }
  function updatePrompt() {
    if (state.dialogOpen || state.sleeping || externalPaused) {
      el.prompt.style.display = 'none';
      updateToolbarContext(null);
      updateWeaponToolbar();
      return;
    }
    updateWeaponToolbar();
    el.prompt.style.display = '';
    var html;
    var interiorNow = currentInterior();
    var doorShop = nearInteriorDoor();
    if (interiorNow && player.z > interiorNow.exitPromptZ) {
      updateToolbarContext(null);
      html = '<b>E</b> Keluar ke Jalan Kampung';
      if (el.prompt.innerHTML !== html) el.prompt.innerHTML = html;
      return;
    }
    if (doorShop) {
      updateToolbarContext(null);
      html = '<b>E</b> Masuk ' + doorShop.name.charAt(0) + doorShop.name.slice(1).toLowerCase();
      if (el.prompt.innerHTML !== html) el.prompt.innerHTML = html;
      return;
    }
    var portal = nearestPortal();
    if (portal) {
      updateToolbarContext(null);
      html = '<b>E</b> — Ke ' + portal.label;
      if (el.prompt.innerHTML !== html) el.prompt.innerHTML = html;
      return;
    }
    var npc = nearNpc();
    var bedIdx = nearFlowerBed();
    var qPoint = nearQuestPoint();
    var animal = nearAnimal();
    var regionThing = nearRegionThing();
    if (regionThing) {
      updateToolbarContext(null);
      html = '<b>E</b> ' + regionThing.label;
    }
    else if (animal) {
      updateToolbarContext(null);
      html = animalPrompt(animal);
    }
    else if (qPoint) { updateToolbarContext(null); html = '<b>E</b> ' + qPoint.point.label + ' (misi ' + qPoint.def.name + ')'; }
    else if (npc) { updateToolbarContext(null); html = npc.id === 'papan'
      ? '<b>E</b> Baca Papan Pengumuman'
      : (npc.knock
        ? '<b>E</b> Ketuk pintu ' + npc.name
        : '<b>E</b> Bicara dengan ' + npc.name); }
    else if (nearShip()) { updateToolbarContext(null);
      var bagCrops = CROP_IDS.filter(function (id) { return itemQty(id) > 0; });
      var bagValue = bagCrops.reduce(function (sum, id) {
        return sum + itemQty(id) * cropSellPrice(id);
      }, 0);
      html = bagCrops.length
        ? '<b>E</b> Jual hasil panen di kotak penjualan (' +
          bagCrops.map(function (id) { return itemQty(id) + ' ' + cropDef(id).name; }).join(', ') +
          ') +' + formatRp(bagValue)
        : 'Kotak penjualan. Bawa hasil panen dari tas untuk dijual di sini.';
    }
    else if (nearCompost()) { updateToolbarContext(null); html = state.compostAvailable
      ? '<b>E</b> Ambil Pupuk Kompos'
      : 'Kompos sedang diproses. Besok ada pupuk lagi.'; }
    else if (bedIdx >= 0) { updateToolbarContext(null); html = state.flowerPicked[bedIdx]
      ? 'Bunga di taman ini sudah dipetik hari ini.'
      : '<b>E</b> Petik Bunga'; }
    else if (currentMap === 'interior-rumah-kakek' && Math.hypot(player.x - 125.1, player.z + 1.2) < 1.9) {
      updateToolbarContext(null); html = '<b>E</b> Tidur, lanjut ke hari berikutnya';
    }
    else if (currentMap === 'interior-rumah-kakek' && player.z > 2.1) {
      updateToolbarContext(null); html = '<b>E</b> Keluar ke Kebun Kakek Tono';
    }
    else if (nearHouseDoor()) { updateToolbarContext(null); html = '<b>E</b> Masuk Rumah Kakek'; }
    else if (currentMap === 'kebun' && Math.hypot(player.x - POND.x, player.z - POND.z) < 4.2) {
      updateToolbarContext(null);
      html = fishingUntil > performance.now()
        ? 'Menunggu ikan menggigit...'
        : '<b>E</b> Memancing di kolam';
    }
    else {
      var targetPlot = facedPlot();
      updateToolbarContext(targetPlot);
      var hint = plotHint(targetPlot);
      html = hint || null;
    }
    if (!html) { el.prompt.style.display = 'none'; return; }
    el.prompt.style.display = '';
    if (el.prompt.innerHTML !== html) el.prompt.innerHTML = html;
  }

  function farmStaminaCost(tool, count) {
    var off = Math.min(30, (skillLevel('bertani') - 1) * 3);
    return Math.max(1, Math.round(COST[tool] * (count || 1) * (1 - off / 100)));
  }
  function spendStamina(tool, count) {
    var cost = farmStaminaCost(tool, count);
    if (state.stamina < cost) {
      toast('Stamina Raka habis. Tidur di depan pintu rumah Kakek untuk memulihkannya.');
      sfx('salah');
      return false;
    }
    state.stamina = Math.max(0, state.stamina - cost);
    return true;
  }

  function doAction() {
    if (state.sleeping || externalPaused) return;
    if (state.dialogOpen) { advanceDialog(); return; }
    var interiorNow = currentInterior();
    if (interiorNow && player.z > interiorNow.exitPromptZ) {
      sfx('bicara');
      fadeTeleport('jalan', interiorNow.exitTo.x, interiorNow.exitTo.z, Math.PI);
      toast('Kembali ke Jalan Kampung.');
      return;
    }
    var doorShop = nearInteriorDoor();
    if (doorShop) {
      sfx('bicara');
      fadeTeleport(doorShop.cx === 80 ? 'interior-warteg' :
        doorShop.cx === 96 ? 'interior-barbershop' : 'interior-indomaret',
        doorShop.cx, doorShop.spawnZ, Math.PI);
      return;
    }
    var portal = nearestPortal();
    if (portal) { usePortal(portal); return; }
    var qPoint = nearQuestPoint();
    if (qPoint) { doQuestPoint(qPoint); return; }
    var regionThing = nearRegionThing();
    if (regionThing) { doRegionThing(regionThing); return; }
    var animal = nearAnimal();
    if (animal) { doAnimalAction(animal); return; }
    var npc = nearNpc();
    if (npc) { openDialog(npc); return; }
    if (nearShip()) {
      var sellIds = CROP_IDS.filter(function (id) { return itemQty(id) > 0; });
      if (!sellIds.length) { toast('Tidak ada hasil panen di tas. Panen dulu, lalu jual di kotak ini.'); sfx('salah'); return; }
      var sellTotal = 0;
      var sellParts = [];
      sellIds.forEach(function (id) {
        var qty = itemQty(id);
        sellTotal += qty * cropSellPrice(id);
        sellParts.push(qty + ' ' + cropDef(id).name);
        removeItem(id, qty);
      });
      state.money += sellTotal;
      state.salesTotal = (state.salesTotal || 0) + sellTotal;
      player.actionAnim = 1;
      burst(SHIP_POS.x, 1.0, SHIP_POS.z, 0xffd93b, 18, 1.6, 2.0);
      sfx('panen');
      toast(sellParts.join(', ') + ' terjual, +' + formatRp(sellTotal) + '. Uangmu sekarang ' + formatRp(state.money) + '.');
      updateHUD(); updatePrompt();
      return;
    }
    if (nearCompost()) {
      if (!state.compostAvailable) { toast('Komposnya belum jadi. Besok pagi ada Pupuk Kompos lagi.'); sfx('salah'); return; }
      state.compostAvailable = false;
      addItem('pupuk', 1);
      player.actionAnim = 1;
      burst(COMPOST_POS.x, 0.7, COMPOST_POS.z, 0x74b34e, 12, 1.2, 1.4);
      sfx('bibit');
      toast('Dapat 1 Pupuk Kompos, masuk tas. Pakai dari tas (B) pada petak yang ditanami.');
      updateHUD(); updatePrompt();
      return;
    }
    var bedIdx = nearFlowerBed();
    if (bedIdx >= 0) {
      if (state.flowerPicked[bedIdx]) { toast('Bunga di taman ini sudah kamu petik hari ini. Besok mekar lagi.'); sfx('salah'); return; }
      state.flowerPicked[bedIdx] = true;
      addItem('bunga', 1);
      player.actionAnim = 1;
      burst(player.x, 0.8, player.z, 0xec4899, 12, 1.2, 1.6);
      sfx('bibit');
      toast('Dapat 1 Bunga, masuk tas. Nadia dan Nenek Aminah suka bunga.');
      updateHUD(); updatePrompt();
      return;
    }
    if (currentMap === 'interior-rumah-kakek' && Math.hypot(player.x - 125.1, player.z + 1.2) < 1.9) {
      sleep(false); return;
    }
    if (currentMap === 'interior-rumah-kakek' && player.z > 2.1) {
      fadeTeleport('kebun', HOUSE.doorX, HOUSE.doorZ + 0.9, 0);
      return;
    }
    if (nearHouseDoor()) {
      fadeTeleport('interior-rumah-kakek', 128, 2.3, Math.PI);
      return;
    }
    if (currentMap === 'kebun' && Math.hypot(player.x - POND.x, player.z - POND.z) < 4.2 &&
        !facedPlot()) {
      if (fishingUntil > performance.now()) return;
      var waitMs = 2600 * (1 - (skillLevel('memancing') - 1) * 0.05);
      fishingUntil = performance.now() + waitMs;
      player.actionAnim = 1;
      toast('Raka melempar kail ke kolam...', 3000);
      updatePrompt();
      setTimeout(function () {
        fishingUntil = 0;
        var rare = Math.random() * 100 < 5 + (skillLevel('memancing') - 1) * 2;
        var item = rare ? 'ikan-langka' : 'ikan';
        var qty = skillLevel('memancing') >= 6 && Math.random() < 0.15 ? 2 : 1;
        addItem(item, qty);
        gainSkillXp('memancing', rare ? 50 : 20);
        burst(POND.x, 0.5, POND.z, 0x5ec8f2, 14, 1.4, 1.6);
        sfx('panen');
        toast('Dapat ' + qty + ' ' + ITEM_NAMES[item] + '! Masuk tas, bisa dijual di Warteg atau Warung Bakso.', 3000);
        emitState(); updateHUD(); updatePrompt();
      }, waitMs);
      return;
    }
    var plot = facedPlot();
    if (!plot) {
      toast('Tidak ada yang bisa dilakukan di sini. Hadapi petak tanaman, warga, atau pintu rumah.');
      sfx('salah');
      return;
    }
    if (state.fertilizerMode) {
      if (plot.status !== 'tertanam') { toast('Pupuk dipakai di petak yang sudah ditanami.'); sfx('salah'); return; }
      if (plot.stage >= 2) { toast(cropDef(plot.crop).name + ' ini sudah siap panen, tidak perlu pupuk.'); sfx('salah'); return; }
      if (itemQty('pupuk') <= 0) { state.fertilizerMode = false; toast('Pupuk Kompos di tas habis.'); sfx('salah'); return; }
      removeItem('pupuk', 1);
      plot.growth = Math.min(plot.need || 2, (plot.growth || 0) + 1);
      syncPlotStage(plot);
      refreshPlot(plot);
      questAction('fertilize');
      gainSkillXp('bertani', 5);
      player.actionAnim = 1;
      burst(plot.x, 0.6, plot.z, 0x74b34e, 16, 1.4, 1.8);
      sfx('bibit');
      if (itemQty('pupuk') <= 0) state.fertilizerMode = false;
      toast(plot.stage >= 2
        ? 'Dipupuk! ' + cropDef(plot.crop).name + ' langsung siap panen.'
        : 'Dipupuk! ' + cropDef(plot.crop).name + ' tumbuh 1 hari lebih cepat.');
      updateHUD(); updatePrompt();
      return;
    }
    player.actionAnim = 1;
    /* Aksi tani multi-petak (skill Bertani): pola mengikuti level,
       petak tidak valid dilewati, bibit/stamina per petak yang dikerjakan. */
    var farmTargets = (function () {
      var size = farmPatternSize();
      if (size === 1) return [plot];
      var fx = Math.round(Math.sin(player.angle)), fz = Math.round(Math.cos(player.angle));
      var offsets = [];
      if (size === 3) offsets = [[0, 0], [fx, fz], [fx * 2, fz * 2]];
      else if (size === 5) offsets = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
      else if (size === 9) {
        for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) offsets.push([a, b]);
      } else {
        for (var c = 0; c < 4; c++) for (var d = 0; d < 4; d++) offsets.push([c - 1, d - 1]);
      }
      var list = [];
      offsets.forEach(function (o) {
        var col = plot.col + o[0], row = plot.row + o[1];
        if (col < 0 || row < 0 || col >= GRID || row >= GRID) return;
        var target = plots[row * GRID + col];
        if (target && list.indexOf(target) < 0) list.push(target);
      });
      return list;
    })();
    if (state.tool === 'cangkul') {
      var diggable = farmTargets.filter(function (t) { return t.status === 'kosong'; });
      if (!diggable.length) { toast('Petak ini sudah tercangkul.'); sfx('salah'); return; }
      if (!spendStamina('cangkul', diggable.length)) return;
      diggable.forEach(function (t) {
        t.status = 'tercangkul'; t.watered = false; refreshPlot(t);
        burst(t.x, 0.3, t.z, 0x8a6844, 8, 1.4, 1.4);
      });
      sfx('cangkul');
      gainSkillXp('bertani', 5 * diggable.length);
      toast(diggable.length + ' petak tercangkul. Sekarang tanam bibit pilihanmu (tombol 2, tekan lagi untuk ganti jenis).');
    } else if (state.tool === 'bibit') {
      var plantable = farmTargets.filter(function (t) { return t.status === 'tercangkul'; });
      if (!plantable.length) {
        toast(plot.status === 'tertanam' ? 'Petak ini sudah ada tanamannya.'
          : 'Cangkul dulu petaknya (tombol 1), baru tanam bibit.');
        sfx('salah'); return;
      }
      var seedCrop = currentSeed();
      selectedSeed = seedCrop;
      plantable = plantable.slice(0, Math.max(0, itemQty(seedItemId(seedCrop))));
      if (!plantable.length) {
        toast(ITEM_NAMES[seedItemId(seedCrop)] + ' di tas habis. Beli bibit di Toko Kelontong (lengkap) atau Warung Madura, atau tekan 2 untuk ganti jenis bibit.');
        sfx('salah'); return;
      }
      if (!spendStamina('bibit', plantable.length)) return;
      var needDays = cropNeedDays(seedCrop);
      plantable.forEach(function (t) {
        removeItem(seedItemId(seedCrop), 1);
        t.status = 'tertanam'; t.crop = seedCrop; t.growth = 0; t.need = needDays;
        syncPlotStage(t); refreshPlot(t);
        burst(t.x, 0.35, t.z, 0x63d06e, 6, 1.0, 1.1);
      });
      sfx('bibit');
      gainSkillXp('bertani', 5 * plantable.length);
      toast(plantable.length + ' ' + ITEM_NAMES[seedItemId(seedCrop)] + ' tertanam. Tumbuh ' + needDays +
        ' hari disiram' + (cropDef(seedCrop).seasons.indexOf(seasonName()) >= 0 ? ' (musim cocok).' : ' (luar musim cocok, +1 hari).') +
        ' Siram dengan Gembor (tombol 3).');
    } else if (state.tool === 'gembor') {
      var waterable = farmTargets.filter(function (t) {
        return t.status !== 'kosong' && !t.watered;
      });
      if (!waterable.length) {
        toast(plot.status === 'kosong' ? 'Petak kosong belum perlu disiram. Cangkul dulu (tombol 1).'
          : 'Petak ini sudah basah hari ini.');
        sfx('salah'); return;
      }
      if (!spendStamina('gembor', waterable.length)) return;
      var wateredPlanted = 0;
      waterable.forEach(function (t) {
        t.watered = true; refreshPlot(t);
        if (t.status === 'tertanam') wateredPlanted += 1;
        burst(t.x, 0.75, t.z, 0x5ec8f2, 10, 1.3, 0.4);
      });
      if (wateredPlanted) questAction('water');
      sfx('gembor');
      gainSkillXp('bertani', 3 * waterable.length);
      toast(waterable.length + ' petak disiram. Tanaman yang disiram akan tumbuh malam ini.');
    } else if (state.tool === 'tangan') {
      var harvestable = farmTargets.filter(function (t) {
        return t.status === 'tertanam' && t.stage >= 2;
      });
      if (!harvestable.length) {
        toast(plot.status !== 'tertanam' ? 'Belum ada tanaman di petak ini.'
          : stageName(plot) + '. Siram tiap hari, panen setelah siap.');
        sfx('salah'); return;
      }
      if (!spendStamina('tangan', harvestable.length)) return;
      var gained = 0;
      var gainedByCrop = {};
      harvestable.forEach(function (t) {
        var cropId = t.crop || 'kangkung';
        t.status = 'kosong'; t.stage = -1; t.watered = false; t.growth = 0; refreshPlot(t);
        state.harvested += 1;
        var qty = 1;
        if (Math.random() * 100 < (skillLevel('bertani') - 1) * 3) qty = 2;
        gained += qty;
        gainedByCrop[cropId] = (gainedByCrop[cropId] || 0) + qty;
        addItem(cropId, qty);
        questAction('harvest:' + cropId + ':1');
        burst(t.x, 0.7, t.z, 0xffd93b, 12, 1.8, 2.0);
      });
      var gainedText = Object.keys(gainedByCrop).map(function (id) {
        return gainedByCrop[id] + ' ' + cropDef(id).name;
      }).join(', ');
      sfx('panen');
      gainSkillXp('bertani', 10 * harvestable.length);
      if (!state.firstHarvestDone) {
        state.firstHarvestDone = true;
        updateTreeHealth();
        toast('Panen pertama! ' + gainedText + ' masuk tas. Jual di kotak penjualan dekat gudang. Lihat, tunas hijau muncul di pohon rambutan.', 3000);
      } else {
        toast(gainedText + ' dipanen dari ' + harvestable.length + ' petak dan masuk tas.');
      }
    }
    updateHUD();
    updatePrompt();
  }

  /* ================= Dialog Kakek Tono ================= */
  var dialogEl = document.getElementById('dialog');
  var dialogLine = document.getElementById('dialog-line');
  var dialogNext = document.getElementById('dialog-next');
  /* Efek mengetik ala game modern: E/klik saat mengetik = tampilkan penuh. */
  var dialogTyping = { full: '', shown: 0, done: true };
  function startDialogLine(text) {
    dialogTyping.full = text || '';
    dialogTyping.shown = reducedMotion ? dialogTyping.full.length : 0;
    dialogTyping.done = dialogTyping.shown >= dialogTyping.full.length;
    dialogLine.textContent = dialogTyping.full.slice(0, dialogTyping.shown);
    if (dialogNext) dialogNext.style.visibility = dialogTyping.done ? 'visible' : 'hidden';
  }
  function completeDialogLine() {
    dialogTyping.shown = dialogTyping.full.length;
    dialogTyping.done = true;
    dialogLine.textContent = dialogTyping.full;
    if (dialogNext) dialogNext.style.visibility = 'visible';
  }
  function updateDialogTyping(dt) {
    if (!state.dialogOpen || dialogTyping.done) return;
    dialogTyping.shown = Math.min(dialogTyping.full.length,
      dialogTyping.shown + dt * 48);
    dialogLine.textContent = dialogTyping.full.slice(0, Math.floor(dialogTyping.shown));
    if (dialogTyping.shown >= dialogTyping.full.length) completeDialogLine();
  }
  function kakekLines() {
    if (state.harvested > 0 && !state.talkedToday.kakek) {
      return [
        'Nah, itu baru cucuku. Panen pertamamu sudah jadi bukti.',
        'Lihat pohon rambutan itu, Raka. Tunas hijaunya mulai muncul. Dia hidup lagi kalau kebun ini kamu rawat terus.',
        'Teruskan. Siram tiap hari, jangan serakah, dan kebun ini akan jadi milikmu.'
      ];
    }
    if (state.day === 1 && !state.talkedToday.kakek) {
      return [
        'Raka, akhirnya kamu datang juga. Kakek sudah menunggu.',
        'Kebun ini dulu subur, sekarang kering. Pohon rambutan raksasa itu jantungnya. Kalau kebunnya hidup lagi, pohonnya ikut hidup.',
        'Mulai dari petak di selatan pohon. Cangkul, tanam kangkung, lalu siram setiap hari. Dua malam disiram, kangkung siap dipanen.',
        'Kalau capek, tidur saja di rumah. Kakek di sini kalau kamu butuh petunjuk.'
      ];
    }
    var tips = [
      'Tanaman hanya tumbuh kalau disiram hari itu. Kemarau begini tanah cepat kering, Raka.',
      'Kangkung butuh dua malam untuk siap panen. Tunas dulu, baru rimbun.',
      'Staminamu terbatas. Jangan paksakan semua petak dalam sehari, tidur juga bagian dari berkebun.',
      'Ikan di kolam timur laut itu sehat. Nanti kalau kebun sudah jalan, Kakek ajari memancing.',
      'Pohon rambutan itu favoritmu, Nadia, dan Kevin waktu kecil. Rawat kebunnya, dia akan berbuah lagi di musim hujan.',
      'Hasil panen masuk tasmu. Jual Kangkung di kotak penjualan dekat gudang, jangan dibiarkan menumpuk.',
      'Tumpukan kompos dekat gudang menghasilkan pupuk tiap hari. Pupuk mempercepat tumbuh satu tahap.'
    ];
    return [tips[(state.day + state.harvested) % tips.length]];
  }
  function nadiaLines() {
    if (state.firstHarvestDone && !state.talkedToday.nadia && state.harvested < 6) {
      return [
        'Raka! Lihat pohon rambutannya, ada tunas hijau baru. Sudah lama sekali aku tidak melihatnya hidup.',
        'Dulu kita bertiga rebutan rambutan di bawah pohon itu. Kamu masih ingat, kan?',
        'Teruskan merawat kebunnya. Aku bantu jaga bunga dan kolamnya.'
      ];
    }
    if (state.day === 1 && !state.talkedToday.nadia) {
      return [
        'Eh, Raka? Benar-benar kamu? Sudah bertahun-tahun kamu tidak ke kebun Kakek.',
        'Aku yang selama ini membantu Kakek menyiram bunga dan memberi makan ikan. Jadi jangan kira kebun ini kosong tanpa yang peduli.',
        'Kalau kamu serius mau menghidupkan kebun ini lagi, buktikan. Petak kangkung itu awalnya. Pagiku di kebun dekat kolam, siang di Taman Kampung, sore dekat Toko Kelontong, petang dekat rumahku.'
      ];
    }
    if (state.harvested >= 6) {
      return [
        'Kebunnya mulai ramai lagi, Raka. Lebah sudah kembali ke taman bunga.',
        'Kevin kemarin diam-diam memperhatikanmu panen. Dia penasaran, cuma gengsi mengakuinya.'
      ];
    }
    var tips = [
      'Bunga di taman bisa dipetik sekali sehari tiap taman. Aku suka bunga, Nenek Aminah juga.',
      'Ikan di kolam paling aktif pagi hari. Nanti kalau kebun sudah subur, kita memancing bareng lagi seperti dulu.',
      'Kompos dekat gudang itu Kakek yang mengajari. Pupuknya membuat tanaman tumbuh lebih cepat.',
      'Jangan lupa menyiram. Di awal kemarau tanah cepat sekali kering.',
      'Kalau mencariku: pagi di kebun dekat kolam, siang di Taman Kampung, sore dekat Toko Kelontong, petang dekat rumahku di barat taman.'
    ];
    return [tips[(state.day + state.friendship.nadia) % tips.length]];
  }
  function nenekLines() {
    if (state.harvested > 0 && !state.talkedToday.nenek) {
      return [
        'Wah, kangkung hasil kebun sendiri. Nenek bisa masak tumis kangkung untuk makan malam.',
        'Kamu mirip Kakekmu waktu muda, Raka. Rajin, tapi jangan lupa istirahat.'
      ];
    }
    if (state.day === 1 && !state.talkedToday.nenek) {
      return [
        'Raka sayang, sini Nenek lihat. Sudah besar kamu sekarang.',
        'Kakekmu itu keras kepala soal kebun ini. Dia percaya kamu yang bisa menghidupkannya lagi.',
        'Kalau staminamu habis, pulang dan tidur. Perut kenyang dan tidur cukup itu juga bagian dari bertani.'
      ];
    }
    var tips = [
      'Bunga segar di meja makan membuat rumah terasa hidup, Raka.',
      'Dulu di bawah pohon rambutan itu Kakek melamar Nenek. Rawat pohonnya baik-baik ya.',
      'Nadia itu anak baik. Selama kamu di kota, dia yang menemani kami di sini.',
      'Kevin sebenarnya kesepian. Ayahnya sibuk terus. Jangan terlalu keras padanya.'
    ];
    return [tips[(state.day + state.friendship.nenek) % tips.length]];
  }
  function kevinLines() {
    if (state.firstHarvestDone && !state.talkedToday.kevin && state.harvested < 6) {
      return [
        'Hmph. Jadi kangkungmu benar-benar panen juga. Pakai cangkul tua itu pula.',
        'Bukan berarti aku kagum ya. Aku cuma... penasaran bagaimana caranya pohon itu bertunas lagi.'
      ];
    }
    if (state.day === 1 && !state.talkedToday.kevin) {
      return [
        'Oh, anak kota kembali. Mau jadi petani sekarang, Raka?',
        'Kebun kering begini mana bisa hidup lagi. Ayahku punya alat modern, sekali semprot pupuk kimia pohon itu langsung hijau.',
        'Tapi silakan saja coba. Aku menonton dari sini.'
      ];
    }
    if (state.friendship.kevin >= 3) {
      return [
        'Raka, kemarin aku lihat tunas di pohon rambutan itu makin banyak.',
        'Dulu kita bertiga main ayunan di sana. Mungkin... kebun ini memang harus dirawat, bukan dipaksa.'
      ];
    }
    var lines = [
      'Masih mencangkul manual? Di rumahku semua serba mesin.',
      'Kangkung itu sayur murah. Memangnya bisa kaya dari itu?',
      'Ayah bilang tanah ini lebih baik dijual. Tapi Kakekmu menolak terus.'
    ];
    return [lines[(state.day + state.harvested) % lines.length]];
  }
  var GIFT_THANKS = {
    kakek: ['Kangkung segar dari kebun sendiri. Terima kasih, Raka. Ini hasil kerja yang jujur.'],
    nadia: ['Bunga untukku? Makasih, Raka. Kamu masih ingat kesukaanku.'],
    nenek: ['Aduh, bunga cantik sekali. Nenek taruh di vas meja makan ya, sayang.'],
    kevin: ['Kangkung? Buatku? ...Yah, terima kasih. Kelihatannya segar juga.']
  };
  function npcLines(npc) {
    if (npc.id === 'rumah-nadia') return [nadiaWhereText()];
    if (npc.id === 'kakek') return kakekLines();
    if (npc.id === 'nadia') return nadiaLines();
    if (npc.id === 'nenek') return nenekLines();
    if (npc.id === 'kevin') return kevinLines();
    var lines = NPC_LINES[npc.id] || npc.lines || ['Halo, Raka.'];
    if (skillLevel('komunikasi') >= 3 && state.talkedToday[npc.id]) {
      var special = skillLevel('komunikasi') >= 9
        ? 'Raka, ini rahasia kecil kampung: pohon rambutan Kakek dulu tempat semua anak berkumpul. Kamu menghidupkannya lagi.'
        : skillLevel('komunikasi') >= 6
          ? 'Dulu aku juga pernah menyerah pada kebun ini, Raka. Melihatmu tekun membuatku semangat lagi.'
          : 'Kamu enak diajak ngobrol, Raka. Warga kampung mulai percaya padamu.';
      return [special];
    }
    if (state.talkedToday[npc.id]) return [lines[lines.length - 1]];
    return lines;
  }
  var currentLines = [];
  var currentNpc = null;
  var dialogWho = document.getElementById('dialog-who');
  var dialogHearts = document.getElementById('dialog-hearts');
  var giftBtn = document.getElementById('gift-btn');
  function heartsText(n) {
    var s = '';
    for (var i = 0; i < 10; i++) s += i < n ? '♥' : '♡';
    return s + ' ' + n + '/10';
  }
  var talkBtn = document.getElementById('talk-btn');
  var questBtn = document.getElementById('quest-btn');
  var questAcceptBtn = document.getElementById('quest-accept-btn');
  var buyBtn = document.getElementById('buy-btn-1');
  var sellBtn = document.getElementById('buy-btn-2');
  var talkLines = [];
  var questLines = [];
  var questPending = null;
  var showingQuest = false;
  /* Fase dialog percakapan: 'talk' sapaan, 'quest' topik misi,
     'choices' pilihan jawaban pemain di sisi kanan. */
  var dialogPhase = 'talk';
  var questViewed = false;
  var NAME_PLATE_COLORS = ['#f6d365', '#86efac', '#93c5fd', '#f9a8d4', '#c4b5fd', '#5eead4', '#fdba74'];
  /* Bubble topik "Tentang …": satu pilihan per entri yang diceritakan
     karakter ini. Menekannya membuka satu potongan info berikutnya dan
     karakter membacakannya; bubble hilang setelah entrinya terbuka penuh. */
  function npcTopicEntries(npc) {
    if (!npc || ALL_NPC_IDS.indexOf(npc.id) < 0) return [];
    return (ENC_TOPICS[npc.id] || [])
      .map(encEntry)
      .filter(function (e) { return !!e; });
  }
  function renderTopicButtons(choosing) {
    var box = document.getElementById('topic-btns');
    if (!box) return;
    box.innerHTML = '';
    if (!choosing || !currentNpc) return;
    npcTopicEntries(currentNpc).forEach(function (entry) {
      var pieces = encPieces((state.encyclopedia || {}).unlocked || {}, entry);
      if (pieces >= entry.lines.length) return;
      var btn = document.createElement('button');
      btn.className = 'buy-btn topic-btn';
      btn.textContent = 'Tentang ' + entry.name +
        (pieces > 0 ? ' (' + pieces + '/' + entry.lines.length + ')' : '');
      btn.setAttribute('aria-label', 'Tanya tentang ' + entry.name);
      btn.addEventListener('click', function (e) {
        e.stopPropagation(); e.currentTarget.blur(); grabFocus();
        if (!currentNpc || !state.dialogOpen) return;
        var line = unlockEncyclopedia(entry.id);
        var nowPieces = encPieces((state.encyclopedia || {}).unlocked || {}, entry);
        currentLines = [line || entry.lines[entry.lines.length - 1]];
        if (nowPieces >= entry.lines.length) {
          currentLines.push('Itu semua yang kutahu tentang ' + entry.name +
            '. Catatan Ensiklopediamu tentangnya sudah lengkap.');
        }
        dialogPhase = 'talk';
        state.dialogStep = 0;
        startDialogLine(currentLines[0]);
        sfx('bicara');
        refreshDialogMeta();
      });
      box.appendChild(btn);
    });
  }
  function refreshDialogMeta() {
    if (!currentNpc) return;
    dialogWho.textContent = currentNpc.name;
    var hash = 0;
    for (var hi = 0; hi < currentNpc.id.length; hi++) hash += currentNpc.id.charCodeAt(hi);
    dialogWho.style.color = NAME_PLATE_COLORS[hash % NAME_PLATE_COLORS.length];
    var isPerson = ALL_NPC_IDS.indexOf(currentNpc.id) >= 0;
    dialogHearts.textContent = isPerson ? heartsText(state.friendship[currentNpc.id] || 0) : '';
    var choosing = dialogPhase === 'choices';
    if (currentNpc.gift && itemQty(currentNpc.gift) > 0) {
      giftBtn.textContent = 'Ini kubawakan ' + ITEM_NAMES[currentNpc.gift] + ' untukmu.';
      giftBtn.style.display = choosing ? '' : 'none';
    } else {
      giftBtn.style.display = 'none';
    }
    talkBtn.style.display = 'none';
    questBtn.textContent = questPending && questPending.action.indexOf('accept') === 0
      ? 'Ada yang bisa kubantu?'
      : 'Bagaimana kabar permintaanmu?';
    questBtn.style.display = choosing && questLines.length && !questViewed ? '' : 'none';
    questAcceptBtn.textContent = 'Siap, aku bantu.';
    questAcceptBtn.style.display = choosing && questViewed && pendingQuest &&
      pendingQuest.action.indexOf('accept') === 0 ? '' : 'none';
    var hasShop = !!SHOP_COMMERCE[currentNpc.id];
    buyBtn.textContent = 'Boleh lihat dagangannya?';
    sellBtn.textContent = 'Aku mau jual hasil kebunku.';
    buyBtn.style.display = choosing && hasShop ? '' : 'none';
    sellBtn.style.display = choosing && hasShop ? '' : 'none';
    var closeBtn = document.getElementById('dialog-close');
    if (closeBtn) closeBtn.style.display = choosing ? '' : 'none';
    renderTopicButtons(choosing);
  }
  function showDialogLines(lines, isQuest) {
    currentLines = lines;
    showingQuest = isQuest;
    dialogPhase = isQuest ? 'quest' : 'talk';
    if (isQuest) questViewed = true;
    pendingQuest = isQuest ? questPending : null;
    state.dialogStep = 0;
    startDialogLine(currentLines[0] || '');
    refreshDialogMeta();
  }
  function hasDialogChoices() {
    if (!currentNpc) return false;
    if (npcTopicEntries(currentNpc).some(function (entry) {
      return encPieces((state.encyclopedia || {}).unlocked || {}, entry) < entry.lines.length;
    })) return true;
    if (questLines.length && !questViewed) return true;
    if (questViewed && pendingQuest && pendingQuest.action.indexOf('accept') === 0) return true;
    if (SHOP_COMMERCE[currentNpc.id]) return true;
    if (currentNpc.gift && itemQty(currentNpc.gift) > 0) return true;
    return false;
  }
  function enterDialogChoices() {
    dialogPhase = 'choices';
    refreshDialogMeta();
  }
  talkBtn.addEventListener('click', function (e) {
    e.stopPropagation(); e.currentTarget.blur(); grabFocus();
    if (currentNpc && state.dialogOpen) showDialogLines(talkLines, false);
  });
  questBtn.addEventListener('click', function (e) {
    e.stopPropagation(); e.currentTarget.blur(); grabFocus();
    if (currentNpc && state.dialogOpen) showDialogLines(questLines, true);
  });
  questAcceptBtn.addEventListener('click', function (e) {
    e.stopPropagation(); e.currentTarget.blur();
    if (!currentNpc || !state.dialogOpen || !pendingQuest) return;
    var pq = pendingQuest;
    pendingQuest = null;
    questPending = null;
    closeDialog(true);
    if (pq.action === 'accept') acceptQuest(pq.def);
    else if (pq.action === 'accept-daily') acceptDailyQuest();
    else if (pq.action === 'accept-region') acceptRegionQuest(pq.def, pq.enter);
    grabFocus();
  });
  buyBtn.addEventListener('click', function (e) {
    e.stopPropagation(); e.currentTarget.blur();
    if (currentNpc && state.dialogOpen) onEvent({ type: 'shop', npc: currentNpc.id, tab: 'buy' });
  });
  sellBtn.addEventListener('click', function (e) {
    e.stopPropagation(); e.currentTarget.blur();
    if (currentNpc && state.dialogOpen) onEvent({ type: 'shop', npc: currentNpc.id, tab: 'sell' });
  });

  /* ================= Transaksi toko ================= */
  function buyItem(npcId, itemId, eatNow) {
    var shop = SHOP_COMMERCE[npcId];
    if (!shop) return { ok: false, message: 'Toko ini tidak menjual apa-apa.' };
    var stock = null;
    shop.stock.forEach(function (st) { if (st.id === itemId) stock = st; });
    if (!stock) return { ok: false, message: ITEM_NAMES[itemId] + ' tidak dijual di ' + shop.shopName + '.' };
    if ((itemId === 'sabit' || itemId === 'palu') && itemQty(itemId) > 0) {
      return { ok: false, message: ITEM_NAMES[itemId] + ' sudah dimiliki Raka.' };
    }
    var buyPrice = buyPriceWithSkill(stock.price);
    if (state.money < buyPrice) {
      sfx('salah');
      return { ok: false, message: 'Uangmu tidak cukup. ' + ITEM_NAMES[itemId] + ' harganya ' + formatRp(buyPrice) + ', uangmu ' + formatRp(state.money) + '.' };
    }
    if (!eatNow && itemQty(itemId) === 0 && state.inventory.length >= 100) {
      sfx('salah');
      return { ok: false, message: 'Tas Raka penuh (100 slot). Jual atau pakai item dulu sebelum membeli ' + ITEM_NAMES[itemId] + '.' };
    }
    state.money -= buyPrice;
    var msg;
    if (eatNow && FOOD_STAMINA[itemId]) {
      state.stamina = Math.min(100, state.stamina + FOOD_STAMINA[itemId]);
      msg = ITEM_NAMES[itemId] + ' dimakan di tempat. Stamina +' + FOOD_STAMINA[itemId] + ', sekarang ' + Math.round(state.stamina) + '. Uang tersisa ' + formatRp(state.money) + '.';
    } else {
      addItem(itemId, 1);
      if (itemId === 'sabit' || itemId === 'palu') state.weapon = itemId;
      msg = ITEM_NAMES[itemId] + ' dibeli seharga ' + formatRp(buyPrice) + ' dan masuk tas. Uang tersisa ' + formatRp(state.money) + '.';
    }
    sfx('panen');
    toast(msg, 3400);
    if (!eatNow) questAction('buy:' + npcId + ':' + itemId);
    emitState(); updateHUD();
    return { ok: true, message: msg };
  }
  function sellItem(npcId, itemId, all) {
    var shop = SHOP_COMMERCE[npcId];
    if (!shop) return { ok: false, message: 'Toko ini tidak membeli apa-apa.' };
    var basePrice = shopBuybackPrice(npcId, itemId);
    var price = basePrice == null ? null : sellPriceWithSkill(itemId, basePrice);
    if (price == null) {
      sfx('salah');
      return { ok: false, message: shop.shopName + ' tidak membeli ' + ITEM_NAMES[itemId] + '.' };
    }
    var qty = itemQty(itemId);
    if (qty <= 0) return { ok: false, message: 'Tidak ada ' + ITEM_NAMES[itemId] + ' di tas.' };
    var count = all ? qty : 1;
    removeItem(itemId, count);
    state.money += price * count;
    state.salesTotal = (state.salesTotal || 0) + price * count;
    var msg = count + ' ' + ITEM_NAMES[itemId] + ' terjual di ' + shop.shopName + ' seharga ' +
      formatRp(price) + ' per item (+' + formatRp(price * count) + '). Uangmu sekarang ' + formatRp(state.money) + '.';
    sfx('panen');
    toast(msg, 3600);
    emitState(); updateHUD();
    return { ok: true, message: msg };
  }
  function buyService(npcId, serviceId) {
    var shop = SHOP_COMMERCE[npcId];
    if (!shop) return { ok: false, message: 'Tidak ada layanan di sini.' };
    var svc = null;
    shop.services.forEach(function (sv) { if (sv.id === serviceId) svc = sv; });
    if (!svc) return { ok: false, message: 'Layanan itu tidak ada di ' + shop.shopName + '.' };
    var price = buyPriceWithSkill(svc.price);
    if (serviceId === 'potong' && questState('ardi').status === 'done') price = 0;
    if (state.money < price) {
      sfx('salah');
      return { ok: false, message: 'Uangmu tidak cukup. ' + svc.name + ' harganya ' + formatRp(price) + ', uangmu ' + formatRp(state.money) + '.' };
    }
    state.money -= price;
    var msg;
    if (serviceId === 'potong') {
      state.hairColor = (state.hairColor + 1) % RAKA_HAIR_COLORS.length;
      applyRakaHair();
      msg = 'Rambut Raka dipotong Ardi, warnanya jadi ' + RAKA_HAIR_NAMES[state.hairColor] + '.' +
        (price === 0 ? ' Gratis karena misi Ardi selesai.' : ' Uang tersisa ' + formatRp(state.money) + '.');
    } else {
      state.stamina = Math.min(100, state.stamina + 10);
      msg = 'Pakaian Raka dicuci bersih di Laundry Express. Badan terasa segar, stamina +10. Uang tersisa ' + formatRp(state.money) + '.';
    }
    sfx('panen');
    toast(msg, 3600);
    emitState(); updateHUD();
    return { ok: true, message: msg };
  }
  function buyAnimal(kind, variant) {
    var info = ANIMAL_TYPES[kind];
    if (!info || ['anak', 'jantan', 'betina'].indexOf(variant) < 0) {
      return { ok: false, message: 'Hewan itu tidak tersedia di Toko Kelontong.' };
    }
    if (state.animals.length >= 12) {
      sfx('salah');
      return { ok: false, message: 'Kandang sudah penuh (12 hewan). Rawat hewan yang ada dulu ya.' };
    }
    if (state.money < info.price) {
      sfx('salah');
      return { ok: false, message: 'Uangmu tidak cukup. ' + info.name + ' harganya ' + formatRp(info.price) + ', uangmu ' + formatRp(state.money) + '.' };
    }
    state.money -= info.price;
    var sameKind = state.animals.filter(function (a) { return a.kind === kind; }).length;
    var slot = state.animals.length;
    var data = {
      id: kind + '-' + Date.now() + '-' + slot,
      kind: kind,
      variant: variant,
      name: info.name + ' ' + (sameKind + 1),
      hearts: 0,
      lastPettedDay: 0,
      lastFedDay: 0,
      productReady: false,
      nextProductDay: state.day + info.interval,
      x: PEN.x1 + 0.9 + (slot % 4) * 0.82,
      z: PEN.z1 + 1.0 + Math.floor(slot / 4) * 1.15
    };
    state.animals.push(data);
    spawnAnimal(data);
    var msg = data.name + ' (' + variant + ') dibeli seharga ' + formatRp(info.price) +
      ' dan sekarang tinggal di kandang dekat gudang. Hasil pertama siap hari ke-' +
      data.nextProductDay + '. Uang tersisa ' + formatRp(state.money) + '.';
    sfx('panen');
    toast(msg, 4200);
    emitState(); updateHUD();
    return { ok: true, message: msg };
  }
  function useItem(itemId) {
    if (itemQty(itemId) <= 0) return false;
    if (FOOD_STAMINA[itemId]) {
      removeItem(itemId, 1);
      state.stamina = Math.min(100, state.stamina + FOOD_STAMINA[itemId]);
      toast(ITEM_NAMES[itemId] + ' dipakai. Stamina +' + FOOD_STAMINA[itemId] + ', sekarang ' + Math.round(state.stamina) + '.');
      emitState(); updateHUD();
      return true;
    }
    if (itemId === 'bibit-bunga') {
      var bedIdx = nearFlowerBed();
      if (bedIdx < 0 || !state.flowerPicked[bedIdx]) {
        toast('Bibit Bunga dipakai di taman bunga kebun yang bunganya sudah dipetik.');
        return false;
      }
      removeItem(itemId, 1);
      state.flowerPicked[bedIdx] = false;
      toast('Bibit Bunga ditanam. Taman bunga ini mekar lagi dan bisa dipetik.');
      emitState(); updateHUD(); updatePrompt();
      return true;
    }
    if (itemId === 'gel-slime' || itemId === 'guano' || itemId === 'pupuk' || itemId === 'pupuk-bunga') {
      var plot = facedPlot();
      if (!plot || plot.status !== 'tertanam' || plot.stage >= 2) {
        toast(ITEM_NAMES[itemId] + ' dipakai sambil menghadap petak yang ditanami dan belum siap panen.');
        return false;
      }
      removeItem(itemId, 1);
      plot.growth = Math.min(plot.need || 2, (plot.growth || 0) + 1);
      syncPlotStage(plot);
      refreshPlot(plot);
      toast(ITEM_NAMES[itemId] + ' dipakai. ' + cropDef(plot.crop).name + ' tumbuh 1 hari lebih cepat.');
      emitState(); updateHUD(); updatePrompt();
      return true;
    }
    if (itemId === 'pakan-ternak') {
      var animal = nearAnimal();
      if (!animal) {
        toast('Pakan Ternak dipakai di dekat hewan di kandang selatan gudang.');
        return false;
      }
      if (animal.data.lastFedDay === state.day) {
        toast(animal.data.name + ' sudah diberi pakan hari ini.');
        return false;
      }
      return feedAnimal(animal);
    }
    if (itemId === 'pakan-ikan') {
      if (Math.hypot(player.x - POND.x, player.z - POND.z) > 4.2) {
        toast('Pakan Ikan dipakai di tepi kolam ikan kebun.');
        return false;
      }
      removeItem(itemId, 1);
      burst(POND.x, 0.6, POND.z, 0x5ec8f2, 14, 1.6, 1.4);
      toast('Ikan-ikan kolam makan dengan lahap. Kolam terasa hidup lagi.');
      emitState(); updateHUD();
      return true;
    }
    toast(ITEM_NAMES[itemId] + ' disimpan di tas. Item ini tidak dipakai langsung.');
    return false;
  }
  giftBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    e.currentTarget.blur();
    grabFocus();
    if (!currentNpc || !state.dialogOpen) return;
    if (itemQty(currentNpc.gift) <= 0) return;
    removeItem(currentNpc.gift, 1);
    gainSkillXp('komunikasi', 15);
    state.friendship[currentNpc.id] = Math.min(10, state.friendship[currentNpc.id] + 1 +
      (Math.random() * 100 < (skillLevel('komunikasi') - 1) * 5 ? 1 : 0));
    currentLines = GIFT_THANKS[currentNpc.id] || ['Wah, terima kasih banyak, Raka!'];
    dialogPhase = 'talk';
    state.dialogStep = 0;
    startDialogLine(currentLines[0]);
    sfx('panen');
    refreshDialogMeta();
    emitState();
    updateHUD();
  });
  function stepBackNpc(npc) {
    if (!npc || !npc.pos || ALL_NPC_IDS.indexOf(npc.id) < 0) return;
    if (npc.id === 'nadia' && nadiaWalk.sitState !== 'none') return; /* tetap duduk di bangku */
    var dx = npc.pos.x - player.x, dz = npc.pos.z - player.z;
    var len = Math.hypot(dx, dz);
    if (len < 0.01) { dx = Math.sin(player.angle); dz = Math.cos(player.angle); len = 1; }
    dx /= len; dz /= len;
    var tries = [
      [dx, dz, 0.58], [dx, dz, 0.45], [-dz, dx, 0.5], [dz, -dx, 0.5],
      [dx - dz * 0.7, dz + dx * 0.7, 0.5], [dx + dz * 0.7, dz - dx * 0.7, 0.5]
    ];
    for (var i = 0; i < tries.length; i++) {
      var tl = Math.hypot(tries[i][0], tries[i][1]) || 1;
      var nx = npc.pos.x + tries[i][0] / tl * tries[i][2];
      var nz = npc.pos.z + tries[i][1] / tl * tries[i][2];
      if (collide(nx, nz)) continue;
      var clear = true;
      for (var j = 0; j < NPCS.length; j++) {
        if (NPCS[j] === npc) continue;
        if (Math.hypot(nx - NPCS[j].pos.x, nz - NPCS[j].pos.z) < 0.68) { clear = false; break; }
      }
      if (!clear) continue;
      npc.stepBackTarget = { x: nx, z: nz };
      return;
    }
  }
  function closeDialog(force) {
    if (!state.dialogOpen && !currentNpc) return false;
    var npc = currentNpc;
    state.dialogOpen = false;
    dialogEl.classList.remove('open');
    currentNpc = null;
    currentLines = [];
    talkLines = [];
    questLines = [];
    questPending = null;
    pendingQuest = null;
    pendingBossGame = null;
    showingQuest = false;
    dialogPhase = 'talk';
    questViewed = false;
    state.dialogStep = 0;
    player.vx = 0;
    player.vz = 0;
    stepBackNpc(npc);
    updatePrompt();
    grabFocus();
    return true;
  }
  function acceptDailyQuest() {
    var q = dailyQuestState();
    var tpl = dailyStage();
    q.status = 'active';
    q.acceptedDay = state.day;
    q.progress = 0;
    q.flags = { day: state.day, tpl: DAILY_TEMPLATES.indexOf(tpl) };
    toast('Misi diambil: Misi Harian (' + questKindLabel(tpl) + '). ' + tpl.objective +
      ' Hadiah: ' + formatRp(tpl.reward) + '. Lihat panel Misi (L).', 5200);
    emitState(); updatePrompt();
  }
  function completeDailyQuest() {
    var q = dailyQuestState();
    if (q.status !== 'active' || !dailyCompletable()) return;
    var tpl = dailyStage();
    if (tpl.type === 'turnin' || tpl.type === 'collect') {
      Object.keys(tpl.items).forEach(function (id) { removeItem(id, tpl.items[id]); });
    }
    if (tpl.type === 'buyFor') removeItem(tpl.item, tpl.qty || 1);
    q.status = 'done';
    q.flags = { day: state.day, tpl: DAILY_TEMPLATES.indexOf(tpl) };
    state.money += tpl.reward;
    toast('Misi selesai! Hadiah: ' + formatRp(tpl.reward) + ' dari Misi Harian Papan Pengumuman. Uangmu sekarang ' + formatRp(state.money) + '.', 6200);
    sfx('panen');
    emitState(); updateHUD(); updatePrompt();
  }
  function dailyQuestDialog() {
    var q = dailyQuestState();
    var tpl = dailyStage();
    if (q.status === 'done') {
      return { lines: ['Misi harian hari ini sudah selesai dan hadiah ' + formatRp(tpl.reward) + ' sudah diterima. Besok ada misi harian baru.'], pending: null };
    }
    if (q.status === 'active') {
      if (dailyCompletable()) {
        return { lines: ['Pekerjaan hari ini tercatat selesai di papan. Kerja bagus, Raka!'], pending: { action: 'complete-daily' } };
      }
      return { lines: ['Misi harian berjalan (' + questKindLabel(tpl) + '): ' + tpl.objective +
        ' Kemajuan: ' + dailyProgressText() + '. Hadiah: ' + formatRp(tpl.reward) + '.'], pending: null };
    }
    q.status = 'offered';
    return {
      lines: [
        'Pengumuman hari ini (' + questKindLabel(tpl) + '): ' + tpl.objective,
        'Hadiahnya ' + formatRp(tpl.reward) + '. Mau mengambil pekerjaan hari ini?'
      ],
      pending: { action: 'accept-daily' }
    };
  }
  function acceptRegionQuest(def, enter) {
    var rs = regionState(def.id);
    rs.status = 'berjalan';
    rs.offered = false;
    if (enter) fadeTeleport('wilayah-' + def.id + '-luar', def.cx, 4.55, Math.PI);
    toast('Misi diambil: ' + def.name + '. ' + def.mission +
      ' Hadiah misi wilayah: ' + ITEM_NAMES[def.resource] +
      ' x1 + Rp5.000 + kemajuan pohon rambutan. Lihat panel Misi (L).', 6800);
    refreshRegions(); emitState(); updatePrompt();
  }
  function regionOfferDialog(def, enter) {
    var rs = regionState(def.id);
    rs.offered = true;
    openDialog({
      id: 'wilayah-' + def.id,
      name: def.name,
      pos: { x: def.entrance.x, z: def.entrance.z },
      gift: null,
      lines: [def.mission],
      questLines: [
        def.mission,
        'Hadiahnya ' + ITEM_NAMES[def.resource] + ' x1, Rp5.000, dan kemajuan pohon rambutan. Mau membantuku memulihkan wilayah ini?'
      ],
      questPending: { def: def, action: 'accept-region', enter: !!enter }
    });
    emitState();
  }
  function openDialog(npc) {
    questAction('talk:' + npc.id);
    currentNpc = npc;
    talkLines = npcLines(npc);
    var questDialog = npc.questLines
      ? { lines: npc.questLines, pending: npc.questPending || null }
      : npc.id === 'papan' ? dailyQuestDialog()
      : npc.id === 'rumah-nadia' ? null : questDialogFor(npc);
    questLines = questDialog ? questDialog.lines : [];
    questPending = questDialog ? questDialog.pending : null;
    state.dialogOpen = true;
    questViewed = false;
    dialogEl.classList.add('open');
    /* Percakapan biasa dulu: NPC menyapa beberapa baris subjudul,
       topik misi/toko muncul sebagai pilihan jawaban sesudahnya. */
    showDialogLines(talkLines.length ? talkLines : questLines, !talkLines.length);
    sfx('bicara');
    updatePrompt();
  }
  function advanceDialog() {
    if (!state.dialogOpen) return;
    if (!dialogTyping.done) { completeDialogLine(); return; }
    state.dialogStep += 1;
    if (state.dialogStep >= currentLines.length && dialogPhase !== 'choices' &&
        hasDialogChoices() &&
        !(pendingQuest && pendingQuest.action.indexOf('complete') === 0)) {
      enterDialogChoices();
      return;
    }
    if (state.dialogStep >= currentLines.length) {
      var finishedNpc = currentNpc;
      state.dialogOpen = false;
      dialogEl.classList.remove('open');
      if (currentNpc && ALL_NPC_IDS.indexOf(currentNpc.id) >= 0 && !state.talkedToday[currentNpc.id]) {
        state.talkedToday[currentNpc.id] = true;
        gainSkillXp('komunikasi', 10);
        /* Berkenalan membuka potongan pertama tentang dirinya saja;
           sisanya lewat bubble topik "Tentang …" sedikit demi sedikit. */
        if (!encPieces((state.encyclopedia || {}).unlocked || {},
            encEntry('karakter-' + currentNpc.id) || { lines: [1] })) {
          unlockEncyclopedia('karakter-' + currentNpc.id);
        }
        var before = state.friendship[currentNpc.id] || 0;
        state.friendship[currentNpc.id] = Math.min(10, before + 1 +
          (Math.random() * 100 < (skillLevel('komunikasi') - 1) * 5 ? 1 : 0));
        if (state.friendship[currentNpc.id] > before) {
          toast('Pertemanan dengan ' + currentNpc.name + ' naik. ' + heartsText(state.friendship[currentNpc.id]));
        }
        emitState();
      }
      currentNpc = null;
      currentLines = [];
      talkLines = [];
      questLines = [];
      questPending = null;
      showingQuest = false;
      dialogPhase = 'talk';
      questViewed = false;
      state.dialogStep = 0;
      if (pendingQuest) {
        var pq = pendingQuest;
        pendingQuest = null;
        if (pq.action === 'complete') completeQuestStage(pq.def);
        else if (pq.action === 'complete-daily') completeDailyQuest();
        /* accept*: menutup dialog tanpa menekan Ambil Misi tidak mengambil misi */
      }
      if (pendingBossGame) {
        var bossRegion = pendingBossGame;
        pendingBossGame = null;
        onEvent({ type: 'minigame', region: bossRegion, fightLevel: skillLevel('bertarung') });
      }
      stepBackNpc(finishedNpc);
      updatePrompt();
      grabFocus();
    } else {
      startDialogLine(currentLines[state.dialogStep]);
      sfx('bicara');
    }
  }

  /* ================= Tidur / hari berikutnya ================= */
  var fadeEl = document.getElementById('fade');
  function sleep(passedOut) {
    if (state.sleeping) return;
    closeDialog(true);
    state.sleeping = true;
    sfx('tidur');
    document.getElementById('fade-title').textContent = passedOut ? 'Raka ketiduran...' : 'Selamat tidur, Raka';
    document.getElementById('fade-text').textContent = passedOut
      ? 'Sudah jam 22.00. Raka pulang dan tidur di rumah Kakek.'
      : 'Raka tidur di rumah Kakek. Tanaman yang disiram akan tumbuh malam ini.';
    fadeEl.classList.add('show');
    updatePrompt();
    setTimeout(function () {
      var grown = 0, ready = 0, thirsty = 0;
      plots.forEach(function (plot) {
        if (plot.status === 'tertanam') {
          if (plot.watered && (plot.growth || 0) < (plot.need || 2)) {
            plot.growth = (plot.growth || 0) + 1; grown += 1;
          } else if (!plot.watered && (plot.growth || 0) < (plot.need || 2)) thirsty += 1;
          syncPlotStage(plot);
          if (plot.stage >= 2) ready += 1;
        }
        plot.watered = false;
        refreshPlot(plot);
      });
      state.day += 1;
      var animalProducts = 0;
      state.animals.forEach(function (a) {
        if (state.day >= a.nextProductDay && !a.productReady) {
          a.productReady = true;
          animalProducts += 1;
        }
      });
      state.minutes = 6 * 60;
      state.stamina = 100;
      state.talkedToday = npcDefaults(false);
      state.compostAvailable = true;
      state.flowerPicked = [false, false];
      state.fertilizerMode = false;
      if (currentMap === 'interior-rumah-kakek') { player.x = 126.6; player.z = -1.2; }
      else {
        currentMap = 'kebun'; player.x = HOUSE.doorX; player.z = HOUSE.doorZ + 0.55;
        loadMapRoute('kebun').then(function () {
          refreshRouteGroundVisibility(); publishOriginalAssets(elapsed);
        }).catch(function () {});
      }
      player.faceX = 0; player.faceZ = 1; player.angle = 0;
      resetNadiaToSchedule(); /* ganti hari: Nadia mulai lagi di kebun pagi hari */
      updateHUD();
      var summary = 'Hari ke-' + state.day + ', ' + seasonName() + '. Stamina pulih penuh.';
      if (grown > 0) summary += ' ' + grown + ' tanaman tumbuh semalam.';
      if (ready > 0) summary += ' ' + ready + ' petak siap panen.';
      if (thirsty > 0) summary += ' ' + thirsty + ' tanaman tidak tumbuh karena tidak disiram.';
      if (animalProducts > 0) summary += ' ' + animalProducts + ' hasil ternak siap diambil di kandang.';
      document.getElementById('fade-title').textContent = 'Hari ke-' + state.day;
      document.getElementById('fade-text').textContent = summary;
      onEvent({ type: 'autosave', state: snapshot() });
      setTimeout(function () {
        fadeEl.classList.remove('show');
        state.sleeping = false;
        toast(summary, 4200);
        updatePrompt();
      }, 1500);
    }, 1250);
  }

  /* ================= Tabrakan ================= */
  function collide(x, z, ignoreActor, forPlayer) {
    var r = 0.34;
    if (forPlayer) {
      /* tepi map: hanya titik teleport yang bisa dilewati */
      var route = currentRoute();
      if (route && route.surround !== 'interior' && route.surround !== 'wilayah') {
        var rb = routeBounds(route);
        if (x < rb[0] + 0.45 || x > rb[1] - 0.45 ||
            z < rb[2] + 0.45 || z > rb[3] - 0.45) return true;
      }
      /* Berhenti tepat di tepi area bermain bermakna; latar kosong
         di luarnya tidak bisa dimasuki. Gerbang hanya berpindah
         map lewat E di petak gerbangnya. */
      if (PLAY_BOUNDS[currentMap] &&
          !insidePlayBounds(x, z, currentMap, -0.35)) return true;
      if (route && route.surround === 'interior' &&
          (Math.abs(x - route.centerX) > route.width / 2 - 0.6 ||
           Math.abs(z - route.centerZ) > route.depth / 2 - 0.6)) return true;
    }
    for (var cci = 0; cci < CIRCLE_COLLIDERS.length; cci++) {
      var cc = CIRCLE_COLLIDERS[cci];
      if (forPlayer && cc.x <= 60 && mapIdForPoint(cc.x, cc.z) !== currentMap) continue;
      if (Math.hypot(x - cc.x, z - cc.z) < cc.r + r) return true;
    }
    if (x > 130) {
      var region = null, bestD = 99, centerX = 0, inner = false;
      REGIONS.forEach(function (def) {
        var dOuter = Math.abs(x - def.cx);
        var dInner = Math.abs(x - (def.cx + 15));
        if (dOuter < bestD) { bestD = dOuter; region = def; centerX = def.cx; inner = false; }
        if (dInner < bestD) { bestD = dInner; region = def; centerX = def.cx + 15; inner = true; }
      });
      if (!region) return true;
      if (Math.abs(x - centerX) > 6.45 || z < -5.35 || z > 5.45) return true;
      var rs = regionState(region.id);
      if (!inner && !rs.gateOpen && Math.abs(z + 4.85) < 0.35 && Math.abs(x - region.cx) < 1.35) return true;
      if (inner && Math.hypot(x - centerX, z + 3.15) < 1.35) return true;
      if (!inner) {
        var actor = regionActors[region.id];
        for (var mi = 0; mi < actor.minions.length; mi++) {
          var m = actor.minions[mi];
          if (mi < rs.minionsDefeated || m.hp <= 0 || m === ignoreActor) continue;
          if (Math.hypot(x - m.x, z - m.z) < 0.58) return true;
        }
      }
      return false;
    }
    if (x <= 60) {
      if (x < -52 || x > 52) return true;
      if (z < -27 || z > 63) return true;
      /* pagar kebun: gerbang selatan terbuka di x sekitar 4.65;
         hanya menabrak pemain saat map aktif Kebun */
      if ((!forPlayer || currentMap === 'kebun') && Math.abs(z - FENCE.zSouth) < 0.32 && x > -FENCE.x - 0.3 && x < FENCE.x + 0.3 &&
          !(x > 3.75 && x < 5.55)) return true;
      if ((!forPlayer || currentMap === 'kebun') && z > FENCE.zNorth - 0.3 && z < FENCE.zSouth + 0.3 &&
          (Math.abs(x + FENCE.x) < 0.32 || Math.abs(x - FENCE.x) < 0.32)) return true;
    }
    for (var bi = 0; bi < BUILDINGS.length; bi++) {
      var bld = BUILDINGS[bi];
      if (forPlayer && bld.x <= 60 && mapIdForPoint(bld.x, bld.z) !== currentMap) continue;
      if (Math.abs(x - bld.x) < bld.w / 2 + r &&
          Math.abs(z - bld.z) < bld.d / 2 + r) return true;
    }
    var kebunObjects = !forPlayer || currentMap === 'kebun';
    /* rumah (teras boleh dimasuki sampai depan pintu) */
    if (kebunObjects && Math.abs(x - HOUSE.x) < HOUSE.w / 2 + r && z > HOUSE.z - HOUSE.d / 2 - r && z < HOUSE.z + HOUSE.d / 2 + 0.12) return true;
    /* gudang */
    if (kebunObjects && Math.abs(x - SHED.x) < SHED.w / 2 + r && Math.abs(z - SHED.z) < SHED.d / 2 + r) return true;
    /* kolam (elips) */
    var pdx = (x - POND.x) / (POND.rx + 0.18), pdz = (z - POND.z) / (POND.rz + 0.18);
    if (kebunObjects && pdx * pdx + pdz * pdz < 1) return true;
    /* batang pohon */
    if (kebunObjects && Math.hypot(x - TREE.x, z - TREE.z) < 0.85) return true;
    /* Warga bukan penghalang keras: separation lunak di updateNpcs
       membuat mereka menyingkir, jadi Raka tidak bisa terjebak NPC. */
    if (kebunObjects && Math.hypot(x - SHIP_POS.x, z - SHIP_POS.z) < 0.85) return true;
    if (kebunObjects && Math.hypot(x - COMPOST_POS.x, z - COMPOST_POS.z) < 0.95) return true;
    /* pagar kandang: gerbang timur terbuka */
    var inPenX = x > PEN.x1 - 0.25 && x < PEN.x2 + 0.25;
    var inPenZ = z > PEN.z1 - 0.25 && z < PEN.z2 + 0.25;
    if (kebunObjects && inPenZ && Math.abs(x - PEN.x1) < 0.2) return true;
    if (kebunObjects && inPenZ && Math.abs(x - PEN.x2) < 0.2 && !(z > PEN.gateZ1 && z < PEN.gateZ2)) return true;
    if (kebunObjects && inPenX && (Math.abs(z - PEN.z1) < 0.2 || Math.abs(z - PEN.z2) < 0.2)) return true;
    for (var ai = 0; ai < animalActors.length; ai++) {
      if (animalActors[ai] === ignoreActor) continue;
      var ar = animalActors[ai].data.kind === 'sapi' ? 0.78 : 0.55;
      if (Math.hypot(x - animalActors[ai].data.x, z - animalActors[ai].data.z) < ar) return true;
    }
    /* taman bunga */
    for (var i = 0; kebunObjects && i < FLOWER_BEDS.length; i++) {
      var b = FLOWER_BEDS[i];
      if (Math.abs(x - b.x) < b.w / 2 + r * 0.7 && Math.abs(z - b.z) < b.d / 2 + r * 0.7) return true;
    }
    return false;
  }

  /* ================= Gerak & animasi ================= */
  function inputVector(dt) {
    var x = 0, z = 0;
    if (keys['a'] || keys['arrowleft']) x -= 1;
    if (keys['d'] || keys['arrowright']) x += 1;
    if (keys['w'] || keys['arrowup']) z -= 1;
    if (keys['s'] || keys['arrowdown']) z += 1;
    if (x === 0 && z === 0 && stepTime > 0) {
      x = stepDir.x; z = stepDir.z;
      stepTime = Math.max(0, stepTime - (dt || 0));
    }
    if (joyVec.active && (joyVec.x !== 0 || joyVec.z !== 0)) { x = joyVec.x; z = joyVec.z; }
    var len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; } /* diagonal penuh = x0,7071 per sumbu: sama cepat dengan lurus */
    return { x: x, z: z, mag: Math.min(1, len) };
  }

  var camTarget = new THREE.Vector3(player.x, 0.8, player.z);
  var PLAYER_WALK_SPEED = 3.2;         /* unit/detik (referensi Stardew) */
  var PLAYER_RUN_SPEED = 4.6;          /* unit/detik: Shift / joystick penuh */
  var PLAYER_ACCEL = PLAYER_RUN_SPEED / 0.15;
  var PLAYER_DECEL = PLAYER_RUN_SPEED / 0.16;
  function updatePlayer(dt, t) {
    var iv = (state.dialogOpen || state.sleeping || externalPaused) ? { x: 0, z: 0, mag: 0 } : inputVector(dt);
    var running = keys['shift'] || iv.mag > 0.92;
    var maxSpeed = running ? PLAYER_RUN_SPEED : PLAYER_WALK_SPEED;
    var desiredVx = iv.x * maxSpeed;
    var desiredVz = iv.z * maxSpeed;
    var dvx = desiredVx - player.vx;
    var dvz = desiredVz - player.vz;
    var dvLen = Math.hypot(dvx, dvz);
    var maxDelta = (iv.mag > 0.05 ? PLAYER_ACCEL : PLAYER_DECEL) * dt;
    if (dvLen > maxDelta && dvLen > 0) {
      dvx = dvx / dvLen * maxDelta;
      dvz = dvz / dvLen * maxDelta;
    }
    player.vx += dvx;
    player.vz += dvz;
    if (iv.mag <= 0.05 && Math.hypot(player.vx, player.vz) < 0.025) {
      player.vx = 0; player.vz = 0;
    }
    var nx = player.x + player.vx * dt;
    var nz = player.z + player.vz * dt;
    if (!collide(nx, player.z, null, true)) player.x = nx; else player.vx = 0;
    if (!collide(player.x, nz, null, true)) player.z = nz; else player.vz = 0;
    if (iv.mag > 0.2 && !state.dialogOpen && !state.sleeping && !externalPaused) {
      if (stuckTime === 0) { stuckStart.x = player.x; stuckStart.z = player.z; }
      stuckTime += dt;
      if (Math.hypot(player.x - stuckStart.x, player.z - stuckStart.z) > 0.35) {
        stuckTime = 0;
      } else if (stuckTime >= 2) {
        var nearestNpc = 99;
        NPCS.forEach(function (npc) {
          nearestNpc = Math.min(nearestNpc, Math.hypot(player.x - npc.pos.x, player.z - npc.pos.z));
        });
        stuckTime = 0;
        if (nearestNpc < 1.05) freePlayer(true);
      }
    } else {
      stuckTime = 0;
    }
    var speedNow = Math.hypot(player.vx, player.vz);
    player.moving = speedNow > 0.08;
    /* arah hadap berputar halus; petak target tetap dibaca 8 arah */
    if (iv.mag > 0.12) {
      var wantAngle = Math.atan2(iv.x, iv.z);
      var angleDiff = wantAngle - player.angle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      player.angle = normalizeAngle(player.angle + angleDiff * (1 - Math.exp(-16 * dt)));
      var snap = Math.round(player.angle / (Math.PI / 4)) * (Math.PI / 4);
      player.faceX = Math.sin(snap);
      player.faceZ = Math.cos(snap);
    }
    raka.root.rotation.y = player.angle;
    /* Kemiringan badan saat berbelok, dari kecepatan sudut hadap. */
    var playerAngleDelta = player.angle - (player._lastAngle == null ? player.angle : player._lastAngle);
    while (playerAngleDelta > Math.PI) playerAngleDelta -= Math.PI * 2;
    while (playerAngleDelta < -Math.PI) playerAngleDelta += Math.PI * 2;
    player._lastAngle = player.angle;
    var playerTurnTarget = dt > 0
      ? Math.max(-1, Math.min(1, playerAngleDelta / dt / 3.2)) : 0;
    player.turnLean += (playerTurnTarget - player.turnLean) * (1 - Math.exp(-8 * dt));
    if (speedNow > 0.02) player.walkPhase += dt * (2.4 + speedNow * 2.45);
    if (player.actionAnim > 0) {
      player.actionAnim = Math.max(0, player.actionAnim - dt * 2.6);
    }
    raka.root.position.set(player.x, 0, player.z);
    updateNpcs(dt, t);
    updateAnimals(dt, t);
    updateRegions(dt, t);
  }

  function faceToward(person, fromX, fromZ, dt, speed) {
    var target = Math.atan2(player.x - fromX, player.z - fromZ);
    var diff = target - person.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    person.root.rotation.y += diff * Math.min(1, dt * (speed || 5));
  }

  function syncNpcRoot(npc) {
    if (npc.person) {
      npc.person.root.position.x = npc.pos.x;
      npc.person.root.position.z = npc.pos.z;
    }
  }
  function tryMoveNpc(npc, nx, nz, minOther) {
    if (nx <= 60 && !Object.keys(PLAY_BOUNDS).some(function (id) {
      return insidePlayBounds(nx, nz, id, 0.3);
    })) return false;
    if (collide(nx, nz)) return false;
    for (var i = 0; i < NPCS.length; i++) {
      if (NPCS[i] === npc) continue;
      if (Math.hypot(nx - NPCS[i].pos.x, nz - NPCS[i].pos.z) < (minOther || 0.62)) return false;
    }
    npc.pos.x = nx;
    npc.pos.z = nz;
    syncNpcRoot(npc);
    return true;
  }
  function separateNpcs(dt) {
    NPCS.forEach(function (npc) {
      if (!npc.home && ['nadia', 'bima', 'sari', 'nenek'].indexOf(npc.id) < 0) {
        npc.home = { x: npc.pos.x, z: npc.pos.z };
      }
    });
    if (externalPaused || state.sleeping) return;
    /* Langkah mundur sesudah dialog meluncur halus ke targetnya. */
    NPCS.forEach(function (npc) {
      if (!npc.stepBackTarget) return;
      if (Math.hypot(npc.stepBackTarget.x - npc.pos.x, npc.stepBackTarget.z - npc.pos.z) < 0.06) {
        npc.stepBackTarget = null; brakeNpc(npc, dt); return;
      }
      steerNpc(npc, npc.stepBackTarget, 1.1, dt);
    });
    /* Raka mendorong NPC perlahan; NPC menyingkir, jalan selalu terbuka. */
    if (!state.dialogOpen) {
      NPCS.forEach(function (npc) {
        if (npc.id === 'nadia' && nadiaWalk.sitState !== 'none') return;
        var dx = npc.pos.x - player.x, dz = npc.pos.z - player.z;
        var d = Math.hypot(dx, dz);
        if (d >= 0.82) return;
        if (d < 0.01) { dx = Math.sin(player.angle); dz = Math.cos(player.angle); d = 1; }
        dx /= d; dz /= d;
        var push = Math.min(0.5, (0.82 - d) * Math.min(1, dt * 12) + dt * 0.65);
        if (!tryMoveNpc(npc, npc.pos.x + dx * push, npc.pos.z + dz * push, 0.58)) {
          if (!tryMoveNpc(npc, npc.pos.x - dz * push, npc.pos.z + dx * push, 0.58)) {
            tryMoveNpc(npc, npc.pos.x + dz * push, npc.pos.z - dx * push, 0.58);
          }
        }
      });
    }
    /* NPC tidak menumpuk di titik yang sama. */
    for (var i = 0; i < NPCS.length; i++) {
      for (var j = i + 1; j < NPCS.length; j++) {
        var a = NPCS[i], b = NPCS[j];
        if ((a.id === 'nadia' || b.id === 'nadia') && nadiaWalk.sitState !== 'none') continue;
        var dx2 = b.pos.x - a.pos.x, dz2 = b.pos.z - a.pos.z;
        var d2 = Math.hypot(dx2, dz2);
        if (d2 >= 0.88) continue;
        if (d2 < 0.01) { dx2 = 1; dz2 = 0; d2 = 1; }
        dx2 /= d2; dz2 /= d2;
        var push2 = Math.min(0.22, (0.88 - d2) * Math.min(1, dt * 8) + dt * 0.25);
        tryMoveNpc(a, a.pos.x - dx2 * push2, a.pos.z - dz2 * push2, 0.5);
        tryMoveNpc(b, b.pos.x + dx2 * push2, b.pos.z + dz2 * push2, 0.5);
      }
    }
    /* NPC statis/pekerja kembali pelan ke titik asalnya setelah terdorong. */
    NPCS.forEach(function (npc) {
      if (!npc.home) return;
      if (state.dialogOpen && currentNpc === npc) return;
      if (Math.hypot(player.x - npc.pos.x, player.z - npc.pos.z) < 2.0) return;
      var dx = npc.home.x - npc.pos.x, dz = npc.home.z - npc.pos.z;
      var d = Math.hypot(dx, dz);
      if (d < 0.03) return;
      var step = Math.min(d, dt * 0.7);
      tryMoveNpc(npc, npc.pos.x + dx / d * step, npc.pos.z + dz / d * step, 0.62);
    });
  }
  function findOpenSpot(x, z) {
    if (!collide(x, z)) return { x: x, z: z };
    var radii = [0.5, 0.9, 1.4, 2, 2.8, 3.8, 5];
    for (var ri = 0; ri < radii.length; ri++) {
      for (var ai = 0; ai < 20; ai++) {
        var a = ai / 20 * Math.PI * 2 + ri * 0.17;
        var nx = x + Math.cos(a) * radii[ri];
        var nz = z + Math.sin(a) * radii[ri];
        if (collide(nx, nz)) continue;
        var clear = true;
        for (var ni = 0; ni < NPCS.length; ni++) {
          if (Math.hypot(nx - NPCS[ni].pos.x, nz - NPCS[ni].pos.z) < 0.7) { clear = false; break; }
        }
        if (clear) return { x: nx, z: nz };
      }
    }
    return { x: HOUSE.doorX, z: HOUSE.doorZ + 0.9 };
  }
  function freePlayer(auto) {
    var radii = [0.8, 1.2, 1.7, 2.3, 3, 4, 5];
    for (var ri = 0; ri < radii.length; ri++) {
      for (var ai = 0; ai < 16; ai++) {
        var a = ai / 16 * Math.PI * 2 + ri * 0.19;
        var x = player.x + Math.cos(a) * radii[ri];
        var z = player.z + Math.sin(a) * radii[ri];
        if (collide(x, z)) continue;
        var clear = true;
        for (var ni = 0; ni < NPCS.length; ni++) {
          if (Math.hypot(x - NPCS[ni].pos.x, z - NPCS[ni].pos.z) < 1.0) { clear = false; break; }
        }
        if (!clear) continue;
        for (var hi = 0; hi < animalActors.length; hi++) {
          if (Math.hypot(x - animalActors[hi].data.x, z - animalActors[hi].data.z) < 0.9) { clear = false; break; }
        }
        if (!clear) continue;
        teleport(x, z, player.angle);
        toast(auto ? 'Raka dibebaskan ke titik kosong terdekat.' : 'Raka bebas. Ia pindah ke titik kosong terdekat tanpa hukuman.', 3600);
        grabFocus();
        return true;
      }
    }
    teleport(HOUSE.doorX, HOUSE.doorZ + 0.9, 0);
    toast('Raka bebas dan kembali ke depan rumah Kakek tanpa hukuman.', 3800);
    grabFocus();
    return true;
  }
  /* Kemudi NPC sama seperti Raka: delta-time, akselerasi/deselerasi
     halus, putaran interpolasi, dan collision objek yang sama.
     Bila jalur lurus terhalang, NPC menyimpang mengitari objek. */
  function steerNpc(npc, dest, maxSpeed, dt) {
    if (!npc.vel) npc.vel = { x: 0, z: 0 };
    var dx = dest.x - npc.pos.x, dz = dest.z - npc.pos.z;
    var len = Math.hypot(dx, dz);
    var wantVx = 0, wantVz = 0;
    if (len > 0.03) {
      var ws = maxSpeed * Math.min(1, len / 0.65);
      wantVx = dx / len * ws; wantVz = dz / len * ws;
      /* objek di depan? belok menyamping mengitarinya */
      var aheadX = npc.pos.x + dx / len * 0.75, aheadZ = npc.pos.z + dz / len * 0.75;
      if (collide(aheadX, aheadZ)) {
        var sideSign = npc.detourSide || 1;
        if (!npc.detourUntil || npc.detourUntil < performance.now()) {
          npc.detourSide = collide(npc.pos.x - dz / len * 0.8, npc.pos.z + dx / len * 0.8) ? -1 : 1;
          npc.detourUntil = performance.now() + 900;
          sideSign = npc.detourSide;
        }
        wantVx += -dz / len * maxSpeed * 0.85 * sideSign;
        wantVz += dx / len * maxSpeed * 0.85 * sideSign;
        var wl = Math.hypot(wantVx, wantVz);
        if (wl > maxSpeed) { wantVx = wantVx / wl * maxSpeed; wantVz = wantVz / wl * maxSpeed; }
      }
    }
    var dvx = wantVx - npc.vel.x, dvz = wantVz - npc.vel.z;
    var dvLen = Math.hypot(dvx, dvz), maxDelta = 6.5 * dt;
    if (dvLen > maxDelta && dvLen > 0) { dvx = dvx / dvLen * maxDelta; dvz = dvz / dvLen * maxDelta; }
    npc.vel.x += dvx; npc.vel.z += dvz;
    var nx = npc.pos.x + npc.vel.x * dt, nz = npc.pos.z + npc.vel.z * dt;
    if (!tryMoveNpc(npc, nx, npc.pos.z, 0.58)) npc.vel.x = 0;
    if (!tryMoveNpc(npc, npc.pos.x, nz, 0.58)) npc.vel.z = 0;
    var speedNow = Math.hypot(npc.vel.x, npc.vel.z);
    if (speedNow > 0.05 && npc.person) {
      var want = Math.atan2(npc.vel.x, npc.vel.z);
      var diff = want - npc.person.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      npc.person.root.rotation.y += diff * (1 - Math.exp(-9 * dt));
    }
    return speedNow;
  }
  function brakeNpc(npc, dt) {
    if (!npc.vel) return 0;
    npc.vel.x *= Math.exp(-8 * dt); npc.vel.z *= Math.exp(-8 * dt);
    if (Math.hypot(npc.vel.x, npc.vel.z) < 0.02) { npc.vel.x = 0; npc.vel.z = 0; return 0; }
    tryMoveNpc(npc, npc.pos.x + npc.vel.x * dt, npc.pos.z, 0.58);
    tryMoveNpc(npc, npc.pos.x, npc.pos.z + npc.vel.z * dt, 0.58);
    return Math.hypot(npc.vel.x, npc.vel.z);
  }
  function updateNpcs(dt, t) {
    updateQuestMarkers(t);
    var frozen = state.dialogOpen || state.sleeping || externalPaused;
    /* Nadia mengikuti jadwal harian dan berjalan menyusuri rute kampung. */
    var nadiaNpc = NPCS[1];
    var distPlayer = Math.hypot(player.x - nadiaNpc.pos.x, player.z - nadiaNpc.pos.z);
    var scheduleZone = nadiaScheduleZone();
    if (nadiaWalk.zone !== scheduleZone) {
      planNadiaRoute(scheduleZone);
      nadiaWalk.zone = scheduleZone;
    }
    nadiaWalk.moving = false;
    nadiaNpc.lookTarget = null;
    if (nadiaWalk.sitState === 'sitting' && scheduleZone !== 'taman') {
      nadiaWalk.sitState = 'standing'; /* jadwal pindah: berdiri dulu */
    }
    if (nadiaWalk.sitState === 'sitting') {
      /* Meluncur halus dari titik depan bangku ke kursi. */
      var sitK = 1 - Math.exp(-5 * dt);
      nadiaNpc.pos.x += (NADIA_BENCH.seat.x - nadiaNpc.pos.x) * sitK;
      nadiaNpc.pos.z += (NADIA_BENCH.seat.z - nadiaNpc.pos.z) * sitK;
      if (nadiaNpc.vel) { nadiaNpc.vel.x = 0; nadiaNpc.vel.z = 0; }
      if (!frozen) {
        nadiaWalk.sitTimer -= dt;
        if (nadiaWalk.sitTimer <= 0) nadiaWalk.sitState = 'standing';
      }
    } else if (nadiaWalk.sitState === 'standing') {
      if (!frozen) {
        var standK = 1 - Math.exp(-5 * dt);
        nadiaNpc.pos.x += (NADIA_BENCH.approach.x - nadiaNpc.pos.x) * standK;
        nadiaNpc.pos.z += (NADIA_BENCH.approach.z - nadiaNpc.pos.z) * standK;
        if (Math.hypot(NADIA_BENCH.approach.x - nadiaNpc.pos.x,
            NADIA_BENCH.approach.z - nadiaNpc.pos.z) < 0.06) {
          nadiaNpc.pos.x = NADIA_BENCH.approach.x;
          nadiaNpc.pos.z = NADIA_BENCH.approach.z;
          nadiaWalk.sitState = 'none';
          nadiaWalk.strollTarget =
            (nadiaWalk.strollTarget + 1) % NADIA_STROLL.taman.length;
          nadiaWalk.pause = 0.8;
        }
      }
    } else if (!frozen && distPlayer > 1.55) {
      var dest = null;
      var speed = 0.9;
      if (nadiaWalk.route.length) {
        dest = nadiaWalk.route[0];
        speed = 1.75; /* kecepatan jalan normal antar tempat */
      } else if (nadiaWalk.pause > 0) {
        nadiaWalk.pause -= dt;
        nadiaNpc.lookTarget = NADIA_LOOK[scheduleZone] || null;
      } else {
        dest = NADIA_STROLL[scheduleZone][nadiaWalk.strollTarget];
      }
      if (dest && NPCS.some(function (npc) {
        return npc !== nadiaNpc && Math.hypot(dest.x - npc.pos.x, dest.z - npc.pos.z) < 0.9;
      })) {
        dest = null;
        nadiaWalk.pause = Math.max(nadiaWalk.pause, 0.8);
      }
      if (dest) {
        var dx = dest.x - nadiaNpc.pos.x, dz = dest.z - nadiaNpc.pos.z;
        var len = Math.hypot(dx, dz);
        if (len < 0.22) {
          if (nadiaWalk.route.length) {
            nadiaWalk.route.shift();
            nadiaWalk.nextNode = nadiaWalk.route.length ? nadiaWalk.route[0].id : null;
            if (!nadiaWalk.route.length) {
              nadiaWalk.strollTarget = 1;
              nadiaWalk.pause = 2.2;
            }
          } else if (scheduleZone === 'taman' &&
              Math.hypot(dest.x - NADIA_BENCH.approach.x,
                dest.z - NADIA_BENCH.approach.z) < 0.01) {
            nadiaWalk.sitState = 'sitting';
            nadiaWalk.sitTimer = 7;
            nadiaWalk.pause = 0;
          } else {
            nadiaWalk.strollTarget =
              (nadiaWalk.strollTarget + 1) % NADIA_STROLL[scheduleZone].length;
            nadiaWalk.pause = 2.8;
          }
        } else {
          var nadiaSpeed = steerNpc(nadiaNpc, dest, speed, dt);
          nadiaWalk.moving = nadiaSpeed > 0.05;
          nadiaWalk.phase += dt * nadiaSpeed * 5.2;
        }
      }
    }
    if (!nadiaWalk.moving && nadiaWalk.sitState === 'none') brakeNpc(nadiaNpc, dt);
    nadia.root.position.set(nadiaNpc.pos.x, 0, nadiaNpc.pos.z);
    /* Bima & Sari berkejar-kejaran mengelilingi plaza terbuka dengan
       kemudi smooth yang sama; berhenti halus saat Raka mendekat.
       Pose tubuhnya digerakkan renderer dari kecepatan nyata. */
    var kidAngle = t * 0.55;
    [[bimaNpc, 0], [sariNpc, 2.4]].forEach(function (pair) {
      var kid = pair[0], off = pair[1];
      var a = kidAngle + off;
      var kx = -0.35 + Math.cos(a) * 1.5, kz = 23 + Math.sin(a) * 1.5;
      var nearKid = Math.hypot(player.x - kid.pos.x, player.z - kid.pos.z) < 2.2;
      if (!frozen && !nearKid) steerNpc(kid, { x: kx, z: kz }, 1.55, dt);
      else brakeNpc(kid, dt);
      kid.person.root.position.set(kid.pos.x, 0, kid.pos.z);
    });
    separateNpcs(dt);
  }


  /* ================= Animasi prosedural NPC =================
     Engine menentukan mode dan fase dari gerak nyata; renderer
     menggerakkan rig aset asli (kepala/badan/lengan/kaki) tiap frame. */
  var NPC_HOME_FACING = {
    kakek: -0.7, nenek: 0.35, kevin: -0.9,
    budi: Math.PI / 2, ratna: Math.PI / 2, dimas: Math.PI / 2, putri: Math.PI / 2,
    hendra: -Math.PI / 2, clara: -Math.PI / 2,
    herman: 0, jaya: 0, yuni: 0, slamet: 0, ardi: -0.5, dewi: 0,
    riko: 0, maya: 0, rina: 0, fajar: 0
  };
  var NPC_WORK_KIND = {
    herman: 'arrange', jaya: 'arrange', yuni: 'stir', slamet: 'stir',
    ardi: 'snip', dewi: 'fold', riko: 'scan', maya: 'scan',
    rina: 'scan', fajar: 'scan'
  };
  function npcAnimStyle(id) {
    if (id === 'bima' || id === 'sari') return 'kid';
    if (id === 'kakek' || id === 'nenek') return 'cane';
    if (id === 'kevin') return 'confident';
    if (NPC_WORK_KIND[id]) return 'worker';
    return 'villager';
  }
  function ensureNpcAnim(npc) {
    if (npc.animState) return npc.animState;
    var hash = 0;
    for (var i = 0; i < npc.id.length; i++) hash += npc.id.charCodeAt(i) * (i + 3);
    var seed = (hash % 97) / 9.7 + 0.4;
    var facing = NPC_HOME_FACING[npc.id] != null
      ? NPC_HOME_FACING[npc.id]
      : (npc.person ? npc.person.root.rotation.y : 0);
    npc.facingAngle = facing;
    npc.animState = {
      mode: 'idle', phase: seed * 1.7, speed: 0, speedRatio: 0,
      turnLean: 0, seed: seed, talkAmount: 0, workAmount: 0,
      style: npcAnimStyle(npc.id),
      workKind: NPC_WORK_KIND[npc.id] || 'none',
      lastX: npc.pos.x, lastZ: npc.pos.z, lastFacing: facing
    };
    return npc.animState;
  }
  function normalizeAngleDiff(diff) {
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }
  function updateNpcAnimations(dt, t) {
    var now = performance.now() / 1000;
    NPCS.concat(EXTRA_TALK).forEach(function (npc) {
      if (ALL_NPC_IDS.indexOf(npc.id) < 0) return;
      var anim = ensureNpcAnim(npc);
      var dx = npc.pos.x - anim.lastX, dz = npc.pos.z - anim.lastZ;
      var dist = Math.hypot(dx, dz);
      if (dist > 1.2) dist = 0; /* teleport/jadwal ulang: bukan langkah */
      anim.lastX = npc.pos.x;
      anim.lastZ = npc.pos.z;
      var speed = dt > 0 ? Math.min(3, dist / dt) : 0;
      anim.speed = speed;
      anim.speedRatio = Math.min(1, speed / 1.7);
      var sitting = npc.id === 'nadia' && nadiaWalk.sitState !== 'none';
      if (speed > 0.03 && !sitting) {
        anim.phase += dist * (anim.style === 'kid' ? 4.3 : 3.8);
      }
      var distPlayer = Math.hypot(player.x - npc.pos.x, player.z - npc.pos.z);
      var dialogActive = state.dialogOpen && currentNpc === npc;
      var bubbleActive = !!(npc.bubble && npc.bubble.until > now &&
        npcBodyVisible(npc));
      if (sitting) anim.mode = 'sit';
      else if (speed > 0.08) anim.mode = 'walk';
      else if (dialogActive || bubbleActive) anim.mode = 'talk';
      else if (anim.style === 'worker') anim.mode = 'work';
      else anim.mode = 'idle';
      anim.talkAmount = dialogActive
        ? (!dialogTyping.done ? 1 : (dialogPhase === 'choices' ? 0.35 : 0.65))
        : (bubbleActive ? 0.8 : 0);
      anim.workAmount = anim.mode === 'work' ? 1 : 0;

      /* Arah hadap: jalan mengikuti kecepatan, bicara menghadap Raka,
         diam kembali ke arah asal atau titik aktivitasnya. */
      var velSpeed = npc.vel ? Math.hypot(npc.vel.x, npc.vel.z) : 0;
      var targetFacing = npc.facingAngle;
      var turnRate = 3.5;
      if (sitting) {
        targetFacing = NADIA_BENCH.facing;
        if (dialogActive || bubbleActive) {
          var toPlayer = Math.atan2(player.x - npc.pos.x, player.z - npc.pos.z);
          var seatDiff = normalizeAngleDiff(toPlayer - NADIA_BENCH.facing);
          targetFacing = NADIA_BENCH.facing +
            Math.max(-0.6, Math.min(0.6, seatDiff));
        }
        turnRate = 4;
      } else if (velSpeed > 0.08) {
        targetFacing = Math.atan2(npc.vel.x, npc.vel.z);
        turnRate = 9;
      } else if (dialogActive || bubbleActive || distPlayer < 2.4) {
        targetFacing = Math.atan2(player.x - npc.pos.x, player.z - npc.pos.z);
        turnRate = 6;
      } else if (npc.lookTarget) {
        targetFacing = Math.atan2(npc.lookTarget.x - npc.pos.x,
          npc.lookTarget.z - npc.pos.z);
        turnRate = 3.5;
      } else if (NPC_HOME_FACING[npc.id] != null && distPlayer >= 3.2) {
        targetFacing = NPC_HOME_FACING[npc.id];
        turnRate = 2.5;
      }
      var facingDiff = normalizeAngleDiff(targetFacing - npc.facingAngle);
      npc.facingAngle += facingDiff * (1 - Math.exp(-turnRate * dt));
      if (npc.person) npc.person.root.rotation.y = npc.facingAngle;
      var angleDelta = normalizeAngleDiff(npc.facingAngle - anim.lastFacing);
      anim.lastFacing = npc.facingAngle;
      var turnTarget = dt > 0
        ? Math.max(-1, Math.min(1, angleDelta / dt / 2.4)) : 0;
      anim.turnLean += (turnTarget - anim.turnLean) * (1 - Math.exp(-8 * dt));
    });
  }

  function updateCamera(dt) {
    var aspect = window.innerWidth / window.innerHeight;
    var dist = aspect < 0.75 ? 19.5 : (aspect < 1.15 ? 16.5 : 14.2);
    var height = dist * 0.86;   /* kemiringan sekitar 48 derajat */
    var back = dist * 0.78;
    var tx = player.x + player.vx * 0.22, tz = player.z + player.vz * 0.22; /* lookahead arah jalan */
    var camRoute = currentRoute();
    if (camRoute) {
      var cb = routeBounds(camRoute);
      var margin = camRoute.surround === 'interior' ? 1 : 6;
      tx = Math.max(cb[0] - margin, Math.min(cb[1] + margin, tx));
      tz = Math.max(cb[2] - margin, Math.min(cb[3] + margin, tz));
    }
    var k = reducedMotion ? 1 : 1 - Math.exp(-6.8 * dt); /* kamera teredam mengikuti */
    camTarget.x += (tx - camTarget.x) * k;
    camTarget.z += (tz - camTarget.z) * k;
    camTarget.y = 0.8;
    if (Math.hypot(tx - camTarget.x, tz - camTarget.z) > 7) { camTarget.x = tx; camTarget.z = tz; }
    sun.position.set(player.x + 14, 22, player.z + 8);
    sun.target.position.set(player.x, 0, player.z);
    camera.position.set(camTarget.x, height, camTarget.z + back);
    camera.lookAt(camTarget.x, 0.55, camTarget.z - 0.6);
  }

  /* tajuk semi-transparan saat Raka di belakang pohon */
  var canopyOpacity = 1;
  function updateCanopy(dt) {
    var behind = player.z < TREE.z - 0.15 && Math.abs(player.x - TREE.x) < 3.1 && player.z > TREE.z - 4.6;
    var target = behind ? 0.32 : 1;
    canopyOpacity += (target - canopyOpacity) * Math.min(1, dt * 6);
    canopyMats.forEach(function (m) {
      m.opacity = canopyOpacity;
      m.depthWrite = canopyOpacity > 0.9;
    });
  }



  /* Peta dimuat per zona: hanya zona Raka + tetangga transisi yang
     dirender, baik aset asli maupun geometri dunia lama. State/NPC/misi
     tetap disimulasikan penuh. */
  var MAP_ZONE_GROUPS = {};
  var mapZonesClassified = false;
  function zoneForMapPoint(x, z) {
    if (x > 130) {
      var bestRegion = REGIONS[0], bestInner = false, bestD = Infinity;
      REGIONS.forEach(function (def) {
        var dOuter = Math.abs(x - def.cx);
        var dInner = Math.abs(x - (def.cx + 15));
        if (dOuter < bestD) { bestD = dOuter; bestRegion = def; bestInner = false; }
        if (dInner < bestD) { bestD = dInner; bestRegion = def; bestInner = true; }
      });
      return 'wilayah-' + bestRegion.id + (bestInner ? '-dalam' : '-luar');
    }
    if (x > 60) {
      var interior = INTERIORS[0], interiorD = Infinity;
      INTERIORS.forEach(function (it) {
        var d = Math.abs(x - it.cx);
        if (d < interiorD) { interiorD = d; interior = it; }
      });
      if (Math.abs(x - 128) < 8) return 'interior-rumah-kakek';
      return interior.cx === 80 ? 'interior-warteg'
        : interior.cx === 96 ? 'interior-barbershop' : 'interior-indomaret';
    }
    if (z < 13.5) return 'kebun';
    if (z < 36.8) return x > 10.5 ? 'rumah-sultan' : 'taman-rumah-warga';
    return x < 0 ? 'jalan-barat' : 'jalan-timur';
  }
  function classifyWorldIntoZones() {
    if (mapZonesClassified) return;
    mapZonesClassified = true;
    world.updateMatrixWorld(true);
    var children = world.children.slice();
    children.forEach(function (child) {
      if (child.userData && child.userData.dynamicZone) return;
      var bounds = new THREE.Box3().setFromObject(child);
      var center = bounds.isEmpty()
        ? child.position.clone()
        : bounds.getCenter(new THREE.Vector3());
      var zone = zoneForMapPoint(center.x, center.z);
      if (!MAP_ZONE_GROUPS[zone]) {
        MAP_ZONE_GROUPS[zone] = new THREE.Group();
        MAP_ZONE_GROUPS[zone].name = 'zona-' + zone;
        world.add(MAP_ZONE_GROUPS[zone]);
      }
      MAP_ZONE_GROUPS[zone].add(child);
    });
  }
  var zoneMeshTotal = 0;
  function countMeshes(root) {
    var n = 0;
    root.traverse(function (o) { if (o.isMesh) n += 1; });
    return n;
  }
  function applyMapZoneVisibility(zones) {
    classifyWorldIntoZones();
    if (!zoneMeshTotal) {
      Object.keys(MAP_ZONE_GROUPS).forEach(function (zone) {
        zoneMeshTotal += countMeshes(MAP_ZONE_GROUPS[zone]);
      });
    }
    var activeMeshes = 0;
    Object.keys(MAP_ZONE_GROUPS).forEach(function (zone) {
      var group = MAP_ZONE_GROUPS[zone];
      if (zones.indexOf(zone) >= 0) {
        if (group.parent !== world) world.add(group); /* muat zona aktif */
        group.visible = true;
        activeMeshes += countMeshes(group);
      } else if (group.parent === world) {
        world.remove(group); /* zona non-aktif dilepas total dari scene */
      }
    });
    document.body.dataset.zoneStats = JSON.stringify({
      activeZones: zones, activeMeshes: activeMeshes, totalMeshes: zoneMeshTotal
    });
    if (!document.body.dataset.mapPayload) {
      var payload = {};
      Object.keys(MAP_ZONE_GROUPS).forEach(function (zone) {
        var meshes = 0, geoBytes = 0;
        MAP_ZONE_GROUPS[zone].traverse(function (o) {
          if (!o.isMesh) return;
          meshes += 1;
          var geo = o.geometry;
          if (geo && geo.attributes) {
            Object.keys(geo.attributes).forEach(function (key) {
              var attr = geo.attributes[key];
              if (attr && attr.array) geoBytes += attr.array.byteLength;
            });
            if (geo.index && geo.index.array) geoBytes += geo.index.array.byteLength;
          }
        });
        payload[zone] = { meshes: meshes, geometryKB: Math.round(geoBytes / 102.4) / 10 };
      });
      document.body.dataset.mapPayload = JSON.stringify(payload);
      console.info('[Kebun Raka muatan map]', payload);
    }
    console.info('[Kebun Raka zona] aktif ' + zones.join(',') +
      ': ' + activeMeshes + ' mesh engine dari total ' + zoneMeshTotal);
  }
  function activeAssetZones() {
    /* Map terpisah ala route: hanya map aktif yang dimuat, tanpa
       zona tetangga. Jalan Kampung satu map berisi barat+timur. */
    if (currentMap === 'kebun') return ['kebun'];
    if (currentMap === 'taman') return ['taman-rumah-warga'];
    if (currentMap === 'rumah-sultan') return ['rumah-sultan'];
    if (currentMap === 'jalan') return ['jalan-barat', 'jalan-timur'];
    return [currentMap];
  }

  /* Kirim transformasi engine ke komponen aset asli tiap frame. */
  function publishOriginalAssets(t) {
    assetBridge.time = t;
    assetBridge.activeMap = currentMap;
    refreshRouteGroundVisibility();
    var zonesNow = activeAssetZones();
    if (zonesNow.join('|') !== assetBridge.activeZones.join('|') || !mapZonesClassified) {
      assetBridge.activeZones = zonesNow;
      assetBridge.zonesVersion += 1;
      applyMapZoneVisibility(zonesNow);
    }
    assetBridge.player = {
      x: player.x, y: 0, z: player.z,
      rotationY: player.angle, visible: true,
      walkPhase: player.walkPhase,
      speedRatio: Math.min(1, Math.hypot(player.vx, player.vz) / PLAYER_RUN_SPEED), /* maks lari 4,6 unit/dtk */
      actionAnim: player.actionAnim,
      moving: player.moving,
      turnLean: player.turnLean || 0
    };
    var npcAnimationAudit = {};
    NPCS.concat(EXTRA_TALK).forEach(function (npc) {
      if (ALL_NPC_IDS.indexOf(npc.id) < 0) return;
      var anim = ensureNpcAnim(npc);
      assetBridge.people[npc.id] = {
        x: npc.pos.x,
        y: npc.baseY || 0,
        z: npc.pos.z,
        rotationY: npc.facingAngle,
        visible: npcOnActiveMap(npc),
        animation: {
          mode: anim.mode,
          phase: anim.phase,
          speedRatio: anim.speedRatio,
          turnLean: anim.turnLean,
          seed: anim.seed,
          talkAmount: anim.talkAmount,
          workAmount: anim.workAmount,
          style: anim.style,
          workKind: anim.workKind
        }
      };
      npcAnimationAudit[npc.id] = {
        mode: anim.mode,
        speedRatio: Math.round(anim.speedRatio * 100) / 100,
        map: npcMapId(npc)
      };
    });
    document.body.dataset.npcAnimation = JSON.stringify(npcAnimationAudit);
    assetBridge.animals = animalActors.map(function (a) {
      return {
        id: a.data.id, kind: a.data.kind, variant: a.data.variant,
        x: a.data.x, y: 0, z: a.data.z,
        rotationY: a.root.rotation.y, visible: true, phase: a.phase,
        speedRatio: Math.min(1, (a.speedNow || 0) / 0.55),
        moving: !!a.moving,
        turnLean: a.turnLean || 0,
        seed: a.seed || 0.6
      };
    });
    var monsters = [];
    REGIONS.forEach(function (def) {
      var actor = regionActors[def.id];
      monsters.push({
        id: def.id + ':boss', kind: def.bossKind, boss: true,
        x: def.cx + 15, y: actor.boss.position.y, z: -3.15,
        rotationY: actor.boss.rotation.y, visible: actor.boss.visible,
        phase: actor.phase
      });
      actor.minions.forEach(function (m, i) {
        monsters.push({
          id: def.id + ':mini:' + i, kind: def.bossKind, boss: false,
          x: m.x, y: m.root.position.y, z: m.z,
          rotationY: m.root.rotation.y, visible: m.root.visible && m.hp > 0,
          phase: m.phase
        });
      });
    });
    assetBridge.monsters = monsters;
    if (assetBridge.sync) assetBridge.sync();
  }

  /* Audit koridor jalan: rute utama harus bersih selebar 2 unit.
     Sampling memakai collide() pada offset ±0,72 (koridor 2 unit
     dikurangi radius efektif pemain), plus jarak titik berdiri NPC. */
  (function auditMapCorridors() {
    var routes = [
      ['Gerbang ke Jalan Kampung', 36.8, 55, 36.8, 45.4],
      ['Jalan gerbang ke celah toko', 36.8, 45.4, 7.2, 45.4],
      ['Kebun ke Taman', 4.65, 8.6, 4.65, 23],
      ['Taman ke belokan toko', 4.65, 23, 4.65, 34.6],
      ['Belokan ke celah toko', 4.65, 34.6, 7.2, 34.6],
      ['Celah toko ke trotoar', 7.2, 34.6, 7.2, 42.55],
      ['Depan deretan toko', -32.4, 42.55, 32.4, 42.55],
      ['Plaza ke gang warga', 0, 23, -10.9, 23],
      ['Gang rumah warga', -10.9, 16.2, -10.9, 34.6],
      ['Plaza ke Rumah Sultan', 0, 23, 14.2, 23],
      ['Tangga rumah Kakek', -8.6, -3.2, -8.6, -0.6],
      ['Gerbang kandang', -7.7, 6.7, -9.7, 6.7],
      ['Jalur Rawa Lendir', 4.65, 12.5, -17.2, 12.5],
      ['Jalur Gua Seribu Sayap', -14.8, 12.5, -14.8, 1.5],
      ['Jalur Gua Mata Satu', 14.8, 12.5, 14.8, 1.5],
      ['Jalur Tebing Batu Karang', 14.8, 1.5, 14.8, -8.3],
      ['Gerbang ke Kawah Tanah Merah', 36.8, 54.2, 36.8, 55.2]
    ];
    [16.2, 20.8, 25.4, 30, 34.6].forEach(function (doorZ) {
      routes.push(['Pintu rumah warga z' + doorZ, -10.9, doorZ, -12.2, doorZ]);
    });
    INTERIORS.forEach(function (it) {
      routes.push(['Pintu ' + it.name, it.door.x, 42.55, it.door.x, 41.65]);
    });
    REGIONS.forEach(function (def) {
      routes.push([def.name + ' luar', def.cx, 5.15, def.cx, -4.55]);
      routes.push([def.name + ' dalam', def.cx + 15, 5.15, def.cx + 15, -1.8]);
    });
    var failures = [];
    routes.forEach(function (route) {
      var name = route[0], x1 = route[1], z1 = route[2], x2 = route[3], z2 = route[4];
      var dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz) || 1;
      var px = -dz / len, pz = dx / len;
      for (var d = 0; d <= len + 0.001; d += 0.25) {
        var cxp = x1 + dx * Math.min(1, d / len);
        var czp = z1 + dz * Math.min(1, d / len);
        [-0.72, -0.36, 0, 0.36, 0.72].forEach(function (off) {
          if (collide(cxp + px * off, czp + pz * off)) {
            failures.push(name + ' terhalang di ' +
              (cxp + px * off).toFixed(2) + ',' + (czp + pz * off).toFixed(2));
          }
        });
      }
    });
    function standingPointClear(pt, label) {
      routes.forEach(function (route) {
        var x1 = route[1], z1 = route[2], x2 = route[3], z2 = route[4];
        var dx = x2 - x1, dz = z2 - z1, len2 = dx * dx + dz * dz || 1;
        var t = ((pt.x - x1) * dx + (pt.z - z1) * dz) / len2;
        if (t < 0 || t > 1) return;
        var dist = Math.hypot(pt.x - (x1 + dx * t), pt.z - (z1 + dz * t));
        if (dist < 0.72) failures.push(label + ' terlalu dekat koridor ' + route[0]);
      });
    }
    NPCS.concat(EXTRA_TALK).forEach(function (npc) {
      if (!npc.knock && npc.id !== 'papan' &&
          ['nadia', 'bima', 'sari', 'nenek'].indexOf(npc.id) < 0) {
        standingPointClear(npc.pos, 'NPC ' + npc.id);
      }
      /* tidak ada karakter berdiri di dalam objek */
      if (npc.id !== 'papan' && collide(npc.pos.x, npc.pos.z)) {
        failures.push('NPC ' + npc.id + ' berdiri di dalam objek di ' +
          npc.pos.x.toFixed(2) + ',' + npc.pos.z.toFixed(2));
      }
    });
    /* Daftar validasi titik berdiri semua NPC per map: map pemilik,
       posisi, ketinggian dasar (tanah/lantai, bukan atap), dan bebas
       collision. Dipakai bukti audit. */
    document.body.dataset.npcValidation = JSON.stringify(
      NPCS.concat(EXTRA_TALK).filter(function (npc) {
        return ALL_NPC_IDS.indexOf(npc.id) >= 0;
      }).map(function (npc) {
        var y = npc.person ? npc.person.root.position.y : 0;
        return {
          id: npc.id, map: npcMapId(npc),
          x: Math.round(npc.pos.x * 100) / 100,
          z: Math.round(npc.pos.z * 100) / 100,
          y: Math.round(y * 100) / 100,
          diDalamObjek: collide(npc.pos.x, npc.pos.z),
          tanahOk: y >= 0 && y <= 0.4
        };
      }));
    /* orbit Bima/Sari dan rute Nadia bebas objek */
    for (var ka = 0; ka < 24; ka++) {
      var kang = ka / 24 * Math.PI * 2;
      var kx2 = -0.35 + Math.cos(kang) * 1.5, kz2 = 23 + Math.sin(kang) * 1.5;
      if (collide(kx2, kz2)) failures.push('Orbit anak terhalang di ' + kx2.toFixed(2) + ',' + kz2.toFixed(2));
    }
    Object.keys(NADIA_NODES).forEach(function (id) {
      if (collide(NADIA_NODES[id].x, NADIA_NODES[id].z)) {
        failures.push('Node Nadia ' + id + ' di dalam objek');
      }
    });
    Object.keys(NADIA_STROLL).forEach(function (id) {
      NADIA_STROLL[id].forEach(function (pt) {
        if (collide(pt.x, pt.z)) failures.push('Titik Nadia ' + id + ' di dalam objek');
      });
    });
    Object.keys(NADIA_NODES).forEach(function (id) {
      standingPointClear(NADIA_NODES[id], 'Node Nadia ' + id);
    });
    /* Titik jalan Nadia memang berada di jalur jalan; cukup bebas objek. */
    /* Penempatan objek statis: kotak lantai tidak berpotongan dan
       berjarak bebas minimum 0,5 unit (tajuk pohon dihitung). */
    var placements = [];
    function place(map, name, x, z, w, d) {
      placements.push({ map: map, name: name, x: x, z: z, w: w, d: d });
    }
    BACKGROUND_TREES.forEach(function (t, i) {
      var canopy = 3.1 * t[2];
      place(t[1] < 13.5 ? 'kebun' : t[1] < 36.8 ? (t[0] > 10.5 ? 'rumah-sultan' : 'taman') : 'jalan',
        'pohon-' + i, t[0], t[1], canopy, canopy);
    });
    TAMAN_BENCHES.forEach(function (b, i) {
      place('taman', 'bangku-plaza-' + i, b[0], b[1], i < 2 ? 1.75 : 1.5, i < 2 ? 0.55 : 1.0);
    });
    ASSET_FLOWER_BEDS.forEach(function (fb, i) {
      place(fb[1] < 13.5 ? 'kebun' : 'taman', 'petak-bunga-' + i, fb[0], fb[1], fb[2], fb[3]);
    });
    place('taman', 'kolam-taman', -5.5, 18.5, 3.2, 3.2);
    place('taman', 'papan-pengumuman', 2.4, 19.6, 2.2, 0.5);
    place('taman', 'air-mancur', -1, 31.45, 0.96, 0.96);
    place('taman', 'pohon-citypark-barat', -3.6, 30.6, 3.1, 3.1);
    place('taman', 'pohon-citypark-timur', 1.6, 30.6, 2.38, 2.38);
    place('taman', 'bangku-citypark-1', -2.5, 33.4, 1.4, 0.44);
    place('taman', 'bangku-citypark-2', 0.5, 33.4, 1.4, 0.44);
    place('taman', 'bunga-citypark-1', -3.2, 34.6, 1.6, 0.78);
    place('taman', 'bunga-citypark-2', 1.2, 34.6, 1.6, 0.78);
    place('taman', 'lampu-citypark', -3.85, 33.25, 0.3, 0.3);
    [16.2, 20.8, 25.4, 30, 34.6].forEach(function (hz, i) {
      place('taman', 'rumah-warga-' + i, -14.8, hz, 4.2, 2.8);
    });
    place('rumah-sultan', 'rumah-sultan', 20, 23, 9, 6);
    place('rumah-sultan', 'taman-bunga-1', 17.5, 16.5, 4.4, 1.5);
    place('rumah-sultan', 'taman-bunga-2', 17.5, 18.8, 4.4, 1.3);
    place('rumah-sultan', 'air-mancur', 23.5, 16.6, 2.6, 2.6);
    place('rumah-sultan', 'gazebo', 27.5, 17.5, 2.3, 2.3);
    place('rumah-sultan', 'gudang-sultan', 26.5, 26.8, 2.6, 2.2);
    place('rumah-sultan', 'kolam-hias', 22.5, 29.5, 3.1, 3.1);
    place('rumah-sultan', 'kebun-kevin-1', 17.2, 27.4, 4.2, 1.1);
    place('rumah-sultan', 'kebun-kevin-2', 17.2, 29.1, 4.2, 1.1);
    place('rumah-sultan', 'gerbang-timur', 26.5, 23, 0.4, 2.8);
    SHOPS.forEach(function (shop, i) {
      place('jalan', 'toko-' + shop.id, shop.cx, 39.2, 4.35, 3.4);
      if (i < SHOPS.length - 1 && i !== 5) {
        place('jalan', 'pohon-celah-' + i, shop.cx + 3.6, 40.7, 1.3, 1.3);
      }
    });
    place('kebun', 'rumah-kakek', HOUSE.x, HOUSE.z, HOUSE.w, HOUSE.d);
    place('kebun', 'gudang', SHED.x, SHED.z, SHED.w, SHED.d);
    place('kebun', 'pohon-rambutan', TREE.x, TREE.z, 2.6, 2.6);
    place('kebun', 'kolam-ikan', POND.x, POND.z, POND.rx * 2, POND.rz * 2);
    place('jalan', 'halte', 33.7, 51.8, 2.6, 1.1);
    var placementViolations = [];
    for (var pi = 0; pi < placements.length; pi++) {
      for (var pj = pi + 1; pj < placements.length; pj++) {
        var a = placements[pi], b = placements[pj];
        if (a.map !== b.map) continue;
        var gapX = Math.abs(a.x - b.x) - (a.w + b.w) / 2;
        var gapZ = Math.abs(a.z - b.z) - (a.d + b.d) / 2;
        var gap = Math.max(gapX, gapZ);
        if (gap < 0.5) {
          placementViolations.push(a.map + ': ' + a.name + ' vs ' + b.name +
            ' jarak ' + gap.toFixed(2));
        }
      }
    }
    document.body.dataset.placementAudit = placementViolations.length
      ? 'gagal: ' + placementViolations.join('; ') : 'bersih';
    if (placementViolations.length) {
      console.error('[Kebun Raka placement audit]', placementViolations);
      failures.push.apply(failures, placementViolations);
    } else {
      console.info('[Kebun Raka placement audit] ' + placements.length +
        ' objek, semua berjarak >= 0,5');
    }
    var unique = failures.filter(function (f, i) { return failures.indexOf(f) === i; });
    document.body.dataset.mapAudit = unique.length ? 'gagal' : 'bersih';
    if (unique.length) console.error('[Kebun Raka map audit]', unique);
    else console.info('[Kebun Raka map audit] ' + routes.length + ' rute bersih');
  })();


  /* ================= Garis jejak tujuan misi =================
     Titik-titik berdenyut di atas tanah dari Raka menuju target misi
     yang dilacak (default Misi Utama aktif), mengikuti koridor jalan
     lewat graf titik jalan; bila target di map lain, jejak mengarah ke
     gerbang/pintu teleport yang benar lalu berlanjut di map tujuan. */
  var TRAIL_NODES = [
    ['kebun', 0, 0.95], ['kebun', 4.65, 5], ['kebun', 4.65, 9.2],
    ['kebun', -8.6, -3], ['kebun', -10, 3], ['kebun', 8, 0],
    ['kebun', -14, 12.5], ['kebun', -17.2, 12.5],
    ['taman', 4.65, 15], ['taman', 4.65, 23], ['taman', 0, 23],
    ['taman', -10.9, 23], ['taman', -10.9, 16.2], ['taman', -10.9, 34.6],
    ['taman', 7.2, 34.6], ['taman', 7.2, 36], ['taman', 12.5, 23],
    ['rumah-sultan', 14.6, 23], ['rumah-sultan', 18, 23], ['rumah-sultan', 25.2, 23],
    ['jalan', 7.2, 38.5], ['jalan', 7.2, 42.5], ['jalan', -25, 42.5],
    ['jalan', 0, 42.5], ['jalan', 25, 42.5], ['jalan', 36.8, 52]
  ];
  INTERIORS.forEach(function (it) {
    var id = it.cx === 80 ? 'interior-warteg' : it.cx === 96 ? 'interior-barbershop' : 'interior-indomaret';
    TRAIL_NODES.push([id, it.cx, 2.5], [id, it.cx, 0]);
  });
  TRAIL_NODES.push(['interior-rumah-kakek', 128, 2.3], ['interior-rumah-kakek', 128, 0]);
  REGIONS.forEach(function (def) {
    TRAIL_NODES.push(
      ['wilayah-' + def.id + '-luar', def.cx, 4],
      ['wilayah-' + def.id + '-luar', def.cx, 0],
      ['wilayah-' + def.id + '-luar', def.cx, -4],
      ['wilayah-' + def.id + '-dalam', def.cx + 15, 4],
      ['wilayah-' + def.id + '-dalam', def.cx + 15, 0]
    );
  });
  /* Gerbang antar map: [dari, ke, x, z] titik teleport di map asal. */
  var TRAIL_GATES = [
    ['kebun', 'taman', 4.65, 9.85], ['taman', 'kebun', 4.65, 14],
    ['taman', 'jalan', 7.2, 36.15], ['jalan', 'taman', 7.2, 38],
    ['taman', 'rumah-sultan', 13.25, 23], ['rumah-sultan', 'taman', 14.2, 23],
    ['kebun', 'interior-rumah-kakek', HOUSE.doorX, HOUSE.doorZ],
    ['interior-rumah-kakek', 'kebun', 128, 2.6],
    ['kebun', 'wilayah-rawa-luar', -17.2, 12.5],
    ['wilayah-rawa-luar', 'kebun', 140, 5.2],
    ['rumah-sultan', 'wilayah-gua-mata-luar', 26.2, 23],
    ['wilayah-gua-mata-luar', 'rumah-sultan', 200, 5.2]
  ];
  SHOPS.forEach(function (shop) {
    if (!shop.interior) return;
    var id = shop.cx === -18 ? 'interior-warteg' : shop.cx === -3.6 ? 'interior-barbershop' : 'interior-indomaret';
    var cx = id === 'interior-warteg' ? 80 : id === 'interior-barbershop' ? 96 : 112;
    TRAIL_GATES.push(['jalan', id, shop.cx, 41.55], [id, 'jalan', cx, 2.8]);
  });
  REGIONS.forEach(function (def) {
    TRAIL_GATES.push(
      ['wilayah-' + def.id + '-luar', 'wilayah-' + def.id + '-dalam', def.cx, -4.85],
      ['wilayah-' + def.id + '-dalam', 'wilayah-' + def.id + '-luar', def.cx + 15, 5.2]
    );
    if (def.id !== 'rawa' && def.id !== 'gua-mata') {
      var home = mapIdForPoint(def.entrance.x, def.entrance.z);
      TRAIL_GATES.push(
        [home, 'wilayah-' + def.id + '-luar', def.entrance.x, def.entrance.z],
        ['wilayah-' + def.id + '-luar', home, def.cx, 5.2]
      );
    }
  });
  function trailGateToward(fromMap, toMap) {
    /* BFS antar map, kembalikan gerbang pertama dari map asal. */
    if (fromMap === toMap) return null;
    var queue = [[fromMap, null]];
    var seen = {};
    seen[fromMap] = true;
    while (queue.length) {
      var cur = queue.shift();
      for (var i = 0; i < TRAIL_GATES.length; i++) {
        var gate = TRAIL_GATES[i];
        if (gate[0] !== cur[0] || seen[gate[1]]) continue;
        var first = cur[1] || gate;
        if (gate[1] === toMap) return first;
        seen[gate[1]] = true;
        queue.push([gate[1], first]);
      }
    }
    return null;
  }
  function npcMapId(npc) {
    if (npc.id === 'yuni') return 'interior-warteg';
    if (npc.id === 'ardi') return 'interior-barbershop';
    if (npc.id === 'rina') return 'interior-indomaret';
    return mapIdForPoint(npc.pos.x, npc.pos.z);
  }
  /* Target penanda/jalur untuk jenis tujuan baru: petak kebun,
     gerbang wilayah, kandang, atau toko; null = kembali ke pemberi. */
  var RESOURCE_REGION = {
    'gel-slime': 'rawa', 'batu-inti': 'tebing', 'kristal-mata': 'gua-mata',
    'guano': 'gua-sayap', 'bara-abadi': 'kawah'
  };
  function npcGuideTarget(npcId, isMain) {
    var found = null;
    NPCS.concat(EXTRA_TALK).forEach(function (n) { if (n.id === npcId) found = n; });
    return found ? { x: found.pos.x, z: found.pos.z, map: npcMapId(found), main: isMain } : null;
  }
  function regionGuideTarget(regionId, isMain) {
    var rd = REGION_BY_ID[regionId];
    return rd ? { x: rd.entrance.x, z: rd.entrance.z, map: mapIdForPoint(rd.entrance.x, rd.entrance.z), main: isMain } : null;
  }
  function stageGuideTarget(st, q, isMain) {
    if (!st) return null;
    if (st.type === 'harvestCrop' && q.progress < st.need) {
      return { x: plots[14].x, z: plots[14].z, map: 'kebun', main: isMain };
    }
    if (st.type === 'defeatMinions' && q.progress < st.need) {
      return regionGuideTarget(st.region, isMain);
    }
    if (st.type === 'animalCare' && q.progress < st.need) {
      return { x: -9.7, z: 6.7, map: 'kebun', main: isMain };
    }
    if (st.type === 'buyFor' && !q.flags['bought_' + st.shop + '_' + st.item]) {
      return npcGuideTarget(st.shop, isMain);
    }
    if (st.type === 'talkTo' && st.shop && st.items &&
        !Object.keys(st.items).every(function (id) { return q.flags['bought_' + st.shop + '_' + id]; })) {
      return npcGuideTarget(st.shop, isMain);
    }
    if ((st.type === 'collect' || st.type === 'gift' || st.type === 'turnin') && st.items) {
      var missing = Object.keys(st.items).filter(function (id) { return itemQty(id) < st.items[id]; });
      for (var i = 0; i < missing.length; i++) {
        if (RESOURCE_REGION[missing[i]]) return regionGuideTarget(RESOURCE_REGION[missing[i]], isMain);
        if (CROPS[missing[i]]) return { x: plots[14].x, z: plots[14].z, map: 'kebun', main: isMain };
      }
    }
    if (st.type === 'talkTo' && st.target && !q.flags.talked && st.target === 'nadia') {
      return npcGuideTarget('nadia', isMain);
    }
    return null;
  }
  function trackedQuestTarget() {
    if (trackedQuestId === 'none') return null; /* Berhenti Ikuti */
    var summaries = questSummary();
    var chosen = null;
    summaries.forEach(function (q) {
      if (q.status !== 'active') return;
      if (trackedQuestId && q.npc === trackedQuestId) chosen = q;
    });
    if (!chosen) {
      summaries.forEach(function (q) {
        if (!chosen && q.status === 'active' && q.category === 'main') chosen = q;
      });
    }
    if (!chosen) {
      summaries.forEach(function (q) {
        if (!chosen && q.status === 'active') chosen = q;
      });
    }
    if (!chosen) return null;
    var isMain = chosen.category === 'main';
    if (chosen.npc.indexOf('wilayah-') === 0) {
      var rdef = REGION_BY_ID[chosen.npc.slice(8)];
      if (rdef) return { x: rdef.entrance.x, z: rdef.entrance.z, map: mapIdForPoint(rdef.entrance.x, rdef.entrance.z), main: isMain };
    }
    if (chosen.npc === 'papan-harian') {
      var dtpl3 = dailyStage();
      var dTarget = stageGuideTarget(dtpl3, dailyQuestState(), false);
      if (dTarget) return dTarget;
      return { x: 2.4, z: 19.6, map: 'taman', main: false };
    }
    var def = QUEST_BY_NPC[chosen.npc];
    if (def) {
      var q = questState(def.npc);
      var st = questStage(def, q);
      if (st.type === 'points' && st.points) {
        for (var i = 0; i < st.points.length; i++) {
          if (!q.flags['p' + q.stage + '_' + i]) {
            return { x: st.points[i].x, z: st.points[i].z, map: mapIdForPoint(st.points[i].x, st.points[i].z), main: isMain };
          }
        }
      }
      if (st.type === 'region' && REGION_BY_ID[st.region]) {
        var rd = REGION_BY_ID[st.region];
        return { x: rd.entrance.x, z: rd.entrance.z, map: mapIdForPoint(rd.entrance.x, rd.entrance.z), main: isMain };
      }
      var guideTarget = stageGuideTarget(st, q, isMain);
      if (guideTarget) return guideTarget;
      if (st.type === 'talkTo' && st.target) {
        var targetNpc = null;
        NPCS.concat(EXTRA_TALK).forEach(function (n) { if (n.id === st.target) targetNpc = n; });
        if (targetNpc) return { x: targetNpc.pos.x, z: targetNpc.pos.z, map: npcMapId(targetNpc), main: isMain };
      }
    }
    var npc = null;
    NPCS.concat(EXTRA_TALK).forEach(function (n) { if (n.id === chosen.npc) npc = n; });
    if (npc) return { x: npc.pos.x, z: npc.pos.z, map: npcMapId(npc), main: isMain };
    return null;
  }
  var trailDots = [];
  var trailMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15, transparent: true, opacity: 0.9, depthTest: false
  });
  (function buildTrailDots() {
    var geo = new THREE.CircleGeometry(0.17, 14);
    for (var i = 0; i < 72; i++) {
      var dot = new THREE.Mesh(geo, trailMat);
      dot.rotation.x = -Math.PI / 2;
      dot.position.y = 0.07;
      dot.renderOrder = 15;
      dot.visible = false;
      dot.userData.dynamicZone = true;
      world.add(dot);
      trailDots.push(dot);
    }
  })();
  var trailTimer = 0;
  function updateTrail(dt, t) {
    trailTimer -= dt;
    var pulse = reducedMotion ? 1 : 0.82 + Math.sin(t * 5) * 0.22;
    trailDots.forEach(function (dot, i) {
      if (dot.visible) dot.scale.setScalar(pulse * (1 - (i % 4) * 0.08));
    });
    if (trailTimer > 0) return;
    trailTimer = 0.3;
    var target = (state.dialogOpen || state.sleeping) ? null : trackedQuestTarget();
    if (!target) {
      trailDots.forEach(function (dot) { dot.visible = false; });
      return;
    }
    trailMat.color.setHex(target.main ? 0xfacc15 : 0xfff3c4);
    var dest = target;
    if (target.map !== currentMap) {
      var gate = trailGateToward(currentMap, target.map);
      if (gate) dest = { x: gate[2], z: gate[3] };
    }
    /* jalur koridor: simpul terdekat pemain -> simpul terdekat tujuan
       (Dijkstra kecil di map aktif), bukan garis lurus menembus bangunan */
    var nodes = TRAIL_NODES.filter(function (n) { return n[0] === currentMap; });
    function nearestNode(x, z) {
      var best = -1, bestD = Infinity;
      nodes.forEach(function (n, i) {
        var d = Math.hypot(n[1] - x, n[2] - z);
        if (d < bestD) { bestD = d; best = i; }
      });
      return best;
    }
    var path = [[player.x, player.z]];
    if (nodes.length) {
      var start = nearestNode(player.x, player.z);
      var end = nearestNode(dest.x, dest.z);
      var dist = nodes.map(function () { return Infinity; });
      var prev = nodes.map(function () { return -1; });
      var done = nodes.map(function () { return false; });
      dist[start] = 0;
      for (var iter = 0; iter < nodes.length; iter++) {
        var u = -1, du = Infinity;
        nodes.forEach(function (_n, i) { if (!done[i] && dist[i] < du) { du = dist[i]; u = i; } });
        if (u < 0) break;
        done[u] = true;
        nodes.forEach(function (n, v) {
          if (done[v]) return;
          var w = Math.hypot(n[1] - nodes[u][1], n[2] - nodes[u][2]);
          if (w > 16) return; /* hanya koridor antar simpul berdekatan */
          if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
        });
      }
      var chain = [];
      var cur = end;
      while (cur >= 0) { chain.unshift(nodes[cur]); cur = prev[cur]; }
      chain.forEach(function (n) { path.push([n[1], n[2]]); });
    }
    path.push([dest.x, dest.z]);
    /* taburkan titik tiap ~0,9 unit sepanjang jalur */
    var placed = 0;
    for (var seg = 0; seg < path.length - 1 && placed < trailDots.length; seg++) {
      var ax = path[seg][0], az = path[seg][1];
      var bx = path[seg + 1][0], bz = path[seg + 1][1];
      var len = Math.hypot(bx - ax, bz - az);
      var steps = Math.max(1, Math.floor(len / 0.9));
      for (var si = seg === 0 ? 1 : 0; si < steps && placed < trailDots.length; si++) {
        var f = si / steps;
        var dot = trailDots[placed++];
        dot.position.set(ax + (bx - ax) * f, 0.07, az + (bz - az) * f);
        dot.visible = true;
      }
    }
    for (var rest = placed; rest < trailDots.length; rest++) {
      trailDots[rest].visible = false;
    }
    document.body.dataset.trailTarget = JSON.stringify({
      map: target.map, x: target.x, z: target.z, main: target.main, dots: placed
    });
  }

  /* ================= Minimap ================= */
  var visitedMaps = {};
  try {
    JSON.parse(localStorage.getItem('kebun-raka-visited-maps') || '[]')
      .forEach(function (id) { visitedMaps[id] = true; });
  } catch (e) { visitedMaps = {}; }
  /* Batas geografi persis dimensi terkunci tiap route:
     Kebun 60x50, Kampung Tengah 70x50, Kawasan Sultan 60x40,
     Jalan Kampung 100x30. */
  var MAP_BOUNDS = {
    'kebun': [-30, 30, -25, 25],
    'taman': [-37, 33, 0, 50],
    'rumah-sultan': [-11, 49, 3, 43],
    'jalan': [-50, 50, 31, 61]
  };
  function drawMinimap() {
    var canvas = document.getElementById('minimap');
    if (!canvas || !canvas.getContext) return;
    if (!visitedMaps[currentMap]) {
      visitedMaps[currentMap] = true;
      try {
        localStorage.setItem('kebun-raka-visited-maps',
          JSON.stringify(Object.keys(visitedMaps)));
      } catch (e) { /* abaikan */ }
    }
    var cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (!cw || !ch) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(cw * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }
    var g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);
    g.fillStyle = 'rgba(24,38,24,0.92)';
    g.fillRect(0, 0, cw, ch);
    /* skema kampung: utara selalu di atas */
    var pad = 6;
    var sx = function (x) { return pad + (x + 55) / 110 * (cw - pad * 2); };
    var sz = function (z) { return pad + (z + 28) / 92 * (ch - pad * 2); };
    var zones = [
      ['kebun', -30, -25, 30, 25, '#4d8f3a', 'Kebun'],
      ['taman', -37, 0, 33, 50, '#63a844', 'Kampung Tengah'],
      ['rumah-sultan', -11, 3, 49, 43, '#a98a4a', 'Kawasan Sultan'],
      ['jalan', -50, 31, 50, 61, '#5b6b7a', 'Jalan Kampung']
    ];
    zones.forEach(function (zone) {
      var id = zone[0];
      var x1 = sx(zone[1]), y1 = sz(zone[2]), x2 = sx(zone[3]), y2 = sz(zone[4]);
      g.fillStyle = visitedMaps[id] ? zone[5] : 'rgba(90,100,90,0.55)';
      g.fillRect(x1, y1, x2 - x1, y2 - y1);
      g.strokeStyle = currentMap === id ? '#facc15' : 'rgba(255,247,232,0.5)';
      g.lineWidth = currentMap === id ? 2.5 : 1;
      g.strokeRect(x1, y1, x2 - x1, y2 - y1);
      var pb2 = PLAY_BOUNDS[id];
      if (pb2 && visitedMaps[id]) {
        g.strokeStyle = 'rgba(255,255,255,0.95)';
        g.lineWidth = 1.4;
        g.setLineDash([4, 3]);
        g.strokeRect(sx(pb2[0]), sz(pb2[2]),
          sx(pb2[1]) - sx(pb2[0]), sz(pb2[3]) - sz(pb2[2]));
        g.setLineDash([]);
      }
      if (cw > 200) {
        g.fillStyle = '#fff7e8';
        g.font = 'bold 11px Trebuchet MS, sans-serif';
        g.textAlign = 'center';
        g.fillText(visitedMaps[id] ? zone[6] : '?', (x1 + x2) / 2, (y1 + y2) / 2 + 4);
      }
    });
    /* ikon bangunan penting */
    g.fillStyle = '#fff3d6';
    SHOPS.forEach(function (shop) {
      g.fillRect(sx(shop.cx) - 2, sz(39.2) - 2, 4, 4);
    });
    [16.2, 20.8, 25.4, 30, 34.6].forEach(function (hz) {
      g.fillRect(sx(-14.8) - 2, sz(hz) - 2, 4, 4);
    });
    g.fillRect(sx(17.8) - 2.5, sz(23) - 2.5, 5, 5);   /* Rumah Sultan */
    g.fillRect(sx(-8.6) - 2.5, sz(-6.4) - 2.5, 5, 5); /* Rumah Kakek */
    g.fillStyle = '#2f7d3a';
    g.beginPath(); g.arc(sx(0), sz(-1.2), 3.5, 0, Math.PI * 2); g.fill(); /* rambutan */
    g.fillStyle = '#5ec8f2';
    g.beginPath(); g.arc(sx(8.9), sz(-5.9), 3, 0, Math.PI * 2); g.fill(); /* kolam */
    /* titik teleport antar map */
    g.strokeStyle = '#22d3ee'; g.lineWidth = 1.6;
    [[4.65, 10.2], [4.65, 13.9], [7.2, 36.5], [13.6, 23], [36.8, 54.2]]
      .concat(SHOPS.filter(function (sh) { return sh.interior; })
        .map(function (sh) { return [sh.cx, 41.55]; }))
      .concat(REGIONS.map(function (def) { return [def.entrance.x, def.entrance.z]; }))
      .forEach(function (pt) {
        g.beginPath(); g.arc(sx(pt[0]), sz(pt[1]), 3, 0, Math.PI * 2); g.stroke();
      });
    /* target misi utama aktif */
    var mainQuest = null;
    questSummary().forEach(function (q) {
      if (q.category === 'main' && q.status === 'active') mainQuest = q;
    });
    if (mainQuest) {
      var target = null;
      if (mainQuest.npc.indexOf('wilayah-') === 0) {
        var def = REGION_BY_ID[mainQuest.npc.slice(8)];
        if (def) target = def.entrance;
      } else {
        NPCS.concat(EXTRA_TALK).forEach(function (npc) {
          if (npc.id === mainQuest.npc) target = npc.pos;
        });
      }
      if (target && target.x < 60) {
        g.fillStyle = '#facc15';
        g.font = 'bold 13px Trebuchet MS, sans-serif';
        g.textAlign = 'center';
        g.fillText('★', sx(target.x), sz(target.z) + 4);
      }
    }
    /* posisi + arah Raka (di interior/wilayah: di titik pintunya) */
    var px = player.x, pz = player.z;
    if (currentMap.indexOf('interior-') === 0) {
      var door = { 'interior-warteg': -18, 'interior-barbershop': -3.6,
        'interior-indomaret': 25.2, 'interior-rumah-kakek': -8.6 }[currentMap];
      px = door; pz = currentMap === 'interior-rumah-kakek' ? -4.15 : 41.55;
    } else if (currentMap.indexOf('wilayah-') === 0) {
      var rdef = REGION_BY_ID[currentMap.split('-').slice(1, -1).join('-')];
      if (rdef) { px = rdef.entrance.x; pz = rdef.entrance.z; }
    }
    var ax = sx(px), ay = sz(pz);
    var dirX = Math.sin(player.angle), dirY = Math.cos(player.angle);
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#b45309'; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(ax + dirX * 7, ay + dirY * 7);
    g.lineTo(ax - dirY * 4 - dirX * 3, ay + dirX * 4 - dirY * 3);
    g.lineTo(ax + dirY * 4 - dirX * 3, ay - dirX * 4 - dirY * 3);
    g.closePath(); g.fill(); g.stroke();
    /* utara */
    g.fillStyle = '#ffe9a8';
    g.font = 'bold 11px Trebuchet MS, sans-serif';
    g.textAlign = 'right';
    g.fillText('U ↑', cw - 6, 14);
    /* sketsa map aktif saat minimap diperbesar */
    if (cw > 200) {
      var bounds = MAP_BOUNDS[currentMap];
      var label = mapName(currentMap);
      g.fillStyle = 'rgba(16,28,18,0.88)';
      g.fillRect(6, ch - 30, Math.min(cw - 12, 190), 24);
      g.strokeStyle = '#facc15'; g.lineWidth = 1;
      g.strokeRect(6, ch - 30, Math.min(cw - 12, 190), 24);
      g.fillStyle = '#ffe9a8';
      g.font = 'bold 11px Trebuchet MS, sans-serif';
      g.textAlign = 'left';
      g.fillText('Kamu di sini: ' + label, 12, ch - 14);
      if (bounds) {
        var rx = 12 + (player.x - bounds[0]) / (bounds[1] - bounds[0]) * 60;
        var ry = ch - 24 + (player.z - bounds[2]) / (bounds[3] - bounds[2]) * 12;
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(Math.max(10, Math.min(76, rx)), ry, 2.5, 0, Math.PI * 2); g.fill();
      }
    }
  }

  /* ================= Loop utama ================= */
  var lastNow = performance.now();
  var elapsed = 0;
  var promptTick = 0;
  function animate() {
    if (destroyed) return;
    requestAnimationFrame(animate);
    try {
      var now = performance.now();
      var dt = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;
      elapsed += dt;
      var t = elapsed;

      if (!state.sleeping && !state.dialogOpen && !externalPaused) {
        state.minutes += dt * (60 / SECONDS_PER_GAME_HOUR);
        if (state.minutes >= 22 * 60) { state.minutes = 22 * 60; sleep(true); }
      }

      updatePlayer(dt, t);
      updateDialogTyping(dt);
      updateCamera(dt);
      updateCanopy(dt);
      assetBridge.occluderTargets = updateOccluders(dt);
      updateSpeechBubbles(dt);
      updateNpcAnimations(dt, t);
      updateTrail(dt, t);
      updateParticles(dt);

      /* ikan berenang */
      fishes.forEach(function (f) {
        var a = f.phase + t * f.speed;
        f.group.position.set(Math.cos(a) * f.rx, 0.15 + Math.sin(t * 2 + f.phase) * 0.02, Math.sin(a) * f.rz);
        var dirA = Math.atan2(-Math.sin(a) * Math.sign(f.speed), Math.cos(a) * Math.sign(f.speed));
        f.group.rotation.y = Math.atan2(Math.cos(a) * 0 + (f.speed > 0 ? -Math.sin(a) : Math.sin(a)),
          (f.speed > 0 ? Math.cos(a) : -Math.cos(a))) + 0;
        f.tail.rotation.y = Math.sin(t * 7 + f.phase * 3) * 0.55;
      });
      /* air beriak halus */
      if (waterMesh) waterMesh.position.y = 0.24 + Math.sin(t * 1.6) * 0.008;
      /* awan melayang */
      if (!reducedMotion) clouds.forEach(function (c, i) {
        c.position.x += dt * (0.14 + i * 0.03);
        if (c.position.x > 34) c.position.x = -34;
      });
      /* penanda petak berdenyut */
      var plot = facedPlot();
      if (plot && !state.dialogOpen && !state.sleeping && !externalPaused) {
        highlight.visible = true;
        highlight.position.x = plot.x;
        highlight.position.z = plot.z;
        var pulse = reducedMotion ? 1 : 1 + Math.sin(t * 5) * 0.025;
        highlight.scale.set(pulse, 1, pulse);
      } else {
        highlight.visible = false;
      }
      /* HUD jam & prompt berkala */
      promptTick += dt;
      if (promptTick > 0.18) {
        promptTick = 0;
        updateHUD();
        updatePrompt();
        checkArea();
        drawMinimap();
      }
      publishOriginalAssets(t);
      renderer.render(scene, camera);
    } catch (err) {
      showError(err && err.message ? err.message : String(err));
    }
  }

  window.addEventListener('resize', function () {
    if (destroyed) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  /* ================= Simpan / muat keadaan ================= */
  function snapshot() {
    return {
      version: 1,
      day: state.day,
      season: seasonName(),
      minutes: Math.round(state.minutes),
      stamina: Math.round(state.stamina),
      money: state.money,
      harvestedTotal: state.harvested,
      salesTotal: state.salesTotal || 0,
      tool: state.tool,
      player: {
        x: Math.round(player.x * 100) / 100,
        z: Math.round(player.z * 100) / 100,
        angle: Math.round(normalizeAngle(player.angle) * 10000) / 10000
      },
      plots: plots.map(function (p) {
        return { status: p.status, stage: p.stage, watered: p.watered, crop: p.crop || 'kangkung', growth: p.growth || 0, need: p.need || 2 };
      }),
      selectedSeed: selectedSeed,
      inventory: state.inventory
        .filter(function (it) { return it.qty > 0; })
        .map(function (it) { return { id: it.id, qty: it.qty }; }),
      friendship: Object.assign({}, state.friendship),
      talkedToday: Object.assign({}, state.talkedToday),
      firstHarvestDone: state.firstHarvestDone,
      compostAvailable: state.compostAvailable,
      flowerPicked: state.flowerPicked.slice(0, 2),
      nadia: {
        x: Math.round(NPCS[1].pos.x * 100) / 100,
        z: Math.round(NPCS[1].pos.z * 100) / 100
      },
      quests: JSON.parse(JSON.stringify(state.quests)),
      dialogSeen: Object.assign({}, state.dialogSeen),
      hairColor: state.hairColor,
      animals: state.animals.map(function (a) {
        return {
          id: a.id, kind: a.kind, variant: a.variant, name: a.name,
          hearts: a.hearts, lastPettedDay: a.lastPettedDay,
          lastFedDay: a.lastFedDay, productReady: a.productReady,
          nextProductDay: a.nextProductDay,
          x: Math.round(a.x * 100) / 100,
          z: Math.round(a.z * 100) / 100
        };
      }),
      regions: JSON.parse(JSON.stringify(state.regions)),
      weapon: state.weapon,
      skills: JSON.parse(JSON.stringify(state.skills)),
      minigameRecords: Object.assign({}, state.minigameRecords || {}),
      map: currentMap,
      area: currentAreaName()
    };
  }
  function restore(s) {
    state.day = s.day;
    state.minutes = s.minutes;
    state.stamina = s.stamina;
    state.money = s.money;
    state.harvested = s.harvestedTotal;
    state.salesTotal = s.salesTotal || 0;
    state.inventory = s.inventory.map(function (it) { return { id: it.id, qty: it.qty }; });
    state.friendship = Object.assign(npcDefaults(0), s.friendship);
    state.talkedToday = Object.assign(npcDefaults(false), s.talkedToday);
    state.quests = s.quests ? JSON.parse(JSON.stringify(s.quests)) : {};
    state.dialogSeen = s.dialogSeen ? Object.assign({}, s.dialogSeen) : {};
    state.hairColor = typeof s.hairColor === 'number' ? s.hairColor : 0;
    applyRakaHair();
    state.firstHarvestDone = s.firstHarvestDone;
    state.compostAvailable = s.compostAvailable;
    state.flowerPicked = s.flowerPicked.length >= 3
      ? [!!s.flowerPicked[0], !!s.flowerPicked[2]]
      : [!!s.flowerPicked[0], !!s.flowerPicked[1]];
    syncAnimals(s.animals || []);
    state.regions = {};
    REGIONS.forEach(function (def) {
      var saved = s.regions && s.regions[def.id];
      state.regions[def.id] = saved ? {
        status: saved.status,
        progress: saved.progress || 0,
        points: Array.isArray(saved.points) ? saved.points.slice() : [],
        resourceDay: saved.resourceDay || 0,
        miniHits: saved.miniHits || 0,
        miniGone: !!saved.miniGone,
        gateOpen: !!saved.gateOpen,
        minionsDefeatedDay: saved.minionsDefeatedDay || 0,
        minionsDefeated: saved.minionsDefeated || 0,
        rewardPending: !!saved.rewardPending,
        offered: !!saved.offered,
        category: 'main'
      } : defaultRegionState(def);
      regionState(def.id);
    });
    state.minigameRecords = Object.assign({}, s.minigameRecords || {});
    state.encyclopedia = s.encyclopedia ? JSON.parse(JSON.stringify(s.encyclopedia)) : { unlocked: {}, milestones: {} };
    Object.keys(SKILL_NAMES).forEach(function (id) {
      var saved = s.skills && s.skills[id];
      state.skills[id] = saved
        ? { level: Math.max(1, Math.min(10, saved.level || 1)), xp: Math.max(0, saved.xp || 0) }
        : { level: 1, xp: 0 };
    });
    state.weapon = s.weapon && itemQty(s.weapon) > 0 ? s.weapon :
      (itemQty('sabit') > 0 ? 'sabit' : (itemQty('palu') > 0 ? 'palu' : null));
    refreshRegions();
    state.dialogOpen = false;
    state.sleeping = false;
    state.fertilizerMode = false;
    dialogEl.classList.remove('open');
    fadeEl.classList.remove('show');
    s.plots.forEach(function (sp, i) {
      var plot = plots[i];
      if (!plot) return;
      plot.status = sp.status;
      plot.crop = CROPS[sp.crop] ? sp.crop : 'kangkung';
      plot.need = typeof sp.need === 'number' ? sp.need : cropDef(plot.crop).days;
      plot.growth = typeof sp.growth === 'number' ? sp.growth
        : sp.stage >= 2 ? plot.need : Math.max(0, sp.stage);
      plot.stage = sp.stage;
      syncPlotStage(plot);
      if (plot.status !== 'tertanam') plot.stage = sp.stage;
      plot.watered = sp.watered;
      refreshPlot(plot);
    });
    updateTreeHealth();
    if (s.nadia && typeof s.nadia.x === 'number' && typeof s.nadia.z === 'number') {
      var nadiaSpot = findOpenSpot(s.nadia.x, s.nadia.z); /* save lama di dalam objek dipindah */
      NPCS[1].pos.x = nadiaSpot.x;
      NPCS[1].pos.z = nadiaSpot.z;
      s.nadia.x = nadiaSpot.x; s.nadia.z = nadiaSpot.z;
      nadia.root.position.set(s.nadia.x, 0, s.nadia.z);
      nadiaWalk.zone = null; /* rute ke jadwal jam simpan direncanakan ulang */
      nadiaWalk.route = [];
      nadiaWalk.nextNode = null;
      nadiaWalk.pause = 0;
      nadiaWalk.sitState = 'none';
      nadiaWalk.sitTimer = 0;
    } else {
      resetNadiaToSchedule(); /* simpanan lama: posisi dari jam tersimpan */
    }
    currentMap = s.map || mapIdForPoint(s.player.x, s.player.z);
    loadMapRoute(currentMap).then(function (route) {
      refreshRouteGroundVisibility();
      publishOriginalAssets(elapsed);
      onEvent({ type: 'area', name: mapName(currentMap), blurb: route ? route.blurb : '' });
    }).catch(function () { /* tanah route menyusul saat teleport */ });
    var playerSpot = findOpenSpot(s.player.x, s.player.z); /* save lama di dalam objek dipindah */
    player.x = playerSpot.x;
    player.z = playerSpot.z;
    player.vx = 0; player.vz = 0;
    player.angle = normalizeAngle(s.player.angle);
    player.faceX = Math.sin(player.angle);
    player.faceZ = Math.cos(player.angle);
    raka.root.position.set(player.x, 0, player.z);
    raka.root.rotation.y = player.angle;
    camTarget.set(player.x, 0.8, player.z);
    selectedSeed = CROPS[s.selectedSeed] ? s.selectedSeed : 'kangkung';
    setTool(s.tool);
    lastArea = currentAreaName();
    publishOriginalAssets(elapsed);
    updateHUD();
    updatePrompt();
    emitState();
  }
  function newGameState() {
    return {
      version: 1, day: 1, season: 'Awal Kemarau', minutes: 360, stamina: 100,
      money: 25000, harvestedTotal: 0, tool: 'cangkul',
      player: { x: 0, z: 0.95, angle: 0 },
      plots: plots.map(function () { return { status: 'kosong', stage: -1, watered: false }; }),
      inventory: [{ id: 'bibit-kangkung', qty: 10 }, { id: 'bibit-bayam', qty: 5 }],
      selectedSeed: 'kangkung',
      friendship: npcDefaults(0),
      talkedToday: npcDefaults(false),
      firstHarvestDone: false, compostAvailable: true,
      flowerPicked: [false, false],
      nadia: { x: 8.2, z: 0.2 }, quests: {}, dialogSeen: {}, hairColor: 0, animals: [], regions: {}, weapon: null,
      skills: { bertani: { level: 1, xp: 0 }, bertarung: { level: 1, xp: 0 }, berternak: { level: 1, xp: 0 }, memancing: { level: 1, xp: 0 }, komunikasi: { level: 1, xp: 0 } },
      minigameRecords: {}, encyclopedia: { unlocked: {}, milestones: {} },
      map: 'kebun', area: 'Kebun Kakek Tono'
    };
  }

  /* ================= Mulai ================= */
  REGIONS.forEach(function (def) { regionState(def.id); });
  loadMapRoute(currentMap).then(function (route) {
    refreshRouteGroundVisibility();
    publishOriginalAssets(elapsed);
    onEvent({ type: 'area', name: mapName(currentMap), blurb: route ? route.blurb : '' });
  }).catch(function () {});
  refreshRegions();
  updateHUD();
  setTool('cangkul');
  updatePrompt();
  updateCamera(1);
  camTarget.set(player.x, 0.8, player.z);
  animate();
  grabFocus();
  setTimeout(updateFocusHint, 350);
  setTimeout(function () {
    toast('Selamat datang di Kebun Kakek Tono. Petak kuning di depanmu siap dicangkul, tekan E.', 4600);
  }, 500);
  emitState();

  return {
    snapshot: snapshot,
    restore: restore,
    newGame: function () { restore(newGameState()); },
    toast: toast,
    grabFocus: grabFocus,
    setPaused: function (paused) {
      externalPaused = !!paused;
      if (externalPaused) keys = {};
      updatePrompt();
    },
    useMedicine: function () {
      if (itemQty('obat') <= 0) return false;
      removeItem('obat', 1);
      state.stamina = Math.min(100, state.stamina + 35);
      toast('Raka minum obat dari Apotek Kita. Stamina pulih, sekarang ' + Math.round(state.stamina) + '.');
      updateHUD();
      emitState();
      return true;
    },
    useFertilizer: function () {
      if (itemQty('pupuk') <= 0) return false;
      state.fertilizerMode = true;
      toast('Pupuk Kompos siap. Hadapi petak yang ditanami lalu tekan E untuk memupuk.');
      updatePrompt();
      return true;
    },
    useItem: useItem,
    buyItem: buyItem,
    sellItem: sellItem,
    buyService: buyService,
    buyAnimal: buyAnimal,
    completeBossGame: completeBossGame,
    releaseQuest: releaseQuest,
    acceptQuestFromPanel: function (npcId) {
      if (npcId === 'papan-harian') {
        var daily = dailyQuestState();
        if (daily.status === 'available' || daily.status === 'offered') {
          daily.status = 'active';
          daily.acceptedDay = state.day;
          daily.progress = 0;
          daily.flags = { day: state.day, tpl: DAILY_TEMPLATES.indexOf(dailyStage()) };
          trackedQuestId = 'papan-harian';
          toast('Misi diambil: Misi Harian Papan Pengumuman.', 3000);
          emitState(); updatePrompt();
        }
        return;
      }
      if (npcId.indexOf('wilayah-') === 0) {
        var rdef = REGION_BY_ID[npcId.slice(8)];
        if (rdef) {
          var rs = regionState(rdef.id);
          if (rs.status === 'terganggu') {
            rs.status = 'berjalan'; rs.offered = true;
            trackedQuestId = npcId;
            toast('Misi diambil: Misi Wilayah ' + rdef.name + '.', 3000);
            refreshRegions(); emitState(); updatePrompt();
          }
        }
        return;
      }
      var def = null;
      QUESTS.forEach(function (d) { if (d.npc === npcId) def = d; });
      if (!def || sideQuestLocked(npcId)) return;
      var q = questState(npcId);
      if (q.status === 'available' || q.status === 'offered') {
        acceptQuest(def);
        trackedQuestId = npcId;
        try { localStorage.setItem('kebun-raka-tracked-quest', npcId); } catch (e) { /* abaikan */ }
        emitState(); updatePrompt();
      }
    },
    setMinigameRecord: function (region, score) {
      if (!state.minigameRecords) state.minigameRecords = {};
      if (score > (state.minigameRecords[region] || 0)) {
        state.minigameRecords[region] = score;
      }
      emitState();
      onEvent({ type: 'autosave', state: snapshot() });
    },
    selectSeed: function (cropId) {
      if (!CROPS[cropId]) return;
      selectedSeed = cropId;
      setTool('bibit');
      toast(ITEM_NAMES[seedItemId(cropId)] + ' dipilih untuk ditanam (sisa ' +
        itemQty(seedItemId(cropId)) + ' di tas, tumbuh ' + cropNeedDays(cropId) + ' hari disiram).', 3200);
      updatePrompt();
    },
    setTrackedQuest: function (npcId) {
      trackedQuestId = npcId || 'none';
      try { localStorage.setItem('kebun-raka-tracked-quest', npcId || ''); } catch (e) { /* abaikan */ }
      trailTimer = 0;
      emitState();
    },
    destroy: function () {
      destroyed = true;
      keys = {};
      if (audioCtx) { try { audioCtx.close(); } catch (err) { /* abaikan */ } audioCtx = null; }
      if (originalAssetsHandle) originalAssetsHandle.unmount();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      renderer.dispose();
    }
  };

}
