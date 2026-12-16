import type { Biome } from '../../engine';
import { SFX, nt, type SfxId, type Voice } from './recipes';
import { PLACE_SOUNDS, SEASON_SOUNDS, type Loop, type SeasonName } from './places';

// The game's sound, made live with Web Audio: no audio files. Three rules keep it polite on phones:
// - nothing plays until the player first taps or presses a key (browsers require it anyway);
// - on iPhone it follows the silent switch and mixes with other audio instead of stopping it;
// - it goes quiet while the game is in the background.
// Where there is no Web Audio (old browsers, the test runner) every call does nothing.

/** 2.4.0: the weather's own sound under a place: rain hiss, a storm, muffled mist, warm insects, near silence, cold wind. */
export type WeatherMood = 'rain' | 'storm' | 'mist' | 'warm' | 'still' | 'cold' | 'snow' | 'thermal';
/** 2.4.2: a place's sound is its own (`place`, a location id) and the season's (`season`); `biome` is the fallback. */
export type Backdrop = { kind: 'none' } | { kind: 'menu' }
  | { kind: 'place'; biome: Biome; place?: string; season?: SeasonName; winter: boolean; weather?: WeatherMood };

type Ctx = AudioContext;
const AC: (new () => Ctx) | undefined = typeof window !== 'undefined'
  ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: new () => Ctx }).webkitAudioContext)
  : undefined;

let ctx: Ctx | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode;
let noise: AudioBuffer;
let prefs = { sfx: true, music: true };
let wanted: Backdrop = { kind: 'none' };
let playing: { key: string; gain: GainNode; stop: () => void } | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;
let pausedByHide = false;

/** The last sounds asked for, newest last. The UI test reads it; it is kept even where no audio can play. */
export const sfxLog: SfxId[] = [];

function makeContext(): boolean {
  if (ctx) return true;
  if (!AC) return false;
  try {
    // iPhone: follow the silent switch and mix with the player's own music (Safari 17 and later)
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';
  } catch { /* not supported */ }
  try { ctx = new AC(); } catch { return false; }
  master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.55; musicBus.connect(master);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return true;
}

const running = () => !!ctx && ctx.state === 'running';

/** Wake the audio on a tap or key press. Browsers only allow it inside one. */
function unlock() {
  if (!prefs.sfx && !prefs.music) return;
  if (!makeContext() || !ctx) return;
  if (ctx.state !== 'running') ctx.resume().then(applyBackdrop, () => {});
  else applyBackdrop();
}

let started = false;
/** Call once when the app starts. */
export function initSound() {
  if (started || typeof document === 'undefined') return;
  started = true;
  for (const ev of ['pointerdown', 'touchend', 'keydown'] as const) document.addEventListener(ev, unlock, { capture: true, passive: true });
  // a soft click on every button, except the ones that make a sound of their own (they carry data-sfx="off")
  document.addEventListener('click', (e) => {
    const t = e.target && typeof (e.target as Element).closest === 'function' ? (e.target as Element).closest('button, [role="tab"], .card.pick') : null;
    if (t && !t.closest('[data-sfx="off"]')) playSfx('tap');
  }, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden && ctx.state === 'running') { pausedByHide = true; ctx.suspend().catch(() => {}); }
    else if (!document.hidden && pausedByHide) { pausedByHide = false; ctx.resume().then(applyBackdrop, () => {}); }
  });
}

/** Turn sound effects and music on or off. Turning music off stops it at once. */
export function setSoundPrefs(sfx: boolean, music: boolean) {
  prefs = { sfx, music };
  if (!music) stopBackdrop();
  else applyBackdrop();
}

// ---------------- sound effects ----------------

function rampPath(param: AudioParam, fs: number[], t: number, dur: number) {
  param.setValueAtTime(fs[0], t);
  for (let i = 1; i < fs.length; i++) param.linearRampToValueAtTime(fs[i], t + (dur * i) / (fs.length - 1));
}

/** 2.4.0: how a play differs from the recipe: a pitch factor, a small timing nudge per voice, and a volume factor. */
interface Vary { rate: number; nudge: number; vol: number }
const SAME: Vary = { rate: 1, nudge: 0, vol: 1 };

