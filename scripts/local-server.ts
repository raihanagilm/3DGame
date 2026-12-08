// Server lokal ringan KHUSUS pengujian (bukan untuk produksi/Vercel):
// melayani client/dist secara statis dan meneruskan POST /api/actions ke
// handler serverless yang sama seperti di Vercel (api/actions.ts).
// Jalankan: bun run build && bun scripts/local-server.ts
// Uji database lokal: TURSO_DATABASE_URL=file:/tmp/kebun-raka-test.db bun scripts/local-server.ts

import { join } from "node:path";
import { GET, POST } from "../api/actions";

const distDir = join(import.meta.dir, "../client/dist");
const port = Number(process.env.PORT ?? 4173);

Bun.serve({
  port,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/api/actions") {
      return req.method === "POST" ? POST(req) : GET();
    }
    const path = url.pathname === "/" ? "/index.html" : url.pathname;
    const file = Bun.file(join(distDir, path));
    if (await file.exists()) return new Response(file);
    // SPA fallback
    return new Response(Bun.file(join(distDir, "index.html")));
  },
});

console.log(`Server uji lokal: http://localhost:${port}`);
console.log(
  process.env.TURSO_DATABASE_URL
    ? `Database: ${process.env.TURSO_DATABASE_URL}`
    : "Database: BELUM terpasang (API menjawab 503 database_not_configured)",
);
