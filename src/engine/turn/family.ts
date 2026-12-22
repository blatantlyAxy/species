// 2.6.0: male and female lives for the tiger and the wolf. The player picks the sex on the build screen.
//
// Tigress: mark one place, call for a mate there, carry the cubs, make a den in thick cover, nurse the cubs, then
//   teach them on big hunts. Two kills with the cubs win.
// Male tiger: mark two places (not the one you were born in), keep the marks fresh by passing through, follow the
//   scent of a tigress in heat, and court her. Two litters fathered win.
// Wolf, either sex: leave your parents' pack, howl for a mate, bond with them, mate once bonded, raise the
//   pups at a den (she guards them, he brings food), then lead them on their first deer hunt to win.
//
// Mating is kept subtle and in words only (his call, 2.6.0). At the den, wild dogs may come for her cubs: she stands
// her ground or carries them to other thick cover (his pick: another animal, not a strange male tiger).

import { LOCATIONS } from '../data';
import { sexOf } from '../sexes';
import type { Action, RunState } from '../types';
import { MATE_CHANCE, MATE_REST, NEST_ENERGY, TERRITORY_NEED, reachFrom } from './species';
import { chanceRoll, rnd, say } from './dice';
import {
  clash, effStat, energyCost, gainSatiety, quietCount, sig, sig2, sigSay, stageOf, useTrait, youngBorn, youngWeaned,
} from './animal';
import { matureIn, needs, recoverIn } from './eating';
import { stepTravel } from '../stepTravel';
import { arrivalPos } from '../area';

export const MALE_MARKS = 2;        // a male tiger holds two places
export const MARK_FADE = 10;        // a mark not passed through for this many turns fades away
export const MARK_WARN = 8;         // and is said to be fading after this many
export const SCENT_CHANCE = 0.7;    // each turn a male with his marks may catch a tigress's scent
export const SCENT_TURNS = 4;       // and it lingers this long
export const COURT_D = 4;           // courting her: Wits and Senses against this
export const TIGRESS_CARRY = 4;     // turns a tigress carries her cubs
export const CARRY_FOOD = 1;        // and the Food more she needs each of those turns
export const DEN_COVER = 3;         // a den needs this much cover
export const DEN_TURNS = 2;         // turns of nursing at the den
export const CALL_CHANCE = 0.6;     // a tigress's call brings a male
export const WOLF_DEN = 2;          // and of guarding pups at a wolf den
export const LITTERS_NEED = 2;      // litters a male tiger fathers to win
export const TEACH_KILLS = 2;       // big kills with the cubs to teach them
export const TEACH_SHARE = 6;       // Food the cubs eat of each kill
export const BOND_NEED = 3;         // wolf: bond with your mate before you mate
export const WOLF_CARRY = 2;        // turns a female wolf carries the pups
export const DEN_FOOD = 6;          // a male wolf's food for the den, each turn
export const DEN_FOOD_AWAKE = 3;    // with Rally Howl awakened
export const LEAVE_ENERGY = 10;
export const BACK_DOWN_ENERGY = 6;  // 2.6.12: a wolf going the long way round a strange wolf
/** 2.6.12: how a wolf backs down from a strange wolf. With a mate and bonding ('paired'), it costs a little bond;
 *  at any other stage the wolf goes the long way round for some Energy. Wolves have no rank any more. */
export const wolfBackDown = (run: RunState): 'bond' | 'wide' => (run.breed?.stage === 'paired' ? 'bond' : 'wide');

const female = (run: RunState) => sexOf(run) === 'female';
const cubsWord = (run: RunState) => (run.species === 'tiger' ? 'cubs' : 'pups');
const denTurns = (run: RunState) => (run.species === 'wolf' ? WOLF_DEN : DEN_TURNS);
const turnsWord = (n: number) => `${n} turn${n === 1 ? '' : 's'}`;


/** A new life's family state. */
export function startFamily(run: RunState) {
  if (run.species === 'wolf') run.breed = { stage: 'home' };
  if (run.species === 'tiger' && !female(run)) run.marks = {};
}

