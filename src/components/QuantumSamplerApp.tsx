'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Atom,
  Play,
  Square,
  Volume2,
  Waves,
  Snowflake,
  Zap,
  Sliders,
  Music,
  Grid,
  OctagonX,
} from 'lucide-react';
import type {
  ChannelState,
  FilterMode,
  GrainVisual,
  MicrotonalScale,
  MidiLogEntry,
  MidiMapping,
  SampleItem,
  SequencerStep,
  WindowShape,
} from '@/types/sampler';
import { audioEngine } from '@/lib/audioEngine';
import { BUILTIN_SCALES, parseScalaScl } from '@/lib/microtonal';
import {
  DEFAULT_ALESIS_VI49_MAPPINGS,
  midiManager,
  type MidiDeviceInfo,
} from '@/lib/midiEngine';
import { RotaryKnob } from './RotaryKnob';
import { WaveformCanvas } from './WaveformCanvas';
import { StepSequencer } from './StepSequencer';
import { SampleBrowser } from './SampleBrowser';
import { QuantumOracleModal } from './QuantumOracleModal';
import { AlesisVI49Panel } from './AlesisVI49Panel';
import { MicrotonalKeyboard } from './MicrotonalKeyboard';

const CHANNEL_COLORS = ['#f59e0b', '#14b8a6', '#f43f5e', '#38bdf8'];
const FILTER_MODES: FilterMode[] = ['lowpass', 'highpass', 'bandpass', 'notch', 'peaking'];
const WINDOW_SHAPES: WindowShape[] = ['hann', 'gaussian', 'tukey', 'triangle'];

const DEFAULT_BUILTIN_SAMPLES: SampleItem[] = [
  {
    id: 'builtin-analog-pad',
    title: 'Warm Analog Tape Chord Pad',
    creator: 'Aether Engine',
    category: 'textures',
    source: 'builtin',
    duration: 6,
    audioUrl: 'builtin://analog-pad',
    license: 'Built-in CC0',
    tags: ['textures', 'pad'],
  },
  {
    id: 'builtin-perc-loop',
    title: 'Metallic Polyrhythmic Percussion',
    creator: 'Aether Engine',
    category: 'drums',
    source: 'builtin',
    duration: 4,
    audioUrl: 'builtin://perc-loop',
    license: 'Built-in CC0',
    tags: ['drums', 'percussion'],
  },
  {
    id: 'builtin-glass-bell',
    title: 'FM Crystalline Harmonic Bell',
    creator: 'Aether Engine',
    category: 'instruments',
    source: 'builtin',
    duration: 5,
    audioUrl: 'builtin://glass-bell',
    license: 'Built-in CC0',
    tags: ['instruments', 'bell'],
  },
  {
    id: 'builtin-sub-drone',
    title: 'Deep Sub-Harmonic Cosmic Drone',
    creator: 'Aether Engine',
    category: 'ambient',
    source: 'builtin',
    duration: 8,
    audioUrl: 'builtin://sub-drone',
    license: 'Built-in CC0',
    tags: ['ambient', 'drone'],
  },
];

function createDefaultSteps(pattern: number[], degrees: number[] = []): SequencerStep[] {
  return Array.from({ length: 16 }, (_, i) => ({
    active: pattern.includes(i),
    degree: degrees[i] ?? 0,
    velocity: i % 4 === 0 ? 0.95 : 0.72,
    probability: 1,
    ratchet: 1,
    positionOverride: null,
  }));
}

function createInitialChannels(): ChannelState[] {
  const patterns = [
    [0, 6, 10],
    [0, 3, 6, 8, 11, 14],
    [2, 7, 12, 15],
    [0, 8],
  ];
  const degreePresets = [
    [0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 5, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 4, 0, 0, 0, 0, 7, 0, 0, 0, 0, 2, 0, 0, 9],
    [0, 0, 0, 0, 0, 0, 0, 0, -2, 0, 0, 0, 0, 0, 0, 0],
  ];

  return [0, 1, 2, 3].map((id) => ({
    id,
    name: `CH ${id + 1}`,
    accentColor: CHANNEL_COLORS[id],
    sample: DEFAULT_BUILTIN_SAMPLES[id],
    waveformPeaks: [],
    volume: id === 3 ? 0.72 : 0.82,
    pan: id === 1 ? -0.18 : id === 2 ? 0.22 : 0,
    mute: false,
    solo: false,
    reverbSend: id === 1 ? 0.14 : 0.34,
    delaySend: id === 2 ? 0.32 : 0.12,
    granular: {
      position: 0.2 + id * 0.12,
      spray: id === 1 ? 0.04 : 0.12,
      grainSize: id === 1 ? 95 : 185,
      density: id === 1 ? 18 : 14,
      pitchSemitones: 0,
      pitchJitter: id === 0 ? 0.02 : 0.01,
      reverseProb: id === 2 ? 0.18 : 0,
      windowShape: id === 1 ? 'tukey' : 'hann',
      stereoSpread: 0.4,
      freeze: false,
      scanSpeed: id === 0 ? 0.12 : 0,
      active: false,
    },
    filter: {
      mode: 'lowpass',
      cutoff: id === 3 ? 1800 : 11500,
      resonance: 1.4,
      drive: 0.08,
      lfoRate: 0.4 + id * 0.2,
      lfoDepth: 0.05,
    },
    sequencer: {
      enabled: id < 3,
      steps: createDefaultSteps(patterns[id], degreePresets[id]),
      length: 16,
      division: id === 3 ? '1/4' : '1/16',
    },
  }));
}

