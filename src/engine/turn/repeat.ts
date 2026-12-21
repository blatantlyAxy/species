// One tap keeps going (2.0): playing a choice turn after turn, and when the repeat stops.
import { LOCATIONS, SEASON_NAMES } from '../data';
import { seasonOf } from '../world';
import type { RunState, Action, ActiveEvent, FoodOption } from '../types';
import { OLD_EAT, PICK_AT, WEATHER, REST_TURNS } from '../food';
import type { RestKind } from '../food';
import { stageOf } from './animal';
import { YOUNG_HUNGRY, nestAdvice, weatherOf } from './turnStart';
import { foodDef, foodMenu, pickAtFor } from './eating';
import { getActions } from './actions';
import { act } from './turn';
import { isSuitor } from './suitors';

/** Rest stops itself here: well clear of the warnings, not full. */
export const WHILE_TARGET = 60;
/** Eating stops itself here: Food is full (a full meal less the turn's upkeep lands in the 90s). */
export const FOOD_FULL = 90;
/** Food or Energy under this is critical (red): dropping into it stops the repeat, once. */
export const CRITICAL = 20;
/** The most turns one tap can play. */
export const WHILE_MAX = 30;

/** The option that nurses until the young are weaned: Nurse played turn after turn (2.0). One Nurse is one turn. */
export const NURSE_ALL = 'nurse_all';

/**
 * What a tap really plays, and on what (2.1.0). "Seeds again" plays the eat action on the last food; the old
 * one-button actions (Forage, Hunt small prey, Hunt deer, Stalk, Stoop) play their food; Keep sleeping is a deep
 * sleep; a bare Rest is a nap; Nurse until weaned plays Nurse.
 */
export function playedAs(run: RunState, id: string, target?: string): { id: string; target?: string } {
  if (id === NURSE_ALL) return { id: 'nurse' };
  if (id === 'eat_again') return { id: 'eat', target: target ?? run.lastFood };
  if (id === 'sleep_on') return { id: 'rest', target: 'deep' };
  if (id === 'rest') return { id, target: target ?? 'nap' };
  const old = OLD_EAT[id]?.[run.species];
  if (old || (id === 'eat' && !target)) {
    if (target) return { id: 'eat', target };
    // an old button name (saved games, older tests) or a bare Eat: that food if it is on the menu now, else the
    // last food, else the first one that can be eaten
    const ok = foodMenu(run).filter((o) => !o.disabled);
    return { id: 'eat', target: (ok.find((o) => o.id === old) ?? ok.find((o) => o.id === run.lastFood) ?? ok[0])?.id ?? old };
  }
  return { id, target };
}

const METER_NAME = { energy: 'Energy', satiety: 'Food' } as const;

/**
 * One tap keeps these going (2.0; 2.1.0 for food and rest lengths): a food that repeats, from the eat menu or its
 * "again" button; Rest and deep sleep, which play their set turns; Nurse until weaned.
 */
export function repeatOf(run: RunState, a: Action): Action['repeat'] | undefined {
  if (a.disabled || run.event?.kind === 'threat') return undefined;
  if (a.id === NURSE_ALL) {
    return { label: run.species === 'mouse' ? 'Nursing' : run.species === 'hawk' ? 'Feeding the chicks' : 'Feeding the young', hint: `${run.species === 'hawk' ? 'Feed until fledged' : 'Nurse until weaned'}. Interrupts if threatened.` };
  }
  if (a.id === 'sleep_on') return { label: 'Sleeping', hint: 'Rest until rested. Interrupts if threatened.' };
  if (a.id === 'eat_again' && a.target && foodDef(a.target)?.repeat) {
    return { label: eatingWord(run, a.target), hint: 'Eat until sated. Interrupts if threatened.' };
  }
  return undefined;
}

function eatingWord(run: RunState, food?: string): string {
  const f = food ? foodDef(food) : undefined;
  return f?.cls === 'hunt' ? 'Hunting' : run.species === 'deer' || run.species === 'hare' ? 'Grazing' : run.species === 'moose' ? 'Browsing' : 'Foraging';
}

export type WhileStop = 'reached' | 'threat' | 'event' | 'new' | 'hurt' | 'warning' | 'loss' | 'stalled' | 'ended' | 'limit' | 'unavailable' | 'grown' | 'paused'
  | 'gone' | 'better' | 'menu' | 'woke' | 'goal';

/**
 * Does this event need the player? A threat or a mate is a choice; a carcass is a new meal to take; a windfall is
 * worth stopping a rest for (a forage already eats it). Anything else (weather, a scent, a small find, mist, a quiet
 * turn) is routine: it shows as a line in the log and never stops the repeat. Since 1.15.
 */
export function needsPlayer(ev: ActiveEvent | null | undefined, actionId?: string): boolean {
  if (!ev) return false;
  if (ev.kind === 'threat' || ev.kind === 'social') return true;
  if (ev.id === 'carcass') return true;
  // 2.1.0: a windfall is a new food on the list, not a card (the repeat stops for it as a better food)
  if (ev.id === 'stir') return true;
  // 2.2.3: your young calling for food stops a meal you keep eating, so you can go and feed them
  if (ev.id === YOUNG_HUNGRY) return true;
  void actionId;
  return false;
}

