import React, { useMemo } from 'react';
import type { KiboPose } from '../animation/choreography';
import {
CrossbodyPinSatchel,
LayeredTealScarf,
SculptedChibiHand,
} from './RakaAccessories';
import { RakaHead } from './RakaHead';
import { getBatikSleeveTexture } from './rakaTextures';

interface RakaCharacterProps {
  pose: KiboPose;
}

const SKIN = '#FFE2C6';
const TERRACOTTA = '#C8643C';
const CREAM = '#F5EFE6';
const SLATE = '#374151';

function RakaArm({
  side,
  rotX,
  rotZ,
  sleeveTex,
}: {
  side: 'left' | 'right';
  rotX: number;
  rotZ: number;
  sleeveTex: THREE.CanvasTexture;
}) {
  const dir = side === 'left' ? -1 : 1;
  return (
    <group name={side === "left" ? "anim-arm-left" : "anim-arm-right"} position={[dir * 0.34, 0.82, 0]} rotation={[rotX, 0, rotZ]}>
      {/* Smooth Raglan Shoulder */}
      <mesh scale={[1.02, 0.95, 0.95]} castShadow>
        <sphereGeometry args={[0.092, 20, 20]} />
        <meshStandardMaterial color={TERRACOTTA} roughness={0.68} />
      </mesh>
      {/* Textured Batik-Trim Sleeve */}
      <mesh position={[0, -0.175, 0]} castShadow>
        <cylinderGeometry args={[0.084, 0.078, 0.25, 24]} />
        <meshStandardMaterial map={sleeveTex} roughness={0.68} />
      </mesh>
      {/* Ribbed Cream Cuff */}
      <mesh position={[0, -0.31, 0]} castShadow>
        <cylinderGeometry args={[0.078, 0.074, 0.05, 22]} />
        <meshStandardMaterial color={CREAM} roughness={0.72} />
      </mesh>
      <SculptedChibiHand side={side} />
    </group>
  );
}

function RakaLeg({ side, rotX }: { side: 'left' | 'right'; rotX: number }) {
  const dir = side === 'left' ? -1 : 1;
  return (
    <group name={side === "left" ? "anim-leg-left" : "anim-leg-right"} position={[dir * 0.145, 0.44, 0]} rotation={[rotX, 0, 0]}>
      {/* Cargo Shorts Leg */}
      <mesh position={[0, -0.09, 0]} castShadow>
        <cylinderGeometry args={[0.115, 0.122, 0.18, 22]} />
        <meshStandardMaterial color={SLATE} roughness={0.74} />
      </mesh>
      {/* 3D Side Cargo Pocket + Flap */}
      <mesh position={[dir * 0.118, -0.1, 0]} castShadow>
        <boxGeometry args={[0.042, 0.09, 0.095]} />
        <meshStandardMaterial color="#2D3748" roughness={0.75} />
      </mesh>
      <mesh position={[dir * 0.122, -0.055, 0]} castShadow>
        <boxGeometry args={[0.046, 0.025, 0.1]} />
        <meshStandardMaterial color="#4B5563" roughness={0.75} />
      </mesh>
      {/* Leg Skin */}
      <mesh position={[0, -0.22, 0]} castShadow>
        <cylinderGeometry args={[0.068, 0.065, 0.12, 18]} />
        <meshStandardMaterial color={SKIN} roughness={0.55} />
      </mesh>
      {/* Cuffed White Sock */}
      <mesh position={[0, -0.29, 0]} castShadow>
        <cylinderGeometry args={[0.074, 0.07, 0.062, 18]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.75} />
      </mesh>
      {/* Chunky Terracotta & Cream Sneaker */}
      <mesh position={[0, -0.35, 0.045]} scale={[1, 0.72, 1.38]} castShadow>
        <sphereGeometry args={[0.105, 22, 22]} />
        <meshStandardMaterial color={TERRACOTTA} roughness={0.55} />
      </mesh>
      {/* Cream Toe Cap */}
      <mesh position={[0, -0.358, 0.158]} scale={[0.9, 0.54, 0.62]} castShadow>
        <sphereGeometry args={[0.088, 18, 18]} />
        <meshStandardMaterial color={CREAM} roughness={0.55} />
      </mesh>
      {/* Lace Straps */}
      {[-0.32, -0.345].map((ly, i) => (
        <mesh key={i} position={[0, ly, 0.11 + i * 0.025]} rotation={[0.35, 0, 0]}>
          <boxGeometry args={[0.07, 0.016, 0.022]} />
          <meshStandardMaterial color={CREAM} roughness={0.6} />
        </mesh>
      ))}
      {/* Thick Cream Sole */}
      <mesh position={[0, -0.4, 0.05]} scale={[1.05, 0.3, 1.45]} castShadow>
        <cylinderGeometry args={[0.105, 0.108, 0.12, 22]} />
        <meshStandardMaterial color={CREAM} roughness={0.6} />
      </mesh>
    </group>
  );
}

