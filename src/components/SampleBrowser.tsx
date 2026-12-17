'use client';

import React, { useEffect, useState } from 'react';
import { Database, KeyRound, Play, RefreshCw, Search, Upload } from 'lucide-react';
import type { SampleCategory, SampleItem, SampleSortKey, SampleSource } from '@/types/sampler';

interface SampleBrowserProps {
  channelColors: string[];
  loadingChannelId: number | null;
  freesoundKey: string;
  onFreesoundKeyChange: (key: string) => void;
  minDuration: number;
  maxDuration: number;
  onDurationChange: (minSec: number, maxSec: number) => void;
  onPreview: (sample: SampleItem) => void;
  onLoadSample: (channelId: number, sample: SampleItem) => void;
  onUploadLocalFile: (channelId: number, file: File) => void;
  activeChannelId: number;
}

const CATEGORIES: { id: SampleCategory; label: string }[] = [
  { id: 'all', label: 'All Types' },
  { id: 'drums', label: 'Drums' },
  { id: 'field', label: 'Field' },
  { id: 'instruments', label: 'Inst' },
  { id: 'vocals', label: 'Vocals' },
  { id: 'textures', label: 'Textures' },
  { id: 'fx', label: 'FX' },
  { id: 'ambient', label: 'Ambient' },
];

const SOURCES: { id: SampleSource; label: string }[] = [
  { id: 'all', label: 'All Sources' },
  { id: 'internet-archive', label: 'Internet Archive' },
  { id: 'wikimedia', label: 'Wikimedia' },
  { id: 'openverse', label: 'Openverse' },
  { id: 'loc', label: 'Library of Congress' },
  { id: 'freesound', label: 'Freesound' },
  { id: 'builtin', label: 'Built-in' },
];

const LENGTH_PRESETS = [
  { label: '1–10s', min: 1, max: 10 },
  { label: '1–30s', min: 1, max: 30 },
  { label: '1–120s', min: 1, max: 120 },
  { label: 'Any', min: 0, max: 0 },
];