/** The goal's progress, 0 to 1, for the bar. */
export function familyProgress(run: RunState): number {
  const b = run.breed;
  if (run.species === 'tiger' && !female(run)) {
    const t = Math.min(MALE_MARKS, (run.territory ?? []).length);
    return 0.25 * (t / MALE_MARKS) + 0.75 * Math.min(1, run.litters / LITTERS_NEED);
  }
  if (run.species === 'tiger') {
    const marked = (run.territory ?? []).length >= TERRITORY_NEED ? 0.15 : 0;
    switch (b?.stage) {
      case 'carrying': return 0.3 + 0.1 * (1 - (b.left ?? 0) / TIGRESS_CARRY);
      case 'ready': return 0.4;
      case 'den': return 0.45 + 0.25 * (1 - (b.left ?? 0) / DEN_TURNS);
      case 'teach': return 0.75 + 0.25 * ((b.hunts ?? 0) / TEACH_KILLS);
      default: return marked;
    }
  }
  switch (b?.stage) {
    case 'alone': return 0.15;
    case 'paired': return 0.25 + 0.15 * Math.min(1, run.standing / BOND_NEED);
    case 'carrying': return 0.45;
    case 'ready': return 0.5;
    case 'den': return 0.55 + 0.25 * (1 - (b.left ?? 0) / WOLF_DEN);
    case 'teach': return 0.85;
    default: return 0;
  }
}

/** The win, if this life has reached it. */
export function familyWin(run: RunState): string | undefined {
  if (run.species === 'tiger') {
    if (!female(run)) return run.litters >= LITTERS_NEED ? 'Two litters fathered: your line carries on.' : undefined;
    return run.breed?.stage === 'teach' && (run.breed.hunts ?? 0) >= TEACH_KILLS ? 'Your cubs have learned to hunt.' : undefined;
  }
  if (run.species === 'wolf') {
    return run.breed?.stage === 'teach' && (run.breed.hunts ?? 0) >= 1 ? 'Your pups ran on their first hunt. The pack is yours.' : undefined;
  }
  return undefined;
}

// ---------- actions ----------

function denActs(run: RunState, acts: Action[]) {
  const b = run.breed!;
  const loc = LOCATIONS[run.loc];
  const young = cubsWord(run);
  if (b.stage === 'ready') {
    let why: string | undefined;
    if (loc.cover < DEN_COVER) {
      const near = reachFrom(run.species, run.loc).filter((id) => LOCATIONS[id].cover >= DEN_COVER).map((id) => LOCATIONS[id].name);
      why = near.length ? `Needs thick cover · ${near[0]} is next door` : 'Needs thick cover';
    } else if (run.energy < 12) why = needs(12, 'Energy');
    const label = run.species === 'tiger' ? 'Make a den here'
      : female(run) ? 'Dig a den here' : 'Help your mate dig a den here';
    acts.push({
      id: 'den', label,
      hint: `A den needs thick cover. Then ${run.species === 'tiger' ? 'nurse the cubs' : female(run) ? 'guard the pups' : 'bring food to the den'} ${turnsWord(denTurns(run))} there.`,
      disabled: why,
    });
  }
  if (b.stage === 'den') {
    const away = b.loc !== run.loc ? `Not at the den · it is at ${LOCATIONS[b.loc!].name}` : undefined;
    if (run.species === 'tiger') {
      acts.push({
        id: 'tend', label: `Nurse the cubs (${turnsWord(b.left ?? 0)} to go)`,
        hint: `${b.young} cubs. Costs 3 Energy.`, disabled: away,
      });
    } else if (female(run)) {
      const free = sig2(run, 'rally_howl');
      acts.push({
        id: 'tend', label: `Guard the pups (${turnsWord(b.left ?? 0)} to go)`,
        hint: `${b.young} pups. Your mate brings you food.${free ? '' : ' Costs 3 Energy.'}`, disabled: away,
      });
    } else {
      const food = sig2(run, 'rally_howl') ? DEN_FOOD_AWAKE : DEN_FOOD;
      acts.push({
        id: 'tend', label: `Bring food to the den (${turnsWord(b.left ?? 0)} to go)`,
        hint: `${b.young} pups, and your mate guarding them. Food -${food}, Energy -3.`,
        disabled: away ?? (run.satiety < food + 4 ? `${needs(food + 4, 'Food')} to share · hunt first` : undefined),
      });
    }
  }
}

