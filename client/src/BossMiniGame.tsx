import { useEffect, useRef, useState } from "react";
import type { RegionId } from "./saveTypes";

const TITLES: Record<RegionId, { title: string; help: string }> = {
  rawa: {
    title: "Pecah Gelembung Lendir",
    help: "Ketuk gelembung sebelum membesar. Pecahkan 30 gelembung atau bertahan 60 detik; jangan sampai layar tertutup lendir.",
  },
  tebing: {
    title: "Pukul Titik Retak",
    help: "Ketuk area atau tekan Spasi saat lingkaran menyusut tepat ke titik retak. Butuh 10 pukulan tepat.",
  },
  "gua-mata": {
    title: "Panahan Sasaran",
    help: "Gerakkan bidikan dengan sentuh/mouse atau tombol panah, lalu ketuk sasaran atau tekan Spasi. 10 anak panah, kumpulkan minimal 45 poin.",
  },
  "gua-sayap": {
    title: "Lari Gua Seribu Sayap",
    help: "Geser jalur dengan panah/WASD atau tombol. Lompat melewati batu, tunduk di bawah ranting, kumpulkan bintang sampai finish.",
  },
  kawah: {
    title: "Siram Bara",
    help: "Gerakkan semprotan kiri-kanan, tahan tombol Semprot atau Spasi untuk memadamkan api. Padamkan 12 lidah api sebelum meter panas penuh.",
  },
};

interface Bubble { id: number; x: number; y: number; r: number }
interface RunnerObj { id: number; lane: number; y: number; kind: "rock" | "branch" | "star"; hit: boolean }
interface Flame { id: number; x: number; hp: number; age: number }

const FREE_HELP: Record<RegionId, string> = {
  rawa: "Mode Bebas: pecahkan gelembung sebanyak-banyaknya dalam 60 detik. Tiap gelembung 10 poin. Sesi berakhir saat waktu habis atau layar tertutup lendir.",
  tebing: "Mode Bebas: pukulan tepat 100 poin, meleset -25 poin. Kejar skor tertinggi dalam 60 detik.",
  "gua-mata": "Mode Bebas: 15 anak panah, kumpulkan poin setinggi-tingginya dari sasaran yang bergerak.",
  "gua-sayap": "Mode Bebas: lari sejauh-jauhnya sampai nyawa habis. Jarak dan bintang yang dikumpulkan menjadi skor.",
  kawah: "Mode Bebas: tiap api yang padam 100 poin. Kejar skor tertinggi dalam 60 detik sebelum meter panas penuh.",
};

