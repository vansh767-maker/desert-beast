import { create } from 'zustand';
import { VEHICLES } from './vehicles';
import { loadBestRallyTime } from './rallyCourse';
import { loadChallengeBests } from './extremeChallenges';
import { DiffLocks, DriveType, DrivingMode, TransmissionMode } from './powertrain';
import { AudioMixerSettings, DEFAULT_AUDIO_SETTINGS, loadAudioSettings, saveAudioSettings } from './audio';

export type GameMode =
  | 'menu'
  | 'playing'
  | 'rally_intro'
  | 'rally_results'
  | 'challenge_intro'
  | 'challenge_results'
  | 'garage'
  | 'settings'
  | 'about'
  | 'paused';
export type PlayStyle = 'freeroam' | 'rally';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type CameraMode = 'chase' | 'cockpit' | 'cinematic';
export type TimeOfDay = 'golden' | 'day';

export interface VehicleCondition {
  engine: number;     // 0..100 (100 = healthy)
  body: number;       // 0..100
  suspension: number; // 0..100
  tires: number;      // 0..100
  brakes: number;     // 0..100
  frontBumper: number;
  rearBumper: number;
  leftSide: number;
  rightSide: number;
  roof: number;
  windshield: number;
}

export interface RenderDiagnostics {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  trackSamples: [number, number, number, number];
  contextStatus: 'ok' | 'lost' | 'restored';
  rendererInitCount: number;
  sceneMountCount: number;
  lastError: string | null;
  events: string[];
}
export interface RallyState {
  active: boolean;
  countdown: number; // 3..0 (0 = GO / racing)
  phase: 'countdown' | 'racing' | 'finished';
  nextCheckpointIndex: number; // 0..12 (12 = Finish)
  lapTime: number;
  splits: number[];
  penaltySeconds: number;
  recoveries: number;
  maxSpeedKmh: number;
  speedSamplesSum: number;
  speedSamplesCount: number;
  bestTime: number | null;
  wrongWay: boolean;
  missedWarningTime: number;
  lastPassedTime: number;
}

export interface ChallengeState {
  active: boolean;
  challengeId: string;
  elapsedTime: number;
  maxSpeedKmh: number;
  maxJumpM: number;
  lastJumpM: number;
  landingSeverity: number;
  recoveries: number;
  bests: Record<string, { time: number; maxJumpM: number }>;
}

export interface ImpactAlert {
  label: string;
  detail: string;
  severity: number; // 0..1
  time: number;
}

export interface DetachedPart {
  id: string;
  kind: 'frontBumper' | 'rearBumper' | 'leftMirror' | 'rightMirror';
  pos: [number, number, number];
  vel: [number, number, number];
  rot: [number, number, number, number];
  color: string;
}

export const FULL_CONDITION: VehicleCondition = {
  engine: 100,
  body: 100,
  suspension: 100,
  tires: 100,
  brakes: 100,
  frontBumper: 100,
  rearBumper: 100,
  leftSide: 100,
  rightSide: 100,
  roof: 100,
  windshield: 100,
};

export interface Telemetry {
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  boostBar: number;
  gear: string; // 'R', 'N', '1'..'8'
  shifting: boolean;
  fuel: number; // 0..100
  damage: number; // 0..100
  headingDeg: number; // 0..360
  x: number;
  y: number;
  z: number;
  isFlipped: boolean;
  onGround: boolean;
  slipAmount: number;
  elapsedTime: number;
  wheelCompression: [number, number, number, number];
  wheelGrounded: [boolean, boolean, boolean, boolean];
  wheelLoad: [number, number, number, number];
  wheelContacts: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
}

export interface SettingsState {
  graphicsQuality: GraphicsQuality;
  shadowQuality: GraphicsQuality;
  volume: number; // legacy master alias
  audio: AudioMixerSettings;
  mouseSensitivity: number; // 0.5..2
  cameraDistance: number; // 0.8..1.4
  timeOfDay: TimeOfDay;
  showTouchControls: boolean;
}

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}

interface GameStore {
  mode: GameMode;
  previousMode: GameMode;
  setMode: (mode: GameMode) => void;

  playStyle: PlayStyle;
  rally: RallyState;
  startRally: () => void;
  exitRally: () => void;
  updateRally: (partial: Partial<RallyState>) => void;

