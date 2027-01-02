// Achievements (his sheet, Jan 2 2027): his names and his conditions, word for word, grouped by animal as he wrote
// them. Each is worked out the same way the play events are (roamEvents.ts): by comparing the life's state before and
// after a change, so the game's own rules stay untouched. What is earned is kept on this phone, in its own key, across
// lives; nothing leaves the device. The badges are the 20 drawn on Dec 28 (launchArt.ts) where one fits, and 13 drawn
// for this list (achArt.ts).
import { BADGES } from './launchArt';
import { NEW_BADGE_ART } from './achArt';
import type { Pic } from './roamArt';
import {
  ALL_FACTS, foodOn, riverWater, foodSprite, groundAt, LANDMARK_FACTS, LANDMARKS, metersOf, near, NIGHT_FACTS, REGION, ROAM_SPECIES,
  seasonNow, timeOf, zoneAt, type Pos, type RoamSpecies, type RoamState,
} from './roamWorld';
import { COLS, ROWS } from './roamMap';

export type AchGroup = 'Hawks' | 'Moose' | 'Tiger' | 'Wolf' | 'Hare' | 'Mayfly' | 'Mouse' | 'Deer' | 'General';
export interface AchDef {
  id: string;
  group: AchGroup;
  /** his name for it */
  title: string;
  /** his condition, as he wrote it */
  how: string;
  /** the animal it is for (General: none), and the sex where only one can earn it */
  species: RoamSpecies | null;
  sex?: 'female' | 'male';
  /** the badge: one of the Dec 28 twenty, or one of the new ones */
  art: string;
}

export const ACHIEVEMENTS: AchDef[] = [
  { id: 'hawk_falls', group: 'Hawks', title: 'Exclusivity', how: 'Fly under the waterfall', species: 'hawk', art: 'exclusive' },
  { id: 'hawk_places', group: 'Hawks', title: 'Top tier view', how: 'See every place', species: 'hawk', art: 'world_places' },
  { id: 'moose_kick', group: 'Moose', title: 'Too big to care', how: 'Kick out a predator', species: 'moose', art: 'moose_strong' },
  { id: 'moose_glen', group: 'Moose', title: 'Sail ahoy!', how: 'Swim across the river', species: 'moose', art: 'world_glen' },
  { id: 'tiger_rain', group: 'Tiger', title: 'Shiver me whiskers', how: 'Get drenched', species: 'tiger', art: 'drenched' },
  { id: 'tiger_deer', group: 'Tiger', title: 'Apex', how: 'Bring down a deer as a tiger', species: 'tiger', art: 'tiger_hunt' },
  { id: 'wolf_date', group: 'Wolf', title: 'Date night', how: 'See the Old Pine with your mate at night', species: 'wolf', art: 'date' },
  { id: 'wolf_runt', group: 'Wolf', title: 'Runt of the litter', how: 'Bad luck at birth', species: 'wolf', art: 'wolf_den' },
  { id: 'wolf_deer', group: 'Wolf', title: 'Swipe', how: 'Catch your first deer', species: 'wolf', art: 'wolf_lead' },
  { id: 'hare_escape', group: 'Hare', title: 'Hare today, Gone tomorrow', how: 'Escape from a predator', species: 'hare', art: 'hare_outrun' },
  { id: 'hare_clover', group: 'Hare', title: 'Happy and Hare-y', how: 'Visit Clover Field', species: 'hare', art: 'clover' },
  { id: 'mayfly_win', group: 'Mayfly', title: 'Nirvana', how: 'Win once', species: 'mayfly', art: 'mayfly_day' },
  { id: 'mayfly_again', group: 'Mayfly', title: 'Karma', how: 'Win again', species: 'mayfly', art: 'karma' },
  { id: 'mouse_six', group: 'Mouse', title: 'Cheaper by the dozen', how: 'Raise a total of six', species: 'mouse', art: 'mouse_litter' },
  { id: 'mouse_winter', group: 'Mouse', title: 'Snow Problem', how: 'Survive first winter', species: 'mouse', art: 'mouse_winter' },
  { id: 'mouse_full', group: 'Mouse', title: 'Ratatouille', how: 'Eat after you’re full', species: 'mouse', art: 'rat' },
  { id: 'deer_fawns', group: 'Deer', title: 'Oh Deer, A Baby!', how: 'Raise your first fawns', species: 'deer', sex: 'female', art: 'deer_fawn' },
  { id: 'deer_stud', group: 'Deer', title: 'The Stud', how: 'Win as a Stag', species: 'deer', sex: 'male', art: 'deer_rut' },
  { id: 'gen_finds', group: 'General', title: 'A cat’s mind', how: 'Find every curious find in one biome', species: null, art: 'cat' },
  { id: 'gen_falls', group: 'General', title: 'Tourist', how: 'See the waterfall for the first time', species: null, art: 'tourist' },
  { id: 'gen_still', group: 'General', title: 'Nobody in the dorm!', how: 'Don’t move for 2 nights in a row', species: null, art: 'still' },
  { id: 'gen_awake', group: 'General', title: 'Insomniac', how: 'Stay awake for 3 nights', species: null, art: 'world_night' },
  { id: 'gen_chase', group: 'General', title: 'Journalist', how: 'Watch a chase', species: null, art: 'journal' },
  { id: 'gen_water', group: 'General', title: 'Thirst trap', how: 'Get killed near water', species: null, art: 'thirst' },
  { id: 'gen_deep', group: 'General', title: 'Into the thick of it', how: 'Eat in the deepest place in Deep Pines', species: null, art: 'thick' },
  { id: 'gen_notes', group: 'General', title: 'Academic', how: 'Collect all field notes', species: null, art: 'academic' },
  { id: 'gen_river', group: 'General', title: 'Wet feet', how: 'Cross the river', species: null, art: 'world_ford' },
  { id: 'gen_veteran', group: 'General', title: 'The Veteran', how: 'Live as each animal', species: null, art: 'world_every' },
];
export const ACH_GROUPS: AchGroup[] = ['Hawks', 'Moose', 'Tiger', 'Wolf', 'Hare', 'Mayfly', 'Mouse', 'Deer', 'General'];

