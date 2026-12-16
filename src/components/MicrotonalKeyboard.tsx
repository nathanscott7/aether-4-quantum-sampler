'use client';

import React from 'react';
import { Upload } from 'lucide-react';
import type { MicrotonalScale } from '@/types/sampler';
import { degreeToCents, degreeToHz } from '@/lib/microtonal';

interface MicrotonalKeyboardProps {
  scales: MicrotonalScale[];
  activeScale: MicrotonalScale;
  rootFreq: number;
  onSelectScale: (scaleId: string) => void;
  onRootFreqChange: (hz: number) => void;
  onImportScala: (file: File) => void;
  onTriggerDegree: (degree: number) => void;
}

export function MicrotonalKeyboard({
  scales,
  activeScale,
  rootFreq,
  onSelectScale,
  onRootFreqChange,
  onImportScala,
  onTriggerDegree,
}: MicrotonalKeyboardProps) {
  const numSteps = Math.min(24, Math.max(8, activeScale.cents.length + 1));
  const degrees = Array.from({ length: numSteps }, (_, i) => i);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="dsp-section-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <select
            className="hw-select sm"
            value={activeScale.id}
            onChange={(e) => onSelectScale(e.target.value)}
          >
            {scales.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.cents.length} notes)
              </option>
            ))}
          </select>

          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)' }}>
            A4 REF
            <input
              type="number"
              className="hw-input sm mono"
              style={{ width: 72 }}
              min={380}
              max={480}
              step={1}
              value={rootFreq}
              onChange={(e) => onRootFreqChange(Math.max(380, Math.min(480, Number(e.target.value) || 440)))}
            />
            Hz
          </label>

          <label className="hw-btn sm" title="Import any Scala (.scl) microtonal tuning file">
            <Upload size={11} />
            Import .SCL
            <input
              type="file"
              accept=".scl,.txt"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportScala(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{activeScale.description}</span>
      </div>

      {/* Playable Microtonal Ribbon */}
      <div className="micro-keys">
        {degrees.map((deg) => {
          const cents = degreeToCents(deg, activeScale);
          const hz = degreeToHz(deg, activeScale, rootFreq);
          const isRoot = deg === 0 || deg === activeScale.cents.length;
          return (
            <button
              key={deg}
              type="button"
              className={`micro-key ${isRoot ? 'root' : ''}`}
              onMouseDown={() => onTriggerDegree(deg)}
              title={`Degree ${deg}: ${cents.toFixed(1)}¢ (${hz.toFixed(1)} Hz)`}
            >
              <span className="mono" style={{ fontSize: 10, fontWeight: 700 }}>
                {isRoot ? '1/1' : `+${deg}`}
              </span>
              <span className="mono" style={{ fontSize: 9, color: 'var(--text-secondary)' }}>
                {Math.round(cents)}¢
              </span>
              <span className="mono" style={{ fontSize: 8, color: 'var(--text-muted)' }}>
                {Math.round(hz)}Hz
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
