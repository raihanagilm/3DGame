import React, { useMemo } from 'react';
import * as THREE from 'three';
import {
createChibiHeadGeometry,
createHairHelmetGeometry,
createTaperedStrandGeometry,
getHairSheenTexture,
} from './rakaHairGeometry';

interface RakaHeadProps {
  tiltX: number;
  tiltZ: number;
  isHappy: boolean;
}

const SKIN = '#FFE2C6';
const HAIR_DARK = '#3B261D';
const CHEEK_ROSE = '#FDA4AF';
const STRAP_BROWN = '#78350F';
const GOGGLE_BRONZE = '#D97706';
const LENS_AMBER = '#F59E0B';

function DetailedAnimeEye({ x, isHappy }: { x: number; isHappy: boolean }) {
  const dir = x < 0 ? -1 : 1;
  return (
    <group position={[x, -0.025, 0.345]} rotation={[0, dir * 0.16, 0]}>
      <mesh scale={[1.05, 1.2, 0.35]}>
        <sphereGeometry args={[0.072, 24, 24]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.034, 0.022]} rotation={[0, 0, -dir * 0.08]}>
        <torusGeometry args={[0.066, 0.011, 10, 24, Math.PI]} />
        <meshStandardMaterial color="#271812" roughness={0.4} />
      </mesh>
      <mesh position={[0, -0.004, 0.018]} scale={[1.0, 1.14, 0.35]}>
        <sphereGeometry args={[0.056, 22, 22]} />
        <meshStandardMaterial color="#6B3410" roughness={0.18} />
      </mesh>
      <mesh position={[0, -0.008, 0.023]} scale={[0.96, 1.08, 0.32]}>
        <sphereGeometry args={[0.046, 20, 20]} />
        <meshStandardMaterial color="#C26619" roughness={0.15} />
      </mesh>
      <mesh position={[0, -0.027, 0.027]} scale={[0.92, 0.5, 0.28]}>
        <sphereGeometry args={[0.035, 16, 16]} />
        <meshBasicMaterial color="#FBBF24" />
      </mesh>
      <mesh position={[0, 0.002, 0.029]} scale={[1.0, 1.1, 0.35]}>
        <sphereGeometry args={[0.027, 16, 16]} />
        <meshStandardMaterial color="#1E1B18" roughness={0.08} />
      </mesh>
      <mesh position={[-0.021, 0.027, 0.04]}>
        <sphereGeometry args={[0.015, 12, 12]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>
      <mesh position={[0.019, -0.021, 0.04]}>
        <sphereGeometry args={[0.008, 10, 10]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>
      <mesh
        position={[0, isHappy ? 0.112 : 0.098, 0.016]}
        rotation={[0, 0, Math.PI / 2 + dir * (isHappy ? -0.18 : -0.06)]}
      >
        <capsuleGeometry args={[0.01, 0.058, 6, 12]} />
        <meshStandardMaterial color={HAIR_DARK} roughness={0.6} />
      </mesh>
    </group>
  );
}

const BROWN_STRAND_SPECS: Array<{
  pts: Array<[number, number, number]>;
  w: number;
  th: number;
}> = [
  // Front bangs (cleanly spaced across forehead)
  { pts: [[-0.25, 0.25, 0.25], [-0.29, 0.16, 0.29], [-0.31, 0.07, 0.28]], w: 0.058, th: 0.024 },
  { pts: [[-0.14, 0.28, 0.29], [-0.17, 0.19, 0.34], [-0.2, 0.1, 0.33]], w: 0.054, th: 0.022 },
  { pts: [[-0.03, 0.29, 0.31], [-0.05, 0.2, 0.36], [-0.07, 0.11, 0.35]], w: 0.05, th: 0.022 },
  { pts: [[0.14, 0.28, 0.29], [0.18, 0.19, 0.34], [0.21, 0.1, 0.33]], w: 0.054, th: 0.022 },
  { pts: [[0.25, 0.25, 0.25], [0.29, 0.16, 0.29], [0.31, 0.07, 0.28]], w: 0.058, th: 0.024 },
  // Cheek-framing sideburns
  { pts: [[-0.34, 0.14, 0.14], [-0.37, 0.03, 0.17], [-0.35, -0.08, 0.16]], w: 0.046, th: 0.022 },
  { pts: [[0.34, 0.14, 0.14], [0.37, 0.03, 0.17], [0.35, -0.08, 0.16]], w: 0.046, th: 0.022 },
  // Outward fluffy silhouette spikes (left, right, top)
  { pts: [[-0.32, 0.21, 0.02], [-0.42, 0.18, 0.01], [-0.49, 0.12, -0.01]], w: 0.065, th: 0.028 },
  { pts: [[0.32, 0.21, 0.02], [0.42, 0.18, 0.01], [0.49, 0.12, -0.01]], w: 0.065, th: 0.028 },
  { pts: [[-0.3, 0.28, -0.06], [-0.4, 0.32, -0.08], [-0.47, 0.29, -0.1]], w: 0.06, th: 0.026 },
  { pts: [[0.3, 0.28, -0.06], [0.4, 0.32, -0.08], [0.47, 0.29, -0.1]], w: 0.06, th: 0.026 },
  { pts: [[-0.08, 0.36, -0.02], [-0.04, 0.45, -0.04], [0.02, 0.5, -0.06]], w: 0.065, th: 0.028 },
  { pts: [[0.1, 0.35, -0.04], [0.16, 0.43, -0.07], [0.22, 0.46, -0.1]], w: 0.06, th: 0.026 },
];

export const RakaHead: React.FC<RakaHeadProps> = ({ tiltX, tiltZ, isHappy }) => {
  const headGeo = useMemo(() => createChibiHeadGeometry(), []);
  const helmetGeo = useMemo(() => createHairHelmetGeometry(), []);
  const brownStrands = useMemo(
    () => BROWN_STRAND_SPECS.map((s) => createTaperedStrandGeometry(s.pts, s.w, s.th)),
    []
  );
  const goldStreakGeo = useMemo(
    () =>
      createTaperedStrandGeometry(
        [
          [0.02, 0.29, 0.31],
          [0.05, 0.2, 0.375],
          [0.08, 0.09, 0.365],
        ],
        0.058,
        0.026
      ),
    []
  );
  const darkHairTex = useMemo(() => getHairSheenTexture('#3B261D', '#78503D'), []);
  const goldHairTex = useMemo(() => getHairSheenTexture('#FACC15', '#FEF08A'), []);

  return (
    <group name="anim-head" position={[0, 1.24, 0]} rotation={[tiltX, 0, tiltZ]}>
      {/* Neck */}
      <mesh position={[0, -0.25, 0]} castShadow>
        <cylinderGeometry args={[0.092, 0.108, 0.14, 20]} />
        <meshStandardMaterial color={SKIN} roughness={0.55} />
      </mesh>

      {/* Sculpted Chibi Head */}
      <mesh geometry={headGeo} castShadow receiveShadow>
        <meshStandardMaterial color={SKIN} roughness={0.52} />
      </mesh>

      {/* Ears with Subtle Inner Shadow */}
      {[-0.375, 0.375].map((x) => (
        <group key={x} position={[x, -0.045, 0.01]}>
          <mesh scale={[0.55, 0.85, 0.65]} castShadow>
            <sphereGeometry args={[0.08, 16, 16]} />
            <meshStandardMaterial color={SKIN} roughness={0.55} />
          </mesh>
          <mesh position={[x < 0 ? -0.018 : 0.018, 0, 0.01]} scale={[0.3, 0.5, 0.38]}>
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshStandardMaterial color="#F2B89B" roughness={0.65} />
          </mesh>
        </group>
      ))}

      {/* Soft Rosy Cheeks */}
      {[-0.21, 0.21].map((x) => (
        <mesh key={x} position={[x, -0.1, 0.315]} scale={[1.35, 0.72, 0.32]}>
          <sphereGeometry args={[0.042, 16, 16]} />
          <meshStandardMaterial color={CHEEK_ROSE} roughness={0.75} />
        </mesh>
      ))}

      {/* Cute Small Nose */}
      <mesh position={[0, -0.075, 0.37]}>
        <sphereGeometry args={[0.02, 12, 12]} />
        <meshStandardMaterial color="#F2B89B" roughness={0.5} />
      </mesh>

      {/* Expressive D-Shaped Smile */}
      {isHappy ? (
        <group position={[0, -0.152, 0.335]}>
          <mesh scale={[1.35, 0.9, 0.4]}>
            <sphereGeometry args={[0.054, 24, 18]} />
            <meshStandardMaterial color="#7F1D1D" roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.028, 0.012]} scale={[1.15, 0.28, 0.35]}>
            <sphereGeometry args={[0.044, 16, 12]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.25} />
          </mesh>
          <mesh position={[0, -0.022, 0.016]} scale={[0.92, 0.45, 0.38]}>
            <sphereGeometry args={[0.04, 16, 12]} />
            <meshStandardMaterial color="#FB7185" roughness={0.45} />
          </mesh>
        </group>
      ) : (
        <mesh position={[0, -0.152, 0.345]} rotation={[0.15, 0, Math.PI]}>
          <torusGeometry args={[0.038, 0.009, 10, 20, Math.PI]} />
          <meshStandardMaterial color="#9A3412" roughness={0.5} />
        </mesh>
      )}

      {/* Layered Anime Eyes */}
      <DetailedAnimeEye x={-0.135} isHappy={isHappy} />
      <DetailedAnimeEye x={0.135} isHappy={isHappy} />

      {/* Seamless Hair Cap + Tapered Curved Anime Strands */}
      <mesh geometry={helmetGeo} castShadow receiveShadow>
        <meshStandardMaterial map={darkHairTex} roughness={0.58} side={THREE.DoubleSide} />
      </mesh>
      {brownStrands.map((geo, idx) => (
        <mesh key={idx} geometry={geo} castShadow receiveShadow>
          <meshStandardMaterial map={darkHairTex} roughness={0.58} />
        </mesh>
      ))}

      {/* Signature Golden Front Hair Streak */}
      <mesh geometry={goldStreakGeo} castShadow receiveShadow>
        <meshStandardMaterial map={goldHairTex} roughness={0.45} />
      </mesh>

      {/* Vintage Aviator Goggles Seated on Hair Helmet */}
      <group position={[0, 0.27, 0.04]} rotation={[-0.22, 0, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1.02, 0.98, 1]} castShadow>
          <torusGeometry args={[0.355, 0.025, 14, 40]} />
          <meshStandardMaterial color={STRAP_BROWN} roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.01, 0.355]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.018, 0.018, 0.1, 12]} />
          <meshStandardMaterial color={STRAP_BROWN} roughness={0.6} />
        </mesh>
        {[-0.35, 0.35].map((bx) => (
          <mesh key={bx} position={[bx, 0, 0.06]} castShadow>
            <boxGeometry args={[0.032, 0.052, 0.048]} />
            <meshStandardMaterial color={GOGGLE_BRONZE} roughness={0.35} metalness={0.65} />
          </mesh>
        ))}
        {[-0.145, 0.145].map((gx) => (
          <group key={gx} position={[gx, 0.01, 0.355]} rotation={[0, gx < 0 ? -0.18 : 0.18, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.106, 0.106, 0.062, 28]} />
              <meshStandardMaterial color={GOGGLE_BRONZE} roughness={0.3} metalness={0.68} />
            </mesh>
            <mesh position={[0, 0, 0.025]} scale={[1, 1, 0.45]}>
              <sphereGeometry args={[0.09, 22, 22]} />
              <meshStandardMaterial
                color={LENS_AMBER}
                roughness={0.08}
                metalness={0.22}
                emissive={LENS_AMBER}
                emissiveIntensity={0.22}
              />
            </mesh>
            <mesh position={[-0.034, 0.034, 0.06]} rotation={[0, 0, 0.6]} scale={[0.45, 1.3, 0.2]}>
              <sphereGeometry args={[0.024, 10, 10]} />
              <meshBasicMaterial color="#FEF3C7" transparent opacity={0.78} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
};
