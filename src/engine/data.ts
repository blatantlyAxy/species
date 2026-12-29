import type { EventDef, Location, PredatorDef, PredatorId, SignatureId, SpeciesDef, SpeciesId, TraitId, Perk } from './types';

export const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];
/** Turns in a season. 8 up to 1.7, 6 from 1.8 (a quarter fewer turns, so a life moves along). */
export const SEASON_LEN = 6;
export const YEAR_LEN = SEASON_LEN * 4;
/** Where in the year a life can begin: spring, summer, autumn, or late autumn (two turns before winter). */
export const START_OFFSETS = [0, SEASON_LEN, SEASON_LEN * 2, SEASON_LEN * 3 - 2];
/** The turn rules runs are made under now. 2: six-turn seasons and shorter lives (1.8). Older runs are scaled on load. */
export const RULES_VERSION = 2;

/** Places (nodes). Paths are listed once in PATHS below; each place's neighbours are derived from them. */
const PLACES: Omit<Location, 'adj'>[] = [
  { id: 'open_meadow', name: 'Open Meadow', biome: 'meadow', food: 5, cover: 1, x: 34, y: 50,
    blurb: 'Plenty to eat, nowhere to hide.' },
  { id: 'clover_field', name: 'Clover Field', biome: 'meadow', food: 7, cover: 2, x: 56, y: 74,
    blurb: 'Thick clover and seed heads as far as you can see.' },
  { id: 'birch_edge', name: 'Birch Edge', biome: 'forest', food: 4, cover: 3, x: 58, y: 42,
    blurb: 'Pale trunks and dappled light where the meadow meets the wood.' },
  { id: 'deep_pines', name: 'Deep Pines', biome: 'forest', food: 2, cover: 4, x: 74, y: 34,
    blurb: 'Dark, quiet, and soft underfoot. Little grows here.' },
  { id: 'shallow_ford', name: 'Shallow Ford', biome: 'river', food: 3, cover: 1, x: 12, y: 60,
    blurb: 'Cold water over smooth stones. Everything comes here to drink.' },
  { id: 'reed_bank', name: 'Reed Bank', biome: 'river', food: 3, cover: 3, x: 30, y: 88,
    blurb: 'Tall reeds hiss in the wind along the river.' },
  { id: 'windy_ridge', name: 'Windy Ridge', biome: 'highlands', food: 1, cover: 2, x: 56, y: 10,
    blurb: 'Bare rock and thin grass. The wind never stops.', harsh: true },
  { id: 'sheltered_glen', name: 'Sheltered Glen', biome: 'highlands', food: 3, cover: 4, x: 90, y: 12,
    blurb: 'A hollow in the hills, shielded from the worst of winter.', sheltered: true },
];

/**
 * Paths (edges). Every path runs both ways. The order matters: neighbours are listed in the order their
 * paths appear here, and the engine draws random numbers while walking that list, so reordering changes saved runs.
 */
export const PATHS: [string, string][] = [
  ['open_meadow', 'clover_field'], ['open_meadow', 'birch_edge'], ['open_meadow', 'shallow_ford'],
  ['clover_field', 'birch_edge'], ['shallow_ford', 'reed_bank'], ['clover_field', 'reed_bank'],
  ['birch_edge', 'deep_pines'], ['deep_pines', 'windy_ridge'], ['windy_ridge', 'sheltered_glen'],
  ['deep_pines', 'sheltered_glen'],
];

/** Build the location table from places and paths, and refuse a broken map. */
export function buildMap(places: Omit<Location, 'adj'>[], paths: [string, string][]): Record<string, Location> {
  const out: Record<string, Location> = {};
  for (const p of places) {
    if (out[p.id]) throw new Error(`Map: duplicate place ${p.id}`);
    out[p.id] = { ...p, adj: [] };
  }
  for (const [a, b] of paths) {
    if (!out[a] || !out[b]) throw new Error(`Map: path ${a} to ${b} names an unknown place`);
    if (a === b || out[a].adj.includes(b)) throw new Error(`Map: bad or repeated path ${a} to ${b}`);
    out[a].adj.push(b);
    out[b].adj.push(a);
  }
  const ids = Object.keys(out);
  const seen = new Set<string>(ids.slice(0, 1));
  const queue = ids.slice(0, 1);
  while (queue.length) for (const n of out[queue.shift()!].adj) if (!seen.has(n)) { seen.add(n); queue.push(n); }
  const lost = ids.filter((i) => !seen.has(i));
  if (lost.length) throw new Error(`Map: cannot reach ${lost.join(', ')}`);
  return out;
}

export const LOCATIONS: Record<string, Location> = buildMap(PLACES, PATHS);

