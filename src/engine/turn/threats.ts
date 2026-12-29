// Threats and clashes: the odds of each answer to a hunter, getting hit, foraging under threat, the dormouse's sleep.
import { isStag } from './rut';
import { LOCATIONS, PREDATORS, SPECIES } from '../data';
import { seasonOf, countPred } from '../world';
import type { RunState, PredatorDef, CodexId, SpeciesId, Snap } from '../types';
import { FOODS, PICK_AT } from '../food';
import { AMBIENT, isFlyer, turnsToSpring } from './species';
import { chanceRoll, keep, say, spreadRoll } from './dice';
import {
  BURROW_COST, RAZOR_BOLT, RAZOR_RIVAL, addFam, clash, die, eat, effStat, energyCost, fatPerSleep, gainSatiety,
  hasTrait, maxHpOf, moveExtra, stageOf, sayMeal, sig, sig2, sigSay, tierOf, useTrait,
} from './animal';
import { foodAvail, foodDef, foodYield, mealWords } from './eating';
import { BACK_DOWN_ENERGY, BOND_NEED, denRaided, moveDen, wolfBackDown } from './family';

/** How much worse every response is when the animal was caught resting. */
export const CAUGHT_PENALTY = 2;

export function threatParams(run: RunState, resp: string, pred: PredatorDef, warned: boolean, caught = false) {
  // a chase after a hide or warning that failed rolls like a bolt, but it is not the player's Bolt (2.2.0)
  const p = threatParamsBase(run, resp === 'chase' ? 'bolt' : resp, pred, warned);
  const a = p.a + signatureEdge(run, resp, pred);
  return caught && resp !== 'bolt' ? { ...p, a: a - CAUGHT_PENALTY } : { ...p, a };
}

/** 2.2.0: what a signature mutation adds to a threat response, or takes away. */
function signatureEdge(run: RunState, resp: string, pred: PredatorDef): number {
  let n = 0;
  if (resp === 'bolt' && sig2(run, 'burrow_dash')) n += 1;
  if (resp === 'bolt' && sig(run, 'round_belly') && (run.fat ?? 0) >= 20) n -= 1;
  if (resp === 'warn' && sig2(run, 'sentinel')) n += 1;
  if (resp === 'bolt' && sig(run, 'razor_talons')) n -= RAZOR_BOLT;
  if (resp === 'fight' && sig(run, 'razor_talons')) n += pred.id === 'rival_hawk' ? RAZOR_RIVAL : pred.id === 'crows' ? 1 : 0;
  if (resp === 'fight' && sig(run, 'broad_antlers') && run.species === 'moose' && pred.id === 'wolf') n += 1;
  return n;
}