export function BossMiniGame({
  region,
  onFinish,
  onExit,
  freeMode = false,
  onFinishScore,
}: {
  region: RegionId;
  onFinish: (won: boolean) => void;
  onExit: () => void;
  /** Mode bebas (score attack dari menu Mini Games), bukan versi misi. */
  freeMode?: boolean;
  onFinishScore?: (score: number) => void;
}) {
  const [, setFrame] = useState(0);
  const doneRef = useRef(false);
  const stateRef = useRef({
    started: performance.now(),
    last: performance.now(),
    score: 0,
    misses: 0,
    arrows: freeMode ? 15 : 10,
    aimX: 50,
    aimY: 50,
    bubbles: [] as Bubble[],
    nextBubble: 0,
    lane: 1,
    jumpUntil: 0,
    duckUntil: 0,
    distance: 0,
    lives: 3,
    stars: 0,
    objects: [] as RunnerObj[],
    nextObject: 0,
    sprayX: 50,
    spraying: false,
    flames: [] as Flame[],
    nextFlame: 0,
    heat: 0,
    extinguished: 0,
  });

  const freeScore = () => {
    const s = stateRef.current;
    switch (region) {
      case "rawa":
        return s.score * 10;
      case "tebing":
        return Math.max(0, s.score * 100 - s.misses * 25);
      case "gua-mata":
        return s.score;
      case "gua-sayap":
        return Math.floor(s.distance) * 10 + s.stars * 50;
      case "kawah":
        return s.extinguished * 100;
    }
  };

  const finish = (won: boolean) => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (freeMode && onFinishScore) onFinishScore(freeScore());
    else onFinish(won);
  };

  useEffect(() => {
    let raf = 0;
    const tick = (now: number) => {
      const s = stateRef.current;
      const dt = Math.min(0.05, (now - s.last) / 1000);
      s.last = now;
      const elapsed = (now - s.started) / 1000;
      // Mode bebas: sesi tebing dibatasi waktu 60 detik (rawa & kawah
      // punya kondisi akhirnya sendiri di bawah).
      if (freeMode && region === "tebing" && elapsed >= 60) finish(true);
      if (region === "rawa") {
        if (now > s.nextBubble) {
          s.nextBubble = now + 650;
          s.bubbles.push({
            id: now + Math.random(),
            x: 8 + Math.random() * 84,
            y: 12 + Math.random() * 68,
            r: 18,
          });
        }
        s.bubbles.forEach((b) => { b.r += dt * 13; });
        const coverage = s.bubbles.reduce((sum, b) => sum + b.r, 0);
        if (freeMode) {
          if (coverage > 520 || elapsed >= 60) finish(true);
        } else if (coverage > 520) finish(false);
        else if (s.score >= 30 || elapsed >= 60) finish(true);
      } else if (region === "gua-sayap") {
        s.distance += dt * 9;
        if (now > s.nextObject) {
          s.nextObject = now + 780;
          const kinds: RunnerObj["kind"][] = ["rock", "branch", "star", "rock", "star"];
          s.objects.push({
            id: now + Math.random(),
            lane: Math.floor(Math.random() * 3),
            y: -8,
            kind: kinds[Math.floor(Math.random() * kinds.length)] ?? "rock",
            hit: false,
          });
        }
        s.objects.forEach((o) => {
          o.y += dt * 42;
          if (!o.hit && o.y > 72 && o.y < 88 && o.lane === s.lane) {
            const jumping = now < s.jumpUntil;
            const ducking = now < s.duckUntil;
            if (o.kind === "star") {
              o.hit = true;
              s.stars += 1;
            } else if ((o.kind === "rock" && !jumping) || (o.kind === "branch" && !ducking)) {
              o.hit = true;
              s.lives -= 1;
            } else {
              o.hit = true;
            }
          }
        });
        s.objects = s.objects.filter((o) => o.y < 112);
        if (freeMode) {
          if (s.lives <= 0) finish(true);
        } else if (s.lives <= 0) finish(false);
        else if (s.distance >= 100) finish(true);
      } else if (region === "kawah") {
        if (now > s.nextFlame) {
          s.nextFlame = now + 1050;
          s.flames.push({ id: now + Math.random(), x: 10 + Math.random() * 80, hp: 1, age: 0 });
        }
        s.flames.forEach((f) => { f.age += dt; });
        s.heat = Math.min(100, s.heat + dt * (2.2 + s.flames.length * 1.15));
        if (s.spraying) {
          const target = [...s.flames]
            .sort((a, b) => Math.abs(a.x - s.sprayX) - Math.abs(b.x - s.sprayX))[0];
          if (target && Math.abs(target.x - s.sprayX) < 17) {
            target.hp -= dt * 2.4;
            if (target.hp <= 0) {
              s.flames = s.flames.filter((f) => f.id !== target.id);
              s.extinguished += 1;
              s.heat = Math.max(0, s.heat - 7);
            }
          }
        }
        if (freeMode) {
          if (elapsed >= 60 || s.heat >= 100) finish(true);
        } else if (s.extinguished >= 12) finish(true);
        else if (s.heat >= 100) finish(false);
      }
      setFrame((n) => n + 1);
      if (!doneRef.current) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region]);

  const s = stateRef.current;
  const elapsed = (performance.now() - s.started) / 1000;

  const golemHit = () => {
    const phase = (elapsed % 1.25) / 1.25;
    const ring = 1.65 - phase * 1.45;
    if (Math.abs(ring - 0.55) < 0.16) {
      s.score += 1;
      if (!freeMode && s.score >= 10) finish(true);
    } else {
      s.misses += 1;
      if (!freeMode && s.misses >= 5) finish(false);
    }
    setFrame((n) => n + 1);
  };

  const shoot = () => {
    if (s.arrows <= 0) return;
    const tx = 50 + Math.sin(elapsed * 1.7) * 24;
    const ty = 48 + Math.cos(elapsed * 2.3) * 18;
    const dist = Math.hypot(s.aimX - tx, s.aimY - ty);
    s.score += dist < 5 ? 10 : dist < 11 ? 7 : dist < 18 ? 4 : dist < 27 ? 2 : 0;
    s.arrows -= 1;
    if (s.arrows <= 0) finish(freeMode ? true : s.score >= 45);
    setFrame((n) => n + 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(k)) e.preventDefault();
      if (region === "tebing" && k === " ") golemHit();
      if (region === "gua-mata") {
        if (k === "arrowleft" || k === "a") s.aimX = Math.max(3, s.aimX - 5);
        if (k === "arrowright" || k === "d") s.aimX = Math.min(97, s.aimX + 5);
        if (k === "arrowup" || k === "w") s.aimY = Math.max(3, s.aimY - 5);
        if (k === "arrowdown" || k === "s") s.aimY = Math.min(97, s.aimY + 5);
        if (k === " ") shoot();
      }
      if (region === "gua-sayap") {
        if (k === "arrowleft" || k === "a") s.lane = Math.max(0, s.lane - 1);
        if (k === "arrowright" || k === "d") s.lane = Math.min(2, s.lane + 1);
        if (k === "arrowup" || k === "w" || k === " ") s.jumpUntil = performance.now() + 620;
        if (k === "arrowdown" || k === "s") s.duckUntil = performance.now() + 620;
      }
      if (region === "kawah") {
        if (k === "arrowleft" || k === "a") s.sprayX = Math.max(5, s.sprayX - 7);
        if (k === "arrowright" || k === "d") s.sprayX = Math.min(95, s.sprayX + 7);
        if (k === " ") s.spraying = true;
      }
      setFrame((n) => n + 1);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (region === "kawah" && e.key === " ") s.spraying = false;
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region]);

  const meta = TITLES[region];
  const targetX = 50 + Math.sin(elapsed * 1.7) * 24;
  const targetY = 48 + Math.cos(elapsed * 2.3) * 18;
  const golemRing = 1.65 - ((elapsed % 1.25) / 1.25) * 1.45;
  const now = performance.now();

  return (
    <div className="overlay minigame-overlay">
      <div className="panel plate minigame-panel" role="dialog" aria-label={meta.title}>
        <div className="panel-head">
          <h2>{meta.title}{freeMode ? " — Mode Bebas" : ""}</h2>
          <button className="btn small" onClick={onExit} aria-label="Tutup mini game">
            ✕ Tutup
          </button>
        </div>
        <p className="panel-sub">{freeMode ? FREE_HELP[region] : meta.help}</p>

        {region === "rawa" && (
          <>
            <div className="minigame-stats">
              {freeMode
                ? `Skor ${s.score * 10} · gelembung pecah ${s.score} · waktu ${Math.max(0, Math.ceil(60 - elapsed))} detik`
                : `Pecah ${s.score}/30 · waktu ${Math.max(0, Math.ceil(60 - elapsed))} detik`}
            </div>
            <div className="minigame-arena slime-arena">
              {s.bubbles.map((b) => (
                <button
                  key={b.id}
                  className="slime-bubble"
                  aria-label="Pecahkan gelembung lendir"
                  style={{
                    left: `${b.x}%`,
                    top: `${b.y}%`,
                    width: b.r * 2,
                    height: b.r * 2,
                  }}
                  onClick={() => {
                    s.bubbles = s.bubbles.filter((x) => x.id !== b.id);
                    s.score += 1;
                    setFrame((n) => n + 1);
                  }}
                />
              ))}
            </div>
          </>
        )}

        {region === "tebing" && (
          <>
            <div className="minigame-stats">
              {freeMode
                ? `Skor ${Math.max(0, s.score * 100 - s.misses * 25)} · pukulan tepat ${s.score} · meleset ${s.misses} · waktu ${Math.max(0, Math.ceil(60 - elapsed))} detik`
                : `Pukulan tepat ${s.score}/10 · meleset ${s.misses}/5`}
            </div>
            <button className="minigame-arena golem-arena" onClick={golemHit} aria-label="Pukul titik retak">
              <span className="golem-rock" />
              <span className="golem-crack" />
              <span
                className="golem-ring"
                style={{ width: golemRing * 150, height: golemRing * 150 }}
              />
            </button>
          </>
        )}

        {region === "gua-mata" && (
          <>
            <div className="minigame-stats">
              {freeMode
                ? `Skor ${s.score} · anak panah tersisa ${s.arrows}`
                : `Poin ${s.score}/45 · anak panah ${s.arrows}`}
            </div>
            <div
              className="minigame-arena archery-arena"
              role="button"
              tabIndex={0}
              aria-label="Sasaran panahan, ketuk untuk menembak"
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                s.aimX = ((e.clientX - r.left) / r.width) * 100;
                s.aimY = ((e.clientY - r.top) / r.height) * 100;
                setFrame((n) => n + 1);
              }}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                s.aimX = ((e.clientX - r.left) / r.width) * 100;
                s.aimY = ((e.clientY - r.top) / r.height) * 100;
                shoot();
              }}
            >
              <span className="archery-target" style={{ left: `${targetX}%`, top: `${targetY}%` }} />
              <span className="archery-aim" style={{ left: `${s.aimX}%`, top: `${s.aimY}%` }} />
            </div>
          </>
        )}

        {region === "gua-sayap" && (
          <>
            <div className="minigame-stats">
              {freeMode
                ? `Skor ${Math.floor(s.distance) * 10 + s.stars * 50} · jarak ${Math.floor(s.distance)}m · bintang ${s.stars} · nyawa ${s.lives}`
                : `Jarak ${Math.min(100, Math.floor(s.distance))}/100 · bintang ${s.stars} · nyawa ${s.lives}`}
            </div>
            <div className="minigame-arena runner-arena">
              {[0, 1, 2].map((lane) => (
                <span key={lane} className="runner-lane" style={{ left: `${18 + lane * 32}%` }} />
              ))}
              {s.objects.map((o) => (
                <span
                  key={o.id}
                  className={`runner-obj ${o.kind}`}
                  style={{ left: `${18 + o.lane * 32}%`, top: `${o.y}%` }}
                >
                  {o.kind === "star" ? "★" : o.kind === "rock" ? "◆" : "━"}
                </span>
              ))}
              <span
                className={`runner-raka${now < s.jumpUntil ? " jumping" : ""}${now < s.duckUntil ? " ducking" : ""}`}
                style={{ left: `${18 + s.lane * 32}%` }}
              >
                Raka
              </span>
            </div>
            <div className="minigame-controls">
              <button className="btn small" onClick={() => { s.lane = Math.max(0, s.lane - 1); setFrame((n) => n + 1); }}>Kiri</button>
              <button className="btn small" onClick={() => { s.jumpUntil = performance.now() + 620; }}>Lompat</button>
              <button className="btn small" onClick={() => { s.duckUntil = performance.now() + 620; }}>Tunduk</button>
              <button className="btn small" onClick={() => { s.lane = Math.min(2, s.lane + 1); setFrame((n) => n + 1); }}>Kanan</button>
            </div>
          </>
        )}

        {region === "kawah" && (
          <>
            <div className="minigame-stats">
              {freeMode
                ? `Skor ${s.extinguished * 100} · padam ${s.extinguished} · panas ${Math.floor(s.heat)}% · waktu ${Math.max(0, Math.ceil(60 - elapsed))} detik`
                : `Padam ${s.extinguished}/12 · panas ${Math.floor(s.heat)}%`}
            </div>
            <div
              className="minigame-arena fire-arena"
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                s.sprayX = ((e.clientX - r.left) / r.width) * 100;
                setFrame((n) => n + 1);
              }}
            >
              {s.flames.map((f) => (
                <span key={f.id} className="fire-flame" style={{ left: `${f.x}%`, opacity: 0.45 + f.hp * 0.55 }}>
                  ▲
                </span>
              ))}
              <span className="fire-sprayer" style={{ left: `${s.sprayX}%` }}>
                {s.spraying ? "Air!" : "Semprot"}
              </span>
              <span className="fire-heat" style={{ width: `${s.heat}%` }} />
            </div>
            <div className="minigame-controls">
              <button className="btn small" onClick={() => { s.sprayX = Math.max(5, s.sprayX - 10); setFrame((n) => n + 1); }}>Kiri</button>
              <button
                className="btn small primary"
                onPointerDown={() => { s.spraying = true; }}
                onPointerUp={() => { s.spraying = false; }}
                onPointerLeave={() => { s.spraying = false; }}
              >
                Tahan Semprot
              </button>
              <button className="btn small" onClick={() => { s.sprayX = Math.min(95, s.sprayX + 10); setFrame((n) => n + 1); }}>Kanan</button>
            </div>
          </>
        )}
        <div className="panel-actions">
          <button className="btn" onClick={onExit}>Tutup</button>
        </div>
      </div>
    </div>
  );
}
