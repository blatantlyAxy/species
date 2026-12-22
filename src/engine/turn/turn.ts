// The turn itself: an action, then the world moves, the next turn starts, and the report is written.
import { goalDetail } from '../goal';
import { SPECIES, PREDATORS } from '../data';
import { worldStep, seasonOf, pathStep, threatsAt } from '../world';
import type { RunState, Action, TurnReport } from '../types';
import type { RestKind } from '../food';
import { DUSK, GLEN, HAWK_NEST_SEASONS, reachFrom, turnsToSpring } from './species';
import { rnd, say, withNotes } from './dice';
import { LOW_ENERGY, duskOf, fatPerSleep, sigSay, sigsOf, stageOf } from './animal';
import { beginTurn, nestAdvice } from './turnStart';
import { isSuitor, suitorExposure } from './suitors';
import { isStag } from './rut';
import { foodDef, foodExposure } from './eating';
import { restMenu } from './rest';
import { playedAs } from './repeat';
import { snapOf } from './threats';
import { checkWin, getActions, perform } from './actions';

export function act(run0: RunState, actionId0: string, target0?: string): RunState {
  const { id: actionId, target } = playedAs(run0, actionId0, target0);
  const run: RunState = structuredClone(run0);
  if (run.ended) return run;
  run.last = [];
  run.envHits = [];
  delete run.sigHits;
  const a = getActions(run).find((x) => x.id === actionId);
  // 2.1.0: a food must be on the menu, and a rest length open (a deep sleep under way carries on)
  const food = actionId === 'eat' ? a?.foods?.find((o) => o.id === target) : undefined;
  const len = actionId === 'rest' ? (a?.rests ?? restMenu(run)).find((r) => r.id === target) : undefined;
  if (!a || (a.disabled && actionId !== 'eat') || (actionId === 'eat' && (!food || food.disabled))
    || (actionId === 'rest' && (!len || (len.disabled && !(target === 'deep' && run.sleep))))) {
    say(run, 'That cannot be done right now.');
    return run;
  }
  const rolls = withNotes(() => playTurn(run, a, actionId, target));
  if (rolls.length && run.report) run.report.rolls = rolls;
  return run;
}

