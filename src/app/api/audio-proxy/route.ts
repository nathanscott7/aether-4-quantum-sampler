import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_HOST_PATTERNS = [
  /^archive\.org$/i,
  /\.archive\.org$/i,
  /^upload\.wikimedia\.org$/i,
  /^commons\.wikimedia\.org$/i,
  /^cdn\.freesound\.org$/i,
  /^freesound\.org$/i,
  /^api\.openverse\.org$/i,
  /\.openverse\.org$/i,
  /\.jamendo\.com$/i,
  /^mp3d\.jamendo\.com$/i,
  /^prod-1\.storage\.jamendo\.com$/i,
  /^loc\.gov$/i,
  /\.loc\.gov$/i,
];

function isAllowedHost(hostname: string): boolean {
  return ALLOWED_HOST_PATTERNS.some((pattern) => pattern.test(hostname));
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get('url');
  if (!rawUrl) {
    return NextResponse.json({ error: 'Missing url parameter' }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: 'Invalid URL' }, { status: 400 });
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return NextResponse.json({ error: 'Unsupported protocol' }, { status: 400 });
  }

  if (!isAllowedHost(parsed.hostname)) {
    return NextResponse.json({ error: `Host not allowed: ${parsed.hostname}` }, { status: 403 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const upstream = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'QuantumSampler/1.0 (WebAudio Proxy)',
      },
      redirect: 'follow',
      signal: controller.signal,
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream audio fetch failed (${upstream.status})` },
        { status: upstream.status }
      );
    }

    const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
    const arrayBuffer = await upstream.arrayBuffer();

    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Audio proxy error';
    return NextResponse.json({ error: message }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }
}