/** The tiger's and wolf's own actions. */
export function familyActions(run: RunState, acts: Action[]) {
  const stage = stageOf(run);
  const loc = LOCATIONS[run.loc];
  const terr = run.territory ?? [];
  if (run.species === 'tiger' && female(run)) {
    const b = run.breed;
    if (terr.length < TERRITORY_NEED) {
      let why: string | undefined;
      if (stage === 'juvenile') why = matureIn(run);
      else if (run.energy < 10) why = needs(10, 'Energy');
      acts.push({
        id: 'mark', label: 'Mark this place as your territory',
        hint: 'Claim this place as yours. Rival tigresses may come to test you.', disabled: why,
      });
    }
    if (!b) {
      let why: string | undefined;
      if (stage === 'juvenile') why = matureIn(run);
      else if (terr.length < TERRITORY_NEED) why = 'Mark a territory first';
      else if (!terr.includes(run.loc)) why = 'Go to your territory';
      else if (run.cooldown > 0) why = `No male near yet (${run.cooldown})`;
      else if (run.satiety < 50) why = needs(50, 'Food');
      else if (run.energy < 20) why = needs(20, 'Energy');
      acts.push({
        id: 'mate', label: 'Call for a mate',
        hint: 'Call from your territory. Males often stay away. Calling costs Energy.', disabled: why,
      });
    } else denActs(run, acts);
    return;
  }
  if (run.species === 'tiger') {
    if (terr.length < MALE_MARKS && !terr.includes(run.loc)) {
      let why: string | undefined;
      if (stage === 'juvenile') why = matureIn(run);
      else if (run.loc === run.birth.loc) why = 'Your mother\'s ground · mark somewhere else';
      else if (run.energy < 10) why = needs(10, 'Energy');
      acts.push({
        id: 'mark', label: `Mark this place as your territory (${terr.length}/${MALE_MARKS})`,
        hint: 'A male holds two places. Pass through them to keep your marks fresh. Rival males may come to test you.',
        disabled: why,
      });
    }
    if (run.litters < LITTERS_NEED) {
      let why: string | undefined;
      const s = run.scent;
      if (stage === 'juvenile') why = matureIn(run);
      else if (terr.length < MALE_MARKS) why = `Mark ${MALE_MARKS} places first`;
      else if (!s) why = run.cooldown > 0 ? `No scent yet (${run.cooldown})` : 'Wait for a tigress\'s scent';
      else if (s.loc !== run.loc) why = `Her scent is at ${LOCATIONS[s.loc].name}`;
      else if (run.satiety < 40) why = needs(40, 'Food');
      else if (run.energy < 15) why = needs(15, 'Energy');
      acts.push({
        id: 'court', label: `Court the tigress (${run.litters}/${LITTERS_NEED})`,
        hint: `Wits and Senses. She may send you away. Courting costs Energy either way.`, disabled: why,
      });
    }
    return;
  }
  if (run.species === 'wolf') {
    const b = run.breed ?? { stage: 'home' };
    if (b.stage === 'home') {
      let why: string | undefined;
      if (stage === 'juvenile') why = matureIn(run);
      else if (run.energy < LEAVE_ENERGY) why = needs(LEAVE_ENERGY, 'Energy');
      acts.push({
        id: 'leave', label: 'Leave your family to find a mate',
        hint: 'Grown wolves leave the pack they were born in, to start their own.', disabled: why,
      });
      acts.push({ id: 'howl', label: 'Howl with your family', hint: 'Your family answers. The howl calls them to you.' });
      return;
    }
    if (b.stage === 'alone') {
      acts.push({
        id: 'howl', label: 'Howl for a mate', hint: 'A lone wolf of the other sex may answer. Energy -3.',
        disabled: run.energy < 3 ? needs(3, 'Energy') : undefined,
      });
      return;
    }
    if (b.stage === 'paired') {
      acts.push({ id: 'howl', label: 'Howl with your mate', hint: `Bond ${Math.min(BOND_NEED, Math.floor(run.standing))}/${BOND_NEED}. Howling together builds it.` });
      let why: string | undefined;
      if (run.standing < BOND_NEED) why = `Bond ${Math.floor(run.standing)}/${BOND_NEED} · howl and hunt together`;
      else if (!female(run) && !b.shared) why = 'Hunt a deer with her first';
      else if (run.cooldown > 0) why = recoverIn(run.cooldown);
      else if (run.satiety < 40) why = needs(40, 'Food');
      else if (run.energy < 15) why = needs(15, 'Energy');
      acts.push({
        id: 'mate', label: female(run) ? 'Mate with him' : 'Mate with her',
        hint: 'Bonded, fed and rested.', disabled: why,
      });
      return;
    }
    denActs(run, acts);
  }
}

// ---------- doing them ----------

