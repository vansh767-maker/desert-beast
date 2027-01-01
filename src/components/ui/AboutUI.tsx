import React from 'react';
import { X } from 'lucide-react';
import { useGameStore } from '../../game/store';
import { desertAudio } from '../../game/audio';

export const AboutUI: React.FC = () => {
  const setMode = useGameStore((s) => s.setMode);

  const close = () => {
    desertAudio.playClick();
    setMode('menu');
  };

  return (
    <div className="modal-backdrop">
      <div className="panel-card">
        <div className="panel-header">
          <div className="panel-title">About Desert Beast</div>
          <button className="hud-icon-btn" onClick={close} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <p style={{ fontSize: 14, lineHeight: 1.65, color: 'rgba(255,255,255,0.82)' }}>
          <strong>DESERT BEAST</strong> is a browser-native 3D off-road driving simulator inspired by
          Dakar Desert Rally, Forza Horizon, and BeamNG.drive. Explore an expansive procedural dune
          basin with real-time 4-wheel raycast suspension, dynamic drifting, abandoned desert outposts,
          and synthesized Web Audio engine acoustics—all with zero downloads.
        </p>

        <div style={{ marginTop: 20 }}>
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              letterSpacing: '0.16em',
              color: 'var(--accent)',
              marginBottom: 10,
            }}
          >
            CONTROLS
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'auto 1fr',
              gap: '8px 16px',
              fontSize: 13,
              alignItems: 'center',
            }}
          >
            <span className="kbd">W / ↑</span><span>Accelerate</span>
            <span className="kbd">S / ↓</span><span>Brake / Reverse</span>
            <span className="kbd">A / D / ← / →</span><span>Speed-dependent steering</span>
            <span className="kbd">SPACE</span><span>Handbrake drift</span>
            <span className="kbd">C</span><span>Switch camera (Chase / Cockpit / Cinematic)</span>
            <span className="kbd">H</span><span>Toggle headlights & roof LED bar</span>
            <span className="kbd">R</span><span>Reset / right rolled vehicle</span>
            <span className="kbd">ESC</span><span>Pause menu</span>
          </div>
        </div>

        <div
          style={{
            marginTop: 22,
            paddingTop: 14,
            borderTop: '1px solid rgba(255,255,255,0.1)',
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            color: 'rgba(255,255,255,0.55)',
          }}
        >
          Built with React • Vite • Three.js • React Three Fiber • Drei • Rapier Physics • Web Audio API
        </div>
      </div>
    </div>
  );
};
