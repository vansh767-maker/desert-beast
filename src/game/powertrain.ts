// High-performance 8-speed turbocharged powertrain, transfer case (2H/4H/4L),
// differential locks (center/rear/front), and driving mode physics.

export type TransmissionMode = 'auto' | 'manual';
export type DriveType = '2H' | '4H' | '4L';
export type DrivingMode = 'normal' | 'sport' | 'offroad' | 'crawl';

export interface DiffLocks {
  center: boolean;
  rear: boolean;
  front: boolean;
}

export interface PowertrainSpec {
  maxPowerHp: number;
  peakTorqueNm: number;
  idleRpm: number;
  redlineRpm: number;
  maxBoostBar: number;
  gearRatios: [number, number, number, number, number, number, number, number]; // 1..8
  reverseRatio: number;
  finalDrive: number;
  lowRangeRatio: number;
  efficiency: number;
}

export const DRIVING_MODE_CONFIG: Record<
  DrivingMode,
  {
    label: string;
    throttleResponse: number;
    upshiftFactor: number;
    downshiftFactor: number;
    suspStiffMult: number;
    suspDampMult: number;
    engineBrakeMult: number;
  }
> = {
  normal: {
    label: 'NORMAL',
    throttleResponse: 1.0,
    upshiftFactor: 0.72,
    downshiftFactor: 0.36,
    suspStiffMult: 1.0,
    suspDampMult: 1.0,
    engineBrakeMult: 1.0,
  },
  sport: {
    label: 'SPORT',
    throttleResponse: 1.24,
    upshiftFactor: 0.91,
    downshiftFactor: 0.52,
    suspStiffMult: 1.14,
    suspDampMult: 1.16,
    engineBrakeMult: 1.25,
  },
  offroad: {
    label: 'OFF-ROAD',
    throttleResponse: 1.08,
    upshiftFactor: 0.78,
    downshiftFactor: 0.44,
    suspStiffMult: 0.94,
    suspDampMult: 1.08,
    engineBrakeMult: 1.15,
  },
  crawl: {
    label: 'CRAWL',
    throttleResponse: 0.85,
    upshiftFactor: 0.62,
    downshiftFactor: 0.34,
    suspStiffMult: 0.88,
    suspDampMult: 1.22,
    engineBrakeMult: 1.65,
  },
};

// Realistic turbocharged V8/inline torque curve based on engine RPM
export function evaluateEngineTorqueNm(
  rpm: number,
  spec: PowertrainSpec,
  boostBar: number,
  engineHealthNorm: number
): number {
  const { idleRpm, redlineRpm, peakTorqueNm, maxBoostBar } = spec;
  if (rpm >= redlineRpm + 140) return 0; // Rev limiter fuel cut

  const t = Math.max(0, Math.min(1, (rpm - idleRpm) / (redlineRpm - idleRpm)));

  // Strong low-end grunt (0.58 at idle), broad mid-range plateau (1.0 around 42-68%), smooth top-end taper (0.76 at redline)
  let baseShape = 0.58;
  if (t < 0.32) {
    baseShape = 0.58 + (t / 0.32) * 0.38;
  } else if (t < 0.72) {
    baseShape = 0.96 + Math.sin(((t - 0.32) / 0.4) * Math.PI) * 0.04;
  } else {
    baseShape = 0.96 - ((t - 0.72) / 0.28) * 0.2;
  }

  // Turbo boost multiplies torque smoothly above spool threshold
  const boostFactor = 0.74 + (boostBar / Math.max(0.1, maxBoostBar)) * 0.34;
  const healthFactor = 0.38 + 0.62 * engineHealthNorm;

  return peakTorqueNm * baseShape * boostFactor * healthFactor;
}

export function getGearRatio(gear: number, spec: PowertrainSpec): number {
  if (gear === -1) return -spec.reverseRatio;
  if (gear === 0) return 0;
  return spec.gearRatios[Math.max(0, Math.min(7, gear - 1))];
}
