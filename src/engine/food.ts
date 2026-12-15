// 2.1.0: what each animal can eat, and the weather that lasts a few turns. Pure data and small helpers: the turn
// itself (yields, contests, the menu's condition rules) lives in run.ts.
import type { Biome, SpeciesId } from './types';

/** The weather over the whole map. The spells (rain, mist, cold, snow) last a few turns; the rest are a season's default. */
export type WeatherId = 'fair' | 'warm' | 'rain' | 'mist' | 'cold' | 'frost' | 'snow';

export const WEATHER: Record<WeatherId, { name: string; icon: string; line: string }> = {
  fair: { name: 'Fair', icon: '⛅', line: 'Fair weather. Nothing helps or hinders the food.' },
  warm: { name: 'Warm', icon: '☀️', line: 'Warm. River foods and grubs are richer, and an ambush at the water is easier.' },
  rain: { name: 'Rain', icon: '🌧️', line: 'Rain. Seeds and grass are poorer and grubs and worms come up. Scent washes away: hunts are harder, and you cannot stoop.' },
  mist: { name: 'Mist', icon: '🌫️', line: 'Mist. Stalks and ambushes are easier, and everything you eat leaves you less exposed.' },
  cold: { name: 'Cold', icon: '🥶', line: 'Cold. Plants are poorer, grubs scarce, and every food costs 2 more Energy unless you have a thick coat.' },
  frost: { name: 'Frost', icon: '❄️', line: 'Winter frost. The summer foods are gone, and so are the grubs.' },
  snow: { name: 'Snow', icon: '🌨️', line: 'Snow. Grass and seeds lie under it, grubs are gone, deer flounder, and voles hide.' },
};

/** How many turns each spell lasts once its event comes. */
export const SPELL_TURNS: Partial<Record<WeatherId, number>> = { rain: 2, mist: 1, cold: 2, snow: 3 };

/** The weather when no spell is on: Warm in summer, Frost in winter, Fair in spring and autumn. */
export function defaultWeather(season: number): WeatherId {
  return season === 1 ? 'warm' : season === 3 ? 'frost' : 'fair';
}

/** What a food is, for the weather rules. */
export type FoodClass = 'seed' | 'grass' | 'browse' | 'fruit' | 'grub' | 'water' | 'hunt' | 'carrion';
/** Its part in the menu: the everyday pick, a big risky meal, a safe small one, a quick poor one, or a special. */
export type FoodKind = 'staple' | 'rich' | 'safe' | 'poor' | 'special';
export type Exposure = 'low' | 'normal' | 'high';
/** How a hunt is played (see run.ts). Plant foods have none. */
export type HuntId = 'pack' | 'test' | 'hare' | 'voles' | 'stalk' | 'ambush' | 'calf' | 'dive' | 'stoop' | 'perch' | 'nest' | 'kill';
/** The little drawing of the food in the scene. */
export type FoodSprite =
  | 'seeds' | 'seedheads' | 'grubs' | 'berries' | 'roots' | 'grass' | 'clover' | 'acorns' | 'twigs' | 'reeds'
  | 'flowers' | 'nuts' | 'vole' | 'hare' | 'deer' | 'calf' | 'kill' | 'worms' | 'nest' | 'pellet';

export interface FoodDef {
  id: string;
  species: SpeciesId[];
  label: string;
  /** The button's words, with a verb, where the label has none (2.1.0, his test note): "Chew twigs and bark". */
  act?: string;
  /** The short name on the "again" button, such as "Seeds". */
  short: string;
  kind: FoodKind;
  cls: FoodClass;
  /** Food at a well-stocked place in Fair weather. */
  food: number;
  energy: number;
  exposure: Exposure;
  /** One line on its catch, shown under the option. */
  note: string;
  sprite: FoodSprite;
  biomes?: Biome[];
  places?: string[];
  seasons?: number[];
  /** Only in this weather. */
  weathers?: WeatherId[];
  /** Never in this weather. */
  notIn?: WeatherId[];
  hunt?: HuntId;
  /** Greyed out when hurt and locked when young. */
  big?: boolean;
  /** One tap keeps eating it, turn after turn. Big hunts are one turn each. */
  repeat: boolean;
  /** Draws on the place's food stock, as Forage did. */
  stock?: boolean;
  /** A windfall's food: only for two turns after its event, at its place. */
  windfall?: string;
}

const ALL = [0, 1, 2, 3];
const GROW = [0, 1, 2];

