import React, { useMemo } from 'react';
import type { CharacterSpec } from './characterCatalog';
import { CharacterHairStyles } from './CharacterHairStyles';
import { CharacterSignatureProps } from './CharacterSignatureProps';
import { createChibiHeadGeometry } from '../../components/rakaHairGeometry';

export interface StylizedPersonProps {
  spec: CharacterSpec;
  position?: [number, number, number];
  rotationY?: number;
  wavePhase?: number;
}

function DetailedEye({ x, hairHex }: { x: number; hairHex: string }) {
  const dir = x < 0 ? -1 : 1;
  return (
    <group position={[x, -0.02, 0.34]} rotation={[0, dir * 0.16, 0]}>
      <mesh scale={[1.05, 1.2, 0.35]}>
        <sphereGeometry args={[0.068, 20, 20]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.032, 0.02]} rotation={[0, 0, -dir * 0.08]}>
        <torusGeometry args={[0.062, 0.01, 8, 20, Math.PI]} />
        <meshStandardMaterial color="#271812" roughness={0.4} />
      </mesh>
      <mesh position={[0, -0.004, 0.017]} scale={[1.0, 1.14, 0.35]}>
        <sphereGeometry args={[0.052, 18, 18]} />
        <meshStandardMaterial color="#451A03" roughness={0.18} />
      </mesh>
      <mesh position={[0, -0.008, 0.021]} scale={[0.96, 1.08, 0.32]}>
        <sphereGeometry args={[0.042, 16, 16]} />
        <meshStandardMaterial color="#92400E" roughness={0.15} />
      </mesh>
      <mesh position={[0, 0.002, 0.026]} scale={[1.0, 1.1, 0.35]}>
        <sphereGeometry args={[0.025, 14, 14]} />
        <meshStandardMaterial color="#1E1B18" roughness={0.08} />
      </mesh>
      <mesh position={[-0.02, 0.025, 0.036]}>
        <sphereGeometry args={[0.014, 10, 10]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>
      <mesh position={[0.018, -0.02, 0.036]}>
        <sphereGeometry args={[0.007, 8, 8]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>
      <mesh
        position={[0, 0.095, 0.015]}
        rotation={[0, 0, Math.PI / 2 + dir * -0.08]}
      >
        <capsuleGeometry args={[0.009, 0.055, 6, 10]} />
        <meshStandardMaterial color={hairHex} roughness={0.6} />
      </mesh>
    </group>
  );
}

function ChibiHand({ skinHex, side }: { skinHex: string; side: 'left' | 'right' }) {
  const dir = side === 'left' ? -1 : 1;
  return (
    <group position={[0, -0.36, 0]}>
      <mesh scale={[1.05, 0.95, 0.78]} castShadow>
        <sphereGeometry args={[0.06, 14, 14]} />
        <meshStandardMaterial color={skinHex} roughness={0.55} />
      </mesh>
      <mesh position={[-dir * 0.05, -0.012, 0.015]} rotation={[0, 0, -dir * 0.85]}>
        <capsuleGeometry args={[0.016, 0.025, 6, 10]} />
        <meshStandardMaterial color={skinHex} roughness={0.55} />
      </mesh>
      {[-0.032, -0.01, 0.012, 0.032].map((fx, i) => (
        <mesh key={i} position={[fx, -0.052, 0.004]} rotation={[0, 0, -fx * 5]}>
          <capsuleGeometry args={[0.013, 0.028, 6, 10]} />
          <meshStandardMaterial color={skinHex} roughness={0.55} />
        </mesh>
      ))}
    </group>
  );
}

export const StylizedPerson: React.FC<StylizedPersonProps> = ({
  spec,
  position = [0, 0, 0],
  rotationY = 0,
  wavePhase = 0,
}) => {
  const headGeo = useMemo(() => createChibiHeadGeometry(), []);
  const s = spec.heightScale;
  const wave = Math.sin(wavePhase * 4) * 0.12;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={[s, s, s]}>
      {/* Torso + Collar/Button/Belt Trim */}
      <mesh name="anim-torso" position={[0, 0.68, 0]} scale={[1.05, 1, 0.88]} castShadow receiveShadow>
        <capsuleGeometry args={[0.25, 0.24, 14, 24]} />
        <meshStandardMaterial color={spec.topHex} roughness={0.68} />
      </mesh>
      <mesh position={[0, 0.66, 0.22]}>
        <boxGeometry args={[0.028, 0.34, 0.02]} />
        <meshStandardMaterial color={spec.accentHex} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.9, 0.02]} rotation={[Math.PI / 2 + 0.15, 0, 0]}>
        <torusGeometry args={[0.16, 0.04, 10, 22]} />
        <meshStandardMaterial color={spec.accentHex} roughness={0.65} />
      </mesh>
      <CharacterSignatureProps id={spec.id} />

      {spec.isDress ? (
        <group name="anim-hips">
          <mesh position={[0, 0.44, 0]} castShadow>
            <cylinderGeometry args={[0.27, 0.36, 0.38, 22]} />
            <meshStandardMaterial color={spec.bottomHex} roughness={0.72} />
          </mesh>
          <mesh position={[0, 0.62, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.06, 0.92, 1]}>
            <torusGeometry args={[0.255, 0.025, 10, 24]} />
            <meshStandardMaterial color={spec.accentHex} roughness={0.6} />
          </mesh>
        </group>
      ) : (
        <mesh name="anim-hips" position={[0, 0.44, 0]} scale={[1.05, 0.65, 0.9]} castShadow>
          <sphereGeometry args={[0.24, 20, 16]} />
          <meshStandardMaterial color={spec.bottomHex} roughness={0.75} />
        </mesh>
      )}

      {/* Arms Connected Flush to Torso with Smooth Shoulder Spheres */}
      <group name="anim-arm-left" position={[-0.27, 0.82, 0]} rotation={[0, 0, -0.32]}>
        <mesh scale={[1.0, 0.95, 0.95]} castShadow>
          <sphereGeometry args={[0.088, 16, 16]} />
          <meshStandardMaterial color={spec.topHex} roughness={0.68} />
        </mesh>
        <mesh position={[0, -0.17, 0]} castShadow>
          <capsuleGeometry args={[0.072, 0.22, 10, 16]} />
          <meshStandardMaterial color={spec.topHex} roughness={0.68} />
        </mesh>
        <mesh position={[0, -0.29, 0]}>
          <cylinderGeometry args={[0.074, 0.07, 0.045, 16]} />
          <meshStandardMaterial color={spec.accentHex} roughness={0.7} />
        </mesh>
        <ChibiHand skinHex={spec.skinHex} side="left" />
      </group>
      <group name="anim-arm-right" position={[0.27, 0.82, 0]} rotation={[0, 0, wavePhase > 0 ? 2.35 + wave : 0.32]}>
        <mesh scale={[1.0, 0.95, 0.95]} castShadow>
          <sphereGeometry args={[0.088, 16, 16]} />
          <meshStandardMaterial color={spec.topHex} roughness={0.68} />
        </mesh>
        <mesh position={[0, -0.17, 0]} castShadow>
          <capsuleGeometry args={[0.072, 0.22, 10, 16]} />
          <meshStandardMaterial color={spec.topHex} roughness={0.68} />
        </mesh>
        <mesh position={[0, -0.29, 0]}>
          <cylinderGeometry args={[0.074, 0.07, 0.045, 16]} />
          <meshStandardMaterial color={spec.accentHex} roughness={0.7} />
        </mesh>
        <ChibiHand skinHex={spec.skinHex} side="right" />
      </group>

      {spec.hasCane && (
        <group name="anim-cane" position={[-0.44, 0.38, 0.1]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.022, 0.02, 0.76, 10]} />
            <meshStandardMaterial color="#78350F" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.39, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.05, 0.02, 8, 14, Math.PI]} />
            <meshStandardMaterial color="#78350F" roughness={0.7} />
          </mesh>
        </group>
      )}

      {/* Legs, Socks & Detailed Sneakers/Shoes */}
      {[-0.13, 0.13].map((lx) => (
        <group key={lx} name={lx < 0 ? "anim-leg-left" : "anim-leg-right"} position={[lx, 0.42, 0]}>
          <mesh position={[0, -0.15, 0]} castShadow>
            <cylinderGeometry args={[0.088, 0.076, 0.22, 14]} />
            <meshStandardMaterial color={spec.isDress ? spec.skinHex : spec.bottomHex} roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.27, 0]}>
            <cylinderGeometry args={[0.072, 0.068, 0.055, 14]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.75} />
          </mesh>
          <mesh position={[0, -0.34, 0.04]} scale={[1, 0.72, 1.38]} castShadow>
            <sphereGeometry args={[0.098, 16, 16]} />
            <meshStandardMaterial color={spec.shoeHex} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.39, 0.04]} scale={[1.04, 0.28, 1.44]}>
            <cylinderGeometry args={[0.098, 0.1, 0.1, 16]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.6} />
          </mesh>
        </group>
      ))}

      {/* Sculpted Raka-Style Head & Face */}
      <group name="anim-head" position={[0, 1.24, 0]}>
        <mesh geometry={headGeo} castShadow receiveShadow>
          <meshStandardMaterial color={spec.skinHex} roughness={0.52} />
        </mesh>
        {[-0.37, 0.37].map((ex) => (
          <mesh key={ex} position={[ex, -0.04, 0.01]} scale={[0.55, 0.85, 0.65]} castShadow>
            <sphereGeometry args={[0.078, 14, 14]} />
            <meshStandardMaterial color={spec.skinHex} roughness={0.55} />
          </mesh>
        ))}
        {[-0.2, 0.2].map((cx) => (
          <mesh key={cx} position={[cx, -0.095, 0.315]} scale={[1.3, 0.7, 0.3]}>
            <sphereGeometry args={[0.04, 12, 12]} />
            <meshStandardMaterial color="#FDA4AF" roughness={0.75} />
          </mesh>
        ))}
        <mesh position={[0, -0.072, 0.368]}>
          <sphereGeometry args={[0.019, 10, 10]} />
          <meshStandardMaterial color="#F2B89B" roughness={0.5} />
        </mesh>
        <DetailedEye x={-0.13} hairHex={spec.hairHex} />
        <DetailedEye x={0.13} hairHex={spec.hairHex} />

        {/* Joyful D-Shaped Smile */}
        <group position={[0, -0.15, 0.335]}>
          <mesh scale={[1.25, 0.82, 0.38]}>
            <sphereGeometry args={[0.048, 18, 14]} />
            <meshStandardMaterial color="#7F1D1D" roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.024, 0.01]} scale={[1.05, 0.25, 0.35]}>
            <sphereGeometry args={[0.04, 12, 10]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.25} />
          </mesh>
          <mesh position={[0, -0.02, 0.014]} scale={[0.85, 0.42, 0.35]}>
            <sphereGeometry args={[0.036, 12, 10]} />
            <meshStandardMaterial color="#FB7185" roughness={0.45} />
          </mesh>
        </group>

        <CharacterHairStyles spec={spec} />
      </group>
    </group>
  );
};
