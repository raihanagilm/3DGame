import React, { useEffect, useRef } from 'react';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

// Sudut pandang orang pertama untuk semua mini game boss: kamera berada di
// mata Raka, badan Raka tidak dirender, dan yang terlihat hanya tangan +
// senjata (viewmodel) di tepi bawah layar agar boss/rintangan tidak tertutup.
// Anak komponen dirender di ruang kamera: +x kanan, +y atas, -z ke depan,
// dengan titik asal di genggaman tangan.

export interface FirstPersonViewProps {
  /** Posisi mata kamera di dunia. */
  eye: [number, number, number];
  /** Titik yang dilihat kamera. */
  target: [number, number, number];
  /** Miring kamera (radian), mis. saat guling/terkena. */
  roll?: number;
  /** Getaran kamera 0..1 saat terkena serangan. */
  shake?: number;
  /** Fase waktu untuk getaran/bob. */
  phase?: number;
  /** Kecepatan kamera berputar mengikuti target (Fire berputar ke pohon). */
  turnSpeed?: number;
  /** Sisi viewmodel di layar. */
  viewSide?: 'right' | 'left' | 'center';
  /** Skala viewmodel relatif. */
  viewScale?: number;
  /** Amplitudo bob naik-turun viewmodel (lari/jalan). */
  bob?: number;
  children?: React.ReactNode;
}

export const FirstPersonView: React.FC<FirstPersonViewProps> = ({
  eye,
  target,
  roll = 0,
  shake = 0,
  phase = 0,
  turnSpeed = 16,
  viewSide = 'right',
  viewScale = 1,
  bob = 0,
  children,
}) => {
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const dirRef = useRef<THREE.Vector3 | null>(null);
  const eyeRef = useRef<THREE.Vector3 | null>(null);
  const rollRef = useRef(0);
  const propsRef = useRef({ eye, target, roll, shake, phase, turnSpeed });
  propsRef.current = { eye, target, roll, shake, phase, turnSpeed };

  // Kamera harus masuk scene agar anak viewmodel ikut dirender.
  useEffect(() => {
    scene.add(camera);
    return () => {
      scene.remove(camera);
    };
  }, [scene, camera]);

  useFrame((_, rawDt) => {
    const dt = Math.min(Math.max(rawDt, 0), 60);
    const p = propsRef.current;
    const desired = new THREE.Vector3(
      p.target[0] - p.eye[0],
      p.target[1] - p.eye[1],
      p.target[2] - p.eye[2],
    );
    if (desired.lengthSq() < 1e-6) desired.set(0, 0, -1);
    desired.normalize();
    if (!dirRef.current) dirRef.current = desired.clone();
    const k = 1 - Math.exp(-dt * p.turnSpeed);
    dirRef.current.lerp(desired, k).normalize();

    const sh = p.shake;
    const sx = sh > 0 ? Math.sin(p.phase * 71) * 0.035 * sh : 0;
    const sy = sh > 0 ? Math.cos(p.phase * 83) * 0.03 * sh : 0;
    // Posisi mata teredam: perpindahan jalur/aim meluncur mulus, teleport jauh tetap snap.
    const eyeTarget = new THREE.Vector3(p.eye[0], p.eye[1], p.eye[2]);
    if (!eyeRef.current || eyeRef.current.distanceTo(eyeTarget) > 3.5) eyeRef.current = eyeTarget;
    else eyeRef.current.lerp(eyeTarget, 1 - Math.exp(-dt * 13));
    rollRef.current += (p.roll - rollRef.current) * (1 - Math.exp(-dt * 10));
    camera.position.set(eyeRef.current.x + sx, eyeRef.current.y + sy, eyeRef.current.z);
    const look = new THREE.Vector3().copy(camera.position).add(dirRef.current);
    camera.lookAt(look);
    if (rollRef.current !== 0) camera.rotateZ(rollRef.current);
    camera.updateMatrixWorld();
  });

  // Posisi viewmodel menyesuaikan aspek layar: di HP potret yang sempit,
  // tangan tetap di tepi bawah tanpa keluar bingkai.
  const fov = (camera as THREE.PerspectiveCamera).fov ?? 60;
  const dist = 0.62;
  const halfH = Math.tan((fov * Math.PI) / 360) * dist;
  const aspect = size.height > 0 ? size.width / size.height : 1;
  const halfW = halfH * aspect;
  const sideSign = viewSide === 'left' ? -1 : viewSide === 'center' ? 0 : 1;
  const vmX = sideSign * Math.min(0.34, halfW * 0.68);
  const vmY = -halfH * 0.88 + Math.sin(phase * 1.7) * 0.004 + (bob > 0 ? Math.abs(Math.sin(phase * 9)) * bob : 0);
  const vmScale = viewScale * (aspect < 0.75 ? 0.82 : 1);

  return createPortal(
    <group position={[vmX, vmY, -dist]} scale={vmScale}>
      {children}
    </group>,
    camera,
  );
};

// Tangan + lengan Raka (warna sama dengan karakter aslinya: lengan terakota,
// manset krem, kulit terang). Titik asal = genggaman; lengan menjulur ke
// bawah-belakang menuju sudut layar.
export const FpHand: React.FC<{
  side?: 'right' | 'left';
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}> = ({ side = 'right', position = [0, 0, 0], rotation = [0, 0, 0], scale = 1 }) => {
  const s = side === 'left' ? -1 : 1;
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Lengan bawah berlengan baju terakota */}
      <mesh position={[s * 0.085, -0.17, 0.1]} rotation={[-0.62, 0, s * -0.42]}>
        <cylinderGeometry args={[0.052, 0.068, 0.44, 10]} />
        <meshStandardMaterial color="#C8643C" roughness={0.68} />
      </mesh>
      {/* Manset krem */}
      <mesh position={[s * 0.032, -0.055, 0.035]} rotation={[-0.62, 0, s * -0.42]}>
        <cylinderGeometry args={[0.056, 0.06, 0.07, 10]} />
        <meshStandardMaterial color="#F5EFE6" roughness={0.72} />
      </mesh>
      {/* Tangan menggenggam */}
      <mesh position={[0, 0, 0]} scale={[1, 0.92, 1.08]}>
        <sphereGeometry args={[0.054, 12, 10]} />
        <meshStandardMaterial color="#FFE2C6" roughness={0.55} />
      </mesh>
      {/* Jari melingkar di gagang */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[s * -0.012, -0.028 + i * 0.03, -0.038]} rotation={[0.5, 0, s * 0.25]}>
          <capsuleGeometry args={[0.013, 0.035, 3, 8]} />
          <meshStandardMaterial color="#FFE2C6" roughness={0.55} />
        </mesh>
      ))}
      {/* Ibu jari */}
      <mesh position={[s * 0.042, 0.018, -0.02]} rotation={[0.4, 0, s * -0.7]}>
        <capsuleGeometry args={[0.014, 0.04, 3, 8]} />
        <meshStandardMaterial color="#FFE2C6" roughness={0.55} />
      </mesh>
    </group>
  );
};