/** The badge for an achievement, earned or locked. */
export function badgeArt(a: AchDef, earned: boolean): Pic | null {
  const b = BADGES[a.art] ?? NEW_BADGE_ART[a.art];
  return b ? (earned ? b.icon : b.locked) : null;
}

// ---------- what is kept on the phone ----------
const KEY = 'mayfly_achievements_v1';
/** Where this life stands on the achievements that take more than one moment. Reset for each new life. */
interface LifeProgress {
  id: string;
  /** the side of the river you were last on: -1 west, 1 east */
  side?: -1 | 1;
  /** nights in a row without a step (from dusk to dawn), and the step count when the last night began */
  stillDays: number; dawnSteps: number; duskSteps?: number;
  /** nights in a row without sleeping, and whether you slept since the last dawn */
  awakeNights: number; slept: boolean;
  /** places this life has really seen: been within a few steps of the heart of each (2.11.3) */
  places?: string[];
  /** young raised this life that are already counted toward a mouse's six */
  raised: number;
  /** a moose has swum in the river since it was last on a bank */
  swam?: boolean;
}
interface Store {
  v: 1;
  /** achievement id, and when it was earned (ms) */
  earned: Record<string, number>;
  /** young raised as a mouse, across lives */
  mouseRaised: number;
  /** mayfly lives won */
  mayflyWins: number;
  /** the animals you have lived a life as, start to end */
  lived: string[];
  life?: LifeProgress;
}
const blank = (): Store => ({ v: 1, earned: {}, mouseRaised: 0, mayflyWins: 0, lived: [] });
let store: Store | null = null;
function load(): Store {
  if (store) return store;
  try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Store | null; store = d && d.v === 1 ? { ...blank(), ...d } : blank(); } catch { store = blank(); }
  return store;
}
function save(): void { try { localStorage.setItem(KEY, JSON.stringify(load())); } catch { /* private mode: kept for this visit only */ } }

export function earnedAt(): Record<string, number> { return { ...load().earned }; }
export function earnedCount(): number { return Object.keys(load().earned).length; }

