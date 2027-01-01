import { getTerrainHeight } from './terrain';

export interface ExtremeChallengeSpec {
  id: string;
  name: string;
  subtitle: string;
  startX: number;
  startZ: number;
  startYaw: number;
  targetX: number;
  targetZ: number;
  targetRadius: number;
  isFullCircuit?: boolean;
}

export const EXTREME_CHALLENGES: ExtremeChallengeSpec[] = [
  {
    id: 'beast-drop',
    name: 'THE BEAST DROP',
    subtitle: 'Full-throttle runway into the signature 7.4m mega sand jump & sloped landing',
    startX: 142,
    startZ: -52,
    startYaw: Math.PI, // Facing +Z toward takeoff ramp
    targetX: 142,
    targetZ: 64,
    targetRadius: 18,
  },
  {
    id: 'whoops',
    name: 'WHOOPS CHALLENGE',
    subtitle: 'Rhythmic consecutive sand bumps testing suspension rebound and stability',
    startX: -34,
    startZ: -138,
    startYaw: Math.PI, // Facing +Z through whoops
    targetX: -34,
    targetZ: -44,
    targetRadius: 16,
  },
  {
    id: 'banked-corners',
    name: 'BANKED CORNER CHALLENGE',
    subtitle: 'High-speed drift across raised outer sand berms in the SE basin',
    startX: 118,
    startZ: 72,
    startYaw: -0.6,
    targetX: 52,
    targetZ: 120,
    targetRadius: 18,
  },
  {
    id: 'deep-sand',
    name: 'DEEP SAND SURVIVAL',
    subtitle: 'Power through ultra-loose sand traps using 4L & Diff Locks without bogging down',
    startX: 76,
    startZ: -74,
    startYaw: Math.PI,
    targetX: 76,
    targetZ: -8,
    targetRadius: 16,
  },
  {
    id: 'dune-climb',
    name: 'TECHNICAL DUNE CLIMB',
    subtitle: 'Climb the steep side-slope & outer perimeter dunes without rolling over',
    startX: -148,
    startZ: -55,
    startYaw: Math.PI * 0.88,
    targetX: -182,
    targetZ: 28,
    targetRadius: 18,
  },
  {
    id: 'full-extreme',
    name: 'FULL EXTREME CIRCUIT',
    subtitle: 'Complete 12-checkpoint Dune Basin Rally through the upgraded arena',
    startX: 0,
    startZ: 0,
    startYaw: 0,
    targetX: 0,
    targetZ: -14,
    targetRadius: 15,
    isFullCircuit: true,
  },
];

export function getChallengeSpawn(id: string): { x: number; y: number; z: number; yaw: number } {
  const c = EXTREME_CHALLENGES.find((item) => item.id === id) ?? EXTREME_CHALLENGES[0];
  return {
    x: c.startX,
    y: getTerrainHeight(c.startX, c.startZ) + 2.2,
    z: c.startZ,
    yaw: c.startYaw,
  };
}

const CHALLENGE_BEST_KEY = 'desert_beast_extreme_bests_v1';

export function loadChallengeBests(): Record<string, { time: number; maxJumpM: number }> {
  try {
    const raw = localStorage.getItem(CHALLENGE_BEST_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveChallengeBest(id: string, time: number, maxJumpM: number) {
  try {
    const all = loadChallengeBests();
    const prev = all[id];
    all[id] = {
      time: prev ? Math.min(prev.time, time) : time,
      maxJumpM: prev ? Math.max(prev.maxJumpM, maxJumpM) : maxJumpM,
    };
    localStorage.setItem(CHALLENGE_BEST_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}
