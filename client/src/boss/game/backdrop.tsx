import React from 'react';
import type { GameId } from './engine';

// Latar arena kelima mini game: lapisan 2D/CSS ringan di belakang canvas
// (keputusan pemain 2026-12-09 — background TIDAK memakai Three.js).
// Three.js hanya menggambar inti gameplay: boss, anak buah,
// rintangan/proyektil, pemain/senjata, Bola Hadiah, objek interaktif.
// Tema dan warna tiap wilayah tetap sama seperti sebelumnya.

interface Theme {
  top: string;
  horizon: string;
  bottom: string;
  fog: string;
  fogIntensity: number;
  canvas: string;
  silhouette: string;
  silhouetteFar: string;
  glow: string;
}

export const BACKDROP_THEMES: Record<GameId, Theme> = {
  slime: { top: '#14532d', horizon: '#65a30d', bottom: '#1a2e05', fog: '#3f6212', fogIntensity: 0.35, canvas: '#365314', silhouette: '#1e3a0a', silhouetteFar: '#2f5d16', glow: '#fef9c3' },
  golem: { top: '#7c2d12', horizon: '#f59e0b', bottom: '#451a03', fog: '#b45309', fogIntensity: 0.3, canvas: '#92400e', silhouette: '#5f3717', silhouetteFar: '#8a5a2b', glow: '#fde68a' },
  cyclops: { top: '#1c1410', horizon: '#57534e', bottom: '#0c0a09', fog: '#292524', fogIntensity: 0.32, canvas: '#1c1917', silhouette: '#241d33', silhouetteFar: '#3b2d4d', glow: '#c4b5fd' },
  bat: { top: '#171126', horizon: '#4c1d95', bottom: '#0f0a1e', fog: '#2e1065', fogIntensity: 0.28, canvas: '#1e1b4b', silhouette: '#292019', silhouetteFar: '#453322', glow: '#c4b5fd' },
  fire: { top: '#450a0a', horizon: '#ea580c', bottom: '#290505', fog: '#7c2d12', fogIntensity: 0.38, canvas: '#7f1d1d', silhouette: '#43150f', silhouetteFar: '#5f1d12', glow: '#ffedd5' },
};

export const ThemedBackdropCss: React.FC<{ gameId: GameId }> = ({ gameId }) => {
  const theme = BACKDROP_THEMES[gameId];
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: `linear-gradient(180deg, ${theme.top} 0%, ${theme.horizon} 52%, ${theme.bottom} 100%)`,
      }}
    />
  );
};
