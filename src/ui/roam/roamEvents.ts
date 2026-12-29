// Free roam's play events (his rule, Dec 29: "build it observable"), to PostHog (and the summary ones to GA too),
// with the board game's event names where they fit, so one funnel covers both. Each event is worked out by comparing
// the life's state before and after a change, so the game's own rules stay untouched. The same gates as every other
// event apply (website only, the Settings switch, GPC and Do Not Track), and the same rule: never the animal's name,
// never anything the player typed. Every event carries mode "roam"; stage, version and platform are added for every
// event in analytics.ts and posthog.ts. Every event and field is listed in ANALYTICS.md; keep that file in step.
import { track, trackDetail } from '../analytics';
import { phContext } from '../posthog';
import { birthLuck, findsOf, goalOf, metersOf, seasonNow, timeOf, youngOf, type RoamState } from './roamWorld';

type Params = Record<string, string | number | boolean | undefined>;
const MODE = 'roam';

/** Where the life stands, attached to every event from now on, errors included. */
function base(s: RoamState): Params {
  const m = metersOf(s);
  return {
    mode: MODE, species: s.species, sex: s.run.sex, day: s.day, time: timeOf(s.t), season: seasonNow(s), place: s.run.loc,
    health: Math.round(m.health), food: Math.round(m.food), water: Math.round(m.water), energy: Math.round(m.energy),
  };
}
export function noteRoam(s: RoamState | null): void {
  try { phContext(s ? { ...base(s), threat_up: !!s.encounter } : null); } catch { /* never break the game */ }
}
const send = (name: string, s: RoamState, extra: Params = {}, beacon = false) => {
  try { trackDetail(name, { ...base(s), ...extra }, beacon); } catch { /* never break the game */ }
};

/** A free-roam life begins (the same event as the board's, with free roam's own fields). */
export function trackRoamStart(s: RoamState, lives: number, practiced: boolean): void {
  try {
    track('life_start', {
      mode: MODE, species: s.species, sex: s.run.sex, life_number: lives + 1, first_life: lives === 0,
      place: s.run.loc, birth_luck: birthLuck(s).luck, season: seasonNow(s), practiced,
    });
  } catch { /* never break the game */ }
  noteRoam(s);
}
/** A kept life is picked up again. */
export function trackRoamResume(s: RoamState): void {
  try { track('life_resume', { mode: MODE, species: s.species, turn: s.day, day: s.day }); } catch { /* never break the game */ }
  noteRoam(s);
}

/** What the goal sheet shows as done, for spotting a step that has just been done. */
const doneSteps = (s: RoamState) => new Set(goalOf(s).steps.filter((x) => x.state === 'done').map((x) => x.label));
let goalMemo: { run: unknown; day: number; done: Set<string> } | null = null;
function goalDone(s: RoamState): Set<string> {
  if (goalMemo && goalMemo.run === s.run && goalMemo.day === s.day) return goalMemo.done;
  goalMemo = { run: s.run, day: s.day, done: doneSteps(s) };
  return goalMemo.done;
}

/**
 * Everything a change shows: a hunter met and how it went, a goal step done, a new place, a curious find or a new
 * note, young born, the waiting days' work, today's little goals, a new day, and the end of the life.
 */
