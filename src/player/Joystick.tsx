import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { input, joystickPace } from './input';

export function Joystick() {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef<number | null>(null);
  const R = 50;

  const move = (e: ReactPointerEvent) => {
    if (active.current !== e.pointerId || !base.current) return;
    const rect = base.current.getBoundingClientRect();
    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
    setKnob({ x: dx, y: dy });
    input.joyForward = -dy / R;
    input.joyTurn = -dx / R;
    input.joyRun = joystickPace(Math.min(1, len / R), input.joyRun);
  };
  const end = () => {
    active.current = null;
    setKnob({ x: 0, y: 0 });
    input.joyForward = 0;
    input.joyTurn = 0;
    input.joyRun = false;
  };

  return (
    <div
      ref={base}
      onPointerDown={(e) => { active.current = e.pointerId; (e.target as HTMLElement).setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      style={{
        position: 'fixed', left: 24, bottom: 24, width: 120, height: 120, borderRadius: '50%',
        background: 'rgba(243,233,216,0.18)', border: '2px solid rgba(243,233,216,0.5)', touchAction: 'none',
      }}
    >
      <div style={{
        position: 'absolute', left: 60 - 24 + knob.x, top: 60 - 24 + knob.y, width: 48, height: 48,
        borderRadius: '50%', background: 'rgba(242,140,40,0.85)', pointerEvents: 'none',
      }} />
    </div>
  );
}
