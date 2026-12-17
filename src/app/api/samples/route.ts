import { NextRequest, NextResponse } from 'next/server';
import type { SampleCategory, SampleItem, SampleSortKey, SampleSource } from '@/types/sampler';

const CATEGORY_KEYWORDS: Record<Exclude<SampleCategory, 'all'>, string[]> = {
  drums: ['drum', 'percussion', 'snare', 'kick', 'cymbal', 'rhythm', 'beat', 'tabla', 'gong', 'hihat', 'timpani'],
  field: ['field recording', 'nature', 'rain', 'forest', 'bird', 'ocean', 'city', 'train', 'wind', 'water', 'thunder'],
  instruments: ['piano', 'guitar', 'violin', 'cello', 'flute', 'harp', 'brass', 'saxophone', 'marimba', 'kalimba', 'organ'],
  vocals: ['vocal', 'voice', 'choir', 'singing', 'speech', 'chant', 'spoken', 'whisper', 'opera'],
  textures: ['drone', 'texture', 'synth', 'pad', 'modular', 'noise', 'metallic', 'granular', 'oscillator', 'static'],
  fx: ['sound effect', 'foley', 'sci-fi', 'radio', 'sonar', 'bell', 'chime', 'glitch', 'whoosh', 'laser', 'alarm'],
  ambient: ['ambient', 'atmosphere', 'soundscape', 'space', 'ethereal', 'meditation', 'underwater', 'cosmic'],
};

const CATEGORY_SEARCH_QUERY: Record<SampleCategory, string> = {
  all: 'sound sample recording',
  drums: 'drum percussion rhythm',
  field: 'field recording nature rain birds',
  instruments: 'piano violin flute harp guitar',
  vocals: 'choir vocal chant voice',
  textures: 'synth drone texture modular',
  fx: 'sound effect foley bell chime',
  ambient: 'ambient soundscape atmosphere space',
};

const ALLOWED_ARCHIVE_COLLECTIONS = new Set([
  '78rpm',
  'oldtimeradio',
  'nasaaudiocollection',
  'netlabels',
  'opensource_audio',
  'librivoxaudio',
  'audio_music',
  'etree',
]);

function inferCategory(text: string, fallback: Exclude<SampleCategory, 'all'> = 'textures'): Exclude<SampleCategory, 'all'> {
  const lower = text.toLowerCase();
  for (const [cat, words] of Object.entries(CATEGORY_KEYWORDS) as [Exclude<SampleCategory, 'all'>, string[]][]) {
    if (words.some((w) => lower.includes(w))) {
      return cat;
    }
  }
  return fallback;
}