export interface WhileResult {
  /** The run after the last turn. */
  run: RunState;
  /** The run after each turn, in order; the last one is `run`. Empty if nothing could be done. */
  steps: RunState[];
  stop: WhileStop;
  /** The meter shown first on the summary card. */
  meter: 'energy' | 'satiety';
  /** One line on why it stopped, for the summary card. */
  why: string;
}

/** The condition locks on a menu, so a repeat can tell when getting hurt, growing up or growing old changed it. */
// a locked big prey: young or hurt. The young reason counts down each turn, so it is named by kind, not by its words.
const lockKind = (why?: string) => (!why ? '' : why.startsWith('You need to mature') ? 'young' : / Health$/.test(why) ? 'hurt' : '');
const lockSig = (foods: FoodOption[]) => foods.filter((o) => lockKind(o.disabled)).map((o) => `${o.id}:${lockKind(o.disabled)}`).sort().join('|');

/** Why a food left the list, in one line, from what changed. */
function goneWhy(prev: RunState, run: RunState, food: string): string {
  const f = food === PICK_AT.id ? pickAtFor(prev) : foodDef(food);
  const name = f?.short ?? 'That food';
  const w0 = weatherOf(prev);
  const w1 = weatherOf(run);
  if (w0 !== w1) {
    if (w0 === 'rain') return `The rain stopped. ${name} ${name.endsWith('s') ? 'are' : 'is'} scarce again.`;
    return `The weather turned ${WEATHER[w1].name.toLowerCase()}. No more ${name.toLowerCase()}.`;
  }
  if (seasonOf(prev) !== seasonOf(run)) return `${SEASON_NAMES[seasonOf(run)]} has come. No more ${name.toLowerCase()}.`;
  if (f?.windfall) return `The ${name.toLowerCase()} are finished.`;
  if (f?.hunt === 'kill') return 'Nothing is left of the kill.';
  const why = foodMenu(run).find((o) => o.id === food)?.disabled;
  return why ? `${name}: ${why.toLowerCase()}.` : `No more ${name.toLowerCase()} here.`;
}

/**
 * Keep one choice going turn after turn (2.0; 2.1.0 for foods and rest lengths). Each turn is an ordinary turn.
 *  - A food (the eat action with its food, or its "again" button): until Food is full. It stops for anything that
 *    needs you (see needsPlayer), lost Health, a herd-mate or young lost, Food or Energy dropping under CRITICAL,
 *    the place running out; and since 2.1.0 when the food is gone (season, spell or place), when a better food
 *    appears (once), and when your condition changes the menu.
 *  - Rest (3 turns) plays all three, stopping only for a threat. A deep sleep (5 turns) stops only for a threat or
 *    a stir; pausing one wakes you groggy (wakeEarly).
 *  - Nurse until weaned: until the young are weaned.
 * With `seen`, an event the player has never met also stops a food or nursing repeat, once, so its text can be read.
 * A threat is never answered for you.
 */