  challenge: ChallengeState;
  startChallenge: (id: string) => void;
  exitChallenge: () => void;
  updateChallenge: (partial: Partial<ChallengeState>) => void;

  selectedVehicleId: string;
  vehicleColor: string;
  setSelectedVehicle: (id: string) => void;
  setVehicleColor: (hex: string) => void;

  cameraMode: CameraMode;
  cycleCamera: () => void;
  setCameraMode: (cam: CameraMode) => void;

  headlightsOn: boolean;
  toggleHeadlights: () => void;

  showControlsHint: boolean;
  setShowControlsHint: (v: boolean) => void;

  resetCounter: number;
  triggerReset: () => void;

  settings: SettingsState;
  updateSettings: (partial: Partial<SettingsState>) => void;
  updateAudio: (partial: Partial<AudioMixerSettings>) => void;
  resetAudio: () => void;

  drivetrain: {
    transmissionMode: TransmissionMode;
    driveType: DriveType;
    drivingMode: DrivingMode;
    diffLocks: DiffLocks;
    manualShiftQueue: number; // +1 up, -1 down, 0 none
  };
  toggleTransmissionMode: () => void;
  cycleDriveType: () => void;
  cycleDrivingMode: () => void;
  toggleDiffLock: (lock: keyof DiffLocks) => void;
  queueManualShift: (delta: 1 | -1) => void;
  clearManualShiftQueue: () => void;

  telemetry: Telemetry;
  setTelemetry: (t: Telemetry) => void;

  condition: VehicleCondition;
  updateCondition: (partial: Partial<VehicleCondition>) => void;
  repairVehicle: (part?: 'all' | 'body' | 'engine' | 'suspension' | 'tires' | 'brakes') => void;

  lastImpact: ImpactAlert | null;
  setLastImpact: (alert: ImpactAlert | null) => void;

  detachedParts: DetachedPart[];
  addDetachedPart: (part: DetachedPart) => void;
  clearDetachedParts: () => void;

  showDiagnostics: boolean;
  toggleDiagnostics: () => void;
  diagnostics: RenderDiagnostics;
  updateDiagnostics: (partial: Partial<RenderDiagnostics>) => void;
  logRenderEvent: (msg: string) => void;

  input: InputState;
  setInput: (partial: Partial<InputState>) => void;
  resetInput: () => void;
}

const isTouchDevice =
  typeof window !== 'undefined' &&
  ('ontouchstart' in window || navigator.maxTouchPoints > 0);

