// Free roam slice (dev copy preview only: ?roam, or the title screen's button). One stag in the game's whole valley,
// its eight places stitched into one map, out to win three hinds and bring them to the Glen before winter ends. Walk with the D-pad (or the arrow keys); the big button shows only when there is
// something to do where you stand. The day runs while you roam and stops while a choice is on screen; wolves in the
// grass, or one that runs you down at night, flip the map over to the game's own scene for the choice.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { PixelScene } from '../pixel/PixelScene';
import type { PieceSpec } from '../pixel/piece';
import { reducedMotion } from '../motion';
import { setStepTravel, stepTravel } from '../../engine';
import { LOCATIONS, PREDATORS, SPECIES } from '../../engine/data';
import type { PredatorId } from '../../engine/types';
import { PAL, SPRITES, type SpriteId } from '../pixel/art';
const restoreTravel = { was: false };
import { drawFrame, paintRegion } from './roamDraw';
import {
  act, actsHere, goalOf, metersOf, placeName, seasonNow, choose, clockStopped, closeEncounter, newRoam, passTime, step, timeOf, wolfTick,
  ROAM_SPECIES, type Act, type Dir, type Meter, type Move, type RoamSpecies, type RoamState, type Sex,
} from './roamWorld';

const VIEW_W = 128;
const STEP_MS = 165;
const HOLD_MS = 175;

