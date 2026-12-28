// Turn build-all.sh's results (label, commit, date, note, summary, ok) into the picker's manifest.json,
// oldest first: by version number, then by date for two builds of one version (2.8.0's hex board, then free roam).
// When the game's CHANGELOG.md (optional second argument) has a section for a version, its summary is taken from
// there: the bold leads of the section's first bullets, which read better than release commit subjects.
import { readFileSync, existsSync } from 'node:fs';
const rows = readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean).map((l) => {
  const [label, commit, date, note, summary, ok] = l.split('\t');
  return { label, commit: commit.slice(0, 7), date, note: note === "-" ? "" : note, summary: summary === "-" ? "" : summary, ok: ok === "true" };
});

const changes = {};
if (process.argv[3] && existsSync(process.argv[3])) {
  let cur = null;
  for (const line of readFileSync(process.argv[3], 'utf8').split('\n')) {
    const h = line.match(/^## (\d+\.\d+\.\d+)\b/);
    if (h) { cur = changes[h[1]] ??= []; continue; }
    if (line.startsWith('## ')) { cur = null; continue; }
    if (cur && cur.length < 3 && line.trim()) cur.push(line.trim());
  }
}
const plain = (s) => s.replace(/^[-*]\s+/, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').trim();
function fromChangelog(v) {
  const lines = changes[v];
  if (!lines?.length) return '';
  const leads = lines.map((l) => l.match(/^[-*]\s+\*\*(.+?)\*\*/)?.[1]).filter(Boolean).slice(0, 2)
    .map((s) => plain(s).replace(/[.:]$/, ''));
  let out = leads.length ? leads.join(' · ') : plain(lines[0]).split(/(?<=\.)\s/)[0];
  if (out.length > 160) out = out.slice(0, 157).replace(/\s\S*$/, '') + '…';
  return out;
}
// Lines that say nothing about the version itself
const bland = (s) => /commit history|project hub|^(on|for) the test copy\.?$|^version [0-9.]+( for the test copy)?$/i.test(s.trim());
for (const r of rows) {
  if (!r.note) { const c = fromChangelog(r.label); if (c && !bland(c)) r.summary = c; }
  if (bland(r.summary)) r.summary = '';
}

const num = (l) => l.split('-')[0].split('.').map(Number);
rows.sort((a, b) => {
  const x = num(a.label), y = num(b.label);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
});
process.stdout.write(JSON.stringify(rows, null, 1) + '\n');
