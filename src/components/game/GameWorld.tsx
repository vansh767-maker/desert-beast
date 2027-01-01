import React, { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Physics, RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { SkyAndLighting } from './SkyAndLighting';
import { DesertTerrain } from './DesertTerrain';
import { DesertProps } from './DesertProps';
import { VehicleController } from './VehicleController';
import { CameraRig } from './CameraRig';
import { WindSandParticles, TireDustClouds, ImpactSparks, GranularSandParticles } from './Particles';
import { TireTracks } from './TireTracks';
import { DetachedDebris } from './DetachedDebris';
import { RallyCourse3D } from './RallyCourse3D';
import { useGameStore } from '../../game/store';
import { desertAudio } from '../../game/audio';

// Monitors FPS, frame time, draw calls, and scene mounts without causing React re-renders per frame
const RenderHealthMonitor: React.FC = () => {
  const { gl } = useThree();
  const accumRef = useRef({ frames: 0, elapsed: 0, maxDt: 0 });

  useEffect(() => {
    const prevCount = useGameStore.getState().diagnostics.sceneMountCount;
    useGameStore.getState().updateDiagnostics({ sceneMountCount: prevCount + 1 });
    useGameStore.getState().logRenderEvent('Scene mounted');
    return () => {
      useGameStore.getState().logRenderEvent('Scene unmounted');
    };
  }, []);

  useFrame((_, rawDelta) => {
    const st = useGameStore.getState();
    if (!st.showDiagnostics) return;
    const acc = accumRef.current;
    acc.frames++;
    acc.elapsed += rawDelta;
    if (rawDelta > acc.maxDt) acc.maxDt = rawDelta;

    if (acc.elapsed >= 0.4) {
      const fps = Math.round(acc.frames / acc.elapsed);
      const frameTimeMs = Math.round((acc.elapsed / acc.frames) * 10000) / 10;
      st.updateDiagnostics({
        fps,
        frameTimeMs,
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
      });
      acc.frames = 0;
      acc.elapsed = 0;
      acc.maxDt = 0;
    }
  });

  return null;
};

export const GameWorld: React.FC = () => {
  const chassisRef = useRef<RapierRigidBody>(null);
  const settings = useGameStore((s) => s.settings);
  const mode = useGameStore((s) => s.mode);

  // Global keyboard controls for driving, camera, headlights, reset, pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      desertAudio.unlock();
      const store = useGameStore.getState();

      if (e.code === 'F3') {
        e.preventDefault();
        store.toggleDiagnostics();
        return;
      }

      if (e.code === 'Escape') {
        if (store.mode === 'playing') {
          store.setMode('paused');
          store.resetInput();
        } else if (store.mode === 'paused') {
          store.setMode('playing');
        } else if (store.mode === 'settings' || store.mode === 'about') {
          store.setMode(store.previousMode === 'paused' ? 'paused' : 'menu');
        }
        return;
      }

      if (store.mode !== 'playing') return;

      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          e.preventDefault();
          store.setInput({ forward: true });
          if (store.showControlsHint) store.setShowControlsHint(false);
          break;
        case 'KeyS':
        case 'ArrowDown':
          e.preventDefault();
          store.setInput({ backward: true });
          break;
        case 'KeyA':
        case 'ArrowLeft':
          e.preventDefault();
          store.setInput({ left: true });
          break;
        case 'KeyD':
        case 'ArrowRight':
          e.preventDefault();
          store.setInput({ right: true });
          break;
        case 'Space':
          e.preventDefault();
          store.setInput({ handbrake: true });
          break;
        case 'KeyC':
          store.cycleCamera();
          desertAudio.playClick();
          break;
        case 'KeyH':
          store.toggleHeadlights();
          desertAudio.playClick();
          break;
        case 'KeyR':
          store.triggerReset();
          desertAudio.playClick();
          break;
        case 'KeyM':
          store.toggleTransmissionMode();
          desertAudio.playClick();
          break;
        case 'KeyE':
          if (store.drivetrain.transmissionMode === 'manual') store.queueManualShift(1);
          break;
        case 'KeyQ':
          if (store.drivetrain.transmissionMode === 'manual') store.queueManualShift(-1);
          break;
        case 'KeyT':
          store.cycleDriveType();
          desertAudio.playClick();
          break;
        case 'KeyV':
          store.cycleDrivingMode();
          desertAudio.playClick();
          break;
        case 'Digit1':
          store.toggleDiffLock('center');
          desertAudio.playClick();
          break;
        case 'Digit2':
          store.toggleDiffLock('rear');
          desertAudio.playClick();
          break;
        case 'Digit3':
          store.toggleDiffLock('front');
          desertAudio.playClick();
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const store = useGameStore.getState();
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          store.setInput({ forward: false });
          break;
        case 'KeyS':
        case 'ArrowDown':
          store.setInput({ backward: false });
          break;
        case 'KeyA':
        case 'ArrowLeft':
          store.setInput({ left: false });
          break;
        case 'KeyD':
        case 'ArrowRight':
          store.setInput({ right: false });
          break;
        case 'Space':
          store.setInput({ handbrake: false });
          break;
      }
    };

    const onBlur = () => useGameStore.getState().resetInput();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Memoize Canvas props so React state changes (mode, HUD, damage) NEVER re-initialize WebGLRenderer
  const dpr = useMemo<[number, number]>(
    () =>
      settings.graphicsQuality === 'low'
        ? [0.85, 1]
        : settings.graphicsQuality === 'medium'
        ? [1, 1.5]
        : [1, 2],
    [settings.graphicsQuality]
  );

  const glConfig = useMemo(
    () => ({
      antialias: settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance' as const,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: settings.timeOfDay === 'golden' ? 0.9 : 0.88,
    }),
    [settings.graphicsQuality, settings.timeOfDay]
  );

  const cameraConfig = useMemo(
    () => ({ position: [0, 6, 12] as [number, number, number], fov: 56, near: 0.12, far: 3000 }),
    []
  );

  const handleCreated = useCallback(
    ({ gl }: { gl: THREE.WebGLRenderer }) => {
      const prevInit = useGameStore.getState().diagnostics.rendererInitCount;
      useGameStore.getState().updateDiagnostics({
        rendererInitCount: prevInit + 1,
        contextStatus: 'ok',
      });
      useGameStore.getState().logRenderEvent('WebGLRenderer initialized');

      const canvas = gl.domElement;
      canvas.addEventListener('webglcontextlost', (ev) => {
        ev.preventDefault();
        useGameStore.getState().updateDiagnostics({
          contextStatus: 'lost',
          lastError: 'webglcontextlost',
        });
        useGameStore.getState().logRenderEvent('ERROR: webglcontextlost');
      });
      canvas.addEventListener('webglcontextrestored', () => {
        useGameStore.getState().updateDiagnostics({
          contextStatus: 'restored',
          lastError: null,
        });
        useGameStore.getState().logRenderEvent('webglcontextrestored');
      });
    },
    []
  );

  const windCount =
    settings.graphicsQuality === 'low'
      ? 120
      : settings.graphicsQuality === 'medium'
      ? 240
      : settings.graphicsQuality === 'high'
      ? 340
      : 460;
  const dustCount =
    settings.graphicsQuality === 'low'
      ? 70
      : settings.graphicsQuality === 'medium'
      ? 150
      : settings.graphicsQuality === 'high'
      ? 220
      : 280;

  return (
    <Canvas
      shadows={settings.shadowQuality !== 'low'}
      dpr={dpr}
      camera={cameraConfig}
      gl={glConfig}
      onCreated={handleCreated}
    >
      <RenderHealthMonitor />
      <SkyAndLighting
        timeOfDay={settings.timeOfDay}
        shadowQuality={settings.shadowQuality}
        graphicsQuality={settings.graphicsQuality}
      />

      <Suspense fallback={null}>
        <Physics gravity={[0, -9.81, 0]} paused={mode === 'paused'}>
          <DesertTerrain quality={settings.graphicsQuality} />
          <DesertProps quality={settings.graphicsQuality} />
          <VehicleController chassisRef={chassisRef} />
          <DetachedDebris />
        </Physics>

        <WindSandParticles count={windCount} />
        <TireDustClouds maxParticles={dustCount} />
        <GranularSandParticles maxGrains={settings.graphicsQuality === 'low' ? 120 : 280} />
        <ImpactSparks />
        <TireTracks />
        <RallyCourse3D />
        <CameraRig chassisRef={chassisRef} />
      </Suspense>
    </Canvas>
  );
};