export const LOC_IDS = Object.keys(LOCATIONS);

export const SPECIES: Record<SpeciesId, SpeciesDef> = {
  mouse: {
    id: 'mouse', name: 'Field Mouse', emoji: '🐭', role: 'Small prey',
    goal: 'Raise two litters to weaning. Mice nest only under cover.',
    difficulty: 1.5,
    baseStats: { mobility: 6, strength: 2, health: 3, stamina: 4, intelligence: 4, senses: 6 },
    caps: { mobility: 8, strength: 3, health: 5, stamina: 6, intelligence: 6, senses: 8 },
    maxAge: 24, adultAt: 5, elderAt: 18,
    drain: { satiety: 6, energy: 4 }, turnsPerDay: 2,
    spawn: { open_meadow: 3, clover_field: 2, birch_edge: 2, shallow_ford: 1, reed_bank: 1, windy_ridge: 0.5 },
    startGp: 3, unlockText: 'Available from the start.', group: 'regular',
  },
  deer: {
    id: 'deer', name: 'Deer', emoji: '🦌', role: 'Herd prey',
    goal: 'Rise from herd-mate to leader, then lead the herd to the winter range intact.',
    difficulty: 1.0,
    baseStats: { mobility: 6, strength: 5, health: 6, stamina: 7, intelligence: 4, senses: 6 },
    caps: { mobility: 8, strength: 7, health: 8, stamina: 9, intelligence: 6, senses: 8 },
    maxAge: 30, adultAt: 5, elderAt: 24,
    drain: { satiety: 5, energy: 4 }, turnsPerDay: 1,
    spawn: { open_meadow: 3, clover_field: 2, birch_edge: 2, reed_bank: 1, windy_ridge: 0.5 },
    startGp: 3, unlockText: 'Available from the start.', group: 'regular',
  },
  wolf: {
    id: 'wolf', name: 'Wolf', emoji: '🐺', role: 'Pack predator',
    goal: 'Leave your family, find a mate, and raise pups to their first hunt.',
    difficulty: 2.0,
    baseStats: { mobility: 7, strength: 8, health: 6, stamina: 8, intelligence: 6, senses: 7 },
    caps: { mobility: 9, strength: 10, health: 8, stamina: 10, intelligence: 8, senses: 9 },
    // 2.6.4 (his idea): grown 2 turns sooner, so there is time to leave, pair and raise pups; was grown at 5.
    // (2.6.3 tried a longer life instead, 34 turns; back to 30.)
    maxAge: 30, adultAt: 3, elderAt: 24,
    drain: { satiety: 7, energy: 4 }, turnsPerDay: 1,
    spawn: { birch_edge: 3, deep_pines: 3, open_meadow: 1, windy_ridge: 1 },
    startGp: 3, unlockText: 'Gain familiarity with wolves, or win as a deer.', group: 'predator',
  },
  // ---- 1.12: five more ----
  hare: {
    id: 'hare', name: 'Hare', emoji: '🐇', role: 'Fast prey',
    goal: 'Raise a litter of leverets, and live to see a full year.',
    difficulty: 1.3,
    baseStats: { mobility: 8, strength: 2, health: 3, stamina: 6, intelligence: 3, senses: 6 },
    caps: { mobility: 10, strength: 3, health: 5, stamina: 8, intelligence: 5, senses: 8 },
    maxAge: 32, adultAt: 5, elderAt: 26,
    drain: { satiety: 5, energy: 4 }, turnsPerDay: 1,
    spawn: { open_meadow: 3, clover_field: 2, shallow_ford: 1, windy_ridge: 1 },
    startGp: 3, unlockText: 'Win as a mouse.', group: 'regular',
  },
  moose: {
    id: 'moose', name: 'Moose', emoji: '🫎', role: 'Big browser',
    goal: 'Win the autumn rut: beat two rivals in one autumn.',
    difficulty: 1.4,
    baseStats: { mobility: 5, strength: 9, health: 8, stamina: 7, intelligence: 3, senses: 5 },
    caps: { mobility: 7, strength: 11, health: 10, stamina: 9, intelligence: 5, senses: 7 },
    maxAge: 34, adultAt: 6, elderAt: 28,
    drain: { satiety: 7, energy: 4 }, turnsPerDay: 1,
    spawn: { reed_bank: 3, shallow_ford: 2, birch_edge: 2, deep_pines: 1 },
    startGp: 3, unlockText: 'Needs deer mastery level 2.', group: 'regular',
  },
  tiger: {
    id: 'tiger', name: 'Tiger', emoji: '🐅', role: 'Lone predator',
    goal: 'Hold a territory and carry your line on: raise cubs as a tigress, or father them as a male.',
    difficulty: 2.2,
    baseStats: { mobility: 7, strength: 9, health: 7, stamina: 6, intelligence: 6, senses: 7 },
    caps: { mobility: 9, strength: 11, health: 9, stamina: 8, intelligence: 8, senses: 9 },
    // 2.6.4 (his idea): grown 2 turns sooner, for the territory, den and cubs; was grown at 6.
    // (2.6.3 tried a longer life instead, 38 turns; back to 34.)
    maxAge: 34, adultAt: 4, elderAt: 28,
    drain: { satiety: 8, energy: 4 }, turnsPerDay: 1,
    spawn: { deep_pines: 3, birch_edge: 2, sheltered_glen: 1 },
    startGp: 3, unlockText: 'Win as a wolf.', group: 'predator',
  },
  mayfly: {
    id: 'mayfly', name: 'Mayfly', emoji: '🪰', role: 'One day',
    goal: 'Join the swarm at dusk, find a mate, and lay your eggs on the river before night.',
    difficulty: 1.2,
    baseStats: { mobility: 7, strength: 1, health: 2, stamina: 3, intelligence: 2, senses: 5 },
    caps: { mobility: 9, strength: 2, health: 3, stamina: 5, intelligence: 3, senses: 7 },
    maxAge: 10, adultAt: 2, elderAt: 8,
    drain: { satiety: 0, energy: 7 }, turnsPerDay: 10,
    spawn: { shallow_ford: 2, reed_bank: 2 },
    startGp: 2, unlockText: 'Hidden. Found by how you play.', starts: [0, 1], group: 'hidden',
  },
  dormouse: {
    id: 'dormouse', name: 'Dormouse', emoji: '🐹', role: 'Sleeper',
    goal: 'Fatten up, then hibernate under cover and wake in spring.',
    difficulty: 1.4,
    baseStats: { mobility: 5, strength: 1, health: 3, stamina: 4, intelligence: 4, senses: 5 },
    caps: { mobility: 7, strength: 2, health: 5, stamina: 6, intelligence: 6, senses: 7 },
    maxAge: 36, adultAt: 4, elderAt: 30,
    drain: { satiety: 6, energy: 4 }, turnsPerDay: 2,
    spawn: { birch_edge: 3, deep_pines: 2, clover_field: 1, sheltered_glen: 1 },
    startGp: 2, unlockText: 'Hidden. Found by how you play.', starts: [0, 1], group: 'hidden',
  },
  // ---- 1.18: the first species that flies ----
  hawk: {
    id: 'hawk', name: 'Hawk', emoji: '🦅', role: 'Hunter in the sky',
    goal: 'Build a nest high in a tree or on a crag in spring or summer, and feed your chicks until they fledge.',
    difficulty: 1.6,
    baseStats: { mobility: 8, strength: 4, health: 4, stamina: 5, intelligence: 4, senses: 8 },
    caps: { mobility: 10, strength: 6, health: 6, stamina: 7, intelligence: 6, senses: 10 },
    maxAge: 30, adultAt: 5, elderAt: 24,
    drain: { satiety: 6, energy: 4 }, turnsPerDay: 1,
    spawn: { windy_ridge: 2, birch_edge: 2, deep_pines: 1, open_meadow: 1, sheltered_glen: 1 },
    startGp: 3, unlockText: 'Gain familiarity with hawks.', group: 'predator',
  },
};

