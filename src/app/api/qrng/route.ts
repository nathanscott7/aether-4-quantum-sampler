import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import type { QuantumAnomalyType, QuantumOracleResult, QuantumPoint, SampleCategory, SampleSource } from '@/types/sampler';

const CATEGORIES: Exclude<SampleCategory, 'all'>[] = [
  'drums',
  'field',
  'instruments',
  'vocals',
  'textures',
  'fx',
  'ambient',
];

const SOURCES: Exclude<SampleSource, 'all' | 'local' | 'builtin'>[] = [
  'internet-archive',
  'wikimedia',
  'openverse',
  'loc',
];

const ARCHIVE_COLLECTIONS = [
  '78rpm',
  'oldtimeradio',
  'nasaaudiocollection',
  'netlabels',
  'opensource_audio',
  'librivoxaudio',
  'audio_music',
  'etree',
];

async function fetchQuantumBytes(count: number): Promise<{ bytes: Uint8Array; source: string }> {
  // 1. Try ANU Quantum Random Numbers API (vacuum fluctuations in Australian National University lab)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`https://qrng.anu.edu.au/API/jsonI.php?length=${Math.min(1024, count)}&type=uint8`, {
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      if (json?.success && Array.isArray(json.data) && json.data.length >= count) {
        return {
          bytes: Uint8Array.from(json.data.slice(0, count)),
          source: 'ANU Quantum Vacuum Fluctuations (qrng.anu.edu.au)',
        };
      }
    }
  } catch {
    // Fallback to next quantum source
  }

  // 2. Try LFDR Quantum RNG (photonic quantum random numbers)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`https://lfdr.de/qrng_api/qrng?length=${Math.min(512, count)}&format=HEX`, {
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      if (typeof json?.qrn === 'string' && json.qrn.length >= count * 2) {
        const buf = Buffer.from(json.qrn.slice(0, count * 2), 'hex');
        return {
          bytes: new Uint8Array(buf),
          source: 'LFDR Photonic Quantum RNG (lfdr.de)',
        };
      }
    }
  } catch {
    // Fallback to next source
  }

  // 3. Try NIST Randomness Beacon v2 (quantum-entangled / hardware entropy pulse)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch('https://beacon.nist.gov/beacon/2.0/pulse/last', {
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      const seedHex: string | undefined = json?.pulse?.outputValue;
      if (seedHex) {
        // Expand pulse deterministically with HKDF/SHA-512 rounds mixed with local nanosecond jitter
        const out = new Uint8Array(count);
        let offset = 0;
        let round = 0;
        while (offset < count) {
          const hash = crypto
            .createHash('sha512')
            .update(seedHex)
            .update(Buffer.from(String(round++)))
            .update(crypto.randomBytes(16))
            .digest();
          const slice = hash.subarray(0, Math.min(hash.length, count - offset));
          out.set(slice, offset);
          offset += slice.length;
        }
        return {
          bytes: out,
          source: 'NIST Randomness Beacon v2 (beacon.nist.gov)',
        };
      }
    }
  } catch {
    // Final fallback
  }

  // 4. Local OS CSPRNG fallback (still cryptographically unpredictable)
  return {
    bytes: new Uint8Array(crypto.randomBytes(count)),
    source: 'OS Hardware Entropy CSPRNG (Quantum APIs unreachable)',
  };
}

