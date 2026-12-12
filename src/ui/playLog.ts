import { LOCATIONS, PREDATORS, SPECIES, getView } from '../engine';
import type { Account, RollNote, RunState, WhileResult } from '../engine';
import { BUILD_DATE, VERSION } from './version';
import { STAGE_TAG } from './stage';

// The player's log: a detailed, turn-by-turn record of each life, kept on this device only. It exists so a player
// can send it along with feedback when something seems wrong. Nothing here is ever sent by the game itself: the
// feedback screen hands the text to the player's own share sheet, email or clipboard, and only when they ask.

export const LOG_KEY = 'species_log_v1';
/** How many lives are kept. The oldest goes when a new one starts. */
export const LOG_LIVES = 5;
/** The most turn entries one life keeps (a life is at most 30 turns; this is a backstop). */
const LOG_TURNS = 120;
/** The most text one turn entry can hold, so a runaway entry cannot fill the device's storage. */
const ENTRY_MAX = 4000;

export interface LifeLog {
  id: string;
  /** When the life began (or when logging began, for a life started before 1.9). */
  started: string;
  version: string;
  build: string;
  species: string;
  name?: string;
  /** The opening block: who, where, stats, traits, settings. */
  head: string[];
  /** One entry per turn (or per shortcut summary), each a few lines of text. */
  turns: string[];
  /** The last turn number logged. */
  lastTurn: number;
  /** How the life ended, once it has. */
  end?: string;
  /** Reference codes this log was sent under (1.9.1), oldest first. */
  sent?: string[];
}

interface LogStore {
  lives: LifeLog[];
  /** The id of the life in progress. */
  current?: string;
}

function readStore(): LogStore {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (v && Array.isArray(v.lives)) {
      return { lives: v.lives.filter((l: any) => l && typeof l.id === 'string' && Array.isArray(l.turns) && Array.isArray(l.head)), current: v.current };
    }
  } catch { /* a damaged log is dropped, never the game */ }
  return { lives: [] };
}

function writeStore(s: LogStore): void {
  const lives = s.lives.slice(-LOG_LIVES);
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify({ ...s, lives }));
  } catch {
    // storage full: keep fewer lives rather than none, and never let the log break the game
    try { localStorage.setItem(LOG_KEY, JSON.stringify({ ...s, lives: lives.slice(-1) })); } catch { /* give up quietly */ }
  }
}

/** The lives on record, newest first. */
export function loggedLives(): LifeLog[] {
  return readStore().lives.slice().reverse();
}

/** Note that a life's log was sent and got this reference code. */
export function markLogSent(id: string, code: string): void {
  const s = readStore();
  const l = s.lives.find((x) => x.id === id);
  if (!l) return;
  l.sent = [...(l.sent ?? []), code].slice(-5);
  writeStore(s);
}

export function clearLogs(): void {
  try { localStorage.removeItem(LOG_KEY); } catch { /* ignore */ }
}

// ---------- describing a moment ----------

const r0 = (n: number) => Math.round(n);
const place = (id: string) => LOCATIONS[id]?.name ?? id;

function meters(run: RunState): string {
  const v = getView(run);
  const parts = [`Health ${Math.max(0, run.hp)}/${v.maxHp}`, `Food ${r0(run.satiety)}`, `Energy ${r0(run.energy)}`, `Safety ${r0(run.safety)}`];
  if (run.exhaustion) parts.push(`${run.exhaustion} turns on empty`);
  return parts.join(', ');
}

function goalState(run: RunState): string {
  const parts: string[] = [];
  if (run.species === 'mouse') {
    parts.push(`litters ${run.litters}/2`);
    if (run.nest) parts.push(`nest at ${place(run.nest.loc)}: ${run.nest.pups} pups, ${run.nest.turnsLeft} turns to wean`);
    if (run.mateCall) parts.push('a mate is calling');
  } else {
    parts.push(`rank ${run.rank}`, `rank progress ${run.standing.toFixed(1)}`);
    if (run.species === 'deer') parts.push(`herd ${run.herd}`);
    if (run.cooldown) parts.push(`recovering ${run.cooldown}`);
  }
  return parts.join(', ');
}