export function actWhile(run0: RunState, actionId: string, seen?: (eventId: string) => boolean, target0?: string): WhileResult {
  const { id, target } = playedAs(run0, actionId, target0 ?? getActions(run0).find((a) => a.id === actionId)?.target);
  const steps: RunState[] = [];
  let run = run0;
  const rest = id === 'rest' ? (target as RestKind) : undefined;
  const eating = id === 'eat';
  const meter: 'energy' | 'satiety' = eating ? 'satiety' : 'energy';
  const done = (stop: WhileStop, why: string): WhileResult => ({ run, steps, stop, meter, why });
  const repeats = eating ? !!(target && foodDef(target)?.repeat) : rest ? rest !== 'nap' : id === 'nurse' && actionId === NURSE_ALL;
  if (!repeats) return done('unavailable', 'That cannot be repeated.');
  const turns = rest ? (rest === 'deep' ? (run0.sleep?.left ?? REST_TURNS.deep) : REST_TURNS[rest]) : WHILE_MAX;
  let stalled = 0;
  let better = false;
  const already = eating && run0.satiety >= FOOD_FULL;
  while (steps.length < turns) {
    if (run.ended) return done('ended', run.ended.cause);
    if (eating) {
      const o = getActions(run).find((x) => x.id === 'eat')?.foods?.find((x) => x.id === target);
      if (!o || o.disabled) return steps.length ? done('gone', `Stopped: ${goneWhy(steps.length > 1 ? steps[steps.length - 2] : run0, run, target!)}`) : done('unavailable', 'That cannot be done right now.');
    } else if (rest) {
      const r = getActions(run).find((x) => x.id === 'rest')?.rests?.find((x) => x.id === rest);
      if (steps.length && rest === 'deep' && !run.sleep) return done('reached', 'You wake rested.');
      if (r?.disabled && !(rest === 'deep' && run.sleep)) return done('unavailable', steps.length ? `You can't keep at it: ${r.disabled}.` : `Not now: ${r.disabled}.`);
    } else {
      const a = getActions(run).find((x) => x.id === id);
      if (!a || a.disabled) return done('unavailable', steps.length ? `You can't keep at it: ${a?.disabled ?? 'not now'}.` : 'That cannot be done right now.');
    }
    const prev = run;
    const menu0 = eating ? foodMenu(prev) : [];
    run = act(run, id, target);
    steps.push(run);
    if (run.ended) return done('ended', run.ended.cause);
    const ev = run.event;
    if (ev?.kind === 'threat') return done('threat', `Stopped early: ${ev.name}.`);
    if (rest) {
      if (ev?.id === 'stir') return done('woke', `Stopped: ${ev.text.split('.')[0]}.`);
      if (run.report?.goal?.length) return done('goal', `Stopped early: ${run.report.goal.map((g) => g.line).join(', ')}.`);
      continue;
    }
    // growing up is when a mouse can first nest, so it never plays past it
    if (run.species === 'mouse' && stageOf(prev) === 'juvenile' && stageOf(run) !== 'juvenile' && !run.nest) {
      return done('grown', isSuitor(run) ? 'Stopped early: you are grown, and can look for a mate.' : `Stopped early: you are mature, and can mate. ${nestAdvice(run)}`);
    }
    // 2.6.7: a female's scent is the male mouse's and the jack's whole goal, so it stops the repeat
    if (isSuitor(run) && !prev.scent && run.scent) {
      return done('event', `Stopped early: ${run.species === 'hare' ? 'a jill' : 'a female'} is ready to mate at ${LOCATIONS[run.scent.loc].name}.`);
    }
    if (needsPlayer(ev, id)) return done('event', `Stopped early: ${ev!.name}.`);
    // the litter weaned is the end of nursing anyway: say so, and the card still shows the goal stage
    if (id === 'nurse' && prev.nest && !run.nest && run.herd >= prev.herd) {
      return done('reached', run.species === 'mouse' ? 'The litter is weaned.' : run.species === 'hawk' ? 'The chicks have fledged.' : 'The young are weaned.');
    }
    if (run.report?.goal?.length) return done('goal', `Stopped early: ${run.report.goal.map((g) => g.line).join(', ')}.`);
    if (run.hp < prev.hp) {
      const cause = (run.report?.envHits ?? []).map((h) => h.chip).join(', ');
      return done('hurt', `Stopped early: you lost Health${cause ? ` (${cause})` : ''}.`);
    }
    if (run.herd < prev.herd) return done('loss', 'Stopped early: a herd-mate was lost.');
    if (prev.nest && run.nest && run.nest.pups < prev.nest.pups) return done('loss', `Stopped early: a ${run.species === 'hawk' ? 'chick' : 'pup'} was lost.`);
    if (prev.nest && !run.nest) {
      if (id === 'nurse') return done('reached', run.species === 'mouse' ? 'The litter is weaned.' : run.species === 'hawk' ? 'The chicks have fledged.' : 'The young are weaned.');
      return done('loss', 'Stopped early: the nest is lost.');
    }
    // 2.1.0: an event never met before no longer stops it; only a threat or a choice does (Adam's note)
    if (already) return done('reached', `Food is ${Math.round(run.satiety)}.`);
    if (eating && run.satiety >= FOOD_FULL) return done('reached', `Food is full (${Math.round(run.satiety)}).`);
    // Food or Energy dropping into the red asks you once; already in the red when you tapped, it carries on
    for (const m of ['satiety', 'energy'] as const) {
      if (prev[m] >= CRITICAL && run[m] < CRITICAL) {
        return done('warning', `Stopped early: ${METER_NAME[m]} is down to ${Math.max(0, Math.round(run[m]))}.`);
      }
    }
    if (eating) {
      const menu1 = foodMenu(run);
      const mine = menu1.find((o) => o.id === target);
      if (!mine || mine.disabled) return done('gone', `Stopped: ${goneWhy(prev, run, target!)}`);
      if (lockSig(menu0) !== lockSig(menu1)) return done('menu', 'Stopped: your condition changed what you can eat.');
      const richer = menu1.find((o) => !o.disabled && o.id !== target && !menu0.some((p) => p.id === o.id) && o.food > mine.food);
      if (richer && !better) { better = true; return done('better', `Stopped: something better to eat, ${(foodDef(richer.id)?.label ?? richer.label).toLowerCase()}.`); }
      stalled = run.satiety > prev.satiety + 2 ? 0 : stalled + 1;
      if (stalled >= 2) {
        return done('stalled', foodDef(target!)?.cls === 'hunt' ? 'Stopped early: the hunting is poor here.' : 'Stopped early: there is little left to eat here.');
      }
    }
  }
  if (rest === 'rest') return done('reached', 'Rested 3 turns.');
  if (rest === 'deep') return done('reached', 'You wake rested.');
  return done('limit', `${steps.length} turns in a row. Tap again to keep going.`);
}
