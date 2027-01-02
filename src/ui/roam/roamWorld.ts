// Free roam slice (dev preview only, ?roam). His Dec 27 direction: walk the whole map with a D-pad, the places say
// what they hold (tall grass = food and danger, the river = water where everyone goes, your own kind standing in a
// clearing = mates), one action button that shows only when there is something to do, and only the choices are turns.
// Time runs on the day itself: the light changes while you roam and holds still while a choice is on screen.
// The map and movement live here; everything an animal does runs on the game's own engine (see the second half): its
// meters, what it can eat, its threats and their odds, growing up, the rut and its goal. Each choice runs the engine's
// own action; each dawn runs the rest of an engine turn (the world moves, upkeep, a new event, a day older). Water is
// the one meter the engine doesn't have yet: it lives here. Pure functions, no DOM; the real game's saves are untouched.

export * from './roamMap';
import { beastOf, canCatch, FOOD_CHAIN, reaction, type Beast } from './foodChain';
import { COLS, DIR, LANDMARKS, REGION, ROWS, throughGap, groundAt, near, placeBlurb, placeName, rng, walkable, zoneAt, type Dir, type LandmarkId, type Pos } from './roamMap';

// ---------- the engine underneath ----------
import { YEAR_LEN } from '../../engine/data';
import { createAccount, foodDef, foodMenu, getActions, getView, goalDetail, maxHpOf, rollBirth, SEASON_LEN, sexNoun, SPECIES, startRun } from '../../engine';
import type { Action, CodexId, FoodOption, RunState } from '../../engine';
import { perform, checkWin } from '../../engine/turn/actions';
import { beginTurn } from '../../engine/turn/turnStart';
import { duskOf } from '../../engine/turn/animal';
import { addFam, stageOf } from '../../engine/turn/animal';
import { NEST_COVER } from '../../engine/turn/species';
import { JACK_SEASONS, RIVAL_CHANCE, SIRE_NEED, SUITOR_SCENT_TURNS } from '../../engine/turn/suitors';
import { LITTERS_NEED, MALE_MARKS, SCENT_TURNS as TIGER_SCENT_TURNS } from '../../engine/turn/family';
import { sexOf } from '../../engine/sexes';
import { rnd } from '../../engine/turn/dice';
import { pathStep, seasonOf, worldStep } from '../../engine/world';
import { LOCATIONS } from '../../engine/data';

/** The engine place this region stands for: a ford on the river, where everything comes to drink. */
export const ROAM_LOC = 'shallow_ford';

// ---------- balance (Dec 27, tuned on dev for the small animals and the tiger; his to adjust) ----------
/** Water lost over a whole day while you roam (was 46). */
export const WATER_PER_DAY = 38;
/** Water one drink gives back (was 50). */
export const DRINK = 60;
/** How far, in steps, food glows when you could eat more (was 12). */
export const GLOW_REACH = 16;

// ---------- the day ----------
/** One day on the clock: light and dark together, in real time while you roam. One day is one engine turn. */
export const DAY_MS = 75_000;
export type TimeOfDay = 'morning' | 'day' | 'dusk' | 'night';
export function timeOf(t: number): TimeOfDay { return t < 0.15 ? 'morning' : t < 0.55 ? 'day' : t < 0.7 ? 'dusk' : 'night'; }

export interface Hind { id: number; at: Pos; face: 1 | -1; home: Pos; /** the tile it stepped from, and when, so the map can draw the step */ from?: Pos; moved?: number }
/** The night's hunter: its leader, and the rest of its pack walking with it (none for a fox or a lone strange wolf). */
export interface Wolf { at: Pos; seen: boolean; pack?: Pos[] }
export type Meter = 'health' | 'food' | 'water' | 'energy';
export interface Choice { id: string; label: string; hint: string }
export interface Encounter {
  title: string; text: string;
  /** the engine's hunter for this choice */
  pred: string;
  choices: Choice[];
  done?: { choice: string; outcome: 'safe' | 'hurt' | 'killed'; text: string };
}
/** The animals you can live as in free roam: all of them (his call, Dec 30: "hex board isn't launching, free roam is what goes"), the hawk and the mayfly flying. */
export const ROAM_SPECIES = ['deer', 'mouse', 'hare', 'moose', 'wolf', 'tiger', 'dormouse', 'hawk', 'mayfly'] as const;
export type RoamSpecies = typeof ROAM_SPECIES[number];
export type Sex = 'female' | 'male';
/**
 * Where each animal's own kind stand, which is how the map shows its mating ground (his note, Dec 27: mating areas
 * shown by the animals of the same species): the hinds in the Open Meadow, mice in the birch litter, hares in the
 * clover, moose by the reeds, wolves up on the ridge, tigers in the pines. A dormouse has no rut: it sleeps the winter.
 */
export const KIN_PLACE: Record<RoamSpecies, string | null> = {
  // his note (Dec 28): a tiger lives alone and calls for a mate from its own territory, so no tigers wait anywhere;
  // a wolf's own kind is its family where it was born, until it leaves (placeKin); a moose meets one other at the reeds
  deer: 'open_meadow', mouse: 'birch_edge', hare: 'clover_field', moose: 'reed_bank', wolf: null, tiger: null, dormouse: null,
  // the hawk finds its mate in a sky dance, wherever it is; the mayfly's own kind is the dusk swarm over the river
  hawk: null, mayfly: null,
};
/** How many of your own kind stand at their ground: a moose is a loner, so one; the others a few. */
const KIN_COUNT: Partial<Record<RoamSpecies, number>> = { moose: 1 };
/** Animals that hunt: their food is live prey on the map, which can see them coming. */
export const isHunterSp = (sp: RoamSpecies) => sp === 'tiger' || sp === 'wolf' || sp === 'hawk';
/** The animals that fly (2.10.12): they cross water, and the hawk goes over trees and rocks too. */
export const isFlyerSp = (sp: RoamSpecies) => sp === 'hawk' || sp === 'mayfly';
/** Engine actions that a loner does in its own territory, with no one beside it (a tiger's call, a tiger's courting). */
const TERRITORY_ACTS = ['mate', 'court'];
/** Engine actions that need no one beside you: a cow moose calls a bull to her wherever she is. */
const ALONE_ACTS: Partial<Record<RoamSpecies, string[]>> = { moose: ['call'], wolf: ['mate'], mouse: ['breed'], hawk: ['breed'] };
/** Who lies in wait in the grass, or comes out at dusk, for each animal: the engine's own hunters of it. */
export const AMBUSHER: Record<RoamSpecies, 'wolf' | 'fox' | 'rival' | 'rival_tiger' | 'swallow'> = {
  // Dec 28 sweep: a tiger has no hunter of its own here; what it meets at night is another tiger on its ground
  deer: 'wolf', moose: 'wolf', tiger: 'rival_tiger', mouse: 'fox', hare: 'fox', dormouse: 'fox', wolf: 'rival',
  // a hawk down on the ground, eating, can be jumped by a fox; a mayfly's hunters are swallows (and trout, on the water)
  hawk: 'fox', mayfly: 'swallow',
};
/** The hunters at the top: nothing lies in wait for them in the grass, and nothing finds them asleep. */
const TOP_HUNTER = (sp: RoamSpecies) => sp === 'tiger' || sp === 'wolf';
/** Engine actions that need your own kind beside you. */
const KIN_ACTS = ['roar', 'spar', 'court', 'breed', 'mate', 'call', 'rut', 'vie'];
/** A tiger's own ground: the places it has marked. */
const inTerritory = (s: Pick<RoamState, 'species' | 'run'>) => s.species === 'tiger' && (s.run.territory ?? []).includes(s.run.loc);
/** Engine actions the map already gives its own button (or that walking does). */
const MAP_ACTS = ['eat', 'eat_again', 'nurse_all', 'rest', 'travel', 'follow', 'lead', 'walk', 'swim', 'soar',
  // a hunter's choices come only in a choice, never on the map's button
  'hide', 'bolt', 'fight', 'warn', 'risky', 'submit'];
/** Short names for the action button. */
const ACT_WORDS: Record<string, string> = {
  roar: 'Roar', spar: 'Spar', call: 'Call a bull', rut: 'Fight', vie: 'Challenge', settle: 'Settle', scavenge: 'Feast', wake: 'Wake',
  leave: 'Leave home', howl: 'Howl', mark: 'Mark here', hibernate: 'Hibernate',
  swarm: 'Dance in the swarm', lay: 'Lay your eggs', provide: 'Hunt for the chicks', deliver: 'Bring the catch', eatcatch: 'Eat the catch',
};
/**
 * The big button's word for an engine action, per animal (Dec 28 sweep: "Mate" for a tigress's call, "Court" for a
 * jack's chase, "Make" for a den). Anything not listed takes the engine's own words up to the first bracket or "to".
 */
function actWord(a: Action, sp?: RoamSpecies): string {
  const l = a.label;
  if (a.id === 'mate') return /^Call/.test(l) ? 'Call a mate' : 'Mate';
  if (a.id === 'court') return /^Chase off|^Drive off/.test(l) ? 'Drive off' : /^Chase/.test(l) ? 'Chase' : 'Court';
  if (a.id === 'breed') return sp === 'mouse' ? 'Nest' : sp === 'hawk' ? 'Build a nest' : 'Mate';
  if (a.id === 'nurse' && sp === 'hawk') return 'Feed the chicks';
  if (a.id === 'den') return 'Make a den';
  if (a.id === 'tend') return /^Nurse/.test(l) ? 'Nurse' : /^Guard/.test(l) ? 'Guard' : 'Bring food';
  if (a.id === 'nurse') return /^Feed/.test(l) ? 'Feed' : 'Nurse';
  if (ACT_WORDS[a.id]) return ACT_WORDS[a.id];
  const head = l.split('(')[0].replace(/\s+to\s.*$/, '').trim();
  return head.length <= 16 ? head : head.split(' ').slice(0, 2).join(' ');
}

export interface RoamState {
  seed: number;
  species: RoamSpecies;
  run: RunState;
  pos: Pos; face: Dir;
  water: number;
  /** days lived on the map, and how far through today (0 to 1) */
  day: number; t: number;
  /** your own kind, standing at their mating ground; a stag's won hinds walk behind him */
  hinds: Hind[];
  /** food tiles eaten today, as "x,y" */
  eaten: string[];
  wolf: Wolf | null;
  encounter: Encounter | null;
  line: string;
  ended: null | 'won' | 'died' | 'old';
  steps: number;
  foundClearing: boolean;
  /** the birth luck card has been shown for this life (his ask, Dec 29: "Bring it back") */
  luckShown?: boolean;
  /** today's drinkers at the river that have run off, or been caught (index into DRINKERS) */
  drinkersGone?: { i: number; t: number; dir: Pos; caught?: boolean }[];
  /** the stag's last few tiles, newest first: the hinds he has won walk in them behind him */
  trail: Pos[];
  /** the day a hunter last came out at dusk: once a night */
  huntDay?: number;
  /** part of a day spent thirsty, not yet taken from Energy and Health */
  dry?: number;
  /** a hunter's prey that saw it coming and ran today: the tile, when (in days) and which way */
  fled?: { key: string; t: number; dir: Pos; look?: string }[];
  /** a hunter's prey that didn't notice it today, still there to stalk */
  calm?: string[];
  /** a wolf's mate, walking with it */
  wolfMate?: boolean;
  /** other animals out and about today, walking where they please (his note, Dec 28) */
  wanderers?: Wanderer[];
  /** curious finds already picked up, by key (his pick, Dec 28) */
  finds?: string[];
  /** today's optional little goals, a sliver of XP each (his pick, Dec 28) */
  dayGoals?: DayGoal[];
  /** what today has held, for the little goals */
  today?: { meals: number; met: number; found: number };
  /** the day you last stood by the Falls, so its line shows once a day */
  fallsSeen?: number;
  /** each landmark, the day you last stood by it, so its line shows once a day (2.10.10) */
  landmarksSeen?: Partial<Record<LandmarkId, number>>;
  /** the field notes you hold (fact ids), kept on this phone across lives; the screen loads them in */
  known?: string[];
  /** where your young are on the map: the nest or den's own spot, set when they are born there (his note, Dec 28) */
  nestAt?: { loc: string; at: Pos };
  /** a note just learned, shown as a card on the map for a few seconds */
  card?: { id: string; label: string; title: string; body: string; isNew: boolean; n: number };
  /** engine steps that take a whole day, done today (nursing, a den's work, a call): once a day each */
  doneToday?: string[];
  /** the waiting days (his picks, Dec 29): lessons given to the young, the day of the last one */
  lessons?: { n: number; day: number };
  /** the nest or den made better: how many loads of grass, moss or sticks it has, and the load you carry now */
  home?: { level: number; carrying?: Load };
  /** your ground scent-marked: three posts round the place you keep, and the day the marks wear off */
  ground?: { loc: string; posts: Pos[]; done: boolean[]; until?: number };
  /** something happening right now, every half minute or so (his pick, Dec 30): a hawk's shadow, ripe food, rain */
  moment?: Moment;
  /** real time until the next moment, in ms */
  momentIn?: number;
  /** the last moment's kind, so the same one does not come twice running */
  lastMoment?: MomentKind;
  /** tonight's night finds (his pick, Dec 30): fireflies, an owl and others, out only at night */
  nightFinds?: { day: number; list: NightFind[] };
}
export type MomentKind = 'hawk' | 'ripe' | 'rain';
export interface Moment {
  kind: MomentKind;
  /** the line the banner shows while it lasts */
  text: string;
  /** warn: it is coming, get ready; on: it is happening */
  phase: 'warn' | 'on';
  /** real ms left in this phase, and how long the phase lasts */
  left: number; total: number;
  /** where the ripe food lies */
  at?: Pos;
  /** for rain: whether you were under cover when it came */
  ok?: boolean;
  /** the year's season when it came, for rain or snow */
  snow?: boolean;
}
export type NightKind = 'fireflies' | 'owl' | 'moth' | 'bat';
export interface NightFind { at: Pos; kind: NightKind; got?: boolean }
export type Load = 'grass' | 'moss' | 'sticks';

/** Other animals at the water, there for the look: everyone comes to the river. */
export interface Drinker { sp: 'hare' | 'moose'; at: Pos; face: 1 | -1 }
function besideRiver(y: number, side: 1 | -1): Pos {
  // the first walkable tile just off the bank on that side of the river, on this row
  const row = REGION.ground[y];
  const w0 = row.indexOf('water'), w1 = row.lastIndexOf('water');
  const x = side < 0 ? w0 - 2 : w1 + 2;
  return { x, y };
}
export const DRINKERS: Drinker[] = [
  { sp: 'hare', at: besideRiver(39, -1), face: 1 },
  { sp: 'moose', at: besideRiver(59, 1), face: -1 },
];
// 2.10.10 (his brother's note, Dec 31: "players phasing through other animals"): the animals passing by stand in the
// way too, as your own kind at their ground and the drinkers at the river already did. Those walking with you (a
// stag's won hinds, a doe's herd, a wolf's mate, your young) never block you, so you can't be boxed in by your own.
const blocked = (s: RoamState, p: Pos) =>
  s.hinds.some((h) => h.id >= hindsWon(s) && h.at.x === p.x && h.at.y === p.y) || DRINKERS.some((d, i) => d.at.x === p.x && d.at.y === p.y && !s.drinkersGone?.some((g) => g.i === i))
  || (s.wanderers ?? []).some((w) => w.at.x === p.x && w.at.y === p.y);
/**
 * Right behind a tree or a rock, as the map is drawn, an animal is half hidden by it (his iPhone play, Dec 31: one
 * poked out from behind a rock), so the animals going about their day keep off those tiles. You still may.
 */
const behindTall = (p: Pos) => { const g = groundAt({ x: p.x, y: p.y + 1 }); return g === 'tree' || g === 'rock'; };
/** A tile another animal may step onto: open ground with nobody on it, you included, and not hidden behind a tree. */
const roomFor = (s: RoamState, p: Pos, self?: Wanderer) =>
  walkable(p) && !behindTall(p) && !(p.x === s.pos.x && p.y === s.pos.y) && !s.hinds.some((h) => h.at.x === p.x && h.at.y === p.y)
  && !(s.wanderers ?? []).some((w) => w !== self && w.at.x === p.x && w.at.y === p.y) && !DRINKERS.some((d) => d.at.x === p.x && d.at.y === p.y);

const clamp = (v: number, hi = 100) => Math.max(0, Math.min(hi, Math.round(v * 10) / 10));
const lastLine = (run: RunState) => days(run.last.filter(Boolean).join(' '));

/** Open ground near a spot, nearest first: where an animal can stand. */
function openNear(at: Pos, n: number, avoid: Pos[] = []): Pos[] {
  const out: Pos[] = [];
  for (let r = 0; r < 8 && out.length < n; r++)
    for (let dy = -r; dy <= r && out.length < n; dy++) for (let dx = -r; dx <= r && out.length < n; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const p = { x: Math.round(at.x) + dx, y: Math.round(at.y) + dy };
      const g = groundAt(p);
      if (!walkable(p) || g === 'ford' || g === 'bank') continue;
      if ([...out, ...avoid].some((q) => near(q, p) < 2)) continue;
      out.push(p);
    }
  return out;
}
export const isStag = (s: Pick<RoamState, 'species' | 'run'>) => s.species === 'deer' && s.run.sex === 'male';
/** A doe lives in the herd: her herd-mates walk with her wherever she goes, and she rises through it to lead it. */
export const isDoe = (s: Pick<RoamState, 'species' | 'run'>) => s.species === 'deer' && s.run.sex === 'female';
/** How many of a doe's herd-mates the map shows walking with her: the engine's herd less herself, five at most. */
const herdShown = (run: RunState) => Math.max(0, Math.min(5, run.herd - 1));
/** A doe's herd beside her: as many herd-mates as the engine says are left, the ones already walking kept where they are. */
function herdAround(s: RoamState): Hind[] {
  const n = herdShown(s.run);
  const kept = s.hinds.slice(0, n);
  const more = n > kept.length ? openNear(s.pos, n - kept.length, [s.pos, ...kept.map((h) => h.at)]) : [];
  return [...kept, ...more.map((at, i) => ({ id: kept.length + i, at, home: at, face: (i % 2 ? -1 : 1) as 1 | -1 }))];
}

/** The first of the game's places that a line of the engine's names, if any. */
function placeIn(text: string): string | null {
  let best: string | null = null, at = 1e9;
  for (const id of Object.keys(LOCATIONS)) { const i = text.indexOf(LOCATIONS[id].name); if (i >= 0 && i < at) { at = i; best = id; } }
  return best;
}
/**
 * Where this animal's own kind stand today: their usual ground, or wherever the game says a mate is now ("Go to
 * Shallow Ford: the jill there is ready to mate"), so the map and the goal agree.
 */
/**
 * A jack or a male mouse in his season (his note, Dec 28: "Where there's mates, nothing is happening. There is no action
 * to perform."): the engine's scent was a dawn's dice roll, so a jack could wait by the hares all summer with nothing
 * to do. On the map a female is simply there whenever he can court one: where he is if it is her kind of place, else
 * at his kind's own ground, else the nearest such place. She stays until the engine's scent fades, and the next one
 * comes straight away. The engine's own odds still decide the chase.
 */
export function suitorReady(s: RoamState): boolean {
  const r = s.run;
  // a male tiger, once both his places are marked: a tigress comes through his ground (the same wait, Dec 28)
  if (!s.ended && s.species === 'tiger' && sexOf(r) === 'male')
    return !r.scent && (r.territory ?? []).length >= MALE_MARKS && r.cooldown <= 0 && r.litters < LITTERS_NEED && stageOf(r) !== 'juvenile';
  if (s.ended || sexOf(r) !== 'male' || (s.species !== 'hare' && s.species !== 'mouse')) return false;
  if (r.scent || r.litters >= SIRE_NEED || r.cooldown > 0 || stageOf(r) === 'juvenile') return false;
  return s.species === 'hare' ? JACK_SEASONS.includes(seasonOf(r)) : seasonOf(r) !== 3;
}
function herFits(s: RoamState, id: string) {
  const L = LOCATIONS[id];
  return !!L && !!REGION.centre[id] && (s.species === 'hare' ? L.biome === 'meadow' || L.cover <= 1 : L.cover >= NEST_COVER && !(s.run.sired ?? []).includes(id));
}
function ensureSuitor(s: RoamState): RoamState {
  if (!suitorReady(s)) return s;
  const here = zoneAt(s.pos), kin = KIN_PLACE[s.species];
  if (s.species === 'tiger') {
    const terr = s.run.territory ?? [];
    const at = terr.includes(here) ? here : terr[0];
    const run = structuredClone(s.run);
    run.scent = { loc: at, left: TIGER_SCENT_TURNS };
    const where = at === here ? 'Her scent is right here.' : `Her scent is in the ${placeName(at)}.`;
    return { ...s, run, hinds: [], line: `${s.line ? `${s.line} ` : ''}A tigress has come through your ground, ready to mate. ${where}`.trim() };
  }
  const at = herFits(s, here) ? here : kin && herFits(s, kin) ? kin
    : Object.keys(REGION.centre).filter((id) => herFits(s, id)).sort((a, c) => pathStep(here, a).dist - pathStep(here, c).dist)[0];
  if (!at) return s;
  const run = structuredClone(s.run);
  const rival = rng(s.seed * 13 + s.day * 71 + run.litters * 7)() < RIVAL_CHANCE;
  run.scent = { loc: at, left: SUITOR_SCENT_TURNS, ...(rival ? { rival: true } : {}) };
  const who = s.species === 'hare' ? 'A jill' : 'A female';
  const where = at === here ? 'right here' : `in the ${placeName(at)}`;
  const extra = rival ? (s.species === 'hare' ? ' Another jack is after her too.' : ' Another male is near her too.') : '';
  return { ...s, run, hinds: [], line: `${s.line ? `${s.line} ` : ''}${who} is ready to mate, ${where}. Go to her.${extra}`.trim() };
}

