import { EVENTS, LEVEL_XP, MASTERY_STEPS, PERKS, SEASON_LEN, SIGNATURE_OF, SPECIES, TRAITS, levelForXp } from './data';
import { GORGES_FOR_DORMOUSE, progressOf, stageOf } from './run';
import { coachingFor } from './tutorial';
import { STATS } from './types';
import type {
  Account, CodexId, DebriefReport, HiddenId, PayoutBreakdown, RunState, SignatureId, SpeciesId, TipId, TraitId, TutorialState,
} from './types';
import { sexOf, traitName, traitText } from './sexes';

void LEVEL_XP;

/**
 * 2.2.4: the most Gene Points a species can hold: half of what raising every stat to its cap costs, rounded up
 * (6 for most species, 5 for the mayfly). Points earned past it are lost, so no number of saved-up lives can buy
 * a life with every stat at its cap. Lowering a stat still refunds a point, so the trade-offs stay.
 */
export function gpCapOf(species: SpeciesId): number {
  const d = SPECIES[species];
  return Math.ceil(STATS.reduce((a, s) => a + d.caps[s] - d.baseStats[s], 0) / 2);
}

/** Every species' Gene Points held to its cap (a save from before 2.2.4 may hold more). */
export function capGp(gp: Record<SpeciesId, number>): Record<SpeciesId, number> {
  const out = { ...gp };
  for (const id of Object.keys(out) as SpeciesId[]) if (SPECIES[id]) out[id] = Math.min(out[id], gpCapOf(id));
  return out;
}

export const CODEX_IDS: CodexId[] = ['mouse', 'deer', 'wolf', 'hawk', 'fox'];

/**
 * Save schema version. Bump it when the shape of Account changes and teach normalizeAccount the step.
 * 1: up to v0.7.0. 2: v1.0.0 (youthDeaths, settings). 3: v1.1.0 (settings.classicScene).
 * 4: v1.6.0 (settings.sound, settings.music; both start on).
 * 5: v1.12.0 (five new species in unlocked, mastery, gp and wins; a found hidden species is playable).
 * 6: v1.16.0 (tutorial.tourSeen: a save that has played a life skips the tour; settings.shareStats starts on).
 * 7: v1.18.0 (the hawk in unlocked, mastery, gp and wins; a save whose Hawk codex entry is already full gets it).
 * 8: v2.2.0 (livesAs, lives per species; a species with mastery above 0 counts as played once, so its signature
 *    mutation is open straight away. traitUses gains the nine signatures).
 */
export const SAVE_VERSION = 8;

const zeroes = () => ({ mouse: 0, deer: 0, wolf: 0, hare: 0, moose: 0, tiger: 0, mayfly: 0, dormouse: 0, hawk: 0 });

export function createAccount(): Account {
  return {
    version: SAVE_VERSION, xp: 0, level: 1, lives: 0,
    unlocked: { mouse: true, deer: true, wolf: false, hare: false, moose: false, tiger: false, mayfly: false, dormouse: false, hawk: false },
    hiddenFound: { mayfly: false, dormouse: false },
    youthDeaths: 0,
    settings: { actionList: false, classicScene: false, sound: true, music: true, shareStats: true, vibration: true, reduceMotion: false },
    codex: { mouse: 0, deer: 0, wolf: 0, hawk: 0, fox: 0 },
    mastery: zeroes(),
    gp: { ...zeroes(), mouse: SPECIES.mouse.startGp, deer: SPECIES.deer.startGp },
    wins: zeroes(),
    livesAs: zeroes(),
    traitUses: Object.fromEntries(Object.keys(TRAITS).map((t) => [t, 0])) as Record<TraitId, number>,
    tutorial: createTutorial(),
  };
}

export const TIP_IDS: TipId[] = ['first_turn', 'meter_low', 'predator', 'flashcard', 'travel', 'hurt', 'season', 'shortcut', 'nest', 'feed'];

export function createTutorial(): TutorialState {
  return {
    introSeen: false, tipsOff: false, coached: false, eventsSeen: {}, unlockHints: false, tourSeen: false,
    tipsSeen: Object.fromEntries(TIP_IDS.map((t) => [t, false])) as Record<TipId, boolean>,
  };
}

const num = (v: unknown, d: number, lo = 0, hi = Number.MAX_SAFE_INTEGER): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;

