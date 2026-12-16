// Every sound effect in the game, as data. Nothing here touches the browser, so the tests can check the list.
// The sounds are made by the Web Audio synth in audio.ts: no audio files, no licences, nothing to download.

export type Wave = 'square' | 'triangle' | 'sawtooth' | 'sine' | 'noise';

/** One voice of a sound. Times are seconds from the start of the sound. */
export interface Voice {
  wave: Wave;
  /** Start time within the sound. */
  at?: number;
  dur: number;
  /** Peak volume, 0 to 1. Kept low: several voices can overlap. */
  vol: number;
  /** Frequency path in Hz, spread evenly over the voice. One value holds steady. Ignored for noise unless filtered. */
  f?: number[];
  /** Seconds to reach full volume. */
  attack?: number;
  /** A filter on the voice: type and a cutoff path in Hz, spread like f. */
  filter?: { type: BiquadFilterType; f: number[]; q?: number };
}

export type SfxId =
  | 'tap' | 'born'
  | 'eat' | 'hunt' | 'rest' | 'step' | 'nurse' | 'nest' | 'howl' | 'clash' | 'hide' | 'dash' | 'call' | 'yield'
  | 'escape' | 'hurt' | 'weaned' | 'rankup' | 'season' | 'grow' | 'warning'
  | 'threat_hawk' | 'threat_fox' | 'threat_wolf' | 'threat_rival' | 'threat_rival_tiger' | 'threat_swallow' | 'threat_trout'
  | 'windfall' | 'rain' | 'wind' | 'sick' | 'matecall' | 'distanthowl'
  | 'death' | 'victory' | 'oldage' | 'levelup' | 'unlock' | 'mayfly'
  | 'whoosh' | 'interrupt' | 'notice'
  // 2.3.0: each kind of named food sounds like itself
  | 'eat_crunch' | 'eat_munch' | 'eat_squish' | 'eat_squirm' | 'eat_splash' | 'eat_tear'
  // 2.3.1: a signature mutation that just worked
  | 'sig'
  // 2.4.0: a sound for every moment (the plan's tables). Ground under your feet, groups, hunts, family, rest, weather
  | 'step_meadow' | 'step_forest' | 'step_river' | 'step_highland' | 'step_snow'
  | 'move_herd' | 'move_pack' | 'move_heavy' | 'move_hare' | 'move_wings' | 'move_soar' | 'move_flutter' | 'swim'
  | 'bolt_herd' | 'bolt_scrabble' | 'bolt_wings' | 'hide_rustle' | 'hide_big'
  | 'fight_hooves' | 'fight_snarl' | 'fight_talons'
  | 'act_dig' | 'act_snowdig' | 'act_wade' | 'act_snuffle' | 'lapping'
  | 'hunt_pack' | 'hunt_sprint' | 'hunt_pounce' | 'hunt_stalk' | 'hunt_swipe' | 'stoop_whistle' | 'dive_whistle' | 'strike' | 'flaps'
  | 'catch_chord' | 'paws_fast' | 'snarl' | 'snarl_lunge' | 'growl' | 'scatter' | 'rustle' | 'splash' | 'approach_hawk' | 'crow_caws'
  | 'howl_chorus' | 'mark_scratch' | 'vie_bark' | 'rut_antlers' | 'chuff' | 'box_thumps' | 'skydance' | 'swarm_hum' | 'egg_drops'
  | 'warn_deer' | 'whine' | 'young_squeak' | 'young_bleat' | 'young_cheep' | 'young_mew'
  | 'loss_bleat' | 'loss_squeal' | 'loss_yelp' | 'loss_cheep'
  | 'nap_breath' | 'hibernate' | 'wake_stretch'
  | 'coldsnap' | 'thermal' | 'insects' | 'drips' | 'thunder_crack' | 'thunder_rumble' | 'rain_hiss' | 'mist_hush' | 'warm_hum'
  | 'distant_hunt' | 'sniff' | 'seed_patter' | 'nut_knock' | 'bees' | 'vole_squeaks';

/** Note frequency, counted in semitones from A4 (440 Hz). */
export const nt = (semi: number) => +(440 * Math.pow(2, semi / 12)).toFixed(2);
// a few named notes for the jingles
const C4 = nt(-9), E4 = nt(-5), G4 = nt(-2), A4 = nt(0), C5 = nt(3), D5 = nt(5), E5 = nt(7), F5 = nt(8), G5 = nt(10),
  A5 = nt(12), C6 = nt(15), E6 = nt(19), G6 = nt(22), B6 = nt(26);

