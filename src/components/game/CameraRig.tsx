import React, { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { useGameStore } from '../../game/store';
import { getTerrainHeight } from '../../game/terrain';

interface CameraRigProps {
  chassisRef: React.RefObject<RapierRigidBody>;
}

const lastImpactAgeMs = () => {
  const imp = useGameStore.getState().lastImpact;
  return imp ? Date.now() - imp.time : 9999;
};

export const CameraRig: React.FC<CameraRigProps> = ({ chassisRef }) => {
  const { camera } = useThree();
  const smoothPos = useRef(new THREE.Vector3(0, 6, 12));
  const smoothLook = useRef(new THREE.Vector3(0, 1, 0));
  const initialized = useRef(false);

  const scratch = useMemo(
    () => ({
      pos: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      fwd: new THREE.Vector3(),
      up: new THREE.Vector3(),
      desiredPos: new THREE.Vector3(),
      desiredLook: new THREE.Vector3(),
      vel: new THREE.Vector3(),
    }),
    []
  );

  useFrame((state, rawDelta) => {
    const body = chassisRef.current;
    if (!body) return;
    const dt = Math.min(rawDelta, 0.05);
    const { mode, cameraMode, settings } = useGameStore.getState();

    const t = body.translation();
    const r = body.rotation();
    const v = body.linvel();
    scratch.pos.set(t.x, t.y, t.z);
    scratch.quat.set(r.x, r.y, r.z, r.w);
    scratch.fwd.set(0, 0, -1).applyQuaternion(scratch.quat).normalize();
    scratch.up.set(0, 1, 0).applyQuaternion(scratch.quat).normalize();
    scratch.vel.set(v.x, v.y, v.z);

    const speedMs = scratch.vel.length();
    const persp = camera as THREE.PerspectiveCamera;

    // Hero sweeping orbit on the live Main Menu screen
    if (mode === 'menu' || mode === 'about' || mode === 'settings') {
      const angle = state.clock.elapsedTime * 0.14 + 0.65;
      const radius = 10.2;
      scratch.desiredPos.set(
        scratch.pos.x + Math.sin(angle) * radius,
        scratch.pos.y + 3.1 + Math.sin(angle * 0.6) * 0.6,
        scratch.pos.z + Math.cos(angle) * radius
      );
      const minH = getTerrainHeight(scratch.desiredPos.x, scratch.desiredPos.z) + 1.8;
      if (scratch.desiredPos.y < minH) scratch.desiredPos.y = minH;

      scratch.desiredLook.set(scratch.pos.x, scratch.pos.y + 0.9, scratch.pos.z - 0.5);
      smoothPos.current.lerp(scratch.desiredPos, Math.min(1, dt * 3));
      smoothLook.current.lerp(scratch.desiredLook, Math.min(1, dt * 4));
      camera.position.copy(smoothPos.current);
      camera.lookAt(smoothLook.current);
      if (persp.isPerspectiveCamera) {
        persp.fov = THREE.MathUtils.lerp(persp.fov, 48, dt * 3);
        persp.updateProjectionMatrix();
      }
      initialized.current = true;
      return;
    }

    if (cameraMode === 'cockpit') {
      // Driver eye position inside SUV cabin looking past hood & steering wheel
      scratch.desiredPos
        .set(-0.4, 1.18, -0.02)
        .applyQuaternion(scratch.quat)
        .add(scratch.pos);
      scratch.desiredLook
        .set(-0.35, 1.04, -10.5)
        .applyQuaternion(scratch.quat)
        .add(scratch.pos);

      camera.position.copy(scratch.desiredPos);
      camera.lookAt(scratch.desiredLook);
      if (persp.isPerspectiveCamera) {
        const targetFov = 68 + Math.min(10, speedMs * 0.25);
        persp.fov = THREE.MathUtils.lerp(persp.fov, targetFov, dt * 5);
        persp.updateProjectionMatrix();
      }
      return;
    }

    if (cameraMode === 'cinematic') {
      // Dramatic low-angle sweeping tracking camera
      const angle = state.clock.elapsedTime * 0.42;
      const dist = 9.2 * settings.cameraDistance;
      scratch.desiredPos.set(
        scratch.pos.x + Math.sin(angle) * dist,
        scratch.pos.y + 2.2 + Math.sin(angle * 1.4) * 1.1,
        scratch.pos.z + Math.cos(angle) * dist
      );
      const groundH = getTerrainHeight(scratch.desiredPos.x, scratch.desiredPos.z) + 1.5;
      if (scratch.desiredPos.y < groundH) scratch.desiredPos.y = groundH;

      scratch.desiredLook.set(scratch.pos.x, scratch.pos.y + 0.65, scratch.pos.z);
      smoothPos.current.lerp(scratch.desiredPos, Math.min(1, dt * 4.5));
      smoothLook.current.lerp(scratch.desiredLook, Math.min(1, dt * 7));
      camera.position.copy(smoothPos.current);
      camera.lookAt(smoothLook.current);
      if (persp.isPerspectiveCamera) {
        persp.fov = THREE.MathUtils.lerp(persp.fov, 54, dt * 4);
        persp.updateProjectionMatrix();
      }
      return;
    }

    // Default: Third-person Chase Camera with smooth damping, suspension feel & terrain clearance
    const distScale = settings.cameraDistance;
    const chaseDist = 8.1 * distScale;
    const chaseHeight = 3.25 * distScale;

    // Flatten forward vector on XZ so camera glides smoothly over dune crests
    const flatFwd = scratch.fwd.clone();
    flatFwd.y = THREE.MathUtils.clamp(flatFwd.y, -0.22, 0.22);
    flatFwd.normalize();

    scratch.desiredPos
      .copy(scratch.pos)
      .addScaledVector(flatFwd, -chaseDist);
    scratch.desiredPos.y += chaseHeight;

    // Subtle suspension-coupled vertical offset & gentle bump feel on rough dunes
    const { telemetry } = useGameStore.getState();
    const avgComp =
      (telemetry.wheelCompression[0] +
        telemetry.wheelCompression[1] +
        telemetry.wheelCompression[2] +
        telemetry.wheelCompression[3]) *
      0.25;
    scratch.desiredPos.y -= (avgComp - 0.35) * 0.28;

    // Subtle high-speed, rough-terrain & impact camera shake
    const impactAge = lastImpactAgeMs();
    const impactShake =
      impactAge < 420 ? (1 - impactAge / 420) * (useGameStore.getState().lastImpact?.severity ?? 0) * 0.34 : 0;

    if ((speedMs > 9 && telemetry.onGround) || impactShake > 0.001) {
      const shake =
        (speedMs > 9 && telemetry.onGround
          ? Math.min(0.065, (speedMs - 9) * 0.0018 + (avgComp > 0.65 ? 0.025 : 0))
          : 0) + impactShake;
      scratch.desiredPos.x += Math.sin(state.clock.elapsedTime * 38) * shake;
      scratch.desiredPos.y += Math.cos(state.clock.elapsedTime * 47) * shake;
    }

    // Never clip below desert dunes
    const minCamY = getTerrainHeight(scratch.desiredPos.x, scratch.desiredPos.z) + 1.45;
    if (scratch.desiredPos.y < minCamY) {
      scratch.desiredPos.y = minCamY;
    }

    scratch.desiredLook
      .copy(scratch.pos)
      .addScaledVector(flatFwd, 5.6);
    scratch.desiredLook.y += 1.1;

    if (!initialized.current) {
      smoothPos.current.copy(scratch.desiredPos);
      smoothLook.current.copy(scratch.desiredLook);
      initialized.current = true;
    } else {
      smoothPos.current.lerp(scratch.desiredPos, Math.min(1, dt * 6.5));
      smoothLook.current.lerp(scratch.desiredLook, Math.min(1, dt * 9.5));
    }

    camera.position.copy(smoothPos.current);
    camera.lookAt(smoothLook.current);

    if (persp.isPerspectiveCamera) {
      const targetFov = 58 + Math.min(14, speedMs * 0.36);
      persp.fov = THREE.MathUtils.lerp(persp.fov, targetFov, dt * 4.5);
      persp.updateProjectionMatrix();
    }
  });

  return null;
};
