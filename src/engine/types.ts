export type Stat = 'mobility' | 'strength' | 'health' | 'stamina' | 'intelligence' | 'senses';
export const STATS: Stat[] = ['mobility', 'strength', 'health', 'stamina', 'intelligence', 'senses'];
export const STAT_LABEL: Record<Stat, string> = {
  mobility: 'Mobility',
  strength: 'Strength',
  health: 'Health',
  stamina: 'Stamina',
  intelligence: 'Intelligence',
  senses: 'Senses',
};

/**
 * Playable species. Regular: mouse, deer, hare and moose. Predators: wolf, tiger and hawk (1.18, the first that
 * flies). Hidden: mayfly and dormouse, playable once found. Mouse and deer are open from the start; the rest unlock
 * (see finishRun). Since 1.12.
 */
export type SpeciesId = 'mouse' | 'deer' | 'wolf' | 'hare' | 'moose' | 'tiger' | 'mayfly' | 'dormouse' | 'hawk';
export type CodexId = 'mouse' | 'deer' | 'wolf' | 'hawk' | 'fox';
/**
 * Hunters and rivals. hawk, fox and wolf roam the world. rival (a pack-mate), rival_tiger, swallow, trout,
 * rival_hawk and crows don't: they come only with their own events (see AMBIENT in run.ts). Since 1.12 for
 * rival_tiger, swallow and trout; 1.18 for rival_hawk and crows.
 */
export type PredatorId = 'hawk' | 'fox' | 'wolf' | 'tiger' | 'rival' | 'rival_tiger' | 'swallow' | 'trout' | 'rival_hawk' | 'crows' | 'dholes';
export type Biome = 'meadow' | 'forest' | 'river' | 'highlands';
/** The three shared mutations, open to every species. */
export type SharedTraitId = 'zigzag' | 'keen_nose' | 'thick_coat';
/** 2.2.0: each species' own signature mutation, open from its second life as that species. */
export type SignatureId =
  | 'burrow_dash' | 'sentinel' | 'scattered_young' | 'broad_antlers' | 'rally_howl'
  | 'ghost_stripes' | 'razor_talons' | 'early_swarm' | 'round_belly';
export type TraitId = SharedTraitId | SignatureId;
export type Stage = 'juvenile' | 'adult' | 'elder';

export interface Location {
  id: string;
  name: string;
  biome: Biome;
  food: number; // baseline food richness
  cover: number; // 1 (open) .. 5 (dense)
  adj: string[];
  /** Map position, 0 to 100 on both axes. The minimap and any later scene read these. */
  x: number;
  y: number;
  blurb: string;
  harsh?: boolean; // brutal in winter
  sheltered?: boolean; // safe from winter cold
}

export interface SpeciesDef {
  id: SpeciesId;
  name: string;
  emoji: string;
  role: string;
  goal: string;
  difficulty: number; // payout multiplier
  baseStats: Record<Stat, number>;
  caps: Record<Stat, number>;
  maxAge: number;
  adultAt: number;
  elderAt: number;
  drain: { satiety: number; energy: number };
  turnsPerDay: number;
  spawn: Record<string, number>;
  startGp: number;
  unlockText: string;
  /** Which of the four birth times (START_OFFSETS indexes) this species can be born in. All four when missing. Since 1.12. */
  starts?: number[];
  /** Which group it is listed in on the species screen. Since 1.12. */
  group: 'regular' | 'predator' | 'hidden';
}

export interface PredatorDef {
  id: PredatorId;
  name: string;
  senses: number;
  mobility: number;
  strength: number;
  damage: number;
}

export type EventKind = 'threat' | 'windfall' | 'weather' | 'hazard' | 'social' | 'sight' | 'quiet';
export type EventEffect = 'cold' | 'rain' | 'sick' | 'mate' | 'witness' | 'howl' | 'tracks' | 'sun' | 'scent' | 'snack' | 'mist';

export interface EventDef {
  id: string;
  name: string;
  kind: EventKind;
  text: string;
  weight: number;
  species?: SpeciesId[];
  biomes?: Biome[];
  seasons?: number[];
  maxCover?: number;
  minAge?: number;
  pred?: PredatorId;
  effect?: EventEffect;
}

