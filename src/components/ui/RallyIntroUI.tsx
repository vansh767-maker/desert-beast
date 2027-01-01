import React from 'react';
import { Flag, Play, ArrowLeft } from 'lucide-react';
import { useGameStore, formatTimer } from '../../game/store';
import { VEHICLES } from '../../game/vehicles';
import { desertAudio } from '../../game/audio';

export const RallyIntroUI: React.FC = () => {
  const setMode = useGameStore((s) => s.setMode);
  const startRally = useGameStore((s) => s.startRally);
  const selectedVehicleId = useGameStore((s) => s.selectedVehicleId);
  const setSelectedVehicle = useGameStore((s) => s.setSelectedVehicle);
  const bestTime = useGameStore((s) => s.rally.bestTime);

  return (
    <div className="modal-backdrop">
      <div className="panel-card" style={{ width: 'min(620px, 100%)' }}>
        <div className="panel-header">
          <div>
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                letterSpacing: '0.18em',
                color: 'var(--accent)',
                marginBottom: 4,
              }}
            >
              OFF-ROAD CHAMPIONSHIP CIRCUIT
            </div>
            <div className="panel-title">DUNE BASIN RALLY</div>
          </div>
          <button
            className="pill-btn"
            onClick={() => {
              desertAudio.playClick();
              setMode('menu');
            }}
          >
            <ArrowLeft size={15} />
            Back
          </button>
        </div>

        <p style={{ fontSize: 13.5, lineHeight: 1.55, color: 'rgba(255,255,255,0.78)' }}>
          12 sequential checkpoints across 7 desert stages: Starting Valley, Dune Slalom, The Climb,
          Crest Jump, Rocky Passage, Open Sand Basin, and Final Descent. Missing a gate or recovering
          incurs a +5.0s penalty.
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 10,
            marginTop: 14,
            padding: '10px 12px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.1)',
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
          }}
        >
          <div>
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9 }}>CHECKPOINTS</div>
            <div>12 GATES + FINISH</div>
          </div>
          <div>
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9 }}>RECOVERY PENALTY</div>
            <div>+5.0s PER RESET</div>
          </div>
          <div>
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9 }}>PERSONAL BEST</div>
            <div style={{ color: 'var(--accent)' }}>
              {bestTime !== null ? formatTimer(bestTime) : '--:--.-'}
            </div>
          </div>
        </div>

        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            letterSpacing: '0.16em',
            color: 'rgba(255,255,255,0.6)',
            marginTop: 18,
            marginBottom: 8,
          }}
        >
          SELECT RALLY VEHICLE
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {VEHICLES.map((v) => {
            const active = v.id === selectedVehicleId;
            return (
              <button
                key={v.id}
                onClick={() => {
                  desertAudio.playClick();
                  setSelectedVehicle(v.id);
                }}
                style={{
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: active ? '1px solid var(--accent)' : '1px solid rgba(255,255,255,0.1)',
                  background: active ? 'rgba(245, 158, 11, 0.18)' : 'rgba(255,255,255,0.03)',
                }}
              >
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 18,
                    fontWeight: 800,
                    fontStyle: 'italic',
                  }}
                >
                  {v.name}
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 9,
                    color: 'rgba(255,255,255,0.55)',
                    marginTop: 2,
                  }}
                >
                  {v.powerHp} HP • {v.topSpeedKmh} KM/H
                </div>
              </button>
            );
          })}
        </div>

        <button
          className="btn-play"
          style={{ width: '100%', marginTop: 20, justifyContent: 'center', gap: 10 }}
          onClick={() => {
            desertAudio.unlock();
            desertAudio.playClick();
            startRally();
          }}
        >
          <Flag size={20} />
          START RALLY
          <Play size={18} fill="currentColor" />
        </button>
      </div>
    </div>
  );
};
