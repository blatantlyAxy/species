// 2.4.2: the sound of each of the eight places, and what each season adds on top. Data only: audio.ts plays it.
// Nothing here touches the browser, so scripts/core.ts can check every place and season.
//
// A soundscape has three parts:
// - loops that run the whole time you are there (wind, running water, bees), each breathing slowly;
// - calls that come now and then (a lark, a woodpecker, a duck, a creaking trunk), slightly different every time;
// - birdsong, as before, more of it in spring and none in winter.
// Anything alive (birds, insects, frogs, ducks) is a "critter": it goes quiet in rain, cold and still air.
import type { Voice } from './recipes';

export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: SeasonName[] = ['spring', 'summer', 'autumn', 'winter'];

/** A sound that runs the whole time: filtered noise (wind, water) or a tone (bees, insects). */
export interface Loop {
  source: 'noise' | OscillatorType;
  /** pitch of a tone; ignored for noise */
  f?: number;
  filter: BiquadFilterType;
  /** filter cutoff or centre in Hz */
  ff: number;
  q: number;
  vol: number;
  /** how fast it breathes, in Hz, and how deep (a fraction of vol) */
  lfo: number;
  depth: number;
  /** the breathing also sweeps the filter by this many Hz (gusts) */
  sweep?: number;
  /** the breathing also bends a tone's pitch by this many Hz (a whistle) */
  bend?: number;
  critter?: boolean;
  /** seasons it plays in; every season when left out */
  only?: SeasonName[];
}

/** A sound that comes now and then. `make` gives this play's voices, each play a little different. */
export interface Call {
  name: string;
  /** seconds between plays, shortest and longest */
  every: [number, number];
  make: () => Voice[];
  critter?: boolean;
  only?: SeasonName[];
}

export interface Soundscape {
  bed: Loop;
  loops: Loop[];
  calls: Call[];
  /** about how many seconds between bird calls; 0 for none */
  birds: number;
}

const r = (a: number, b: number) => a + Math.random() * (b - a);
const ri = (a: number, b: number) => Math.floor(r(a, b + 1));
const times = (n: number, f: (i: number) => Voice[]): Voice[] => Array.from({ length: n }, (_, i) => f(i)).flat();

// ---------------- the sounds themselves ----------------

