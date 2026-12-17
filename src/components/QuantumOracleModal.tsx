'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Atom, Sparkles, X } from 'lucide-react';
import type { QuantumAnomalyType, QuantumOracleResult, SampleItem } from '@/types/sampler';

interface QuantumOracleModalProps {
  isOpen: boolean;
  activeChannelId: number;
  freesoundKey: string;
  minDuration: number;
  maxDuration: number;
  onClose: () => void;
  onLoadSample: (channelId: number, sample: SampleItem) => Promise<void>;
}

const ANOMALY_DESCRIPTIONS: Record<QuantumAnomalyType, string> = {
  attractor: 'High-density cluster where quantum random points converge tightly.',
  void: 'Low-density sparse pocket avoided by the quantum distribution.',
  anomaly: 'Auto-selects whichever of Attractor or Void exhibits the highest Z-score.',
  chaos: 'Raw single-point quantum collapse with zero spatial averaging.',
};

export function QuantumOracleModal({
  isOpen,
  activeChannelId,
  freesoundKey,
  minDuration,
  maxDuration,
  onClose,
  onLoadSample,
}: QuantumOracleModalProps) {
  const [intention, setIntention] = useState('');
  const [anomalyType, setAnomalyType] = useState<QuantumAnomalyType>('attractor');
  const [focusCountdown, setFocusCountdown] = useState<number | null>(null);
  const [isCollapsing, setIsCollapsing] = useState(false);
  const [result, setResult] = useState<QuantumOracleResult | null>(null);
  const [resolvedSample, setResolvedSample] = useState<SampleItem | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!result || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 260;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.save();
    ctx.scale(dpr, dpr);

    // Dark recessed radar canvas
    ctx.fillStyle = '#07090b';
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric rings
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (const r of [40, 80, 118]) {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Plot all 200 quantum entropy points
    for (const pt of result.points) {
      const px = pt.x * size;
      const py = pt.y * size;
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.beginPath();
      ctx.arc(px, py, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw collapsed anomaly zone
    const cx = result.center.x * size;
    const cy = result.center.y * size;
    const rad = Math.max(16, result.radius * size);
    const color =
      result.resolvedType === 'attractor'
        ? '#14b8a6'
        : result.resolvedType === 'void'
        ? '#f59e0b'
        : '#38bdf8';

    ctx.fillStyle = `${color}22`;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshair at anomaly center
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy);
    ctx.lineTo(cx + 8, cy);
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx, cy + 8);
    ctx.stroke();

    ctx.restore();
  }, [result]);

  if (!isOpen) return null;

  const executeQuantumCollapse = async (targetChannels: number[]) => {
    setIsCollapsing(true);
    setStatusMsg('Harvesting true quantum entropy & computing field density...');
    try {
      const qParams = new URLSearchParams({
        intention: intention || 'Open synchronicity',
        anomalyType,
        includeFreesound: String(Boolean(freesoundKey.trim())),
        t: String(Date.now()),
      });
      const qRes = await fetch(`/api/qrng?${qParams.toString()}`, {
        cache: 'no-store',
      });
      if (!qRes.ok) throw new Error('Quantum RNG endpoint failed');
      const oracle: QuantumOracleResult = await qRes.json();
      setResult(oracle);
      const colLabel = oracle.archiveCollection ? `/${oracle.archiveCollection}` : '';
      setStatusMsg(
        `Collapsed ${oracle.resolvedType.toUpperCase()} (Power ${oracle.power}) -> ${oracle.selectedCategory.toUpperCase()} / ${oracle.selectedSource}${colLabel} (p.${oracle.pageOffset})`
      );

      // Query sample archives using the quantum-collapsed deep coordinates + active length filter
      const headers: Record<string, string> = {};
      if (freesoundKey.trim()) headers['x-freesound-key'] = freesoundKey.trim();

      const params = new URLSearchParams({
        type: oracle.selectedCategory,
        source: oracle.selectedSource,
        page: String(oracle.pageOffset),
        minDuration: String(minDuration),
        maxDuration: String(maxDuration),
        sortBy: 'type',
      });
      if (oracle.archiveCollection) {
        params.set('collection', oracle.archiveCollection);
      }

      let sRes = await fetch(`/api/samples?${params.toString()}`, { headers });
      let sData = sRes.ok ? await sRes.json() : { samples: [] };
      let pool: SampleItem[] = Array.isArray(sData.samples) ? sData.samples : [];

      // Fallback 1: same source & category on page 1 if deep page had no clips in duration window
      if (pool.length === 0) {
        const retryParams = new URLSearchParams({
          type: oracle.selectedCategory,
          source: oracle.selectedSource,
          page: '1',
          minDuration: String(minDuration),
          maxDuration: String(maxDuration),
        });
        sRes = await fetch(`/api/samples?${retryParams.toString()}`, { headers });
        sData = sRes.ok ? await sRes.json() : { samples: [] };
        pool = Array.isArray(sData.samples) ? sData.samples : [];
      }

      // Fallback 2: broaden across all sources in that category
      if (pool.length === 0) {
        const fallbackParams = new URLSearchParams({
          type: oracle.selectedCategory,
          source: 'all',
          page: '1',
          minDuration: String(minDuration),
          maxDuration: String(maxDuration),
        });
        sRes = await fetch(`/api/samples?${fallbackParams.toString()}`, { headers });
        sData = sRes.ok ? await sRes.json() : { samples: [] };
        pool = Array.isArray(sData.samples) ? sData.samples : [];
      }

      if (pool.length > 0) {
        for (let idx = 0; idx < targetChannels.length; idx++) {
          const chId = targetChannels[idx];
          const chosen = pool[(oracle.itemIndex + idx) % pool.length];
          if (idx === 0) setResolvedSample(chosen);
          await onLoadSample(chId, chosen);
        }
        setStatusMsg(
          targetChannels.length > 1
            ? `Loaded 4 quantum-collapsed samples across Channels 1–4.`
            : `Loaded "${pool[oracle.itemIndex % pool.length].title}" into Channel ${targetChannels[0] + 1}.`
        );
      } else {
        setStatusMsg('Quantum point collapsed, but no audio decoded for that page. Try collapsing again.');
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Quantum collapse error');
    } finally {
      setIsCollapsing(false);
    }
  };

  const triggerWithFocusRitual = (targetChannels: number[]) => {
    setFocusCountdown(3);
    let remaining = 3;
    const timer = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(timer);
        setFocusCountdown(null);
        executeQuantumCollapse(targetChannels);
      } else {
        setFocusCountdown(remaining);
      }
    }, 1000);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="oracle-modal" onClick={(e) => e.stopPropagation()}>
        <div className="module-header">
          <div className="module-title-group">
            <Atom size={18} color="#14b8a6" />
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.06em' }}>
                QUANTUM ORACLE // INTENTION SAMPLER
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                Randonautica-inspired quantum vacuum RNG field collapse into online sample archives
              </div>
            </div>
          </div>
          <button type="button" className="hw-btn sm" onClick={onClose}>
            <X size={13} />
            Close
          </button>
        </div>

        <div className="oracle-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label
                htmlFor="quantum-intention"
                style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-secondary)', marginBottom: 6, textTransform: 'uppercase' }}
              >
                1. Set Your Mental Intention
              </label>
              <input
                id="quantum-intention"
                type="text"
                className="hw-input"
                style={{ width: '100%' }}
                placeholder="Hold a thought, mood, or sonic memory (e.g. 'distant thunder over glass')..."
                value={intention}
                onChange={(e) => setIntention(e.target.value)}
              />
            </div>

            <div>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-secondary)', marginBottom: 6, textTransform: 'uppercase' }}>
                2. Select Quantum Anomaly Mode
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                {(['attractor', 'void', 'anomaly', 'chaos'] as QuantumAnomalyType[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`hw-btn ${anomalyType === mode ? 'active-teal' : ''}`}
                    onClick={() => setAnomalyType(mode)}
                  >
                    {mode.toUpperCase()}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                {ANOMALY_DESCRIPTIONS[anomalyType]}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-secondary)', marginBottom: 6, textTransform: 'uppercase' }}>
                3. Collapse Wavefunction & Load
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="hw-btn quantum-btn"
                  disabled={isCollapsing || focusCountdown !== null}
                  onClick={() => triggerWithFocusRitual([activeChannelId])}
                >
                  <Sparkles size={13} />
                  {focusCountdown !== null
                    ? `Hold Intention (${focusCountdown}s)...`
                    : isCollapsing
                    ? 'Collapsing Field...'
                    : `Focus & Load Ch ${activeChannelId + 1}`}
                </button>

                <button
                  type="button"
                  className="hw-btn"
                  disabled={isCollapsing || focusCountdown !== null}
                  onClick={() => executeQuantumCollapse([activeChannelId])}
                >
                  Instant Collapse Ch {activeChannelId + 1}
                </button>

                <button
                  type="button"
                  className="hw-btn active"
                  disabled={isCollapsing || focusCountdown !== null}
                  onClick={() => executeQuantumCollapse([0, 1, 2, 3])}
                >
                  Quantum Quartet (All 4 Ch)
                </button>
              </div>
            </div>

            {statusMsg && (
              <div
                className="mono"
                style={{
                  padding: '8px 10px',
                  background: 'var(--bg-screen)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 6,
                  fontSize: 11,
                  color: '#5eead4',
                }}
              >
                {statusMsg}
              </div>
            )}

            {resolvedSample && (
              <div
                style={{
                  padding: '10px 12px',
                  background: 'rgba(20, 184, 166, 0.07)',
                  border: '1px solid rgba(20, 184, 166, 0.3)',
                  borderRadius: 6,
                }}
              >
                <div style={{ fontSize: 10, color: 'var(--accent-teal)', fontWeight: 700, letterSpacing: '0.08em' }}>
                  MANIFESTED SAMPLE
                </div>
                <div style={{ fontSize: 13, fontWeight: 600, marginTop: 2 }}>{resolvedSample.title}</div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Type: <strong>{resolvedSample.category}</strong> · Source: <strong>{resolvedSample.source}</strong> ·{' '}
                  {resolvedSample.creator}
                </div>
              </div>
            )}
          </div>

          {/* Right Quantum Field Scatter Visualizer */}
          <div className="oracle-field-box">
            <canvas
              ref={canvasRef}
              style={{ width: 260, height: 260, borderRadius: 6, border: '1px solid var(--border-subtle)' }}
            />
            {result ? (
              <div className="mono" style={{ width: '100%', fontSize: 10, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div>
                  TYPE: <span style={{ color: '#5eead4' }}>{result.resolvedType.toUpperCase()}</span> · Z-SCORE:{' '}
                  <span style={{ color: 'var(--accent-amber)' }}>{result.zScore}</span> · PWR:{' '}
                  <span style={{ color: '#fff' }}>{result.power}</span>
                </div>
                <div>
                  COORD: ({result.center.x.toFixed(3)}, {result.center.y.toFixed(3)}) · PAGE {result.pageOffset}
                </div>
                <div>
                  TARGET: {result.selectedSource}
                  {result.archiveCollection ? `/${result.archiveCollection}` : ''} · LEN{' '}
                  {maxDuration === 0 ? `${minDuration}s+` : `${minDuration}–${maxDuration}s`}
                </div>
                <div style={{ fontSize: 9, color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                  ENTROPY: {result.entropyHex}
                </div>
                <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>SRC: {result.entropySource}</div>
              </div>
            ) : (
              <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', textAlign: 'center' }}>
                Awaiting quantum field collapse...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
