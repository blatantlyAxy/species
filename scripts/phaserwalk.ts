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

// 2.8.0 groundwork: the tile scene's field
import { FIELD, OPEN, besideOf, coverTiles, exitTiles, findWay, foodTiles, makeField, steps } from '../src/ui/phaser/field';
{
  let fails = 0;
  const check = (ok: boolean, what: string) => { if (!ok) { fails++; console.error('FAIL', what); } };
  for (const biome of ['meadow', 'forest', 'river', 'highlands'] as const) {
    for (const place of ['meadow', 'wood', 'stream', 'ridge', 'thicket']) {
      const f = makeField(place, biome);
      const again = makeField(place, biome);
      check(f.ground.join() === again.ground.join(), `${biome}/${place}: same layout every time`);
      check(f.ground[f.start] === OPEN, `${biome}/${place}: you start on open ground`);
      check(f.reach.size > 40, `${biome}/${place}: room to move (${f.reach.size} tiles)`);
      // the ways out: one edge tile each, on its own side, reachable, never two side by side
      const ways = [{ id: 'east', dx: 5, dy: 0 }, { id: 'north', dx: 0, dy: -4 }, { id: 'west', dx: -6, dy: 1 }, { id: 'south', dx: 1, dy: 5 }];
      const exits = exitTiles(f, ways);
      check(exits.size === ways.length, `${biome}/${place}: every place next door has a way out`);
      const ex = [...exits.values()];
      check(new Set(ex).size === ex.length && ex.every((t) => f.reach.has(t)), `${biome}/${place}: ways out are apart and reachable`);
      check(ex.every((a) => ex.every((b) => a === b || steps(f, a, b) > 1)), `${biome}/${place}: ways out never side by side`);
      const e = exits.get('east')!; const w = exits.get('west')!;
      check(e % f.cols > w % f.cols, `${biome}/${place}: east is right of west`);
      const cover = coverTiles(f);
      check(cover.every((t) => besideOf(f, t).length > 0), `${biome}/${place}: cover has room beside it`);
      if (biome !== 'river') check(cover.length >= 3, `${biome}/${place}: cover to hide by (${cover.length})`);
      const foods = ['grass', 'clover', 'acorns', 'bark'];
      const placed = foodTiles(f, foods, new Set(), ex);
      check(foods.every((id) => placed.get(id)!.every((t) => !ex.includes(t))), `${biome}/${place}: no food on a way out`);
      const all = foods.flatMap((id) => placed.get(id) ?? []);
      check(all.length === foods.length * FIELD.foodTiles, `${biome}/${place}: every food grows`);
      check(new Set(all).size === all.length, `${biome}/${place}: one food per tile`);
      for (const id of foods) {
        const tiles = placed.get(id)!;
        const way = findWay(f, f.start, tiles);
        check(!!way && way.length >= FIELD.foodNear, `${biome}/${place}: a way to ${id}`);
        let at = f.start;
        for (const t of way ?? []) { check(steps(f, at, t) === 1 && f.ground[t] === OPEN, `${biome}/${place}: one open tile per hop`); at = t; }
        check(tiles.includes(at), `${biome}/${place}: the walk ends on the ${id}`);
        // graze it: the food moves to another tile, and the others stay put
        const after = foodTiles(f, foods, new Set([at]), ex);
        check(!after.get(id)!.includes(at) && after.get(id)!.length === FIELD.foodTiles, `${biome}/${place}: ${id} regrows elsewhere`);
      }
    }
  }
  if (fails) { console.error(`${fails} field checks failed`); process.exit(1); }
  console.log('Tile scene field: all checks passed');
}