function playTurn(run: RunState, a: Action, actionId: string, target?: string) {
  delete run.youngNote;
  run.turnsTaken++;
  const turnNo = run.age + 1;
  const ev0 = run.event;
  const wasThreat = !!ev0 && ev0.kind === 'threat' && !!ev0.pred;
  const wasQuiet = !wasThreat;
  const before = snapOf(run);
  const rank0 = run.rank;
  const steps0 = goalDetail(run).steps;
  let label = a.label;
  if (target && a.targets) label = (actionId === 'lead' || actionId === 'follow') ? (a.targets.find((t) => t.id === target)?.label ?? a.label)
    : `${a.label}: ${a.targets.find((t) => t.id === target)?.label ?? ''}`;
  if (target && a.foods) label = a.foods.find((o) => o.id === target)?.label ?? label;
  if (target && actionId === 'rest') label = restMenu(run).find((r) => r.id === target)?.label ?? label;
  const eaten = actionId === 'eat' && target ? foodDef(target) : undefined;
  const exposure = eaten ? foodExposure(run, eaten) : suitorExposure(run, actionId);
  const wasGroggy = !!run.groggy;
  const locBefore = run.loc;
  perform(run, actionId, target);
  if (wasGroggy) delete run.groggy;
  // events that were not threats are spent after the turn
  if (wasQuiet) run.event = null;
  if (!run.ended) checkWin(run);
  const afterAction = snapOf(run);
  const resolve = run.last;
  run.last = [];
  let grew = false;
  if (!run.ended) {
    worldStep(run, () => rnd(run));
    if (run.cooldown > 0) run.cooldown--;
    run.cohesion = false;
    const wasYoung = stageOf(run) === 'juvenile';
    run.age++;
    if (wasYoung && stageOf(run) !== 'juvenile') grew = true;
    if (run.species === 'deer' && !isStag(run) && stageOf(run) === 'adult' && run.herd >= 4) run.standing += 0.5;
    if (run.age >= SPECIES[run.species].maxAge) {
      if (run.species === 'mayfly') {
        run.ended = { type: 'old_age', cause: 'Night falls. Your one day is over.' };
        say(run, 'Night falls. Your one day is over.');
      } else {
        run.ended = { type: 'old_age', cause: 'You lived a full life.' };
        say(run, 'You have grown old. Your time is done.');
      }
    } else {
      beginTurn(run, false, actionId === 'rest' ? (target as RestKind) : undefined, exposure, actionId === 'nurse');
      // a nudge before Energy runs out (1.11.0), once as it drops to LOW_ENERGY and again as it nears empty
      if (!run.ended && run.energy > 0) {
        const e = Math.round(run.energy);
        if (run.energy <= LOW_ENERGY / 2 && before.energy > LOW_ENERGY / 2) {
          say(run, `Energy nearly gone (${e}). Rest now.`);
        } else if (run.energy <= LOW_ENERGY && before.energy > LOW_ENERGY) {
          say(run, `Energy low (${e}). Rest soon.`);
        }
      }
      if (!run.ended && run.species === 'mayfly') {
        if (wasYoung && stageOf(run) !== 'juvenile') say(run, 'You shed your last skin. Your wings are ready.');
        if (run.age === duskOf(run)) duskOf(run) < DUSK ? sigSay(run, 'early_swarm', 'the swarm rises a turn early, and you rise with it.') : say(run, 'Dusk. Over the river, the swarm begins to rise.');
      }
      if (!run.ended && run.species === 'dormouse' && seasonOf(run) === 2 && (run.age === 0 || seasonOf({ ...run, age: run.age - 1 }) !== 2)) {
        say(run, `Autumn. Eat past full, then hibernate in thick cover. ${turnsToSpring(run) * fatPerSleep(run)} Fat to reach spring.`);
      }
      if (!run.ended && run.species === 'hawk' && wasYoung && stageOf(run) !== 'juvenile' && !run.nest) {
        say(run, HAWK_NEST_SEASONS.includes(seasonOf(run))
          ? 'You are mature, and can nest. Find a tall tree or crag.'
          : 'You are mature. Hawks nest high, in spring and summer.');
      }
      if (!run.ended && run.species === 'mouse' && wasYoung && stageOf(run) !== 'juvenile' && !run.nest) {
        say(run, isSuitor(run) ? 'You are grown. Follow the scent of a female nearby when it comes.' : `You are mature, and can mate. ${nestAdvice(run)}`);
      }
    }
  }
  const arrival = run.last;
  const report: TurnReport = {
    turn: turnNo, action: label, actionId, target, hunt: eaten ? eaten.cls === 'hunt' : undefined, resolve, arrival, before, afterAction, afterArrival: snapOf(run),
    newEvent: run.ended ? undefined : run.event?.name,
    envHits: run.envHits && run.envHits.length ? run.envHits : undefined,
    young: run.youngNote,
    sigs: sigsOf(run.sigHits),
  };
  if (grew && !run.ended) report.grew = true;
  if (run.loc !== locBefore) report.crossed = true;
  if (!report.sigs) delete report.sigs;
  delete run.youngNote;
  delete run.sigHits;
  // 2.1.0: a change in rank or herd is shown on the main screen, not only in the log
  const goal: { line: string; good: boolean }[] = [];
  if (run.species === 'deer' && run.rank !== rank0) {
    goal.push(run.rank < rank0
      ? { line: run.rank <= 1 ? 'You lead the herd now' : `Rank ${rank0} → ${run.rank}`, good: true }
      : { line: `Rank ${rank0} → ${run.rank}`, good: false });
  }
  if (run.species === 'deer' && report.afterArrival.herd !== before.herd) {
    const d = report.afterArrival.herd - before.herd;
    goal.push({ line: `${d < 0 ? 'Herd-mate lost' : 'Herd grows'}: Herd ${before.herd} → ${report.afterArrival.herd}`, good: d > 0 });
  }
  // 2.1.0: a goal stage done for the first time this life (Adam's note: reaching the Glen changed nothing on screen)
  if (!run.ended) {
    const steps1 = goalDetail(run).steps;
    const seen = run.goalSeen ?? [];
    const fresh = steps1.filter((s) => s.state === 'done' && !seen.includes(s.label)
      && steps0.find((o) => o.label === s.label)?.state !== 'done');
    if (fresh.length) {
      for (let i = goal.length - 1; i >= 0; i--) if (goal[i].line.startsWith('You lead')) goal.splice(i, 1);
      goal.unshift(...fresh.map((s) => ({ line: `Done: ${s.label}`, good: true })));
    }
    run.goalSeen = [...seen, ...steps1.filter((s) => s.state === 'done' && !seen.includes(s.label)).map((s) => s.label)];
    if (goal.length) {
      report.goal = goal;
      report.goalSteps = steps1.map((s) => ({ label: s.label, done: s.state === 'done', fresh: fresh.includes(s) || undefined }));
    }
  }
  if (wasThreat && ev0?.pred) {
    const killed = run.ended?.type === 'death' && afterAction.hp <= 0;
    report.threat = {
      name: ev0.name, pred: ev0.pred,
      outcome: killed ? 'killed' : afterAction.hp < before.hp ? 'hurt' : 'safe',
    };
  }
  run.report = report;
  run.last = [...resolve, ...arrival];
  run.history.push(`— Turn ${turnNo} —`, ...resolve, ...arrival);
  if (run.history.length > 80) run.history = run.history.slice(-80);
}

/** 2.1.0: for a deer moving toward the Glen, the danger it can see on the next step and the best safe way round. */
export function leadRoute(run: RunState): { foe: string; alt?: string; extra: number } | null {
  if (run.species !== 'deer') return null;
  const tier = run.aloft ? 3 : run.visibilityTier;
  const step = pathStep(run.loc, GLEN);
  if (!step.next) return null;
  // you know of the danger if you can see next door, or the wind or a stir told you this turn or the last
  const told = !!run.sensed && run.sensed.loc === step.next && run.age - run.sensed.age <= 1;
  if (tier < 1 && !told) return null;
  const foes = threatsAt(run.world, step.next, run.species);
  if (!foes.length) return null;
  const names = [...new Set(foes.map((f) => PREDATORS[f].name))];
  const foe = names.length > 1 ? 'Predators' : names[0] === 'Wolf pack' ? 'Wolves' : `A ${names[0].toLowerCase()}`;
  let alt: string | undefined; let best = Infinity;
  for (const id of reachFrom(run.species, run.loc)) {
    if (id === step.next || threatsAt(run.world, id, run.species).length) continue;
    const d = id === GLEN ? 0 : pathStep(id, GLEN).dist;
    if (d < best) { best = d; alt = id; }
  }
  return { foe, alt, extra: alt ? Math.max(0, best + 1 - step.dist) : 0 };
}
