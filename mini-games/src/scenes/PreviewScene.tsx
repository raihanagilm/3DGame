import React, { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';

// Panggung pratinjau interaktif Asset Studio: orbit bebas, lantai terang,
// dan fase animasi yang digerakkan jam studio (bukan timer di dalam aset).
export const PreviewScene: React.FC<{
  playing: boolean;
  children: (phase: number) => React.ReactNode;
}> = ({ playing, children }) => {
  const [phase, setPhase] = useState(0);
  const phaseRef = useRef(0);
  const lastRef = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) {
      lastRef.current = null;
      return;
    }
    let raf = 0;
    const tick = (t: number) => {
      if (lastRef.current != null) {
        phaseRef.current += (t - lastRef.current) / 1000;
        setPhase(phaseRef.current);
      }
      lastRef.current = t;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  return (
    <Canvas shadows camera={{ position: [3.4, 2.6, 4.2], fov: 42 }} dpr={[1, 2]}>
      <color attach="background" args={['#eef2f5']} />
      <ambientLight intensity={0.75} />
      <hemisphereLight args={['#ffffff', '#cbd5e1', 0.5]} />
      <directionalLight position={[4, 6, 3]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
      {children(phase)}
      {/* Lantai panggung terang */}
      <mesh position={[0, -0.09, 0]} receiveShadow>
        <cylinderGeometry args={[3.6, 3.6, 0.06, 40]} />
        <meshStandardMaterial color="#e2e8f0" roughness={1} />
      </mesh>
      <mesh position={[0, -0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.2, 1.24, 40]} />
        <meshBasicMaterial color="#94a3b8" transparent opacity={0.6} side={2} />
      </mesh>
      <OrbitControls makeDefault target={[0, 0.7, 0]} maxPolarAngle={Math.PI * 0.55} minDistance={1.6} maxDistance={10} />
    </Canvas>
  );
};
