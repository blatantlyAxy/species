import { EVENTS, getView, meterAlerts, stageOf } from '../../engine';
import type { PredatorId, RunState } from '../../engine';
import type { SfxId } from './recipes';

// Which sounds a turn makes. Pure: it compares the run before and after the action and reads the turn report.
// "now" plays as you act, with the result card. "next" plays when the card goes and the new turn shows,
// so a predator's cry arrives with the predator.

const ACTION_SFX: Record<string, SfxId> = {
  eat: 'eat', eat_again: 'eat', forage: 'eat', scavenge: 'eat', risky: 'eat',
  hunt_small: 'hunt', hunt_deer: 'hunt', stoop: 'hunt', soar: 'step',
  rest: 'rest', sleep_on: 'rest', wake: 'call', travel: 'step', nurse: 'nurse', breed: 'nest', howl: 'howl', settle: 'nest',
  challenge: 'clash', vie: 'clash', fight: 'clash',
  hide: 'hide', bolt: 'dash', warn: 'call', submit: 'yield',
};

/** Each hunter's arrival sound. A Record, so a new predator without a sound fails the typecheck (1.12.3). */
export const THREAT_SFX: Record<PredatorId, SfxId> = {
  hawk: 'threat_hawk', fox: 'threat_fox', wolf: 'threat_wolf', rival: 'threat_rival',
  rival_tiger: 'threat_rival_tiger', swallow: 'threat_swallow', trout: 'threat_trout',
  // 1.18: the hawk's own threats, on sounds the game already has
  rival_hawk: 'threat_hawk', crows: 'threat_rival',
};

export interface TurnSounds { now: SfxId[]; next: SfxId[] }

const SEASON_OF = (r: RunState) => getView(r).seasonName;

/** Health at a fifth or less, or Energy at 0: the two warnings that can kill you next turn. */
function inDanger(r: RunState): boolean {
  return meterAlerts(getView(r)).some((a) => a.level === 'bad' && (a.meter === 'hp' || a.label === 'Exhausted'));
}

export function turnSounds(before: RunState, after: RunState): TurnSounds {
  const rep = after.report;
  const now: SfxId[] = [];
  const next: SfxId[] = [];
  if (!rep || rep.turn === 0 || after.turnsTaken === before.turnsTaken) return { now, next };

  const actSfx = rep.hunt ? 'hunt' : rep.actionId ? ACTION_SFX[rep.actionId] : undefined;
  if (actSfx) now.push(actSfx);

  // how it went
  if (after.ended) {
    now.push(after.ended.type === 'win' ? 'victory' : after.ended.type === 'old_age' ? 'oldage' : 'death');
    return { now, next };
  }
  if (rep.threat?.outcome === 'safe') now.push('escape');
  else if (rep.afterArrival.hp < rep.before.hp) now.push('hurt');

  // goal moments
  if (after.litters > before.litters) now.push('weaned');
  else if (!before.nest && after.nest) now.push('nest');
  if (after.rank < before.rank) now.push('rankup');

  // the new turn
  if (stageOf(after) !== stageOf(before)) next.push('grow');
  else if (SEASON_OF(after) !== SEASON_OF(before)) next.push('season');
  const ev = after.event;
  const effect = ev ? EVENTS.find((e) => e.id === ev.id)?.effect : undefined;
  if (ev && ev.name === rep.newEvent) {
    if (ev.kind === 'threat' && ev.pred) next.push(THREAT_SFX[ev.pred]);
    else if (ev.kind === 'windfall') next.push('windfall');
    else if (effect === 'rain') next.push('rain');
    else if (effect === 'cold') next.push('wind');
    else if (effect === 'sick') next.push('sick');
    else if (effect === 'mate') next.push('matecall');
    else if (effect === 'howl') next.push('distanthowl');
  }
  if (inDanger(after) && !inDanger(before)) next.push('warning');

  // keep it to a few sounds a turn, in a sensible order, with no repeats
  const uniq = (xs: SfxId[]) => xs.filter((x, i) => xs.indexOf(x) === i).slice(0, 3);
  return { now: uniq(now), next: uniq(next) };
}