function proxyUrl(rawUrl: string): string {
  return `/api/audio-proxy?url=${encodeURIComponent(rawUrl)}`;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function parseArchiveLength(lengthVal?: string): number | null {
  if (!lengthVal) return null;
  if (lengthVal.includes(':')) {
    const parts = lengthVal.split(':').map((p) => parseFloat(p));
    if (parts.some((n) => Number.isNaN(n))) return null;
    if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
    if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  const secs = parseFloat(lengthVal);
  return Number.isNaN(secs) ? null : Math.round(secs);
}

async function fetchWikimediaSamples(
  query: string,
  category: SampleCategory,
  page: number
): Promise<SampleItem[]> {
  try {
    const offset = Math.max(0, Math.min(9500, (page - 1) * 14));
    const searchTerm = `${query} filetype:audio`;
    const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      searchTerm
    )}&gsrnamespace=6&gsrlimit=16&gsroffset=${offset}&prop=imageinfo&iiprop=url|mime|size|extmetadata&format=json&origin=*`;

    const res = await fetchWithTimeout(apiUrl, {
      headers: { 'User-Agent': 'QuantumSampler/1.0 (WebAudio Research)' },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = data?.query?.pages;
    if (!pages) return [];

    const items: SampleItem[] = [];
    for (const key of Object.keys(pages)) {
      const p = pages[key];
      const info = p?.imageinfo?.[0];
      if (!info?.url) continue;
      const mime: string = info.mime || '';
      const url: string = info.url;
      if (!mime.startsWith('audio/') && !/\.(ogg|oga|mp3|wav|flac)$/i.test(url)) continue;

      const rawTitle = (p.title || 'Untitled').replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ');
      const desc = info.extmetadata?.ImageDescription?.value?.replace(/<[^>]+>/g, '') || '';
      const artist = info.extmetadata?.Artist?.value?.replace(/<[^>]+>/g, '').trim() || 'Wikimedia Contributor';
      const license = info.extmetadata?.LicenseShortName?.value || 'CC / Public Domain';
      const inferred = category !== 'all' ? category : inferCategory(`${rawTitle} ${desc}`, 'field');
      const estDuration = Math.max(1, Math.min(600, Math.round((info.size || 160000) / 14000)));

      items.push({
        id: `wm-${p.pageid}`,
        title: rawTitle.slice(0, 72),
        creator: artist.slice(0, 40),
        category: inferred,
        source: 'wikimedia',
        duration: estDuration,
        audioUrl: proxyUrl(url),
        pageUrl: info.descriptionurl,
        license,
        tags: [inferred, 'wikimedia', mime.replace('audio/', '') || 'audio'],
        isProxied: true,
      });
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchOpenverseSamples(
  query: string,
  category: SampleCategory,
  page: number,
  maxDuration: number
): Promise<SampleItem[]> {
  try {
    const safePage = Math.max(1, Math.min(50, page));
    const lengthParam = maxDuration > 0 && maxDuration <= 30 ? '&length=shortest' : maxDuration > 0 && maxDuration <= 120 ? '&length=short' : '';
    const apiUrl = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(
      query
    )}&page=${safePage}&page_size=16${lengthParam}`;
    const res = await fetchWithTimeout(apiUrl, {
      headers: {
        'User-Agent': 'QuantumSampler/1.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];

    const items: SampleItem[] = [];
    for (const r of results) {
      if (!r.url) continue;
      const title = (r.title || 'Openverse Audio').slice(0, 72);
      const tagNames: string[] = Array.isArray(r.tags)
        ? r.tags.map((t: { name?: string }) => t?.name || '').filter(Boolean)
        : [];
      const inferred =
        category !== 'all' ? category : inferCategory(`${title} ${tagNames.join(' ')} ${r.genres?.join(' ') || ''}`, 'ambient');

      items.push({
        id: `ov-${r.id}`,
        title,
        creator: (r.creator || r.source || 'Openverse').slice(0, 40),
        category: inferred,
        source: 'openverse',
        duration: r.duration ? Math.max(1, Math.round(r.duration / 1000)) : 12,
        audioUrl: proxyUrl(r.url),
        pageUrl: r.foreign_landing_url,
        license: r.license ? `CC ${String(r.license).toUpperCase()}` : 'Creative Commons',
        tags: [inferred, ...(tagNames.slice(0, 3))],
        isProxied: true,
      });
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchInternetArchiveSamples(
  query: string,
  category: SampleCategory,
  page: number,
  minDuration: number,
  maxDuration: number,
  collection?: string
): Promise<SampleItem[]> {
  try {
    const safePage = Math.max(1, Math.min(500, page));
    const colClause =
      collection && ALLOWED_ARCHIVE_COLLECTIONS.has(collection)
        ? ` AND collection:${collection}`
        : '';
    const q = `(${query})${colClause} AND mediatype:audio AND format:(VBR MP3 OR Ogg Vorbis OR WAVE)`;
    const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
      q
    )}&fl[]=identifier,title,creator,subject,collection&rows=10&page=${safePage}&output=json`;

    const res = await fetchWithTimeout(searchUrl);
    if (!res.ok) return [];
    const data = await res.json();
    const docs = data?.response?.docs || [];

    const resolved = await Promise.all(
      docs.slice(0, 8).map(async (doc: { identifier: string; title?: string; creator?: string | string[]; subject?: string | string[] }) => {
        try {
          const metaRes = await fetchWithTimeout(
            `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`,
            {},
            4200
          );
          if (!metaRes.ok) return null;
          const meta = await metaRes.json();
          const files: Array<{ name: string; format?: string; length?: string }> = meta?.result || [];
          const audioFiles = files.filter((f) => /\.(mp3|ogg|wav)$/i.test(f.name) && !f.name.includes('_64kb'));
          if (audioFiles.length === 0) return null;

          // Prefer an audio track whose length fits inside the user's [minDuration, maxDuration] window
          const matchingTrack = audioFiles.find((f) => {
            const dur = parseArchiveLength(f.length);
            if (dur === null) return false;
            if (dur < minDuration) return false;
            if (maxDuration > 0 && dur > maxDuration) return false;
            return true;
          });

          const chosen = matchingTrack || audioFiles[0];
          const duration = parseArchiveLength(chosen.length) ?? 18;
          if (duration < minDuration) return null;
          if (maxDuration > 0 && duration > maxDuration) return null;

          const title = (doc.title || doc.identifier).slice(0, 72);
          const creator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator || 'Internet Archive';
          const subjects = Array.isArray(doc.subject) ? doc.subject.join(' ') : doc.subject || '';
          const inferred = category !== 'all' ? category : inferCategory(`${title} ${subjects}`, 'textures');
          const rawUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(chosen.name)}`;

          return {
            id: `ia-${doc.identifier}-${chosen.name.slice(0, 12)}`,
            title,
            creator: String(creator).slice(0, 40),
            category: inferred,
            source: 'internet-archive' as const,
            duration,
            audioUrl: proxyUrl(rawUrl),
            pageUrl: `https://archive.org/details/${doc.identifier}`,
            license: collection ? `Archive · ${collection}` : 'Internet Archive / CC',
            tags: [inferred, collection || 'archive.org'],
            isProxied: true,
          } satisfies SampleItem;
        } catch {
          return null;
        }
      })
    );

    return resolved.filter((x): x is SampleItem => x !== null);
  } catch {
    return [];
  }
}