/** Merge a saved record of numbers over the defaults, dropping keys the game no longer has and bad values. */
function nums<K extends string>(base: Record<K, number>, saved: any, hi?: number): Record<K, number> {
  const out = { ...base };
  if (saved && typeof saved === 'object') {
    for (const k of Object.keys(base) as K[]) out[k] = num(saved[k], base[k], 0, hi);
  }
  return out;
}
function flags<K extends string>(base: Record<K, boolean>, saved: any): Record<K, boolean> {
  const out = { ...base };
  if (saved && typeof saved === 'object') {
    for (const k of Object.keys(base) as K[]) if (typeof saved[k] === 'boolean') out[k] = saved[k];
  }
  return out;
}

/**
 * Bring a saved account up to date, whatever build wrote it. Missing fields get defaults, unknown fields are
 * dropped, and damaged values fall back to defaults instead of crashing the game later. A save from before the
 * tutorial existed that has already played a life skips the intro and the first-death coaching.
 */
/** 2.6.17: a random first life opens its species, so Live again and the species screen work after it. It gets the
 * species' starting Gene Points, as an unlock does. The species' own unlock (a mouse win for the hare, a deer win
 * for the wolf) then has nothing left to open. */
export function openForFirstLife(account: Account, id: SpeciesId): Account {
  if (account.unlocked[id]) return account;
  return {
    ...account,
    unlocked: { ...account.unlocked, [id]: true },
    gp: { ...account.gp, [id]: Math.min(gpCapOf(id), account.gp[id] + SPECIES[id].startGp) },
  };
}

export function normalizeAccount(raw: any): Account {
  const base = createAccount();
  if (!raw || typeof raw !== 'object') return base;
  const t = createTutorial();
  const saved = raw.tutorial && typeof raw.tutorial === 'object' ? raw.tutorial : null;
  const lives = Math.floor(num(raw.lives, 0));
  if (!saved && lives > 0) { t.introSeen = true; t.coached = true; }
  const xp = Math.floor(num(raw.xp, 0));
  const unlocked = flags(base.unlocked, raw.unlocked);
  unlocked.mouse = true;
  unlocked.deer = true;
  const hiddenFound = flags(base.hiddenFound, raw.hiddenFound);
  const gp = nums(base.gp, raw.gp);
  // a hidden species once found is playable (1.12); a save from before then gets its starting points too
  for (const h of ['mayfly', 'dormouse'] as const) {
    if (hiddenFound[h] && !unlocked[h]) { unlocked[h] = true; if (!(raw.gp && typeof raw.gp[h] === 'number')) gp[h] = SPECIES[h].startGp; }
  }
  const wins = nums(base.wins, raw.wins);
  const mastery = nums(base.mastery, raw.mastery);
  // a save from before 1.12 that already met an unlock gets the species straight away
  if (num(raw.version, 0) < 5) {
    const early: [SpeciesId, boolean][] = [
      ['hare', wins.mouse >= 1], ['moose', mastery.deer >= MASTERY_STEPS[2]], ['tiger', wins.wolf >= 1],
    ];
    for (const [id, ok] of early) if (ok && !unlocked[id]) { unlocked[id] = true; gp[id] = Math.max(gp[id], SPECIES[id].startGp); }
  }
  // 2.2.0: lives per species. A save from before then counts each species it has played (mastery above 0) once,
  // so a returning player finds those signatures open straight away.
  const livesAs = nums(base.livesAs, raw.livesAs);
  if (!(raw.livesAs && typeof raw.livesAs === 'object')) {
    for (const id of Object.keys(livesAs) as SpeciesId[]) livesAs[id] = mastery[id] > 0 ? 1 : 0;
  }
  // 1.18: the hawk opens when its codex entry is full, so a save that already filled it gets it straight away
  if (num(raw.codex?.hawk, 0) >= 100 && !unlocked.hawk) { unlocked.hawk = true; gp.hawk = Math.max(gp.hawk, SPECIES.hawk.startGp); }
  return {
    version: SAVE_VERSION,
    xp, level: levelForXp(xp), lives,
    unlocked,
    hiddenFound,
    youthDeaths: Math.floor(num(raw.youthDeaths, 0)),
    settings: flags(base.settings, raw.settings),
    codex: nums(base.codex, raw.codex, 100),
    mastery,
    gp: capGp(gp),
    wins,
    livesAs,
    traitUses: nums(base.traitUses, raw.traitUses),
    tutorial: {
      introSeen: typeof saved?.introSeen === 'boolean' ? saved.introSeen : t.introSeen,
      tipsOff: typeof saved?.tipsOff === 'boolean' ? saved.tipsOff : t.tipsOff,
      coached: typeof saved?.coached === 'boolean' ? saved.coached : t.coached,
      tipsSeen: flags(t.tipsSeen, saved?.tipsSeen),
      eventsSeen: seenEvents(saved?.eventsSeen),
      unlockHints: saved?.unlockHints === true,
      // a player who has already lived a life knows the Play screen; Settings can still show the tour
      tourSeen: typeof saved?.tourSeen === 'boolean' ? saved.tourSeen : lives > 0,
    },
  };
}