/**
 * Your young, as the map shows them (his note, Dec 28: "I can't see the leverets anywhere, and the goal of feeding them
 * remains cryptic"): a mouse's pups and a hare's leverets in their nest, a tigress's cubs and a wolf's pups in the den,
 * and, once they are out, a tigress's cubs and a cow moose's calf walking behind her.
 */
export type YoungLook = 'leveret' | 'mousepup' | 'cub' | 'wolfpup' | 'calf' | 'chick';
export interface YoungView { look: YoungLook; count: number; loc: string; follow: boolean; word: string }
export function youngOf(s: Pick<RoamState, 'species' | 'run' | 'ended'>): YoungView | null {
  const r = s.run;
  if (s.ended) return null;
  if (r.nest && LOCATIONS[r.nest.loc] && (s.species === 'hare' || s.species === 'mouse'))
    return { look: s.species === 'hare' ? 'leveret' : 'mousepup', count: r.nest.pups, loc: r.nest.loc, follow: false, word: s.species === 'hare' ? 'leverets' : 'pups' };
  const b = r.breed;
  // out of the den the young walk with you (his note, Dec 29: the pups came out of the den but were nowhere on the
  // map): the engine keeps no den place once they leave it, so they are wherever you are
  if (b && b.stage === 'teach' && (b.young ?? 0) > 0 && (s.species === 'tiger' || s.species === 'wolf'))
    return { look: s.species === 'tiger' ? 'cub' : 'wolfpup', count: b.young!, loc: r.loc, follow: true, word: s.species === 'tiger' ? 'cubs' : 'pups' };
  if (b && b.stage === 'den' && (b.young ?? 0) > 0 && b.loc && LOCATIONS[b.loc] && (s.species === 'tiger' || s.species === 'wolf'))
    return { look: s.species === 'tiger' ? 'cub' : 'wolfpup', count: b.young!, loc: b.loc, follow: false, word: s.species === 'tiger' ? 'cubs' : 'pups' };
  // a hawk's chicks, in the nest (2.10.12)
  if (r.nest && LOCATIONS[r.nest.loc] && s.species === 'hawk') return { look: 'chick', count: r.nest.pups, loc: r.nest.loc, follow: false, word: r.nest.pups === 1 ? 'chick' : 'chicks' };
  if (s.species === 'moose' && r.calf?.stage === 'with') return { look: 'calf', count: r.calf.count, loc: r.loc, follow: true, word: r.calf.count > 1 ? 'calves' : 'calf' };
  return null;
}
/** The nest or den's own spot: beside you if you are in its place when the young come, else in the middle of the place. */
function ensureNest(s: RoamState): RoamState {
  const y = youngOf(s);
  if (!y || y.follow) return s.nestAt || s.home ? { ...s, nestAt: undefined, home: undefined } : s;
  if (s.nestAt?.loc === y.loc) return s;
  const here = zoneAt(s.pos) === y.loc;
  // the young are born where you are (his note, Dec 29: the den was made a bit away from him, the goal waited at the
  // spot where he chose Make a den, and he had to walk back to the den to guard): the nest or den is your own tile
  // (a hawk can be over a bush or a tree when it nests: then the nest goes on clear ground near it, where it shows)
  if (here && ['ground', 'clear', 'path', 'bank'].includes(groundAt(s.pos))) return { ...s, nestAt: { loc: y.loc, at: { ...s.pos } } };
  // a clear patch of ground, a step or two from you, with nothing tall right beside it, so the young are easy to see
  const from = here ? s.pos : { x: Math.round(REGION.centre[y.loc].x), y: Math.round(REGION.centre[y.loc].y) };
  // the clover in flower that the map draws on open ground in the Clover Field (roamDraw's own tile hash)
  const flower = (p: Pos) => zoneAt(p) === 'clover_field' && groundAt(p) === 'ground' && (((p.x * 73856093) ^ (p.y * 19349663)) >>> 0) % 1000 / 1000 < 0.18;
  const clear = (p: Pos) => groundAt(p) === 'ground' && zoneAt(p) === y.loc && !FOOD_AT.has(`${p.x},${p.y}`)
    && [-1, 0, 1].every((dx) => [-1, 0, 1].every((dy) => { const q = { x: p.x + dx, y: p.y + dy }; return !['tree', 'rock', 'bush', 'water', 'cliff', 'grass'].includes(groundAt(q) ?? '') && !FOOD_AT.has(`${q.x},${q.y}`) && !flower(q); }));
  // nearest first, and below or level with you rather than above, where the chip and the map would cover them
  const cands: { p: Pos; k: number }[] = [];
  for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
    const r = Math.max(Math.abs(dx), Math.abs(dy));
    if (r < 2) continue;
    cands.push({ p: { x: from.x + dx, y: from.y + dy }, k: r + (dy < 0 ? 2.5 : 0) + Math.abs(dx) * 0.1 });
  }
  cands.sort((a, b) => a.k - b.k);
  let at: Pos | null = cands.find((c) => clear(c.p))?.p ?? null;
  at ??= here ? (openNear(s.pos, 1, [s.pos])[0] ?? s.pos) : openNear(REGION.centre[y.loc], 1)[0];
  return at ? { ...s, nestAt: { loc: y.loc, at } } : s;
}
/** Steps that look after the young: done beside them. */
const YOUNG_ACTS = ['nurse', 'tend', 'deliver'];
const besideYoung = (s: RoamState) => !s.nestAt || near(s.nestAt.at, s.pos) <= 2;

function placeKin(s: RoamState): RoamState {
  s = ensureSuitor(s);
  s = ensureNest(s);
  s = ensureGround(s);
  // a new brood starts its lessons over
  if (s.lessons && !youngOf(s)) s = { ...s, lessons: undefined };
  if (isDoe(s)) return s.hinds.length === herdShown(s.run) ? s : { ...s, hinds: herdAround(s) };
  if (s.species === 'wolf') {
    // a young wolf's family stands round where it was born; once it leaves to find a mate, there is no one waiting
    // a paired wolf's mate walks with it from then on
    if (wolfPaired(s)) return s.hinds.length === 1 && s.wolfMate ? s
      : { ...s, wolfMate: true, hinds: openNear(s.pos, 1, [s.pos]).map((at) => ({ id: 0, at, home: at, face: 1 as const })) };
    const home = getActions(s.run).some((a) => a.id === 'leave') ? s.run.visited?.[0] ?? s.run.loc : null;
    if (!home) return s.hinds.length ? { ...s, hinds: [], wolfMate: false } : s;
    if (s.hinds.length && zoneAt(s.hinds[0].home) === home) return s;
    const spots = openNear(REGION.centre[home], 2, [s.pos]);
    return { ...s, hinds: spots.map((at, id) => ({ id, at, home: at, face: id === 1 ? -1 : 1 })) };
  }
  // a tigress in heat, for a male tiger: one, where her scent is
  if (s.species === 'tiger') {
    const at = s.run.sex === 'male' && s.run.scent ? s.run.scent.loc : null;
    if (!at) return s.hinds.length ? { ...s, hinds: [] } : s;
    if (s.hinds.length && zoneAt(s.hinds[0].home) === at) return s;
    return { ...s, hinds: openNear(REGION.centre[at], 1, [s.pos]).map((p, id) => ({ id, at: p, home: p, face: -1 })) };
  }
  // a cow moose calls her bull to her: nobody stands waiting for her
  if (s.species === 'moose' && s.run.sex === 'female') return s.hinds.length ? { ...s, hinds: [] } : s;
  if (isStag(s) || !KIN_PLACE[s.species] || s.ended) return s;
  const g = goalDetail(s.run);
  const said = `${g.next ?? ''} ${g.blockers.join(' ')}`;
  // a mate the game says is ready "here" (no place named, and the courting step open) stays where you are
  const courtHere = /mate|jill|female|court|chase/i.test(said) && !placeIn(said) && getActions(s.run).some((a) => (a.id === 'court' || a.id === 'breed') && !a.disabled);
  const where = s.run.scent?.loc ?? (courtHere ? s.run.loc : ((/mate|jill|buck|female|male|bull|cow|partner|scent|pair/i.test(said) && placeIn(said)) || KIN_PLACE[s.species]!));
  if (s.hinds.length && zoneAt(s.hinds[0].home) === where) return s;
  // a mate who is ready here comes to you, not to the middle of the place (the hunt, Dec 29: like the den made away
  // from him, a mate could stand at the far side of the place he was already in)
  const nearYou = courtHere && zoneAt(s.pos) === where;
  const spots = openNear(nearYou ? s.pos : REGION.centre[where], KIN_COUNT[s.species] ?? 3, [s.pos]);
  return { ...s, hinds: spots.map((at, id) => ({ id, at, home: at, face: id === 1 ? -1 : 1 })) };
}

/**
 * A new life on the engine, as any animal that walks. A stag is born late in summer by the ford, so he grows up just
 * as the autumn rut opens; every other animal starts where and when the game itself starts it.
 */
export function newRoam(seed = Date.now() % 100000, species: RoamSpecies = 'deer', sex: Sex = 'male'): RoamState {
  const birth = rollBirth(species, seed);
  const acc = createAccount();
  acc.unlocked[species] = true;
  const { run } = startRun(acc, species, {}, [], birth, seed, SPECIES[species].name, sex);
  const stag = species === 'deer' && sex === 'male';
  if (stag) { run.loc = ROAM_LOC; run.startOffset = SEASON_LEN * 2 - 4; }
  run.event = null;
  run.visited = [run.loc];
  // your own kind at their ground: the hinds in the meadow's clearing, others round the middle of their place.
  // A doe's own herd stands round her instead, and walks with her (placeKin puts them there).
  const kinAt = species === 'deer' && !stag ? null : KIN_PLACE[species];
  const c = REGION.clearing;
  const spots = stag ? [{ x: c.x + 1, y: c.y + 1 }, { x: c.x + 4, y: c.y + 2 }, { x: c.x + 3, y: c.y }]
    : kinAt ? openNear(REGION.centre[kinAt], KIN_COUNT[species] ?? 3) : [];
  const hinds: Hind[] = spots.map((at, id) => ({ id, at, home: at, face: id === 1 ? -1 : 1 }));
  const home = REGION.centre[run.loc];
  const start = stag ? { x: Math.round(home.x) + 3, y: Math.round(home.y) - 2 } : openNear({ x: home.x, y: home.y + 3 }, 1, spots)[0];
  const name = SPECIES[species].name.toLowerCase();
  return placeKin({
    seed, species, run, pos: start, face: 'left', water: 45,
    // a mayfly comes up out of the river at first light, with its whole day ahead of it
    day: 1, t: species === 'mayfly' ? 0.02 : 0.22, hinds, eaten: [], wolf: null, encounter: null,
    line: stag ? 'Your water is low. The river is right beside you.'
      : species === 'deer' ? `You are a young doe in the ${placeName(run.loc)} of the Taiga, and your herd is all round you. Your water is low: the river runs down the west side of the valley.`
      : `You are a young ${name} in the ${placeName(run.loc)} of the Taiga. Your water is low: the river runs down the west side of the valley.`,
    ended: null, steps: 0, foundClearing: false, trail: [],
  }) as RoamState;
}

/** The four meters as the screen shows them, each 0 to 100. Health, Food and Energy are the engine's. */
export function metersOf(s: RoamState): Record<Meter, number> {
  return { health: clamp((100 * s.run.hp) / Math.max(1, maxHpOf(s.run))), food: clamp(s.run.satiety), water: clamp(s.water), energy: clamp(s.run.energy) };
}
export const seasonNow = (s: RoamState) => seasonOf(s.run);
/** Where you are in the season, for the season clock by the minimap (his note, Dec 28): which day of six. */
export const seasonDay = (s: RoamState) => ((s.run.startOffset + s.run.age) % SEASON_LEN) + 1;
export const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
export const isGrown = (s: RoamState) => stageOf(s.run) !== 'juvenile';

/*
 * Birth luck (his ask, Dec 29: "Bring it back"). The engine still rolls it for every life: where and when you are born,
 * a strong or weak litter (more or less Health and Food to start) and who lives near your birthplace. Free roam shows
 * it as a card when the life starts and a line on the goal sheet, and the neighbours now count on the map: near a
 * quiet birthplace the grass hides fewer hunters, at the edge of a hunter's range it hides more.
 */
const LITTER_SPECIES = new Set(['hare', 'mouse', 'dormouse', 'wolf', 'tiger']);
const YOUNG_NOUN: Record<string, string> = { deer: 'fawn', moose: 'calf' };
/** the place the life began: a stag starts by the ford, whatever the roll said */
export const bornAt = (s: Pick<RoamState, 'run'>) => s.run.visited?.[0] ?? s.run.birth.loc;
export function birthLuck(s: Pick<RoamState, 'run' | 'species'>): { title: string; text: string; luck: 'lucky' | 'average' | 'unlucky' } {
  const b = s.run.birth;
  const season = SEASON_NAMES[Math.floor(s.run.startOffset / SEASON_LEN) % 4].toLowerCase();
  const noun = LITTER_SPECIES.has(s.species) ? 'litter' : YOUNG_NOUN[s.species] ?? 'start';
  const strength = b.litter === 'strong' ? 'A strong' : b.litter === 'weak' ? 'A weak' : 'An ordinary';
  const where = placeName(bornAt(s));
  const near = b.neighbours === 'quiet' ? ' Few hunters come near it.'
    : b.neighbours === 'predator' ? ` ${foeWords(s as RoamState).One} hunts close by, so mind the grass there.` : '';
  const start = b.litter === 'strong' ? ' You start with more Health and Food.' : b.litter === 'weak' ? ' You start with less Health and Food.' : '';
  return {
    luck: b.luck,
    title: b.luck === 'lucky' ? 'A lucky birth' : b.luck === 'unlucky' ? 'A hard start' : 'You are born',
    text: `${strength} ${noun} in ${season}, by the ${where}.${start}${near}`,
  };
}
/** how much the grass of your birthplace hides a hunter, by who lives near it */
const birthGrass = (s: RoamState, at: Pos) => zoneAt(at) !== bornAt(s) ? 1
  : s.run.birth.neighbours === 'predator' ? 1.8 : s.run.birth.neighbours === 'quiet' ? 0.5 : 1;
/** How many of your own kind walk with you: a stag's won hinds, or a doe's whole herd. Other animals' kin stay at their ground. */
export const hindsWon = (s: RoamState) => (isStag(s) ? s.run.hinds ?? 0 : isDoe(s) || (s.species === 'wolf' && s.wolfMate) ? s.hinds.length : 0);
/** A wolf that has found its mate (and on to the den and the pups). */
const wolfPaired = (s: Pick<RoamState, 'species' | 'run'>) => s.species === 'wolf' && !!s.run.breed && ['paired', 'carrying', 'ready', 'den', 'teach'].includes(s.run.breed.stage);

/** True while the clock is stopped: a choice or its result is on screen, or the life is over. */
export const clockStopped = (s: RoamState) => !!s.encounter || !!s.ended;

function endFrom(s: RoamState): RoamState {
  const e = s.run.ended;
  if (!e || s.ended) return s;
  return { ...s, ended: e.type === 'win' ? 'won' : e.type === 'death' ? 'died' : 'old', line: e.cause };
}

/** Dawn: the rest of an engine turn. The world moves, a day of upkeep is paid, a new day's event comes, you are a day older. */
function dawn(s: RoamState): RoamState {
  const run = structuredClone(s.run);
  run.last = [];
  worldStep(run, () => rnd(run));
  if (run.cooldown > 0) run.cooldown--;
  const wasYoung = stageOf(run) === 'juvenile';
  run.age++;
  if (run.age >= SPECIES[run.species].maxAge) run.ended = { type: 'old_age', cause: 'You have grown old. Your time is done.' };
  else beginTurn(run, false);
  if (!run.ended) checkWin(run);
  if (!run.ended && run.hp <= 0) run.ended = { type: 'death', cause: s.water <= 0 ? 'You went too long without water.' : 'Your strength gave out in the night.' };
  let next: RoamState = { ...s, run, eaten: [], fled: [], calm: [], doneToday: [], wolf: null, drinkersGone: [] };
  next.wanderers = spawnWanderers(next);
  next.dayGoals = newDayGoals(next); next.today = { meals: 0, met: 0, found: 0 };
  const grew = wasYoung && stageOf(run) !== 'juvenile';
  const said = lastLine(run);
  next.line = grew
    ? isStag(s) ? 'You wake with full antlers. You are grown, and the hinds will look at you now.'
      : isDoe(s) ? 'You are grown. You can challenge the does above you in the herd now.' : 'You are grown now.'
    : said || next.line;
  // a day spent with the herd earns a doe a little of their trust (the engine's "spending time with them")
  if (isDoe(s) && run.rank > 1 && !run.ended) run.standing += 0.25;
  // a thinned herd takes in strays (the sweep: a doe who rose to lead was left with too few to settle the herd, as
  // a whole life in the open loses more herd-mates than the board game's few turns did)
  if (isDoe(s) && !run.ended && run.herd < 8 && rnd(run) < (run.herd < 6 ? 0.4 : 0.15)) {
    run.herd++;
    next.line = `${next.line} A stray doe joins your herd.`.trim();
  }
  // a hunter at the ford this morning: the engine's own threat, as a choice
  next = placeKin(next);
  if (!run.ended && run.event?.kind === 'threat' && run.event.pred) next = openThreat(next, run.event.text);
  next = keepYoung(s, next);
  return endFrom(next);
}

/** Water at or below this, you are thirsty: walking tires you faster. At 0 you lose Health until you drink. */
export const THIRSTY = 25;
/** Energy lost over a whole day spent thirsty, on top of walking. */
const THIRST_ENERGY = 30;
/** Health lost over a whole day at 0 Water: about two days without a drink is the end, for most animals. */
const PARCHED_HP_PER_DAY = 0.35;

/**
 * Thirst does something (his question, Dec 27: is Water a wasted meter?): below a quarter you tire faster, and at
 * nothing you lose Health until you drink. Kept in a running count and paid in small amounts, so the engine's life
 * isn't copied every frame.
 */
function thirst(s: RoamState, dt: number): RoamState {
  if (s.species === 'mayfly') return s.water < 100 ? { ...s, water: 100 } : s;
  if (s.water > THIRSTY) return s.dry ? { ...s, dry: 0 } : s;
  const dry = (s.dry ?? 0) + dt;
  if (dry < 0.04) return { ...s, dry };
  const run = structuredClone(s.run);
  run.energy = Math.max(0, run.energy - THIRST_ENERGY * dry);
  let line = s.line;
  if (s.water <= 0) {
    run.hp = Math.max(0, Math.round((run.hp - PARCHED_HP_PER_DAY * maxHpOf(run) * dry) * 100) / 100);
    line = 'You are parched, and losing Health. Find water now: the river, or the pool in the Glen.';
    if (run.hp <= 0) run.ended = { type: 'death', cause: 'You went too long without water.' };
  } else if (!/thirst/i.test(s.line)) line = 'You are thirsty, and it tires you. Drink soon.';
  return endFrom({ ...s, run, dry: 0, line });
}

/** Let real time pass while you roam: the day moves on and Water drains; at dawn the engine takes its turn. */
export function passTime(s: RoamState, ms: number): RoamState {
  if (clockStopped(s) || ms <= 0) return s;
  // a young animal's days go by twice as fast, so growing up is not a long wait (his pick, Dec 30: "Faster growing up")
  const dt = s.species === 'mayfly' ? ms / (DAY_MS * MAYFLY_SLOW) : (ms / DAY_MS) * (isGrown(s) ? 1 : YOUNG_SPEED);
  let next: RoamState = thirst({ ...s, water: clamp(s.water - WATER_PER_DAY * dt), t: s.t + dt }, dt);
  if (next.ended) return next;
  if (s.species === 'mayfly') {
    next = mayflyHour(next);
    if (next.ended || next.encounter) return next;
    return momentTick(next, ms);
  }
  if (next.t >= 1) next = dawn({ ...next, t: next.t - 1, day: next.day + 1 });
  const tod = timeOf(next.t);
  // a hunter comes out once each night: a wolf pack for the deer, the moose and the tiger, a fox for the small ones
  // the young are kept out of the night hunt (the review's runs lost young moose and stags on their first days)
  if (!next.wolf && !next.encounter && !next.ended && next.huntDay !== next.day && next.day > 2 && isGrown(next) && (tod === 'dusk' || tod === 'night')
    && !(groundHolds(next) && rng(next.seed * 13 + next.day * 211)() < 0.6 && (next = { ...next, huntDay: next.day }))
    // a quiet birthplace: the night hunter often passes it by
    && !(birthGrass(next, next.pos) < 1 && rng(next.seed * 17 + next.day * 307)() < 0.5 && (next = { ...next, huntDay: next.day }))) {
    const at = wolfDen(next);
    if (at) next = { ...next, huntDay: next.day, wolf: { at, seen: false, pack: packAround(at, packSize(next) - 1) } };
  }
  if (next.wolf && tod === 'morning') next = { ...next, wolf: null };
  next = momentTick(next, ms);
  next = nightTick(next);
  return next;
}

/** How much faster a young animal's day runs than a grown one's. */
export const YOUNG_SPEED = 2;
/**
 * 2.10.12 (his call, Dec 31: the mayfly plays in free roam too): a mayfly lives one day, so its whole life is one day
 * on the map, slowed to about four minutes so there is time to live it. Each engine turn of its life is a ninth of
 * the day: the wings dry in the morning, the swarm rises over the river at dusk, and night ends it.
 */