async function fetchLibraryOfCongressSamples(
  query: string,
  category: SampleCategory,
  page: number
): Promise<SampleItem[]> {
  try {
    const safePage = Math.max(1, Math.min(40, page));
    const url = `https://www.loc.gov/audio/?q=${encodeURIComponent(query)}&fo=json&sp=${safePage}&c=12`;
    const res = await fetchWithTimeout(url, {
      headers: {
        'User-Agent': 'QuantumSampler/1.0 (WebAudio Research)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];

    const items: SampleItem[] = [];
    for (const r of results) {
      const resources = Array.isArray(r.resources) ? r.resources : [];
      let audioLink: string | null = null;
      for (const resObj of resources) {
        if (typeof resObj?.audio === 'string' && /\.(mp3|wav|ogg)/i.test(resObj.audio)) {
          audioLink = resObj.audio;
          break;
        }
        if (typeof resObj?.url === 'string' && /\.(mp3|wav|ogg)/i.test(resObj.url)) {
          audioLink = resObj.url;
          break;
        }
      }
      if (!audioLink) continue;

      const title = String(r.title || 'Library of Congress Audio').slice(0, 72);
      const creator = Array.isArray(r.contributor) ? r.contributor[0] : r.contributor || 'Library of Congress';
      const subjects = Array.isArray(r.subject) ? r.subject.join(' ') : '';
      const inferred = category !== 'all' ? category : inferCategory(`${title} ${subjects}`, 'instruments');

      items.push({
        id: `loc-${r.id || Math.random().toString(36).slice(2, 9)}`,
        title,
        creator: String(creator).slice(0, 40),
        category: inferred,
        source: 'loc',
        duration: 24,
        audioUrl: proxyUrl(audioLink),
        pageUrl: typeof r.url === 'string' ? r.url : undefined,
        license: 'Library of Congress / Public Domain',
        tags: [inferred, 'loc.gov'],
        isProxied: true,
      });
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchFreesoundSamples(
  query: string,
  category: SampleCategory,
  page: number,
  apiKey: string,
  minDuration: number,
  maxDuration: number
): Promise<SampleItem[]> {
  if (!apiKey) return [];
  try {
    const safePage = Math.max(1, Math.min(500, page));
    const maxClause = maxDuration > 0 ? String(maxDuration) : '*';
    const filter = `duration:[${Math.max(0.1, minDuration)} TO ${maxClause}]`;
    const url = `https://freesound.org/apiv2/search/text/?query=${encodeURIComponent(
      query
    )}&filter=${encodeURIComponent(filter)}&page=${safePage}&page_size=16&fields=id,name,username,duration,previews,license,tags,url&token=${encodeURIComponent(
      apiKey
    )}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];

    return results
      .map((r: {
        id: number;
        name: string;
        username: string;
        duration: number;
        previews?: Record<string, string>;
        license?: string;
        tags?: string[];
        url?: string;
      }): SampleItem | null => {
        const preview = r.previews?.['preview-hq-mp3'] || r.previews?.['preview-hq-ogg'] || r.previews?.['preview-lq-mp3'];
        if (!preview) return null;
        const tags = Array.isArray(r.tags) ? r.tags : [];
        const inferred = category !== 'all' ? category : inferCategory(`${r.name} ${tags.join(' ')}`, 'fx');
        return {
          id: `fs-${r.id}`,
          title: r.name.slice(0, 72),
          creator: (r.username || 'Freesound').slice(0, 40),
          category: inferred,
          source: 'freesound',
          duration: Math.max(1, Math.round(r.duration || 5)),
          audioUrl: proxyUrl(preview),
          pageUrl: r.url,
          license: r.license?.includes('zero') ? 'CC0' : 'Creative Commons',
          tags: [inferred, ...tags.slice(0, 3)],
          isProxied: true,
        };
      })
      .filter((x: SampleItem | null): x is SampleItem => x !== null);
  } catch {
    return [];
  }
}

const CURATED_ARCHIVE_SAMPLES: SampleItem[] = [
  {
    id: 'wm-curated-1',
    title: 'Thunderstorm & Heavy Rain Field Recording',
    creator: 'Wikimedia Commons',
    category: 'field',
    source: 'wikimedia',
    duration: 42,
    audioUrl: proxyUrl('https://upload.wikimedia.org/wikipedia/commons/4/4e/Thunderstorm_in_the_forest.ogg'),
    pageUrl: 'https://commons.wikimedia.org/wiki/File:Thunderstorm_in_the_forest.ogg',
    license: 'CC BY-SA',
    tags: ['field', 'rain', 'thunder', 'nature'],
    isProxied: true,
  },
  {
    id: 'wm-curated-2',
    title: 'Tibetan Singing Bowl Harmonic Resonance',
    creator: 'Wikimedia Commons',
    category: 'ambient',
    source: 'wikimedia',
    duration: 28,
    audioUrl: proxyUrl('https://upload.wikimedia.org/wikipedia/commons/e/e4/Tibetan_singing_bowl.ogg'),
    pageUrl: 'https://commons.wikimedia.org/wiki/File:Tibetan_singing_bowl.ogg',
    license: 'CC BY-SA',
    tags: ['ambient', 'bowl', 'drone', 'harmonic'],
    isProxied: true,
  },
  {
    id: 'wm-curated-3',
    title: 'Grand Piano C Major Arpeggio',
    creator: 'Wikimedia Commons',
    category: 'instruments',
    source: 'wikimedia',
    duration: 8,
    audioUrl: proxyUrl('https://upload.wikimedia.org/wikipedia/commons/3/3e/Piano_arpeggio.ogg'),
    pageUrl: 'https://commons.wikimedia.org/wiki/File:Piano_arpeggio.ogg',
    license: 'CC0',
    tags: ['instruments', 'piano', 'acoustic'],
    isProxied: true,
  },
  {
    id: 'builtin-analog-pad',
    title: 'Warm Analog Tape Chord Pad (32-bit Synth)',
    creator: 'Aether Engine',
    category: 'textures',
    source: 'builtin',
    duration: 6,
    audioUrl: 'builtin://analog-pad',
    license: 'Built-in CC0',
    tags: ['textures', 'pad', 'analog', 'warm'],
  },
  {
    id: 'builtin-perc-loop',
    title: 'Metallic Polyrhythmic Percussion Kit',
    creator: 'Aether Engine',
    category: 'drums',
    source: 'builtin',
    duration: 4,
    audioUrl: 'builtin://perc-loop',
    license: 'Built-in CC0',
    tags: ['drums', 'percussion', 'metallic', 'rhythm'],
  },
  {
    id: 'builtin-glass-bell',
    title: 'FM Crystalline Harmonic Bell & Chime',
    creator: 'Aether Engine',
    category: 'instruments',
    source: 'builtin',
    duration: 5,
    audioUrl: 'builtin://glass-bell',
    license: 'Built-in CC0',
    tags: ['instruments', 'bell', 'fm', 'harmonic'],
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
    tags: ['ambient', 'drone', 'sub', 'space'],
  },
  {
    id: 'builtin-vocal-formant',
    title: 'Spectral Choir Formant Wash',
    creator: 'Aether Engine',
    category: 'vocals',
    source: 'builtin',
    duration: 6,
    audioUrl: 'builtin://vocal-formant',
    license: 'Built-in CC0',
    tags: ['vocals', 'choir', 'formant', 'ethereal'],
  },
  {
    id: 'builtin-rain-foley',
    title: 'Binaural Rain & Vinyl Crackle Field',
    creator: 'Aether Engine',
    category: 'field',
    source: 'builtin',
    duration: 6,
    audioUrl: 'builtin://rain-foley',
    license: 'Built-in CC0',
    tags: ['field', 'rain', 'crackle', 'foley'],
  },
  {
    id: 'builtin-radio-fx',
    title: 'Shortwave Telemetry & Sonar Pulses',
    creator: 'Aether Engine',
    category: 'fx',
    source: 'builtin',
    duration: 5,
    audioUrl: 'builtin://radio-fx',
    license: 'Built-in CC0',
    tags: ['fx', 'radio', 'sonar', 'glitch'],
  },
];

function sortSamples(items: SampleItem[], sortBy: SampleSortKey): SampleItem[] {
  return [...items].sort((a, b) => {
    if (sortBy === 'type') {
      return a.category.localeCompare(b.category) || a.source.localeCompare(b.source) || a.title.localeCompare(b.title);
    }
    if (sortBy === 'source') {
      return a.source.localeCompare(b.source) || a.category.localeCompare(b.category) || a.title.localeCompare(b.title);
    }
    if (sortBy === 'duration') {
      return a.duration - b.duration;
    }
    return a.title.localeCompare(b.title);
  });
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim();
  const category = (searchParams.get('type') || 'all') as SampleCategory;
  const source = (searchParams.get('source') || 'all') as SampleSource;
  const sortBy = (searchParams.get('sortBy') || 'type') as SampleSortKey;
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const minDuration = Math.max(0, parseFloat(searchParams.get('minDuration') ?? '1') || 0);
  const rawMax = searchParams.get('maxDuration');
  const maxDuration = rawMax === null ? 30 : Math.max(0, parseFloat(rawMax) || 0);
  const collection = (searchParams.get('collection') || '').trim();
  const freesoundKey = req.headers.get('x-freesound-key') || searchParams.get('freesoundKey') || '';

  const effectiveQuery = q || CATEGORY_SEARCH_QUERY[category] || 'sound';

  const tasks: Promise<SampleItem[]>[] = [];
  if (source === 'all' || source === 'wikimedia') {
    tasks.push(fetchWikimediaSamples(effectiveQuery, category, page));
  }
  if (source === 'all' || source === 'openverse') {
    tasks.push(fetchOpenverseSamples(effectiveQuery, category, page, maxDuration));
  }
  if (source === 'all' || source === 'internet-archive') {
    tasks.push(fetchInternetArchiveSamples(effectiveQuery, category, page, minDuration, maxDuration, collection));
  }
  if (source === 'all' || source === 'loc') {
    tasks.push(fetchLibraryOfCongressSamples(effectiveQuery, category, page));
  }
  if ((source === 'all' || source === 'freesound') && freesoundKey) {
    tasks.push(fetchFreesoundSamples(effectiveQuery, category, page, freesoundKey, minDuration, maxDuration));
  }

  const fetchedGroups = await Promise.all(tasks);
  let combined: SampleItem[] = fetchedGroups.flat();

  // Include matching curated / built-in items on page 1 or when remote results are sparse
  if (page === 1 || combined.length < 4) {
    const filteredCurated = CURATED_ARCHIVE_SAMPLES.filter((item) => {
      if (source !== 'all' && item.source !== source) return false;
      if (category !== 'all' && item.category !== category) return false;
      if (q && !`${item.title} ${item.tags.join(' ')} ${item.category}`.toLowerCase().includes(q.toLowerCase())) {
        return false;
      }
      return true;
    });
    const seen = new Set(combined.map((i) => i.id));
    for (const c of filteredCurated) {
      if (!seen.has(c.id)) combined.push(c);
    }
  }

  // Enforce category and sample length filter (default 1–30s; maxDuration === 0 means any length)
  if (category !== 'all') {
    combined = combined.filter((item) => item.category === category);
  }
  combined = combined.filter((item) => {
    if (item.duration < minDuration) return false;
    if (maxDuration > 0 && item.duration > maxDuration) return false;
    return true;
  });

  const sorted = sortSamples(combined, sortBy);

  return NextResponse.json({
    samples: sorted,
    total: sorted.length,
    page,
    category,
    source,
    sortBy,
    minDuration,
    maxDuration,
    collection: collection || undefined,
    freesoundEnabled: Boolean(freesoundKey),
  });
}
