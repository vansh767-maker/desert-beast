import { PowertrainSpec } from './powertrain';

export interface VehicleSpec {
  id: string;
  name: string;
  classLabel: string;
  tagline: string;
  modelPath: string;
  rotationY: number;
  targetLength: number;
  rideHeightOffset: number;
  paintKeywords: string[];
  headlightKeywords: string[];
  brakeKeywords: string[];
  glassKeywords: string[];
  wheelKeywords: string[];
  wheelExcludeKeywords: string[];
  trackHalf: number;
  frontAxleZ: number;
  rearAxleZ: number;
  powerHp: number;
  torqueNm: number;
  weightKg: number;
  topSpeedKmh: number;
  engineForce: number;
  maxSteer: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  grip: number;
  wheelRadius: number;
  wheelWidth: number;
  powertrain: PowertrainSpec;
  defaultColor: string;
  colors: { name: string; hex: string }[];
  stats: {
    power: number;
    speed: number;
    handling: number;
    durability: number;
    offroad: number;
  };
}

export const VEHICLES: VehicleSpec[] = [
  {
    id: 'g63-amg',
    name: 'G 63 AMG 4×4',
    classLabel: 'MERCEDES-BENZ • V8 BITURBO',
    tagline: 'Iconic boxy luxury off-roader modified for relentless dune speed and commanding torque.',
    modelPath: '/models/offroad-mainstream.glb',
    rotationY: Math.PI,
    targetLength: 4.85,
    rideHeightOffset: -0.84,
    paintKeywords: ['bodypaint'],
    headlightKeywords: ['nlightsf', 'light1', 'lights_lod0'],
    brakeKeywords: ['g500_brake', 'brakelight'],
    glassKeywords: ['glass'],
    wheelKeywords: ['left_wheel', 'right_wheel', 'diamondcutrim', 'white_rimdetail', 'wheel_track'],
    wheelExcludeKeywords: ['spare', 'leather_wheel'],
    trackHalf: 0.96,
    frontAxleZ: -1.42,
    rearAxleZ: 1.44,
    powerHp: 550,
    torqueNm: 800,
    weightKg: 2560,
    topSpeedKmh: 196,
    engineForce: 34,
    maxSteer: 0.45,
    suspensionStiffness: 44,
    suspensionDamping: 6.4,
    grip: 1.04,
    wheelRadius: 0.48,
    wheelWidth: 0.34,
    powertrain: {
      maxPowerHp: 550,
      peakTorqueNm: 800,
      idleRpm: 820,
      redlineRpm: 6500,
      maxBoostBar: 1.45,
      gearRatios: [4.71, 3.14, 2.11, 1.67, 1.29, 1.0, 0.84, 0.67],
      reverseRatio: 3.45,
      finalDrive: 3.65,
      lowRangeRatio: 2.48,
      efficiency: 0.89,
    },
    defaultColor: '#b4a48f',
    colors: [
      { name: 'Desert Champagne', hex: '#b4a48f' },
      { name: 'Obsidian Black', hex: '#1c1f24' },
      { name: 'Dune Copper', hex: '#c87f2b' },
      { name: 'Olive Tactical', hex: '#4f5d42' },
      { name: 'Rally Red', hex: '#a62622' },
      { name: 'Polar White', hex: '#eceef0' },
    ],
    stats: {
      power: 90,
      speed: 86,
      handling: 80,
      durability: 94,
      offroad: 94,
    },
  },
  {
    id: 'jeep-rubicon',
    name: 'WRANGLER RUBICON',
    classLabel: 'JEEP 392 • TRAIL RATED 4×4',
    tagline: 'Four-door open-desert rock crawler with massive ground clearance and agile short-overhang balance.',
    modelPath: '/models/jeep-wrangler-rubicon.glb',
    rotationY: Math.PI, // Verified via world-space GLB transform: front bumper is +Z, rear bumper is -Z
    targetLength: 4.78,
    rideHeightOffset: -0.85,
    paintKeywords: ['1355060001'],
    headlightKeywords: ['jmi_light', 'light_010'],
    brakeKeywords: ['red_glass'],
    glassKeywords: ['glass'],
    wheelKeywords: ['ani_wheel_bl', 'ani_wheel_fr', 'ani_disc_scale_br', 'ani_disc_scale_fl'],
    wheelExcludeKeywords: ['caliper'],
    trackHalf: 0.94,
    frontAxleZ: -1.48,
    rearAxleZ: 1.48,
    powerHp: 485,
    torqueNm: 650,
    weightKg: 2310,
    topSpeedKmh: 178,
    engineForce: 31,
    maxSteer: 0.49,
    suspensionStiffness: 38,
    suspensionDamping: 5.8,
    grip: 1.15,
    wheelRadius: 0.5,
    wheelWidth: 0.36,
    powertrain: {
      maxPowerHp: 485,
      peakTorqueNm: 650,
      idleRpm: 800,
      redlineRpm: 6400,
      maxBoostBar: 0.85,
      gearRatios: [4.85, 3.25, 2.22, 1.72, 1.32, 1.0, 0.85, 0.68],
      reverseRatio: 3.65,
      finalDrive: 4.1,
      lowRangeRatio: 2.72,
      efficiency: 0.88,
    },
    defaultColor: '#3f5a4a',
    colors: [
      { name: 'Sarge Green', hex: '#3f5a4a' },
      { name: 'Punkn Orange', hex: '#d9480f' },
      { name: 'Sting Grey', hex: '#6c7278' },
      { name: 'Firecracker Red', hex: '#b91c1c' },
      { name: 'High Velocity', hex: '#ca9e1b' },
      { name: 'Bright White', hex: '#eef0f2' },
    ],
    stats: {
      power: 78,
      speed: 74,
      handling: 88,
      durability: 92,
      offroad: 98,
    },
  },
  {
    id: 'desert-suv',
    name: 'APEX Q-SPORT AWD',
    classLabel: 'LIGHTWEIGHT CROSSOVER SUV',
    tagline: 'Nimble turbocharged AWD crossover tuned for sweeping desert trails and high-speed drifting.',
    modelPath: '/models/suv-mainstream.glb',
    rotationY: Math.PI,
    targetLength: 4.48,
    rideHeightOffset: -0.80,
    paintKeywords: ['carpaint'],
    headlightKeywords: ['lamp', 'emiss'],
    brakeKeywords: ['tail_cover_red'],
    glassKeywords: ['glass'],
    wheelKeywords: ['q3_tyre'],
    wheelExcludeKeywords: ['alloy_break'],
    trackHalf: 0.88,
    frontAxleZ: -1.34,
    rearAxleZ: 1.34,
    powerHp: 440,
    torqueNm: 580,
    weightKg: 1780,
    topSpeedKmh: 205,
    engineForce: 30,
    maxSteer: 0.5,
    suspensionStiffness: 46,
    suspensionDamping: 6.8,
    grip: 1.08,
    wheelRadius: 0.42,
    wheelWidth: 0.28,
    powertrain: {
      maxPowerHp: 440,
      peakTorqueNm: 580,
      idleRpm: 850,
      redlineRpm: 6800,
      maxBoostBar: 1.25,
      gearRatios: [4.55, 3.05, 2.08, 1.6, 1.25, 1.0, 0.82, 0.65],
      reverseRatio: 3.3,
      finalDrive: 3.45,
      lowRangeRatio: 2.15,
      efficiency: 0.91,
    },
    defaultColor: '#2c5282',
    colors: [
      { name: 'Navarra Blue', hex: '#2c5282' },
      { name: 'Tango Red', hex: '#b92b27' },
      { name: 'Chronos Grey', hex: '#71717a' },
      { name: 'Glacier White', hex: '#f1f5f9' },
      { name: 'Mythos Black', hex: '#18181b' },
    ],
    stats: {
      power: 74,
      speed: 92,
      handling: 94,
      durability: 76,
      offroad: 82,
    },
  },
];