/** The species screen's order. */
export const SPECIES_ORDER: SpeciesId[] = ['mouse', 'deer', 'hare', 'moose', 'wolf', 'tiger', 'hawk', 'mayfly', 'dormouse'];

export const PREDATORS: Record<PredatorId, PredatorDef> = {
  hawk: { id: 'hawk', name: 'Hawk', senses: 6, mobility: 8, strength: 3, damage: 4 },
  fox: { id: 'fox', name: 'Fox', senses: 6, mobility: 6, strength: 4, damage: 4 },
  wolf: { id: 'wolf', name: 'Wolf pack', senses: 7, mobility: 7, strength: 8, damage: 6 },
  // Dec 28 2026: the tiger hunts moose (his ask). Strong, but it hunts by ambush, so a moose that sees it can run.
  tiger: { id: 'tiger', name: 'Tiger', senses: 6, mobility: 7, strength: 11, damage: 7 },
  rival: { id: 'rival', name: 'Strange wolf', senses: 6, mobility: 6, strength: 7, damage: 3 },
  // 1.12: hunters and rivals that come only with their own events, never roaming the map
  rival_tiger: { id: 'rival_tiger', name: 'Rival tiger', senses: 7, mobility: 7, strength: 9, damage: 5 },
  // 2.6.0: dholes, the wild dogs that hunt in packs where tigers live, come near a tigress's den
  dholes: { id: 'dholes', name: 'Wild dogs', senses: 8, mobility: 9, strength: 7, damage: 4 },
  swallow: { id: 'swallow', name: 'Swallow', senses: 6, mobility: 9, strength: 2, damage: 3 },
  trout: { id: 'trout', name: 'Trout', senses: 5, mobility: 6, strength: 3, damage: 3 },
  // 1.18: what troubles a hawk. Neither roams the map: they come with their own events.
  rival_hawk: { id: 'rival_hawk', name: 'Rival hawk', senses: 8, mobility: 8, strength: 5, damage: 3 },
  crows: { id: 'crows', name: 'Crows', senses: 7, mobility: 6, strength: 4, damage: 2 },
};

