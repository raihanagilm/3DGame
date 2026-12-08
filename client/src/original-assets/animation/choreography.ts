// Adaptasi tipis untuk React Three Fiber: fungsi interpolasi/easing lokal
// menggantikan hook/helper Remotion tanpa mengubah pose atau geometri aset.
type InterpolateOptions = {
  easing?: (value: number) => number;
  extrapolateLeft?: 'clamp';
  extrapolateRight?: 'clamp';
};

const Easing = {
  inOut: (fn: (value: number) => number) => (value: number) =>
    value < 0.5 ? fn(value * 2) / 2 : 1 - fn((1 - value) * 2) / 2,
  out: (fn: (value: number) => number) => (value: number) => 1 - fn(1 - value),
  quad: (value: number) => value * value,
  cubic: (value: number) => value * value * value,
  sin: (value: number) => 1 - Math.cos((value * Math.PI) / 2),
  back: (overshoot: number) => (value: number) =>
    1 + (overshoot + 1) * Math.pow(value - 1, 3) + overshoot * Math.pow(value - 1, 2),
};

function interpolate(
  input: number,
  inputRange: [number, number],
  outputRange: [number, number],
  options: InterpolateOptions = {},
): number {
  const [inputMin, inputMax] = inputRange;
  const [outputMin, outputMax] = outputRange;
  let progress = (input - inputMin) / (inputMax - inputMin);
  if (options.extrapolateLeft === 'clamp') progress = Math.max(0, progress);
  if (options.extrapolateRight === 'clamp') progress = Math.min(1, progress);
  const eased = options.easing ? options.easing(progress) : progress;
  return outputMin + (outputMax - outputMin) * eased;
}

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

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

const clampOpts = {
  extrapolateLeft: 'clamp',
  extrapolateRight: 'clamp',
} as const;

export function getKiboPose(frame: number, fps: number): KiboPose {
  const t = frame / fps; // 0..5.0s

  // Phase boundaries (frames @ 30fps):
  // 0..24   (0.0s - 0.8s): Idle bounce + crouch anticipation
  // 24..66  (0.8s - 2.2s): Parabolic jump + 360 spin
  // 66..90  (2.2s - 3.0s): Elastic landing squash & settle
  // 90..150 (3.0s - 5.0s): Celebration pose + happy eyes

  let y = 0;
  let scaleY = 1;
  let scaleXZ = 1;
  let bodySpinY = 0;
  let bodyTiltX = 0;
  let headTiltX = 0;
  let headTiltZ = 0;
  let leftArmZ = -0.25;
  let rightArmZ = 0.25;
  let leftArmX = 0;
  let rightArmX = 0;
  let leftLegX = 0;
  let rightLegX = 0;
  let thrusterIntensity = 0.15;
  let celebrationProgress = 0;
  let isHappy = false;

  if (t < 0.8) {
    // 0.0s - 0.45s: gentle idle bounce
    if (t < 0.45) {
      const bounce = Math.sin(t * Math.PI * 4) * 0.03;
      y = Math.max(0, bounce);
      leftArmZ = -0.28 - Math.sin(t * 6) * 0.05;
      rightArmZ = 0.28 + Math.sin(t * 6) * 0.05;
      headTiltZ = Math.sin(t * 4) * 0.05;
    } else {
      // 0.45s - 0.8s: crouch anticipation
      const p = interpolate(t, [0.45, 0.8], [0, 1], {
        ...clampOpts,
        easing: Easing.inOut(Easing.quad),
      });
      y = -0.14 * p;
      scaleY = 1 - 0.22 * p;
      scaleXZ = 1 + 0.14 * p;
      bodyTiltX = 0.18 * p;
      headTiltX = -0.12 * p;
      leftArmX = 0.65 * p;
      rightArmX = 0.65 * p;
      leftArmZ = -0.25 - 0.25 * p;
      rightArmZ = 0.25 + 0.25 * p;
      thrusterIntensity = 0.15 + 0.4 * p;
    }
  } else if (t < 2.2) {
    // Parabolic jump (0.8s -> 2.2s, duration 1.4s)
    const u = interpolate(t, [0.8, 2.2], [0, 1], clampOpts);
    const parabola = 4 * u * (1 - u); // peaks at 1.0 when u = 0.5
    y = parabola * 2.15;

    // Launch stretch -> mid-air normal -> pre-landing stretch
    const stretch = Math.sin(u * Math.PI) * 0.14;
    scaleY = 1 + stretch;
    scaleXZ = 1 - stretch * 0.5;

    // Smooth 360 degree spin in mid-air
    bodySpinY = interpolate(u, [0.08, 0.92], [0, Math.PI * 2], {
      ...clampOpts,
      easing: Easing.inOut(Easing.cubic),
    });

    // Arms spread wide during jump
    const spread = Math.sin(u * Math.PI);
    leftArmZ = -0.25 - 1.35 * spread;
    rightArmZ = 0.25 + 1.35 * spread;
    leftArmX = -0.35 * spread;
    rightArmX = -0.35 * spread;

    // Legs tuck slightly at apex
    leftLegX = -0.38 * parabola;
    rightLegX = 0.25 * parabola;
    bodyTiltX = -0.1 * Math.sin(u * Math.PI * 2);
    thrusterIntensity = 0.6 + 0.9 * parabola;
  } else if (t < 3.0) {
    // Landing squash & elastic recovery (2.2s -> 3.0s)
    const u = interpolate(t, [2.2, 3.0], [0, 1], clampOpts);
    const squash = Math.sin(u * Math.PI) * Math.exp(-u * 2.5);
    y = -0.12 * squash;
    scaleY = 1 - 0.24 * squash;
    scaleXZ = 1 + 0.16 * squash;

    // Secondary hop settle
    if (u > 0.45) {
      const hopU = (u - 0.45) / 0.55;
      y += Math.sin(hopU * Math.PI) * 0.14 * (1 - hopU);
    }

    const raiseBlend = interpolate(u, [0.5, 1.0], [0, 1], {
      ...clampOpts,
      easing: Easing.out(Easing.back(1.4)),
    });
    leftArmZ = -0.35 - 2.15 * raiseBlend;
    rightArmZ = 0.35 + 2.15 * raiseBlend;
    thrusterIntensity = 0.35 * (1 - u) + 0.15;
  } else {
    // Celebration pose (3.0s -> 5.0s)
    const u = interpolate(t, [3.0, 5.0], [0, 1], clampOpts);
    isHappy = true;
    celebrationProgress = u;

    // Cheerful rhythmic bounce
    const cheerBounce = Math.abs(Math.sin(u * Math.PI * 4)) * 0.12;
    y = cheerBounce;
    scaleY = 1 + Math.sin(u * Math.PI * 8) * 0.04;
    scaleXZ = 1 - Math.sin(u * Math.PI * 8) * 0.025;

    // Arms high in V-shape with playful wiggle
    const wiggle = Math.sin(u * Math.PI * 8) * 0.18;
    leftArmZ = -2.5 - wiggle;
    rightArmZ = 2.5 + wiggle;
    leftArmX = -0.2;
    rightArmX = -0.2;

    headTiltZ = Math.sin(u * Math.PI * 4) * 0.12;
    headTiltX = -0.06;
    thrusterIntensity = 0.25 + 0.15 * Math.sin(u * Math.PI * 6);
  }

  return {
    position: [0, y, 0],
    scale: [scaleXZ, scaleY, scaleXZ],
    bodySpinY,
    bodyTiltX,
    headTiltX,
    headTiltZ,
    leftArmZ,
    rightArmZ,
    leftArmX,
    rightArmX,
    leftLegX,
    rightLegX,
    thrusterIntensity,
    celebrationProgress,
    isHappy,
  };
}