export interface ActiveEvent {
  id: string;
  name: string;
  text: string;
  kind: EventKind;
  pred?: PredatorId;
  warned?: boolean;
  /** The threat came on a Rest turn and the animal woke too late: no running, and worse odds. Since 1.8. */
  caught?: boolean;
  /** Free roam: how many wolves came in this hunt, as drawn on the map. Since Dec 28 2026. */
  pack?: number;
}

export interface BirthRoll {
  seed: number;
  loc: string;
  startOffset: number;
  litter: 'strong' | 'ordinary' | 'weak';
  neighbours: 'quiet' | 'normal' | 'predator';
  lines: string[];
  luck: 'lucky' | 'average' | 'unlucky';
}

export interface World {
  food: Record<string, number>;
  mouse: Record<string, number>;
  deer: Record<string, number>;
  preds: { id: PredatorId; loc: string }[];
}

export interface RunEnd {
  type: 'win' | 'death' | 'old_age';
  cause: string;
  killedBy?: CodexId;
}

export interface Snap {
  hp: number;
  satiety: number;
  energy: number;
  herd: number;
}

/** The young an animal has (1.14): pups, leverets, a tiger's cubs, a mayfly's eggs, a moose's calves, a hawk's chicks (1.18). */
export type YoungKind = 'pups' | 'leverets' | 'cubs' | 'eggs' | 'calves' | 'chicks';

/** One litter (or clutch) in a life, kept for the end screen. Pure record: it never changes play. */
export interface YoungRecord {
  kind: YoungKind;
  /** How many were born (or laid). */
  born: number;
  /** How many grew up: weaned pups and leverets, fledged chicks. Cubs, eggs and calves count as raised once born. */
  raised?: number;
  /** Where, as a place name. */
  place: string;
  /** The turn they were born on, as the top bar counts. */
  turn: number;
  /** 2.6.0: born in a den the player raised them in (a tigress's cubs, a wolf's pups), so grown means hunting. */
  den?: boolean;
  /** 2.6.7: fathered by a male mouse or a jack; the mother raises them. */
  sired?: boolean;
}

export interface TurnReport {
  turn: number;
  action: string;
  /** The id of the action taken (for example "forage" or "bolt"). Missing on reports saved before 1.6 and on the birth report. */
  actionId?: string;
  resolve: string[];
  arrival: string[];
  before: Snap;
  afterAction: Snap;
  afterArrival: Snap;
  threat?: { name: string; pred: PredatorId; outcome: 'safe' | 'hurt' | 'killed' };
  newEvent?: string;
  /** Health lost to the world (cold, wind, starving, sickness) as the turn began. */
  envHits?: EnvHit[];
  /** Every roll made this turn, in order, for the player's log. Missing on reports saved before 1.9. */
  rolls?: RollNote[];
  /** Young born, weaned or laid this turn, for the card that shows them (1.14). */
/** 2.8.0: you grew up this turn (the last turn of your youth ended). */
  grew?: true;
  /** 2.8.0: your action took you into another place this turn. */
  crossed?: true;
    young?: { kind: YoungKind; count: number; place: string; moment: 'born' | 'weaned' | 'laid'; species?: SpeciesId; den?: boolean; sired?: boolean };
  /** 2.1.0: a step toward or away from the goal this turn (a rank won or lost, a herd-mate lost), for the main screen. */
  goal?: { line: string; good: boolean }[];
  /** 2.1.0: the goal's stages as a checklist, shown with a goal moment; `fresh` marks a stage this turn completed. */
  goalSteps?: { label: string; done: boolean; fresh?: boolean }[];
  /** 2.1.0: the food eaten or the rest length taken, by id, and whether the food was a hunt. */
  target?: string;
  hunt?: boolean;
  /**
   * 2.3.1 (his test note): each signature mutation that worked this turn, in order, with what it did, so the screen
   * can show it by name and not only the log. A signature that worked twice in a turn is one entry with two lines.
   */
  sigs?: { id: SignatureId; lines: string[] }[];
}

