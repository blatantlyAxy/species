import type { Biome } from '../../engine';
import { SFX, nt, type SfxId, type Voice } from './recipes';

// The game's sound, made live with Web Audio: no audio files. Three rules keep it polite on phones:
// - nothing plays until the player first taps or presses a key (browsers require it anyway);
// - on iPhone it follows the silent switch and mixes with other audio instead of stopping it;
// - it goes quiet while the game is in the background.
// Where there is no Web Audio (old browsers, the test runner) every call does nothing.

export type Backdrop = { kind: 'none' } | { kind: 'menu' } | { kind: 'place'; biome: Biome; winter: boolean };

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

function voice(v: Voice, t0: number, out: AudioNode) {
  if (!ctx) return;
  const t = t0 + (v.at ?? 0);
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

/** Play a sound effect, now or after a delay in seconds. */
export function playSfx(id: SfxId, delay = 0) {
  if (!prefs.sfx) return;
  sfxLog.push(id);
  if (sfxLog.length > 40) sfxLog.shift();
  if (!running() || !ctx) return;
  const t0 = ctx.currentTime + 0.01 + delay;
  // a sound with no recipe stays silent rather than breaking the game (1.12.3)
  const voices = SFX[id];
  if (!voices) return;
  try { for (const v of voices) voice(v, t0, sfxBus); } catch { /* a sound must never stop play */ }
}

/** Play a few sounds one after another, each starting a little after the last. */
export function playSequence(ids: SfxId[], gap = 0.32) {
  ids.forEach((id, i) => playSfx(id, i * gap));
}

// ---------------- music and the sound of each place ----------------

/** Say what should play in the background: menu music, the sound of a place, or nothing. */
export function setBackdrop(b: Backdrop) {
  wanted = b;
  applyBackdrop();
}

const keyOf = (b: Backdrop) => (b.kind === 'place' ? `place:${b.biome}:${b.winter ? 'w' : 's'}` : b.kind);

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

// The sound of a place: a bed of filtered noise that breathes slowly, and birds where birds would be.
const BED: Record<Biome, { type: BiquadFilterType; f: number; q: number; vol: number; lfo: number; birds: number }> = {
  meadow: { type: 'lowpass', f: 700, q: 0.7, vol: 0.05, lfo: 0.12, birds: 4 },
  forest: { type: 'lowpass', f: 450, q: 0.7, vol: 0.06, lfo: 0.08, birds: 3 },
  river: { type: 'bandpass', f: 1100, q: 0.6, vol: 0.09, lfo: 0.35, birds: 9 },
  highlands: { type: 'bandpass', f: 520, q: 1.2, vol: 0.1, lfo: 0.15, birds: 0 },
};

function placeSound(b: Extract<Backdrop, { kind: 'place' }>, out: AudioNode, stoppers: (() => void)[]): (now: number) => void {
  const c = ctx!;
  const bed = BED[b.biome];
  const src = c.createBufferSource();
  src.buffer = noise; src.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = bed.type; filter.frequency.value = bed.f; filter.Q.value = bed.q;
  const level = c.createGain();
  level.gain.value = bed.vol * (b.winter ? 1.4 : 1);
  const lfo = c.createOscillator();
  lfo.frequency.value = bed.lfo;
  const depth = c.createGain();
  depth.gain.value = level.gain.value * 0.5;
  lfo.connect(depth); depth.connect(level.gain);
  src.connect(filter); filter.connect(level); level.connect(out);
  src.start(); lfo.start();
  stoppers.push(() => { try { src.stop(); lfo.stop(); } catch { /* already stopped */ } level.disconnect(); });
  const every = b.winter ? 0 : bed.birds;
  let nextBird = c.currentTime + 2 + Math.random() * 3;
  return (now) => {
    if (!every || now < nextBird) return;
    const base = 2200 + Math.random() * 1400;
    const chirps = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < chirps; i++) {
      voice({ wave: 'sine', f: [base, base * 1.25, base * 0.9], dur: 0.09, vol: 0.025 }, now + 0.05 + i * 0.13, out);
    }
    nextBird = now + every * (0.6 + Math.random() * 0.9);
  };
}
