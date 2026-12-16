import type { ChannelState, GrainVisual, MicrotonalScale, WindowShape } from '@/types/sampler';
import { degreeToPlaybackRatio, midiNoteToPlaybackRatio } from './microtonal';

const WINDOW_MAP: Record<WindowShape, number> = {
  hann: 0,
  gaussian: 1,
  tukey: 2,
  triangle: 3,
};

interface ChannelDSP {
  worklet: AudioWorkletNode | null;
  drive: WaveShaperNode;
  filter: BiquadFilterNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  panner: StereoPannerNode;
  gain: GainNode;
  reverbSend: GainNode;
  delaySend: GainNode;
  buffer: AudioBuffer | null;
}

function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = amount * 60 + 0.01;
  const samples = 512;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function createReverbImpulse(ctx: AudioContext, duration = 2.6, decay = 2.8): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * duration);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      // Warm dark tail
      const n = (Math.random() * 2 - 1) * env;
      data[i] = i > 0 ? data[i - 1] * 0.25 + n * 0.75 : n;
    }
  }
  return impulse;
}

export function extractWaveformPeaks(buffer: AudioBuffer, numBuckets = 160): number[] {
  const data = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / numBuckets));
  const peaks: number[] = [];
  for (let i = 0; i < numBuckets; i++) {
    let max = 0;
    const start = i * step;
    const end = Math.min(data.length, start + step);
    for (let j = start; j < end; j++) {
      const v = Math.abs(data[j]);
      if (v > max) max = v;
    }
    peaks.push(max);
  }
  return peaks;
}

