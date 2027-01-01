import React, { useEffect, useRef } from 'react';
import {
  Camera,
  Lightbulb,
  RotateCcw,
  Maximize2,
  Pause,
  Fuel,
  ShieldAlert,
  Sunset,
  Sun,
  Navigation,
} from 'lucide-react';
import { formatTimer, useGameStore } from '../../game/store';
import { LANDMARKS, getTerrainHeight } from '../../game/terrain';
import { RALLY_CHECKPOINTS } from '../../game/rallyCourse';
import { EXTREME_CHALLENGES } from '../../game/extremeChallenges';
import { desertAudio } from '../../game/audio';

const COMPASS_POINTS = [
  { label: 'N', deg: 0, cardinal: true },
  { label: 'NE', deg: 45, cardinal: false },
  { label: 'E', deg: 90, cardinal: true },
  { label: 'SE', deg: 135, cardinal: false },
  { label: 'S', deg: 180, cardinal: true },
  { label: 'SW', deg: 225, cardinal: false },
  { label: 'W', deg: 270, cardinal: true },
  { label: 'NW', deg: 315, cardinal: false },
];

const MiniMap: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const telemetry = useGameStore((s) => s.telemetry);
  const rally = useGameStore((s) => s.rally);
  const challenge = useGameStore((s) => s.challenge);

  useEffect(() => {
    const size = 152;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const ctx = off.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const range = 360;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wx = ((x / size) - 0.5) * 2 * range;
        const wz = ((y / size) - 0.5) * 2 * range;
        const h = getTerrainHeight(wx, wz);
        const norm = Math.max(0, Math.min(1, (h + 8) / 28));
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.floor(72 + norm * 118);
        img.data[idx + 1] = Math.floor(54 + norm * 88);
        img.data[idx + 2] = Math.floor(34 + norm * 52);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const p = (i * size) / 4;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    for (const lm of LANDMARKS) {
      const lx = (lm.x / (2 * range) + 0.5) * size;
      const ly = (lm.z / (2 * range) + 0.5) * size;
      ctx.fillStyle = lm.type === 'camp' ? '#22c55e' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    bgCanvasRef.current = off;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const bg = bgCanvasRef.current;
    if (!canvas || !bg) return;
    const ctx = canvas.getContext('2d')!;
    const size = 152;
    const range = 360;

    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(bg, 0, 0);

    // Draw Dune Basin Rally route outline & checkpoints when in Rally mode
    if (rally.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      RALLY_CHECKPOINTS.forEach((cp, idx) => {
        const cx = (cp.x / (2 * range) + 0.5) * size;
        const cy = (cp.z / (2 * range) + 0.5) * size;
        if (idx === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      });
      ctx.closePath();
      ctx.stroke();

      RALLY_CHECKPOINTS.forEach((cp, idx) => {
        const cx = (cp.x / (2 * range) + 0.5) * size;
        const cy = (cp.z / (2 * range) + 0.5) * size;
        const isNext = idx === rally.nextCheckpointIndex;
        const isDone = idx < rally.nextCheckpointIndex;
        ctx.fillStyle = isNext ? '#fbbf24' : isDone ? '#22c55e' : 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(cx, cy, isNext ? 4.2 : 2.3, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    const px = (telemetry.x / (2 * range) + 0.5) * size;
    const py = (telemetry.z / (2 * range) + 0.5) * size;
    const rad = (telemetry.headingDeg * Math.PI) / 180;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rad);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [telemetry.x, telemetry.z, telemetry.headingDeg, rally.active, rally.nextCheckpointIndex]);

  return (
    <div className="minimap-wrap">
      <canvas
        ref={canvasRef}
        width={152}
        height={152}
        style={{ width: '100%', height: '100%', display: 'block' }}
      />
      <div className="minimap-label">DUNE BASIN</div>
    </div>
  );
};

export const HUD: React.FC = () => {
  const telemetry = useGameStore((s) => s.telemetry);
  const rally = useGameStore((s) => s.rally);
  const challenge = useGameStore((s) => s.challenge);
  const drivetrain = useGameStore((s) => s.drivetrain);
  const toggleTransmissionMode = useGameStore((s) => s.toggleTransmissionMode);
  const cycleDriveType = useGameStore((s) => s.cycleDriveType);
  const cycleDrivingMode = useGameStore((s) => s.cycleDrivingMode);
  const toggleDiffLock = useGameStore((s) => s.toggleDiffLock);
  const condition = useGameStore((s) => s.condition);
  const lastImpact = useGameStore((s) => s.lastImpact);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const headlightsOn = useGameStore((s) => s.headlightsOn);
  const showControlsHint = useGameStore((s) => s.showControlsHint);
  const timeOfDay = useGameStore((s) => s.settings.timeOfDay);

  const nextGate = RALLY_CHECKPOINTS[rally.nextCheckpointIndex] ?? RALLY_CHECKPOINTS[0];
  const distToNextM = Math.round(Math.hypot(nextGate.x - telemetry.x, nextGate.z - telemetry.z));
  const bearingDeg = ((Math.atan2(-(nextGate.x - telemetry.x), -(nextGate.z - telemetry.z)) * 180) / Math.PI + 360) % 360;
  const relArrowDeg = (bearingDeg - telemetry.headingDeg + 360) % 360;
  const showMissedWarning = rally.active && Date.now() - rally.missedWarningTime < 2200;

  const cycleCamera = useGameStore((s) => s.cycleCamera);
  const toggleHeadlights = useGameStore((s) => s.toggleHeadlights);
  const triggerReset = useGameStore((s) => s.triggerReset);
  const setMode = useGameStore((s) => s.setMode);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const resetInput = useGameStore((s) => s.resetInput);

  const rpmPercent = Math.min(100, Math.max(4, ((telemetry.rpm - 700) / 6200) * 100));
  const healthPercent = Math.max(0, 100 - telemetry.damage);
  const condColor = (val: number) =>
    val >= 75 ? '#22c55e' : val >= 50 ? '#eab308' : val >= 25 ? '#f97316' : '#ef4444';
  const showImpact = lastImpact && Date.now() - lastImpact.time < 2600;

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <>
      {/* Top Left: Mini-map + Fuel/Integrity + Suspension + Component Condition */}
      <div className="hud-top-left">
        <MiniMap />
        <div className="status-bars">
          <div className="status-row">
            <Fuel size={13} color={telemetry.fuel < 20 ? '#ef4444' : '#f59e0b'} />
            <div className="status-bar-bg">
              <div
                className="status-bar-fill"
                style={{
                  width: `${telemetry.fuel}%`,
                  background: telemetry.fuel < 20 ? '#ef4444' : '#f59e0b',
                }}
              />
            </div>
            <span style={{ width: 28, textAlign: 'right' }}>{Math.round(telemetry.fuel)}%</span>
          </div>

          <div className="status-row">
            <ShieldAlert size={13} color={condColor(healthPercent)} />
            <div className="status-bar-bg">
              <div
                className="status-bar-fill"
                style={{
                  width: `${healthPercent}%`,
                  background: condColor(healthPercent),
                }}
              />
            </div>
            <span style={{ width: 28, textAlign: 'right' }}>{healthPercent}%</span>
          </div>
        </div>

        {/* Live 4-Corner Suspension Telemetry */}
        <div className="status-bars" style={{ gap: 5, padding: '8px 10px' }}>
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 8.5,
              letterSpacing: '0.14em',
              color: 'rgba(255,255,255,0.55)',
              textTransform: 'uppercase',
            }}
          >
            SUSPENSION
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 10px' }}>
            {(['FL', 'FR', 'RL', 'RR'] as const).map((label, idx) => {
              const comp = Math.round(telemetry.wheelCompression[idx] * 100);
              const grd = telemetry.wheelGrounded[idx];
              return (
                <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 8.5,
                      color: grd ? 'rgba(255,255,255,0.78)' : '#ef4444',
                    }}
                  >
                    <span>{label}</span>
                    <span>{grd ? `${comp}%` : 'AIR'}</span>
                  </div>
                  <div className="status-bar-bg" style={{ height: 4 }}>
                    <div
                      className="status-bar-fill"
                      style={{
                        width: `${grd ? Math.max(8, comp) : 0}%`,
                        background: comp > 74 ? '#ef4444' : comp > 50 ? '#f59e0b' : '#38bdf8',
                        transition: 'width 0.05s linear',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Component-Based Vehicle Condition Panel */}
        <div className="status-bars" style={{ gap: 4, padding: '8px 10px' }}>
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 8.5,
              letterSpacing: '0.14em',
              color: 'rgba(255,255,255,0.55)',
              textTransform: 'uppercase',
              marginBottom: 1,
            }}
          >
            VEHICLE CONDITION
          </div>
          {(
            [
              ['ENGINE', condition.engine],
              ['BODY', condition.body],
              ['SUSP.', condition.suspension],
              ['TIRES', condition.tires],
              ['BRAKES', condition.brakes],
            ] as const
          ).map(([lbl, val]) => (
            <div key={lbl} className="status-row" style={{ fontSize: 8.5, gap: 6 }}>
              <span style={{ width: 42, color: 'rgba(255,255,255,0.72)' }}>{lbl}</span>
              <div className="status-bar-bg" style={{ height: 4 }}>
                <div
                  className="status-bar-fill"
                  style={{
                    width: `${val}%`,
                    background: condColor(val),
                  }}
                />
              </div>
              <span style={{ width: 26, textAlign: 'right', color: condColor(val) }}>{val}%</span>
            </div>
          ))}
        </div>
      </div>

      {/* Top Center: Compass & Session Timer */}
      <div className="hud-top-center">
        <div className="compass-bar">
          <div className="compass-center-mark" />
          <div className="compass-track">
            {COMPASS_POINTS.map((pt) => {
              let diff = pt.deg - telemetry.headingDeg;
              if (diff > 180) diff -= 360;
              if (diff < -180) diff += 360;
              if (Math.abs(diff) > 105) return null;
              const leftPct = 50 + (diff / 100) * 50;
              return (
                <div
                  key={pt.label}
                  className={`compass-tick ${pt.cardinal ? 'cardinal' : ''}`}
                  style={{ left: `${leftPct}%` }}
                >
                  {pt.label}
                </div>
              );
            })}
          </div>
        </div>
        {rally.active ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div className="hud-timer" style={{ color: '#fde68a', borderColor: 'rgba(245, 158, 11, 0.5)' }}>
                {rally.nextCheckpointIndex < 12 ? `CP ${rally.nextCheckpointIndex + 1} / 12` : 'FINISH'} • {nextGate.section}
              </div>
              <div className="hud-timer">
                {formatTimer(rally.lapTime + rally.penaltySeconds)}
                {rally.penaltySeconds > 0 && (
                  <span style={{ color: '#ef4444', marginLeft: 6 }}>+{rally.penaltySeconds}s</span>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                className="hud-timer"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11 }}
              >
                <Navigation
                  size={13}
                  color="#f59e0b"
                  style={{ transform: `rotate(${relArrowDeg}deg)`, transition: 'transform 0.08s linear' }}
                />
                <span>{distToNextM}m</span>
              </div>
              {rally.bestTime !== null && (
                <div className="hud-timer" style={{ fontSize: 11, color: 'rgba(255,255,255,0.68)' }}>
                  BEST {formatTimer(rally.bestTime)}
                </div>
              )}
              {rally.splits.length > 0 && (
                <div className="hud-timer" style={{ fontSize: 11, color: '#86efac' }}>
                  SPLIT {formatTimer(rally.splits[rally.splits.length - 1])}
                </div>
              )}
            </div>
          </div>
        ) : challenge.active ? (
          (() => {
            const spec =
              EXTREME_CHALLENGES.find((c) => c.id === challenge.challengeId) ?? EXTREME_CHALLENGES[0];
            const distM = Math.round(Math.hypot(spec.targetX - telemetry.x, spec.targetZ - telemetry.z));
            const bDeg =
              ((Math.atan2(-(spec.targetX - telemetry.x), -(spec.targetZ - telemetry.z)) * 180) /
                Math.PI +
                360) %
              360;
            const relDeg = (bDeg - telemetry.headingDeg + 360) % 360;
            return (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div className="hud-timer" style={{ color: '#fdba74', borderColor: 'rgba(234, 88, 12, 0.5)' }}>
                    {spec.name}
                  </div>
                  <div className="hud-timer">{formatTimer(challenge.elapsedTime)}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div className="hud-timer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                    <Navigation
                      size={13}
                      color="#fb923c"
                      style={{ transform: `rotate(${relDeg}deg)` }}
                    />
                    <span>{distM}m</span>
                  </div>
                  <div className="hud-timer" style={{ fontSize: 11, color: '#86efac' }}>
                    MAX JUMP {challenge.maxJumpM.toFixed(1)}m
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
          <div className="hud-timer">{formatTimer(telemetry.elapsedTime)}</div>
        )}
      </div>

      {/* Top Right: Action Buttons */}
      <div className="hud-top-right ui-interactive">
        <button
          className="hud-icon-btn"
          title="Camera Mode (C)"
          onClick={() => {
            cycleCamera();
            desertAudio.playClick();
          }}
        >
          <Camera size={17} />
        </button>
        <button
          className={`hud-icon-btn ${headlightsOn ? 'active' : ''}`}
          title="Headlights (H)"
          onClick={() => {
            toggleHeadlights();
            desertAudio.playClick();
          }}
        >
          <Lightbulb size={17} />
        </button>
        <button
          className="hud-icon-btn"
          title="Time of Day"
          onClick={() => {
            updateSettings({ timeOfDay: timeOfDay === 'golden' ? 'day' : 'golden' });
            desertAudio.playClick();
          }}
        >
          {timeOfDay === 'golden' ? <Sunset size={17} /> : <Sun size={17} />}
        </button>
        <button
          className="hud-icon-btn"
          title="Reset Vehicle (R)"
          onClick={() => {
            triggerReset();
            desertAudio.playClick();
          }}
        >
          <RotateCcw size={17} />
        </button>
        <button className="hud-icon-btn" title="Fullscreen" onClick={toggleFullscreen}>
          <Maximize2 size={17} />
        </button>
        <button
          className="hud-icon-btn"
          title="Pause (ESC)"
          onClick={() => {
            resetInput();
            setMode('paused');
          }}
        >
          <Pause size={17} />
        </button>
      </div>

      {/* Progressive Windshield Crack Overlay (Cockpit view only when windshield < 80%) */}
      {cameraMode === 'cockpit' && condition.windshield < 80 && (
        <svg
          viewBox="0 0 1000 600"
          preserveAspectRatio="none"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            opacity: Math.min(0.65, (80 - condition.windshield) / 90),
          }}
        >
          <g stroke="rgba(255,255,255,0.65)" strokeWidth="1.2" fill="none">
            <path d="M180,0 L215,92 L175,165 L245,230" />
            <path d="M215,92 L295,115 L360,82" />
            {condition.windshield < 55 && (
              <>
                <path d="M840,0 L795,105 L855,190 L775,260" />
                <path d="M795,105 L705,135 L650,95" />
              </>
            )}
          </g>
        </svg>
      )}

      {/* Temporary Localized Impact Alert */}
      {showImpact && lastImpact && (
        <div
          className="flip-banner"
          style={{
            top: '14%',
            background: 'rgba(249, 115, 22, 0.22)',
            borderColor: 'rgba(249, 115, 22, 0.72)',
            color: '#ffedd5',
            fontSize: 16,
            padding: '7px 18px',
          }}
        >
          {lastImpact.label} • {lastImpact.detail}
        </div>
      )}

      {/* 3-2-1-GO Rally Countdown */}
      {rally.active && rally.phase === 'countdown' && (
        <div
          style={{
            position: 'absolute',
            top: '32%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            fontFamily: 'var(--font-display)',
            fontSize: 110,
            fontWeight: 800,
            fontStyle: 'italic',
            color: '#fde68a',
            textShadow: '0 10px 40px rgba(0,0,0,0.75)',
            pointerEvents: 'none',
          }}
        >
          {Math.ceil(rally.countdown)}
        </div>
      )}

      {/* Wrong-Way / Missed Checkpoint Warnings */}
      {rally.active && rally.wrongWay && (
        <div className="flip-banner" style={{ top: '20%' }}>
          WRONG WAY • TURN AROUND
        </div>
      )}
      {showMissedWarning && (
        <div className="flip-banner" style={{ top: '27%' }}>
          MISSED CHECKPOINT • PASS {nextGate.name} FIRST
        </div>
      )}

      {/* Rollover Prompt */}
      {telemetry.isFlipped && (
        <div className="flip-banner">VEHICLE ROLLED • PRESS R TO RESET</div>
      )}

      {/* Bottom Left: Initial Driving Hint + Camera Label */}
      <div className="hud-bottom-left">
        {showControlsHint && (
          <div className="controls-toast">
            <span className="kbd">W / ↑</span><span>Accelerate</span>
            <span className="kbd">S / ↓</span><span>Brake / Reverse</span>
            <span className="kbd">A / D</span><span>Steer</span>
            <span className="kbd">SPACE</span><span>Handbrake Drift</span>
            <span className="kbd">C</span><span>Change Camera</span>
            <span className="kbd">H / R</span><span>Lights / Reset</span>
          </div>
        )}
        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            letterSpacing: '0.14em',
            color: 'rgba(255,255,255,0.6)',
            textTransform: 'uppercase',
            paddingLeft: 4,
          }}
        >
          CAM: {cameraMode}
        </div>
      </div>

      {/* Bottom Right: Speedometer, 8-Speed Gear, RPM Redline, Boost & 4x4 Drivetrain Controls */}
      <div className="hud-bottom-right" style={{ flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
        {/* Clickable Drivetrain & Driving Mode Strip */}
        <div
          className="ui-interactive"
          style={{
            display: 'flex',
            gap: 6,
            fontFamily: 'var(--font-mono)',
            fontSize: 9.5,
          }}
        >
          <button
            className="pill-btn"
            style={{ padding: '4px 10px', fontSize: 10 }}
            title="Toggle Auto/Manual (M) | Shift Q/E"
            onClick={() => {
              toggleTransmissionMode();
              desertAudio.playClick();
            }}
          >
            {drivetrain.transmissionMode === 'auto' ? 'AUTO' : 'MANUAL (Q/E)'}
          </button>
          <button
            className={`pill-btn ${drivetrain.driveType === '4L' ? 'active' : ''}`}
            style={{ padding: '4px 10px', fontSize: 10 }}
            title="Transfer Case 2H/4H/4L (T)"
            onClick={() => {
              cycleDriveType();
              desertAudio.playClick();
            }}
          >
            {drivetrain.driveType}
          </button>
          <button
            className={`pill-btn ${drivetrain.drivingMode !== 'normal' ? 'active' : ''}`}
            style={{ padding: '4px 10px', fontSize: 10, textTransform: 'uppercase' }}
            title="Driving Mode (V)"
            onClick={() => {
              cycleDrivingMode();
              desertAudio.playClick();
            }}
          >
            {drivetrain.drivingMode}
          </button>
          {(
            [
              ['center', 'C-LOCK', '1'],
              ['rear', 'R-LOCK', '2'],
              ['front', 'F-LOCK', '3'],
            ] as const
          ).map(([k, lbl, key]) => (
            <button
              key={k}
              className={`pill-btn ${drivetrain.diffLocks[k] ? 'active' : ''}`}
              style={{ padding: '4px 8px', fontSize: 9.5 }}
              title={`Toggle ${lbl} (${key})`}
              onClick={() => {
                toggleDiffLock(k);
                desertAudio.playClick();
              }}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="tacho-card">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', minWidth: 132 }}>
            <div className="speed-block">
              <div className="speed-value">{telemetry.speedKmh}</div>
              <div className="speed-unit">KM/H</div>
            </div>
            {/* RPM Bar with visual redline zone */}
            <div className="rpm-bar-wrap" style={{ position: 'relative' }}>
              <div
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 0,
                  bottom: 0,
                  width: '14%',
                  background: 'rgba(239, 68, 68, 0.35)',
                }}
              />
              <div
                className="rpm-bar-fill"
                style={{
                  width: `${Math.min(100, Math.max(4, (telemetry.rpm / telemetry.redlineRpm) * 100))}%`,
                }}
              />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                width: '100%',
                fontFamily: 'var(--font-mono)',
                fontSize: 9.5,
                color: telemetry.rpm >= telemetry.redlineRpm * 0.92 ? '#ef4444' : 'rgba(255,255,255,0.62)',
                marginTop: 4,
                letterSpacing: '0.06em',
              }}
            >
              <span>{telemetry.rpm} RPM</span>
              <span style={{ color: '#38bdf8' }}>{telemetry.boostBar.toFixed(2)} BAR</span>
            </div>
          </div>

          <div
            className="gear-badge"
            style={{
              borderColor: telemetry.shifting ? '#fbbf24' : undefined,
              transform: telemetry.shifting ? 'scale(1.06)' : 'scale(1)',
              transition: 'transform 0.08s ease',
            }}
          >
            <div className="gear-value">{telemetry.gear}</div>
            <div className="gear-label">8-SPD</div>
          </div>
        </div>
      </div>
    </>
  );
};
