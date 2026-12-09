import type { RegionId } from "./saveTypes";
import { GameShell } from "./boss/game/GameShell";
import type { GameId, PlayMode } from "./boss/game/engine";

/* Mini game boss 3D baru (dokumen KONSEP_MINIGAME_DAN_ASET.md), tersambung
   ke game utama: mode cerita untuk pertarungan boss wilayah, mode bebas
   untuk kejar skor. Pemetaan wilayah -> permainan mengikuti pertukaran
   Cyclops/Bat yang disengaja: Bat = Lari Gua 3-Jalur (Gua Seribu Sayap),
   Cyclops = Panahan Titik Lemah Mata (Gua Mata Satu). */
export const REGION_GAME: Record<RegionId, GameId> = {
  rawa: "slime",
  tebing: "golem",
  "gua-mata": "cyclops",
  "gua-sayap": "bat",
  kawah: "fire",
};

export function BossMiniGame({
  region,
  mode,
  previousBest = 0,
  recoveredCount = 0,
  onFinish,
  onExit,
}: {
  region: RegionId;
  mode: PlayMode;
  previousBest?: number;
  recoveredCount?: number;
  onFinish: (won: boolean, score: number) => void;
  onExit: () => void;
}) {
  return (
    <div className="boss-minigame" role="dialog" aria-label="Mini game boss">
      <GameShell
        key={`${region}-${mode}`}
        gameId={REGION_GAME[region]}
        mode={mode}
        previousBest={previousBest}
        recoveredCount={recoveredCount}
        onExit={onExit}
        onDone={(r) => onFinish(r.hasil === "menang", r.skorAkhir)}
      />
    </div>
  );
}
