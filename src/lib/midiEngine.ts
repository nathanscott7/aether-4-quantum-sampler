import type { MidiLogEntry, MidiMapping } from '@/types/sampler';

/**
 * Default Alesis VI49 Hardware MIDI Specification:
 * - 12 Assignable Knobs: CC 20 .. CC 31
 * - 16 Velocity-Sensitive Pads: MIDI Notes 36 .. 51 (C1 .. D#2)
 * - 36 Assignable Buttons (3 rows of 12): CC 48 .. CC 83
 * - Transport Buttons: CC 115 (Rew), CC 116 (Fwd), CC 117 (Stop), CC 118 (Play), CC 119 (Rec)
 * - Mod Wheel: CC 1
 * - 49-Key Keyboard: MIDI Notes 36..84 (mapped to microtonal granular pitch when not on pad channel/range or via full keyboard)
 */
export const DEFAULT_ALESIS_VI49_MAPPINGS: MidiMapping[] = [
  // 12 Knobs (CC 20 - 31) -> Active Channel Granular + Filter Engine
  { id: 'knob-1', label: 'Grain Position', hardwareControl: 'VI49 Knob 1', type: 'cc', number: 20, target: 'granular.position' },
  { id: 'knob-2', label: 'Grain Size', hardwareControl: 'VI49 Knob 2', type: 'cc', number: 21, target: 'granular.grainSize' },
  { id: 'knob-3', label: 'Grain Density', hardwareControl: 'VI49 Knob 3', type: 'cc', number: 22, target: 'granular.density' },
  { id: 'knob-4', label: 'Position Spray', hardwareControl: 'VI49 Knob 4', type: 'cc', number: 23, target: 'granular.spray' },
  { id: 'knob-5', label: 'Microtonal Pitch', hardwareControl: 'VI49 Knob 5', type: 'cc', number: 24, target: 'granular.pitchSemitones' },
  { id: 'knob-6', label: 'Pitch Jitter', hardwareControl: 'VI49 Knob 6', type: 'cc', number: 25, target: 'granular.pitchJitter' },
  { id: 'knob-7', label: 'Reverse Prob', hardwareControl: 'VI49 Knob 7', type: 'cc', number: 26, target: 'granular.reverseProb' },
  { id: 'knob-8', label: 'Stereo Spread', hardwareControl: 'VI49 Knob 8', type: 'cc', number: 27, target: 'granular.stereoSpread' },
  { id: 'knob-9', label: 'Filter Cutoff', hardwareControl: 'VI49 Knob 9', type: 'cc', number: 28, target: 'filter.cutoff' },
  { id: 'knob-10', label: 'Filter Resonance', hardwareControl: 'VI49 Knob 10', type: 'cc', number: 29, target: 'filter.resonance' },
  { id: 'knob-11', label: 'Filter Drive', hardwareControl: 'VI49 Knob 11', type: 'cc', number: 30, target: 'filter.drive' },
  { id: 'knob-12', label: 'Channel Volume', hardwareControl: 'VI49 Knob 12', type: 'cc', number: 31, target: 'channel.volume' },

  // 16 Pads (Notes 36 - 51)
  { id: 'pad-1', label: 'Trigger Ch 1', hardwareControl: 'VI49 Pad 1', type: 'note', number: 36, target: 'channel.0.trigger' },
  { id: 'pad-2', label: 'Trigger Ch 2', hardwareControl: 'VI49 Pad 2', type: 'note', number: 37, target: 'channel.1.trigger' },
  { id: 'pad-3', label: 'Trigger Ch 3', hardwareControl: 'VI49 Pad 3', type: 'note', number: 38, target: 'channel.2.trigger' },
  { id: 'pad-4', label: 'Trigger Ch 4', hardwareControl: 'VI49 Pad 4', type: 'note', number: 39, target: 'channel.3.trigger' },
  { id: 'pad-5', label: 'Slice 0% (Active)', hardwareControl: 'VI49 Pad 5', type: 'note', number: 40, target: 'active.slice.0' },
  { id: 'pad-6', label: 'Slice 25% (Active)', hardwareControl: 'VI49 Pad 6', type: 'note', number: 41, target: 'active.slice.25' },
  { id: 'pad-7', label: 'Slice 50% (Active)', hardwareControl: 'VI49 Pad 7', type: 'note', number: 42, target: 'active.slice.50' },
  { id: 'pad-8', label: 'Slice 75% (Active)', hardwareControl: 'VI49 Pad 8', type: 'note', number: 43, target: 'active.slice.75' },
  { id: 'pad-9', label: 'Freeze Ch 1', hardwareControl: 'VI49 Pad 9', type: 'note', number: 44, target: 'channel.0.freeze' },
  { id: 'pad-10', label: 'Freeze Ch 2', hardwareControl: 'VI49 Pad 10', type: 'note', number: 45, target: 'channel.1.freeze' },
  { id: 'pad-11', label: 'Freeze Ch 3', hardwareControl: 'VI49 Pad 11', type: 'note', number: 46, target: 'channel.2.freeze' },
  { id: 'pad-12', label: 'Freeze Ch 4', hardwareControl: 'VI49 Pad 12', type: 'note', number: 47, target: 'channel.3.freeze' },
  { id: 'pad-13', label: 'Quantum Roll Active', hardwareControl: 'VI49 Pad 13', type: 'note', number: 48, target: 'quantum.roll' },
  { id: 'pad-14', label: 'Toggle Seq Active', hardwareControl: 'VI49 Pad 14', type: 'note', number: 49, target: 'active.seq.toggle' },
  { id: 'pad-15', label: 'Toggle Gate Active', hardwareControl: 'VI49 Pad 15', type: 'note', number: 50, target: 'active.gate.toggle' },
  { id: 'pad-16', label: 'Play / Stop Transport', hardwareControl: 'VI49 Pad 16', type: 'note', number: 51, target: 'transport.toggle' },

  // 36 Buttons — Row 1 (CC 48-59): Channel Select, Mute, Solo
  { id: 'btn-1', label: 'Select Ch 1', hardwareControl: 'VI49 Btn 1', type: 'cc', number: 48, target: 'channel.0.select' },
  { id: 'btn-2', label: 'Select Ch 2', hardwareControl: 'VI49 Btn 2', type: 'cc', number: 49, target: 'channel.1.select' },
  { id: 'btn-3', label: 'Select Ch 3', hardwareControl: 'VI49 Btn 3', type: 'cc', number: 50, target: 'channel.2.select' },
  { id: 'btn-4', label: 'Select Ch 4', hardwareControl: 'VI49 Btn 4', type: 'cc', number: 51, target: 'channel.3.select' },
  { id: 'btn-5', label: 'Mute Ch 1', hardwareControl: 'VI49 Btn 5', type: 'cc', number: 52, target: 'channel.0.mute' },
  { id: 'btn-6', label: 'Mute Ch 2', hardwareControl: 'VI49 Btn 6', type: 'cc', number: 53, target: 'channel.1.mute' },
  { id: 'btn-7', label: 'Mute Ch 3', hardwareControl: 'VI49 Btn 7', type: 'cc', number: 54, target: 'channel.2.mute' },
  { id: 'btn-8', label: 'Mute Ch 4', hardwareControl: 'VI49 Btn 8', type: 'cc', number: 55, target: 'channel.3.mute' },
  { id: 'btn-9', label: 'Solo Ch 1', hardwareControl: 'VI49 Btn 9', type: 'cc', number: 56, target: 'channel.0.solo' },
  { id: 'btn-10', label: 'Solo Ch 2', hardwareControl: 'VI49 Btn 10', type: 'cc', number: 57, target: 'channel.1.solo' },
  { id: 'btn-11', label: 'Solo Ch 3', hardwareControl: 'VI49 Btn 11', type: 'cc', number: 58, target: 'channel.2.solo' },
  { id: 'btn-12', label: 'Solo Ch 4', hardwareControl: 'VI49 Btn 12', type: 'cc', number: 59, target: 'channel.3.solo' },

  // Row 2 (CC 60-71): Seq Enable, Filter Mode Cycle, Window Cycle
  { id: 'btn-13', label: 'Seq On/Off Ch 1', hardwareControl: 'VI49 Btn 13', type: 'cc', number: 60, target: 'channel.0.seq' },
  { id: 'btn-14', label: 'Seq On/Off Ch 2', hardwareControl: 'VI49 Btn 14', type: 'cc', number: 61, target: 'channel.1.seq' },
  { id: 'btn-15', label: 'Seq On/Off Ch 3', hardwareControl: 'VI49 Btn 15', type: 'cc', number: 62, target: 'channel.2.seq' },
  { id: 'btn-16', label: 'Seq On/Off Ch 4', hardwareControl: 'VI49 Btn 16', type: 'cc', number: 63, target: 'channel.3.seq' },
  { id: 'btn-17', label: 'Filter Mode Ch 1', hardwareControl: 'VI49 Btn 17', type: 'cc', number: 64, target: 'channel.0.filterMode' },
  { id: 'btn-18', label: 'Filter Mode Ch 2', hardwareControl: 'VI49 Btn 18', type: 'cc', number: 65, target: 'channel.1.filterMode' },
  { id: 'btn-19', label: 'Filter Mode Ch 3', hardwareControl: 'VI49 Btn 19', type: 'cc', number: 66, target: 'channel.2.filterMode' },
  { id: 'btn-20', label: 'Filter Mode Ch 4', hardwareControl: 'VI49 Btn 20', type: 'cc', number: 67, target: 'channel.3.filterMode' },
  { id: 'btn-21', label: 'Window Shape Ch 1', hardwareControl: 'VI49 Btn 21', type: 'cc', number: 68, target: 'channel.0.window' },
  { id: 'btn-22', label: 'Window Shape Ch 2', hardwareControl: 'VI49 Btn 22', type: 'cc', number: 69, target: 'channel.1.window' },
  { id: 'btn-23', label: 'Window Shape Ch 3', hardwareControl: 'VI49 Btn 23', type: 'cc', number: 70, target: 'channel.2.window' },
  { id: 'btn-24', label: 'Window Shape Ch 4', hardwareControl: 'VI49 Btn 24', type: 'cc', number: 71, target: 'channel.3.window' },

  // Row 3 (CC 72-83): Gate Continuous Hold Ch 1-4 + Microtonal Scale Quick Select (1-8)
  { id: 'btn-25', label: 'Grain Hold Ch 1', hardwareControl: 'VI49 Btn 25', type: 'cc', number: 72, target: 'channel.0.gate' },
  { id: 'btn-26', label: 'Grain Hold Ch 2', hardwareControl: 'VI49 Btn 26', type: 'cc', number: 73, target: 'channel.1.gate' },
  { id: 'btn-27', label: 'Grain Hold Ch 3', hardwareControl: 'VI49 Btn 27', type: 'cc', number: 74, target: 'channel.2.gate' },
  { id: 'btn-28', label: 'Grain Hold Ch 4', hardwareControl: 'VI49 Btn 28', type: 'cc', number: 75, target: 'channel.3.gate' },
  { id: 'btn-29', label: 'Scale 1 (12-TET)', hardwareControl: 'VI49 Btn 29', type: 'cc', number: 76, target: 'scale.0' },
  { id: 'btn-30', label: 'Scale 2 (19-TET)', hardwareControl: 'VI49 Btn 30', type: 'cc', number: 77, target: 'scale.1' },
  { id: 'btn-31', label: 'Scale 3 (24-TET)', hardwareControl: 'VI49 Btn 31', type: 'cc', number: 78, target: 'scale.2' },
  { id: 'btn-32', label: 'Scale 4 (31-TET)', hardwareControl: 'VI49 Btn 32', type: 'cc', number: 79, target: 'scale.3' },
  { id: 'btn-33', label: 'Scale 5 (Just 5-Lim)', hardwareControl: 'VI49 Btn 33', type: 'cc', number: 80, target: 'scale.4' },
  { id: 'btn-34', label: 'Scale 6 (Bohlen-P)', hardwareControl: 'VI49 Btn 34', type: 'cc', number: 81, target: 'scale.5' },
  { id: 'btn-35', label: 'Scale 7 (Slendro)', hardwareControl: 'VI49 Btn 35', type: 'cc', number: 82, target: 'scale.6' },
  { id: 'btn-36', label: 'Scale 8 (Pelog)', hardwareControl: 'VI49 Btn 36', type: 'cc', number: 83, target: 'scale.7' },

  // Transport (CC 117-118)
  { id: 'tr-stop', label: 'Transport Stop', hardwareControl: 'VI49 Stop', type: 'cc', number: 117, target: 'transport.stop' },
  { id: 'tr-play', label: 'Transport Play', hardwareControl: 'VI49 Play', type: 'cc', number: 118, target: 'transport.play' },
];

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  isAlesisVI49: boolean;
}