function where(run: RunState): string {
  const v = getView(run);
  const loc = LOCATIONS[run.loc];
  return `${v.seasonName}, ${place(run.loc)} (${loc?.biome ?? '?'}, cover ${loc?.cover ?? '?'}, ${v.foodHere.toLowerCase()}), ${v.stage}`;
}

function eventLine(run: RunState): string | null {
  const e = run.event;
  if (!e) return null;
  const flags = [e.kind, e.pred, e.warned ? 'warned early' : '', e.caught ? 'caught resting' : ''].filter(Boolean).join(', ');
  return `${e.name} [${flags}]`;
}

function predators(run: RunState): string {
  const ps = run.world?.preds ?? [];
  if (!ps.length) return 'none';
  // grouped by place, this place first: "here (Clover Field): Hawk x2, Fox; Open Meadow: Fox"
  const by = new Map<string, Map<string, number>>();
  for (const p of ps) {
    const at = by.get(p.loc) ?? new Map<string, number>();
    const name = PREDATORS[p.id]?.name ?? p.id;
    at.set(name, (at.get(name) ?? 0) + 1);
    by.set(p.loc, at);
  }
  const ids = [...by.keys()].sort((a, b) => (a === run.loc ? -1 : b === run.loc ? 1 : place(a).localeCompare(place(b))));
  return ids.map((id) => `${id === run.loc ? `here (${place(id)})` : place(id)}: ${[...by.get(id)!].map(([n, c]) => (c > 1 ? `${n} x${c}` : n)).join(', ')}`).join('; ')
    + (by.has(run.loc) ? '' : '; none here');
}

export function rollLine(r: RollNote): string {
  const bits: string[] = [r.what];
  if (r.chance !== undefined) bits.push(`${r.chance}%`);
  if (r.roll !== undefined) bits.push(`rolled ${r.roll}`);
  if (r.ok !== undefined) bits.push(r.ok ? 'yes' : 'no');
  if (r.detail) bits.push(`(${r.detail})`);
  return bits.join(' ');
}

function delta(a: number, b: number, label: string): string | null {
  const d = r0(b) - r0(a);
  return d ? `${label} ${d > 0 ? '+' : ''}${d}` : null;
}

function changes(before: RunState, after: RunState): string {
  const list = [
    delta(Math.max(0, before.hp), Math.max(0, after.hp), 'Health'), delta(before.satiety, after.satiety, 'Food'),
    delta(before.energy, after.energy, 'Energy'), delta(before.safety, after.safety, 'Safety'),
    delta(before.herd, after.herd, 'Herd'), delta(before.rank, after.rank, 'Rank'),
    delta(before.litters, after.litters, 'Litters'),
  ].filter(Boolean);
  return list.length ? list.join(', ') : 'no change';
}

function settingsLine(account: Account, run: RunState): string {
  const s = account.settings;
  return [
    `sound ${s.sound ? 'on' : 'off'}`, `music ${s.music ? 'on' : 'off'}`, `actions ${s.actionList ? 'as a list' : 'as a grid'}`,
    `${s.classicScene ? 'classic' : 'pixel'} scene`, `tips ${account.tutorial.tipsOff ? 'off' : 'on'}`,
    `odds on buttons ${run.showOdds ? 'shown' : 'hidden'}`, `sight tier ${run.visibilityTier}`,
  ].join(', ');
}

function headOf(account: Account, run: RunState, note?: string): string[] {
  const stats = Object.entries(run.stats).map(([k, v]) => `${k} ${v}`).join(', ');
  const lines = [
    `Species ${SPECIES[run.species]?.name ?? run.species}${run.name ? ` named ${run.name}` : ''}`,
    `Game ${VERSION} (build ${BUILD_DATE}${STAGE_TAG}), rules ${run.rules ?? '?'}`,
    `Account level ${account.level}, ${account.lives} lives before this one`,
    `Settings: ${settingsLine(account, run)}`,
    `Stats: ${stats}`,
    `Mutations: ${run.traits.length ? run.traits.map((t) => `${t} tier ${run.traitTiers[t] ?? 1}`).join(', ') : 'none'}`,
    ...(run.mutation ? [run.mutation] : []),
    `Birth: ${run.birth.lines.join(' ')} (luck ${run.birth.luck}, litter ${run.birth.litter}, neighbours ${run.birth.neighbours}, season start ${run.startOffset})`,
    `Device: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown'}`,
  ];
  if (note) lines.push(note);
  return lines;
}