export const MAYFLY_SLOW = 3;
const MAYFLY_TURNS = 9;
/** The engine's turn of a mayfly's day, from the time of day. */
export const mayflyAgeAt = (t: number) => Math.min(MAYFLY_TURNS, Math.floor(Math.max(0, t) * MAYFLY_TURNS));
function mayflyHour(s: RoamState): RoamState {
  const want = mayflyAgeAt(s.t);
  let next = s;
  while (next.run.age < want && !next.ended && !next.encounter) {
    const run = structuredClone(next.run);
    run.last = [];
    if (run.cooldown > 0) run.cooldown--;
    run.age++;
    // night falls on the mayfly's one day
    if (run.age >= MAYFLY_TURNS) { run.ended = { type: 'old_age', cause: 'Night falls, and your one day is over.' }; return endFrom({ ...next, run }); }
    beginTurn(run, false);
    if (!run.ended) checkWin(run);
    // the engine's upkeep line ("Food -0, Energy -7 over time") means nothing on the map
    const said = /^Food [-+]/.test(lastLine(run)) ? '' : lastLine(run);
    next = { ...next, run, line: run.age === duskOf(run) ? 'Dusk. The swarm is rising over the river.' : said || next.line };
    if (!run.ended && run.event?.kind === 'threat' && run.event.pred) next = openThreat(next, run.event.text);
    next = endFrom(next);
  }
  return next;
}

// ---------- things that happen (his pick, Dec 30: his wife's play found "there isn't much to do, and there's a lot of wait") ----------
/** Small animals that a hawk hunts from the sky. */
const HAWK_PREY = new Set<RoamSpecies>(['mouse', 'hare', 'dormouse']);
/** The first moment comes soon after a life starts; the rest every half minute or so. */
const MOMENT_FIRST = 15_000, MOMENT_GAP = 24_000, MOMENT_SPREAD = 12_000;
/** Under cover from rain or a hawk: in tall grass or a thicket, or beside a tree. */
const coverAt = (p: Pos) => hiddenAt(p) || Object.values(DIR).some((d) => groundAt({ x: p.x + d.x, y: p.y + d.y }) === 'tree');
/** Open ground a few steps from you, for ripe food to lie on. */
function spotNear(s: RoamState, lo: number, hi: number, r: () => number): Pos | null {
  for (let tries = 0; tries < 60; tries++) {
    const a = r() * Math.PI * 2, d = lo + r() * (hi - lo);
    const at = { x: Math.round(s.pos.x + Math.cos(a) * d), y: Math.round(s.pos.y + Math.sin(a) * d) };
    // on screen and in the clear: not under the banner low on the map, nor the little map and the clock up top right
    const dx = at.x - s.pos.x, dy = at.y - s.pos.y;
    if (dy > 2 || dy < -3 || (dx > 2 && dy < -1)) continue;
    if (walkable(at) && groundAt(at) !== 'ford' && !(at.x === s.pos.x && at.y === s.pos.y) && !blocked(s, at)) return at;
  }
  return null;
}
const meterBump = (s: RoamState, food: number, energy: number): RoamState => {
  const run = structuredClone(s.run);
  run.satiety = clamp(run.satiety + food);
  run.energy = clamp(run.energy + energy);
  return { ...s, run };
};
function momentTick(s: RoamState, ms: number): RoamState {
  if (s.ended || s.encounter) return s;
  const m = s.moment;
  if (!m) {
    // nothing starts while a hunter is out, on your first steps, or in the dark (the night has its own finds)
    const left = (s.momentIn ?? MOMENT_FIRST) - ms;
    if (left > 0 || s.wolf || s.steps < 4 || timeOf(s.t) === 'night') return { ...s, momentIn: Math.max(left, 0) };
    return startMoment(s);
  }
  const rest = m.left - ms;
  // ripe food: walk onto it before it goes
  if (m.kind === 'ripe' && m.at && s.pos.x === m.at.x && s.pos.y === m.at.y) {
    const hunter = isHunterSp(s.species);
    return { ...meterBump(s, 22, 0), moment: undefined, line: hunter ? 'You eat your fill of the leftover meat. Food +22.' : 'Sweet and ripe. Food +22.' };
  }
  if (rest > 0) return { ...s, moment: { ...m, left: rest } };
  // the phase is over: what comes of it
  if (m.kind === 'ripe') return { ...s, moment: undefined, line: isHunterSp(s.species) ? 'Ravens have taken the leftover meat.' : 'Other animals got to the ripe food first.' };
  if (m.kind === 'hawk') {
    if (m.phase === 'warn') {
      const safe = hiddenAt(s.pos);
      const next = safe ? s : meterBump(s, 0, -10);
      return { ...next, moment: { ...m, phase: 'on', left: 1400, total: 1400, ok: safe },
        line: safe ? 'The hawk sweeps past. You were hidden in time.' : 'The hawk dives! You dodge its claws, but the fright costs you. Energy -10.' };
    }
    return { ...s, moment: undefined };
  }
  // rain or snow: under cover when it comes, you stay dry and rest; out in it, you get soaked
  if (m.phase === 'warn') {
    const ok = coverAt(s.pos);
    const next = meterBump(s, 0, ok ? 6 : -6);
    const what = m.snow ? 'snow' : 'rain';
    return { ...next, moment: { ...m, phase: 'on', left: 9000, total: 9000, ok, text: ok ? `You stay dry under cover while the ${what} falls.` : `The ${what} soaks you.` },
      line: ok ? `You stay dry under cover. Energy +6.` : `You are out in the ${what}, and it soaks you. Energy -6.` };
  }
  return { ...s, moment: undefined, line: m.snow ? 'The snow stops.' : 'The rain stops, and the air smells fresh.' };
}
function startMoment(s: RoamState): RoamState {
  const r = rng(s.seed * 23 + s.day * 557 + s.steps * 13 + Math.floor(s.t * 997));
  const kinds: MomentKind[] = [...(s.species === 'mayfly' ? [] : ['ripe'] as MomentKind[]), 'rain', ...(HAWK_PREY.has(s.species) && timeOf(s.t) !== 'dusk' ? ['hawk', 'hawk'] as MomentKind[] : [])];
  const pool = kinds.filter((k) => k !== s.lastMoment);
  const kind = pool[Math.floor(r() * pool.length)] ?? 'ripe';
  const momentIn = MOMENT_GAP + Math.floor(r() * MOMENT_SPREAD);
  const base = { ...s, momentIn, lastMoment: kind };
  if (kind === 'ripe') {
    const at = spotNear(s, 3, 5, r);
    if (!at) return base;
    const text = isHunterSp(s.species) ? 'A kill was left nearby. Get there before the ravens.' : 'Food has ripened nearby. Get there first.';
    return { ...base, moment: { kind, text, phase: 'warn', left: 15_000, total: 15_000, at }, line: '' };
  }
  if (kind === 'hawk') return { ...base, moment: { kind, text: "A hawk's shadow! Get into tall grass or a bush.", phase: 'warn', left: 4_500, total: 4_500 }, line: '' };
  const snow = seasonNow(s) === 3;
  return { ...base, moment: { kind, text: snow ? 'Snow is coming. Get under a tree or into a bush.' : 'Rain is coming. Get under a tree or into a bush.', phase: 'warn', left: 6_000, total: 6_000, snow }, line: '' };
}

// ---------- night finds (his pick, Dec 30): for players who stay up instead of sleeping ----------
const NIGHT_DEFS: { kind: NightKind; name: string; fact: Fact }[] = [
  { kind: 'fireflies', name: 'fireflies', fact: { id: 'night:fireflies', about: 'night', title: 'Fireflies', body: 'Fireflies are beetles. They flash light from their bellies to find a mate, and each kind has its own blink.' } },
  { kind: 'owl', name: 'an owl', fact: { id: 'night:owl', about: 'night', title: 'Owl', body: 'An owl\'s feathers have soft, fringed edges, so it flies almost without a sound.' } },
  { kind: 'moth', name: 'a moth', fact: { id: 'night:moth', about: 'night', title: 'Moth', body: 'Some moths can smell a mate from far away, with feathery feelers on their heads.' } },
  { kind: 'bat', name: 'a bat', fact: { id: 'night:bat', about: 'night', title: 'Bat', body: 'A bat finds insects in the dark by calling and listening for the echo.' } },
];
export const NIGHT_FACTS: Fact[] = NIGHT_DEFS.map((d) => d.fact);
function nightTick(s: RoamState): RoamState {
  if (s.ended || s.encounter || timeOf(s.t) !== 'night') return s;
  if (s.nightFinds?.day !== s.day) {
    // two of tonight's creatures, near you, the ones you have not noted first
    const r = rng(s.seed * 29 + s.day * 811);
    const known = new Set(s.known ?? []);
    const order = [...NIGHT_DEFS].sort((a, b) => Number(known.has(a.fact.id)) - Number(known.has(b.fact.id)) || r() - 0.5);
    const list: NightFind[] = [];
    for (const d of order.slice(0, 2)) {
      const at = spotNear(s, 3, 6, r);
      if (at && !list.some((x) => near(x.at, at) < 2)) list.push({ at, kind: d.kind });
    }
    return { ...s, nightFinds: { day: s.day, list } };
  }
  const i = s.nightFinds.list.findIndex((x) => !x.got && near(x.at, s.pos) <= 1);
  if (i < 0) return s;
  const f = s.nightFinds.list[i], d = NIGHT_DEFS.find((x) => x.kind === f.kind)!;
  const list = s.nightFinds.list.map((x, j) => (j === i ? { ...x, got: true } : x));
  const next = learn({ ...s, nightFinds: { day: s.day, list }, today: { ...todayOf(s), found: todayOf(s).found + 1 }, line: '' }, d.fact, `In the dark you find ${d.name}`);
  return checkGoals(next);
}

/** How many hunt together: wolves hunt the deer, the moose and the tiger as a pack; a fox or a strange wolf comes alone. */
/** How many wolves hunt today: two to four, a different pack each day (his note, Dec 28: one size made a kick too safe). */
export const packSize = (s: Pick<RoamState, 'species' | 'seed' | 'day'>) => (AMBUSHER[s.species] === 'wolf' ? 2 + Math.floor(rng(s.seed * 31 + s.day * 977)() * 3) : 1);
/** Where the rest of a pack stands round its leader. */
const PACK_SLOTS: Pos[] = [{ x: -2, y: -1 }, { x: -1, y: 2 }, { x: 2, y: 1 }];
function packAround(at: Pos, n: number): Pos[] {
  return PACK_SLOTS.slice(0, n).map((d) => {
    const p = { x: at.x + d.x, y: at.y + d.y };
    return walkable(p) ? p : { ...at };
  });
}

/** Where the night's wolf comes out: somewhere a little way off, out of sight, a different spot each night. */
function wolfDen(s: RoamState): Pos | null {
  const r = rng(s.seed * 31 + s.day * 977);
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2, d = 10 + r() * 4;
    const p = { x: Math.round(s.pos.x + Math.cos(a) * d), y: Math.round(s.pos.y + Math.sin(a) * d) };
    if (walkable(p) && groundAt(p) !== 'ford') return p;
  }
  return null;
}

/** The next tile on the shortest way from `a` to `b` over walkable ground (or `a` if there is none). */
function nextToward(a: Pos, b: Pos): Pos {
  const key = (p: Pos) => p.y * COLS + p.x;
  const prev = new Map<number, number>([[key(a), -1]]);
  const q: Pos[] = [a];
  while (q.length) {
    const c = q.shift()!;
    if (c.x === b.x && c.y === b.y) break;
    if (near(c, a) > 24) continue;
    for (const d of Object.values(DIR)) {
      const n = { x: c.x + d.x, y: c.y + d.y };
      if (prev.has(key(n)) || (!walkable(n) && !(n.x === b.x && n.y === b.y))) continue;
      prev.set(key(n), key(c)); q.push(n);
    }
  }
  if (!prev.has(key(b))) return a;
  let k = key(b);
  while (prev.get(k) !== key(a) && prev.get(k) !== -1) k = prev.get(k)!;
  return { x: k % COLS, y: Math.floor(k / COLS) };
}
const hiddenAt = (p: Pos) => groundAt(p) === 'grass' || groundAt(p) === 'bush';

// ---------- who sees you (his ask, Dec 29: "When the prey or a smaller animal has a clear visibility of me they should
// escape visibly. Else, I must be able to creep up and kill them.") ----------
/** How far an animal sees in this light, in steps. */
export const sightRange = (s: Pick<RoamState, 't'>) => { const tod = timeOf(s.t); return tod === 'night' ? 2 : tod === 'dusk' ? 3 : 5; };
const SIGHT_BLOCKS = new Set(['tree', 'rock', 'cliff', 'bush']);
/**
 * Can an animal at `from`, facing `face`, see you? Not when you are down in tall grass or a thicket, not from behind
 * it, not past a tree, rock or bush between you, and not beyond what the light lets it see.
 */
export function canSee(s: Pick<RoamState, 'pos' | 't'>, from: Pos, face: 1 | -1): boolean {
  const to = s.pos;
  if (hiddenAt(to)) return false;
  if (near(from, to) > sightRange(s)) return false;
  const dx = to.x - from.x, dy = to.y - from.y;
  if (dx !== 0 && Math.sign(dx) === -face && Math.abs(dx) >= Math.abs(dy)) return false;
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 1; i < n; i++) if (SIGHT_BLOCKS.has(groundAt({ x: Math.round(from.x + (dx * i) / n), y: Math.round(from.y + (dy * i) / n) }) ?? '')) return false;
  return true;
}
/** Which way a grazing animal faces: it lifts its head and turns now and then, so watch your moment. */
export const preyFace = (s: Pick<RoamState, 'day' | 't'>, at: Pos): 1 | -1 => ((at.x + at.y + Math.floor((s.day + s.t) * 8)) % 2 === 0 ? -1 : 1);
/**
 * A grazing animal keeps its head down to eat, and lifts it every few seconds to look round. Only then can it see you:
 * walk up while it eats, and stand still when it looks up (a 5-year-old reads it as a game of statues).
 */
const WATCH_CYCLE = 20; // looks round 20 times a day, about every 4 seconds
export function preyWatching(s: Pick<RoamState, 'day' | 't'>, at: Pos): boolean {
  const phase = ((s.day + s.t) * WATCH_CYCLE + ((at.x * 7 + at.y * 13) % 10) / 10) % 1;
  return phase < 0.35;
}
export const youBeast = (s: Pick<RoamState, 'species'>): Beast => beastOf(s.species) ?? 'deer';
/** Food from a catch, by what you caught. */
const CATCH_FOOD: Partial<Record<Beast, number>> = { deer: 35, wolf: 28, moose: 40, fox: 18, hare: 12, mouse: 4, dormouse: 3 };
const BEAST_NAME: Record<Beast, string> = { tiger: 'tiger', wolf: 'wolf', moose: 'moose', deer: 'deer', fox: 'fox', hawk: 'hawk', hare: 'hare', dormouse: 'dormouse', mouse: 'mouse', mayfly: 'mayfly' };

/** The wolf's own move: it wanders until it spots you on open ground, then comes straight at you. */
// ---------- curious finds and little goals (his pick, Dec 28: fill the waiting days) ----------
/**
 * Each curious find is its own thing in the world with its own note (his pick, Dec 29: "Different finds"), so the
 * field notes never list the same find twice. Ids keep their old form, so notes already kept on a phone stay kept.
 */
export type FindKind = 'antler' | 'rubtree' | 'hoof' | 'bed' | 'perch' | 'wingmarks' | 'feather' | 'pellet' | 'dig' | 'foxtracks' | 'den' | 'stash' | 'stick' | 'wolffur' | 'wolftracks' | 'scratch' | 'bone' | 'raven' | 'crackbone' | 'ribs' | 'nest' | 'seeds' | 'mousehole' | 'cone';
/**
 * Field notes (his idea, Dec 28: "add these tidbits and factoids to a listicle that the user can store"): every fact a
 * find, a first meeting or the Falls teaches you is a note, kept on this phone across lives. Plain, true natural
 * history, for a five year old, each fact about the very thing you found.
 */
