import React, { useMemo } from 'react';
import * as THREE from 'three';
import {
  createHairHelmetGeometry,
  createTaperedStrandGeometry,
  getHairSheenTexture,
} from '../../components/rakaHairGeometry';
import type { CharacterSpec } from './characterCatalog';

export const CharacterHairStyles: React.FC<{ spec: CharacterSpec }> = ({ spec }) => {
  const { hairStyle, hairHex, accentHex, glasses, facialHair } = spec;

  const helmetGeo = useMemo(() => createHairHelmetGeometry(), []);
  const hairTex = useMemo(() => getHairSheenTexture(hairHex, '#94A3B8'), [hairHex]);

  // Smooth side-swept executive strands (Pak Budi, Pak Hendra)
  const execStrands = useMemo(
    () => [
      createTaperedStrandGeometry(
        [
          [-0.22, 0.27, 0.2],
          [-0.04, 0.25, 0.32],
          [0.14, 0.18, 0.33],
        ],
        0.075,
        0.028
      ),
      createTaperedStrandGeometry(
        [
          [-0.18, 0.31, 0.14],
          [0.02, 0.29, 0.27],
          [0.2, 0.22, 0.29],
        ],
        0.07,
        0.026
      ),
    ],
    []
  );

  // Sleek K-pop parted curtain bangs (Dimas, Kevin — no Raka yellow streak!)
  const curtainStrands = useMemo(
    () => [
      createTaperedStrandGeometry(
        [
          [0.0, 0.3, 0.25],
          [-0.14, 0.22, 0.34],
          [-0.22, 0.1, 0.32],
        ],
        0.068,
        0.025
      ),
      createTaperedStrandGeometry(
        [
          [0.0, 0.3, 0.25],
          [0.14, 0.22, 0.34],
          [0.22, 0.1, 0.32],
        ],
        0.068,
        0.025
      ),
      createTaperedStrandGeometry(
        [
          [-0.08, 0.29, 0.27],
          [-0.22, 0.18, 0.3],
          [-0.29, 0.06, 0.25],
        ],
        0.055,
        0.022
      ),
      createTaperedStrandGeometry(
        [
          [0.08, 0.29, 0.27],
          [0.22, 0.18, 0.3],
          [0.29, 0.06, 0.25],
        ],
        0.055,
        0.022
      ),
    ],
    []
  );

  return (
    <group>
      {hairStyle !== 'hijab' && (
        <mesh geometry={helmetGeo} castShadow receiveShadow>
          <meshStandardMaterial map={hairTex} roughness={0.58} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* 1. Sleek Executive Side-Part (Pak Budi, Pak Hendra — no round bumps) */}
      {hairStyle === 'neat-part' && (
        <group>
          {execStrands.map((geo, i) => (
            <mesh key={i} geometry={geo} castShadow>
              <meshStandardMaterial map={hairTex} roughness={0.55} />
            </mesh>
          ))}
        </group>
      )}

      {/* 2. Sleek Curtain Bangs (Dimas, Kevin — distinct from Raka) */}
      {hairStyle === 'undercut' && (
        <group>
          {curtainStrands.map((geo, i) => (
            <mesh key={i} geometry={geo} castShadow>
              <meshStandardMaterial map={hairTex} roughness={0.56} />
            </mesh>
          ))}
        </group>
      )}

      {/* 3. Playful Cap + Peeking Front Tufts (Bima) */}
      {hairStyle === 'cap' && (
        <group>
          <mesh geometry={curtainStrands[0]} castShadow>
            <meshStandardMaterial map={hairTex} roughness={0.62} />
          </mesh>
          <group position={[0, 0.25, 0]} rotation={[-0.12, 0, 0]}>
            <mesh scale={[1.1, 0.65, 1.1]} castShadow>
              <sphereGeometry args={[0.36, 20, 16]} />
              <meshStandardMaterial color={accentHex} roughness={0.6} />
            </mesh>
            <mesh position={[0, -0.04, -0.35]} rotation={[0.15, 0, 0]} castShadow>
              <boxGeometry args={[0.38, 0.04, 0.28]} />
              <meshStandardMaterial color={accentHex} roughness={0.6} />
            </mesh>
          </group>
        </group>
      )}

      {/* 4. Peci + Silver Temple Tufts (Kakek Tono) */}
      {hairStyle === 'peci-silver' && (
        <group>
          <mesh position={[0, 0.36, 0]} castShadow>
            <cylinderGeometry args={[0.26, 0.28, 0.18, 24]} />
            <meshStandardMaterial color="#1E293B" roughness={0.75} />
          </mesh>
          {[-0.36, 0.36].map((sx) => (
            <mesh key={sx} position={[sx, 0.08, 0.05]} scale={[0.45, 0.9, 0.7]}>
              <sphereGeometry args={[0.09, 10, 10]} />
              <meshStandardMaterial map={hairTex} roughness={0.7} />
            </mesh>
          ))}
        </group>
      )}

      {/* 5. Twin Pigtails + Ribbons (Sari) */}
      {hairStyle === 'pigtails' && (
        <group>
          {[-0.4, 0.4].map((px) => (
            <group key={px} position={[px, 0.06, -0.05]}>
              <mesh castShadow>
                <sphereGeometry args={[0.145, 14, 14]} />
                <meshStandardMaterial map={hairTex} roughness={0.62} />
              </mesh>
              <mesh position={[px < 0 ? 0.06 : -0.06, 0.08, 0.04]}>
                <sphereGeometry args={[0.045, 10, 10]} />
                <meshStandardMaterial color={accentHex} roughness={0.4} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* 6. Clean Open-Face Hijab (Nadia) */}
      {hairStyle === 'hijab' && (
        <group>
          <mesh position={[0, 0.05, -0.075]} scale={[1.15, 1.06, 1.02]} castShadow>
            <sphereGeometry args={[0.37, 28, 24]} />
            <meshStandardMaterial color={hairHex} roughness={0.75} />
          </mesh>
          <mesh position={[0, 0.02, 0.165]} rotation={[-0.22, 0, 0]} scale={[1.06, 0.98, 0.9]} castShadow>
            <torusGeometry args={[0.325, 0.055, 14, 32]} />
            <meshStandardMaterial color={hairHex} roughness={0.72} />
          </mesh>
          <mesh position={[0, 0.2, 0.14]} rotation={[0.45, 0, 0]}>
            <torusGeometry args={[0.29, 0.024, 10, 24, Math.PI]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.31, -0.02]} scale={[1.15, 0.72, 0.95]} castShadow>
            <cylinderGeometry args={[0.26, 0.36, 0.28, 24]} />
            <meshStandardMaterial color={hairHex} roughness={0.75} />
          </mesh>
          <mesh position={[0.24, -0.18, 0.25]}>
            <sphereGeometry args={[0.04, 12, 12]} />
            <meshStandardMaterial color={accentHex} roughness={0.4} />
          </mesh>
        </group>
      )}

      {/* 7. Long Wavy Hair + Headband (Putri) */}
      {hairStyle === 'long-wavy' && (
        <group>
          {[-0.31, 0.31].map((lx) => (
            <mesh key={lx} position={[lx, -0.22, -0.05]} scale={[0.58, 1.65, 0.68]} castShadow>
              <sphereGeometry args={[0.18, 14, 14]} />
              <meshStandardMaterial map={hairTex} roughness={0.6} />
            </mesh>
          ))}
          <mesh position={[0, 0.24, 0.06]} rotation={[0.45, 0, 0]}>
            <torusGeometry args={[0.36, 0.025, 10, 28, Math.PI]} />
            <meshStandardMaterial color={accentHex} roughness={0.4} />
          </mesh>
        </group>
      )}

      {/* 8. Parted Frame Strands + Low-Back Sanggul with Seated Gold Band (Bu Ratna, Bu Clara) */}
      {hairStyle === 'sanggul' && (
        <group>
          <mesh geometry={curtainStrands[2]} castShadow>
            <meshStandardMaterial map={hairTex} roughness={0.58} />
          </mesh>
          <mesh geometry={curtainStrands[3]} castShadow>
            <meshStandardMaterial map={hairTex} roughness={0.58} />
          </mesh>
          <mesh position={[0, 0.16, -0.39]} castShadow>
            <sphereGeometry args={[0.16, 16, 16]} />
            <meshStandardMaterial map={hairTex} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.16, -0.34]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.155, 0.018, 8, 20]} />
            <meshStandardMaterial color={accentHex} metalness={0.75} roughness={0.25} />
          </mesh>
        </group>
      )}

      {/* 9. Cozy Low Bun (Nenek Aminah) */}
      {hairStyle === 'granny-bun' && (
        <mesh position={[0, 0.12, -0.39]} castShadow>
          <sphereGeometry args={[0.15, 16, 16]} />
          <meshStandardMaterial map={hairTex} roughness={0.68} />
        </mesh>
      )}

      {/* Horizontal Square or Round Glasses */}
      {glasses && (
        <group position={[0, -0.02, 0.37]}>
          {[-0.135, 0.135].map((gx) => (
            <mesh key={gx} position={[gx, 0, 0]} rotation={[0, 0, glasses === 'square' ? Math.PI / 4 : 0]}>
              <torusGeometry args={[0.082, 0.011, 8, glasses === 'round' ? 20 : 4]} />
              <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.3} />
            </mesh>
          ))}
          <mesh position={[0, 0.01, 0]}>
            <boxGeometry args={[0.09, 0.014, 0.014]} />
            <meshStandardMaterial color="#1E293B" />
          </mesh>
        </group>
      )}

      {/* Facial Hair */}
      {facialHair === 'mustache' && (
        <mesh position={[0, -0.1, 0.355]} scale={[1.45, 0.45, 0.4]}>
          <sphereGeometry args={[0.05, 12, 10]} />
          <meshStandardMaterial color={hairHex} roughness={0.7} />
        </mesh>
      )}
      {facialHair === 'beard' && (
        <mesh position={[0, -0.2, 0.26]} scale={[1.2, 1.1, 0.65]}>
          <sphereGeometry args={[0.14, 14, 14]} />
          <meshStandardMaterial color={hairHex} roughness={0.75} />
        </mesh>
      )}
    </group>
  );
};
