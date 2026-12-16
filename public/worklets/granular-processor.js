// 32-bit Float Real-Time Granular Synthesizer AudioWorkletProcessor
// Runs on the dedicated Web Audio rendering thread for click-free polyphonic grains.

const MAX_GRAINS = 48;

class GranularProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'position', defaultValue: 0.25, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'spray', defaultValue: 0.08, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'grainSize', defaultValue: 120, minValue: 10, maxValue: 500, automationRate: 'k-rate' },
      { name: 'density', defaultValue: 14, minValue: 1, maxValue: 60, automationRate: 'k-rate' },
      { name: 'pitchRatio', defaultValue: 1.0, minValue: 0.125, maxValue: 4.0, automationRate: 'k-rate' },
      { name: 'pitchJitter', defaultValue: 0.02, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'reverseProb', defaultValue: 0.0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'windowType', defaultValue: 0, minValue: 0, maxValue: 3, automationRate: 'k-rate' },
      { name: 'stereoSpread', defaultValue: 0.35, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'freeze', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'scanSpeed', defaultValue: 0.0, minValue: -2, maxValue: 2, automationRate: 'k-rate' },
      { name: 'active', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.bufferL = null;
    this.bufferR = null;
    this.bufferLength = 0;
    this.bufferSampleRate = sampleRate;
    this.scanOffset = 0;
    this.samplesUntilNextGrain = 0;
    this.telemetryCounter = 0;

    // Pre-allocated grain pool (zero GC allocations in audio thread)
    this.grains = [];
    for (let i = 0; i < MAX_GRAINS; i++) {
      this.grains.push({
        active: false,
        readPos: 0,
        startPosNorm: 0,
        increment: 1,
        age: 0,
        length: 4410,
        panL: 0.707,
        panR: 0.707,
        panRaw: 0,
        amp: 0.5,
        windowType: 0,
      });
    }

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg) return;

      if (msg.type === 'loadBuffer') {
        this.bufferL = msg.left instanceof Float32Array ? msg.left : new Float32Array(msg.left);
        this.bufferR = msg.right instanceof Float32Array ? msg.right : this.bufferL;
        this.bufferLength = this.bufferL.length;
        this.bufferSampleRate = msg.sampleRate || sampleRate;
        this.scanOffset = 0;
        // Silence stale grains cleanly
        for (let i = 0; i < MAX_GRAINS; i++) {
          this.grains[i].active = false;
        }
      } else if (msg.type === 'trigger') {
        // Trigger a burst of 1-3 grains (from sequencer step, pad, or keyboard note)
        const count = msg.burst || 2;
        for (let k = 0; k < count; k++) {
          this.spawnGrain({
            position: typeof msg.position === 'number' ? msg.position : undefined,
            pitchRatio: typeof msg.pitchRatio === 'number' ? msg.pitchRatio : undefined,
            velocity: typeof msg.velocity === 'number' ? msg.velocity : 0.9,
            grainSizeMs: typeof msg.grainSizeMs === 'number' ? msg.grainSizeMs : undefined,
            spray: typeof msg.spray === 'number' ? msg.spray : undefined,
            reverseProb: typeof msg.reverseProb === 'number' ? msg.reverseProb : undefined,
            windowType: typeof msg.windowType === 'number' ? msg.windowType : undefined,
            stereoSpread: typeof msg.stereoSpread === 'number' ? msg.stereoSpread : undefined,
          });
        }
      } else if (msg.type === 'panic') {
        for (let i = 0; i < MAX_GRAINS; i++) {
          this.grains[i].active = false;
        }
      }
    };
  }

  evaluateWindow(phase, type) {
    // phase in [0, 1]
    if (type === 1) {
      // Gaussian
      const x = (phase - 0.5) / 0.22;
      return Math.exp(-0.5 * x * x);
    }
    if (type === 2) {
      // Tukey (flat top, smooth tapered edges)
      const alpha = 0.35;
      if (phase < alpha / 2) {
        return 0.5 * (1 - Math.cos((2 * Math.PI * phase) / alpha));
      }
      if (phase > 1 - alpha / 2) {
        return 0.5 * (1 - Math.cos((2 * Math.PI * (1 - phase)) / alpha));
      }
      return 1.0;
    }
    if (type === 3) {
      // Triangle
      return 1 - Math.abs(2 * phase - 1);
    }
    // Default 0: Hann
    return 0.5 * (1 - Math.cos(2 * Math.PI * phase));
  }

  spawnGrain(overrides = {}, params = null) {
    if (!this.bufferL || this.bufferLength < 16) return;

    // Find an inactive grain slot (or steal oldest)
    let slot = null;
    let oldestAgeRatio = -1;
    let oldestSlot = this.grains[0];

    for (let i = 0; i < MAX_GRAINS; i++) {
      const g = this.grains[i];
      if (!g.active) {
        slot = g;
        break;
      }
      const ratio = g.age / g.length;
      if (ratio > oldestAgeRatio) {
        oldestAgeRatio = ratio;
        oldestSlot = g;
      }
    }
    if (!slot) slot = oldestSlot;

    const basePos =
      overrides.position !== undefined
        ? overrides.position
        : params
        ? params.position[0]
        : 0.25;
    const spray =
      overrides.spray !== undefined ? overrides.spray : params ? params.spray[0] : 0.08;
    const grainSizeMs =
      overrides.grainSizeMs !== undefined
        ? overrides.grainSizeMs
        : params
        ? params.grainSize[0]
        : 120;
    const basePitch =
      overrides.pitchRatio !== undefined
        ? overrides.pitchRatio
        : params
        ? params.pitchRatio[0]
        : 1.0;
    const pitchJitter = params ? params.pitchJitter[0] : 0.02;
    const reverseProb =
      overrides.reverseProb !== undefined
        ? overrides.reverseProb
        : params
        ? params.reverseProb[0]
        : 0;
    const windowType =
      overrides.windowType !== undefined
        ? overrides.windowType
        : params
        ? Math.round(params.windowType[0])
        : 0;
    const stereoSpread =
      overrides.stereoSpread !== undefined
        ? overrides.stereoSpread
        : params
        ? params.stereoSpread[0]
        : 0.35;
    const freeze = params ? params.freeze[0] >= 0.5 : false;

    const jitteredPos =
      (basePos + (freeze ? 0 : this.scanOffset) + (Math.random() - 0.5) * spray + 10) % 1;

    const lengthSamples = Math.max(
      128,
      Math.min(this.bufferLength, Math.floor((grainSizeMs / 1000) * sampleRate))
    );

    // Pitch jitter in semitone-like ratio
    const jitterFactor = Math.pow(2, ((Math.random() - 0.5) * pitchJitter * 12) / 12);
    const srRatio = this.bufferSampleRate / sampleRate;
    const isReverse = Math.random() < reverseProb;
    const increment = basePitch * jitterFactor * srRatio * (isReverse ? -1 : 1);

    const pan = (Math.random() * 2 - 1) * stereoSpread;
    const panAngle = ((pan + 1) * 0.25) * Math.PI;
    const vel = overrides.velocity !== undefined ? overrides.velocity : 0.72;

    slot.active = true;
    slot.startPosNorm = jitteredPos;
    slot.readPos = jitteredPos * (this.bufferLength - 1);
    slot.increment = increment;
    slot.age = 0;
    slot.length = lengthSamples;
    slot.panL = Math.cos(panAngle);
    slot.panR = Math.sin(panAngle);
    slot.panRaw = pan;
    slot.amp = vel;
    slot.windowType = windowType;
  }

  readInterpolated(buf, pos) {
    const len = this.bufferLength;
    let wrapped = pos % len;
    if (wrapped < 0) wrapped += len;
    const idx = Math.floor(wrapped);
    const frac = wrapped - idx;
    const next = idx + 1 >= len ? 0 : idx + 1;
    return buf[idx] + frac * (buf[next] - buf[idx]);
  }

  process(_inputs, outputs, parameters) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const outL = output[0];
    const outR = output[1] || output[0];
    const blockSize = outL.length;

    outL.fill(0);
    if (outR !== outL) outR.fill(0);

    if (!this.bufferL || this.bufferLength < 16) {
      return true;
    }

    const isActive = parameters.active[0] >= 0.5;
    const density = Math.max(1, parameters.density[0]);
    const freeze = parameters.freeze[0] >= 0.5;
    const scanSpeed = parameters.scanSpeed[0];

    // Advance scan playhead if not frozen
    if (!freeze && Math.abs(scanSpeed) > 0.001) {
      const deltaNorm = (scanSpeed * blockSize) / this.bufferLength;
      this.scanOffset = (this.scanOffset + deltaNorm + 10) % 1;
    }

    // Continuous grain spawning when channel granular gate is active
    if (isActive) {
      const intervalSamples = sampleRate / density;
      for (let i = 0; i < blockSize; i++) {
        this.samplesUntilNextGrain -= 1;
        if (this.samplesUntilNextGrain <= 0) {
          this.spawnGrain({}, parameters);
          // Slight natural de-synchronization (5%) to prevent metallic phasing
          this.samplesUntilNextGrain = intervalSamples * (0.95 + Math.random() * 0.1);
        }
      }
    }

    // Render all active grains with automatic density gain compensation
    let activeCount = 0;
    for (let gIdx = 0; gIdx < MAX_GRAINS; gIdx++) {
      if (this.grains[gIdx].active) activeCount++;
    }
    const normGain = activeCount > 1 ? 1 / Math.sqrt(activeCount * 0.65 + 0.35) : 1.0;

    for (let gIdx = 0; gIdx < MAX_GRAINS; gIdx++) {
      const g = this.grains[gIdx];
      if (!g.active) continue;

      for (let i = 0; i < blockSize; i++) {
        if (g.age >= g.length) {
          g.active = false;
          break;
        }
        const phase = g.age / g.length;
        const win = this.evaluateWindow(phase, g.windowType);
        const sL = this.readInterpolated(this.bufferL, g.readPos);
        const sR = this.readInterpolated(this.bufferR, g.readPos);
        const env = win * g.amp * normGain;

        outL[i] += sL * env * g.panL;
        outR[i] += sR * env * g.panR;

        g.readPos += g.increment;
        g.age += 1;
      }
    }

    // Soft clip safety inside worklet
    for (let i = 0; i < blockSize; i++) {
      outL[i] = Math.tanh(outL[i] * 0.95);
      if (outR !== outL) {
        outR[i] = Math.tanh(outR[i] * 0.95);
      }
    }

    // Emit grain visual telemetry at ~25fps
    this.telemetryCounter += blockSize;
    if (this.telemetryCounter >= sampleRate / 25) {
      this.telemetryCounter = 0;
      const visuals = [];
      for (let i = 0; i < MAX_GRAINS; i++) {
        const g = this.grains[i];
        if (g.active) {
          let curNorm = (g.readPos / this.bufferLength) % 1;
          if (curNorm < 0) curNorm += 1;
          visuals.push({
            pos: curNorm,
            age: g.age / g.length,
            pan: g.panRaw,
            amp: g.amp,
          });
        }
      }
      this.port.postMessage({ type: 'telemetry', grains: visuals });
    }

    return true;
  }
}

registerProcessor('granular-processor', GranularProcessor);
