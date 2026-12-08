import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { PropTransform } from '../indomaret/CashierCounter';

function createMenuPosterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = '#0f766e';
  ctx.lineWidth = 14;
  ctx.strokeRect(8, 8, 496, 368);

  ctx.fillStyle = '#0f766e';
  ctx.fillRect(16, 16, 480, 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DAFTAR MENU & HARGA', 256, 54);

  const items = [
    ['Nasi + Telor Balado', 'Rp 10.000'],
    ['Nasi + Ayam Goreng', 'Rp 15.000'],
    ['Nasi + Rendang', 'Rp 18.000'],
    ['Nasi + Orek + Sayur', 'Rp 9.000'],
    ['Es Teh Manis / Tawar', 'Rp 3.000'],
    ['Gorengan / Kerupuk', 'Rp 1.500'],
  ];
  ctx.textAlign = 'left';
  ctx.font = 'bold 24px sans-serif';
  items.forEach(([name = '', price = ''], i) => {
    const y = 118 + i * 42;
    ctx.fillStyle = '#1e293b';
    ctx.fillText(name, 36, y);
    ctx.fillStyle = '#b45309';
    ctx.textAlign = 'right';
    ctx.fillText(price, 476, y);
    ctx.textAlign = 'left';
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const MenuPricePoster: React.FC<PropTransform> = ({
  position = [2.2, 1.85, -3.07],
  rotationY = 0,
}) => {
  const tex = useMemo(() => createMenuPosterTexture(), []);
  return (
    <mesh position={position} rotation={[0, rotationY, 0]}>
      <planeGeometry args={[1.55, 1.15]} />
      <meshStandardMaterial map={tex} roughness={0.5} />
    </mesh>
  );
};

export const WallFan: React.FC<PropTransform> = ({
  position = [-3.95, 2.25, -1.2],
  rotationY = Math.PI / 2,
}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 0, 0.08]}>
      <boxGeometry args={[0.16, 0.22, 0.16]} />
      <meshStandardMaterial color="#f8fafc" />
    </mesh>
    {/* Jaring pelindung kipas */}
    <mesh position={[0, 0.08, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[0.28, 0.28, 0.05, 16]} />
      <meshStandardMaterial color="#cbd5e1" transparent opacity={0.45} />
    </mesh>
    {/* Hub tengah & 3 baling-baling biru */}
    <mesh position={[0, 0.08, 0.22]} rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[0.06, 0.06, 0.04, 12]} />
      <meshStandardMaterial color="#0284c7" />
    </mesh>
    {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((ang, i) => (
      <mesh key={i} position={[Math.cos(ang) * 0.12, 0.08 + Math.sin(ang) * 0.12, 0.2]} rotation={[0, 0, ang]}>
        <boxGeometry args={[0.16, 0.06, 0.015]} />
        <meshStandardMaterial color="#38bdf8" />
      </mesh>
    ))}
  </group>
);

export const HandwashCorner: React.FC<PropTransform> = ({
  position = [-3.65, 0, 1.8],
  rotationY = Math.PI / 2,
}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
      <boxGeometry args={[0.72, 0.84, 0.56]} />
      <meshStandardMaterial color="#0f766e" roughness={0.5} />
    </mesh>
    <mesh position={[0, 0.86, 0.04]}>
      <boxGeometry args={[0.58, 0.08, 0.44]} />
      <meshStandardMaterial color="#f8fafc" roughness={0.25} />
    </mesh>
    {/* Keran air perak */}
    <mesh position={[0, 0.96, -0.1]}>
      <cylinderGeometry args={[0.018, 0.018, 0.14, 8]} />
      <meshStandardMaterial color="#cbd5e1" metalness={0.8} />
    </mesh>
    {/* Botol Sabun Cuci Tangan Hijau */}
    <mesh position={[0.2, 0.96, -0.1]}>
      <cylinderGeometry args={[0.04, 0.045, 0.14, 10]} />
      <meshStandardMaterial color="#22c55e" />
    </mesh>
    {/* Galon Air Cuci Tangan */}
    <mesh position={[-0.12, 1.15, -0.1]}>
      <cylinderGeometry args={[0.15, 0.15, 0.4, 12]} />
      <meshStandardMaterial color="#38bdf8" transparent opacity={0.78} />
    </mesh>
  </group>
);

export const HangingKerupuk: React.FC<PropTransform> = ({
  position = [-3.6, 1.9, -2.5],
}) => (
  <group position={position}>
    <mesh position={[0, 0.28, 0]}>
      <cylinderGeometry args={[0.015, 0.015, 0.56, 8]} />
      <meshStandardMaterial color="#94a3b8" />
    </mesh>
    {[0.12, -0.05, -0.22].map((ky, i) => (
      <group key={i} position={[0, ky, 0]}>
        <mesh>
          <boxGeometry args={[0.2, 0.14, 0.12]} />
          <meshStandardMaterial color="#fef9c3" transparent opacity={0.55} />
        </mesh>
        <mesh>
          <torusGeometry args={[0.045, 0.018, 6, 12]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      </group>
    ))}
  </group>
);
