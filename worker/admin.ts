// The private page for reading players' logs, served at /logs. It holds no data itself: it asks for the key, keeps it
// in this browser tab only (sessionStorage), and fetches the list and each log with it. The server opens each log's
// sealed detail before sending it here (1.11.0); a log a player emailed or pasted can be opened with "Open a pasted log".

export const ADMIN_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Species player logs</title>
<style>
:root { color-scheme: dark; --bg: #14161f; --panel: #1d2030; --line: #2e3247; --ink: #e9ecf5; --dim: #9aa1b5; --accent: #f2c94c; --bad: #ff7a6b; --good: #8fd18f; }
* { box-sizing: border-box; min-width: 0; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 1100px; margin: 0 auto; padding: 20px 16px 48px; }
h1 { font-size: 28px; line-height: 1.1; margin: 0 0 4px; }
p { margin: 0 0 12px; }
.dim { color: var(--dim); font-size: 14px; }
form, .bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 16px 0; }
textarea { font: 13px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace; width: 100%; min-height: 120px; padding: 10px 12px; border-radius: 8px; border: 2px solid var(--line); background: #0f111a; color: var(--ink); }
details { margin: 0 0 16px; }
summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; }
input { font: inherit; font-size: 16px; padding: 10px 12px; border-radius: 8px; border: 2px solid var(--line); background: #0f111a; color: var(--ink); flex: 1 1 220px; }
input:focus, button:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
button { font: inherit; font-size: 15px; min-height: 44px; padding: 8px 16px; border-radius: 8px; border: 2px solid var(--line); background: var(--panel); color: var(--ink); cursor: pointer; }
button.primary { background: var(--accent); color: #1a1a1a; border-color: var(--accent); font-weight: 600; }
button.danger { color: var(--bad); }
.grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr); gap: 16px; }
@media (max-width: 760px) { .grid { grid-template-columns: minmax(0, 1fr); } }
ul { list-style: none; margin: 0; padding: 0; border: 2px solid var(--line); border-radius: 10px; overflow: hidden; }
li button { width: 100%; text-align: left; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; display: grid; gap: 2px; padding: 10px 12px; }
li button.on { background: #2a2a18; }
.code { font: 600 15px ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--accent); }
pre { margin: 0; white-space: pre-wrap; word-break: break-word; font: 13px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace; background: #0f111a; border: 2px solid var(--line); border-radius: 10px; padding: 14px; max-height: 75vh; overflow: auto; }
.msg { min-height: 1.5em; }
.msg.bad { color: var(--bad); }
.msg.good { color: var(--good); }
</style>
</head>
<body>
<main>
  <h1>Species player logs</h1>
  <p class="dim">Logs players chose to send from the feedback screen. Each is deleted 90 days after it arrives.</p>
  <form id="login">
    <input id="key" type="password" autocomplete="current-password" placeholder="Log reader key" aria-label="Log reader key">
    <button class="primary" type="submit">Open</button>
  </form>
  <div class="bar" id="tools" hidden>
    <input id="find" type="search" placeholder="Find a code, species or note" aria-label="Find">
    <button id="reload" type="button">Refresh</button>
    <button id="lock" type="button">Lock</button>
  </div>
  <details id="pastebox" hidden>
    <summary>Open a pasted log</summary>
    <p class="dim">Paste a log a player emailed or copied. Its sealed lines are opened here; nothing is stored.</p>
    <textarea id="paste" aria-label="Pasted log"></textarea>
    <div class="bar"><button id="openpaste" type="button" class="primary">Open it</button></div>
  </details>
  <div class="msg" id="msg" role="status"></div>
  <div class="grid" id="grid" hidden>
    <ul id="list" aria-label="Logs"></ul>
    <section>
      <div class="bar" id="acts" hidden>
        <span class="code" id="cur"></span>
        <button id="copy" type="button">Copy</button>
        <button id="save" type="button">Download</button>
        <button id="del" type="button" class="danger">Delete</button>
      </div>
      <pre id="view">Pick a log on the left.</pre>
    </section>
  </div>
</main>
<script>
{
  const $ = (id) => document.getElementById(id);
  let key = '';
  try { key = sessionStorage.getItem('species-log-key') || ''; } catch (e) {}
  let logs = [];
  let open = '';
  let openText = '';
  const say = (t, tone) => { $('msg').textContent = t; $('msg').className = 'msg ' + (tone || ''); };
  const call = async (path, opts) => {
    const res = await fetch(path, Object.assign({}, opts, { headers: { Authorization: 'Bearer ' + key }, cache: 'no-store' }));
    if (res.status === 401) { lock(); throw new Error('That key is not right.'); }
    if (!res.ok) { let m = 'Error ' + res.status; try { m = (await res.json()).error || m; } catch (e) {} throw new Error(m); }
    return res;
  };
  const when = (ms) => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const kb = (n) => (n / 1024).toFixed(1) + ' KB';
  const render = () => {
    const q = $('find').value.trim().toLowerCase();
    const shown = logs.filter((l) => !q || [l.code, l.species, l.version, l.note, l.ended].join(' ').toLowerCase().includes(q));
    const ul = $('list');
    ul.textContent = '';
    for (const l of shown) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      if (l.code === open) b.className = 'on';
      const top = document.createElement('span'); top.className = 'code'; top.textContent = l.code;
      const mid = document.createElement('span');
      mid.textContent = [l.species, l.turns + ' turns', l.ended || 'in progress', 'v' + l.version].join(' · ');
      const low = document.createElement('span'); low.className = 'dim';
      low.textContent = when(l.created) + ' · ' + kb(l.size) + (l.note ? ' · ' + l.note : '');
      b.append(top, mid, low);
      b.addEventListener('click', () => show(l.code));
      li.append(b);
      ul.append(li);
    }
    if (!shown.length) { const li = document.createElement('li'); li.className = 'dim'; li.style.padding = '12px'; li.textContent = logs.length ? 'Nothing matches.' : 'No logs yet.'; ul.append(li); }
  };
  const load = async () => {
    say('Loading...');
    try {
      logs = (await (await call('/api/logs')).json()).logs || [];
      $('login').hidden = true; $('tools').hidden = false; $('grid').hidden = false; $('pastebox').hidden = false;
      say(logs.length + ' log' + (logs.length === 1 ? '' : 's') + '.', 'good');
      render();
    } catch (e) { say(e.message, 'bad'); }
  };
  const show = async (code) => {
    open = code; render();
    $('view').textContent = 'Loading ' + code + '...';
    try {
      openText = await (await call('/api/logs/' + code)).text();
      $('view').textContent = openText;
      $('cur').textContent = code; $('acts').hidden = false; $('del').hidden = false;
    } catch (e) { $('view').textContent = e.message; }
  };
  const lock = () => {
    key = ''; try { sessionStorage.removeItem('species-log-key'); } catch (e) {}
    logs = []; open = ''; openText = '';
    $('login').hidden = false; $('tools').hidden = true; $('grid').hidden = true; $('acts').hidden = true; $('pastebox').hidden = true;
    $('paste').value = '';
    $('view').textContent = 'Pick a log on the left.';
  };
  $('login').addEventListener('submit', (e) => {
    e.preventDefault();
    key = $('key').value.trim();
    $('key').value = '';
    try { sessionStorage.setItem('species-log-key', key); } catch (err) {}
    load();
  });
  $('openpaste').addEventListener('click', async () => {
    const text = $('paste').value;
    if (!text.trim()) { say('Paste a log first.', 'bad'); return; }
    try {
      openText = await (await call('/api/logs/open', { method: 'POST', body: text })).text();
      open = 'pasted'; render();
      $('view').textContent = openText;
      $('cur').textContent = 'Pasted log'; $('acts').hidden = false; $('del').hidden = true;
      say('Opened the pasted log.', 'good');
    } catch (e) { say(e.message, 'bad'); }
  });
  $('find').addEventListener('input', render);
  $('reload').addEventListener('click', load);
  $('lock').addEventListener('click', () => { lock(); say('Locked.'); });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(openText); say('Copied ' + open + '.', 'good'); } catch (e) { say('Could not copy. Select the text instead.', 'bad'); }
  });
  $('save').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([openText], { type: 'text/plain' }));
    a.download = 'species-log-' + open + '.txt';
    document.body.append(a); a.click(); a.remove();
  });
  $('del').addEventListener('click', async () => {
    if ($('del').dataset.armed !== open) { $('del').dataset.armed = open; $('del').textContent = 'Tap again to delete'; return; }
    try {
      await call('/api/logs/' + open, { method: 'DELETE' });
      logs = logs.filter((l) => l.code !== open);
      say('Deleted ' + open + '.', 'good');
      open = ''; openText = ''; $('acts').hidden = true; $('view').textContent = 'Pick a log on the left.';
      render();
    } catch (e) { say(e.message, 'bad'); }
    $('del').dataset.armed = ''; $('del').textContent = 'Delete';
  });
  if (key) load();
}
</script>
</body>
</html>
`;