/** Do a family action. Returns false for an id this file does not handle. */
export function familyPerform(run: RunState, id: string): boolean {
  const loc = LOCATIONS[run.loc];
  const b = run.breed;
  switch (id) {
    case 'mark': {
      if (run.species !== 'tiger') return false;
      energyCost(run, 6);
      (run.territory ??= []).push(run.loc);
      if (run.marks) run.marks[run.loc] = run.age;
      const n = run.territory.length;
      const need = female(run) ? TERRITORY_NEED : MALE_MARKS;
      say(run, n >= need
        ? female(run) ? `You mark ${loc.name} as your territory. Call for a mate here. Energy -6.`
          : `You mark ${loc.name}. Both places are yours now. Pass through them to keep them. Energy -6.`
        : `You mark ${loc.name} as yours (${n}/${need}). Energy -6.`);
      return true;
    }
    case 'mate': {
      if (run.species === 'tiger') {
        if (rnd(run) >= CALL_CHANCE) {
          run.cooldown = 1;
          energyCost(run, 6);
          say(run, `You call across ${loc.name}, but no male comes. Energy -6.`);
          return true;
        }
        energyCost(run, NEST_ENERGY);
        run.breed = { stage: 'carrying', left: TIGRESS_CARRY };
        say(run, `A male answers your call. He stays near you for two days, then goes his own way. Cubs will come in ${turnsWord(TIGRESS_CARRY)}.`);
        return true;
      }
      if (run.species !== 'wolf' || !b) return false;
      energyCost(run, NEST_ENERGY);
      run.breed = { stage: 'carrying', left: WOLF_CARRY };
      say(run, female(run)
        ? `You and your mate curl up together, out of the wind. Pups will come in ${turnsWord(WOLF_CARRY)}.`
        : `You and your mate curl up together, out of the wind. She will have pups in ${turnsWord(WOLF_CARRY)}.`);
      return true;
    }
    case 'court': {
      const s = run.scent;
      if (!s) return true;
      const a = Math.round((effStat(run, 'intelligence') + effStat(run, 'senses')) / 2) + (run.satiety >= 70 ? 1 : 0);
      const c = clash(run, a, COURT_D, 'Courting');
      if (!c.ok) {
        energyCost(run, 6);
        if (--s.left <= 0) delete run.scent;
        say(run, `The tigress snarls and swats you away. Energy -6.${run.scent ? ' She is still near.' : ' Her scent fades.'}`);
        return true;
      }
      energyCost(run, NEST_ENERGY);
      run.litters++;
      run.cooldown = MATE_REST;
      delete run.scent;
      youngBorn(run, 'cubs', quietCount(run, run.litters, 2, 4));
      say(run, run.litters >= LITTERS_NEED
        ? `She lets you stay. Two days later she sends you off. Two litters: your line carries on.`
        : `She lets you stay. Two days later she sends you off (${run.litters}/${LITTERS_NEED}). She will raise the cubs alone.`);
      return true;
    }
    case 'leave': {
      if (!b) return false;
      energyCost(run, LEAVE_ENERGY);
      run.breed = { stage: 'alone' };
      run.standing = 0;
      say(run, 'You leave the pack you were born in. From now on you hunt alone, until a mate answers your howl.');
      return true;
    }
    case 'howl': {
      if (run.species !== 'wolf' || !b) return false;
      energyCost(run, 3);
      const rally = sig(run, 'rally_howl');
      if (b.stage === 'alone') {
        // each unanswered howl makes the next more likely: word spreads that a lone wolf is calling
        const tries = b.hunts ?? 0;
        if (chanceRoll(run, Math.min(0.95, (rally ? 0.7 : 0.5) + 0.2 * tries), 'A mate answers the howl')) {
          if (rally) useTrait(run, 'rally_howl');
          run.breed = { stage: 'paired' };
          run.standing = 0;
          say(run, female(run) ? 'A lone male answers from the next ridge, and comes to you. You run together now.'
            : 'A lone female answers from the next ridge, and comes to you. You run together now.');
        } else {
          b.hunts = tries + 1;
          say(run, 'Your howl fades into the dark. No one answers yet.');
        }
        return true;
      }
      if (b.stage === 'paired') {
        run.standing += 1;
        if (rally) {
          useTrait(run, 'rally_howl');
          run.rallied = true;
          sigSay(run, 'rally_howl', 'your mate will run close beside you on the next deer hunt.');
        }
        say(run, `You howl together. Your bond grows (${Math.min(BOND_NEED, Math.floor(run.standing))}/${BOND_NEED}).`);
        return true;
      }
      // with the family (and later, at the den, a howl is a call)
      if (chanceRoll(run, rally ? 0.75 : 0.5, 'Family answers the howl')) {
        if (rally) {
          useTrait(run, 'rally_howl');
          run.rallied = true;
          sigSay(run, 'rally_howl', 'your family answers. One will run with you on the next deer hunt.');
        } else say(run, 'Your family answers.');
      } else say(run, 'Your howl fades into the dark.');
      return true;
    }
    case 'den': {
      if (!b) return true;
      energyCost(run, 8);
      const n = run.species === 'tiger'
        ? quietCount(run, 7, 2, 3) + (run.satiety >= 70 ? 1 : 0)
        : quietCount(run, 9, 3, 5) + (run.satiety >= 70 ? 1 : 0);
      run.breed = { stage: 'den', left: denTurns(run), loc: run.loc, young: n };
      // a tigress's or a wolf's young count as raised once they hunt (see familyKill)
      youngBorn(run, run.species === 'tiger' ? 'cubs' : 'pups', n);
      say(run, run.species === 'tiger'
        ? `You find a hollow deep in ${loc.name}. ${n} cubs are born, blind and small.`
        : female(run) ? `You dig a den under the roots at ${loc.name}. ${n} pups are born.`
          : `You help her dig a den under the roots at ${loc.name}. ${n} pups are born.`);
      return true;
    }
    case 'tend': {
      if (!b || b.stage !== 'den') return true;
      b.left = (b.left ?? 1) - 1;
      let line: string;
      if (run.species === 'tiger') {
        energyCost(run, 3);
        line = 'You lie with the cubs while they feed. Energy -3.';
      } else if (female(run)) {
        const free = sig2(run, 'rally_howl');
        if (!free) energyCost(run, 3);
        gainSatiety(run, 6);
        line = `You guard the pups. Your mate brings you meat. Food +6${free ? '' : ', Energy -3'}.`;
        if (free) sigSay(run, 'rally_howl', 'the pups come out to meet your howl. Guarding cost no Energy.');
      } else {
        const food = sig2(run, 'rally_howl') ? DEN_FOOD_AWAKE : DEN_FOOD;
        energyCost(run, 3);
        gainSatiety(run, -food);
        line = `You bring meat to the den for her and the pups. Food -${food}, Energy -3.`;
        if (food < DEN_FOOD) sigSay(run, 'rally_howl', `you bring ${DEN_FOOD - food} less Food to the den.`);
      }
      if ((b.left ?? 0) <= 0) {
        run.breed = { stage: 'teach', hunts: 0, young: b.young };
        say(run, run.species === 'tiger'
          ? `${line} The cubs are big enough to follow you now. Make ${TEACH_KILLS} big kills with them watching to teach them.`
          : `${line} The pups come out of the den. Take them on a deer hunt.`);
      } else say(run, line);
      return true;
    }
    default: return false;
  }
}

