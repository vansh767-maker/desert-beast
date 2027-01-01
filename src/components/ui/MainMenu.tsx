import React from 'react';
import { Play, Wrench, Sliders, Info, Sun, Sunset, ChevronRight, Flag, Zap } from 'lucide-react';
import { useGameStore } from '../../game/store';
import { desertAudio } from '../../game/audio';

export const MainMenu: React.FC = () => {
  const setMode = useGameStore((s) => s.setMode);
  const exitRally = useGameStore((s) => s.exitRally);
  const timeOfDay = useGameStore((s) => s.settings.timeOfDay);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const setShowControlsHint = useGameStore((s) => s.setShowControlsHint);

  const handlePlay = () => {
    desertAudio.unlock();
    desertAudio.playClick();
    setShowControlsHint(true);
    exitRally();
  };

  const handleRally = () => {
    desertAudio.unlock();
    desertAudio.playClick();
    setMode('rally_intro');
  };

  return (
    <div className="menu-overlay">
      <div className="menu-top-bar">
        <div className="menu-badge">
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#f59e0b' }} />
          OPEN-WORLD 4×4 SIMULATOR
        </div>

        <button
          className={`pill-btn ${timeOfDay === 'golden' ? 'active' : ''}`}
          onClick={() => {
            desertAudio.unlock();
            desertAudio.playClick();
            updateSettings({ timeOfDay: timeOfDay === 'golden' ? 'day' : 'golden' });
          }}
        >
          {timeOfDay === 'golden' ? <Sunset size={15} /> : <Sun size={15} />}
          {timeOfDay === 'golden' ? 'Golden Hour' : 'Daytime'}
        </button>
      </div>

      <div className="menu-hero">
        <div className="menu-kicker">WEBGL • RAPIER PHYSICS</div>
        <h1 className="menu-title">
          DESERT
          <span>BEAST</span>
        </h1>
        <p className="menu-subtitle">
          Carve across endless wind-sculpted sand dunes in a custom twin-turbo 4×4 SUV.
          Real suspension travel, dune drifting, and dynamic desert atmosphere directly in your browser.
        </p>

        <div className="menu-actions">
          <button className="btn-play" onClick={handlePlay}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              <Play size={22} fill="currentColor" />
              FREE ROAM
            </span>
            <ChevronRight size={22} />
          </button>

          <button className="btn-menu" style={{ borderColor: 'rgba(245, 158, 11, 0.55)' }} onClick={handleRally}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: '#fde68a' }}>
              <Flag size={18} />
              DUNE RALLY
            </span>
            <ChevronRight size={18} />
          </button>

          <button
            className="btn-menu"
            style={{ borderColor: 'rgba(234, 88, 12, 0.55)' }}
            onClick={() => {
              desertAudio.unlock();
              desertAudio.playClick();
              setMode('challenge_intro');
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: '#fdba74' }}>
              <Zap size={18} />
              EXTREME CHALLENGE
            </span>
            <ChevronRight size={18} />
          </button>

          <button
            className="btn-menu"
            onClick={() => {
              desertAudio.unlock();
              desertAudio.playClick();
              setMode('garage');
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              <Wrench size={18} />
              GARAGE
            </span>
            <ChevronRight size={18} />
          </button>

          <button
            className="btn-menu"
            onClick={() => {
              desertAudio.unlock();
              desertAudio.playClick();
              setMode('settings');
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              <Sliders size={18} />
              SETTINGS
            </span>
            <ChevronRight size={18} />
          </button>

          <button
            className="btn-menu"
            onClick={() => {
              desertAudio.unlock();
              desertAudio.playClick();
              setMode('about');
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              <Info size={18} />
              ABOUT
            </span>
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="menu-footer">
        <div>WASD / ARROWS TO DRIVE • SPACE HANDBRAKE • C CAMERA • R RESET</div>
        <div>THREE.JS + RAPIER 3D</div>
      </div>
    </div>
  );
};