export function getCameraPose(frame: number, fps: number): CameraPose {
  const t = frame / fps;

  // Base vertical framing for 9:16 portrait
  let angle = 0.18;
  let radius = 5.4;
  let camY = 1.65;
  let targetY = 0.95;

  if (t >= 0.8 && t < 2.2) {
    const u = interpolate(t, [0.8, 2.2], [0, 1], clampOpts);
    const parabola = 4 * u * (1 - u);
    angle = interpolate(u, [0, 1], [0.18, -0.22], {
      ...clampOpts,
      easing: Easing.inOut(Easing.sin),
    });
    camY = 1.65 + parabola * 1.15;
    targetY = 0.95 + parabola * 1.45;
    radius = 5.4 + parabola * 0.45;
  } else if (t >= 2.2 && t < 3.0) {
    const u = interpolate(t, [2.2, 3.0], [0, 1], {
      ...clampOpts,
      easing: Easing.out(Easing.cubic),
    });
    angle = interpolate(u, [0, 1], [-0.22, 0.05], clampOpts);
    camY = 1.65;
    targetY = 0.95;
    radius = interpolate(u, [0, 1], [5.4, 4.9], clampOpts);
  } else if (t >= 3.0) {
    const u = interpolate(t, [3.0, 5.0], [0, 1], {
      ...clampOpts,
      easing: Easing.inOut(Easing.sin),
    });
    angle = interpolate(u, [0, 1], [0.05, -0.08], clampOpts);
    radius = interpolate(u, [0, 1], [4.9, 4.35], clampOpts);
    camY = interpolate(u, [0, 1], [1.65, 1.48], clampOpts);
    targetY = interpolate(u, [0, 1], [0.95, 1.05], clampOpts);
  }

  return {
    position: [Math.sin(angle) * radius, camY, Math.cos(angle) * radius],
    target: [0, targetY, 0],
  };
}