function threatParamsBase(run: RunState, resp: string, pred: PredatorDef, warned: boolean) {
  const cover = LOCATIONS[run.loc].cover;
  const nose = warned ? (tierOf(run, 'keen_nose') >= 2 ? 2 : 1) : 0;
  const zig = hasTrait(run, 'zigzag') ? (tierOf(run, 'zigzag') >= 2 ? 2 : 1) : 0;
  // a hare's coat suits the snow but not the green of spring (1.12)
  const coat = run.species === 'hare' ? (seasonOf(run) === 3 ? 2 : seasonOf(run) === 0 ? -1 : 0) : 0;
  // a moose kicks a lone wolf away; a pack wears it down
  // (his note, Dec 28: kicking almost always won) a lone wolf or two still lose to a healthy bull or cow standing
  // its ground, but a full pack, deep snow, or a moose that is young, old, hurt or hungry is in real danger
  if (resp === 'fight' && run.species === 'moose' && pred.id === 'wolf') {
    const wolves = Math.max(countPred(run.world, run.loc, 'wolf'), run.event?.pack ?? 0);
    const stage = stageOf(run);
    const risk = wolves + (wolves >= 3 ? 1 : 0) + (seasonOf(run) === 3 ? 2 : 0) + (stage === 'juvenile' ? 3 : stage === 'elder' ? 2 : 0)
      + (run.hp <= maxHpOf(run) / 2 ? 2 : 0) + (run.satiety < 30 ? 1 : 0);
    return { a: effStat(run, 'strength'), d: pred.strength - 2 + risk, label: 'Strength' };
  }
  switch (resp) {
    case 'hide': return { a: effStat(run, 'senses') + Math.floor(cover / 2) + nose + coat, d: pred.senses, label: 'Senses' };
    case 'swim': return { a: effStat(run, 'stamina') + 2, d: pred.mobility, label: 'Stamina' };
    // a hawk takes to the air: nothing on the ground can follow, and cover does nothing for it (1.18)
    case 'bolt': return isFlyer(run.species)
      ? { a: effStat(run, 'mobility') + (AMBIENT.has(pred.id) ? 0 : 2) + zig, d: pred.mobility, label: 'Mobility' }
      : { a: effStat(run, 'mobility') + Math.floor(cover / 2) + zig, d: pred.mobility, label: 'Mobility' };
    case 'fight': return { a: effStat(run, 'strength') + Math.floor(run.standing / 3), d: pred.strength, label: 'Strength' };
    case 'warn': return { a: effStat(run, 'senses') + nose, d: pred.senses, label: 'Senses' };
    case 'risky': return { a: effStat(run, 'senses') + nose, d: pred.senses + 2, label: 'Senses' };
    default: return { a: 0, d: 0, label: '' };
  }
}

export const NPC_WIT: Record<number, number> = { 4: 3, 3: 4, 2: 5, 1: 6 };
export function vieNeed(target: number): number {
  return Math.max(0, (5 - target) * 0.5);
}

const CODEX_PREDS = new Set(['hawk', 'fox', 'wolf']);
function codexOf(pred: PredatorDef): CodexId | null {
  // a fight with another hawk teaches you hawks (1.18)
  if (pred.id === 'rival_hawk') return 'hawk';
  return CODEX_PREDS.has(pred.id) ? (pred.id as CodexId) : null;
}

function takeHit(run: RunState, pred: PredatorDef, softer = 0) {
  // his call (Dec 28): wolf packs ease off the moose by about a fifth, but stay dangerous
  const ease = run.species === 'moose' && pred.id === 'wolf' ? 0.8 : 1;
  const dmg = Math.max(1, Math.round((pred.damage - softer) * ease));
  run.hp -= dmg;
  say(run, `The ${pred.name.toLowerCase()} strikes. -${dmg} Health.`);
  // young hidden elsewhere are safe; only a nest you are standing at is caught up in the attack. A hawk's nest is
  // high up, out of the fight.
  if (run.nest && run.nest.loc === run.loc && run.species !== 'hawk') {
    run.nest.pups--;
    say(run, 'A pup is lost in the chaos.');
    if (run.nest.pups <= 0) { run.nest = null; say(run, 'The nest is empty.'); }
  }
  if (run.hp <= 0) {
    if (pred.id === 'rival') die(run, 'A strange wolf killed you.');
    else if (pred.id === 'rival_tiger') die(run, 'A rival tiger killed you.');
    else if (pred.id === 'rival_hawk') die(run, 'A rival hawk killed you in the air.', 'hawk');
    else if (pred.id === 'crows') die(run, 'The crows mobbed you until you fell.');
    else if (pred.id === 'dholes') die(run, 'The wild dogs pulled you down at your den.');
    else die(run, `A ${pred.name.toLowerCase()} killed you.`, codexOf(pred) ?? undefined);
  }
}