const ICONS: Record<Meter | Act['icon'] | 'lock', { rows: string[]; color: string }> = {
  health: { rows: ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'], color: '#d9534f' },
  food: { rows: ['..x..', '.xxx.', 'xxxxx', '.xxx.', '..x..'], color: '#4e9a48' },
  water: { rows: ['..x..', '.xxx.', 'xxxxx', 'xxxxx', '.xxx.'], color: '#55a8e0' },
  energy: { rows: ['..xx.', '.xx..', 'xxxx.', '..xx.', '.xx..'], color: '#ffd34e' },
  drop: { rows: ['..x..', '.xxx.', 'xxxxx', 'xxxxx', '.xxx.'], color: '#f4f4f4' },
  leaf: { rows: ['..x..', '.xxx.', 'xxxxx', '.xxx.', '..x..'], color: '#f4f4f4' },
  heart: { rows: ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'], color: '#f4f4f4' },
  moon: { rows: ['.xxx.', 'xx...', 'xx...', 'xx...', '.xxx.'], color: '#f4f4f4' },
  zz: { rows: ['xxxx.', '..x..', '.x...', 'xxxx.', '.....'], color: '#f4f4f4' },
  lock: { rows: ['.xxx.', '.x.x.', 'xxxxx', 'xx.xx', 'xxxxx'], color: '#ffd34e' },
};
function Icon(p: { kind: keyof typeof ICONS; size?: number }) {
  const { rows, color } = ICONS[p.kind];
  return (
    <svg className="roamicon" viewBox="0 0 5 5" width={p.size ?? 12} height={p.size ?? 12} shapeRendering="crispEdges" aria-hidden="true">
      {rows.flatMap((r, y) => [...r].map((c, x) => (c === 'x' ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={color} /> : null)))}
    </svg>
  );
}
const METER_NAME: Record<Meter, string> = { health: 'Health', food: 'Food', water: 'Water', energy: 'Energy' };
const ACT_CLASS: Record<Act['id'], string> = { drink: 'water', eat: 'food', roar: 'love', spar: 'love', sleep: 'night', rest: 'night' };

/** The engine's hunters, drawn as the game's own sprites. */
const FOE_SPRITE: Record<string, SpriteId> = { wolf: 'wolf', rival: 'wolf', dholes: 'wolf', fox: 'fox', hawk: 'hawk', rival_tiger: 'tiger', crows: 'crow' };

/** The choice itself: the game's own scene, with the hunter's arrival and how it ended. */
function WolfScene(p: { s: RoamState }) {
  const e = p.s.encounter!;
  const done = e.done;
  const me = p.s.species as SpriteId;
  const pred = (e.pred in PREDATORS ? e.pred : 'wolf') as PredatorId;
  const foe = FOE_SPRITE[pred] ?? 'wolf';
  const piece: PieceSpec = !done
    ? { key: `${p.s.steps}-${p.s.day}-arrive`, player: me, arrive: { pred, foe } }
    : {
      key: `${p.s.steps}-${p.s.day}-result`, player: me, approachFirst: true,
      result: { pred, foe, outcome: done.outcome },
      move: done.choice === 'hide' ? 'hide' : done.choice === 'bolt' ? 'bolt' : undefined,
      marks: done.outcome === 'safe' ? undefined : 'you',
    };
  return (
    <PixelScene fill
      spec={{ biome: LOCATIONS[p.s.run.loc]?.biome ?? 'river', season: seasonNow(p.s), place: 'roam', player: me, foe: done ? undefined : foe, pred: done ? undefined : pred }}
      playerTag="You" playerLabel={`You, a ${SPECIES[p.s.species].name.toLowerCase()}`} foeTag={done ? undefined : PREDATORS[pred].name.toUpperCase()} piece={piece} pred={done ? undefined : pred} />
  );
}

function RoamGame(p: { onExit: () => void; species: RoamSpecies; sex: Sex; onPick: () => void }) {
  // walking is free on this map, so the engine counts the way in places, not in turns of hex walking; the hex board's
  // setting comes back when you leave
  useMemo(() => { const was = stepTravel(); setStepTravel(false); restoreTravel.was = was; }, []);
  useEffect(() => () => setStepTravel(restoreTravel.was), []);
  const sRef = useRef<RoamState>(newRoam(Number(new URLSearchParams(location.search).get('seed')) || undefined, p.species, p.sex));
  const [, render] = useReducer((n: number) => n + 1, 0);
  const set = (next: RoamState) => { if (next !== sRef.current) { sRef.current = next; render(); } };
  const s = sRef.current;
  const still = reducedMotion();

  const canvas = useRef<HTMLCanvasElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const season = seasonNow(s);
  const region = useMemo(() => paintRegion(season), [season]);
  // where you are drawn: the step glides from the last tile to the new one
  const anim = useRef({ from: { ...s.pos }, to: { ...s.pos }, at: 0, flip: false, wolfFrom: null as null | { x: number; y: number }, wolfAt: 0 });
  const held = useRef<Move | null>(null);
  const lastStep = useRef(0);

  const tryStep = (dir: Move, now: number) => {
    const cur = sRef.current;
    if (clockStopped(cur) || now - lastStep.current < HOLD_MS) return;
    lastStep.current = now;
    const next = step(cur, dir);
    const a = anim.current;
    if (next.pos.x !== cur.pos.x || next.pos.y !== cur.pos.y) { a.from = { ...cur.pos }; a.to = { ...next.pos }; a.at = now; }
    if (dir.includes('left')) a.flip = true; else if (dir.includes('right')) a.flip = false;
    set(next);
  };

  // one loop for time, walking, the wolf and drawing
  useEffect(() => {
    let raf = 0; let last = performance.now(); let wolfMs = 0; let hudMs = 0;
    const loop = (now: number) => {
      const dt = Math.min(100, now - last); last = now;
      let cur = sRef.current;
      if (held.current) tryStep(held.current, now);
      cur = sRef.current;
      const timed = passTime(cur, dt);
      wolfMs += dt;
      let next = timed;
      if (wolfMs > 380) {
        wolfMs = 0;
        const before = next.wolf?.at;
        next = wolfTick(next);
        anim.current.wolfFrom = before ? { ...before } : null; anim.current.wolfAt = now;
      }
      sRef.current = next;
      hudMs += dt;
      if (hudMs > 150 || next.encounter !== cur.encounter || next.ended !== cur.ended) { hudMs = 0; render(); }
      // draw
      const c = canvas.current;
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) {
          const a = anim.current;
          // a jump that was not a step (a new life, a test) puts you straight there
          if (a.to.x !== next.pos.x || a.to.y !== next.pos.y) { a.from = { ...next.pos }; a.to = { ...next.pos }; }
          const k = still ? 1 : Math.min(1, (now - a.at) / STEP_MS);
          const at = { x: a.from.x + (a.to.x - a.from.x) * k, y: a.from.y + (a.to.y - a.from.y) * k };
          const w = next.wolf;
          let wolfAt: { x: number; y: number } | null = null;
          if (w) {
            const wf = a.wolfFrom ?? w.at; const wk = Math.min(1, (now - a.wolfAt) / 300);
            wolfAt = { x: wf.x + (w.at.x - wf.x) * wk, y: wf.y + (w.at.y - wf.y) * wk };
          }
          drawFrame(ctx, region, next, { at, flip: a.flip, wolfAt, ms: still ? 0 : now, target: goalOf(next).target });
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [region]); // eslint-disable-line react-hooks/exhaustive-deps

  // the canvas keeps the width of the game's art and takes its height from the screen, so pixels stay square
  useEffect(() => {
    const el = box.current, c = canvas.current;
    if (!el || !c) return;
    // the layout size, not the on-screen box: while the map is turned over for a choice, the on-screen box is a thin
    // sliver, and fitting to that squashed the map flat (his bug, Dec 27)
    const fit = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (w < 40 || h < 40) return;
      const want = Math.max(96, Math.round(VIEW_W * h / w));
      if (c.width !== VIEW_W || c.height !== want) { c.width = VIEW_W; c.height = want; }
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // arrow keys and WASD walk; Space or Enter presses the action button
  const acts = actsHere(s);
  const actsRef = useRef(acts); actsRef.current = acts;
  useEffect(() => {
    const keyDir: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
    // two arrows held together walk on the corner between them
    const keys = new Set<Dir>();
    const combined = (): Move | null => {
      const v = keys.has('up') && !keys.has('down') ? 'up' : keys.has('down') && !keys.has('up') ? 'down' : '';
      const h = keys.has('left') && !keys.has('right') ? 'left' : keys.has('right') && !keys.has('left') ? 'right' : '';
      return ((v + h) || null) as Move | null;
    };
    const down = (e: KeyboardEvent) => {
      const d = keyDir[e.key];
      if (d) {
        e.preventDefault(); if (e.repeat) return;
        keys.add(d); const m = combined(); held.current = m;
        if (m) { lastStep.current = 0; tryStep(m, performance.now()); }
        return;
      }
      if ((e.key === ' ' || e.key === 'Enter') && actsRef.current[0] && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); set(act(sRef.current, actsRef.current[0].id)); }
    };
    const up = (e: KeyboardEvent) => { const d = keyDir[e.key]; if (d) { keys.delete(d); held.current = combined(); } };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // the flip to the scene waits a moment so you see where you were caught
  // an ambush gets a beat (his note, Dec 27: "I clicked before I could think"): the D-pad lets go, the map holds on
  // what happened for a moment, then turns over; the choices show what happened first and only take a tap once the
  // pack has arrived. The result waits for its animation too, and its button for a moment after.
  const enc = s.encounter;
  const [flipped, setFlipped] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!enc) { setFlipped(false); setReady(false); return; }
    held.current = null;
    const t = setTimeout(() => setFlipped(true), still ? 300 : 1100);
    return () => clearTimeout(t);
  }, [!!enc]); // eslint-disable-line react-hooks/exhaustive-deps
  const doneKey = enc?.done ? 'done' : 'open';
  useEffect(() => {
    setReady(false);
    if (!enc || !flipped) return;
    const t = setTimeout(() => setReady(true), still ? 600 : enc.done ? 1800 : 1500);
    return () => clearTimeout(t);
  }, [flipped, doneKey]); // eslint-disable-line react-hooks/exhaustive-deps

  (window as unknown as { __roam?: { state: () => RoamState; set: (f: (s: RoamState) => RoamState) => void; map: () => string; goal: () => unknown } }).__roam = {
    state: () => sRef.current, set: (f) => set(f(sRef.current)), map: () => region.toDataURL(), goal: () => goalOf(sRef.current),
  };

  // the D-pad is one touch surface: the way you walk follows your thumb's angle from its middle, eight ways, and you can
  // slide round it without lifting (his note, Dec 27: the pad felt clunky, and corners should walk too)
  const pad = useRef<HTMLDivElement | null>(null);
  const [padDir, setPadDir] = useState<Move | null>(null);
  const moveAt = (e: React.PointerEvent): Move | null => {
    const r = pad.current!.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) < r.width * 0.12) return null;
    const ways: Move[] = ['right', 'downright', 'down', 'downleft', 'left', 'upleft', 'up', 'upright'];
    return ways[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
  };
  const padDown = (e: React.PointerEvent) => {
    e.preventDefault();
    pad.current?.setPointerCapture(e.pointerId);
    const m = moveAt(e); held.current = m; setPadDir(m);
    if (m) { lastStep.current = 0; tryStep(m, performance.now()); }
  };
  const padMove = (e: React.PointerEvent) => {
    if (!pad.current?.hasPointerCapture(e.pointerId)) return;
    const m = moveAt(e);
    if (m !== held.current) { held.current = m; setPadDir(m); }
  };
  const release = () => { held.current = null; setPadDir(null); };
  const tod = timeOf(s.t);
  const meters = metersOf(s);
  const goal = goalOf(s);
  const [goalOpen, setGoalOpen] = useState(false);
  // the place's name drops in at the top as you walk into it, the way the old games did
  const loc = s.run.loc;
  const [sign, setSign] = useState<string | null>(null);
  useEffect(() => {
    setSign(placeName(loc));
    const t = setTimeout(() => setSign(null), still ? 1800 : 2600);
    return () => clearTimeout(t);
  }, [loc]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="roam" data-screen="roam" data-tod={tod}>
      <div className="roambar">
        <button className="barbtn" aria-label="Back to the title screen" onClick={p.onExit}>‹</button>
        <div className="roammeters">
          {(['health', 'food', 'water', 'energy'] as Meter[]).map((m) => (
            <div key={m} className={`roammeter ${meters[m] <= 25 ? 'low' : ''}`} role="meter" aria-label={METER_NAME[m]}
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(meters[m])} style={{ ['--tone' as string]: ICONS[m].color }}>
              <Icon kind={m} />
              <span className="roamtrack"><span className="roamfill" style={{ width: `${meters[m]}%` }} /></span>
            </div>
          ))}
        </div>
      </div>
      <div className={`roamflip ${flipped ? 'flipped' : ''}`}>
        <div className="roamface roamfront" ref={box}>
          <canvas ref={canvas} className="roammap" aria-label={`The map around you, at ${placeName(loc)}`} />
          {sign && !goalOpen && <div className="roamsign" key={sign} aria-live="polite">{sign}</div>}
          <button className="roamgoal" aria-expanded={goalOpen} aria-label={`Goal: ${goal.chip}. Tap for the steps.`} onClick={() => setGoalOpen((o) => !o)}>
            <Icon kind={goal.locked ? 'lock' : 'heart'} size={10} />{goal.chip}<span className="roamgoalmore" aria-hidden="true">{goalOpen ? '▴' : '▾'}</span>
          </button>
          {goalOpen && (
            <div className="roamgoalsheet" role="dialog" aria-label="Your goal">
              <b>{goal.goal}</b>
              <ol>
                {goal.steps.map((st) => (
                  <li key={st.label} className={st.state}>
                    <span className="mark" aria-hidden="true">{st.state === 'done' ? '✓' : st.state === 'now' ? '▸' : st.state === 'locked' ? '🔒' : '·'}</span>
                    <span className="steptext">{st.label}{st.why && <span className="why">{st.why}</span>}</span>
                    {st.note && <span className="note">{st.note}</span>}</li>
                ))}
              </ol>
              <div className="roamgoalnext">{goal.next}</div>
              <button className="btn" onClick={() => setGoalOpen(false)}>Back to the map</button>
            </div>
          )}
          {s.line && !s.ended && <div className="roamline" aria-live="polite">{s.line}</div>}
        </div>
        <div className="roamface roamback">{enc && <WolfScene s={s} />}</div>
      </div>
      <div className="roamcontrols">
        {enc && !flipped ? (
          <div className="roamchoices">
            <div className="roamhead roamalarm" role="alert"><b>{enc.title}</b> {enc.text}</div>
          </div>
        ) : enc && flipped ? (
          <div className={`roamchoices ${ready ? '' : 'wait'}`}>
            {enc.done && !ready ? (
              <div className="roamhead">…</div>
            ) : (
              <div className="roamhead"><b>{enc.done ? (enc.done.outcome === 'safe' ? 'Safe.' : enc.done.outcome === 'hurt' ? 'Hurt.' : 'Caught.') : enc.title}</b> {enc.done ? enc.done.text : enc.text}</div>
            )}
            {enc.done ? (
              ready && <button className="btn primary" onClick={() => set(closeEncounter(sRef.current))}>{enc.done.outcome === 'killed' ? 'See how it ended' : 'Back to the map'}</button>
            ) : enc.choices.map((c) => (
              <button key={c.id} className="btn" disabled={!ready} aria-disabled={!ready} onClick={() => { if (ready) set(choose(sRef.current, c.id)); }}>{c.label}<span className="hint">{c.hint}</span></button>
            ))}
          </div>
        ) : s.ended ? (
          <div className="roamchoices">
            <div className="roamhead"><b>{s.ended === 'won' ? 'You reached your goal.' : s.ended === 'died' ? 'Your life ends.' : 'The season is over.'}</b> {s.line}</div>
            <button className="btn primary" onClick={() => { const n = newRoam(undefined, p.species, p.sex); anim.current.from = { ...n.pos }; anim.current.to = { ...n.pos }; set(n); }}>Live again</button>
            <button className="btn" onClick={p.onPick}>Live as another animal</button>
            <button className="btn" onClick={p.onExit}>Back to the title</button>
          </div>
        ) : (
          <>
            <div className="dpad" role="group" aria-label="Walk" ref={pad} onPointerDown={padDown} onPointerMove={padMove}
              onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onContextMenu={(e) => e.preventDefault()}>
              {(['up', 'left', 'right', 'down'] as Dir[]).map((d) => (
                <span key={d} className={`dkey ${d} ${padDir?.includes(d) ? 'on' : ''}`} aria-hidden="true"><span className="dtri" /></span>
              ))}
              <span className="dhub" aria-hidden="true" />
            </div>
            <div className="roamacts">
              {acts[1] && (
                <button className={`roamact small ${ACT_CLASS[acts[1].id]}`} onClick={() => set(act(sRef.current, acts[1].id))}>
                  <span className="roamactball"><Icon kind={acts[1].icon} size={16} /></span><span className="roamactlabel">{acts[1].label}</span>
                </button>
              )}
              {acts[0] && (
                <button className={`roamact ${ACT_CLASS[acts[0].id]}`} data-act={acts[0].id} onClick={() => set(act(sRef.current, acts[0].id))}>
                  <span className="roamactball"><Icon kind={acts[0].icon} size={26} /></span><span className="roamactlabel">{acts[0].label}</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}


/**
 * Free roam's own start: pick an animal, then that same button becomes the female or male picker (his rule, Dec 17:
 * plain Female and Male, always with the symbols). A stag is the one deer life free roam has for now.
 */
function Picker(p: { onPick: (sp: RoamSpecies, sex: Sex) => void; onExit: () => void }) {
  const [open, setOpen] = useState<RoamSpecies | null>(null);
  return (
    <div className="roam roampick" data-screen="roam-pick">
      <div className="roambar"><button className="barbtn" aria-label="Back to the title screen" onClick={p.onExit}>‹</button><b>Who will you be?</b></div>
      <div className="roampicklist">
        {ROAM_SPECIES.map((sp) => (
          <div key={sp} className={`roampickrow ${open === sp ? 'open' : ''}`}>
            {open === sp ? (
              <div className="roamsexes" role="group" aria-label={`${SPECIES[sp].name}: female or male`}>
                {sp !== 'deer' && <button className="btn" onClick={() => p.onPick(sp, 'female')}>♀ Female</button>}
                <button className="btn" onClick={() => p.onPick(sp, 'male')}>♂ Male</button>
              </div>
            ) : (
              <button className="btn roampickbtn" data-sp={sp} onClick={() => setOpen(sp)}>
                <PixelSprite id={sp as SpriteId} /> <span>{SPECIES[sp].name}</span>
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A small sprite drawn from the game's own art, for the picker. */
function PixelSprite(p: { id: SpriteId }) {
  const rows = SPRITES[p.id];
  return (
    <svg className="roampicksprite" viewBox={`0 0 ${rows[0].length} ${rows.length}`} width={32} height={32} shapeRendering="crispEdges" aria-hidden="true">
      {rows.flatMap((r, y) => [...r].map((c, x) => (c !== '.' && PAL[c] ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={PAL[c]} /> : null)))}
    </svg>
  );
}

export default function RoamDemo(p: { onExit: () => void }) {
  const q = new URLSearchParams(location.search);
  const want = q.get('sp') as RoamSpecies | null;
  const [life, setLife] = useState<{ species: RoamSpecies; sex: Sex } | null>(
    want && (ROAM_SPECIES as readonly string[]).includes(want) ? { species: want, sex: q.get('sex') === 'female' ? 'female' : 'male' } : null);
  if (!life) return <Picker onPick={(species, sex) => setLife({ species, sex })} onExit={p.onExit} />;
  return <RoamGame key={`${life.species}-${life.sex}`} species={life.species} sex={life.sex} onExit={p.onExit} onPick={() => setLife(null)} />;
}