export function SampleBrowser({
  channelColors,
  loadingChannelId,
  freesoundKey,
  onFreesoundKeyChange,
  minDuration,
  maxDuration,
  onDurationChange,
  onPreview,
  onLoadSample,
  onUploadLocalFile,
  activeChannelId,
}: SampleBrowserProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SampleCategory>('all');
  const [source, setSource] = useState<SampleSource>('all');
  const [sortBy, setSortBy] = useState<SampleSortKey>('type');
  const [samples, setSamples] = useState<SampleItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [page, setPage] = useState(1);

  const fetchSamples = async (nextPage = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q: query,
        type: category,
        source,
        sortBy,
        page: String(nextPage),
        minDuration: String(minDuration),
        maxDuration: String(maxDuration),
      });
      const headers: Record<string, string> = {};
      if (freesoundKey.trim()) {
        headers['x-freesound-key'] = freesoundKey.trim();
      }
      const res = await fetch(`/api/samples?${params.toString()}`, { headers });
      if (res.ok) {
        const data = await res.json();
        setSamples(Array.isArray(data.samples) ? data.samples : []);
      }
    } catch (err) {
      console.error('Sample search failed:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSamples(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, source, sortBy, page, minDuration, maxDuration]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchSamples(1);
  };

  return (
    <aside className="browser-pane">
      <div className="pane-header">
        <span className="pane-title">
          <Database size={13} />
          Sample Archives
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            className={`hw-btn sm ${showKeyBox || freesoundKey ? 'active-teal' : ''}`}
            onClick={() => setShowKeyBox((v) => !v)}
            title="Optional Freesound.org API Key"
          >
            <KeyRound size={11} />
            FS Key
          </button>
          <label className="hw-btn sm" title={`Upload local audio into Channel ${activeChannelId + 1}`}>
            <Upload size={11} />
            Local
            <input
              type="file"
              accept="audio/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadLocalFile(activeChannelId, file);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {showKeyBox && (
        <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-screen)' }}>
          <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginBottom: 4 }}>
            Optional Freesound.org API Key (free at freesound.org/apiv2/apply):
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              type="password"
              className="hw-input sm mono"
              style={{ flex: 1 }}
              placeholder="Paste Freesound API token..."
              value={freesoundKey}
              onChange={(e) => onFreesoundKeyChange(e.target.value)}
            />
            <button type="button" className="hw-btn sm" onClick={() => fetchSamples(1)}>
              Apply
            </button>
          </div>
        </div>
      )}

      <div className="browser-controls">
        <form className="search-row" onSubmit={handleSearchSubmit}>
          <input
            type="text"
            className="hw-input sm"
            placeholder="Search archives (e.g. cello, rain, tape)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="hw-btn sm" disabled={loading}>
            <Search size={12} />
          </button>
        </form>

        {/* Sort selector */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <span style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Sort By
          </span>
          <select
            className="hw-select sm"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SampleSortKey)}
          >
            <option value="type">Type (Category)</option>
            <option value="source">Source Database</option>
            <option value="title">Title (A–Z)</option>
            <option value="duration">Duration</option>
          </select>
        </div>

        {/* Category (Type) Pills */}
        <div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
            Type
          </div>
          <div className="filter-pills">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`pill-btn ${category === c.id ? 'active' : ''}`}
                onClick={() => {
                  setCategory(c.id);
                  setPage(1);
                }}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Length Filter (default 1–30s) */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Length (sec)
            </span>
            <span className="mono" style={{ fontSize: 9, color: 'var(--accent-amber)' }}>
              {maxDuration === 0 ? `${minDuration}s+` : `${minDuration}–${maxDuration}s`}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            {LENGTH_PRESETS.map((preset) => {
              const active = minDuration === preset.min && maxDuration === preset.max;
              return (
                <button
                  key={preset.label}
                  type="button"
                  className={`pill-btn ${active ? 'active' : ''}`}
                  onClick={() => {
                    onDurationChange(preset.min, preset.max);
                    setPage(1);
                  }}
                >
                  {preset.label}
                </button>
              );
            })}
            <input
              type="number"
              className="hw-input sm mono"
              style={{ width: 46, height: 22, padding: '0 4px', fontSize: 10 }}
              min={0}
              max={600}
              value={minDuration}
              onChange={(e) => {
                onDurationChange(Math.max(0, Number(e.target.value) || 0), maxDuration);
                setPage(1);
              }}
              title="Minimum length (seconds)"
            />
            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>–</span>
            <input
              type="number"
              className="hw-input sm mono"
              style={{ width: 50, height: 22, padding: '0 4px', fontSize: 10 }}
              min={0}
              max={3600}
              value={maxDuration}
              onChange={(e) => {
                onDurationChange(minDuration, Math.max(0, Number(e.target.value) || 0));
                setPage(1);
              }}
              title="Maximum length in seconds (0 = Any)"
            />
          </div>
        </div>

        {/* Source Pills */}
        <div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
            Source
          </div>
          <div className="filter-pills">
            {SOURCES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`pill-btn ${source === s.id ? 'source-active' : ''}`}
                onClick={() => {
                  setSource(s.id);
                  setPage(1);
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results List */}
      <div className="sample-list">
        {loading && (
          <div style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)', fontSize: 11 }}>
            <RefreshCw size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            Querying online sample archives...
          </div>
        )}

        {!loading && samples.length === 0 && (
          <div style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)', fontSize: 11 }}>
            No samples matched this filter. Try another query or source.
          </div>
        )}

        {!loading &&
          samples.map((item) => (
            <div key={item.id} className="sample-row">
              <div className="sample-row-top">
                <div className="sample-title">{item.title}</div>
                <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>
                  {item.duration}s
                </span>
              </div>

              <div className="sample-meta">
                <span className="tag-badge cat">{item.category}</span>
                <span className="tag-badge src">{item.source}</span>
                <span>{item.creator}</span>
              </div>

              <div className="sample-actions">
                <button
                  type="button"
                  className="hw-btn sm"
                  onClick={() => onPreview(item)}
                  title="Audition preview"
                >
                  <Play size={10} />
                  Audition
                </button>

                <div className="load-ch-group">
                  {[0, 1, 2, 3].map((chIdx) => (
                    <button
                      key={chIdx}
                      type="button"
                      className="ch-load-btn mono"
                      style={{ ['--ch-color' as string]: channelColors[chIdx] }}
                      disabled={loadingChannelId === chIdx}
                      onClick={() => onLoadSample(chIdx, item)}
                      title={`Load into Channel ${chIdx + 1}`}
                    >
                      {loadingChannelId === chIdx ? '·' : chIdx + 1}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
      </div>

      {/* Pagination Footer */}
      <div
        style={{
          padding: '8px 12px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-panel-raised)',
        }}
      >
        <button
          type="button"
          className="hw-btn sm"
          disabled={page <= 1 || loading}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          Prev
        </button>
        <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
          PAGE {page} · {samples.length} ITEMS
        </span>
        <button
          type="button"
          className="hw-btn sm"
          disabled={loading}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </button>
      </div>
    </aside>
  );
}
