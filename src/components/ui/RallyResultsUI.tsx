import React from 'react';
import { RotateCcw, Wrench, Compass, Trophy } from 'lucide-react';
import { useGameStore, formatTimer } from '../../game/store';
import { desertAudio } from '../../game/audio';

export const RallyResultsUI: React.FC = () => {
  const rally = useGameStore((s) => s.rally);
  const telemetry = useGameStore((s) => s.telemetry);
  const startRally = useGameStore((s) => s.startRally);
  const exitRally = useGameStore((s) => s.exitRally);
  const setMode = useGameStore((s) => s.setMode);

  const totalTime = rally.lapTime + rally.penaltySeconds;
  const avgSpeed =
    rally.speedSamplesCount > 0
      ? Math.round(rally.speedSamplesSum / rally.speedSamplesCount)
      : 0;

  // Compute sector durations from cumulative split timestamps
  const sectorDurations = rally.splits.map((s, idx) =>
    idx === 0 ? s : Math.max(0.1, s - rally.splits[idx - 1])
  );
  const bestSector =
    sectorDurations.length > 0 ? Math.min(...sectorDurations) : 0;

  return (
    <div className="modal-backdrop">
      <div className="panel-card" style={{ width: 'min(580px, 100%)' }}>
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
              DUNE BASIN RALLY • FINISH
            </div>
            <div className="panel-title">STAGE COMPLETE</div>
          </div>
          <Trophy size={32} color="#f59e0b" />
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 12,
            padding: '14px 16px',
            borderRadius: 12,
            background: 'rgba(245, 158, 11, 0.12)',
            border: '1px solid rgba(245, 158, 11, 0.38)',
          }}
        >
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'rgba(255,255,255,0.65)' }}>
              FINAL LAP TIME
            </div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 44,
                fontWeight: 800,
                fontStyle: 'italic',
                lineHeight: 1,
                color: '#fde68a',
              }}
            >
              {formatTimer(totalTime)}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'rgba(255,255,255,0.65)' }}>
              PERSONAL BEST
            </div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 32,
                fontWeight: 800,
                fontStyle: 'italic',
                lineHeight: 1.2,
              }}
            >
              {rally.bestTime !== null ? formatTimer(rally.bestTime) : formatTimer(totalTime)}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 10,
            marginTop: 14,
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
          }}
        >
          <div className="garage-card" style={{ padding: 10 }}>
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9 }}>BEST SECTOR</div>
            <div>{formatTimer(bestSector)}</div>
          </div>
          <div className="garage-card" style={{ padding: 10 }}>
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9 }}>AVG / MAX SPD</div>
            <div>
              {avgSpeed} / {rally.maxSpeedKmh} km/h
            </div>
          </div>
          <div className="garage-card" style={{ padding: 10 }}>
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9 }}>RECOVERIES / DMG</div>
            <div>
              {rally.recoveries} (+{rally.penaltySeconds}s) • {telemetry.damage}%
            </div>
          </div>
        </div>

        {/* Sector Splits Grid */}
        <div
          style={{
            marginTop: 14,
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 6,
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
          }}
        >
          {rally.splits.slice(0, 12).map((sp, i) => (
            <div
              key={i}
              style={{
                padding: '5px 8px',
                borderRadius: 6,
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
                display: 'flex',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ color: 'rgba(255,255,255,0.5)' }}>CP{i + 1}</span>
              <span>{formatTimer(sp)}</span>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginTop: 18 }}>
          <button
            className="btn-play"
            style={{ fontSize: 18, padding: '12px 14px', justifyContent: 'center', gap: 8 }}
            onClick={() => {
              desertAudio.playClick();
              startRally();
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
              setMode('garage');
            }}
          >
            <Wrench size={16} />
            GARAGE
          </button>
          <button
            className="btn-menu"
            style={{ fontSize: 16, padding: '12px 14px', justifyContent: 'center', gap: 8 }}
            onClick={() => {
              desertAudio.playClick();
              exitRally();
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