function voice(v0: Voice, t0: number, out: AudioNode, vary: Vary = SAME) {
  if (!ctx) return;
  const v: Voice = vary === SAME ? v0 : {
    ...v0, vol: v0.vol * vary.vol,
    f: v0.f?.map((f) => f * vary.rate),
    filter: v0.filter && { ...v0.filter, f: v0.filter.f.map((f) => f * vary.rate) },
  };
  const t = t0 + (v.at ?? 0) + (vary === SAME ? 0 : Math.random() * vary.nudge);
  const end = t + v.dur;
  let src: AudioScheduledSourceNode;
  if (v.wave === 'noise') {
    const b = ctx.createBufferSource();
    b.buffer = noise; b.loop = true;
    src = b;
  } else {
    const o = ctx.createOscillator();
    o.type = v.wave;
    rampPath(o.frequency, v.f ?? [440], t, v.dur);
    src = o;
  }
  let node: AudioNode = src;
  if (v.filter) {
    const f = ctx.createBiquadFilter();
    f.type = v.filter.type;
    if (v.filter.q) f.Q.value = v.filter.q;
    rampPath(f.frequency, v.filter.f, t, v.dur);
    node.connect(f);
    node = f;
  }
  const g = ctx.createGain();
  const a = Math.min(v.attack ?? 0.005, v.dur / 2);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v.vol, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  node.connect(g);
  g.connect(out);
  if (v.wave === 'noise') (src as AudioBufferSourceNode).start(t, Math.random() * 1.5);
  else src.start(t);
  src.stop(end + 0.03);
}

/**
 * 2.4.0: the tunes and jingles always play exactly as written. Every other sound varies a little each time it plays
 * (pitch and timing), so a step or a crunch never sounds like the same recording twice.
 */
const EXACT = new Set<SfxId>(['tap', 'born', 'nurse', 'nest', 'escape', 'weaned', 'rankup', 'season', 'grow', 'warning', 'windfall',
  'death', 'victory', 'oldage', 'sig', 'levelup', 'unlock', 'mayfly', 'notice', 'interrupt', 'catch_chord', 'skydance']);
/** 2.4.0: a loss or a death dips the place's background sound for a moment, so the cry is heard. */
const DUCKS = new Set<SfxId>(['death', 'loss_bleat', 'loss_squeal', 'loss_yelp', 'loss_cheep']);

/**
 * Play a sound effect, now or after a delay in seconds. 2.4.0: `copies` plays a group sound once per animal (a herd,
 * a pack, a brood; up to 8), each copy a little off the beat and off the pitch of the others, so it sounds like many.
 */
export function playSfx(id: SfxId, delay = 0, copies = 1) {
  if (!prefs.sfx) return;
  sfxLog.push(id);
  if (sfxLog.length > 40) sfxLog.shift();
  if (!running() || !ctx) return;
  const t0 = ctx.currentTime + 0.01 + delay;
  // a sound with no recipe stays silent rather than breaking the game (1.12.3)
  const voices = SFX[id];
  if (!voices) return;
  if (DUCKS.has(id)) duckBackdrop(t0);
  const n = Math.max(1, Math.min(8, Math.floor(copies)));
  try {
    for (let c = 0; c < n; c++) {
      const vary: Vary = EXACT.has(id) && n === 1 ? SAME : {
        rate: 1 + (Math.random() - 0.5) * (n > 1 ? 0.16 : 0.08),
        nudge: 0.015,
        vol: n > 1 ? (c === 0 ? 0.8 : 0.55) / Math.sqrt(n) * 1.6 : 1,
      };
      const at = t0 + (c === 0 ? 0 : c * 0.045 + Math.random() * 0.05);
      for (const v of voices) voice(v, at, sfxBus, vary);
    }
  } catch { /* a sound must never stop play */ }
}

/** 2.4.0: thunder after a lightning flash, `gap` seconds later. A short gap is close: a crack. A long one: a rumble. */
export function thunder(gap: number) {
  playSfx(gap < 1 ? 'thunder_crack' : 'thunder_rumble', Math.max(0, gap));
}

function duckBackdrop(at: number) {
  if (!playing || !ctx) return;
  const g = playing.gain.gain;
  try {
    g.cancelScheduledValues(at);
    g.setValueAtTime(g.value || 1, at);
    g.linearRampToValueAtTime(0.25, at + 0.12);
    g.linearRampToValueAtTime(1, at + 1.8);
  } catch { /* nothing to duck */ }
}

/** Play a few sounds one after another, each starting a little after the last. */
export function playSequence(ids: SfxId[], gap = 0.32, copies?: Partial<Record<SfxId, number>>) {
  ids.forEach((id, i) => playSfx(id, i * gap, copies?.[id] ?? 1));
}

// ---------------- music and the sound of each place ----------------

/** Say what should play in the background: menu music, the sound of a place, or nothing. */
export function setBackdrop(b: Backdrop) {
  wanted = b;
  applyBackdrop();
}

const seasonOf = (b: Extract<Backdrop, { kind: 'place' }>): SeasonName => b.season ?? (b.winter ? 'winter' : 'summer');
const keyOf = (b: Backdrop) => (b.kind === 'place' ? `place:${b.place ?? b.biome}:${seasonOf(b)}:${b.weather ?? ''}` : b.kind);