export interface Fact { id: string; about: string; title: string; body: string }
interface FindDef { id: string; codex: CodexId; kind: FindKind; name: string; title: string; body: string }
const FIND_DEFS: FindDef[] = [
  { id: 'antler:0', codex: 'deer', kind: 'antler', name: 'a shed antler', title: 'Shed antler', body: 'A stag drops his antlers at the end of winter and grows a new pair by late summer.' },
  { id: 'antler:1', codex: 'deer', kind: 'rubtree', name: 'a rubbed sapling', title: 'Rubbed sapling', body: 'A stag rubs his new antlers on young trees to scrape off the soft, furry skin called velvet.' },
  { id: 'antler:2', codex: 'deer', kind: 'hoof', name: 'deer hoof prints', title: 'Hoof prints', body: 'A deer walks on the tips of two toes, so each print looks like a split heart.' },
  { id: 'antler:3', codex: 'deer', kind: 'bed', name: 'a deer bed', title: 'Deer bed', body: 'Deer rest in a patch of flattened grass called a bed, and often come back to the same spot.' },
  { id: 'feather:0', codex: 'hawk', kind: 'perch', name: 'a hawk\'s perch', title: 'Hawk perch', body: 'A hawk watches from a high perch. It sees far more sharply than a person does.' },
  { id: 'feather:1', codex: 'hawk', kind: 'wingmarks', name: 'wing marks in the dust', title: 'Wing marks', body: 'Where a hawk swooped, its wings brushed the ground. It grabs prey with its feet, whose sharp claws are called talons.' },
  { id: 'feather:2', codex: 'hawk', kind: 'feather', name: 'a hawk feather', title: 'Hawk feather', body: 'A hawk changes its feathers a few at a time, so it can always fly.' },
  { id: 'feather:3', codex: 'hawk', kind: 'pellet', name: 'a hawk pellet', title: 'Hawk pellet', body: 'A hawk coughs up the fur and bones it can\'t eat as a little ball called a pellet.' },
  { id: 'den:0', codex: 'fox', kind: 'dig', name: 'fresh dig marks', title: 'Dig marks', body: 'A fox can hear a mouse moving under the ground or snow, then digs or pounces right on it.' },
  { id: 'den:1', codex: 'fox', kind: 'foxtracks', name: 'fox tracks', title: 'Fox tracks', body: 'A fox sets its paws in one neat, straight line, as if walking a tightrope.' },
  { id: 'den:2', codex: 'fox', kind: 'den', name: 'an old fox den', title: 'Fox den', body: 'Fox cubs are born blind, deep in the den, in early spring.' },
  { id: 'den:3', codex: 'fox', kind: 'stash', name: 'a fox\'s hidden food', title: 'Fox stash', body: 'A fox buries spare food in little holes, and digs it up when it is hungry.' },
  { id: 'tracks:0', codex: 'wolf', kind: 'stick', name: 'a chewed stick', title: 'Chewed stick', body: 'Wolf pups play with sticks and bones. A wolf pack is a family: a mother, a father and their young.' },
  { id: 'tracks:1', codex: 'wolf', kind: 'wolffur', name: 'a tuft of wolf fur', title: 'Wolf fur', body: 'A wolf\'s thick winter coat keeps it warm even far below freezing.' },
  { id: 'tracks:2', codex: 'wolf', kind: 'wolftracks', name: 'fresh wolf tracks', title: 'Wolf tracks', body: 'A walking wolf sets its back paws in the prints of its front paws.' },
  { id: 'tracks:3', codex: 'wolf', kind: 'scratch', name: 'scratch marks', title: 'Scratch marks', body: 'Wolves scratch the ground and howl to tell other packs to keep away.' },
  { id: 'bone:0', codex: 'wolf', kind: 'bone', name: 'an old bone', title: 'Old bone', body: 'A wolf can eat a huge meal at once, then go days without food.' },
  { id: 'bone:1', codex: 'wolf', kind: 'raven', name: 'a raven feather', title: 'Raven feather', body: 'Ravens often follow wolves, to share what is left of a kill.' },
  { id: 'bone:2', codex: 'wolf', kind: 'crackbone', name: 'a cracked bone', title: 'Cracked bone', body: 'A wolf\'s jaws can crack big bones to reach the marrow inside.' },
  { id: 'bone:3', codex: 'wolf', kind: 'ribs', name: 'old ribs', title: 'Old ribs', body: 'Little goes to waste in the wild. What wolves leave, foxes, birds and beetles finish.' },
  { id: 'nest:0', codex: 'mouse', kind: 'nest', name: 'an empty mouse nest', title: 'Mouse nest', body: 'Baby mice are born pink and blind, and leave the nest after about three weeks.' },
  { id: 'nest:1', codex: 'mouse', kind: 'seeds', name: 'a mouse\'s seed store', title: 'Seed store', body: 'A mouse hides seeds in a little store, to eat when food is hard to find.' },
  { id: 'nest:2', codex: 'mouse', kind: 'mousehole', name: 'a mouse hole', title: 'Mouse hole', body: 'A mouse runs along little tunnels in the grass, feeling its way with its whiskers.' },
  { id: 'nest:3', codex: 'mouse', kind: 'cone', name: 'a gnawed pine cone', title: 'Gnawed cone', body: 'A mouse\'s front teeth never stop growing, so it gnaws nuts and cones to keep them short.' },
];
const FIND_FACTS: Fact[] = FIND_DEFS.map((d) => ({ id: d.id, about: d.codex, title: d.title, body: d.body }));
/** The first time you meet each kind of animal walking past. */
const MEET_FACTS: Record<string, Fact> = {
  hind: { id: 'meet:deer', about: 'deer', title: 'Deer', body: 'Deer are busiest at dawn and dusk, and see well in dim light.' },
  mouse: { id: 'meet:mouse', about: 'mouse', title: 'Mouse', body: 'Mice come out mostly at night, and stay close to cover.' },
  fox: { id: 'meet:fox', about: 'fox', title: 'Fox', body: 'A fox wraps its bushy tail round itself to keep warm when it sleeps.' },
  wolf: { id: 'meet:wolf', about: 'wolf', title: 'Wolf', body: 'A wolf\'s nose is many times better than a person\'s.' },
  hare: { id: 'meet:hare', about: 'hare', title: 'Hare', body: 'Baby hares are born furred, with open eyes, ready to run.' },
  moose: { id: 'meet:moose', about: 'moose', title: 'Moose', body: 'Moose are strong swimmers, and dip their heads under water to eat plants.' },
};
const FALLS_FACT: Fact = { id: 'place:falls', about: 'falls', title: 'The Falls', body: 'A waterfall forms where a river runs over hard rock onto softer rock, which wears away faster.' };
/** Every note there is to find, in the order the field notes list them. */
/** The landmarks you can find (2.10.10, his ask, Dec 31): each a Field note under Places, and a line when you reach it. */
export const LANDMARK_DEFS: Record<LandmarkId, { name: string; line: string; fact: Fact }> = {
  old_pine: { name: 'The Old Pine', line: 'The Old Pine. The oldest tree in the Taiga, taller than all the rest.',
    fact: { id: 'place:old_pine', about: 'falls', title: 'The Old Pine', body: 'A tree grows one ring of wood each year, so its age can be read in its trunk. Some pines live for hundreds of years.' } },
  great_boulder: { name: 'The Great Boulder', line: 'The Great Boulder. Nothing else up here is half its size.',
    fact: { id: 'place:great_boulder', about: 'falls', title: 'The Great Boulder', body: 'A boulder like this, alone on open ground, was carried here by a glacier in the last ice age and left behind when the ice melted.' } },
  beaver_lodge: { name: 'The Beaver Lodge', line: 'The Beaver Lodge. A dome of sticks and mud, out in the river.',
    fact: { id: 'place:beaver_lodge', about: 'falls', title: 'The Beaver Lodge', body: 'Beavers build their lodge from sticks and mud, with its doors under the water, so most hunters cannot get in.' } },
  hollow_log: { name: 'The Hollow Log', line: 'The Hollow Log. A great tree fell here long ago, and it is hollow inside.',
    fact: { id: 'place:hollow_log', about: 'falls', title: 'The Hollow Log', body: 'A fallen tree feeds the forest. Fungi and beetles slowly break it down, and small animals shelter inside it.' } },
};
export const LANDMARK_FACTS = Object.values(LANDMARK_DEFS).map((d) => d.fact);
export const ALL_FACTS: Fact[] = [FALLS_FACT, ...LANDMARK_FACTS, ...FIND_FACTS, ...Object.values(MEET_FACTS), ...NIGHT_FACTS];
/** A new note to show: the card that comes up on the map, and a new entry in the field notes. */
function learn(s: RoamState, f: Fact, label: string): RoamState {
  const isNew = !(s.known ?? []).includes(f.id);
  return { ...s, known: isNew ? [...(s.known ?? []), f.id] : s.known, card: { id: f.id, label, title: f.title, body: f.body, isNew, n: (s.card?.n ?? 0) + 1 } };
}
export interface Find { at: Pos; kind: FindKind; key: string }
/** The Falls (his idea, Dec 28): where the river starts. FALLS_AT is the open ground beside its plunge pool. */
export const FALLS_AT: Pos = (() => {
  const F = REGION.falls;
  for (let d = 0; d < 6; d++) for (let y = F.base - 1; y <= F.base + 3; y++) {
    const p = { x: F.x1 + 2 + d, y };
    if (walkable(p)) return p;
  }
  return { x: F.x1 + 3, y: F.base + 1 };
})();
/** The season counted from birth, so each season (and each year) hides its own finds. */
const seasonCount = (s: RoamState) => Math.floor((s.run.startOffset + s.run.age) / SEASON_LEN);
let findMemo: { k: string; v: Find[] } | null = null;
/** This season's finds: one in each place, somewhere you can stand, off the food. */
export function findsOf(s: RoamState): Find[] {
  const sc = seasonCount(s), k = `${s.seed}|${sc}`;
  if (findMemo?.k === k) return findMemo.v;
  const r = rng(s.seed * 7 + sc * 131 + 5);
  const out: Find[] = [];
  // a different find in each place this season
  const used = new Set<FindKind>();
  const pickDef = (n: number): FindKind => {
    for (let j = 0; j < FIND_DEFS.length; j++) {
      const d = FIND_DEFS[(n + j) % FIND_DEFS.length];
      if (!used.has(d.kind)) { used.add(d.kind); return d.kind; }
    }
    return FIND_DEFS[n % FIND_DEFS.length].kind;
  };
  for (const [i, id] of Object.keys(REGION.centre).entries()) {
    const c = REGION.centre[id];
    for (let t = 0; t < 60; t++) {
      const at = { x: Math.round(c.x + (r() - 0.5) * 14), y: Math.round(c.y + (r() - 0.5) * 12) };
      if (!walkable(at) || zoneAt(at) !== id || groundAt(at) === 'grass' || FOOD_AT.has(`${at.x},${at.y}`) || groundAt(at) === 'ford') continue;
      out.push({ at, kind: pickDef(i * 5 + sc * 7 + Math.floor(r() * FIND_DEFS.length)), key: `${sc}:${at.x},${at.y}` });
      break;
    }
  }
  // the Falls always hide one more, near the pool
  for (let t = 0; t < 40; t++) {
    const at = { x: FALLS_AT.x + Math.floor(r() * 5) - 1, y: FALLS_AT.y + Math.floor(r() * 5) - 2 };
    if (!walkable(at) || FOOD_AT.has(`${at.x},${at.y}`) || (at.x === FALLS_AT.x && at.y === FALLS_AT.y) || out.some((f) => near(f.at, at) < 2)) continue;
    out.push({ at, kind: pickDef(sc * 11 + 3), key: `${sc}:${at.x},${at.y}` });
    break;
  }
  findMemo = { k, v: out };
  return out;
}
/**
 * The finds still lying out this season. A find whose note you already hold turns into one you don't, the same kind of
 * animal's first, so each find teaches something new while any are left. The swap depends only on notes no other
 * find this season teaches, so what lies on the map stays put as you walk.
 */
export function findsLeft(s: RoamState): Find[] {
  const known = new Set(s.known ?? []);
  const left = findsOf(s).filter((f) => !(s.finds ?? []).includes(f.key));
  const claimed = new Set<FindKind>(left.filter((f) => !known.has(defOf(f.kind).id)).map((f) => f.kind));
  return left.map((f) => {
    const d = defOf(f.kind);
    if (!known.has(d.id)) return f;
    const fresh = FIND_DEFS.filter((x) => !known.has(x.id) && !claimed.has(x.kind));
    const swap = fresh.find((x) => x.codex === d.codex) ?? fresh[0];
    if (!swap) return f;
    claimed.add(swap.kind);
    return { ...f, kind: swap.kind };
  });
}
const defOf = (k: FindKind) => FIND_DEFS.find((d) => d.kind === k)!;
/** Walking onto or beside a find picks it up: a line about the animal, and a little for the codex. */
function pickUpFind(s: RoamState): RoamState {
  const f = findsLeft(s).find((x) => near(x.at, s.pos) <= 1);
  if (!f) return s;
  const k = defOf(f.kind);
  const run = structuredClone(s.run);
  addFam(run, k.codex, 6, 'a curious find');
  const fact = FIND_FACTS.find((x) => x.id === k.id)!;
  let next: RoamState = learn({ ...s, run, finds: [...(s.finds ?? []), f.key], today: { ...todayOf(s), found: todayOf(s).found + 1 },
    line: '' }, fact, `You find ${k.name}`);
  next = checkGoals(next);
  return next;
}

export interface DayGoal { id: string; text: string; done?: boolean }
export const LITTLE_XP = 3;
const todayOf = (s: RoamState) => s.today ?? { meals: 0, met: 0, found: 0 };
/** Two small things to do today, if you like. Each done one adds a sliver of XP to the life's total. */
function newDayGoals(s: RoamState): DayGoal[] {
  const r = rng(s.seed * 11 + s.day * 4099);
  const next = LOCATIONS[s.run.loc]?.adj ?? [];
  const pool: DayGoal[] = [
    { id: 'drink_early', text: 'Drink before midday' },
    { id: 'meals3', text: 'Eat three meals' },
    { id: 'meet', text: 'Watch another animal pass by' },
    { id: 'cover_sleep', text: 'Sleep in cover tonight' },
    ...(findsLeft(s).length ? [{ id: 'find', text: 'Find something curious' }] : []),
    ...(next.length ? [(() => { const p = next[Math.floor(r() * next.length)]; return { id: `visit:${p}`, text: `Walk to the ${placeName(p)}` }; })()] : []),
  ];
  const a = pool.splice(Math.floor(r() * pool.length), 1)[0];
  const b = pool.splice(Math.floor(r() * pool.length), 1)[0];
  return [a, b].filter(Boolean);
}
/** Marks any of today's little goals that are now done, with their XP and a line. */
function checkGoals(s: RoamState, slept?: 'cover'): RoamState {
  const gs = s.dayGoals;
  if (!gs?.length || s.ended) return s;
  const t = todayOf(s);
  const met = (g: DayGoal) => g.id === 'meals3' ? t.meals >= 3 : g.id === 'meet' ? t.met >= 1 : g.id === 'find' ? t.found >= 1
    : g.id === 'cover_sleep' ? slept === 'cover' : g.id.startsWith('visit:') ? s.run.loc === g.id.slice(6) : false;
  let run: RunState | null = null; const done: string[] = [];
  const ng = gs.map((g) => { if (g.done || !met(g)) return g; run ??= structuredClone(s.run); run.bonusXp = (run.bonusXp ?? 0) + LITTLE_XP; done.push(g.text); return { ...g, done: true }; });
  if (!done.length) return s;
  return { ...s, run: run!, dayGoals: ng, line: `${s.line} Little goal done: ${done.join(', ').toLowerCase()}. +${LITTLE_XP * done.length} XP.`.trim() };
}
/** The drink goal is about the hour, so it is marked where you drink. */
function drankGoal(s: RoamState): RoamState {
  const g = s.dayGoals?.find((x) => x.id === 'drink_early' && !x.done);
  if (!g || s.t >= 0.45) return s;
  const run = structuredClone(s.run); run.bonusXp = (run.bonusXp ?? 0) + LITTLE_XP;
  return { ...s, run, dayGoals: s.dayGoals!.map((x) => (x === g ? { ...x, done: true } : x)), line: `${s.line} Little goal done: ${g.text.toLowerCase()}. +${LITTLE_XP} XP.` };
}

// ---------- other animals out and about (his note, Dec 28: animals moving round the map, worth a little XP) ----------
export interface Wanderer {
  look: 'hind' | 'mouse' | 'fox' | 'wolf' | 'hare' | 'moose'; at: Pos; face: 1 | -1; met?: boolean; moved?: number;
  /** the tile it stepped from, so the map can draw the step */
  from?: Pos;
  /** running from you (his ask, Dec 29): the way it runs, and how many tiles are left */
  flee?: { dir: Pos; left: number };
  /** it has reacted to you today: run, stepped aside or stood its ground (said once) */
  spooked?: boolean;
  /** 2.10.11 (his iPhone play, Dec 31: "a fox and a hare being in close proximity and not reacting to each other"):
   * the one it runs from, when that is another animal and not you */
  scare?: Pos;
  /** a hunter going after another animal passing by: how many more steps it keeps it up */
  chase?: number;
  /** a hunter that gave up a chase rests a while before it tries again */
  rest?: number;
}
/** Each look, the game's own animal it teaches you about (its codex entry), and its name. */
const WANDER_KINDS: { look: Wanderer['look']; codex?: CodexId; name: string; size: 'small' | 'big' }[] = [
  { look: 'hind', codex: 'deer', name: 'deer', size: 'big' }, { look: 'mouse', codex: 'mouse', name: 'mouse', size: 'small' },
  { look: 'fox', codex: 'fox', name: 'fox', size: 'small' }, { look: 'wolf', codex: 'wolf', name: 'wolf', size: 'big' },
  { look: 'hare', name: 'hare', size: 'small' }, { look: 'moose', name: 'moose', size: 'big' },
];
/**
 * Who may wander past this animal: never its own kind (that is its kin), never what hunts it (a wolf passing a deer
 * by would read as a threat that never comes), and never a hunter's own prey (it would look catchable and isn't).
 */
function wanderPool(s: Pick<RoamState, 'species'>): typeof WANDER_KINDS {
  const own: Record<string, Wanderer['look'][]> = { deer: ['hind', 'wolf'], moose: ['moose', 'wolf'], mouse: ['mouse', 'fox'], hare: ['hare', 'fox', 'wolf'], dormouse: ['fox', 'mouse'], wolf: ['wolf', 'hind', 'hare', 'mouse'], tiger: ['hind', 'hare', 'mouse'], hawk: ['mouse', 'hare'], mayfly: [] };
  const skip = own[s.species] ?? [];
  return WANDER_KINDS.filter((k) => !skip.includes(k.look));
}
export const WANDER_COUNT = 13;
/**
 * A new day's wanderers, spread over the whole valley away from you: one in each of the eight places, then the rest
 * anywhere (his iPhone play, Dec 30: "add more random animals across the whole Taiga").
 */
function spawnWanderers(s: RoamState): Wanderer[] {
  const pool = wanderPool(s);
  if (!pool.length) return [];
  const r = rng(s.seed * 17 + s.day * 7919);
  const out: Wanderer[] = [];
  const ok = (at: Pos) => walkable(at) && !behindTall(at) && groundAt(at) !== 'grass' && near(at, s.pos) >= 7 && !out.some((w) => near(w.at, at) < 4);
  // the pool's kinds in a shuffled order each day, so each place does not always get the same animal
  const kinds = pool.map((k) => k.look).sort(() => r() - 0.5);
  let i = 0;
  for (const c of Object.values(REGION.centre)) {
    for (let tries = 0; tries < 40; tries++) {
      const at = { x: Math.round(c.x + (r() - 0.5) * 10), y: Math.round(c.y + (r() - 0.5) * 8) };
      if (ok(at)) { out.push({ look: kinds[i++ % kinds.length], at, face: r() < 0.5 ? 1 : -1 }); break; }
    }
  }
  for (let tries = 0; out.length < WANDER_COUNT && tries < 400; tries++) {
    const at = { x: 1 + Math.floor(r() * (COLS - 2)), y: 1 + Math.floor(r() * (ROWS - 2)) };
    if (ok(at) && !out.some((w) => near(w.at, at) < 6)) out.push({ look: kinds[i++ % kinds.length], at, face: r() < 0.5 ? 1 : -1 });
  }
  return out;
}
/**
 * Your own kind where they live: they no longer stand still, but mill about their ground, a step now and then, never
 * far from it (his iPhone play, Dec 30: static animals). A stag's won hinds, a doe's herd and a paired wolf's mate
 * walk with you instead, and are left alone here.
 */
function kinMill(s: RoamState): RoamState {
  if (!s.hinds.length || isDoe(s) || s.wolfMate || s.encounter) return s;
  const won = hindsWon(s);
  const r = rng(s.seed * 5 + s.steps * 37 + Math.floor(s.t * 7000));
  const now = s.day + s.t;
  let changed = false;
  const hinds = s.hinds.map((h) => {
    if (h.id < won || r() > 0.09) return h;
    const d = Object.values(DIR)[Math.floor(r() * 4)];
    const to = { x: h.at.x + d.x, y: h.at.y + d.y };
    if (!roomFor(s, to) || near(to, h.home) > 2) return h;
    changed = true;
    return { ...h, from: h.at, at: to, moved: now, face: d.x ? (d.x > 0 ? 1 : -1) as 1 | -1 : h.face };
  });
  return changed ? { ...s, hinds } : s;
}
/** Each tick, a wanderer may take a step; one you come close to for the first time today teaches you a little. */
function wanderTick(s: RoamState): RoamState {
  if (!clockStopped(s) && (suitorReady(s) || (!s.nestAt && youngOf(s) && !youngOf(s)!.follow))) s = placeKin(s);
  if (!s.wanderers && !s.ended) s = { ...s, wanderers: spawnWanderers(s) };
  if (!s.dayGoals && !s.ended) s = { ...s, dayGoals: newDayGoals(s), today: { meals: 0, met: 0, found: 0 } };
  if (clockStopped(s) || s.ended) return s;
  // grazing prey turns its head while you stand still, so it can catch sight of you without your taking a step
  if (isHunterSp(s.species) && !s.encounter) s = preyNotices(s);
  s = drinkersSee(s);
  s = kinMill(s);
  if (!s.wanderers?.length) return s;
  const r = rng(s.seed * 3 + s.steps * 101 + Math.floor(s.t * 5000));
  const me = youBeast(s);
  const now = s.day + s.t;
  let run: RunState | null = null, line = s.line, metNow = 0, firstMeet: Fact | null = null;
  // each animal moves in turn and sees where the ones before it went, so two never step onto one tile
  const ws = s.wanderers.slice();
  const cur = () => ({ ...s, wanderers: ws });
  /** the nearest animal passing by that this one runs from (a few tiles) or shies from (right beside it) */
  const threatTo = (i: number) => {
    const b = beastOf(ws[i].look);
    let best = null as { at: Pos; how: 'run' | 'shy'; d: number; look: Wanderer['look'] } | null;
    if (!b) return best;
    ws.forEach((o, j) => {
      const ob = j !== i && beastOf(o.look);
      if (!ob) return;
      const how = reaction(b, ob), d = near(ws[i].at, o.at);
      if (((how === 'run' && d <= 4) || (how === 'shy' && d <= 1)) && (!best || d < best.d)) best = { at: o.at, how, d, look: o.look };
    });
    return best;
  };
  /** the nearest animal passing by that this hunter could catch, near enough to go after */
  const preyFor = (i: number) => {
    const b = beastOf(ws[i].look);
    let best = null as { j: number; d: number } | null;
    if (!b || !FOOD_CHAIN[b].hunts.length) return best;
    ws.forEach((o, j) => {
      const ob = j !== i && beastOf(o.look);
      if (!ob || !canCatch(b, ob)) return;
      const d = near(ws[i].at, o.at);
      if (d <= 5 && (!best || d < best.d)) best = { j, d };
    });
    return best;
  };
  /** one step away from `from`, round what is in the way */
  // the open tile that takes it furthest from `from` (never nearer), so it slips round trees and out of corners
  const stepAway = (i: number, from: Pos, dir0: Pos): Pos | undefined => {
    const n = ws[i], d0 = near(n.at, from);
    let best: Pos | undefined, score = -1;
    for (const d of Object.values(DIR)) {
      const q = { x: n.at.x + d.x, y: n.at.y + d.y };
      if (!roomFor(cur(), q, n)) continue;
      const dq = near(q, from);
      if (dq < d0) continue;
      const sc = dq * 4 + (d.x === dir0.x && d.x ? 1 : 0) + (d.y === dir0.y && d.y ? 1 : 0);
      if (sc > score) { score = sc; best = q; }
    }
    return best;
  };
  const seenByYou = (p: Pos) => !s.encounter && Math.abs(p.x - s.pos.x) <= 5 && Math.abs(p.y - s.pos.y) <= 8;
  for (let i = 0; i < ws.length; i++) {
    ws[i] = ((): Wanderer => {
    const w = ws[i];
    let n = w;
    const wb = beastOf(w.look);
    // running away: a tile each tick, from you or from the animal that scared it, round what is in the way
    if (n.flee && n.flee.left > 0) {
      const t = n.scare ? threatTo(i) : null;
      const from = n.scare ? (t?.at ?? n.scare) : s.pos;
      const to = stepAway(i, from, n.flee.dir);
      const left = n.flee.left - 1;
      return { ...n, from: n.at, at: to ?? n.at, face: to && to.x !== n.at.x ? (to.x > n.at.x ? 1 : -1) : n.face, moved: now, flee: left > 0 ? { ...n.flee, left } : undefined, scare: left > 0 ? n.scare && from : undefined } as Wanderer;
    }
    // seeing you: bolt, step aside or stand its ground, by the food chain
    const how = wb ? reaction(wb, me) : null;
    if (how && !n.flee && near(n.at, s.pos) <= sightRange(s) && canSee(s, n.at, n.face)) {
      const k = WANDER_KINDS.find((x) => x.look === n.look)!;
      if (how === 'stand') {
        if (!n.spooked) line = `The ${k.name} lowers its head and faces you. It will not run from you, and you cannot take it.`;
        return { ...n, spooked: true, face: s.pos.x >= n.at.x ? 1 : -1 } as Wanderer;
      }
      const dir = { x: Math.sign(n.at.x - s.pos.x) || (r() < 0.5 ? 1 : -1), y: Math.sign(n.at.y - s.pos.y) };
      if (!n.spooked) line = how === 'run' ? `The ${k.name} sees you and runs off.${canCatch(me, wb!) ? ' Stay low in tall grass, or come from behind, to get close.' : ''}`
        : `The ${k.name} steps out of your way.`;
      return { ...n, spooked: true, scare: undefined, chase: undefined, flee: { dir, left: how === 'run' ? 9 : 3 }, face: dir.x > 0 ? 1 : -1 } as Wanderer;
    }
    // the animals passing by answer each other by the same food chain: prey bolts from a hunter, a small animal
    // steps out of a big one's way, and a hunter goes after what it could catch (it keeps up for a few steps, then
    // gives up and rests)
    const t = threatTo(i);
    if (t) {
      const dir = { x: Math.sign(n.at.x - t.at.x) || (r() < 0.5 ? 1 : -1), y: Math.sign(n.at.y - t.at.y) };
      return { ...n, scare: t.at, chase: undefined, flee: { dir, left: t.how === 'run' ? 6 : 2 }, face: dir.x > 0 ? 1 : dir.x < 0 ? -1 : n.face } as Wanderer;
    }
    if (n.rest) n = { ...n, rest: n.rest - 1 || undefined };
    const pr = n.rest ? null : preyFor(i);
    if (pr) {
      const p = ws[pr.j], k = WANDER_KINDS.find((x) => x.look === n.look)!, pk = WANDER_KINDS.find((x) => x.look === p.look)!;
      const dx = Math.sign(p.at.x - n.at.x), dy = Math.sign(p.at.y - n.at.y);
      const firstX = Math.abs(p.at.x - n.at.x) >= Math.abs(p.at.y - n.at.y);
      const to = (firstX ? [{ x: dx, y: 0 }, { x: 0, y: dy }] : [{ x: 0, y: dy }, { x: dx, y: 0 }]).filter((d) => d.x || d.y)
        .map((d) => ({ x: n.at.x + d.x, y: n.at.y + d.y })).find((q) => roomFor(cur(), q, w));
      const left = (n.chase ?? 9) - 1;
      if (!n.chase && seenByYou(n.at)) line = `A ${k.name} goes after a ${pk.name}, and the ${pk.name} bolts.`;
      return { ...n, from: n.at, at: to ?? n.at, face: dx ? (dx > 0 ? 1 : -1) : n.face, moved: now, chase: left > 0 ? left : undefined, rest: left > 0 ? undefined : 14 } as Wanderer;
    }
    if (n.chase) n = { ...n, chase: undefined };
    if (r() < 0.3) {
      const d = Object.values(DIR)[Math.floor(r() * 4)];
      const to = { x: n.at.x + d.x, y: n.at.y + d.y };
      if (roomFor(cur(), to, w)) n = { ...n, from: n.at, at: to, face: d.x ? (d.x > 0 ? 1 : -1) : n.face, moved: s.day + s.t };
    }
    if (!n.met && near(n.at, s.pos) <= 3) {
      const k = WANDER_KINDS.find((x) => x.look === n.look)!;
      n = { ...n, met: true };
      if (k.codex) { run ??= structuredClone(s.run); addFam(run, k.codex, 3, 'watched one pass by'); }
      line = `A ${k.name} ${k.size === 'big' ? 'walks' : 'scurries'} past${wb && reaction(wb, me) ? ' without seeing you' : ' and pays you no mind'}.${k.codex ? ` You learn a little about the ${k.name}.` : ''}`;
      metNow++;
      const mf = MEET_FACTS[n.look];
      if (mf && !(s.known ?? []).includes(mf.id) && !firstMeet) firstMeet = mf;
    }
    return n;
    })();
  }
  let out: RoamState = { ...s, wanderers: ws, line, ...(run ? { run } : {}), ...(metNow ? { today: { ...todayOf(s), met: todayOf(s).met + metNow } } : {}) };
  if (firstMeet) out = learn(out, firstMeet, `A ${WANDER_KINDS.find((x) => x.look === Object.keys(MEET_FACTS).find((k) => MEET_FACTS[k] === firstMeet))!.name} passes by`);
  return metNow ? checkGoals(out) : out;
}

