import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CuboidCollider, RapierRigidBody, useRapier } from '@react-three/rapier';
import * as THREE from 'three';
import { OffroadVehicle, WheelPivotRig, WheelRefs } from './OffroadVehicle';
import { useGameStore } from '../../game/store';
import { VEHICLES } from '../../game/vehicles';
import { getTerrainHeight, getTerrainNormal } from '../../game/terrain';
import { dynamicSand } from '../../game/dynamicSand';
import { RALLY_CHECKPOINTS } from '../../game/rallyCourse';
import { getChallengeSpawn } from '../../game/extremeChallenges';
import {
  DRIVING_MODE_CONFIG,
  evaluateEngineTorqueNm,
  getGearRatio,
} from '../../game/powertrain';
import { desertAudio } from '../../game/audio';

interface VehicleControllerProps {
  chassisRef: React.RefObject<RapierRigidBody>;
}

const GEAR_SPEEDS = [0, 28, 52, 82, 114, 146, 195];

export const VehicleController: React.FC<VehicleControllerProps> = ({ chassisRef }) => {
  const { rapier, world } = useRapier();
  const selectedVehicleId = useGameStore((s) => s.selectedVehicleId);
  const vehicleColor = useGameStore((s) => s.vehicleColor);
  const headlightsOn = useGameStore((s) => s.headlightsOn);
  const resetCounter = useGameStore((s) => s.resetCounter);

  const spec = useMemo(
    () => VEHICLES.find((v) => v.id === selectedVehicleId) ?? VEHICLES[0],
    [selectedVehicleId]
  );

  const wheelLocalPositions = useMemo<[number, number, number][]>(
    () => [
      [-spec.trackHalf, -0.02, spec.frontAxleZ], // FL
      [spec.trackHalf, -0.02, spec.frontAxleZ],  // FR
      [-spec.trackHalf, -0.02, spec.rearAxleZ],  // RL
      [spec.trackHalf, -0.02, spec.rearAxleZ],   // RR
    ],
    [spec.trackHalf, spec.frontAxleZ, spec.rearAxleZ]
  );

  // Refs for wheels, shocks, control arms, and cockpit steering wheel
  const flRef = useRef<THREE.Group>(null);
  const frRef = useRef<THREE.Group>(null);
  const rlRef = useRef<THREE.Group>(null);
  const rrRef = useRef<THREE.Group>(null);
  const flSpinRef = useRef<THREE.Group>(null);
  const frSpinRef = useRef<THREE.Group>(null);
  const rlSpinRef = useRef<THREE.Group>(null);
  const rrSpinRef = useRef<THREE.Group>(null);
  const flShockRef = useRef<THREE.Group>(null);
  const frShockRef = useRef<THREE.Group>(null);
  const rlShockRef = useRef<THREE.Group>(null);
  const rrShockRef = useRef<THREE.Group>(null);
  const flArmRef = useRef<THREE.Group>(null);
  const frArmRef = useRef<THREE.Group>(null);
  const rlArmRef = useRef<THREE.Group>(null);
  const rrArmRef = useRef<THREE.Group>(null);
  const steeringWheelRef = useRef<THREE.Group>(null);

  const wheelRefs: WheelRefs = useMemo(
    () => ({
      fl: flRef,
      fr: frRef,
      rl: rlRef,
      rr: rrRef,
      flSpin: flSpinRef,
      frSpin: frSpinRef,
      rlSpin: rlSpinRef,
      rrSpin: rrSpinRef,
      flShock: flShockRef,
      frShock: frShockRef,
      rlShock: rlShockRef,
      rrShock: rrShockRef,
      flArm: flArmRef,
      frArm: frArmRef,
      rlArm: rlArmRef,
      rrArm: rrArmRef,
      steeringWheel: steeringWheelRef,
    }),
    []
  );

  const [lightsState, setLightsState] = useState({ braking: false, reversing: false });

  // Live GLB wheel pivot rigs (FL, FR, RL, RR) populated by OffroadVehicle after splitting
  const wheelRigsRef = useRef<(WheelPivotRig | null)[]>([null, null, null, null]);
  const handleWheelsReady = useCallback((rigs: (WheelPivotRig | null)[]) => {
    wheelRigsRef.current = rigs;
  }, []);

  // High-frequency mutable physics state (zero React re-renders per physics step)
  const stateRef = useRef({
    steerAngle: 0,
    wheelSpin: 0,
    prevCompression: [0, 0, 0, 0],
    smoothCompression: [0.3, 0.3, 0.3, 0.3],
    currentGear: 1,       // -1 = R, 0 = N, 1..8
    engineRpm: 820,
    boostBar: 0,
    shiftTimer: 0,
    fuel: 100,
    damage: 0,
    elapsedTime: 0,
    prevSpeedMs: 0,
    telemetryAccum: 0,
    deformAccum: 0,
  });

  const scratch = useMemo(
    () => ({
      pos: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      vel: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      fwd: new THREE.Vector3(),
      worldWheel: new THREE.Vector3(),
      worldContacts: [
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
      ],
      rayDir: new THREE.Vector3(),
    }),
    []
  );

  const resetVehicle = (toSpawn = false) => {
    const body = chassisRef.current;
    if (!body) return;
    const st = useGameStore.getState();

    if (toSpawn) {
      const y = getTerrainHeight(0, 0) + 2.2;
      body.setTranslation({ x: 0, y, z: 0 }, true);
      body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      stateRef.current.fuel = 100;
      stateRef.current.damage = 0;
      stateRef.current.elapsedTime = 0;
      dynamicSand.reset();
    } else if (st.challenge.active) {
      const sp = getChallengeSpawn(st.challenge.challengeId);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, sp.yaw, 0, 'YXZ'));
      body.setTranslation({ x: sp.x, y: sp.y, z: sp.z }, true);
      body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
      if (st.challenge.elapsedTime > 1.0) {
        st.updateChallenge({ recoveries: st.challenge.recoveries + 1 });
      }
    } else if (st.rally.active && st.rally.phase === 'racing') {
      // Rally recovery: reposition behind last valid checkpoint & add +5s time penalty!
      const lastIdx = Math.max(0, st.rally.nextCheckpointIndex - 1);
      const cp = st.rally.nextCheckpointIndex === 0 ? { x: 0, z: 0, yaw: 0 } : RALLY_CHECKPOINTS[lastIdx];
      const groundY = dynamicSand.getLiveHeight(cp.x, cp.z);
      const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, cp.yaw, 0, 'YXZ'));
      body.setTranslation({ x: cp.x, y: groundY + 2.1, z: cp.z }, true);
      body.setRotation({ x: upright.x, y: upright.y, z: upright.z, w: upright.w }, true);
      st.updateRally({
        penaltySeconds: st.rally.penaltySeconds + 5,
        recoveries: st.rally.recoveries + 1,
      });
    } else {
      const t = body.translation();
      const q = body.rotation();
      const euler = new THREE.Euler().setFromQuaternion(
        new THREE.Quaternion(q.x, q.y, q.z, q.w),
        'YXZ'
      );
      const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, euler.y, 0, 'YXZ'));
      const groundY = getTerrainHeight(t.x, t.z);
      body.setTranslation({ x: t.x, y: Math.max(t.y + 1.8, groundY + 2.1), z: t.z }, true);
      body.setRotation({ x: upright.x, y: upright.y, z: upright.z, w: upright.w }, true);
    }

    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    stateRef.current.prevCompression = [0, 0, 0, 0];
    stateRef.current.prevSpeedMs = 0;
  };

  useEffect(() => {
    if (resetCounter > 0) {
      const st = useGameStore.getState();
      resetVehicle(st.rally.active && st.rally.phase === 'countdown');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetCounter]);

  useFrame((_, rawDelta) => {
    const body = chassisRef.current;
    if (!body) return;
    const dt = Math.min(rawDelta, 0.036);
    const store = useGameStore.getState();
    const isPlaying = store.mode === 'playing';
    const isCountdown = store.rally.active && store.rally.phase === 'countdown';
    const input =
      isPlaying && !isCountdown
        ? store.input
        : { forward: false, backward: false, left: false, right: false, handbrake: false };

    const t = body.translation();
    const r = body.rotation();
    const v = body.linvel();

    scratch.pos.set(t.x, t.y, t.z);
    scratch.quat.set(r.x, r.y, r.z, r.w);
    scratch.vel.set(v.x, v.y, v.z);

    scratch.right.set(1, 0, 0).applyQuaternion(scratch.quat).normalize();
    scratch.up.set(0, 1, 0).applyQuaternion(scratch.quat).normalize();
    scratch.fwd.set(0, 0, -1).applyQuaternion(scratch.quat).normalize();

    const forwardSpeed = scratch.vel.dot(scratch.fwd);
    const lateralSpeed = scratch.vel.dot(scratch.right);
    const totalSpeedMs = scratch.vel.length();
    const speedKmh = Math.abs(forwardSpeed) * 3.6;

    // Speed-dependent steering sensitivity + real steering alignment pull when one side is damaged
    const alignDiff = (store.condition.leftSide - store.condition.rightSide) / 100; // positive = pull right
    const pullBias = alignDiff * 0.095;
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const speedFactor = 1 / (1 + speedKmh * 0.02);
    const targetSteer = steerInput * spec.maxSteer * (0.45 + 0.55 * speedFactor) + (speedKmh > 6 ? pullBias : 0);
    stateRef.current.steerAngle = THREE.MathUtils.lerp(
      stateRef.current.steerAngle,
      targetSteer,
      Math.min(1, dt * (steerInput !== 0 ? 7.8 : 10.0))
    );

    // Driving mode & drivetrain parameters
    const dtState = store.drivetrain;
    const modeCfg = DRIVING_MODE_CONFIG[dtState.drivingMode];
    const pt = spec.powertrain;
    const isLowRange = dtState.driveType === '4L';
    const transferRatio = isLowRange ? pt.lowRangeRatio : 1.0;

    // Tuned long-travel off-road suspension constants modulated by Driving Mode
    const restLength = 0.56;
    const wheelRadius = spec.wheelRadius;
    const maxRay = restLength + wheelRadius;
    const kSpring = spec.suspensionStiffness * 1.18 * modeCfg.suspStiffMult;
    const kBumpStop = kSpring * 1.95; // progressive hydraulic bump stop past 74% travel
    const cBump = spec.suspensionDamping * 1.05 * modeCfg.suspDampMult;
    const cRebound = spec.suspensionDamping * 1.55 * modeCfg.suspDampMult;
    const swayStiffness = 18.5; // front & rear anti-roll bar coupling

    const wheelGroupRefs = [flRef.current, frRef.current, rlRef.current, rrRef.current];
    const wheelSpinRefs = [flSpinRef.current, frSpinRef.current, rlSpinRef.current, rrSpinRef.current];
    const shockRefs = [flShockRef.current, frShockRef.current, rlShockRef.current, rrShockRef.current];
    const armRefs = [flArmRef.current, frArmRef.current, rlArmRef.current, rrArmRef.current];

    const grounded: [boolean, boolean, boolean, boolean] = [false, false, false, false];
    const compressions: [number, number, number, number] = [0, 0, 0, 0];
    const wheelLoads: [number, number, number, number] = [0, 0, 0, 0];
    const hitPoints: { x: number; y: number; z: number }[] = [];

    scratch.rayDir.copy(scratch.up).negate();

    const rawThrottle = input.forward && stateRef.current.fuel > 0 ? 1 : 0;
    const throttle = Math.min(1, rawThrottle * modeCfg.throttleResponse);
    const reverseOrBrake = input.backward ? 1 : 0;
    const isBraking = (reverseOrBrake > 0 && forwardSpeed > 1.8) || input.handbrake;
    const isReversing = reverseOrBrake > 0 && forwardSpeed <= 1.8;

    // === 8-SPEED POWERTRAIN & TURBO BOOST SIMULATION ===
    const engHealthNorm = Math.max(0.2, store.condition.engine / 100);
    if (stateRef.current.shiftTimer > 0) {
      stateRef.current.shiftTimer = Math.max(0, stateRef.current.shiftTimer - dt);
    }

    // Handle Reverse vs Forward gear engagement
    if (isReversing) {
      if (stateRef.current.currentGear !== -1) {
        stateRef.current.currentGear = -1;
        stateRef.current.shiftTimer = 0.16;
        desertAudio.playShift();
      }
    } else if (stateRef.current.currentGear === -1 && forwardSpeed > -0.6 && rawThrottle > 0) {
      stateRef.current.currentGear = 1;
      stateRef.current.shiftTimer = 0.16;
      desertAudio.playShift();
    }

    // Handle Manual Shift Queue (Q / E)
    if (dtState.transmissionMode === 'manual' && dtState.manualShiftQueue !== 0) {
      const req = dtState.manualShiftQueue;
      store.clearManualShiftQueue();
      const targetG = Math.max(1, Math.min(8, stateRef.current.currentGear + req));
      if (targetG !== stateRef.current.currentGear && stateRef.current.currentGear >= 1) {
        const nextRatio = getGearRatio(targetG, pt) * pt.finalDrive * transferRatio;
        const projectedRpm = (Math.abs(forwardSpeed) / wheelRadius) * nextRatio * (60 / (Math.PI * 2));
        // Prevent impossible over-rev downshift
        if (projectedRpm <= pt.redlineRpm * 1.06 || req > 0) {
          stateRef.current.currentGear = targetG;
          stateRef.current.shiftTimer = 0.14 + (1 - engHealthNorm) * 0.12;
          desertAudio.playShift();
        }
      }
    }

    // Calculate live Engine RPM directly from wheel speed + current gear ratio + clutch slip
    const activeRatio = Math.abs(getGearRatio(stateRef.current.currentGear, pt)) * pt.finalDrive * transferRatio;
    const wheelAngularVel = Math.abs(forwardSpeed) / wheelRadius;
    const coupledRpm = wheelAngularVel * activeRatio * (60 / (Math.PI * 2));
    const launchRpm = pt.idleRpm + rawThrottle * 2400;
    const targetRpm = Math.min(
      pt.redlineRpm + 160,
      Math.max(pt.idleRpm, Math.max(coupledRpm, launchRpm * (speedKmh < 12 ? 1 : 0.45)))
    );
    stateRef.current.engineRpm = THREE.MathUtils.lerp(
      stateRef.current.engineRpm,
      targetRpm,
      Math.min(1, dt * (stateRef.current.shiftTimer > 0 ? 5.5 : 11))
    );

    // Automatic 8-Speed Shifting + Aggressive Kickdown
    if (dtState.transmissionMode === 'auto' && stateRef.current.currentGear >= 1 && stateRef.current.shiftTimer <= 0) {
      const upshiftRpm = pt.idleRpm + (pt.redlineRpm - pt.idleRpm) * modeCfg.upshiftFactor;
      const downshiftRpm = pt.idleRpm + (pt.redlineRpm - pt.idleRpm) * modeCfg.downshiftFactor;
      const kickdownRpm = pt.redlineRpm * 0.72;

      if (stateRef.current.engineRpm >= upshiftRpm && stateRef.current.currentGear < 8 && rawThrottle > 0.1) {
        stateRef.current.currentGear++;
        stateRef.current.shiftTimer = 0.13 + (1 - engHealthNorm) * 0.12;
        desertAudio.playShift();
      } else if (
        stateRef.current.currentGear > 1 &&
        (stateRef.current.engineRpm < downshiftRpm || (rawThrottle > 0.85 && stateRef.current.engineRpm < kickdownRpm))
      ) {
        const nextR = getGearRatio(stateRef.current.currentGear - 1, pt) * pt.finalDrive * transferRatio;
        const proj = wheelAngularVel * nextR * (60 / (Math.PI * 2));
        if (proj < pt.redlineRpm * 0.94) {
          stateRef.current.currentGear--;
          stateRef.current.shiftTimer = 0.14;
          desertAudio.playShift();
        }
      }
    }

    // Turbocharger Boost Pressure with realistic RPM-dependent spool & subtle lag
    const rpmSpool = Math.max(0, Math.min(1, (stateRef.current.engineRpm - 1650) / (pt.redlineRpm * 0.52)));
    const targetBoost =
      (rawThrottle > 0.1 || isReversing) && stateRef.current.shiftTimer <= 0
        ? pt.maxBoostBar * rpmSpool * engHealthNorm * (dtState.drivingMode === 'sport' ? 1.08 : 1.0)
        : 0;
    stateRef.current.boostBar = THREE.MathUtils.lerp(
      stateRef.current.boostBar,
      targetBoost,
      Math.min(1, dt * (targetBoost > stateRef.current.boostBar ? 3.2 : 6.5))
    );

    // Evaluate Engine Torque -> Transmission -> Transfer Case -> Total Axle Force
    const engineTorqueNm = evaluateEngineTorqueNm(
      stateRef.current.engineRpm,
      pt,
      stateRef.current.boostBar,
      engHealthNorm
    );
    const shiftCut = stateRef.current.shiftTimer > 0 ? 0.18 : 1.0;
    const totalWheelTorqueNm =
      engineTorqueNm * Math.abs(getGearRatio(stateRef.current.currentGear, pt)) * pt.finalDrive * transferRatio * pt.efficiency * shiftCut;
    // Convert wheel torque (Nm) to Rapier scaled longitudinal force
    const totalDriveForce = (totalWheelTorqueNm / wheelRadius) * 0.0086;

    // 1. Cast all 4 suspension rays first so anti-roll bars can compare left vs right
    const rawForces = [0, 0, 0, 0];
    let groundedCount = 0;

    for (let i = 0; i < 4; i++) {
      const [lx, ly, lz] = wheelLocalPositions[i];
      scratch.worldWheel.set(lx, ly, lz).applyQuaternion(scratch.quat).add(scratch.pos);
      scratch.worldContacts[i].copy(scratch.worldWheel);

      const ray = new rapier.Ray(
        { x: scratch.worldWheel.x, y: scratch.worldWheel.y, z: scratch.worldWheel.z },
        { x: scratch.rayDir.x, y: scratch.rayDir.y, z: scratch.rayDir.z }
      );

      const hit = world.castRay(ray, maxRay, true, undefined, undefined, undefined, body);
      hitPoints.push({ x: scratch.worldWheel.x, y: scratch.worldWheel.y, z: scratch.worldWheel.z });

      // Synchronize physics contact with live deformed sand heightfield!
      const liveSandY = dynamicSand.getLiveHeight(scratch.worldWheel.x, scratch.worldWheel.z);
      const sandRayDist = (scratch.worldWheel.y - liveSandY) / Math.max(0.25, -scratch.rayDir.y);
      const rayHitDist = hit ? hit.timeOfImpact : Infinity;
      const effectiveDist = Math.min(rayHitDist, sandRayDist > 0 ? sandRayDist : Infinity);

      if (effectiveDist <= maxRay) {
        grounded[i] = true;
        groundedCount++;
        const hitDist = effectiveDist;
        const c = Math.max(0, Math.min(1, 1 - (hitDist - wheelRadius) / restLength));
        compressions[i] = c;

        // Exact tire-sand contact point
        scratch.worldContacts[i]
          .copy(scratch.worldWheel)
          .addScaledVector(scratch.rayDir, hitDist);

        // Velocity-sensitive asymmetric damping (compression vs rebound)
        const prevC = stateRef.current.prevCompression[i];
        const compVel = (c - prevC) / Math.max(dt, 0.008);
        if (isPlaying && compVel > 2.8 && c > 0.58) {
          desertAudio.playSuspensionThud(Math.min(1, (compVel - 2.8) / 6));
        }
        const damperCoeff = compVel >= 0 ? cBump : cRebound;

        // Progressive spring + hydraulic bump-stop above 74% compression
        let springForce = kSpring * c;
        if (c > 0.74) {
          const bumpT = (c - 0.74) / 0.26;
          springForce += kBumpStop * bumpT * bumpT;
        }

        // Preload + asymmetric damping
        rawForces[i] = Math.max(0, Math.min(82, springForce + damperCoeff * compVel));
      } else {
        compressions[i] = 0;
        rawForces[i] = 0;
      }
    }

    // 2. Apply Front & Rear Anti-Roll Bar (Sway Bar) coupling forces
    const applySwayBar = (leftIdx: number, rightIdx: number) => {
      if (!grounded[leftIdx] && !grounded[rightIdx]) return;
      const diff = compressions[leftIdx] - compressions[rightIdx];
      const antiRoll = diff * swayStiffness;
      rawForces[leftIdx] = Math.max(0, rawForces[leftIdx] + antiRoll);
      rawForces[rightIdx] = Math.max(0, rawForces[rightIdx] - antiRoll);
    };
    applySwayBar(0, 1); // Front axle sway bar
    applySwayBar(2, 3); // Rear axle sway bar

    // 3. Longitudinal weight-transfer bias (squat on throttle, dive on braking)
    const pitchTransfer = throttle > 0 ? 0.14 : isBraking ? -0.18 : 0;

    // 4. Apply wheel suspension impulses, traction forces, and articulate visual geometry
    const slipAmountBase =
      groundedCount > 0
        ? Math.min(1, Math.abs(lateralSpeed) / 7.5 + (input.handbrake && speedKmh > 12 ? 0.65 : 0))
        : 0;

    for (let i = 0; i < 4; i++) {
      const isRear = i >= 2;
      const isLeft = i === 0 || i === 2;
      const c = compressions[i];
      stateRef.current.prevCompression[i] = c;
      stateRef.current.smoothCompression[i] = THREE.MathUtils.lerp(
        stateRef.current.smoothCompression[i],
        c,
        Math.min(1, dt * 20)
      );

      if (grounded[i]) {
        const suspForce = rawForces[i];
        wheelLoads[i] = Math.min(1, suspForce / 62);

        // Apply vertical spring + damper + sway bar impulse at wheel mount point
        body.applyImpulseAtPoint(
          {
            x: scratch.up.x * suspForce * dt,
            y: scratch.up.y * suspForce * dt,
            z: scratch.up.z * suspForce * dt,
          },
          hitPoints[i],
          true
        );

        // Surface-aware desert terrain grip: compacted sand vs loose virgin dune sand vs rocky slope
        const wx = scratch.worldContacts[i].x;
        const wz = scratch.worldContacts[i].z;
        const [, ny] = getTerrainNormal(wx, wz);
        const slope = 1 - ny;
        const compaction = dynamicSand.getCompactionAt(wx, wz);
        const surfaceGrip = slope > 0.16 ? 1.05 : 0.84 + compaction * 0.34;
        const surfaceDrag = slope > 0.16 ? 0.92 : 1.24 - compaction * 0.48;

        // Deform live sand beneath each individual wheel & measure sinkage depth
        let sinkage = 0;
        if (isPlaying) {
          const longSlip = throttle > 0 && speedKmh < 18 ? 0.65 : throttle > 0 ? 0.25 : 0;
          const totalWheelSlip = Math.min(1.2, slipAmountBase + longSlip);
          const travelSign = forwardSpeed >= -0.2 ? 1 : -1;
          sinkage = dynamicSand.applyWheelInteraction(
            wx,
            wz,
            scratch.fwd.x * travelSign,
            scratch.fwd.z * travelSign,
            scratch.right.x,
            scratch.right.z,
            wheelLoads[i],
            totalWheelSlip,
            isBraking,
            dt
          );
        }

        // Deep sand sinkage lowers traction and increases rolling resistance (vehicle can bog down!)
        const sinkPenalty = Math.max(0.45, 1.0 - sinkage * 0.55);
        const sinkDrag = sinkage * 0.42;

        // === TRANSFER CASE (2H / 4H / 4L) & DIFFERENTIAL LOCKS (CENTER / REAR / FRONT) ===
        const isFront = !isRear;
        let axleShare = 0;
        if (dtState.driveType === '2H') {
          axleShare = isRear ? 0.5 : 0; // Pure RWD
        } else if (dtState.diffLocks.center || dtState.driveType === '4L') {
          axleShare = 0.25; // Locked 50/50 front-rear split
        } else {
          axleShare = isRear ? 0.285 : 0.215; // 43/57 4H AWD split
        }

        // Differential lock traction bonus on uneven/unloaded wheels
        const oppIdx = isLeft ? i + 1 : i - 1;
        const oppGrounded = grounded[oppIdx];
        const diffLocked = isRear ? dtState.diffLocks.rear : dtState.diffLocks.front;
        const diffBonus = diffLocked ? (oppGrounded ? 1.08 : 1.38) : 1.0;

        // Mechanical condition multipliers
        const cond = store.condition;
        const tireHealth = Math.max(0.45, 0.5 + (cond.tires / 100) * 0.5);
        const brakeHealth = Math.max(0.35, 0.4 + (cond.brakes / 100) * 0.6);

        // Traction scaled by dynamic tire load, terrain surface grip, sinkage, diff lock, and tire condition
        const loadFactor = Math.max(0.45, Math.min(1.45, 0.55 + wheelLoads[i] * 0.95));
        const wheelBias = axleShare * 2.0 + (isRear ? pitchTransfer : -pitchTransfer) * 0.18;
        const topSpeedCapKmh = isLowRange ? spec.topSpeedKmh * 0.46 : spec.topSpeedKmh;
        const topSpeedMs = (topSpeedCapKmh * (0.62 + 0.38 * (cond.engine / 100))) / 3.6;
        const speedHeadroom = Math.max(0, 1 - Math.abs(forwardSpeed) / topSpeedMs);

        let driveForce = 0;
        if (throttle > 0 && !input.handbrake && axleShare > 0) {
          driveForce =
            totalDriveForce *
            (0.45 + 0.55 * speedHeadroom) *
            wheelBias *
            loadFactor *
            surfaceGrip *
            sinkPenalty *
            diffBonus;
        } else if (isReversing && stateRef.current.fuel > 0 && axleShare > 0) {
          driveForce =
            -totalDriveForce * 0.72 * wheelBias * loadFactor * surfaceGrip * sinkPenalty * diffBonus;
        } else if (isBraking) {
          const brakeStrength = (input.handbrake ? (isRear ? 28 : 10) : 25) * brakeHealth;
          driveForce =
            -Math.sign(forwardSpeed) *
            Math.min(Math.abs(forwardSpeed) * 11, brakeStrength) *
            (isRear ? 0.52 : 0.48);
        } else if (throttle === 0 && Math.abs(forwardSpeed) > 0.8 && axleShare > 0) {
          // Realistic compression engine braking (stronger in lower gears & CRAWL/4L)
          const engBrake = 0.28 * modeCfg.engineBrakeMult * (isLowRange ? 1.65 : 1.0) * (1 + (9 - Math.max(1, stateRef.current.currentGear)) * 0.12);
          driveForce = -Math.sign(forwardSpeed) * engBrake * wheelBias;
        }

        // Sand rolling drag & slip sinkage resistance
        const rollingDrag =
          -forwardSpeed *
          (0.24 * surfaceDrag + sinkDrag + (Math.abs(lateralSpeed) > 2 ? 0.16 : 0) + c * 0.08);

        // Front diff lock adds slight understeer scrub; locked rear encourages controlled power-oversteer
        const frontLockSteerScrub = isFront && dtState.diffLocks.front ? 0.88 : 1.0;
        const lateralGripBase =
          (isRear && input.handbrake ? 0.85 : spec.grip * surfaceGrip * (isRear ? 3.85 : 4.55)) *
          tireHealth *
          frontLockSteerScrub;
        const slipFactor = 1 / (1 + Math.abs(lateralSpeed) * 0.085);
        const lateralForce = -lateralSpeed * lateralGripBase * slipFactor * loadFactor;

        body.applyImpulseAtPoint(
          {
            x: (scratch.fwd.x * (driveForce + rollingDrag) + scratch.right.x * lateralForce) * dt,
            y: (scratch.fwd.y * (driveForce + rollingDrag) + scratch.right.y * lateralForce) * dt,
            z: (scratch.fwd.z * (driveForce + rollingDrag) + scratch.right.z * lateralForce) * dt,
          },
          {
            x: hitPoints[i].x,
            y: scratch.pos.y - 0.14,
            z: hitPoints[i].z,
          },
          true
        );
      }

      // Note: TireTracks ribbon system renders high-res chevron tread impressions directly at each wheel contact!

      // Articulated visual wheel travel (droops gracefully in mid-air jumps!)
      const smC = stateRef.current.smoothCompression[i];
      const visualOffsetY = -0.34 + (smC - 0.35) * 0.62;
      const wg = wheelGroupRefs[i];
      if (wg) {
        wg.position.y = visualOffsetY;
        if (i < 2) wg.rotation.y = stateRef.current.steerAngle;
      }

      // Animate coil-over shock compression length dynamically
      const shock = shockRefs[i];
      if (shock) {
        const scaleY = 1.18 - smC * 0.42;
        shock.scale.y = Math.max(0.68, Math.min(1.24, scaleY));
        shock.position.y = 0.14 + (1 - scaleY) * 0.12;
      }

      // Pivot double-wishbone control arms realistically with wheel travel
      const arm = armRefs[i];
      if (arm) {
        const armAngle = (smC - 0.35) * 0.58;
        arm.rotation.z = isLeft ? -armAngle : armAngle;
      }
    }

    // Front bumper plowing into dune sand banks: piles up mound ahead & applies real plowing resistance
    if (isPlaying && forwardSpeed > 0.5) {
      const bumperX = scratch.pos.x + scratch.fwd.x * 2.35;
      const bumperZ = scratch.pos.z + scratch.fwd.z * 2.35;
      const bumperBottomY = scratch.pos.y - 0.35;
      const pen = dynamicSand.applyBumperPlow(
        bumperX,
        bumperZ,
        scratch.fwd.x,
        scratch.fwd.z,
        scratch.right.x,
        scratch.right.z,
        bumperBottomY,
        forwardSpeed,
        dt
      );
      if (pen > 0.02) {
        const plowDrag = Math.min(28, pen * 18) * forwardSpeed * dt;
        body.applyImpulse(
          {
            x: -scratch.fwd.x * plowDrag,
            y: 0,
            z: -scratch.fwd.z * plowDrag,
          },
          true
        );
      }
    }

    // Safety floor clamp using live deformed sand heightfield
    const groundAtCenter = dynamicSand.getLiveHeight(scratch.pos.x, scratch.pos.z);
    if (scratch.pos.y < groundAtCenter + 0.36) {
      body.setTranslation({ x: scratch.pos.x, y: groundAtCenter + 0.88, z: scratch.pos.z }, true);
      body.setLinvel({ x: v.x * 0.72, y: Math.max(0.5, v.y), z: v.z * 0.72 }, true);
    }

    // Rotate real GLB wheels strictly from actual travelled distance / wheelRadius!
    // Stops completely when stationary, rotates forward when driving, reverses when backing up.
    const wheelSpinDelta =
      Math.abs(forwardSpeed) > 0.04
        ? (forwardSpeed / wheelRadius) * dt
        : throttle > 0 && groundedCount > 0
        ? (1.2 / wheelRadius) * dt
        : 0;
    stateRef.current.wheelSpin += wheelSpinDelta;

    const rigs = wheelRigsRef.current;
    for (let i = 0; i < 4; i++) {
      const rig = rigs[i];
      if (!rig) continue;
      // Right-hand rule: forward is -Z, axle is X => negative X rotation rolls top toward -Z
      rig.spinPivot.rotation.x = -stateRef.current.wheelSpin;
      if (rig.isFront) {
        rig.steerPivot.rotation.y = stateRef.current.steerAngle;
      }
      // Independent suspension travel + visible bent camber & deflated tire scaling when damaged!
      const smC = stateRef.current.smoothCompression[i];
      const isLeftW = i === 0 || i === 2;
      const sideHealth = isLeftW ? store.condition.leftSide : store.condition.rightSide;
      const sag = (100 - store.condition.suspension) * 0.0014 + (100 - sideHealth) * 0.001;
      rig.steerPivot.position.y = rig.baseY + (smC - 0.35) * 0.38 - sag;

      // Visibly bent wheel camber when suspension/side is damaged (like a real wrecked 4x4!)
      const sideDmg = (100 - Math.min(store.condition.suspension, sideHealth)) / 100;
      rig.steerPivot.rotation.z = (isLeftW ? 1 : -1) * sideDmg * 0.24;

      // Deflated flat tire appearance when tire health drops low
      const tireDmg = (100 - store.condition.tires) / 100;
      rig.spinPivot.scale.set(1 + tireDmg * 0.08, 1 - tireDmg * 0.14, 1);
    }

    // Legacy fallback refs
    for (const sp of wheelSpinRefs) {
      if (sp) sp.rotation.x = -stateRef.current.wheelSpin;
    }

    // Animate interior steering wheel
    if (steeringWheelRef.current) {
      steeringWheelRef.current.rotation.z = stateRef.current.steerAngle * 3.8;
    }

    // Responsive yaw steering torque when wheels contact the sand
    if (groundedCount >= 2 && Math.abs(forwardSpeed) > 0.35) {
      const dirSign = forwardSpeed >= 0 ? 1 : -1;
      const turnRate =
        stateRef.current.steerAngle *
        dirSign *
        Math.min(1, Math.abs(forwardSpeed) / 7.2) *
        (input.handbrake ? 2.95 : 2.18);
      const ang = body.angvel();
      body.setAngvel(
        {
          x: ang.x * 0.94,
          y: THREE.MathUtils.lerp(ang.y, turnRate, Math.min(1, dt * 6.8)),
          z: ang.z * 0.94,
        },
        true
      );
    }

    // Subtle airborne attitude control (pitch forward/back, roll/yaw left/right during big dune jumps!)
    if (groundedCount === 0 && isPlaying) {
      const pitchInput = (input.forward ? -1 : 0) + (input.backward ? 1 : 0);
      const rollInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      if (pitchInput !== 0 || rollInput !== 0) {
        body.applyTorqueImpulse(
          {
            x: (scratch.right.x * pitchInput * 1.45 + scratch.fwd.x * rollInput * 0.9) * dt,
            y: (scratch.right.y * pitchInput * 1.45 + scratch.fwd.y * rollInput * 0.9) * dt,
            z: (scratch.right.z * pitchInput * 1.45 + scratch.fwd.z * rollInput * 0.9) * dt,
          },
          true
        );
      }
    }

    // Subtle pitch/roll angular damping to let suspension soak up dune lips smoothly
    const isFlipped = scratch.up.y < 0.28;
    if (!isFlipped && groundedCount >= 1) {
      const suspHealth = store.condition.suspension / 100;
      const dampScale = 0.65 + 0.35 * suspHealth;
      const ang = body.angvel();
      body.setAngvel(
        {
          x: ang.x * (1 - dt * 1.15 * dampScale),
          y: ang.y,
          z: ang.z * (1 - dt * 1.55 * dampScale),
        },
        true
      );
    }

    // Aerodynamic drag
    body.applyImpulse(
      {
        x: -scratch.vel.x * 0.088 * totalSpeedMs * dt,
        y: 0,
        z: -scratch.vel.z * 0.088 * totalSpeedMs * dt,
      },
      true
    );

    // Hard landing / localized impact damage routing
    const decel = (stateRef.current.prevSpeedMs - totalSpeedMs) / Math.max(dt, 0.016);
    if (isPlaying && decel > 28 && stateRef.current.prevSpeedMs > 7.5) {
      const sev = Math.min(1, (decel - 28) / 38);
      const dmg = Math.min(18, (decel - 28) * 0.32);
      const cNow = store.condition;

      // Determine localized impact region from vehicle orientation & velocity
      let label = 'IMPACT';
      let detail = 'BODY';
      const patch: Partial<typeof cNow> = {};

      if (scratch.up.y < 0.35) {
        label = 'ROOF IMPACT';
        detail = 'ROOF & WINDSHIELD';
        patch.roof = Math.max(0, Math.round(cNow.roof - dmg * 1.2));
        patch.windshield = Math.max(0, Math.round(cNow.windshield - dmg * 0.9));
        patch.body = Math.max(0, Math.round(cNow.body - dmg * 0.85));
        patch.suspension = Math.max(0, Math.round(cNow.suspension - dmg * 0.5));
      } else if (v.y < -4.5) {
        label = 'HARD LANDING';
        detail = 'SUSPENSION & TIRES';
        patch.suspension = Math.max(0, Math.round(cNow.suspension - dmg * 1.15));
        patch.tires = Math.max(0, Math.round(cNow.tires - dmg * 0.7));
        patch.brakes = Math.max(0, Math.round(cNow.brakes - dmg * 0.35));
      } else if (Math.abs(forwardSpeed) >= Math.abs(lateralSpeed)) {
        if (forwardSpeed >= 0) {
          label = 'FRONT IMPACT';
          detail = 'BUMPER & ENGINE';
          patch.frontBumper = Math.max(0, Math.round(cNow.frontBumper - dmg * 1.3));
          patch.engine = Math.max(0, Math.round(cNow.engine - dmg * 0.85));
          patch.body = Math.max(0, Math.round(cNow.body - dmg * 0.8));
          if (sev > 0.45) {
            patch.windshield = Math.max(0, Math.round(cNow.windshield - dmg * 0.5));
          }
        } else {
          label = 'REAR IMPACT';
          detail = 'REAR BUMPER & BODY';
          patch.rearBumper = Math.max(0, Math.round(cNow.rearBumper - dmg * 1.3));
          patch.body = Math.max(0, Math.round(cNow.body - dmg * 0.75));
        }
      } else {
        label = lateralSpeed > 0 ? 'RIGHT SIDE IMPACT' : 'LEFT SIDE IMPACT';
        detail = 'DOORS & SUSPENSION';
        if (lateralSpeed > 0) {
          patch.rightSide = Math.max(0, Math.round(cNow.rightSide - dmg * 1.2));
        } else {
          patch.leftSide = Math.max(0, Math.round(cNow.leftSide - dmg * 1.2));
        }
        patch.body = Math.max(0, Math.round(cNow.body - dmg * 0.8));
        patch.suspension = Math.max(0, Math.round(cNow.suspension - dmg * 0.65));
        patch.tires = Math.max(0, Math.round(cNow.tires - dmg * 0.55));
      }

      store.updateCondition(patch);
      store.setLastImpact({ label, detail, severity: sev, time: Date.now() });
      const avgHealth =
        ((patch.engine ?? cNow.engine) +
          (patch.body ?? cNow.body) +
          (patch.suspension ?? cNow.suspension) +
          (patch.tires ?? cNow.tires) +
          (patch.brakes ?? cNow.brakes)) /
        5;
      stateRef.current.damage = Math.max(0, Math.min(100, 100 - avgHealth));
      desertAudio.playImpact(Math.max(0.25, sev));
    }
    stateRef.current.prevSpeedMs = totalSpeedMs;

    // Fuel & timer
    if (isPlaying) {
      stateRef.current.elapsedTime += dt;
      if (throttle > 0 || isReversing) {
        stateRef.current.fuel = Math.max(0, stateRef.current.fuel - dt * 0.14);
      }
    }

    // Use simulated 8-speed powertrain RPM & Gear for audio & HUD
    const gear =
      stateRef.current.currentGear === -1
        ? 'R'
        : stateRef.current.currentGear === 0
        ? 'N'
        : String(stateRef.current.currentGear);
    const rpm = Math.round(stateRef.current.engineRpm);

    // Audio engine feedback (V8 RPM + turbo + surface + camera spatial mix)
    const centerComp = dynamicSand.getCompactionAt(scratch.pos.x, scratch.pos.z);
    desertAudio.update({
      mixer: store.settings.audio,
      active: isPlaying,
      vehicleId: spec.id,
      cameraMode: store.cameraMode,
      rpm,
      redlineRpm: pt.redlineRpm,
      speedKmh,
      throttle: throttle || reverseOrBrake,
      slip: slipAmountBase,
      onGround: groundedCount > 0,
      compaction: centerComp,
      boostBar: stateRef.current.boostBar,
      engineHealth: engHealthNorm,
    });

    if (isBraking !== lightsState.braking || isReversing !== lightsState.reversing) {
      setLightsState({ braking: isBraking, reversing: isReversing });
    }

    const headingRad = Math.atan2(-scratch.fwd.x, -scratch.fwd.z);
    const headingDeg = ((headingRad * 180) / Math.PI + 360) % 360;

    // Sync overall damage readout from live component condition (so Repair immediately updates HUD!)
    const curCond = store.condition;
    const liveDamage = Math.round(
      100 -
        (curCond.engine + curCond.body + curCond.suspension + curCond.tires + curCond.brakes) / 5
    );
    stateRef.current.damage = Math.max(0, Math.min(100, liveDamage));

    // Push telemetry ~20Hz including live 4-corner suspension bars
    stateRef.current.telemetryAccum += dt;
    if (stateRef.current.telemetryAccum >= 0.05) {
      stateRef.current.telemetryAccum = 0;
      store.setTelemetry({
        speedKmh: Math.round(speedKmh),
        rpm,
        redlineRpm: pt.redlineRpm,
        boostBar: Math.round(stateRef.current.boostBar * 100) / 100,
        gear,
        shifting: stateRef.current.shiftTimer > 0,
        fuel: Math.round(stateRef.current.fuel * 10) / 10,
        damage: Math.round(stateRef.current.damage),
        headingDeg,
        x: scratch.pos.x,
        y: scratch.pos.y,
        z: scratch.pos.z,
        isFlipped,
        onGround: groundedCount > 0,
        slipAmount: slipAmountBase,
        elapsedTime: stateRef.current.elapsedTime,
        wheelCompression: [compressions[0], compressions[1], compressions[2], compressions[3]],
        wheelGrounded: [grounded[0], grounded[1], grounded[2], grounded[3]],
        wheelLoad: [wheelLoads[0], wheelLoads[1], wheelLoads[2], wheelLoads[3]],
        wheelContacts: [
          [scratch.worldContacts[0].x, scratch.worldContacts[0].y, scratch.worldContacts[0].z],
          [scratch.worldContacts[1].x, scratch.worldContacts[1].y, scratch.worldContacts[1].z],
          [scratch.worldContacts[2].x, scratch.worldContacts[2].y, scratch.worldContacts[2].z],
          [scratch.worldContacts[3].x, scratch.worldContacts[3].y, scratch.worldContacts[3].z],
        ],
      });
    }
  });

  const spawnY = getTerrainHeight(0, 0) + 2.25;

  // Real Rapier physics collision callback (triggers on rock, structure, arch & hard obstacle impacts!)
  const handleCollisionEnter = useCallback(() => {
    const body = chassisRef.current;
    const store = useGameStore.getState();
    if (!body || store.mode !== 'playing') return;

    const v = body.linvel();
    const speedMs = Math.hypot(v.x, v.y, v.z);
    if (speedMs < 5.5) return;

    const now = Date.now();
    if (store.lastImpact && now - store.lastImpact.time < 320) return;

    const q = body.rotation();
    const quat = new THREE.Quaternion(q.x, q.y, q.z, q.w);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(quat).normalize();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(quat).normalize();
    const vel = new THREE.Vector3(v.x, v.y, v.z);
    const fwdSpeed = vel.dot(fwd);
    const latSpeed = vel.dot(right);

    const sev = Math.min(1, (speedMs - 5.5) / 22);
    const dmg = Math.max(2, Math.round(sev * 14));
    const cNow = store.condition;
    const patch: Partial<typeof cNow> = {};
    let label = 'COLLISION';
    let detail = 'BODY';

    if (Math.abs(fwdSpeed) >= Math.abs(latSpeed)) {
      if (fwdSpeed >= 0) {
        label = 'FRONT COLLISION';
        detail = 'BUMPER & ENGINE';
        patch.frontBumper = Math.max(0, cNow.frontBumper - Math.round(dmg * 1.25));
        patch.engine = Math.max(0, cNow.engine - Math.round(dmg * 0.7));
        patch.body = Math.max(0, cNow.body - Math.round(dmg * 0.8));
        if (sev > 0.55) {
          patch.windshield = Math.max(0, cNow.windshield - Math.round(dmg * 0.6));
          desertAudio.playGlassCrack();
        }
      } else {
        label = 'REAR COLLISION';
        detail = 'REAR BUMPER';
        patch.rearBumper = Math.max(0, cNow.rearBumper - Math.round(dmg * 1.2));
        patch.body = Math.max(0, cNow.body - Math.round(dmg * 0.7));
      }
    } else {
      label = latSpeed > 0 ? 'RIGHT SIDE IMPACT' : 'LEFT SIDE IMPACT';
      detail = 'DOORS & SUSPENSION';
      if (latSpeed > 0) patch.rightSide = Math.max(0, cNow.rightSide - Math.round(dmg * 1.2));
      else patch.leftSide = Math.max(0, cNow.leftSide - Math.round(dmg * 1.2));
      patch.body = Math.max(0, cNow.body - Math.round(dmg * 0.75));
      patch.suspension = Math.max(0, cNow.suspension - Math.round(dmg * 0.6));
      patch.tires = Math.max(0, cNow.tires - Math.round(dmg * 0.5));
    }

    store.updateCondition(patch);
    store.setLastImpact({ label, detail, severity: sev, time: now });
    desertAudio.playImpact(Math.max(0.25, sev));

    // Detach physical components on severe impacts (never on minor bumps!)
    const tPos = body.translation();
    const qRot: [number, number, number, number] = [q.x, q.y, q.z, q.w];
    const spawnDetached = (
      kind: 'frontBumper' | 'rearBumper' | 'leftMirror' | 'rightMirror',
      localOffset: [number, number, number]
    ) => {
      const worldOff = new THREE.Vector3(...localOffset).applyQuaternion(quat);
      store.addDetachedPart({
        id: `${kind}-${now}`,
        kind,
        pos: [tPos.x + worldOff.x, tPos.y + worldOff.y + 0.1, tPos.z + worldOff.z],
        vel: [v.x * 0.45 + worldOff.x * 1.4, Math.max(1.8, Math.abs(v.y) + 2.2), v.z * 0.45 + worldOff.z * 1.4],
        rot: qRot,
        color: store.vehicleColor,
      });
    };

    if ((patch.frontBumper ?? cNow.frontBumper) < 42) {
      spawnDetached('frontBumper', [0, -0.1, -2.3]);
    }
    if ((patch.rearBumper ?? cNow.rearBumper) < 42) {
      spawnDetached('rearBumper', [0, -0.1, 2.3]);
    }
    if ((patch.leftSide ?? cNow.leftSide) < 42) {
      spawnDetached('leftMirror', [-1.05, 0.35, -0.55]);
    }
    if ((patch.rightSide ?? cNow.rightSide) < 42) {
      spawnDetached('rightMirror', [1.05, 0.35, -0.55]);
    }
  }, [chassisRef]);

  return (
    <RigidBody
      ref={chassisRef}
      position={[0, spawnY, 0]}
      mass={spec.weightKg / 500}
      linearDamping={0.14}
      angularDamping={0.42}
      colliders={false}
      canSleep={false}
      ccd
      onCollisionEnter={handleCollisionEnter}
    >
      <CuboidCollider
        args={[0.96, 0.36, 2.22]}
        position={[0, 0.22, 0]}
        friction={0.6}
        restitution={0.12}
      />
      <CuboidCollider
        args={[0.82, 0.36, 1.2]}
        position={[0, 0.92, 0.45]}
        friction={0.55}
        restitution={0.1}
      />

      <OffroadVehicle
        color={vehicleColor}
        variantId={spec.id}
        headlightsOn={headlightsOn}
        braking={lightsState.braking}
        reversing={lightsState.reversing}
        wheelRadius={spec.wheelRadius}
        wheelWidth={spec.wheelWidth}
        wheelRefs={wheelRefs}
        onWheelsReady={handleWheelsReady}
      />
    </RigidBody>
  );
};