function applyBackdrop() {
  if (!running() || !prefs.music || !ctx) { if (!prefs.music) stopBackdrop(); return; }
  const key = keyOf(wanted);
  if (playing?.key === key) return;
  stopBackdrop();
  if (wanted.kind === 'none') return;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.2);
  gain.connect(musicBus);
  const stoppers: (() => void)[] = [];
  let tick: (now: number) => void;
  if (wanted.kind === 'menu') tick = menuMusic(gain);
  else tick = placeSound(wanted, gain, stoppers);
  const c = ctx;
  ticker = setInterval(() => { if (c.state === 'running') tick(c.currentTime); }, 60);
  tick(c.currentTime);
  playing = { key, gain, stop: () => stoppers.forEach((s) => s()) };
}

function stopBackdrop() {
  if (ticker) { clearInterval(ticker); ticker = null; }
  if (!playing || !ctx) { playing = null; return; }
  const { gain, stop } = playing;
  playing = null;
  const t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(gain.gain.value, t);
  gain.gain.linearRampToValueAtTime(0.0001, t + 0.6);
  setTimeout(() => { stop(); gain.disconnect(); }, 700);
}

// Menu music: a calm four-bar loop, A minor, F, C, G, arpeggiated in eighth notes.
const CHORDS = [[-12, -9, -5], [-16, -12, -9], [-9, -5, -2], [-14, -10, -7]];
const ARP = [0, 1, 2, 1, 0, 1, 2, 1];
const STEP = 60 / 88 / 2;

function menuMusic(out: AudioNode): (now: number) => void {
  let step = 0;
  let next = ctx!.currentTime + 0.1;
  return (now) => {
    while (next < now + 0.3) {
      const chord = CHORDS[Math.floor(step / 8) % 4];
      const s = step % 8;
      voice({ wave: 'square', f: [nt(chord[ARP[s]] + 12)], dur: STEP * 0.7, vol: 0.022 }, next, out);
      if (s === 0 || s === 4) voice({ wave: 'triangle', f: [nt(chord[0] - 12)], dur: STEP * 3.6, vol: 0.09, attack: 0.02 }, next, out);
      if (s === 2 && Math.floor(step / 8) % 2 === 1) voice({ wave: 'triangle', f: [nt(chord[2] + 24)], dur: STEP * 1.5, vol: 0.025, attack: 0.03 }, next, out);
      next += STEP;
      step = (step + 1) % 32;
    }
  };
}

// 2.4.2: the sound of a place. Each of the eight places has its own loops and calls (places.ts), the season adds its
// own (more birdsong in spring, crickets in summer, falling leaves in autumn, a muffled bed in winter), and the
// weather goes over both: rain's hiss takes the place of the bed, mist muffles everything, still air all but
// silences it, cold brings a wind. Birds, insects, frogs and ducks go quiet in rain, cold, still air and winter.

/** A place with no sound of its own (an old save, a new place) borrows its kind's. */
const BIOME_PLACE: Record<Biome, string> = { meadow: 'open_meadow', forest: 'birch_edge', river: 'shallow_ford', highlands: 'sheltered_glen' };
const COLD_WIND: Loop = { source: 'noise', filter: 'bandpass', ff: 420, q: 1.4, vol: 0.05, lfo: 0.07, depth: 0.8, sweep: 180 };
const WARM_HUM: Loop = { source: 'sawtooth', f: 196, filter: 'bandpass', ff: 1700, q: 5, vol: 0.008, lfo: 0.3, depth: 0.75 };
const RAIN_BED = (storm: boolean): Loop => ({ source: 'noise', filter: 'highpass', ff: 2400, q: 0.5, vol: storm ? 0.11 : 0.08, lfo: 0.2, depth: 0.5 });

