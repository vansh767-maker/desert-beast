import React from 'react';
import { ArrowLeft, Play, Lightbulb, Wrench } from 'lucide-react';
import { useGameStore } from '../../game/store';
import { VEHICLES } from '../../game/vehicles';
import { desertAudio } from '../../game/audio';

export const GarageUI: React.FC = () => {
  const setMode = useGameStore((s) => s.setMode);
  const selectedVehicleId = useGameStore((s) => s.selectedVehicleId);
  const setSelectedVehicle = useGameStore((s) => s.setSelectedVehicle);
  const vehicleColor = useGameStore((s) => s.vehicleColor);
  const setVehicleColor = useGameStore((s) => s.setVehicleColor);
  const headlightsOn = useGameStore((s) => s.headlightsOn);
  const toggleHeadlights = useGameStore((s) => s.toggleHeadlights);
  const condition = useGameStore((s) => s.condition);
  const repairVehicle = useGameStore((s) => s.repairVehicle);

  const needsRepair =
    condition.engine < 100 ||
    condition.body < 100 ||
    condition.suspension < 100 ||
    condition.tires < 100 ||
    condition.brakes < 100;

  const spec = VEHICLES.find((v) => v.id === selectedVehicleId) ?? VEHICLES[0];

  return (
    <div className="garage-overlay">
      {/* Left side: Back + Vehicle selector + Paint */}
      <div className="garage-side">
        <div style={{ display: 'flex', gap: 10 }}>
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
          <button
            className={`pill-btn ${headlightsOn ? 'active' : ''}`}
            onClick={() => {
              desertAudio.playClick();
              toggleHeadlights();
            }}
          >
            <Lightbulb size={15} />
            Lights
          </button>
        </div>

        <div className="garage-card">
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              letterSpacing: '0.18em',
              color: 'var(--accent)',
              marginBottom: 8,
            }}
          >
            GARAGE SHOWROOM
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {VEHICLES.map((v) => (
              <button
                key={v.id}
                onClick={() => {
                  desertAudio.playClick();
                  setSelectedVehicle(v.id);
                }}
                style={{
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border:
                    v.id === spec.id
                      ? '1px solid var(--accent)'
                      : '1px solid rgba(255,255,255,0.1)',
                  background:
                    v.id === spec.id
                      ? 'rgba(245, 158, 11, 0.16)'
                      : 'rgba(255,255,255,0.03)',
                }}
              >
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 22,
                    fontWeight: 800,
                    fontStyle: 'italic',
                    letterSpacing: '0.04em',
                  }}
                >
                  {v.name}
                </div>
                <div style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.6)', fontFamily: 'var(--font-mono)' }}>
                  {v.classLabel}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="garage-card">
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              letterSpacing: '0.16em',
              color: 'rgba(255,255,255,0.65)',
            }}
          >
            FACTORY PAINT
          </div>
          <div className="swatch-row">
            {spec.colors.map((c) => (
              <button
                key={c.hex}
                className={`swatch ${vehicleColor === c.hex ? 'active' : ''}`}
                style={{ backgroundColor: c.hex }}
                title={c.name}
                onClick={() => {
                  desertAudio.playClick();
                  setVehicleColor(c.hex);
                }}
              />
            ))}
          </div>
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', marginTop: 10 }}>
            Drag anywhere on the vehicle to orbit • Scroll to zoom
          </div>
        </div>
      </div>

      {/* Right side: Vehicle Specs & Drive */}
      <div className="garage-side" style={{ justifyContent: 'space-between' }}>
        <div className="garage-card">
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 38,
              fontWeight: 800,
              fontStyle: 'italic',
              lineHeight: 0.95,
            }}
          >
            {spec.name}
          </div>
          <p style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.72)', marginTop: 8, lineHeight: 1.5 }}>
            {spec.tagline}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 10,
              marginTop: 14,
              padding: '10px 0',
              borderTop: '1px solid rgba(255,255,255,0.1)',
              borderBottom: '1px solid rgba(255,255,255,0.1)',
              fontFamily: 'var(--font-mono)',
              fontSize: 11.5,
            }}
          >
            <div>
              <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9.5 }}>POWER</div>
              <div>{spec.powerHp} HP</div>
            </div>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9.5 }}>TORQUE</div>
              <div>{spec.torqueNm} Nm</div>
            </div>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9.5 }}>WEIGHT</div>
              <div>{spec.weightKg} kg</div>
            </div>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9.5 }}>TOP SPEED</div>
              <div>{spec.topSpeedKmh} km/h</div>
            </div>
          </div>

          {[
            ['POWER', spec.stats.power],
            ['TOP SPEED', spec.stats.speed],
            ['HANDLING', spec.stats.handling],
            ['DURABILITY', spec.stats.durability],
            ['OFF-ROAD', spec.stats.offroad],
          ].map(([label, val]) => (
            <div key={label as string} className="spec-row">
              <div className="spec-head">
                <span>{label}</span>
                <span>{val}</span>
              </div>
              <div className="spec-track">
                <div className="spec-fill" style={{ width: `${val}%` }} />
              </div>
            </div>
          ))}
        </div>

        <div className="garage-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              letterSpacing: '0.16em',
              color: needsRepair ? '#f59e0b' : '#22c55e',
              marginBottom: 8,
            }}
          >
            <span>SERVICE BAY</span>
            <span>{needsRepair ? 'DAMAGE DETECTED' : '100% READY'}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {(
              [
                ['body', 'BODY', condition.body],
                ['engine', 'ENGINE', condition.engine],
                ['suspension', 'SUSP.', condition.suspension],
                ['tires', 'TIRES', condition.tires],
                ['brakes', 'BRAKES', condition.brakes],
              ] as const
            ).map(([key, label, val]) => (
              <button
                key={key}
                onClick={() => {
                  desertAudio.playClick();
                  repairVehicle(key);
                }}
                style={{
                  padding: '6px 8px',
                  borderRadius: 6,
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: val < 100 ? 'rgba(245, 158, 11, 0.14)' : 'rgba(255,255,255,0.03)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 9.5,
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>{label}</span>
                <span style={{ color: val < 50 ? '#ef4444' : val < 100 ? '#f59e0b' : '#22c55e' }}>
                  {val}%
                </span>
              </button>
            ))}
            <button
              onClick={() => {
                desertAudio.playClick();
                repairVehicle('all');
              }}
              style={{
                padding: '6px 8px',
                borderRadius: 6,
                border: '1px solid var(--accent)',
                background: 'rgba(245, 158, 11, 0.22)',
                color: '#fde68a',
                fontFamily: 'var(--font-mono)',
                fontSize: 9.5,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
              }}
            >
              <Wrench size={11} />
              ALL
            </button>
          </div>
        </div>

        <button
          className="btn-play"
          style={{ width: '100%' }}
          onClick={() => {
            desertAudio.unlock();
            desertAudio.playClick();
            setMode('playing');
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            <Play size={20} fill="currentColor" />
            DRIVE NOW
          </span>
        </button>
      </div>
    </div>
  );
};
