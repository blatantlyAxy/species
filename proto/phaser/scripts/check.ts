// Quick checks of the side app's movement rules, run with `npm test`. No browser needed.
import assert from 'node:assert/strict';
import {
  REST_GAIN, STEPS_PER_TURN, TURN_DRAIN, eat, eatPreview, endTurn, newMeadow, planTo, rest, seasonOf, stepTo, tileAt,
} from '../src/rules';
import { SEASON_LEN } from '../../../src/engine';

let passed = 0;
function check(name: string, f: () => void) { f(); passed++; console.log(`ok  ${name}`); }

check('a deer gets 5 steps a turn from Mobility 6', () => assert.equal(STEPS_PER_TURN, 5));
check('each turn costs Energy and Food from Mayfly drain', () => { assert.ok(TURN_DRAIN.energy > 0); assert.ok(TURN_DRAIN.food > 0); });

check('tall brush costs 2 a step', () => {
  const s = newMeadow();
  assert.equal(planTo(s, { x: 8, y: 9 })!.energy, 1 + 2 + 2);
});

check('a short walk on grass costs 1 Energy a step and stays in this turn', () => {
  const s = newMeadow();
  const plan = planTo(s, { x: 8, y: 8 })!;
  assert.equal(plan.steps.length, 4);
  assert.equal(plan.energy, 4);
  assert.equal(plan.turnsCrossed, 0);
  assert.equal(plan.energyOnArrival, s.energy - 4);
});

check('rocks cannot be planned to', () => assert.equal(planTo(newMeadow(), { x: 0, y: 0 }), undefined));
check('the deer\'s own tile has no plan', () => { const s = newMeadow(); assert.equal(planTo(s, s.deer), undefined); });

check('a long walk is split into turns and counts the drain between them', () => {
  const s = newMeadow();
  const plan = planTo(s, { x: 8, y: 0 })!;
  assert.ok(plan.steps.length > STEPS_PER_TURN);
  assert.equal(plan.turnsCrossed, Math.ceil(plan.steps.length / STEPS_PER_TURN) - 1);
  assert.equal(plan.steps[STEPS_PER_TURN - 1].turn, 0);
  assert.equal(plan.steps[STEPS_PER_TURN].turn, 1);
  assert.equal(plan.energyOnArrival, s.energy - plan.energy - plan.turnsCrossed * TURN_DRAIN.energy);
});

check('walking the plan spends exactly what it said', () => {
  const s = newMeadow();
  const plan = planTo(s, { x: 8, y: 0 })!;
  for (const st of plan.steps) assert.ok(stepTo(s, st).ok);
  assert.deepEqual(s.deer, { x: 8, y: 0 });
  assert.equal(s.energy, plan.energyOnArrival);
  assert.equal(s.turn, plan.turnsCrossed);
});

check('crossing the stream takes the narrowest way over', () => {
  const s = newMeadow();
  const plan = planTo(s, { x: 0, y: 10 })!; // on the far side of the stream, which is two tiles wide
  const wet = plan.steps.filter((p) => tileAt(s, p) === 'water').length;
  assert.ok(wet <= 2, `crossed ${wet} stream tiles`);
});

check('a tired deer stops instead of stepping', () => {
  const s = newMeadow();
  s.energy = 0;
  const r = stepTo(s, { x: 6, y: 9 });
  assert.deepEqual(r, { ok: false, why: 'tired' });
});

check('eating clover feeds, takes the turn and grazes it down', () => {
  const s = newMeadow();
  s.deer = { x: 9, y: 6 };
  assert.equal(tileAt(s, s.deer), 'clover');
  const before = { food: s.food, turn: s.turn };
  const p = eatPreview(s);
  assert.equal(p.why, undefined);
  const r = eat(s);
  assert.ok(r.ok);
  assert.equal(s.turn, before.turn + 1);
  assert.ok(s.food > before.food - TURN_DRAIN.food);
  eat(s);
  assert.equal(tileAt(s, s.deer), 'grazed');
  assert.ok(eatPreview(s).why);
});

check('grazed clover grows back given a few turns (not in winter)', () => {
  const s = newMeadow();
  s.deer = { x: 9, y: 6 };
  eat(s); eat(s);
  assert.equal(tileAt(s, s.deer), 'grazed');
  for (let i = 0; i < 8; i++) endTurn(s);
  assert.equal(tileAt(s, s.deer), 'clover');
});

check('resting gives Energy back and ends the turn', () => {
  const s = newMeadow();
  s.energy = 40;
  rest(s);
  assert.equal(s.energy, 40 + REST_GAIN - TURN_DRAIN.energy);
  assert.equal(s.turn, 1);
});

check(`a new season begins every ${SEASON_LEN} turns`, () => {
  const s = newMeadow();
  let changes = 0;
  for (let i = 0; i < SEASON_LEN * 4; i++) if (endTurn(s)) changes++;
  assert.equal(changes, 4);
  assert.equal(seasonOf(s.turn), 0);
});

check('Energy and Food never go below 0', () => {
  const s = newMeadow();
  for (let i = 0; i < 60; i++) endTurn(s);
  assert.ok(s.energy >= 0 && s.food >= 0);
});

console.log(`\n${passed} checks passed`);
