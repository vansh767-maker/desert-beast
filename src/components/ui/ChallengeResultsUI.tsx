import React from 'react';
import { RotateCcw, Compass, Trophy } from 'lucide-react';
import { useGameStore, formatTimer } from '../../game/store';
import { EXTREME_CHALLENGES } from '../../game/extremeChallenges';
import { desertAudio } from '../../game/audio';

export const ChallengeResultsUI: React.FC = () => {
  const ch = useGameStore((s) => s.challenge);
  const telemetry = useGameStore((s) => s.telemetry);
  const startChallenge = useGameStore((s) => s.startChallenge);
  const exitChallenge = useGameStore((s) => s.exitChallenge);

  const spec = EXTREME_CHALLENGES.find((c) => c.id === ch.challengeId) ?? EXTREME_CHALLENGES[0];
  const best = ch.bests[ch.challengeId];

  return (
    <div className="modal-backdrop">
      <div className="panel-card" style={{ width: 'min(520px, 100%)' }}>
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
              EXTREME CHALLENGE COMPLETE
            </div>
            <div className="panel-title">{spec.name}</div>
          </div>
          <Trophy size={30} color="#f59e0b" />
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 10,
            padding: '12px 14px',
            borderRadius: 12,
            background: 'rgba(245, 158, 11, 0.12)',
            border: '1px solid rgba(245, 158, 11, 0.35)',
          }}
        >
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'rgba(255,255,255,0.65)' }}>
              COMPLETION TIME
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 40, fontWeight: 800, fontStyle: 'italic', color: '#fde68a' }}>
              {formatTimer(ch.elapsedTime)}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'rgba(255,255,255,0.65)' }}>
              MAX AIR JUMP
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 36, fontWeight: 800, fontStyle: 'italic' }}>
              {ch.maxJumpM.toFixed(1)}m
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 12, fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>
          <div className="garage-card" style={{ padding: 10 }}>
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9 }}>MAX SPEED</div>
            <div>{ch.maxSpeedKmh} km/h</div>
          </div>
          <div className="garage-card" style={{ padding: 10 }}>
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9 }}>DAMAGE / RECOV</div>
            <div>{telemetry.damage}% • {ch.recoveries}</div>
          </div>
          <div className="garage-card" style={{ padding: 10 }}>
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9 }}>BEST TIME</div>
            <div style={{ color: 'var(--accent)' }}>{best ? formatTimer(best.time) : formatTimer(ch.elapsedTime)}</div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 18 }}>
          <button
            className="btn-play"
            style={{ fontSize: 18, padding: '12px 14px', justifyContent: 'center', gap: 8 }}
            onClick={() => {
              desertAudio.playClick();
              startChallenge(ch.challengeId);
            }}
          >
            <RotateCcw size={16} />
            RETRY
          </button>
          <button
            className="btn-menu"
            style={{ fontSize: 16, padding: '12px 14px', justifyContent: 'center', gap: 8 }}
            onClick={() => {
              desertAudio.playClick();
              exitChallenge();
            }}
          >
            <Compass size={16} />
            FREE ROAM
          </button>
        </div>
      </div>
    </div>
  );
};
