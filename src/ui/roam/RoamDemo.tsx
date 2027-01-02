// Free roam (dev copy only: ?roam, or the title screen's button). Any animal that walks, in the game's whole valley,
// its eight places stitched into one map. Walk with the thumbstick, the keyboard or a gamepad; the big button shows only
// when there is something to do where you stand. The day runs while you roam and stops while a choice is on screen; a
// hunter's choice plays right on the map.
import { watchSize } from '../resize';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Icon as KitIcon, MenuSprite } from '../Kit';
import { reducedMotion } from '../motion';
import { setStepTravel, sexLabel, splitsBySex, stepTravel } from '../../engine';
import { TEST_OPEN_ALL } from '../stage';
import { FIRST_SPECIES, LOCATIONS, MASTERY_STEPS, PREDATORS, SPECIES, SPECIES_ORDER } from '../../engine/data';
import type { PredatorId, SpeciesId } from '../../engine/types';
import type { SpriteId } from '../pixel/art';
const restoreTravel = { was: false };
import { BORN_MS, CALL_ACTS, CLASH_FX, COURT_FX, SEEN_ANIMALS, actFxMs, drawFrame, paintRegion, type Scene } from './roamDraw';
import { RoamGuideList } from './RoamGuide';
import { ACT_CLASS, BackChevron, ICONS, Icon, METER_NAME, PixelDisc, STICK_FEEL, fitPixels, moveOfAngle, moveWithHold, shrinkPixels, stickSense } from './roamHud';
import { RoamPractice } from './RoamPractice';
import { roamLogChange, roamLogResume, roamLogStart } from './roamLog';
import { trackRoamAct, trackRoamChange, trackRoamEndAction, trackRoamLeave, trackRoamResume, trackRoamStart } from './roamEvents';
import { achChange, achStart, badgeArt, onEarned, type AchDef } from './roamAchievements';
import { PicImg } from './AchievementsScreen';
import { SeasonClock } from './SeasonClock';
import { celebrateBuzz } from '../native';
import { playSfx, setBackdrop } from '../sound/audio';
import { SEASONS } from '../sound/places';
import { MEAL_SFX, THREAT_SFX, stepSfx } from '../sound/turnSounds';
import { foodDef, SEASON_LEN } from '../../engine';
import {
  act, actsHere, glowsOf, goalOf, loadRoam, testThreat, loadNotes, saveNotes, ALL_FACTS, type Fact, mapMarks, metersOf, COLS, ROWS, type MapMarks, near, placeName, routeTo, saveRoam, seasonNow, seasonDay, SEASON_NAMES, findsOf, findsLeft, LITTLE_XP, choose, clockStopped, closeEncounter, newRoam, passTime, step, timeOf, wolfTick,
  ROAM_SPECIES, youngOf, careLines, birthLuck, type Act, type Dir, type Pos, type Meter, type Move, type RoamSpecies, type RoamState, type Sex,
} from './roamWorld';

const VIEW_W = 128;
/** how long the birth luck card stays up as a life starts */
const LUCK_MS = 6500;
/**
 * How long one tile takes (his note, Dec 27: it felt like gliding). A light push or a key walks a tile in WALK_MS,
 * a full push trots in TROT_MS. Each step eases out and lands before the next begins, so the animal steps tile by
 * tile with its feet, rather than sliding the map along.
 */
const WALK_MS = 240;
const TROT_MS = 170;
const HOLD_MS = WALK_MS;
/** how long you've been away before a kept life is saved again, at most */
const SAVE_MS = 3000;
/** how long a night's sleep takes on screen */
const SLEEP_MS = 3600;
/**
 * The light while you sleep, k going 0 to 1: the evening darkens to deep night, holds, then the dawn comes up slowly
 * (most of the time on screen) and the morning brightens. The light's own dawn runs from 0.95 to 1 (lightAt).
 */
function sleepLight(k: number, from: number): number {
  const seg = (k0: number, k1: number, t0: number, t1: number) => t0 + (t1 - t0) * ((k - k0) / (k1 - k0));
  const dark = Math.max(from, 0.9);
  if (k < 0.3) return seg(0, 0.3, from, dark);
  if (k < 0.45) return seg(0.3, 0.45, dark, 0.95);
  if (k < 0.88) return seg(0.45, 0.88, 0.95, 1);
  return seg(0.88, 1, 1, 1.04) % 1;
}

/** The engine's hunters, drawn as the game's own sprites. */
// 2.10.17 (his note, Jan 2: "a wolf came upto me and the prompt said a rival hawk"): every hunter has its own sprite,
// so a rival hawk, a swallow or a trout is no longer drawn as the wolf it fell back to
const FOE_SPRITE: Record<PredatorId, SpriteId> = { wolf: 'wolf', rival: 'wolf', dholes: 'wolf', fox: 'fox', hawk: 'hawk', rival_hawk: 'hawk', rival_tiger: 'tiger', tiger: 'tiger', crows: 'crow', swallow: 'swallow', trout: 'trout' };

/** What a life earned on the account, for the end of it: XP, a new level, animals it opened. */
export interface LifeEarned { xp: number; levelUp: number; unlocks: string[] }
type OnLifeEnd = (run: RoamState['run']) => LifeEarned;

