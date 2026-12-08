// Adaptasi tipis dari animation/choreography.ts milik user:
// hanya tipe KiboPose yang dipertahankan persis; fungsi koreografi berbasis
// Remotion (Easing/interpolate/getKiboPose) tidak dipakai di proyek Vite ini
// karena pose kini dihitung prosedural oleh RakaPlayerRig dari prop state.
export interface KiboPose {
  position: [number, number, number];
  scale: [number, number, number];
  bodySpinY: number;
  bodyTiltX: number;
  headTiltX: number;
  headTiltZ: number;
  leftArmZ: number;
  rightArmZ: number;
  leftArmX: number;
  rightArmX: number;
  leftLegX: number;
  rightLegX: number;
  thrusterIntensity: number;
  celebrationProgress: number;
  isHappy: boolean;
}
