import type { RunState, WhileResult } from '../engine';
import { trackDetail } from './analytics';
import { phContext } from './posthog';

// Detailed play events (2.2), sent to PostHog only, so a player's path through a life can be followed turn by turn
// and an error can be traced to the game state it happened in. Google Analytics keeps getting only the few summary
// events in analytics.ts. The same gates apply (website only, the Settings switch, GPC and Do Not Track), and the
// same rule: never the animal's name, never anything the player typed. Every event and field is listed in
// ANALYTICS.md; keep that file in step with this one.

type Params = Record<string, string | number | boolean | undefined>;

/** The life the last event was about, for events that come from a screen with no run at hand (abandon). */
let lastRun: RunState | null = null;

function meters(r: RunState): Params {
  return { hp: r.hp, food: Math.round(r.satiety), energy: Math.round(r.energy), safety: Math.round(r.safety) };
}

/** Attach the current game state to every PostHog event from now on, errors included. */
export function noteState(r: RunState | null): void {
  lastRun = r;
  phContext(r ? { species: r.species, sex: r.sex, turn: r.turnsTaken, place: r.loc, ...meters(r), threat_up: r.event?.kind === 'threat' } : null);
}

/** A life begins: how the animal was built (no name). */
export function trackSetup(r: RunState): void {
  noteState(r);
  const stats: Params = {};
  for (const [k, v] of Object.entries(r.stats)) stats[`stat_${k}`] = v;
  trackDetail('life_setup', {
    species: r.species,
    place: r.loc,
    traits: r.traits.join(','),
    trait_count: r.traits.length,
    birth_quirk: !!r.birthQuirk,
    ...stats,
  });
}

/** Everything one turn shows: the action and its result, then threats, goal steps, young, traits and places. */
function turnEvents(before: RunState, after: RunState, actionId: string, target: string | undefined, via: string): void {
  const rep = after.report;
  const moved = after.loc !== before.loc;
  trackDetail('turn_played', {
    species: after.species,
    turn: after.turnsTaken,
    action: actionId,
    target,
    via,
    place: before.loc,
    moved_to: moved ? after.loc : undefined,
    event: before.event?.id,
    event_kind: before.event?.kind,
    new_event: after.event && after.event.id !== before.event?.id ? after.event.id : undefined,
    ...meters(after),
    hp_change: after.hp - before.hp,
    food_change: Math.round(after.satiety - before.satiety),
    energy_change: Math.round(after.energy - before.energy),
    ended: after.ended?.type,
  });
  if (after.event?.kind === 'threat' && after.event.id !== before.event?.id) {
    trackDetail('threat_met', {
      species: after.species, turn: after.turnsTaken, place: after.loc, threat: after.event.id, predator: after.event.pred,
      warned: !!after.event.warned, caught: !!after.event.caught, ...meters(after),
    });
  }
  if (rep?.threat) {
    trackDetail('threat_result', {
      species: after.species, turn: after.turnsTaken, place: before.loc, threat: before.event?.id, predator: rep.threat.pred,
      action: actionId, outcome: rep.threat.outcome, hp_change: after.hp - before.hp,
    });
  }
  for (const s of rep?.goalSteps ?? []) {
    if (s.fresh) trackDetail('goal_step', { species: after.species, turn: after.turnsTaken, step: s.label });
  }
  for (const g of rep?.goal ?? []) {
    trackDetail('goal_change', { species: after.species, turn: after.turnsTaken, good: g.good, rank: after.rank, herd: after.herd });
  }
  if (rep?.young) {
    trackDetail('young', { species: after.species, turn: after.turnsTaken, kind: rep.young.kind, count: rep.young.count, moment: rep.young.moment, place: rep.young.place });
  }
  for (const t of after.traits) {
    if (!before.traits.includes(t)) trackDetail('trait_gained', { species: after.species, turn: after.turnsTaken, trait: t });
  }
  if (moved && !(before.visited ?? []).includes(after.loc)) {
    trackDetail('place_first_visit', { species: after.species, turn: after.turnsTaken, place: after.loc, from: before.loc });
  }
  noteState(after);
}

/** One turn played by a tap. `card` is whether its result came up as a card or as a line in the feed. */
export function trackTurn(before: RunState, after: RunState, actionId: string, target: string | undefined, card: boolean): void {
  try { turnEvents(before, after, actionId, target, card ? 'card' : 'line'); } catch { /* never break the game */ }
}

/** A one-tap repeat (fast-forward) finished: one event for the run of turns, then each turn's own events. */
export function trackRepeat(before: RunState, actionId: string, res: WhileResult): void {
  try {
    const last = res.steps[res.steps.length - 1] ?? before;
    trackDetail('fast_forward', {
      species: before.species, action: actionId, from_turn: before.turnsTaken, to_turn: last.turnsTaken,
      steps: res.steps.length, stop: res.stop, place: before.loc, ...meters(last),
    });
    let prev = before;
    for (const st of res.steps) { turnEvents(prev, st, actionId, undefined, 'fast_forward'); prev = st; }
  } catch { /* never break the game */ }
}

/** The player gave up a living animal to start a new life. */
export function trackAbandon(): void {
  const r = lastRun;
  if (!r || r.ended) return;
  trackDetail('life_abandon', { species: r.species, turn: r.turnsTaken, place: r.loc, ...meters(r) });
}

/** How a life ended, in more detail than GA's life_end. */
export function trackSummary(r: RunState): void {
  if (!r.ended) return;
  trackDetail('life_summary', {
    species: r.species, sex: r.sex, outcome: r.ended.type, turns: r.turnsTaken, place: r.loc, ...meters(r),
    litters: r.litters, rank: r.rank, herd: r.herd, rests: r.rests, gorges: r.gorges,
    places_seen: r.visited?.length, traits: r.traits.join(','),
  });
  noteState(null);
}