export interface TraitDef {
  id: TraitId; name: string; stat: string; benefit: string; price: string; tier2: string; unit: string;
  /** Uses (counted across lives) that awaken Tier II. 10 for the shared three; each signature has its own (2.2.0). */
  tier2Uses: number;
  /** 2.2.0: a signature belongs to one species and can't be carried to another. */
  species?: SpeciesId;
}

export const TRAITS: Record<TraitId, TraitDef> = {
  zigzag: {
    id: 'zigzag', name: 'Zigzag', stat: 'Mobility',
    benefit: '+1 on flee rolls', price: 'Fleeing costs extra Energy',
    tier2: 'Awakened: +2 on flee rolls', unit: 'flees', tier2Uses: 10,
  },
  keen_nose: {
    id: 'keen_nose', name: 'Keen Nose', stat: 'Senses',
    benefit: 'Spot threats early, and see danger further off',
    price: 'Costs extra Energy each turn',
    tier2: 'Awakened: +2 on your first response', unit: 'early warnings', tier2Uses: 10,
  },
  thick_coat: {
    id: 'thick_coat', name: 'Thick Coat', stat: 'Health',
    benefit: 'Shrug off winter cold', price: 'Food drains faster in summer',
    tier2: 'Awakened: +1 maximum Health', unit: 'cold blasts shrugged off', tier2Uses: 10,
  },
  // ---- 2.2.0: signature mutations, one per species (see the design doc "Mayfly 2.2.0: signature mutations") ----
  burrow_dash: {
    id: 'burrow_dash', name: 'Burrow Dash', stat: 'Mobility', species: 'mouse',
    benefit: 'When Bolt for cover works, you drop into a burrow: no hunter finds you next turn',
    price: 'Bolt for cover costs 2 more Energy',
    tier2: 'Awakened: +1 on Bolt for cover', unit: 'dashes that worked', tier2Uses: 8,
  },
  sentinel: {
    id: 'sentinel', name: 'Sentinel', stat: 'Senses', species: 'deer',
    benefit: 'A warning that works keeps every herd-mate safe and gives +2 rank progress, not +1',
    price: 'Grazing gives 2 less Food: you graze with your head up',
    tier2: 'Awakened: +1 on Call a warning', unit: 'warnings that worked', tier2Uses: 8,
  },
  scattered_young: {
    id: 'scattered_young', name: 'Scattered Young', stat: 'Senses', species: 'hare',
    benefit: 'Leverets hide apart: hunters find them a quarter less often',
    price: 'Each feed costs 2 more Energy',
    tier2: 'Awakened: feeds cost no extra Energy', unit: 'feeds', tier2Uses: 12,
  },
  broad_antlers: {
    id: 'broad_antlers', name: 'Broad Antlers', stat: 'Strength', species: 'moose',
    benefit: '+1 Strength in the autumn rut and when you Stand and kick at wolves',
    price: 'Antlers snag: travel into Birch Edge or Deep Pines costs 3 more Energy',
    tier2: 'Awakened: a lost rut clash costs 2 Health, not 3', unit: 'rut clashes', tier2Uses: 6,
  },
  rally_howl: {
    id: 'rally_howl', name: 'Rally Howl', stat: 'Intelligence', species: 'wolf',
    benefit: 'Your howl is answered more often, and a family wolf or your mate joins your next deer hunt for +2',
    price: 'That wolf eats first: the hunt it joins gives 4 less Food',
    tier2: 'Awakened: the den is easier: a female guards it for free, a male brings 3 less Food', unit: 'howls answered', tier2Uses: 12,
  },
  ghost_stripes: {
    id: 'ghost_stripes', name: 'Ghost Stripes', stat: 'Senses', species: 'tiger',
    benefit: '+2 on Stalk deer from cover and Ambush at the water where cover is 3 or more',
    price: 'Stripes show in the open: -1 on every hunt where cover is 1 or less',
    tier2: 'Awakened: a missed stalk or ambush costs half the Energy', unit: 'stalks and ambushes', tier2Uses: 10,
  },
  razor_talons: {
    id: 'razor_talons', name: 'Razor Talons', stat: 'Strength', species: 'hawk',
    benefit: '+2 when you Lock talons in the air with a rival hawk, and +1 when you Turn on crows',
    price: 'Heavy talons: -1 when you take to the air or break away',
    tier2: 'Awakened: a lost talon clash costs 1 less Health', unit: 'talon clashes', tier2Uses: 6,
  },
  early_swarm: {
    id: 'early_swarm', name: 'Early Swarm', stat: 'Mobility', species: 'mayfly',
    benefit: 'The swarm rises one turn earlier for you: one more try to find a mate',
    price: 'Wings beat harder: Energy drains 1 more each turn',
    tier2: 'Awakened: +1 on Dance in the swarm', unit: 'dances', tier2Uses: 4,
  },
  round_belly: {
    id: 'round_belly', name: 'Round Belly', stat: 'Health', species: 'dormouse',
    benefit: 'Food eaten past full stores half again as much Fat',
    price: 'A heavy body: -1 on Scurry up a tree while Fat is 20 or more',
    tier2: 'Awakened: hibernation burns 4 Fat a turn, not 5', unit: 'meals past full', tier2Uses: 15,
  },
};