export function synthesizeBuiltinSample(ctx: AudioContext, builtinId: string): AudioBuffer {
  const sr = ctx.sampleRate;

  if (builtinId === 'builtin://perc-loop') {
    const len = sr * 4;
    const buf = ctx.createBuffer(2, len, sr);
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);
    const hits = [0, 0.25, 0.5, 0.75, 1.0, 1.375, 1.5, 1.875, 2.0, 2.25, 2.625, 3.0, 3.25, 3.5, 3.75];
    for (const t0 of hits) {
      const start = Math.floor(t0 * sr);
      const isKick = t0 % 1 === 0;
      const isMetal = t0 % 0.5 !== 0;
      const hitLen = Math.floor(sr * (isKick ? 0.28 : 0.16));
      for (let i = 0; i < hitLen && start + i < len; i++) {
        const t = i / sr;
        let s = 0;
        if (isKick) {
          const freq = 140 * Math.exp(-t * 28) + 46;
          s = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 14) * 0.85;
        } else if (isMetal) {
          const env = Math.exp(-t * 24);
          s =
            (Math.sin(2 * Math.PI * 523 * t) +
              0.6 * Math.sin(2 * Math.PI * 1187 * t) +
              0.4 * Math.sin(2 * Math.PI * 2411 * t) +
              0.35 * (Math.random() * 2 - 1)) *
            env *
            0.35;
        } else {
          const env = Math.exp(-t * 20);
          s = ((Math.random() * 2 - 1) * 0.7 + Math.sin(2 * Math.PI * 210 * t) * 0.4) * env * 0.55;
        }
        const pan = isMetal ? (t0 % 0.75 > 0.3 ? 0.7 : 0.3) : 0.5;
        L[start + i] += s * (1 - pan * 0.4);
        R[start + i] += s * (0.6 + pan * 0.4);
      }
    }
    return buf;
  }

  if (builtinId === 'builtin://glass-bell') {
    const len = sr * 5;
    const buf = ctx.createBuffer(2, len, sr);
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);
    const notes = [
      { t: 0, f: 440 },
      { t: 1.1, f: 554.37 },
      { t: 2.2, f: 659.25 },
      { t: 3.3, f: 880 },
    ];
    for (const n of notes) {
      const start = Math.floor(n.t * sr);
      const dur = Math.floor(sr * 1.8);
      for (let i = 0; i < dur && start + i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 2.4) * (1 - Math.exp(-t * 180));
        const mod = Math.sin(2 * Math.PI * n.f * 2.756 * t) * 1.8 * Math.exp(-t * 4);
        const carrierL = Math.sin(2 * Math.PI * n.f * t + mod);
        const carrierR = Math.sin(2 * Math.PI * (n.f * 1.003) * t + mod * 0.95);
        L[start + i] += carrierL * env * 0.35;
        R[start + i] += carrierR * env * 0.35;
      }
    }
    return buf;
  }

  if (builtinId === 'builtin://sub-drone') {
    const len = sr * 8;
    const buf = ctx.createBuffer(2, len, sr);
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);
    const partials = [55, 82.41, 110, 164.81, 220.4, 329.63];
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.sin((Math.PI * i) / len);
      let sL = 0;
      let sR = 0;
      for (let p = 0; p < partials.length; p++) {
        const f = partials[p];
        const drift = Math.sin(2 * Math.PI * (0.12 + p * 0.05) * t) * 0.35;
        const amp = 0.25 / (p + 1);
        sL += Math.sin(2 * Math.PI * (f + drift) * t) * amp;
        sR += Math.sin(2 * Math.PI * (f - drift * 0.8 + 0.2) * t) * amp;
      }
      L[i] = sL * (0.3 + 0.7 * env);
      R[i] = sR * (0.3 + 0.7 * env);
    }
    return buf;
  }

  if (builtinId === 'builtin://vocal-formant') {
    const len = sr * 6;
    const buf = ctx.createBuffer(2, len, sr);
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);
    const freqs = [196, 246.94, 293.66, 392];
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.sin((Math.PI * i) / len);
      const vibrato = Math.sin(2 * Math.PI * 5.2 * t) * 1.5;
      let sL = 0;
      let sR = 0;
      for (let k = 0; k < freqs.length; k++) {
        const f = freqs[k] + vibrato;
        const formant = Math.sin(2 * Math.PI * f * t) * 0.4 + Math.sin(2 * Math.PI * f * 2 * t) * 0.22 + Math.sin(2 * Math.PI * f * 3 * t) * 0.12;
        sL += formant * (k % 2 === 0 ? 0.35 : 0.2);
        sR += formant * (k % 2 === 1 ? 0.35 : 0.2);
      }
      L[i] = sL * env;
      R[i] = sR * env;
    }
    return buf;
  }

  if (builtinId === 'builtin://rain-foley') {
    const len = sr * 6;
    const buf = ctx.createBuffer(2, len, sr);
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);
    let lpL = 0;
    let lpR = 0;
    for (let i = 0; i < len; i++) {
      const wL = Math.random() * 2 - 1;
      const wR = Math.random() * 2 - 1;
      lpL = lpL * 0.85 + wL * 0.15;
      lpR = lpR * 0.85 + wR * 0.15;
      const dropL = Math.random() < 0.0008 ? (Math.random() * 2 - 1) * 0.8 : 0;
      const dropR = Math.random() < 0.0008 ? (Math.random() * 2 - 1) * 0.8 : 0;
      L[i] = lpL * 0.55 + dropL;
      R[i] = lpR * 0.55 + dropR;
    }
    return buf;
  }

  if (builtinId === 'builtin://radio-fx') {
    const len = sr * 5;
    const buf = ctx.createBuffer(2, len, sr);
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const sweep = 420 + 380 * Math.sin(2 * Math.PI * 0.7 * t);
      const pulse = Math.sin(2 * Math.PI * 4 * t) > 0.7 ? 1 : 0.15;
      const tone = Math.sin(2 * Math.PI * sweep * t) * 0.3 * pulse;
      const staticNoise = (Math.random() * 2 - 1) * 0.12;
      L[i] = tone + staticNoise;
      R[i] = Math.sin(2 * Math.PI * (sweep * 1.015) * t) * 0.3 * pulse + (Math.random() * 2 - 1) * 0.12;
    }
    return buf;
  }

  // Default: builtin://analog-pad (warm detuned chord pad)
  const len = sr * 6;
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const chord = [130.81, 164.81, 196.0, 246.94, 293.66]; // Cmaj9
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const env = Math.min(1, t / 0.4) * Math.min(1, (6 - t) / 0.5);
    const lfo = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.25 * t);
    let sL = 0;
    let sR = 0;
    for (let c = 0; c < chord.length; c++) {
      const f = chord[c];
      const sawL = ((t * f) % 1) * 2 - 1;
      const sawR = ((t * (f * 1.004)) % 1) * 2 - 1;
      sL += (Math.sin(2 * Math.PI * f * t) * 0.65 + sawL * 0.18 * lfo) * 0.22;
      sR += (Math.sin(2 * Math.PI * f * 1.003 * t) * 0.65 + sawR * 0.18 * lfo) * 0.22;
    }
    L[i] = Math.tanh(sL * env * 1.2);
    R[i] = Math.tanh(sR * env * 1.2);
  }
  return buf;
}

