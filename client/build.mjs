// Build client statis untuk demo Vercel: Bun.build + bun-plugin-tailwind,
// menggantikan buildClient dari @hatch/space-sdk. Hasilnya folder dist/
// berisi index.html + main.js + main.css yang bisa dilayani statis.

import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwind from "bun-plugin-tailwind";

const clientDir = dirname(fileURLToPath(import.meta.url));
const outdir = join(clientDir, "dist");

const result = await Bun.build({
  entrypoints: [join(clientDir, "src/main.tsx")],
  outdir,
  target: "browser",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  // bun-plugin-tailwind 0.0.15 mengekspor objek plugin langsung, bukan factory.
  plugins: [tailwind],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

let html = await readFile(join(clientDir, "index.html"), "utf8");
html = html
  .replace(
    "<title>Kebun Raka Simpan Progress</title>",
    "<title>Kebun Raka — Demo Vercel</title>",
  )
  .replace(
    '<script src="./src/main.tsx" type="module"></script>',
    '<link rel="stylesheet" href="./main.css" />\n    <script src="./main.js" type="module"></script>',
  );
await writeFile(join(outdir, "index.html"), html);
console.log("Build client selesai ->", outdir);