/** A big kill: wolves bond over it and take the pups; a tigress teaches her cubs. Returns the line to say. */
export function familyKill(run: RunState, base: string): string {
  const b = run.breed;
  if (run.species === 'wolf') {
    switch (b?.stage) {
      case 'paired': {
        run.standing += 1.3;
        if (!female(run) && !b.shared) {
          b.shared = true;
          return 'You and your mate bring down a deer together. You let her eat first: she sees you can feed a family. Your bond grows.';
        }
        return 'You and your mate bring down a deer together. Your bond grows.';
      }
      case 'teach': {
        b.hunts = (b.hunts ?? 0) + 1;
        youngWeaned(run, b.young ?? 0);
        return 'The pups run with you and your mate, and the deer goes down. Their first hunt.';
      }
      case 'home': return 'You bring down a deer with your family.';
      default: return base;
    }
  }
  if (run.species === 'tiger' && female(run) && b?.stage === 'teach') {
    const quick = sig2(run, 'ghost_stripes');
    b.hunts = Math.min(TEACH_KILLS, (b.hunts ?? 0) + (quick ? TEACH_KILLS : 1));
    gainSatiety(run, -TEACH_SHARE);
    if (quick) sigSay(run, 'ghost_stripes', 'your cubs learn all they need from this one kill.');
    if ((b.hunts ?? 0) >= TEACH_KILLS) youngWeaned(run, b.young ?? 0);
    return `${base} Your cubs watch, then feed beside you (${b.hunts}/${TEACH_KILLS}). Food -${TEACH_SHARE}.`;
  }
  return base;
}

// ---------- wild dogs at the den (2.6.0, his pick: "Swap the animal") ----------

/** The thick cover next door a tigress could carry her cubs to, if any. */
export function denMoveTo(run: RunState): string | undefined {
  const b = run.breed;
  if (b?.stage !== 'den') return undefined;
  return reachFrom(run.species, run.loc)
    .filter((id) => id !== run.loc && LOCATIONS[id].cover >= DEN_COVER)
    .sort((x, y) => LOCATIONS[y].cover - LOCATIONS[x].cover)[0];
}