export type MidiActionHandler = (
  target: string,
  normalizedValue: number,
  rawNoteOrCC: number,
  rawVelocityOrValue: number
) => void;

export type MidiNotePlayHandler = (midiNote: number, velocity: number) => void;

export class AlesisMidiManager {
  private access: MIDIAccess | null = null;
  private mappings: MidiMapping[] = [...DEFAULT_ALESIS_VI49_MAPPINGS];
  private learnTarget: string | null = null;
  private onDevicesChange: ((devices: MidiDeviceInfo[]) => void) | null = null;
  private onAction: MidiActionHandler | null = null;
  private onKeyboardNote: MidiNotePlayHandler | null = null;
  private onLog: ((entry: MidiLogEntry) => void) | null = null;
  private onLearnComplete: ((target: string, mapping: MidiMapping) => void) | null = null;

  isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  setCallbacks(callbacks: {
    onDevicesChange?: (devices: MidiDeviceInfo[]) => void;
    onAction?: MidiActionHandler;
    onKeyboardNote?: MidiNotePlayHandler;
    onLog?: (entry: MidiLogEntry) => void;
    onLearnComplete?: (target: string, mapping: MidiMapping) => void;
  }) {
    if (callbacks.onDevicesChange) this.onDevicesChange = callbacks.onDevicesChange;
    if (callbacks.onAction) this.onAction = callbacks.onAction;
    if (callbacks.onKeyboardNote) this.onKeyboardNote = callbacks.onKeyboardNote;
    if (callbacks.onLog) this.onLog = callbacks.onLog;
    if (callbacks.onLearnComplete) this.onLearnComplete = callbacks.onLearnComplete;
  }