/** The arrival of a newborn: where it starts and the first turn's event, with its roll. */
function birthEntry(run: RunState): string {
  const rep = run.report;
  const lines = [
    '-- Born --',
    `At: ${where(run)}`,
    `Meters: ${meters(run)}`,
    ...(rep?.rolls?.length ? [`Rolls: ${rep.rolls.map(rollLine).join('; ')}`] : []),
    ...(eventLine(run) ? [`Event now: ${eventLine(run)}`] : []),
    `Predators: ${predators(run)}`,
  ];
  return lines.join('\n');
}

function cap(text: string): string {
  return text.length > ENTRY_MAX ? `${text.slice(0, ENTRY_MAX)}\n(entry cut short)` : text;
}

// ---------- writing ----------

/** A new life has begun. */
export function logLifeStart(account: Account, run: RunState): void {
  const s = readStore();
  const id = `${Date.now().toString(36)}-${run.birth.seed}`;
  const life: LifeLog = {
    id, started: new Date().toISOString(), version: VERSION, build: BUILD_DATE, species: run.species, name: run.name,
    head: headOf(account, run), turns: [cap(birthEntry(run))], lastTurn: 0,
  };
  s.lives.push(life);
  s.current = id;
  writeStore(s);
}

/** The life in progress, or a new entry for one begun before logging existed (or whose log was cleared). */
function currentLife(s: LogStore, account: Account, run: RunState): LifeLog {
  const cur = s.lives.find((l) => l.id === s.current);
  if (cur && !cur.end && cur.species === run.species && cur.name === run.name && cur.lastTurn <= run.age) return cur;
  const life: LifeLog = {
    id: `${Date.now().toString(36)}-${run.birth.seed}`, started: new Date().toISOString(), version: VERSION, build: BUILD_DATE,
    species: run.species, name: run.name,
    head: headOf(account, run, `Logging began at turn ${run.age + 1}; earlier turns are summarised from the story log only.`),
    turns: run.history.length ? [cap(['-- Earlier (story only) --', ...run.history.slice(-40)].join('\n'))] : [],
    lastTurn: run.age,
  };
  s.lives.push(life);
  s.current = life.id;
  return life;
}

interface TurnHow {
  /** The shortcut this turn was played by, and which of its turns it was. */
  shortcut?: { label: string; step: number; of: number };
  /** The target picked, for Travel. */
  target?: string;
}

function turnEntry(before: RunState, after: RunState, actionId: string, how: TurnHow): string {
  const rep = after.report;
  const offered = getView(before).actions;
  const chosen = offered.find((a) => a.id === actionId);
  const tried = chosen ? `${chosen.label}${how.target ? `: ${place(how.target)}` : ''}` : actionId;
  const blocked = offered.filter((a) => a.disabled).map((a) => `${a.label} (${a.disabled})`);
  const lines: string[] = [];
  if (after.turnsTaken === before.turnsTaken) {
    lines.push(`-- Turn ${before.age + 1}: not played --`, `Tried: ${tried}, which could not be done${chosen?.disabled ? ` (${chosen.disabled})` : ''}.`);
    return lines.join('\n');
  }
  lines.push(`-- Turn ${rep?.turn ?? before.age + 1} --`, `At: ${where(before)}`, `Before: ${meters(before)}; ${goalState(before)}`);
  const ev = eventLine(before);
  if (ev) lines.push(`Facing: ${ev}`);
  lines.push(`Offered: ${offered.map((a) => a.id + (a.disabled ? '(x)' : '')).join(', ')}`);
  if (blocked.length) lines.push(`Not available: ${blocked.join('; ')}`);
  lines.push(`Chose: ${tried}${how.shortcut ? ` [${how.shortcut.label}, turn ${how.shortcut.step} of ${how.shortcut.of}]` : ''}`);
  if (rep?.rolls?.length) lines.push(`Rolls: ${rep.rolls.map(rollLine).join('; ')}`);
  if (rep?.resolve.length) lines.push(`Result: ${rep.resolve.join(' ')}`);
  if (rep?.arrival.length) lines.push(`Next turn: ${rep.arrival.join(' ')}`);
  if (rep?.envHits?.length) lines.push(`Hurt by: ${rep.envHits.map((h) => `${h.cause} -${h.hp}`).join(', ')}`);
  if (rep?.threat) lines.push(`Threat outcome: ${rep.threat.name}, ${rep.threat.outcome}`);
  lines.push(`After: ${meters(after)}; ${goalState(after)}`, `Change: ${changes(before, after)}`);
  if (!after.ended) {
    if (after.loc !== before.loc) lines.push(`Now at: ${where(after)}`);
    const evNow = eventLine(after);
    lines.push(`Event now: ${evNow ?? 'nothing'}${after.quietStreak ? ` (quiet turns in a row: ${after.quietStreak})` : ''}`);
  }
  lines.push(`Predators: ${predators(after)}`);
  if (after.ended) lines.push(`ENDED: ${after.ended.type}, ${after.ended.cause}`);
  return lines.join('\n');
}

