import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { Raka } from "./original-assets/assets/characters/Raka";
import { ParkTree } from "./original-assets/assets/nature/ParkTree";

export interface MenuItem {
  id: string;
  label: string;
  desc: string;
  badge?: string;
  disabled?: boolean;
}

const RAMBUTAN: Array<[number, number, number]> = [
  [-1.45, 2.35, 0.4], [-0.8, 2.95, 0.5], [-0.15, 2.5, 0.45], [-1.7, 1.8, 0.3],
  [-0.35, 3.3, 0.3], [-1.05, 1.95, 0.65], [0.05, 3.05, 0.35], [-1.85, 2.65, 0.2],
];

function MenuScene() {
  const rakaRef = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = rakaRef.current;
    if (!g) return;
    const t = clock.elapsedTime;
    g.position.y = -1.55 + Math.sin(t * 2.2) * 0.045;
    g.rotation.y = Math.sin(t * 0.9) * 0.1 - 0.12;
  });
  return (
    <>
      <ambientLight intensity={1.15} />
      <directionalLight position={[4, 6, 5]} intensity={1.6} />
      <group scale={0.8} position={[0, -0.1, 0]}>
      <ParkTree position={[-0.85, -1.6, -1.1]} scale={1.32} variant="round" />
      {RAMBUTAN.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.17, 12, 12]} />
          <meshStandardMaterial color="#d92b2b" roughness={0.55} />
        </mesh>
      ))}
      <group ref={rakaRef} position={[0.8, -1.55, 0.2]}>
        <Raka wavePhase={0.6} />
      </group>
      </group>
    </>
  );
}

export function MainMenu({
  heading,
  items,
  status,
  onSelect,
  onBack,
  suspended = false,
}: {
  heading: string;
  items: MenuItem[];
  status?: string | null;
  onSelect: (id: string) => void;
  onBack: () => void;
  suspended?: boolean;
}) {
  const firstEnabled = items.findIndex((it) => !it.disabled);
  const [highlight, setHighlight] = useState(firstEnabled < 0 ? 0 : firstEnabled);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const highlightRef = useRef(highlight);
  highlightRef.current = highlight;
  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (suspendedRef.current) return;
      const list = itemsRef.current;
      const move = (dir: 1 | -1) => {
        let next = highlightRef.current;
        for (let step = 0; step < list.length; step++) {
          next = (next + dir + list.length) % list.length;
          if (!list[next]?.disabled) break;
        }
        setHighlight(next);
      };
      const k = e.key.toLowerCase();
      if (k === "arrowdown" || k === "s") { e.preventDefault(); move(1); }
      else if (k === "arrowup" || k === "w") { e.preventDefault(); move(-1); }
      else if (k === "enter" || k === " ") {
        e.preventDefault();
        const item = list[highlightRef.current];
        if (item && !item.disabled) onSelect(item.id);
      } else if (k === "escape") {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSelect, onBack]);

  const current = items[highlight] ?? items[0];

  return (
    <div className="ms-root" role="dialog" aria-label="Menu utama Kebun Raka">
      <div className="ms-sun" aria-hidden="true" />
      <div className="ms-hills" aria-hidden="true" />
      <div className="ms-fence" aria-hidden="true" />
      <div className="ms-raka" aria-hidden="true">
        <Canvas
          camera={{ position: [0, 0.8, 9.2], fov: 42 }}
          gl={{ alpha: true, antialias: true }}
          dpr={[1, 2]}
        >
          <MenuScene />
        </Canvas>
      </div>

      <header className="ms-title">
        <div className="ms-game-title">Kebun Raka</div>
        <h1 className="ms-heading">{heading}</h1>
      </header>

      <nav className="ms-boards" aria-label="Pilihan menu utama">
        {items.map((item, i) => (
          <button
            key={item.id}
            className={`ms-board${i === highlight ? " ms-board-active" : ""}${item.disabled ? " ms-board-disabled" : ""}`}
            disabled={item.disabled}
            aria-label={item.badge ? `${item.label}, ${item.badge}` : item.label}
            onMouseEnter={() => { if (!item.disabled) setHighlight(i); }}
            onFocus={() => { if (!item.disabled) setHighlight(i); }}
            onClick={() => onSelect(item.id)}
          >
            <span className="ms-marker" aria-hidden="true">
              {i === highlight ? "▶" : ""}
            </span>
            <span className="ms-board-label">{item.label}</span>
            {item.badge && <span className="ms-board-badge">{item.badge}</span>}
          </button>
        ))}
      </nav>

      <footer className="ms-bottom">
        <p className="ms-desc" role="status">
          {status ?? current?.desc ?? ""}
        </p>
        <div className="ms-hints" aria-hidden="true">
          <span><b>↵</b> OK</span>
          <span><b>Esc</b> Kembali</span>
        </div>
      </footer>
    </div>
  );
}
