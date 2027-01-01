import React, { useState } from 'react';
import { ArrowLeft, Play, Zap } from 'lucide-react';
import { useGameStore, formatTimer } from '../../game/store';
import { EXTREME_CHALLENGES } from '../../game/extremeChallenges';
import { desertAudio } from '../../game/audio';

export const ChallengeIntroUI: React.FC = () => {
  const setMode = useGameStore((s) => s.setMode);
  const startChallenge = useGameStore((s) => s.startChallenge);
  const bests = useGameStore((s) => s.challenge.bests);
  const [selectedId, setSelectedId] = useState('beast-drop');

  const activeSpec = EXTREME_CHALLENGES.find((c) => c.id === selectedId) ?? EXTREME_CHALLENGES[0];
  const best = bests[selectedId];

  return (
    <div className="modal-backdrop">
      <div className="panel-card" style={{ width: 'min(640px, 100%)' }}>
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
              OFF-ROAD STUNT & OBSTACLE ARENA
            </div>
            <div className="panel-title">EXTREME CHALLENGE</div>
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

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {EXTREME_CHALLENGES.map((c) => {
            const isSel = c.id === selectedId;
            const b = bests[c.id];
            return (
              <button
                key={c.id}
                onClick={() => {
                  desertAudio.playClick();
                  setSelectedId(c.id);
                }}
                style={{
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: isSel ? '1px solid var(--accent)' : '1px solid rgba(255,255,255,0.1)',
                  background: isSel ? 'rgba(245, 158, 11, 0.16)' : 'rgba(255,255,255,0.03)',
                }}
              >
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 19,
                    fontWeight: 800,
                    fontStyle: 'italic',
                  }}
                >
                  {c.name}
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'rgba(255,255,255,0.58)', marginTop: 2 }}>
                  {b ? `BEST ${formatTimer(b.time)} • JUMP ${b.maxJumpM.toFixed(1)}m` : 'NO RECORD YET'}
                </div>
              </button>
            );
          })}
        </div>

        <div
          style={{
            marginTop: 14,
            padding: '12px 14px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <div style={{ fontSize: 13.5, color: 'rgba(255,255,255,0.84)', lineHeight: 1.5 }}>
            {activeSpec.subtitle}
          </div>
          {best && (
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: '#fde68a', marginTop: 6 }}>
              PERSONAL BEST: {formatTimer(best.time)} • MAX JUMP: {best.maxJumpM.toFixed(1)}m
            </div>
          )}
        </div>

        <button
          className="btn-play"
          style={{ width: '100%', marginTop: 18, justifyContent: 'center', gap: 10 }}
          onClick={() => {
            desertAudio.unlock();
            desertAudio.playClick();
            startChallenge(selectedId);
          }}
        >
          <Zap size={20} />
          LAUNCH CHALLENGE
          <Play size={18} fill="currentColor" />
        </button>
      </div>
    </div>
  );
};
