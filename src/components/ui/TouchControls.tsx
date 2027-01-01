import React from 'react';
import { ChevronLeft, ChevronRight, ArrowUp, ArrowDown } from 'lucide-react';
import { useGameStore } from '../../game/store';

export const TouchControls: React.FC = () => {
  const show = useGameStore((s) => s.settings.showTouchControls);
  const setInput = useGameStore((s) => s.setInput);

  if (!show) return null;

  const bind = (key: 'forward' | 'backward' | 'left' | 'right' | 'handbrake') => ({
    onPointerDown: () => setInput({ [key]: true }),
    onPointerUp: () => setInput({ [key]: false }),
    onPointerLeave: () => setInput({ [key]: false }),
    onPointerCancel: () => setInput({ [key]: false }),
  });

  return (
    <div className="touch-controls">
      <div className="touch-group">
        <button className="touch-btn" {...bind('left')} aria-label="Steer Left">
          <ChevronLeft size={28} />
        </button>
        <button className="touch-btn" {...bind('right')} aria-label="Steer Right">
          <ChevronRight size={28} />
        </button>
      </div>

      <div className="touch-group">
        <button
          className="touch-btn"
          style={{ width: 54, height: 54, fontSize: 10 }}
          {...bind('handbrake')}
        >
          HB
        </button>
        <button className="touch-btn" {...bind('backward')} aria-label="Brake or Reverse">
          <ArrowDown size={24} />
        </button>
        <button
          className="touch-btn"
          style={{ background: 'rgba(245, 158, 11, 0.35)', borderColor: '#f59e0b' }}
          {...bind('forward')}
          aria-label="Accelerate"
        >
          <ArrowUp size={26} />
        </button>
      </div>
    </div>
  );
};