function push(life: LifeLog, entry: string, after: RunState) {
  if (life.turns.length >= LOG_TURNS) life.turns.splice(1, 1); // keep the birth entry, drop the oldest turn
  life.turns.push(cap(entry));
  life.lastTurn = after.age;
  if (after.ended && !life.end) life.end = `${after.ended.type}: ${after.ended.cause}`;
}

/** One turn was played (or tried). Never throws: the log must not break the game. */
export function logTurn(account: Account, before: RunState, after: RunState, actionId: string, target?: string): void {
  try {
    const s = readStore();
    const life = currentLife(s, account, before);
    push(life, turnEntry(before, after, actionId, { target }), after);
    writeStore(s);
  } catch { /* ignore */ }
}

/** A shortcut ran: each of its turns, then why it stopped. */
export function logShortcut(account: Account, before: RunState, actionId: string, label: string, res: WhileResult): void {
  try {
    const s = readStore();
    const life = currentLife(s, account, before);
    let prev = before;
    res.steps.forEach((step, i) => {
      push(life, turnEntry(prev, step, actionId, { shortcut: { label, step: i + 1, of: res.steps.length } }), step);
      prev = step;
    });
    push(life, `-- ${label}: ${res.steps.length} turn${res.steps.length === 1 ? '' : 's'}, stopped (${res.stop}) --\n${res.why}`, res.run);
    writeStore(s);
  } catch { /* ignore */ }
}

/** The player left the life's ending screen: the life is closed. */
export function logLifeDone(): void {
  const s = readStore();
  if (!s.current) return;
  delete s.current;
  writeStore(s);
}

// ---------- reading ----------

export function lifeTitle(l: LifeLog): string {
  const sp = SPECIES[l.species as keyof typeof SPECIES]?.name ?? l.species;
  const when = new Date(l.started);
  const at = Number.isNaN(when.getTime()) ? '' : ` · ${when.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
  const how = l.end ? l.end.split(':')[0].replace('old_age', 'old age') : 'in progress';
  const sent = l.sent?.length ? ` · sent ${l.sent[l.sent.length - 1]}` : '';
  return `${sp}${l.name ? ` ${l.name}` : ''} · ${l.lastTurn} turns · ${how}${at}${sent}`;
}

/** The whole log of one life as text, with the player's note on top if they wrote one. */
export function formatLife(l: LifeLog, note?: string): string {
  return [
    `Species play log`,
    `Life started ${l.started}, logged by v${l.version} (build ${l.build}); sent from v${VERSION}`,
    ...(note && note.trim() ? ['', `Player's note: ${note.trim()}`] : []),
    '',
    ...l.head,
    `Ended: ${l.end ?? 'still in progress'}`,
    '',
    l.turns.join('\n\n'),
    '',
  ].join('\n');
}

export function logFileName(l: LifeLog): string {
  const day = l.started.slice(0, 10) || 'log';
  return `species-log-${l.species}-${day}-${l.id.split('-')[0]}.txt`;
}
