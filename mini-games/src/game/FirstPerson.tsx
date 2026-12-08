import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createPortal, useFrame, useThree } from '@react-three/fiber';

/* POV ORANG PERTAMA (arahan Raihan 2026-12-08): badan Raka tidak lagi
   dirender di scene mini game — kamera setinggi mata Raka menghadap
   arena/boss, dan yang tampil hanya senjata (plus tangan sederhana)
   menempel di ruang kamera, di tepi bawah layar. Berlaku untuk Mode
   Cerita maupun Bebas di kelima permainan. */

/** Pengendali kamera orang pertama: posisi + arah pandang dibaca dari
    fungsi getter (membaca sim game) dan dihaluskan tiap frame. */
export const FpCamera: React.FC<{
  getPos: () => [number, number, number];
  getTarget: () => [number, number, number];
  /** Kecepatan lerp posisi (1/s); makin besar makin menempel. */
  follow?: number;
}> = ({ getPos, getTarget, follow = 14 }) => {
  const { camera } = useThree();
  const tmp = useRef({ pos: new THREE.Vector3(), tgt: new THREE.Vector3() });
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const [px, py, pz] = getPos();
    const [tx, ty, tz] = getTarget();
    const k = 1 - Math.exp(-follow * dt);
    tmp.current.pos.set(px, py, pz);
    camera.position.lerp(tmp.current.pos, k);
    tmp.current.tgt.set(tx, ty, tz);
    camera.lookAt(tmp.current.tgt);
  });
  return null;
};

/** Tangan sederhana di gagang senjata (bola kulit + manset lengan). */
const HandGrip: React.FC = () => (
  <group position={[0, -0.17, 0.03]}>
    <mesh scale={[0.85, 0.62, 1.05]}>
      <sphereGeometry args={[0.075, 10, 8]} />
      <meshStandardMaterial color="#e8a97e" roughness={0.85} />
    </mesh>
    <mesh position={[0, -0.085, 0.045]} rotation={[0.5, 0, 0]}>
      <cylinderGeometry args={[0.052, 0.062, 0.11, 10]} />
      <meshStandardMaterial color="#b45309" roughness={0.9} />
    </mesh>
  </group>
);

/** Senjata menempel di ruang kamera (portal ke objek kamera): selalu di
    tepi bawah layar, bergerak mengikuti animasi aksi lewat props
    position/rotation dari game. */
export const CameraWeapon: React.FC<{
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  children: React.ReactNode;
}> = ({ position = [0.36, -0.36, -0.62], rotation = [0, 0, 0], scale = 1.55, children }) => {
  const { camera, scene } = useThree();
  useEffect(() => {
    scene.add(camera);
    return () => {
      scene.remove(camera);
    };
  }, [camera, scene]);
  return createPortal(
    <group position={position} rotation={rotation} scale={scale}>
      {children}
      <HandGrip />
    </group>,
    camera,
  );
};
