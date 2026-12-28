// Turn build-all.sh's results (label, commit, date, note, summary, ok) into the picker's manifest.json,
// oldest first: by version number, then by date for two builds of one version (2.8.0's hex board, then free roam).
import { readFileSync } from 'node:fs';
const rows = readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean).map((l) => {
  const [label, commit, date, note, summary, ok] = l.split('\t');
  return { label, commit: commit.slice(0, 7), date, note, summary, ok: ok === 'true' };
});
const num = (l) => l.split('-')[0].split('.').map(Number);
rows.sort((a, b) => {
  const x = num(a.label), y = num(b.label);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
});
process.stdout.write(JSON.stringify(rows, null, 1) + '\n');