/** The species each signature belongs to, the other way round. */
export const SIGNATURE_OF: Record<SpeciesId, SignatureId> = {
  mouse: 'burrow_dash', deer: 'sentinel', hare: 'scattered_young', moose: 'broad_antlers', wolf: 'rally_howl',
  tiger: 'ghost_stripes', hawk: 'razor_talons', mayfly: 'early_swarm', dormouse: 'round_belly',
};

/** The three shared mutations, in menu order. Signatures are listed by species (SIGNATURE_OF). */
export const TRAIT_IDS: TraitId[] = ['zigzag', 'keen_nose', 'thick_coat'];
export const SIGNATURE_IDS = Object.values(SIGNATURE_OF);

/** The first life is always the lowest species in the roster. */
export const FIRST_SPECIES: SpeciesId = 'mouse';

/** Shown once, before the first life. Draft wording; the language pass will finalise it. */
export const INTRO_CARDS: { title: string; emoji: string; text: string }[] = [
  { title: 'One life', emoji: '🐭', text: 'I get one life, and it is short. I eat, I hide, I move on. Sooner or later something finds me.' },
  { title: 'Dying makes me stronger', emoji: '🧬', text: 'When I die, what I learned stays. The next life starts stronger: Gene Points to spend, mutations to carry, a codex that fills.' },
  { title: 'Read the world', emoji: '👁️', text: 'Watch my Food, Energy and Safety. Every choice costs something, and danger shows its odds before I act.' },
];
/** Uses that awaken a shared mutation's Tier II. A signature has its own count (TRAITS[id].tier2Uses, 2.2.0). */
export const TIER2_USES = 10;

export const MASTERY_STEPS = [0, 30, 80, 160];

export const LEVEL_XP = [0, 50, 130, 250, 450, 750, 1150, 1650, 2250, 3000];
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  if (level - 1 < LEVEL_XP.length) return LEVEL_XP[level - 1];
  return LEVEL_XP[LEVEL_XP.length - 1] + (level - LEVEL_XP.length) * 900;
}
export function levelForXp(xp: number): number {
  let l = 1;
  while (xpForLevel(l + 1) <= xp) l++;
  return l;
}

export const PERKS: Perk[] = [
  { level: 2, name: 'Odds Readout', text: 'Hit chances are shown on each risky action.' },
  { level: 3, name: 'Second Chance', text: 'Reroll a bad birth once per life.' },
  { level: 4, name: 'Second Mutation Slot', text: 'Carry two mutations into a life.' },
  { level: 5, name: 'Wider View', text: 'Your view of the world starts one tier wider.' },
  { level: 7, name: 'Far Sight', text: 'Your view of the world gets another tier wider.' },
];