/** One roll of the dice, as the player's log shows it. */
export interface RollNote {
  /** What was rolled for, for example "Flee", "Event" or "Forage yield". */
  what: string;
  /** The chance of success in percent, or for an event the chance of the one drawn. */
  chance?: number;
  /** The roll: 1 to 100 for contests, 0 to 100 for other draws. */
  roll?: number;
  ok?: boolean;
  /** For contests, "your score vs theirs"; for events, which event was drawn. */
  detail?: string;
}

export interface EnvHit {
  /** Heading label, for example "Cold snap". */
  cause: string;
  /** Short label for the stat chip, for example "cold". */
  chip: string;
  hp: number;
}

/** 2.6.0: the animal's sex, for the species whose lives differ by it (tiger and wolf). */
export type Sex = 'female' | 'male';

/** 2.6.0: where a tiger or wolf is in its family life. */
export type BreedStage = 'home' | 'alone' | 'paired' | 'carrying' | 'ready' | 'den' | 'teach';

export interface BreedState {
  stage: BreedStage;
  /** Turns left while carrying, or nursing turns left at the den. */
  left?: number;
  /** The den, as a place id. */
  loc?: string;
  /** Cubs or pups. */
  young?: number;
  /** Wolf: a male has shared a kill with his mate. */
  shared?: boolean;
  /** Kills made with the young (tigress lessons). */
  hunts?: number;
}