/** She carries the cubs away: the den moves next door, and nursing there takes a turn more. */
export function moveDen(run: RunState) {
  const b = run.breed;
  const to = denMoveTo(run);
  if (!b || !to) { say(run, 'There is nowhere to take them.'); return; }
  energyCost(run, 8);
  b.loc = to;
  b.left = (b.left ?? 0) + 1;
  const from = run.loc;
  run.loc = to;
  // 2.8.0: on the board you come in at the edge facing the den you left
  if (stepTravel()) run.pos = arrivalPos(from, to); else delete run.pos;
  if (!(run.visited ??= []).includes(to)) run.visited.push(to);
  say(run, `You carry the cubs one by one to ${LOCATIONS[to].name}. The dogs find an empty den. Energy -8.`);
}

/** The dogs got past her: one cub is taken. */
export function denRaided(run: RunState) {
  const b = run.breed;
  if (b?.stage !== 'den' || (b.young ?? 0) <= 0) return;
  b.young = (b.young ?? 1) - 1;
  say(run, 'The dogs snatch a cub before you can turn.');
  if (b.young <= 0) emptyDen(run);
}

function emptyDen(run: RunState) {
  run.breed = run.species === 'wolf' ? { stage: 'paired' } : undefined;
  run.standing = run.species === 'wolf' ? BOND_NEED : run.standing;
  run.cooldown = 2;
  const rec = run.young?.[run.young.length - 1];
  if (rec && rec.raised === undefined) rec.raised = 0;
  say(run, 'The den is empty.');
}

// ---------- each turn ----------

/** Food more a tigress needs while she carries cubs. */
export const familyHunger = (run: RunState) =>
  run.species === 'tiger' && female(run) && run.breed?.stage === 'carrying' ? CARRY_FOOD : 0;

/** At the start of each turn: carrying counts down, marks fade, a scent drifts in, hungry young weaken. */
export function familyTick(run: RunState) {
  const b = run.breed;
  if (b?.stage === 'carrying') {
    b.left = (b.left ?? 1) - 1;
    if (b.left <= 0) {
      run.breed = { stage: 'ready' };
      say(run, run.species === 'tiger' ? 'Your cubs will come any day. Find thick cover for a den.'
        : female(run) ? 'Your pups will come any day. Find thick cover to dig a den.'
          : 'Her pups will come any day. Find thick cover for a den.');
    }
  }
  if (b?.stage === 'den' && run.satiety < 15 && (b.young ?? 0) > 0) {
    b.young = (b.young ?? 1) - 1;
    say(run, `You are too hungry to feed them. One of the ${cubsWord(run)} weakens and dies.`);
    if (b.young <= 0) emptyDen(run);
  }
  if (run.species === 'tiger' && run.marks) {
    // a male keeps his marks by passing through. A first mark waits for the second; then both must be kept.
    const held = (run.territory ?? []).length >= MALE_MARKS;
    for (const id of [...(run.territory ?? [])]) {
      if (id === run.loc || !held) { run.marks[id] = id === run.loc ? run.age : Math.max(run.marks[id] ?? run.age, run.age - MARK_WARN + 2); continue; }
      const since = run.age - (run.marks[id] ?? run.age);
      if (since >= MARK_FADE) {
        run.territory = (run.territory ?? []).filter((t) => t !== id);
        delete run.marks[id];
        say(run, `Your mark at ${LOCATIONS[id].name} has faded. It is no longer yours.`);
      } else if (since === MARK_WARN) {
        say(run, `Your mark at ${LOCATIONS[id].name} is fading. Pass through to renew it.`);
      }
    }
    if (run.scent && --run.scent.left <= 0) {
      delete run.scent;
      say(run, 'The tigress\'s scent is gone. She has moved on.');
    }
    const terr = run.territory ?? [];
    if (!run.scent && terr.length >= MALE_MARKS && run.cooldown <= 0 && run.litters < LITTERS_NEED && stageOf(run) !== 'juvenile'
      && chanceRoll(run, SCENT_CHANCE, 'A tigress\'s scent')) {
      // she passes through his ground, where his marks tell her he is near
      const at = terr[Math.floor(rnd(run) * terr.length)];
      run.scent = { loc: at, left: SCENT_TURNS };
      say(run, at === run.loc ? 'A tigress is near, ready to mate. Her scent is right here.'
        : `You catch the scent of a tigress ready to mate, at ${LOCATIONS[at].name}.`);
    }
  }
}

// ---------- words for the top bar and the Goal sheet ----------