const EVENT_IDS = new Set(EVENTS.map((e) => e.id));

/** Keep only known event ids, each with a short string of text. */
function seenEvents(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (EVENT_IDS.has(k) && typeof v === 'string') out[k] = v.slice(0, 400);
  }
  return out;
}

export function masteryLevel(xp: number): number {
  let l = 0;
  for (let i = 1; i < MASTERY_STEPS.length; i++) if (xp >= MASTERY_STEPS[i]) l = i;
  return l;
}

export function wolfUnlockProgress(a: Account): { fam: number; deerWins: number } {
  return { fam: a.codex.wolf, deerWins: a.wins.deer };
}

export function computePayout(run: RunState, newDiscoveries: number): PayoutBreakdown {
  const def = SPECIES[run.species];
  const end = run.ended!;
  // Survival is counted in pre-1.8 turns (eight to a season), so shorter lives earn the same XP for the same share of a year.
  const survival = Math.round((run.age * 8) / SEASON_LEN);
  const progress = progressOf(run);
  const goal = Math.round(40 * progress);
  const speed = 1 - run.age / def.maxAge;
  const feats = end.type === 'win' ? Math.round(30 * (0.5 + 0.5 * speed)) : 0;
  const discoveries = 10 * newDiscoveries;
  const endingMult = end.type === 'win' ? 2 : end.type === 'old_age' ? 1.2 : 1;
  const difficulty = def.difficulty;
  const xp = Math.round((survival + goal + feats + discoveries) * endingMult * difficulty);
  const gpGain = 2 + (end.type === 'win' ? 3 : 0);
  return { survival, goal, feats, discoveries, endingMult, difficulty, xp, gpGain };
}

