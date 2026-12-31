// The practice clearing (his note, Dec 29, on the first tour: "There are too many elements to focus on the tutorial.
// A sample of all elements would be nice. A controlled environment for the walkthrough."). Before an account's first
// free-roam life: a small, quiet clearing with one of each thing, and the screen's parts brought in one step at a
// time (the stick, then food and the action button, water, a curious find, the sun, a slow fox, the goal and the
// little map). Skippable; once per account; "Start my life" goes on to the real first life.
import { useEffect, useMemo, useRef, useState } from 'react';
import { reducedMotion } from '../motion';
import { LOCATIONS, SPECIES } from '../../engine/data';
import { playSfx, setBackdrop } from '../sound/audio';
import { drawPractice, lightAt, paintPractice } from './roamDraw';
import { ACT_CLASS, BackChevron, ICONS, Icon, METER_NAME, PixelDisc, STICK_FEEL, fitPixels, moveOfAngle, moveWithHold, shrinkPixels, stickSense } from './roamHud';
import { SeasonClock } from './SeasonClock';
import { trackPractice } from './roamEvents';
import { PH, PW, P_DRINK, P_FIND, P_FOOD, P_FOX_FROM, P_START, pByWater, pGround, pInCover, pWalkable } from './practiceMap';
import { ALL_FACTS, MOVE, goalOf, loadNotes, newRoam, saveNotes, type Act, type Meter, type Move, type Pos, type RoamSpecies, type Sex } from './roamWorld';

const VIEW_W = 128;
const WALK_MS = 240, TROT_MS = 170;
/** a practice day goes by in this long, so night comes soon after the sun step starts */
const DAY_MS = 26_000;
const SLEEP_MS = 2600;
/** the fox takes a step this often: slow, so there is time to reach the grass */
const FOX_MS = 950;
/** the find here: the mouse's gnawed pine cone, a true fact for the Field notes */
const FIND_ID = 'nest:3';

type StepId = 'walk' | 'eat' | 'drink' | 'find' | 'sun' | 'hide' | 'goal' | 'ready';
const STEPS: StepId[] = ['walk', 'eat', 'drink', 'find', 'sun', 'hide', 'goal', 'ready'];
const COUNTED = STEPS.length - 1;
const at = (id: StepId) => STEPS.indexOf(id);

/** What each animal eats on the practice food spot, by the food's own sprite. */
const FOOD_LOOK: Record<RoamSpecies, string> = { mouse: 'seeds', dormouse: 'berries', hare: 'clover', deer: 'grass', moose: 'leaves', wolf: 'carcass', tiger: 'carcass', hawk: 'carcass', mayfly: 'reeds' };
const lookOf = (sp: RoamSpecies, sex: Sex) => (sp === 'deer' ? (sex === 'male' ? 'stag_young' : 'hind') : sp);

interface Enc { phase: 'pick' | 'done'; title: string; text: string }

