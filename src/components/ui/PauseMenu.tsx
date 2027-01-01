import React from 'react';
import { Play, RotateCcw, Sliders, Home, Wrench, Compass } from 'lucide-react';
import { useGameStore } from '../../game/store';
import { desertAudio } from '../../game/audio';

export const PauseMenu: React.FC = () => {
  const setMode = useGameStore((s) => s.setMode);
  const triggerReset = useGameStore((s) => s.triggerReset);
  const rallyActive = useGameStore((s) => s.rally.active);
  const exitRally = useGameStore((s) => s.exitRally);

  return (
    <div className="modal-backdrop">
      <div className="panel-card" style={{ width: 'min(400px, 100%)', textAlign: 'center' }}>
        <div
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 44,
            fontWeight: 800,
            fontStyle: 'italic',
            letterSpacing: '0.06em',
            marginBottom: 20,
          }}
        >
          PAUSED
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            className="btn-play"
            style={{ justifyContent: 'center', gap: 10 }}
            onClick={() => {
              desertAudio.playClick();
              setMode('playing');
            }}
          >
            <Play size={20} fill="currentColor" />
            RESUME
          </button>

          <button
            className="btn-menu"
            style={{ justifyContent: 'center', gap: 10 }}
            onClick={() => {
              desertAudio.playClick();
              triggerReset();
              setMode('playing');
            }}
          >
            <RotateCcw size={17} />
            RESET VEHICLE
          </button>

          <button
            className="btn-menu"
            style={{ justifyContent: 'center', gap: 10 }}
            onClick={() => {
              desertAudio.playClick();
              setMode('garage');
            }}
          >
            <Wrench size={17} />
            GARAGE
          </button>

          <button
            className="btn-menu"
            style={{ justifyContent: 'center', gap: 10 }}
            onClick={() => {
              desertAudio.playClick();
              setMode('settings');
            }}
          >
            <Sliders size={17} />
            SETTINGS
          </button>

          {rallyActive && (
            <button
              className="btn-menu"
              style={{ justifyContent: 'center', gap: 10 }}
              onClick={() => {
                desertAudio.playClick();
                exitRally();
              }}
            >
              <Compass size={17} />
              EXIT TO FREE ROAM
            </button>
          )}

          <button
            className="btn-menu"
            style={{ justifyContent: 'center', gap: 10 }}
            onClick={() => {
              desertAudio.playClick();
              setMode('menu');
            }}
          >
            <Home size={17} />
            MAIN MENU
          </button>
        </div>
      </div>
    </div>
  );
};
