import React, { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  RALLY_CHECKPOINTS,
  didCrossCheckpointGate,
  saveBestRallyTime,
} from '../../game/rallyCourse';
import { EXTREME_CHALLENGES, saveChallengeBest, loadChallengeBests } from '../../game/extremeChallenges';
import { getTerrainHeight } from '../../game/terrain';
import { useGameStore } from '../../game/store';
import { desertAudio } from '../../game/audio';

export const RallyCourse3D: React.FC = () => {
  const rally = useGameStore((s) => s.rally);
  const challenge = useGameStore((s) => s.challenge);
  const mode = useGameStore((s) => s.mode);
  const prevPosRef = useRef<{ x: number; z: number } | null>(null);
  const takeoffRef = useRef<{ x: number; z: number } | null>(null);

  // Reset prevPos when rally starts or vehicle resets
  useEffect(() => {
    prevPosRef.current = null;
  }, [rally.active, rally.recoveries]);

  useFrame((_, rawDelta) => {
    const st = useGameStore.getState();
    const dt = Math.min(rawDelta, 0.05);
    const { telemetry } = st;

    // Track real airborne jump distance (from takeoff point to landing point!)
    if (st.mode === 'playing') {
      if (!telemetry.onGround) {
        if (!takeoffRef.current) {
          takeoffRef.current = { x: telemetry.x, z: telemetry.z };
        }
      } else if (takeoffRef.current) {
        const jumpDist = Math.hypot(
          telemetry.x - takeoffRef.current.x,
          telemetry.z - takeoffRef.current.z
        );
        takeoffRef.current = null;
        if (jumpDist > 4 && st.challenge.active) {
          st.updateChallenge({
            lastJumpM: jumpDist,
            maxJumpM: Math.max(st.challenge.maxJumpM, jumpDist),
          });
        }
      }
    }

    // Update Extreme Challenge timer & target completion
    if (st.challenge.active && st.mode === 'playing') {
      const nextTime = st.challenge.elapsedTime + dt;
      const maxSpd = Math.max(st.challenge.maxSpeedKmh, telemetry.speedKmh);
      const spec = EXTREME_CHALLENGES.find((c) => c.id === st.challenge.challengeId);
      if (spec) {
        const dist = Math.hypot(telemetry.x - spec.targetX, telemetry.z - spec.targetZ);
        if (dist <= spec.targetRadius && nextTime > 2.0) {
          desertAudio.playClick();
          saveChallengeBest(spec.id, nextTime, st.challenge.maxJumpM);
          st.updateChallenge({
            elapsedTime: nextTime,
            maxSpeedKmh: maxSpd,
            bests: loadChallengeBests(),
          });
          st.resetInput();
          st.setMode('challenge_results');
          return;
        }
      }
      st.updateChallenge({ elapsedTime: nextTime, maxSpeedKmh: maxSpd });
    }

    if (!st.rally.active || st.mode !== 'playing') return;

    // 1. 3-second race countdown
    if (st.rally.phase === 'countdown') {
      const nextCd = st.rally.countdown - dt;
      if (nextCd <= 0) {
        st.updateRally({ countdown: 0, phase: 'racing' });
        desertAudio.playClick();
      } else {
        st.updateRally({ countdown: nextCd });
      }
      prevPosRef.current = { x: telemetry.x, z: telemetry.z };
      return;
    }

    if (st.rally.phase !== 'racing') return;

    const nextLapTime = st.rally.lapTime + dt;
    const maxSpd = Math.max(st.rally.maxSpeedKmh, telemetry.speedKmh);

    const prev = prevPosRef.current;
    prevPosRef.current = { x: telemetry.x, z: telemetry.z };

    // Wrong-way check against vector toward next gate
    const targetGate = RALLY_CHECKPOINTS[st.rally.nextCheckpointIndex];
    const hRad = (telemetry.headingDeg * Math.PI) / 180;
    const fwdX = -Math.sin(hRad);
    const fwdZ = -Math.cos(hRad);
    const toGateX = targetGate.x - telemetry.x;
    const toGateZ = targetGate.z - telemetry.z;
    const distToGate = Math.hypot(toGateX, toGateZ) || 1;
    const dot = (fwdX * toGateX + fwdZ * toGateZ) / distToGate;
    const isWrongWay = telemetry.speedKmh > 10 && distToGate > 22 && dot < -0.45;

    let nextIdx = st.rally.nextCheckpointIndex;
    let splits = st.rally.splits;
    let missedTime = st.rally.missedWarningTime;
    let lastPassed = st.rally.lastPassedTime;

    if (prev) {
      if (didCrossCheckpointGate(prev.x, prev.z, telemetry.x, telemetry.z, targetGate)) {
        desertAudio.playClick();
        const totalNow = nextLapTime + st.rally.penaltySeconds;
        if (targetGate.isFinish) {
          saveBestRallyTime(totalNow);
          st.updateRally({
            lapTime: nextLapTime,
            splits: [...splits, totalNow],
            phase: 'finished',
            maxSpeedKmh: maxSpd,
            speedSamplesSum: st.rally.speedSamplesSum + telemetry.speedKmh,
            speedSamplesCount: st.rally.speedSamplesCount + 1,
            bestTime:
              st.rally.bestTime === null
                ? totalNow
                : Math.min(st.rally.bestTime, totalNow),
            wrongWay: false,
          });
          st.resetInput();
          st.setMode('rally_results');
          return;
        } else {
          splits = [...splits, totalNow];
          nextIdx = Math.min(RALLY_CHECKPOINTS.length - 1, nextIdx + 1);
          lastPassed = Date.now();
        }
      } else {
        // Reject skipped checkpoints and warn player
        for (let i = nextIdx + 1; i < RALLY_CHECKPOINTS.length; i++) {
          if (didCrossCheckpointGate(prev.x, prev.z, telemetry.x, telemetry.z, RALLY_CHECKPOINTS[i])) {
            missedTime = Date.now();
            break;
          }
        }
      }
    }

    st.updateRally({
      lapTime: nextLapTime,
      nextCheckpointIndex: nextIdx,
      splits,
      maxSpeedKmh: maxSpd,
      speedSamplesSum: st.rally.speedSamplesSum + telemetry.speedKmh,
      speedSamplesCount: st.rally.speedSamplesCount + 1,
      wrongWay: isWrongWay,
      missedWarningTime: missedTime,
      lastPassedTime: lastPassed,
    });
  });

  const activeChallengeSpec = challenge.active
    ? EXTREME_CHALLENGES.find((c) => c.id === challenge.challengeId)
    : null;

  const beastDropTakeoffY = getTerrainHeight(142, 8);
  const beastDropLandY = getTerrainHeight(142, 34);

  return (
    <group>
      {/* Signature BEAST DROP Takeoff & Landing Beacons (always visible in the arena!) */}
      {[
        [142, beastDropTakeoffY, 8, '#f59e0b'],
        [142, beastDropLandY, 34, '#22c55e'],
      ].map(([bx, by, bz, col], idx) => (
        <group key={`bd-${idx}`} position={[bx as number, by as number, bz as number]}>
          {[-11, 11].map((ox) => (
            <group key={ox} position={[ox, 0, 0]}>
              <mesh position={[0, 2.4, 0]} castShadow>
                <cylinderGeometry args={[0.12, 0.16, 4.8, 8]} />
                <meshStandardMaterial color="#18181b" metalness={0.7} roughness={0.35} />
              </mesh>
              <mesh position={[0, 4.95, 0]}>
                <sphereGeometry args={[0.28, 10, 10]} />
                <meshStandardMaterial color={col as string} emissive={col as string} emissiveIntensity={1.6} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* Active Extreme Challenge Finish Target Gate */}
      {activeChallengeSpec && (
        <group
          position={[
            activeChallengeSpec.targetX,
            getTerrainHeight(activeChallengeSpec.targetX, activeChallengeSpec.targetZ),
            activeChallengeSpec.targetZ,
          ]}
        >
          {[-10, 10].map((ox) => (
            <mesh key={ox} position={[ox, 3.2, 0]} castShadow>
              <cylinderGeometry args={[0.16, 0.22, 6.4, 8]} />
              <meshStandardMaterial color="#22c55e" emissive="#16a34a" emissiveIntensity={1.2} />
            </mesh>
          ))}
          <mesh position={[0, 6.2, 0]} castShadow>
            <boxGeometry args={[20.4, 0.9, 0.45]} />
            <meshStandardMaterial color="#22c55e" emissive="#16a34a" emissiveIntensity={1.1} />
          </mesh>
        </group>
      )}

      {/* Sequential Rally Checkpoint Gates */}
      {(rally.active || mode === 'rally_intro') && RALLY_CHECKPOINTS.map((cp) => {
        const isNext = cp.index === rally.nextCheckpointIndex;
        const isCompleted = cp.index < rally.nextCheckpointIndex;
        const hw = cp.halfWidth;
        const bannerColor = isNext
          ? '#f59e0b'
          : isCompleted
          ? '#22c55e'
          : '#3f3f46';

        return (
          <group key={cp.name} position={[cp.x, cp.y, cp.z]} rotation={[0, cp.yaw, 0]}>
            {/* Left & Right Checkpoint Pylons + Orange/Black Rally Flags */}
            {[-hw, hw].map((px, sideIdx) => (
              <group key={sideIdx} position={[px, 0, 0]}>
                <mesh position={[0, 3.1, 0]} castShadow>
                  <cylinderGeometry args={[0.16, 0.22, 6.4, 8]} />
                  <meshStandardMaterial color="#18181b" metalness={0.65} roughness={0.45} />
                </mesh>
                {/* Glowing beacon cap for active checkpoint */}
                <mesh position={[0, 6.45, 0]}>
                  <sphereGeometry args={[0.32, 10, 10]} />
                  <meshStandardMaterial
                    color={bannerColor}
                    emissive={isNext ? '#f59e0b' : isCompleted ? '#16a34a' : '#000000'}
                    emissiveIntensity={isNext ? 2.2 : isCompleted ? 0.6 : 0}
                  />
                </mesh>
                {/* Side rally pennant flag */}
                <mesh position={[sideIdx === 0 ? -0.65 : 0.65, 4.9, 0]}>
                  <boxGeometry args={[1.1, 0.75, 0.04]} />
                  <meshStandardMaterial
                    color={isNext ? '#f59e0b' : '#ea580c'}
                    roughness={0.8}
                  />
                </mesh>
              </group>
            ))}

            {/* Overhead Gate Banner (brightly highlighted when this is the next gate) */}
            {!cp.isFinish && (
              <mesh position={[0, 5.9, 0]} castShadow>
                <boxGeometry args={[hw * 2 + 0.4, 0.85, 0.42]} />
                <meshStandardMaterial
                  color={bannerColor}
                  emissive={isNext ? '#d97706' : '#000000'}
                  emissiveIntensity={isNext ? 0.75 : 0}
                  roughness={0.5}
                />
              </mesh>
            )}

            {/* Ground check-strip */}
            <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[hw * 2 - 0.8, 0.9]} />
              <meshStandardMaterial
                color={isNext ? '#fbbf24' : '#d6d3d1'}
                transparent
                opacity={isNext ? 0.65 : 0.25}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};