export function QuantumSamplerApp() {
  const [channels, setChannels] = useState<ChannelState[]>(createInitialChannels);
  const [activeChannelId, setActiveChannelId] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(112);
  const [swing, setSwing] = useState(0.08);
  const [masterVolume, setMasterVolume] = useState(0.85);
  const [currentStep, setCurrentStep] = useState(-1);
  const [audioReady, setAudioReady] = useState(false);
  const [loadingChannelId, setLoadingChannelId] = useState<number | null>(null);
  const [toast, setToast] = useState<string>('');

  // Microtonal state
  const [scales, setScales] = useState<MicrotonalScale[]>(BUILTIN_SCALES);
  const [activeScaleId, setActiveScaleId] = useState<string>('12-tet');
  const [rootFreq, setRootFreq] = useState<number>(440);

  // Sub-deck tab
  const [activeTab, setActiveTab] = useState<'sequencer' | 'microtonal' | 'vi49'>('sequencer');

  // Quantum Oracle modal, Freesound key & Sample Length filter (default 1-30s)
  const [oracleOpen, setOracleOpen] = useState(false);
  const [freesoundKey, setFreesoundKey] = useState('');
  const [minDuration, setMinDuration] = useState(1);
  const [maxDuration, setMaxDuration] = useState(30);

  // Live grain telemetry for active waveform canvas
  const [grainTelemetry, setGrainTelemetry] = useState<GrainVisual[][]>([[], [], [], []]);

  // MIDI state
  const [midiDevices, setMidiDevices] = useState<MidiDeviceInfo[]>([]);
  const [midiMappings, setMidiMappings] = useState<MidiMapping[]>(DEFAULT_ALESIS_VI49_MAPPINGS);
  const [midiLogs, setMidiLogs] = useState<MidiLogEntry[]>([]);
  const [isMidiLearnMode, setIsMidiLearnMode] = useState(false);
  const [learnTarget, setLearnTarget] = useState<string | null>(null);

  const activeScale = scales.find((s) => s.id === activeScaleId) || scales[0];
  const activeChannel = channels[activeChannelId];

  // Keep refs for MIDI / sequencer callbacks
  const activeChannelIdRef = useRef(activeChannelId);
  const isPlayingRef = useRef(isPlaying);
  const scalesRef = useRef(scales);
  useEffect(() => {
    activeChannelIdRef.current = activeChannelId;
  }, [activeChannelId]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    scalesRef.current = scales;
  }, [scales]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? '' : cur));
    }, 3400);
  }, []);

  // Boot & load default built-in buffers into the AudioWorklet when user first interacts
  const ensureAudioEngineReady = useCallback(async () => {
    if (audioReady) {
      await audioEngine.init();
      return;
    }
    await audioEngine.init();
    setAudioReady(true);
    // Load starter built-in samples into all 4 channels
    const loadedPeaks = await Promise.all(
      DEFAULT_BUILTIN_SAMPLES.map((s, idx) =>
        audioEngine.loadSampleIntoChannel(idx, s.audioUrl).catch(() => ({ peaks: [], duration: s.duration }))
      )
    );
    setChannels((prev) =>
      prev.map((ch, idx) => ({
        ...ch,
        waveformPeaks: loadedPeaks[idx]?.peaks || ch.waveformPeaks,
      }))
    );
  }, [audioReady]);

  // Sync React state -> Web Audio DSP engine
  useEffect(() => {
    audioEngine.syncState(channels, activeScale, rootFreq, bpm, swing, masterVolume);
  }, [channels, activeScale, rootFreq, bpm, swing, masterVolume]);

  // Subscribe to sequencer step & worklet grain telemetry
  useEffect(() => {
    audioEngine.setCallbacks(
      (step) => setCurrentStep(step),
      (chId, grains) => {
        setGrainTelemetry((prev) => {
          if (chId !== activeChannelIdRef.current && prev[chId].length === 0 && grains.length === 0) {
            return prev;
          }
          const next = [...prev];
          next[chId] = grains;
          return next;
        });
      }
    );
  }, []);

  const updateChannel = useCallback((chId: number, updater: (ch: ChannelState) => ChannelState) => {
    setChannels((prev) => prev.map((ch, idx) => (idx === chId ? updater(ch) : ch)));
  }, []);

  const handleLoadSample = useCallback(
    async (channelId: number, sample: SampleItem) => {
      setLoadingChannelId(channelId);
      try {
        await ensureAudioEngineReady();
        const { peaks, duration } = await audioEngine.loadSampleIntoChannel(channelId, sample.audioUrl);
        updateChannel(channelId, (ch) => ({
          ...ch,
          sample: { ...sample, duration: Math.round(duration) || sample.duration },
          waveformPeaks: peaks,
        }));
        showToast(`Loaded "${sample.title}" into CH ${channelId + 1}`);
      } catch (err) {
        showToast(`Could not decode audio: ${err instanceof Error ? err.message : 'Load error'}`);
      } finally {
        setLoadingChannelId(null);
      }
    },
    [ensureAudioEngineReady, updateChannel, showToast]
  );

  const handleUploadLocalFile = useCallback(
    async (channelId: number, file: File) => {
      setLoadingChannelId(channelId);
      try {
        await ensureAudioEngineReady();
        const { peaks, duration } = await audioEngine.loadLocalFileIntoChannel(channelId, file);
        const localSample: SampleItem = {
          id: `local-${Date.now()}`,
          title: file.name.replace(/\.[^.]+$/, ''),
          creator: 'Local Audio File',
          category: 'textures',
          source: 'local',
          duration: Math.round(duration),
          audioUrl: '',
          license: 'Local',
          tags: ['local'],
        };
        updateChannel(channelId, (ch) => ({
          ...ch,
          sample: localSample,
          waveformPeaks: peaks,
        }));
        showToast(`Loaded local file "${file.name}" into CH ${channelId + 1}`);
      } catch (err) {
        showToast(`Local decode error: ${err instanceof Error ? err.message : 'Unsupported format'}`);
      } finally {
        setLoadingChannelId(null);
      }
    },
    [ensureAudioEngineReady, updateChannel, showToast]
  );

  const handlePreviewSample = useCallback(
    async (sample: SampleItem) => {
      try {
        await ensureAudioEngineReady();
        await audioEngine.previewSample(sample.audioUrl);
      } catch {
        showToast('Preview failed to decode this remote file.');
      }
    },
    [ensureAudioEngineReady, showToast]
  );

  const handleTogglePlay = useCallback(async () => {
    await ensureAudioEngineReady();
    if (isPlayingRef.current) {
      audioEngine.stopSequencer();
      setIsPlaying(false);
    } else {
      audioEngine.startSequencer();
      setIsPlaying(true);
    }
  }, [ensureAudioEngineReady]);

  // Unified Alesis VI49 / Virtual Controller Action Dispatcher
  const handleMidiAction = useCallback(
    async (target: string, norm: number) => {
      await ensureAudioEngineReady();
      const chId = activeChannelIdRef.current;

      // Active channel granular knobs (VI49 Knobs 1-8)
      if (target === 'granular.position') {
        updateChannel(chId, (c) => ({ ...c, granular: { ...c.granular, position: norm } }));
        return;
      }
      if (target === 'granular.grainSize') {
        const ms = Math.round(10 + norm * 490);
        updateChannel(chId, (c) => ({ ...c, granular: { ...c.granular, grainSize: ms } }));
        return;
      }
      if (target === 'granular.density') {
        const d = Math.round(1 + norm * 59);
        updateChannel(chId, (c) => ({ ...c, granular: { ...c.granular, density: d } }));
        return;
      }
      if (target === 'granular.spray') {
        updateChannel(chId, (c) => ({ ...c, granular: { ...c.granular, spray: norm } }));
        return;
      }
      if (target === 'granular.pitchSemitones') {
        const deg = Math.round(norm * 48 - 24);
        updateChannel(chId, (c) => ({ ...c, granular: { ...c.granular, pitchSemitones: deg } }));
        return;
      }
      if (target === 'granular.pitchJitter') {
        updateChannel(chId, (c) => ({ ...c, granular: { ...c.granular, pitchJitter: norm } }));
        return;
      }
      if (target === 'granular.reverseProb') {
        updateChannel(chId, (c) => ({ ...c, granular: { ...c.granular, reverseProb: norm } }));
        return;
      }
      if (target === 'granular.stereoSpread') {
        updateChannel(chId, (c) => ({ ...c, granular: { ...c.granular, stereoSpread: norm } }));
        return;
      }
      // Filter & Volume knobs (VI49 Knobs 9-12)
      if (target === 'filter.cutoff') {
        const hz = Math.round(40 * Math.pow(18000 / 40, norm));
        updateChannel(chId, (c) => ({ ...c, filter: { ...c.filter, cutoff: hz } }));
        return;
      }
      if (target === 'filter.resonance') {
        const q = Number((0.1 + norm * 19.9).toFixed(2));
        updateChannel(chId, (c) => ({ ...c, filter: { ...c.filter, resonance: q } }));
        return;
      }
      if (target === 'filter.drive') {
        updateChannel(chId, (c) => ({ ...c, filter: { ...c.filter, drive: norm } }));
        return;
      }
      if (target === 'channel.volume') {
        updateChannel(chId, (c) => ({ ...c, volume: Number((norm * 1.2).toFixed(2)) }));
        return;
      }

      // Slices on active channel (VI49 Pads 5-8)
      if (target.startsWith('active.slice.')) {
        const pct = parseInt(target.split('.')[2], 10) / 100;
        updateChannel(chId, (c) => ({ ...c, granular: { ...c.granular, position: pct } }));
        audioEngine.triggerChannelGrain(chId, { position: pct, velocity: Math.max(0.3, norm), burst: 4 });
        return;
      }

      // Quantum Oracle shortcut (VI49 Pad 13)
      if (target === 'quantum.roll') {
        setOracleOpen(true);
        return;
      }

      if (target === 'active.seq.toggle') {
        updateChannel(chId, (c) => ({ ...c, sequencer: { ...c.sequencer, enabled: !c.sequencer.enabled } }));
        return;
      }
      if (target === 'active.gate.toggle') {
        updateChannel(chId, (c) => ({ ...c, granular: { ...c.granular, active: !c.granular.active } }));
        return;
      }

      // Transport
      if (target === 'transport.toggle') {
        handleTogglePlay();
        return;
      }
      if (target === 'transport.play') {
        if (!isPlayingRef.current) handleTogglePlay();
        return;
      }
      if (target === 'transport.stop') {
        if (isPlayingRef.current) handleTogglePlay();
        return;
      }

      // Scale quick select (VI49 Buttons Row 3)
      if (target.startsWith('scale.')) {
        const idx = parseInt(target.split('.')[1], 10);
        const targetScale = scalesRef.current[idx];
        if (targetScale) {
          setActiveScaleId(targetScale.id);
          showToast(`Microtonal Scale: ${targetScale.name}`);
        }
        return;
      }

      // Per-channel actions (channel.<id>.<action>)
      const chMatch = /^channel\.(\d+)\.(.+)$/.exec(target);
      if (chMatch) {
        const idx = parseInt(chMatch[1], 10);
        const action = chMatch[2];
        if (action === 'trigger') {
          audioEngine.triggerChannelGrain(idx, { velocity: Math.max(0.3, norm), burst: 4 });
        } else if (action === 'select') {
          setActiveChannelId(idx);
        } else if (action === 'mute') {
          updateChannel(idx, (c) => ({ ...c, mute: !c.mute }));
        } else if (action === 'solo') {
          updateChannel(idx, (c) => ({ ...c, solo: !c.solo }));
        } else if (action === 'freeze') {
          updateChannel(idx, (c) => ({ ...c, granular: { ...c.granular, freeze: !c.granular.freeze } }));
        } else if (action === 'gate') {
          updateChannel(idx, (c) => ({ ...c, granular: { ...c.granular, active: !c.granular.active } }));
        } else if (action === 'seq') {
          updateChannel(idx, (c) => ({ ...c, sequencer: { ...c.sequencer, enabled: !c.sequencer.enabled } }));
        } else if (action === 'filterMode') {
          updateChannel(idx, (c) => {
            const nextMode = FILTER_MODES[(FILTER_MODES.indexOf(c.filter.mode) + 1) % FILTER_MODES.length];
            return { ...c, filter: { ...c.filter, mode: nextMode } };
          });
        } else if (action === 'window') {
          updateChannel(idx, (c) => {
            const nextWin = WINDOW_SHAPES[(WINDOW_SHAPES.indexOf(c.granular.windowShape) + 1) % WINDOW_SHAPES.length];
            return { ...c, granular: { ...c.granular, windowShape: nextWin } };
          });
        }
      }
    },
    [ensureAudioEngineReady, handleTogglePlay, showToast, updateChannel]
  );

  // Wire Web MIDI manager once
  useEffect(() => {
    midiManager.setCallbacks({
      onDevicesChange: (devs) => setMidiDevices(devs),
      onAction: (target, norm) => {
        handleMidiAction(target, norm);
      },
      onKeyboardNote: async (note, vel) => {
        await ensureAudioEngineReady();
        audioEngine.triggerChannelGrain(activeChannelIdRef.current, {
          midiNote: note,
          velocity: vel,
          burst: 4,
        });
      },
      onLog: (entry) => {
        setMidiLogs((prev) => [entry, ...prev.slice(0, 29)]);
      },
      onLearnComplete: (target, mapping) => {
        setMidiMappings(midiManager.getMappings());
        setLearnTarget(null);
        setIsMidiLearnMode(false);
        showToast(`Mapped ${mapping.hardwareControl} -> ${target}`);
      },
    });

    if (midiManager.isSupported()) {
      midiManager.connect().catch(() => {});
    }
  }, [ensureAudioEngineReady, handleMidiAction, showToast]);

  const handleImportScala = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseScalaScl(text, file.name);
      setScales((prev) => [...prev, parsed]);
      setActiveScaleId(parsed.id);
      showToast(`Imported Scala tuning: ${parsed.name} (${parsed.cents.length} notes)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid .scl file');
    }
  };

  const handleMidiLearnSelect = (target: string) => {
    setLearnTarget(target);
    midiManager.startLearn(target);
    showToast(`MIDI Learn: Twist a knob or press a pad for ${target}`);
  };

  const getCcBadge = (target: string) => {
    const m = midiMappings.find((item) => item.target === target);
    if (!m) return undefined;
    return m.type === 'cc' ? `CC${m.number}` : `N${m.number}`;
  };

  const hasAlesisConnected = midiDevices.some((d) => d.isAlesisVI49);

  return (
    <div className="workstation">
      {/* Top Studio Transport & Global Control Bar */}
      <header className="top-bar">
        <div className="brand-group">
          <div className="brand-mark">
            <Waves size={17} />
          </div>
          <div>
            <h1 className="brand-title">AETHER-4</h1>
            <div className="brand-sub">Quantum Granular Sampler · 32-Bit Float</div>
          </div>
        </div>

        <div className="transport-group">
          <button
            id="transport-play-btn"
            type="button"
            className={`hw-btn ${isPlaying ? 'active' : ''}`}
            onClick={handleTogglePlay}
          >
            {isPlaying ? <Square size={12} /> : <Play size={12} />}
            {isPlaying ? 'STOP' : 'PLAY'}
          </button>

          <div className="lcd-box">
            <span className="lcd-label">BPM</span>
            <input
              type="number"
              className="mono"
              style={{
                width: 44,
                background: 'transparent',
                border: 'none',
                color: 'var(--accent-amber)',
                fontWeight: 700,
                fontSize: 12,
                outline: 'none',
              }}
              min={40}
              max={220}
              value={bpm}
              onChange={(e) => setBpm(Math.max(40, Math.min(220, Number(e.target.value) || 112)))}
            />
          </div>

          <div className="lcd-box">
            <span className="lcd-label">SWING</span>
            <input
              type="range"
              min={0}
              max={0.5}
              step={0.02}
              value={swing}
              onChange={(e) => setSwing(Number(e.target.value))}
              style={{ width: 54, accentColor: 'var(--accent-amber)' }}
            />
            <span className="lcd-value mono">{Math.round(swing * 100)}%</span>
          </div>

          <div className="lcd-box">
            <Volume2 size={12} color="var(--text-secondary)" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={masterVolume}
              onChange={(e) => setMasterVolume(Number(e.target.value))}
              style={{ width: 64, accentColor: 'var(--accent-teal)' }}
            />
          </div>
        </div>

        <div className="global-controls">
          <button
            id="open-quantum-oracle-btn"
            type="button"
            className="hw-btn quantum-btn"
            onClick={() => setOracleOpen(true)}
          >
            <Atom size={14} />
            Quantum Oracle
          </button>

          <button
            type="button"
            className="hw-btn"
            onClick={() => setActiveTab('vi49')}
            title="Alesis VI49 MIDI Configuration"
          >
            <span className={`status-dot ${midiDevices.length > 0 ? 'online' : 'offline'}`} />
            {hasAlesisConnected ? 'Alesis VI49' : midiDevices.length > 0 ? 'MIDI Active' : 'VI49 Ready'}
          </button>

          <button
            type="button"
            className="hw-btn sm"
            onClick={() => {
              audioEngine.panicAll();
              setChannels((prev) => prev.map((c) => ({ ...c, granular: { ...c.granular, active: false } })));
            }}
            title="Silence all active grains"
          >
            <OctagonX size={12} />
            Panic
          </button>
        </div>
      </header>

      {toast && (
        <div
          className="mono"
          style={{
            position: 'fixed',
            bottom: 16,
            right: 16,
            zIndex: 120,
            padding: '8px 14px',
            borderRadius: 6,
            background: '#161b20',
            border: '1px solid var(--accent-teal)',
            color: '#e2f7f5',
            fontSize: 11,
            boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
          }}
        >
          {toast}
        </div>
      )}

      {/* Main Split Body: Left Sample Archives + Right 4-Channel Granular Workstation */}
      <div className="workspace-body">
        <SampleBrowser
          channelColors={CHANNEL_COLORS}
          loadingChannelId={loadingChannelId}
          freesoundKey={freesoundKey}
          onFreesoundKeyChange={setFreesoundKey}
          minDuration={minDuration}
          maxDuration={maxDuration}
          onDurationChange={(minSec, maxSec) => {
            setMinDuration(minSec);
            setMaxDuration(maxSec);
          }}
          onPreview={handlePreviewSample}
          onLoadSample={handleLoadSample}
          onUploadLocalFile={handleUploadLocalFile}
          activeChannelId={activeChannelId}
        />

        <main className="main-deck">
          {/* 4-Channel Mixer Strip Bar */}
          <section className="channel-strips" aria-label="4 Sampler Channels">
            {channels.map((ch) => {
              const isSelected = ch.id === activeChannelId;
              return (
                <div
                  key={ch.id}
                  className={`channel-card ${isSelected ? 'selected' : ''}`}
                  style={{ ['--ch-accent' as string]: ch.accentColor }}
                  onClick={() => setActiveChannelId(ch.id)}
                >
                  <div className="channel-card-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className={`ch-led ${ch.granular.active || ch.sequencer.enabled ? 'on' : ''}`} />
                      <span className="ch-name mono" style={{ color: ch.accentColor }}>
                        {ch.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="mini-toggle"
                      onClick={async (e) => {
                        e.stopPropagation();
                        await ensureAudioEngineReady();
                        audioEngine.triggerChannelGrain(ch.id, { velocity: 0.9, burst: 4 });
                      }}
                      title="Trigger grain burst"
                    >
                      TRIG
                    </button>
                  </div>

                  <div className="ch-sample-label" title={ch.sample?.title}>
                    {loadingChannelId === ch.id ? 'Decoding audio...' : ch.sample?.title || 'Empty slot'}
                  </div>

                  <div className="ch-mini-controls" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className={`mini-toggle ${ch.granular.active ? 'on-hold' : ''}`}
                      onClick={async () => {
                        await ensureAudioEngineReady();
                        updateChannel(ch.id, (c) => ({
                          ...c,
                          granular: { ...c.granular, active: !c.granular.active },
                        }));
                      }}
                    >
                      HOLD
                    </button>
                    <button
                      type="button"
                      className={`mini-toggle ${ch.mute ? 'on-mute' : ''}`}
                      onClick={() => updateChannel(ch.id, (c) => ({ ...c, mute: !c.mute }))}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      className={`mini-toggle ${ch.solo ? 'on-solo' : ''}`}
                      onClick={() => updateChannel(ch.id, (c) => ({ ...c, solo: !c.solo }))}
                    >
                      S
                    </button>
                    <span className="mono" style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--text-muted)' }}>
                      {Math.round(ch.volume * 100)}%
                    </span>
                  </div>

                  <input
                    type="range"
                    className="mini-fader"
                    min={0}
                    max={1.2}
                    step={0.01}
                    value={ch.volume}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => updateChannel(ch.id, (c) => ({ ...c, volume: Number(e.target.value) }))}
                  />
                </div>
              );
            })}
          </section>

          {/* Active Channel Comprehensive Granular & Filter Rack */}
          <section className="rack-module">
            <div className="module-header">
              <div className="module-title-group">
                <span
                  className="module-tag mono"
                  style={{ color: activeChannel.accentColor, borderColor: activeChannel.accentColor }}
                >
                  {activeChannel.name} // GRANULAR + FILTER
                </span>
                <span style={{ fontSize: 12, fontWeight: 600 }}>
                  {activeChannel.sample?.title || 'No sample loaded'}
                </span>
                {activeChannel.sample && (
                  <span className="tag-badge src">{activeChannel.sample.source}</span>
                )}
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`hw-btn sm ${activeChannel.granular.active ? 'active-teal' : ''}`}
                  onClick={async () => {
                    await ensureAudioEngineReady();
                    updateChannel(activeChannel.id, (c) => ({
                      ...c,
                      granular: { ...c.granular, active: !c.granular.active },
                    }));
                  }}
                >
                  <Zap size={11} />
                  {activeChannel.granular.active ? 'DRONE HOLD: ON' : 'DRONE HOLD'}
                </button>

                <button
                  type="button"
                  className={`hw-btn sm ${activeChannel.granular.freeze ? 'active' : ''}`}
                  onClick={() =>
                    updateChannel(activeChannel.id, (c) => ({
                      ...c,
                      granular: { ...c.granular, freeze: !c.granular.freeze },
                    }))
                  }
                >
                  <Snowflake size={11} />
                  FREEZE
                </button>

                <button
                  type="button"
                  className="hw-btn sm quantum-btn"
                  onClick={() => setOracleOpen(true)}
                >
                  <Atom size={11} />
                  Quantum Load
                </button>
              </div>
            </div>

            {/* Interactive Waveform + Grain Cloud OLED */}
            <WaveformCanvas
              peaks={activeChannel.waveformPeaks}
              position={activeChannel.granular.position}
              spray={activeChannel.granular.spray}
              accentColor={activeChannel.accentColor}
              grains={grainTelemetry[activeChannel.id] || []}
              sampleTitle={activeChannel.sample?.title || ''}
              durationSec={activeChannel.sample?.duration || 0}
              freeze={activeChannel.granular.freeze}
              onPositionChange={(pos) =>
                updateChannel(activeChannel.id, (c) => ({
                  ...c,
                  granular: { ...c.granular, position: pos },
                }))
              }
            />

            {/* DSP Knobs: Left Granular Engine, Right Filter + Sends */}
            <div className="dsp-grid">
              {/* Granular Engine */}
              <div className="dsp-section">
                <div className="dsp-section-head">
                  <span className="section-label">Granular Synthesizer</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {WINDOW_SHAPES.map((win) => (
                      <button
                        key={win}
                        type="button"
                        className={`pill-btn ${activeChannel.granular.windowShape === win ? 'active' : ''}`}
                        onClick={() =>
                          updateChannel(activeChannel.id, (c) => ({
                            ...c,
                            granular: { ...c.granular, windowShape: win },
                          }))
                        }
                      >
                        {win}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="knob-grid-4">
                  <RotaryKnob
                    label="Position"
                    value={activeChannel.granular.position}
                    min={0}
                    max={1}
                    defaultValue={0.25}
                    accentColor={activeChannel.accentColor}
                    formatValue={(v) => `${(v * 100).toFixed(0)}%`}
                    midiBadge={getCcBadge('granular.position')}
                    midiTarget="granular.position"
                    isMidiLearnMode={isMidiLearnMode}
                    isMidiLearnActive={learnTarget === 'granular.position'}
                    onMidiLearnSelect={handleMidiLearnSelect}
                    onChange={(v) =>
                      updateChannel(activeChannel.id, (c) => ({ ...c, granular: { ...c.granular, position: v } }))
                    }
                  />
                  <RotaryKnob
                    label="Grain Size"
                    value={activeChannel.granular.grainSize}
                    min={10}
                    max={500}
                    step={1}
                    defaultValue={140}
                    accentColor={activeChannel.accentColor}
                    formatValue={(v) => `${Math.round(v)}ms`}
                    midiBadge={getCcBadge('granular.grainSize')}
                    midiTarget="granular.grainSize"
                    isMidiLearnMode={isMidiLearnMode}
                    isMidiLearnActive={learnTarget === 'granular.grainSize'}
                    onMidiLearnSelect={handleMidiLearnSelect}
                    onChange={(v) =>
                      updateChannel(activeChannel.id, (c) => ({ ...c, granular: { ...c.granular, grainSize: v } }))
                    }
                  />
                  <RotaryKnob
                    label="Density"
                    value={activeChannel.granular.density}
                    min={1}
                    max={60}
                    step={1}
                    defaultValue={14}
                    accentColor={activeChannel.accentColor}
                    formatValue={(v) => `${Math.round(v)}/s`}
                    midiBadge={getCcBadge('granular.density')}
                    midiTarget="granular.density"
                    isMidiLearnMode={isMidiLearnMode}
                    isMidiLearnActive={learnTarget === 'granular.density'}
                    onMidiLearnSelect={handleMidiLearnSelect}
                    onChange={(v) =>
                      updateChannel(activeChannel.id, (c) => ({ ...c, granular: { ...c.granular, density: v } }))
                    }
                  />
                  <RotaryKnob
                    label="Spray"
                    value={activeChannel.granular.spray}
                    min={0}
                    max={1}
                    defaultValue={0.08}
                    accentColor={activeChannel.accentColor}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    midiBadge={getCcBadge('granular.spray')}
                    midiTarget="granular.spray"
                    isMidiLearnMode={isMidiLearnMode}
                    isMidiLearnActive={learnTarget === 'granular.spray'}
                    onMidiLearnSelect={handleMidiLearnSelect}
                    onChange={(v) =>
                      updateChannel(activeChannel.id, (c) => ({ ...c, granular: { ...c.granular, spray: v } }))
                    }
                  />
                  <RotaryKnob
                    label="Scale Pitch"
                    value={activeChannel.granular.pitchSemitones}
                    min={-24}
                    max={24}
                    step={1}
                    defaultValue={0}
                    accentColor={activeChannel.accentColor}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}°`}
                    midiBadge={getCcBadge('granular.pitchSemitones')}
                    midiTarget="granular.pitchSemitones"
                    isMidiLearnMode={isMidiLearnMode}
                    isMidiLearnActive={learnTarget === 'granular.pitchSemitones'}
                    onMidiLearnSelect={handleMidiLearnSelect}
                    onChange={(v) =>
                      updateChannel(activeChannel.id, (c) => ({
                        ...c,
                        granular: { ...c.granular, pitchSemitones: v },
                      }))
                    }
                  />
                  <RotaryKnob
                    label="Pitch Jitter"
                    value={activeChannel.granular.pitchJitter}
                    min={0}
                    max={1}
                    defaultValue={0.02}
                    accentColor={activeChannel.accentColor}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    midiBadge={getCcBadge('granular.pitchJitter')}
                    midiTarget="granular.pitchJitter"
                    isMidiLearnMode={isMidiLearnMode}
                    isMidiLearnActive={learnTarget === 'granular.pitchJitter'}
                    onMidiLearnSelect={handleMidiLearnSelect}
                    onChange={(v) =>
                      updateChannel(activeChannel.id, (c) => ({ ...c, granular: { ...c.granular, pitchJitter: v } }))
                    }
                  />
                  <RotaryKnob
                    label="Reverse"
                    value={activeChannel.granular.reverseProb}
                    min={0}
                    max={1}
                    defaultValue={0}
                    accentColor={activeChannel.accentColor}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    midiBadge={getCcBadge('granular.reverseProb')}
                    midiTarget="granular.reverseProb"
                    isMidiLearnMode={isMidiLearnMode}
                    isMidiLearnActive={learnTarget === 'granular.reverseProb'}
                    onMidiLearnSelect={handleMidiLearnSelect}
                    onChange={(v) =>
                      updateChannel(activeChannel.id, (c) => ({ ...c, granular: { ...c.granular, reverseProb: v } }))
                    }
                  />
                  <RotaryKnob
                    label="Spread / Scan"
                    value={activeChannel.granular.stereoSpread}
                    min={0}
                    max={1}
                    defaultValue={0.35}
                    accentColor={activeChannel.accentColor}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    midiBadge={getCcBadge('granular.stereoSpread')}
                    midiTarget="granular.stereoSpread"
                    isMidiLearnMode={isMidiLearnMode}
                    isMidiLearnActive={learnTarget === 'granular.stereoSpread'}
                    onMidiLearnSelect={handleMidiLearnSelect}
                    onChange={(v) =>
                      updateChannel(activeChannel.id, (c) => ({
                        ...c,
                        granular: { ...c.granular, stereoSpread: v },
                      }))
                    }
                  />
                </div>
              </div>

              {/* Filter + LFO + Space Sends */}
              <div className="dsp-section">
                <div className="dsp-section-head">
                  <span className="section-label">Multi-Mode Filter & FX</span>
                  <select
                    className="hw-select sm"
                    value={activeChannel.filter.mode}
                    onChange={(e) =>
                      updateChannel(activeChannel.id, (c) => ({
                        ...c,
                        filter: { ...c.filter, mode: e.target.value as FilterMode },
                      }))
                    }
                  >
                    <option value="lowpass">Lowpass 12dB</option>
                    <option value="highpass">Highpass 12dB</option>
                    <option value="bandpass">Bandpass</option>
                    <option value="notch">Notch</option>
                    <option value="peaking">Peaking</option>
                  </select>
                </div>

                <div className="knob-grid-3">
                  <RotaryKnob
                    label="Cutoff"
                    value={activeChannel.filter.cutoff}
                    min={40}
                    max={18000}
                    logarithmic
                    defaultValue={11500}
                    accentColor="#14b8a6"
                    formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}Hz`)}
                    midiBadge={getCcBadge('filter.cutoff')}
                    midiTarget="filter.cutoff"
                    isMidiLearnMode={isMidiLearnMode}
                    isMidiLearnActive={learnTarget === 'filter.cutoff'}
                    onMidiLearnSelect={handleMidiLearnSelect}
                    onChange={(v) =>
                      updateChannel(activeChannel.id, (c) => ({ ...c, filter: { ...c.filter, cutoff: v } }))
                    }
                  />
                  <RotaryKnob
                    label="Resonance"
                    value={activeChannel.filter.resonance}
                    min={0.1}
                    max={20}
                    defaultValue={1.4}
                    accentColor="#14b8a6"
                    formatValue={(v) => `Q ${v.toFixed(1)}`}
                    midiBadge={getCcBadge('filter.resonance')}
                    midiTarget="filter.resonance"
                    isMidiLearnMode={isMidiLearnMode}
                    isMidiLearnActive={learnTarget === 'filter.resonance'}
                    onMidiLearnSelect={handleMidiLearnSelect}
                    onChange={(v) =>
                      updateChannel(activeChannel.id, (c) => ({ ...c, filter: { ...c.filter, resonance: v } }))
                    }
                  />
                  <RotaryKnob
                    label="Drive"
                    value={activeChannel.filter.drive}
                    min={0}
                    max={1}
                    defaultValue={0.08}
                    accentColor="#f43f5e"
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    midiBadge={getCcBadge('filter.drive')}
                    midiTarget="filter.drive"
                    isMidiLearnMode={isMidiLearnMode}
                    isMidiLearnActive={learnTarget === 'filter.drive'}
                    onMidiLearnSelect={handleMidiLearnSelect}
                    onChange={(v) =>
                      updateChannel(activeChannel.id, (c) => ({ ...c, filter: { ...c.filter, drive: v } }))
                    }
                  />
                  <RotaryKnob
                    label="LFO Depth"
                    value={activeChannel.filter.lfoDepth}
                    min={0}
                    max={1}
                    defaultValue={0.05}
                    accentColor="#38bdf8"
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) =>
                      updateChannel(activeChannel.id, (c) => ({ ...c, filter: { ...c.filter, lfoDepth: v } }))
                    }
                  />
                  <RotaryKnob
                    label="Reverb Send"
                    value={activeChannel.reverbSend}
                    min={0}
                    max={1}
                    defaultValue={0.3}
                    accentColor="#38bdf8"
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => updateChannel(activeChannel.id, (c) => ({ ...c, reverbSend: v }))}
                  />
                  <RotaryKnob
                    label="Delay Send"
                    value={activeChannel.delaySend}
                    min={0}
                    max={1}
                    defaultValue={0.12}
                    accentColor="#38bdf8"
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => updateChannel(activeChannel.id, (c) => ({ ...c, delaySend: v }))}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Lower Sub-Deck: Sequencer / Microtonal Tuning / Alesis VI49 Map */}
          <section className="rack-module">
            <div className="tab-bar">
              <button
                type="button"
                className={`tab-btn ${activeTab === 'sequencer' ? 'active' : ''}`}
                onClick={() => setActiveTab('sequencer')}
              >
                <Grid size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                {activeChannel.name} Step Sequencer
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'microtonal' ? 'active' : ''}`}
                onClick={() => setActiveTab('microtonal')}
              >
                <Music size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                Microtonal Tuning ({activeScale.name})
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'vi49' ? 'active' : ''}`}
                onClick={() => setActiveTab('vi49')}
              >
                <Sliders size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                Alesis VI49 Controller
              </button>
            </div>

            {activeTab === 'sequencer' && (
              <StepSequencer
                sequencer={activeChannel.sequencer}
                currentStep={currentStep}
                accentColor={activeChannel.accentColor}
                scale={activeScale}
                onChange={(nextSeq) =>
                  updateChannel(activeChannel.id, (c) => ({ ...c, sequencer: nextSeq }))
                }
              />
            )}

            {activeTab === 'microtonal' && (
              <MicrotonalKeyboard
                scales={scales}
                activeScale={activeScale}
                rootFreq={rootFreq}
                onSelectScale={(id) => setActiveScaleId(id)}
                onRootFreqChange={setRootFreq}
                onImportScala={handleImportScala}
                onTriggerDegree={async (deg) => {
                  await ensureAudioEngineReady();
                  audioEngine.triggerChannelGrain(activeChannel.id, {
                    degreeOffset: deg,
                    velocity: 0.9,
                    burst: 4,
                  });
                }}
              />
            )}

            {activeTab === 'vi49' && (
              <AlesisVI49Panel
                devices={midiDevices}
                midiSupported={midiManager.isSupported()}
                mappings={midiMappings}
                logs={midiLogs}
                isMidiLearnMode={isMidiLearnMode}
                learnTarget={learnTarget}
                onConnectMidi={() => {
                  midiManager.connect().then((devs) => {
                    showToast(
                      devs.length > 0
                        ? `Connected MIDI: ${devs.map((d) => d.name).join(', ')}`
                        : 'No MIDI devices detected. Connect Alesis VI49 via USB.'
                    );
                  });
                }}
                onToggleMidiLearn={() => {
                  if (isMidiLearnMode) {
                    midiManager.cancelLearn();
                    setLearnTarget(null);
                    setIsMidiLearnMode(false);
                  } else {
                    setIsMidiLearnMode(true);
                    showToast('MIDI Learn ON: Click any knob above, then turn a knob on your Alesis VI49.');
                  }
                }}
                onResetDefaults={() => {
                  midiManager.setMappings([...DEFAULT_ALESIS_VI49_MAPPINGS]);
                  setMidiMappings([...DEFAULT_ALESIS_VI49_MAPPINGS]);
                  showToast('Restored default Alesis VI49 MIDI mapping.');
                }}
                onSimulateAction={(target, val) => {
                  handleMidiAction(target, val);
                }}
              />
            )}
          </section>
        </main>
      </div>

      {/* Randonautica-style Quantum RNG Intention Modal */}
      <QuantumOracleModal
        isOpen={oracleOpen}
        activeChannelId={activeChannelId}
        freesoundKey={freesoundKey}
        minDuration={minDuration}
        maxDuration={maxDuration}
        onClose={() => setOracleOpen(false)}
        onLoadSample={handleLoadSample}
      />
    </div>
  );
}