export interface RunState {
  species: SpeciesId;
  /** 2.8.0 groundwork (Phaser preview, step travel on): where you stand in the place's area of hexes, from its
   * middle hex. Missing means the middle. */
  pos?: { q: number; r: number };
  /** 2.6.0: tiger and wolf only. Missing on runs saved before 2.6.0, which play as male. */
  sex?: Sex;
  /** 2.6.0: tiger and wolf family life. */
  breed?: BreedState;
  /** 2.6.0, male tiger: each marked place and the turn its mark was last renewed. */
  marks?: Record<string, number>;
  /** 2.6.0, male tiger: the scent of a tigress in heat, where and for how many more turns. */
  scent?: { loc: string; left: number; rival?: boolean };
  /** 2.6.7, male mouse and jack: the places where he fathered a litter. */
  sired?: string[];
  /** 2.6.10: a stag's hinds held in this rut (kept into winter, gone in spring) */
  hinds?: number;
  /** 2.6.10: a moose cow's calf: carried through winter, then at her side in spring until it is strong */
  calf?: { stage: 'carry' | 'with'; left: number; count: number };
  /** 2.6.11, male hawk: a catch held in his talons, for the nest or himself */
  carrying?: boolean;
  /** 2.6.11, male hawk: turns since he last brought a catch to the nest */
  late?: number;
  rng: number;
  age: number; // completed turns
  turnsTaken: number;
  startOffset: number;
  loc: string;
  stats: Record<Stat, number>;
  traits: TraitId[];
  traitTiers: Record<string, number>;
  traitUsesRun: Record<string, number>;
  hp: number;
  hpMod: number;
  satiety: number;
  energy: number;
  safety: number;
  event: ActiveEvent | null;
  world: World;
  birth: BirthRoll;
  /** The random birth quirk (12% of lives, one stat +1 or -1), as its line. Called mutation up to 2.1.0. */
  birthQuirk: string | null;
  // goal state
  herd: number;
  rank: number;
  standing: number;
  /** 2.1.0: goal stages already shown as done, so each one pops up once a life. */
  goalSeen?: string[];
  /** 2.1.0: a place the wind or a stir in your sleep said danger was at, and the turn it said so. */
  sensed?: { loc: string; age: number };
  cooldown: number;
  nest: { pups: number; turnsLeft: number; loc: string } | null;
  litters: number;
  mateCall: boolean;
  trackBonus: boolean;
  cohesion: boolean;
  // bookkeeping
  famGain: Partial<Record<CodexId, number>>;
  /** Free roam: XP from the day's little goals, added after the multipliers (his call, Dec 28: a sliver). */
  bonusXp?: number;
  famNotes: string[];
  last: string[];
  history: string[];
  ended: RunEnd | null;
  /** Places this animal has stood in. Feeds the minimap fog. Missing on runs saved before 1.0. */
  visited?: string[];
  visibilityTier: number;
  showOdds: boolean;
  report: TurnReport | null;
  /** Scratch list of world damage taken this turn; copied onto the turn report. */
  envHits?: EnvHit[];
  /** 2.3.1: scratch list of the signatures that worked this turn; copied onto the turn report. Never saved. */
  sigHits?: { id: SignatureId; text: string }[];
  /** The name the player gave this animal at birth. Missing on runs saved before 1.4. */
  name?: string;
  /** Turns in a row begun with no Energy left. Each such turn costs that many Health; resting or recovering any Energy sets it back to 0. Missing on runs saved before 1.5. */
  exhaustion?: number;
  /** Rest turns taken this life. A life that ends with none reveals the mayfly. Missing on runs saved before 1.4. */
  rests?: number;
  /** Turns in a row that brought no event. Each one makes an event likelier next turn. Since 1.8. */
  quietStreak?: number;
  /** Which turn rules the run was made under: 2 = six-turn seasons (1.8). Missing on runs saved before 1.8. */
  rules?: number;
  /** 2.8.0: the first life's guided start, while the tour runs: no hunter, hazard or weather spell comes. */
  guided?: boolean;
  /** Meals eaten well past full this life (see GORGE_OVER). Enough of them reveal the dormouse. Since 1.11. */
  gorges?: number;
  /** Tiger: the places marked as its territory, in the order marked. Since 1.12. */
  territory?: string[];
  /** Mayfly: has caught a mate in the swarm. Since 1.12. */
  mated?: boolean;
  /** Dormouse: fat stored for the winter sleep, 0 to 100. Food eaten past full goes here. Since 1.12. */
  fat?: number;
  /** Hawk: up in the sky after soaring. The next turn's view is wide, the next dive is better aimed, and nothing on
   *  the ground can reach you until you come down. Since 1.18. */
  aloft?: boolean;
  /** 2.1.0: a weather spell (rain, mist, cold, snow) and the turns it has left. Without one, the season's default. */
  weather?: { kind: 'rain' | 'mist' | 'cold' | 'snow'; turns: number };
  /** 2.1.0: a windfall's food, at its place, for the turns it has left. */
  windfall?: { id: string; loc: string; turns: number };
  /** 2.1.0: the food picked last, kept on the main buttons as "again". */
  lastFood?: string;
  /** 2.1.0: deep sleep under way, with the turns it has left. */
  sleep?: { left: number };
  /** 2.1.0: woken suddenly: Mobility and Senses -1 for the next turn. */
  groggy?: boolean;
  /** 2.1.0, wolf and tiger: a big kill to come back to, where and for how many more turns. */
  kill?: { loc: string; left: number };
  /** 2.1.0, hare: the turn it last re-ate in its form. */
  reeat?: number;
  /** 2.1.0, hawk: raided a songbird nest this turn, so crows are likelier. */
  raided?: boolean;
  /** 2.2.0, Burrow Dash: down a burrow after a bolt that worked, so no hunter finds you next turn. */
  burrowed?: boolean;
  /** 2.2.0, Rally Howl: the pack answered, so a pack-mate joins the next deer hunt with the pack. */
  rallied?: boolean;
  /** Every litter of the life, for the end screen (1.14). Only a record: play never reads it. */
  young?: YoungRecord[];
  /** While a turn is played: the young born, weaned or laid, moved onto the turn's report. Never saved. */
  youngNote?: TurnReport['young'];
}

export interface Perk {
  level: number;
  name: string;
  text: string;
}

export type TipId = 'first_turn' | 'meter_low' | 'predator' | 'flashcard' | 'travel' | 'hurt' | 'season' | 'shortcut' | 'nest' | 'feed';

