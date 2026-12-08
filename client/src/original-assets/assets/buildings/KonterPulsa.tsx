import React, { useMemo } from 'react';
import type { AssetPlacement } from '../street/StreetElements';
import { getShopSignTexture, getVerticalBannerTexture } from '../street/textures';

export const KonterPulsa: React.FC<AssetPlacement> = ({
  position = [0, 0, 0],
  rotationY = 0,
}) => {
  const sign = useMemo(
    () =>
      getShopSignTexture(
        'KONTER PULSA',
        'KUOTA • TOKEN • KOPI',
        '#6B21A8',
        ['#FACC15', '#EC4899'],
        '#FDE047'
      ),
    []
  );
  const telcoBanner = useMemo(
    () => getVerticalBannerTexture(['KUOTA', 'MURAH', '24H'], '#DC2626', '#FFFFFF', '#FACC15'),
    []
  );

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.06, 0.22]} receiveShadow castShadow>
        <boxGeometry args={[3.15, 0.12, 2.85]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.9, 2.06, 2.05]} />
        <meshStandardMaterial color="#7E22CE" roughness={0.55} />
      </mesh>
      <mesh position={[0, 2.24, 0]} castShadow>
        <boxGeometry args={[3.04, 0.16, 2.2]} />
        <meshStandardMaterial color="#FACC15" roughness={0.45} />
      </mesh>
      <mesh position={[-0.15, 1.0, 1.04]}>
        <planeGeometry args={[1.85, 1.1]} />
        <meshStandardMaterial color="#FEF9C3" roughness={0.3} />
      </mesh>
      {[-0.6, -0.2, 0.2].map((gx) => (
        <mesh key={gx} position={[gx, 1.0, 1.06]}>
          <boxGeometry args={[0.025, 1.08, 0.025]} />
          <meshStandardMaterial color="#1E293B" />
        </mesh>
      ))}
      <mesh position={[-0.15, 1.62, 1.32]} rotation={[0.45, 0, 0]} castShadow>
        <boxGeometry args={[1.9, 0.06, 0.62]} />
        <meshStandardMaterial color="#FACC15" roughness={0.45} />
      </mesh>
      <mesh position={[1.22, 0.98, 1.08]}>
        <planeGeometry args={[0.38, 0.85]} />
        <meshBasicMaterial map={telcoBanner} />
      </mesh>
      <mesh position={[0, 2.0, 1.16]} castShadow>
        <boxGeometry args={[2.84, 0.46, 0.12]} />
        <meshStandardMaterial color="#6B21A8" roughness={0.45} />
      </mesh>
      <mesh position={[0, 2.0, 1.23]}>
        <planeGeometry args={[2.74, 0.41]} />
        <meshBasicMaterial map={sign} />
      </mesh>
      <mesh position={[0.45, 0.48, 1.28]} castShadow>
        <boxGeometry args={[1.25, 0.72, 0.36]} />
        <meshStandardMaterial color="#E0F2FE" roughness={0.25} />
      </mesh>
      <mesh position={[-0.95, 0.46, 1.42]} rotation={[-0.15, 0.25, 0]} castShadow>
        <boxGeometry args={[0.45, 0.72, 0.08]} />
        <meshStandardMaterial color="#FACC15" roughness={0.45} />
      </mesh>
    </group>
  );
};