/** The goal chip and line on the play screen. */
export function familyGoalLine(run: RunState): { goalLine: string; goalShort: string } {
  const b = run.breed;
  const terr = (run.territory ?? []).length;
  if (run.species === 'tiger' && !female(run)) {
    return {
      goalLine: `Territory ${Math.min(terr, MALE_MARKS)}/${MALE_MARKS} places. Litters fathered ${run.litters}/${LITTERS_NEED}.${run.scent ? ` A tigress's scent at ${LOCATIONS[run.scent.loc].name}.` : ''}`,
      goalShort: `Marks ${Math.min(terr, MALE_MARKS)}/${MALE_MARKS} · Litters ${run.litters}/${LITTERS_NEED}`,
    };
  }
  const young = cubsWord(run);
  switch (b?.stage) {
    case 'home': return { goalLine: 'You live with your family. Once grown, leave to find a mate.', goalShort: 'With your family' };
    case 'alone': return { goalLine: 'You roam alone. Howl for a mate.', goalShort: 'Find a mate' };
    case 'paired': return {
      goalLine: `You have a mate. Bond ${Math.min(BOND_NEED, Math.floor(run.standing))}/${BOND_NEED}.${!female(run) && !b.shared ? ' Hunt a deer with her.' : ''} Then mate.`,
      goalShort: `Bond ${Math.min(BOND_NEED, Math.floor(run.standing))}/${BOND_NEED}`,
    };
    case 'carrying': return { goalLine: `${run.species === 'wolf' && !female(run) ? 'Her pups' : `Your ${young}`} will come in ${turnsWord(b.left ?? 0)}.`, goalShort: `${young === 'cubs' ? 'Cubs' : 'Pups'} in ${b.left ?? 0}` };
    case 'ready': return { goalLine: `Find thick cover for a den. The ${young} are coming.`, goalShort: 'Make a den' };
    case 'den': return { goalLine: `${b.young} ${young} at the den at ${LOCATIONS[b.loc!].name}, ${turnsWord(b.left ?? 0)} to go.`, goalShort: `Den ${denTurns(run) - (b.left ?? 0)}/${denTurns(run)}` };
    case 'teach': return run.species === 'tiger'
      ? { goalLine: `Teach the cubs: big kills with them ${b.hunts ?? 0}/${TEACH_KILLS}.`, goalShort: `Lessons ${b.hunts ?? 0}/${TEACH_KILLS}` }
      : { goalLine: 'Take the pups on a deer hunt.', goalShort: 'First hunt' };
    default: return {
      goalLine: terr >= TERRITORY_NEED ? 'Territory marked. Call for a mate there.' : 'Mark a place as your territory.',
      goalShort: terr >= TERRITORY_NEED ? 'Call a mate' : 'Mark territory',
    };
  }
}

const ORDER = ['home', 'alone', 'paired', 'carrying', 'ready', 'den', 'teach'];
const past = (run: RunState, stage: string) => ORDER.indexOf(run.breed?.stage ?? '') > ORDER.indexOf(stage);

/** The stages for the Goal sheet, with what is done. */
export function familySteps(run: RunState, young: boolean): { label: string; done: boolean; note?: string }[] {
  const terr = run.territory ?? [];
  const b = run.breed;
  if (run.species === 'tiger' && !female(run)) {
    return [
      { label: 'Grow up', done: !young },
      { label: `Mark ${MALE_MARKS} places as your territory`, done: terr.length >= MALE_MARKS, note: terr.length ? terr.map((id) => LOCATIONS[id].name).join(', ') : undefined },
      ...Array.from({ length: LITTERS_NEED }, (_, i) => i).map((i) => ({ label: `Father a litter (${i + 1}/${LITTERS_NEED})`, done: run.litters > i })),
    ];
  }
  if (run.species === 'tiger') {
    const has = terr.length >= TERRITORY_NEED;
    return [
      { label: 'Grow up', done: !young },
      { label: 'Mark a territory', done: has, note: has ? LOCATIONS[terr[0]].name : undefined },
      { label: 'Call a mate', done: !!b },
      { label: 'Carry the cubs', done: !!b && b.stage !== 'carrying' },
      { label: 'Make a den', done: past(run, 'ready') },
      { label: 'Nurse the cubs', done: past(run, 'den') },
      { label: `Teach them to hunt (${b?.stage === 'teach' ? b.hunts ?? 0 : 0}/${TEACH_KILLS})`, done: false },
    ];
  }
  return [
    { label: 'Grow up', done: !young },
    { label: 'Leave your family', done: past(run, 'home') },
    { label: 'Find a mate', done: past(run, 'alone') },
    { label: female(run) ? 'Bond with him' : 'Bond with her and hunt together', done: past(run, 'paired') },
    { label: female(run) ? 'Carry the pups' : 'Wait for the pups', done: past(run, 'carrying') },
    { label: female(run) ? 'Dig a den' : 'Help dig a den', done: past(run, 'ready') },
    { label: female(run) ? 'Guard the pups' : 'Feed the den', done: past(run, 'den') },
    { label: 'Lead the pups on their first hunt', done: false },
  ];
}

