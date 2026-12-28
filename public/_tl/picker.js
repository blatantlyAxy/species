// The timeline picker. Lists every build, newest first, and switches versions.
// Every version runs at the same address, so before a switch the current version's save (everything it keeps in
// localStorage) is put away under __tl_save_<version>, and the chosen version's own save is brought back. Old offline
// copies (service workers and their caches) are removed too, so the new version is what loads.
(async () => {
  const $ = (id) => document.getElementById(id);
  const cookie = (name) => {
    const m = document.cookie.split('; ').find((c) => c.startsWith(name + '='));
    return m ? decodeURIComponent(m.slice(name.length + 1)) : '';
  };
  const current = cookie('tl_v');
  const list = await (await fetch('/_tl/manifest.json', { cache: 'no-store' })).json();
  const builds = list.filter((v) => v.ok);
  const newestFirst = builds.slice().reverse();

  if (current && builds.some((b) => b.label === current)) {
    $('now').hidden = false;
    $('nowLabel').textContent = current;
  }

  const SAVE = '__tl_save_';
  function stash(label) {
    const keep = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && !k.startsWith('__tl')) keep[k] = localStorage.getItem(k);
    }
    for (const k of Object.keys(keep)) localStorage.removeItem(k);
    if (label && Object.keys(keep).length) localStorage.setItem(SAVE + label, JSON.stringify(keep));
  }
  function restore(label) {
    const raw = localStorage.getItem(SAVE + label);
    if (!raw) return;
    try {
      for (const [k, v] of Object.entries(JSON.parse(raw))) localStorage.setItem(k, v);
    } catch { /* a broken stash just means a fresh save */ }
  }

  async function play(label) {
    $('busy').classList.add('on');
    if (label !== current) {
      stash(current || 'unknown');
      restore(label);
    }
    try {
      for (const r of (await navigator.serviceWorker?.getRegistrations?.()) || []) await r.unregister();
      for (const k of (await caches?.keys?.()) || []) await caches.delete(k);
    } catch { /* nothing to clear */ }
    location.href = '/timeline/switch?v=' + encodeURIComponent(label);
  }

  const major = (l) => l.split('.')[0];
  const isMajor = (l) => /^\d+\.0\.0$/.test(l) || l === builds[0]?.label;
  const fmt = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  function render(q) {
    const box = $('list');
    box.textContent = '';
    q = q.trim().toLowerCase();
    let group = null, ol = null;
    for (const v of newestFirst) {
      const hay = `${v.label} ${v.summary} ${v.note}`.toLowerCase();
      if (q && !hay.includes(q)) continue;
      if (major(v.label) !== group) {
        group = major(v.label);
        const h = document.createElement('h2');
        h.textContent = group === '0' ? 'Prototype (0.x)' : `Version ${group}`;
        ol = document.createElement('ol');
        box.append(h, ol);
      }
      const li = document.createElement('li');
      if (isMajor(v.label)) li.className = 'major';
      if (v.label === current) li.classList.add('current');
      const b = document.createElement('button');
      b.className = 'v';
      const row = document.createElement('div');
      row.className = 'row';
      const lab = document.createElement('span');
      lab.className = 'label';
      lab.textContent = v.label;
      row.append(lab);
      if (v.label === current) { const t = document.createElement('span'); t.className = 'tag cur'; t.textContent = 'playing'; row.append(t); }
      if (v.note) { const t = document.createElement('span'); t.className = 'tag'; t.textContent = v.note; row.append(t); }
      const d = document.createElement('span');
      d.className = 'date';
      d.textContent = fmt(v.date);
      row.append(d);
      const s = document.createElement('div');
      s.className = 'subj';
      s.textContent = v.summary ? v.summary.charAt(0).toUpperCase() + v.summary.slice(1) : '';
      b.append(row, s);
      b.addEventListener('click', () => play(v.label));
      li.append(b);
      ol.append(li);
    }
    if (!box.children.length) box.textContent = 'No version matches that.';
  }
  $('q').addEventListener('input', (e) => render(e.target.value));
  render('');
})();