// Codex notes that unlock as familiarity grows
export const CODEX_NOTES: Record<string, { name: string; emoji: string; notes: [number, string][] }> = {
  mouse: { name: 'Field Mouse', emoji: '🐭', notes: [
    [1, 'Small, quick, and everywhere there are seeds.'],
    [25, 'Mice freeze when a shadow passes. Predators know it.'],
    [50, 'They nest where cover is thick and feed in the open at dawn.'],
    [75, 'A mouse can usually be caught with a short sprint.'],
  ] },
  deer: { name: 'Deer', emoji: '🦌', notes: [
    [1, 'Grazers that move in herds.'],
    [25, 'The herd bolts together, and stragglers get picked off.'],
    [50, 'They head for sheltered ground before the first snow.'],
    [75, 'A deer\'s kick can break a wolf\'s ribs. Pick the weak.'],
  ] },
  wolf: { name: 'Wolf', emoji: '🐺', notes: [
    [1, 'A pack hunter, patient and loud at dusk.'],
    [25, 'Wolves test the herd and chase whatever lags.'],
    [50, 'They hunt the forest edge and the river reeds.'],
    [75, 'A pack keeps a strict order, and the order can be challenged.'],
  ] },
  hawk: { name: 'Hawk', emoji: '🦅', notes: [
    [1, 'A shadow on the grass is the only warning you get.'],
    [25, 'Hawks hunt open ground and avoid dense cover.'],
    [50, 'They strike from above and rarely chase through brush.'],
    [75, 'A hawk circles before it dives. Hide when the shadow stops.'],
  ] },
  fox: { name: 'Fox', emoji: '🦊', notes: [
    [1, 'A low russet shape slipping through cover.'],
    [25, 'Foxes stalk, then pounce from a short distance.'],
    [50, 'They patrol the forest edge at dusk.'],
    [75, 'Foxes tire quickly in a long chase.'],
  ] },
};