/** The news line, one sentence at a time (his note, Dec 28), gone about three seconds after the last. A new note comes as a card. */
const LINE_STEP_MS = 650, LINE_HOLD_MS = 3000, CARD_HOLD_MS = 4200;
const sentences = (t: string) => (t.match(/[^.!?…]+(?:[.!?…]+["”’)]?|$)/g) ?? []).map((x) => x.trim()).filter(Boolean);
/** What the news has already shown, so a line or card is not shown again when a sheet or a choice closes. */
const newsSeen = { line: '', lineUntil: 0, card: -1, cardUntil: 0 };
function RoamNews(p: { text: string; card?: RoamState['card']; top: boolean }) {
  const parts = useMemo(() => sentences(p.text || ''), [p.text]);
  const [shown, setShown] = useState(0);
  const [cardOn, setCardOn] = useState(false);
  useEffect(() => {
    const now = Date.now(), total = (parts.length - 1) * LINE_STEP_MS + LINE_HOLD_MS;
    // the same line again after it has gone (a sheet closed over it): leave it gone
    if (p.text === newsSeen.line && now >= newsSeen.lineUntil) { setShown(-1); return; }
    const again = p.text === newsSeen.line, left = again ? newsSeen.lineUntil - now : total;
    if (!again) { newsSeen.line = p.text; newsSeen.lineUntil = now + total; }
    setShown(again ? parts.length : parts.length ? 1 : 0);
    const ts = again ? [] : parts.slice(1).map((_, i) => setTimeout(() => setShown(i + 2), (i + 1) * LINE_STEP_MS));
    ts.push(setTimeout(() => setShown(-1), left));
    return () => ts.forEach(clearTimeout);
  }, [p.text]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!p.card) return;
    const now = Date.now();
    if (p.card.n !== newsSeen.card) { newsSeen.card = p.card.n; newsSeen.cardUntil = now + CARD_HOLD_MS; }
    if (now >= newsSeen.cardUntil) return;
    setCardOn(true);
    const t = setTimeout(() => setCardOn(false), newsSeen.cardUntil - now);
    return () => clearTimeout(t);
  }, [p.card?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const pos = p.top ? 'top' : '';
  if (cardOn && p.card) {
    const c = p.card;
    return (
      <div className={`roamcard ${pos}`} aria-live="polite" key={c.n}>
        <span className="roamcardlabel">{c.label}{c.isNew && <em>New note</em>}</span>
        <b className="roamcardtitle">{c.title}</b>
        <span className="roamcardbody">{c.body}</span>
        {shown > 0 && parts.length > 0 && <span className="roamcardextra">{parts.join(' ')}</span>}
      </div>
    );
  }
  if (shown <= 0) return null;
  return (
    <div className={`roamline ${pos}`} aria-live="polite">
      {parts.slice(0, shown).map((x, i) => <span key={`${p.text}:${i}`} className="roamlinepart">{x} </span>)}
    </div>
  );
}

/** Field notes: every fact you have learned, by animal, kept on this phone across lives (his idea, Dec 28). */
function FieldNotes(p: { known: string[]; onClose: () => void; closeLabel?: string }) {
  const have = new Set(p.known);
  const groups: { about: string; facts: Fact[] }[] = [];
  for (const f of ALL_FACTS) { const g = groups.find((x) => x.about === f.about); if (g) g.facts.push(f); else groups.push({ about: f.about, facts: [f] }); }
  const NAME: Record<string, string> = { night: 'Night', falls: 'Places', deer: 'Deer', hawk: 'Hawks', fox: 'Foxes', wolf: 'Wolves', mouse: 'Mice', hare: 'Hares', moose: 'Moose' };
  /** each animal drawn as on the Account screen; places get the leaf */
  const ART: Record<string, SpriteId> = { deer: 'deer', hawk: 'hawk', fox: 'fox', wolf: 'wolf', mouse: 'mouse', hare: 'hare', moose: 'moose' };
  // his ask, Dec 29: each species shown as on the Account screen, and only tapping one opens its notes
  const [open, setOpen] = useState<string | null>(null);
  const g = open ? groups.find((x) => x.about === open) : null;
  return (
    <div className="roamnotes" role="dialog" aria-label="Field notes">
      <b className="roamnotestitle">{g ? `Field notes: ${NAME[g.about] ?? g.about}` : 'Field notes'}</b>
      {g ? (
        <div className="roamnoteslist">
          <ul>
            {g.facts.filter((f) => have.has(f.id)).map((f) => <li key={f.id}><b>{f.title}</b>{f.body}</li>)}
            {g.facts.some((f) => !have.has(f.id)) && (() => { const n = g.facts.filter((f) => !have.has(f.id)).length; return <li className="locked">{n} more to find</li>; })()}
          </ul>
        </div>
      ) : (
        <>
          <span className="roamnotescount">{have.size} of {ALL_FACTS.length} found. Curious finds and animals you meet add to them.</span>
          <div className="roamnoteslist roamnotesrows">
            {groups.map((x) => {
              const n = x.facts.filter((f) => have.has(f.id)).length;
              return (
                <button key={x.about} type="button" className={`roamnotesrow${n === 0 ? ' none' : ''}`} data-about={x.about} onClick={() => setOpen(x.about)}>
                  <span className="pickart">{ART[x.about] ? <MenuSprite id={ART[x.about]} px={2} locked={n === 0} /> : <KitIcon id={x.about === 'night' ? 'moon' : 'leaf'} size={24} />}</span>
                  <span><b>{NAME[x.about] ?? x.about}</b><span className="small">{n} of {x.facts.length}</span></span>
                  <i aria-hidden="true">›</i>
                </button>
              );
            })}
          </div>
        </>
      )}
      {g ? <button className="btn primary" onClick={() => setOpen(null)}>Back to all notes</button>
        : <button className="btn primary" onClick={p.onClose}>{p.closeLabel ?? 'Back to the map'}</button>}
    </div>
  );
}

/** Field notes from the title screen (his ask, Dec 29: "Add to title screen"), outside any life. */
export function FieldNotesScreen(p: { onBack: () => void }) {
  return (
    <div className="roamnotesscreen" data-screen="notes">
      <FieldNotes known={loadNotes()} onClose={p.onBack} closeLabel="Back to home" />
    </div>
  );
}

function RoamGame(p: { onExit: () => void; species: RoamSpecies; sex: Sex; onPick: () => void; start?: RoamState | null; onLifeEnd?: OnLifeEnd; lives?: number; practiced?: boolean }) {
  // walking is free on this map, so the engine counts the way in places, not in turns of hex walking; the hex board's
  // setting comes back when you leave. Set once, before the first life is made (a ref, so a second render can't undo it).
  const travelSet = useRef(false);
  if (!travelSet.current) { travelSet.current = true; restoreTravel.was = stepTravel(); setStepTravel(false); }
  useEffect(() => () => setStepTravel(restoreTravel.was), []);
  const withNotes = (r: RoamState): RoamState => ({ ...r, known: [...new Set([...loadNotes(), ...(r.known ?? [])])] });
  const sRef = useRef<RoamState>(withNotes(p.start ?? newRoam(Number(new URLSearchParams(location.search).get('seed')) || undefined, p.species, p.sex)));
  const [, render] = useReducer((n: number) => n + 1, 0);
  const set = (next: RoamState) => { if (next !== sRef.current) { trackRoamChange(sRef.current, next); roamLogChange(sRef.current, next); achChange(sRef.current, next); sRef.current = next; render(); } };
  const s = sRef.current;
  const still = reducedMotion();
  // the life's first event (his rule, Dec 29: "build it observable"): a new life, or a kept one picked up again
  const livesHere = useRef(0);
  useEffect(() => { if (p.start) { trackRoamResume(sRef.current); roamLogResume(sRef.current); } else { trackRoamStart(sRef.current, p.lives ?? 0, !!p.practiced); roamLogStart(sRef.current); } achStart(sRef.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const canvas = useRef<HTMLCanvasElement | null>(null);
  const miniBox = useRef<HTMLDivElement | null>(null), miniCheck = useRef(0);
  const box = useRef<HTMLDivElement | null>(null);
  const season = seasonNow(s);
  const region = useMemo(() => paintRegion(season), [season]);
  // where you are drawn: the step glides from the last tile to the new one
  const anim = useRef({ from: { ...s.pos }, to: { ...s.pos }, at: 0, dur: WALK_MS, flip: false, steps: 0, wolfFrom: null as null | { x: number; y: number }, packFrom: [] as { x: number; y: number }[], wolfAt: 0 });
  const held = useRef<Move | null>(null);
  /** how long between steps while held: the further the stick is pushed, the quicker you go */
  const holdMs = useRef(HOLD_MS);
  const lastStep = useRef(0);
  /** when you last moved, so standing still a while can bring the arrow up */
  const movedAt = useRef(performance.now());
  const paused = useRef(false);
  /** a sleep playing out: the night passing to dawn before the morning's state is shown */
  const actFx = useRef<{ id: string; ok: boolean; start: number; at: { x: number; y: number }; ms: number } | null>(null);
  const sleepFx = useRef<{ start: number; fromT: number; next: RoamState } | null>(null);
  /** young just born (his note, Dec 29: "The birth of a young should be more of a celebrated event on the map") */
  const bornFx = useRef<{ start: number; at: { x: number; y: number } } | null>(null);
  const youngSeen = useRef(youngOf(sRef.current)?.count ?? 0);
  const [birth, setBirth] = useState<{ n: number; count: number; word: string } | null>(null);
  // a birth: the first young of a brood shows up (a new nest, den or calf), not a continued life's young
  const yv = youngOf(s);
  useEffect(() => {
    const c = yv?.count ?? 0;
    if (c > 0 && youngSeen.current === 0 && yv) {
      bornFx.current = { start: performance.now(), at: s.nestAt && !yv.follow ? s.nestAt.at : s.pos };
      playSfx('born'); celebrateBuzz();
      setBirth((b) => ({ n: (b?.n ?? 0) + 1, count: c, word: yv.word }));
    }
    youngSeen.current = c;
  }, [yv?.count, yv?.look]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!birth) return;
    const t = setTimeout(() => setBirth(null), BORN_MS);
    return () => clearTimeout(t);
  }, [birth?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  // birth luck (his ask, Dec 29: "Bring it back"): a card as a new life starts, once per life, kept off a resumed one
  const [luck, setLuck] = useState<ReturnType<typeof birthLuck> | null>(null);
  useEffect(() => {
    const cur = sRef.current;
    if (cur.luckShown || cur.ended) return;
    if (cur.day === 1 && cur.steps === 0) setLuck(birthLuck(cur));
    set({ ...cur, luckShown: true });
  }, [s.run.birth.seed, s.luckShown]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!luck) return;
    const t = setTimeout(() => setLuck(null), LUCK_MS);
    return () => clearTimeout(t);
  }, [luck]);
  const [sleeping, setSleeping] = useState(false);
  /** the goal sheet is open: the day waits while you read it */
  const sheetOpen = useRef(false);
  /** how much of the map's top and bottom the chip, the place sign and the news line cover, in art pixels */
  const insets = useRef({ top: 0, bottom: 0 });
  const [isPaused, setPaused] = useState(false);
  const [pauseHelp, setPauseHelp] = useState(false);
  const pause = (v: boolean) => { paused.current = v; held.current = null; setPaused(v); };

  const [goalOpen, setGoalOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  // the field notes (his idea, Dec 28): every fact you have learned, kept across lives
  const [notesOpen, setNotesOpen] = useState(false);
  const notesRef = useRef(false); notesRef.current = notesOpen;
  /** a step or an action closes the goal steps and the big map (his note, Dec 28: things went on behind the sheet) */
  const closeSheets = () => { if (sheetOpen.current) { sheetOpen.current = false; setGoalOpen(false); setMapOpen(false); setNotesOpen(false); } };
  const tryStep = (dir: Move, now: number) => {
    const cur = sRef.current;
    if (paused.current || sleepFx.current || clockStopped(cur) || now - lastStep.current < holdMs.current) return;
    lastStep.current = now;
    closeSheets();
    const next = step(cur, dir);
    const a = anim.current;
    if (next.pos.x !== cur.pos.x || next.pos.y !== cur.pos.y) {
      a.from = { ...cur.pos }; a.to = { ...next.pos }; a.at = now; a.dur = holdMs.current; a.steps++; movedAt.current = now;
      // soft footsteps, every other tile, in the sound of the ground underfoot
      if (a.steps % 2 === 0) playSfx(stepSfx(LOCATIONS[next.run.loc].biome, seasonNow(next) === 3));
    }
    if (dir.includes('left')) a.flip = true; else if (dir.includes('right')) a.flip = false;
    set(next);
  };

  // ---- the arrow (his call, Dec 27): locked on for things you can reach, otherwise only when asked for ----
  const lock = useRef<{ aim: Pos } | null>(null);
  const askedUntil = useRef(0);
  const arrowFor = (st: RoamState, now: number): Pos | null => {
    const g = goalOf(st);
    if (g.tangible && g.aim) {
      const l = lock.current;
      // a new or moved goal takes a new lock; a lock holds until you reach it
      if (!l || near(l.aim, g.aim) > 1) lock.current = { aim: g.aim };
      if (near(st.pos, lock.current!.aim) <= 1) return null;
      return routeTo(st, lock.current!.aim).at;
    }
    lock.current = null;
    const idle = now - movedAt.current > 7000;
    return now < askedUntil.current || idle ? g.target : null;
  };
  const showWay = () => { askedUntil.current = performance.now() + 8000; };

  // ---- a choice played right on the map (his note, Dec 27: no flip) ----
  // the hunter walks in, the camera eases in on the two of you and the rest dims; the choices wait for the arrival
  // and take no tap before it; the result plays on the map, and its words and button come after (his rule)
  const scene = useRef<{ start: number; foeFrom: { x: number; y: number }; doneAt: number; outcome?: 'safe' | 'hurt' | 'killed'; choice?: string } | null>(null);
  const [phase, setPhase] = useState<'none' | 'alarm' | 'look' | 'choose' | 'result' | 'after'>('none');
  const enc = s.encounter;
  useEffect(() => {
    if (!enc) { scene.current = null; setPhase('none'); return; }
    held.current = null;
    const now = performance.now();
    const w = anim.current.wolfFrom ?? sRef.current.wolf?.at;
    const side = anim.current.flip ? -1 : 1;
    scene.current = { start: now, doneAt: 0, foeFrom: w ? { ...w } : { x: s.pos.x + side * 5, y: s.pos.y - 1 } };
    setPhase('alarm');
    const pred = sRef.current.encounter?.pred as keyof typeof THREAT_SFX | undefined;
    playSfx(pred && THREAT_SFX[pred] ? THREAT_SFX[pred] : 'warning');
    // the alarm while the hunter walks in, then the choices, dimmed for a moment so a tap already on its way can't count
    const t1 = setTimeout(() => setPhase('look'), still ? 300 : 1500);
    const t2 = setTimeout(() => setPhase('choose'), still ? 900 : 2300);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [!!enc]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!enc?.done || !scene.current) return;
    scene.current.doneAt = performance.now();
    scene.current.outcome = enc.done.outcome; scene.current.choice = enc.done.choice;
    setPhase('result');
    playSfx(enc.done.outcome === 'safe' ? 'escape' : 'hurt', 0.5);
    const t = setTimeout(() => setPhase('after'), still ? 400 : 1600);
    return () => clearTimeout(t);
  }, [!!enc?.done]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = phase === 'choose' || phase === 'after';
  /** the scene for this frame, from the clock */
  const sceneAt = (st: RoamState, at: { x: number; y: number }, now: number): Scene | null => {
    const sc = scene.current;
    if (!sc || !st.encounter) return null;
    const foe = FOE_SPRITE[st.encounter.pred as PredatorId] ?? 'wolf';
    const t = (now - sc.start) / 1000;
    const ease = (k: number) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 2;
    const side = sc.foeFrom.x < at.x ? -1 : 1;
    const close = { x: at.x + side * 1.3, y: at.y };
    let foeAt = { x: sc.foeFrom.x + (close.x - sc.foeFrom.x) * ease(t / 0.9), y: sc.foeFrom.y + (close.y - sc.foeFrom.y) * ease(t / 0.9) };
    let flash = false, crouch = false, fade = 0, shake = 0;
    let playerAt = { ...at };
    // the hunter faces you, the way it runs when it chases, and the way it goes when it leaves
    let foeFlip = side > 0;
    let running = false;
    const away = -side;
    const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    if (sc.doneAt) {
      // the move you picked is played by your animal (his note, Dec 27: he picked Bolt and the fox bolted)
      const r = (now - sc.doneAt) / 1000;
      const caught = sc.outcome !== 'safe';
      const hit = (t0: number) => {
        flash = r > t0 && r < t0 + 0.7 && Math.floor((r - t0) * 8) % 2 === 0;
        shake = r > t0 && r < t0 + 0.4 ? 2 : 0;
        if (sc.outcome === 'killed') fade = Math.min(0.8, Math.max(0, (r - t0 - 0.4) / 0.8));
      };
      const leave = (from: { x: number; y: number }, t0: number) => { if (r > t0) foeFlip = side < 0; return lerp(from, { x: from.x + side * 7, y: from.y - 1 }, ease((r - t0) / 1.1)); };
      if (sc.choice === 'bolt') {
        // you run; the hunter gives chase
        const run = { x: at.x + away * 3.2, y: at.y };
        playerAt = lerp(at, run, ease(r / 0.6));
        running = r < 0.65;
        const chase = { x: run.x - away * 1.2, y: run.y };
        foeAt = lerp(close, chase, ease((r - 0.1) / (caught ? 0.55 : 0.9)));
        if (r > 0.1) foeFlip = away < 0;
        if (caught) hit(0.65);
        else if (r > 1.0) foeAt = leave(lerp(close, chase, 1), 1.0);
      } else if (sc.choice === 'hide' || sc.choice === 'warn') {
        // you freeze low; the hunter sniffs round, then goes, or finds you
        crouch = true;
        const sniff = { x: close.x - side * 0.3, y: close.y + Math.sin(r * 6) * 0.15 };
        foeAt = r < 0.7 ? lerp(close, sniff, ease(r / 0.7)) : sniff;
        if (caught) { const lunge = Math.sin(Math.min(1, Math.max(0, (r - 0.7) / 0.3)) * Math.PI); foeAt = { x: sniff.x - side * 0.6 * lunge, y: sniff.y }; hit(0.8); }
        else if (r > 0.8) foeAt = leave(sniff, 0.8);
      } else if (sc.choice === 'fight') {
        // you go at it; it backs off and leaves, or strikes back
        const lunge = Math.sin(Math.min(1, r / 0.35) * Math.PI);
        playerAt = { x: at.x + side * 0.6 * lunge, y: at.y };
        if (caught) { const back = Math.sin(Math.min(1, Math.max(0, (r - 0.35) / 0.35)) * Math.PI); foeAt = { x: close.x - side * 0.6 * back, y: close.y }; hit(0.45); }
        else { foeAt = r < 0.35 ? close : r < 0.6 ? { x: close.x + side * 0.6 * ease((r - 0.35) / 0.25), y: close.y } : leave({ x: close.x + side * 0.6, y: close.y }, 0.6); }
      } else {
        // you hold where you are (keep eating, give way, swim): it strikes, or loses interest
        if (caught) { const lunge = Math.sin(Math.min(1, r / 0.35) * Math.PI); foeAt = { x: close.x - side * 0.7 * lunge, y: close.y }; hit(0.2); }
        else foeAt = leave(close, 0.3);
      }
    }
    const zin = ease(t / 0.5);
    return { foe, foeAt, foeFlip, playerAt, running, playerFlip: sc.choice === 'bolt' && sc.doneAt ? away < 0 : side < 0, focus: { x: (playerAt.x + foeAt.x) / 2, y: (playerAt.y + foeAt.y) / 2 }, zoom: still ? 1 : 1 + 0.3 * zin, dim: zin, flash, crouch, fade, shake: still ? 0 : shake };
  };

  // one loop for time, walking, the hunter, a gamepad and drawing
  const pad = useRef<{ buttons: boolean[] }>({ buttons: [] });
  const lastScene = useRef<unknown>(null);
  useEffect(() => {
    let raf = 0; let last = performance.now(); let wolfMs = 0; let hudMs = 0; let saveMs = 0;
    const loop = (now: number) => {
      const dt = Math.min(100, now - last); last = now;
      pollPad(now);
      let cur = sRef.current;
      if (held.current) tryStep(held.current, now);
      cur = sRef.current;
      const was = cur;
      // the night passing while you sleep: when it's done, the morning comes in
      const fx = sleepFx.current;
      if (fx && now - fx.start >= SLEEP_MS) { sleepFx.current = null; setSleeping(false); sRef.current = fx.next; cur = fx.next; render(); }
      const stopped = paused.current || sheetOpen.current || !!sleepFx.current;
      let next = stopped ? cur : passTime(cur, dt);
      wolfMs += dt;
      if (wolfMs > 380 && !stopped) {
        wolfMs = 0;
        const before = next.wolf?.at, beforePack = next.wolf?.pack ?? [];
        next = wolfTick(next);
        anim.current.wolfFrom = before ? { ...before } : null; anim.current.packFrom = beforePack.map((m) => ({ ...m })); anim.current.wolfAt = now;
      }
      sRef.current = next;
      if (next !== was) { trackRoamChange(was, next); roamLogChange(was, next); achChange(was, next); }
      // the life is kept on the phone every few seconds, and the moment it ends
      saveMs += dt;
      if (saveMs > SAVE_MS || next.ended !== cur.ended) { saveMs = 0; saveRoam(next); }
      hudMs += dt;
      if (hudMs > 150 || next.encounter !== cur.encounter || next.ended !== cur.ended) { hudMs = 0; render(); }
      const c = canvas.current;
      const ctx = c?.getContext('2d');
      if (ctx) {
        const a = anim.current;
        // a jump that was not a step (a new life, a test) puts you straight there
        if (a.to.x !== next.pos.x || a.to.y !== next.pos.y) { a.from = { ...next.pos }; a.to = { ...next.pos }; }
        const k = still ? 1 : Math.min(1, (now - a.at) / a.dur);
        const e = 1 - (1 - k) * (1 - k); // each step eases out and settles on its tile
        const at = { x: a.from.x + (a.to.x - a.from.x) * e, y: a.from.y + (a.to.y - a.from.y) * e };
        const w = next.wolf;
        let wolfAt: { x: number; y: number } | null = null;
        let packAt: { x: number; y: number }[] = [];
        if (w) {
          const wf = a.wolfFrom ?? w.at; const wk = Math.min(1, (now - a.wolfAt) / 300);
          wolfAt = { x: wf.x + (w.at.x - wf.x) * wk, y: wf.y + (w.at.y - wf.y) * wk };
          packAt = (w.pack ?? []).map((m, i) => { const f0 = a.packFrom[i] ?? m; return { x: f0.x + (m.x - f0.x) * wk, y: f0.y + (m.y - f0.y) * wk }; });
        }
        const sc = sceneAt(next, at, now);
        lastScene.current = sc ? { ...sc, at } : null;
        // walk frames play only while a step is under way, two to a tile, so the feet match the ground
        const moving = !still && (sc ? sc.running : k < 1);
        const walkMs = sc ? now : (a.steps * 2 + (k >= 0.5 ? 1 : 0)) * 125;
        const wolfMoving = !still && !!w && !!a.wolfFrom && (now - a.wolfAt) < 300 && (a.wolfFrom.x !== w.at.x || a.wolfFrom.y !== w.at.y);
        const shown = sleepFx.current ? { ...next, t: sleepLight((now - sleepFx.current.start) / SLEEP_MS, sleepFx.current.fromT) } : next;
        drawFrame(ctx, region, shown, { at: sc ? sc.playerAt : at, flip: sc ? sc.playerFlip : a.flip, wolfAt: sc ? null : wolfAt, packAt: sc ? [] : packAt, ms: still ? 0 : now, walkMs, target: arrowFor(next, now), glows: glowsOf(next), scene: sc, moving, wolfMoving, insetTop: insets.current.top, insetBottom: insets.current.bottom,
          born: bornFx.current && now - bornFx.current.start < BORN_MS ? { ms: still ? BORN_MS - 1 : now - bornFx.current.start, at: bornFx.current.at } : null,
          actFx: actFx.current && now - actFx.current.start < actFx.current.ms ? { id: actFx.current.id, ok: actFx.current.ok, at: actFx.current.at, species: next.species, k: (now - actFx.current.start) / actFx.current.ms } : null });
        // an animal under the map and season clock in the corner: they fade so it shows through
        const mb = miniBox.current;
        if (mb && now - miniCheck.current > 150) {
          miniCheck.current = now;
          const cr = c!.getBoundingClientRect(), br = mb.getBoundingClientRect(), kk = c!.width / (cr.width || 1);
          const bx = (br.left - cr.left) * kk, by = (br.top - cr.top) * kk, bw = br.width * kk, bh = br.height * kk;
          mb.classList.toggle('under', SEEN_ANIMALS.some((q) => q.x + 13 > bx && q.x + 3 < bx + bw && q.y + 15 > by && q.y + 3 < by + bh));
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
    // the layout size, not the on-screen box (his bug, Dec 27: the map once squashed flat)
    const fit = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (w < 40 || h < 40) return;
      fitPixels(c, w, h, VIEW_W);
    };
    fit();
    const ro = watchSize(fit); ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  const acts = actsHere(s);
  sheetOpen.current = goalOpen || mapOpen || notesOpen;
  // what each key and gamepad button does right now, kept in a ref for the listeners
  const keysNow = useRef({ acts, enc, ready, ended: s.ended, goalOpen, mapOpen });
  keysNow.current = { acts, enc, ready, ended: s.ended, goalOpen, mapOpen };
  /** an action from the button, with its sound */
  const doAct = (id: string) => {
    if (sleepFx.current) return;
    const before = sRef.current;
    const after = act(before, id);
    trackRoamAct(before, after, id);
    if (after === before) return;
    closeSheets();
    // a call goes out over the map, and a cow's call brings the bulls (his note, Dec 28: it showed only words)
    if (CALL_ACTS.includes(id) || COURT_FX.includes(id) || CLASH_FX.includes(id)) {
      const ok = id === 'call' ? !!after.run.calf && !before.run.calf : true;
      actFx.current = { id, ok, start: performance.now(), at: { ...before.pos }, ms: actFxMs(id, ok, before.species) };
    }
    if (id === 'eat') { const f = after.run.lastFood; const spr = (f && foodDef(f)?.sprite) as keyof typeof MEAL_SFX | undefined; playSfx(spr && MEAL_SFX[spr] ? MEAL_SFX[spr] : 'eat'); }
    else if (id === 'drink') playSfx('drips');
    else if (id === 'sleep' || id === 'rest') playSfx('rest');
    else playSfx('call');
    // sleep (his note, Dec 28: it happened in a blink): the night deepens and the sky lightens to dawn over a few
    // seconds while you sleep; the morning, and whatever it brings, comes once the light is back
    if (id === 'sleep' && !still) { sleepFx.current = { start: performance.now(), fromT: before.t, next: after }; held.current = null; setSleeping(true); return; }
    set(after);
  };
  const choose1 = (i: number) => { const k = keysNow.current; if (k.enc && !k.enc.done && k.ready && k.enc.choices[i]) set(choose(sRef.current, k.enc.choices[i].id)); };
  const primary = () => {
    const k = keysNow.current;
    if (sleepFx.current) return;
    if (k.enc) { if (k.enc.done && k.ready) set(closeEncounter(sRef.current)); return; }
    if (k.ended) { liveAgain(); return; }
    if (k.goalOpen) { setGoalOpen(false); return; }
    if (k.mapOpen) { setMapOpen(false); return; }
    if (k.acts[0]) doAct(k.acts[0].id);
  };
  const secondary = () => { const k = keysNow.current; if (!k.enc && !k.ended && k.acts[1]) doAct(k.acts[1].id); };
  const toggleGoal = () => { setGoalOpen((o) => { if (o) showWay(); return !o; }); };
  const liveAgain = () => { trackRoamEndAction(sRef.current, 'again'); livesHere.current++; const n = withNotes(newRoam(undefined, p.species, p.sex)); trackRoamStart(n, (p.lives ?? 0) + livesHere.current, false); roamLogStart(n); anim.current.from = { ...n.pos }; anim.current.to = { ...n.pos }; lock.current = null; set(n); saveRoam(n); };

  // ---- the keyboard (his note, Dec 27: keep it playable in a browser) ----
  // WASD or the arrows walk (two at once for a corner), Space or Enter is the big button, E the small one,
  // 1 to 4 pick a choice, G or Tab opens the goal, Esc pauses or closes
  const [touch, setTouch] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
  useEffect(() => {
    const keyDir: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
    const keys = new Set<Dir>();
    const combined = (): Move | null => {
      const v = keys.has('up') && !keys.has('down') ? 'up' : keys.has('down') && !keys.has('up') ? 'down' : '';
      const h = keys.has('left') && !keys.has('right') ? 'left' : keys.has('right') && !keys.has('left') ? 'right' : '';
      return ((v + h) || null) as Move | null;
    };
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const d = keyDir[e.key];
      if (d) {
        e.preventDefault(); if (e.repeat) return;
        // a second key joining the first (a corner) turns the walk; it doesn't take an extra step at once
        const first = keys.size === 0;
        keys.add(d); const m = combined(); held.current = m; holdMs.current = WALK_MS;
        if (m && first) { lastStep.current = 0; tryStep(m, performance.now()); }
        return;
      }
      if (e.repeat) return;
      if (paused.current && e.key !== 'Escape') return;
      if (e.key === ' ' || e.key === 'Enter') { if (e.target instanceof HTMLButtonElement && e.key === 'Enter') return; e.preventDefault(); primary(); }
      else if (e.key === 'e' || e.key === 'E') { e.preventDefault(); secondary(); }
      else if (/^[1-4]$/.test(e.key)) { e.preventDefault(); choose1(Number(e.key) - 1); }
      else if (e.key === 'g' || e.key === 'G') { e.preventDefault(); toggleGoal(); }
      else if (e.key === 'm' || e.key === 'M') { e.preventDefault(); setMapOpen((o) => !o); }
      else if (e.key === 'Escape') { e.preventDefault(); if (notesRef.current) setNotesOpen(false); else if (keysNow.current.goalOpen) setGoalOpen(false); else if (keysNow.current.mapOpen) setMapOpen(false); else pause(!paused.current); }
    };
    const up = (e: KeyboardEvent) => { const d = keyDir[e.key]; if (d) { keys.delete(d); held.current = combined(); } };
    const touched = (e: PointerEvent) => { if (e.pointerType === 'touch') setTouch(true); };
    // leaving the tab with a key held down must not leave the animal walking; the life is kept as you go
    const away = () => { keys.clear(); held.current = null; saveRoam(sRef.current); };
    const hidden = () => { if (document.visibilityState === 'hidden') { trackRoamLeave(sRef.current); away(); } };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('pointerdown', touched);
    window.addEventListener('blur', away); document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('pointerdown', touched);
      window.removeEventListener('blur', away); document.removeEventListener('visibilitychange', hidden);
      saveRoam(sRef.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- a gamepad, if one is plugged in: left stick or the cross to walk, A the big button, B the small one,
  // X and Y the third and fourth choice (A and B the first two), Back the goal, Start to pause ----
  const padStick = useRef(false);
  function pollPad(now: number) {
    const gp = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
    if (!gp) return;
    const was = pad.current.buttons;
    const b = gp.buttons.map((x) => x.pressed);
    const hit = (i: number) => b[i] && !was[i];
    if (hit(0)) { if (keysNow.current.enc && !keysNow.current.enc.done) choose1(0); else primary(); }
    if (hit(1)) { if (keysNow.current.enc && !keysNow.current.enc.done) choose1(1); else secondary(); }
    if (hit(2)) choose1(2);
    if (hit(3)) choose1(3);
    if (hit(8)) toggleGoal();
    if (hit(9)) pause(!paused.current);
    pad.current.buttons = b;
    let x = gp.axes[0] ?? 0, y = gp.axes[1] ?? 0;
    if (b[12]) y = -1; if (b[13]) y = 1; if (b[14]) x = -1; if (b[15]) x = 1;
    const push = Math.min(1, Math.hypot(x, y));
    if (push > 0.35) {
      padStick.current = true;
      held.current = moveOfAngle(Math.atan2(y, x));
      holdMs.current = Math.round(WALK_MS - (WALK_MS - TROT_MS) * Math.max(0, (push - 0.35) / 0.65));
      tryStep(held.current, now);
    } else if (padStick.current) { padStick.current = false; held.current = null; }
  }

  // ---- the thumbstick (his note, Dec 27: an Xbox-style stick in place of the arrows) ----
  const stick = useRef<HTMLDivElement | null>(null);
  const sense = useRef(stickSense());
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const stickAt = (e: React.PointerEvent) => {
    const r = stick.current!.getBoundingClientRect();
    const R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    // 2.10.9 (his brother's note, Dec 30): calmer by default, with a setting; see STICK_FEEL
    const feel = STICK_FEEL[sense.current];
    const d = Math.hypot(dx, dy), lim = R * feel.throw;
    if (d > lim) { dx *= lim / d; dy *= lim / d; }
    setKnob({ x: dx, y: dy });
    const push = Math.min(1, d / lim);
    if (push < feel.dead) { held.current = null; return; }
    held.current = moveWithHold(Math.atan2(dy, dx), held.current, feel.turn);
    // a light push walks, a full push trots
    holdMs.current = Math.round(WALK_MS - (WALK_MS - TROT_MS) * Math.max(0, (push - feel.trot) / (1 - feel.trot)));
  };
  const stickDown = (e: React.PointerEvent) => {
    e.preventDefault();
    stick.current?.setPointerCapture(e.pointerId);
    stickAt(e);
    if (held.current) { lastStep.current = 0; tryStep(held.current, performance.now()); }
  };
  const stickMove = (e: React.PointerEvent) => { if (stick.current?.hasPointerCapture(e.pointerId)) stickAt(e); };
  const stickUp = () => { held.current = null; setKnob({ x: 0, y: 0 }); };
  useEffect(() => { if (enc || s.ended) { held.current = null; setKnob({ x: 0, y: 0 }); } }, [!!enc, !!s.ended]); // eslint-disable-line react-hooks/exhaustive-deps

  (window as unknown as { __roam?: unknown }).__roam = {
    state: () => sRef.current, set: (f: (s: RoamState) => RoamState) => set(f(sRef.current)), map: () => region.toDataURL(),
    goal: () => goalOf(sRef.current), threat: () => set(testThreat(sRef.current)), finds: () => findsLeft(sRef.current), arrow: () => arrowFor(sRef.current, performance.now()), seen: () => SEEN_ANIMALS.slice(), phase: () => phase, scene: () => lastScene.current,
    fx: (id: string) => { actFx.current = { id, ok: true, start: performance.now(), at: { ...sRef.current.pos }, ms: actFxMs(id, true, sRef.current.species) }; },
  };

  useEffect(() => { if (s.card?.isNew) saveNotes([s.card.id]); }, [s.card?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  // where you stand on the screen: when you are low on it, the news goes up top so it never covers you (his note, Dec 28)
  const cvH = canvas.current?.height ?? 0;
  const youPx = s.pos.y * 16 + 8, viewY = Math.max(0, Math.min(ROWS * 16 - cvH, youPx - cvH / 2));
  const newsTop = cvH > 0 && (youPx - viewY) / cvH > 0.55;
  const tod = timeOf(s.t);
  const meters = metersOf(s);
  const goal = goalOf(s);
  // the place's name drops in at the top as you walk into it, the way the old games did
  const loc = s.run.loc;
  const [sign, setSign] = useState<string | null>(null);
  // an achievement earned shows as a small card for a few seconds (his sheet, Jan 2)
  const [achShown, setAchShown] = useState<{ a: AchDef; n: number } | null>(null);
  useEffect(() => {
    let n = 0, timer = 0;
    const off = onEarned((a) => { n += 1; setAchShown({ a, n }); window.clearTimeout(timer); timer = window.setTimeout(() => setAchShown(null), 4200); });
    return () => { off(); window.clearTimeout(timer); };
  }, []);
  // the life's end counts on the account once (XP, level, mastery), and says what it earned
  const [earned, setEarned] = useState<LifeEarned | null>(null);
  const counted = useRef<RoamState['run'] | null>(null);
  useEffect(() => {
    if (!s.ended) { setEarned(null); return; }
    if (counted.current === s.run || !p.onLifeEnd || !s.run.ended) return;
    counted.current = s.run;
    try { setEarned(p.onLifeEnd(s.run)); } catch { /* the account is untouched */ }
  }, [s.ended]); // eslint-disable-line react-hooks/exhaustive-deps
  // the place's own sound under the map, and the season's; quiet once the life ends
  const seasonName = SEASONS[seasonNow(s)] ?? 'summer';
  useEffect(() => {
    if (s.ended) { setBackdrop({ kind: 'none' }); playSfx(s.ended === 'won' ? 'victory' : s.ended === 'died' ? 'death' : 'oldage'); return; }
    setBackdrop({ kind: 'place', biome: LOCATIONS[loc].biome, place: loc, season: seasonName, winter: seasonName === 'winter' });
  }, [loc, seasonName, s.ended]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setSign(placeName(loc));
    const t = setTimeout(() => setSign(null), still ? 1800 : 2600);
    return () => clearTimeout(t);
  }, [loc]); // eslint-disable-line react-hooks/exhaustive-deps
  const keyHint = (k: string) => (touch ? null : <kbd className="roamkey" aria-hidden="true">{k}</kbd>);
  // what the chip, the place sign and the news line cover of the map, so the arrow keeps clear of them
  useEffect(() => {
    const c = canvas.current, el = box.current;
    if (!c || !el) return;
    const r = c.getBoundingClientRect();
    if (r.height < 10) return;
    const scale = c.height / r.height;
    let top = 0, bottom = 0;
    for (const q of ['.roamgoal', '.roamsign']) { const n = el.querySelector(q); if (n) top = Math.max(top, n.getBoundingClientRect().bottom - r.top); }
    for (const line of el.querySelectorAll('.roamline, .roamcard')) {
      const lr = line.getBoundingClientRect();
      if (line.classList.contains('top')) top = Math.max(top, lr.bottom - r.top);
      else bottom = Math.max(bottom, r.bottom - lr.top);
    }
    insets.current = { top: Math.round(top * scale) + 2, bottom: Math.round(bottom * scale) + 2 };
  });

  return (
    <div className={`roam ${touch ? 'touch' : 'keys'}`} data-screen="roam" data-tod={tod}>
      <div className="roambar">
        {/* once the life is over there is nothing to pause: back goes home, as the end card's own button does (his note, Dec 30) */}
        {s.ended
          ? <button className="barbtn" aria-label="Back to home" onClick={() => { trackRoamEndAction(s, 'title'); p.onExit(); }}><BackChevron /></button>
          : <button className="barbtn" aria-label="Pause" onClick={() => pause(true)}><BackChevron /></button>}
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
      <div className="roamview" ref={box}>
        <canvas ref={canvas} className="roammap" aria-label={`The map around you, in the ${placeName(loc)}`} />
        {sign && !goalOpen && !enc && <div className="roamsign" key={sign} aria-live="polite">{sign}</div>}
        {achShown && !enc && (() => { const art = badgeArt(achShown.a, true); return (
          <div className="roamach" key={achShown.n} role="status" aria-live="polite">
            {art && <PicImg pic={art} px={2} />}
            <span><em>Achievement</em><b>{achShown.a.title}</b></span>
          </div>
        ); })()}
        {!enc && (
          <button className="roamgoal" aria-expanded={goalOpen} aria-label={`Goal: ${goal.chip}. Tap for the steps.`} onClick={toggleGoal}>
            <Icon kind={goal.locked ? 'lock' : 'heart'} size={10} />{goal.chip}<span className="roamgoalmore" aria-hidden="true">{goalOpen ? '▴' : '▾'}</span>{keyHint('G')}
          </button>
        )}
        {goalOpen && !enc && (
          <div className="roamgoalsheet" role="dialog" aria-label="Your goal">
            <b>{goal.goal}</b>
            <ol>
              {goal.steps.map((st) => (
                <li key={st.label} className={`${st.state}${st.note && (st.note.length > 18 || st.label.length + st.note.length > 34) ? ' longnote' : ''}`}>
                  <span className="mark" aria-hidden="true">{st.state === 'done' ? '✓' : st.state === 'now' ? '▸' : st.state === 'locked' ? '🔒' : '•'}</span>
                  <span className="steptext">{st.label}{st.why && <span className="why">{st.why}</span>}</span>
                  {st.note && <span className="note">{st.note}</span>}</li>
              ))}
            </ol>
            <div className="roamgoalnext">{goal.next}</div>
            {/* the waiting days (his picks, Dec 29): teach the young, make the home better, mark your ground */}
            {careLines(s).length > 0 && (
              <div className="roamlittle roamcare">
                <span>While you wait · +{LITTLE_XP} XP each</span>
                <ul>{careLines(s).map((c) => <li key={c.text} className={c.done ? 'done' : ''}><i aria-hidden="true">{c.done ? '✓' : '•'}</i>{c.text}</li>)}</ul>
              </div>
            )}
            {/* today's little goals, if you like (his pick, Dec 28): a sliver of XP each */}
            {!!s.dayGoals?.length && (
              <div className="roamlittle">
                <span>Today, if you like · +{LITTLE_XP} XP each</span>
                <ul>{s.dayGoals.map((g) => <li key={g.id} className={g.done ? 'done' : ''}><i aria-hidden="true">{g.done ? '✓' : '•'}</i>{g.text}</li>)}</ul>
                <span>Curious finds this season: {findsOf(s).length - findsLeft(s).length} of {findsOf(s).length}</span>
              </div>
            )}
            <div className="roamborn"><b>Your birth:</b> {birthLuck(s).text}</div>
            <div className="roamgoalbtns">
              {goal.target && <button className="btn primary" onClick={() => { setGoalOpen(false); showWay(); }}>Show me the way</button>}
              <button className="btn" onClick={() => setGoalOpen(false)}>Back to the map{keyHint('Esc')}</button>
            </div>
            <button className="roamnoteslink" onClick={() => { setGoalOpen(false); setNotesOpen(true); }}>Field notes · {(s.known ?? []).length} of {ALL_FACTS.length}</button>
          </div>
        )}
        {isPaused && (
          <div className="roampause" role="dialog" aria-label="Paused">
            <b>Paused</b>
            {pauseHelp ? <RoamGuideList /> : <p className="roampausenote">Your life is kept on this phone. You can carry on from the title screen.</p>}
            <button className="btn primary" onClick={() => pause(false)}>Carry on{keyHint('Esc')}</button>
            <div className="row two">
              <button className="btn" onClick={() => { pause(false); setNotesOpen(true); }}>Field notes</button>
              <button className="btn" onClick={() => setPauseHelp((h) => !h)}>{pauseHelp ? 'Hide help' : 'How to play'}</button>
              <button className="btn wide" onClick={() => { saveRoam(sRef.current); p.onExit(); }}>Back to home</button>
            </div>
          </div>
        )}
        {!enc && !goalOpen && !mapOpen && (
          <div className="roamminibox" ref={miniBox}>
            <MiniMap region={region} marks={mapMarks(s)} px={2} className="roammini" label="Map of the Taiga. Tap to open it." onClick={() => setMapOpen(true)} />
            {/* the season clock (his notes, Dec 28 and 29): a dial for the year, a hand on today, the seasons ahead in view */}
            {(() => {
              const sn = seasonNow(s), d = seasonDay(s), left = SEASON_LEN - d + 1, nx = SEASON_NAMES[(sn + 1) % 4];
              const soon = left <= 1 ? `${nx} tomorrow` : `${nx} in ${left} days`;
              return (
                <div className={`roamseason s${sn}`}>
                  <SeasonClock season={sn} day={d} t={s.t} len={SEASON_LEN} label={`${SEASON_NAMES[sn]}, day ${d} of ${SEASON_LEN}. ${soon}.`} />
                  <b aria-hidden="true">{SEASON_NAMES[sn]}</b>
                  <small aria-hidden="true">{soon}</small>
                </div>
              );
            })()}
          </div>
        )}
        {mapOpen && !enc && (
          <div className="roammapsheet" role="dialog" aria-label="Map of the Taiga">
            {/* the biome's name (his pick, Dec 28) */}
            <b className="roammaptitle">The Taiga</b>
            <MiniMap region={region} marks={mapMarks(s)} px={4} names className="roammapbig" label={`The Taiga. You are in the ${placeName(loc)}.`} />
            <ul className="roammapkey">
              {(() => { const m = mapMarks(s); return (['you', 'young', 'water', 'kin', 'finds', 'posts', 'falls', 'goal', 'hunters'] as const)
                .filter((k) => k === 'you' || k === 'falls' || (k === 'goal' ? !!m.goal : k === 'young' ? !!m.young : (m[k] as unknown[]).length > 0))
                .map((k) => <li key={k}><i style={{ background: MARK[k].c }} />{MARK[k].label}</li>); })()}
            </ul>
            <button className="btn primary" onClick={() => setMapOpen(false)}>Back to the map{keyHint('M')}</button>
          </div>
        )}
        {luck && !birth && !enc && !isPaused && !mapOpen && !goalOpen && (
          <div className={`roamluck ${luck.luck}`} aria-live="polite">
            <b>{luck.title}</b>
            <span>{luck.text}</span>
          </div>
        )}
        {birth && !enc && (
          <div className="roambirth" key={birth.n} aria-live="polite">
            <b>New life!</b>
            <span>{birth.count === 1 ? `Your ${birth.word.replace(/s$/, '')} is born` : `${birth.count} ${birth.word} are born`}</span>
          </div>
        )}
        {sleeping && <div className="roamzzz" aria-live="polite"><span>z</span><span>z</span><span>Z</span></div>}
        {!s.ended && !enc && !mapOpen && !notesOpen && (
          // 2.10.11 (his iPhone play, Dec 31): the news and what is happening now share one stack, so a note card and
          // the ripe-food banner sit one above the other and never on top of each other or of the season clock
          <div className={`roamnewsstack ${newsTop && !(luck && !birth && !isPaused && !goalOpen) ? 'top' : ''}`}>
            {sleeping
              ? <div className="roamline" aria-live="polite">You sleep through the night…</div>
              : <RoamNews text={s.line} card={s.card} top={false} />}
            {s.moment && !sleeping && (
              // what is happening now, with a bar for the time left (his pick, Dec 30: things that happen)
              <div className={`roammoment ${s.moment.kind} ${s.moment.phase}`} role={s.moment.phase === 'warn' && s.moment.kind !== 'ripe' ? 'alert' : undefined} aria-live="polite">
                <span>{s.moment.text}</span>
                {s.moment.phase === 'warn' && <i style={{ width: `${Math.max(0, Math.min(100, (s.moment.left / s.moment.total) * 100))}%` }} aria-hidden="true" />}
              </div>
            )}
          </div>
        )}
        {notesOpen && <FieldNotes known={s.known ?? []} onClose={() => setNotesOpen(false)} />}
      </div>
      <div className="roamcontrols">
        {enc ? (
          <div className={`roamchoices ${ready ? '' : 'wait'} ${enc.done ? '' : 'danger'}`}>
            {phase === 'alarm' || (!enc.done && phase === 'none') ? (
              <div className="roamhead roamalarm" role="alert"><b>{enc.title}</b> {enc.text}</div>
            ) : phase === 'result' ? (
              <div className="roamhead">…</div>
            ) : (
              <div className="roamhead"><b>{enc.done ? (enc.done.outcome === 'safe' ? 'Safe.' : enc.done.outcome === 'hurt' ? 'Hurt.' : 'Caught.') : enc.title}</b> {enc.done ? enc.done.text : enc.text}</div>
            )}
            {enc.done ? (
              phase === 'after' && <button className="btn primary" onClick={() => set(closeEncounter(sRef.current))}>{enc.done.outcome === 'killed' ? 'See how it ended' : 'Back to the map'}{keyHint('Space')}</button>
            ) : phase !== 'alarm' && enc.choices.map((c, i) => (
              <button key={c.id} className="btn dangerbtn" style={{ animationDelay: `${i * 70}ms` }} disabled={!ready} aria-disabled={!ready} onClick={() => { if (ready) set(choose(sRef.current, c.id)); }}>{keyHint(String(i + 1))}<b className="dangerlabel">{c.label}</b><span className="hint">{c.hint}</span></button>
            ))}
          </div>
        ) : s.ended ? (
          <div className="roamchoices">
            <div className="roamhead"><b>{s.ended === 'won' ? 'You reached your goal.' : s.ended === 'died' ? 'Your life ends.' : 'You grew old.'}</b> {s.line}
              {earned && earned.xp > 0 && <span className="roamearned">+{earned.xp} XP{earned.levelUp ? `, and you reached level ${earned.levelUp}` : ''}.{earned.unlocks.length ? ` New animal: ${earned.unlocks.join(', ')}.` : ''}</span>}</div>
            <button className="btn primary" onClick={liveAgain}>Live again{keyHint('Space')}</button>
            {/* 2.10.17 (his word, Jan 2): "In this screen, let's have only two buttons. Live again, and back to home." */}
            <button className="btn" onClick={() => { trackRoamEndAction(s, 'title'); p.onExit(); }}>Back to home</button>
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
              <div className="roamkeyhelp" aria-hidden="true">
                <span><kbd className="roamkey">W A S D</kbd> or arrows to walk</span>
                <span><kbd className="roamkey">G</kbd> goal · <kbd className="roamkey">M</kbd> map · <kbd className="roamkey">Esc</kbd> pause</span>
              </div>
            )}
            <div className={`roamacts ${sleeping ? 'asleep' : ''}`}>
              {acts[1] && (
                <button className={`roamact small ${ACT_CLASS[acts[1].id] ?? 'love'}`} onClick={() => doAct(acts[1].id)}>
                  <span className="roamactball"><Icon kind={acts[1].icon} size={16} /></span><span className="roamactlabel">{acts[1].label}{keyHint('E')}</span>
                </button>
              )}
              {acts[0] && (
                <button className={`roamact ${ACT_CLASS[acts[0].id] ?? 'love'}`} data-act={acts[0].id} onClick={() => doAct(acts[0].id)}>
                  <span className="roamactball"><b className="roamactA" aria-hidden="true">A</b><Icon kind={acts[0].icon} size={26} /></span><span className="roamactlabel">{acts[0].label}{keyHint('Space')}</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** The marks' colours, and their words for the map's key. */
const MARK = {
  you: { c: '#f4f4f4', label: 'You' }, food: { c: '#ffd34e', label: 'Food' }, water: { c: '#55c8ff', label: 'Water' },
  kin: { c: '#f2a2b0', label: 'Your kind' }, goal: { c: '#ff8a3d', label: 'Goal' }, hunters: { c: '#d9534f', label: 'Hunters' },
  finds: { c: '#c48cf2', label: 'Finds' }, falls: { c: '#3ad1b0', label: 'Landmarks' }, young: { c: '#ff6fae', label: 'Your young' },
  place: { c: '#fbf6e8', label: 'Places' }, posts: { c: '#ffe08a', label: 'Scent posts' },
} as const;
/**
 * The whole valley, small, with what matters marked on it (his note, Dec 27): food you could eat, water, your own
 * kind, the goal while it's a place to reach, and hunters once they have seen you. You blink white.
 */
function MiniMap(p: { region: HTMLCanvasElement; marks: MapMarks; px: number; className: string; label: string; onClick?: () => void; names?: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const thumb = useMemo(() => {
    const small = shrinkPixels(p.region, Math.max(1, Math.round(p.region.width / (COLS * p.px))));
    const t = document.createElement('canvas'); t.width = COLS * p.px; t.height = ROWS * p.px;
    const c = t.getContext('2d')!; c.imageSmoothingEnabled = false; c.drawImage(small, 0, 0, t.width, t.height);
    return t;
  }, [p.region, p.px]);
  useEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    const k = p.px;
    c.imageSmoothingEnabled = false;
    c.drawImage(thumb, 0, 0);
    // a square ring of whole pixels, w thick, R out from the centre (no half-pixel lines, which blur)
    const ring = (cx: number, cy: number, R: number, w: number, col: string) => {
      c.fillStyle = col;
      c.fillRect(cx - R, cy - R, 2 * R, w); c.fillRect(cx - R, cy + R - w, 2 * R, w); c.fillRect(cx - R, cy - R, w, 2 * R); c.fillRect(cx + R - w, cy - R, w, 2 * R);
    };
    const dot = (at: { x: number; y: number }, col: string, r = 1) => {
      const x = Math.round(at.x * k + k / 2), y = Math.round(at.y * k + k / 2), q = Math.round(r);
      c.fillStyle = '#1a1c2c'; c.fillRect(x - q - 1, y - q - 1, 2 * q + 2, 2 * q + 2);
      c.fillStyle = col; c.fillRect(x - q, y - q, 2 * q, 2 * q);
    };
    const r = 2; // big enough to see on the small map, not so big the food runs together on the big one
    // each place: a small diamond at its middle (his note, Dec 28)
    const pulse = Math.floor(performance.now() / 500) % 2 === 0;
    const diamond = (at: { x: number; y: number }, R: number, fill: string) => {
      const cx = at.x * k + k / 2, cy = at.y * k + k / 2;
      for (const [rr, col] of [[R + 1, '#1a1c2c'], [R, fill]] as const) {
        c.fillStyle = col;
        for (let i = -rr; i <= rr; i++) { const w = rr - Math.abs(i); c.fillRect(Math.round(cx - w), Math.round(cy + i), 2 * w + 1, 1); }
      }
    };
    // every place gets the same small diamond; the goal itself is the one mark that stands out (his note, Dec 29:
    // "Not Goal place, just goal on the minimap")
    for (const pl of p.marks.places) diamond(pl.at, Math.max(2, k), MARK.place.c);
    // no food dots (his note, Dec 28: "Food doesn't need a marker on the map"); the arrow and the tiles show food
    for (const w of p.marks.water) dot(w, MARK.water.c, r + 1);
    for (const m of p.marks.kin) dot(m, MARK.kin.c, r + 1);
    for (const f of p.marks.finds) dot(f, MARK.finds.c, r);
    dot(p.marks.falls, MARK.falls.c, r + 1);
    for (const l of p.marks.landmarks ?? []) dot(l, MARK.falls.c, r + 1);
    for (const h of p.marks.hunters) dot(h, MARK.hunters.c, r + 1);
    if (p.marks.young) dot(p.marks.young, MARK.young.c, r + 1);
    for (const q of p.marks.posts ?? []) dot(q, MARK.posts.c, r);
    if (p.marks.goal) {
      // the goal: a big orange mark with a ring that breathes, so it is the first thing the eye finds after you
      dot(p.marks.goal, MARK.goal.c, r + 2);
      const cx = Math.round(p.marks.goal.x * k + k / 2), cy = Math.round(p.marks.goal.y * k + k / 2), R = r + (pulse ? 6 : 5);
      ring(cx, cy, R + 1, 3, '#1a1c2c'); ring(cx, cy, R, 1, MARK.goal.c);
    }
    // on the big map, each place's name by its marker
    if (p.names) {
      c.textAlign = 'center'; c.textBaseline = 'top'; c.lineJoin = 'round';
      for (const pl of p.marks.places) {
        c.font = `700 ${Math.round(k * 2.6)}px Nunito, system-ui, sans-serif`;
        const x = pl.at.x * k + k / 2, y = pl.at.y * k + k * 2.4;
        c.lineWidth = k * 0.9; c.strokeStyle = '#1a1c2c'; c.strokeText(pl.name, x, y);
        c.fillStyle = '#fbf6e8'; c.fillText(pl.name, x, y);
      }
    }
    // you: always shown, white in a dark ring, with a ring that pulses so the eye finds it
    dot(p.marks.you, MARK.you.c, r + 1);
    if (Math.floor(performance.now() / 450) % 2 === 0) {
      const cx = Math.round(p.marks.you.x * k + k / 2), cy = Math.round(p.marks.you.y * k + k / 2), R = r + 4;
      ring(cx, cy, R, Math.max(1, Math.round(k / 2)), '#f4f4f4');
    }
  });
  const el = <canvas ref={ref} className="roamminicanvas" width={COLS * p.px} height={ROWS * p.px} />;
  return p.onClick
    ? <button className={p.className} aria-label={p.label} onClick={p.onClick}>{el}</button>
    : <div className={p.className} role="img" aria-label={p.label}>{el}</div>;
}

/** What the picker needs from the account: which animals are open, and how far along each lock is. */
export interface PickAccount {
  lives: number;
  unlocked: Record<SpeciesId, boolean>;
  codex: Record<string, number>;
  wins: Record<SpeciesId, number>;
  mastery: Record<SpeciesId, number>;
}
/** How far along each lock is (0 to 100), as the board game's species screen shows it. */
function lockPct(a: PickAccount, id: SpeciesId): number | null {
  switch (id) {
    case 'wolf': return a.codex.wolf ?? 0;
    case 'hare': return Math.min(1, a.wins.mouse) * 100;
    case 'moose': return Math.min(100, (a.mastery.deer / MASTERY_STEPS[2]) * 100);
    case 'tiger': return Math.min(1, a.wins.wolf) * 100;
    case 'hawk': return a.codex.hawk ?? 0;
    default: return null;
  }
}
const isRoamSp = (id: SpeciesId): id is RoamSpecies => (ROAM_SPECIES as readonly string[]).includes(id);
/** Can this animal be picked now: open on the account, and on a first life only the first animal (his call: "Mouse only for now"). */
export function canPick(a: PickAccount | undefined, id: SpeciesId): boolean {
  if (!a) return isRoamSp(id);
  if (!a.unlocked[id]) return false;
  return a.lives > 0 || id === FIRST_SPECIES || SPECIES_ORDER.every((x) => a.unlocked[x]);
}

/**
 * Free roam's own start: pick an animal, then that same button becomes the female or male picker (his rule, Dec 17:
 * plain Female and Male unless the animal has a real name, as Doe and Stag, always with the symbols), as the
 * main game's picker shows them. The account's unlocks hold here as on the board (his note, Dec 29, on live 2.10.0:
 * "every species other than mayfly is unlocked by default now"): a first life is a mouse, the others open as they are
 * earned, hidden ones stay hidden until found. Since 2.10.12 the hawk and the mayfly live here too, flying.
 */
function Picker(p: { onPick: (sp: RoamSpecies, sex: Sex) => void; onBoard?: (sp: SpeciesId, sex?: Sex) => void; onExit: () => void; account?: PickAccount }) {
  const [open, setOpen] = useState<SpeciesId | null>(null);
  const a = p.account;
  // every animal lives in free roam (2.10.12, his ask: take the hex board out everywhere)
  const ids = SPECIES_ORDER.filter((id) => isRoamSp(id));
  const go = (id: SpeciesId, sex?: Sex) => { if (isRoamSp(id)) p.onPick(id, sex ?? 'female'); };
  const tap = (id: SpeciesId) => {
    if (!canPick(a, id)) return;
    if (isRoamSp(id) || splitsBySex(id)) setOpen(id);
    else go(id);
  };
  return (
    <div className="roam roampick" data-screen="roam-pick">
      <div className="roambar"><button className="barbtn" aria-label="Back to home" onClick={p.onExit}><BackChevron /></button><b>Who will you be?</b></div>
      <div className="roampicklist">
        {ids.map((sp) => {
          const ok = canPick(a, sp), d = SPECIES[sp];
          const hidden = !!a && d.group === 'hidden' && !a.unlocked[sp];
          const pct = a && !a.unlocked[sp] ? lockPct(a, sp) : null;
          const why = ok ? null : hidden ? 'Hidden. Live an unusual life to find it.'
            : a && a.unlocked[sp] ? 'Opens after your first life.' : d.unlockText;
          return (
            <div key={sp} className={`roampickrow ${open === sp ? 'open' : ''} ${ok ? '' : 'locked'}`}>
              {open === sp ? (
                // his brother's note (Dec 30): the picker had replaced the animal, so a deer's Female and Male could
                // read as the mouse's. The animal stays on top of its own Female and Male, in the same place.
                <div className="roamsexbox" role="group" aria-label={`${d.name}: female or male`}>
                  <button className="roamsexhead" onClick={() => setOpen(null)} aria-label={`${d.name}, picked. Tap to pick another animal.`}>
                    <span className="pickart"><MenuSprite id={sp as SpriteId} px={2} /></span>
                    <span className="roampickname"><span>{d.name}</span><small>Female or male?</small></span>
                  </button>
                  <div className="roamsexes">
                    <button className="btn" onClick={() => go(sp, 'female')}>{sexLabel(sp, 'female')}</button>
                    <button className="btn" onClick={() => go(sp, 'male')}>{sexLabel(sp, 'male')}</button>
                  </div>
                </div>
              ) : (
                <button className="btn roampickbtn" data-sp={sp} disabled={!ok} aria-disabled={!ok} onClick={() => tap(sp)}>
                  <span className="pickart"><MenuSprite id={sp as SpriteId} px={2} locked={!ok} /></span>
                  <span className="roampickname">
                    <span>{hidden ? '???' : d.name}</span>
                    {why && <small>{why}</small>}
                    {pct !== null && <span className="meter"><span style={{ width: `${pct}%` }} /></span>}
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function RoamDemo(p: { onExit: () => void; resume?: boolean; onLifeEnd?: OnLifeEnd; account?: PickAccount; onBoard?: (sp: SpeciesId, sex?: Sex) => void; tour?: boolean; onTourDone?: () => void }) {
  const q = new URLSearchParams(location.search);
  const want = q.get('sp') as RoamSpecies | null;
  // Continue on the title carries on the life kept on this phone
  const [kept] = useState(() => (p.resume ? loadRoam() : null));
  const [life, setLife] = useState<{ species: RoamSpecies; sex: Sex; n: number } | null>(
    kept ? { species: kept.species, sex: kept.run.sex ?? 'female', n: 0 }
      : want && (ROAM_SPECIES as readonly string[]).includes(want) && (TEST_OPEN_ALL || canPick(p.account, want)) ? { species: want, sex: q.get('sex') === 'female' ? 'female' : 'male', n: 0 } : null);
  // the practice clearing (his note, Dec 29): once per account, before its first free-roam life, skippable; leaving it
  // with Back counts as seen too (his note, Dec 31: it came back on a later life)
  const [practice, setPractice] = useState(!!p.tour && !kept);
  const [practiced, setPracticed] = useState(false);
  // 2.10.15 (his word, Jan 2): "On the very first click of play, just play the tutorial first with the mouse without the
  // species selector. Then and only then open up the species selection screen." The practice is always the mouse
  if (practice) return <RoamPractice species="mouse" sex="female" lives={p.account?.lives ?? 0} onExit={() => { p.onTourDone?.(); p.onExit(); }} onDone={() => { setPractice(false); setPracticed(true); p.onTourDone?.(); }} />;
  if (!life) return <Picker account={p.account} onBoard={p.onBoard} onPick={(species, sex) => setLife({ species, sex, n: Date.now() })} onExit={p.onExit} />;
  return <RoamGame key={`${life.species}-${life.sex}-${life.n}`} species={life.species} sex={life.sex} start={life.n === 0 ? kept : null}
    onExit={p.onExit} onLifeEnd={p.onLifeEnd} onPick={() => { saveRoam(null); setLife(null); }} lives={p.account?.lives ?? 0} practiced={practiced} />;
}
