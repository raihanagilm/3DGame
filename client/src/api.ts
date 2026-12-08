// Client penyimpanan demo Vercel: memanggil API route serverless
// (POST /api/actions) yang menjalankan action akun (register, login,
// logout, me), action simpanan per akun (listSaves, getSave, saveGame,
// deleteSave), dan action rekor mini game (getMiniGameScores,
// saveMiniGameScore) di atas database Turso (libSQL) lewat drizzle-orm.
// Action simpanan dan skor wajib membawa token sesi di header
// Authorization: Bearer <token>; server hanya menyentuh data milik akun
// yang masuk.
//
// FALLBACK DARURAT: bila server menjawab 503 { error:
// "database_not_configured" } (env TURSO_DATABASE_URL/TURSO_AUTH_TOKEN
// belum dipasang di Vercel) atau API tidak terjangkau sama sekali, akun
// dan penyimpanan ditiru di localStorage browser ini, dengan kunci
// terpisah per username, agar alur awal tetap bisa dicoba. Data fallback
// hanya hidup di browser ini; begitu database terpasang, API server
// menjadi jalur utama lagi.

import type { GameState, SlotId } from "./saveTypes";
import { MINIGAMES, starsForScore, type MiniGameMeta } from "./minigames";
import type { RegionId } from "./saveTypes";

export interface SavePreview {
  slot: SlotId;
  day: number;
  money: number;
  updated_at: string;
}

export interface SaveRecord {
  slot: SlotId;
  state: GameState;
  updated_at: string;
}

export interface SessionInfo {
  token: string;
  username: string;
}

export interface MiniGameScore {
  game: RegionId;
  best_score: number;
  stars: number;
  updated_at: string;
}

export interface MiniGameScoreResult {
  game: RegionId;
  score: number;
  stars: number;
  best_score: number;
  best_stars: number;
  is_record: boolean;
}

/* ---------------- Sesi ---------------- */

const SESSION_KEY = "kebun-raka-session-v1";

export function getStoredSession(): SessionInfo | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionInfo;
    if (parsed && typeof parsed.token === "string" && typeof parsed.username === "string") {
      return parsed;
    }
  } catch {
    /* abaikan */
  }
  return null;
}

function setStoredSession(session: SessionInfo | null): void {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* abaikan */
  }
}

/* ---------------- Error ---------------- */

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class UnauthorizedError extends ApiError {
  constructor(message = "Sesi berakhir. Silakan masuk lagi.") {
    super(401, "unauthorized", message);
  }
}

class DbNotConfiguredError extends Error {}

/* ---------------- Fallback darurat: localStorage per akun ---------------- */

const USERS_KEY = "kebun-raka-users-v1";
const SLOT_ORDER: SlotId[] = ["1", "2", "3", "autosave"];

interface LocalUser {
  username: string;
  passHash: string;
  created_at: string;
}