export const useGameStore = create<GameStore>((set) => ({
  mode: 'menu',
  previousMode: 'menu',
  setMode: (mode) =>
    set((state) => ({
      previousMode: state.mode,
      mode,
    })),

  playStyle: 'freeroam',
  rally: {
    active: false,
    countdown: 3,
    phase: 'countdown',
    nextCheckpointIndex: 0,
    lapTime: 0,
    splits: [],
    penaltySeconds: 0,
    recoveries: 0,
    maxSpeedKmh: 0,
    speedSamplesSum: 0,
    speedSamplesCount: 0,
    bestTime: loadBestRallyTime(),
    wrongWay: false,
    missedWarningTime: 0,
    lastPassedTime: 0,
  },
  startRally: () =>
    set((state) => ({
      playStyle: 'rally',
      mode: 'playing',
      showControlsHint: false,
      resetCounter: state.resetCounter + 1,
      rally: {
        active: true,
        countdown: 3.0,
        phase: 'countdown',
        nextCheckpointIndex: 0,
        lapTime: 0,
        splits: [],
        penaltySeconds: 0,
        recoveries: 0,
        maxSpeedKmh: 0,
        speedSamplesSum: 0,
        speedSamplesCount: 0,
        bestTime: loadBestRallyTime(),
        wrongWay: false,
        missedWarningTime: 0,
        lastPassedTime: 0,
      },
    })),
  exitRally: () =>
    set((state) => ({
      playStyle: 'freeroam',
      mode: 'playing',
      rally: {
        ...state.rally,
        active: false,
      },
    })),
  updateRally: (partial) =>
    set((state) => ({
      rally: { ...state.rally, ...partial },
    })),

  challenge: {
    active: false,
    challengeId: 'beast-drop',
    elapsedTime: 0,
    maxSpeedKmh: 0,
    maxJumpM: 0,
    lastJumpM: 0,
    landingSeverity: 0,
    recoveries: 0,
    bests: loadChallengeBests(),
  },
  startChallenge: (id) =>
    set((state) => {
      if (id === 'full-extreme') {
        return {
          playStyle: 'rally',
          mode: 'playing',
          showControlsHint: false,
          resetCounter: state.resetCounter + 1,
          challenge: { ...state.challenge, active: false, challengeId: id },
          rally: {
            active: true,
            countdown: 3.0,
            phase: 'countdown',
            nextCheckpointIndex: 0,
            lapTime: 0,
            splits: [],
            penaltySeconds: 0,
            recoveries: 0,
            maxSpeedKmh: 0,
            speedSamplesSum: 0,
            speedSamplesCount: 0,
            bestTime: loadBestRallyTime(),
            wrongWay: false,
            missedWarningTime: 0,
            lastPassedTime: 0,
          },
        };
      }
      return {
        playStyle: 'freeroam',
        mode: 'playing',
        showControlsHint: false,
        resetCounter: state.resetCounter + 1,
        rally: { ...state.rally, active: false },
        challenge: {
          active: true,
          challengeId: id,
          elapsedTime: 0,
          maxSpeedKmh: 0,
          maxJumpM: 0,
          lastJumpM: 0,
          landingSeverity: 0,
          recoveries: 0,
          bests: loadChallengeBests(),
        },
      };
    }),
  exitChallenge: () =>
    set((state) => ({
      mode: 'playing',
      challenge: { ...state.challenge, active: false },
    })),
  updateChallenge: (partial) =>
    set((state) => ({
      challenge: { ...state.challenge, ...partial },
    })),

  selectedVehicleId: VEHICLES[0].id,
  vehicleColor: VEHICLES[0].defaultColor,
  setSelectedVehicle: (id) => {
    const v = VEHICLES.find((item) => item.id === id) ?? VEHICLES[0];
    set({ selectedVehicleId: v.id, vehicleColor: v.defaultColor });
  },
  setVehicleColor: (hex) => set({ vehicleColor: hex }),

  cameraMode: 'chase',
  cycleCamera: () =>
    set((state) => ({
      cameraMode:
        state.cameraMode === 'chase'
          ? 'cockpit'
          : state.cameraMode === 'cockpit'
          ? 'cinematic'
          : 'chase',
    })),
  setCameraMode: (cameraMode) => set({ cameraMode }),

  headlightsOn: true,
  toggleHeadlights: () => set((state) => ({ headlightsOn: !state.headlightsOn })),

  showControlsHint: true,
  setShowControlsHint: (showControlsHint) => set({ showControlsHint }),

  resetCounter: 0,
  triggerReset: () => set((state) => ({ resetCounter: state.resetCounter + 1 })),

  settings: {
    graphicsQuality: 'ultra',
    shadowQuality: 'ultra',
    volume: 0.65,
    audio: loadAudioSettings(),
    mouseSensitivity: 1.0,
    cameraDistance: 1.0,
    timeOfDay: 'golden',
    showTouchControls: isTouchDevice,
  },
  updateSettings: (partial) =>
    set((state) => ({
      settings: { ...state.settings, ...partial },
    })),
  updateAudio: (partial) =>
    set((state) => {
      const next = { ...state.settings.audio, ...partial };
      saveAudioSettings(next);
      return {
        settings: { ...state.settings, volume: next.master, audio: next },
      };
    }),
  resetAudio: () =>
    set((state) => {
      const next = { ...DEFAULT_AUDIO_SETTINGS };
      saveAudioSettings(next);
      return {
        settings: { ...state.settings, volume: next.master, audio: next },
      };
    }),

  drivetrain: {
    transmissionMode: 'auto',
    driveType: '4H',
    drivingMode: 'normal',
    diffLocks: { center: false, rear: false, front: false },
    manualShiftQueue: 0,
  },
  toggleTransmissionMode: () =>
    set((state) => ({
      drivetrain: {
        ...state.drivetrain,
        transmissionMode: state.drivetrain.transmissionMode === 'auto' ? 'manual' : 'auto',
      },
    })),
  cycleDriveType: () =>
    set((state) => {
      const next: DriveType =
        state.drivetrain.driveType === '2H'
          ? '4H'
          : state.drivetrain.driveType === '4H'
          ? '4L'
          : '2H';
      return { drivetrain: { ...state.drivetrain, driveType: next } };
    }),
  cycleDrivingMode: () =>
    set((state) => {
      const order: DrivingMode[] = ['normal', 'sport', 'offroad', 'crawl'];
      const idx = order.indexOf(state.drivetrain.drivingMode);
      const nextMode = order[(idx + 1) % order.length];
      return {
        drivetrain: {
          ...state.drivetrain,
          drivingMode: nextMode,
          driveType: nextMode === 'crawl' ? '4L' : state.drivetrain.driveType,
        },
      };
    }),
  toggleDiffLock: (lock) =>
    set((state) => ({
      drivetrain: {
        ...state.drivetrain,
        diffLocks: {
          ...state.drivetrain.diffLocks,
          [lock]: !state.drivetrain.diffLocks[lock],
        },
      },
    })),
  queueManualShift: (delta) =>
    set((state) => ({
      drivetrain: { ...state.drivetrain, manualShiftQueue: delta },
    })),
  clearManualShiftQueue: () =>
    set((state) => ({
      drivetrain: { ...state.drivetrain, manualShiftQueue: 0 },
    })),

  telemetry: {
    speedKmh: 0,
    rpm: 820,
    redlineRpm: 6500,
    boostBar: 0,
    gear: 'N',
    shifting: false,
    fuel: 100,
    damage: 0,
    headingDeg: 0,
    x: 0,
    y: 2,
    z: 0,
    isFlipped: false,
    onGround: true,
    slipAmount: 0,
    elapsedTime: 0,
    wheelCompression: [0.35, 0.35, 0.35, 0.35],
    wheelGrounded: [true, true, true, true],
    wheelLoad: [0.4, 0.4, 0.4, 0.4],
    wheelContacts: [
      [-0.96, 0, -1.42],
      [0.96, 0, -1.42],
      [-0.96, 0, 1.44],
      [0.96, 0, 1.44],
    ],
  },
  setTelemetry: (telemetry) => set({ telemetry }),

  condition: { ...FULL_CONDITION },
  updateCondition: (partial) =>
    set((state) => ({
      condition: { ...state.condition, ...partial },
    })),
  repairVehicle: (part = 'all') =>
    set((state) => {
      if (part === 'all') {
        return { condition: { ...FULL_CONDITION }, lastImpact: null, detachedParts: [] };
      }
      if (part === 'body') {
        return {
          detachedParts: [],
          condition: {
            ...state.condition,
            body: 100,
            frontBumper: 100,
            rearBumper: 100,
            leftSide: 100,
            rightSide: 100,
            roof: 100,
            windshield: 100,
          },
        };
      }
      return { condition: { ...state.condition, [part]: 100 } };
    }),

  lastImpact: null,
  setLastImpact: (lastImpact) => set({ lastImpact }),

  detachedParts: [],
  addDetachedPart: (part) =>
    set((state) => {
      if (state.detachedParts.some((p) => p.kind === part.kind)) return state;
      return { detachedParts: [...state.detachedParts, part] };
    }),
  clearDetachedParts: () => set({ detachedParts: [] }),

  showDiagnostics:
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug'),
  toggleDiagnostics: () => set((state) => ({ showDiagnostics: !state.showDiagnostics })),
  diagnostics: {
    fps: 60,
    frameTimeMs: 16.6,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    trackSamples: [0, 0, 0, 0],
    contextStatus: 'ok',
    rendererInitCount: 0,
    sceneMountCount: 0,
    lastError: null,
    events: [],
  },
  updateDiagnostics: (partial) =>
    set((state) => ({ diagnostics: { ...state.diagnostics, ...partial } })),
  logRenderEvent: (msg) =>
    set((state) => ({
      diagnostics: {
        ...state.diagnostics,
        events: [`${new Date().toLocaleTimeString()} ${msg}`, ...state.diagnostics.events].slice(0, 8),
      },
    })),

  input: {
    forward: false,
    backward: false,
    left: false,
    right: false,
    handbrake: false,
  },
  setInput: (partial) =>
    set((state) => ({
      input: { ...state.input, ...partial },
    })),
  resetInput: () =>
    set({
      input: {
        forward: false,
        backward: false,
        left: false,
        right: false,
        handbrake: false,
      },
    }),
}));

export function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${ms}`;
}