type Listener = (a: AchDef) => void;
const listeners = new Set<Listener>();
/** Tell the map when one is earned, so it can show it. */
export function onEarned(f: Listener): () => void { listeners.add(f); return () => { listeners.delete(f); }; }
function earn(id: string): void {
  const st = load();
  if (st.earned[id]) return;
  st.earned[id] = Date.now();
  save();
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (a) for (const f of listeners) { try { f(a); } catch { /* ignore */ } }
}

/**
 * Lives as each animal that the account already counts (the board game's and free roam's), so a player who has lived
 * as every animal before achievements came still gets The Veteran the next time a life ends.
 */
export function noteAccountLives(livesAs: Partial<Record<string, number>> | undefined): void {
  if (!livesAs) return;
  const st = load();
  const before = st.lived.length;
  for (const sp of ROAM_SPECIES) if ((livesAs[sp] ?? 0) > 0 && !st.lived.includes(sp)) st.lived.push(sp);
  if (st.lived.length !== before) save();
  if (ROAM_SPECIES.every((sp) => st.lived.includes(sp))) earn('gen_veteran');
}

// ---------- the map facts the checks need ----------
/** The river's own water on a row: the first run of water from the west (the Glen's pool sits far to the east). */
function riverSide(p: Pos): -1 | 1 | 0 {
  const row = REGION.ground[p.y];
  if (!row) return 0;
  const w0 = row.findIndex((g) => g === 'water' || g === 'ford');
  if (w0 < 0) return 0;
  let w1 = w0;
  while (w1 + 1 < row.length && (row[w1 + 1] === 'water' || row[w1 + 1] === 'ford')) w1++;
  return p.x < w0 ? -1 : p.x > w1 ? 1 : 0;
}
/** Water within two steps. */
const nearWater = (p: Pos) => {
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const g = groundAt({ x: p.x + dx, y: p.y + dy }); if (g === 'water' || g === 'ford') return true; }
  return false;
};
/** Under the Falls: in the water pouring down the cliff at the top of the map. Only the hawk can get there. */
const underFalls = (p: Pos) => { const f = REGION.falls; return p.x >= f.x0 && p.x <= f.x1 && p.y < f.base; };
/** The heart of the Deep Pines: the tiles furthest in from every other place (and the ones a step short of that). */
let deepSet: Set<string> | null = null;
function deepest(): Set<string> {
  // his screenshot (Jan 2, "This is what I meant by Deepest place in deep pines"): the clearing ringed all round by
  // trees and rocks, north-west of the pines. It is the map's one open pocket closed in by trees, rocks and bushes.
  if (deepSet) return deepSet;
  const wall = (x: number, y: number) => ['tree', 'rock', 'cliff', 'bush', 'edge', 'water'].includes(groundAt({ x, y }));
  const seen = new Set<string>();
  let best: string[] = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const k = `${x},${y}`;
    if (seen.has(k) || wall(x, y)) continue;
    const comp: Pos[] = [{ x, y }]; seen.add(k);
    for (let i = 0; i < comp.length; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = comp[i].x + dx, Y = comp[i].y + dy, kk = `${X},${Y}`;
      if (X < 0 || Y < 0 || X >= COLS || Y >= ROWS || seen.has(kk) || wall(X, Y)) continue;
      seen.add(kk); comp.push({ x: X, y: Y });
    }
    if (comp.length >= 4 && comp.length < 200 && comp.length > best.length) best = comp.map((p) => `${p.x},${p.y}`);
  }
  deepSet = new Set(best);
  return deepSet;
}
export const DEEPEST_PINES = () => [...deepest()];
const OLD_PINE = LANDMARKS.find((l) => l.id === 'old_pine')?.at;
/** The curious finds' own notes: every note but the Falls', the landmarks', the animals you meet and the night's. */
const FIND_NOTE_IDS = ALL_FACTS.filter((f, i) => i > 0 && !f.id.startsWith('meet:') && !LANDMARK_FACTS.some((l) => l.id === f.id) && !NIGHT_FACTS.some((n) => n.id === f.id)).map((f) => f.id);
const raisedOf = (s: RoamState) => (s.run.young ?? []).reduce((n, y) => n + (y.raised ?? 0), 0);
const ate = (a: RoamState, b: RoamState) => (b.today?.meals ?? 0) > (a.today?.meals ?? 0) || (b.eaten?.length ?? 0) > (a.eaten?.length ?? 0);
/** A deer brought down: a deer pounced on where it grazed, or sprung on as it walked past. */
function caughtDeer(a: RoamState, b: RoamState): boolean {
  if (b.line !== a.line && /The deer never saw you coming/.test(b.line)) return true;
  for (const k of b.eaten ?? []) {
    if ((a.eaten ?? []).includes(k)) continue;
    const [x, y] = k.split(',').map(Number);
    const o = foodOn(a, { x, y });
    if (o && ['deer', 'calf'].includes(foodSprite(o))) return true;
  }
  return false;
}