/** Start a loop that breathes slowly; gives back what stops it. */
function startLoop(L: Loop, out: AudioNode, scale = 1): () => void {
  const c = ctx!;
  let src: AudioScheduledSourceNode;
  let osc: OscillatorNode | null = null;
  if (L.source === 'noise') {
    const b = c.createBufferSource(); b.buffer = noise; b.loop = true; src = b;
  } else {
    osc = c.createOscillator(); osc.type = L.source; osc.frequency.value = L.f ?? 440; src = osc;
  }
  const filter = c.createBiquadFilter();
  filter.type = L.filter; filter.frequency.value = L.ff; filter.Q.value = L.q;
  const level = c.createGain();
  const vol = L.vol * scale;
  level.gain.value = vol;
  const lfo = c.createOscillator();
  lfo.frequency.value = L.lfo;
  const depth = c.createGain(); depth.gain.value = vol * L.depth;
  lfo.connect(depth); depth.connect(level.gain);
  if (L.sweep) { const g = c.createGain(); g.gain.value = L.sweep; lfo.connect(g); g.connect(filter.frequency); }
  if (L.bend && osc) { const g = c.createGain(); g.gain.value = L.bend; lfo.connect(g); g.connect(osc.frequency); }
  src.connect(filter); filter.connect(level); level.connect(out);
  // noise starts at a random point, so two loops of it never line up
  if (L.source === 'noise') (src as AudioBufferSourceNode).start(0, Math.random() * 1.5);
  else src.start();
  lfo.start();
  return () => { try { src.stop(); lfo.stop(); } catch { /* already stopped */ } level.disconnect(); };
}

function placeSound(b: Extract<Backdrop, { kind: 'place' }>, out0: AudioNode, stoppers: (() => void)[]): (now: number) => void {
  const c = ctx!;
  const w = b.weather;
  const season = seasonOf(b);
  const scape = PLACE_SOUNDS[b.place ?? ''] ?? PLACE_SOUNDS[BIOME_PLACE[b.biome]];
  const sea = SEASON_SOUNDS[season];
  const wet = w === 'rain' || w === 'storm';
  const critters = !wet && w !== 'cold' && w !== 'snow' && w !== 'still' && season !== 'winter';
  const fits = (x: { only?: SeasonName[]; critter?: boolean }) => (!x.only || x.only.includes(season)) && (!x.critter || critters);
  // mist muffles the whole place, not only its bed
  let out: AudioNode = out0;
  if (w === 'mist') {
    const m = c.createBiquadFilter(); m.type = 'lowpass'; m.frequency.value = 900; m.connect(out0); out = m;
    stoppers.push(() => m.disconnect());
  }
  const base: Loop = { ...scape.bed, ff: scape.bed.ff * sea.bedFilter, vol: scape.bed.vol * sea.bedVol };
  const bed: Loop = wet ? RAIN_BED(w === 'storm')
    : w === 'mist' ? { ...base, filter: 'lowpass', ff: Math.min(base.ff, 380), vol: base.vol * 0.8 }
      : w === 'still' ? { ...base, vol: base.vol * 0.35 }
        : base;
  // the place's own loops and calls sit lower under rain, mist and still air
  const level = w === 'still' ? 0.35 : wet ? 0.5 : w === 'mist' ? 0.7 : 1;
  stoppers.push(startLoop(bed, out));
  for (const L of [...scape.loops, ...sea.loops]) if (fits(L)) stoppers.push(startLoop(L, out, level));
  if (w === 'cold' || w === 'snow') stoppers.push(startLoop(COLD_WIND, out));
  if (w === 'warm' || w === 'thermal') stoppers.push(startLoop(WARM_HUM, out));
  const vary = { rate: 1, nudge: 0, vol: level };
  const calls = [...scape.calls, ...sea.calls].filter(fits)
    .map((k) => ({ k, next: c.currentTime + 0.5 + Math.random() * k.every[1] }));
  // birds: the place's own rate, more in spring and warm light, fewer in mist, none when critters are quiet
  const birdEvery = !critters || !scape.birds || !sea.birds ? 0
    : scape.birds * sea.birds * (w === 'mist' ? 2 : w === 'warm' ? 0.6 : 1);
  let nextBird = c.currentTime + 2 + Math.random() * 3;
  let nextDrip = c.currentTime + 1.5 + Math.random() * 2;
  return (now) => {
    for (const call of calls) {
      if (now < call.next) continue;
      try { for (const v of call.k.make()) voice(v, now + 0.05, out, vary); } catch { /* a sound must never stop play */ }
      const [lo, hi] = call.k.every;
      call.next = now + (lo + Math.random() * (hi - lo)) * (w === 'still' ? 2 : 1);
    }
    // mist drips from the leaves now and then
    if (w === 'mist' && now >= nextDrip) {
      voice({ wave: 'sine', f: [1100 + Math.random() * 600, 1700 + Math.random() * 500], dur: 0.05, vol: 0.02 }, now + 0.05, out0);
      nextDrip = now + 1.2 + Math.random() * 2.5;
    }
    if (!birdEvery || now < nextBird) return;
    const f = 2200 + Math.random() * 1400;
    const chirps = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < chirps; i++) {
      voice({ wave: 'sine', f: [f, f * 1.25, f * 0.9], dur: 0.09, vol: 0.025 }, now + 0.05 + i * 0.13, out);
    }
    nextBird = now + birdEvery * (0.6 + Math.random() * 0.9);
  };
}
