'use client';

import React from 'react';
import { Sliders, RotateCcw, Radio } from 'lucide-react';
import type { MidiLogEntry, MidiMapping } from '@/types/sampler';
import type { MidiDeviceInfo } from '@/lib/midiEngine';

interface AlesisVI49PanelProps {
  devices: MidiDeviceInfo[];
  midiSupported: boolean;
  mappings: MidiMapping[];
  logs: MidiLogEntry[];
  isMidiLearnMode: boolean;
  learnTarget: string | null;
  onConnectMidi: () => void;
  onToggleMidiLearn: () => void;
  onResetDefaults: () => void;
  onSimulateAction: (target: string, value: number) => void;
}

export function AlesisVI49Panel({
  devices,
  midiSupported,
  mappings,
  logs,
  isMidiLearnMode,
  learnTarget,
  onConnectMidi,
  onToggleMidiLearn,
  onResetDefaults,
  onSimulateAction,
}: AlesisVI49PanelProps) {
  const pads = mappings.filter((m) => m.id.startsWith('pad-'));
  const buttons = mappings.filter((m) => m.id.startsWith('btn-'));
  const knobs = mappings.filter((m) => m.id.startsWith('knob-'));

  const hasAlesis = devices.some((d) => d.isAlesisVI49);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="dsp-section-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="section-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sliders size={13} />
            Alesis VI49 Controller Map
          </span>
          <span className="lcd-box" style={{ height: 24, padding: '0 8px' }}>
            <span className={`status-dot ${devices.length > 0 ? 'online' : 'offline'}`} />
            <span className="mono" style={{ fontSize: 10 }}>
              {hasAlesis
                ? 'ALESIS VI49 DETECTED'
                : devices.length > 0
                ? `${devices[0].name}`
                : midiSupported
                ? 'NO MIDI DEVICE CONNECTED'
                : 'WEB MIDI UNSUPPORTED'}
            </span>
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="hw-btn sm" onClick={onConnectMidi}>
            <Radio size={11} />
            Scan MIDI
          </button>
          <button
            type="button"
            className={`hw-btn sm ${isMidiLearnMode ? 'active-teal' : ''}`}
            onClick={onToggleMidiLearn}
          >
            {isMidiLearnMode ? (learnTarget ? `Twist Knob for ${learnTarget}` : 'MIDI Learn ON') : 'MIDI Learn'}
          </button>
          <button type="button" className="hw-btn sm" onClick={onResetDefaults}>
            <RotateCcw size={11} />
            Reset VI49 Defaults
          </button>
        </div>
      </div>

      <div className="vi49-layout">
        {/* 16 Velocity Pads (Clickable virtual surface too!) */}
        <div className="dsp-section">
          <div className="section-label">16 Velocity Pads (Notes 36–51 · Click to test)</div>
          <div className="vi49-pad-grid">
            {pads.map((pad, idx) => (
              <button
                key={pad.id}
                type="button"
                className="vi49-pad"
                onMouseDown={() => onSimulateAction(pad.target, 0.9)}
              >
                <span className="mono" style={{ fontSize: 9, color: 'var(--accent-sky)' }}>
                  P{idx + 1} · N{pad.number}
                </span>
                <span style={{ fontSize: 10, fontWeight: 600, lineHeight: 1.2 }}>{pad.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 12 Knobs + 36 Buttons Summary & Live MIDI Monitor */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="dsp-section">
            <div className="section-label">12 Assignable Knobs (CC 20–31 · Active Channel)</div>
            <div className="vi49-btn-matrix">
              {knobs.map((k, idx) => (
                <div key={k.id} className="vi49-hw-btn mono" title={`${k.hardwareControl}: ${k.label}`}>
                  <div style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>
                    K{idx + 1}·CC{k.number}
                  </div>
                  <div style={{ fontSize: 8, color: 'var(--text-secondary)', marginTop: 2 }}>{k.label}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="dsp-section">
            <div className="section-label">36 Assignable Buttons (CC 48–83 · Click to trigger)</div>
            <div className="vi49-btn-matrix">
              {buttons.slice(0, 18).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className="vi49-hw-btn mono"
                  onClick={() => onSimulateAction(b.target, 1)}
                >
                  <div style={{ color: 'var(--accent-teal)' }}>CC{b.number}</div>
                  <div style={{ fontSize: 8 }}>{b.label}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="dsp-section" style={{ maxHeight: 105, overflowY: 'auto' }}>
            <div className="section-label">Live MIDI Monitor</div>
            {logs.length === 0 ? (
              <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                Plug in your Alesis VI49 via USB (Chrome/Edge) and move any knob, pad, button, or key.
              </div>
            ) : (
              logs.slice(0, 8).map((entry, idx) => (
                <div key={`${entry.timestamp}-${idx}`} className="mono" style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                  [{entry.type}] CH{entry.channel} D1:{entry.data1} D2:{entry.data2}{' '}
                  {entry.mappedAction && <span style={{ color: 'var(--accent-amber)' }}>→ {entry.mappedAction}</span>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