/** The animals drinking at the river see you too, and run off if they should, for the rest of the day. */
function drinkersSee(s: RoamState): RoamState {
  const me = youBeast(s);
  let gone = s.drinkersGone ?? [], line = s.line;
  DRINKERS.forEach((d, i) => {
    if (gone.some((g) => g.i === i)) return;
    const b = beastOf(d.sp);
    const how = b ? reaction(b, me) : null;
    if ((how === 'run' || how === 'shy') && near(d.at, s.pos) <= sightRange(s) && canSee(s, d.at, d.face)) {
      gone = [...gone, { i, t: s.day + s.t, dir: { x: Math.sign(d.at.x - s.pos.x) || 1, y: Math.sign(d.at.y - s.pos.y) } }];
      line = `The ${BEAST_NAME[b!]} at the water sees you and runs off.`;
    }
  });
  return gone === s.drinkersGone ? s : { ...s, drinkersGone: gone, line };
}
/** An animal beside you that you could catch, that hasn't seen you and isn't running: one passing by or at the water. */
function catchBeside(s: RoamState): { kind: 'w'; i: number; b: Beast } | { kind: 'd'; i: number; b: Beast } | null {
  if (!isHunterSp(s.species)) return null;
  const me = youBeast(s);
  const wi = (s.wanderers ?? []).findIndex((w) => near(w.at, s.pos) <= 1 && !w.flee && !canSee(s, w.at, w.face) && beastOf(w.look) && canCatch(me, beastOf(w.look)!));
  if (wi >= 0) return { kind: 'w', i: wi, b: beastOf(s.wanderers![wi].look)! };
  const di = DRINKERS.findIndex((d, i) => near(d.at, s.pos) <= 1 && !s.drinkersGone?.some((g) => g.i === i) && !canSee(s, d.at, d.face) && beastOf(d.sp) && canCatch(me, beastOf(d.sp)!));
  return di >= 0 ? { kind: 'd', i: di, b: beastOf(DRINKERS[di].sp)! } : null;
}
/** Spring on it: food by its size, a little Energy, and it is gone for the day. */
function catchIt(s: RoamState): RoamState | null {
  const c = catchBeside(s);
  if (!c) return null;
  const run = structuredClone(s.run);
  const food = CATCH_FOOD[c.b] ?? 10;
  run.satiety = clamp(run.satiety + food);
  run.energy = clamp(run.energy - 6);
  const name = BEAST_NAME[c.b];
  let next: RoamState = { ...s, run, t: s.t + 0.04, line: `You spring from cover. The ${name} never saw you coming. Food +${food}, Energy -6.` };
  if (c.kind === 'w') next = { ...next, wanderers: s.wanderers!.filter((_, i) => i !== c.i) };
  else next = { ...next, drinkersGone: [...(s.drinkersGone ?? []), { i: c.i, t: s.day + s.t, dir: { x: 0, y: 0 }, caught: true }] };
  return checkGoals({ ...next, today: { ...todayOf(next), meals: todayOf(next).meals + 1 } });
}

export function wolfTick(s: RoamState): RoamState {
  s = wanderTick(s);
  if (!s.wolf || clockStopped(s)) return s;
  const w = s.wolf;
  const seen = !hiddenAt(s.pos) && near(w.at, s.pos) <= 9;
  let to = w.at;
  if (seen) to = nextToward(w.at, s.pos);
  else {
    const pick = Object.values(DIR)[Math.floor(rng(s.seed + s.steps * 13 + Math.floor(s.t * 1000))() * 4)];
    const cand = { x: w.at.x + pick.x, y: w.at.y + pick.y };
    if (walkable(cand) && groundAt(cand) !== 'grass') to = cand;
  }
  // the rest of the pack keeps its place round the leader, a step at a time
  const pack = (w.pack ?? []).map((m, i) => {
    const slot = { x: to.x + PACK_SLOTS[i].x, y: to.y + PACK_SLOTS[i].y };
    const dx = Math.sign(slot.x - m.x), dy = Math.sign(slot.y - m.y);
    for (const c of [{ x: m.x + dx, y: m.y + dy }, { x: m.x + dx, y: m.y }, { x: m.x, y: m.y + dy }]) if (walkable(c)) return c;
    return m;
  });
  const next = { ...s, wolf: { at: to, seen, pack } };
  const caught = near(to, s.pos) <= 1 || pack.some((m) => near(m, s.pos) <= 0);
  if (caught) return openThreat({ ...next, wolf: null }, pack.length ? 'The wolf pack has run you down in the open.' : `${foeWords(s).One} has run you down in the open.`);
  return next;
}

/** The D-pad's eight ways: the four arrows and the corners between them (his note, Dec 27: allow sideways movement). */
export type Move = Dir | 'upleft' | 'upright' | 'downleft' | 'downright';
export const MOVE: Record<Move, Pos> = { ...DIR, upleft: { x: -1, y: -1 }, upright: { x: 1, y: -1 }, downleft: { x: -1, y: 1 }, downright: { x: 1, y: 1 } };
/**
 * 2.10.12: the animals that fly. The hawk goes anywhere on the map, over trees, rocks, water and other animals; the
 * mayfly flies over the river as well as the ground, but not through the trees.
 */
const flyOver = (s: Pick<RoamState, 'species'>, p: Pos) => {
  const g = groundAt(p);
  if (g === 'edge') return false;
  if (s.species === 'hawk') return true;
  return s.species === 'mayfly' && (g === 'water' || g === 'ford');
};
// both fly over the animals on the ground rather than bumping into them
/**
 * 2.11.1 (his pick, Jan 2: "Yes I meant swimming across the river", for the moose's Sail ahoy!): a moose is a strong
 * swimmer, so it may swim the river itself, anywhere along it below the Falls. The Falls and the Glen's pool stay water.
 */
export function riverWater(p: Pos): boolean {
  if (p.y < REGION.falls.base || groundAt(p) !== 'water') return false;
  const row = REGION.ground[p.y];
  const w0 = row.findIndex((g) => g === 'water' || g === 'ford');
  let w1 = w0;
  while (w1 + 1 < row.length && (row[w1 + 1] === 'water' || row[w1 + 1] === 'ford')) w1++;
  return p.x >= w0 && p.x <= w1;
}
const free = (s: RoamState, p: Pos) => (s.species === 'hawk' ? flyOver(s, p) : s.species === 'mayfly' ? walkable(p) || flyOver(s, p)
  : s.species === 'moose' ? (walkable(p) || riverWater(p)) && !blocked(s, p) : walkable(p) && !blocked(s, p));
/** Where a move lands: a corner step needs one of its two sides open (no slipping between two trees); against a wall,
 *  a corner step slides along it, so walking into a tree line at an angle keeps you moving. */
function landing(s: RoamState, m: Move): { to: Pos; dir: Dir } | null {
  const d = MOVE[m];
  const hx: Dir = d.x < 0 ? 'left' : 'right', vy: Dir = d.y < 0 ? 'up' : 'down';
  if (d.x === 0 || d.y === 0) { const to = { x: s.pos.x + d.x, y: s.pos.y + d.y }; return free(s, to) ? { to, dir: m as Dir } : null; }
  const side = { x: s.pos.x + d.x, y: s.pos.y }, up = { x: s.pos.x, y: s.pos.y + d.y }, corner = { x: s.pos.x + d.x, y: s.pos.y + d.y };
  if (free(s, corner) && (free(s, side) || free(s, up))) return { to: corner, dir: hx };
  if (free(s, side)) return { to: side, dir: hx };
  if (free(s, up)) return { to: up, dir: vy };
  return null;
}

/**
 * Walking into another animal (2.10.10, his brother's note: NPCs "should be reactive"): it answers you, by the food
 * chain. One that would run from you or shies from you steps out of your way; one that stands up to you holds its
 * ground and faces you; your own kind nudge you and make room. Said once per animal a day, so holding the stick into
 * one doesn't flood the news.
 */
function bump(s: RoamState, m: Move): RoamState {
  const d = MOVE[m];
  const at = { x: s.pos.x + d.x, y: s.pos.y + d.y };
  const wi = (s.wanderers ?? []).findIndex((w) => w.at.x === at.x && w.at.y === at.y);
  if (wi >= 0) {
    const w = s.wanderers![wi];
    const k = WANDER_KINDS.find((x) => x.look === w.look)!;
    const wb = beastOf(w.look), how = wb ? reaction(wb, youBeast(s)) : null;
    const facing = (s.pos.x >= w.at.x ? 1 : -1) as 1 | -1;
    if (how === 'stand') {
      const ws = s.wanderers!.map((x, i) => (i === wi ? { ...x, face: facing, spooked: true } : x));
      return { ...s, wanderers: ws, line: w.spooked && s.line.includes(k.name) ? s.line : `The ${k.name} stands its ground and faces you. You can't push past it.` };
    }
    // out of your way: to the side first, so the path opens
    const sides = d.x && d.y ? [{ x: d.x, y: 0 }, { x: 0, y: d.y }] : d.x ? [{ x: 0, y: 1 }, { x: 0, y: -1 }] : [{ x: 1, y: 0 }, { x: -1, y: 0 }];
    const dir = [...sides, d].find((q) => roomFor(s, { x: w.at.x + q.x, y: w.at.y + q.y }, w)) ?? d;
    const ws = s.wanderers!.map((x, i) => (i === wi ? { ...x, spooked: true, flee: { dir, left: how === 'run' ? 6 : 2 }, face: (dir.x ? (dir.x > 0 ? 1 : -1) : x.face) as 1 | -1 } : x));
    const verb = how === 'run' ? 'startles and runs' : k.size === 'big' ? 'steps out of your way' : 'scoots out of your way';
    return { ...s, wanderers: ws, line: `The ${k.name} ${verb}.` };
  }
  const hi = s.hinds.findIndex((h) => h.id >= hindsWon(s) && h.at.x === at.x && h.at.y === at.y);
  if (hi >= 0) {
    const h = s.hinds[hi];
    const room = [{ x: d.y, y: d.x }, { x: -d.y, y: -d.x }, d].map((q) => ({ x: h.at.x + q.x, y: h.at.y + q.y })).find((q) => roomFor(s, q));
    const hinds = room ? s.hinds.map((x, i) => (i === hi ? { ...x, from: x.at, at: room, moved: s.day + s.t } : x)) : s.hinds;
    const who = s.species === 'deer' ? 'A hind' : `A ${{ mouse: 'mouse', hare: 'hare', moose: 'moose', wolf: 'wolf', tiger: 'tiger', dormouse: 'dormouse' }[s.species as string] ?? 'relative'}`;
    return { ...s, hinds, line: room ? `${who} nudges you and makes room.` : `${who} is in your way and stays put.` };
  }
  return s;
}

/** One step with the D-pad. Tall grass can hide a pack: each step there might start a choice. */
export function step(s: RoamState, m: Move): RoamState {
  if (clockStopped(s)) return s;
  const land = landing(s, m);
  const dir: Dir = land?.dir ?? (MOVE[m].x < 0 ? 'left' : MOVE[m].x > 0 ? 'right' : (m as Dir));
  if (!land) return bump({ ...s, face: dir }, m);
  const to = land.to;
  const run = structuredClone(s.run);
  run.energy = Math.max(0, run.energy - 0.15);
  // the place you stand in is the engine's place: cross a gap and you are in the next one, as the game's Travel would
  const place = zoneAt(to);
  const entered = place !== run.loc;
  if (entered) {
    // a doe who walks her herd on toward the Glen earns their trust, as the game's Follow and Lead do
    if (isDoe(s) && pathStep(run.loc, 'sheltered_glen').next === place) { run.standing += run.rank <= 1 ? 0.5 : 0.25; if (run.rank <= 1) run.cohesion = true; }
    run.loc = place;
    if (!(run.visited ??= []).includes(place)) run.visited.push(place);
  }
  // the hinds you have won walk in your tracks
  const trail = [s.pos, ...s.trail].slice(0, 12);
  const won = hindsWon(s);
  const hinds = s.hinds.map((h) => (h.id < won ? { ...h, at: trail[h.id * 2] ?? h.at, face: (dir === 'left' ? -1 : dir === 'right' ? 1 : h.face) as 1 | -1 } : near(h.at, h.home) > 2 ? { ...h, at: h.home, from: undefined } : h));
  let next: RoamState = { ...s, run, pos: to, face: dir, steps: s.steps + 1, trail, hinds,
    line: entered ? `${placeName(place)}. ${placeBlurb(place)}` : lineFor(to, s), foundClearing: s.foundClearing || groundAt(to) === 'clear' };
  if (entered) checkWin(run);
  next = endFrom(next);
  if (!next.ended && near(to, FALLS_AT) <= 4 && s.fallsSeen !== s.day) {
    next = { ...next, fallsSeen: s.day, line: 'The Falls. The river starts here, pouring over the cliff into a deep pool.' };
    if (!(next.known ?? []).includes(FALLS_FACT.id)) next = learn(next, FALLS_FACT, 'A new place');
  }
  // a landmark (2.10.10): within three steps, its line once a day, and its note the first time
  if (!next.ended) for (const l of LANDMARKS) {
    if (near(to, l.at) > 3 || next.landmarksSeen?.[l.id] === s.day) continue;
    const d = LANDMARK_DEFS[l.id];
    next = { ...next, landmarksSeen: { ...next.landmarksSeen, [l.id]: s.day }, line: d.line };
    if (!(next.known ?? []).includes(d.fact.id)) next = learn(next, d.fact, 'A new place');
    break;
  }
  if (!next.ended) next = pickUpFind(next);
  if (entered && !next.ended) next = checkGoals(next);
  if (isHunterSp(s.species) && !next.ended) next = preyNotices(next);
  // the first day is for learning to walk and eat: the grass holds no hunter yet (the sweep lost newborns on day 1)
  if (groundAt(to) === 'grass' && !next.ended && !TOP_HUNTER(s.species) && !isFlyerSp(s.species) && next.day > 1) {
    const tod = timeOf(s.t);
    const chance = (tod === 'night' ? 0.1 : tod === 'dusk' ? 0.07 : 0.03) * (groundHolds(next) ? 0.4 : 1) * birthGrass(next, to);
    if (rng(s.seed + next.steps * 7919)() < chance) next = openThreat(next, `The grass moves. ${foeWords(s).Many} ${foeWords(s).many === 'wolves' ? 'were' : 'was'} lying low here.`);
  }
  return next;
}

function lineFor(p: Pos, s: RoamState): string {
  const g = groundAt(p);
  if (g === 'grass') return 'Tall grass: food grows at its edges, but something could be lying in it.';
  if (g === 'ford') return 'Stones under the water. You can cross here.';
  if (g === 'clear' && isStag(s)) { const roar = engineAct(s, 'roar'); return !roar ? '' : roar.disabled ? days(`The hinds' ground. ${roar.disabled}.`) : 'The hinds watch you. Roar to gather them.'; }
  if (g === 'bush') return 'A thicket. Safe cover for the night.';
  return s.line;
}

// ---------- what the action button offers where you stand ----------
/** drink, eat, sleep and rest are the map's own; any other id is the engine action of that name. */
export type ActId = string;
export interface Act { id: ActId; label: string; icon: 'drop' | 'leaf' | 'heart' | 'moon' | 'zz' }

const engineAct = (s: RoamState, id: string): Action | undefined => getActions(s.run).find((a) => a.id === id);
/** What the engine's food menu holds in a place, for this animal now (kept per run, since a run is never changed in place). */
const menus = new WeakMap<RunState, Map<string, FoodOption[]>>();
function menuIn(run: RunState, place: string): FoodOption[] {
  let m = menus.get(run);
  if (!m) { m = new Map(); menus.set(run, m); }
  let out = m.get(place);
  if (!out) { out = foodMenu(place === run.loc ? run : { ...run, loc: place }).filter((o) => !o.disabled); m.set(place, out); }
  return out;
}
const FOOD_AT = new Map(REGION.foods.map((f, i) => [`${f.at.x},${f.at.y}`, i]));
/** The engine food each food tile holds today: what this stag can really eat in that place, this season. */
export function foodOn(s: RoamState, at: Pos): FoodOption | undefined {
  const key = `${at.x},${at.y}`;
  const i = FOOD_AT.get(key);
  if (i === undefined || s.eaten.includes(key) || s.fled?.some((f) => f.key === key)) return undefined;
  const f = REGION.foods[i];
  const menu = menuIn(s.run, f.zone);
  if (!menu.length) return undefined;
  // the food fits its spot (his note, Dec 28): water plants and fish only by the water; by tall grass, the grass foods
  // come first; by trees, the woods' foods; whatever fits nowhere else stays on open ground
  const kindOf = (o: FoodOption) => SPOT_OF[foodSprite(o)] ?? 'open';
  const near = menu.filter((o) => kindOf(o) === f.spot);
  const dry = menu.filter((o) => kindOf(o) !== 'water');
  const pick = f.spot === 'water' ? (near.length ? near : menu) : near.length ? near : dry;
  return pick.length ? pick[i % pick.length] : undefined;
}
/** Which spot each food sprite belongs at. Prey animals go anywhere. */
const SPOT_OF: Record<string, 'water' | 'grass' | 'tree'> = {
  lily: 'water', reeds: 'water', fish: 'water',
  seeds: 'grass', seedheads: 'grass', grass: 'grass', clover: 'grass', herbs: 'grass', straw: 'grass', worms: 'grass',
  beetle: 'grass', stalks: 'grass', hips: 'grass', flowers: 'grass', heather: 'grass',
  berries: 'tree', acorns: 'tree', nuts: 'tree', leaves: 'tree', buds: 'tree', bark: 'tree', twigs: 'tree', ivy: 'tree',
  bramble: 'tree', cone: 'tree', grubs: 'tree', bilberries: 'tree',
};
export const foodSprite = (o: FoodOption) => foodDef(o.id)?.sprite ?? 'grass';

// ---------- prey (his note, Dec 28: animals don't just stand there while a tiger stalks) ----------
/** What a hunter's food looks like on the map: the animal itself. */
export const PREY_LOOK: Record<string, 'hind' | 'hare' | 'mouse'> = { deer: 'hind', calf: 'hind', hare: 'hare', vole: 'mouse' };
export const isPreyFood = (o: FoodOption) => !!PREY_LOOK[foodSprite(o)];
/** How close you get before prey notices you, in steps. */
export const PREY_SEES = 5;
/**
 * As a hunter comes near, each animal it could catch looks up once: some slip away, the rest keep grazing and can be
 * stalked. Coming through tall grass or a thicket, and at night, fewer notice. What stays is what you can catch.
 */