/** A skylark: a long fast trill high up, rising and falling. */
const lark = (): Voice[] => {
  const base = r(3000, 3600);
  return times(ri(8, 14), (i) => [{ wave: 'sine', at: i * 0.065, dur: 0.05, vol: 0.011, f: [base + (i % 2) * 500 + Math.sin(i) * 200, base + 300] }]);
};
/** A blackbird-like phrase of a few sliding notes: spring's singing. */
const song = (): Voice[] => {
  let at = 0;
  return times(ri(4, 6), () => {
    const f = r(1500, 2700), d = r(0.09, 0.2);
    const v: Voice = { wave: 'sine', at, dur: d, vol: 0.016, f: [f, f * r(0.85, 1.25), f * r(0.9, 1.1)], attack: 0.02 };
    at += d + r(0.04, 0.12);
    return [v];
  });
};
/** A cricket: two bursts of three quick high pulses. */
const cricket = (): Voice[] => {
  const f = r(4200, 4900);
  return times(2, (b) => times(3, (i) => [{ wave: 'sine', at: b * 0.32 + i * 0.05, dur: 0.03, vol: 0.007, f: [f] }]));
};
/** A bee drifting past: a buzz that swells and bends. */
const beePass = (): Voice[] => {
  const f = r(190, 240);
  return [{ wave: 'sawtooth', dur: r(1, 1.6), vol: 0.013, attack: 0.5, f: [f, f * 1.15, f * 0.92], filter: { type: 'bandpass', f: [650, 800, 600], q: 3 } }];
};
/** Leaves stirring in a breath of wind. */
const leaves = (): Voice[] => [{ wave: 'noise', dur: r(0.7, 1.3), vol: 0.02, attack: 0.3, filter: { type: 'bandpass', f: [3000, 4200, 3200], q: 0.7 } }];
/** A woodpecker drumming on a trunk. */
const woodpecker = (): Voice[] => {
  const f = r(1500, 2100), n = ri(10, 16);
  return times(n, (i) => [{ wave: 'noise', at: i * (0.05 + i * 0.001), dur: 0.014, vol: 0.05 * (1 - i / (n * 1.6)), filter: { type: 'bandpass', f: [f], q: 4 } }]);
};
/** A tall trunk creaking as it sways. */
const creak = (): Voice[] => {
  const f = r(60, 85);
  return [{ wave: 'sawtooth', dur: r(0.9, 1.5), vol: 0.02, attack: 0.3, f: [f, f * 1.3, f * 1.1], filter: { type: 'bandpass', f: [500, 700, 450], q: 6 } }];
};
/** Water bubbling over stones: a few quick rising blips. */
const burble = (vol = 0.009): Voice[] => times(ri(3, 6), () => {
  const f = r(500, 1000);
  return [{ wave: 'sine', at: r(0, 0.5), dur: 0.035, vol, f: [f, f * r(1.4, 2)] }];
});
/** A frog: a low croak in two or three pulses. */
const frog = (): Voice[] => {
  const f = r(95, 130);
  return times(ri(2, 3), (i) => [{ wave: 'square', at: i * 0.15, dur: 0.09, vol: 0.016, f: [f, f * 0.9], filter: { type: 'bandpass', f: [700], q: 2 } }]);
};
/** Reeds swishing as the wind leans on them. */
const reeds = (): Voice[] => [{ wave: 'noise', dur: r(1.5, 2.4), vol: 0.022, attack: 0.8, filter: { type: 'bandpass', f: [2200, 2800, 2400], q: 0.6 } }];
/** A duck: two or three quacks. */
const duck = (): Voice[] => {
  const f = r(380, 460);
  return times(ri(2, 3), (i) => [{ wave: 'sawtooth', at: i * 0.22, dur: 0.15, vol: 0.016, f: [f, f * 0.9, f * 0.72], filter: { type: 'bandpass', f: [1300, 900], q: 4 } }]);
};
/** A strong gust over open rock. */
const gust = (vol = 0.05): Voice[] => [{ wave: 'noise', dur: r(1.8, 2.8), vol, attack: 1, filter: { type: 'bandpass', f: [380, 900, 420], q: 1.1 } }];
/** Autumn: a gust that brings leaves down, with the dry crackle of them landing. */
const leafFall = (): Voice[] => [
  ...gust(0.03),
  ...times(ri(5, 9), () => [{ wave: 'noise' as const, at: r(0.5, 2), dur: 0.03, vol: 0.016, filter: { type: 'highpass' as const, f: [3500], q: 0.7 } }]),
];
/** Autumn: a moose bellowing far off, in the rut. */
const farBellow = (): Voice[] => {
  const f = r(85, 105);
  return [{ wave: 'sawtooth', dur: r(1.3, 1.8), vol: 0.016, attack: 0.3, f: [f, f * 1.3, f * 0.8], filter: { type: 'lowpass', f: [320, 420, 280], q: 1 } }];
};

// ---------------- the eight places ----------------

const breeze = (ff: number, vol: number): Loop => ({ source: 'noise', filter: 'lowpass', ff, q: 0.7, vol, lfo: 0.12, depth: 0.5 });

