/**
 * Same-origin proxy to the API: the browser talks to /api/v1/* on the web origin, so the
 * session cookie is first-party. Bodies and responses are streamed (video range requests
 * included), and the API address is read at runtime (API_INTERNAL_URL).
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const API = () => process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
const HOP = new Set([
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
  'content-encoding',
]);

async function proxy(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const incoming = new URL(req.url);
  const target = `${API()}/v1/${path.map(encodeURIComponent).join('/')}${incoming.search}`;

  const headers = new Headers();
  req.headers.forEach((v, k) => {
    if (!HOP.has(k)) headers.set(k, v);
  });
  headers.set('x-forwarded-host', incoming.host);
  headers.set('x-forwarded-proto', incoming.protocol.replace(':', ''));
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) headers.set('x-forwarded-for', fwd);

  const hasBody = !['GET', 'HEAD'].includes(req.method);
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: req.method,
      headers,
      body: hasBody ? req.body : undefined,
      redirect: 'manual',
      // Node needs this to stream a request body.
      ...(hasBody ? { duplex: 'half' } : {}),
      signal: req.signal,
    } as RequestInit);
  } catch {
    return Response.json({ message: 'The server is not reachable right now' }, { status: 502 });
  }

  const out = new Headers();
  upstream.headers.forEach((v, k) => {
    if (!HOP.has(k) && k !== 'set-cookie') out.set(k, v);
  });
  for (const c of upstream.headers.getSetCookie()) out.append('set-cookie', c);
  const len = upstream.headers.get('content-length');
  // fetch() already decoded any compression, so only pass the length for identity bodies.
  if (len && !upstream.headers.get('content-encoding')) out.set('content-length', len);
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: out,
  });
}

export {
  proxy as DELETE,
  proxy as GET,
  proxy as HEAD,
  proxy as PATCH,
  proxy as POST,
  proxy as PUT,
};
