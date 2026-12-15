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
  | 'sig';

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
