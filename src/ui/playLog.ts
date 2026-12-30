import { frameNote } from './frame';
import { LOCATIONS, PREDATORS, SPECIES, TRAITS, getView, sexOf, traitName } from '../engine';
import type { Account, RollNote, RunState, WhileResult } from '../engine';
import { BUILD_DATE, VERSION } from './version';
import { sealText } from '../../worker/seal';
import { ensureLogKey, logKey } from './logKey';
import { STAGE_TAG } from './stage';

// The player's log: a turn-by-turn record of each life, kept on this device only. It exists so a player can send it
// along with feedback when something seems wrong. Nothing here is ever sent by the game itself: the feedback screen
// sends it, shares it or copies it only when the player asks.
//
// From 1.11.0 each life's log has two parts. The story is plain: where you were, your meters, what you faced, what
// you chose and what happened, as the game showed it. The detail (dice rolls and odds, event ids, the actions on
// offer, where every hunter was, the buttons tapped) is sealed line by line with the game server's public key
// (worker/seal.ts), so only the developer's private log page can open it. Detail waiting for a key is held in
// memory only, never written to the device in plain text.

export const LOG_KEY = 'species_log_v1';
/** How many lives are kept. The oldest goes when a new one starts. */
export const LOG_LIVES = 5;
/** The most turn entries one life keeps (a life is at most 36 turns; this is a backstop). */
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
  /** The opening block: who, stats, traits, settings, as the player saw them. */
  head: string[];
  /** The story: one plain entry per turn (or per shortcut summary), each a few lines of text. */
  turns: string[];
  /** The sealed detail, one line per entry (1.11.0). */
  sealed?: string[];
  /** 2 for a log kept the 1.11.0 way; a log without it came from an older version and is sealed whole. */
  fmt?: 2;
  /** The last turn number logged. */
  lastTurn: number;
  /** How the life ended, once it has. */
  end?: string;
  /** Reference codes this log was sent under (1.9.1), oldest first. */
  sent?: string[];
  /** 'roam' for a free-roam life (2.10.7): its entries are days, not turns. */
  kind?: 'roam';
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
  pending.length = 0;
  try { localStorage.removeItem(LOG_KEY); } catch { /* ignore */ }
}

// ---------- the sealed detail ----------

/** Detail waiting for the server's key, in memory only. */
const pending: { id: string; text: string }[] = [];
const PENDING_MAX = 300;
let chain: Promise<void> = Promise.resolve();

function queueDetail(id: string, text: string): void {
  pending.push({ id, text: cap(text) });
  if (pending.length > PENDING_MAX) pending.splice(0, pending.length - PENDING_MAX);
  flushDetails();
}

/** Seal what is waiting (and any log kept by an older version) once a key is on hand. Runs one at a time, in order. */
export function flushDetails(): Promise<void> {
  chain = chain.then(async () => {
    const key = logKey() ?? (await ensureLogKey());
    if (!key) return;
    // seal first, then read the store fresh and apply, with no waiting in between, so nothing written meanwhile is lost
    const legacy = new Map<string, string>();
    for (const l of readStore().lives) {
      if (l.fmt === 2) continue;
      const whole = [...l.head, `Ended: ${l.end ?? 'still in progress'}`, '', l.turns.join('\n\n')].join('\n');
      legacy.set(l.id, await sealText(key, `== Logged by v${l.version} before logs were private ==\n${whole}`));
    }
    const take = pending.splice(0, pending.length);
    const done: { id: string; line: string }[] = [];
    for (const d of take) done.push({ id: d.id, line: await sealText(key, d.text) });
    const s = readStore();
    let changed = false;
    for (const l of s.lives) {
      const blob = legacy.get(l.id);
      if (l.fmt === 2 || !blob) continue;
      l.sealed = [blob];
      l.head = [...l.head.slice(0, 2), `Logged by v${l.version}, before logs were private: the whole record is sealed.`];
      l.turns = [];
      l.fmt = 2;
      changed = true;
    }
    for (const d of done) {
      const life = s.lives.find((l) => l.id === d.id);
      if (!life) continue;
      const sealed = (life.sealed ??= []);
      sealed.push(d.line);
      if (sealed.length > LOG_TURNS + 4) sealed.splice(2, 1); // keep the opening and the birth, drop the oldest turn
      changed = true;
    }
    if (changed) writeStore(s);
  }).catch(() => { /* sealing must never break the game */ });
  return chain;
}

/** For tests: wait until everything queued so far has been sealed (or found no key). */
export function sealingDone(): Promise<void> {
  return chain;
}

