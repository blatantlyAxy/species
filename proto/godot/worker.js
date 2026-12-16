// Godot's web engine (index.wasm) is about 32 MB, over the 25 MiB limit for one
// Cloudflare static file. CI uploads it gzipped (index.wasm.gz, about 8 MB) and this
// Worker serves it back as index.wasm with gzip encoding, so the browser unpacks it.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.endsWith('/index.wasm')) {
      const gz = await env.ASSETS.fetch(new Request(new URL('/index.wasm.gz', url), request));
      if (!gz.ok) return gz;
      return new Response(gz.body, {
        headers: {
          'Content-Type': 'application/wasm',
          'Content-Encoding': 'gzip',
          'Cache-Control': 'public, max-age=3600',
          'X-Robots-Tag': 'noindex, nofollow',
        },
        encodeBody: 'manual',
      });
    }
    return env.ASSETS.fetch(request);
  },
};