export class QuantumAudioEngine {
  private ctx: AudioContext | null = null;
  private channels: ChannelDSP[] = [];
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbReturn: GainNode | null = null;
  private delayL: DelayNode | null = null;
  private delayR: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayReturn: GainNode | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  private grainTelemetry: GrainVisual[][] = [[], [], [], []];
  private onTelemetry: ((channelId: number, grains: GrainVisual[]) => void) | null = null;

  // Sequencer state
  private isPlaying = false;
  private bpm = 112;
  private swing = 0.08;
  private currentStep = 0;
  private seqTimer: number | null = null;
  private nextStepTime = 0;
  private onStepChange: ((step: number) => void) | null = null;
  private channelStatesRef: ChannelState[] = [];
  private currentScaleRef: MicrotonalScale | null = null;
  private rootFreqRef = 440;

  async init(): Promise<void> {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.ctx = ctx;

      try {
        await ctx.audioWorklet.addModule('/worklets/granular-processor.js');
      } catch (err) {
        console.error('AudioWorklet failed to load:', err);
      }

      // Master bus: limiter -> masterGain -> analyser -> destination
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -2;
      limiter.knee.value = 6;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.15;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.85;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.8;

      limiter.connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      this.limiter = limiter;
      this.masterGain = masterGain;
      this.analyser = analyser;

      // Master Reverb Send Bus
      const reverb = ctx.createConvolver();
      reverb.buffer = createReverbImpulse(ctx, 2.8, 2.6);
      const reverbReturn = ctx.createGain();
      reverbReturn.gain.value = 0.65;
      reverb.connect(reverbReturn);
      reverbReturn.connect(limiter);
      this.reverbNode = reverb;
      this.reverbReturn = reverbReturn;

      // Master Ping-Pong Delay Bus
      const delayL = ctx.createDelay(2.0);
      const delayR = ctx.createDelay(2.0);
      delayL.delayTime.value = 0.375;
      delayR.delayTime.value = 0.25;
      const delayFeedback = ctx.createGain();
      delayFeedback.gain.value = 0.38;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 3400;
      const delayReturn = ctx.createGain();
      delayReturn.gain.value = 0.55;

      delayL.connect(delayFilter);
      delayFilter.connect(delayR);
      delayR.connect(delayFeedback);
      delayFeedback.connect(delayL);
      delayL.connect(delayReturn);
      delayR.connect(delayReturn);
      delayReturn.connect(limiter);

      this.delayL = delayL;
      this.delayR = delayR;
      this.delayFeedback = delayFeedback;
      this.delayReturn = delayReturn;

      // Build 4 channel DSP strips
      this.channels = [];
      for (let i = 0; i < 4; i++) {
        let worklet: AudioWorkletNode | null = null;
        try {
          worklet = new AudioWorkletNode(ctx, 'granular-processor', {
            numberOfInputs: 0,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          const chId = i;
          worklet.port.onmessage = (ev) => {
            if (ev.data?.type === 'telemetry') {
              this.grainTelemetry[chId] = ev.data.grains;
              this.onTelemetry?.(chId, ev.data.grains);
            }
          };
        } catch (err) {
          console.warn(`Worklet unavailable on channel ${i}:`, err);
        }

        const drive = ctx.createWaveShaper();
        drive.curve = makeDriveCurve(0.05);
        drive.oversample = '2x';

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 12000;
        filter.Q.value = 1.0;

        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.5;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 0;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();

        const panner = ctx.createStereoPanner();
        panner.pan.value = 0;

        const gain = ctx.createGain();
        gain.gain.value = 0.8;

        const reverbSend = ctx.createGain();
        reverbSend.gain.value = 0.2;

        const delaySend = ctx.createGain();
        delaySend.gain.value = 0.12;

        if (worklet) {
          worklet.connect(drive);
        }
        drive.connect(filter);
        filter.connect(panner);
        panner.connect(gain);
        gain.connect(limiter);
        gain.connect(reverbSend);
        reverbSend.connect(reverb);
        gain.connect(delaySend);
        delaySend.connect(delayL);

        this.channels.push({
          worklet,
          drive,
          filter,
          lfo,
          lfoGain,
          panner,
          gain,
          reverbSend,
          delaySend,
          buffer: null,
        });
      }

      this.initialized = true;
    })();

    return this.initPromise;
  }