/** Apply a finished run to the account and build the debrief. */
export function finishRun(account: Account, run: RunState): { account: Account; report: DebriefReport } {
  if (!run.ended) throw new Error('Run is not finished.');
  const acc: Account = structuredClone(account);
  const species = run.species;
  const end = run.ended;
  const notes: string[] = [];
  const unlocks: string[] = [];
  const newSpecies: NonNullable<DebriefReport['newSpecies']> = [];
  const traitTierUps: string[] = [];

  // killed-by familiarity (the lowest gain)
  const gains: Partial<Record<CodexId, number>> = { ...run.famGain };
  if (end.type === 'death' && end.killedBy) {
    const cur = gains[end.killedBy] ?? 0;
    const add = Math.min(2, 40 - cur);
    if (add > 0) {
      gains[end.killedBy] = cur + add;
      notes.push(`${end.killedBy === 'wolf' ? 'Wolf' : end.killedBy === 'hawk' ? 'Hawk' : 'Fox'} familiarity +${add} (killed by it, the smallest gain).`);
    }
  }

  const famChanges: DebriefReport['famChanges'] = [];
  let newEntries = 0;
  for (const id of CODEX_IDS) {
    const g = gains[id] ?? 0;
    if (g <= 0) continue;
    const before = acc.codex[id];
    const after = Math.min(100, before + g);
    if (before === 0 && after > 0) newEntries++;
    acc.codex[id] = after;
    famChanges.push({ id, before, after, gained: after - before });
  }

  // mastery
  const masteryBefore = acc.mastery[species];
  acc.mastery[species] += run.age + (end.type === 'win' ? 15 : 0);
  const masteryAfter = acc.mastery[species];
  const lvlUps = Math.max(0, masteryLevel(masteryAfter) - masteryLevel(masteryBefore));

  const payout = computePayout(run, newEntries + lvlUps);
  const levelBefore = acc.level;
  acc.xp += payout.xp;
  acc.level = levelForXp(acc.xp);
  const newPerks = PERKS.filter((p) => p.level > levelBefore && p.level <= acc.level);

  const gpBefore = acc.gp[species];
  acc.gp[species] = Math.min(gpCapOf(species), gpBefore + payout.gpGain);
  const gpLost = payout.gpGain - Math.max(0, acc.gp[species] - gpBefore);
  if (gpLost > 0) {
    payout.gpGain -= gpLost;
    payout.gpLost = gpLost;
    notes.push(`${SPECIES[species].name} Gene Points are full at ${gpCapOf(species)}, so ${gpLost} ${gpLost === 1 ? 'was' : 'were'} lost. Spend some on your next life.`);
  }
  acc.lives++;
  // 2.2.0: the first life as a species, however it ended, opens its signature mutation for the next one
  const sigWasOpen = signatureOpen(acc, species);
  acc.livesAs[species]++;
  const signatureOpened = !sigWasOpen && signatureOpen(acc, species) ? SIGNATURE_OF[species] : undefined;
  if (end.type === 'win') acc.wins[species]++;

  // trait use and tiers
  for (const t of Object.keys(run.traitUsesRun) as TraitId[]) {
    const before = acc.traitUses[t];
    acc.traitUses[t] += run.traitUsesRun[t];
    const need = tier2UsesOf(t);
    if (before < need && acc.traitUses[t] >= need) {
      traitTierUps.push(`${traitName(t, sexOf(run))} has awakened (Tier II). ${traitText(t, sexOf(run)).tier2}`);
    }
  }

  // unlocks
  if (!acc.unlocked.wolf && (acc.codex.wolf >= 100 || acc.wins.deer >= 1)) {
    acc.unlocked.wolf = true;
    acc.gp.wolf = Math.min(gpCapOf('wolf'), acc.gp.wolf + SPECIES.wolf.startGp);
    const byCodex = acc.codex.wolf >= 100;
    unlocks.push(byCodex ? 'Wolf unlocked: you know them well enough to become one.' : 'Wolf unlocked: the herd survived, and the hunters are next.');
    newSpecies.push({
      id: 'wolf',
      condition: byCodex ? 'You filled the Wolf entry in your codex.' : 'You won a run as a deer.',
    });
  }
  // 1.12: the new regular species and the tiger each open from a life with another species
  const unlockNew = (id: SpeciesId, ok: boolean, line: string, condition: string) => {
    if (acc.unlocked[id] || !ok) return;
    acc.unlocked[id] = true;
    acc.gp[id] = Math.min(gpCapOf(id), acc.gp[id] + SPECIES[id].startGp);
    unlocks.push(line);
    newSpecies.push({ id, condition });
  };
  unlockNew('hare', acc.wins.mouse >= 1, 'Hare unlocked: a faster life in the open meadow.', 'You won a run as a mouse.');
  unlockNew('moose', acc.mastery.deer >= MASTERY_STEPS[2], 'Moose unlocked: the biggest browser in the forest.', 'You reached Deer mastery level 2.');
  unlockNew('tiger', acc.wins.wolf >= 1, 'Tiger unlocked: a hunter that lives alone.', 'You won a run as a wolf.');
  unlockNew('hawk', acc.codex.hawk >= 100, 'Hawk unlocked: you have watched them long enough to fly.', 'You filled the Hawk entry in your codex.');
  // still counted, as a record of lives cut short
  if (end.type === 'death' && stageOf(run) === 'juvenile') acc.youthDeaths++;
  // the mayfly: a whole life, however it ends, without a single Rest turn
  const hiddenSpecies: HiddenId[] = [];
  if (!acc.hiddenFound.mayfly && run.rests === 0) {
    acc.hiddenFound.mayfly = true;
    hiddenSpecies.push('mayfly');
    acc.unlocked.mayfly = true;
    acc.gp.mayfly = Math.min(gpCapOf('mayfly'), acc.gp.mayfly + SPECIES.mayfly.startGp);
    unlocks.push('You never rested once. Your restlessness yields rewards. Something with no time to rest stirs in the margins of the codex. A mayfly lives a single day. It awaits you on the species screen.');
  }
  // the dormouse: a glutton's reward, for eating well past full again and again in one life (see eat() in run.ts)
  if (!acc.hiddenFound.dormouse && (run.gorges ?? 0) >= GORGES_FOR_DORMOUSE) {
    acc.hiddenFound.dormouse = true;
    hiddenSpecies.push('dormouse');
    acc.unlocked.dormouse = true;
    acc.gp.dormouse = Math.min(gpCapOf('dormouse'), acc.gp.dormouse + SPECIES.dormouse.startGp);
    unlocks.push('You kept eating long after you were full. Your gluttony yields rewards. Something round stirs in the margins of the codex. A dormouse eats until it is plump, then sleeps the winter away. It awaits you on the species screen.');
  }

  // the first death gets one coaching card, once
  let coaching: DebriefReport['coaching'];
  if (end.type === 'death' && !acc.tutorial.coached) {
    coaching = coachingFor(run);
    acc.tutorial.coached = true;
  }

  const report: DebriefReport = {
    species, name: run.name, end, turns: run.age, payout, levelBefore, levelAfter: acc.level, newPerks, famChanges,
    masteryBefore, masteryAfter, unlocks, traitTierUps, notes, newSpecies, coaching,
    ...(signatureOpened ? { signatureOpened } : {}),
    ...(hiddenSpecies.length ? { hiddenSpecies } : {}),
    ...(run.young?.length ? { young: run.young.map((y) => ({ ...y })) } : {}),
  };
  return { account: acc, report };
}