export function RoamPractice(p: { species: RoamSpecies; sex: Sex; lives?: number; onDone: () => void; onExit: () => void }) {
  const still = reducedMotion();
  const [touch, setTouch] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const [meters, setMeters] = useState<Record<Meter, number>>({ health: 100, food: 45, water: 30, energy: 70 });
  const [pos, setPos] = useState<Pos>(P_START);
  const [ate, setAte] = useState(false);
  const [found, setFound] = useState(false);
  const [note, setNote] = useState(false);
  const [sleeping, setSleeping] = useState(false);
  const [enc, setEnc] = useState<Enc | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [, tick] = useState(0);
  const walked = useRef(0);
  const tRef = useRef(0.3);
  const fox = useRef<{ at: Pos; from: Pos; movedAt: number; leaving: boolean } | null>(null);
  const anim = useRef({ from: { ...P_START }, to: { ...P_START }, at: 0, dur: WALK_MS, flip: false, steps: 0 });
  const held = useRef<Move | null>(null);
  const holdMs = useRef(WALK_MS);
  const lastStep = useRef(0);
  const sleepFx = useRef<{ start: number; from: number } | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const region = useMemo(() => paintPractice(), []);
  const goal = useMemo(() => goalOf(newRoam(7, p.species, p.sex)), [p.species, p.sex]);
  const fact = ALL_FACTS.find((f) => f.id === FIND_ID);
  // what the player has already done, so a tip for it never comes up (his iPhone play, Dec 30: "automatically phase out
  // tutorial tips once the user has performed that action")
  const done = useRef(new Set<StepId>());
  // the step's card fades while something else holds the eye, and once its own action is done
  const [cardGone, setCardGone] = useState(false);
  const showMeters = i >= at('eat') || done.current.has('eat') || done.current.has('drink'), showClock = i >= at('sun'), showGoal = i >= at('goal');

  // each step reached, and how the last was left: done by doing it, or by Next (his rule, Dec 29: "build it observable")
  const began = useRef(performance.now());
  const how = useRef<'did' | 'next'>('did');
  const next = (by: 'did' | 'next' = 'did') => {
    how.current = by; setGoalOpen(false); setCardGone(false);
    setI((n) => { let k = n + 1; while (k < at('goal') && done.current.has(STEPS[k])) k++; return Math.min(STEPS.length - 1, k); });
  };
  /** an action done: its tip goes, now if it is up, or before it ever shows */
  const did = (id: StepId) => { done.current.add(id); if (STEPS[iRef.current] === id) setCardGone(true); };
  const who = { species: p.species, sex: p.sex, life_number: (p.lives ?? 0) + 1, first_life: (p.lives ?? 0) === 0 };
  useEffect(() => { trackPractice('practice_start', who); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (i > 0) trackPractice('practice_step', { ...who, step, index: i + 1, left_by: how.current, seconds: Math.round((performance.now() - began.current) / 1000) }); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  const seconds = () => Math.round((performance.now() - began.current) / 1000);
  const finish = () => { trackPractice('practice_done', { ...who, seconds: seconds(), fox: foxHow.current ?? undefined }); p.onDone(); };
  const skip = () => { trackPractice('practice_skip', { ...who, step, index: i + 1, seconds: seconds() }); p.onDone(); };
  const leave = () => { trackPractice('practice_exit', { ...who, step, index: i + 1, seconds: seconds() }); p.onExit(); };
  const foxHow = useRef<string | null>(null);
  // the quiet of a still glade under the practice
  useEffect(() => { setBackdrop({ kind: 'place', biome: LOCATIONS.sheltered_glen.biome, place: 'sheltered_glen', season: 'spring', winter: false }); }, []);
  // each step's start: the sun runs only on its own step; the fox comes on its own
  useEffect(() => {
    if (step === 'sun') tRef.current = 0.5;
    if (step === 'hide') { tRef.current = 0.3; fox.current = { at: { ...P_FOX_FROM }, from: { ...P_FOX_FROM }, movedAt: performance.now(), leaving: false }; }
    if (step === 'goal' || step === 'ready') tRef.current = 0.3;
    // past the hunter's step (met or skipped with Next), the fox walks off and comes no more
    if (step !== 'hide' && fox.current) { fox.current.leaving = true; fox.current.movedAt = 0; }
  }, [step]);

  const acts: Act[] = [];
  if (!enc && !sleeping) {
    // eating and drinking work from the first step: a player who gets there early has learned it, and skips its tip
    if (!ate && pos.x === P_FOOD.x && pos.y === P_FOOD.y) acts.push({ id: 'eat', label: 'Eat', icon: 'leaf' });
    if (pByWater(pos)) acts.push({ id: 'drink', label: 'Drink', icon: 'drop' });
    const tod = tRef.current;
    if (i >= at('sun') && (tod >= 0.68 || tod < 0.04)) acts.push({ id: 'sleep', label: 'Sleep', icon: 'moon' });
  }
  const doAct = (id: string) => {
    if (id === 'eat') { did('eat'); setAte(true); setMeters((m) => ({ ...m, food: Math.min(100, m.food + 40) })); playSfx('eat'); if (step === 'eat') setTimeout(next, 900); }
    if (id === 'drink') { did('drink'); setMeters((m) => ({ ...m, water: 96 })); playSfx('drips'); if (step === 'drink') setTimeout(next, 900); }
    if (id === 'sleep') {
      held.current = null; playSfx('rest'); setSleeping(true); did('sun');
      sleepFx.current = { start: performance.now(), from: tRef.current };
      setTimeout(() => { sleepFx.current = null; tRef.current = 0.06; setSleeping(false); setMeters((m) => ({ ...m, energy: 100 })); if (STEPS[iRef.current] === 'sun') next(); }, still ? 600 : SLEEP_MS);
    }
  };
  const iRef = useRef(i); iRef.current = i;
  const actsRef = useRef(acts); actsRef.current = acts;
  const encRef = useRef(enc); encRef.current = enc;

  // walking: one tile at a time, as in the valley
  const tryStep = (m: Move, now: number) => {
    if (encRef.current || sleepFx.current) return;
    if (now - lastStep.current < holdMs.current) return;
    const a = anim.current, d = MOVE[m];
    const to = { x: a.to.x + d.x, y: a.to.y + d.y };
    if (d.x !== 0) a.flip = d.x < 0;
    if (!pWalkable(to) || (d.x && d.y && (!pWalkable({ x: a.to.x + d.x, y: a.to.y }) || !pWalkable({ x: a.to.x, y: a.to.y + d.y })))) return;
    lastStep.current = now;
    a.from = { ...a.to }; a.to = to; a.at = now; a.dur = holdMs.current; a.steps++;
    setPos(to);
    walked.current++;
    if (STEPS[iRef.current] === 'walk' && walked.current >= 3) next();
  };
  // stepping onto the find
  useEffect(() => {
    if (found || pos.x !== P_FIND.x || pos.y !== P_FIND.y) return;
    setFound(true); setNote(true); playSfx('notice'); did('find');
    try { saveNotes([...new Set([...loadNotes(), FIND_ID])]); } catch { /* notes stay as they were */ }
    const t = setTimeout(() => setNote(false), 4600);
    if (step === 'find') setTimeout(next, 1800);
    return () => clearTimeout(t);
  }, [pos.x, pos.y]); // eslint-disable-line react-hooks/exhaustive-deps

  // the loop: time, the fox, and the frame
  useEffect(() => {
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(100, now - last); last = now;
      if (held.current) tryStep(held.current, now);
      const st = STEPS[iRef.current];
      if (st === 'sun' && !sleepFx.current) { tRef.current = (tRef.current + dt / DAY_MS) % 1; }
      // the fox: a slow walk toward you; when it is close, you pick how to get away
      const fx = fox.current;
      if (fx && !encRef.current && now - fx.movedAt > FOX_MS) {
        const me = anim.current.to;
        if (fx.leaving) {
          fx.from = fx.at; fx.at = { x: fx.at.x + 1, y: fx.at.y }; fx.movedAt = now;
          if (fx.at.x > PW + 1) fox.current = null;
        } else if (Math.abs(fx.at.x - me.x) + Math.abs(fx.at.y - me.y) <= 2) {
          held.current = null;
          setNote(false); // one card at a time: the find's card goes when the fox comes
          setEnc({ phase: 'pick', title: 'A fox!', text: 'It has come close, and it is looking your way.' });
          playSfx('threat_fox');
        } else {
          const opts = [{ x: Math.sign(me.x - fx.at.x), y: 0 }, { x: 0, y: Math.sign(me.y - fx.at.y) }].filter((d) => d.x || d.y)
            .map((d) => ({ x: fx.at.x + d.x, y: fx.at.y + d.y })).filter((q) => pGround(q) !== 'tree' && pGround(q) !== 'water' && pGround(q) !== 'edge');
          if (opts.length) { fx.from = fx.at; fx.at = opts[Math.floor(now / 1000) % opts.length]; fx.movedAt = now; }
        }
      }
      const c = canvas.current, ctx = c?.getContext('2d');
      if (ctx) {
        const a = anim.current;
        const k = still ? 1 : Math.min(1, (now - a.at) / a.dur), e = 1 - (1 - k) * (1 - k);
        const me = { x: a.from.x + (a.to.x - a.from.x) * e, y: a.from.y + (a.to.y - a.from.y) * e };
        let foxView: { at: Pos; flip: boolean; moving: boolean } | null = null;
        if (fox.current) {
          const f = fox.current, fk = Math.min(1, (now - f.movedAt) / 500);
          foxView = { at: { x: f.from.x + (f.at.x - f.from.x) * fk, y: f.from.y + (f.at.y - f.from.y) * fk }, flip: f.leaving ? false : f.at.x <= f.from.x, moving: !still && fk < 1 };
        }
        let t = tRef.current;
        if (sleepFx.current) { const q = Math.min(1, (now - sleepFx.current.start) / SLEEP_MS); t = q < 0.4 ? Math.max(sleepFx.current.from, 0.9) : q < 0.85 ? 0.95 + (q - 0.4) / 0.45 * 0.05 : 0.02; }
        const s = STEPS[iRef.current];
        drawPractice(ctx, region, {
          at: me, flip: a.flip, moving: !still && k < 1, walkMs: (a.steps * 2 + (k >= 0.5 ? 1 : 0)) * 125, ms: still ? 0 : now, t, look: lookOf(p.species, p.sex),
          food: ateRef.current ? null : FOOD_LOOK[p.species], glowFood: iRef.current >= at('eat') && !ateRef.current, glowWater: s === 'drink',
          find: foundRef.current ? null : 'cone', fox: foxView, marker: s === 'walk' || lightAt(t).night > 0.5,
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const hud = setInterval(() => tick((n) => n + 1), 200);
    return () => { cancelAnimationFrame(raf); clearInterval(hud); };
  }, [region]); // eslint-disable-line react-hooks/exhaustive-deps
  const ateRef = useRef(ate); ateRef.current = ate;
  const foundRef = useRef(found); foundRef.current = found;

  // the canvas keeps the game's art width and takes its height from the screen, so pixels stay square
  useEffect(() => {
    const el = box.current, c = canvas.current;
    if (!el || !c) return;
    const fit = () => { const w = el.clientWidth, h = el.clientHeight; if (w < 40 || h < 40) return; fitPixels(c, w, h, VIEW_W); };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // keys: arrows or W A S D to walk, Space for the button, 1 and 2 for a choice, Enter for Next
  useEffect(() => {
    const keyDir: Record<string, 'up' | 'down' | 'left' | 'right'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
    const keys = new Set<string>();
    const combined = (): Move | null => {
      const u = keys.has('up'), dn = keys.has('down'), l = keys.has('left'), r = keys.has('right');
      const v = u && !dn ? 'up' : dn && !u ? 'down' : '', h = l && !r ? 'left' : r && !l ? 'right' : '';
      return (v && h ? `${v}${h}` : v || h || null) as Move | null;
    };
    const down = (e: KeyboardEvent) => {
      const dd = keyDir[e.key];
      if (dd) { e.preventDefault(); keys.add(dd); held.current = combined(); holdMs.current = WALK_MS; tryStep(held.current!, performance.now()); return; }
      if (e.repeat) return;
      if (e.key === ' ') { e.preventDefault(); const a0 = actsRef.current[0]; if (a0) doActRef.current(a0.id); }
      else if (/^[12]$/.test(e.key) && encRef.current?.phase === 'pick') { e.preventDefault(); chooseRef.current(e.key === '1' ? 'hide' : 'run'); }
    };
    const up = (e: KeyboardEvent) => { const dd = keyDir[e.key]; if (dd) { keys.delete(dd); held.current = combined(); } };
    const touched = (e: PointerEvent) => { if (e.pointerType === 'touch') setTouch(true); };
    const away = () => { keys.clear(); held.current = null; };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('pointerdown', touched); window.addEventListener('blur', away);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('pointerdown', touched); window.removeEventListener('blur', away); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // the fox, met: hiding works in cover; running works, but it tires you
  const choose = (id: 'hide' | 'run') => {
    const cover = pInCover(anim.current.to);
    foxHow.current = id === 'run' ? 'run' : cover ? 'hid' : 'seen';
    if (id === 'run') { setMeters((m) => ({ ...m, energy: Math.max(10, m.energy - 15) })); setEnc({ phase: 'done', title: 'Safe.', text: 'You dart away. Running works, but it costs energy.' }); }
    else if (cover) setEnc({ phase: 'done', title: 'Safe.', text: 'You keep still in the cover. The fox sniffs, and walks on.' });
    else setEnc({ phase: 'done', title: 'Seen.', text: 'There is no cover here, so the fox sees you. This one is only playing. Next time, hide in the tall grass.' });
    playSfx(id === 'hide' && !cover ? 'warning' : id === 'hide' ? 'hide_rustle' : 'escape');
  };
  const doActRef = useRef(doAct); doActRef.current = doAct;
  const chooseRef = useRef(choose); chooseRef.current = choose;
  const afterFox = () => { did('hide'); setEnc(null); if (fox.current) { fox.current.leaving = true; fox.current.movedAt = 0; } if (step === 'hide') next(); };

  // the thumbstick, as in the valley
  const stick = useRef<HTMLDivElement | null>(null);
  const sense = useRef(stickSense());
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const stickAt = (e: React.PointerEvent) => {
    const r = stick.current!.getBoundingClientRect(), R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const feel = STICK_FEEL[sense.current];
    const d = Math.hypot(dx, dy), lim = R * feel.throw;
    if (d > lim) { dx *= lim / d; dy *= lim / d; }
    setKnob({ x: dx, y: dy });
    const push = Math.min(1, d / lim);
    if (push < feel.dead) { held.current = null; return; }
    held.current = moveWithHold(Math.atan2(dy, dx), held.current, feel.turn);
    holdMs.current = Math.round(WALK_MS - (WALK_MS - TROT_MS) * Math.max(0, (push - feel.trot) / (1 - feel.trot)));
  };
  const stickDown = (e: React.PointerEvent) => { e.preventDefault(); stick.current?.setPointerCapture(e.pointerId); stickAt(e); if (held.current) { lastStep.current = 0; tryStep(held.current, performance.now()); } };
  const stickMove = (e: React.PointerEvent) => { if (stick.current?.hasPointerCapture(e.pointerId)) stickAt(e); };
  const stickUp = () => { held.current = null; setKnob({ x: 0, y: 0 }); };
  useEffect(() => { if (enc) { held.current = null; setKnob({ x: 0, y: 0 }); } }, [!!enc]); // eslint-disable-line react-hooks/exhaustive-deps

  (window as unknown as { __practice?: unknown }).__practice = {
    step: () => STEPS[iRef.current], pos: () => anim.current.to, set: (q: Pos) => { anim.current.from = { ...q }; anim.current.to = { ...q }; setPos(q); },
    t: () => tRef.current, setT: (t: number) => { tRef.current = t; }, fox: () => fox.current?.at ?? null, next: () => next('next'), act: (id: string) => doActRef.current(id), choose: (id: 'hide' | 'run') => chooseRef.current(id),
  };

  const young = `a young ${(SPECIES[p.species]?.name ?? p.species).toLowerCase()}`;
  const TEXT: Record<StepId, { title: string; text: string }> = {
    walk: { title: 'Walk', text: touch ? 'Drag the round stick to walk. Try walking to the bush.' : 'Walk with the arrow keys, or W A S D. Try walking to the bush.' },
    eat: { title: 'Eat', text: `The yellow markers show food. Stand on the food, and a button shows what you can do there. ${touch ? 'Tap it' : 'Press Space'} to eat.` },
    drink: { title: 'Drink', text: 'The blue bar is your water. Walk to the pond and drink before it runs out.' },
    find: { title: 'Curious finds', text: 'Something small lies on the ground, with a sparkle. Walk over it to find out what it is. Each find adds a true fact to your Field notes.' },
    sun: { title: 'Day and night', text: 'The sun moves while you walk, and night falls. Here a day goes by fast. When it gets dark, sleep somewhere safe.' },
    hide: { title: 'A hunter', text: 'A fox is coming. Walk into the tall grass, then pick Hide when it finds you. This fox is slow, and only playing.' },
    goal: { title: 'Your goal', text: 'The yellow box at the top is your goal. Tap it for the steps. The little map shows where things are.' },
    ready: { title: "You're ready", text: `That is everything you need. Your real life starts now, as ${young} in the Taiga.` },
  };
  const card = TEXT[step];
  // the sun step's card sits low, so the sun clock it is about stays in view (his live play, Dec 29)
  const low = i >= at('goal') || step === 'sun';
  // one thing at a time: the tip steps back while a find, the fox, sleep or the goal sheet is up, and once it is done
  const faded = cardGone || note || !!enc || sleeping;
  const tod = tRef.current;

  return (
    <div className={`roam roampractice ${touch ? 'touch' : 'keys'}`} data-screen="roam-practice" data-step={step}>
      <div className="roambar">
        <button className="barbtn" aria-label="Back to home" onClick={leave}><BackChevron /></button>
        {showMeters && (
          <div className="roammeters">
            {(['health', 'food', 'water', 'energy'] as Meter[]).map((m) => (
              <div key={m} className={`roammeter ${meters[m] <= 25 ? 'low' : ''}`} role="meter" aria-label={METER_NAME[m]}
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(meters[m])} style={{ ['--tone' as string]: ICONS[m].color }}>
                <Icon kind={m} />
                <span className="roamtrack"><span className="roamfill" style={{ width: `${meters[m]}%` }} /></span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="roamview" ref={box}>
        <canvas ref={canvas} className="roammap" aria-label="The practice clearing" />
        {showGoal && !enc && (
          <button className="roamgoal" aria-expanded={goalOpen} aria-label={`Goal: ${goal.chip}. Tap for the steps.`} onClick={() => setGoalOpen((o) => !o)}>
            <Icon kind={goal.locked ? 'lock' : 'heart'} size={10} />{goal.chip}<span className="roamgoalmore" aria-hidden="true">{goalOpen ? '▴' : '▾'}</span>
          </button>
        )}
        {goalOpen && (
          <div className="roamgoalsheet" role="dialog" aria-label="Your goal">
            <b>{goal.goal}</b>
            <ol>
              {goal.steps.map((st) => (
                <li key={st.label} className={st.state}>
                  <span className="mark" aria-hidden="true">{st.state === 'done' ? '✓' : st.state === 'now' ? '▸' : st.state === 'locked' ? '🔒' : '•'}</span>
                  <span className="steptext">{st.label}</span>
                </li>
              ))}
            </ol>
            <div className="roamgoalnext">This is your goal in your real life. Here in practice, nothing counts yet.</div>
            <div className="roamgoalbtns"><button className="btn" onClick={() => setGoalOpen(false)}>Back to the map</button></div>
          </div>
        )}
        {(showGoal || showClock) && !enc && !goalOpen && (
          <div className="roamminibox">
            {showGoal && <PracticeMap region={region} you={pos} />}
            {showClock && (
              <div className="roamseason s0">
                <SeasonClock season={0} day={1} t={tod} len={7} label="Spring. A practice day, going by fast." />
                <b aria-hidden="true">Spring</b>
                <small aria-hidden="true">A fast day</small>
              </div>
            )}
          </div>
        )}
        {sleeping && <div className="roamzzz" aria-live="polite"><span>z</span><span>z</span><span>Z</span></div>}
        {note && fact && (
          <div className="roamcard" aria-live="polite">
            <span className="roamcardlabel">You found a gnawed pine cone<em>New note</em></span>
            <b className="roamcardtitle">{fact.title}</b>
            <span className="roamcardbody">{fact.body}</span>
          </div>
        )}
        {!goalOpen && (
          <div key={step} className={`roamtour roampcard ${low ? 'bottom' : ''} ${faded ? 'faded' : ''}`} role="dialog" aria-label="Practice" aria-live="polite" data-tour={step} aria-hidden={faded || undefined}>
            <div className="roamptag" aria-hidden="true">Practice</div>
            <div className="roamtourhead"><b>{card.title}</b>{step !== 'ready' && <small>{i + 1} of {COUNTED}</small>}</div>
            <span>{card.text}</span>
            <div className="roamtourbtns">
              {step === 'ready'
                ? <button className="btn primary" onClick={finish}>Start my life</button>
                : <><button className="btn primary" onClick={() => next('next')}>Next</button><button className="linkbtn" onClick={skip}>Skip practice</button></>}
            </div>
          </div>
        )}
      </div>
      <div className="roamcontrols">
        {enc ? (
          <div className="roamchoices">
            <div className={`roamhead ${enc.phase === 'pick' ? 'roamalarm' : ''}`} role={enc.phase === 'pick' ? 'alert' : undefined}><b>{enc.title}</b> {enc.text}</div>
            {enc.phase === 'pick' ? (
              <>
                <button className="btn" onClick={() => choose('hide')}>{!touch && <kbd className="roamkey" aria-hidden="true">1</kbd>}Hide<span className="hint">Best in tall grass or by a bush</span></button>
                <button className="btn" onClick={() => choose('run')}>{!touch && <kbd className="roamkey" aria-hidden="true">2</kbd>}Run off<span className="hint">Works, but it tires you</span></button>
              </>
            ) : <button className="btn primary" onClick={afterFox}>Back to the map</button>}
          </div>
        ) : (
          <>
            {touch ? (
              <div className="roamstick" role="group" aria-label="Walk: push the stick the way to go" ref={stick} onPointerDown={stickDown} onPointerMove={stickMove}
                onPointerUp={stickUp} onPointerCancel={stickUp} onLostPointerCapture={stickUp} onContextMenu={(e) => e.preventDefault()}>
                <PixelDisc className="roamstickbase" size={20} fill="#3a4258" ring="#1a1c2c" hi="#566178" />
                <span className="roamknob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}>
                  <PixelDisc className="roamknobdisc" size={10} fill="#7d8aa0" ring="#1a1c2c" hi="#b8c2d0" />
                </span>
              </div>
            ) : (
              <div className="roamkeyhelp" aria-hidden="true"><span><kbd className="roamkey">W A S D</kbd> or arrows to walk</span></div>
            )}
            <div className={`roamacts ${sleeping ? 'asleep' : ''}`}>
              {acts[0] && (
                <button className={`roamact ${ACT_CLASS[acts[0].id] ?? 'love'}`} data-act={acts[0].id} onClick={() => doAct(acts[0].id)}>
                  <span className="roamactball"><b className="roamactA" aria-hidden="true">A</b><Icon kind={acts[0].icon} size={26} /></span>
                  <span className="roamactlabel">{acts[0].label}{!touch && <kbd className="roamkey" aria-hidden="true">Space</kbd>}</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** The little map, for the clearing: the whole of it, small, with you blinking white and the pond in blue. */
function PracticeMap(p: { region: HTMLCanvasElement; you: Pos }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  // two map pixels to one, and the same shape as the valley's little map (60 by 72), so it sits the same on screen
  const k = 0.5, H = PH * 8, W = Math.round((H * 60) / 72), ox = Math.round((W - PW * 8) / 2), oy = 0;
  const small = useMemo(() => shrinkPixels(p.region, 2), [p.region]);
  useEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    c.fillStyle = '#1f3e2a'; c.fillRect(0, 0, W, H);
    c.imageSmoothingEnabled = false; c.drawImage(small, ox, oy);
    const dot = (q: Pos, col: string, r: number) => {
      const x = ox + (q.x * 16 + 8) * k, y = oy + (q.y * 16 + 8) * k;
      c.fillStyle = '#1a1c2c'; c.fillRect(x - r - 1, y - r - 1, 2 * r + 2, 2 * r + 2);
      c.fillStyle = col; c.fillRect(x - r, y - r, 2 * r, 2 * r);
    };
    dot(P_DRINK, '#55c8ff', 2);
    dot(p.you, '#f4f4f4', 2);
    if (Math.floor(performance.now() / 450) % 2 === 0) {
      const x = ox + (p.you.x * 16 + 8) * k, y = oy + (p.you.y * 16 + 8) * k;
      // a square ring of whole pixels round you (no half-pixel lines, which blur)
      c.fillStyle = '#f4f4f4'; c.fillRect(x - 5, y - 5, 10, 1); c.fillRect(x - 5, y + 4, 10, 1); c.fillRect(x - 5, y - 5, 1, 10); c.fillRect(x + 4, y - 5, 1, 10);
    }
  });
  return <div className="roammini" role="img" aria-label="Map of the practice clearing"><canvas ref={ref} className="roamminicanvas" width={W} height={H} /></div>;
}