export function trackRoamChange(a: RoamState, b: RoamState): void {
  if (a === b) return;
  // a new life (Live again) is not a change in the old one: its own life_start says it began
  if (a.seed !== b.seed || a.species !== b.species || a.run.sex !== b.run.sex) return;
  try {
    if (!a.encounter && b.encounter) {
      send('threat_met', b, { predator: b.encounter.pred, threat: b.run.event?.id, map_hunt: !!b.run.event?.id?.startsWith('roam_'), choices: b.encounter.choices.map((c) => c.id).join(',') });
    }
    if (b.encounter?.done && !a.encounter?.done) {
      send('threat_result', b, { predator: b.encounter.pred, action: b.encounter.done.choice, outcome: b.encounter.done.outcome, hp_change: Math.round(b.run.hp - a.run.hp) });
    }
    if (a.run !== b.run) {
      const before = goalDone(a), after = goalDone(b);
      for (const step of after) if (!before.has(step)) send('goal_step', b, { step });
      const va = a.run.visited ?? [], vb = b.run.visited ?? [];
      for (const pl of vb) if (!va.includes(pl)) send('place_first_visit', b, { place: pl, from: a.run.loc, steps: b.steps });
    }
    const fa = a.finds ?? [], fb = b.finds ?? [];
    for (const k of fb) if (!fa.includes(k)) send('curious_find', b, { find: findsOf(b).find((f) => f.key === k)?.kind ?? 'unknown', note: b.card?.id, new_note: !!b.card?.isNew });
    const ka = new Set(a.known ?? []);
    for (const id of b.known ?? []) if (!ka.has(id) && !fb.some((k) => !fa.includes(k))) send('note_learned', b, { note: id });
    const ya = youngOf(a)?.count ?? 0, yb = youngOf(b);
    if (ya === 0 && yb && yb.count > 0) send('young', b, { kind: yb.look, count: yb.count, moment: 'born', follow: yb.follow });
    if ((b.lessons?.n ?? 0) > (a.lessons?.n ?? 0)) send('care_done', b, { care: 'teach_young', count: b.lessons?.n });
    if ((b.home?.level ?? 0) > (a.home?.level ?? 0)) send('care_done', b, { care: 'improve_home', count: b.home?.level });
    const ga = a.ground?.done.filter(Boolean).length ?? 0, gb = b.ground?.done.filter(Boolean).length ?? 0;
    if (gb > ga) send('care_done', b, { care: 'mark_ground', count: gb, ground: b.ground?.loc, finished: !!b.ground?.until });
    for (const g of b.dayGoals ?? []) if (g.done && !(a.dayGoals ?? []).find((x) => x.id === g.id)?.done) send('little_goal', b, { goal: g.id.split(':')[0] });
    if (b.day > a.day && !b.ended) send('roam_day', b, { steps: b.steps, meals: a.today?.meals, finds: (b.finds ?? []).length, places_seen: (b.run.visited ?? []).length });
    if (b.ended && !a.ended) {
      send('life_summary', b, {
        outcome: b.ended, cause: (b.run.ended?.cause ?? '').split(b.run.name ?? '\u0000').join('').replace(/\s{2,}/g, ' ').trim().slice(0, 100),
        days: b.day, steps: b.steps, places_seen: (b.run.visited ?? []).length, finds: (b.finds ?? []).length, notes: (b.known ?? []).length,
        litters: b.run.litters, young: youngOf(b)?.count ?? 0, herd: b.run.herd, rank: b.run.rank,
      });
    }
    noteRoam(b.ended ? null : b);
  } catch { /* never break the game */ }
}

/** An action from the big or small button: what it was, and whether it did anything. */
export function trackRoamAct(a: RoamState, b: RoamState, id: string): void {
  send('roam_act', b, { act: id, ok: a !== b, food_change: Math.round(metersOf(b).food - metersOf(a).food), water_change: Math.round(b.water - a.water) });
}
/** The page is hidden or closed mid-life: where the player stopped (the board's life_leave, by beacon). */
export function trackRoamLeave(s: RoamState): void {
  if (s.ended) return;
  try { track('life_leave', { mode: MODE, species: s.species, turn: s.day, day: s.day, place: s.run.loc, screen: 'roam', threat: !!s.encounter, hp: s.run.hp }, true); } catch { /* never break the game */ }
}
/** The end screen: what the player did next. */
export function trackRoamEndAction(s: RoamState, action: 'again' | 'another' | 'title'): void {
  send('summary_action', s, { outcome: s.ended ?? undefined, action });
}

/** The practice clearing (his note, Dec 29): each step reached, and how it was left; skipped or done. */
export function trackPractice(name: 'practice_start' | 'practice_step' | 'practice_skip' | 'practice_done' | 'practice_exit', p: Params): void {
  try { trackDetail(name, { mode: MODE, ...p }); } catch { /* never break the game */ }
}
