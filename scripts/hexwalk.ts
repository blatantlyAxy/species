// Checks for the hex board demo's rules (src/ui/phaser/hexWorld.ts). Run: npx tsx scripts/hexwalk.ts
import { around, bitesLeft, canStep, choose, closeScene, dist, eat, newHexLife, neighbours, rest, step, terrainOf, type HexState } from '../src/ui/phaser/hexWorld';

let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };

for (const seed of [1, 42, 777, 123456]) {
  let s: HexState = newHexLife(seed);
  ok(around(s.at, 2).length === 19, `seed ${seed}: two rings hold 19 hexes`);
  ok(terrainOf(s.at, seed) === 'meadow', `seed ${seed}: you start on a meadow`);
  ok(neighbours(s.at).every((h) => dist(h, s.at) === 1), `seed ${seed}: neighbours are one step`);
  ok(!!canStep(s, { q: 2, r: 0 }), `seed ${seed}: cannot jump two hexes`);
  const before = bitesLeft(s, s.at);
  const fed = eat(s);
  ok(before === 0 || bitesLeft(fed, s.at) === before - 1, `seed ${seed}: eating takes one bite`);
  // a random life: never stuck, meters stay in range, it ends by turn 30
  let n = 0;
  const seen = new Set<string>();
  while (!s.ended && n++ < 80) {
    if (s.encounter) {
      seen.add(s.encounter.kind);
      if (s.encounter.kind === 'birth') ok(s.fawn === 1 && s.turn >= 4 && s.turn <= 6, `seed ${seed}: the fawn is born around turn 4 (${s.turn})`);
      if (s.encounter.kind === 'leave') ok(s.fawn === 0 && s.turn >= 18 && s.turn <= 20, `seed ${seed}: the fawn leaves around turn 18 (${s.turn})`);
      ok(!!canStep(s, neighbours(s.at)[0]), `seed ${seed}: no stepping while a scene is open`);
      s = choose(s, s.encounter.choices[0].id);
      if (s.encounter) { ok(!!s.encounter.done || s.encounter.choices.length === 1, `seed ${seed}: a choice ends the scene`); s = closeScene(s); }
      continue;
    }
    const nb = neighbours(s.at).filter((h) => !canStep(s, h));
    if (bitesLeft(s, s.at) > 0 && s.meters.food < 70) s = eat(s);
    else if (s.meters.energy < 20 || !nb.length) s = rest(s);
    else s = step(s, nb[(s.turn * 7) % nb.length]);
    if (Object.values(s.meters).some((v) => v < 0 || v > 100)) break;
  }
  ok(s.ended === 'killed' || (seen.has('birth') && seen.has('leave') && seen.has('stag')), `seed ${seed}: birth, leaving and the rut all came (${[...seen].join(', ')})`);
  ok(!!s.ended, `seed ${seed}: the life ends (${s.ended}, turn ${s.turn}, health ${s.meters.health})`);
  ok(Object.values(s.meters).every((v) => v >= 0 && v <= 100), `seed ${seed}: meters stay 0 to 100`);
}
if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log('Hex board demo: all checks passed');
