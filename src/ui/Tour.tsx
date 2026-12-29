import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// The first-play tour (1.16): a spotlight walks over each part of the Play screen with one short line on what it
// does. It shows once, on the first life, before the first action. Skip ends it at any step, and Settings can bring
// it back. While it is up it takes the keyboard and the pointer, so nothing behind it can be pressed by mistake.

export interface TourStep {
  /** Which part of the screen to light up. Steps whose part is not on screen are left out. */
  target: string;
  title: string;
  text: string;
  /**
   * 2.8.0 (his note, Dec 22: "It's show, not tell"): a step the player does. The tour lets taps through to the game,
   * shows no Next, and moves on by itself once this turns true. start runs as the step begins.
   */
  done?: () => boolean;
  start?: () => void;
  /**
   * 2.8.0 (his note, Dec 22: an arrow to where the player must tap, and everything else off): the exact spot to tap,
   * in page pixels, when it is not a whole element (a spot on the board). Without it the step's target is the spot.
   */
  spot?: () => Box | null;
  /** the spot is round (a spot on the board) */
  round?: boolean;
  /**
   * 2.8.0 (his note, Dec 22: let them see what their tap did before the next tip): how long the tour waits, with the
   * screen still locked, once the step is done. 900 ms if not given.
   */
  beat?: number;
}

/** The tour's steps for a life, in order. Only parts that are on screen right now are kept. */
export function tourSteps(name: string | undefined, doc: Pick<Document, 'querySelector'> = document): TourStep[] {
  // the board build has a tour of its own, one the player does (boardTour in App)
  const you = name ? `This is ${name}` : 'This is you';
  const top: TourStep[] = [
    { target: '[data-panel="environment"] .scenestage', title: you,
      text: 'Your animal lives here. Predators, mates and weather show up in this scene.' },
    { target: '[data-panel="topbar"] .place', title: 'Where you are',
      text: 'The place you are in now. The map below shows where you can go.' },
  ];
  const all: TourStep[] = [
    ...top,
    { target: '[data-panel="topbar"] .when', title: 'When',
      text: 'The turn, out of how many this life can last, then the season and the weather.' },
    { target: '[data-panel="topbar"] .goalpill', title: 'Your goal',
      text: 'What this species has to do to win. Tap it to see each step and what is in your way.' },
    { target: '[data-panel="status"]', title: 'Status',
      text: 'It warns you when Food, Energy or Safety run low. Tap it to see every meter.' },
    { target: '[data-panel="scene-bars"]', title: 'Health and Food',
      text: 'Food drops as time passes. If Health reaches zero, this life ends.' },
    { target: '.cornermap', title: 'The map',
      text: 'Nearby places, with their danger and food. Tap it to look around or travel.' },
    { target: '[data-panel="environment"] .eventbox', title: 'This turn',
      text: 'What is happening around you right now.' },
    { target: '[data-panel="feed"]', title: 'What just happened',
      text: 'Each turn adds a line here, newest at the bottom. Tap a line to read all of it.' },
    { target: '[data-panel="actions"]', title: 'Your choices',
      text: 'Pick one action each turn. The ⓘ on a button says what it does.' },
    { target: '.dock .logbtn', title: 'Log',
      text: 'Everything that has happened in this life, turn by turn.' },
    { target: '[data-panel="topbar"] .barbtn[aria-label="Guide"]', title: 'Help',
      text: '? opens the full guide. ☰ goes to the menu, and your life is saved.' },
  ];
  return all.filter((s) => !!doc.querySelector(s.target));
}

export interface Box { top: number; left: number; width: number; height: number }

const PAD = 6;
const GAP = 12;

function measure(sel: string): Box | null {
  const el = document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
}

function measureStep(step: TourStep): Box | null {
  if (!step.spot) return measure(step.target);
  const b = step.spot();
  if (!b) return measure(step.target);
  return { top: b.top - 2, left: b.left - 2, width: b.width + 4, height: b.height + 4 };
}

const same = (a: Box | null, b: Box | null) => !!a && !!b && Math.abs(a.top - b.top) < 1 && Math.abs(a.left - b.left) < 1
  && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1;

