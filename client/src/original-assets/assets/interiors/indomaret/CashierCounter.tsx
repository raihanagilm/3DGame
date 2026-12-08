import React from 'react';

export interface PropTransform {
  position?: [number, number, number];
  rotationY?: number;
}

const CANDY_COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#ec4899'];

export const CashierCounter: React.FC<PropTransform> = ({
  position = [-3.1, 0, -2.0],
  rotationY = 0,
}) => {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Meja Kasir Utama (menghadap pembeli di +Z, kasir berdiri di -Z) */}
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 0.9, 0.72]} />
        <meshStandardMaterial color="#0055a5" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.92, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.48, 0.06, 0.78]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.3} />
      </mesh>
      {/* Strip Merah & Kuning di sisi depan (pembeli) */}
      <mesh position={[0, 0.68, 0.37]}>
        <boxGeometry args={[3.38, 0.09, 0.02]} />
        <meshStandardMaterial color="#e11d48" />
      </mesh>
      <mesh position={[0, 0.59, 0.37]}>
        <boxGeometry args={[3.38, 0.05, 0.02]} />
        <meshStandardMaterial color="#facc15" />
      </mesh>

      {/* Sayap L mengarah ke belakang (-Z) membatasi area kasir */}
      <mesh position={[1.4, 0.45, -0.78]} castShadow receiveShadow>
        <boxGeometry args={[0.68, 0.9, 1.05]} />
        <meshStandardMaterial color="#0055a5" roughness={0.5} />
      </mesh>
      <mesh position={[1.4, 0.92, -0.78]} castShadow receiveShadow>
        <boxGeometry args={[0.74, 0.06, 1.1]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.3} />
      </mesh>

      {/* 2 Unit POS: Layar utama menghadap kasir (-Z), layar harga kecil menghadap pembeli (+Z) */}
      {[-0.85, 0.55].map((px, idx) => (
        <group key={idx} position={[px, 0.95, 0]}>
          {/* Bodi belakang monitor menghadap pembeli (+Z) */}
          <mesh position={[0, 0.24, 0]} castShadow>
            <boxGeometry args={[0.42, 0.3, 0.06]} />
            <meshStandardMaterial color="#1e293b" roughness={0.4} />
          </mesh>
          {/* Layar biru POS menghadap kasir (-Z) */}
          <mesh position={[0, 0.24, -0.035]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.36, 0.24]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.45} />
          </mesh>
          {/* Tiang & dudukan monitor */}
          <mesh position={[0, 0.07, 0]}>
            <boxGeometry args={[0.09, 0.14, 0.08]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
          {/* Display Harga Pembeli (Customer Pole Display) */}
          <mesh position={[-0.28, 0.14, 0.12]}>
            <cylinderGeometry args={[0.018, 0.018, 0.28, 8]} />
            <meshStandardMaterial color="#475569" />
          </mesh>
          <mesh position={[-0.28, 0.3, 0.12]}>
            <boxGeometry args={[0.2, 0.09, 0.04]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[-0.28, 0.3, 0.145]}>
            <planeGeometry args={[0.16, 0.05]} />
            <meshStandardMaterial color="#4ade80" emissive="#22c55e" emissiveIntensity={0.7} />
          </mesh>
          {/* Printer Struk + Kertas Putih */}
          <mesh position={[0.32, 0.06, 0.05]}>
            <boxGeometry args={[0.16, 0.12, 0.2]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
          <mesh position={[0.32, 0.14, 0.05]} rotation={[0.2, 0, 0]}>
            <boxGeometry args={[0.08, 0.09, 0.01]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          {/* Barcode Scanner */}
          <mesh position={[0.5, 0.04, 0.14]} rotation={[0.3, 0, 0]}>
            <boxGeometry args={[0.07, 0.12, 0.07]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        </group>
      ))}

      {/* Rak Permen & Cokelat Impuls di depan kasir (+Z) dengan detail kemasan */}
      <group position={[-0.2, 0.32, 0.5]}>
        <mesh castShadow>
          <boxGeometry args={[2.2, 0.62, 0.26]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.5} />
        </mesh>
        {[0.14, -0.08].map((ry, rIdx) => (
          <group key={ry} position={[0, ry, 0.1]}>
            <mesh position={[0, -0.07, 0.02]}>
              <boxGeometry args={[2.12, 0.03, 0.08]} />
              <meshStandardMaterial color="#facc15" />
            </mesh>
            {[-0.85, -0.5, -0.15, 0.2, 0.55, 0.88].map((cx, i) => (
              <group key={i} position={[cx, 0.03, 0]}>
                <mesh>
                  <boxGeometry args={[0.22, 0.14, 0.1]} />
                  <meshStandardMaterial color={CANDY_COLORS[(i + rIdx) % CANDY_COLORS.length]} />
                </mesh>
                <mesh position={[0, 0.01, 0.052]}>
                  <planeGeometry args={[0.16, 0.05]} />
                  <meshStandardMaterial color="#ffffff" />
                </mesh>
              </group>
            ))}
          </group>
        ))}
      </group>

      {/* Tumpukan Keranjang Belanja Merah (sisi kanan meja) */}
      <group position={[2.05, 0, 0.25]}>
        {[0, 0.12, 0.24].map((by, i) => (
          <group key={i} position={[0, 0.14 + by, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.45, 0.24, 0.34]} />
              <meshStandardMaterial color="#dc2626" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.13, 0]}>
              <boxGeometry args={[0.46, 0.025, 0.35]} />
              <meshStandardMaterial color="#f8fafc" />
            </mesh>
          </group>
        ))}
      </group>

      {/* Rak Belakang Kasir (Rokok / Obat / Voucher) */}
      <group position={[0, 0, -1.52]}>
        <mesh position={[0, 1.15, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.1, 2.3, 0.32]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
        </mesh>
        {[0.55, 0.98, 1.4, 1.82].map((ry, rIdx) => (
          <group key={ry} position={[0, ry, 0.15]}>
            <mesh>
              <boxGeometry args={[2.9, 0.035, 0.14]} />
              <meshStandardMaterial color="#94a3b8" />
            </mesh>
            {[-1.15, -0.75, -0.35, 0.05, 0.45, 0.85, 1.2].map((rx, cIdx) => (
              <group key={rx} position={[rx, 0.1, 0]}>
                <mesh>
                  <boxGeometry args={[0.2, 0.16, 0.08]} />
                  <meshStandardMaterial color={CANDY_COLORS[(rIdx + cIdx) % CANDY_COLORS.length]} />
                </mesh>
                <mesh position={[0, 0.02, 0.042]}>
                  <planeGeometry args={[0.14, 0.05]} />
                  <meshStandardMaterial color="#ffffff" />
                </mesh>
              </group>
            ))}
          </group>
        ))}
      </group>
    </group>
  );
};
