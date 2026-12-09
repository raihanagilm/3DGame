import React, { useMemo } from 'react';
import * as THREE from 'three';

export interface RakaSickleProps {
  position?: [number, number, number];
  rotationY?: number;
  /** Busur tebasan 0..1: 0 diam di sisi, 1 ayunan penuh melintasi depan. */
  slashArc?: number;
  /** Pijar angin saat Jurus Spesial siap (Tebasan Pusaran Angin). */
  charged?: boolean;
}

// Sabit Raka: gagang kayu + bilah sabit melengkung perak.
export const RakaSickle: React.FC<RakaSickleProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  slashArc = 0,
  charged = false,
}) => {
  const swing = -0.5 + slashArc * 2.1;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group rotation={[0, 0, swing]} position={[0, 0.05, 0]}>
        <mesh position={[0, -0.16, 0]} castShadow>
          <cylinderGeometry args={[0.028, 0.032, 0.42, 10]} />
          <meshStandardMaterial color="#92400e" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <cylinderGeometry args={[0.036, 0.036, 0.05, 10]} />
          <meshStandardMaterial color="#78350f" roughness={0.7} />
        </mesh>
        {/* Bilah melengkung: torus separuh + ujung runcing */}
        <group position={[0.02, 0.1, 0]} rotation={[0, 0, -0.5]}>
          <mesh>
            <torusGeometry args={[0.21, 0.026, 8, 20, Math.PI * 0.95]} />
            <meshStandardMaterial
              color="#e2e8f0"
              metalness={0.75}
              roughness={0.25}
              emissive={charged ? '#38bdf8' : '#000000'}
              emissiveIntensity={charged ? 0.7 : 0}
            />
          </mesh>
          <mesh position={[0.2, 0.05, 0]} rotation={[0, 0, -0.9]}>
            <coneGeometry args={[0.026, 0.12, 6]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.75} roughness={0.25} />
          </mesh>
        </group>
      </group>
      {charged && (
        <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.3, 0.36, 24]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} side={2} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};

// SEKOP Raka (pengganti sabit atas perintah pemain): sekop tanah
// sungguhan — gagang kayu cokelat dengan pegangan D di pangkal, leher
// logam pendek, dan mata sekop lempeng perak pipih lebar yang sedikit
// melengkung (cekung seperti sendok) dengan ujung agak meruncing
// (bentuk spade). Ayunannya MENGAYUN MENYENDOK menyamping dari bawah
// ke atas (diatur pemanggil lewat rotasi kelompok tangan); di sini
// mata sekop hanya memutar mengikuti ayunan supaya cekungannya
// menghadap gelembung, bukan diayun ke bawah seperti palu.
// Titik asal = genggaman tangan pada gagang.
function createSpadeBladeGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  // Siluet spade: bahu lebar di pangkal, sisi membulat menyempit ke
  // ujung agak meruncing di atas. Lebar 0,25 · tinggi 0,35.
  s.moveTo(-0.105, 0);
  s.lineTo(0.105, 0);
  s.quadraticCurveTo(0.128, 0.07, 0.118, 0.15);
  s.quadraticCurveTo(0.1, 0.25, 0.045, 0.315);
  s.quadraticCurveTo(0.018, 0.345, 0, 0.352);
  s.quadraticCurveTo(-0.018, 0.345, -0.045, 0.315);
  s.quadraticCurveTo(-0.1, 0.25, -0.118, 0.15);
  s.quadraticCurveTo(-0.128, 0.07, -0.105, 0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -0.007);
  // Lengkungan sendok: tepi kiri-kanan maju ke arah kamera (+z),
  // tengah cekung; ujung atas sedikit menekuk ke belakang.
  const pos = geo.attributes.position;
  if (!pos) return geo;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const cup = (x / 0.125) ** 2 * 0.03;
    const tipCurl = Math.max(0, y - 0.24) ** 2 * 0.55;
    pos.setZ(i, pos.getZ(i) + cup - tipCurl);
  }
  geo.computeVertexNormals();
  return geo;
}

export const RakaShovel: React.FC<RakaSickleProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  slashArc = 0,
  charged = false,
}) => {
  const bladeGeo = useMemo(createSpadeBladeGeometry, []);
  const a = Math.max(0, Math.min(1, slashArc));
  // Putaran mata sekop selama ayunan menyendok: cekungan berputar
  // menghadap depan-atas mengikuti sapuan menyamping.
  const twistY = -0.3 + a * 0.55;
  const liftX = 0.16 - a * 0.24;
  const silver = charged ? '#bae6fd' : '#dbe4ee';
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group rotation={[liftX, twistY, 0]}>
        {/* Pegangan D di pangkal gagang (di bawah genggaman) */}
        <mesh position={[0, -0.125, 0]} rotation={[0, 0, Math.PI]}>
          <torusGeometry args={[0.052, 0.015, 8, 20, Math.PI]} />
          <meshStandardMaterial color="#7c3f16" roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.125, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.017, 0.017, 0.104, 10]} />
          <meshStandardMaterial color="#8a4b1d" roughness={0.7} />
        </mesh>
        {/* Gagang kayu cokelat dari pegangan sampai leher logam */}
        <mesh position={[0, 0.055, 0]} castShadow>
          <cylinderGeometry args={[0.023, 0.026, 0.37, 12]} />
          <meshStandardMaterial color="#a05a24" roughness={0.78} />
        </mesh>
        {/* Lilitan grip gelap di area genggaman */}
        {[0.005, 0.045].map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <cylinderGeometry args={[0.028, 0.028, 0.02, 12]} />
            <meshStandardMaterial color="#6b3410" roughness={0.85} />
          </mesh>
        ))}
        {/* Leher logam pendek (socket) menyambung gagang ke mata */}
        <mesh position={[0, 0.265, 0]}>
          <cylinderGeometry args={[0.02, 0.03, 0.075, 12]} />
          <meshStandardMaterial color="#9fb0c1" metalness={0.35} roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.232, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.03, 0.008, 8, 18]} />
          <meshStandardMaterial color="#7e93a8" metalness={0.35} roughness={0.4} />
        </mesh>
        {/* Mata sekop spade perak melengkung */}
        <group position={[0, 0.295, 0]}>
          {/* Lapisan belakang lebih gelap: tepi siluet terbaca jelas */}
          <mesh geometry={bladeGeo} position={[0, -0.004, -0.01]} scale={[1.05, 1.02, 1]}>
            <meshStandardMaterial color="#8496ab" metalness={0.3} roughness={0.45} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={bladeGeo} castShadow>
            <meshStandardMaterial
              color={silver}
              metalness={0.28}
              roughness={0.34}
              emissive={charged ? '#0284c7' : '#3d4c5e'}
              emissiveIntensity={charged ? 0.45 : 0.22}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Punggung tengah mata sekop (rusuk penguat) */}
          <mesh position={[0, 0.145, 0.012]} scale={[1, 1, 0.45]}>
            <capsuleGeometry args={[0.013, 0.2, 4, 10]} />
            <meshStandardMaterial color="#aebfd1" metalness={0.3} roughness={0.4} />
          </mesh>
          {/* Bahu pijakan kaki di pangkal mata sekop */}
          <mesh position={[0, 0.012, 0.004]}>
            <boxGeometry args={[0.215, 0.032, 0.034]} />
            <meshStandardMaterial color="#b9c8d8" metalness={0.3} roughness={0.38} />
          </mesh>
        </group>
      </group>
      {charged && (
        <mesh position={[0, 0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.24, 0.3, 24]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.5} side={2} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
