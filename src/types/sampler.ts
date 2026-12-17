export type SampleCategory =
  | 'all'
  | 'drums'
  | 'field'
  | 'instruments'
  | 'vocals'
  | 'textures'
  | 'fx'
  | 'ambient';

export type SampleSource =
  | 'all'
  | 'internet-archive'
  | 'wikimedia'
  | 'openverse'
  | 'loc'
  | 'freesound'
  | 'local'
  | 'builtin';

export type SampleSortKey = 'type' | 'source' | 'title' | 'duration';

export interface SampleItem {
  id: string;
  title: string;
  creator: string;
  category: Exclude<SampleCategory, 'all'>;
  source: Exclude<SampleSource, 'all'>;
  duration: number; // seconds
  audioUrl: string; // direct or proxied URL
  pageUrl?: string;
  license: string;
  tags: string[];
  isProxied?: boolean;
}

export type WindowShape = 'hann' | 'gaussian' | 'tukey' | 'triangle';

export interface GranularParams {
  position: number; // 0..1
  spray: number; // 0..1
  grainSize: number; // 10..500 ms
  density: number; // 1..60 grains/s
  pitchSemitones: number; // -24..24 (or scale degrees when quantized)
  pitchJitter: number; // 0..1
  reverseProb: number; // 0..1
  windowShape: WindowShape;
  stereoSpread: number; // 0..1
  freeze: boolean;
  scanSpeed: number; // -2..2
  active: boolean;
}

export type FilterMode = 'lowpass' | 'highpass' | 'bandpass' | 'notch' | 'peaking';

export interface FilterParams {
  mode: FilterMode;
  cutoff: number; // 40..18000 Hz
  resonance: number; // 0.1..20 Q
  drive: number; // 0..1
  lfoRate: number; // 0.05..12 Hz
  lfoDepth: number; // 0..1
}

export interface SequencerStep {
  active: boolean;
  degree: number; // microtonal scale degree offset (-12..24)
  velocity: number; // 0.1..1.0
  probability: number; // 0..1
  ratchet: 1 | 2 | 3 | 4;
  positionOverride: number | null; // optional 0..1 grain pos lock
}

export interface ChannelSequencer {
  enabled: boolean;
  steps: SequencerStep[];
  length: number; // 1..16
  division: '1/16' | '1/8' | '1/4' | '1/8T';
}

export interface ChannelState {
  id: number; // 0..3
  name: string;
  accentColor: string;
  sample: SampleItem | null;
  waveformPeaks: number[];
  volume: number; // 0..1.2
  pan: number; // -1..1
  mute: boolean;
  solo: boolean;
  reverbSend: number; // 0..1
  delaySend: number; // 0..1
  granular: GranularParams;
  filter: FilterParams;
  sequencer: ChannelSequencer;
}

export interface MicrotonalScale {
  id: string;
  name: string;
  description: string;
  cents: number[]; // intervals above root in cents, ending with period (e.g. 1200)
  source: 'preset' | 'scala';
}

export type QuantumAnomalyType = 'attractor' | 'void' | 'anomaly' | 'chaos';

export interface QuantumPoint {
  x: number; // 0..1
  y: number; // 0..1
}

export interface QuantumOracleResult {
  intention: string;
  anomalyType: QuantumAnomalyType;
  resolvedType: 'attractor' | 'void' | 'chaos';
  entropySource: string;
  entropyHex: string;
  zScore: number;
  power: number;
  radius: number;
  center: QuantumPoint;
  points: QuantumPoint[];
  selectedCategory: Exclude<SampleCategory, 'all'>;
  selectedSource: Exclude<SampleSource, 'all' | 'local' | 'builtin'>;
  archiveCollection?: string;
  pageOffset: number;
  itemIndex: number;
  timestamp: string;
}

export interface GrainVisual {
  pos: number;
  age: number; // 0..1
  pan: number;
  amp: number;
}

export interface MidiMapping {
  id: string;
  label: string;
  hardwareControl: string; // e.g. "Knob 1", "Pad 1", "Btn R1-1"
  type: 'cc' | 'note';
  number: number;
  target: string; // e.g. "granular.position", "channel.0.trigger"
}

export interface MidiLogEntry {
  timestamp: number;
  type: string;
  channel: number;
  data1: number;
  data2: number;
  mappedAction?: string;
}
