// 2.8.0 groundwork: checks for the Phaser map's tile walk (src/ui/phaser/walk.ts). Run: npx tsx scripts/phaserwalk.ts
import { MOVE, tilePath } from '../src/ui/phaser/walk';
import { mapSite } from '../src/ui/pixel/mapArt';

let bad = 0;
const check = (ok: boolean, what: string) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const at = (id: string) => { const [x, y] = mapSite({ id, x: 0, y: 0 }); return { x, y }; };
const T = MOVE.tile;
const cell = (p: { x: number; y: number }) => [Math.floor(p.x / T), Math.floor(p.y / T)];

const pairs: [string, string][] = [
  ['open_meadow', 'clover_field'], ['reed_bank', 'shallow_ford'], ['windy_ridge', 'sheltered_glen'],
  ['deep_pines', 'birch_edge'], ['clover_field', 'reed_bank'], ['shallow_ford', 'open_meadow'],
];
for (const diagonal of [true, false]) {
  for (const [a, b] of pairs) {
    const A = at(a); const B = at(b);
    const hops = tilePath(A, B, T, diagonal);
    const last = hops[hops.length - 1];
    check(last.x === B.x && last.y === B.y, `${a} -> ${b} (${diagonal ? 'diagonal' : 'four ways'}): ends on the place, ${hops.length} hops`);
    let prev = cell(A); let steps = true;
    for (const h of hops) {
      const c = cell(h);
      const dx = Math.abs(c[0] - prev[0]); const dy = Math.abs(c[1] - prev[1]);
      if (dx > 1 || dy > 1 || (dx + dy === 0) || (!diagonal && dx + dy > 1)) steps = false;
      prev = c;
    }
    check(steps, `${a} -> ${b} (${diagonal ? 'diagonal' : 'four ways'}): one tile per hop`);
  }
}
check(tilePath({ x: 50, y: 50 }, { x: 52, y: 51 }).length === 1, 'a walk inside one tile is a single hop to the place');
if (bad) { console.log(`${bad} failed`); process.exit(1); }
console.log('all passed');