// ---------- buttons tapped ----------

const taps: string[] = [];
const TAPS_MAX = 60;

/** Note a button the player tapped, by its words. Kept only in the sealed detail of the next turn. */
export function noteTap(label: string): void {
  const t = label.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!t) return;
  taps.push(t);
  if (taps.length > TAPS_MAX) taps.splice(0, taps.length - TAPS_MAX);
}

function takeTaps(): string | null {
  if (!taps.length) return null;
  const line = `Taps: ${taps.join(' > ')}`;
  taps.length = 0;
  return line;
}

// ---------- describing a moment ----------

const r0 = (n: number) => Math.round(n);
const place = (id: string) => LOCATIONS[id]?.name ?? id;

function meters(run: RunState): string {
  const v = getView(run);
  const parts = [`Health ${Math.max(0, run.hp)}/${v.maxHp}`, `Food ${r0(run.satiety)}`, `Energy ${r0(run.energy)}`, `Safety ${r0(run.safety)}`];
  if (run.exhaustion) parts.push(`${run.exhaustion} ${run.exhaustion === 1 ? 'turn' : 'turns'} on empty`);
  return parts.join(', ');
}

function goalState(run: RunState): string {
  const parts: string[] = [];
  if ((run.species === 'mouse' || run.species === 'hare') && run.sex === 'male') {
    // 2.6.7: a male mouse or a jack
    parts.push('male', `litters fathered ${run.litters}/2`);
    if (run.sired?.length) parts.push(`fathered at ${run.sired.map(place).join(', ')}`);
    if (run.scent) parts.push(`female scent at ${place(run.scent.loc)}${run.scent.rival ? ' (a rival male is there)' : ''}`);
  } else if (run.species === 'mouse') {
    parts.push(`litters ${run.litters}/2`);
    if (run.nest) parts.push(`nest at ${place(run.nest.loc)}: ${run.nest.pups} ${run.nest.pups === 1 ? 'pup' : 'pups'}, ${run.nest.turnsLeft} ${run.nest.turnsLeft === 1 ? 'turn' : 'turns'} to wean`);
    if (run.mateCall) parts.push('a mate is calling');
  } else if (run.species === 'tiger' || run.species === 'wolf') {
    // 2.6.0: male and female lives
    parts.push(run.sex ?? 'male');
    if (run.species === 'tiger') parts.push(`territory ${(run.territory ?? []).map(place).join(', ') || 'none'}`);
    if (run.species === 'tiger' && run.sex !== 'female') parts.push(`litters ${run.litters}/3`);
    if (run.scent) parts.push(`tigress scent at ${place(run.scent.loc)}`);
    const b = run.breed;
    if (b) parts.push(`family: ${b.stage}${b.left !== undefined ? ` (${b.left} left)` : ''}${b.loc ? ` at ${place(b.loc)}` : ''}${b.young ? `, ${b.young} young` : ''}${b.hunts !== undefined ? `, ${b.hunts} hunts` : ''}`);
    if (run.species === 'wolf' && b?.stage === 'paired') parts.push(`bond ${run.standing.toFixed(1)}`);
  } else if (run.species === 'hare') {
    parts.push(`litters ${run.litters}/1`);
    if (run.nest) parts.push(`young at ${place(run.nest.loc)}: ${run.nest.pups}, ${run.nest.turnsLeft} ${run.nest.turnsLeft === 1 ? 'turn' : 'turns'} to wean`);
  } else if (run.species === 'moose') {
    parts.push(`rut wins ${run.standing}`);
    if (run.cooldown) parts.push(`recovering ${run.cooldown}`);
  } else if (run.species === 'mayfly') {
    parts.push(run.mated ? 'mated' : 'not mated yet');
  } else if (run.species === 'dormouse') {
    parts.push(`fat ${run.fat ?? 0}`);
  } else if (run.species === 'hawk') {
    parts.push(`broods ${run.litters}/1`);
    if (run.nest) parts.push(`nest at ${place(run.nest.loc)}: ${run.nest.pups} ${run.nest.pups === 1 ? 'chick' : 'chicks'}, ${run.nest.turnsLeft} ${run.nest.turnsLeft === 1 ? 'feed' : 'feeds'} to fledge`);
    if (run.aloft) parts.push('soaring');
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

function settingsLine(account: Account, run: RunState, detail = true): string {
  const s = account.settings;
  const all = [
    `sound ${s.sound ? 'on' : 'off'}`, `music ${s.music ? 'on' : 'off'}`, `actions ${s.actionList ? 'as a list' : 'as a grid'}`,
    `${s.classicScene ? 'classic' : 'pixel'} scene`, `tips ${account.tutorial.tipsOff ? 'off' : 'on'}`,
    `odds on buttons ${run.showOdds ? 'shown' : 'hidden'}`,
  ];
  if (detail) all.push(`sight tier ${run.visibilityTier}`);
  return all.join(', ');
}

/** The opening block as the player saw it: no luck numbers, seed or hidden settings. */
function plainHead(account: Account, run: RunState, note?: string): string[] {
  const stats = Object.entries(run.stats).map(([k, v]) => `${k} ${v}`).join(', ');
  const lines = [
    `Species ${SPECIES[run.species]?.name ?? run.species}${run.name ? ` named ${run.name}` : ''}`,
    `Game ${VERSION} (build ${BUILD_DATE}${STAGE_TAG})`,
    `Account level ${account.level}, ${account.lives} lives before this one`,
    `Settings: ${settingsLine(account, run, false)}`,
    `Stats: ${stats}`,
    `Mutations: ${run.traits.length ? run.traits.map((t) => (TRAITS[t] ? traitName(t, sexOf(run)) : t)).join(', ') : 'none'}`,
    ...(run.birthQuirk ? [run.birthQuirk] : []),
    `Birth: ${run.birth.lines.join(' ')}`,
    `Device: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown'}`,
    frameNote(),
  ];
  if (note) lines.push(note);
  return lines;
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
    ...(run.birthQuirk ? [run.birthQuirk] : []),
    `Birth: ${run.birth.lines.join(' ')} (luck ${run.birth.luck}, litter ${run.birth.litter}, neighbours ${run.birth.neighbours}, season start ${run.startOffset})`,
    `Device: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown'}`,
    frameNote(),
  ];
  if (note) lines.push(note);
  return lines;
}

/** The arrival of a newborn, in detail: where it starts and the first turn's event, with its roll. */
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

/** The arrival of a newborn, as the player saw it. */
function birthStory(run: RunState): string {
  return [
    `-- Born · ${getView(run).seasonName}, ${place(run.loc)} --`,
    meters(run),
    ...(run.event && run.event.kind !== 'quiet' ? [`Facing: ${run.event.name}`] : []),
  ].join('\n');
}

function cap(text: string): string {
  return text.length > ENTRY_MAX ? `${text.slice(0, ENTRY_MAX)}\n(entry cut short)` : text;
}

// ---------- writing ----------

function newLife(account: Account, run: RunState, note?: string): LifeLog {
  return {
    id: `${Date.now().toString(36)}-${run.birth.seed}`, started: new Date().toISOString(), version: VERSION, build: BUILD_DATE,
    species: run.species, name: run.name, head: plainHead(account, run, note), turns: [], sealed: [], lastTurn: run.age, fmt: 2,
  };
}

/** A new life has begun. */
export function logLifeStart(account: Account, run: RunState): void {
  try {
    const s = readStore();
    const life = newLife(account, run);
    life.turns.push(cap(birthStory(run)));
    s.lives.push(life);
    s.current = life.id;
    writeStore(s);
    const tapped = takeTaps();
    queueDetail(life.id, ['== Opening ==', ...headOf(account, run)].join('\n'));
    queueDetail(life.id, [birthEntry(run), ...(tapped ? [tapped] : [])].join('\n'));
  } catch { /* the log must not break the game */ }
}

/** The life in progress, or a new entry for one begun before logging existed (or whose log was cleared). */
function currentLife(s: LogStore, account: Account, run: RunState): LifeLog {
  const cur = s.lives.find((l) => l.id === s.current);
  if (cur && cur.fmt === 2 && !cur.end && cur.species === run.species && cur.name === run.name && cur.lastTurn <= run.age) return cur;
  const life = newLife(account, run, `Logging began at turn ${run.age + 1}; earlier turns are summarised from the story log only.`);
  if (run.history.length) life.turns.push(cap(['-- Earlier (story only) --', ...run.history.slice(-40)].join('\n')));
  s.lives.push(life);
  s.current = life.id;
  queueDetail(life.id, ['== Opening ==', ...headOf(account, run)].join('\n'));
  return life;
}

interface TurnHow {
  /** The shortcut this turn was played by, and which of its turns it was. */
  shortcut?: { label: string; step: number };
  /** The target picked, for Travel. */
  target?: string;
}

function chosenLabel(before: RunState, actionId: string, how: TurnHow) {
  const offered = getView(before).actions;
  const chosen = offered.find((a) => a.id === actionId);
  // 2.1.0: the food or the length of rest picked from the menu, by its own name
  const sub = how.target ? chosen?.foods?.find((o) => o.id === how.target)?.label ?? chosen?.rests?.find((o) => o.id === how.target)?.label : undefined;
  return { offered, chosen, tried: chosen ? `${chosen.label}${sub ? `: ${sub}` : how.target ? `: ${place(how.target)}` : ''}` : actionId };
}

/** One turn in detail, for the sealed part. */
function turnEntry(before: RunState, after: RunState, actionId: string, how: TurnHow): string {
  const rep = after.report;
  const { offered, chosen, tried } = chosenLabel(before, actionId, how);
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
  lines.push(`Chose: ${tried}${how.shortcut ? ` [${how.shortcut.label}, turn ${how.shortcut.step}]` : ''}`);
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

/** One turn as the player saw it: no rolls, odds, ids or hidden hunters. */
function turnStory(before: RunState, after: RunState, actionId: string, how: TurnHow): string {
  const rep = after.report;
  const { chosen, tried } = chosenLabel(before, actionId, how);
  if (after.turnsTaken === before.turnsTaken) {
    return [`-- Turn ${before.age + 1}: not played --`, `Tried: ${tried}, which could not be done${chosen?.disabled ? ` (${chosen.disabled})` : ''}.`].join('\n');
  }
  const goal = goalState(before);
  const lines = [
    `-- Turn ${rep?.turn ?? before.age + 1} · ${getView(before).seasonName}, ${place(before.loc)} --`,
    `Before: ${meters(before)}${goal ? `; ${goal}` : ''}`,
  ];
  if (before.event && before.event.kind !== 'quiet') lines.push(`Facing: ${before.event.name}`);
  lines.push(`Chose: ${tried}${how.shortcut ? ` [${how.shortcut.label}, turn ${how.shortcut.step}]` : ''}`);
  if (rep?.resolve.length) lines.push(rep.resolve.join(' '));
  if (rep?.arrival.length) lines.push(rep.arrival.join(' '));
  const goalAfter = goalState(after);
  lines.push(`After: ${meters(after)}${goalAfter ? `; ${goalAfter}` : ''}`);
  if (after.ended) lines.push(`The life ended: ${after.ended.cause}`);
  return lines.join('\n');
}

function push(life: LifeLog, entry: string, after: RunState) {
  if (life.turns.length >= LOG_TURNS) life.turns.splice(1, 1); // keep the birth entry, drop the oldest turn
  life.turns.push(cap(entry));
  life.lastTurn = after.age;
  if (after.ended && !life.end) life.end = `${after.ended.type}: ${after.ended.cause}`;
}

/** One turn was played (or tried). Never throws: the log must not break the game. */
export function logTurn(account: Account, before: RunState, after: RunState, actionId: string, target?: string, shown?: string): void {
  try {
    const s = readStore();
    const life = currentLife(s, account, before);
    push(life, turnStory(before, after, actionId, { target }), after);
    writeStore(s);
    const tapped = takeTaps();
    // shown: whether the turn came up as a card or as a line in the feed (1.15)
    queueDetail(life.id, [turnEntry(before, after, actionId, { target }), ...(shown ? [shown] : []), ...(tapped ? [tapped] : [])].join('\n'));
  } catch { /* ignore */ }
}

/** A shortcut ran: each of its turns, then why it stopped. */
export function logShortcut(account: Account, before: RunState, actionId: string, label: string, res: WhileResult): void {
  try {
    const s = readStore();
    const life = currentLife(s, account, before);
    const tapped = takeTaps();
    const details: string[] = [];
    let prev = before;
    res.steps.forEach((step, i) => {
      const how = { shortcut: { label, step: i + 1 } };
      push(life, turnStory(prev, step, actionId, how), step);
      details.push([turnEntry(prev, step, actionId, how), ...(i === 0 && tapped ? [tapped] : [])].join('\n'));
      prev = step;
    });
    const n = res.steps.length;
    const played = `${n} ${n === 1 ? 'turn' : 'turns'} played`;
    push(life, `-- ${label}: ${played}. ${res.why} --`, res.run);
    writeStore(s);
    for (const d of details) queueDetail(life.id, d);
    queueDetail(life.id, `-- ${label}: ${played}, stopped (${res.stop}) --\n${res.why}`);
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
  const how = l.end ? l.end.split(':')[0].replace('old_age', 'old age').replace(/^old$/, 'old age') : 'in progress';
  const sent = l.sent?.length ? ` · sent ${l.sent[l.sent.length - 1]}` : '';
  const unit = l.kind === 'roam' ? (l.lastTurn === 1 ? 'day' : 'days') : 'turns';
  return `${sp}${l.name ? ` ${l.name}` : ''} · ${l.lastTurn} ${unit} · ${how}${at}${sent}`;
}

/** The whole log of one life as text, with the player's note on top if they wrote one. */
export function formatLife(l: LifeLog, note?: string): string {
  const waiting = pending.filter((d) => d.id === l.id).length;
  const old = l.fmt !== 2;
  const sealed = l.sealed ?? [];
  return [
    `Species play log`,
    `Life started ${l.started}, logged by v${l.version} (build ${l.build}); sent from v${VERSION}`,
    ...(note && note.trim() ? ['', `Player's note: ${note.trim()}`] : []),
    '',
    ...(old ? [...l.head.slice(0, 2), `Logged by v${l.version}, before logs were private. Its record is left out until it can be sealed.`] : l.head),
    `Ended: ${l.end ?? 'still in progress'}`,
    '',
    ...(old ? [] : ['== Story ==', '', l.turns.join('\n\n'), '']),
    '== Detail (sealed: only the game\'s developer can open it) ==',
    ...sealed,
    ...(waiting ? [`(${waiting} ${waiting === 1 ? 'entry is' : 'entries are'} still waiting to be sealed and ${waiting === 1 ? 'is' : 'are'} not included)`] : []),
    ...(!sealed.length && !waiting ? ['(none yet)'] : []),
    '',
  ].join('\n');
}

export function logFileName(l: LifeLog): string {
  const day = l.started.slice(0, 10) || 'log';
  return `species-log-${l.species}-${day}-${l.id.split('-')[0]}.txt`;
}

// ---------- free roam (2.10.7) ----------
// Free-roam lives were never logged before 2.10.7: the board's turn log above only runs for the board game, so the
// feedback screen said "No lives logged yet" after any number of free-roam lives (his note, Dec 30, from the iPhone
// app). A free-roam life has no turns, so its story is kept one entry per day: each line the game showed, with the
// time of day, and the meters at the start of the day. The sealed detail holds where the animal was and its meters
// at each line. roam/roamLog.ts decides what to write; these keep it in the same store as the board's lives.

/** A free-roam life has begun (or logging began partway through one). */
export function logRoamBegin(id: string, species: string, head: string[], day: number, detail: string): void {
  try {
    const s = readStore();
    s.lives = s.lives.filter((l) => l.id !== id);
    s.lives.push({ id, started: new Date().toISOString(), version: VERSION, build: BUILD_DATE, species, head, turns: [], sealed: [], lastTurn: day, fmt: 2, kind: 'roam' });
    s.current = id;
    writeStore(s);
    queueDetail(id, ['== Opening ==', ...head, detail].join('\n'));
  } catch { /* the log must not break the game */ }
}

/** Whether this free-roam life is on record and still open, so a kept life picked up again goes on in the same log. */
export function roamLogOpen(id: string): boolean {
  const l = readStore().lives.find((x) => x.id === id);
  return !!l && !l.end;
}

/** One thing that happened: the line goes into the day's entry (a new entry when the day is new). */
export function logRoamLine(id: string, day: number, dayHead: string, line: string, detail?: string): void {
  try {
    const s = readStore();
    const life = s.lives.find((l) => l.id === id);
    if (!life || life.end) return;
    const head = `-- Day ${day}`;
    const last = life.turns[life.turns.length - 1];
    if (last && last.startsWith(head + ' ')) life.turns[life.turns.length - 1] = cap(`${last}\n${line}`);
    else {
      if (life.turns.length >= LOG_TURNS) life.turns.splice(1, 1);
      life.turns.push(cap(`${head} · ${dayHead} --\n${line}`));
    }
    life.lastTurn = day;
    writeStore(s);
    const tapped = takeTaps();
    if (detail || tapped) queueDetail(id, [`Day ${day}: ${line}`, ...(detail ? [detail] : []), ...(tapped ? [tapped] : [])].join('\n'));
  } catch { /* ignore */ }
}

/** The free-roam life ended. */
export function logRoamEnd(id: string, end: string, detail: string): void {
  try {
    const s = readStore();
    const life = s.lives.find((l) => l.id === id);
    if (!life || life.end) return;
    life.end = end;
    writeStore(s);
    queueDetail(id, `ENDED: ${end}\n${detail}`);
  } catch { /* ignore */ }
}
