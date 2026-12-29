// 2.8.0 groundwork: the hex board demo, Phaser preview only (open it with ?hex, or from the title screen). One doe,
// spring into winter: tap a hex next to you to see what it holds and how safe it looks, tap it again to step there;
// eat what your hex grows, or rest. You live on the board; the moments that matter (wolves, your fawn's birth and
// leaving, a stag in the rut) open the game's full scene over the board, play out, and drop you back on it.
// The switch at the top compares a board of one ring around you with one of two rings.
import { useEffect, useMemo, useRef, useState } from 'react';
import { PixelScene } from '../pixel/PixelScene';
import type { Biome } from '../pixel/art';
import type { PieceSpec } from '../pixel/piece';
import { reducedMotion } from '../motion';
import type { HexScene } from './HexScene';
import HexBoard from './HexBoard';
import {
  SEASON_NAME, TERRAIN_NAME, demoModel, TURNS, bandSeen, bitesLeft, canEat, canStep, choose, closeScene, cropOf, dist, eat, key, newHexLife, rest,
  seasonOf, seenOf, step, terrainOf,
  type Hex, type HexState, type Terrain,
} from './hexWorld';

const RINGS_KEY = 'species_hexdemo_rings';
const BIOME: Record<Terrain, Biome> = { meadow: 'meadow', forest: 'forest', scrub: 'meadow', water: 'river', rock: 'highlands' };

/** The full scene for an encounter: the game's own pixel scene, with the hunters' arrival and the end of their attack. */
function EncounterScene(p: { s: HexState }) {
  const { s } = p;
  const e = s.encounter!;
  const t = terrainOf(s.at, s.seed);
  const wolves = e.kind === 'wolves';
  const done = e.done;
  const piece: PieceSpec | undefined = !wolves ? undefined : !done
    ? { key: `${e.turn}-arrive`, player: 'deer', arrive: { pred: 'wolf', foe: 'wolf' } }
    : {
      key: `${e.turn}-result`, player: 'deer', approachFirst: true,
      result: { pred: 'wolf', foe: 'wolf', outcome: done.outcome ?? 'safe', mateLost: done.mateLost },
      move: done.choice === 'hide' ? 'hide' : done.choice === 'bolt' ? 'bolt' : undefined,
      marks: done.outcome === 'hurt' || done.outcome === 'killed' ? 'you' : done.mateLost ? 'mate' : undefined,
    };
  return (
    <div className="scenestage hexencounter" data-encounter={e.kind}>
      <PixelScene fill
        spec={{
          biome: BIOME[t], season: seasonOf(s.turn), place: key(s.at), player: 'deer',
          foe: wolves && !done ? 'wolf' : undefined,
          companions: s.herd, young: e.kind === 'leave' ? 0 : s.fawn,
          mate: e.kind === 'stag' && (!done || s.mated),
        }}
        playerTag="You" playerLabel="You, a doe" foeTag={wolves && !done ? 'WOLF PACK' : undefined}
        piece={piece} pred={wolves && !done ? 'wolf' : undefined} />
    </div>
  );
}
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
  const enc = !s.ended ? s.encounter : null;
  // the scene waits for the hop to the hex to finish, so you see where you are before it opens
  const [sceneOpen, setSceneOpen] = useState(false);
  useEffect(() => {
    if (!enc) { setSceneOpen(false); return; }
    let alive = true;
    const wait = () => { if (!alive) return; if (scene.current?.isBusy()) setTimeout(wait, 120); else setTimeout(() => alive && setSceneOpen(true), still ? 0 : 250); };
    wait();
    return () => { alive = false; };
  }, [enc?.turn, enc?.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  /** First tap on a hex picks it (and says what it holds); a second tap on a neighbour steps there. */
  const tapHex = (h: Hex) => {
    const { s: cur, picked: pk } = live.current;
    if (cur.ended) return;
    if (same(pk, h) && dist(h, cur.at) === 1) { doStep(h); return; }
    if (same(pk, h) && dist(h, cur.at) === 0) { doEat(); return; }
    setPicked(h);
  };

  const model = useMemo(() => demoModel(s, rings), [s, rings]);
  (window as unknown as { __hexLife?: () => HexState }).__hexLife = () => live.current.s;

  const setRingCount = (n: 1 | 2) => { setRings(n); localStorage.setItem(RINGS_KEY, String(n)); };

  // the line under the board: the hex you picked, or what the last turn did
  const info = useMemo(() => {
    if (enc && sceneOpen) return { head: enc.done ? (enc.done.outcome === 'hurt' || enc.done.outcome === 'killed' ? 'Hurt.' : null) : `${enc.title}.`, body: enc.done ? enc.done.text : enc.text };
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
    const where = d === 0 ? 'Where you stand' : d === 1 ? 'Next to you' : 'Two steps away';
    return { head: `${t}. ${where}.`, body: `${food} ${safe}${d === 1 ? ' Tap it again to step there.' : d === 0 && left > 0 ? ' Tap it again to eat.' : ''}` };
  }, [s, picked, rings, enc, sceneOpen]);

  const stepWhy = picked && dist(picked, s.at) === 1 ? canStep(s, picked) : 'Pick a spot next to you first.';
  const eatWhy = canEat(s);
  const crop = cropOf(s.at, s.seed);
  const hereBand = bandSeen(s, s.at, rings) ?? 'calm';

  return (
    <div className="hexdemo" data-screen="hexdemo">
      <div className="hexbar">
        <button className="barbtn" aria-label="Back to the title screen" onClick={p.onExit}>‹</button>
        <div className="hexturn"><span><b>Turn {s.turn}</b><span className="dim">/{TURNS}</span></span><span className="hexseason">{SEASON_NAME[seasonOf(s.turn)]}</span></div>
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
      <div className={`hexboardbox ${enc && sceneOpen ? 'inscene' : ''}`}>
        <HexBoard className={`hexboard ${hereBand}`} model={model} rings={rings} picked={picked} still={still}
          onTap={(h) => tapHex(h)} onScene={(r) => { scene.current = r; }} />
        {enc && sceneOpen && <EncounterScene s={s} />}
      </div>
      <div className={`hexinfo ${(enc && sceneOpen && enc.kind === 'wolves') || (s.last.kind === 'attack' && !picked) ? 'hurt' : ''}`} aria-live="polite">
        {info.head && <b>{info.head} </b>}{info.body}
      </div>
      <div className="hexacts">
        {enc && sceneOpen ? (enc.done || enc.choices.length === 1 ? (
          <button className="btn primary" onClick={() => setS(closeScene(s))}>Back to the map</button>
        ) : (
          <div className="hexchoices">
            {enc.choices.map((c) => (
              <button key={c.id} className="btn" onClick={() => setS(choose(s, c.id))}>
                {c.label}{c.hint && <span className="hint">{c.hint}</span>}
              </button>
            ))}
          </div>
        )) : enc ? (
          <button className="btn" disabled>Step here</button>
        ) : s.ended ? (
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