export const FOODS: FoodDef[] = [
  // ---- field mouse ----
  { id: 'seeds', species: ['mouse'], label: 'Seeds in the grass', act: 'Gather seeds in the grass', short: 'Seeds', kind: 'staple', cls: 'seed', food: 20, energy: 4, exposure: 'normal',
    note: 'The everyday meal.', sprite: 'seeds', biomes: ['meadow', 'river'], seasons: GROW, repeat: true, stock: true },
  { id: 'seed_heads', species: ['mouse'], label: 'Climb the seed heads', short: 'Seed heads', kind: 'rich', cls: 'seed', food: 30, energy: 6, exposure: 'high',
    note: 'Hawks see you up a stalk.', sprite: 'seedheads', biomes: ['meadow'], seasons: [1, 2], big: true, repeat: true, stock: true },
  { id: 'grubs', species: ['mouse'], label: 'Grubs and beetles', act: 'Dig for grubs and beetles', short: 'Grubs', kind: 'safe', cls: 'grub', food: 15, energy: 3, exposure: 'low',
    note: 'Small, but you stay hidden.', sprite: 'grubs', biomes: ['forest'], places: ['reed_bank'], seasons: [0, 1], repeat: true },
  { id: 'berries_m', species: ['mouse'], label: 'Berries', act: 'Pick berries', short: 'Berries', kind: 'special', cls: 'fruit', food: 26, energy: 5, exposure: 'normal',
    note: 'Foxes work the forest edge.', sprite: 'berries', biomes: ['forest'], seasons: [1, 2], repeat: true, stock: true },
  { id: 'roots', species: ['mouse'], label: 'Gnaw roots and bark', short: 'Roots', kind: 'poor', cls: 'browse', food: 10, energy: 2, exposure: 'low',
    note: 'Always there, even in deep winter.', sprite: 'roots', repeat: true },
  // ---- deer ----
  { id: 'graze_open', species: ['deer'], label: 'Graze in the open', short: 'Grazing', kind: 'staple', cls: 'grass', food: 24, energy: 5, exposure: 'high',
    note: 'Exposed, unless your herd is 6 or more.', sprite: 'grass', biomes: ['meadow', 'highlands'], notIn: ['snow'], repeat: true, stock: true },
  // 2.1.0: a deer at the river had only scraps, all year (his check of every species)
  { id: 'bank_d', species: ['deer'], label: 'Riverbank grass', act: 'Graze the riverbank', short: 'Bank grass', kind: 'safe', cls: 'grass', food: 18, energy: 4, exposure: 'normal',
    note: 'Less food, and the water is close if you must run.', sprite: 'grass', biomes: ['river'], notIn: ['snow'], repeat: true, stock: true },
  { id: 'browse_edge', species: ['deer'], label: 'Browse the wood\'s edge', short: 'Browsing', kind: 'safe', cls: 'browse', food: 18, energy: 4, exposure: 'low',
    note: 'Less food, but the trees hide you.', sprite: 'twigs', biomes: ['forest'], repeat: true, stock: true },
  { id: 'clover_d', species: ['deer'], label: 'Fresh clover and shoots', act: 'Nibble fresh clover and shoots', short: 'Clover', kind: 'rich', cls: 'grass', food: 32, energy: 6, exposure: 'high',
    note: 'Out in the open.', sprite: 'clover', biomes: ['meadow'], seasons: [0, 1], big: true, repeat: true, stock: true },
  { id: 'acorns', species: ['deer'], label: 'Acorns', act: 'Nose out acorns', short: 'Acorns', kind: 'special', cls: 'fruit', food: 30, energy: 5, exposure: 'normal',
    note: 'Autumn only. Health +1.', sprite: 'acorns', biomes: ['forest'], seasons: [2], repeat: true, stock: true },
  { id: 'paw_snow', species: ['deer', 'moose'], label: 'Paw through the snow', short: 'Pawing', kind: 'special', cls: 'grass', food: 16, energy: 8, exposure: 'normal',
    note: 'Hard work, but the grass is under there.', sprite: 'grass', biomes: ['meadow', 'river'], weathers: ['snow'], repeat: true },
  { id: 'twigs_d', species: ['deer'], label: 'Twigs and bark', act: 'Chew twigs and bark', short: 'Twigs', kind: 'poor', cls: 'browse', food: 12, energy: 2, exposure: 'low',
    note: 'Winter fare.', sprite: 'twigs', biomes: ['forest', 'highlands'], seasons: [3], repeat: true },
  // ---- hare ----
  { id: 'graze_dusk', species: ['hare'], label: 'Graze at dusk', short: 'Grazing', kind: 'staple', cls: 'grass', food: 22, energy: 4, exposure: 'normal',
    note: 'Fewer hawks at dusk, more foxes.', sprite: 'grass', biomes: ['meadow', 'river', 'highlands'], notIn: ['snow'], repeat: true, stock: true },
  // 2.1.0: a hare in the woods outside winter, or on snowy grass, had only scraps and droppings (his test note)
  { id: 'leaves_h', species: ['hare'], label: 'Leaves and shoots', act: 'Nibble leaves and shoots', short: 'Shoots', kind: 'safe', cls: 'browse', food: 16, energy: 3, exposure: 'low',
    note: 'Less food, but the trees hide you.', sprite: 'clover', biomes: ['forest'], seasons: [0, 1, 2], repeat: true, stock: true },
  { id: 'dig_snow_h', species: ['hare'], label: 'Dig for grass under the snow', short: 'Digging', kind: 'special', cls: 'grass', food: 14, energy: 7, exposure: 'normal',
    note: 'Hard work, but the grass is under there.', sprite: 'grass', biomes: ['meadow', 'river'], weathers: ['snow'], repeat: true },
  { id: 'clover_h', species: ['hare'], label: 'Clover and herbs', act: 'Nibble clover and herbs', short: 'Clover', kind: 'rich', cls: 'grass', food: 30, energy: 6, exposure: 'high',
    note: 'Hawks see you out there.', sprite: 'clover', biomes: ['meadow'], seasons: [0, 1], big: true, repeat: true, stock: true },
  { id: 'reeat', species: ['hare'], label: 'Eat your droppings', short: 'Droppings', kind: 'poor', cls: 'browse', food: 10, energy: 1, exposure: 'low',
    note: 'Hares really do this, to get more from their food. Once every 3 turns.', sprite: 'pellet', repeat: false },
  { id: 'twigs_h', species: ['hare'], label: 'Strip twigs and bark', short: 'Twigs', kind: 'poor', cls: 'browse', food: 12, energy: 2, exposure: 'low',
    note: 'Winter fare.', sprite: 'twigs', biomes: ['forest', 'highlands'], seasons: [3], repeat: true },
  // ---- moose ----
  { id: 'browse_willow', species: ['moose'], label: 'Browse willow and birch', short: 'Browsing', kind: 'staple', cls: 'browse', food: 26, energy: 5, exposure: 'normal',
    note: 'The everyday meal.', sprite: 'twigs', biomes: ['forest', 'river'], seasons: GROW, repeat: true, stock: true },
  { id: 'wade', species: ['moose'], label: 'Wade for water plants', short: 'Wading', kind: 'rich', cls: 'water', food: 36, energy: 7, exposure: 'low',
    note: 'Costly, but wolves won\'t follow you into the water. Not in the cold.', sprite: 'reeds', biomes: ['river'], seasons: GROW, notIn: ['cold'], repeat: true, stock: true },
  { id: 'graze_m', species: ['moose'], label: 'Graze the meadow', short: 'Grazing', kind: 'poor', cls: 'grass', food: 14, energy: 3, exposure: 'normal',
    note: 'Long legs make grazing slow.', sprite: 'grass', biomes: ['meadow'], notIn: ['snow'], repeat: true, stock: true },
  // 2.1.0: a moose on the hills, or at the river in winter, had only scraps (his check of every species)
  { id: 'shrubs_m', species: ['moose'], label: 'Upland shrubs', act: 'Browse the upland shrubs', short: 'Shrubs', kind: 'safe', cls: 'browse', food: 18, energy: 4, exposure: 'normal',
    note: 'Dwarf willow and heather. Less than the valley gives.', sprite: 'twigs', biomes: ['highlands'], seasons: GROW, repeat: true, stock: true },
  { id: 'bark', species: ['moose'], label: 'Strip bark', short: 'Bark', kind: 'poor', cls: 'browse', food: 18, energy: 6, exposure: 'low',
    note: 'Winter fare.', sprite: 'twigs', biomes: ['forest', 'river', 'highlands'], seasons: [3], repeat: true },
  // ---- wolf ----
  { id: 'pack_deer', species: ['wolf'], label: 'Hunt deer with the pack', short: 'Deer hunt', kind: 'rich', cls: 'hunt', food: 45, energy: 12, exposure: 'normal',
    note: 'A failed hunt can take a kick.', sprite: 'deer', hunt: 'pack', big: true, repeat: false },
  { id: 'test_herd', species: ['wolf'], label: 'Pick off a weak deer', short: 'Weak deer', kind: 'staple', cls: 'hunt', food: 30, energy: 10, exposure: 'normal',
    note: 'A smaller meal, but easier, and no kick.', sprite: 'deer', hunt: 'test', repeat: false },
  { id: 'run_hare', species: ['wolf'], label: 'Run down a hare', short: 'Hare chase', kind: 'special', cls: 'hunt', food: 22, energy: 9, exposure: 'normal',
    note: 'Speed against speed.', sprite: 'hare', hunt: 'hare', biomes: ['meadow', 'highlands'], notIn: ['snow'], repeat: false },
  { id: 'voles_w', species: ['wolf'], label: 'Pounce on voles', short: 'Voles', kind: 'poor', cls: 'hunt', food: 14, energy: 5, exposure: 'normal',
    note: 'Easy, small meals.', sprite: 'vole', hunt: 'voles', repeat: true },
  { id: 'kill_w', species: ['wolf'], label: 'Go back to the kill', short: 'The kill', kind: 'safe', cls: 'carrion', food: 20, energy: 2, exposure: 'low',
    note: 'What is left of your last deer.', sprite: 'kill', hunt: 'kill', repeat: true },
  // ---- tiger ----
  { id: 'stalk_deer', species: ['tiger'], label: 'Stalk deer from cover', short: 'Stalking', kind: 'staple', cls: 'hunt', food: 50, energy: 12, exposure: 'normal',
    note: 'Cover helps you get close.', sprite: 'deer', hunt: 'stalk', repeat: false },
  { id: 'ambush', species: ['tiger'], label: 'Ambush at the water', short: 'Ambush', kind: 'special', cls: 'hunt', food: 45, energy: 10, exposure: 'normal',
    note: 'Deer must come to drink.', sprite: 'deer', hunt: 'ambush', biomes: ['river'], repeat: false },
  { id: 'calf', species: ['tiger'], label: 'Take a moose calf', short: 'Moose calf', kind: 'rich', cls: 'hunt', food: 40, energy: 12, exposure: 'normal',
    note: 'The mother charges: a failed try costs 3 Health.', sprite: 'calf', hunt: 'calf', biomes: ['river', 'forest'], seasons: [0], big: true, repeat: false },
  { id: 'pounce_t', species: ['tiger'], label: 'Pounce on small prey', short: 'Small prey', kind: 'poor', cls: 'hunt', food: 14, energy: 5, exposure: 'normal',
    note: 'Easy, small meals.', sprite: 'vole', hunt: 'voles', repeat: true },
  { id: 'kill_t', species: ['tiger'], label: 'Go back to your kill', short: 'The kill', kind: 'safe', cls: 'carrion', food: 22, energy: 2, exposure: 'low',
    note: 'A rival tiger may smell it too.', sprite: 'kill', hunt: 'kill', repeat: true },
  // ---- hawk ----
  { id: 'dive', species: ['hawk'], label: 'Dive on voles', short: 'Diving', kind: 'staple', cls: 'hunt', food: 20, energy: 6, exposure: 'normal',
    note: 'Open ground helps; cover hides them.', sprite: 'vole', hunt: 'dive', repeat: true },
  { id: 'stoop_hare', species: ['hawk'], label: 'Stoop on a hare', short: 'Stoop', kind: 'rich', cls: 'hunt', food: 40, energy: 12, exposure: 'normal',
    note: 'If it dodges, you land hard.', sprite: 'hare', hunt: 'stoop', biomes: ['meadow', 'highlands'], notIn: ['rain'], big: true, repeat: false },
  { id: 'perch', species: ['hawk'], label: 'Watch from a perch', short: 'Perch watch', kind: 'safe', cls: 'hunt', food: 14, energy: 2, exposure: 'low',
    note: 'Slow but cheap. Fine in the rain.', sprite: 'vole', hunt: 'perch', biomes: ['forest'], repeat: true },
  { id: 'raid_nest', species: ['hawk'], label: 'Raid a songbird nest', short: 'Nest raid', kind: 'special', cls: 'hunt', food: 22, energy: 5, exposure: 'normal',
    note: 'The crows will not like it.', sprite: 'nest', hunt: 'nest', biomes: ['forest'], seasons: [0, 1], repeat: false },
  { id: 'worms', species: ['hawk'], label: 'Worms after the rain', act: 'Pull up worms after the rain', short: 'Worms', kind: 'special', cls: 'grub', food: 12, energy: 3, exposure: 'high',
    note: 'On the ground, where foxes are.', sprite: 'worms', biomes: ['meadow'], weathers: ['rain'], repeat: true },
  // ---- dormouse ----
  { id: 'flowers', species: ['dormouse'], label: 'Flowers and pollen', act: 'Feed on flowers and pollen', short: 'Flowers', kind: 'special', cls: 'fruit', food: 16, energy: 3, exposure: 'low',
    note: 'You feed up in the branches.', sprite: 'flowers', biomes: ['forest', 'meadow'], seasons: [0], repeat: true, stock: true },
  { id: 'caterpillars', species: ['dormouse'], label: 'Caterpillars and insects', act: 'Pick off caterpillars and insects', short: 'Caterpillars', kind: 'safe', cls: 'grub', food: 18, energy: 4, exposure: 'low',
    note: 'Small, but safe.', sprite: 'grubs', biomes: ['forest'], seasons: [0, 1], repeat: true },
  { id: 'berries_dm', species: ['dormouse'], label: 'Berries', act: 'Pick berries', short: 'Berries', kind: 'staple', cls: 'fruit', food: 26, energy: 5, exposure: 'normal',
    note: 'The everyday meal.', sprite: 'berries', biomes: ['forest'], seasons: [1, 2], repeat: true, stock: true },
  { id: 'hazel', species: ['dormouse'], label: 'Hazelnuts', act: 'Crack hazelnuts', short: 'Hazelnuts', kind: 'rich', cls: 'fruit', food: 30, energy: 6, exposure: 'normal',
    note: 'Food past full counts double as Fat.', sprite: 'nuts', biomes: ['forest'], seasons: [2], repeat: true, stock: true },
  // 2.1.0: a dormouse at the river or on the hills had only scraps (his check of every species)
  { id: 'scrub_dm', species: ['dormouse'], label: 'Seeds and insects in the scrub', act: 'Forage the scrub for seeds and insects', short: 'Scrub', kind: 'safe', cls: 'seed', food: 16, energy: 3, exposure: 'normal',
    note: 'Less than the woods give.', sprite: 'seeds', biomes: ['river', 'highlands'], seasons: GROW, repeat: true, stock: true },
  { id: 'ground_seeds', species: ['dormouse'], label: 'Seeds on the ground', act: 'Gather seeds on the ground', short: 'Ground seeds', kind: 'rich', cls: 'seed', food: 22, energy: 4, exposure: 'high',
    note: 'Foxes hunt the ground.', sprite: 'seeds', biomes: ['meadow'], seasons: [1, 2], big: true, repeat: true, stock: true },
  // ---- windfalls: a rich food for two turns at the place where it came ----
  { id: 'wf_seeds', species: ['mouse', 'dormouse'], label: 'A burst of fallen seeds', act: 'Gather the fallen seeds', short: 'Fallen seeds', kind: 'special', cls: 'seed', food: 34, energy: 4, exposure: 'normal',
    note: 'Seeds have fallen. Here for two turns.', sprite: 'seeds', windfall: 'seed_fall', repeat: true },
  { id: 'wf_clover', species: ['deer', 'hare'], label: 'A flush of fresh clover', act: 'Feast on the fresh clover', short: 'Clover flush', kind: 'special', cls: 'grass', food: 36, energy: 4, exposure: 'normal',
    note: 'Here for two turns.', sprite: 'clover', windfall: 'clover_flush', repeat: true },
  { id: 'wf_berries', species: ['mouse', 'deer', 'dormouse', 'moose'], label: 'Bushes heavy with berries', act: 'Strip the berry bushes', short: 'Ripe berries', kind: 'special', cls: 'fruit', food: 32, energy: 5, exposure: 'normal',
    note: 'Here for two turns.', sprite: 'berries', windfall: 'berries', repeat: true },
  { id: 'wf_water', species: ['moose'], label: 'Thick water plants', act: 'Feast on the thick water plants', short: 'Water plants', kind: 'special', cls: 'water', food: 44, energy: 6, exposure: 'low',
    note: 'Here for two turns.', sprite: 'reeds', windfall: 'water_plants', repeat: true },
  { id: 'wf_hazel', species: ['dormouse'], label: 'Hazelnuts falling all around', act: 'Gather the falling hazelnuts', short: 'Fallen hazelnuts', kind: 'special', cls: 'fruit', food: 38, energy: 5, exposure: 'normal',
    note: 'Food past full counts double as Fat. Here for two turns.', sprite: 'nuts', windfall: 'hazelnuts', repeat: true },
  { id: 'wf_voles', species: ['hawk'], label: 'Voles out in the open', act: 'Catch the voles in the open', short: 'Vole boom', kind: 'special', cls: 'hunt', food: 34, energy: 6, exposure: 'normal',
    note: 'An easy dive. Here for two turns.', sprite: 'vole', hunt: 'dive', windfall: 'vole_boom', repeat: true },
];