/** What stands in the way of the stage the animal is on, and what to do next, for the Goal sheet. */
export function familyBlockers(run: RunState): { blockers: string[]; next?: string; notes: string[] } {
  const blockers: string[] = [];
  const notes: string[] = [];
  let next: string | undefined;
  const loc = LOCATIONS[run.loc];
  const b = run.breed;
  const terr = run.territory ?? [];
  const more = (have: number, need: number, what: string, fix: string) => `Need ${Math.max(1, Math.ceil(need - have))} more ${what}. ${fix}`;
  if (run.species === 'tiger' && !female(run)) {
    if (terr.length < MALE_MARKS) {
      if (run.loc === run.birth.loc) blockers.push('This is your mother\'s ground. A young male marks somewhere else.');
      else if (terr.includes(run.loc)) next = 'Travel to a second place and mark it.';
      else if (run.energy < 10) blockers.push(more(run.energy, 10, 'Energy', 'Rest first.'));
      else next = `Mark ${loc.name} as your territory, or travel first.`;
    } else if (!run.scent) {
      next = 'Patrol your two places and wait for a tigress\'s scent. Pass through each place to keep its mark fresh.';
    } else if (run.scent.loc !== run.loc) {
      next = `Go to ${LOCATIONS[run.scent.loc].name}: a tigress there is ready to mate.`;
    } else {
      if (run.satiety < 40) blockers.push(more(run.satiety, 40, 'Food', 'Eat first.'));
      if (run.energy < 15) blockers.push(more(run.energy, 15, 'Energy', 'Rest first.'));
      if (!blockers.length) next = 'Court the tigress. She may send you away.';
    }
    if (run.marks) {
      for (const id of terr) {
        const since = run.age - (run.marks[id] ?? run.age);
        if (since >= MARK_WARN - 2) notes.push(`Your mark at ${LOCATIONS[id].name} fades in ${turnsWord(Math.max(1, MARK_FADE - since))} unless you pass through.`);
      }
    }
    notes.push('Rival males may test you. Giving way loses a place.');
    return { blockers, next, notes };
  }
  const stage = b?.stage;
  if (run.species === 'tiger' && !b) {
    if (terr.length < TERRITORY_NEED) next = `Mark ${loc.name} as your territory, or travel first to a place you want to hold.`;
    else if (!terr.includes(run.loc)) blockers.push(`You are away from your territory. Go back to ${LOCATIONS[terr[0]].name}.`);
    else {
      if (run.cooldown > 0) blockers.push(`No male is near yet. One may come by in ${turnsWord(run.cooldown)}.`);
      if (run.satiety < 50) blockers.push(more(run.satiety, 50, 'Food', 'Eat first.'));
      if (run.energy < 20) blockers.push(more(run.energy, 20, 'Energy', 'Rest first.'));
      if (!blockers.length) next = 'Call for a mate. Males often stay away.';
    }
    return { blockers, next, notes };
  }
  switch (stage) {
    case 'home': next = 'Leave your family to find a mate. Grown wolves start packs of their own.'; break;
    case 'alone': next = 'Howl for a mate. A lone wolf may answer.'; break;
    case 'paired':
      if (run.standing < BOND_NEED) next = 'Howl with your mate and hunt deer together to build your bond.';
      else if (!female(run) && !b!.shared) next = 'Hunt a deer with her, and let her eat first.';
      else next = 'Mate, while fed and rested.';
      break;
    case 'carrying': next = `Eat and rest. The ${cubsWord(run)} come in ${turnsWord(b!.left ?? 0)}.`; break;
    case 'ready':
      if (loc.cover < DEN_COVER) blockers.push(`${loc.name} is too open for a den. Find thick cover, like Birch Edge, Deep Pines or Sheltered Glen.`);
      else next = 'Make the den here.';
      break;
    case 'den':
      if (b!.loc !== run.loc) blockers.push(`You are away from the den. Go back to ${LOCATIONS[b!.loc!].name}.`);
      else next = run.species === 'tiger' ? 'Nurse the cubs.' : female(run) ? 'Guard the pups.' : 'Bring food to the den.';
      notes.push(`If your Food drops under 15, the ${cubsWord(run)} go hungry.`);
      break;
    case 'teach': next = run.species === 'tiger' ? 'Stalk, ambush or take a calf with the cubs watching.' : 'Hunt deer with your mate. The pups run with you.'; break;
    default: break;
  }
  return { blockers, next, notes };
}