  setMappings(mappings: MidiMapping[]) {
    this.mappings = mappings;
  }

  getMappings(): MidiMapping[] {
    return this.mappings;
  }

  startLearn(target: string) {
    this.learnTarget = target;
  }

  cancelLearn() {
    this.learnTarget = null;
  }

  async connect(): Promise<MidiDeviceInfo[]> {
    if (!this.isSupported()) return [];
    const access = await navigator.requestMIDIAccess({ sysex: false });
    this.access = access;
    access.onstatechange = () => this.refreshInputs();
    return this.refreshInputs();
  }

  private refreshInputs(): MidiDeviceInfo[] {
    if (!this.access) return [];
    const devices: MidiDeviceInfo[] = [];
    this.access.inputs.forEach((input) => {
      const name = input.name || 'MIDI Controller';
      const isAlesisVI49 = /alesis|vi49|vi\s*49/i.test(`${name} ${input.manufacturer || ''}`);
      devices.push({
        id: input.id,
        name,
        manufacturer: input.manufacturer || 'Unknown',
        isAlesisVI49,
      });
      input.onmidimessage = (ev) => this.handleMessage(ev);
    });
    this.onDevicesChange?.(devices);
    return devices;
  }

  private handleMessage(event: MIDIMessageEvent) {
    const data = event.data;
    if (!data || data.length < 2) return;
    const status = data[0];
    const data1 = data[1];
    const data2 = data.length > 2 ? data[2] : 0;
    const command = status & 0xf0;
    const channel = (status & 0x0f) + 1;

    // MIDI Learn capture
    if (this.learnTarget && (command === 0xb0 || (command === 0x90 && data2 > 0))) {
      const type = command === 0xb0 ? 'cc' : 'note';
      const target = this.learnTarget;
      this.learnTarget = null;
      const existingIdx = this.mappings.findIndex((m) => m.target === target);
      const updated: MidiMapping = {
        id: existingIdx >= 0 ? this.mappings[existingIdx].id : `learn-${Date.now()}`,
        label: existingIdx >= 0 ? this.mappings[existingIdx].label : target,
        hardwareControl: type === 'cc' ? `Learned CC ${data1}` : `Learned Note ${data1}`,
        type,
        number: data1,
        target,
      };
      if (existingIdx >= 0) {
        this.mappings = this.mappings.map((m, i) => (i === existingIdx ? updated : m));
      } else {
        this.mappings = [...this.mappings, updated];
      }
      this.onLearnComplete?.(target, updated);
      this.onLog?.({
        timestamp: Date.now(),
        type: type.toUpperCase(),
        channel,
        data1,
        data2,
        mappedAction: `Learned -> ${target}`,
      });
      return;
    }

    // Control Change (Knobs, Buttons, Mod Wheel, Transport)
    if (command === 0xb0) {
      if (data1 === 1) {
        // Mod wheel -> granular spray modulation
        this.onAction?.('granular.spray', data2 / 127, data1, data2);
        this.onLog?.({ timestamp: Date.now(), type: 'CC', channel, data1, data2, mappedAction: 'Mod Wheel -> Spray' });
        return;
      }
      const mapping = this.mappings.find((m) => m.type === 'cc' && m.number === data1);
      if (mapping) {
        // For button toggles (CC 48-83 or transport), trigger on press (data2 >= 64)
        const isButton = data1 >= 48;
        if (!isButton || data2 >= 64) {
          this.onAction?.(mapping.target, data2 / 127, data1, data2);
        }
        this.onLog?.({
          timestamp: Date.now(),
          type: 'CC',
          channel,
          data1,
          data2,
          mappedAction: mapping.label,
        });
      } else {
        this.onLog?.({ timestamp: Date.now(), type: 'CC', channel, data1, data2 });
      }
      return;
    }

    // Note On (Pads 36-51 OR 49-key microtonal keyboard)
    if (command === 0x90 && data2 > 0) {
      // On Alesis VI49, pads default to MIDI channel 10 (or notes 36-51 on pad bank)
      const padMapping =
        (channel === 10 || (data1 >= 36 && data1 <= 51))
          ? this.mappings.find((m) => m.type === 'note' && m.number === data1)
          : undefined;

      if (padMapping && (channel === 10 || data1 <= 51)) {
        this.onAction?.(padMapping.target, data2 / 127, data1, data2);
        this.onLog?.({
          timestamp: Date.now(),
          type: 'PAD',
          channel,
          data1,
          data2,
          mappedAction: padMapping.label,
        });
      } else {
        // Play microtonal keyboard note on active channel
        this.onKeyboardNote?.(data1, data2 / 127);
        this.onLog?.({
          timestamp: Date.now(),
          type: 'KEY',
          channel,
          data1,
          data2,
          mappedAction: `Microtonal Note #${data1}`,
        });
      }
    }
  }
}

export const midiManager = new AlesisMidiManager();