function readLocalUsers(): Record<string, LocalUser> {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalUser>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function localPassHash(password: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`kebun-raka-fallback:${password}`),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

function savesKey(username: string): string {
  return `kebun-raka-saves-v1:${username.toLowerCase()}`;
}

function minigameKey(username: string): string {
  return `kebun-raka-minigames-v1:${username.toLowerCase()}`;
}

function requireLocalSession(): SessionInfo {
  const session = getStoredSession();
  if (!session) throw new UnauthorizedError();
  return session;
}

function readLocalSaves(
  username: string,
): Partial<Record<SlotId, SaveRecord>> {
  try {
    const raw = localStorage.getItem(savesKey(username));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Record<SlotId, SaveRecord>>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

const localAuth = {
  async register(args: {
    username: string;
    password: string;
  }): Promise<{ token: string; user: { username: string } }> {
    if (!/^[A-Za-z0-9_]{3,20}$/.test(args.username)) {
      throw new ApiError(
        400,
        "validation",
        "Username harus 3-20 karakter, hanya huruf, angka, dan garis bawah.",
      );
    }
    if (args.password.length < 6) {
      throw new ApiError(400, "validation", "Password minimal 6 karakter.");
    }
    const users = readLocalUsers();
    const lower = args.username.toLowerCase();
    if (users[lower]) {
      throw new ApiError(
        409,
        "username_taken",
        "Username sudah dipakai. Silakan pilih nama lain.",
      );
    }
    users[lower] = {
      username: args.username,
      passHash: await localPassHash(args.password),
      created_at: new Date().toISOString(),
    };
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
    const session: SessionInfo = {
      token: `lokal-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      username: args.username,
    };
    setStoredSession(session);
    return { token: session.token, user: { username: args.username } };
  },
  async login(args: {
    username: string;
    password: string;
  }): Promise<{ token: string; user: { username: string } }> {
    const users = readLocalUsers();
    const user = users[args.username.toLowerCase()];
    if (!user || user.passHash !== (await localPassHash(args.password))) {
      throw new ApiError(
        401,
        "invalid_credentials",
        "Username atau password salah.",
      );
    }
    const session: SessionInfo = {
      token: `lokal-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      username: user.username,
    };
    setStoredSession(session);
    return { token: session.token, user: { username: user.username } };
  },
  async logout(): Promise<{ ok: boolean }> {
    setStoredSession(null);
    return { ok: true };
  },
  async me(): Promise<{ user: { username: string } }> {
    const session = getStoredSession();
    const users = readLocalUsers();
    if (!session || !users[session.username.toLowerCase()]) {
      throw new UnauthorizedError();
    }
    return { user: { username: session.username } };
  },
};

const localApi = {
  async listSaves(): Promise<{ saves: SavePreview[] }> {
    const session = requireLocalSession();
    const all = readLocalSaves(session.username);
    return {
      saves: SLOT_ORDER.filter((slot) => all[slot]).map((slot) => {
        const record = all[slot]!;
        return {
          slot,
          day: record.state.day,
          money: record.state.money,
          updated_at: record.updated_at,
        };
      }),
    };
  },
  async getSave(args: { slot: SlotId }): Promise<{ save: SaveRecord | null }> {
    const session = requireLocalSession();
    const record = readLocalSaves(session.username)[args.slot];
    if (!record || record.state?.version !== 1) return { save: null };
    return { save: record };
  },
  async saveGame(args: {
    slot: SlotId;
    state: GameState;
  }): Promise<{ slot: SlotId; updated_at: string }> {
    const session = requireLocalSession();
    const now = new Date().toISOString();
    const all = readLocalSaves(session.username);
    all[args.slot] = { slot: args.slot, state: args.state, updated_at: now };
    localStorage.setItem(savesKey(session.username), JSON.stringify(all));
    return { slot: args.slot, updated_at: now };
  },
  async deleteSave(args: { slot: SlotId }): Promise<{ ok: boolean }> {
    const session = requireLocalSession();
    const all = readLocalSaves(session.username);
    delete all[args.slot];
    localStorage.setItem(savesKey(session.username), JSON.stringify(all));
    return { ok: true };
  },
  async getMiniGameScores(): Promise<{ scores: MiniGameScore[] }> {
    const session = requireLocalSession();
    try {
      const raw = localStorage.getItem(minigameKey(session.username));
      if (!raw) return { scores: [] };
      const parsed = JSON.parse(raw) as Record<string, MiniGameScore>;
      return { scores: Object.values(parsed) };
    } catch {
      return { scores: [] };
    }
  },
  async saveMiniGameScore(args: {
    game: RegionId;
    score: number;
  }): Promise<MiniGameScoreResult> {
    const session = requireLocalSession();
    const meta = MINIGAMES.find((m) => m.region === args.game) as MiniGameMeta;
    const stars = starsForScore(meta, args.score);
    let all: Record<string, MiniGameScore> = {};
    try {
      const raw = localStorage.getItem(minigameKey(session.username));
      if (raw) all = JSON.parse(raw) as Record<string, MiniGameScore>;
    } catch {
      all = {};
    }
    const previous = all[args.game];
    const isRecord = !previous || args.score > previous.best_score;
    const bestScore = Math.max(previous?.best_score ?? 0, args.score);
    const bestStars = Math.max(
      previous?.stars ?? 0,
      starsForScore(meta, bestScore),
    );
    all[args.game] = {
      game: args.game,
      best_score: bestScore,
      stars: bestStars,
      updated_at: new Date().toISOString(),
    };
    localStorage.setItem(minigameKey(session.username), JSON.stringify(all));
    return {
      game: args.game,
      score: args.score,
      stars,
      best_score: bestScore,
      best_stars: bestStars,
      is_record: isRecord,
    };
  },
};

/* ---------------- Jalur utama: API route serverless ---------------- */

async function callAction<T>(action: string, args: unknown): Promise<T> {
  let response: Response;
  const session = getStoredSession();
  try {
    response = await fetch("./api/actions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(session ? { authorization: `Bearer ${session.token}` } : {}),
      },
      body: JSON.stringify({ action, args }),
    });
  } catch {
    throw new DbNotConfiguredError("api_unreachable");
  }
  const body = (await response.json().catch(() => null)) as {
    error?: string;
    message?: string;
  } | null;
  if (response.status === 503 && body?.error === "database_not_configured") {
    throw new DbNotConfiguredError("database_not_configured");
  }
  if (response.status === 401) {
    throw new UnauthorizedError(body?.message);
  }
  if (!response.ok) {
    throw new ApiError(
      response.status,
      body?.error ?? "action_failed",
      body?.message ?? `Permintaan ${action} gagal (${response.status}).`,
    );
  }
  return body as T;
}

async function withFallback<T>(
  action: string,
  args: unknown,
  local: () => Promise<T>,
): Promise<T> {
  try {
    return await callAction<T>(action, args);
  } catch (error) {
    if (error instanceof DbNotConfiguredError) {
      console.warn(
        "Database server belum terpasang; memakai fallback darurat localStorage.",
      );
      return local();
    }
    throw error;
  }
}

export const api = {
  /* Akun */
  async register(args: {
    username: string;
    password: string;
  }): Promise<{ token: string; user: { username: string } }> {
    const result = await withFallback("register", args, () =>
      localAuth.register(args),
    );
    setStoredSession({ token: result.token, username: result.user.username });
    return result;
  },
  async login(args: {
    username: string;
    password: string;
  }): Promise<{ token: string; user: { username: string } }> {
    const result = await withFallback("login", args, () =>
      localAuth.login(args),
    );
    setStoredSession({ token: result.token, username: result.user.username });
    return result;
  },
  async logout(): Promise<{ ok: boolean }> {
    try {
      return await callAction<{ ok: boolean }>("logout", {});
    } catch {
      return localAuth.logout();
    } finally {
      setStoredSession(null);
    }
  },
  async me(): Promise<{ user: { username: string } }> {
    return withFallback("me", {}, () => localAuth.me());
  },

  /* Simpanan per akun */
  async listSaves(_args: Record<string, never>): Promise<{ saves: SavePreview[] }> {
    return withFallback("listSaves", {}, () => localApi.listSaves());
  },
  async getSave(args: { slot: SlotId }): Promise<{ save: SaveRecord | null }> {
    return withFallback("getSave", args, () => localApi.getSave(args));
  },
  async saveGame(args: {
    slot: SlotId;
    state: GameState;
  }): Promise<{ slot: SlotId; updated_at: string }> {
    return withFallback("saveGame", args, () => localApi.saveGame(args));
  },
  async deleteSave(args: { slot: SlotId }): Promise<{ ok: boolean }> {
    return withFallback("deleteSave", args, () => localApi.deleteSave(args));
  },

  /* Rekor mini game mode bebas */
  async getMiniGameScores(): Promise<{ scores: MiniGameScore[] }> {
    return withFallback("getMiniGameScores", {}, () =>
      localApi.getMiniGameScores(),
    );
  },
  async saveMiniGameScore(args: {
    game: RegionId;
    score: number;
  }): Promise<MiniGameScoreResult> {
    return withFallback("saveMiniGameScore", args, () =>
      localApi.saveMiniGameScore(args),
    );
  },
};

// Pengganti tipe utilitas SDK agar impor lama tetap berjenis sama.
export type ApiRequest<TFn> = TFn extends (args: infer A) => unknown ? A : never;
export type ApiResponse<TFn> = TFn extends (args: never) => Promise<infer R>
  ? R
  : never;