  getContext(): AudioContext | null {
    return this.ctx;
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  setCallbacks(
    onStepChange: (step: number) => void,
    onTelemetry?: (channelId: number, grains: GrainVisual[]) => void
  ) {
    this.onStepChange = onStepChange;
    if (onTelemetry) this.onTelemetry = onTelemetry;
  }

  syncState(channels: ChannelState[], scale: MicrotonalScale, rootFreq: number, bpm: number, swing: number, masterVolume: number) {
    this.channelStatesRef = channels;
    this.currentScaleRef = scale;
    this.rootFreqRef = rootFreq;
    this.bpm = bpm;
    this.swing = swing;

    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(masterVolume, now, 0.02);
    }
    if (this.delayL && this.delayR) {
      const beatSec = 60 / Math.max(40, bpm);
      this.delayL.delayTime.setTargetAtTime(beatSec * 0.75, now, 0.05);
      this.delayR.delayTime.setTargetAtTime(beatSec * 0.5, now, 0.05);
    }

    const anySolo = channels.some((c) => c.solo);

    for (let i = 0; i < channels.length; i++) {
      const ch = channels[i];
      const dsp = this.channels[i];
      if (!dsp) continue;

      const audible = !ch.mute && (!anySolo || ch.solo);
      dsp.gain.gain.setTargetAtTime(audible ? ch.volume : 0, now, 0.015);
      dsp.panner.pan.setTargetAtTime(ch.pan, now, 0.015);
      dsp.reverbSend.gain.setTargetAtTime(ch.reverbSend, now, 0.02);
      dsp.delaySend.gain.setTargetAtTime(ch.delaySend, now, 0.02);

      // Filter
      dsp.filter.type = ch.filter.mode;
      dsp.filter.frequency.setTargetAtTime(ch.filter.cutoff, now, 0.015);
      dsp.filter.Q.setTargetAtTime(ch.filter.resonance, now, 0.015);
      dsp.drive.curve = makeDriveCurve(ch.filter.drive);
      dsp.lfo.frequency.setTargetAtTime(ch.filter.lfoRate, now, 0.03);
      dsp.lfoGain.gain.setTargetAtTime(ch.filter.lfoDepth * Math.min(ch.filter.cutoff * 0.85, 5000), now, 0.03);

      // Granular Worklet params
      if (dsp.worklet) {
        const pitchRatio = degreeToPlaybackRatio(ch.granular.pitchSemitones, scale);
        const p = dsp.worklet.parameters;
        p.get('position')?.setTargetAtTime(ch.granular.position, now, 0.015);
        p.get('spray')?.setTargetAtTime(ch.granular.spray, now, 0.015);
        p.get('grainSize')?.setTargetAtTime(ch.granular.grainSize, now, 0.015);
        p.get('density')?.setTargetAtTime(ch.granular.density, now, 0.015);
        p.get('pitchRatio')?.setTargetAtTime(Math.max(0.125, Math.min(4, pitchRatio)), now, 0.015);
        p.get('pitchJitter')?.setTargetAtTime(ch.granular.pitchJitter, now, 0.015);
        p.get('reverseProb')?.setTargetAtTime(ch.granular.reverseProb, now, 0.015);
        p.get('windowType')?.setValueAtTime(WINDOW_MAP[ch.granular.windowShape] ?? 0, now);
        p.get('stereoSpread')?.setTargetAtTime(ch.granular.stereoSpread, now, 0.015);
        p.get('freeze')?.setValueAtTime(ch.granular.freeze ? 1 : 0, now);
        p.get('scanSpeed')?.setTargetAtTime(ch.granular.scanSpeed, now, 0.02);
        p.get('active')?.setValueAtTime(ch.granular.active ? 1 : 0, now);
      }
    }
  }