export function resolveThreat(run: RunState, resp: string) {
  const ev = run.event!;
  const pred = PREDATORS[ev.pred!];
  const codex = codexOf(pred);
  const warned = !!ev.warned;
  const caught = !!ev.caught;
  const zig = hasTrait(run, 'zigzag');
  let hit = false;
  let softer = 0;
  let herdP = 0;
  const wolfOnDeer = run.species === 'deer' && pred.id === 'wolf';

  const chase = () => {
    const p = threatParams(run, 'chase', pred, warned);
    if (zig) useTrait(run, 'zigzag');
    const c = clash(run, p.a, p.d, 'Chase');
    energyCost(run, 6 + moveExtra(run) + (zig ? 4 : 0));
    if (c.ok) {
      say(run, `You scramble clear of the ${pred.name.toLowerCase()}.`);
      if (codex) addFam(run, codex, 15, 'escaped it');
      return true;
    }
    hit = true;
    return false;
  };

  switch (resp) {
    case 'hide': {
      const p = threatParams(run, 'hide', pred, warned, caught);
      const c = clash(run, p.a, p.d, 'Hide');
      energyCost(run, 2);
      if (c.ok) {
        say(run, `The ${pred.name.toLowerCase()} loses interest and passes on.`);
        if (codex) addFam(run, codex, 4, 'spotted it');
        herdP = 0.5;
      } else {
        say(run, 'You were noticed!');
        const ok = chase();
        herdP = ok ? 0.6 : 1;
      }
      break;
    }
    case 'bolt': {
      const p = threatParams(run, 'bolt', pred, warned);
      if (zig) useTrait(run, 'zigzag');
      const dash = sig(run, 'burrow_dash');
      if (sig2(run, 'burrow_dash')) sigSay(run, 'burrow_dash', '+1 on Bolt for cover.');
      const c = clash(run, p.a, p.d, 'Flee');
      energyCost(run, 10 + moveExtra(run) + (zig ? 4 : 0) + (dash ? BURROW_COST : 0));
      if (c.ok) {
        say(run, isFlyer(run.species) && !AMBIENT.has(pred.id)
          ? `You beat your wings and lift out of the ${pred.name.toLowerCase()}'s reach.`
          : `You break away from the ${pred.name.toLowerCase()}.`);
        if (codex) addFam(run, codex, 15, 'escaped it');
        herdP = 0.25;
        // Burrow Dash: down a burrow, where no hunter finds you next turn (2.2.0)
        if (dash) {
          run.burrowed = true;
          useTrait(run, 'burrow_dash');
          sigSay(run, 'burrow_dash', 'you drop into a burrow. No hunter finds you next turn.');
        }
      } else {
        hit = true;
        herdP = 1;
      }
      break;
    }
    case 'fight': {
      const p = threatParams(run, 'fight', pred, warned, caught);
      const c = clash(run, p.a, p.d, 'Fight');
      energyCost(run, 12);
      // Razor Talons: a talon clash with a rival hawk counts, and awakened, a lost one hurts less (2.2.0)
      if (sig(run, 'razor_talons') && pred.id === 'rival_hawk') {
        useTrait(run, 'razor_talons');
        if (sig2(run, 'razor_talons')) softer = 1;
        sigSay(run, 'razor_talons', `+${RAZOR_RIVAL} in the talon clash.`);
      }
      if (sig(run, 'razor_talons') && pred.id === 'crows') sigSay(run, 'razor_talons', '+1 against the crows.');
      if (sig(run, 'broad_antlers') && run.species === 'moose' && pred.id === 'wolf') sigSay(run, 'broad_antlers', '+1 Strength as you kick.');
      if (c.ok) {
        say(run, pred.id === 'crows' ? 'You turn on the crows and scatter them.' : `You drive off the ${pred.name.toLowerCase()}.`);
        if (codex) addFam(run, codex, 20, 'beat it');
        // 2.6.0: a mate who sees you hold your ground trusts you more
        if (pred.id === 'rival' && run.breed?.stage === 'paired') {
          run.standing += 1;
          say(run, 'Your mate saw you hold your ground. Your bond grows.');
        }
        if (pred.id === 'rival_tiger') say(run, 'Your territory holds.');
        if (pred.id === 'dholes') say(run, 'The pack scatters into the trees. Your cubs are safe.');
      } else {
        hit = true;
        herdP = 1;
      }
      break;
    }
    case 'warn': {
      const p = threatParams(run, 'warn', pred, warned, caught);
      if (run.species === 'deer' && sig2(run, 'sentinel')) sigSay(run, 'sentinel', '+1 on Call a warning.');
      const c = clash(run, p.a, p.d, 'Warn');
      energyCost(run, 3);
      if (c.ok) {
        say(run, 'Your warning sends the herd away in time.');
        // Sentinel: every herd-mate safe, and double the rank progress (2.2.0)
        const sentinel = run.species === 'deer' && sig(run, 'sentinel');
        if (run.species === 'deer') {
          run.standing += sentinel ? 2 : 1;
          // 2.6.10: a stag's warning earns his group's respect, which steadies his next spar (rut.ts)
          const stag = isStag(run);
          if (sentinel) sigSay(run, 'sentinel', stag ? 'every deer near you is safe, and the stags look to you. Respect +2.' : 'the whole herd is safe, and they look to you. Rank progress +2.');
          else say(run, stag ? 'The other stags take note of you.' : 'The herd takes note of you.');
        }
        if (codex) addFam(run, codex, 4, 'spotted it');
        herdP = sentinel ? 0 : 0.15;
        if (sentinel) useTrait(run, 'sentinel');
      } else {
        say(run, 'The warning came too late.');
        const ok = chase();
        herdP = ok ? 0.6 : 1;
      }
      break;
    }
    case 'risky': {
      const p = threatParams(run, 'risky', pred, warned, caught);
      const c = clash(run, p.a, p.d, 'Gamble');
      energyCost(run, 3);
      if (c.ok) {
        forage(run, 0.8);
        say(run, `You eat on while the ${pred.name.toLowerCase()} passes.`);
        if (codex) addFam(run, codex, 4, 'spotted it');
        herdP = 0.4;
      } else {
        forage(run, 0.4);
        hit = true;
        herdP = 1;
      }
      break;
    }
    case 'swim': {
      const p = threatParams(run, 'swim', pred, warned);
      const c = clash(run, p.a, p.d, 'Swim');
      energyCost(run, 10);
      if (c.ok) {
        say(run, `You wade out and swim the river. The ${pred.name.toLowerCase()} will not follow.`);
        if (codex) addFam(run, codex, 15, 'escaped it');
      } else {
        say(run, 'The current slows you, and they catch you in the shallows.');
        hit = true;
      }
      break;
    }
    case 'submit': {
      if (run.species === 'hawk') {
        gainSatiety(run, -10);
        say(run, `You drop your catch and slide away low over the trees. The other hawk takes ${LOCATIONS[run.loc].name}'s sky for now. Food -10.`);
        break;
      }
      if (pred.id === 'dholes') { moveDen(run); break; }
      if (run.species === 'tiger') {
        if (pred.id === 'rival_tiger') {
          const terr = run.territory ?? [];
          const lost = terr.includes(run.loc) ? run.loc : terr[terr.length - 1];
          run.territory = terr.filter((id) => id !== lost);
          say(run, lost ? `You give way. ${LOCATIONS[lost].name} is no longer your territory.` : 'You give way.');
        } else {
          gainSatiety(run, -15);
          say(run, 'You leave your kill to them and slip off hungry. Food -15.');
        }
        break;
      }
      // 2.6.12: wolves have no rank. With a mate, backing down costs a little bond; otherwise it costs the long way round.
      if (wolfBackDown(run) === 'bond') {
        run.standing = Math.max(0, run.standing - 0.5);
        say(run, `You lower your head and step aside. Your mate saw. Your bond slips a little (${Math.floor(run.standing)}/${BOND_NEED}).`);
      } else {
        energyCost(run, BACK_DOWN_ENERGY);
        const st = run.breed?.stage;
        say(run, st === 'alone' ? `You lower your head and go the long way round. Energy -${BACK_DOWN_ENERGY}.`
          : st === 'home' || !st ? `You and your family give the stranger a wide berth and go the long way round. Energy -${BACK_DOWN_ENERGY}.`
          : `You and your mate give the stranger a wide berth and go the long way round. Energy -${BACK_DOWN_ENERGY}.`);
      }
      break;
    }
    default: break;
  }
  if (hit) takeHit(run, pred, softer);
  if (hit && pred.id === 'dholes' && !run.ended) denRaided(run);
  if (hit && softer && run.hp > 0) sigSay(run, 'razor_talons', 'you lose 1 less Health in the clash.');
  if (!run.ended && wolfOnDeer && run.herd > 1) {
    const p = (hit ? 1 : herdP) * (run.cohesion ? 0.5 : 1) * keep(run);
    if (chanceRoll(run, p, 'Herd-mate dragged down')) {
      run.herd--;
      say(run, 'A herd-mate is dragged down.');
    }
  }
  run.event = null;
}