import * as THREE from 'three';

export const RakaCharacter: React.FC<RakaCharacterProps> = ({ pose }) => {
  const sleeveTex = useMemo(() => getBatikSleeveTexture(), []);
  const scarfFlutter =
    Math.sin(pose.celebrationProgress * Math.PI * 6 + pose.position[1] * 3) * 0.25;

  return (
    <group
      name="anim-body"
      position={pose.position}
      scale={pose.scale}
      rotation={[pose.bodyTiltX, pose.bodySpinY, 0]}
    >
      {/* Torso Bomber Hoodie */}
      <mesh name="anim-torso" position={[0, 0.68, 0]} scale={[1.06, 1, 0.88]} castShadow receiveShadow>
        <capsuleGeometry args={[0.27, 0.24, 18, 32]} />
        <meshStandardMaterial color={TERRACOTTA} roughness={0.68} />
      </mesh>

      {/* Cream Center Zipper & Ribbed Hem */}
      <mesh position={[0, 0.67, 0.235]} castShadow>
        <boxGeometry args={[0.032, 0.38, 0.025]} />
        <meshStandardMaterial color={CREAM} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.48, 0]} scale={[1.08, 1, 0.9]} castShadow>
        <cylinderGeometry args={[0.265, 0.275, 0.07, 28]} />
        <meshStandardMaterial color={CREAM} roughness={0.7} />
      </mesh>

      {/* Diagonal Cream Pocket Welts */}
      {[-0.14, 0.14].map((px) => (
        <mesh
          key={px}
          position={[px, 0.57, 0.22]}
          rotation={[0, 0, px < 0 ? -0.45 : 0.45]}
          castShadow
        >
          <boxGeometry args={[0.022, 0.1, 0.025]} />
          <meshStandardMaterial color={CREAM} roughness={0.65} />
        </mesh>
      ))}

      {/* Cream Hoodie Drawstrings */}
      {[-0.06, 0.06].map((dx) => (
        <mesh key={dx} position={[dx, 0.8, 0.23]} rotation={[0.1, 0, dx < 0 ? 0.1 : -0.1]}>
          <capsuleGeometry args={[0.008, 0.08, 6, 10]} />
          <meshStandardMaterial color={CREAM} roughness={0.6} />
        </mesh>
      ))}

      {/* Cream Hood Behind Neck */}
      <mesh position={[0, 0.89, -0.18]} rotation={[0.5, 0, 0]} scale={[1.1, 0.7, 0.7]} castShadow>
        <torusGeometry args={[0.17, 0.07, 16, 28]} />
        <meshStandardMaterial color={CREAM} roughness={0.72} />
      </mesh>

      {/* Cargo Shorts Pelvis */}
      <mesh position={[0, 0.44, 0]} scale={[1.08, 0.65, 0.92]} castShadow>
        <sphereGeometry args={[0.255, 24, 20]} />
        <meshStandardMaterial color={SLATE} roughness={0.75} />
      </mesh>

      <LayeredTealScarf flutter={scarfFlutter} />
      <CrossbodyPinSatchel />

      <RakaHead tiltX={pose.headTiltX} tiltZ={pose.headTiltZ} isHappy={pose.isHappy} />
      <RakaArm side="left" rotX={pose.leftArmX} rotZ={pose.leftArmZ} sleeveTex={sleeveTex} />
      <RakaArm side="right" rotX={pose.rightArmX} rotZ={pose.rightArmZ} sleeveTex={sleeveTex} />
      <RakaLeg side="left" rotX={pose.leftLegX} />
      <RakaLeg side="right" rotX={pose.rightLegX} />
    </group>
  );
};