/** The eight places, and how near their heart you must come for a place to count as seen. */
const PLACE_IDS = Object.keys(REGION.centre);
const SEEN_WITHIN = 6;
function notePlaces(life: LifeProgress, p: Pos): boolean {
  let added = false;
  for (const id of PLACE_IDS) {
    const c = REGION.centre[id];
    if (Math.hypot(p.x - c.x, p.y - c.y) <= SEEN_WITHIN && !(life.places ??= []).includes(id)) { life.places.push(id); added = true; }
  }
  return added;
}
/** Animals that fly over the river never get their feet wet (his note, Jan 2: "Hawks shouldn't be able to unlock wet feet"). */
const FLYERS = new Set<RoamSpecies>(['hawk', 'mayfly']);

function lifeOf(s: RoamState): LifeProgress {
  const st = load();
  const id = `${s.seed}-${s.species}-${s.run.sex}`;
  if (st.life?.id !== id) st.life = { id, stillDays: 0, dawnSteps: s.steps, awakeNights: 0, slept: false, raised: raisedOf(s) };
  return st.life;
}

/** The ones a single look at the life can settle (checked on any change). */
function checkNow(s: RoamState): void {
  const sp = s.species;
  if (s.fallsSeen !== undefined) earn('gen_falls');
  if (sp === 'hawk' && underFalls(s.pos)) earn('hawk_falls');
  if (sp === 'hare' && s.run.loc === 'clover_field') earn('hare_clover');
  if (sp === 'wolf' && (s.run.birth.luck === 'unlucky' || s.run.birth.litter === 'weak')) earn('wolf_runt');
  if (sp === 'wolf' && s.wolfMate && timeOf(s.t) === 'night' && OLD_PINE && near(OLD_PINE, s.pos) <= 4) earn('wolf_date');
  if (sp === 'tiger' && s.moment?.kind === 'rain' && s.moment.phase === 'on' && s.moment.ok === false) earn('tiger_rain');
  if (sp === 'deer' && s.run.sex === 'female' && raisedOf(s) > 0) earn('deer_fawns');
  const known = new Set(s.known ?? []);
  if (FIND_NOTE_IDS.length && FIND_NOTE_IDS.every((id) => known.has(id))) earn('gen_finds');
  if (ALL_FACTS.every((f) => known.has(f.id))) earn('gen_notes');
}

/** A life begins or is picked up again: anything already true of it counts. */
export function achStart(s: RoamState): void {
  try { const life = lifeOf(s); const sd = riverSide(s.pos); if (sd && !life.side) life.side = sd; notePlaces(life, s.pos); checkNow(s); save(); } catch { /* never break the game */ }
}