/** Everything the tutorial remembers. Lives on the account, so it carries across lives and species. */
export interface TutorialState {
  introSeen: boolean;
  tipsOff: boolean;
  tipsSeen: Record<TipId, boolean>;
  coached: boolean;
  /**
   * Events met at least once, by event id, each with its text as it first read. The first time an event happens its
   * whole text shows; after that it is one line, and the field guide keeps the text to reread. Since 1.15.
   */
  eventsSeen: Record<string, string>;
  /** The unlock hints on the species screen are open. One step to reveal them all, meant to be a rewarded unlock later. Since 1.15. */
  unlockHints: boolean;
  /** The first-play tour of the Play screen (1.16) has been seen or skipped. */
  tourSeen: boolean;
  /** The free-roam tour (2.10.2, his ask: every player's first free-roam life) has been seen or skipped. */
  roamTourSeen?: boolean;
  /** the practice clearing before the first free-roam life (his note, Dec 29), seen or skipped */
  roamPracticeSeen?: boolean;
}

export interface Settings {
  /** Show the action buttons as one column instead of the two-column grid. */
  actionList: boolean;
  /** Show the original emoji scene instead of the pixel scene. */
  classicScene: boolean;
  /** Play sound effects (taps, actions, results, big moments). */
  sound: boolean;
  /** Play the menu music and the background sound of each place. */
  music: boolean;
  /** Count plays anonymously (1.16). Off sends nothing. */
  shareStats: boolean;
  /** 2.4.0: buzz the phone when a hunter's ambush or dive hits you (Android and the store apps). */
  vibration: boolean;
  /** 2.4.0: show hunts, weather and flashes at their end without moving. The phone's own setting does the same. */
  reduceMotion: boolean;
}

export interface Account {
  /** Save schema version. See SAVE_VERSION in meta.ts. */
  version: number;
  xp: number;
  level: number;
  lives: number;
  unlocked: Record<SpeciesId, boolean>;
  hiddenFound: Record<HiddenId, boolean>;
  /** Lives that ended in death before adulthood, any species. Kept as a record; since 1.4 it reveals nothing. */
  youthDeaths: number;
  settings: Settings;
  codex: Record<CodexId, number>;
  mastery: Record<SpeciesId, number>;
  gp: Record<SpeciesId, number>;
  wins: Record<SpeciesId, number>;
  /** 2.2.0 (save 8): lives played as each species, however they ended. The second opens its signature. */
  livesAs: Record<SpeciesId, number>;
  traitUses: Record<TraitId, number>;
  tutorial: TutorialState;
}

export interface Action {
  id: string;
  label: string;
  hint?: string;
  disabled?: string;
  /** Places this action can go to. note is a short word on the place, such as whether a mouse can nest there (since 1.10). */
  targets?: { id: string; label: string; note?: string }[];
  /** One tap keeps this action going turn after turn (Rest, Forage, Graze, Hunt small prey, Nurse until weaned). Since 1.8; one tap since 2.0. */
  repeat?: { label: string; hint: string };
  /** 2.1.0: the eat button flips to these foods (target = the food's id). */
  foods?: FoodOption[];
  /** 2.1.0: the Rest button flips to these lengths (target = nap, rest or deep). */
  rests?: RestOption[];
  /** 2.1.0: the target this button plays, such as the last food picked for "Seeds again". */
  target?: string;
  /** 2.1.0: a line that heads the flipped menu, such as "You are full". */
  menuNote?: string;
}

/** One food on the eat menu (2.1.0). */
export interface FoodOption {
  id: string;
  label: string;
  /** About how much Food it gives here and now. */
  food: number;
  /** What it costs in Energy here and now. */
  energy: number;
  exposure: 'low' | 'normal' | 'high';
  /** Its catch, in one line. */
  note: string;
  /** Your chance, in percent, when it is a hunt and odds are shown. */
  odds?: number;
  disabled?: string;
  /** One tap keeps eating it. */
  repeat: boolean;
  /** The last food you picked. */
  again?: boolean;
  /** Its drawing in the scene. */
  sprite: string;
  kind: 'staple' | 'rich' | 'safe' | 'poor' | 'special';
}

/** One rest length on the Rest menu (2.1.0). */
export interface RestOption {
  /** one and all: 2.8.0's board, where Nurse asks one turn or until weaned (his four-button pick, Dec 22) */
  id: 'nap' | 'rest' | 'deep' | 'one' | 'all';
  label: string;
  turns: number;
  hint: string;
  disabled?: string;
}

export interface Neighbour {
  id: string;
  name: string;
  danger?: 'calm' | 'wary' | 'dangerous';
  food?: string;
  prey?: string;
  predators?: string[];
}