  async loadSampleIntoChannel(channelId: number, audioUrl: string): Promise<{ peaks: number[]; duration: number }> {
    await this.init();
    if (!this.ctx) throw new Error('AudioContext not initialized');
    const dsp = this.channels[channelId];
    if (!dsp) throw new Error(`Invalid channel ${channelId}`);

    let buffer: AudioBuffer;
    if (audioUrl.startsWith('builtin://')) {
      buffer = synthesizeBuiltinSample(this.ctx, audioUrl);
    } else {
      const res = await fetch(audioUrl);
      if (!res.ok) throw new Error(`Failed to fetch sample (${res.status})`);
      const arr = await res.arrayBuffer();
      buffer = await this.ctx.decodeAudioData(arr);
    }

    dsp.buffer = buffer;
    const left = new Float32Array(buffer.getChannelData(0));
    const right = buffer.numberOfChannels > 1 ? new Float32Array(buffer.getChannelData(1)) : new Float32Array(left);

    dsp.worklet?.port.postMessage(
      {
        type: 'loadBuffer',
        left,
        right,
        sampleRate: buffer.sampleRate,
      },
      [left.buffer, right.buffer]
    );

    return {
      peaks: extractWaveformPeaks(buffer, 160),
      duration: buffer.duration,
    };
  }

  async loadLocalFileIntoChannel(channelId: number, file: File): Promise<{ peaks: number[]; duration: number }> {
    await this.init();
    if (!this.ctx) throw new Error('AudioContext not initialized');
    const dsp = this.channels[channelId];
    if (!dsp) throw new Error(`Invalid channel ${channelId}`);

    const arr = await file.arrayBuffer();
    const buffer = await this.ctx.decodeAudioData(arr);
    dsp.buffer = buffer;

    const left = new Float32Array(buffer.getChannelData(0));
    const right = buffer.numberOfChannels > 1 ? new Float32Array(buffer.getChannelData(1)) : new Float32Array(left);

    dsp.worklet?.port.postMessage(
      {
        type: 'loadBuffer',
        left,
        right,
        sampleRate: buffer.sampleRate,
      },
      [left.buffer, right.buffer]
    );

    return {
      peaks: extractWaveformPeaks(buffer, 160),
      duration: buffer.duration,
    };
  }