/** Everything a change can earn. Called with the life before and after, like the play events. */
export function achChange(a: RoamState, b: RoamState): void {
  if (a === b) return;
  if (a.seed !== b.seed || a.species !== b.species || a.run.sex !== b.run.sex) return;
  try {
    const st = load();
    const life = lifeOf(b);
    let dirty = false;
    const sp = b.species;
    checkNow(b);
    // his note (Jan 2: "I hadn't seen Shallow Ford and got the Top tier view anyway"): a place's edge can reach far
    // into its neighbours, so a place counts as seen only once you come within a few steps of its heart
    if (notePlaces(life, b.pos)) dirty = true;
    if (sp === 'hawk' && (life.places?.length ?? 0) >= PLACE_IDS.length) earn('hawk_places');
    // a threat met and seen off
    if (b.encounter?.done && !a.encounter?.done && b.encounter.done.outcome === 'safe') {
      if (sp === 'hare') earn('hare_escape');
      if (sp === 'moose' && ['fight', 'warn', 'stand', 'charge', 'kick'].includes(b.encounter.done.choice)) earn('moose_kick');
    }
    // a moose in the river itself, swimming (his pick, Jan 2): it counts once it climbs out on the other bank
    if (sp === 'moose' && riverWater(b.pos) && !life.swam) { life.swam = true; dirty = true; }
    if ((sp === 'tiger' || sp === 'wolf') && caughtDeer(a, b)) earn(sp === 'tiger' ? 'tiger_deer' : 'wolf_deer');
    if (sp === 'mouse' && ate(a, b) && metersOf(a).food >= 99) earn('mouse_full');
    if (ate(a, b) && deepest().has(`${b.pos.x},${b.pos.y}`)) earn('gen_deep');
    if (sp === 'mouse' && seasonNow(a) === 3 && seasonNow(b) === 0 && !b.ended) earn('mouse_winter');
    // young raised as a mouse, toward six across lives
    if (sp === 'mouse') {
      const r = raisedOf(b);
      if (r > life.raised) { st.mouseRaised += r - life.raised; life.raised = r; dirty = true; }
      if (st.mouseRaised >= 6) earn('mouse_six');
    }
    // someone else's chase, seen from where you are
    if (b.line !== a.line && /goes after an? /.test(b.line)) earn('gen_chase');
    // across the river: standing on the other bank from the one you were last on
    if (!life.side) { const sa = riverSide(a.pos); if (sa) life.side = sa; }
    const side = riverSide(b.pos);
    if (side !== 0) {
      if (life.side && life.side !== side) { if (!FLYERS.has(sp)) earn('gen_river'); if (sp === 'moose' && life.swam) earn('moose_glen'); }
      if (life.side !== side || life.swam) { life.side = side; life.swam = false; dirty = true; }
    }
    // the night's sleep, then each dawn: a day without a step, a night without sleep
    if (b.line !== a.line && /^You sleep\b| You sleep\b/.test(b.line)) { life.slept = true; dirty = true; }
    // his pick (Jan 2): two nights in a row without a step, each night from dusk to the next dawn
    if (timeOf(b.t) === 'dusk' && timeOf(a.t) !== 'dusk' && b.day === a.day) { life.duskSteps = b.steps; dirty = true; }
    if (b.day > a.day && !b.ended) {
      const stillNight = life.duskSteps !== undefined && b.steps === life.duskSteps;
      life.stillDays = stillNight ? life.stillDays + 1 : 0;
      life.dawnSteps = b.steps; life.duskSteps = undefined;
      if (life.stillDays >= 2) earn('gen_still');
      if (sp !== 'mayfly') {
        life.awakeNights = life.slept ? 0 : life.awakeNights + 1;
        if (life.awakeNights >= 3) earn('gen_awake');
      }
      life.slept = false;
      dirty = true;
    }
    // the end of the life
    if (b.ended && !a.ended) {
      if (b.ended === 'died' && nearWater(b.pos)) earn('gen_water');
      if (sp === 'deer' && b.run.sex === 'male' && b.ended === 'won') earn('deer_stud');
      if (sp === 'mayfly' && b.ended === 'won') { st.mayflyWins += 1; earn('mayfly_win'); if (st.mayflyWins >= 2) earn('mayfly_again'); }
      if (!st.lived.includes(sp)) st.lived.push(sp);
      if (ROAM_SPECIES.every((x) => st.lived.includes(x))) earn('gen_veteran');
      dirty = true;
    }
    if (dirty) save();
  } catch { /* never break the game */ }
}

/** Test copy only: forget every achievement on this phone. */
export function resetAchievements(): void { store = blank(); save(); }
