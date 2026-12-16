'use client';

import React, { useEffect, useRef } from 'react';
import type { GrainVisual } from '@/types/sampler';

interface WaveformCanvasProps {
  peaks: number[];
  position: number; // 0..1
  spray: number; // 0..1
  accentColor: string;
  grains: GrainVisual[];
  sampleTitle: string;
  durationSec: number;
  freeze: boolean;
  onPositionChange: (pos: number) => void;
}

export function WaveformCanvas({
  peaks,
  position,
  spray,
  accentColor,
  grains,
  sampleTitle,
  durationSec,
  freeze,
  onPositionChange,
}: WaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    const w = rect.width;
    const h = rect.height;
    const midY = h / 2;

    // Clear OLED background
    ctx.fillStyle = '#090b0d';
    ctx.fillRect(0, 0, w, h);

    // Subtle center zero-crossing line
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    // Spray window highlight band
    const halfSprayW = (spray * 0.5) * w;
    const posX = position * w;
    ctx.fillStyle = `${accentColor}1c`;
    ctx.fillRect(Math.max(0, posX - halfSprayW), 0, Math.min(w, halfSprayW * 2), h);

    // Waveform bars
    if (peaks.length > 0) {
      const barW = w / peaks.length;
      for (let i = 0; i < peaks.length; i++) {
        const x = i * barW;
        const amp = Math.max(0.02, peaks[i]) * (h * 0.42);
        const normX = i / peaks.length;
        const inSpray = Math.abs(normX - position) <= spray * 0.5 + 0.015;
        ctx.fillStyle = inSpray ? accentColor : 'rgba(180, 192, 206, 0.32)';
        ctx.fillRect(x, midY - amp, Math.max(1, barW - 1), amp * 2);
      }
    }

    // Active live grain particles from AudioWorklet telemetry
    for (const g of grains) {
      const gx = g.pos * w;
      const gy = midY + g.pan * (h * 0.34);
      const env = Math.sin(Math.PI * Math.max(0, Math.min(1, g.age)));
      const radius = 2.2 + env * 3.8;
      ctx.beginPath();
      ctx.arc(gx, gy, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + env * 0.7})`;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(gx, 10);
      ctx.lineTo(gx, h - 10);
      ctx.strokeStyle = `${accentColor}${Math.round(env * 90)
        .toString(16)
        .padStart(2, '0')}`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Main grain playhead cursor
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(posX, 0);
    ctx.lineTo(posX, h);
    ctx.stroke();

    // Cursor triangle marker
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(posX - 5, 0);
    ctx.lineTo(posX + 5, 0);
    ctx.lineTo(posX, 7);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }, [peaks, position, spray, accentColor, grains]);

  const updatePosFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onPositionChange(x);
  };

  return (
    <div
      className="waveform-screen"
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updatePosFromEvent(e);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) updatePosFromEvent(e);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
    >
      <canvas ref={canvasRef} />
      <div className="waveform-overlay-info mono">
        <span>{sampleTitle || 'No sample loaded'}</span>
        <span>
          POS {(position * 100).toFixed(1)}% · {durationSec.toFixed(2)}s · {grains.length} GRAINS
          {freeze ? ' · FROZEN' : ''}
        </span>
      </div>
    </div>
  );
}
