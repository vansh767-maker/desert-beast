import React from 'react';
import { X } from 'lucide-react';
import { GraphicsQuality, useGameStore } from '../../game/store';
import { desertAudio } from '../../game/audio';

const QUALITY_OPTIONS: GraphicsQuality[] = ['low', 'medium', 'high', 'ultra'];

export const SettingsUI: React.FC = () => {
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const updateAudio = useGameStore((s) => s.updateAudio);
  const resetAudio = useGameStore((s) => s.resetAudio);
  const previousMode = useGameStore((s) => s.previousMode);
  const setMode = useGameStore((s) => s.setMode);
  const a = settings.audio;

  const close = () => {
    desertAudio.playClick();
    setMode(previousMode === 'paused' ? 'paused' : 'menu');
  };

  return (
    <div className="modal-backdrop">
      <div className="panel-card">
        <div className="panel-header">
          <div className="panel-title">Settings</div>
          <button className="hud-icon-btn" onClick={close} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Graphics Quality</div>
            <div className="setting-desc">Adjusts resolution, props density, and dust particles</div>
          </div>
          <div className="seg-group">
            {QUALITY_OPTIONS.map((q) => (
              <button
                key={q}
                className={`seg-btn ${settings.graphicsQuality === q ? 'active' : ''}`}
                onClick={() => updateSettings({ graphicsQuality: q })}
              >
                {q.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Shadow Quality</div>
            <div className="setting-desc">Dynamic sun shadow map detail</div>
          </div>
          <div className="seg-group">
            {QUALITY_OPTIONS.map((q) => (
              <button
                key={q}
                className={`seg-btn ${settings.shadowQuality === q ? 'active' : ''}`}
                onClick={() => updateSettings({ shadowQuality: q })}
              >
                {q.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Lighting Preset</div>
            <div className="setting-desc">Choose desert atmosphere and sun angle</div>
          </div>
          <div className="seg-group">
            <button
              className={`seg-btn ${settings.timeOfDay === 'golden' ? 'active' : ''}`}
              onClick={() => updateSettings({ timeOfDay: 'golden' })}
            >
              Golden Hour
            </button>
            <button
              className={`seg-btn ${settings.timeOfDay === 'day' ? 'active' : ''}`}
              onClick={() => updateSettings({ timeOfDay: 'day' })}
            >
              Daytime
            </button>
          </div>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Master Audio ({a.muted ? 'MUTED' : `${Math.round(a.master * 100)}%`})</div>
            <div className="setting-desc">Independent mixer saved automatically</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className={`pill-btn ${a.muted ? 'active' : ''}`}
              onClick={() => updateAudio({ muted: !a.muted })}
            >
              {a.muted ? 'UNMUTE' : 'MUTE'}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={a.master}
              onChange={(e) => updateAudio({ master: parseFloat(e.target.value) })}
            />
          </div>
        </div>

        {(
          [
            ['engine', 'Engine Volume', 'Combustion rumble & RPM tone'],
            ['exhaustTurbo', 'Exhaust & Turbo', 'Exhaust note, turbo spool & shifts'],
            ['tiresSand', 'Tires & Sand', 'Surface rolling & sand displacement'],
            ['impacts', 'Suspension & Impacts', 'Landings, collisions & glass'],
            ['environment', 'Environment', 'Desert wind ambience'],
          ] as const
        ).map(([key, label, desc]) => (
          <div key={key} className="setting-row">
            <div>
              <div className="setting-label">{label} ({Math.round(a[key] * 100)}%)</div>
              <div className="setting-desc">{desc}</div>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={a[key]}
              onChange={(e) => updateAudio({ [key]: parseFloat(e.target.value) })}
            />
          </div>
        ))}

        <div className="setting-row">
          <div>
            <div className="setting-label">Camera-Dependent Audio</div>
            <div className="setting-desc">Enclosed cabin acoustics in cockpit view</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className={`pill-btn ${a.cameraAudio ? 'active' : ''}`}
              onClick={() => updateAudio({ cameraAudio: !a.cameraAudio })}
            >
              {a.cameraAudio ? 'ON' : 'OFF'}
            </button>
            <button className="pill-btn" onClick={resetAudio}>
              RESET
            </button>
          </div>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Camera Distance ({settings.cameraDistance.toFixed(1)}×)</div>
            <div className="setting-desc">Follow distance in chase and cinematic views</div>
          </div>
          <input
            type="range"
            min={0.8}
            max={1.4}
            step={0.05}
            value={settings.cameraDistance}
            onChange={(e) => updateSettings({ cameraDistance: parseFloat(e.target.value) })}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Mouse Sensitivity ({settings.mouseSensitivity.toFixed(1)})</div>
            <div className="setting-desc">Orbit control sensitivity in Garage showroom</div>
          </div>
          <input
            type="range"
            min={0.5}
            max={2.0}
            step={0.1}
            value={settings.mouseSensitivity}
            onChange={(e) => updateSettings({ mouseSensitivity: parseFloat(e.target.value) })}
          />
        </div>

        <div className="setting-row" style={{ borderBottom: 'none' }}>
          <div>
            <div className="setting-label">On-Screen Touch Controls</div>
            <div className="setting-desc">Show mobile steering and pedal buttons</div>
          </div>
          <button
            className={`pill-btn ${settings.showTouchControls ? 'active' : ''}`}
            onClick={() => updateSettings({ showTouchControls: !settings.showTouchControls })}
          >
            {settings.showTouchControls ? 'ON' : 'OFF'}
          </button>
        </div>

        <button
          className="btn-play"
          style={{ width: '100%', marginTop: 18, justifyContent: 'center' }}
          onClick={close}
        >
          DONE
        </button>
      </div>
    </div>
  );
};