export const EVENTS: EventDef[] = [
  // Threats
  { id: 'hawk_shadow', name: 'Hawk Overhead', kind: 'threat', pred: 'hawk', weight: 6, species: ['mouse'],
    biomes: ['meadow', 'river', 'highlands'], maxCover: 3,
    text: 'A shadow slides across the grass. A hawk is circling above {loc}.' },
  { id: 'fox_stalk', name: 'Fox on the Prowl', kind: 'threat', pred: 'fox', weight: 5, species: ['mouse'],
    biomes: ['meadow', 'forest', 'river'],
    text: 'Something low and russet is slinking through the cover at {loc}. A fox.' },
  // 1.11: a wolf pack is a danger to a mouse too, rarer than the hunters that live on mice
  { id: 'wolf_mouse', name: 'Wolves Passing Through', kind: 'threat', pred: 'wolf', weight: 1, species: ['mouse'],
    text: 'A wolf pack trots through {loc}. They would snap up a mouse without stopping.' },
  { id: 'wolf_pack_deer', name: 'Wolves Near the Herd', kind: 'threat', pred: 'wolf', weight: 10, species: ['deer'],
    biomes: ['meadow', 'forest', 'highlands'],
    text: 'The herd goes still. A wolf pack has your scent at {loc}.' },
  { id: 'wolf_river', name: 'Wolves in the Reeds', kind: 'threat', pred: 'wolf', weight: 6, species: ['deer'],
    biomes: ['river'],
    text: 'Grey shapes wait in the reeds near the water at {loc}.' },
  { id: 'rival_wolf', name: 'A Strange Wolf', kind: 'threat', pred: 'rival', weight: 4, species: ['wolf'],
    minAge: 3, text: 'A wolf from another pack blocks your path at {loc}, hackles up.' },
  // 1.12: the new species' hunters and rivals
  { id: 'hawk_hare', name: 'Hawk Overhead', kind: 'threat', pred: 'hawk', weight: 7, species: ['hare'],
    biomes: ['meadow', 'river', 'highlands'], maxCover: 3,
    text: 'A shadow sweeps over the grass at {loc}. A hawk has seen your ears.' },
  { id: 'fox_hare', name: 'Fox in the Grass', kind: 'threat', pred: 'fox', weight: 6, species: ['hare'],
    biomes: ['meadow', 'forest', 'river'],
    text: 'A fox is working through the grass at {loc}, nose down, coming your way.' },
  { id: 'wolf_hare', name: 'Wolves on the Run', kind: 'threat', pred: 'wolf', weight: 2, species: ['hare'],
    text: 'A wolf pack lopes across {loc}. One of them has seen you.' },
  { id: 'fox_dormouse', name: 'Fox in the Leaves', kind: 'threat', pred: 'fox', weight: 4, species: ['dormouse'],
    text: 'A fox is nosing through the leaf litter at {loc}, hunting small things.' },
  { id: 'hawk_dormouse', name: 'Hawk on a Branch', kind: 'threat', pred: 'hawk', weight: 2, species: ['dormouse'],
    maxCover: 3, text: 'A hawk perches above {loc}, watching the branches.' },
  { id: 'wolf_moose', name: 'Wolves Circling', kind: 'threat', pred: 'wolf', weight: 8, species: ['moose'],
    text: 'Wolves are circling you at {loc}, testing you for weakness.' },
  // Dec 28 2026: a tiger hunts moose in the woods and at the water, now and then (his ask)
  { id: 'tiger_moose', name: 'Tiger in the Shadows', kind: 'threat', pred: 'tiger', weight: 2, species: ['moose'], biomes: ['forest', 'river'],
    text: 'A tiger is creeping toward you through {loc}, low and silent.' },
  { id: 'wolf_tiger', name: 'Wolves Crowding In', kind: 'threat', pred: 'wolf', weight: 2, species: ['tiger'],
    text: 'A wolf pack closes in at {loc}, trying to drive you off.' },
  // 2.6.0: his pick for the den threat was another animal, not a strange male tiger. Wild dogs come near the den.
  { id: 'dholes_den', name: 'Wild Dogs Near the Den', kind: 'threat', pred: 'dholes', weight: 2, species: ['tiger'],
    text: 'A pack of wild dogs is working toward your den at {loc}, whistling to each other.' },
  { id: 'rival_tiger', name: 'A Rival Tiger', kind: 'threat', pred: 'rival_tiger', weight: 3, species: ['tiger'], minAge: 6,
    text: 'Another tiger has come into {loc} and is marking over your scent.' },
  { id: 'swallow_dart', name: 'Swallows Skimming', kind: 'threat', pred: 'swallow', weight: 5, species: ['mayfly'], minAge: 2,
    maxCover: 3, text: 'Swallows are skimming low over {loc}, snapping up insects.' },
  { id: 'trout_rise', name: 'A Trout Rises', kind: 'threat', pred: 'trout', weight: 4, species: ['mayfly'], minAge: 2,
    biomes: ['river'], text: 'A trout rises under you at {loc}, mouth open.' },
  // 1.18: a hawk is only in reach on the ground, over its kill, or in a fight in the air
  { id: 'fox_hawk', name: 'Fox in the Grass', kind: 'threat', pred: 'fox', weight: 4, species: ['hawk'],
    biomes: ['meadow', 'forest', 'river'],
    text: 'You are down in the grass at {loc} when a fox breaks from cover, straight at you.' },
  { id: 'rival_hawk', name: 'A Rival Hawk', kind: 'threat', pred: 'rival_hawk', weight: 3, species: ['hawk'], minAge: 4,
    text: 'Another hawk drops out of the sun over {loc}, screaming. It wants your hunting ground.' },
  { id: 'crows_mob', name: 'Crows Mobbing', kind: 'threat', pred: 'crows', weight: 2, species: ['hawk'],
    biomes: ['meadow', 'forest', 'river'],
    text: 'A gang of crows has found you at {loc}. They dive at you from every side, cawing.' },
  // Windfalls
  { id: 'seed_fall', name: 'Seed Fall', kind: 'windfall', weight: 3, species: ['mouse', 'dormouse'],
    biomes: ['meadow', 'forest'], seasons: [1, 2],
    text: 'A seed pod bursts and scatters a feast across {loc}.' },
  { id: 'clover_flush', name: 'Clover Flush', kind: 'windfall', weight: 3, species: ['deer', 'hare'],
    biomes: ['meadow'], seasons: [0, 1],
    text: 'Fresh clover has spread across {loc}.' },
  { id: 'berries', name: 'Ripe Berries', kind: 'windfall', weight: 3, species: ['mouse', 'deer', 'dormouse', 'moose'],
    biomes: ['forest'], seasons: [1, 2],
    text: 'Bushes heavy with berries line the path at {loc}.' },
  { id: 'carcass', name: 'Fresh Carcass', kind: 'windfall', weight: 2, species: ['wolf', 'tiger'],
    seasons: [2, 3],
    text: 'A winter-killed deer lies near {loc}, easy meat.' },
  { id: 'water_plants', name: 'Water Plants', kind: 'windfall', weight: 3, species: ['moose'],
    biomes: ['river'], seasons: [0, 1, 2],
    text: 'Soft water plants grow thick in the shallows at {loc}.' },
  { id: 'hazelnuts', name: 'Hazelnuts', kind: 'windfall', weight: 3, species: ['dormouse'],
    biomes: ['forest'], seasons: [2],
    text: 'Hazelnuts are ripe and dropping all around {loc}.' },
  { id: 'vole_boom', name: 'Voles Everywhere', kind: 'windfall', weight: 3, species: ['hawk'],
    biomes: ['meadow', 'river'], seasons: [1, 2],
    text: 'It is a good year for voles. They are running all over {loc}, out in the open.' },
  // Weather / hazards
  { id: 'cold_snap', name: 'Cold Snap', kind: 'weather', effect: 'cold', weight: 3, seasons: [2, 3],
    text: 'A hard cold sweeps across {loc}.' },
  { id: 'rain_storm', name: 'Rain Storm', kind: 'weather', effect: 'rain', weight: 3, seasons: [0, 1, 2],
    text: 'Rain hammers {loc}. Tracks wash away, and everyone lies low.' },
  { id: 'sickness', name: 'Sickness', kind: 'hazard', effect: 'sick', weight: 1.5, seasons: [1, 2],
    text: 'A sickness is moving through the animals around {loc}.' },
  // Social / sight
  { id: 'mate_call', name: 'A Mate Calls', kind: 'social', effect: 'mate', weight: 3, species: ['mouse'],
    seasons: [0, 1, 2], minAge: 5,
    text: 'Mate squeaks nearby.' },
  { id: 'hare_box', name: 'Boxing Hares', kind: 'social', effect: 'mate', weight: 3, species: ['hare'],
    seasons: [0, 1], minAge: 5,
    text: 'Hares are boxing at {loc}. Breeding season: one looks your way.' },
  { id: 'sky_dance', name: 'A Sky Dance', kind: 'social', effect: 'mate', weight: 3, species: ['hawk'],
    seasons: [0, 1], minAge: 5,
    text: 'A hawk is wheeling, soaring, and dropping back down. A sky dance: it is looking for a mate.' },
  { id: 'witness_hunt', name: 'A Distant Hunt', kind: 'sight', effect: 'witness', weight: 2.5, species: ['mouse', 'deer', 'hare', 'moose'],
    biomes: ['meadow', 'forest'],
    text: 'Far off across {loc} you watch a hunt play out.' },
  { id: 'distant_howl', name: 'Distant Howling', kind: 'sight', effect: 'howl', weight: 2, species: ['mouse', 'deer', 'hare', 'moose', 'dormouse'],
    text: 'Wolves are howling somewhere beyond {loc}.' },
  { id: 'fresh_tracks', name: 'Fresh Tracks', kind: 'sight', effect: 'tracks', weight: 2, species: ['wolf', 'tiger'],
    text: 'Fresh deer tracks cross {loc}. The trail is clear.' },
  // Small things (1.8): something to notice on turns that would otherwise be empty
  { id: 'scent', name: 'Scent on the Wind', kind: 'sight', effect: 'scent', weight: 3,
    text: 'The wind shifts at {loc}.' },
  { id: 'find_seeds', name: 'A Small Find', kind: 'windfall', effect: 'snack', weight: 2.5, species: ['mouse', 'dormouse'],
    seasons: [0, 1, 2], text: 'A few fallen seeds lie in the grass at {loc}. You eat them on the spot.' },
  { id: 'find_shoots', name: 'A Small Find', kind: 'windfall', effect: 'snack', weight: 2.5, species: ['deer', 'hare', 'moose'],
    seasons: [0, 1, 2], text: 'A patch of tender shoots grows at {loc}. You eat it on the spot.' },
  { id: 'find_vole', name: 'A Small Find', kind: 'windfall', effect: 'snack', weight: 2.5, species: ['wolf', 'tiger'],
    text: 'A vole bolts from under your paw at {loc}. You snap it up.' },
  { id: 'find_beetle', name: 'A Small Find', kind: 'windfall', effect: 'snack', weight: 2.5, species: ['hawk'],
    text: 'A fat beetle trundles across a bare stone at {loc}. You drop on it and swallow it.' },
  { id: 'thermals', name: 'Rising Air', kind: 'quiet', effect: 'sun', weight: 3, species: ['hawk'], seasons: [0, 1],
    text: 'Warm air is rising over {loc}. You could ride it all day without a wingbeat.' },
  { id: 'mist', name: 'Morning Mist', kind: 'weather', effect: 'mist', weight: 2.5, seasons: [0, 2],
    text: 'Mist rolls over {loc}. Harder to see, and harder to be seen.' },
  // 2.2.3 (his test note): with young to feed, they sometimes call for you, and a meal you keep eating stops for it
  { id: 'young_hungry', name: 'Hungry Young', kind: 'sight', weight: 1.2,
    text: 'Your young are hungry.' },
  // Quiet
  { id: 'quiet_day', name: 'A Quiet Turn', kind: 'quiet', weight: 8,
    text: 'Nothing stirs around {loc}.' },
  { id: 'sunny', name: 'Warm Light', kind: 'quiet', effect: 'sun', weight: 3, seasons: [0, 1],
    text: 'Warm light settles over {loc}. You feel loose and rested.' },
  { id: 'still_air', name: 'Still Air', kind: 'quiet', weight: 4,
    text: 'The air is still. {loc} is calm for now.' },
];
