'use client';

import React from 'react';
import type { ChannelSequencer, MicrotonalScale, SequencerStep } from '@/types/sampler';
import { degreeToCents } from '@/lib/microtonal';

interface StepSequencerProps {
  sequencer: ChannelSequencer;
  currentStep: number;
  accentColor: string;
  scale: MicrotonalScale;
  onChange: (next: ChannelSequencer) => void;
}

export function StepSequencer({
  sequencer,
  currentStep,
  accentColor,
  scale,
  onChange,
}: StepSequencerProps) {
  const updateStep = (idx: number, patch: Partial<SequencerStep>) => {
    const steps = sequencer.steps.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChange({ ...sequencer, steps });
  };

  const applyEuclidean = (pulses: number) => {
    const len = sequencer.length;
    const steps = sequencer.steps.map((s, i) => {
      if (i >= len) return s;
      const hit = Math.floor(((i + 1) * pulses) / len) > Math.floor((i * pulses) / len);
      return { ...s, active: hit };
    });
    onChange({ ...sequencer, steps });
  };

  const randomizePattern = () => {
    const scaleLen = Math.max(5, scale.cents.length);
    const steps = sequencer.steps.map((s) => ({
      ...s,
      active: Math.random() < 0.48,
      degree: Math.floor(Math.random() * scaleLen) - Math.floor(scaleLen / 3),
      velocity: Number((0.45 + Math.random() * 0.55).toFixed(2)),
      probability: Math.random() < 0.8 ? 1 : Number((0.5 + Math.random() * 0.45).toFixed(2)),
      ratchet: (Math.random() < 0.16 ? (Math.random() < 0.5 ? 2 : 3) : 1) as 1 | 2 | 3 | 4,
    }));
    onChange({ ...sequencer, steps });
  };

  const clearPattern = () => {
    const steps = sequencer.steps.map((s) => ({
      ...s,
      active: false,
      degree: 0,
      ratchet: 1 as const,
      probability: 1,
    }));
    onChange({ ...sequencer, steps });
  };

  const activeStepLocal = currentStep >= 0 ? currentStep % Math.max(1, sequencer.length) : -1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="dsp-section-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`hw-btn sm ${sequencer.enabled ? 'active' : ''}`}
            onClick={() => onChange({ ...sequencer, enabled: !sequencer.enabled })}
          >
            {sequencer.enabled ? 'SEQ ON' : 'SEQ OFF'}
          </button>

          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)' }}>
            LEN
            <select
              className="hw-select sm mono"
              value={sequencer.length}
              onChange={(e) => onChange({ ...sequencer, length: Number(e.target.value) })}
            >
              {[4, 5, 6, 7, 8, 12, 16].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)' }}>
            DIV
            <select
              className="hw-select sm mono"
              value={sequencer.division}
              onChange={(e) =>
                onChange({ ...sequencer, division: e.target.value as ChannelSequencer['division'] })
              }
            >
              <option value="1/16">1/16</option>
              <option value="1/8">1/8</option>
              <option value="1/4">1/4</option>
            </select>
          </label>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
          <button type="button" className="hw-btn sm" onClick={() => applyEuclidean(5)}>
            EUC 5
          </button>
          <button type="button" className="hw-btn sm" onClick={() => applyEuclidean(7)}>
            EUC 7
          </button>
          <button type="button" className="hw-btn sm" onClick={randomizePattern}>
            RAND
          </button>
          <button type="button" className="hw-btn sm" onClick={clearPattern}>
            CLEAR
          </button>
        </div>
      </div>

      <div className="seq-grid" style={{ ['--ch-accent' as string]: accentColor }}>
        {sequencer.steps.map((step, i) => {
          const isCurrent = sequencer.enabled && i === activeStepLocal;
          const outOfRange = i >= sequencer.length;
          const cents = degreeToCents(step.degree, scale);
          return (
            <div
              key={i}
              className={`seq-step ${step.active ? 'is-active' : ''} ${isCurrent ? 'is-current' : ''} ${
                outOfRange ? 'is-out-of-range' : ''
              }`}
            >
              <button
                type="button"
                className="seq-pad-btn mono"
                onClick={() => updateStep(i, { active: !step.active })}
                title={`Step ${i + 1} (${cents.toFixed(0)}¢)`}
              >
                {i + 1}
              </button>

              {/* Microtonal Scale Degree */}
              <input
                type="number"
                className="seq-mini-input mono"
                min={-12}
                max={24}
                value={step.degree}
                onChange={(e) => updateStep(i, { degree: Math.max(-12, Math.min(24, Number(e.target.value) || 0)) })}
                title={`Scale degree (${cents.toFixed(1)}¢)`}
              />

              {/* Ratchet toggle 1x..4x */}
              <button
                type="button"
                className="mini-toggle mono"
                style={{ width: '100%' }}
                onClick={() =>
                  updateStep(i, { ratchet: ((step.ratchet % 4) + 1) as 1 | 2 | 3 | 4 })
                }
                title="Step Ratchet (retriggers per step)"
              >
                {step.ratchet}x
              </button>

              {/* Velocity slider */}
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={step.velocity}
                onChange={(e) => updateStep(i, { velocity: Number(e.target.value) })}
                className="mini-fader"
                title={`Velocity ${Math.round(step.velocity * 100)}%`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