export interface MapNode {
  id: string;
  name: string;
  biome: Biome;
  x: number;
  y: number;
  here: boolean;
  /** One step away, so it can be travelled to. */
  adjacent: boolean;
  /** False while the place is still fog: never visited and out of sight. */
  known: boolean;
  /** The place this species' goal points at (the Glen for deer). */
  goal: boolean;
  danger?: 'calm' | 'wary' | 'dangerous';
  /** Deadly to stand in this season (winter on harsh ground). */
  exposed: boolean;
  /** A mouse can nest here: the place has cover (since 1.10). */
  nest?: boolean;
  /**
   * 2.3.0: how much there is to eat, 0 (scant or none) to 3 (rich). Set only where the game already tells you:
   * here, and next door from Sight 2. Hunters and the hawk count prey, everyone else counts plants.
   */
  food?: number;
  foodKind?: 'plants' | 'prey';
}

export interface RunView {
  locName: string;
  biome: Biome;
  blurb: string;
  seasonName: string;
  turn: number;
  maxTurns: number;
  stage: Stage;
  /** The name the player gave this animal, if any. */
  name?: string;
  hp: number;
  maxHp: number;
  /** Turns in a row begun with no Energy. The next such turn costs one more Health than this. */
  exhaustion: number;
  satiety: number;
  energy: number;
  safety: number;
  stats: Record<Stat, number>;
  event: ActiveEvent | null;
  actions: Action[];
  neighbours: Neighbour[];
  tier: number;
  herd?: number;
  rank?: number;
  standing?: number;
  nest?: { pups: number; turnsLeft: number } | null;
  litters?: number;
  /** Dormouse: fat stored for the winter sleep (since 1.12). */
  fat?: number;
  /** Tiger: places marked as territory (since 1.12). */
  territory?: number;
  foodHere: string;
  /** 2.1.0: the weather now, for the chip in the top bar. turns is set while a spell lasts. */
  weather: { id: string; name: string; icon: string; line: string; turns?: number };
  goalLine: string;
  /** The goal as a short counter for the top bar, such as "Litters 1/2". */
  goalShort: string;
  /** 2.1.0: a season-timed goal with little time left; the chip shows the time, in amber. */
  goalTight?: true;
  /** season: 0 spring to 3 winter, so the map can wear the season's colours. */
  map: { nodes: MapNode[]; paths: [string, string][]; season: number };
}

export interface PayoutBreakdown {
  survival: number;
  goal: number;
  feats: number;
  discoveries: number;
  endingMult: number;
  difficulty: number;
  xp: number;
  gpGain: number;
  /** 2.2.4: Gene Points earned past the species' cap, and so lost. */
  gpLost?: number;
  /** Free roam: XP from little goals. */
  little?: number;
}

/** Species that are found rather than unlocked. */
export type HiddenId = 'mayfly' | 'dormouse';

export interface DebriefReport {
  species: SpeciesId;
  /** The animal's name, if it was given one. */
  name?: string;
  end: RunEnd;
  turns: number;
  payout: PayoutBreakdown;
  levelBefore: number;
  levelAfter: number;
  newPerks: Perk[];
  famChanges: { id: CodexId; before: number; after: number; gained: number }[];
  masteryBefore: number;
  masteryAfter: number;
  unlocks: string[];
  traitTierUps: string[];
  notes: string[];
  /** Playable species unlocked by this run, with the condition that triggered it. */
  newSpecies?: { id: SpeciesId; condition: string }[];
  /** 2.2.0: the species' signature mutation, when this life was the first as it and opened it. */
  signatureOpened?: SignatureId;
  /** Hidden species this run revealed for the first time. The UI celebrates each one. */
  hiddenSpecies?: HiddenId[];
  /** One-off coaching after the first death. */
  coaching?: Coaching;
  /** The litters of the life, when it had any (1.14). */
  young?: YoungRecord[];
}

export interface Coaching {
  /** What ended the life, one line. */
  ended: string;
  /** One suggestion tied to the cause. */
  suggestion: string;
  /** Which stats to think about with the Gene Points on the next prep screen. */
  spend: string;
}
