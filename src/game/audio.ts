// Studio-mixed procedural Web Audio API engine, turbo, surface tire, suspension & desert ambience.
// Single AudioContext, zero per-frame allocations, soft-clipped & limited for fatigue-free listening.

export interface AudioMixerSettings {
  muted: boolean;
  master: number;      // 0..1
  engine: number;      // 0..1
  exhaustTurbo: number;// 0..1
  tiresSand: number;   // 0..1
  impacts: number;     // 0..1
  environment: number; // 0..1
  cameraAudio: boolean;
}

export const DEFAULT_AUDIO_SETTINGS: AudioMixerSettings = {
  muted: false,
  master: 0.65,
  engine: 0.8,
  exhaustTurbo: 0.75,
  tiresSand: 0.75,
  impacts: 0.85,
  environment: 0.6,
  cameraAudio: true,
};

const AUDIO_STORAGE_KEY = 'desert_beast_audio_settings_v1';

export function loadAudioSettings(): AudioMixerSettings {
  try {
    const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    return { ...DEFAULT_AUDIO_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export function saveAudioSettings(s: AudioMixerSettings) {
  try {
    localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

interface VehicleAudioProfile {
  baseHz: number;
  maxHz: number;
  exhaustFreq: number;
  rumbleMix: number;
}

const VEHICLE_PROFILES: Record<string, VehicleAudioProfile> = {
  'g63-amg': { baseHz: 25, maxHz: 94, exhaustFreq: 165, rumbleMix: 0.55 },
  'jeep-rubicon': { baseHz: 30, maxHz: 112, exhaustFreq: 215, rumbleMix: 0.42 },
  'desert-suv': { baseHz: 34, maxHz: 128, exhaustFreq: 245, rumbleMix: 0.34 },
};

function makeSoftClipCurve(): Float32Array<ArrayBuffer> {
  const n = 512;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * 1.8);
  }
  return curve;
}

class DesertAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private cameraFilter: BiquadFilterNode | null = null;

  // Buses
  private engineBus: GainNode | null = null;
  private exhaustBus: GainNode | null = null;
  private tireBus: GainNode | null = null;
  private impactBus: GainNode | null = null;
  private envBus: GainNode | null = null;

  // Engine combustion layers
  private subOsc: OscillatorNode | null = null;
  private mainOsc: OscillatorNode | null = null;
  private exhaustOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private exhaustFilter: BiquadFilterNode | null = null;
  private engineLevel: GainNode | null = null;
  private exhaustLevel: GainNode | null = null;

  // Air-filtered turbo spool (NO piercing sine whine!)
  private turboFilter: BiquadFilterNode | null = null;
  private turboLevel: GainNode | null = null;

  // Surface-aware tire & sand layers
  private rollFilter: BiquadFilterNode | null = null;
  private rollLevel: GainNode | null = null;
  private sandFilter: BiquadFilterNode | null = null;
  private sandLevel: GainNode | null = null;

  // Desert wind ambience
  private windFilter: BiquadFilterNode | null = null;
  private windLevel: GainNode | null = null;

  private initialized = false;
  private lastImpactTime = 0;
  private lastSuspTime = 0;
  private lastBlowOffTime = 0;
  private prevBoost = 0;

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      // Master Compressor / Limiter prevents clipping & harsh peaks
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.65;

      this.cameraFilter = this.ctx.createBiquadFilter();
      this.cameraFilter.type = 'lowpass';
      this.cameraFilter.frequency.value = 14000;
      this.cameraFilter.Q.value = 0.55;

      this.cameraFilter.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Independent Mixer Buses
      this.engineBus = this.ctx.createGain();
      this.exhaustBus = this.ctx.createGain();
      this.tireBus = this.ctx.createGain();
      this.impactBus = this.ctx.createGain();
      this.envBus = this.ctx.createGain();

      this.engineBus.connect(this.cameraFilter);
      this.exhaustBus.connect(this.cameraFilter);
      this.tireBus.connect(this.cameraFilter);
      this.impactBus.connect(this.cameraFilter);
      this.envBus.connect(this.cameraFilter);

      // Warm V8 harmonic PeriodicWave (rolls off high buzz cleanly!)
      const real = new Float32Array([0, 0.9, 0.55, 0.34, 0.2, 0.1, 0.05]);
      const imag = new Float32Array(real.length);
      const warmWave = this.ctx.createPeriodicWave(real, imag, { disableNormalization: false });

      const shaper = this.ctx.createWaveShaper();
      shaper.curve = makeSoftClipCurve();

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 210;
      this.engineFilter.Q.value = 0.85;

      this.engineLevel = this.ctx.createGain();
      this.engineLevel.gain.value = 0;

      this.subOsc = this.ctx.createOscillator();
      this.subOsc.type = 'triangle';
      this.subOsc.frequency.value = 26;

      this.mainOsc = this.ctx.createOscillator();
      this.mainOsc.setPeriodicWave(warmWave);
      this.mainOsc.frequency.value = 52;

      this.subOsc.connect(shaper);
      this.mainOsc.connect(shaper);
      shaper.connect(this.engineFilter);
      this.engineFilter.connect(this.engineLevel);
      this.engineLevel.connect(this.engineBus);

      this.subOsc.start();
      this.mainOsc.start();

      // Deep exhaust resonance layer
      this.exhaustFilter = this.ctx.createBiquadFilter();
      this.exhaustFilter.type = 'bandpass';
      this.exhaustFilter.frequency.value = 165;
      this.exhaustFilter.Q.value = 1.1;

      this.exhaustLevel = this.ctx.createGain();
      this.exhaustLevel.gain.value = 0;

      this.exhaustOsc = this.ctx.createOscillator();
      this.exhaustOsc.setPeriodicWave(warmWave);
      this.exhaustOsc.frequency.value = 52;
      this.exhaustOsc.connect(this.exhaustFilter);
      this.exhaustFilter.connect(this.exhaustLevel);
      this.exhaustLevel.connect(this.exhaustBus);
      this.exhaustOsc.start();

      // Shared pink/brown-tinted noise buffer (2s seamless)
      const bufLen = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufLen; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.95 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2 + w * 0.14) * 1.4;
      }

      // Air-filtered turbo spool
      const turboSrc = this.ctx.createBufferSource();
      turboSrc.buffer = noiseBuf;
      turboSrc.loop = true;
      this.turboFilter = this.ctx.createBiquadFilter();
      this.turboFilter.type = 'bandpass';
      this.turboFilter.frequency.value = 2400;
      this.turboFilter.Q.value = 8.5;
      this.turboLevel = this.ctx.createGain();
      this.turboLevel.gain.value = 0;
      turboSrc.connect(this.turboFilter);
      this.turboFilter.connect(this.turboLevel);
      this.turboLevel.connect(this.exhaustBus);
      turboSrc.start();

      // Road / tire rolling rumble
      const rollSrc = this.ctx.createBufferSource();
      rollSrc.buffer = noiseBuf;
      rollSrc.loop = true;
      this.rollFilter = this.ctx.createBiquadFilter();
      this.rollFilter.type = 'lowpass';
      this.rollFilter.frequency.value = 240;
      this.rollLevel = this.ctx.createGain();
      this.rollLevel.gain.value = 0;
      rollSrc.connect(this.rollFilter);
      this.rollFilter.connect(this.rollLevel);
      this.rollLevel.connect(this.tireBus);
      rollSrc.start();

      // Loose sand displacement & drift friction
      const sandSrc = this.ctx.createBufferSource();
      sandSrc.buffer = noiseBuf;
      sandSrc.loop = true;
      this.sandFilter = this.ctx.createBiquadFilter();
      this.sandFilter.type = 'bandpass';
      this.sandFilter.frequency.value = 920;
      this.sandFilter.Q.value = 0.8;
      this.sandLevel = this.ctx.createGain();
      this.sandLevel.gain.value = 0;
      sandSrc.connect(this.sandFilter);
      this.sandFilter.connect(this.sandLevel);
      this.sandLevel.connect(this.tireBus);
      sandSrc.start();

      // Subtle desert wind
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'lowpass';
      this.windFilter.frequency.value = 340;
      this.windLevel = this.ctx.createGain();
      this.windLevel.gain.value = 0.02;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windLevel);
      this.windLevel.connect(this.envBus);
      windSrc.start();

      this.initialized = true;
    } catch {
      // Audio unavailable
    }
  }

  public update(params: {
    mixer: AudioMixerSettings;
    active: boolean;
    vehicleId: string;
    cameraMode: 'chase' | 'cockpit' | 'cinematic';
    rpm: number;
    redlineRpm: number;
    speedKmh: number;
    throttle: number;
    slip: number;
    onGround: boolean;
    compaction: number;
    boostBar: number;
    engineHealth: number;
  }) {
    if (!this.initialized || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const m = params.mixer;

    this.masterGain.gain.setTargetAtTime(m.muted ? 0 : m.master, now, 0.06);
    this.engineBus?.gain.setTargetAtTime(m.engine, now, 0.06);
    this.exhaustBus?.gain.setTargetAtTime(m.exhaustTurbo, now, 0.06);
    this.tireBus?.gain.setTargetAtTime(m.tiresSand, now, 0.06);
    this.impactBus?.gain.setTargetAtTime(m.impacts, now, 0.06);
    this.envBus?.gain.setTargetAtTime(m.environment, now, 0.06);

    // Camera-dependent spatial filtering
    if (m.cameraAudio) {
      const camCut =
        params.cameraMode === 'cockpit' ? 920 : params.cameraMode === 'cinematic' ? 6200 : 14000;
      this.cameraFilter?.frequency.setTargetAtTime(camCut, now, 0.08);
    } else {
      this.cameraFilter?.frequency.setTargetAtTime(14000, now, 0.08);
    }

    if (!params.active || m.muted) {
      this.engineLevel?.gain.setTargetAtTime(0, now, 0.12);
      this.exhaustLevel?.gain.setTargetAtTime(0, now, 0.12);
      this.turboLevel?.gain.setTargetAtTime(0, now, 0.08);
      this.rollLevel?.gain.setTargetAtTime(0, now, 0.1);
      this.sandLevel?.gain.setTargetAtTime(0, now, 0.1);
      this.windLevel?.gain.setTargetAtTime(0.015, now, 0.25);
      return;
    }

    const prof = VEHICLE_PROFILES[params.vehicleId] ?? VEHICLE_PROFILES['g63-amg'];
    const rpmNorm = Math.max(0, Math.min(1, (params.rpm - 750) / Math.max(1000, params.redlineRpm - 750)));
    const dmgJitter = params.engineHealth < 0.65 ? Math.sin(now * 28) * 0.04 * (1 - params.engineHealth) : 0;
    const freq = prof.baseHz + rpmNorm * (prof.maxHz - prof.baseHz) * (1 + dmgJitter);

    this.subOsc?.frequency.setTargetAtTime(freq, now, 0.04);
    this.mainOsc?.frequency.setTargetAtTime(freq * 2, now, 0.04);
    this.exhaustOsc?.frequency.setTargetAtTime(freq * 2, now, 0.04);

    // Warm lowpass opens gently with RPM and throttle load
    this.engineFilter?.frequency.setTargetAtTime(155 + rpmNorm * 420 + params.throttle * 190, now, 0.06);
    this.engineLevel?.gain.setTargetAtTime(0.08 + rpmNorm * 0.09 + params.throttle * 0.05, now, 0.05);

    this.exhaustFilter?.frequency.setTargetAtTime(prof.exhaustFreq + rpmNorm * 180, now, 0.06);
    this.exhaustLevel?.gain.setTargetAtTime(
      (0.03 + rpmNorm * 0.08 + params.throttle * 0.06) * prof.rumbleMix * 1.4,
      now,
      0.05
    );

    // Turbo spool (silent below 0.08 BAR; soft blow-off when lifting off high boost)
    const boost = params.boostBar;
    if (this.prevBoost > 0.55 && boost < this.prevBoost - 0.18 && params.throttle < 0.1) {
      this.playBlowOff();
    }
    this.prevBoost = boost;
    const turboVol = boost > 0.08 ? Math.min(0.05, (boost - 0.08) * 0.035) : 0;
    this.turboFilter?.frequency.setTargetAtTime(2100 + boost * 1450, now, 0.06);
    this.turboLevel?.gain.setTargetAtTime(turboVol, now, 0.06);

    // Surface-dependent tire & sand audio (0 when airborne!)
    const speedNorm = Math.min(1, params.speedKmh / 140);
    if (params.onGround && params.speedKmh > 1.5) {
      const looseness = 1 - params.compaction * 0.55;
      this.rollLevel?.gain.setTargetAtTime(0.02 + speedNorm * 0.085, now, 0.07);
      this.rollFilter?.frequency.setTargetAtTime(190 + params.compaction * 180 + speedNorm * 140, now, 0.08);
      const sandTarget = Math.min(0.14, (params.slip * 0.12 + speedNorm * 0.04) * looseness);
      this.sandLevel?.gain.setTargetAtTime(sandTarget, now, 0.06);
      this.sandFilter?.frequency.setTargetAtTime(750 + speedNorm * 450, now, 0.08);
    } else {
      this.rollLevel?.gain.setTargetAtTime(0, now, 0.06);
      this.sandLevel?.gain.setTargetAtTime(0, now, 0.06);
    }

    // Restrained desert wind
    this.windLevel?.gain.setTargetAtTime(0.018 + speedNorm * 0.06, now, 0.15);
    this.windFilter?.frequency.setTargetAtTime(260 + speedNorm * 320, now, 0.15);
  }

  private playBlowOff() {
    if (!this.initialized || !this.ctx || !this.exhaustBus) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBlowOffTime < 0.6) return;
    this.lastBlowOffTime = now;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2600, now);
    osc.frequency.exponentialRampToValueAtTime(1100, now + 0.16);
    g.gain.setValueAtTime(0.032, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.17);
    osc.connect(g);
    g.connect(this.exhaustBus);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playSuspensionThud(strength = 0.4) {
    if (!this.initialized || !this.ctx || !this.impactBus) return;
    const now = this.ctx.currentTime;
    if (now - this.lastSuspTime < 0.18) return;
    this.lastSuspTime = now;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(75 + strength * 25, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.11);
    g.gain.setValueAtTime(Math.min(0.18, 0.04 + strength * 0.14), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.impactBus);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playImpact(strength = 0.5) {
    if (!this.initialized || !this.ctx || !this.impactBus) return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpactTime < 0.22) return;
    this.lastImpactTime = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(105 + strength * 45, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.2);

    const vol = Math.min(0.32, 0.08 + strength * 0.24);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.impactBus);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playGlassCrack() {
    if (!this.initialized || !this.ctx || !this.impactBus) return;
    const now = this.ctx.currentTime;
    const bufLen = Math.floor(this.ctx.sampleRate * 0.14);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 2.2);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.impactBus);
    src.start(now);
  }

  public playClick() {
    if (!this.initialized || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.04);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playShift(isManual = false) {
    if (!this.initialized || !this.ctx || !this.exhaustBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isManual ? 165 : 130, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.085);
    gain.gain.setValueAtTime(isManual ? 0.14 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(this.exhaustBus);
    osc.start(now);
    osc.stop(now + 0.1);
  }
}

export const desertAudio = new DesertAudioEngine();
