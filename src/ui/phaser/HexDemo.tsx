// 2.8.0 groundwork: the hex board demo, Phaser preview only (open it with ?hex, or from the title screen). One deer,
// one season: tap a hex next to you to see what it holds and how safe it looks, tap it again to step there; eat what
// your hex grows, or rest. The switch at the top compares a board of one ring around you with one of two rings.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as Phaser from 'phaser';
import { reducedMotion } from '../motion';
import { HexScene } from './HexScene';
import {
  TERRAIN_NAME, TURNS, bandSeen, bitesLeft, canEat, canStep, cropOf, dist, eat, newHexLife, rest, seenOf, step, terrainOf,
  type Hex, type HexState,
} from './hexWorld';

const RINGS_KEY = 'species_hexdemo_rings';
const BAND_WORD = { calm: 'Looks calm', wary: 'Smells of wolf', danger: 'Wolves close' } as const;

function Bar(p: { label: string; value: number; tone: string }) {
  return (
    <div className={`hexmeter ${p.value <= 25 ? 'low' : ''}`} style={{ ['--tone' as string]: p.tone }}>
      <span className="hexmeterlabel">{p.label}</span>
      <span className="hexmetertrack"><span className="hexmeterfill" style={{ width: `${p.value}%` }} /></span>
      <span className="hexmeternum">{p.value}</span>
    </div>
  );
}

