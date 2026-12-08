# Kebun Raka — paket utama (client + API lokal) dalam satu container Bun.
# CATATAN: belum teruji build di VM pengembangan (Docker tidak terpasang di sana).
FROM oven/bun:1

WORKDIR /app

COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile

COPY . .

RUN bun run build

ENV PORT=4173
# Database libSQL file lokal; docker-compose mengarahkannya ke volume persisten.
ENV TURSO_DATABASE_URL=file:/data/kebun-raka.db

EXPOSE 4173

CMD ["bun", "scripts/local-server.ts"]
