import React, { useState } from 'react';
import type { GameId, PlayMode } from './engine';
import { GameMenu } from './GameMenu';
import { GameShell } from './GameShell';
import { AssetStudio } from '../components/studio/AssetStudio';

type Screen = { kind: 'menu' } | { kind: 'play'; id: GameId; mode: PlayMode } | { kind: 'studio' };

// Akar mode bermain Kebun Raka: Mode Select -> permainan (Cerita/Bebas).
// Asset Studio Tahap 1-2 tetap dapat dibuka dari menu.
export const GameApp: React.FC = () => {
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' });

  if (screen.kind === 'studio') {
    return (
      <div>
        <div className="studio-backbar">
          <button type="button" className="btn" onClick={() => setScreen({ kind: 'menu' })}>
            ← Kembali ke Mode Select
          </button>
        </div>
        <AssetStudio />
      </div>
    );
  }
  if (screen.kind === 'play') {
    return (
      <GameShell
        key={`${screen.id}-${screen.mode}`}
        gameId={screen.id}
        mode={screen.mode}
        onExit={() => setScreen({ kind: 'menu' })}
      />
    );
  }
  return <GameMenu onPlay={(id, mode) => setScreen({ kind: 'play', id, mode })} onStudio={() => setScreen({ kind: 'studio' })} />;
};
