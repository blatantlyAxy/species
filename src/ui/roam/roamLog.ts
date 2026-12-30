// Free roam's play log (2.10.7, his note, Dec 30: "Logs were also not available"). Before this, only the board game
// wrote the life's log, so the feedback screen never had a free-roam life to send. This writes each free-roam life
// to the same log on the device (playLog.ts): the story is each line the game showed, grouped by day, and the sealed
// detail is where the animal was and how its meters stood. Nothing leaves the device unless the player sends it.
import { birthLuck, goalOf, metersOf, placeName, SEASON_NAMES, seasonNow, timeOf, type RoamState } from './roamWorld';
import { logRoamBegin, logRoamEnd, logRoamLine, roamLogOpen } from '../playLog';

const idOf = (s: RoamState) => `roam-${s.seed.toString(36)}-${s.species}-${s.run.sex}`;
const r0 = (n: number) => Math.round(n);

function meters(s: RoamState): string {
  const m = metersOf(s);
  return `Health ${r0(m.health)}, Food ${r0(m.food)}, Water ${r0(m.water)}, Energy ${r0(m.energy)}`;
}
const dayHead = (s: RoamState) => `${SEASON_NAMES[seasonNow(s)]}, ${placeName(s.run.loc)} · ${meters(s)}`;
function detail(s: RoamState): string {
  const g = goalOf(s);
  return [
    `At ${s.pos.x},${s.pos.y} (${s.run.loc}), ${timeOf(s.t)} t=${s.t.toFixed(2)}, age ${s.run.age}, steps ${s.steps}`,
    `Meters: ${meters(s)}`,
    `Goal: ${g.chip}${g.next ? ` · next: ${g.next}` : ''}`,
    ...(s.encounter ? [`Threat: ${s.encounter.pred}${s.encounter.done ? `, ${s.encounter.done.choice} -> ${s.encounter.done.outcome}` : ''}`] : []),
    ...(s.wolf ? [`Hunter on the map at ${s.wolf.at.x},${s.wolf.at.y}${s.wolf.seen ? ', seen' : ''}`] : []),
    ...(s.moment ? [`Moment: ${s.moment.kind} ${s.moment.phase}`] : []),
  ].join('\n');
}
const clean = (_s: RoamState, text: string) => text.replace(/\s+/g, ' ').trim();
const stamp = (s: RoamState) => `[${timeOf(s.t)}]`;

function begin(s: RoamState, note?: string): void {
  const luck = birthLuck(s);
  const g = goalOf(s);
  const head = [
    `Free roam · ${s.species}, ${s.run.sex}${s.run.name ? ` "${s.run.name}"` : ''} · born day ${s.day} in ${SEASON_NAMES[seasonNow(s)]}`,
    `Birth luck: ${luck.title}`,
    `Goal: ${g.goal}`,
    ...(note ? [note] : []),
  ];
  logRoamBegin(idOf(s), s.species, head, s.day, detail(s));
  if (s.line) logRoamLine(idOf(s), s.day, dayHead(s), `${stamp(s)} ${clean(s, s.line)}`);
}

/** A new life (the same moments as trackRoamStart). */
export function roamLogStart(s: RoamState): void {
  try { begin(s); } catch { /* the log must never break the game */ }
}
/** A kept life is picked up: carry on in its log, or start one if it has none (a life begun before 2.10.7). */
export function roamLogResume(s: RoamState): void {
  try {
    if (s.ended || roamLogOpen(idOf(s))) return;
    begin(s, `Logging began on day ${s.day}; earlier days are not in this log.`);
  } catch { /* ignore */ }
}

/** What changed: a new line, a threat met and how it went, a new day, the end of the life. */
export function roamLogChange(a: RoamState, b: RoamState): void {
  if (a === b) return;
  if (a.seed !== b.seed || a.species !== b.species || a.run.sex !== b.run.sex) return;
  try {
    const id = idOf(b);
    const add = (text: string, withDetail = true) => logRoamLine(id, b.day, dayHead(b), `${stamp(b)} ${clean(b, text)}`, withDetail ? detail(b) : undefined);
    if (!a.encounter && b.encounter) add(`Threat: ${b.encounter.pred}. Choices: ${b.encounter.choices.map((c) => c.label).join(' / ')}`);
    if (b.encounter?.done && !a.encounter?.done) add(`Chose ${b.encounter.choices.find((c) => c.id === b.encounter?.done?.choice)?.label ?? b.encounter.done.choice} (${b.encounter.done.outcome}): ${b.encounter.done.text}`);
    if (b.moment && b.moment.text !== a.moment?.text) add(b.moment.text, false);
    if (b.card && b.card.id !== a.card?.id) add(`Field note: ${b.card.title}`, false);
    if (b.line && b.line !== a.line) add(b.line, false);
    if (b.ended && !a.ended) {
      const cause = clean(b, b.run.ended?.cause ?? '');
      logRoamEnd(id, `${b.ended === 'old' ? 'old_age' : b.ended}: ${cause || b.ended}`.slice(0, 300), detail(b));
    }
  } catch { /* ignore */ }
}