function preyNotices(s: RoamState): RoamState {
  let fled = s.fled ?? [], calm = s.calm ?? [];
  let line = s.line;
  const me = youBeast(s);
  for (const f of REGION.foods) {
    const key = `${f.at.x},${f.at.y}`;
    if (near(f.at, s.pos) > sightRange(s) || fled.some((x) => x.key === key)) continue;
    const o = foodOn(s, f.at);
    if (!o || !isPreyFood(o)) continue;
    const look = PREY_LOOK[foodSprite(o)];
    const b = beastOf(look) ?? 'deer';
    const name = look === 'hare' ? 'hare' : look === 'mouse' ? 'vole' : 'deer';
    // it runs only if it can see you: from the open, in front of it, with nothing between you
    if (reaction(b, me) === 'run' && preyWatching(s, f.at) && canSee(s, f.at, preyFace(s, f.at))) {
      const dx = Math.sign(f.at.x - s.pos.x) || 1, dy = Math.sign(f.at.y - s.pos.y);
      fled = [...fled, { key, t: s.day + s.t, dir: { x: dx, y: dy }, look }];
      line = `The ${name} looks up, sees you and runs. Move while it eats, stand still when it looks up, or keep low in tall grass.`;
    } else if (!calm.includes(key) && near(f.at, s.pos) <= 3) {
      calm = [...calm, key];
      line = `A ${name} hasn't seen you. Creep up while it eats, stand still when it looks up, then pounce.`;
    }
  }
  return fled === s.fled && calm === s.calm ? s : { ...s, fled, calm, line };
}
/** For a hunter: the prey right beside you (or under you) that hasn't run, if any. */
function preyBeside(s: RoamState): { at: Pos; o: FoodOption } | null {
  for (const f of REGION.foods) {
    if (near(f.at, s.pos) > 1) continue;
    const o = foodOn(s, f.at);
    if (o && isPreyFood(o)) return { at: f.at, o };
  }
  return null;
}
/** The food you can eat from where you stand: under you, or for a hunter the prey beside you. */
function mealHere(s: RoamState): { at: Pos; o: FoodOption } | null {
  if (isHunterSp(s.species)) { const p = preyBeside(s); if (p) return p; }
  const o = foodOn(s, s.pos);
  return o ? { at: s.pos, o } : null;
}
const besideWater = (p: Pos) => [p, ...Object.values(DIR).map((d) => ({ x: p.x + d.x, y: p.y + d.y }))].some((q) => groundAt(q) === 'water' || groundAt(q) === 'ford');
const atClearing = (s: RoamState) => isDoe(s) || (isStag(s) && groundAt(s.pos) === 'clear') || s.hinds.some((h) => h.id >= hindsWon(s) && near(h.at, s.pos) <= 4);
/** The engine actions this animal's goal moves by (not eating, resting or walking), and whether each can be used here. */
/** Steps that take a whole day in the game: nursing, a den's work, a call, a howl to build a bond. Once a day each. */
const DAILY = ['nurse', 'tend', 'den', 'mate', 'call', 'howl', 'court'];
/** A jack or a male mouse may try again for a female who is still near: his chase is a try, not a day's work. */
const isDaily = (s: Pick<RoamState, 'species' | 'run'>, id: string) => DAILY.includes(id) && !(id === 'court' && (s.species === 'hare' || s.species === 'mouse'));
function goalActs(s: RoamState): { a: Action; here: boolean }[] {
  // a paired wolf's howl builds the bond; once it is built, the button would only be a trap (his jack note, Dec 28)
  const bonded = s.species === 'wolf' && s.run.breed?.stage === 'paired' && s.run.standing >= 3;
  return getActions(s.run).filter((a) => !MAP_ACTS.includes(a.id) && !(a.id === 'howl' && /family/.test(a.label)) && !(a.id === 'howl' && bonded))
    .map((a) => ({ a, here: !a.disabled && !(isDaily(s, a.id) && s.doneToday?.includes(a.id)) && !(a.id === 'hibernate' && fatShort(s)) && !(YOUNG_ACTS.includes(a.id) && !besideYoung(s)) && (
    s.species === 'tiger' && a.id === 'court' && s.run.scent ? s.run.scent.loc === s.run.loc
      : s.species === 'tiger' && TERRITORY_ACTS.includes(a.id) ? inTerritory(s)
      : ALONE_ACTS[s.species]?.includes(a.id) ? true
        : !KIN_ACTS.includes(a.id) || atClearing(s)) }));
}
const nearTree = (p: Pos) => Object.values(DIR).some((d) => groundAt({ x: p.x + d.x, y: p.y + d.y }) === 'tree');
const inCover = (p: Pos) => hiddenAt(p) || nearTree(p);

/** One button, two at most: the thing under your feet first. Each is an engine action the engine allows right now. */
export function actsHere(s: RoamState): Act[] {
  if (s.ended || s.encounter) return [];
  const out: Act[] = [];
  // what this animal's goal moves by, where it can be done (with your own kind for courting, anywhere for the rest),
  // first: a mate beside you must never lose her button to a drink or a flower (his note, Dec 28)
  // the goal's step first: a fresh step (mate, once the bond is built) ahead of one that only repeats (a howl)
  const ga = goalActs(s).filter((x) => x.here);
  const g = goalDetail(s.run), stepNow = `${g.next ?? ''}`.toLowerCase();
  ga.sort((x, y) => (stepNow.includes(actWord(y.a, s.species).toLowerCase()) ? 1 : 0) - (stepNow.includes(actWord(x.a, s.species).toLowerCase()) ? 1 : 0));
  for (const { a, here } of ga) {
    if (!here || out.length >= 2) continue;
    out.push({ id: a.id, label: actWord(a, s.species), icon: a.id === 'hibernate' ? 'moon' : 'heart' });
  }
  const meal = mealHere(s);
  if (meal && out.length < 2) out.push({ id: 'eat', label: isPreyFood(meal.o) ? 'Pounce' : meal.o.label, icon: 'leaf' });
  else if (out.length < 2 && catchBeside(s)) out.push({ id: 'catch', label: 'Pounce', icon: 'leaf' });
  if (besideWater(s.pos) && out.length < 2 && s.species !== 'mayfly') out.push({ id: 'drink', label: 'Drink', icon: 'drop' });
  for (const c of careActs(s)) if (out.length < 2) out.push(c);
  // sleep at dusk and night, or rest when worn out, always has a place: it takes the small button if need be
  const tod = timeOf(s.t);
  // a mayfly has one day and never sleeps it away (it may rest when worn out)
  const sleep: Act | null = (tod === 'night' || tod === 'dusk') && s.species !== 'mayfly' ? { id: 'sleep', label: 'Sleep', icon: 'moon' }
    : s.run.energy < 25 ? { id: 'rest', label: 'Rest', icon: 'zz' } : null;
  if (sleep) { if (out.length >= 2) out[1] = sleep; else out.push(sleep); }
  // a goal step stays the big button even at dusk; sleep takes the small one
  return out.slice(0, 2);
}

/** Run one engine action now, within today: its real effects, without a new turn (dawn brings the turn). */
function runEngine(s: RoamState, id: string, target?: string): RoamState {
  const run = structuredClone(s.run);
  run.last = [];
  perform(run, id, target);
  if (!run.ended) checkWin(run);
  if (run.event && run.event.kind !== 'threat') run.event = null;
  // an action that moved you on (a young wolf leaving home, say) puts you in that place on the map too
  const pos = run.loc !== zoneAt(s.pos) ? openNear(REGION.centre[run.loc], 1)[0] ?? s.pos : s.pos;
  return placeKin(endFrom({ ...s, run, pos, line: lastLine(run) || s.line }));
}

/** A choice made with the action button. Each takes a little of the day. */
export function act(s: RoamState, id: ActId): RoamState {
  if (clockStopped(s)) return s;
  let next: RoamState;
  const cared = id === 'catch' ? catchIt(s) : careAct(s, id);
  if (id === 'catch' && !cared) return s;
  if (cared) next = cared;
  else if (id === 'drink') next = drankGoal({ ...s, water: clamp(s.water + DRINK), t: s.t + 0.03, line: 'You drink deep. Everyone comes here to drink, so keep an eye out.' });
  else if (id === 'eat') {
    const meal = mealHere(s);
    if (!meal) return s;
    next = runEngine({ ...s, eaten: [...s.eaten, `${meal.at.x},${meal.at.y}`], t: s.t + 0.04 }, 'eat', meal.o.id);
    if (next.run.satiety > s.run.satiety) next = checkGoals({ ...next, today: { ...todayOf(next), meals: todayOf(next).meals + 1 } });
  } else if (id === 'rest') next = runEngine({ ...s, t: s.t + 0.08 }, 'rest', 'nap');
  else if (id !== 'sleep') {
    next = runEngine({ ...s, t: s.t + 0.05 }, id);
    if (isDaily(s, id) && !next.ended) next = { ...next, doneToday: [...(next.doneToday ?? []), id], line: `${next.line} That is done for today.`.trim() };
  }
  else {
    // sleep: a nap's rest, then the night passes and the engine's dawn comes
    const open = !inCover(s.pos);
    const slept = runEngine(open ? s : checkGoals(s, 'cover'), 'rest', 'nap');
    next = dawn({ ...slept, t: 0.02, day: s.day + 1, water: clamp(s.water - 12) });
    if (!next.encounter && open && !TOP_HUNTER(s.species) && rng(s.seed + s.day * 101)() < 0.35) next = openThreat(next, `You wake to ${foeWords(s).many}. Sleeping in the open was a risk.`);
    else if (!next.encounter) next = { ...next, line: next.line || (open ? 'You sleep out in the open.' : 'You sleep in cover and wake at dawn.') };
  }
  if (s.species === 'mayfly') return next.ended ? next : mayflyHour(next);
  if (next.t >= 1) next = dawn({ ...next, t: next.t - 1, day: next.day + 1 });
  return next;
}

// ---------- the choice: a hunter, on the engine's own threat rules and odds ----------
/** The words for this animal's hunter. */
export function foeWords(s: Pick<RoamState, 'species'>) {
  const p = AMBUSHER[s.species];
  return p === 'fox' ? { one: 'a fox', One: 'A fox', many: 'a fox', Many: 'A fox', Name: 'A fox' }
    : p === 'rival' ? { one: 'a strange wolf', One: 'A strange wolf', many: 'a strange wolf', Many: 'A strange wolf', Name: 'Strange wolf' }
    : p === 'rival_tiger' ? { one: 'another tiger', One: 'Another tiger', many: 'another tiger', Many: 'Another tiger', Name: 'Another tiger' }
    : p === 'swallow' ? { one: 'a swallow', One: 'A swallow', many: 'a swallow', Many: 'A swallow', Name: 'A swallow' }
    : { one: 'a wolf', One: 'A wolf', many: 'wolves', Many: 'Wolves', Name: 'Wolves' };
}
/** For checks in the browser: a hunter comes, as one would in the grass. */
export const testThreat = (s: RoamState) => openThreat(s, `The grass moves. ${foeWords(s).Many} ${foeWords(s).many === 'wolves' ? 'were' : 'was'} lying low here.`);
// ---------- the waiting days (his picks, Dec 29: teach the young, improve the home, mark your ground) ----------
/** How many lessons, loads for the home and posts there are. */
export const CARE_MAX = 3;
const TEACH: Record<RoamSpecies, string> = {
  hare: 'Teach them to freeze', mouse: 'Teach them to hide', tiger: 'Teach them to stalk', wolf: 'Teach them to track',
  moose: 'Teach your calf to wade', deer: 'Teach them to listen', dormouse: 'Teach them to climb',
  hawk: 'Teach them to fly', mayfly: 'Teach them',
};
const TAUGHT: Record<RoamSpecies, string> = {
  hare: 'You thump the ground, and the leverets press flat and still. They learn to freeze at a shadow.',
  mouse: 'You squeak a warning, and the pups dive under the leaves. They learn to hide.',
  tiger: 'You creep low through the grass, and the cubs creep after you, tails twitching. They learn to stalk.',
  wolf: 'You put your nose to a fresh trail, and the pups follow it with you. They learn to track.',
  moose: 'You wade into the shallows, and your calf follows, splashing. It learns to wade.',
  deer: 'You stand still with ears up, and the young do the same. They learn to listen.',
  dormouse: 'You climb a low branch, and the young scramble after you. They learn to climb.',
  hawk: 'You flap from the rim of the nest to a branch and back, and the chicks beat their wings after you. They learn to fly.',
  mayfly: '',
};
/**
 * The ground each animal marks when it has no young to keep (his note, Dec 29, from a wolf life: "Mark your ground
 * round open meadow?"): where its kind belong, a wolf in the woods of the Deep Pines rather than the deer's meadow.
 */
const GROUND_PLACE: Record<RoamSpecies, string | null> = {
  deer: 'open_meadow', hare: 'clover_field', mouse: 'birch_edge', dormouse: 'deep_pines', moose: 'reed_bank', wolf: 'deep_pines', tiger: null,
  hawk: 'windy_ridge', mayfly: null,
};
/** The place you keep: your young's, a tiger's territory, else your kind's own ground. */
const homeLoc = (s: RoamState) => s.nestAt?.loc ?? (s.run.territory?.[0]) ?? GROUND_PLACE[s.species] ?? s.run.loc;
/** Your marked ground keeps hunters away while its marks last, as long as you are on it. */
export const groundHolds = (s: Pick<RoamState, 'ground' | 'day' | 'pos'>) => !!s.ground?.until && s.ground.until >= s.day && zoneAt(s.pos) === s.ground.loc;
/** Three posts round the place you keep, spread out: rocks, trunks and stumps to leave your scent on. */
function ensureGround(s: RoamState): RoamState {
  // a tiger already marks her ground with the engine's own Mark here, place by place, and a young male must find his
  // own; scent posts on top would be a second, clashing way to do the same thing
  if (s.species === 'tiger') return s.ground ? { ...s, ground: undefined } : s;
  if (!isGrown(s) || s.ended) return s;
  const loc = homeLoc(s);
  const g = s.ground;
  const worn = g?.until !== undefined && g.until < s.day;
  if (g && g.loc === loc && !worn) return s;
  const c = REGION.centre[loc];
  if (!c) return s;
  const posts: Pos[] = [];
  const r = rng(s.seed * 17 + s.day * 31 + loc.length);
  const a0 = r() * Math.PI * 2;
  for (let i = 0; i < CARE_MAX; i++) {
    const a = a0 + (i * Math.PI * 2) / CARE_MAX;
    for (let d = 8; d >= 3; d--) {
      const p = { x: Math.round(c.x + Math.cos(a) * d), y: Math.round(c.y + Math.sin(a) * d) };
      const gr = groundAt(p);
      if (zoneAt(p) === loc && walkable(p) && gr !== 'ford' && gr !== 'bank' && !posts.some((q) => near(q, p) < 3)) { posts.push(p); break; }
    }
  }
  if (posts.length < CARE_MAX) for (const p of openNear(c, CARE_MAX - posts.length, posts)) posts.push(p);
  return { ...s, ground: { loc, posts, done: posts.map(() => false) } };
}
/** What you could pick up for the home from the tile you stand on or beside: grass, moss off a bush, or sticks under a tree. */
function loadHere(p: Pos): Load | null {
  const g = groundAt(p);
  if (g === 'grass') return 'grass';
  if (g === 'bush') return 'moss';
  if (Object.values(DIR).some((d) => groundAt({ x: p.x + d.x, y: p.y + d.y }) === 'tree')) return 'sticks';
  if (Object.values(DIR).some((d) => groundAt({ x: p.x + d.x, y: p.y + d.y }) === 'bush')) return 'moss';
  return null;
}
const LOAD_WORD: Record<Load, string> = { grass: 'grass', moss: 'moss', sticks: 'sticks' };
/** The steps for the waiting days that fit where you stand, each only where it makes sense (his rule: context only). */
function careActs(s: RoamState): Act[] {
  if (s.ended || s.encounter || !isGrown(s)) return [];
  const out: Act[] = [];
  const y = youngOf(s);
  const l = s.lessons ?? { n: 0, day: -1 };
  if (y && (y.follow || besideYoung(s)) && l.n < CARE_MAX && l.day !== s.day) out.push({ id: 'teach', label: TEACH[s.species], icon: 'heart' });
  const h = s.home ?? { level: 0 };
  if (y && !y.follow && s.nestAt && h.level < CARE_MAX) {
    const den = y.look === 'cub' || y.look === 'wolfpup';
    if (h.carrying && besideYoung(s)) out.push({ id: 'line', label: den ? 'Line the den' : 'Line the nest', icon: 'leaf' });
    else if (!h.carrying && zoneAt(s.pos) === s.nestAt.loc && near(s.pos, s.nestAt.at) >= 2) {
      const ld = loadHere(s.pos);
      if (ld) out.push({ id: 'gather', label: ld === 'grass' ? 'Pick up grass' : ld === 'moss' ? 'Gather moss' : 'Pick up sticks', icon: 'leaf' });
    }
  }
  const g = s.ground;
  if (g && !g.until) {
    const i = g.posts.findIndex((p, k) => !g.done[k] && near(p, s.pos) <= 1);
    if (i >= 0) out.push({ id: 'scent', label: 'Scent-mark', icon: 'heart' });
  }
  return out;
}
/** Do one of the waiting days' steps. */
function careAct(s: RoamState, id: string): RoamState | null {
  const xp = (r: RunState) => { r.bonusXp = (r.bonusXp ?? 0) + LITTLE_XP; };
  if (id === 'teach') {
    const y = youngOf(s); if (!y) return null;
    const run = structuredClone(s.run); xp(run); run.energy = Math.max(0, run.energy - 2);
    const n = (s.lessons?.n ?? 0) + 1;
    return { ...s, run, t: s.t + 0.05, lessons: { n, day: s.day },
      line: `${TAUGHT[s.species]} Lesson ${n} of ${CARE_MAX}: they are quicker to stay safe now. +${LITTLE_XP} XP.` };
  }
  if (id === 'gather') {
    const ld = loadHere(s.pos); if (!ld) return null;
    const y = youngOf(s);
    return { ...s, t: s.t + 0.02, home: { level: s.home?.level ?? 0, carrying: ld },
      line: `You pick up some ${LOAD_WORD[ld]}. Carry it back to your ${y?.word ?? 'young'}.` };
  }
  if (id === 'line') {
    const c = s.home?.carrying; if (!c) return null;
    const y = youngOf(s), den = y?.look === 'cub' || y?.look === 'wolfpup';
    const level = (s.home?.level ?? 0) + 1;
    const run = structuredClone(s.run); xp(run);
    return { ...s, run, t: s.t + 0.04, home: { level },
      line: `You work the ${LOAD_WORD[c]} into the ${den ? 'den' : 'nest'}. It is warmer and better hidden now (${level} of ${CARE_MAX}). +${LITTLE_XP} XP.` };
  }
  if (id === 'scent') {
    const g = s.ground; if (!g) return null;
    const i = g.posts.findIndex((p, k) => !g.done[k] && near(p, s.pos) <= 1); if (i < 0) return null;
    const done = g.done.map((d, k) => d || k === i);
    const all = done.every(Boolean);
    const run = all ? structuredClone(s.run) : s.run; if (all) xp(run);
    return { ...s, run, t: s.t + 0.03, ground: { ...g, done, until: all ? s.day + CARE_MAX : undefined },
      line: all ? `You leave your scent on the last post. the ${placeName(g.loc)} smells of you now: hunters and rivals keep away for ${CARE_MAX} days. +${LITTLE_XP} XP.`
        : `You leave your scent on the post (${done.filter(Boolean).length} of ${CARE_MAX}). Find the others in the ${placeName(g.loc)}.` };
  }
  return null;
}
/** Lessons and a better home keep the young safer: a loss the hunt or hunger caused may not happen. */
function keepYoung(prev: RoamState, next: RoamState): RoamState {
  const keep = Math.min(0.6, 0.12 * (prev.lessons?.n ?? 0) + 0.15 * (prev.home?.level ?? 0));
  if (keep <= 0 || next.run.ended) return next;
  const a = prev.run, b = next.run;
  const lost = (a.nest && b.litters === a.litters && (!b.nest || b.nest.pups < a.nest.pups))
    || (a.breed?.young && b.breed && b.breed.stage === a.breed.stage && (b.breed.young ?? 0) < a.breed.young)
    || (a.calf?.stage === 'with' && (!b.calf || b.calf.count < a.calf.count) && !b.ended);
  if (!lost || rng(prev.seed * 7 + prev.day * 53 + prev.steps)() >= keep) return next;
  const run = structuredClone(b);
  if (a.nest) run.nest = { ...(b.nest ?? a.nest), pups: a.nest.pups };
  if (a.breed?.young && run.breed) run.breed = { ...run.breed, young: a.breed.young };
  if (a.calf?.stage === 'with') run.calf = { ...(b.calf ?? a.calf), count: a.calf.count };
  const y = youngOf(prev);
  return { ...next, run, nestAt: prev.nestAt, home: prev.home, line: `${next.line} But your ${y?.word ?? 'young'} were ready: they kept still and safe. None was lost.`.trim() };
}

/** Any tile within r of p (a square) that passes the test. */
const anyNear = (p: Pos, r: number, ok: (q: Pos) => boolean) => {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (ok({ x: p.x + dx, y: p.y + dy })) return true;
  return false;
};
const treesNear = (p: Pos, r: number) => anyNear(p, r, (q) => groundAt(q) === 'tree');
const shelterNear = (p: Pos, r: number) => anyNear(p, r, (q) => groundAt(q) === 'grass' || groundAt(q) === 'bush' || groundAt(q) === 'tree');
/**
 * Whether a way out of a hunter makes sense where you stand: hiding wants cover under you (a hare's form is any flat
 * ground), a mouse bolts for cover only with cover close by, a dormouse scurries up a tree only with one close, a
 * moose swims only with the water beside her, and a deer calls a warning only to other deer near enough to hear.
 */