/** A pixel-art arrow, drawn in the game's own blocky style: a shaft and a stepped head, with a dark outline. */
function TourArrow(p: { x: number; y: number; up: boolean }) {
  // 7 x 9 art pixels at 4 css px each; the tip is at the bottom middle (or the top, flipped)
  const px = 4;
  const fill = ['..XXX..', '..XXX..', '..XXX..', '..XXX..', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
  const w = 9 * px, h = (fill.length + 2) * px;
  const cells: { x: number; y: number; dark: boolean }[] = [];
  const at = (x: number, y: number) => fill[y]?.[x] === 'X';
  for (let y = -1; y <= fill.length; y++) for (let x = -1; x <= 7; x++) {
    if (at(x, y)) cells.push({ x, y, dark: false });
    else if ([-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => at(x + dx, y + dy)))) cells.push({ x, y, dark: true });
  }
  return (
    <div className={`tourarrow ${p.up ? 'up' : 'down'}`} aria-hidden="true"
      style={{ left: p.x - w / 2, top: p.up ? p.y + 2 : p.y - h - 2, width: w, height: h }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges">
        {cells.map((c) => <rect key={`${c.x},${c.y}`} x={(c.x + 1) * px} y={(c.y + 1) * px} width={px} height={px}
          fill={c.dark ? '#14100a' : 'var(--accent)'} />)}
      </svg>
    </div>
  );
}

/** Where the speech bubble goes: below the lit part if there is room, else above, else inside its lower edge. */
export function bubblePlace(box: Box, bubbleH: number, bubbleW: number, vw: number, vh: number): { top: number; left: number; side: 'below' | 'above' | 'inside' } {
  const below = vh - (box.top + box.height);
  const above = box.top;
  let top: number;
  let side: 'below' | 'above' | 'inside';
  if (below >= bubbleH + GAP + 8 && below >= above) { top = box.top + box.height + GAP; side = 'below'; }
  else if (above >= bubbleH + GAP + 8) { top = box.top - bubbleH - GAP; side = 'above'; }
  else if (below >= bubbleH + GAP + 8) { top = box.top + box.height + GAP; side = 'below'; }
  else { top = Math.max(8, Math.min(vh - bubbleH - 8, box.top + box.height - bubbleH - GAP)); side = 'inside'; }
  const left = Math.max(8, Math.min(vw - bubbleW - 8, box.left + box.width / 2 - bubbleW / 2));
  return { top, left, side };
}

/**
 * The tour itself. Drawn over the whole page (outside the game's own box, so a framed or scaled game cannot shift
 * it). onDone gets whether it was skipped and how many steps were seen.
 */
export function Tour(p: { steps: TourStep[]; onDone: (skipped: boolean, seen: number) => void;
  /** 2.8.0: while something needs the player (a card, a hunter), a doing step steps aside and waits */
  paused?: boolean }) {
  const { steps, onDone } = p;
  const [i, setI] = useState(0);
  // between a step the player did and the next tip: nothing shows, nothing can be pressed, the game plays out
  const [resting, setResting] = useState(false);
  const [box, setBox] = useState<Box | null>(null);
  const [bubble, setBubble] = useState({ w: 320, h: 140 });
  const bubbleRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const step = steps[i];
  const last = i === steps.length - 1;

  const finish = useCallback((skipped: boolean) => onDone(skipped, i + 1), [onDone, i]);
  const next = useCallback(() => (last ? finish(false) : setI((n) => n + 1)), [last, finish]);
  const back = useCallback(() => setI((n) => Math.max(0, n - 1)), []);

  // light up the step's part, and follow it if the screen resizes or scrolls
  useLayoutEffect(() => {
    if (!step) return;
    const update = () => setBox((b) => { const n = measureStep(step); return same(b, n) ? b : n; });
    update();
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(update) : 0;
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    const el = document.querySelector(step.target);
    const ro = typeof ResizeObserver === 'function' && el ? new ResizeObserver(update) : null;
    if (ro && el) ro.observe(el);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      ro?.disconnect();
    };
  }, [step]);

  // the bubble's own size, so it can sit clear of the lit part
  useLayoutEffect(() => {
    const b = bubbleRef.current;
    if (!b) return;
    const r = b.getBoundingClientRect();
    if (r.width && r.height && (Math.abs(r.width - bubble.w) > 1 || Math.abs(r.height - bubble.h) > 1)) setBubble({ w: r.width, h: r.height });
  });

  useEffect(() => { nextRef.current?.focus(); }, [i]);

  // a doing step: it begins, then moves on by itself once the player has done it
  const doing = !!step?.done;
  useEffect(() => {
    if (!step?.done) return;
    step.start?.();
    // a step whose part is not on screen, or cannot be pressed, for a few seconds is passed over, so the tour never sticks
    let missing = 0;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const t = setInterval(() => {
      if (step.done!()) {
        clearInterval(t); setResting(true);
        rest = setTimeout(() => { setResting(false); next(); }, step.beat ?? 900);
        return;
      }
      // the spot can move as the board settles or zooms, so the light and the arrow follow it
      setBox((b) => { const n = measureStep(step); return same(b, n) ? b : n; });
      const el = document.querySelector(step.target);
      const off = !el || !!el.querySelector('button:disabled') && !el.querySelector('button:not(:disabled):not(.infobtn)');
      missing = off && !p.paused ? missing + 1 : 0;
      if (missing > 20) { clearInterval(t); next(); }
    }, 150);
    return () => { clearInterval(t); if (rest) clearTimeout(rest); };
  }, [step, next]); // eslint-disable-line react-hooks/exhaustive-deps

  // the game behind the tour is out of reach while it is up, except on a step the player does there
  useEffect(() => {
    if (doing) return;
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    return () => root?.removeAttribute('inert');
  }, [doing]);

  // the tour takes the keyboard: Enter, Space or → go on, ← goes back, Esc skips. Nothing reaches the game.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') return;
      // on a step the player does, only the one spot can be pressed, so the keys reach nothing but Esc, which skips
      if (doing) {
        if (e.target instanceof window.Element && e.target.closest('.tour button')) return;
        e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') finish(true); return;
      }
      const onControl = e.target instanceof window.Element && !!e.target.closest('.tour button');
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); finish(true); }
      else if (e.key === 'ArrowRight' || ((e.key === 'Enter' || e.key === ' ') && !onControl)) { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
      else if (!onControl || (e.key !== 'Enter' && e.key !== ' ')) e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [next, back, finish, doing]);

  if (!step || (doing && p.paused)) return null;
  if (resting) return createPortal(<div className="tour doing resting" aria-hidden="true"><div className="tourblock" style={{ inset: 0 }} /></div>, document.body);
  const vw = window.innerWidth || 400;
  const vh = window.innerHeight || 700;
  const lit = box ?? { top: vh / 2, left: vw / 2, width: 0, height: 0 };
  // on a step the player does, the bubble keeps clear of the arrow too
  const whole = doing && step.spot ? measure(step.target) : null;
  const anchor = whole ?? lit;
  const roomy = whole ? whole : doing && box ? (box.top > 52 ? { ...anchor, top: anchor.top - 44, height: anchor.height + 44 } : { ...anchor, height: anchor.height + 44 }) : anchor;
  const place = bubblePlace(roomy, bubble.h, bubble.w, vw, vh);

  return createPortal(
    <div className={`tour ${doing ? 'doing' : ''}`} role="dialog" aria-modal={!doing} aria-labelledby="tour-title" aria-describedby="tour-text" data-panel="tour">
      <div className={`tourlight ${doing && step.round ? 'round' : ''}`} aria-hidden="true" style={{ top: lit.top, left: lit.left, width: lit.width, height: lit.height }} />
      {doing && box && <>
        {/* everything but the one spot is out of reach (his note, Dec 22) */}
        <div className="tourblock" style={{ top: 0, left: 0, right: 0, height: Math.max(0, box.top) }} />
        <div className="tourblock" style={{ top: box.top + box.height, left: 0, right: 0, bottom: 0 }} />
        <div className="tourblock" style={{ top: box.top, left: 0, width: Math.max(0, box.left), height: box.height }} />
        <div className="tourblock" style={{ top: box.top, left: box.left + box.width, right: 0, height: box.height }} />
        <TourArrow x={box.left + box.width / 2} y={box.top > 52 ? box.top : box.top + box.height} up={box.top <= 52} />
      </>}
      <div ref={bubbleRef} key={i} className={`tourbubble ${place.side}`} style={{ top: place.top, left: place.left }}>
        <div className="tourcount" aria-hidden="true">{i + 1} / {steps.length}</div>
        <h2 id="tour-title" className="tourtitle">{step.title}</h2>
        <p id="tour-text" className="tourtext">{step.text}</p>
        <div className="touracts">
          <button type="button" className="linkbtn tourskip" onClick={() => finish(true)}>Skip tour</button>
          <span className="tourspace" />
          {!doing && i > 0 && !steps[i - 1].done && <button type="button" className="btn tourback" onClick={back}>Back</button>}
          {!doing && <button ref={nextRef} type="button" className="btn primary tournext" onClick={next}>{last ? 'Start playing' : 'Next'}</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
