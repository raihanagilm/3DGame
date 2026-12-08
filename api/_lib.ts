// Logika server demo Vercel: 4 action yang sama persis dengan versi utama
// (listSaves, getSave, saveGame, deleteSave di server/src/actions.ts),
// dijalankan sebagai serverless function dengan drizzle-orm + @libsql/client
// ke database Turso (SQLite ter-hosting). Kredensial dibaca dari environment
// variables TURSO_DATABASE_URL dan TURSO_AUTH_TOKEN.
//
// Tabel game_saves dibuat otomatis saat cold start (CREATE TABLE IF NOT
// EXISTS), jadi tidak ada langkah migrasi manual.

import { createClient } from "@libsql/client";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { z } from "zod";

// Simpanan kini per akun: kunci utama gabungan (user_id, slot). Baris lama
// dari sebelum ada akun punya user_id NULL ("warisan") dan tidak pernah
// ditampilkan ke akun mana pun.
export const gameSaves = sqliteTable(
  "game_saves",
  {
    userId: integer("user_id"),
    slot: text("slot").notNull(),
    stateJson: text("state_json").notNull(),
    day: integer("day").notNull(),
    money: integer("money").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [primaryKey({ columns: [t.userId, t.slot] })],
);

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull(),
  usernameLower: text("username_lower").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const sessions = sqliteTable("sessions", {
  token: text("token").primaryKey(),
  userId: integer("user_id").notNull(),
  expiresAt: integer("expires_at").notNull(),
});

// Rekor mode bebas mini game boss, per akun. Mode bebas murni kejar skor:
// tidak menyentuh game_saves, wilayah, misi, stamina, atau uang.
export const minigameScores = sqliteTable(
  "minigame_scores",
  {
    userId: integer("user_id").notNull(),
    game: text("game").notNull(),
    bestScore: integer("best_score").notNull(),
    stars: integer("stars").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [primaryKey({ columns: [t.userId, t.game] })],
);

export const MINIGAME_IDS = [
  "rawa",
  "tebing",
  "gua-mata",
  "gua-sayap",
  "kawah",
] as const;
export type MiniGameId = (typeof MINIGAME_IDS)[number];

// Ambang bintang 1/2/3 per mini game (sama dengan yang dipakai client).
// Ambang untuk mini game 3D baru (mode bebas kejar skor bergelombang).
export const MINIGAME_STAR_THRESHOLDS: Record<MiniGameId, [number, number, number]> = {
  rawa: [1200, 3000, 6000],
  tebing: [1500, 3500, 7000],
  "gua-mata": [1500, 3500, 7000],
  "gua-sayap": [1200, 3000, 6000],
  kawah: [1500, 3500, 7500],
};

export function starsForScore(game: MiniGameId, score: number): number {
  const [s1, s2, s3] = MINIGAME_STAR_THRESHOLDS[game];
  return score >= s3 ? 3 : score >= s2 ? 2 : score >= s1 ? 1 : 0;
}

const slotSchema = z.enum(["1", "2", "3", "autosave"]);
type Slot = z.infer<typeof slotSchema>;

const npcFlags = z.record(z.string().max(24), z.boolean());
const npcHearts = z.record(
  z.string().max(24),
  z.number().int().min(0).max(10),
);

// Sama persis dengan gameStateSchema di server/src/actions.ts versi utama.
export const gameStateSchema = z.object({
  version: z.literal(1),
  day: z.number().int().min(1).max(9999),
  season: z.enum(["Awal Kemarau", "Puncak Kemarau", "Awal Hujan", "Puncak Hujan"]),
  minutes: z.number().min(0).max(24 * 60),
  stamina: z.number().min(0).max(100),
  money: z.number().int().min(0).max(999999999),
  harvestedTotal: z.number().int().min(0).max(999999),
  salesTotal: z.number().int().min(0).max(999999999).optional(),
  tool: z.enum(["cangkul", "bibit", "gembor", "tangan"]),
  player: z.object({
    x: z.number().min(-40).max(400),
    z: z.number().min(-30).max(80),
    angle: z.number().min(-Math.PI * 2).max(Math.PI * 2),
  }),
  plots: z
    .array(
      z.object({
        status: z.enum(["kosong", "tercangkul", "tertanam"]),
        stage: z.number().int().min(-1).max(2),
        watered: z.boolean(),
      }),
    )
    .length(36),
  inventory: z
    .array(
      z.object({
        id: z.enum([
          "bibit-kangkung", "kangkung", "bunga", "pupuk", "obat",
          "bibit-bunga", "pakan-ikan", "mie-instan", "kopi", "gula",
          "nasi-rames", "es-teh", "gorengan", "bakso", "roti", "susu",
          "permen", "baterai", "vitamin", "perban", "pulsa", "paket-data",
          "kartu-perdana", "pakan-ternak", "telur-ayam", "telur-bebek",
          "susu-kambing", "susu-sapi", "gel-bunga", "gel-slime",
          "batu-inti", "kristal-mata", "guano", "bara-abadi", "sabit", "palu", "makanan-rumahan", "makanan-mewah",
          "pupuk-bunga", "bingkai-foto", "layangan-koleksi", "stiker-bunga",
          "album-kampung", "trofi-penjaga", "peta-emas",
        ]),
        qty: z.number().int().min(1).max(9999),
      }),
    )
    .max(100),
  friendship: npcHearts,
  talkedToday: npcFlags,
  firstHarvestDone: z.boolean(),
  compostAvailable: z.boolean(),
  flowerPicked: z.array(z.boolean()).min(2).max(3),
  nadia: z
    .object({
      x: z.number().min(-30).max(30),
      z: z.number().min(-15).max(55),
    })
    .optional(),
  quests: z
    .record(
      z.string().max(24),
      z.object({
        category: z.enum(["main", "side"]).optional(),
        stage: z.number().int().min(0).max(10),
        status: z.enum(["available", "offered", "active", "done"]),
        progress: z.number().int().min(0).max(999),
        flags: z.record(
          z.string().max(32),
          z.union([z.boolean(), z.number()]),
        ),
        acceptedDay: z.number().int().min(0).max(9999),
      }),
    )
    .optional(),
  dialogSeen: z.record(z.string().max(48), z.boolean()).optional(),
  hairColor: z.number().int().min(0).max(20).optional(),
  animals: z
    .array(
      z.object({
        id: z.string().min(1).max(48),
        kind: z.enum(["ayam", "bebek", "kambing", "sapi"]),
        variant: z.enum(["anak", "jantan", "betina"]),
        name: z.string().min(1).max(48),
        hearts: z.number().int().min(0).max(10),
        lastPettedDay: z.number().int().min(0).max(9999),
        lastFedDay: z.number().int().min(0).max(9999),
        productReady: z.boolean(),
        nextProductDay: z.number().int().min(1).max(9999),
        x: z.number().min(-30).max(30),
        z: z.number().min(-15).max(55),
      }),
    )
    .max(24)
    .optional(),
  regions: z
    .record(
      z.string().max(24),
      z.object({
        status: z.enum(["terganggu", "berjalan", "pulih"]),
        progress: z.number().int().min(0).max(99),
        points: z.array(z.boolean()).max(12),
        resourceDay: z.number().int().min(0).max(9999),
        miniHits: z.number().int().min(0).max(99),
        miniGone: z.boolean(),
        gateOpen: z.boolean().optional(),
        minionsDefeatedDay: z.number().int().min(0).max(9999).optional(),
        minionsDefeated: z.number().int().min(0).max(99).optional(),
        rewardPending: z.boolean().optional(),
        offered: z.boolean().optional(),
        category: z.enum(["main"]).optional(),
      }),
    )
    .optional(),
  weapon: z.enum(["sabit", "palu"]).nullable().optional(),
  encyclopedia: z
    .object({
      unlocked: z.array(z.string().max(64)).max(200),
      milestones: z.array(z.string().max(32)).max(20),
      /* Ensiklopedia bertahap: jumlah potongan info yang sudah terbuka
         per entri (entri di `unlocked` berarti terbuka penuh). */
      pieces: z
        .record(z.string().max(64), z.number().int().min(0).max(9))
        .optional(),
    })
    .optional(),
  skillsXp: z.record(z.string().max(24), z.number().int().min(0).max(999999)).optional(),
  map: z.string().max(48).optional(),
  area: z.string().max(48).default("Kebun Kakek Tono"),
});

export function dbConfigured(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL);
}

const schema = { gameSaves, users, sessions, minigameScores };

async function makeDb() {
  const client = createClient({
    url: process.env.TURSO_DATABASE_URL!,
    authToken: process.env.TURSO_AUTH_TOKEN || undefined,
  });
  // DDL otomatis saat cold start: tanpa langkah migrasi manual.
  await client.execute(
    "CREATE TABLE IF NOT EXISTS users (" +
      "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
      "username TEXT NOT NULL, " +
      "username_lower TEXT NOT NULL UNIQUE, " +
      "password_hash TEXT NOT NULL, " +
      "created_at INTEGER NOT NULL)",
  );
  await client.execute(
    "CREATE TABLE IF NOT EXISTS sessions (" +
      "token TEXT PRIMARY KEY, " +
      "user_id INTEGER NOT NULL, " +
      "expires_at INTEGER NOT NULL)",
  );
  await client.execute(
    "CREATE TABLE IF NOT EXISTS minigame_scores (" +
      "user_id INTEGER NOT NULL, " +
      "game TEXT NOT NULL, " +
      "best_score INTEGER NOT NULL, " +
      "stars INTEGER NOT NULL, " +
      "updated_at INTEGER NOT NULL, " +
      "PRIMARY KEY (user_id, game))",
  );
  // Migrasi ringan game_saves: tabel lama (PK hanya slot, tanpa user_id)
  // dibangun ulang dengan PK gabungan (user_id, slot); baris lama dipertahankan
  // sebagai warisan dengan user_id NULL.
  const info = await client.execute("PRAGMA table_info(game_saves)");
  const columns = info.rows.map((row) => String(row.name));
  if (columns.length === 0) {
    await client.execute(
      "CREATE TABLE game_saves (" +
        "user_id INTEGER, " +
        "slot TEXT NOT NULL, " +
        "state_json TEXT NOT NULL, " +
        "day INTEGER NOT NULL, " +
        "money INTEGER NOT NULL, " +
        "updated_at INTEGER NOT NULL, " +
        "PRIMARY KEY (user_id, slot))",
    );
  } else if (!columns.includes("user_id")) {
    await client.execute(
      "CREATE TABLE game_saves_new (" +
        "user_id INTEGER, " +
        "slot TEXT NOT NULL, " +
        "state_json TEXT NOT NULL, " +
        "day INTEGER NOT NULL, " +
        "money INTEGER NOT NULL, " +
        "updated_at INTEGER NOT NULL, " +
        "PRIMARY KEY (user_id, slot))",
    );
    await client.execute(
      "INSERT INTO game_saves_new (user_id, slot, state_json, day, money, updated_at) " +
        "SELECT NULL, slot, state_json, day, money, updated_at FROM game_saves",
    );
    await client.execute("DROP TABLE game_saves");
    await client.execute("ALTER TABLE game_saves_new RENAME TO game_saves");
  }
  return drizzle(client, { schema });
}

let dbPromise: Promise<Awaited<ReturnType<typeof makeDb>>> | null = null;

function getDb() {
  if (!dbPromise) dbPromise = makeDb();
  return dbPromise;
}

/* ---------------- Akun: hash password PBKDF2 (WebCrypto) ---------------- */

const PBKDF2_ITERATIONS = 100_000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 hari

function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pbkdf2(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const saltBuffer = new ArrayBuffer(salt.byteLength);
  new Uint8Array(saltBuffer).set(salt);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBuffer,
      iterations,
    },
    key,
    256,
  );
  return new Uint8Array(bits);
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToB64(salt)}$${bytesToB64(hash)}`;
}

async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 1) return false;
  const expected = b64ToBytes(parts[3]);
  const actual = await pbkdf2(password, b64ToBytes(parts[2]), iterations);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

function newSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

type Db = Awaited<ReturnType<typeof makeDb>>;

async function createSession(db: Db, userId: number): Promise<string> {
  const token = newSessionToken();
  await db.insert(sessions).values({
    token,
    userId,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

async function userFromToken(
  db: Db,
  token: string | null | undefined,
): Promise<{ id: number; username: string } | null> {
  if (!token) return null;
  const rows = await db
    .select()
    .from(sessions)
    .where(eq(sessions.token, token))
    .limit(1);
  const session = rows[0];
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    await db.delete(sessions).where(eq(sessions.token, token));
    return null;
  }
  const userRows = await db
    .select()
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);
  const user = userRows[0];
  return user ? { id: user.id, username: user.username } : null;
}

const usernameSchema = z
  .string()
  .regex(
    /^[A-Za-z0-9_]{3,20}$/,
    "Username harus 3-20 karakter, hanya huruf, angka, dan garis bawah.",
  );
const passwordSchema = z
  .string()
  .min(6, "Password minimal 6 karakter.")
  .max(72, "Password maksimal 72 karakter.");

const MSG = {
  usernameTaken: "Username sudah dipakai. Silakan pilih nama lain.",
  badCredentials: "Username atau password salah.",
  unauthorized: "Sesi berakhir. Silakan masuk lagi.",
  badRequest: "Data yang dikirim tidak lengkap atau tidak valid.",
};

export interface ActionResult {
  status: number;
  body: unknown;
}

/** Menjalankan satu action dengan validasi dan semantik yang sama seperti versi utama. */
export async function handleAction(
  action: string,
  args: unknown,
  authToken?: string | null,
): Promise<ActionResult> {
  if (!dbConfigured()) {
    // Sinyal khusus agar client memakai fallback darurat localStorage.
    return { status: 503, body: { error: "database_not_configured" } };
  }
  const db = await getDb();
  const a = (args ?? {}) as Record<string, unknown>;

  switch (action) {
    /* ---------------- Akun ---------------- */
    case "register": {
      const username = usernameSchema.safeParse(a.username);
      if (!username.success) {
        return {
          status: 400,
          body: {
            error: "validation",
            message: username.error.issues[0]?.message ?? MSG.badRequest,
          },
        };
      }
      const password = passwordSchema.safeParse(a.password);
      if (!password.success) {
        return {
          status: 400,
          body: {
            error: "validation",
            message: password.error.issues[0]?.message ?? MSG.badRequest,
          },
        };
      }
      const lower = username.data.toLowerCase();
      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.usernameLower, lower))
        .limit(1);
      if (existing[0]) {
        return {
          status: 409,
          body: { error: "username_taken", message: MSG.usernameTaken },
        };
      }
      const passwordHash = await hashPassword(password.data);
      const inserted = await db
        .insert(users)
        .values({
          username: username.data,
          usernameLower: lower,
          passwordHash,
          createdAt: Date.now(),
        })
        .returning({ id: users.id });
      const userId = inserted[0].id;
      const token = await createSession(db, userId);
      return {
        status: 200,
        body: { token, user: { username: username.data } },
      };
    }
    case "login": {
      const username = typeof a.username === "string" ? a.username : "";
      const password = typeof a.password === "string" ? a.password : "";
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.usernameLower, username.toLowerCase()))
        .limit(1);
      const user = rows[0];
      if (!user || !(await verifyPassword(password, user.passwordHash))) {
        return {
          status: 401,
          body: { error: "invalid_credentials", message: MSG.badCredentials },
        };
      }
      const token = await createSession(db, user.id);
      return { status: 200, body: { token, user: { username: user.username } } };
    }
    case "logout": {
      if (authToken) {
        await db.delete(sessions).where(eq(sessions.token, authToken));
      }
      return { status: 200, body: { ok: true } };
    }
    case "me": {
      const user = await userFromToken(db, authToken);
      if (!user) {
        return {
          status: 401,
          body: { error: "unauthorized", message: MSG.unauthorized },
        };
      }
      return { status: 200, body: { user: { username: user.username } } };
    }

    /* ---------------- Rekor mini game mode bebas (per akun) ---------------- */
    case "getMiniGameScores":
    case "saveMiniGameScore": {
      const user = await userFromToken(db, authToken);
      if (!user) {
        return {
          status: 401,
          body: { error: "unauthorized", message: MSG.unauthorized },
        };
      }
      if (action === "getMiniGameScores") {
        const rows = await db
          .select()
          .from(minigameScores)
          .where(eq(minigameScores.userId, user.id));
        return {
          status: 200,
          body: {
            scores: rows.map((row) => ({
              game: row.game as MiniGameId,
              best_score: row.bestScore,
              stars: row.stars,
              updated_at: row.updatedAt.toISOString(),
            })),
          },
        };
      }
      const gameParsed = z.enum(MINIGAME_IDS).safeParse(a.game);
      const scoreParsed = z
        .number()
        .int()
        .min(0)
        .max(999999)
        .safeParse(a.score);
      if (!gameParsed.success || !scoreParsed.success) {
        return {
          status: 400,
          body: { error: "validation", message: MSG.badRequest },
        };
      }
      const game = gameParsed.data;
      const score = scoreParsed.data;
      const stars = starsForScore(game, score);
      const existing = await db
        .select()
        .from(minigameScores)
        .where(
          and(
            eq(minigameScores.userId, user.id),
            eq(minigameScores.game, game),
          ),
        )
        .limit(1);
      const previousBest = existing[0]?.bestScore ?? 0;
      const isRecord = score > previousBest;
      const bestScore = Math.max(previousBest, score);
      const bestStars = Math.max(existing[0]?.stars ?? 0, starsForScore(game, bestScore));
      const now = new Date();
      await db
        .insert(minigameScores)
        .values({
          userId: user.id,
          game,
          bestScore,
          stars: bestStars,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [minigameScores.userId, minigameScores.game],
          set: { bestScore, stars: bestStars, updatedAt: now },
        });
      return {
        status: 200,
        body: {
          game,
          score,
          stars,
          best_score: bestScore,
          best_stars: bestStars,
          is_record: isRecord,
        },
      };
    }

    /* ---------------- Simpanan per akun ---------------- */
    case "listSaves":
    case "getSave":
    case "saveGame":
    case "deleteSave": {
      const user = await userFromToken(db, authToken);
      if (!user) {
        return {
          status: 401,
          body: { error: "unauthorized", message: MSG.unauthorized },
        };
      }
      if (action === "listSaves") {
        const rows = await db
          .select()
          .from(gameSaves)
          .where(eq(gameSaves.userId, user.id));
        return {
          status: 200,
          body: {
            saves: rows.map((row) => ({
              slot: row.slot as Slot,
              day: row.day,
              money: row.money,
              updated_at: row.updatedAt.toISOString(),
            })),
          },
        };
      }
      if (action === "getSave") {
        const slot = slotSchema.parse({ slot: a.slot }.slot);
        const rows = await db
          .select()
          .from(gameSaves)
          .where(and(eq(gameSaves.userId, user.id), eq(gameSaves.slot, slot)))
          .limit(1);
        const row = rows[0];
        if (!row) return { status: 200, body: { save: null } };
        const parsed = gameStateSchema.safeParse(JSON.parse(row.stateJson));
        if (!parsed.success) return { status: 200, body: { save: null } };
        return {
          status: 200,
          body: {
            save: {
              slot,
              state: parsed.data,
              updated_at: row.updatedAt.toISOString(),
            },
          },
        };
      }
      if (action === "saveGame") {
        const slot = slotSchema.parse(a.slot);
        const state = gameStateSchema.parse(a.state);
        const now = new Date();
        await db
          .insert(gameSaves)
          .values({
            userId: user.id,
            slot,
            stateJson: JSON.stringify(state),
            day: state.day,
            money: state.money,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [gameSaves.userId, gameSaves.slot],
            set: {
              stateJson: JSON.stringify(state),
              day: state.day,
              money: state.money,
              updatedAt: now,
            },
          });
        return { status: 200, body: { slot, updated_at: now.toISOString() } };
      }
      const slot = slotSchema.parse(a.slot);
      await db
        .delete(gameSaves)
        .where(and(eq(gameSaves.userId, user.id), eq(gameSaves.slot, slot)));
      return { status: 200, body: { ok: true } };
    }
    default:
      return { status: 404, body: { error: "unknown_action" } };
  }
}