/** Keep eating through a threat ("Keep eating (risky)"): a share of your usual food, as the old Forage did. */
function forage(run: RunState, mult = 1) {
  const last = run.lastFood ? foodDef(run.lastFood) : undefined;
  const f = last && !last.hunt && foodAvail(run, last) ? last : (FOODS.find((x) => x.kind === 'staple' && x.species.includes(run.species)) ?? PICK_AT);
  const stock = run.world.food[run.loc];
  let gain = foodYield(run, f) * (0.8 + 0.4 * spreadRoll(run, 'Forage yield'));
  if (f.stock && stock < 0.5) gain = 4 + spreadRoll(run, 'Scraps found') * 3;
  gain = Math.round(gain * mult);
  const ate = eat(run, gain);
  if (f.stock) run.world.food[run.loc] = Math.max(0, stock - (FORAGE_TAKE[run.species] ?? 1.5));
  const cost = foragingCost(stock);
  energyCost(run, cost);
  sayMeal(run, `${mealWords(gain, f)}. ${ate.sum}, Energy -${cost}.`, ate);
}

/** What a forage finds before the place's stock is added, and how much of the stock it uses up (1.12). */
const FORAGE_BASE: Partial<Record<SpeciesId, number>> = { mouse: 8, dormouse: 8, hare: 10, deer: 11, moose: 13 };
export const FORAGE_TAKE: Partial<Record<SpeciesId, number>> = { mouse: 1, dormouse: 1, hare: 1.2, deer: 1.5, moose: 2 };