/** A run of notes on one wave, one after another. */
function tune(wave: Wave, notes: number[], step: number, vol: number, opts: { at?: number; hold?: number } = {}): Voice[] {
  const at = opts.at ?? 0;
  return notes.map((f, i) => ({
    wave, f: [f], at: at + i * step, dur: i === notes.length - 1 ? (opts.hold ?? step * 1.6) : step * 0.92, vol, attack: 0.005,
  }));
}

/** Short bursts of filtered noise, for crunches and footsteps. */
function bursts(times: number[], dur: number, vol: number, filter: Voice['filter']): Voice[] {
  return times.map((at) => ({ wave: 'noise' as const, at, dur, vol, filter }));
}

export const SFX: Record<SfxId, Voice[]> = {
  // ---- taps and menus ----
  tap: [{ wave: 'square', f: [900, 620], dur: 0.035, vol: 0.05 }],
  // one turn going by in fast forward: a gust of wind that swells and dies away with the sun's rise and set
  whoosh: [
    { wave: 'noise', dur: 1.4, vol: 0.075, attack: 0.55, filter: { type: 'bandpass', f: [320, 1500, 900, 420], q: 0.9 } },
    { wave: 'noise', at: 0.25, dur: 0.9, vol: 0.035, attack: 0.35, filter: { type: 'highpass', f: [2400, 4200, 3000] } },
  ],
  // the shortcut was cut short by danger: three falling alarm notes over a thump
  interrupt: [
    { wave: 'square', f: [988], dur: 0.1, vol: 0.13 },
    { wave: 'square', at: 0.13, f: [740], dur: 0.1, vol: 0.13 },
    { wave: 'square', at: 0.26, f: [494], dur: 0.2, vol: 0.13 },
    { wave: 'sine', f: [110, 55], dur: 0.25, vol: 0.3 },
  ],
  // the shortcut stopped for something that isn't danger (a find, the weather): two bright notes
  notice: tune('triangle', [nt(7), nt(12)], 0.11, 0.14, { hold: 0.2 }),
  born: tune('triangle', [C4, G4, C5, E5], 0.09, 0.18, { hold: 0.3 }),

  // ---- what you do ----
  eat: bursts([0, 0.09, 0.18], 0.045, 0.22, { type: 'bandpass', f: [2400], q: 1.2 }),
  // 2.3.0: the meal's own sound. Seeds, nuts and bark crack; leaves and grass are chewed; berries burst; worms
  // wriggle; fish come out of the water; meat is torn
  eat_crunch: bursts([0, 0.1, 0.2, 0.3], 0.035, 0.24, { type: 'bandpass', f: [3200], q: 1.6 }),
  eat_munch: bursts([0, 0.16, 0.32], 0.08, 0.18, { type: 'lowpass', f: [900, 600] }),
  eat_squish: [
    ...[0, 0.14].map((at) => ({ wave: 'sine' as const, at, f: [520, 180], dur: 0.09, vol: 0.14 })),
    ...bursts([0.03, 0.17], 0.05, 0.1, { type: 'lowpass', f: [1400] }),
  ],
  eat_squirm: [
    { wave: 'triangle', f: [700, 900, 650, 880, 600], dur: 0.32, vol: 0.06 },
    ...bursts([0.34], 0.05, 0.16, { type: 'lowpass', f: [800] }),
  ],
  eat_splash: [
    { wave: 'noise', dur: 0.3, vol: 0.16, attack: 0.01, filter: { type: 'bandpass', f: [1800, 700], q: 0.8 } },
    ...[0.18, 0.27].map((at) => ({ wave: 'sine' as const, at, f: [900, 1400], dur: 0.05, vol: 0.08 })),
  ],
  eat_tear: [
    { wave: 'noise', dur: 0.22, vol: 0.17, filter: { type: 'bandpass', f: [500, 1600], q: 1.1 } },
    ...bursts([0.28, 0.4], 0.06, 0.15, { type: 'lowpass', f: [700] }),
  ],
  hunt: [
    { wave: 'noise', dur: 0.18, vol: 0.18, filter: { type: 'highpass', f: [600, 3000] } },
    { wave: 'square', at: 0.12, f: [330, 110], dur: 0.12, vol: 0.08 },
    ...bursts([0.26, 0.34], 0.04, 0.18, { type: 'bandpass', f: [1800], q: 1 }),
  ],
  rest: [
    { wave: 'sine', f: [330, 220], dur: 0.5, vol: 0.12, attack: 0.15 },
    { wave: 'sine', at: 0.45, f: [262, 196], dur: 0.6, vol: 0.09, attack: 0.2 },
  ],
  step: bursts([0, 0.13, 0.26, 0.39], 0.05, 0.2, { type: 'lowpass', f: [500] }),
  nurse: tune('triangle', [E5, C5, D5, C5], 0.16, 0.12, { hold: 0.35 }),
  nest: tune('square', [C5, E5, G5, C6], 0.07, 0.06, { hold: 0.2 }),
  howl: [{ wave: 'sawtooth', f: [300, 560, 600, 440], dur: 1.0, vol: 0.07, attack: 0.12, filter: { type: 'lowpass', f: [900] } }],
  clash: [
    { wave: 'noise', dur: 0.12, vol: 0.25, filter: { type: 'lowpass', f: [1500, 400] } },
    { wave: 'square', f: [220, 80], dur: 0.16, vol: 0.09 },
  ],
  hide: [{ wave: 'sine', f: [620, 300], dur: 0.25, vol: 0.08 }],
  dash: [{ wave: 'noise', dur: 0.3, vol: 0.2, filter: { type: 'bandpass', f: [500, 3500], q: 0.8 } }],
  call: [
    { wave: 'square', f: [990, 1180], dur: 0.07, vol: 0.06 },
    { wave: 'square', at: 0.11, f: [990, 1180], dur: 0.07, vol: 0.06 },
  ],
  yield: [{ wave: 'triangle', f: [330, 247], dur: 0.25, vol: 0.12 }],

  // ---- how it went ----
  escape: tune('square', [G4, C5, E5], 0.06, 0.06, { hold: 0.12 }),
  hurt: [
    { wave: 'square', f: [240, 70], dur: 0.2, vol: 0.1 },
    { wave: 'noise', dur: 0.08, vol: 0.2, filter: { type: 'lowpass', f: [1200] } },
  ],
  weaned: [...tune('square', [C5, E5, G5, E5, C6], 0.08, 0.06, { hold: 0.3 }), ...tune('triangle', [C4, G4], 0.2, 0.14, { hold: 0.3 })],
  rankup: [...tune('square', [G4, C5, E5, G5], 0.06, 0.06, { hold: 0.18 }), ...tune('triangle', [E6, G6], 0.05, 0.08, { at: 0.26 })],
  season: tune('triangle', [E5, A5], 0.14, 0.1, { hold: 0.5 }),
  grow: [{ wave: 'sine', f: [300, 900], dur: 0.45, vol: 0.1, attack: 0.05 }, ...tune('triangle', [C6], 0.1, 0.08, { at: 0.42 })],
  // a heartbeat: Health or Energy has reached the danger line
  warning: [
    { wave: 'sine', f: [70, 50], dur: 0.12, vol: 0.35 },
    { wave: 'sine', at: 0.18, f: [64, 46], dur: 0.14, vol: 0.28 },
  ],

  // ---- something arrives ----
  threat_hawk: [{ wave: 'sawtooth', f: [1700, 2300, 1500], dur: 0.55, vol: 0.05, attack: 0.03, filter: { type: 'bandpass', f: [2000], q: 2 } }],
  threat_fox: [
    { wave: 'square', f: [850, 1300], dur: 0.07, vol: 0.06 },
    { wave: 'square', at: 0.13, f: [850, 1350], dur: 0.08, vol: 0.06 },
  ],
  threat_wolf: [{ wave: 'sawtooth', f: [250, 520, 540, 400], dur: 1.3, vol: 0.08, attack: 0.15, filter: { type: 'lowpass', f: [800] } }],
  threat_rival: [
    { wave: 'sawtooth', f: [75, 62], dur: 0.55, vol: 0.1, attack: 0.05, filter: { type: 'lowpass', f: [400] } },
    { wave: 'noise', dur: 0.5, vol: 0.08, filter: { type: 'lowpass', f: [300] } },
  ],
  // 1.12.3: the 1.12 hunters (they had no sound, and a missing sound broke the game with sound on)
  threat_rival_tiger: [
    { wave: 'sawtooth', f: [110, 140, 90], dur: 0.9, vol: 0.1, attack: 0.08, filter: { type: 'lowpass', f: [600, 900, 400] } },
    { wave: 'noise', dur: 0.7, vol: 0.06, attack: 0.1, filter: { type: 'lowpass', f: [350] } },
  ],
  threat_swallow: [
    { wave: 'sine', f: [3200, 4200], dur: 0.06, vol: 0.05 },
    { wave: 'sine', at: 0.09, f: [3400, 4400], dur: 0.06, vol: 0.05 },
    { wave: 'sine', at: 0.18, f: [3600, 4600], dur: 0.07, vol: 0.05 },
  ],
  threat_trout: [
    { wave: 'noise', dur: 0.35, vol: 0.14, attack: 0.01, filter: { type: 'bandpass', f: [900, 400], q: 1.2 } },
    { wave: 'sine', at: 0.05, f: [320, 140], dur: 0.25, vol: 0.08 },
  ],
  windfall: tune('triangle', [E6, G6, B6], 0.06, 0.08, { hold: 0.2 }),
  rain: [{ wave: 'noise', dur: 1.0, vol: 0.12, attack: 0.25, filter: { type: 'highpass', f: [2500] } }],
  wind: [{ wave: 'noise', dur: 1.1, vol: 0.16, attack: 0.3, filter: { type: 'bandpass', f: [350, 900, 450], q: 1.5 } }],
  sick: [{ wave: 'square', f: [300, 270, 300, 255, 240], dur: 0.6, vol: 0.05 }],
  matecall: [
    { wave: 'sine', f: [1500, 2100], dur: 0.08, vol: 0.08 },
    { wave: 'sine', at: 0.14, f: [1500, 2200], dur: 0.09, vol: 0.08 },
  ],
  distanthowl: [{ wave: 'sawtooth', f: [280, 500, 420], dur: 1.1, vol: 0.03, attack: 0.25, filter: { type: 'lowpass', f: [600] } }],


  // ---- 2.4.0: what is under your feet ----
  step_meadow: bursts([0, 0.14, 0.28, 0.42], 0.06, 0.16, { type: 'lowpass', f: [420] }),
  step_forest: [
    ...bursts([0, 0.15, 0.3, 0.45], 0.05, 0.15, { type: 'lowpass', f: [500] }),
    ...bursts([0.16, 0.47], 0.02, 0.16, { type: 'highpass', f: [3500] }), // a twig snaps
  ],
  step_river: [
    ...[0, 0.16, 0.32].map((at) => ({ wave: 'noise' as const, at, dur: 0.1, vol: 0.13, filter: { type: 'bandpass' as const, f: [1600, 700], q: 1 } })),
    ...[0.05, 0.21].map((at) => ({ wave: 'sine' as const, at, f: [700, 1200], dur: 0.04, vol: 0.05 })),
  ],
  step_highland: bursts([0, 0.05, 0.15, 0.2, 0.3, 0.35], 0.03, 0.15, { type: 'bandpass', f: [2600], q: 0.8 }),
  step_snow: bursts([0, 0.18, 0.36, 0.54], 0.11, 0.16, { type: 'bandpass', f: [1100, 700], q: 1.4 }),
  move_herd: bursts([0, 0.07, 0.17, 0.24, 0.34, 0.41, 0.51, 0.58], 0.05, 0.14, { type: 'lowpass', f: [320] }),
  move_pack: bursts([0, 0.09, 0.18, 0.27, 0.36, 0.45], 0.035, 0.12, { type: 'lowpass', f: [700] }),
  move_heavy: [
    ...[0, 0.34, 0.68].map((at) => ({ wave: 'sine' as const, at, f: [90, 50], dur: 0.16, vol: 0.2 })),
    ...bursts([0, 0.34, 0.68], 0.08, 0.1, { type: 'lowpass', f: [400] }),
  ],
  move_hare: [
    ...[0, 0.26, 0.52].map((at) => ({ wave: 'sine' as const, at, f: [160, 80], dur: 0.06, vol: 0.16 })),
    ...bursts([0.03, 0.29, 0.55], 0.04, 0.1, { type: 'lowpass', f: [900] }),
  ],
  move_wings: [0, 0.22, 0.44, 0.66].map((at) => ({ wave: 'noise' as const, at, dur: 0.14, vol: 0.13, attack: 0.04, filter: { type: 'lowpass' as const, f: [500, 900, 400] } })),
  move_soar: [
    { wave: 'noise', dur: 1.6, vol: 0.08, attack: 0.5, filter: { type: 'bandpass', f: [400, 700, 500], q: 1.2 } },
    { wave: 'sawtooth', at: 0.5, f: [2000, 2600, 1700], dur: 0.5, vol: 0.035, attack: 0.04, filter: { type: 'bandpass', f: [2100], q: 2 } },
  ],
  move_flutter: [{ wave: 'triangle', f: [180, 200, 180], dur: 0.7, vol: 0.05, attack: 0.1 }, { wave: 'noise', dur: 0.7, vol: 0.04, attack: 0.1, filter: { type: 'bandpass', f: [3000], q: 3 } }],
  swim: [0, 0.3, 0.6].map((at) => ({ wave: 'noise' as const, at, dur: 0.22, vol: 0.12, attack: 0.05, filter: { type: 'bandpass' as const, f: [700, 1400], q: 0.9 } })),
  bolt_herd: bursts([0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45], 0.04, 0.15, { type: 'lowpass', f: [380] }),
  bolt_scrabble: bursts([0, 0.03, 0.06, 0.1, 0.13, 0.17, 0.2, 0.24], 0.02, 0.13, { type: 'bandpass', f: [3000], q: 1 }),
  bolt_wings: [0, 0.09, 0.18, 0.27].map((at) => ({ wave: 'noise' as const, at, dur: 0.08, vol: 0.15, filter: { type: 'lowpass' as const, f: [900, 500] } })),
  hide_rustle: [{ wave: 'noise', dur: 0.45, vol: 0.09, attack: 0.08, filter: { type: 'bandpass', f: [2400, 3800, 1800], q: 1.5 } }],
  hide_big: [
    { wave: 'noise', dur: 0.5, vol: 0.1, attack: 0.1, filter: { type: 'bandpass', f: [900, 1500, 700], q: 1.2 } },
    { wave: 'sine', at: 0.35, f: [90, 60], dur: 0.15, vol: 0.12 },
  ],
  fight_hooves: [
    ...[0, 0.18, 0.3].map((at) => ({ wave: 'square' as const, at, f: [1200, 700], dur: 0.04, vol: 0.07 })),
    ...bursts([0, 0.18, 0.3], 0.06, 0.18, { type: 'bandpass', f: [1800], q: 2 }),
    ...bursts([0.45, 0.55], 0.06, 0.12, { type: 'lowpass', f: [400] }),
  ],
  fight_snarl: [
    { wave: 'sawtooth', f: [140, 180, 120], dur: 0.45, vol: 0.07, filter: { type: 'lowpass', f: [900] } },
    { wave: 'noise', dur: 0.5, vol: 0.12, filter: { type: 'bandpass', f: [600, 1400, 500], q: 1 } },
  ],
  fight_talons: [
    { wave: 'sawtooth', f: [2200, 2800, 1900], dur: 0.35, vol: 0.04, filter: { type: 'bandpass', f: [2400], q: 2 } },
    ...[0.1, 0.25, 0.4].map((at) => ({ wave: 'noise' as const, at, dur: 0.1, vol: 0.12, filter: { type: 'lowpass' as const, f: [700] } })),
  ],
  act_dig: bursts([0, 0.11, 0.22, 0.33, 0.44], 0.06, 0.14, { type: 'bandpass', f: [900, 600], q: 1 }),
  act_snowdig: bursts([0, 0.15, 0.3, 0.45], 0.09, 0.15, { type: 'bandpass', f: [1300, 800], q: 1.5 }),
  act_wade: [{ wave: 'noise', dur: 0.8, vol: 0.11, attack: 0.15, filter: { type: 'bandpass', f: [700, 1300, 900], q: 0.8 } }],
  act_snuffle: bursts([0, 0.12, 0.24, 0.5, 0.62], 0.07, 0.1, { type: 'bandpass', f: [1500], q: 2 }),
  lapping: [0, 0.14, 0.28, 0.42].map((at) => ({ wave: 'sine' as const, at, f: [500, 900], dur: 0.05, vol: 0.06 })),

  // ---- 2.4.0: hunts and hunters ----
  hunt_pack: [
    ...bursts([0, 0.06, 0.12, 0.18, 0.24, 0.3, 0.36, 0.42], 0.03, 0.13, { type: 'lowpass', f: [800] }),
    { wave: 'sawtooth', at: 0.42, f: [200, 260, 150], dur: 0.3, vol: 0.06, filter: { type: 'lowpass', f: [1000] } },
  ],
  hunt_sprint: bursts([0, 0.06, 0.12, 0.18, 0.24, 0.3], 0.03, 0.15, { type: 'lowpass', f: [600] }),
  hunt_pounce: [
    { wave: 'noise', dur: 0.2, vol: 0.12, filter: { type: 'bandpass', f: [2500, 1200], q: 1 } },
    { wave: 'sine', at: 0.22, f: [140, 60], dur: 0.12, vol: 0.2 },
  ],
  hunt_stalk: bursts([0, 0.3, 0.6], 0.1, 0.06, { type: 'bandpass', f: [2600], q: 2 }),
  hunt_swipe: [
    { wave: 'noise', dur: 0.15, vol: 0.16, filter: { type: 'highpass', f: [1500, 4000] } },
    { wave: 'sawtooth', at: 0.08, f: [130, 170, 90], dur: 0.5, vol: 0.08, attack: 0.04, filter: { type: 'lowpass', f: [700] } },
  ],
  // the hawk's fall: a long whistle that drops in pitch; the stoop's is longer, from the top of the sky
  dive_whistle: [{ wave: 'sine', f: [2400, 1500], dur: 0.45, vol: 0.06, attack: 0.08 }, { wave: 'noise', dur: 0.45, vol: 0.05, attack: 0.2, filter: { type: 'highpass', f: [2000, 4000] } }],
  stoop_whistle: [{ wave: 'sine', f: [2800, 2200, 1300], dur: 0.8, vol: 0.06, attack: 0.15 }, { wave: 'noise', dur: 0.8, vol: 0.06, attack: 0.4, filter: { type: 'highpass', f: [1500, 4500] } }],
  strike: [
    { wave: 'sine', f: [160, 55], dur: 0.18, vol: 0.28 },
    { wave: 'noise', dur: 0.1, vol: 0.2, filter: { type: 'lowpass', f: [1800, 500] } },
  ],
  flaps: [0, 0.16, 0.32].map((at) => ({ wave: 'noise' as const, at, dur: 0.12, vol: 0.13, attack: 0.03, filter: { type: 'lowpass' as const, f: [600, 1000, 400] } })),
  catch_chord: [...tune('triangle', [C5, G5], 0.07, 0.1, { hold: 0.3 }), { wave: 'square', at: 0.07, f: [E5], dur: 0.3, vol: 0.03 }],
  paws_fast: bursts([0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3], 0.03, 0.13, { type: 'lowpass', f: [700] }),
  snarl: [{ wave: 'sawtooth', f: [120, 160, 110], dur: 0.5, vol: 0.08, filter: { type: 'lowpass', f: [700] } }, { wave: 'noise', dur: 0.5, vol: 0.07, filter: { type: 'bandpass', f: [500], q: 1.5 } }],
  snarl_lunge: [{ wave: 'sawtooth', f: [180, 260, 140], dur: 0.3, vol: 0.08, filter: { type: 'lowpass', f: [1100] } }, { wave: 'noise', dur: 0.25, vol: 0.12, filter: { type: 'bandpass', f: [800, 1600], q: 1 } }],
  growl: [{ wave: 'sawtooth', f: [70, 85, 65], dur: 0.9, vol: 0.09, attack: 0.15, filter: { type: 'lowpass', f: [350] } }, { wave: 'noise', dur: 0.9, vol: 0.05, attack: 0.15, filter: { type: 'lowpass', f: [250] } }],
  scatter: bursts([0, 0.04, 0.09, 0.12, 0.17, 0.2, 0.26, 0.3, 0.37, 0.45, 0.55], 0.04, 0.12, { type: 'lowpass', f: [420] }),
  rustle: [{ wave: 'noise', dur: 0.6, vol: 0.08, attack: 0.15, filter: { type: 'bandpass', f: [2200, 3200, 2000], q: 1.6 } }],
  splash: [{ wave: 'noise', dur: 0.4, vol: 0.15, attack: 0.01, filter: { type: 'bandpass', f: [1500, 600], q: 0.8 } }, { wave: 'sine', at: 0.2, f: [800, 1500], dur: 0.05, vol: 0.07 }],
  approach_hawk: [{ wave: 'sawtooth', f: [2300, 2700, 1600], dur: 0.6, vol: 0.03, attack: 0.05, filter: { type: 'bandpass', f: [2200], q: 2 } }],
  crow_caws: [0, 0.3, 0.55].map((at, i) => ({ wave: 'sawtooth' as const, at, f: [700 - i * 40, 560 - i * 40], dur: 0.2, vol: 0.06, filter: { type: 'bandpass' as const, f: [1100], q: 1.5 } })),

  // ---- 2.4.0: family, mates and rank ----
  howl_chorus: [
    { wave: 'sawtooth', f: [300, 560, 600, 440], dur: 1.2, vol: 0.05, attack: 0.12, filter: { type: 'lowpass', f: [900] } },
    { wave: 'sawtooth', at: 0.25, f: [380, 700, 720, 540], dur: 1.1, vol: 0.04, attack: 0.12, filter: { type: 'lowpass', f: [1100] } },
    { wave: 'sawtooth', at: 0.5, f: [250, 470, 450, 360], dur: 1.0, vol: 0.04, attack: 0.15, filter: { type: 'lowpass', f: [800] } },
  ],
  mark_scratch: bursts([0, 0.08, 0.16, 0.32, 0.4], 0.06, 0.12, { type: 'bandpass', f: [2000, 1200], q: 1.2 }),
  vie_bark: [0, 0.22].map((at) => ({ wave: 'sawtooth' as const, at, f: [420, 300], dur: 0.12, vol: 0.08, filter: { type: 'lowpass' as const, f: [1500] } })),
  rut_antlers: [
    ...bursts([0, 0.06, 0.12, 0.3, 0.36], 0.04, 0.16, { type: 'bandpass', f: [1500], q: 3 }),
    { wave: 'sawtooth', at: 0.5, f: [110, 180, 100], dur: 0.7, vol: 0.06, attack: 0.1, filter: { type: 'lowpass', f: [600] } },
  ],
  chuff: [0, 0.18, 0.36].map((at) => ({ wave: 'noise' as const, at, dur: 0.1, vol: 0.12, filter: { type: 'lowpass' as const, f: [700, 300] } })),
  box_thumps: [0, 0.1, 0.28, 0.38].map((at) => ({ wave: 'sine' as const, at, f: [180, 90], dur: 0.06, vol: 0.18 })),
  skydance: [...tune('triangle', [nt(10), nt(5), nt(12), nt(7)], 0.14, 0.06, { hold: 0.3 }), { wave: 'noise', dur: 0.8, vol: 0.04, attack: 0.3, filter: { type: 'bandpass', f: [500], q: 1 } }],
  swarm_hum: [{ wave: 'sawtooth', f: [220, 232, 220], dur: 1.4, vol: 0.03, attack: 0.4, filter: { type: 'lowpass', f: [800] } }, { wave: 'sawtooth', f: [330, 345, 330], dur: 1.4, vol: 0.02, attack: 0.5, filter: { type: 'lowpass', f: [1000] } }],
  egg_drops: [0, 0.12, 0.2, 0.34, 0.45].map((at, i) => ({ wave: 'sine' as const, at, f: [1300 + i * 120, 900], dur: 0.05, vol: 0.06 })),
  warn_deer: [{ wave: 'noise', dur: 0.18, vol: 0.18, filter: { type: 'bandpass', f: [900, 500], q: 1 } }, { wave: 'noise', at: 0.3, dur: 0.12, vol: 0.12, filter: { type: 'bandpass', f: [900, 500], q: 1 } }],
  whine: [{ wave: 'triangle', f: [700, 900, 600], dur: 0.6, vol: 0.06, attack: 0.08 }],
  young_squeak: [0, 0.12, 0.2].map((at) => ({ wave: 'sine' as const, at, f: [3000, 3600], dur: 0.05, vol: 0.05 })),
  young_bleat: [{ wave: 'triangle', f: [600, 680, 560], dur: 0.35, vol: 0.08, attack: 0.03 }],
  young_cheep: [0, 0.1, 0.2, 0.3].map((at) => ({ wave: 'sine' as const, at, f: [3400, 4000, 3200], dur: 0.06, vol: 0.04 })),
  young_mew: [{ wave: 'triangle', f: [500, 640, 480], dur: 0.4, vol: 0.07, attack: 0.04 }],
  // a short distress cry (his pick for a herd-mate or young lost); the herd scatters after it
  loss_bleat: [{ wave: 'sawtooth', f: [520, 700, 380], dur: 0.45, vol: 0.06, attack: 0.02, filter: { type: 'lowpass', f: [1400] } }],
  loss_squeal: [{ wave: 'sine', f: [2400, 3200, 1800], dur: 0.3, vol: 0.06, attack: 0.01 }],
  loss_yelp: [0, 0.18].map((at) => ({ wave: 'triangle' as const, at, f: [900, 1300, 600], dur: 0.14, vol: 0.08 })),
  loss_cheep: [{ wave: 'sine', f: [3600, 4300, 2600], dur: 0.35, vol: 0.05 }],

  // ---- 2.4.0: rest and sleep ----
  nap_breath: [0, 0.9].map((at) => ({ wave: 'noise' as const, at, dur: 0.7, vol: 0.05, attack: 0.3, filter: { type: 'lowpass' as const, f: [500, 300] } })),
  hibernate: [{ wave: 'sine', f: [196, 147], dur: 1.6, vol: 0.08, attack: 0.4 }, { wave: 'noise', at: 0.2, dur: 1.4, vol: 0.04, attack: 0.6, filter: { type: 'lowpass', f: [300] } }],
  wake_stretch: [{ wave: 'triangle', f: [260, 420, 330], dur: 0.6, vol: 0.07, attack: 0.1 }],

  // ---- 2.4.0: weather ----
  coldsnap: [
    { wave: 'noise', dur: 1.3, vol: 0.12, attack: 0.3, filter: { type: 'bandpass', f: [300, 800, 400], q: 1.6 } },
    ...bursts([0.3, 0.5, 0.62, 0.9], 0.015, 0.1, { type: 'highpass', f: [5000] }),
  ],
  thermal: [{ wave: 'sine', f: [300, 600], dur: 1.4, vol: 0.05, attack: 0.5 }, { wave: 'noise', dur: 1.4, vol: 0.04, attack: 0.6, filter: { type: 'bandpass', f: [400, 900], q: 1 } }],
  insects: [{ wave: 'sawtooth', f: [190, 205, 195], dur: 1.2, vol: 0.02, attack: 0.3, filter: { type: 'bandpass', f: [1800], q: 3 } }, ...[0.2, 0.5, 0.8].map((at) => ({ wave: 'sine' as const, at, f: [4200, 4400], dur: 0.08, vol: 0.015 }))],
  drips: [0, 0.4, 0.95].map((at, i) => ({ wave: 'sine' as const, at, f: [1100 + i * 200, 1800 + i * 150], dur: 0.05, vol: 0.05 })),
  thunder_crack: [
    { wave: 'noise', dur: 0.25, vol: 0.2, filter: { type: 'highpass', f: [3000, 800] } },
    { wave: 'noise', at: 0.05, dur: 1.6, vol: 0.14, attack: 0.05, filter: { type: 'lowpass', f: [900, 150] } },
  ],
  thunder_rumble: [
    { wave: 'noise', dur: 2.6, vol: 0.13, attack: 0.5, filter: { type: 'lowpass', f: [180, 260, 120, 80] } },
    { wave: 'sine', at: 0.2, f: [50, 42, 38], dur: 2.2, vol: 0.08, attack: 0.6 },
  ],
  rain_hiss: [{ wave: 'noise', dur: 1.5, vol: 0.1, attack: 0.5, filter: { type: 'highpass', f: [2200] } }],
  mist_hush: [{ wave: 'noise', dur: 1.5, vol: 0.06, attack: 0.6, filter: { type: 'lowpass', f: [400, 250] } }, ...[0.7, 1.2].map((at) => ({ wave: 'sine' as const, at, f: [900, 1300], dur: 0.05, vol: 0.03 }))],
  warm_hum: [{ wave: 'sawtooth', f: [180, 190], dur: 1.3, vol: 0.015, attack: 0.4, filter: { type: 'bandpass', f: [1500], q: 4 } }, ...tune('sine', [nt(19), nt(24)], 0.12, 0.03, { at: 0.4, hold: 0.15 })],

  // ---- 2.4.0: sights and finds ----
  distant_hunt: [0, 0.25, 0.4].map((at) => ({ wave: 'triangle' as const, at, f: [900, 1200, 700], dur: 0.12, vol: 0.025 })),
  sniff: bursts([0, 0.12, 0.45, 0.57], 0.08, 0.09, { type: 'bandpass', f: [1800], q: 2 }),
  seed_patter: bursts([0, 0.05, 0.13, 0.17, 0.25, 0.31, 0.4, 0.44], 0.015, 0.1, { type: 'highpass', f: [3500] }),
  nut_knock: [0, 0.2, 0.32].map((at) => ({ wave: 'sine' as const, at, f: [700, 400], dur: 0.05, vol: 0.12 })),
  bees: [{ wave: 'sawtooth', f: [240, 255, 245, 260], dur: 0.9, vol: 0.025, attack: 0.15, filter: { type: 'bandpass', f: [900], q: 3 } }],
  vole_squeaks: [0, 0.15, 0.45, 0.55].map((at) => ({ wave: 'sine' as const, at, f: [3200, 3800], dur: 0.05, vol: 0.04 })),

  // ---- endings and rewards ----
  death: [...tune('triangle', [E5, D5, C5, A4], 0.26, 0.16, { hold: 0.9 }), { wave: 'sine', at: 0.78, f: [110, 82], dur: 1.0, vol: 0.12 }],
  victory: [
    ...tune('square', [C5, C5, C5, G5, E5, G5, C6], 0.1, 0.07, { hold: 0.5 }),
    ...tune('triangle', [C4, G4, C4, E4, C4], 0.14, 0.16, { hold: 0.5 }),
  ],
  oldage: tune('triangle', [C5, A4, F5, E5, C5], 0.22, 0.13, { hold: 0.9 }),
  // 2.3.1: a signature that worked: a quick bright two-step with a sparkle on top, shorter than levelup
  sig: [...tune('square', [G5, C6], 0.06, 0.05, { hold: 0.14 }), ...tune('triangle', [G6, B6], 0.04, 0.07, { at: 0.12, hold: 0.18 })],
  levelup: tune('square', [C5, E5, G5, C6], 0.07, 0.06, { hold: 0.25 }),
  unlock: [...tune('square', [G4, C5, E5, G5, C6], 0.08, 0.06, { hold: 0.35 }), ...tune('triangle', [E6, G6, B6, E6], 0.05, 0.06, { at: 0.42 })],
  mayfly: [
    { wave: 'sine', f: [C5], dur: 1.6, vol: 0.07, attack: 0.4 },
    ...tune('triangle', [E6, B6, G6, E6, B6, G6, C6, E6], 0.11, 0.05, { at: 0.2, hold: 0.6 }),
  ],
};

/** How long a sound lasts, in seconds. */
export function sfxLength(id: SfxId): number {
  return Math.max(...SFX[id].map((v) => (v.at ?? 0) + v.dur));
}
