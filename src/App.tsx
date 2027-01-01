import React from 'react';
import { GameWorld } from './components/game/GameWorld';
import { GarageScene } from './components/game/GarageScene';
import { MainMenu } from './components/ui/MainMenu';
import { HUD } from './components/ui/HUD';
import { TouchControls } from './components/ui/TouchControls';
import { GarageUI } from './components/ui/GarageUI';
import { SettingsUI } from './components/ui/SettingsUI';
import { AboutUI } from './components/ui/AboutUI';
import { PauseMenu } from './components/ui/PauseMenu';
import { RallyIntroUI } from './components/ui/RallyIntroUI';
import { RallyResultsUI } from './components/ui/RallyResultsUI';
import { ChallengeIntroUI } from './components/ui/ChallengeIntroUI';
import { ChallengeResultsUI } from './components/ui/ChallengeResultsUI';
import { DevDiagnostics } from './components/ui/DevDiagnostics';
import { useGameStore } from './game/store';

export function App() {
  const mode = useGameStore((s) => s.mode);

  return (
    <div className="app-root">
      {/* 3D Viewport Layer */}
      <div className="canvas-layer">
        {mode === 'garage' ? <GarageScene /> : <GameWorld />}
      </div>

      {/* UI Overlay Layer */}
      <div className="ui-layer">
        {mode === 'menu' && <MainMenu />}
        {mode === 'rally_intro' && <RallyIntroUI />}
        {mode === 'rally_results' && <RallyResultsUI />}
        {mode === 'challenge_intro' && <ChallengeIntroUI />}
        {mode === 'challenge_results' && <ChallengeResultsUI />}
        {mode === 'playing' && (
          <>
            <HUD />
            <TouchControls />
          </>
        )}
        {mode === 'garage' && <GarageUI />}
        {mode === 'settings' && <SettingsUI />}
        {mode === 'about' && <AboutUI />}
        {mode === 'paused' && <PauseMenu />}
        <DevDiagnostics />
      </div>
    </div>
  );
}

export default App;