function escapeFits(s: RoamState, id: string): boolean {
  const p = s.pos;
  switch (id) {
    case 'hide':
      if (s.species === 'hare') return true;
      // a mayfly settles on a reed: by the water or in tall grass
      if (s.species === 'mayfly') return hiddenAt(p) || anyNear(p, 2, (q) => groundAt(q) === 'water' || groundAt(q) === 'bank');
      if (s.species === 'dormouse') return treesNear(p, 1);
      return inCover(p) || shelterNear(p, 1);
    case 'bolt':
      if (s.species === 'mouse') return shelterNear(p, 4);
      if (s.species === 'dormouse') return treesNear(p, 3);
      return true;
    case 'swim': return anyNear(p, 2, (q) => groundAt(q) === 'water' || groundAt(q) === 'ford');
    case 'warn': return isDoe(s) ? s.run.herd > 1 : s.hinds.some((h) => near(h.at, p) <= 8) || (s.wanderers ?? []).some((w) => w.look === 'hind' && near(w.at, p) <= 8);
    default: return true;
  }
}

function openThreat(s: RoamState, text: string): RoamState {
  const run = structuredClone(s.run);
  const pred = AMBUSHER[s.species];
  if (!run.event || run.event.kind !== 'threat') run.event = { id: `roam_${pred}`, name: foeWords(s).Name, text, kind: 'threat', pred };
  if (run.event.pred === 'wolf') run.event.pack = packSize(s);
  // keep eating is a choice only when you were eating: standing on food
  let acts = getActions(run).filter((a) => !a.disabled && (a.id !== 'risky' || !!foodOn(s, s.pos)));
  // only the ways out that fit where you stand (his note, Dec 29: context awareness for the escape options too)
  const offered = acts;
  const fit = acts.filter((a) => escapeFits(s, a.id));
  // caught in the open with no cover or tree to make for, a small animal just runs
  if (!fit.length) acts = acts.filter((a) => a.id === 'bolt' || a.id === 'fight').map((a) => (a.id === 'bolt' ? { ...a, label: 'Run for it' } : a));
  else acts = fit;
  if (!acts.length) acts = offered;
  // a moose with no trees about has nothing to crash through: she just runs
  acts = acts.map((a) => (a.id === 'bolt' && s.species === 'moose' && !treesNear(s.pos, 3) ? { ...a, label: 'Run for it' } : a));
  // his rule: four buttons at most; the risky keep-eating choice goes first, then the herd warning
  for (const drop of ['risky', 'warn']) if (acts.length > 4) acts = acts.filter((a) => a.id !== drop);
  const choices = acts.slice(0, 4).map((a) => ({ id: a.id, label: days(a.label), hint: days(a.hint ?? '') }));
  // nothing to choose (the life just ended, say): no choice comes up
  if (!choices.length) return s;
  return { ...s, run, wolf: null, encounter: { title: `${run.event.name}!`, text: days(run.event.text || text), pred: run.event.pred ?? pred, choices } };
}

export function choose(s: RoamState, id: string): RoamState {
  const e = s.encounter;
  if (!e || e.done) return s;
  const hp0 = s.run.hp, herd0 = s.run.herd;
  // a hunter met on the map (not the game's own morning threat) takes at most one herd-mate, and only if it catches
  // you (Dec 28 sweep: the doe's herd went 8 to 2 in six days from map hunts alone)
  const mapHunt = !!s.run.event?.id?.startsWith('roam_');
  const run = structuredClone(s.run);
  run.last = [];
  perform(run, id);
  if (mapHunt && run.herd < herd0) run.herd = run.hp < hp0 ? herd0 - 1 : herd0;
  run.event = null;
  if (!run.ended) checkWin(run);
  const outcome: 'safe' | 'hurt' | 'killed' = run.ended?.type === 'death' ? 'killed' : run.hp < hp0 ? 'hurt' : 'safe';
  const kept = keepYoung(s, { ...s, run, line: lastLine(run) });
  return { ...s, run: kept.run, t: s.t + 0.04, encounter: { ...e, done: { choice: id, outcome, text: (kept.line || lastLine(run)) || (outcome === 'safe' ? 'You get away.' : 'They catch you.') } } };
}

/** Back to the map once the result has played. */
export function closeEncounter(s: RoamState): RoamState {
  if (!s.encounter?.done) return s;
  return endFrom({ ...s, encounter: null, line: s.encounter.done.text });
}

// ---------- the goal, from the engine's own goal sheet, always in view ----------
export interface GoalStep { label: string; state: 'done' | 'now' | 'later' | 'locked'; note?: string; why?: string }
export interface GoalView {
  goal: string; chip: string; locked: boolean; steps: GoalStep[]; next: string;
  /** where the arrow would point now, through the gaps on the way */
  target: Pos | null;
  /** the end of the way: the spot itself, before routing */
  aim: Pos | null;
  /**
   * His call (Dec 27): the arrow locks on only for goals you can see and reach, like your own kind to court, a rival
   * to fight or a named place like the Glen. For needs (eat, grow, wait for the season) it stays away unless asked
   * for, and useful things nearby glow instead.
   */
  tangible: boolean;
}
const CLEARING_MID: Pos = { x: REGION.clearing.x + Math.floor(REGION.clearing.w / 2), y: REGION.clearing.y + Math.floor(REGION.clearing.h / 2) };
/** The Sheltered Glen, the winter range, up the valley beyond the Deep Pines. */
const GLEN_MID: Pos = { x: Math.round(REGION.centre.sheltered_glen.x), y: Math.round(REGION.centre.sheltered_glen.y) };

/** The way to a spot in another place goes through the gaps: the arrow points to the gap into the next place on the engine's path. */
export function routeTo(s: RoamState, goal: Pos | null): { at: Pos | null; via: string } {
  if (!goal) return { at: goal, via: '' };
  // a flyer goes straight there, over whatever lies between
  if (isFlyerSp(s.species)) return { at: goal, via: '' };
  const from = zoneAt(s.pos), to = zoneAt(goal);
  if (from === to) return { at: goal, via: '' };
  // the sweep's bug: at a crooked edge between two places the arrow flipped between the goal and the gap each step,
  // and the animal walked back and forth until it died of thirst. When the goal is a short, open walk away, point
  // straight at it, whatever places lie between.
  const walk = walkDist(goal)[s.pos.y * COLS + s.pos.x];
  if (walk >= 0 && walk <= near(s.pos, goal) + 6 && walk <= 30) return { at: goal, via: '' };
  const next = pathStep(from, to).next;
  // aim a few steps through the gap, so the arrow leads you on through it, not onto it
  const through = next ? throughGap(from, next) : null;
  return through ? { at: through, via: next! } : { at: goal, via: '' };
}

/**
 * Steps on foot from one tile to every other, round trees and the river (the review's note: food across the water
 * looked near, but the only way over is the ford). Kept for the last few tiles asked about.
 */
