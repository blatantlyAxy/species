// 2.8.0: PostHog through the game's own address (/m/), so ad blockers that hide posthog.com don't hide players.
// Kept apart from index.ts so the node tests can load it.

/** 2.8.0: hand a /m/ request to PostHog and its answer back, unchanged but for cookies, which neither side needs. */
export async function toPostHog(req: Request, url: URL): Promise<Response> {
  const rest = url.pathname.slice(PH_PATH.length);
  const host = rest.startsWith('/static/') ? PH_ASSETS : PH_API;
  const target = new URL(rest + url.search, `https://${host}`);
  const headers = new Headers(req.headers);
  headers.delete('cookie');
  headers.set('host', host);
  // PostHog places a player by country from the address, as it did when the game called it directly
  const ip = req.headers.get('cf-connecting-ip');
  if (ip) headers.set('x-forwarded-for', ip);
  const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer();
  const res = await fetch(target.toString(), { method: req.method, headers, body, redirect: 'manual' });
  const out = new Headers(res.headers);
  out.delete('set-cookie');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
}

export const PH_PATH = '/m';
export const PH_API = 'us.i.posthog.com';
export const PH_ASSETS = 'us-assets.i.posthog.com';