export default function HexDemo(p: { onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<HexScene | null>(null);
  const [s, setS] = useState<HexState>(() => {
    const seed = Number(new URLSearchParams(location.search).get('seed'));
    return newHexLife(Number.isFinite(seed) && seed > 0 ? seed : undefined);
  });
  const [rings, setRings] = useState<1 | 2>(() => (localStorage.getItem(RINGS_KEY) === '1' ? 1 : 2));
  const [picked, setPicked] = useState<Hex | null>(null);
  const live = useRef({ s, rings, picked });
  live.current = { s, rings, picked };
  const still = reducedMotion();

  const same = (a: Hex | null, b: Hex | null) => !!a && !!b && a.q === b.q && a.r === b.r;

  const doStep = (to: Hex) => {
    const cur = live.current.s;
    if (canStep(cur, to) || scene.current?.isBusy()) return;
    setPicked(null);
    setS(step(cur, to));
  };
  const doEat = () => { const cur = live.current.s; if (!canEat(cur) && !scene.current?.isBusy()) { setPicked(null); setS(eat(cur)); } };
  const doRest = () => { const cur = live.current.s; if (!cur.ended && !scene.current?.isBusy()) { setPicked(null); setS(rest(cur)); } };

  /** First tap on a hex picks it (and says what it holds); a second tap on a neighbour steps there. */
  const tapHex = (h: Hex) => {
    const { s: cur, picked: pk } = live.current;
    if (cur.ended) return;
    if (same(pk, h) && dist(h, cur.at) === 1) { doStep(h); return; }
    if (same(pk, h) && dist(h, cur.at) === 0) { doEat(); return; }
    setPicked(h);
  };

  useEffect(() => {
    const el = host.current!;
    const sc = new HexScene((h) => tapHex(h));
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w0 = el.clientWidth || 360, h0 = el.clientHeight || 360;
    const game = new Phaser.Game({
      type: Phaser.AUTO, parent: el, backgroundColor: '#1a1c2c', banner: false, audio: { noAudio: true },
      antialias: true, roundPixels: true,
      scale: { mode: Phaser.Scale.NONE, width: Math.round(w0 * dpr), height: Math.round(h0 * dpr) },
      scene: sc,
    });
    const size = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      game.scale.resize(Math.round(w * dpr), Math.round(h * dpr));
      game.canvas.style.width = `${w}px`; game.canvas.style.height = `${h}px`;
      game.scale.refresh();
      scene.current?.layout(w, h, dpr);
    };
    const ro = new ResizeObserver(size);
    ro.observe(el);
    sc.ready.then((r) => {
      scene.current = r;
      size();
      r.sync({ ...live.current, still });
      (window as unknown as { __hexScene?: HexScene; __hexLife?: () => HexState }).__hexScene = r;
      (window as unknown as { __hexLife?: () => HexState }).__hexLife = () => live.current.s;
    });
    return () => { ro.disconnect(); scene.current = null; game.destroy(true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { scene.current?.sync({ s, rings, picked, still }); }, [s, rings, picked, still]);

  const setRingCount = (n: 1 | 2) => { setRings(n); localStorage.setItem(RINGS_KEY, String(n)); };

  // the line under the board: the hex you picked, or what the last turn did
  const info = useMemo(() => {
    if (s.ended) return { head: s.ended === 'season' ? 'You made it.' : 'Your life ends.', body: s.last.text };
    if (!picked) return { head: s.last.kind === 'attack' ? 'Attacked!' : null, body: s.last.text };
    const d = dist(picked, s.at);
    const seen = seenOf(s, picked, rings);
    if (seen === 'fog') return { head: d === 2 ? 'Two steps away' : `${d} steps away`, body: 'Too far for your nose. You can only tell once you are closer.' };
    const t = TERRAIN_NAME[terrainOf(picked, s.seed)];
    const { kind, max } = cropOf(picked, s.seed);
    const left = bitesLeft(s, picked);
    const food = max === 0 ? 'Nothing to eat.' : left === 0 ? `The ${kind.label} is eaten down.` : `${left} ${left === 1 ? 'bite' : 'bites'} of ${kind.label}.`;
    const band = bandSeen(s, picked, rings);
    const safe = band ? `${BAND_WORD[band]}${seen === 'guess' ? ', as far as you can tell' : ''}.` : '';
    const where = d === 0 ? 'Your hex' : d === 1 ? 'Next to you' : 'Two steps away';
    return { head: `${t}. ${where}.`, body: `${food} ${safe}${d === 1 ? ' Tap it again to step there.' : d === 0 && left > 0 ? ' Tap it again to eat.' : ''}` };
  }, [s, picked, rings]);

  const stepWhy = picked && dist(picked, s.at) === 1 ? canStep(s, picked) : 'Pick a hex next to you first.';
  const eatWhy = canEat(s);
  const crop = cropOf(s.at, s.seed);
  const hereBand = bandSeen(s, s.at, rings) ?? 'calm';

  return (
    <div className="hexdemo" data-screen="hexdemo">
      <div className="hexbar">
        <button className="barbtn" aria-label="Back to the title screen" onClick={p.onExit}>‹</button>
        <div className="hexturn"><b>Turn {s.turn}</b><span className="dim">/{TURNS}</span></div>
        <div className="hexrings" role="radiogroup" aria-label="How much of the board you see">
          {([1, 2] as const).map((n) => (
            <button key={n} role="radio" aria-checked={rings === n} className={rings === n ? 'on' : ''} onClick={() => setRingCount(n)}>
              {n === 1 ? '1 ring' : '2 rings'}
            </button>
          ))}
        </div>
      </div>
      <div className="hexmeters">
        <Bar label="Food" value={s.meters.food} tone="#6abe50" />
        <Bar label="Energy" value={s.meters.energy} tone="#55a8e0" />
        <Bar label="Health" value={s.meters.health} tone="#e0484f" />
      </div>
      <div className={`hexboard ${hereBand}`} ref={host} />
      <div className={`hexinfo ${s.last.kind === 'attack' && !picked ? 'hurt' : ''}`} aria-live="polite">
        {info.head && <b>{info.head} </b>}{info.body}
      </div>
      <div className="hexacts">
        {s.ended ? (
          <button className="btn primary" onClick={() => { setPicked(null); setS(newHexLife()); }}>Live again</button>
        ) : (
          <>
            <button className="btn primary" disabled={!!stepWhy} title={stepWhy ?? undefined} onClick={() => picked && doStep(picked)}>Step here</button>
            <button className="btn" disabled={!!eatWhy} title={eatWhy ?? undefined} onClick={doEat}>
              {eatWhy ? 'Eat' : `Eat ${crop.kind.label}`}
            </button>
            <button className="btn" onClick={doRest}>Rest</button>
          </>
        )}
      </div>
    </div>
  );
}