function computeRandonauticaField(
  bytes: Uint8Array,
  anomalyType: QuantumAnomalyType
): {
  points: QuantumPoint[];
  center: QuantumPoint;
  resolvedType: 'attractor' | 'void' | 'chaos';
  zScore: number;
  power: number;
  radius: number;
} {
  // Generate 200 2D quantum points (x, y) in [0, 1]^2 from pairs of 16-bit values
  const numPoints = Math.min(200, Math.floor(bytes.length / 4));
  const points: QuantumPoint[] = [];
  for (let i = 0; i < numPoints; i++) {
    const xRaw = (bytes[i * 4] << 8) | bytes[i * 4 + 1];
    const yRaw = (bytes[i * 4 + 2] << 8) | bytes[i * 4 + 3];
    points.push({
      x: xRaw / 65535,
      y: yRaw / 65535,
    });
  }

  // Evaluate kernel density across a 16x16 grid to locate highest-density Attractor and lowest-density Void
  const gridSize = 16;
  const radius = 0.14;
  const expectedCount = numPoints * Math.PI * radius * radius;
  const stdDev = Math.sqrt(Math.max(1, expectedCount * (1 - Math.PI * radius * radius)));

  let maxDensity = -1;
  let maxCell: QuantumPoint = { x: 0.5, y: 0.5 };
  let minDensity = Infinity;
  let minCell: QuantumPoint = { x: 0.5, y: 0.5 };

  for (let gx = 1; gx < gridSize - 1; gx++) {
    for (let gy = 1; gy < gridSize - 1; gy++) {
      const cx = (gx + 0.5) / gridSize;
      const cy = (gy + 0.5) / gridSize;
      let count = 0;
      for (const p of points) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        if (dx * dx + dy * dy <= radius * radius) count++;
      }
      if (count > maxDensity) {
        maxDensity = count;
        maxCell = { x: cx, y: cy };
      }
      if (count < minDensity) {
        minDensity = count;
        minCell = { x: cx, y: cy };
      }
    }
  }

  const attractorZ = (maxDensity - expectedCount) / stdDev;
  const voidZ = (expectedCount - minDensity) / stdDev;

  if (anomalyType === 'chaos') {
    const pick = points[0] || { x: 0.5, y: 0.5 };
    return {
      points,
      center: pick,
      resolvedType: 'chaos',
      zScore: Number((Math.abs(attractorZ - voidZ) + 1.1).toFixed(2)),
      power: Number((1 + Math.random() * 2.5).toFixed(2)),
      radius: 0.08,
    };
  }

  let resolvedType: 'attractor' | 'void' = 'attractor';
  if (anomalyType === 'void') {
    resolvedType = 'void';
  } else if (anomalyType === 'anomaly') {
    resolvedType = voidZ > attractorZ ? 'void' : 'attractor';
  }

  const center = resolvedType === 'attractor' ? maxCell : minCell;
  const zScore = Number((resolvedType === 'attractor' ? attractorZ : -voidZ).toFixed(2));
  const power = Number(Math.max(1.05, (Math.abs(zScore) * 1.45 + 0.8)).toFixed(2));

  return {
    points,
    center,
    resolvedType,
    zScore,
    power,
    radius,
  };
}

async function handleQuantumRequest(
  intentionRaw: string,
  anomalyRaw: string,
  includeFreesound: boolean
) {
  const intention = intentionRaw.trim().slice(0, 200);
  const anomalyType: QuantumAnomalyType =
    anomalyRaw === 'void' || anomalyRaw === 'anomaly' || anomalyRaw === 'chaos'
      ? anomalyRaw
      : 'attractor';

  // Fetch 800 true quantum bytes (200 2D points * 4 bytes)
  const { bytes, source } = await fetchQuantumBytes(800);
  const field = computeRandonauticaField(bytes, anomalyType);

  // Map the collapsed anomaly coordinates (x, y) into the deep sample archive space
  const availableSources = includeFreesound ? [...SOURCES, 'freesound' as const] : SOURCES;
  const catIdx = Math.min(CATEGORIES.length - 1, Math.floor(field.center.x * CATEGORIES.length));
  const srcIdx = Math.min(availableSources.length - 1, Math.floor(field.center.y * availableSources.length));
  const selectedSource = availableSources[srcIdx];

  const tailByte0 = bytes[bytes.length - 3] ?? 0;
  const tailByte1 = bytes[bytes.length - 2] ?? 0;
  const tailByte2 = bytes[bytes.length - 1] ?? 0;

  const maxDepthBySource: Record<typeof selectedSource, number> = {
    'internet-archive': 180,
    wikimedia: 120,
    openverse: 35,
    loc: 25,
    freesound: 250,
  };
  const maxDepth = maxDepthBySource[selectedSource] || 30;
  const pageOffset = (((tailByte0 << 8) | tailByte1) % maxDepth) + 1;
  const itemIndex = tailByte2 % 14;
  const archiveCollection =
    selectedSource === 'internet-archive'
      ? ARCHIVE_COLLECTIONS[tailByte0 % ARCHIVE_COLLECTIONS.length]
      : undefined;

  const entropyHex = Buffer.from(bytes.subarray(0, 16)).toString('hex').toUpperCase();

  const result: QuantumOracleResult = {
    intention: intention || 'Open synchronicity',
    anomalyType,
    resolvedType: field.resolvedType,
    entropySource: source,
    entropyHex,
    zScore: field.zScore,
    power: field.power,
    radius: field.radius,
    center: field.center,
    points: field.points,
    selectedCategory: CATEGORIES[catIdx],
    selectedSource,
    archiveCollection,
    pageOffset,
    itemIndex,
    timestamp: new Date().toISOString(),
  };

  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    return await handleQuantumRequest(
      searchParams.get('intention') || '',
      searchParams.get('anomalyType') || 'attractor',
      searchParams.get('includeFreesound') === 'true'
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'QRNG calculation failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    return await handleQuantumRequest(
      typeof body.intention === 'string' ? body.intention : '',
      typeof body.anomalyType === 'string' ? body.anomalyType : 'attractor',
      Boolean(body.includeFreesound)
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'QRNG calculation failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
