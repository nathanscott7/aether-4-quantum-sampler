'use client';

import React, { useRef } from 'react';

interface RotaryKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  logarithmic?: boolean;
  accentColor?: string;
  formatValue?: (v: number) => string;
  midiBadge?: string;
  midiTarget?: string;
  isMidiLearnMode?: boolean;
  isMidiLearnActive?: boolean;
  onMidiLearnSelect?: (target: string) => void;
  onChange: (value: number) => void;
}

export function RotaryKnob({
  label,
  value,
  min,
  max,
  step,
  defaultValue,
  logarithmic = false,
  accentColor = '#f59e0b',
  formatValue,
  midiBadge,
  midiTarget,
  isMidiLearnMode = false,
  isMidiLearnActive = false,
  onMidiLearnSelect,
  onChange,
}: RotaryKnobProps) {
  const dragRef = useRef<{ startY: number; startNorm: number } | null>(null);

  const toNorm = (v: number): number => {
    const clamped = Math.max(min, Math.min(max, v));
    if (logarithmic && min > 0) {
      return Math.log(clamped / min) / Math.log(max / min);
    }
    return (clamped - min) / (max - min);
  };

  const fromNorm = (norm: number): number => {
    const n = Math.max(0, Math.min(1, norm));
    let raw = logarithmic && min > 0 ? min * Math.pow(max / min, n) : min + n * (max - min);
    if (step) {
      raw = Math.round(raw / step) * step;
    }
    return Math.max(min, Math.min(max, raw));
  };

  const norm = toNorm(value);
  const startAngle = -135;
  const endAngle = 135;
  const angle = startAngle + norm * (endAngle - startAngle);

  const polarToCartesian = (cx: number, cy: number, r: number, deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const describeArc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
    const start = polarToCartesian(cx, cy, r, a1);
    const end = polarToCartesian(cx, cy, r, a0);
    const largeArc = a1 - a0 <= 180 ? '0' : '1';
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isMidiLearnMode && midiTarget && onMidiLearnSelect) {
      e.preventDefault();
      onMidiLearnSelect(midiTarget);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startNorm: norm };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dy = dragRef.current.startY - e.clientY;
    const sensitivity = e.shiftKey ? 450 : 150;
    const nextNorm = Math.max(0, Math.min(1, dragRef.current.startNorm + dy / sensitivity));
    onChange(fromNorm(nextNorm));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleDoubleClick = () => {
    if (defaultValue !== undefined) {
      onChange(defaultValue);
    }
  };

  const display = formatValue ? formatValue(value) : value.toFixed(2);
  const pointerPos = polarToCartesian(26, 26, 13, angle);

  return (
    <div className="knob-wrap">
      <div
        className={`knob-dial ${isMidiLearnMode ? 'midi-learn-target' : ''}`}
        style={isMidiLearnActive ? { outline: '2px solid #14b8a6', borderRadius: '50%' } : undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        title={`${label}: ${display}${midiBadge ? ` (${midiBadge})` : ''} — Drag vertically, Shift for fine, Double-click to reset`}
      >
        <svg width="52" height="52" viewBox="0 0 52 52">
          {/* Background Track */}
          <path
            d={describeArc(26, 26, 21, startAngle, endAngle)}
            fill="none"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Value Arc */}
          {norm > 0.005 && (
            <path
              d={describeArc(26, 26, 21, startAngle, angle)}
              fill="none"
              stroke={accentColor}
              strokeWidth="3"
              strokeLinecap="round"
            />
          )}
          {/* Machined Knob Cap */}
          <circle cx="26" cy="26" r="15.5" fill="#1c2026" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
          <circle cx="26" cy="26" r="12.5" fill="#14171b" />
          {/* Indicator Notch */}
          <line
            x1="26"
            y1="26"
            x2={pointerPos.x}
            y2={pointerPos.y}
            stroke={accentColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <span className="knob-label">{label}</span>
      <span className="knob-value mono">{display}</span>
      {midiBadge && <span className="knob-cc-badge mono">{midiBadge}</span>}
    </div>
  );
}
