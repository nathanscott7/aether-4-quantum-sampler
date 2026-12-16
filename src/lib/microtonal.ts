import type { MicrotonalScale } from '@/types/sampler';

function edoCents(steps: number, periodCents = 1200): number[] {
  const out: number[] = [];
  for (let i = 1; i <= steps; i++) {
    out.push(Number(((periodCents * i) / steps).toFixed(3)));
  }
  return out;
}

function ratioToCents(num: number, den: number): number {
  return Number((1200 * Math.log2(num / den)).toFixed(3));
}

export const BUILTIN_SCALES: MicrotonalScale[] = [
  {
    id: '12-tet',
    name: '12-TET Standard',
    description: '12-tone equal temperament (100¢ steps)',
    cents: edoCents(12),
    source: 'preset',
  },
  {
    id: '19-tet',
    name: '19-TET Meantone',
    description: '19 equal divisions of the octave (63.16¢) — sweeter thirds',
    cents: edoCents(19),
    source: 'preset',
  },
  {
    id: '24-tet',
    name: '24-TET Quarter-Tone',
    description: '24 equal divisions of the octave (50¢ quarter-tones)',
    cents: edoCents(24),
    source: 'preset',
  },
  {
    id: '31-tet',
    name: '31-TET Huygens',
    description: '31-tone equal temperament — near-just 5-limit & 7-limit intervals',
    cents: edoCents(31),
    source: 'preset',
  },
  {
    id: 'just-5-limit',
    name: '5-Limit Just Intonation',
    description: 'Pure harmonic ratios: 1/1, 9/8, 5/4, 4/3, 3/2, 5/3, 15/8, 2/1',
    cents: [
      ratioToCents(9, 8),
      ratioToCents(5, 4),
      ratioToCents(4, 3),
      ratioToCents(3, 2),
      ratioToCents(5, 3),
      ratioToCents(15, 8),
      1200,
    ],
    source: 'preset',
  },
  {
    id: 'bohlen-pierce',
    name: 'Bohlen-Pierce (13-ED3)',
    description: '13 equal divisions of the 3:1 tritave (1901.96¢ period)',
    cents: edoCents(13, 1901.955),
    source: 'preset',
  },
  {
    id: 'slendro',
    name: 'Javanese Slendro',
    description: '5-tone Javanese gamelan tuning (~240¢ shimmering intervals)',
    cents: [232, 474, 718, 956, 1200],
    source: 'preset',
  },
  {
    id: 'pelog',
    name: 'Balinese Pelog',
    description: '7-tone Balinese gamelan asymmetric scale',
    cents: [120, 270, 540, 670, 785, 950, 1200],
    source: 'preset',
  },
  {
    id: 'maqam-hijaz',
    name: 'Maqam Hijaz',
    description: 'Arabic maqam with neutral/augmented 2nd microtones',
    cents: [112, 386, 498, 702, 814, 1018, 1200],
    source: 'preset',
  },
  {
    id: 'pythagorean',
    name: 'Pythagorean 3-Limit',
    description: 'Stacked pure 3:2 fifths',
    cents: [
      ratioToCents(256, 243),
      ratioToCents(9, 8),
      ratioToCents(32, 27),
      ratioToCents(81, 64),
      ratioToCents(4, 3),
      ratioToCents(729, 512),
      ratioToCents(3, 2),
      ratioToCents(128, 81),
      ratioToCents(27, 16),
      ratioToCents(16, 9),
      ratioToCents(243, 128),
      1200,
    ],
    source: 'preset',
  },
];

/**
 * Parse a standard Scala (.scl) tuning file into a MicrotonalScale.
 */
export function parseScalaScl(content: string, filename = 'custom.scl'): MicrotonalScale {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('!'));

  if (lines.length < 3) {
    throw new Error('Invalid Scala (.scl) file: too few lines');
  }

  const description = lines[0] || filename.replace(/\.scl$/i, '');
  const declaredCount = parseInt(lines[1], 10);
  if (Number.isNaN(declaredCount) || declaredCount <= 0) {
    throw new Error('Invalid Scala (.scl) file: invalid note count');
  }

  const cents: number[] = [];
  for (let i = 2; i < lines.length && cents.length < declaredCount; i++) {
    const token = lines[i].split(/\s+/)[0];
    if (!token) continue;
    if (token.includes('.')) {
      const val = parseFloat(token);
      if (!Number.isNaN(val)) cents.push(Number(val.toFixed(3)));
    } else if (token.includes('/')) {
      const [nStr, dStr] = token.split('/');
      const n = parseFloat(nStr);
      const d = parseFloat(dStr);
      if (n > 0 && d > 0) {
        cents.push(ratioToCents(n, d));
      }
    } else {
      const n = parseFloat(token);
      if (n > 0) cents.push(ratioToCents(n, 1));
    }
  }

  if (cents.length === 0) {
    throw new Error('No valid intervals found in Scala file');
  }

  return {
    id: `scl-${Date.now()}`,
    name: filename.replace(/\.scl$/i, ''),
    description,
    cents,
    source: 'scala',
  };
}

/**
 * Convert a scale degree (can be negative or > scale length) to cents offset from root.
 */
export function degreeToCents(degree: number, scale: MicrotonalScale): number {
  const n = scale.cents.length;
  if (n === 0) return degree * 100;
  const period = scale.cents[n - 1] || 1200;

  const wholeDeg = Math.round(degree);
  const octaves = Math.floor(wholeDeg / n);
  let stepInOctave = wholeDeg % n;
  if (stepInOctave < 0) stepInOctave += n;

  const stepCents = stepInOctave === 0 ? 0 : scale.cents[stepInOctave - 1];
  return octaves * period + stepCents;
}

/**
 * Convert a scale degree offset into a granular playback rate multiplier.
 */
export function degreeToPlaybackRatio(degree: number, scale: MicrotonalScale): number {
  const cents = degreeToCents(degree, scale);
  return Math.pow(2, cents / 1200);
}

/**
 * Convert a MIDI note number into a playback ratio relative to reference note (default C4 = 60).
 */
export function midiNoteToPlaybackRatio(
  midiNote: number,
  scale: MicrotonalScale,
  rootMidiNote = 60,
  rootFreqHz = 440
): number {
  const degreeOffset = midiNote - rootMidiNote;
  const cents = degreeToCents(degreeOffset, scale);
  const a4Trim = rootFreqHz / 440;
  return Math.pow(2, cents / 1200) * a4Trim;
}

/**
 * Convert a scale degree to absolute frequency in Hz (relative to C4 derived from A4 reference).
 */
export function degreeToHz(degree: number, scale: MicrotonalScale, a4Hz = 440): number {
  const c4Hz = a4Hz * Math.pow(2, -9 / 12);
  return c4Hz * degreeToPlaybackRatio(degree, scale);
}