  async previewSample(audioUrl: string): Promise<void> {
    await this.init();
    if (!this.ctx || !this.masterGain) return;
    let buffer: AudioBuffer;
    if (audioUrl.startsWith('builtin://')) {
      buffer = synthesizeBuiltinSample(this.ctx, audioUrl);
    } else {
      const res = await fetch(audioUrl);
      if (!res.ok) return;
      const arr = await res.arrayBuffer();
      buffer = await this.ctx.decodeAudioData(arr);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = 0.65;
    src.connect(g);
    g.connect(this.masterGain);
    src.start();
    src.stop(this.ctx.currentTime + Math.min(buffer.duration, 6));
  }

  triggerChannelGrain(
    channelId: number,
    options: {
      position?: number;
      midiNote?: number;
      degreeOffset?: number;
      velocity?: number;
      burst?: number;
    } = {}
  ) {
    if (!this.ctx || !this.initialized) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const dsp = this.channels[channelId];
    const ch = this.channelStatesRef[channelId];
    if (!dsp?.worklet || !ch) return;

    let pitchRatio = 1.0;
    if (this.currentScaleRef) {
      if (typeof options.midiNote === 'number') {
        pitchRatio = midiNoteToPlaybackRatio(options.midiNote, this.currentScaleRef, 60, this.rootFreqRef);
      } else {
        const totalDeg = ch.granular.pitchSemitones + (options.degreeOffset || 0);
        pitchRatio = degreeToPlaybackRatio(totalDeg, this.currentScaleRef);
      }
    }

    dsp.worklet.port.postMessage({
      type: 'trigger',
      position: options.position !== undefined ? options.position : ch.granular.position,
      pitchRatio: Math.max(0.125, Math.min(4.0, pitchRatio)),
      velocity: options.velocity ?? 0.85,
      grainSizeMs: ch.granular.grainSize,
      spray: ch.granular.spray,
      reverseProb: ch.granular.reverseProb,
      windowType: WINDOW_MAP[ch.granular.windowShape] ?? 0,
      stereoSpread: ch.granular.stereoSpread,
      burst: options.burst ?? 3,
    });
  }

  startSequencer() {
    if (this.isPlaying) return;
    this.init().then(() => {
      if (!this.ctx) return;
      this.isPlaying = true;
      this.currentStep = 0;
      this.nextStepTime = this.ctx.currentTime + 0.04;
      this.seqTimer = window.setInterval(() => this.schedulerTick(), 25);
    });
  }

  stopSequencer() {
    this.isPlaying = false;
    if (this.seqTimer !== null) {
      clearInterval(this.seqTimer);
      this.seqTimer = null;
    }
    this.onStepChange?.(-1);
  }

  private schedulerTick() {
    if (!this.ctx || !this.isPlaying) return;
    const lookahead = 0.08;
    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      const stepIdx = this.currentStep;
      this.scheduleStep(stepIdx);

      const sixteenthSec = 60 / Math.max(40, this.bpm) / 4;
      const swingOffset = stepIdx % 2 === 1 ? sixteenthSec * this.swing * 0.5 : -sixteenthSec * this.swing * 0.5;
      this.nextStepTime += Math.max(0.03, sixteenthSec + swingOffset);
      this.currentStep = (this.currentStep + 1) % 16;
    }
  }

  private scheduleStep(globalStep: number) {
    this.onStepChange?.(globalStep);
    const scale = this.currentScaleRef;
    if (!scale) return;

    for (let chIdx = 0; chIdx < this.channelStatesRef.length; chIdx++) {
      const ch = this.channelStatesRef[chIdx];
      if (!ch.sequencer.enabled || ch.mute) continue;

      // Division handling
      if (ch.sequencer.division === '1/8' && globalStep % 2 !== 0) continue;
      if (ch.sequencer.division === '1/4' && globalStep % 4 !== 0) continue;

      const localStep = globalStep % Math.max(1, ch.sequencer.length);
      const step = ch.sequencer.steps[localStep];
      if (!step || !step.active) continue;
      if (Math.random() > step.probability) continue;

      const ratchets = step.ratchet || 1;
      const stepDurMs = (60 / Math.max(40, this.bpm) / 4) * 1000;

      for (let r = 0; r < ratchets; r++) {
        const delayMs = (r * stepDurMs) / ratchets;
        const triggerFn = () => {
          this.triggerChannelGrain(chIdx, {
            position: step.positionOverride !== null ? step.positionOverride : ch.granular.position,
            degreeOffset: step.degree,
            velocity: step.velocity,
            burst: ratchets > 1 ? 2 : 3,
          });
        };
        if (delayMs < 2) {
          triggerFn();
        } else {
          window.setTimeout(triggerFn, delayMs);
        }
      }
    }
  }

  panicAll() {
    for (const dsp of this.channels) {
      dsp.worklet?.port.postMessage({ type: 'panic' });
    }
  }
}

export const audioEngine = new QuantumAudioEngine();
