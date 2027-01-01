import React from 'react';
import { useGameStore } from '../../game/store';

export const DevDiagnostics: React.FC = () => {
  const show = useGameStore((s) => s.showDiagnostics);
  const d = useGameStore((s) => s.diagnostics);
  const t = useGameStore((s) => s.telemetry);

  if (!show) return null;

  return (
    <div
      style={{
        position: 'absolute',
        top: 14,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 40,
        background: 'rgba(10, 12, 16, 0.88)',
        border: '1px solid rgba(245, 158, 11, 0.45)',
        borderRadius: 8,
        padding: '10px 14px',
        fontFamily: 'var(--font-mono)',
        fontSize: 10.5,
        color: '#e5e7eb',
        pointerEvents: 'none',
        minWidth: 340,
      }}
    >
      <div style={{ color: '#f59e0b', fontWeight: 700, marginBottom: 6 }}>
        DEV RENDER DIAGNOSTICS (F3 TO HIDE)
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px 16px' }}>
        <span>FPS / FRAME:</span>
        <span>
          {d.fps} fps ({d.frameTimeMs} ms)
        </span>
        <span>WEBGL CONTEXT:</span>
        <span style={{ color: d.contextStatus === 'lost' ? '#ef4444' : '#22c55e' }}>
          {d.contextStatus.toUpperCase()}
        </span>
        <span>RENDERER INITS:</span>
        <span>{d.rendererInitCount}</span>
        <span>SCENE MOUNTS:</span>
        <span>{d.sceneMountCount}</span>
        <span>DRAW CALLS / TRIS:</span>
        <span>
          {d.drawCalls} / {(d.triangles / 1000).toFixed(1)}k
        </span>
        <span>GPU GEOM / TEX:</span>
        <span>
          {d.geometries} / {d.textures}
        </span>
        <span>TRACK SAMPLES:</span>
        <span>{d.trackSamples.join(' / ')}</span>
      </div>
      <div style={{ marginTop: 6, borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 4, fontSize: 9.5 }}>
        {(['FL', 'FR', 'RL', 'RR'] as const).map((lbl, i) => {
          const [wx, wy, wz] = t.wheelContacts[i];
          return (
            <div key={lbl} style={{ display: 'flex', justifyContent: 'space-between', color: t.wheelGrounded[i] ? '#86efac' : '#fca5a5' }}>
              <span>{lbl} [{t.wheelGrounded[i] ? 'GND' : 'AIR'}]</span>
              <span>({wx.toFixed(1)}, {wy.toFixed(1)}, {wz.toFixed(1)})</span>
            </div>
          );
        })}
      </div>
      {d.lastError && (
        <div style={{ color: '#ef4444', marginTop: 6 }}>LAST ERROR: {d.lastError}</div>
      )}
      {d.events.length > 0 && (
        <div style={{ marginTop: 6, borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 4 }}>
          {d.events.slice(0, 4).map((ev, i) => (
            <div key={i} style={{ color: 'rgba(255,255,255,0.65)', fontSize: 9.5 }}>
              {ev}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