/** For the dev and test copies only (never called on the live game, see TEST_OPEN_ALL in src/ui/stage.ts): opens
 *  every species, the hidden two as found, each with at least its starting Gene Points. Wins, mastery and the codex
 *  stay as they were, so the unlock meters and records still show real play. */
export function openAllSpecies(a: Account): Account {
  const unlocked = { ...a.unlocked };
  const gp = { ...a.gp };
  for (const id of Object.keys(SPECIES) as SpeciesId[]) {
    unlocked[id] = true;
    gp[id] = Math.max(gp[id] ?? 0, SPECIES[id].startGp);
  }
  // 2.2.0: signatures stay as they are, so the test copy still shows the locked card and the unlock on a life summary
  return { ...a, unlocked, gp, hiddenFound: { ...a.hiddenFound, mayfly: true, dormouse: true } };
}

/** For the dev and test copies only: every signature mutation open, as if each species had been played once. */
export function openAllSignatures(a: Account): Account {
  const livesAs = { ...a.livesAs };
  for (const id of Object.keys(SPECIES) as SpeciesId[]) livesAs[id] = Math.max(1, livesAs[id] ?? 0);
  return { ...a, livesAs };
}

/** For the dev and test copies only: every signature locked again (lives per species back to 0), so the locked card
 *  and the "New:" card on the next life summary can be seen again. Wins, mastery and mutation uses stay. */
export function lockAllSignatures(a: Account): Account {
  const livesAs = { ...a.livesAs };
  for (const id of Object.keys(SPECIES) as SpeciesId[]) livesAs[id] = 0;
  return { ...a, livesAs };
}

/** 2.2.0: uses (counted across lives) that awaken a mutation's Tier II. */
export function tier2UsesOf(t: TraitId): number {
  return TRAITS[t]?.tier2Uses ?? 10;
}

/** 2.2.0: a species' signature mutation is open from the second life as it. */
export function signatureOpen(a: Account, species: SpeciesId): boolean {
  return (a.livesAs?.[species] ?? 0) >= 1;
}

/** 2.2.0: the mutations a species can carry: its signature first (open or not), then the shared three. */
export function mutationsFor(species: SpeciesId): TraitId[] {
  return [SIGNATURE_OF[species], 'zigzag', 'keen_nose', 'thick_coat'];
}

/** Whether this mutation may go into a life as this species right now. */
export function canCarry(a: Account, species: SpeciesId, t: TraitId): boolean {
  const def = TRAITS[t];
  if (!def) return false;
  if (!def.species) return true;
  return def.species === species && signatureOpen(a, species);
}

export function signatureOf(species: SpeciesId): SignatureId {
  return SIGNATURE_OF[species];
}

export function speciesUnlockStatus(a: Account, id: SpeciesId): string {
  if (a.unlocked[id]) return 'Unlocked';
  if (id === 'wolf') return 'Gain familiarity with wolves, or win as a deer';
  if (id === 'hare') return 'Win as a mouse';
  if (id === 'moose') return 'Needs deer mastery level 2';
  if (id === 'tiger') return 'Win as a wolf';
  if (id === 'hawk') return 'Gain familiarity with hawks';
  if (id === 'mayfly' || id === 'dormouse') return 'Hidden';
  return 'Locked';
}