export const PLACE_SOUNDS: Record<string, Soundscape> = {
  // a light breeze, larks high up, crickets in summer
  open_meadow: {
    bed: breeze(700, 0.045), loops: [], birds: 6,
    calls: [{ name: 'Larks', every: [6, 12], make: lark, critter: true, only: ['spring', 'summer'] },
      { name: 'Crickets', every: [0.7, 1.5], make: cricket, critter: true, only: ['summer'] }],
  },
  // bees humming in spring and summer
  clover_field: {
    bed: breeze(650, 0.04), birds: 5,
    loops: [{ source: 'sawtooth', f: 185, filter: 'bandpass', ff: 620, q: 3, vol: 0.011, lfo: 0.6, depth: 0.5, critter: true, only: ['spring', 'summer'] }],
    calls: [{ name: 'Bees', every: [3, 7], make: beePass, critter: true, only: ['spring', 'summer'] }],
  },
  // leaves rustling, a woodpecker's taps
  birch_edge: {
    bed: breeze(600, 0.045), loops: [], birds: 3,
    calls: [{ name: 'Leaves', every: [3, 7], make: leaves }, { name: 'Woodpecker', every: [12, 24], make: woodpecker, critter: true }],
  },
  // low wind in the needles, trunks creaking
  deep_pines: {
    bed: { source: 'noise', filter: 'lowpass', ff: 300, q: 0.8, vol: 0.075, lfo: 0.05, depth: 0.6, sweep: 80 }, loops: [], birds: 9,
    calls: [{ name: 'Creaking trunks', every: [6, 14], make: creak }],
  },
  // water running fast over stones, frogs in spring
  shallow_ford: {
    bed: { source: 'noise', filter: 'bandpass', ff: 1700, q: 0.8, vol: 0.075, lfo: 1.3, depth: 0.3 }, loops: [], birds: 9,
    calls: [{ name: 'Water over stones', every: [0.3, 0.8], make: () => burble() },
      { name: 'Frogs', every: [3, 7], make: frog, critter: true, only: ['spring'] }],
  },
  // slow water, reeds swishing, ducks
  reed_bank: {
    bed: { source: 'noise', filter: 'lowpass', ff: 520, q: 0.7, vol: 0.06, lfo: 0.1, depth: 0.4 }, loops: [], birds: 7,
    calls: [{ name: 'Reeds', every: [4, 8], make: reeds }, { name: 'Ducks', every: [10, 20], make: duck, critter: true },
      { name: 'Frogs', every: [5, 10], make: frog, critter: true, only: ['spring'] }],
  },
  // strong gusting wind with a whistle
  windy_ridge: {
    bed: { source: 'noise', filter: 'bandpass', ff: 500, q: 1, vol: 0.12, lfo: 0.18, depth: 0.7, sweep: 250 }, birds: 0,
    loops: [{ source: 'sine', f: 900, filter: 'bandpass', ff: 950, q: 2, vol: 0.005, lfo: 0.13, depth: 1, bend: 160 }],
    calls: [{ name: 'Gusts', every: [5, 10], make: () => gust() }],
  },
  // quiet: a small stream and soft wind
  sheltered_glen: {
    bed: { source: 'noise', filter: 'lowpass', ff: 350, q: 0.7, vol: 0.035, lfo: 0.08, depth: 0.5 }, birds: 5,
    loops: [{ source: 'noise', filter: 'bandpass', ff: 3000, q: 1, vol: 0.022, lfo: 0.9, depth: 0.25 }],
    calls: [{ name: 'Stream', every: [0.6, 1.4], make: () => burble(0.006) }],
  },
};

// ---------------- what each season adds ----------------

export interface SeasonSound {
  /** birds call this much more often (below 1) or less often (above 1); 0 silences them */
  birds: number;
  /** the place's bed: its filter (muffled below 1) and its level */
  bedFilter: number;
  bedVol: number;
  loops: Loop[];
  calls: Call[];
}

export const SEASON_SOUNDS: Record<SeasonName, SeasonSound> = {
  // more birdsong, frogs by the river
  spring: {
    birds: 0.6, bedFilter: 1, bedVol: 1, loops: [],
    calls: [{ name: 'Songbirds', every: [4, 9], make: song, critter: true }],
  },
  // insects and crickets
  summer: {
    birds: 1, bedFilter: 1, bedVol: 1,
    loops: [{ source: 'sawtooth', f: 200, filter: 'bandpass', ff: 1800, q: 5, vol: 0.004, lfo: 0.25, depth: 0.6, critter: true }],
    calls: [{ name: 'Crickets', every: [1.2, 2.6], make: cricket, critter: true }],
  },
  // gusts of falling leaves, a far-off rut bellow
  autumn: {
    birds: 1.3, bedFilter: 1, bedVol: 1.1, loops: [],
    calls: [{ name: 'Falling leaves', every: [7, 13], make: leafFall }, { name: 'Far-off bellow', every: [25, 45], make: farBellow, critter: true }],
  },
  // muffled and colder: a louder, darker bed and no birds (snow crunches under every step, from 2.4.0)
  winter: { birds: 0, bedFilter: 0.8, bedVol: 1.4, loops: [], calls: [] },
};