const walkCache = new Map<number, Int16Array>();
export function walkDist(from: Pos): Int16Array {
  const k0 = from.y * COLS + from.x;
  const hit = walkCache.get(k0);
  if (hit) return hit;
  const d = new Int16Array(COLS * ROWS).fill(-1);
  d[k0] = 0;
  const q = [k0];
  for (let i = 0; i < q.length; i++) {
    const k = q[i], x = k % COLS, y = (k - x) / COLS;
    for (const v of Object.values(DIR)) {
      const n = { x: x + v.x, y: y + v.y };
      if (n.x < 0 || n.y < 0 || n.x >= COLS || n.y >= ROWS) continue;
      const nk = n.y * COLS + n.x;
      if (d[nk] >= 0 || !walkable(n)) continue;
      d[nk] = d[k] + 1; q.push(nk);
    }
  }
  if (walkCache.size > 12) walkCache.delete(walkCache.keys().next().value!);
  walkCache.set(k0, d);
  return d;
}
const stepsTo = (s: RoamState, p: Pos) => { const v = walkDist(s.pos)[p.y * COLS + p.x]; return v < 0 ? 1e6 : v; };
function nearestOf(s: RoamState, pick: (p: Pos) => boolean): Pos | null {
  let best: Pos | null = null, bd = 1e9;
  for (let y = Math.max(0, s.pos.y - 14); y < Math.min(ROWS, s.pos.y + 15); y++) for (let x = Math.max(0, s.pos.x - 14); x < Math.min(COLS, s.pos.x + 15); x++) {
    const p = { x, y };
    if (!pick(p)) continue;
    const d = stepsTo(s, p);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
const coverNear = (s: RoamState) => nearestOf(s, (p) => groundAt(p) === 'bush' || (walkable(p) && nearTree(p)));
function foodNear(s: RoamState): Pos | null {
  // the nearest food in this place first, then anywhere
  let best: Pos | null = null, bd = 1e9;
  const here = zoneAt(s.pos);
  for (const f of REGION.foods) {
    if (!foodOn(s, f.at)) continue;
    const d = stepsTo(s, f.at) + (f.zone === here ? 0 : 40);
    if (d < bd) { bd = d; best = f.at; }
  }
  return best;
}
/** A step's label cut to fit the chip at the top of the map. */
const shortLabel = (t: string) => (t.length <= 22 ? t : `${t.slice(0, 21).replace(/\s+\S*$/, '')}…`);
/** Turn counts in the engine's words become days here: one turn is one day on the map. */
const days = (t: string) => t.replace(/\bthis turn\b/g, 'for now')
  .replace(/\b(\d+|a|one|two|three|four|five|six|seven|eight|nine|ten) (turns?) away\b/gi, (_, n, w) => `${n} ${w === 'turn' ? 'day' : 'days'} away`)
  // only the counted turn: "the jill turns and boxes you", "turn aside", "the rival turns away" and "turn on the crows" stay
  .replace(/\bturns?\b(?! (?:and blow|and box|aside\b|away\b|on\b))/g, (w) => (w === 'turn' ? 'day' : 'days'))
  // the jack's year is counted in days on the map (his note, Dec 28: the chip said "Year 10/24")
  .replace(/\bYear (\d+)\/(\d+)/g, 'Day $1/$2')
  // the engine counts the way in places (a D-pad step is something else here)
  .replace(/\b(\d+) steps? away\b/g, (_, n) => `${n} place${n === '1' ? '' : 's'} away`);

/** Somewhere with water to drink: the riverbank or the Glen's pool, the nearest one. */
function waterNear(s: RoamState): Pos | null {
  const here = nearestOf(s, (p) => walkable(p) && besideWater(p));
  if (here) return here;
  const spots = [REGION.centre.shallow_ford, REGION.centre.reed_bank, { x: REGION.pool.x, y: REGION.pool.y + 2 }].map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  return spots.sort((a, b) => near(a, s.pos) - near(b, s.pos))[0];
}
/** The engine's lines name its own buttons ("Tap Find a mate and nest"); here they read as the map's button does. */
const LABEL_WORDS: Record<string, string> = { 'Find a mate and nest': 'Nest', 'Join the calling mate and nest': 'Nest', 'Find a mate': 'Mate', 'Join the boxing jack and mate': 'Mate' };
const buttonWords = (s: RoamState, t: string) => {
  const own = getActions(s.run).filter((a) => !MAP_ACTS.includes(a.id)).reduce((acc, a) => acc.split(a.label).join(actWord(a, s.species)), t);
  return Object.entries(LABEL_WORDS).reduce((acc, [from, to]) => acc.split(from).join(to), own)
    // the big button is pressed, on a phone or with a key
    .replace(/\bTap\b/g, 'Press');
};
const centreOf = (id: string): Pos => ({ x: Math.round(REGION.centre[id].x), y: Math.round(REGION.centre[id].y) });
/**
 * A tiger's way (his note, Dec 28): once it has marked its ground it calls for a mate from there, so the arrow points
 * home; a male with a tigress's scent goes where the scent is. Nothing points at other tigers.
 */
function tigerAim(s: RoamState): { at: Pos; note: string } | null {
  const acts = getActions(s.run);
  const has = (id: string) => acts.some((a) => a.id === id && (!a.disabled || /go to your territory/i.test(a.disabled)));
  if (s.run.sex === 'male' && s.run.scent && has('court') && s.run.scent.loc !== s.run.loc)
    return { at: centreOf(s.run.scent.loc), note: `A tigress's scent, in the ${placeName(s.run.scent.loc)}. The arrow points the way.` };
  const terr = s.run.territory ?? [];
  // once today's call (or den work, or courting) is done, she is free to roam until tomorrow: the arrow doesn't keep
  // pulling her home (the sweep's tigress went back and forth at her border all day after a call)
  const doneHere = (id: string) => s.doneToday?.includes(id);
  const want = (id: string) => has(id) && !doneHere(id);
  if (terr.length && !terr.includes(s.run.loc) && (want('mate') || want('den') || want('court'))) {
    const home = terr.slice().sort((a, b) => pathStep(s.run.loc, a).dist - pathStep(s.run.loc, b).dist)[0];
    return { at: centreOf(home), note: `The arrow points to your territory, the ${placeName(home)}. Call for a mate from there.` };
  }
  return null;
}
/** Where a young male tiger can mark: the nearest place that is neither his mother's ground nor marked already. */
function ownGround(s: RoamState): { at: Pos; note: string } | null {
  const terr = s.run.territory ?? [];
  const best = Object.keys(REGION.centre).filter((id) => id !== s.run.birth.loc && !terr.includes(id) && LOCATIONS[id])
    .sort((a, b) => pathStep(s.run.loc, a).dist - pathStep(s.run.loc, b).dist)[0];
  return best ? { at: centreOf(best), note: `This is your mother's ground. A young male marks his own: the arrow points the way to the ${placeName(best)}.` } : null;
}
/** The middle of where your own kind stand, if this animal has a mating ground. */
function kinMid(s: RoamState): Pos | null {
  const k = s.hinds.filter((h) => h.id >= hindsWon(s));
  if (!k.length) return null;
  const mid = { x: Math.round(k.reduce((a, h) => a + h.home.x, 0) / k.length), y: Math.round(k.reduce((a, h) => a + h.home.y, 0) / k.length) };
  // the arrow aims at open ground beside them, never at a tile one of them stands on
  return openNear(mid, 1, k.map((h) => h.at))[0] ?? mid;
}
/** Thick cover for a den, a nest or a winter's sleep: here if this place has it, else the nearest place that does. */
function coverPlace(s: RoamState): { at: Pos | null; note: string } {
  if (LOCATIONS[s.run.loc].cover >= 3) return { at: coverNear(s), note: 'There is thick cover here. The arrow points to a sheltered spot.' };
  let best = '', bd = 99;
  for (const id of Object.keys(REGION.centre)) if (LOCATIONS[id].cover >= 3) { const d = pathStep(s.run.loc, id).dist; if (d < bd) { bd = d; best = id; } }
  return { at: centreOf(best), note: `There's no thick cover here. The arrow points the way to the ${placeName(best)}.` };
}
/** The nearest place this animal hasn't been to yet, by the engine's paths. */
function unexplored(s: RoamState): string | null {
  const seen = s.run.visited ?? [];
  let best: string | null = null, bd = 99;
  for (const id of Object.keys(REGION.centre)) {
    if (seen.includes(id)) continue;
    const d = pathStep(s.run.loc, id).dist;
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}
/**
 * While the goal waits (growing up, or the season), the arrow points to something worth doing now (his note, Dec 27:
 * it sat on a tree all day): cover only once dusk comes, to sleep in; before that water when it's low, then food until
 * he's well fed, then a place he hasn't seen yet, then the hinds' meadow.
 */
/** A grown dormouse still short of the Fat that lasts to spring (the sweep: it hibernated too thin and never woke). */
function fatShort(s: RoamState): boolean {
  if (s.species !== 'dormouse' || !isGrown(s)) return false;
  const st = goalDetail(s.run).steps.find((x) => /Fat to sleep/.test(x.label));
  return !!st && st.state !== 'done';
}
function meanwhile(s: RoamState): { at: Pos | null; note: string; step: string } {
  const tod = timeOf(s.t);
  if (fatShort(s) && tod !== 'dusk' && tod !== 'night' && s.water >= 40 && foodNear(s)) return { at: foodNear(s), step: 'Store Fat', note: 'Eat past full Food: it is stored as Fat for the winter sleep. The arrow points to food.' };
  if (tod === 'dusk' || tod === 'night') return { at: coverNear(s), step: 'Find cover', note: 'It is getting late. The arrow points to cover, to sleep in safely.' };
  if (s.water < 60) return { at: waterNear(s), step: 'Drink', note: 'The arrow points to water. Drink while it is light.' };
  const food = s.run.satiety < 85 ? foodNear(s) : null;
  if (food) return { at: food, step: 'Eat', note: isGrown(s) ? 'The arrow points to food. Eat well.' : 'The arrow points to food. Eat well while you wait to grow.' };
  // the waiting days (his picks, Dec 29): the young to teach and their home to make better, then your ground to mark
  const y = youngOf(s);
  if (y && s.home?.carrying && s.nestAt) return { at: s.nestAt.at, step: y.look === 'cub' || y.look === 'wolfpup' ? 'Line the den' : 'Line the nest', note: `Carry the ${LOAD_WORD[s.home.carrying]} back to your ${y.word}. The arrow points the way.` };
  if (y && (s.lessons?.n ?? 0) < CARE_MAX && s.lessons?.day !== s.day)
    return { at: y.follow ? null : s.nestAt?.at ?? null, step: 'Teach the young', note: y.follow ? `Your ${y.word} can learn something today. Teach them, right where you are.` : `Your ${y.word} can learn something today. Walk up to them to teach them.` };
  if (y && !y.follow && s.nestAt && (s.home?.level ?? 0) < CARE_MAX)
    return { at: s.nestAt.at, step: 'Make the home better', note: `Pick up grass, moss or sticks near your ${y.word}, and carry it to them. A better home keeps them safer.` };
  const post = s.ground && !s.ground.until ? s.ground.posts.filter((_, k) => !s.ground!.done[k]).sort((a, b) => stepsTo(s, a) - stepsTo(s, b))[0] : null;
  if (post) return { at: post, step: 'Mark your ground', note: `Leave your scent on the ${CARE_MAX} posts in the ${placeName(s.ground!.loc)}. Marked ground keeps hunters and rivals away for a few days.` };
  const place = unexplored(s);
  if (place) return { at: { x: Math.round(REGION.centre[place].x), y: Math.round(REGION.centre[place].y) }, step: 'Explore', note: `The arrow points the way to the ${placeName(place)}, a place you haven't seen yet.` };
  // the valley known: curious finds fill the wait (his pick, Dec 28)
  // a tiger keeps to its own ground once it holds one, so its finds come from there first
  const terr = s.species === 'tiger' ? s.run.territory ?? [] : [];
  const fl = findsLeft(s).sort((a, b) => (terr.length ? (terr.includes(zoneAt(a.at)) ? 0 : 1) - (terr.includes(zoneAt(b.at)) ? 0 : 1) : 0) * 1000 + stepsTo(s, a.at) - stepsTo(s, b.at))[0];
  if (fl && !isStag(s)) return { at: fl.at, step: 'Look for finds', note: `Something curious lies in the ${placeName(zoneAt(fl.at))}. The arrow points to it.` };
  if (isStag(s)) return { at: CLEARING_MID, step: 'Watch the hinds', note: 'The arrow points to the hinds in the Open Meadow.' };
  // fed, watered and the valley known: rest, and let the days pass (his note, Dec 28: the arrow kept leading to food)
  return { at: coverNear(s), step: 'Rest', note: 'You are fed and you know the valley. Rest in cover, or sleep at dusk to pass the days.' };
}
/**
 * A goal that waits for a season gets a step to do meanwhile, named on the chip with the days left (his note, Dec 28:
 * the arrow led to food with no reason given). `text` is the goal's own line that names the season.
 */
function seasonStep(s: RoamState, text: string, rut: boolean, chip: string): { at: Pos | null; chip: string; note: string } {
  const names = ['spring', 'summer', 'autumn', 'winter'];
  const name = names.find((n) => new RegExp(n, 'i').test(text));
  const m = meanwhile(s);
  if (!name) return { at: m.at, chip, note: m.note };
  const d = daysUntil(s, names.indexOf(name));
  const what = rut ? 'Rut' : name[0].toUpperCase() + name.slice(1);
  return {
    at: m.at,
    chip: d > 0 ? `${what} in ${d} day${d === 1 ? '' : 's'} · ${m.step}` : chip,
    note: d > 0 ? `${rut ? 'The rut' : what} comes in ${d} day${d === 1 ? '' : 's'}. Until then: ${m.note.charAt(0).toLowerCase()}${m.note.slice(1)}` : m.note,
  };
}

/** Days until a season starts, counted from today (0 if it is that season now). */
function daysUntil(s: RoamState, season: number): number {
  const at = (s.run.startOffset + s.run.age) % YEAR_LEN;
  const start = season * SEASON_LEN;
  return seasonNow(s) === season ? 0 : (start - at + YEAR_LEN) % YEAR_LEN;
}

/**
 * The engine's goal sheet for this life (goalDetail), with the arrow on top: it points to the step's place, or, when
 * the step is locked (his note, Dec 27), to whatever unlocks it: food when Food is short, cover to rest or sleep in when
 * Energy is, and while you wait to grow up or for the season, to food or cover so the waiting is spent well.
 */
let goalMemo: { key: string; run: RunState; v: GoalView } | null = null;
/**
 * A jack or a male mouse waits for a female's scent, which only drifts in from her kind of place, here or next door:
 * open ground for a jill, thick cover for a mouse (and never where he has fathered a litter before). The sweep's bots
 * sat in the Glen for a whole life without one, so the arrow takes him to such a place, then to her scent once it comes.
 */
/**
 * A mother with young in a nest or den: once she has fed them today, or while she is away from them, the arrow leads
 * back to them (the sweep's mouse was sent off to explore with her pups a day from weaning).
 */
function nestAim(s: RoamState): { at: Pos; note: string } | null {
  const y = youngOf(s);
  if (!y || y.follow || !s.nestAt) return null;
  const word = y.word, at = s.nestAt.at;
  // what looking after them is, for this animal: a tigress nurses her cubs, a she-wolf guards the pups, their father
  // brings food to the den, a mouse or a hare feeds her young
  const [did, todo] = s.species === 'tiger' ? ['nursed', 'nurse'] : s.species === 'wolf' ? (s.run.sex === 'male' ? ['brought food to', 'bring them food'] : ['guarded', 'guard']) : ['fed', 'feed'];
  const fed = s.doneToday?.some((id) => YOUNG_ACTS.includes(id));
  const canFeed = getActions(s.run).some((a) => YOUNG_ACTS.includes(a.id) && (!a.disabled || /not with|not at the nest|away/i.test(a.disabled)));
  if (fed) {
    const c = coverPlace(s);
    const note = `You have ${did} your ${word} today. Stay near them, and ${todo === 'bring them food' ? 'bring them food' : `${todo} them`} again tomorrow.`;
    // stay by them: in their own place, cover there if there is any, never off to another place
    if (near(at, s.pos) > 6 || zoneAt(s.pos) !== y.loc) return { at, note };
    return c.at && zoneAt(c.at) === y.loc ? { at: c.at, note } : null;
  }
  if (canFeed && near(at, s.pos) > 2) return { at, note: `Your ${word} are waiting in the ${placeName(y.loc)}. Walk up to them to ${todo === 'bring them food' ? 'bring them food' : `${todo} them`}.` };
  return null;
}
function suitorAim(s: RoamState): { at: Pos; note: string; tangible: boolean; chip?: string } | null {
  const r = s.run;
  if (!isGrown(s) || sexOf(r) !== 'male' || (s.species !== 'hare' && s.species !== 'mouse') || r.litters >= 2) return null;
  if (r.scent && r.scent.loc !== r.loc) return { at: centreOf(r.scent.loc), tangible: true, chip: 'Follow her scent', note: `Her scent comes from the ${placeName(r.scent.loc)}. The arrow points the way.` };
  if (r.scent) return null; // she is here: the goal's own action shows
  const hare = s.species === 'hare';
  const fits = (id: string) => (hare ? LOCATIONS[id].biome === 'meadow' || LOCATIONS[id].cover <= 1 : LOCATIONS[id].cover >= NEST_COVER && !(r.sired ?? []).includes(id));
  if (fits(r.loc)) return null;
  const best = Object.keys(REGION.centre).filter(fits).sort((a, c) => pathStep(r.loc, a).dist - pathStep(r.loc, c).dist)[0];
  if (!best) return null;
  return { at: centreOf(best), tangible: true, note: `Her scent comes from ${hare ? 'open ground' : 'thick cover'}. The arrow points the way to the ${placeName(best)}.` };
}

export function goalOf(s: RoamState): GoalView {
  const key = `${s.pos.x},${s.pos.y}|${s.eaten.length}|${s.foundClearing}|${s.ended}|${timeOf(s.t)}|${s.water < 60}|${s.water < 25}|${s.run.satiety < 20}`;
  if (goalMemo && goalMemo.run === s.run && goalMemo.key === key) return goalMemo.v;
  const v = goalNow(s);
  goalMemo = { key, run: s.run, v };
  return v;
}
/**
 * 2.10.12: the mayfly's one day, in the map's words (the engine counts it in turns, which the map would call days):
 * dry your wings, wait near the river for dusk, dance in the swarm to find a mate, and lay your eggs on the water
 * before night. The arrow points to the river whenever you are away from it and it is where you need to be.
 */
function mayflyGoal(s: RoamState): GoalView {
  const r = s.run, grown = isGrown(s), dusk = r.age >= duskOf(r), river = LOCATIONS[r.loc]?.biome === 'river', won = s.ended === 'won';
  // the nearest open water of the river, as the mayfly flies
  let water: Pos | null = null;
  for (let y = 0, bd = 1e9; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const p = { x, y }, d = near(p, s.pos);
    if (d < bd && groundAt(p) === 'water' && LOCATIONS[zoneAt(p)]?.biome === 'river') { bd = d; water = p; }
  }
  const step = (label: string, done: boolean, now: boolean): GoalStep => ({ label, state: done ? 'done' : now ? 'now' : 'later' });
  const stage = won ? 4 : !grown ? 0 : !dusk ? 1 : !r.mated ? 2 : 3;
  const steps = [step('Dry your wings', stage > 0, stage === 0), step('Wait for dusk', stage > 1, stage === 1),
    step('Find a mate in the swarm over the river', stage > 2, stage === 2), step('Lay your eggs on the river', stage > 3, stage === 3)];
  let chip = 'Goal', next = '', target: Pos | null = null, tangible = false;
  if (won) { chip = 'Goal won'; next = 'Your eggs are on the river.'; }
  else if (stage === 0) { chip = 'Dry your wings'; next = 'You have just come up out of the river. Your wings are still soft: stay safe while they dry.'; }
  else if (stage === 1) {
    chip = 'Wait for dusk'; next = 'The swarm rises over the river at dusk. Stay near the water and keep clear of swallows.';
    if (!river) { target = water; next += ' The arrow points to the river.'; }
  } else if (stage === 2) {
    if (!river) { chip = 'Fly to the river'; target = water; tangible = true; next = 'The swarm is dancing over the river. The arrow points the way.'; }
    else { chip = 'Dance in the swarm'; next = 'Tap Dance in the swarm to find a mate. Missed? Try again.'; }
  } else if (!river) { chip = 'Back to the river'; target = water; tangible = true; next = 'Lay your eggs on the river. The arrow points the way.'; }
  else { chip = 'Lay your eggs'; next = 'Tap Lay your eggs, on the water.'; }
  return { goal: 'Join the swarm at dusk, find a mate, and lay your eggs on the river before night.', chip, locked: false, steps, next, target, aim: target, tangible };
}
function goalNow(s: RoamState): GoalView {
  if (s.species === 'mayfly') return mayflyGoal(s);
  const g = goalDetail(s.run);
  const nowIdx = g.steps.findIndex((x) => x.state === 'now');
  const blocker = g.blockers[0];
  const steps: GoalStep[] = g.steps.map((x, i) => ({
    label: days(x.label), note: x.note ? days(x.note) : undefined,
    state: i === nowIdx && blocker ? 'locked' : x.state,
    why: i === nowIdx && blocker ? days(blocker) : undefined,
  }));
  const now = g.steps[nowIdx];
  const won = s.ended === 'won';
  const short = days(getView(s.run).goalShort ?? '');
  let target: Pos | null = null, chip = short || (now ? shortLabel(days(now.label)) : 'Goal');
  const b = (blocker ?? '').toLowerCase();
  let aimNote = '';
  const stag = isStag(s);
  const toGlen = stag && (hindsWon(s) >= 3 || /glen/i.test(short));
  const lock = !!blocker && !toGlen;
  const kin = kinMid(s);
  const rut = ['deer', 'moose'].includes(s.species);
  let tangible = false;
  if (won) { target = null; chip = 'Goal won'; }
  else if (lock) {
    if (/matur|young|juvenile/.test(b) && !/mother's ground/.test(b)) {
      const m = meanwhile(s); target = m.at; aimNote = m.note;
      const left = Number(/(\d+) turns? away/.exec(blocker!)?.[1] ?? 0);
      // the eat goal says so on the chip (his note, Dec 27): eat and grow, or plainly eat when Food is low
      chip = s.run.satiety < 50 ? 'Eat: your Food is low' : left ? `Eat and grow: day ${s.run.age + 1} of ${s.run.age + left + 1}` : 'Eat and grow';
    }
    // a hawk (2.10.12): it nests only in spring and summer, and only high up, in the woods or on the ridge
    else if (s.species === 'hawk' && /hawks nest in spring/.test(b)) { const w = seasonStep(s, b, false, chip); target = w.at; chip = w.chip; aimNote = w.note; }
    else if (s.species === 'hawk' && /no high places/.test(b)) {
      const hi = placeIn(blocker!.slice(blocker!.indexOf('Nearest is')));
      if (hi) { target = centreOf(hi); tangible = true; chip = 'Fly up high to nest'; aimNote = `Hawks nest high up. The arrow points to the ${placeName(hi)}.`; }
    }
    else if (s.species === 'hawk' && /your chicks are at/.test(b) && s.nestAt) { target = s.nestAt.at; tangible = true; chip = 'Back to your chicks'; aimNote = 'The arrow points to the nest.'; }
    else if (/\bfat\b/.test(b)) { target = foodNear(s); chip = 'Eat to store Fat'; aimNote = 'Keep eating past full Food: what you eat now is stored as Fat for the winter sleep. The arrow points to food.'; }
    else if (/\bfood\b/.test(b)) { target = foodNear(s); chip = 'Eat first'; }
    else if (/not at the den|not at the nest|not with the|they are at|the den is at|away from the den|away from the nest|go back to/.test(b) && s.nestAt && youngOf(s) && !youngOf(s)!.follow) {
      // away from the young: the way back to them, not to any cover (the sweep's she-wolf stayed in the Glen for weeks)
      target = s.nestAt.at; tangible = true; chip = `Back to your ${youngOf(s)!.word}`; aimNote = `Your ${youngOf(s)!.word} are in the ${placeName(s.nestAt.loc)}. The arrow points the way back.`;
    }
    else if (/cover|den\b|nest|thick|shelter/.test(b)) { const c = coverPlace(s); target = c.at; aimNote = c.note; chip = 'Find thick cover'; }
    else if (/\benergy\b|\brest\b/.test(b)) { target = coverNear(s); aimNote = 'The arrow points to cover, to rest and stay safe.'; chip = 'Rest first'; }
    // a young male tiger on his mother's ground (the hunt, Dec 29: the chip fell back to "Eat and grow" there, and
    // the arrow pointed to water across the map while he walked through on his way to mark): a place of his own
    else if (/mother's ground/.test(b) && ownGround(s)) { const t = ownGround(s)!; target = t.at; tangible = true; aimNote = t.note; chip = 'Find your own ground'; }
    else if (/away from your territory|go to your territory/.test(b) && tigerAim(s)) { const t = tigerAim(s)!; target = t.at; tangible = true; aimNote = t.note; chip = 'Go to your territory'; }
    else if (/will not reach the goal/.test(b)) { const m = meanwhile(s); target = m.at; aimNote = m.note; chip = 'Goal out of reach'; }
    else if (isDoe(s) && /trust/.test(b)) {
      const m = meanwhile(s); target = m.at; chip = "Win the herd's trust";
      aimNote = 'Stay close to your herd and warn them of hunters. Each day with them, and each place you walk them toward the Glen, earns their trust.';
    }
    else if (/autumn|season|winter|spring|summer/.test(b)) { const w = seasonStep(s, b, rut, chip); target = w.at; chip = w.chip; aimNote = w.note; }
    else { const m = meanwhile(s); target = kin ?? m.at; aimNote = kin ? '' : m.note; }
  } else if (toGlen) { target = GLEN_MID; tangible = true; } // the chip and the arrow agree: with the hinds won, the Glen
  else if (stag) { target = CLEARING_MID; tangible = true; }
  else if (s.species === 'tiger' && !lock && tigerAim(s)) { const t = tigerAim(s)!; target = t.at; tangible = true; aimNote = t.note; }
  else if (nestAim(s)) { const t = nestAim(s)!; target = t.at; tangible = true; aimNote = t.note; }
  else if (suitorAim(s)) { const t = suitorAim(s)!; target = t.at; tangible = t.tangible; aimNote = t.note; chip = t.chip ?? chip; }
  else if (isDoe(s) && s.run.rank <= 1 && s.run.loc !== 'sheltered_glen') { target = GLEN_MID; tangible = true; aimNote = 'You lead the herd now. The arrow points the way to the Sheltered Glen.'; }
  else {
    // any other animal: the goal's action, where it can be done
    const acts = goalActs(s);
    const ready = acts.find((x) => x.here);
    const needKin = acts.find((x) => !x.here && !x.a.disabled && KIN_ACTS.includes(x.a.id));
    const label = (now?.label ?? '').toLowerCase();
    const named = placeIn(g.next ?? '');
    if (ready) { target = null; aimNote = `You can ${actWord(ready.a, s.species).toLowerCase()} right here.`; }
    else if (needKin && kin) { target = kin; tangible = true; aimNote = `The arrow points to your own kind, in the ${placeName(zoneAt(kin))}.`; }
    else if (named && named !== s.run.loc && !(/mate|jill|female|bull|scent|pair/i.test(g.next ?? '') && kin)) { target = centreOf(named); tangible = true; aimNote = `The arrow points the way to the ${placeName(named)}.`; }
    else if (/den|cover|hibernate|nest|shelter/.test(label)) { const c = coverPlace(s); target = c.at; aimNote = c.note; }
    else if (/territor|mark|leave/.test(label)) { const p = unexplored(s) ?? LOCATIONS[s.run.loc].adj[0]; target = centreOf(p); tangible = true; aimNote = `The arrow points the way to the ${placeName(p)}.`; }
    else if (/mate|litter|bull|rival|rut|jill|female|bond|pair/.test(label) && kin && acts.some((x) => !x.a.disabled && KIN_ACTS.includes(x.a.id))) { target = kin; tangible = true; aimNote = `The arrow points to your own kind, in the ${placeName(zoneAt(kin))}.`; }
    else if (/wait for the (autumn|spring|summer|winter)/i.test(g.next ?? '')) { const w = seasonStep(s, g.next ?? '', rut, chip); target = w.at; chip = w.chip; aimNote = w.note; }
    else { const m = meanwhile(s); target = m.at; aimNote = m.note; }
  }
  if (stag && !s.foundClearing && !lock && !toGlen && !won) { target = CLEARING_MID; }
  // whatever the goal, a parched or starving animal is pointed to water or food first
  if (!won && s.water < 25) { target = waterNear(s); tangible = false; aimNote = 'You are very thirsty. The arrow points to water.'; }
  else if (!won && s.run.satiety < 20 && foodNear(s)) { target = foodNear(s); tangible = false; aimNote = 'You are starving. The arrow points to food.'; }
  const aim = target;
  const route = routeTo(s, target);
  target = route.at;
  const via = route.via ? placeName(route.via) : '';
  return {
    goal: days(g.goal), chip, locked: lock && !won, steps,
    next: lock
      ? (aimNote || (target ? 'The arrow points to the nearest food.' : ''))
      : `${buttonWords(s, days(g.next ?? g.notes[0] ?? ''))} ${aimNote || (via ? `The arrow points to the path into ${via}.` : '')}`.trim(),
    target, aim, tangible,
  };
}

/**
 * What glows softly on the map while no arrow shows (his call, Dec 27): food nearby while you could eat more, the
 * nearest drink while Water is low, and cover to sleep in once dusk comes. Each with its kind, for its colour.
 */
export function glowsOf(s: RoamState): { at: Pos; kind: 'food' | 'water' | 'cover' }[] {
  if (s.ended || s.encounter) return [];
  const out: { at: Pos; kind: 'food' | 'water' | 'cover' }[] = [];
  if (s.run.satiety < 95 || (s.species === 'dormouse' && isGrown(s))) for (const f of REGION.foods) {
    if (near(f.at, s.pos) > GLOW_REACH || stepsTo(s, f.at) > GLOW_REACH * 2) continue;
    const o = foodOn(s, f.at);
    if (o && !isPreyFood(o)) out.push({ at: f.at, kind: 'food' });
  }
  if (s.water < 60) { const w = nearestOf(s, (p) => walkable(p) && besideWater(p)); if (w) out.push({ at: w, kind: 'water' }); }
  const tod = timeOf(s.t);
  if (tod === 'dusk' || tod === 'night') { const c = coverNear(s); if (c) out.push({ at: c, kind: 'cover' }); }
  return out;
}

// ---------- the life kept on this device ----------
/** Free roam keeps the life you're living on the phone, so leaving or reloading doesn't lose it. */
export const ROAM_SAVE_KEY = 'mayfly_roam_life';
/** The field notes you hold, kept on this phone across lives (fact ids from ALL_FACTS). */
const NOTES_KEY = 'mayfly_field_notes';
export function loadNotes(): string[] {
  try { const v = JSON.parse(localStorage.getItem(NOTES_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
}
export function saveNotes(ids: string[]): void {
  try { localStorage.setItem(NOTES_KEY, JSON.stringify([...new Set([...loadNotes(), ...ids])])); } catch { /* not kept */ }
}
export function saveRoam(s: RoamState | null): void {
  try {
    if (!s || s.ended) localStorage.removeItem(ROAM_SAVE_KEY);
    else localStorage.setItem(ROAM_SAVE_KEY, JSON.stringify({ v: 1, s }));
  } catch { /* storage full or blocked: the life just isn't kept */ }
}
export function loadRoam(): RoamState | null {
  try {
    const raw = localStorage.getItem(ROAM_SAVE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as { v?: number; s?: RoamState };
    const s = d?.s;
    if (d.v !== 1 || !s || !(ROAM_SPECIES as readonly string[]).includes(s.species) || !s.run || !s.pos || s.ended) return null;
    // the map can change between builds (the Falls moved, Dec 28): a life standing where there is now rock steps aside
    const pos = walkable(s.pos) ? s.pos : openNear(s.pos, 1)[0];
    if (!pos) return null;
    return { ...s, pos, eaten: s.eaten ?? [], trail: s.trail ?? [], hinds: s.hinds ?? [] };
  } catch { return null; }
}
/** A line for the title screen: what the kept life is, as "your doe, day 4". */
export function roamSaveLabel(s: RoamState): string {
  return `${sexNoun(s.species, s.run.sex)}, day ${s.day}`;
}

// ---------- the minimap (his note, Dec 27: bring it back, with food, water and mates on it) ----------
export interface MapMarks {
  you: Pos; food: Pos[]; water: Pos[]; kin: Pos[]; goal: Pos | null; hunters: Pos[]; finds: Pos[]; falls: Pos;
  /** the landmarks you have found, in any life (their notes are kept on this phone) */
  landmarks: Pos[];
  /** your ground's scent posts still to mark */
  posts: Pos[];
  /** each place, by its middle (his note, Dec 28: markers for places, the goal's own place standing out) */
  places: { id: string; at: Pos; name: string; goal: boolean; here: boolean }[];
  /** your young in their nest or den */
  young: Pos | null;
}
/** Water you can always find: the ford, the reeds and the Glen's pool. */
const WATER_SPOTS: Pos[] = [REGION.centre.shallow_ford, REGION.centre.reed_bank, { x: REGION.pool.x, y: REGION.pool.y + 1 }]
  .map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
export function mapMarks(s: RoamState): MapMarks {
  const food = REGION.foods.filter((f) => foodOn(s, f.at)).map((f) => f.at)
    .sort((a, b) => near(a, s.pos) - near(b, s.pos)).slice(0, 12);
  const kin = s.hinds.filter((h) => h.id >= hindsWon(s)).map((h) => h.at);
  const g = goalOf(s);
  // a hunter shows only once it has seen you: then you know it's coming
  const hunters = s.wolf?.seen ? [s.wolf.at, ...(s.wolf.pack ?? [])] : [];
  // the goal's place: where its arrow points, whichever step that is
  const goalPlace = g.aim ? zoneAt(g.aim) : null;
  const here = zoneAt(s.pos);
  const places = Object.keys(REGION.centre).map((id) => ({ id, at: { x: Math.round(REGION.centre[id].x), y: Math.round(REGION.centre[id].y) }, name: placeName(id), goal: id === goalPlace && id !== here, here: id === here }));
  const y = youngOf(s);
  return { you: s.pos, food, water: WATER_SPOTS, kin, goal: g.tangible ? g.aim : null, hunters, finds: findsLeft(s).map((f) => f.at), falls: FALLS_AT,
    landmarks: LANDMARKS.filter((l) => (s.known ?? []).includes(LANDMARK_DEFS[l.id].fact.id)).map((l) => l.at),
    places, young: y && !y.follow && s.nestAt ? s.nestAt.at : null,
    posts: s.ground && !s.ground.until && isGrown(s) ? s.ground.posts.filter((_, k) => !s.ground!.done[k]) : [] };
}
/** The waiting days on the goal sheet (his picks, Dec 29): what each can still give, in plain words. */
export function careLines(s: RoamState): { text: string; done: boolean }[] {
  if (!isGrown(s) || s.ended) return [];
  const out: { text: string; done: boolean }[] = [];
  const y = youngOf(s);
  if (y) {
    const n = s.lessons?.n ?? 0;
    out.push({ text: n >= CARE_MAX ? `Your ${y.word} know all ${CARE_MAX} lessons` : s.lessons?.day === s.day ? `Lesson ${n} of ${CARE_MAX} given today; another tomorrow` : `Teach your ${y.word}: ${n} of ${CARE_MAX} lessons`, done: n >= CARE_MAX || s.lessons?.day === s.day });
    if (!y.follow && s.nestAt) {
      const lv = s.home?.level ?? 0;
      out.push({ text: lv >= CARE_MAX ? 'Your home is as snug as it gets' : s.home?.carrying ? `Carry the ${LOAD_WORD[s.home.carrying]} home (${lv} of ${CARE_MAX} loads)` : `Make the home better: ${lv} of ${CARE_MAX} loads of grass, moss or sticks`, done: lv >= CARE_MAX });
    }
  }
  const g = s.ground;
  if (g) out.push({ text: g.until ? `The ${placeName(g.loc)} is marked: hunters keep away until day ${g.until}` : `Mark your ground in the ${placeName(g.loc)}: ${g.done.filter(Boolean).length} of ${CARE_MAX} posts`, done: !!g.until });
  return out;
}