export const FOOD_BY_ID: Record<string, FoodDef> = Object.fromEntries(FOODS.map((f) => [f.id, f]));

/** What the old one-button actions eat now, so an older call or save still plays (2.1.0). */
export const OLD_EAT: Record<string, Partial<Record<SpeciesId, string>>> = {
  forage: { mouse: 'seeds', deer: 'graze_open', hare: 'graze_dusk', moose: 'browse_willow', dormouse: 'berries_dm' },
  hunt_small: { wolf: 'voles_w', tiger: 'pounce_t', hawk: 'dive' },
  hunt_deer: { wolf: 'pack_deer' },
  stalk: { tiger: 'stalk_deer' },
  stoop: { hawk: 'stoop_hare' },
};

/** The eat button's own word, before it flips to the foods. */
export const EAT_LABEL: Partial<Record<SpeciesId, string>> = {
  mouse: 'Forage', dormouse: 'Forage', deer: 'Graze', hare: 'Graze', moose: 'Browse', wolf: 'Hunt', tiger: 'Hunt', hawk: 'Hunt',
};

/** The option a hungry animal falls back on when nothing else is here (my addition, so a list is never empty). */
export const PICK_AT: FoodDef = {
  id: 'pick_at', species: [], label: 'Make do with scraps', short: 'Scraps', kind: 'poor', cls: 'browse', food: 6, energy: 1, exposure: 'normal',
  note: 'Nothing good grows here. Scraps.', sprite: 'roots', repeat: true, stock: true,
};
/** The same fallback where food is not scarce: a cheap bite, so a full place never offers "scraps" (2.1.0). */
export const QUICK_BITE: FoodDef = { ...PICK_AT, label: 'Take a quick bite', short: 'Quick bite', note: 'A little food for very little Energy.' };
/** When Food is under 15: anything at all, with a risk of sickness. */
export const EAT_ANYTHING: FoodDef = {
  id: 'anything', species: [], label: 'Eat anything', short: 'Anything', kind: 'poor', cls: 'browse', food: 6, energy: 1, exposure: 'normal',
  note: 'You are starving. 1 in 10 makes you sick.', sprite: 'roots', repeat: false,
};