/** How a forage reads, from how much was found against what a rich place gives. */
export function forageWords(found: number, isMouse: boolean, stock: number, base?: number): string {
  if (stock < 0.5) return 'Only scraps are left';
  const share = found / ((base ?? (isMouse ? 8 : 11)) + 15);
  return share >= 0.7 ? 'You eat well' : share >= 0.45 ? 'A fair meal' : 'Slim pickings';
}

export function foragingCost(stock: number): number {
  return stock < 1 ? 9 : stock < 2.5 ? 7 : stock < 4.5 ? 5 : 4;
}

export function snapOf(run: RunState): Snap {
  return { hp: Math.max(0, run.hp), satiety: Math.round(run.satiety), energy: Math.round(run.energy), herd: run.herd };
}

/** A dormouse sleeps from now to spring on its fat. A shallow sleeping place may be dug out by a fox. */
export function hibernate(run: RunState) {
  const turns = turnsToSpring(run);
  const loc = LOCATIONS[run.loc];
  const need = turns * fatPerSleep(run);
  say(run, `You curl up at ${loc.name} and sleep. ${turns} turns to spring.`);
  if (loc.cover < 4 && chanceRoll(run, 0.12, 'A fox digs out the sleeper')) {
    run.hp = 0;
    die(run, 'A fox dug you out of your winter nest.', 'fox');
    return;
  }
  run.fat = (run.fat ?? 0) - need;
  if (run.fat < 0) {
    run.hp = 0;
    die(run, 'Your fat ran out before spring. You never woke.');
    return;
  }
  run.age = Math.min(run.age + turns - 1, SPECIES.dormouse.maxAge - 1);
  run.ended = { type: 'win', cause: 'You wake in spring.' };
  say(run, `Spring. You wake thin but alive, with ${run.fat} Fat to spare.`);
}
