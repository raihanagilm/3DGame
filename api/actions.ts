// API route serverless Vercel: POST /api/actions
// Body: { action, args } — action akun: register | login | logout | me;
// action simpanan per akun: listSaves | getSave | saveGame | deleteSave;
// action mini game: getMiniGameScores | saveMiniGameScore.
// Action simpanan dan skor wajib membawa header "Authorization: Bearer
// <token sesi>". Logika dan validasinya ada di ./_lib.ts (drizzle +
// Turso/libSQL). Bila env database belum terpasang, route ini menjawab 503
// { error: "database_not_configured" } dan client memakai fallback darurat.

import { handleAction } from "./_lib.js";

export function GET(): Response {
  return Response.json({ error: "method_not_allowed" }, { status: 405 });
}

export async function POST(req: Request): Promise<Response> {
  let payload: { action?: unknown; args?: unknown };
  try {
    payload = (await req.json()) as typeof payload;
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  if (typeof payload.action !== "string") {
    return Response.json({ error: "missing_action" }, { status: 400 });
  }
  const authHeader = req.headers.get("authorization") ?? "";
  const authToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : null;
  try {
    const { status, body } = await handleAction(
      payload.action,
      payload.args,
      authToken,
    );
    return Response.json(body, { status });
  } catch (error) {
    console.error("api/actions gagal", error);
    return Response.json({ error: "action_failed" }, { status: 400 });
  }
}