/** The three rest lengths. */
export const REST_TURNS = { nap: 1, rest: 3, deep: 5 } as const;
export type RestKind = keyof typeof REST_TURNS;

/** Each animal's five-turn deep sleep: its name, the cover it needs, and the Food it needs first. */
export const DEEP_SLEEP: Partial<Record<SpeciesId, { label: string; cover: number; food: number }>> = {
  mouse: { label: 'Curl up tight', cover: 3, food: 40 },
  dormouse: { label: 'Long doze', cover: 3, food: 0 },
  hare: { label: 'Lie low in your hollow', cover: 2, food: 40 },
  deer: { label: 'Bed down', cover: 3, food: 40 },
  moose: { label: 'Bed down', cover: 3, food: 40 },
  wolf: { label: 'Sleep off a big meal', cover: 2, food: 70 },
  tiger: { label: 'Sleep off a big meal', cover: 3, food: 70 },
  hawk: { label: 'Roost high', cover: 0, food: 40 },
};
/** Per turn of deep sleep. */
export const DEEP_ENERGY = 40;
export const DEEP_HEAL = 2;
/** The dormouse's long doze burns Fat instead of Food. */
export const DOZE_FAT = 5;
/** Deep sleep makes the caught-resting roll this much worse. */
export const DEEP_WAKE_PENALTY = 20;
