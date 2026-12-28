// Mayfly timeline: one private address that plays any past version of the game.
//
// Every version is built once into site/versions/<label>/. The version you play is kept in a cookie (tl_v), and
// every request is answered from that version's folder, so each old build runs at "/" exactly as it was built.
// Switching is done from /timeline, which also keeps each version's save apart from the others.
//
// Private: nothing answers until the browser has opened /open/<key> once (it then keeps a cookie).
// Quiet: a Content-Security-Policy blocks every outside address, so old builds can't send plays to PostHog or GA,
// or logs to the live game. Search engines are told not to list anything.

const NOT_FOUND = () => new Response('Not found', { status: 404, headers: baseHeaders({ 'content-type': 'text/plain' }) });

// Only this address itself. data: and blob: cover the inlined art, sounds and canvas work.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "frame-src 'none'",
  "form-action 'self'",
].join('; ');

function baseHeaders(extra = {}) {
  return {
    'x-robots-tag': 'noindex, nofollow, noarchive',
    'cache-control': 'private, no-cache',
    'referrer-policy': 'no-referrer',
    'content-security-policy': CSP,
    ...extra,
  };
}

function cookies(req) {
  const out = {};
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const YEAR = 60 * 60 * 24 * 365;
const LABEL = /^[0-9A-Za-z.\-]{1,40}$/;

// A service worker that removes itself and its caches, served in place of every version's sw.js, so an old
// version's offline copy can never keep showing after a switch.
const KILL_SW = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
})()));`;

let manifestCache = null;
async function manifest(env, url) {
  if (manifestCache) return manifestCache;
  const r = await env.ASSETS.fetch(new Request(new URL('/_tl/manifest.json', url)));
  manifestCache = r.ok ? await r.json() : [];
  return manifestCache;
}

async function asset(env, url, path) {
  return env.ASSETS.fetch(new Request(new URL(path, url)));
}

function withHeaders(res, extra = {}) {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(baseHeaders(extra))) h.set(k, v);
  h.set('vary', 'Cookie');
  return new Response(res.body, { status: res.status, headers: h });
}

// A small "versions" button on every page of the game, so the picker is always one tap away.
class AddButton {
  constructor(label) { this.label = label; }
  element(el) {
    el.append(
      `<a href="/timeline" id="__tl_btn" title="Mayfly timeline: switch version" style="position:fixed;left:6px;bottom:6px;z-index:2147483647;` +
      `font:600 11px/1 system-ui,sans-serif;color:#fff;background:rgba(20,22,31,.72);border:1px solid rgba(255,255,255,.25);` +
      `border-radius:999px;padding:5px 8px;text-decoration:none;opacity:.6;-webkit-tap-highlight-color:transparent">` +
      `&#9201; ${this.label}</a>`,
      { html: true },
    );
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;

    if (p === '/robots.txt') {
      return new Response('User-agent: *\nDisallow: /\n', { headers: baseHeaders({ 'content-type': 'text/plain' }) });
    }

    const c = cookies(req);

    // Opening the private link once keeps the key in a cookie for a year.
    if (p.startsWith('/open/')) {
      const key = decodeURIComponent(p.slice('/open/'.length));
      if (!key || !same(await sha256(key), env.KEY_HASH)) return NOT_FOUND();
      return new Response(null, {
        status: 302,
        headers: baseHeaders({
          location: '/timeline',
          'set-cookie': `tl_key=${encodeURIComponent(key)}; Path=/; Max-Age=${YEAR}; HttpOnly; Secure; SameSite=Lax`,
        }),
      });
    }

    if (!c.tl_key || !same(await sha256(c.tl_key), env.KEY_HASH)) return NOT_FOUND();

    const list = await manifest(env, url);
    const built = list.filter((v) => v.ok);
    const newest = built.length ? built[built.length - 1].label : '';

    if (p === '/timeline' || p === '/timeline/') {
      return withHeaders(await asset(env, url, '/_tl/picker.html'), { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    }
    if (p === '/_tl/manifest.json' || p === '/_tl/picker.js') {
      return withHeaders(await asset(env, url, p));
    }

    // The picker calls this after it has put the old version's save away and brought the new one's back.
    if (p === '/timeline/switch') {
      const v = url.searchParams.get('v') || '';
      if (!LABEL.test(v) || !built.some((b) => b.label === v)) return NOT_FOUND();
      return new Response(null, {
        status: 302,
        headers: baseHeaders({
          location: '/',
          'cache-control': 'no-store',
          'set-cookie': `tl_v=${encodeURIComponent(v)}; Path=/; Max-Age=${YEAR}; Secure; SameSite=Lax`,
        }),
      });
    }

    // Old builds' log and save calls have nowhere to go here.
    if (p.startsWith('/api/') || p.startsWith('/logs')) return NOT_FOUND();

    if (/(^|\/)sw\.js$/.test(p)) {
      return new Response(KILL_SW, { headers: baseHeaders({ 'content-type': 'text/javascript', 'cache-control': 'no-store' }) });
    }

    let v = c.tl_v && LABEL.test(c.tl_v) && built.some((b) => b.label === c.tl_v) ? c.tl_v : '';
    if (!v) {
      // No version picked yet: start at the picker.
      if (p === '/' || p === '/index.html') return Response.redirect(new URL('/timeline', url).toString(), 302);
      v = newest;
    }

    const path = p === '/' ? '/index.html' : p.endsWith('/') ? p + 'index.html' : p;
    if (path.includes('..') || path.startsWith('/_tl/') || path.startsWith('/versions/')) return NOT_FOUND();
    let res = await asset(env, url, `/versions/${v}${path}`);
    // /privacy and the like are .html files in some builds
    if (res.status === 404 && !/\.[a-z0-9]+$/i.test(path)) res = await asset(env, url, `/versions/${v}${path}.html`);
    if (res.status === 404) return NOT_FOUND();

    const type = res.headers.get('content-type') || '';
    if (type.includes('text/html') && path === '/index.html') {
      res = withHeaders(res, { 'cache-control': 'no-store' });
      return new HTMLRewriter().on('body', new AddButton(v)).transform(res);
    }
    return withHeaders(res);
  },
};
