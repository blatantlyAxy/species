import { Feedback, VersionFooter } from './Support';
import { setStickSense, stickSense, type StickSense } from './roam/roamHud';
import { clearLogs, flushDetails, logLifeDone, logLifeStart, logShortcut, logTurn, noteTap } from './playLog';
import { noteState, trackAbandon, trackRepeat, trackSetup, trackSummary, trackTurn } from './playEvents';
import { Guide } from './Guide';
import { Minimap } from './Minimap';
import { TileMapKey } from './TileMap';
import { ActionButtons, CornerMap, Dock, GoalPanel, SceneBars, Sheet, StatusButton, cardLine, hintLine } from './PlayParts';
import { FieldGuide, TurnFeed, eventsMet, feedFor, pushFeed, type FeedEntry } from './Feed';
import { YoungFamily, YoungMoment } from './Young';
import { PixelScene, canDrawPixels } from './pixel/PixelScene';
import { PHASER_MAP } from './phaser/flag';
import { sceneActs, type TileAct } from './phaser/sceneActs';
import { gameModel, worldModel } from './phaser/gameBoard';
import type { Hex } from './phaser/hexWorld';
import { skyTop } from './pixel/art';
import { HiddenFind } from './Celebrate';
import { EndingArt, MeterIcon, SpeciesSprite } from './pixel/Art';
import { PixelHeading, PixelText } from './pixel/PixelText';
import { Icon, MenuSprite, PicSprite, ScreenHead } from './Kit';
import { ROAM_ANIMALS } from './roam/roamArt';
import { Credits, RoamGuide } from './roam/RoamGuide';
import { LOGO as logoUrl, VALLEY as valleyUrl } from './art/assets';
import { LOGO_CLEAR, STAG_TITLE } from './art/titleArt';
import type { FoodSpriteId, SpriteId } from './pixel/art';
import { playSequence, playSfx, setBackdrop, setSoundPrefs, type Backdrop } from './sound/audio';
import { mealOf, turnSounds } from './sound/turnSounds';
import type { MealShow } from './pixel/meal';
import { mealMs } from './pixel/meal';
import type { PieceSpec } from './pixel/piece';
import { hasMoves, pieceMs } from './pixel/piece';
import { weatherLook, weatherMood } from './pixel/weather';
import type { WeatherLook } from './pixel/weather';
import { eraseAll, loadAccount, loadRun, requestPersistence, saveAccount, saveRun, startedOver } from './storage';
import { PRIVACY_URL, hitBuzz, setVibration } from './native';
import { reducedMotion, setReduceMotion } from './motion';
import { STAGE, TEST_OPEN_ALL } from './stage';
import { getTestTools, useTestTools, type TestScene } from './testTools';
import { SEASONS, type SeasonName } from './sound/places';
import { TestPanel } from './TestPanel';
import { frameNote, scrollToTop } from './frame';
import { ScrollHelper } from './ScrollHelper';
import { Tour, tourSteps, type TourStep, type Box } from './Tour';
import { forgetStatsId, setShareStats, statsAvailable, track, trackDetail, trackLifeEnd, trackLifeResume, trackLifeStart, trackSignatureUnlocked, trackSummaryAction, watchLeave } from './analytics';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  CODEX_NOTES, FIRST_SPECIES, LOCATIONS, INTRO_CARDS, PERKS, SPECIES, SPECIES_ORDER, STAT_FLOOR, STATS, STAT_LABEL, TRAITS, MASTERY_STEPS, canCarry, mutationsFor, signatureOf, signatureOpen, tier2UsesOf,
  NAME_MAX, act, birthRows, createAccount, decodeSave, encodeSave, finishRun, getView, masteryLevel, rollBirth, startRun, statUpkeep, cleanName, suggestName,
  NURSE_ALL, actWhile, exhaustionLoss, hungerOf, foodState, lockAllSignatures, meterAlerts, needsPlayer, openAllSignatures, openAllSpecies, tipText, traitSlots, triggeredTips, upkeepOf, xpForLevel,
  EAT_LABEL, setStepTravel, area, gpCapOf, wakeEarly, weatherOf, foodDef, foodMenu, goalOf, sexLabel, sexNoun, sexOf, splitsBySex, traitText, companyOf,
} from '../engine';
import type {
  Account, Action, BirthRoll, CodexId, DebriefReport, FoodOption, MeterAlert, RestOption, RunState, RunView, Sex, SignatureId, Snap, SpeciesId, Stat, TipId, TraitId, TurnReport,
  TutorialState, WhileResult,
} from '../engine';

// 2.8.0 groundwork: the Phaser build shows a deer's place as tiles; other builds leave Phaser out
const TileScene = PHASER_MAP ? lazy(() => import('./phaser/TileScene')) : null;
// 2.8.0 groundwork: the hex board demo, Phaser preview only (?hex, or the title screen's button)
// the hex demo is a test-copy preview only: never in the live site or the store apps
// 2.10.12 (his ask, Dec 31: "Can we just take out the hex from everywhere?"): the hex board opens only in its own UI test
const HexDemo = PHASER_MAP && TEST_OPEN_ALL && typeof __HEX_BOARD__ !== 'undefined' && __HEX_BOARD__ ? lazy(() => import('./phaser/HexDemo')) : null;
// free roam (his words: "Launch with free roam", Dec 27; "Then if all good, let's ship", Dec 29): every copy plays it,
// live and the store apps included
// The hex board's own UI test (scripts/uitest.tsx) sets __HEX_BOARD__ to keep testing that board; no build sets it.
declare const __HEX_BOARD__: boolean | undefined;
const FREE_ROAM = !(typeof __HEX_BOARD__ !== 'undefined' && __HEX_BOARD__);
const RoamDemo = FREE_ROAM ? lazy(() => import('./roam/RoamDemo')) : null;
const RoamNotes = FREE_ROAM ? lazy(() => import('./roam/RoamDemo').then((m) => ({ default: m.FieldNotesScreen }))) : null;
/** his achievements sheet (Jan 2 2027): the screen beside Field notes */
const RoamAchievements = FREE_ROAM ? lazy(() => import('./roam/AchievementsScreen')) : null;
// his note (Dec 27, "some plays are hex, others open roam"): on the dev copy, Play is free roam, always. The life
// you're living there is kept on the phone under this key (roamWorld's saveRoam), read here without loading the map.
const ROAM_SAVE_KEY = 'mayfly_roam_life';
function roamKept(): { kind: string; day: number; species: SpeciesId } | null {
  try {
    const d = JSON.parse(localStorage.getItem(ROAM_SAVE_KEY) ?? 'null') as { s?: { species?: SpeciesId; day?: number; ended?: unknown; run?: { sex?: Sex } } } | null;
    const k = d?.s;
    if (!k || k.ended || !k.species || !k.run) return null;
    // the animal's own name for the abandon question (his live play, Dec 29: it read "Your jill is still alive")
    return { kind: SPECIES[k.species]?.name.toLowerCase() ?? sexNoun(k.species, k.run.sex), day: k.day ?? 1, species: k.species };
  } catch { return null; }
}
/** Takes free roam's own words out of the address when you leave it, so a reload goes back to the title. */
function dropRoamParams() {
  try {
    const u = new URL(location.href);
    for (const k of ['roam', 'sp', 'sex', 'seed']) u.searchParams.delete(k);
    history.replaceState(null, '', u.toString());
  } catch { /* fine */ }
}
// 2.8.0 groundwork: the real game on the hex board (Phaser preview only): you live on the board, and the full scene
// flips into view for the moments that matter (a hunter, a hunt, a mate, your young, a result)
const HexBoard = PHASER_MAP && !FREE_ROAM ? lazy(() => import('./phaser/HexBoard')) : null;
const BOARD_RINGS_KEY = 'species_board_rings';
// his note (Dec 22): travel isn't instantaneous; on the preview, walking next door takes two turns, by a trail hex
if (PHASER_MAP) setStepTravel(true);
const boardRingsSaved = (): 1 | 2 => { try { return localStorage.getItem(BOARD_RINGS_KEY) === '2' ? 2 : 1; } catch { return 1; } };
/** The tile scene is drawn for a deer in the Phaser build (2.8.0 groundwork). */
const tilesFor = (species: string) => !HexBoard && !!TileScene && species === 'deer';

/** The old board's own screens, which free roam never shows. */
const BOARD_SCREENS: string[] = ['select', 'prep', 'birth', 'play', 'hidden', 'unlock', 'debrief'];
type Screen =
  | 'feedback' | 'guide' | 'credits' | 'menu' | 'intro' | 'select' | 'prep' | 'birth' | 'play' | 'hidden' | 'unlock' | 'debrief' | 'codex' | 'account' | 'settings';

/** 2.2.0: short species words for signature cards ("Mouse only", "your second life as a mouse"). */
const SHORT_NAME: Record<SpeciesId, string> = {
  mouse: 'Mouse', deer: 'Deer', wolf: 'Wolf', hare: 'Hare', moose: 'Moose', tiger: 'Tiger', mayfly: 'Mayfly', dormouse: 'Dormouse', hawk: 'Hawk',
};
const lifeNoun = (sp: SpeciesId) => `a ${SHORT_NAME[sp].toLowerCase()}`;

const PRED_EMOJI: Record<string, string> = { hawk: '🦅', fox: '🦊', wolf: '🐺', rival: '🐺', rival_hawk: '🦅', crows: '🐦' };

const LOAD_NOTICE: Record<string, string> = {
  backup: 'Your save could not be read. Your last backup was restored.',
  reset: 'Your save could not be read, and there was no backup. Starting fresh.',
  run: 'Your life in progress could not continue in this version. Your progress is safe.',
};

const newSeed = () => (Math.floor(Math.random() * 2 ** 31) + 1) >>> 0;
/** 2.8.0: the first life on the board build starts the same for everyone until the tour ends: a mouse born in
 * Clover Field in spring, with quiet neighbours and fair weather, and no hunter, hazard or weather spell while the
 * tour runs (run.guided). Ending or skipping the tour gives the life a fresh seed, so it is random from then on. */
const GUIDED_SEED = 390;

export function App() {
  const [boot] = useState(() => ({ acc: loadAccount(), run: loadRun() }));
  const [account, setAccount] = useState<Account>(boot.acc.account);
  const [run, setRun] = useState<RunState | null>(boot.run.run);
  const [notice, setNotice] = useState<string | null>(
    LOAD_NOTICE[boot.acc.state] ?? (boot.run.dropped ? LOAD_NOTICE.run : null),
  );
  const [accSaved, setAccSaved] = useState(true);
  const [runSaved, setRunSaved] = useState(true);
  const [startError, setStartError] = useState<string | null>(null);
  const [introReplay, setIntroReplay] = useState(false);
  const [screen, setScreen] = useState<Screen>('menu');
  // 2.10.12 (his ask, Dec 31: take the hex board out everywhere): in free roam the old board's screens never show; any
  // way that would open one (an old life kept on the phone, a stray button) lands on the title screen instead
  useEffect(() => { if (FREE_ROAM && BOARD_SCREENS.includes(screen)) setScreen('menu'); }, [screen]);
  const [species, setSpecies] = useState<SpeciesId>('mouse');
  const [invest, setInvest] = useState<Partial<Record<Stat, number>>>({});
  const [traits, setTraits] = useState<TraitId[]>([]);
  /** 2.6.0: the sex picked on the build screen, for a tiger or wolf. Female unless the player picks male. */
  const [sex, setSex] = useState<Sex>('female');
  const [birth, setBirth] = useState<BirthRoll | null>(null);
  const [rerolled, setRerolled] = useState(false);
  /** What the player has typed for the newborn's name. Starts empty for every new life. */
  const [name, setName] = useState('');
  const [report, setReport] = useState<DebriefReport | null>(null);
  const [customising, setCustomising] = useState(false);
  const [hexDemo, setHexDemo] = useState(() => !!HexDemo && new URLSearchParams(location.search).has('hex'));
  const [notesOpen, setNotesOpen] = useState(false);
  const [achOpen, setAchOpen] = useState(false);
  const [roamDemo, setRoamDemo] = useState<false | 'new' | 'resume'>(() => (!!RoamDemo && typeof location !== 'undefined' && new URLSearchParams(location.search).has('roam') ? (roamKept() ? 'resume' : 'new') : false));
  // the kept free-roam life, read again each time the title shows
  const kept = useMemo(() => (RoamDemo && !roamDemo ? roamKept() : null), [roamDemo]);

  useEffect(() => setAccSaved(saveAccount(account)), [account]);
  useEffect(() => setRunSaved(saveRun(run)), [run]);
  useEffect(() => requestPersistence(), []);
  useEffect(() => setSoundPrefs(account.settings.sound, account.settings.music), [account.settings.sound, account.settings.music]);
  // one switch for all sound: the main menu's Sound chip and, since 2.3.6, the speaker button on the play screen's top bar
  const toggleAllSound = () => setAccount((a) => {
    const on = !(a.settings.sound || a.settings.music);
    return { ...a, settings: { ...a.settings, sound: on, music: on } };
  });
  // 2.4.0: Vibration and Reduce motion
  useEffect(() => setVibration(account.settings.vibration), [account.settings.vibration]);
  useEffect(() => setReduceMotion(account.settings.reduceMotion), [account.settings.reduceMotion]);
  useTestTools(); // 2.4.0, dev and test copies: a weather, place or season picked in the Test sheet changes the place's sound too
  // What plays in the background: the sound of the place during a life, quiet for endings and finds, menu music elsewhere.
  const backdrop: Backdrop = screen === 'play' && run
    ? (run.ended ? { kind: 'none' } : placeBackdrop(run))
    : screen === 'hidden' || screen === 'unlock' ? { kind: 'none' } : { kind: 'menu' };
  const backdropKey = JSON.stringify(backdrop);
  // free roam plays its own place sounds; the title's music comes back when you leave it
  useEffect(() => { if (!roamDemo) setBackdrop(JSON.parse(backdropKey) as Backdrop); }, [backdropKey, roamDemo]);

  const [fbFrom, setFbFrom] = useState<Screen>('menu');
  const openFeedback = () => { if (screen !== 'feedback') setFbFrom(screen); setScreen('feedback'); };
  const [guideFrom, setGuideFrom] = useState<Screen>('menu');
  const openGuide = () => { if (screen !== 'guide') setGuideFrom(screen); setScreen('guide'); };
  const fbContext = [
    `Screen: ${fbFrom}`,
    `Account level ${account.level}, ${account.lives} lives`,
    run ? `Run: ${run.species}, turn ${run.age}, ${run.loc}, hp ${run.hp}` : 'No run in progress',
    frameNote(),
  ].join('. ');

  const setTutorial = (f: (t: TutorialState) => TutorialState) => setAccount((a) => ({ ...a, tutorial: f(a.tutorial) }));
  const tourDone = useCallback((skipped: boolean, seen: number) => {
    setAccount((a) => ({ ...a, tutorial: { ...a.tutorial, tourSeen: true } }));
    setRun((r) => (r?.guided ? { ...r, guided: false, rng: newSeed() } : r));
    track(skipped ? 'tour_skip' : 'tour_done', { step: seen });
  }, []);

  // anonymous play counts (1.16): follow the Settings switch, and note where players leave in the middle of a life
  useEffect(() => setShareStats(account.settings.shareStats), [account.settings.shareStats]);
  const leaveRef = useRef({ run, screen });
  leaveRef.current = { run, screen };
  useEffect(() => watchLeave(() => leaveRef.current), []);

  /** The first life skips the species and prep screens: the lowest species, Balanced, no mutation. */
  const goSelect = () => {
    // on dev and test, once every species is open the first life can be any of them, so go to the species screen
    const testOpen = TEST_OPEN_ALL && SPECIES_ORDER.every((id) => account.unlocked[id]);
    if (account.lives === 0 && !testOpen) {
      setSpecies(FIRST_SPECIES);
      setInvest({});
      setTraits([]);
      setCustomising(false);
      if (!account.tutorial.introSeen) setScreen('intro');
      else beBorn(FIRST_SPECIES);
      return;
    }
    setScreen('select');
  };

  const finishIntro = () => {
    setTutorial((t) => ({ ...t, introSeen: true }));
    beBorn(FIRST_SPECIES);
  };

  const choose = (id: SpeciesId, s?: Sex) => {
    setCustomising(false);
    setSpecies(id);
    if (s) setSex(s);
    setInvest({});
    setTraits((t) => t.filter((x) => canCarry(account, id, x)).slice(0, traitSlots(account)));
    setScreen('prep');
  };

  /** The first life on the board build, with the tour still to come, gets the guided start. */
  const guidedStart = (sp: SpeciesId) => !!HexBoard && sp === FIRST_SPECIES && account.lives === 0 && !account.tutorial.tourSeen
    && !tourSwitchedOff();

  const beBorn = (sp: SpeciesId = species) => {
    setStartError(null);
    setBirth(rollBirth(sp, guidedStart(sp) ? GUIDED_SEED : newSeed()));
    setRerolled(false);
    setName('');
    setScreen('birth');
  };

  const begin = () => {
    if (!birth || !cleanName(name)) return;
    try {
      const guided = guidedStart(species);
      const res = startRun(account, species, invest, traits, birth, guided ? GUIDED_SEED : newSeed(), name, splitsBySex(species) ? sex : undefined);
      if (guided) res.run.guided = true;
      logLifeStart(account, res.run);
      trackLifeStart(account, res.run, traits.length);
      trackSetup(res.run);
      setAccount(res.account);
      setRun(res.run);
      setReport(null);
      setCustomising(false);
      playSfx('born');
      setScreen('play');
    } catch (e) {
      setStartError((e as Error).message);
    }
  };

  const finish = () => {
    if (!run || !run.ended) return;
    const res = finishRun(account, run);
    logLifeDone();
    trackLifeEnd(run);
    trackSummary(run);
    for (const n of res.report.newSpecies ?? []) track('species_unlock', { species: n.id });
    if (res.report.signatureOpened) trackSignatureUnlocked(run.species, res.report.signatureOpened);
    setAccount(res.account);
    setSpecies(run.species);
    setReport(res.report);
    setRun(null);
    setScreen(res.report.hiddenSpecies?.length ? 'hidden' : res.report.newSpecies?.length ? 'unlock' : 'debrief');
  };

  const resetAll = () => {
    eraseAll();
    clearLogs();
    forgetStatsId();
    setAccount(createAccount());
    setRun(null);
    setReport(null);
    setNotice(null);
    setScreen('menu');
  };

  /** Replace this device's progress with a save code. A life in progress belongs to the old account, so it ends. */
  const importSave = (code: string): string | null => {
    try {
      const acc = decodeSave(code);
      startedOver(); // a cloud copy of the replaced progress must not be merged back in
      setAccount(acc);
      setRun(null);
      setReport(null);
      setScreen('menu');
      setNotice(`Save loaded: level ${acc.level}, ${acc.lives} lives lived.`);
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };

  // 1.14.2: a new screen starts at its top, not where the last one was scrolled to
  useEffect(() => { scrollToTop(); }, [screen]);

  // the play log's sealed detail needs the server's public key; fetch it once, quietly, and seal anything waiting
  useEffect(() => { void flushDetails(); }, []);

  // buttons tapped go into the sealed detail of the next turn's log entry, by their words only
  const tapped = (e: React.MouseEvent) => {
    const el = (e.target as Element | null)?.closest?.('button, a, [role="button"], [role="tab"], [role="radio"], [role="switch"]');
    if (!el) return;
    noteTap(el.getAttribute('aria-label') || el.textContent || '');
  };

  if (achOpen && RoamAchievements) {
    return (
      <div className="console playing roamconsole">
        <Suspense fallback={<div className="screen pad dim">Loading your achievements…</div>}>
          <RoamAchievements onBack={() => setAchOpen(false)} livesAs={account.livesAs} />
        </Suspense>
      </div>
    );
  }
  if (notesOpen && RoamNotes) {
    return (
      <div className="console playing roamconsole">
        <Suspense fallback={<div className="screen pad dim">Loading your notes…</div>}>
          <RoamNotes onBack={() => setNotesOpen(false)} />
        </Suspense>
      </div>
    );
  }
  if (roamDemo && RoamDemo) {
    return (
      <div className="console playing roamconsole">
        <Suspense fallback={<div className="screen pad dim">Loading the map…</div>}>
          <RoamDemo resume={roamDemo === 'resume'} onExit={() => { dropRoamParams(); setRoamDemo(false); }}
            account={account}
            tour={!account.tutorial.roamPracticeSeen && account.lives === 0 && !tourSwitchedOff()} onTourDone={() => setTutorial((t) => ({ ...t, roamPracticeSeen: true }))}
            onLifeEnd={(r) => {
              // a free-roam life counts on the account like any other: XP, level, mastery, wins and what it unlocks
              const res = finishRun(account, r);
              trackLifeEnd(r);
              // what the free-roam life opened, as the board's lives count it (his rule, Dec 29: "build it observable")
              for (const n of res.report.newSpecies ?? []) track('species_unlock', { species: n.id, mode: 'roam' });
              setAccount(res.account);
              return { xp: res.report.payout.xp, levelUp: res.report.levelAfter > res.report.levelBefore ? res.report.levelAfter : 0, unlocks: (res.report.newSpecies ?? []).map((n) => SPECIES[n.id].name) };
            }} />
        </Suspense>
      </div>
    );
  }
  if (hexDemo && HexDemo) {
    return (
      <div className="console playing hexconsole">
        <Suspense fallback={<div className="screen pad dim">Loading the hex board…</div>}>
          <HexDemo onExit={() => setHexDemo(false)} />
        </Suspense>
      </div>
    );
  }
  return (
    <div className={`console ${screen === 'play' && run ? 'playing' : ''}`} onClickCapture={tapped}>
      {(!accSaved || !runSaved) && (
        <div className="savewarn" role="alert">
          Your progress is not being saved on this device (storage is full or blocked). Copy a save code from Settings to keep it.
        </div>
      )}
      {notice && (
        <div className="savewarn info" role="status">
          <span>{notice}</span>
          <button className="linkbtn" onClick={() => setNotice(null)}>OK</button>
        </div>
      )}
      {screen === 'menu' && (
        RoamDemo ? (
        // the dev copy: Play is free roam, and Continue carries on the free-roam life kept on this phone
        <Menu account={account} hasRun={!!kept} hasEnded={false}
          liveLife={kept ? { kind: kept.kind } : undefined}
          // Continue carries on the free-roam life kept on this phone, and nothing else: no life on the old board
          onContinue={() => { if (kept) setRoamDemo('resume'); }} onStart={() => { if (kept) trackDetail('life_abandon', { mode: 'roam', species: kept.species, day: kept.day }); try { localStorage.removeItem(ROAM_SAVE_KEY); } catch { /* fine */ } setRoamDemo('new'); }}
          onNotes={() => setNotesOpen(true)}
          onAchievements={RoamAchievements ? () => setAchOpen(true) : undefined}
          onCredits={() => setScreen('credits')}
          onCodex={() => setScreen('codex')} onAccount={() => setScreen('account')} onSettings={() => setScreen('settings')}
          onFeedback={openFeedback}
          onSoundToggle={toggleAllSound}
          onGuide={openGuide}
          // the dev and test copies only (his ask, Jan 2: "I need to unlock all species to check"); never on live
          onOpenAll={TEST_OPEN_ALL ? () => setAccount((a) => openAllSpecies(a)) : undefined} />
        ) : (
        <Menu account={account} hasRun={!!run && !run.ended} hasEnded={!!run?.ended}
          liveLife={run && !run.ended ? { kind: SPECIES[run.species].name.toLowerCase(), name: run.name } : undefined}
          onContinue={() => { if (run) { setSpecies(run.species); if (!run.ended) { trackLifeResume(run); noteState(run); } } setScreen('play'); }} onStart={goSelect}
          onOpenAll={TEST_OPEN_ALL ? () => { setAccount((a) => openAllSpecies(a)); setScreen('select'); } : undefined}
          onSignatures={TEST_OPEN_ALL ? (open) => setAccount((a) => (open ? openAllSignatures(a) : lockAllSignatures(a))) : undefined}
          onCodex={() => setScreen('codex')} onAccount={() => setScreen('account')} onSettings={() => setScreen('settings')}
          onHexDemo={HexDemo ? () => setHexDemo(true) : undefined}
          onFeedback={openFeedback}
          onSoundToggle={toggleAllSound}
          onGuide={openGuide} />
        )
      )}
      {screen === 'intro' && (introReplay
        ? <Intro onDone={() => { setIntroReplay(false); setScreen('settings'); }} lastLabel="Done" />
        : <Intro onDone={finishIntro} lastLabel="Begin my first life" />)}
      {screen === 'select' && !FREE_ROAM && <Select account={account} onPick={choose} onBack={() => setScreen('menu')}
        // one step opens every hint; free for now, and the place a rewarded unlock would go (2.0)
        onRevealHints={() => setTutorial((t) => ({ ...t, unlockHints: true }))}
        onOpenAll={TEST_OPEN_ALL ? () => setAccount((a) => openAllSpecies(a)) : undefined} />}
      {screen === 'prep' && (
        <Prep account={account} species={species} invest={invest} setInvest={setInvest}
          traits={traits} setTraits={setTraits} customising={customising} sex={sex} setSex={setSex}
          onBorn={() => (customising ? setScreen('birth') : beBorn())}
          onBack={() => (customising ? setScreen('birth') : goSelect())} />
      )}
      {screen === 'birth' && birth && (
        <Birth account={account} birth={birth} species={species} sex={splitsBySex(species) ? sex : undefined} rerolled={rerolled} name={name} onName={setName}
          onReroll={() => { setBirth(rollBirth(species, newSeed())); setRerolled(true); }}
          onCustomise={account.lives === 0 ? () => { setCustomising(true); setScreen('prep'); } : undefined}
          error={startError} onBegin={begin} onBack={() => setScreen(account.lives === 0 ? 'menu' : 'prep')} />
      )}
      {screen === 'play' && run && !FREE_ROAM && (
        <Play account={account} run={run} onRun={setRun} onFinish={finish} onMenu={() => setScreen('menu')} onSoundToggle={toggleAllSound}
          onTipSeen={(id) => setTutorial((t) => (t.tipsSeen[id] ? t : { ...t, tipsSeen: { ...t.tipsSeen, [id]: true } }))}
          onEventsSeen={(met) => setTutorial((t) => {
            const fresh = Object.entries(met).filter(([id]) => !t.eventsSeen[id]);
            return fresh.length ? { ...t, eventsSeen: { ...t.eventsSeen, ...Object.fromEntries(fresh) } } : t;
          })}
          onHideTips={() => setTutorial((t) => ({ ...t, tipsOff: true }))} onGuide={openGuide}
          onTourDone={tourDone} />
      )}
      {screen === 'hidden' && report?.hiddenSpecies?.length ? (
        <HiddenFind id={report.hiddenSpecies[0]} name={report.name}
          onContinue={() => setScreen(report.newSpecies?.length ? 'unlock' : 'debrief')} />
      ) : null}
      {screen === 'unlock' && report?.newSpecies?.length ? (
        <UnlockFlash species={report.newSpecies} onContinue={() => setScreen('debrief')} />
      ) : null}
      {screen === 'debrief' && report && !FREE_ROAM && (
        <Debrief report={report} species={report.species} account={account}
          onAgain={(s?: Sex) => choose(report.species, s)} onMenu={() => setScreen('menu')} />
      )}
      {screen === 'codex' && <Codex account={account} onBack={() => setScreen('menu')} />}
      {screen === 'account' && <AccountScreen account={account} onBack={() => setScreen('menu')} />}
      {screen === 'settings' && (
        <SettingsScreen account={account} hasRun={!!run} roam={!!RoamDemo} onBack={() => setScreen('menu')}
          onTipsOff={(v) => setTutorial((t) => ({ ...t, tipsOff: v }))}
          onActionList={(v) => setAccount((a) => ({ ...a, settings: { ...a.settings, actionList: v } }))}
          onClassicScene={(v) => setAccount((a) => ({ ...a, settings: { ...a.settings, classicScene: v } }))}
          onSound={(v) => setAccount((a) => ({ ...a, settings: { ...a.settings, sound: v } }))}
          onMusic={(v) => setAccount((a) => ({ ...a, settings: { ...a.settings, music: v } }))}
          onVibration={(v) => setAccount((a) => ({ ...a, settings: { ...a.settings, vibration: v } }))}
          onReduceMotion={(v) => setAccount((a) => ({ ...a, settings: { ...a.settings, reduceMotion: v } }))}
          onShowIntro={() => { setIntroReplay(true); setScreen('intro'); }}
          onShowTour={() => setTutorial((t) => ({ ...t, tourSeen: false }))}
          onShareStats={(v) => setAccount((a) => ({ ...a, settings: { ...a.settings, shareStats: v } }))}
          onImport={importSave} onErase={resetAll} />
      )}
      {screen === 'guide' && (RoamDemo
        ? <RoamGuide onClose={() => setScreen(guideFrom)} closeLabel="Back" />
        : <Guide found={account.hiddenFound} onClose={() => setScreen(guideFrom)} closeLabel={guideFrom === 'play' ? 'Back to my life' : 'Back'} />)}
      {screen === 'credits' && <Credits onClose={() => setScreen('menu')} />}
      {screen === 'feedback' && <Feedback context={fbContext} onClose={() => setScreen(fbFrom)} />}
      {screen !== 'feedback' && !(screen === 'play' && run) && <VersionFooter onFeedback={RoamDemo && screen === 'menu' ? undefined : openFeedback} />}
      <ScrollHelper quiet={screen === 'play'} />
    </div>
  );
}

// ---------------- menu ----------------

function levelProgress(a: Account): number {
  const lo = xpForLevel(a.level);
  const hi = xpForLevel(a.level + 1);
  return Math.max(0, Math.min(1, (a.xp - lo) / Math.max(1, hi - lo)));
}

function Menu(p: {
  account: Account; hasRun: boolean; hasEnded: boolean; onContinue: () => void; onStart: () => void;
  onCodex: () => void; onAccount: () => void; onSettings: () => void; onGuide: () => void; onSoundToggle: () => void;
  onHexDemo?: () => void;
  onNotes?: () => void;
  /** free roam: the Achievements screen, beside Field notes (his sheet, Jan 2 2027) */
  onAchievements?: () => void;
  /** free roam: Credits and Send feedback in their own row under Field notes (his pick, Dec 29) */
  onCredits?: () => void;
  onFeedback: () => void; onOpenAll?: () => void; onSignatures?: (open: boolean) => void; liveLife?: { kind: string; name?: string };
}) {
  const soundOn = p.account.settings.sound || p.account.settings.music;
  // 2.1.0: Begin with a life still going asks first, so a life is never lost by a stray tap (Adam's note)
  const [askAbandon, setAskAbandon] = useState(false);
  return (
    <>
      <div className={`titlecard titlehero${p.onCredits ? ' onescreen' : ''}`}>
        {/* 3.0 screens (his ask, Dec 27): the title is a picture now: the valley (SpriteCook) with the game's own
            animals in it and the SpriteCook wordmark over the sky */}
        <img className="valley" src={valleyUrl} alt="" />
        <span className="herocast" aria-hidden="true">
          {p.onCredits ? (
            // his ask, Dec 29: "A deer drinking at the glen, a wolf on the distant hill"
            <>
              {/* his word, Dec 29: "Just put the deer on the side of the glen as we had before" */}
              <PicSprite pic={STAG_TITLE} className="hero deer onbank tbob" />
              <PicSprite pic={ROAM_ANIMALS.wolf[0]} className="hero wolf onhill" />
            </>
          ) : (
            <>
              <PicSprite pic={ROAM_ANIMALS.stag[0]} className="hero deer tbob" />
              <PicSprite pic={ROAM_ANIMALS.wolf[0]} className="hero wolf tbob b" flip />
            </>
          )}
          <PicSprite pic={ROAM_ANIMALS.hare[0]} className="hero mouse tbob c" flip />
        </span>
        <h1 className="herologo"><span className="sr">Mayfly</span><img src={p.onCredits ? LOGO_CLEAR : logoUrl} alt="" /></h1>
        <div className="titletop">
          {!p.onCredits && <button type="button" className="topchip" onClick={p.onFeedback}><Icon id="chat" size={16} />Feedback</button>}
          {p.onCredits ? (
            // his ask, Dec 29: mute as a small button with no text, and the level as a small bar in the top right
            <>
              <button type="button" className="topchip iconchip" aria-pressed={soundOn} aria-label={soundOn ? 'Sound on' : 'Sound off'} title={soundOn ? 'Sound on' : 'Sound off'} onClick={p.onSoundToggle}>
                <Icon id={soundOn ? 'soundOn' : 'soundOff'} size={16} />
              </button>
              <div className="toplevel" aria-label={`Level ${p.account.level}, ${p.account.lives === 1 ? '1 life lived' : `${p.account.lives} lives lived`}`}>
                {/* his word, Dec 29: "don't show the level bar at all on title screen. No use for it there." */}
                <span>Level {p.account.level}</span>
              </div>
            </>
          ) : (
            <button type="button" className="topchip" aria-pressed={soundOn} onClick={p.onSoundToggle}>
              <Icon id={soundOn ? 'soundOn' : 'soundOff'} size={16} />{soundOn ? 'Sound on' : 'Sound off'}
            </button>
          )}
        </div>
      </div>
      {!p.onCredits && <p className="tagline herotag">Live one life at a time. Die often. Come back stranger.</p>}
      <div className={`screen pad stack menulist${p.onCredits ? ' onescreen' : ''}`}>
        {(p.hasRun || p.hasEnded) && !(askAbandon && p.onCredits) && (
          <button className="btn primary big" onClick={p.onContinue}>{p.hasEnded ? 'See how your last life ended' : 'Continue your life'}</button>
        )}
        {askAbandon && p.liveLife ? (
          <div className="abandonask" role="alertdialog" aria-labelledby="abandon-q">
            <p id="abandon-q"><strong>Your {p.liveLife.kind}{p.liveLife.name ? `, ${p.liveLife.name},` : ''} is still alive. Abandon it?</strong></p>
            <p className="small dim">Starting a new life replaces this one for good.</p>
            <div className="row">
              <button className="btn danger" onClick={() => { setAskAbandon(false); trackAbandon(); p.onStart(); }}>Abandon it</button>
              <button className="btn" autoFocus onClick={() => setAskAbandon(false)}>Keep it</button>
            </div>
          </div>
        ) : (
          <button className={`btn big ${p.hasRun || p.hasEnded ? '' : 'primary'}`} onClick={() => (p.liveLife ? setAskAbandon(true) : p.onStart())}>
            {p.hasRun || p.hasEnded ? 'Start a new life' : 'Play'}
          </button>
        )}
        {!p.onCredits && <div className="levelline">
          <span className="badge">Level {p.account.level}</span>
          <div className="meter" aria-hidden="true"><div style={{ width: `${levelProgress(p.account) * 100}%` }} /></div>
          <span className="small dim">{p.account.lives === 1 ? '1 life lived' : `${p.account.lives} lives lived`}</span>
        </div>}
        <div className="menugrid">
          <button className="btn tile" onClick={p.onGuide}><Icon id="book" size={32} />How to play</button>
          <button className="btn tile" onClick={p.onCodex}><Icon id="lens" size={32} />Codex</button>
          <button className="btn tile" onClick={p.onAccount}><Icon id="star" size={32} />Account</button>
          <button className="btn tile" onClick={p.onSettings}><Icon id="gear" size={32} />Settings</button>
        </div>
        {p.onNotes && (p.onAchievements ? (
          <div className="row two titlesmall notesrow">
            <button className="btn notesbtn" data-action="field-notes" onClick={p.onNotes}><Icon id="leaf" size={20} />Field notes</button>
            <button className="btn notesbtn" data-action="achievements" onClick={p.onAchievements}><Icon id="star" size={20} />Achievements</button>
          </div>
        ) : <button className="btn notesbtn" data-action="field-notes" onClick={p.onNotes}><Icon id="leaf" size={20} />Field notes</button>)}
        {/* his pick, Dec 29: Credits and Send feedback side by side in their own row; Feedback shows only here */}
        {p.onCredits && (
          <div className="row two titlesmall">
            <button className="btn" data-action="credits" onClick={p.onCredits}><Icon id="heart" size={16} />Credits</button>
            <button className="btn" data-action="feedback" onClick={p.onFeedback}><Icon id="chat" size={16} />Send feedback</button>
          </div>
        )}
        {TEST_OPEN_ALL && p.onOpenAll && SPECIES_ORDER.some((id) => !p.account.unlocked[id]) && (
          <button className="btn testonly" onClick={p.onOpenAll}>Test copy only: open all species</button>
        )}
        {TEST_OPEN_ALL && p.onSignatures && (SPECIES_ORDER.some((id) => (p.account.livesAs?.[id] ?? 0) > 0)
          ? <button className="btn testonly" data-action="lock-signatures" onClick={() => p.onSignatures!(false)}>Test copy only: lock all signatures again</button>
          : <button className="btn testonly" data-action="open-signatures" onClick={() => p.onSignatures!(true)}>Test copy only: open all signatures</button>)}
        {TEST_OPEN_ALL && p.onHexDemo && <button className="btn testonly" data-action="hex-demo" onClick={p.onHexDemo}>Preview only: try the hex map</button>}
        <p className="small dim credit" data-credit="tierzoo">
          {RoamDemo ? (
            // his words, Dec 29
            <>Indie game inspired by{' '}<a href="https://www.tierzoo.com" target="_blank" rel="noopener noreferrer">TierZoo</a>. Not affiliated with them,{'\u00a0'}yet!</>
          ) : (
            <>Built on the foundation laid by{' '}
            <a href="https://www.tierzoo.com" target="_blank" rel="noopener noreferrer">TierZoo</a>.
            <br />An independent fan-made game, not affiliated with TierZoo.</>
          )}
          <br /><a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" data-link="privacy">Privacy policy</a>
        </p>
      </div>
    </>
  );
}

// ---------------- intro ----------------

/** 3.0 screens: the intro's pictures, drawn in the game's own pixel animals in place of emoji. */
const INTRO_ART: SpeciesId[][] = [['mouse'], ['mouse', 'hare', 'deer'], ['mouse', 'wolf']];

function Intro(p: { onDone: () => void; lastLabel: string }) {
  const [i, setI] = useState(0);
  const card = INTRO_CARDS[i];
  const last = i === INTRO_CARDS.length - 1;
  return (
    <div className="screen pad stack introcard" data-intro={i}>
      <div className="birthplate introplate" aria-hidden="true">
        <span>{INTRO_ART[i % INTRO_ART.length].map((id, k) => <MenuSprite key={`${id}${k}`} id={id} px={5} className={`tbob ${k ? 'b' : ''}`} />)}</span>
      </div>
      <h2 style={{ textAlign: 'center' }}>{card.title}</h2>
      <p className="introtext">{card.text}</p>
      <div className="dots" aria-label={`Card ${i + 1} of ${INTRO_CARDS.length}`}>
        {INTRO_CARDS.map((_, k) => <span key={k} className={k === i ? 'on' : ''} />)}
      </div>
      <button className="btn primary center" autoFocus onClick={() => (last ? p.onDone() : setI(i + 1))}>
        {last ? p.lastLabel : 'Next'}
      </button>
      <button className="btn center" onClick={p.onDone}>Skip</button>
    </div>
  );
}

function Switch(p: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button className={`btn switch ${p.on ? 'on' : ''}`} role="switch" aria-checked={p.on} onClick={() => p.onChange(!p.on)}>
      <span className="switchtext"><span>{p.label}</span>{p.hint && <span className="hint">{p.hint}</span>}</span>
      <span className="switchstate" aria-hidden="true"><span className="knob" />{p.on ? 'On' : 'Off'}</span>
    </button>
  );
}

/** 2.10.9 (his brother's note, Dec 30: "the joystick is too sensitive"): how far the thumb goes before the animal moves
 *  and speeds up. Kept on this device. */
function StickSetting() {
  const [v, setV] = useState<StickSense>(stickSense);
  const opts: { id: StickSense; label: string }[] = [{ id: 'low', label: 'Low' }, { id: 'normal', label: 'Normal' }, { id: 'high', label: 'High' }];
  return (
    <div className="setgroup stickset">
      <div className="stickhead"><span>Stick sensitivity</span><span className="hint">Low needs a longer push to walk and to run. High is the quickest.</span></div>
      <div className="row stickopts" role="radiogroup" aria-label="Stick sensitivity">
        {opts.map((o) => (
          <button key={o.id} role="radio" aria-checked={v === o.id} className={`btn chipbtn ${v === o.id ? 'on' : ''}`}
            onClick={() => { setStickSense(o.id); setV(o.id); }}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

function SettingsScreen(p: {
  account: Account; hasRun: boolean; onTipsOff: (v: boolean) => void; onActionList: (v: boolean) => void; onClassicScene: (v: boolean) => void;
  onSound: (v: boolean) => void; onMusic: (v: boolean) => void; onVibration: (v: boolean) => void; onReduceMotion: (v: boolean) => void;
  onShowIntro: () => void; onShowTour: () => void; onShareStats: (v: boolean) => void; onImport: (code: string) => string | null; onErase: () => void; onBack: () => void;
  /** the dev copy, where Play is free roam: the board game's own options stay out */
  roam?: boolean;
}) {
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [importing, setImporting] = useState(false);
  const [loadArmed, setLoadArmed] = useState(false);
  const [eraseArmed, setEraseArmed] = useState(false);
  const exportRef = useRef<HTMLTextAreaElement>(null);
  const saveCode = useMemo(() => encodeSave(p.account), [p.account]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(saveCode);
      setStatus({ ok: true, text: 'Save code copied.' });
    } catch {
      exportRef.current?.select();
      setStatus({ ok: false, text: 'Couldn\'t copy it. The code is selected below, so copy it by hand.' });
    }
  };
  const load = () => {
    if (!loadArmed) { setLoadArmed(true); return; }
    const err = p.onImport(code);
    setLoadArmed(false);
    if (err) setStatus({ ok: false, text: err });
  };
  return (
    <div className="screen pad stack" data-screen="settings">
      <ScreenHead title="Settings" onBack={p.onBack} />
      <h3><Icon id="soundOn" size={16} />Sound</h3>
      <div className="setgroup">
        <Switch label="Sound effects" on={p.account.settings.sound} onChange={p.onSound} />
        <Switch label="Music and nature sounds" on={p.account.settings.music} onChange={p.onMusic}
          hint="The speaker button in a life mutes all sound. So does the iPhone silent switch." />
        <Switch label="Vibration" on={p.account.settings.vibration} onChange={p.onVibration} hint="Buzzes when a hunter hits you. Not in iPhone browsers." />
      </div>
      <h3><Icon id="bolt" size={16} />Motion</h3>
      <div className="setgroup">
        <Switch label="Reduce motion" on={p.account.settings.reduceMotion} onChange={p.onReduceMotion}
          hint="Hunts and weather jump to how they end. On by itself if your phone asks for less motion." />
      </div>
      <h3><Icon id="paw" size={16} />Controls</h3>
      <StickSetting />
      {!p.roam && <h3><Icon id="play" size={16} />Play</h3>}
      {!p.roam && <div className="setgroup">
        <Switch label="Don't show tips" on={p.account.tutorial.tipsOff} onChange={p.onTipsOff} hint="Hides the hints that show the first time something happens." />
        <Switch label="Classic view" on={p.account.settings.classicScene} onChange={p.onClassicScene} hint="Shows the simple emoji scene. Try it if the pixel scene is slow." />
        <Switch label="Actions as a single list" on={p.account.settings.actionList} onChange={p.onActionList} hint="Off puts two buttons in a row, so more fits on screen." />
      </div>}
      {!p.roam && <div className="row two">
        <button className="btn" onClick={p.onShowIntro}>Show the intro again</button>
        <button className="btn" disabled={!p.account.tutorial.tourSeen} onClick={p.onShowTour}>
          {p.account.tutorial.tourSeen ? 'Show the tour again' : 'The tour shows next time you play'}
        </button>
      </div>}
      {statsAvailable() && (
        <>
          <h3><Icon id="shield" size={16} />Privacy</h3>
          <div className="setgroup privacy">
            <Switch label="Count my plays anonymously" on={p.account.settings.shareStats} onChange={p.onShareStats}
              hint="No name or account: it shows what to fix." />
          </div>
        </>
      )}
      <h3><Icon id="acorn" size={16} />Your save</h3>
      <p className="small dim">Kept on this device. A save code backs it up or moves it.</p>
      <div className="row two">
        <button className="btn" onClick={copy}>Copy save code</button>
        {!importing && <button className="btn" onClick={() => setImporting(true)}>Load a save code</button>}
      </div>
      <details className="savecode"><summary className="small">Show the code</summary>
        <textarea ref={exportRef} className="fbtext codebox" rows={2} readOnly value={saveCode} aria-label="Your save code" onFocus={(e) => e.currentTarget.select()} />
      </details>
      {!importing ? null : (
        <>
          <textarea className="fbtext codebox" rows={3} value={code} placeholder="Paste a save code here" aria-label="Save code to load"
            onChange={(e) => { setCode(e.target.value); setLoadArmed(false); setStatus(null); }} />
          <p className="small warnline">This replaces your progress here{p.hasRun ? ' and ends your current life' : ''}.</p>
          <button className="btn" disabled={!code.trim()} onClick={load}>{loadArmed ? 'Tap again to replace my progress' : 'Load this code'}</button>
        </>
      )}
      {status && <div className="small" role="status" style={{ color: status.ok ? 'var(--good)' : 'var(--bad)' }}>{status.text}</div>}
      <button className="btn danger" onClick={() => (eraseArmed ? p.onErase() : setEraseArmed(true))}>
        {eraseArmed ? 'Tap again to erase everything' : 'Erase save and start over'}
      </button>
      {eraseArmed && <p className="small warnline">This erases all progress on this device for good.</p>}
    </div>
  );
}

// ---------------- species select ----------------

/**
 * How to unlock each species, said plainly (1.15). Shown once the player opens the hints on the species screen.
 * A Reddit player could not work out how to find the hidden ones.
 */
const UNLOCK_HINT: Partial<Record<SpeciesId, string>> = {
  wolf: 'Watching a hunt, hearing wolves howl and escaping a pack all fill the Wolf entry. A deer that wins unlocks it at once.',
  hare: `Win as a mouse: ${SPECIES.mouse.goal}`,
  moose: 'Every turn a deer lives adds Deer mastery, and a deer win adds 15 more.',
  tiger: `Win as a wolf: ${SPECIES.wolf.goal}`,
  hawk: 'Spotting a hawk, hiding from one and escaping one all fill the Hawk entry. Mice and hares meet the most hawks.',
  // Hidden species keep their names out of the hint until found (2.0.1): Akshay's own riddles.
  mayfly: 'No rest for the wicked.',
  dormouse: "Gluttony is a sin, but it's a satisfying one.",
};

function Select(p: { account: Account; onPick: (id: SpeciesId, sex?: Sex) => void; onBack: () => void; onOpenAll?: () => void; onRevealHints: () => void }) {
  const a = p.account;
  const hints = a.tutorial.unlockHints;
  const anyLocked = SPECIES_ORDER.some((id) => !a.unlocked[id]);
  // how far along each lock is, for its meter (0 to 100). 2.2.0 (his words): the text says only what is needed,
  // never the current count; the meter alone shows how far along it is.
  const lockMeter = (id: SpeciesId): { pct: number } | null => {
    switch (id) {
      case 'wolf': return { pct: a.codex.wolf };
      case 'hare': return { pct: Math.min(1, a.wins.mouse) * 100 };
      case 'moose': return { pct: Math.min(100, (a.mastery.deer / MASTERY_STEPS[2]) * 100) };
      case 'tiger': return { pct: Math.min(1, a.wins.wolf) * 100 };
      case 'hawk': return { pct: a.codex.hawk };
      default: return null;
    }
  };
  const groups: { title: string; ids: SpeciesId[] }[] = [
    { title: 'Wild animals', ids: SPECIES_ORDER.filter((id) => SPECIES[id].group === 'regular') },
    { title: 'Predators', ids: SPECIES_ORDER.filter((id) => SPECIES[id].group === 'predator') },
    { title: 'Hidden species', ids: SPECIES_ORDER.filter((id) => SPECIES[id].group === 'hidden') },
  ];
  // 2.6.1 (his ask): for a species whose lives differ by sex, tapping its card turns that card into the
  // male/female pick, so the choice comes right after the species and before the build screen.
  const [sexFor, setSexFor] = useState<SpeciesId | null>(null);
  const tap = (id: SpeciesId) => {
    if (!a.unlocked[id]) return;
    if (splitsBySex(id)) setSexFor((cur) => (cur === id ? null : id));
    else p.onPick(id);
  };
  const HOW_FOUND: Partial<Record<SpeciesId, string>> = {
    mayfly: 'Found by never resting once.',
    dormouse: 'Found by eating far past full.',
  };
  return (
    <div className="screen pad stack">
      <ScreenHead title="Choose a species" onBack={p.onBack} />
      {groups.map((g) => (
        <div key={g.title} className="stack">
          <h3>{g.title}</h3>
          {g.ids.map((id) => {
            const d = SPECIES[id];
            const open = a.unlocked[id];
            const hidden = d.group === 'hidden' && !open;
            const lock = lockMeter(id);
            return (
              <div key={id} className={`card ${open ? 'pick' : 'locked'}${sexFor === id ? ' choosing' : ''}`} onClick={() => tap(id)}>
                <div className="pickhead">
                  <span className="pickart"><MenuSprite id={id} px={3} locked={!open} /></span>
                  <span className="pickinfo">
                    <b className="pickname">{open ? d.name : '???'}</b>
                    <span className={`badge ${open ? '' : 'dimtag'}`}>{open ? `${a.gp[id]}/${gpCapOf(id)} Gene Points` : hidden ? 'Hidden' : <><Icon id="lock" size={16} /> Locked</>}</span>
                  </span>
                </div>
                {open && sexFor === id ? (
                  // 2.6.9 (his ask): the tapped card turns into the pick, as Live again does: the same two buttons in place of its text
                  <div className="sexpick" role="group" aria-label={`Female or male ${d.name.toLowerCase()}`}>
                    {(['female', 'male'] as Sex[]).map((s) => (
                      <button key={s} type="button" className="btn primary" data-sex={s}
                        onClick={(e) => { e.stopPropagation(); p.onPick(id, s); }}>{sexLabel(id, s)}</button>
                    ))}
                  </div>
                ) : open ? (
                  <>
                    <div className="small dim">{d.role}. Goal: {d.goal}</div>
                    {HOW_FOUND[id] && a.wins[id] === 0 && a.mastery[id] === 0 && <div className="small dim">{HOW_FOUND[id]}</div>}
                    <div className="small dim">Mastery {masteryLevel(a.mastery[id])} &middot; {a.wins[id]} wins</div>
                    {signatureOpen(a, id) && <div className="small dim" data-signature-line={id}>Signature: {TRAITS[signatureOf(id)].name}</div>}
                  </>
                ) : hidden ? (
                  <div className="small dim">
                    Hidden species. Live an unusual life to find it.
                    {hints && UNLOCK_HINT[id] && <div className="hinttext">Hint: {UNLOCK_HINT[id]}</div>}
                  </div>
                ) : (
                  <div className="small dim">
                    {d.unlockText}
                    {lock && <div className="meter"><div style={{ width: `${lock.pct}%` }} /></div>}
                    {hints && UNLOCK_HINT[id] && <div className="hinttext">Hint: {UNLOCK_HINT[id]}</div>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
      {anyLocked && !hints && (
        <button className="btn center" data-action="unlock-hints" onClick={p.onRevealHints}>Show unlock hints</button>
      )}
      {TEST_OPEN_ALL && p.onOpenAll && SPECIES_ORDER.some((id) => !a.unlocked[id]) && (
        <button className="btn center testonly" onClick={p.onOpenAll}>Test copy only: open all species</button>
      )}
    </div>
  );
}

// ---------------- prep ----------------

type Invest = Partial<Record<Stat, number>>;

/** One-tap builds. They raise the "up" stats and lower the "down" stats, within caps and your Gene Points. */
const PRESETS: { id: string; label: string; up: Stat[]; down: Stat[] }[] = [
  { id: 'balanced', label: 'Balanced', up: [], down: [] },
  { id: 'brute', label: 'Brute', up: ['strength', 'health'], down: ['intelligence'] },
  { id: 'sprinter', label: 'Sprinter', up: ['mobility', 'stamina'], down: ['intelligence'] },
  { id: 'thinker', label: 'Thinker', up: ['intelligence', 'senses'], down: ['strength'] },
];

function presetInvest(species: SpeciesId, gp: number, preset: (typeof PRESETS)[number]): Invest {
  const d = SPECIES[species];
  const invest: Invest = {};
  let points = gp;
  for (const s of preset.down) {
    const lower = Math.min(2, d.baseStats[s] - STAT_FLOOR);
    if (lower > 0) { invest[s] = -lower; points += lower; }
  }
  let progressed = true;
  while (points > 0 && progressed) {
    progressed = false;
    for (const s of preset.up) {
      if (points <= 0) break;
      const cur = invest[s] ?? 0;
      if (d.baseStats[s] + cur >= d.caps[s]) continue;
      invest[s] = cur + 1;
      points--;
      progressed = true;
    }
  }
  return invest;
}

function sameInvest(a: Invest, b: Invest): boolean {
  return STATS.every((s) => (a[s] ?? 0) === (b[s] ?? 0));
}

/** What raising one stat costs, read from the engine's upkeep calculation (not hardcoded). */
function upkeepRules(species: SpeciesId, s: Stat): string[] {
  const base = SPECIES[species].baseStats[s];
  const out: string[] = [];
  const seen = new Set<string>();
  for (let k = 1; k <= 8; k++) {
    const u = statUpkeep(species, s, base + k);
    const per = k === 1 ? 'per point' : `per ${k} points`;
    if (u.hunger > 0 && !seen.has('hunger')) { seen.add('hunger'); out.push(`+${u.hunger} Food used each turn ${per}`); }
    if (u.energy > 0 && !seen.has('energy')) { seen.add('energy'); out.push(`+${u.energy} Energy each turn ${per}`); }
    if (u.move > 0 && !seen.has('move')) { seen.add('move'); out.push(`+${u.move} Energy per move ${per}`); }
    if (u.growUp > 0 && !seen.has('growUp')) { seen.add('growUp'); out.push(`+${u.growUp} turn${u.growUp === 1 ? '' : 's'} to grow up ${per}`); }
  }
  return out;
}

function upkeepSummary(species: SpeciesId, stats: Record<Stat, number>): string {
  const u = upkeepOf(species, stats);
  const parts: string[] = [];
  if (u.hunger) parts.push(`+${u.hunger} Food used each turn`);
  if (u.energy) parts.push(`+${u.energy} Energy each turn`);
  if (u.move) parts.push(`+${u.move} Energy per move`);
  if (u.growUp) parts.push(`+${u.growUp} turn${u.growUp === 1 ? '' : 's'} to grow up`);
  return parts.length ? parts.join(', ') : 'none yet';
}

/**
 * A stat as a row of segments, 1 to the species cap. A notch after the starting value marks where upkeep begins.
 * Filled above the notch = Gene Points spent (green); emptied below it = refunded (amber); past what the Gene Points
 * left can reach = locked (dim). Tap a segment to set the value. Also a slider: arrow keys, Home, End.
 */
function StatBar(p: { label: string; base: number; cap: number; value: number; left: number; onSet: (v: number) => void }) {
  const { base, cap, value, left } = p;
  const reach = Math.min(cap, value + left);
  const onKey = (e: React.KeyboardEvent) => {
    let t: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') t = value + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') t = value - 1;
    else if (e.key === 'Home') t = STAT_FLOOR;
    else if (e.key === 'End') t = reach;
    if (t === null) return;
    e.preventDefault();
    p.onSet(Math.max(STAT_FLOOR, Math.min(reach, t)));
  };
  return (
    <div className="segbar" role="slider" tabIndex={0} aria-label={p.label}
      aria-valuemin={STAT_FLOOR} aria-valuemax={cap} aria-valuenow={value}
      aria-valuetext={`${value} of ${cap}, starts at ${base}`} onKeyDown={onKey}>
      {Array.from({ length: cap }, (_, k) => {
        const i = k + 1;
        const state = i <= value ? (i > base ? 'spent' : 'kept') : i <= base ? 'refund' : i > reach ? 'locked' : 'open';
        return <span key={i} data-seg={i} data-state={state} aria-hidden="true"
          className={`seg ${state}${i === base ? ' base' : ''}`} onClick={() => p.onSet(i)} />;
      })}
    </div>
  );
}

function Prep(p: {
  account: Account; species: SpeciesId; invest: Invest;
  setInvest: (v: Invest) => void; traits: TraitId[]; setTraits: (t: TraitId[]) => void;
  customising?: boolean; onBorn: () => void; onBack: () => void;
  sex: Sex; setSex: (s: Sex) => void;
}) {
  const d = SPECIES[p.species];
  const split = splitsBySex(p.species);
  const sexNow = split ? p.sex : undefined;
  const gp = p.account.gp[p.species];
  const spent = STATS.reduce((a, s) => a + (p.invest[s] ?? 0), 0);
  const left = gp - spent;
  const slots = traitSlots(p.account);
  const full = p.traits.length >= slots;
  const stats = Object.fromEntries(STATS.map((s) => [s, d.baseStats[s] + (p.invest[s] ?? 0)])) as Record<Stat, number>;
  /** Set a stat to a value (tap on a segment, arrow keys, or the minus and plus buttons). Same budget rules as ever. */
  const setStat = (s: Stat, target: number) => {
    const cur = d.baseStats[s] + (p.invest[s] ?? 0);
    if (target === cur || target < STAT_FLOOR || target > d.caps[s]) return;
    if (target - cur > left) return;
    p.setInvest({ ...p.invest, [s]: target - d.baseStats[s] });
  };
  const bump = (s: Stat, delta: number) => setStat(s, d.baseStats[s] + (p.invest[s] ?? 0) + delta);
  const [ptab, setPtab] = useState<'stats' | 'mutations'>('stats');
  const toggle = (t: TraitId) => {
    if (p.traits.includes(t)) p.setTraits(p.traits.filter((x) => x !== t));
    else if (!full) p.setTraits([...p.traits, t]);
  };
  return (
    <div className="screen pad stack prep">
      <PixelHeading text={d.name}><SpeciesSprite id={p.species} px={2} className="headsprite" /></PixelHeading>
      <p className="small dim">{sexNow && <b className="sexnow" data-sex={sexNow}>{sexLabel(p.species, sexNow)} &middot; </b>}Goal: {goalOf(p.species, sexNow)}</p>
      <div className="tabs preptabs" role="tablist" aria-label="Stats or mutations">
        <button type="button" role="tab" aria-selected={ptab === 'stats'} className={`tab ${ptab === 'stats' ? 'on' : ''}`} onClick={() => setPtab('stats')}>Stats &middot; {left} left</button>
        <button type="button" role="tab" aria-selected={ptab === 'mutations'} className={`tab ${ptab === 'mutations' ? 'on' : ''}`} onClick={() => setPtab('mutations')}>Mutations &middot; {p.traits.length}/{slots}</button>
      </div>
      <div className="stack preppane" hidden={ptab !== 'stats'}>
      <h3 className="srhead">Stats &middot; {left} Gene Points left</h3>
      <details className="explain small dim">
        <summary>How stats and Gene Points work</summary>
        <p>Raising a stat costs a Gene Point, and more Food or Energy.</p>
        <p>Lower a stat to get a point back.</p>
        <p>A {d.name.toLowerCase()} holds up to {gpCapOf(p.species)} Gene Points. Spend them, or new ones are lost.</p>
        <p>Tap a bar to set a stat. Upkeep shows under each raised bar.</p>
      </details>
      <div className="row presets">
        {PRESETS.map((pr) => {
          const inv = presetInvest(p.species, gp, pr);
          return (
            <button key={pr.id} type="button" className={`btn chipbtn ${sameInvest(inv, p.invest) ? 'on' : ''}`}
              onClick={() => p.setInvest(inv)}>{pr.label}</button>
          );
        })}
      </div>
      <div>
        {STATS.map((s) => {
          const add = p.invest[s] ?? 0;
          const val = d.baseStats[s] + add;
          const canDown = val > STAT_FLOOR;
          const canUp = val < d.caps[s] && left > 0;
          const upWhy = val >= d.caps[s] ? 'At the species cap' : left <= 0 ? 'No Gene Points left' : '';
          const rules = upkeepRules(p.species, s);
          return (
            <div key={s}>
              <div className="stathead">
                <span>{STAT_LABEL[s]}</span>
                <span className="statval">
                  <b style={{ color: add > 0 ? 'var(--good)' : add < 0 ? 'var(--warn)' : 'var(--accent)' }}>{val}</b>
                  <span className="dim small"> / {d.caps[s]}</span>
                  {add !== 0 && <span className={`small arrow ${add > 0 ? 'up' : 'down'}`}> {add > 0 ? '▲' : '▼'} ({add > 0 ? '+' : ''}{add})</span>}
                </span>
              </div>
              <div className="statctl">
                <button className="btn mini center" disabled={!canDown} aria-label={`Lower ${STAT_LABEL[s]}`} title={canDown ? 'Lower: refunds a Gene Point' : 'Already at the minimum'} onClick={() => bump(s, -1)}>-</button>
                <StatBar label={STAT_LABEL[s]} base={d.baseStats[s]} cap={d.caps[s]} value={val} left={left} onSet={(v) => setStat(s, v)} />
                <button className="btn mini center" disabled={!canUp} aria-label={`Raise ${STAT_LABEL[s]}`} title={upWhy || 'Raise: costs a Gene Point'} onClick={() => bump(s, 1)}>+</button>
              </div>
              <div className={`upkeep small dim ${add > 0 ? '' : 'quiet'}`}>{rules.length ? `Upkeep above ${d.baseStats[s]}: ${rules.join('; ')}` : 'No upkeep'}</div>
            </div>
          );
        })}
      </div>
      <p className="small dim">Upkeep now: {upkeepSummary(p.species, stats)}.</p>
      </div>
      <div className="stack preppane" hidden={ptab !== 'mutations'}>
      <h3 className="srhead">Mutations (pick up to {slots})</h3>
      <p className="small dim">Pick up to {slots}. Each one helps in its moment and has a price.</p>
      {full && <p className="small warnline">Slots full ({p.traits.length}/{slots}). Unpick one to swap.</p>}
      {mutationsFor(p.species).map((t) => {
        const tr = { ...TRAITS[t], ...traitText(t, sexNow) };
        const uses = p.account.traitUses[t] ?? 0;
        const need = tier2UsesOf(t);
        const awakened = uses >= need;
        const on = p.traits.includes(t);
        const isSig = !!tr.species;
        if (isSig && !canCarry(p.account, p.species, t)) {
          // 2.2.0: the signature is shown, locked, until the second life as this species
          return (
            <div key={t} className="card locked mutbtn sigcard" data-signature={t} aria-disabled="true">
              <div className="row spread">
                <b className="pickname"><SpeciesSprite id={p.species} px={2} locked /> {tr.name}</b>
                <span className="badge">Locked</span>
              </div>
              <div className="small">{tr.benefit}</div>
              <div className="small opens">Opens on your second life as {lifeNoun(p.species)}.</div>
            </div>
          );
        }
        const blocked = full && !on;
        return (
          <button key={t} type="button" className={`card pick mutbtn ${isSig ? 'sigcard' : ''}`} disabled={blocked}
            data-signature={isSig ? t : undefined}
            title={blocked ? `Slots full (${p.traits.length}/${slots}). Unpick one to swap.` : undefined}
            style={on ? { borderColor: 'var(--accent)' } : undefined} onClick={() => toggle(t)}>
            <div className="row spread">
              <b className={isSig ? 'pickname' : undefined}>{on ? '✔ ' : ''}{isSig && <SpeciesSprite id={p.species} px={2} />}{isSig ? ' ' : ''}{tr.name}</b>
              <span className="badge">{isSig ? `${SHORT_NAME[p.species]} only · ` : ''}{tr.stat} &middot; {awakened ? 'Tier II' : 'Tier I'}</span>
            </div>
            <div className="small">{tr.benefit}{awakened ? `. ${tr.tier2}` : ''}</div>
            <div className="small dim">Price: {tr.price}</div>
            {!awakened && (
              <>
                <div className="small dim" style={{ marginTop: 4 }}>Tier II after {need} {tr.unit} ({uses}/{need})</div>
                <div className="meter"><div style={{ width: `${Math.min(100, (uses / need) * 100)}%` }} /></div>
              </>
            )}
          </button>
        );
      })}
      </div>
      <div className="stickybar">
        <button className="btn center" onClick={p.onBack}>{p.customising ? 'Back to my birth' : 'Back'}</button>
        <button className="btn primary center" onClick={p.onBorn}>{p.customising ? 'Done' : 'Be born'}</button>
      </div>
    </div>
  );
}

// ---------------- birth ----------------

const BIRTH_ROW_HELP: Record<string, string> = {
  Season: 'When in the year you are born. The later the season, the sooner winter arrives.',
  Start: 'How well set up you are. A strong start adds Health and a fuller Food bar; a weak one takes them away.',
  Place: 'Where you begin and how many predators live nearby.',
};

function Birth(p: {
  account: Account; birth: BirthRoll; species: SpeciesId; sex?: Sex; rerolled: boolean; onReroll: () => void;
  name: string; onName: (n: string) => void;
  onCustomise?: () => void; onBegin: () => void; onBack: () => void; error?: string | null;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const kind = sexNoun(p.species, p.sex);
  const named = cleanName(p.name);
  const canReroll = p.account.level >= 3 && !p.rerolled;
  const firstLife = p.account.lives === 0;
  const rows = birthRows(p.birth);
  const season = (rows.find((r) => r.label === 'Season')?.text.split(/[:\s]/)[0] ?? '').toLowerCase();
  return (
    <div className="screen pad stack birth">
      <ScreenHead title="Birth luck" onBack={p.onBack}><span className={`badge ${p.birth.luck}`}>{p.birth.luck}</span></ScreenHead>
      <div className={`birthplate ${season}`} aria-hidden="true"><MenuSprite id={p.species} px={6} className="tbob" /></div>
      {firstLife && (
        <p className="small dim">Season, Start and Place shape this life. Tap a label to learn more.</p>
      )}
      {rows.map((r) => (
        <div key={r.label} className="birthrow">
          <button type="button" className="rowlabel" aria-expanded={open === r.label}
            title={BIRTH_ROW_HELP[r.label]} onClick={() => setOpen(open === r.label ? null : r.label)}>{r.label}</button>
          <div>
            <div>{r.text}</div>
            {open === r.label && <div className="small dim">{BIRTH_ROW_HELP[r.label]}</div>}
          </div>
        </div>
      ))}
      {p.error && <p className="small warnline" role="alert">{p.error} Go back and adjust your build.</p>}
      {/* every life gets a name the player chooses; Into the wild waits for one */}
      <form className="namebox" data-panel="name" onSubmit={(e) => { e.preventDefault(); if (named) p.onBegin(); }}>
        <label htmlFor="animal-name">Name your {kind}</label>
        <div className="namerow">
          <input id="animal-name" type="text" value={p.name} maxLength={NAME_MAX} autoComplete="off" autoCapitalize="words"
            spellCheck={false} enterKeyHint="go" placeholder={`Your ${kind}'s name`} aria-describedby="animal-name-hint"
            onChange={(e) => p.onName(e.target.value)} />
          <button type="button" className="btn" onClick={() => p.onName(suggestName(p.species, Math.random(), named))}>Suggest</button>
        </div>
        <div id="animal-name-hint" className="small dim">{named ? `${named} it is.` : `Up to ${NAME_MAX} letters.`}</div>
        <button type="submit" className="btn primary center big" disabled={!named}>Into the wild</button>
      </form>
      {canReroll && <button className="btn center" onClick={p.onReroll}>Reroll this birth (once)</button>}
      {p.onCustomise && <button className="linkbtn" onClick={p.onCustomise}>Customise your {SPECIES[p.species].name.toLowerCase()}</button>}
    </div>
  );
}

// ---------------- play ----------------

function Bar(p: { cls: string; label: string; value: number; max: number }) {
  const pct = Math.max(0, Math.min(100, (p.value / p.max) * 100));
  const kind = p.cls.split(' ')[0];
  return (
    <div className={`bar ${p.cls}`}>
      <span className="barlabel">
        {(kind === 'hp' || kind === 'food' || kind === 'en') && <MeterIcon kind={kind} food={kind === 'food' ? foodState(p.value) : undefined} />}{p.label}
      </span>
      <div className="track"><div className="fill" style={{ width: `${pct}%` }} /></div>
      <span className="num">{p.value}/{p.max}</span>
    </div>
  );
}

function Chips(p: { a: Snap; b: Snap; hpCause?: string }) {
  // Each chip shows the change in the number on screen (arrow = direction) and is coloured by whether it is good or bad.
  const hp = p.b.hp - p.a.hp;
  const food = p.b.satiety - p.a.satiety;
  const energy = p.b.energy - p.a.energy;
  const items: { name: string; d: number; cls: string; good: boolean }[] = [
    { name: hp < 0 && p.hpCause ? `Health (${p.hpCause})` : 'Health', d: hp, cls: 'hp', good: hp > 0 },
    { name: 'Food', d: food, cls: 'food', good: food > 0 },
    { name: 'Energy', d: energy, cls: 'en', good: energy > 0 },
  ];
  if (p.a.herd !== p.b.herd) items.push({ name: 'Herd', d: p.b.herd - p.a.herd, cls: 'herd', good: p.b.herd > p.a.herd });
  const shown = items.filter((i) => i.d !== 0);
  if (!shown.length) return <div className="chips"><span className="chip zero">no change</span></div>;
  return (
    <div className="chips">
      {shown.map((i) => (
        <span key={i.name} className={`chip ${i.cls} ${i.good ? 'good' : 'bad'}`}>{i.name} {i.d > 0 ? '▲' : '▼'} {i.d > 0 ? '+' : ''}{i.d}</span>
      ))}
    </div>
  );
}

function reportTone(r: TurnReport, ended: RunState['ended']): 'bad' | 'good' | 'gold' | 'warn' | 'plain' {
  if (ended?.type === 'win') return 'gold';
  if (r.threat?.outcome === 'killed' || ended?.type === 'death') return 'bad';
  if (r.threat?.outcome === 'hurt' || r.afterAction.hp < r.before.hp) return 'bad';
  if (r.threat?.outcome === 'safe') return 'good';
  if (r.afterArrival.hp < r.afterAction.hp) return 'warn';
  return 'plain';
}

function isNotable(r: TurnReport, ended: RunState['ended']): boolean {
  // young born or weaned (1.14) hold the card too: a moment worth a look
  return !!r.threat || !!ended || r.afterArrival.hp < r.before.hp || !!r.young || !!r.goal;
}

/** Result of the action you took: heading, verdict, what happened, and the stat changes. */
function ResultBlock(p: { r: TurnReport; hideHead?: boolean }) {
  const { r } = p;
  return (
    <>
      {!p.hideHead && <div className="rhead">{r.turn === 0 ? 'Birth luck' : `Turn ${r.turn}: ${r.action}`}</div>}
      {r.threat && (
        <div className={`verdict ${r.threat.outcome}`}>
          {PRED_EMOJI[r.threat.pred]} {r.threat.name}:{' '}
          {r.threat.outcome === 'safe' ? 'you came through unharmed' : r.threat.outcome === 'hurt' ? 'you were hurt' : 'you did not survive'}
        </div>
      )}
      {r.resolve.map((l, i) => <div key={`r${i}`} className="rl">{l}</div>)}
      {r.turn > 0 && <Chips a={r.before} b={r.afterAction} />}
    </>
  );
}

/** The named causes of Health lost at the start of the next turn, such as "Cold", or undefined if the world cost nothing. */
function hpCauseOf(r: TurnReport): string | undefined {
  return [...new Set((r.envHits ?? []).map((h) => h.chip))].join(', ') || undefined;
}

/** What the next turn opened with: upkeep, the new event, and what it cost you. */
function ArrivalBlock(p: { r: TurnReport; ended: RunState['ended']; head: 'now' | 'next' }) {
  const { r } = p;
  if (!r.arrival.length) return null;
  if (p.ended) return <>{r.arrival.map((l, i) => <div key={`a${i}`} className="rl">{l}</div>)}</>;
  return (
    <>
      <div className={`rhead ${p.head}`}>{r.turn === 0 ? 'The first moments' : `Turn ${r.turn + 1} begins`}</div>
      {r.arrival.map((l, i) => <div key={`a${i}`} className="rl">{l}</div>)}
      <Chips a={r.afterAction} b={r.afterArrival} hpCause={hpCauseOf(r)} />
    </>
  );
}

function FlashScreen(p: { tone: string; title: string; children: ReactNode; button: ReactNode; onContinue: () => void }) {
  return (
    <div className={`screen flash ${p.tone}`}>
      <div className="flashtitle"><span className="sr">{p.title}</span><PixelText text={p.title} /></div>
      <div className="flashbody">{p.children}</div>
      <button className="btn primary center" autoFocus onClick={p.onContinue}>{p.button}</button>
    </div>
  );
}

/** Heading for a turn where the world, not an action, cost Health. Names the cause and the number. */
function worldHeading(r: TurnReport): string {
  if (r.envHits?.length) return r.envHits.map((h) => `${h.cause}: -${h.hp} Health`).join(' · ');
  const lost = r.afterAction.hp - r.afterArrival.hp;
  return `Lost ${lost} Health`;
}

function UnlockFlash(p: { species: NonNullable<DebriefReport['newSpecies']>; onContinue: () => void }) {
  const names = p.species.map((u) => SPECIES[u.id].name).join(' and ');
  useEffect(() => playSfx('unlock'), []);
  return (
    <FlashScreen tone="gold" title={`New species: ${names}`} button="Continue" onContinue={p.onContinue}>
      {p.species.map((u) => (
        <div key={u.id} className="report">
          <div className="unlocksprite"><SpeciesSprite id={u.id} px={6} label={SPECIES[u.id].name} /></div>
          <div className="rl">{u.condition}</div>
          <div className="small dim">Find it in the species list when you press Play.</div>
        </div>
      ))}
    </FlashScreen>
  );
}

// ---- the Play screen (v1.3) fits one screen: top bar, scene, event, tip and the action dock. Details open in sheets ----

// 2.4.0: the Reduce motion switch in Settings counts too
const prefersReducedMotion = reducedMotion;

const CARD_AUTO_MS = 1000; // a quiet card fades up by itself after this long
const CARD_LEAVE_MS = 340; // time the card takes to fade up into the log
const SHEET_LEAVE_MS = 140; // time a closing sheet takes to slide away
const TOUR_DELAY_MS = 450; // the first-play tour starts once the Play screen has faded in
/** The UI test switches the tour off for every account but its own block. */
const tourSwitchedOff = () => (globalThis as { __MAYFLY_TOUR_OFF__?: boolean }).__MAYFLY_TOUR_OFF__ === true;

/** Older turns, newest first, each as a whole group. The latest turn is shown above them, so it is dropped here. */
function earlierTurns(history: string[], max = 3): { label: string; lines: string[] }[] {
  const chunks: { label: string; lines: string[] }[] = [];
  let cur: { label: string; lines: string[] } | null = null;
  for (const l of history) {
    const m = /^— Turn (\d+) —$/.exec(l);
    if (m) { cur = { label: `Turn ${m[1]}`, lines: [] }; chunks.push(cur); }
    else {
      if (!cur) { cur = { label: 'Birth', lines: [] }; chunks.push(cur); }
      cur.lines.push(l);
    }
  }
  return chunks.slice(0, -1).reverse().slice(0, max);
}

const SEASON_INDEX: Record<string, number> = { Spring: 0, Summer: 1, Autumn: 2, Winter: 3 };
const NEST_WORD: Partial<Record<SpeciesId, string>> = { mouse: 'Nest', hare: 'Leverets', tiger: 'Den', hawk: 'Nest' };
const YOUNG_WORD: Partial<Record<SpeciesId, string>> = { mouse: 'pups', hare: 'leverets', tiger: 'cubs', hawk: 'chicks' };
const FOE_SPRITE: Record<string, SpriteId> = {
  hawk: 'hawk', fox: 'fox', wolf: 'wolf', rival: 'wolf', rival_tiger: 'tiger', tiger: 'tiger', swallow: 'swallow', trout: 'trout',
  rival_hawk: 'hawk', crows: 'crow', dholes: 'wolf',
};
const FOE_TAG: Record<string, string> = {
  hawk: 'Hawk', fox: 'Fox', wolf: 'Wolf pack', rival: 'Rival', rival_tiger: 'Rival tiger', tiger: 'Tiger', swallow: 'Swallow', trout: 'Trout',
  rival_hawk: 'Rival hawk', crows: 'Crows', dholes: 'Wild dogs',
};

/** The top bar: menu, where and when, the goal counter, the Status button and How to play. */
/** 2.3.0: kills big enough to leave a few dark red pixels on the ground until the next turn. */
const BIG_PREY = new Set(['deer', 'calf', 'hare', 'kill', 'carcass']);

function PlayBar(p: { view: RunView; status: ReactNode; onMenu: () => void; onGuide: () => void; onGoal: () => void; rolling?: boolean; goalPulse?: string; soundOn: boolean; onSound: () => void; onTest?: () => void }) {
  const { view } = p;
  return (
    // Two bars (2.3.6). The top one holds the menu, the place you are in (2.3.7), the speaker and How to play. The one
    // under it is this life's: the turn, the season and weather, the goal and Status.
    <div className="topbars" data-panel="topbar">
      <div className="appbar">
        <button className="barbtn" aria-label="Menu" title="Menu (your life is saved)" onClick={p.onMenu}>☰</button>
        {/* 2.3.7: the place you are in, where the game's name was */}
        <div key={view.locName} className="appname place" title={view.blurb}>{view.locName}</div>
        <div className="appright">
        {/* 2.4.0, dev and test copies only: the Test sheet, to play any hunt, weather or new sound now */}
        {TEST_OPEN_ALL && p.onTest && <button type="button" className="barbtn testonly" aria-label="Test" title="Test hunts, weather and sounds" onClick={p.onTest}><span aria-hidden="true">🧪</span></button>}
        {/* 2.3.6: one tap mutes every sound; tap again for the two switches as they were set in Settings, both on */}
        <button type="button" className="barbtn mute" aria-label="Sound" aria-pressed={p.soundOn} title={p.soundOn ? 'Mute all sound' : 'Turn sound back on'} onClick={p.onSound}>
          <span aria-hidden="true">{p.soundOn ? '🔊' : '🔇'}</span>
        </button>
        <button className="barbtn" aria-label="Guide" title="How to play" onClick={p.onGuide}>?</button>
        </div>
      </div>
      <div className="playbar">
        {/* 2.3.7: the turn first, then the season and the weather, on two short lines */}
        <div className="when">
          <div className="turnline">Turn <span key={view.turn} className={p.rolling ? 'turnroll' : 'turntick'}>{view.turn}</span><span className="turnmax">/{view.maxTurns}</span></div>
          <div className="seasonline">
            {view.seasonName}
            {/* 2.1.0: the weather now; a spell of rain, mist, cold or snow lasts a few turns and changes what there is to eat */}
            <span key={view.weather.id} className={`wxchip ${view.weather.id}`} data-panel="weather" title={`${view.weather.name}: ${view.weather.line}`}>
              <span aria-hidden="true">{view.weather.icon}</span> {view.weather.name}
            </span>
          </div>
        </div>
        {/* a two-part goal (the deer's rank and herd) stacks on two short lines so it is never cut off; a tap opens the Goal sheet: the whole goal, its stages and what is in the way (1.14) */}
        <button type="button" key={p.goalPulse ?? 'goal'} className={`goalpill ${view.goalShort.includes(' · ') ? 'twoline' : ''} ${view.goalTight ? 'tight' : ''} ${p.goalPulse ? (p.goalPulse.endsWith('up') ? 'goalpulse up' : 'goalpulse down') : ''}`} title={view.goalLine} aria-haspopup="dialog" onClick={p.onGoal}>
          <span key={view.goalShort} className="goalnow" aria-hidden="true">{view.goalShort.split(' · ').map((t) => <span key={t} className="gline">{t}</span>)}</span>
          <span className="srhead">Goal: {view.goalLine}</span>
        </button>
        {p.status}
      </div>
    </div>
  );
}

/**
 * 2.4.0, dev and test copies only: a hunt or move picked in the Test sheet, played on the scene now. It stays for the
 * turn it was picked on, and the next turn goes back to the game's own set pieces. The live build has no Test sheet.
 */
function testPiece(run: RunState, scene: TestScene): PieceSpec {
  const player = run.species as SpriteId;
  const key = `test:${scene.n}`;
  if (scene.move) return { key, player, move: scene.move };
  const pred = scene.pred!;
  const foe = FOE_SPRITE[pred];
  const mateLost = scene.mate;
  const marks = scene.outcome !== 'safe' || mateLost ? (mateLost ? 'mate' as const : 'you' as const) : undefined;
  // the hunter comes in and stalks first, then strikes (2.4.1: it used to strike before it had arrived)
  return { key, player, arrive: { pred, foe }, result: { pred, foe, outcome: scene.outcome, mateLost }, marks, approachFirst: true };
}
/** The weather on the scene: the turn's own, or (dev and test copies) the one picked in the Test sheet. */
const sceneWeather = (run: RunState, season: number): WeatherLook => getTestTools().weather ?? weatherLook(run.event?.id, weatherOf(run), season);

/** The place's background sound, with the weather in it (2.4.0: rain hiss in a storm, muffled mist, no birds in still air). */
function placeBackdrop(run: RunState): Backdrop {
  const v = getView(run);
  const season = v.map.season ?? SEASON_INDEX[v.seasonName] ?? 0;
  const weather = weatherMood(sceneWeather(run, season), run.event?.id);
  // 2.4.2: each place and season has its own sound; on dev and test the Test sheet can swap in another to hear it
  const t = getTestTools();
  const place = t.place ?? run.loc;
  const seasonName: SeasonName = t.season ?? SEASONS[season] ?? 'summer';
  return {
    kind: 'place', biome: LOCATIONS[place]?.biome ?? LOCATIONS[run.loc].biome, place, season: seasonName, winter: seasonName === 'winter',
    ...(weather ? { weather } : {}),
  };
}

/** 2.4.0: how your own hunt looks: a wolf's pack fans out, a tiger crouches then leaps, a hawk stoops from high up. */
/** 2.6.2: who runs with a wolf on a pack hunt: its birth pack (two shown), or its mate, and the pups once they follow. */
function runnersOf(run: RunState): MealShow['runners'] {
  if (run.species !== 'wolf') return undefined;
  const c = companyOf(run);
  return { full: c.pack ? 2 : c.mate ? 1 : 0, small: c.young };
}

function huntStyle(run: RunState): MealShow['style'] {
  const hunt = run.report?.target ? foodDef(run.report.target)?.hunt : undefined;
  if (!hunt) return undefined;
  // 2.6.2: a wolf on its own runs its prey down alone; with a pack or a mate, they fan out beside it
  if (run.species === 'wolf' && (hunt === 'pack' || hunt === 'calf' || hunt === 'test')) {
    const c = companyOf(run);
    return c.pack || c.mate ? 'pack' : undefined;
  }
  if (run.species === 'tiger') return 'leap';
  if (hunt === 'stoop') return 'stoop';
  return undefined;
}

/** 2.3.0: which meal set piece a turn's meal plays. */
const mealKind = (ate: NonNullable<ReturnType<typeof mealOf>>): MealShow['kind'] => (ate.hunt ? (ate.ate ? 'catch' : 'miss') : 'plant');

/** 2.6.6: a short pause after the moves end, so the result does not land on the last frame. */
const SETTLE_BEAT_MS = 250;

/**
 * 2.6.6 (his note: "The results banner should show AFTER the animation has played. Across the game."): how long the
 * turn's moves play on the scene, so its result card or note waits for them. The meal or hunt plays first, then the
 * hunter's strike or your Hide or Bolt (and, after a calm turn, a hunter arriving). 0 when nothing moves: the plain
 * emoji scene, a screen that cannot draw pixels, or reduced motion.
 */
function settleMs(latest: RunState, holding: boolean, classic: boolean): number {
  if (classic || !canDrawPixels() || prefersReducedMotion()) return 0;
  const ate = mealOf(latest);
  const meal = ate ? mealMs(mealKind(ate)) : 0;
  const piece = scenePiece(latest, holding);
  const moves = piece && hasMoves(piece) ? pieceMs(piece) : 0;
  // 2.8.0 groundwork: on the hex board the card waits for the board to turn over too, and (his rule) for a crossing
  // into a new place to play out first
  const crossed = BOARD_BUILD && latest.report?.crossed ? ARRIVE_MS : 0;
  if (meal + moves > 0) return meal + moves + SETTLE_BEAT_MS + (BOARD_BUILD ? FLIP_MS : 0) + crossed;
  return crossed ? crossed + FLIP_MS : 0;
}

/** 2.8.0 groundwork: the hex board turns over to the scene in this long, so what plays there waits for it. */
const FLIP_MS = 600;
const BOARD_BUILD = !!HexBoard;
/** The actions that are mating, for the moment the scene shows them. */
/**
 * 2.8.0 (his note, Dec 22: "It's show, not tell. ... Ask them to do the action."): the board's first-play tour. Each
 * step asks for one thing, and goes on once it is done: walk, look at the world and come back, eat, then open the
 * goal and Status. Nothing is explained that the game shows by itself.
 */
function boardTour(name: string | undefined, eatLabel: string | undefined,
  tr: { current: { pickId: string | null; walkTo: string[]; pos: string; turns: number; world: boolean; picking: string | null; sheet: string | null } }): TourStep[] {
  const turnOf = () => { let base = 0; return { start: () => { base = tr.current.turns; }, done: () => tr.current.turns > base }; };
  const board = '[data-panel="environment"] .scenestage';
  // his note (Dec 22): an arrow to the one spot to tap. The tour picks a ringed spot next to the animal, above it if it
  // can, so the bubble below keeps clear of it; on the guided first life that is the same spot every time.
  let goal: string | null = null;
  const scene = () => (window as unknown as { __hexScene?: { screenOf(h: Hex): { x: number; y: number }; cssSize(): number; debug?(): { at?: Hex } } }).__hexScene;
  const boxOf = (id: string): Box | null => {
    const s = scene(); const el = document.querySelector('.hexboard.ingame'); const h = area.parseHex(id);
    if (!s || !el || !h) return null;
    const r = el.getBoundingClientRect(); const p = s.screenOf(h); const z = s.cssSize() * 0.86;
    return { left: r.left + p.x - z, top: r.top + p.y - z, width: z * 2, height: z * 2 };
  };
  const pickGoal = (): string | null => {
    if (goal && tr.current.walkTo.includes(goal)) return goal;
    // his note (Dec 22): never the spot the animal stands on. Where the board draws the animal is what counts, so the
    // scene's own spot comes first; the spot is two steps off, so the walk is easy to see.
    const me = scene()?.debug?.().at ?? area.parseHex(tr.current.pos);
    if (!me) return null;
    const meKey = `${me.q},${me.r}`;
    const all = tr.current.walkTo.filter((id) => id !== meKey && id !== tr.current.pos).map((id) => ({ id, h: area.parseHex(id)! })).filter((x) => x.h);
    const far = all.filter((x) => area.hexDist(x.h, me) === 2);
    const pool = far.length ? far : all;
    pool.sort((a, b) => (a.h.r - b.h.r) || (Math.abs(a.h.q - me.q) - Math.abs(b.h.q - me.q)));
    goal = pool[0]?.id ?? null;
    return goal;
  };
  const hexSpot = () => { const g = pickGoal(); return g ? boxOf(g) : null; };
  return [
    { target: board, title: name ? `This is ${name}` : 'This is you', text: 'Tap the spot with the bright ring.',
      spot: hexSpot, round: true, beat: 700, done: () => !!tr.current.pickId && tr.current.pickId === pickGoal() },
    { target: board, title: 'Walk there', text: 'Tap it again to walk to it.', spot: hexSpot, round: true, beat: 1400, ...turnOf() },
    { target: '.boardzoombtn', title: 'The world', text: 'Tap World.', beat: 1600, done: () => tr.current.world },
    { target: '.boardzoombtn', title: 'Back to your place', text: 'Tap Back.', beat: 1200, done: () => !tr.current.world },
    ...(eatLabel ? [
      { target: '.dock .dockcell[data-act="eat"] > button.btn', title: 'Food', text: `Tap ${eatLabel}.`, beat: 700, done: () => tr.current.picking === 'eat' },
      { target: '.dock button.foodopt:not([disabled])', title: 'Eat', text: 'Tap this food to eat it.', beat: 1600, ...turnOf() },
    ] : []),
    { target: '[data-panel="topbar"] .goalpill', title: 'Your goal', text: 'Tap your goal to see how this life is won.', beat: 2500, done: () => tr.current.sheet === 'goal' },
    { target: '[data-panel="status"]', title: 'Your meters', text: 'Tap Status.', done: () => tr.current.sheet === 'status' },
  ];
}

/** 2.8.0 (his four-button pick, Dec 22): what the board shows elsewhere than on a button. */
const BOARD_HIDDEN = new Set(['walk', 'travel', 'eat_again', 'scavenge', 'risky', NURSE_ALL]);

const MATING_ACTS = new Set(['breed', 'court', 'mate', 'rut']);
/** The actions that take you into another place, and how long that crossing plays before anything else may (his rule,
 * Dec 22: the area change takes priority; an event's flip waits until it has played out). */
const ARRIVE_MS = 1500;

/**
 * 2.8.0 groundwork (his note: every event that flips the board needs an animation, or the flip looks wasted): the
 * moment this turn shows on the scene when it is not a hunter's attack. A hunter's own arrival and result already play.
 */
function momentOf(latest: RunState, attacked: boolean): PieceSpec['moment'] {
  const rep = latest.report;
  if (!rep) return undefined;
  const ev = latest.event;
  if (MATING_ACTS.has(rep.actionId ?? '') && !attacked) {
    // how it went, from the roll the game made: a rival fought, a mate that ran off, or mating
    const roll = rep.rolls?.find((r) => /Driving off|Chasing off|Chasing the jill|Courting|Sparring|Roaring|Calling a bull|rival stag/i.test(r.what));
    const rival = !!roll && /Driving off|Chasing off|Sparring|rival stag/i.test(roll.what);
    if (rival) return { kind: 'mate', style: 'rival', won: roll!.ok !== false };
    if (roll?.ok === false) return { kind: 'mate', style: 'away' };
    return { kind: 'mate', style: latest.species === 'hawk' ? 'sky' : 'love' };
  }
  if (ev?.kind === 'social' && ev.name === rep.newEvent) {
    return { kind: 'mate', style: ev.id === 'hare_box' ? 'box' : ev.id === 'sky_dance' ? 'sky' : 'love' };
  }
  if (attacked) return undefined;
  if (latest.ended) return { kind: 'still' };
  // his note (Dec 22): growing up gets its own small to big animation
  if (rep.grew) return { kind: 'grow' };
  if (rep.young) return { kind: 'young', young: rep.young.moment, count: rep.young.count };
  if (rep.goal?.some((g) => g.good)) return { kind: 'proud' };
  if (rep.afterArrival.hp < rep.before.hp) return { kind: 'startle' };
  return undefined;
}

/**
 * 2.4.0: the set piece for the latest turn. While its card is up the scene still shows the turn before, so the
 * attack's result plays there (the hawk dives, the pack takes a calf). Once the card goes, only a hunter that has just
 * arrived plays, so nothing plays twice. A turn with no card plays all of it: your Hide or Bolt, the result, the arrival.
 */
function scenePiece(latest: RunState, holding: boolean): PieceSpec | undefined {
  const rep = latest.report;
  if (!rep || rep.turn === 0) return undefined;
  const t = latest.turnsTaken;
  const player = latest.species as SpriteId;
  const threat = rep.threat;
  const mateLost = latest.herd < rep.before.herd;
  const result = threat && FOE_SPRITE[threat.pred] ? { pred: threat.pred, foe: FOE_SPRITE[threat.pred], outcome: threat.outcome, mateLost } : undefined;
  const move = rep.actionId === 'hide' || rep.actionId === 'bolt' ? rep.actionId : undefined;
  const marks = threat && threat.outcome !== 'safe' ? (mateLost ? 'mate' as const : 'you' as const) : mateLost ? 'mate' as const : undefined;
  const moment = BOARD_BUILD ? momentOf(latest, !!result) : undefined;
  if (holding) return { key: `r:${t}`, player, result, move, marks, moment };
  const ev = latest.event;
  const arrive = ev?.kind === 'threat' && ev.pred && ev.name === rep.newEvent && FOE_SPRITE[ev.pred] ? { pred: ev.pred, foe: FOE_SPRITE[ev.pred] } : undefined;
  // after a card, its moment already played while the card waited (the holding piece above): only a new hunter's
  // arrival plays now (his note, Dec 22: the mate played again with the fox)
  if (isNotable(rep, latest.ended)) return { key: `a:${t}`, player, arrive, marks };
  // a turn with no card plays all of it, in order: your move or the attack, the moment, then a hunter arriving
  return { key: `t:${t}`, player, result, move, arrive, marks, moment };
}

/**
 * The scene with Health and Food on its ground strip, the corner map, and the result of your last action
 * laid over it. The pixel scene draws more sky above its picture to fill a tall stage, so there is no flat empty band.
 */
function EnvironmentPanel(p: {
  run: RunState; view: RunView; classic: boolean; mapAlert: 'wary' | 'dangerous' | null; onMap: () => void; result: ReactNode;
  /** While the shortcut plays: which turn is passing (1 = the first) and how many will. */
  ff?: { turn: number; of: number };
  /** 2.3.3: the shortcut is on (its turns or its summary): meals show only their end, with no set piece. */
  still?: boolean;
  /** The shortcut was cut short: the stage flashes once (bad: red, warn: amber). */
  alarm?: 'bad' | 'warn';
  /** 2.1.0: the scene can be tapped: a food (first tap shows it, a second eats), your animal (Rest), the hunter. */
  chosenFood?: string | null;
  onFood?: (id: string) => void;
  onPlayer?: () => void;
  onFoe?: () => void;
  /** 2.8.0 groundwork: on the tile scene, the thing tapped once, and what a tap does. */
  scene?: { acts: TileAct[]; ways: ReturnType<typeof sceneActs>['ways']; picked: string | null; onPick: (key: string | null) => void; onAct: (key: string) => void };
  /** 2.6.6: a new number skips the moves playing on the scene to their end; onSkip says a tap on the scene did that. */
  skip?: number;
  onSkip?: () => void;
  /** 2.8.0 groundwork: the hex board, and the place picked on it. peek shows the board while a scene is up. */
  board?: { rings: 1 | 2; onRings: (n: 1 | 2) => void; picked: string | null; pickedAt?: Hex | null; onTap: (id: string | null, at?: Hex) => void; travelTo: Set<string>;
    walkTo: Set<string>; peek: boolean; onPeek: (on: boolean) => void;
    /** 2.8.0 groundwork, his idea: zoomed out to the whole world (a swipe left, or the button), back in with a swipe right */
    world: boolean; onWorld: (on: boolean) => void; zoomed: boolean };
  /** 2.8.0 groundwork: a rest of three turns or more is playing on the scene, so you sleep (zzz); or a long nurse. */
  sleeping?: 'sleep' | 'nurse';
  /** 2.4.3: while a result card is up, the meters show the turn's result, so the change shows on them, not on the card. */
  barsView?: RunView;
  /** 2.4.0: the turn's set piece, and whether its card is up (then the scene shows the turn before). */
  latest?: RunState;
  holding?: boolean;
}) {
  const { run, view } = p;
  // 2.8.0 groundwork (his rule: a crossing plays out first, then anything else): on a turn that crosses into a new
  // place and also holds a card, the board already shows the new place, the crossing plays, and the card waits for it
  const bRun = BOARD_BUILD && p.holding && p.latest && p.latest.loc !== run.loc ? p.latest : run;
  const bView = useMemo(() => (bRun === run ? view : getView(bRun)), [bRun, run, view]);
  const pixel = !p.classic && canDrawPixels();
  const foe = view.event?.kind === 'threat' ? view.event.pred : undefined;
  const def = SPECIES[run.species];
  const company = companyOf(run);
  const ev = view.event;
  const rep = run.report;
  const season = view.map.season ?? SEASON_INDEX[view.seasonName] ?? 0;
  // the foods on the eat menu are drawn where you stand (2.1.0)
  const foods = (view.actions.find((a) => a.id === 'eat')?.foods ?? []).map((o) => ({ id: o.id, label: o.label, sprite: o.sprite as FoodSpriteId, disabled: o.disabled }));
  const tiles = pixel && tilesFor(run.species);
  // 2.8.0 (his four-button pick): on the board, the foods stay on the scene while a hunter is near, for Keep eating
  const sceneFoods = BOARD_BUILD && !foods.length && view.actions.some((a) => a.id === 'risky')
    ? foodMenu(run).filter((o) => !o.disabled).map((o) => ({ id: o.id, label: o.label, sprite: o.sprite as FoodSpriteId, disabled: undefined }))
    : foods;
  // the tile scene keeps the foods in sight while a hunter is near, for Keep eating
  const tileFoods = tiles && !foods.length && view.actions.some((a) => a.id === 'risky')
    ? foodMenu(run).filter((o) => !o.disabled).map((o) => ({ id: o.id, label: o.label, sprite: o.sprite as FoodSpriteId, disabled: undefined }))
    : foods;
  // 2.3.0: the meal just eaten shows by your mouth (or the prey runs in), with its own sound.
  // 2.6.6: while the turn's result card waits, the scene still shows the turn before, but the meal you just ate plays
  // on it now, before the card (it used to play only after the card had gone).
  const mealRun = p.holding && p.latest ? p.latest : run;
  const mealRep = mealRun.report;
  const ate = mealOf(mealRun);
  const meal: MealShow | undefined = ate && mealRep ? {
    key: `${mealRun.turnsTaken}:${mealRep.target}`, sprite: ate.sprite as FoodSpriteId,
    kind: mealKind(ate), big: BIG_PREY.has(ate.sprite), style: huntStyle(mealRun), runners: runnersOf(mealRun),
  } : undefined;
  const test = useTestTools();
  const tested = test.scene && p.latest && !p.still && !p.holding && test.scene.turn === p.latest.turnsTaken ? test.scene : null;
  const piece = p.latest && !p.still ? (tested ? testPiece(p.latest, tested) : scenePiece(p.latest, !!p.holding)) : undefined;
  // a meal eaten this turn plays first, then the hunter arrives
  // what plays on the scene waits for the board to turn over, and before that for a crossing to play out (his rule)
  const lastLoc = useRef(bRun.loc);
  const crossWait = BOARD_BUILD && p.board && !p.board.world && !p.still && lastLoc.current !== bRun.loc ? ARRIVE_MS : 0;
  const pieceDelay = (meal && piece && mealRep?.turn === p.latest?.report?.turn ? mealMs(meal.kind) : 0) + (BOARD_BUILD ? FLIP_MS : 0) + crossWait;
  const mealDelay = (BOARD_BUILD ? FLIP_MS : 0) + crossWait;
  // 2.8.0 groundwork: the hex board. You live on it; the scene is on its back and flips into view for the moments that
  // matter: a hunter near, a social moment (a mate, a rival), a hunt you just made, a result card, the shortcut.
  const boardOn = !!(pixel && HexBoard && p.board);
  const latestRun = p.latest ?? run;
  const huntNow = !!meal && meal.kind !== 'plant' && mealRun.turnsTaken === latestRun.turnsTaken;
  // 2.8.0 groundwork (his note): mating turns over to the scene: your mate shows, a heart, then back to the board
  // and so does growing up (his note, Dec 22: "a proper small to big grow up animation")
  const growNow = !!p.latest?.report?.grew;
  const mateKey = BOARD_BUILD && p.latest?.report && (MATING_ACTS.has(p.latest.report.actionId ?? '') || growNow) && !p.still ? p.latest.turnsTaken : null;
  const [mateShown, setMateShown] = useState<number | null>(null);
  const mateSeen = useRef<number | null | undefined>(undefined);
  useEffect(() => {
    const first = mateSeen.current === undefined;
    mateSeen.current = mateKey;
    if (mateKey === null || first) return;
    setMateShown(mateKey);
    const t = setTimeout(() => setMateShown((k) => (k === mateKey ? null : k)), FLIP_MS + (growNow ? 2900 : 2600) + 600
      + (p.latest?.report?.crossed ? ARRIVE_MS : 0));
    return () => clearTimeout(t);
  }, [mateKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const mating = mateShown !== null && mateShown === mateKey;
  // his rule (Dec 22): a crossing into a new place plays out first; the board turns over to an event only after it
  const [arriveHold, setArriveHold] = useState(false);
  const movingNow = BOARD_BUILD && !!p.board && !p.board.world && !p.still && lastLoc.current !== bRun.loc;
  const arriving = movingNow || arriveHold;
  const sceneTime = !!p.ff || !!p.holding || !!p.result || ev?.kind === 'threat' || ev?.kind === 'social' || huntNow || !!run.ended || mating;
  const flipped = boardOn && sceneTime && !p.board!.peek && !arriving;
  const lifeKey = `${run.species}|${run.birth?.seed ?? 0}`;
  const boardWorld = !!p.board?.world;
  const boardWx = boardOn ? sceneWeather(bRun, season) : 'none';
  const boardModel = useMemo(() => {
    if (!boardOn) return null;
    if (boardWorld) {
      return worldModel({ view: bView, here: bRun.loc, visited: bRun.visited ?? [], player: bRun.species as SpriteId,
        mates: bRun.species === 'deer' ? (bView.herd ?? 1) - 1 : company.pack + (company.mate ? 1 : 0), young: company.young, lifeKey, turn: bRun.turnsTaken });
    }
    const rep2 = bRun.report;
    const last = rep2?.actionId === 'eat' || rep2?.actionId === 'graze' || rep2?.actionId === 'forage' ? 'eat' as const : rep2?.actionId === 'rest' ? 'rest' as const : undefined;
    return gameModel({
      view: bView, here: bRun.loc, pos: bRun.pos ?? { q: 0, r: 0 }, seed: bRun.birth?.seed ?? 0, species: bRun.species, player: bRun.species as SpriteId,
      flyer: bRun.species === 'hawk', walkTo: p.board!.walkTo,
      mateNear: !!bRun.mateCall || bRun.scent?.loc === bRun.loc || bView.event?.kind === 'social', crossTo: p.board!.travelTo, visited: bRun.visited ?? [],
      foodsHere: [...new Set(foods.map((f) => f.sprite))].slice(0, 3), mates: bRun.species === 'deer' ? (bView.herd ?? 1) - 1 : company.pack + (company.mate ? 1 : 0),
      young: company.young, lifeKey, turn: bRun.turnsTaken, last, ended: !!bRun.ended,
    });
  }, [boardOn, boardWorld, bView, bRun, p.board?.travelTo, p.board?.walkTo, foods, company.pack, company.mate, company.young, lifeKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // the spot you tapped is the one outlined, even where a place next door shows as several spots (his note, Dec 22)
  const pickedAt = p.board?.pickedAt;
  const boardPicked: Hex | null = boardModel && p.board?.picked
    ? (pickedAt && boardModel.hexes.some((b) => b.id === p.board!.picked && b.h.q === pickedAt.q && b.h.r === pickedAt.r) ? pickedAt
      : boardModel.hexes.find((b) => b.id === p.board!.picked)?.h ?? null) : null;
  const tapBoard = (h: Hex) => {
    const b = boardModel?.hexes.find((x) => x.h.q === h.q && x.h.r === h.r);
    // zoomed out, a tap anywhere goes back into the place you are in
    // a hawk can tap a place there to fly to it, even two places off (his four-button pick: no Fly button on the board)
    if (boardWorld) {
      const place = b?.id?.startsWith('world:') ? b.id.slice(6) : null;
      if (place && bRun.species === 'hawk' && p.board?.travelTo.has(place)) { p.board.onTap(`to:${place}`, h); return; }
      p.board?.onWorld(false); return;
    }
    const id = b && b.seen !== 'fog' ? b.id ?? null : null;
    p.board?.onTap(id, h);
  };
  // 2.8.0 groundwork (his note: moving between places needs more of a transition): when you cross into a new place,
  // the board glides in from the way you are heading, and the place's name shows for a moment
  const [arrive, setArrive] = useState<{ n: number; dx: number; dy: number; name: string } | null>(null);
  useEffect(() => {
    if (lastLoc.current === bRun.loc) return;
    lastLoc.current = bRun.loc;
    if (!boardOn || p.still || boardWorld) return;
    // you come in on the edge facing where you left, so you are heading the other way
    const pos = bRun.pos ?? { q: 0, r: 0 };
    const x = Math.sqrt(3) * (pos.q + pos.r / 2), y = 1.5 * pos.r;
    const len = Math.hypot(x, y) || 1;
    setArrive((a) => ({ n: (a?.n ?? 0) + 1, dx: -x / len, dy: -y / len, name: bView.locName }));
    setArriveHold(true);
    const t = setTimeout(() => setArrive(null), 2000);
    const h = setTimeout(() => setArriveHold(false), ARRIVE_MS);
    return () => { clearTimeout(t); clearTimeout(h); };
  }, [bRun.loc]); // eslint-disable-line react-hooks/exhaustive-deps
  // 2.8.0 groundwork, his idea: swipe left to zoom out to the whole world, right to come back into the place
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swipeStart = (e: React.PointerEvent) => { swipe.current = { x: e.clientX, y: e.clientY }; };
  const swipeEnd = (e: React.PointerEvent) => {
    const s0 = swipe.current;
    swipe.current = null;
    if (!s0 || !p.board) return;
    const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
    if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx) * 0.7) return;
    p.board.onWorld(dx < 0);
  };
  const pixelScene = pixel ? (
    <PixelScene
      spec={{
        biome: view.biome, season, place: run.loc, player: run.species,
        foe: foe ? FOE_SPRITE[foe] : undefined,
        companions: run.species === 'deer' ? view.herd! - 1 : company.pack,
        mate: company.mate, young: company.young,
        nest: !!view.nest && run.nest?.loc === run.loc,
      }}
      playerTag={run.name ?? 'You'} playerLabel={run.name ? `${run.name}, your ${def.name}` : `You, a ${def.name}`} foeTag={foe ? FOE_TAG[foe] : undefined} fill
      foods={sceneFoods} chosenFood={p.chosenFood} onFood={p.onFood} onPlayer={p.onPlayer} onFoe={foe ? p.onFoe : undefined} meal={meal} still={p.still}
      skip={p.skip} onSkip={p.onSkip}
      piece={piece} pieceDelay={pieceDelay} mealDelay={mealDelay} zzz={p.sleeping} pred={foe} weather={sceneWeather(run, season)} />
  ) : null;
  return (
    <div className={`scene ${view.biome} ${pixel ? 'haspixel' : ''} ${tiles ? 'hastiles' : ''} ${boardOn ? 'hasboard' : ''}`} data-panel="environment">
      <div className="scenestage" style={pixel ? { background: skyTop(view.biome, season) } : undefined}>
        {boardOn && boardModel && HexBoard ? (
          <div className={`hexflip ${flipped ? 'flipped' : ''}`} data-flipped={flipped ? 'scene' : 'board'}>
            <div className="hexface hexfront" aria-hidden={flipped} onPointerDown={swipeStart} onPointerUp={swipeEnd}>
              <div className="hexzoom" data-zoom={p.board!.zoomed ? (boardWorld ? 'world' : 'area') : undefined}>
                <div className="hexarrive" data-arrive={arrive ? (arrive.n % 2 ? 'a' : 'b') : undefined}
                  style={arrive ? { ['--adx' as string]: `${(arrive.dx * 55).toFixed(1)}%`, ['--ady' as string]: `${(arrive.dy * 55).toFixed(1)}%` } : undefined}>
                  <Suspense fallback={null}>
                    <HexBoard className={`hexboard ingame`} model={boardModel} rings={2} picked={boardPicked} still={!!p.still}
                      onTap={tapBoard} />
                  </Suspense>
                </div>
              </div>
              {/* his note (Dec 22): the weather shows on the board too, over every spot, the ringed ones included */}
              {!boardWorld && boardWx !== 'none' && <div className="boardwx" data-wx={boardWx} aria-hidden="true" />}
              {arrive && <div key={arrive.n} className="placebanner" aria-hidden="true">{arrive.name}</div>}
              <button className="boardzoombtn" onClick={() => p.board!.onWorld(!boardWorld)}
                aria-label={boardWorld ? `Back to ${view.locName}` : 'Show the whole world'}>{boardWorld ? 'Back' : 'World'}</button>
              {sceneTime && <button className="boardpeek" onClick={() => p.board!.onPeek(false)}>Back to the scene</button>}
            </div>
            <div className="hexface hexback scenestage" aria-hidden={!flipped} style={{ background: skyTop(view.biome, season) }}>
              {pixelScene}
              {flipped && !p.result && !p.ff && <button className="boardpeek" onClick={() => p.board!.onPeek(true)}>Map</button>}
            </div>
          </div>
        ) : tiles && TileScene ? (
          <Suspense fallback={null}>
            <TileScene biome={view.biome} season={season} place={run.loc} player={run.species as SpriteId}
              foe={foe ? FOE_SPRITE[foe] : undefined} foes={foe === 'wolf' ? 3 : 1} companions={view.herd! - 1} foods={tileFoods} chosenFood={p.chosenFood}
              onFood={p.onFood} meal={meal} still={p.still}
              acts={!p.result && p.scene?.acts || []} ways={!p.result && p.scene?.ways || []} picked={p.scene?.picked ?? null}
              onPick={p.scene?.onPick ?? (() => {})} onAct={p.scene?.onAct ?? (() => {})} />
          </Suspense>
        ) : pixel ? pixelScene : (
          <div className="sprites" data-scene="classic">
            <span className="sprite">{def.emoji}</span>
            {ev?.kind === 'threat' && ev.pred && <span className="sprite foe">{PRED_EMOJI[ev.pred]}</span>}
            {run.species === 'deer' && <span className="sprite small">{'🦌'.repeat(Math.min(3, Math.max(0, view.herd! - 1)))}</span>}
            {view.nest && run.nest?.loc === run.loc && <span className="sprite small">{run.species === 'tiger' ? '🐾' : '🪺'}</span>}
            {(company.mate || company.young > 0) && <span className="sprite small" data-family>{(company.mate ? def.emoji : '') + '🐾'.repeat(Math.min(3, company.young))}</span>}
          </div>
        )}
        {p.ff && <FastForwardSky turn={p.ff.turn} biome={view.biome} season={view.seasonName} />}
        {p.alarm && <div className={`ffflash ${p.alarm}`} aria-hidden="true" />}
        {!boardOn && <CornerMap view={view} emoji={def.emoji} alert={p.mapAlert} onOpen={p.onMap} pixel={pixel} sprite={run.species as SpriteId} />}
        {p.ff && <div className="ffbadge" aria-hidden="true">⏩ Turn {p.ff.turn} of {p.ff.of}</div>}
        <SceneBars view={p.barsView ?? view} />
        {p.result}
      </div>
      {ev && needsPlayer(ev) && (
        <div key={ev.name} className={`eventbox ${ev.kind}`}>
          {rep?.newEvent === ev.name && <span className="newtag">NEW THIS TURN</span>}
          <b>{ev.name}.</b> {ev.text}
        </div>
      )}
    </div>
  );
}

/** Newest first: the turn that just began, then the result of your last action, then older turns. */
function TurnLogPanel(p: { run: RunState }) {
  const { run } = p;
  const rep = run.report;
  const tone = rep ? reportTone(rep, run.ended) : 'plain';
  const earlier = earlierTurns(run.history);
  return (
    <div className={`log tone-${tone}`} data-panel="turn-log">
      {rep && (
        <div className="report">
          <div key={run.turnsTaken} className="fresh">
            <ArrivalBlock r={rep} ended={run.ended} head="now" />
          </div>
          <div className="prevturn"><ResultBlock r={rep} /></div>
        </div>
      )}
      {earlier.length > 0 && <div className="olderhead">Earlier</div>}
      {earlier.map((c, i) => (
        <div key={`${c.label}${i}`} className="oldturn">
          <div className="oldlabel">{c.label}</div>
          {c.lines.map((l, j) => <div key={j} className="old">{l}</div>)}
        </div>
      ))}
    </div>
  );
}

/** Everything about your animal right now: the four meters, life stage, the six stats and the goal. Lives in the Status sheet. */
function MetersPanel(p: { view: RunView; species: SpeciesId; onGoal?: () => void }) {
  const run = { species: p.species };
  const { view } = p;
  const alerts = meterAlerts(view);
  return (
    <div data-panel="meters">
      {alerts.length > 0 && (
        <ul className="alertlist">
          {alerts.map((a) => <li key={a.meter} className={a.level}>{a.label === 'Exhausted' ? EXHAUSTED_ADVICE(view.exhaustion) : ALERT_ADVICE[a.meter]}</li>)}
        </ul>
      )}
      <div className="hud">
        <Bar cls="hp" label="Health" value={view.hp} max={view.maxHp} />
        <Bar cls={`food ${foodState(view.satiety)}`} label="Food" value={view.satiety} max={100} />
        <Bar cls="en" label="Energy" value={view.energy} max={100} />
        <Bar cls="safe" label="Safety" value={view.safety} max={100} />
      </div>
      <div className="stats">
        <span className="stage">{view.name ? `${view.name}, ${view.stage}` : view.stage}</span>
        {STATS.map((s) => <span key={s}>{STAT_LABEL[s]} <b>{view.stats[s]}</b></span>)}
      </div>
      <div className="goal">Goal: {view.goalLine}{view.nest && run.species !== 'hawk' ? ` ${NEST_WORD[run.species] ?? 'Nest'}: ${view.nest.pups} ${YOUNG_WORD[run.species] ?? 'pups'}, ${view.nest.turnsLeft} turn${view.nest.turnsLeft === 1 ? '' : 's'} to wean.` : ''}
        {p.onGoal && <> <button type="button" className="linkbtn goallink" onClick={p.onGoal}>Goal details</button></>}
      </div>
    </div>
  );
}

/** Out of Energy: what the next turn will cost, so the growing price is plain. */
const EXHAUSTED_ADVICE = (streak: number) =>
  'Exhausted: rest now. Every turn costs more Health.';

/** What each warning on the Status button asks of you. */
const ALERT_ADVICE: Record<MeterAlert['meter'], string> = {
  hp: 'Hurt: rest to recover Health, and avoid fights.',
  hunger: 'Hungry: eat soon, or move somewhere with more food.',
  energy: 'Tired: rest before you need to run.',
  safety: 'Exposed: find cover, or move somewhere calmer.',
};

const SIGHT_HELP = [
  'Sight 0: I see only where I stand.',
  'Sight 1: I sense danger next door.',
  'Sight 2: I see food next door, and places two paths away.',
  'Sight 3: I know the hunters next door, and the whole map.',
];

function SurroundingsPanel(p: {
  view: RunView; emoji: string; canTravel: boolean; onTravel: (id: string) => void; pixel?: boolean; sprite?: SpriteId;
}) {
  const { view } = p;
  const [sightOpen, setSightOpen] = useState(false);
  return (
    <div className="look" data-panel="surroundings">
      <div className="lookline">
      <span className="dim">{view.foodHere}.</span>{' '}
      <button type="button" className="linkbtn sightbtn" aria-expanded={sightOpen} onClick={() => setSightOpen(!sightOpen)}>Sight: tier {view.tier} of 3</button>
      {sightOpen && (
        <div className="small dim sighthelp">
          {SIGHT_HELP[view.tier]} Sight grows as I learn and level up.
        </div>
      )}
      {p.canTravel && <span className="dim"> Tap a place to travel.</span>}
      </div>
      <Minimap map={view.map} emoji={p.emoji} canTravel={p.canTravel} onTravel={p.onTravel} pixel={p.pixel} sprite={p.sprite} />
      {p.pixel && <TileMapKey map={view.map} canTravel={p.canTravel} />}
      <div className="nb">
        {view.tier > 0 && view.neighbours.map((n) => (
          <span key={n.id}>
            {n.name}
            {n.danger && <> <span className={n.danger}>[{n.danger}]</span></>}
            {n.food && <> food {n.food}</>}
            {n.prey && <> deer {n.prey}</>}
            {n.predators && n.predators.length > 0 && <> ({n.predators.join(', ')})</>}
          </span>
        ))}
      </div>
    </div>
  );
}

/** 2.4.3: what each hunter or rival did, for the one line on a threat's result card. It matches what the scene plays. */
const THREAT_ACT: Record<NonNullable<TurnReport['threat']>['pred'], string> = {
  hawk: 'Hawk dived', fox: 'Fox pounced', wolf: 'Wolves attacked', swallow: 'Swallows swooped', trout: 'Trout leapt',
  crows: 'Crows swooped', rival: 'A strange wolf challenged you', rival_tiger: 'Rival tiger challenged you',
  rival_hawk: 'Rival hawk challenged you', dholes: 'Wild dogs came at the den', tiger: 'A tiger sprang at you',
};

/** One line for the result card: the threat's verdict, how a life ended, or the first thing that happened. */
function resultLine(r: TurnReport, ended: RunState['ended'], tone: ReturnType<typeof reportTone>): string {
  if (ended) return ended.cause;
  // 2.4.3 (his note: "Hawk dived: you were hurt"): what the hunter did, then what it did to you
  if (r.threat) return `${THREAT_ACT[r.threat.pred]}: ${r.threat.outcome === 'safe' ? 'you weren\'t hurt' : 'you were hurt'}.`;
  // the line that cost Health, not the routine 'Time passes' line ahead of it (1.15)
  if (tone === 'warn') return r.arrival.find((l) => /Health/.test(l)) ?? r.arrival.find((l) => !/ over time\.$/.test(l)) ?? r.arrival[0] ?? '';
  return r.resolve[0] !== undefined ? cardLine(r.resolve[0]) : r.arrival[0] ?? '';
}

/**
 * 2.1.0: a rank won or lost, a herd-mate lost or a stage of the goal done stands out on the card, with the whole goal
 * as a checklist and the stage just done highlighted (Adam's note). The same block shows on the one-tap summary card.
 */
function GoalMoment(p: { rep: TurnReport }) {
  const { rep } = p;
  if (!rep.goal) return null;
  return (
    <>
      <div className="goalmoment">{rep.goal.map((g) => <div key={g.line} className={`gm ${g.good ? 'up' : 'down'}`}>{g.good ? '▲' : '▼'} {g.line}</div>)}</div>
      {rep.goalSteps && rep.goalSteps.length > 0 && (
        <ul className="goalcheck" aria-label="Your goal">
          {rep.goalSteps.map((s) => (
            <li key={s.label} className={`${s.done ? 'done' : ''} ${s.fresh ? 'fresh' : ''}`}>
              <span className="box" aria-hidden="true">{s.done ? '☑' : '☐'}</span>
              <span>{s.label}</span>
              <span className="sr">{s.done ? ' (done)' : ' (not yet)'}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * 2.3.1 (his test note: "I chose the signature ability of the mouse, but it never showed up on the screen after being
 * triggered"): a signature mutation that worked, by name, with what it did. It wears the signature card's look (gold
 * edge, the species' own sprite), so it reads as that card coming true. On the result card when there is one,
 * otherwise as a short note at the top of the scene.
 */
function SigFired(p: { sigs: NonNullable<TurnReport['sigs']>; species: SpeciesId; sex?: Sex; toast?: boolean }) {
  return (
    <div className={`sigfired ${p.toast ? 'sigtoast' : ''}`} data-panel="signature-fired" role={p.toast ? 'status' : undefined}
      aria-live={p.toast ? 'polite' : undefined}>
      {p.sigs.map((g) => (
        <div key={g.id} className="sigrow" data-signature={g.id}>
          <SpeciesSprite id={p.species} px={2} />
          <span className="sigwords"><b>{traitText(g.id, p.sex).name}</b> {g.lines.join(' ')}</span>
        </div>
      ))}
    </div>
  );
}

/** 2.3.1: how long the signature note stays on the scene after a routine turn. */
const SIG_TOAST_MS = 3200;

/**
 * The result of the action you just took, laid over the scene as a short card: what happened in one line and
 * what it did to your meters. The whole report is in the Log. From 1.15 only a moment that needs you gets one.
 */
function Flashcard(p: { run: RunState; hold: boolean; leaving: boolean; onDismiss: () => void; onDetails: () => void }) {
  const rep = p.run.report!;
  const tone = reportTone(rep, p.run.ended);
  // 2.4.3 (his note, then "every encounter"): a hunter's or rival's result (hurt, close call or killed) is one line,
  // with no heading over it; the meters on the scene show
  // what changed, so the card has no stat chips, and the dock's Continue button is the way on, so no hint either.
  const title =
    tone === 'gold' ? 'Victory'
      : tone === 'bad' ? (p.run.ended && rep.threat?.outcome !== 'killed' ? 'Life over' : null)
        : tone === 'good' ? null
          : tone === 'warn' ? worldHeading(rep)
            : rep.goal ? (rep.goal.some((g) => g.good) ? 'A step up' : 'A setback')
              : rep.action;
  const line = resultLine(rep, p.run.ended, tone);
  const details = <button type="button" className="linkbtn" onClick={(e) => { e.stopPropagation(); p.onDetails(); }}>Details</button>;
  return (
    // Tapping anywhere on the card goes on. For the keyboard and screen readers it is a live region, and the
    // dock's Continue button and the Details button are the controls.
    <div className={`flashcard ${tone} ${p.leaving ? 'leaving' : ''}`} role="status" aria-live="polite" onClick={p.onDismiss} data-panel="result">
      {title && <div className="flashtitle">{title}</div>}
      {/* with no heading, the line and Details share one row, so a hurt or a close call is a single short strip */}
      {title ? <div className="resultline">{line}</div> : <div className="cardfoot"><div className="resultline lead">{line}</div>{details}</div>}
      {rep.sigs && <SigFired sigs={rep.sigs} species={p.run.species} sex={sexOf(p.run)} />}
      {rep.young && <YoungMoment young={rep.young} />}
      <GoalMoment rep={rep} />
      {title && <div className="cardfoot"><span />{details}</div>}
      {!p.hold && <div className="cardtimer" style={{ animationDuration: `${CARD_AUTO_MS}ms` }} />}
    </div>
  );
}

/** What the wind carries past while time goes by: snow in winter, leaves in autumn and in the woods, and so on. */
function windCarries(biome: string, season: string): string {
  if (season === 'Winter') return 'snow';
  if (season === 'Autumn') return 'leaf autumn';
  if (biome === 'forest') return 'leaf';
  if (biome === 'river') return 'seed';
  if (biome === 'highlands') return 'dust';
  return season === 'Spring' ? 'petal' : 'grass';
}

// fixed places and timings for the drifting bits and the streaks of wind, so every playback looks the same
const FF_BITS = Array.from({ length: 16 }, (_, i) => ({
  top: 8 + ((i * 37) % 70), delay: -((i * 0.61) % 2.4), dur: 2 + (i % 4) * 0.45, size: 0.8 + (i % 3) * 0.25, dy: ((i * 13) % 5) * 9 - 10,
}));
const FF_GUSTS = Array.from({ length: 6 }, (_, i) => ({ top: 12 + ((i * 29) % 62), delay: -((i * 0.37) % 1.1), dur: 0.9 + (i % 3) * 0.25 }));

/**
 * Time going by while the shortcut plays. Each turn the sun (or, every other turn, the moon) rises from behind the
 * hills, climbs, and sets on the other side while the light warms and cools; wind streaks past, carrying whatever this
 * place has in this season. Keyed by turn, so each turn gets its own rise and set.
 */
function FastForwardSky(p: { turn: number; biome: string; season: string }) {
  const sun = p.turn % 2 === 1;
  return (
    <div className="ffsky" aria-hidden="true" style={{ ['--ffturn' as string]: `${FF_STEP_MS}ms` }}>
      <span key={`tint${p.turn}`} className={`fftint ${sun ? 'day' : 'night'}`} />
      <div className="ffhorizon">
        <span key={`orb${p.turn}`} className="ffpivot"><span className={`fforb ${sun ? 'sun' : 'moon'}`} /></span>
      </div>
      <div className="ffwind">
        {FF_GUSTS.map((g, i) => (
          <span key={i} className="ffgust" style={{ top: `${g.top}%`, animationDelay: `${g.delay}s`, animationDuration: `${g.dur}s` }} />
        ))}
      </div>
      <div className={`ffbits ${windCarries(p.biome, p.season)}`}>
        {FF_BITS.map((b, i) => (
          <span key={i} className="ffbit" style={{
            top: `${b.top}%`, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s`,
            ['--s' as string]: b.size, ['--dy' as string]: `${b.dy}px`,
          }} />
        ))}
      </div>
    </div>
  );
}

/** The repeat being played: the run before it, what it did, and how far the playback has got (-1 = not yet the first turn). */
interface FastForward { from: RunState; res: WhileResult; id: string; target?: string; label: string; i: number; done: boolean }

const FF_STEP_MS = 850; // each turn going by is one rise and set of the sun or moon (2.0: quicker, was 1.5 s)
const FF_SUMMARY_MS = 1800;
const FF_LAND_MS = 600; // 2.6.6: the last turn of a shortcut shows this long before its summary card // a shortcut that got there shows its summary this long, then goes on (1.15)
/** Under this many lives, a shortcut stops once at each event never met before. */
const NEW_PLAYER_LIVES = 3;

/** "Energy 18 to 61, Food 70 to 52": the meters the shortcut moved, the one it was filling first. */
function ffChanges(ff: FastForward): string {
  const a = ff.from;
  const b = ff.res.run;
  const rows: [string, number, number][] = [
    ['Energy', Math.round(a.energy), Math.round(b.energy)],
    ['Food', Math.round(a.satiety), Math.round(b.satiety)],
  ];
  if (ff.res.meter === 'satiety') rows.reverse();
  rows.push(['Health', Math.max(0, a.hp), Math.max(0, b.hp)]);
  if (a.species === 'deer') rows.push(['Herd', a.herd, b.herd]);
  const parts = rows.filter(([n, x, y], i) => i < 2 || x !== y).map(([n, x, y]) => `${n} ${x} to ${y}`);
  return `${parts.join(', ')}.`;
}

/** 2.2.3 (his test note): on an eating repeat, what the meals gave in all, before the turns' hunger took its share. */
function ffEaten(ff: FastForward): string | undefined {
  if (ff.res.meter !== 'satiety') return undefined;
  const eaten = ff.res.steps.reduce((t, s) => t + (s.report ? Math.max(0, s.report.afterAction.satiety - s.report.before.satiety) : 0), 0);
  if (eaten <= 0) return undefined;
  return `You ate Food +${Math.round(eaten)}. Hunger costs -${hungerOf(ff.from)} food every turn.`;
}

/** 2.3.1: the signatures that worked while the shortcut played, each once, with how many turns it worked on. */
function ffSigs(ff: FastForward): TurnReport['sigs'] {
  const n = new Map<SignatureId, number>();
  for (const s of ff.res.steps) for (const g of s.report?.sigs ?? []) n.set(g.id, (n.get(g.id) ?? 0) + 1);
  if (!n.size) return undefined;
  return [...n].map(([id, k]) => ({ id, lines: [k === 1 ? 'It worked once.' : `It worked on ${k} turns.`] }));
}

/** A goal moment among the turns the shortcut played (the last one), so the summary card pops it up too (2.1.0). */
function ffGoal(ff: FastForward): TurnReport | undefined {
  for (let i = ff.res.steps.length - 1; i >= 0; i--) {
    const r = ff.res.steps[i].report;
    if (r?.goal?.length && !ff.res.steps[i].ended) return r;
  }
  return undefined;
}

/** Did the shortcut stop for something, rather than because it got there or the life ended? */
const ffCutShort = (ff: FastForward) => !ff.res.run.ended && !['reached', 'limit', 'ended', 'paused'].includes(ff.res.stop);

/** gold for a win, red for danger (a threat, a hurt, a loss, a death), amber for any other early stop, plain otherwise */
function ffTone(ff: FastForward): 'gold' | 'bad' | 'warn' | 'plain' {
  const end = ff.res.run.ended;
  if (end) return end.type === 'win' ? 'gold' : end.type === 'death' ? 'bad' : 'plain';
  if (['threat', 'hurt', 'loss', 'warning'].includes(ff.res.stop)) return 'bad';
  return ffCutShort(ff) ? 'warn' : 'plain';
}

/** The one card after the shortcut: how many turns went by, what changed, and why it stopped. */
function FastForwardCard(p: { ff: FastForward; onDismiss: () => void; onDetails: () => void }) {
  const { ff } = p;
  const n = ff.res.steps.length;
  const tone = ffTone(ff);
  const cut = ffCutShort(ff);
  const turns = `${n} turn${n === 1 ? '' : 's'}`;
  const goal = ffGoal(ff);
  // a goal moment is the reason it stopped: the block says it, so the line above it does not repeat it
  const why = ff.res.stop === 'goal' && goal ? '' : ff.res.why;
  return (
    <div className={`flashcard ffcard ${tone} ${cut ? 'ffcut' : ''}`} role={cut ? 'alert' : 'status'} aria-live={cut ? 'assertive' : 'polite'}
      onClick={p.onDismiss} data-panel="result">
      <div className="flashtitle">{cut ? `⚠ Interrupted after ${turns}` : ff.res.stop === 'paused' ? `⏸ Paused after ${turns}` : `⏩ ${turns} passed`}</div>
      {cut && why && <div className={`ffwhy ${tone}`}>{why.replace(/^Stopped( early)?: /, '')}</div>}
      <div className="resultline">{ffChanges(ff)}</div>
      {ffEaten(ff) && <div className="ffwhy dim">{ffEaten(ff)}</div>}
      {ffSigs(ff) && <SigFired sigs={ffSigs(ff)!} species={ff.from.species} sex={sexOf(ff.from)} />}
      {!cut && <div className="ffwhy">{why}</div>}
      {goal && <GoalMoment rep={goal} />}
      <div className="cardfoot">
        <span className="cardhint small dim">{cut || goal ? 'Tap or press Enter to continue' : null}</span>
        <button type="button" className="linkbtn" onClick={(e) => { e.stopPropagation(); p.onDetails(); }}>Details</button>
      </div>
      {!cut && !goal && <div className="cardtimer" style={{ animationDuration: `${FF_SUMMARY_MS}ms` }} />}
    </div>
  );
}

/** A one-line first-time tip, near the Actions panel and never in the way of it. */
function TipStrip(p: { text: string; onGotIt: () => void; onHide: () => void; onGuide: () => void }) {
  return (
    <div className="tipstrip" role="note" data-panel="tip">
      <span className="tiptext">{p.text}</span>
      <span className="tipacts">
        <button className="linkbtn" title="What do these words mean? Opens How to play" aria-label="How to play" onClick={p.onGuide}>?</button>
        <button className="linkbtn" onClick={p.onGotIt}>Got it</button>
        <button className="linkbtn" onClick={p.onHide}>Hide tips</button>
      </span>
    </div>
  );
}

type SheetId = 'status' | 'log' | 'map' | 'goal' | 'test';
const SHEET_TITLE: Record<SheetId, string> = { status: 'Status', log: 'Turn log', map: 'Map', goal: 'Goal', test: 'Test' };

/** What a way of eating is called while it keeps going. */
const EATING_WORD: Record<string, string> = { Forage: 'Foraging', Graze: 'Grazing', Browse: 'Browsing', Hunt: 'Hunting' };

/** A food's numbers on its button: what it gives, what it costs, the odds of a hunt, and how exposed it leaves you. */
function foodLine(o: FoodOption): string {
  // 2.2.3 (his test note): costs carry their minus sign, and a food one tap keeps eating says its numbers are per turn
  const parts = [`Food +${o.food}, Energy -${o.energy}${o.repeat ? ' each turn' : ''}`];
  if (o.odds !== undefined) parts.push(`${o.odds}% to catch`);
  if (o.exposure === 'high') parts.push('Exposed');
  else if (o.exposure === 'low') parts.push('Safer');
  return parts.join(' · ');
}

/** 2.8.0 groundwork: a thing on the tile scene tapped once: what a second tap does, and its odds or why it cannot. */
/** 2.8.0 groundwork: the line for a place picked on the hex board: its name, its danger and food, and how to go there. */
function boardPickLine(view: RunView, run: RunState, id: string, travelTo: Set<string>, walkTo: Set<string>, travel?: Action): ReactNode {
  const canWalk = walkTo.size > 0;
  // a place past the edge
  if (id.startsWith('to:')) {
    const pid = id.slice(3);
    const n = view.neighbours.find((x) => x.id === pid);
    const node = view.map.nodes.find((x) => x.id === pid);
    const name = n?.name ?? node?.name ?? 'That place';
    const danger = n?.danger === 'dangerous' ? 'Dangerous' : n?.danger === 'wary' ? 'Some danger' : n?.danger === 'calm' ? 'Looks calm' : null;
    const food = n?.food ? `Food: ${n.food}` : null;
    const fly = run.species === 'hawk';
    // standing on its edge but too tired, the reason; elsewhere, a second tap walks you toward it
    const atEdge = !fly && area.crossingFrom(run) === pid;
    const why = travelTo.has(pid) ? <span className="dim">{fly ? 'Tap it again to fly there.' : 'Tap it again to cross into it.'}</span>
      : fly ? <span className="why">{travel?.disabled ?? 'You can\'t fly there this turn.'}</span>
      : atEdge ? <span className="why">{travel?.disabled ? 'Too tired to go that far. Rest first.' : 'You can\'t cross this turn.'}</span>
      : canWalk ? <span className="dim">Tap it again to head that way.</span>
      : <span className="why">Too tired to go that far. Rest first.</span>;
    return <span><b>{name}.</b> {[danger, food].filter(Boolean).join('. ')}{danger || food ? '. ' : ''}{why}</span>;
  }
  // a hex of the place you are in
  const h = area.parseHex(id);
  if (!h) return null;
  const p = area.areaHex(run.loc, h, run.birth?.seed ?? 0);
  const food = p.food === 'rich' ? 'Good eating' : p.food === 'some' ? 'Some food' : 'Bare ground';
  const cover = p.shelter === 'cover' ? 'good cover' : p.shelter === 'open' ? 'out in the open' : 'some cover';
  const n = area.hexDist(h, run.pos ?? { q: 0, r: 0 });
  const why = walkTo.has(id) ? <span className="dim">Tap it again to walk there.</span>
    : <span className="why">{n > area.WALK_REACH ? 'Too far to reach this turn.' : 'Too tired to go that far. Rest first.'}</span>;
  return <span><b>{food}, {cover}.</b> {why}</span>;
}

function scenePickLine(t: TileAct, a: Action, threat: boolean): ReactNode {
  return (
    <span>
      <b>{t.label}.</b>{' '}
      {a.disabled ? <span className="why">{a.disabled}.</span> : <>{a.hint && (threat || t.id !== 'travel') ? `${a.hint.replace(/\.$/, '')}. ` : ''}<span className="dim">Tap it again to do it.</span></>}
    </span>
  );
}

/** The hunter on the scene, tapped: what it is and your odds, from the action hints. */
function foeLine(name: string, actions: Action[]): ReactNode {
  const odds = actions.filter((a) => a.hint && !a.disabled).map((a) => `${a.label}: ${a.hint}`);
  return <span><b>{name}.</b> {odds.join(' · ')}</span>;
}

function Play(p: {
  account: Account; run: RunState; onRun: (r: RunState) => void; onFinish: () => void; onMenu: () => void; onSoundToggle: () => void;
  onTipSeen: (id: TipId) => void; onHideTips: () => void; onGuide: () => void;
  /** Events met this turn (or in a shortcut), with their text, for the field guide and the short repeat lines. */
  onEventsSeen: (met: Record<string, string>) => void;
  onTourDone: (skipped: boolean, seen: number) => void;
}) {
  const { run } = p;
  const eventsSeen = p.account.tutorial.eventsSeen;
  const view = useMemo(() => getView(run), [run]);
  const nurseAllAct = view.actions.find((a) => a.id === NURSE_ALL);
  // the Travel, eat or Rest menu the action buttons have flipped to, and a food tapped once on the scene (2.1.0)
  const [picking, setPicking] = useState<Action | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  // the hunter on the scene was tapped: the hint line says what it is and your odds
  const [foeInfo, setFoeInfo] = useState(false);
  // 2.8.0 groundwork: the thing on the tile scene tapped once, waiting for a second tap
  const [scenePick, setScenePick] = useState<string | null>(null);
  const openMenu = useCallback((a: Action | null, pick: string | null = null) => {
    setPicking(a);
    setChosen(pick);
    setFoeInfo(false);
    setScenePick(null);
  }, []);
  const rep = run.report;
  const [acked, setAcked] = useState(run.turnsTaken);
  // The run as it was before your last action. The scene, the bars and the sheets keep showing it while the
  // result card is up, so the card lands before the new turn does.
  const [held, setHeld] = useState<RunState | null>(null);
  const [leaving, setLeaving] = useState(false);
  // 2.6.6 (his note: results show after the animation, across the game): the turn whose result card may show now,
  // because its moves on the scene have played. Until then the card waits, and so do the meters' new values.
  const [cardReady, setCardReady] = useState<number | null>(null);
  const readyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // a new number skips the moves on the scene to their end (Continue pressed while the card waits for them)
  const [skipN, setSkipN] = useState(0);
  // 2.6.6: a routine turn's signature note waits for the moves too
  const sigTimer = useRef<{ t: ReturnType<typeof setTimeout>; turn: number } | null>(null);
  // 2.3.1: the turn whose signature note is on the scene (a routine turn, with no result card to carry it)
  const [sigToast, setSigToast] = useState<number | null>(null);
  // One screen, no scrolling: the details live in sheets that open over the Play screen.
  const [sheet, setSheet] = useState<SheetId | null>(null);
  // the action whose ⓘ is pressed; a new turn starts with none
  const [about, setAbout] = useState<string | null>(null);
  // the element that opened the sheet, so focus can go back to it
  const openerRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // sounds for the new turn, played once its result card has gone
  const nextSounds = useRef<ReturnType<typeof turnSounds>['next']>([]);
  const nextCopies = useRef<ReturnType<typeof turnSounds>['copies']>(undefined);

  // one tap that keeps going (2.0), as it plays, turn by turn, then its summary card
  const [ff, setFf] = useState<FastForward | null>(null);
  // how the shortcut's last turn sounds (the meal, a hurt, a death), played as its summary card lands
  const ffEnd = useRef<ReturnType<typeof turnSounds>['now']>([]);

  // the turn feed (1.15): a line for each routine turn, under the scene. Starts from the turn you came back to.
  const [feed, setFeed] = useState<FeedEntry[]>(() => feedFor(run, (id) => !!eventsSeen[id]));
  const { onEventsSeen } = p;
  // the event you were born into, or came back to, goes in the field guide
  useEffect(() => { if (run.event && !eventsSeen[run.event.id]) onEventsSeen({ [run.event.id]: run.event.text }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cardPending = !ff && !!rep && rep.turn > 0 && acked < run.turnsTaken;
  const shown = ff ? (ff.i < 0 ? ff.from : ff.res.steps[ff.i]) : cardPending && held ? held : run;
  const shownView = useMemo(() => getView(shown), [shown]);
  const cardShown = cardPending && cardReady === run.turnsTaken;

  // first-time tips: the first triggered tip you have not seen, unless you turned tips off
  const tutorial = p.account.tutorial;
  const tipCtx = { run: shown, view: shownView, cardUp: cardShown };
  // tips wait until the first-play tour is over, so the two never talk at once
  const tourWaiting = !tutorial.tourSeen && !tourSwitchedOff();
  const activeTip: TipId | null = tutorial.tipsOff || ff || tourWaiting ? null : triggeredTips(tipCtx).find((t) => !tutorial.tipsSeen[t]) ?? null;
  const { onTipSeen } = p;
  // hurt, threat, death and victory cards wait for you, and so does the card that explains cards
  const hold = (!!rep && isNotable(rep, run.ended)) || activeTip === 'flashcard';

  const doAct = useCallback((id: string, target?: string) => {
    if (activeTip) onTipSeen(activeTip);
    openMenu(null);
    setSheet(null);
    setAbout(null);
    const after = act(run, id, target);
    // a card only for a moment that needs you (1.15): a threat's outcome, a hurt, a birth, the end. A routine turn
    // is a line in the feed, the bars move, and the next action is ready at once.
    const card = !!after.report && isNotable(after.report, after.ended);
    setHeld(card ? run : null);
    if (!card) setAcked(after.turnsTaken);
    // 2.6.6: the result card, or a routine turn's signature note, shows once the turn's moves have played
    const classic = p.account.settings.classicScene;
    if (readyTimer.current) { clearTimeout(readyTimer.current); readyTimer.current = null; }
    if (sigTimer.current) { clearTimeout(sigTimer.current.t); sigTimer.current = null; }
    setSigToast(null);
    if (card) {
      const wait = settleMs(after, true, classic);
      setCardReady(wait ? null : after.turnsTaken);
      if (wait) readyTimer.current = setTimeout(() => { readyTimer.current = null; setCardReady(after.turnsTaken); }, wait);
    } else if (after.report?.sigs) {
      const wait = settleMs(after, false, classic);
      if (!wait) setSigToast(after.turnsTaken);
      else sigTimer.current = { turn: after.turnsTaken, t: setTimeout(() => { sigTimer.current = null; setSigToast(after.turnsTaken); }, wait) };
    }
    logTurn(p.account, run, after, id, target, card ? 'Shown: card' : 'Shown: log line');
    trackTurn(run, after, id, target, card);
    setFeed((f) => pushFeed(f, feedFor(after, (e) => !!eventsSeen[e])));
    onEventsSeen(eventsMet([after]));
    const sounds = turnSounds(run, after);
    playSequence(sounds.now, undefined, sounds.copies);
    nextSounds.current = sounds.next;
    nextCopies.current = sounds.copies;
    // 2.4.0: the phone buzzes when a hunter's attack lands on you
    const hit = after.report?.threat?.outcome;
    if (hit === 'hurt' || hit === 'killed') hitBuzz();
    p.onRun(after);
  }, [run, p, activeTip, onTipSeen, eventsSeen, onEventsSeen, openMenu]);

  // the turns of the repeat already put in the feed, and the events known as they went in
  const ffFed = useRef<{ n: number; known: Record<string, string> }>({ n: 0, known: {} });

  /**
   * One tap keeps going turn after turn (2.0): a food that repeats, Rest's three turns, a deep sleep, Nurse until
   * weaned. Every turn is played and saved at once; the screen then plays them back, and Pause keeps only the turns
   * already shown. When it would only be one turn, it is an ordinary turn.
   */
  const startWhile = useCallback((id: string, target: string | undefined, label: string) => {
    if (run.ended) return;
    // a new player's repeat also stops, once, at an event they have never met, so its text can be read
    const res = actWhile(run, id, p.account.lives < NEW_PLAYER_LIVES ? (e) => !!eventsSeen[e] : undefined, target);
    if (res.steps.length <= 1) { doAct(id, target); return; }
    if (activeTip) onTipSeen(activeTip);
    openMenu(null);
    setSheet(null);
    setAbout(null);
    setHeld(null);
    ffFed.current = { n: 0, known: { ...eventsSeen } };
    const instant = prefersReducedMotion();
    setFf({ from: run, res, id, target, label, i: instant ? res.steps.length - 1 : -1, done: instant });
    // what the last turn brought (a predator's cry, a windfall) sounds once the summary has gone
    const lastSounds = turnSounds(res.steps[res.steps.length - 2] ?? run, res.run);
    ffEnd.current = lastSounds.now;
    nextSounds.current = lastSounds.next;
    p.onRun(res.run);
  }, [run, p, activeTip, onTipSeen, eventsSeen, doAct, openMenu]);

  /** 2.6.6: Continue, or a tap on the scene, while the result waits for the moves: they jump to their end, and it shows. */
  const revealCard = useCallback(() => {
    if (readyTimer.current) { clearTimeout(readyTimer.current); readyTimer.current = null; }
    setSkipN((n) => n + 1);
    setCardReady(run.turnsTaken);
  }, [run.turnsTaken]);
  const sceneSkipped = useCallback(() => {
    if (readyTimer.current) { clearTimeout(readyTimer.current); readyTimer.current = null; setCardReady(run.turnsTaken); }
    const sg = sigTimer.current;
    if (sg) { clearTimeout(sg.t); sigTimer.current = null; setSigToast(sg.turn); }
  }, [run.turnsTaken]);
  useEffect(() => () => {
    if (readyTimer.current) clearTimeout(readyTimer.current);
    if (sigTimer.current) clearTimeout(sigTimer.current.t);
  }, []);

  const skipFf = useCallback(() => setFf((f) => (f && !f.done ? { ...f, i: f.res.steps.length - 1, done: true } : f)), []);

  /** Pause: the turn going by now finishes, and the repeat stops there. The turns after it never happen. */
  const pauseFf = useCallback(() => {
    if (!ff || ff.done) return;
    const all = ff.res.steps;
    const keep = Math.min(all.length, ff.i + 2);
    if (keep >= all.length) { skipFf(); return; }
    // pausing a deep sleep wakes you, a little groggy (2.1.0)
    const kept = all[keep - 1];
    const last = kept.sleep ? wakeEarly(kept) : kept;
    const steps = [...all.slice(0, keep - 1), last];
    const res: WhileResult = { ...ff.res, steps, run: last, stop: 'paused', why: kept.sleep ? 'You woke early, a little groggy.' : 'You paused. Tap an action to carry on.' };
    const sounds = turnSounds(steps[steps.length - 2] ?? ff.from, last);
    ffEnd.current = sounds.now;
    nextSounds.current = sounds.next;
    setFf({ ...ff, res, i: steps.length - 1, done: true });
    p.onRun(last);
  }, [ff, p, skipFf]);

  // the feed fills turn by turn as the repeat plays; when it is done, the turns played go in the log
  useEffect(() => {
    if (!ff) return;
    const upto = ff.done ? ff.res.steps.length : ff.i + 1;
    const fed = ffFed.current;
    if (upto <= fed.n) return;
    const add = ff.res.steps.slice(fed.n, upto);
    setFeed((f) => {
      let out = f;
      for (const st of add) {
        out = pushFeed(out, feedFor(st, (e) => !!fed.known[e]));
        if (st.event) fed.known[st.event.id] = st.event.text;
      }
      return out;
    });
    fed.n = upto;
    if (ff.done) {
      logShortcut(p.account, ff.from, ff.id, ff.label, ff.res);
      trackRepeat(ff.from, ff.id, ff.res);
      onEventsSeen(eventsMet(ff.res.steps));
    }
  }, [ff, p.account, onEventsSeen]);

  const dismissFf = useCallback(() => {
    setAcked(run.turnsTaken);
    setFf(null);
  }, [run.turnsTaken]);

  // when the playback ends: the last turn's own sounds, and if it was cut short, an alarm first, and the
  // arrival (a predator's cry) at once rather than after the card
  const ffDone = !!ff?.done;
  const ffAlarm = ff?.done && ffCutShort(ff) ? (ffTone(ff) === 'bad' ? 'bad' : 'warn') : undefined;
  useEffect(() => {
    if (!ffDone) return;
    const seq = [...(ffAlarm ? [ffAlarm === 'bad' ? 'interrupt' as const : 'notice' as const] : []), ...ffEnd.current];
    if (ffAlarm) { seq.push(...nextSounds.current); nextSounds.current = []; }
    if (seq.length) playSequence(seq);
    ffEnd.current = [];
  }, [ffDone, ffAlarm]);

  // play the shortcut back: one turn every FF_STEP_MS, each with a rush of air, then stop on the last.
  // 2.6.6 (his note: results after the animation): the last turn lands on the scene first, and its summary card
  // comes a beat later, not on the same frame.
  useEffect(() => {
    if (!ff || ff.done) return;
    const landing = ff.i >= ff.res.steps.length - 1;
    if (!landing) playSfx('whoosh');
    const t = setTimeout(() => setFf((f) => {
      if (!f || f.done) return f;
      return f.i >= f.res.steps.length - 1 ? { ...f, done: true } : { ...f, i: f.i + 1 };
    }), landing ? FF_LAND_MS : FF_STEP_MS);
    return () => clearTimeout(t);
  }, [ff]);

  // a shortcut that simply got there leaves its summary up for a moment, then goes on by itself (1.15);
  // one that was cut short waits for you, because something needs you
  // a goal moment among the turns waits too, so the checklist can be read (2.1.0)
  const ffAuto = !!ff?.done && !ffCutShort(ff) && !ffGoal(ff);
  useEffect(() => {
    if (!ffAuto || sheet) return;
    const t = setTimeout(() => dismissFf(), FF_SUMMARY_MS);
    return () => clearTimeout(t);
  }, [ffAuto, sheet, dismissFf]);

  const choose = useCallback((a: Action) => {
    if (a.disabled) return;
    if (a.targets || a.foods || a.rests) openMenu(a);
    else if (a.repeat) startWhile(a.id, a.target, a.repeat.label);
    else doAct(a.id, a.target);
  }, [doAct, startWhile, openMenu]);

  /** A choice on the open menu: a place, a food or a length of rest. */
  const pickOption = useCallback((id: string) => {
    const a = picking;
    if (!a) return;
    if (a.foods) {
      const o = a.foods.find((x) => x.id === id);
      if (!o || o.disabled) return;
      if (o.id === 'scavenge') doAct('scavenge');
      else if (o.repeat) startWhile('eat', o.id, EATING_WORD[EAT_LABEL[run.species] ?? 'Forage'] ?? 'Eating');
      else doAct('eat', o.id);
    } else if (a.rests) {
      const o = a.rests.find((x) => x.id === id);
      if (!o || o.disabled) return;
      // 2.8.0: Nurse on the board asks one turn or until weaned
      if (o.id === 'one') doAct(a.id);
      else if (o.id === 'all') { if (nurseAllAct?.repeat) startWhile(nurseAllAct.id, undefined, nurseAllAct.repeat.label); else doAct(NURSE_ALL); }
      else if (o.id === 'nap') doAct('rest', 'nap');
      else startWhile('rest', o.id, o.id === 'deep' ? 'Sleeping' : 'Resting');
    } else if (a.targets?.some((t) => t.id === id)) doAct(a.id, id);
  }, [picking, run.species, doAct, startWhile, nurseAllAct]);

  // the scene can be tapped (2.1.0): a food shows its line and lights its button, and a second tap eats it
  const sceneCalm = !ff && !cardPending && !run.ended && !sheet;
  const eatAction = view.actions.find((a) => a.id === 'eat' && !a.disabled && a.foods);
  // 2.8.0 (his four-button pick): during a threat on the board, Keep eating is a tap on a food in the scene, twice
  const riskyAct = HexBoard ? view.actions.find((a) => a.id === 'risky' && !a.disabled) : undefined;
  const [riskyPick, setRiskyPick] = useState(false);
  useEffect(() => { setRiskyPick(false); }, [run.turnsTaken]);
  const tapFood = useCallback((id: string) => {
    if (sceneCalm && riskyAct) {
      if (riskyPick) { setRiskyPick(false); doAct('risky'); } else setRiskyPick(true);
      return;
    }
    if (!sceneCalm || !eatAction?.foods?.some((o) => o.id === id)) return;
    if (picking?.id === 'eat' && chosen === id) pickOption(id);
    else if (picking?.id === 'eat') setChosen(id);
    else openMenu(eatAction, id);
  }, [sceneCalm, riskyAct, riskyPick, doAct, eatAction, picking, chosen, pickOption, openMenu]);
  const tapPlayer = useCallback(() => {
    const rest = view.actions.find((a) => a.id === 'rest' && !a.disabled && a.rests);
    if (sceneCalm && rest) openMenu(rest);
  }, [sceneCalm, view.actions, openMenu]);
  const tapFoe = useCallback(() => { if (sceneCalm) setFoeInfo((v) => !v); }, [sceneCalm]);
  // 2.8.0 groundwork: the tile scene's things and what each does this turn
  const tileActs = useMemo(() => (tilesFor(run.species) ? sceneActs(view) : null), [run.species, view]);
  useEffect(() => { setScenePick(null); }, [run.turnsTaken]);
  const pickOnScene = useCallback((key: string | null) => {
    if (!sceneCalm) return;
    if (picking) { setPicking(null); setChosen(null); }
    setFoeInfo(false);
    setScenePick(key);
  }, [sceneCalm, picking]);
  const actOnScene = useCallback((key: string) => {
    setScenePick(null);
    const t = tileActs?.acts.find((x) => x.key === key);
    const a = t && view.actions.find((x) => x.id === t.id);
    if (!sceneCalm || !t || !a || a.disabled) return;
    if (t.target) doAct(a.id, t.target);
    else choose(a);
  }, [sceneCalm, tileActs, view.actions, doAct, choose]);
  const scenePicked = scenePick ? tileActs?.acts.find((x) => x.key === scenePick) : undefined;
  // 2.8.0 groundwork: the hex board (Phaser preview). A tap on a place next door picks it (its line shows in the dock's
  // head), a second tap travels there; a tap on your own hex opens the eat menu.
  const [boardRings, setBoardRings] = useState<1 | 2>(boardRingsSaved);
  const [boardPick, setBoardPick] = useState<string | null>(null);
  const [boardPickAt, setBoardPickAt] = useState<Hex | null>(null);
  const [boardPeek, setBoardPeek] = useState(false);
  const [boardWorldOn, setBoardWorldOn] = useState(false);
  const [boardZoomed, setBoardZoomed] = useState(false);
  useEffect(() => { setBoardPick(null); setBoardPeek(false); }, [run.turnsTaken, cardPending]);
  const travelAct = view.actions.find((a) => a.id === 'travel');
  const walkAct = view.actions.find((a) => a.id === 'walk');
  // walking is done on the board, by tapping a spot, so it has no button of its own; on the board, crossing into a
  // place next door is a tap too, so Travel goes (his call, Dec 22: "Take it off"). A hawk keeps Fly, for the long
  // flights two places away that no tap reaches.
  //
  // 2.8.0 (his pick, Dec 22: "Build all six"): on the board, at most four buttons. Your last food is first on the eat
  // menu, not a button of its own; a carcass is on the eat menu too; Nurse asks one turn or until weaned; a hawk flies
  // by tapping a place on the board; Keep eating is a tap on the food in the scene. With these, no animal shows more
  // than four, so goal steps keep their own buttons.
  const shownActions = useMemo(() => {
    if (!HexBoard) return view.actions.filter((a) => a.id !== 'walk');
    const scav = view.actions.find((a) => a.id === 'scavenge' && !a.disabled);
    const nurseAll = view.actions.find((a) => a.id === NURSE_ALL);
    const out = view.actions.filter((a) => !BOARD_HIDDEN.has(a.id)).map((a): Action => {
      if (a.id === 'eat' && a.foods) {
        const carcass = scav ? [{ id: 'scavenge', label: 'Feast on the carcass', food: 40, energy: 3, exposure: 'low' as const, note: 'Safe. A big meal.', repeat: false, sprite: 'carcass', kind: 'rich' as const }] : [];
        const foods = [...carcass, ...a.foods.filter((o) => o.again), ...a.foods.filter((o) => !o.again)];
        return { ...a, foods, disabled: scav ? undefined : a.disabled, hint: scav ? `A carcass is here. ${a.hint ?? ''}` : a.hint };
      }
      if (a.id === 'nurse' && nurseAll && !a.disabled) {
        const left = Number(/\((\d+) turns?\)/.exec(nurseAll.label)?.[1] ?? 0);
        return { ...a, rests: [
          { id: 'one', label: a.label.replace(/ \(.*\)$/, ''), turns: 1, hint: a.hint ?? '' },
          { id: 'all', label: nurseAll.label.replace(/ \(.*\)$/, ''), turns: left, hint: nurseAll.hint ?? '', disabled: nurseAll.disabled },
        ] };
      }
      return a;
    });
    return out;
  }, [view.actions]);
  const travelTo = useMemo(() => new Set(travelAct && !travelAct.disabled ? (travelAct.targets ?? []).map((t) => t.id) : []), [travelAct]);
  const walkTo = useMemo(() => new Set(walkAct && !walkAct.disabled ? (walkAct.targets ?? []).map((t) => t.id) : []), [walkAct]);
  const posKey = `${run.pos?.q ?? 0},${run.pos?.r ?? 0}`;
  // his note (Dec 22): any spot of a place next door heads there. Standing on its edge, a second tap crosses; anywhere
  // else, it walks you toward the nearest spot of that edge you can reach this turn.
  const stepToward = useCallback((place: string): string | null => {
    const side = area.sidesOf(run.loc).get(place);
    if (side === undefined) return null;
    const edge = area.areaHexes().filter((h) => area.sideOfEdge(h) === side);
    let best: string | null = null, bd = 99;
    for (const k of walkTo) {
      const h = area.parseHex(k);
      if (!h) continue;
      const d = Math.min(...edge.map((e) => area.hexDist(e, h)));
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }, [run.loc, walkTo]);
  const tapBoard = useCallback((id: string | null, at?: Hex) => {
    setBoardPickAt(at ?? null);
    if (!sceneCalm) return;
    if (picking) { setPicking(null); setChosen(null); }
    if (!id) { setBoardPick(null); return; }
    // your own hex: what to eat here
    if (id === posKey) {
      setBoardPick(null);
      const boardEat = shownActions.find((a) => a.id === 'eat' && !a.disabled && a.foods);
      const menu = boardEat ?? eatAction;
      if (menu) openMenu(menu);
      return;
    }
    // a second tap does it: walk to a hex in reach, or cross into the place past the edge you stand on
    if (boardPick === id) {
      const place = id.startsWith('to:') ? id.slice(3) : null;
      if (place && travelTo.has(place)) { setBoardPick(null); doAct('travel', place); return; }
      const toward = place ? stepToward(place) : null;
      if (toward) { setBoardPick(null); doAct('walk', toward); return; }
      if (!place && walkTo.has(id)) { setBoardPick(null); doAct('walk', id); return; }
    }
    setBoardPick(id);
  }, [sceneCalm, picking, posKey, eatAction, shownActions, openMenu, boardPick, travelTo, walkTo, doAct, stepToward]);
  const boardProp = HexBoard ? {
    rings: boardRings, onRings: (n: 1 | 2) => { setBoardRings(n); try { localStorage.setItem(BOARD_RINGS_KEY, String(n)); } catch { /* private mode */ } },
    picked: boardPick, pickedAt: boardPickAt, onTap: tapBoard, travelTo, walkTo, peek: boardPeek, onPeek: setBoardPeek,
    world: boardWorldOn, zoomed: boardZoomed,
    onWorld: (on: boolean) => { setBoardPick(null); setBoardZoomed(true); setBoardWorldOn(on); },
  } : undefined;

  /** Fade the card away. The scene and the bars show the new turn as the card leaves. */
  const dismiss = useCallback((instant = false) => {
    if (!cardPending || leaving) return;
    if (activeTip) onTipSeen(activeTip);
    setHeld(null);
    if (instant || prefersReducedMotion()) { setAcked(run.turnsTaken); return; }
    setLeaving(true);
    leaveTimer.current = setTimeout(() => { setLeaving(false); setAcked(run.turnsTaken); }, CARD_LEAVE_MS);
  }, [cardPending, leaving, run.turnsTaken, activeTip, onTipSeen]);

  useEffect(() => () => { if (leaveTimer.current) clearTimeout(leaveTimer.current); }, []);

  // 2.3.1: the signature note on the scene goes by itself
  useEffect(() => {
    if (sigToast === null) return;
    const t = setTimeout(() => setSigToast(null), SIG_TOAST_MS);
    return () => clearTimeout(t);
  }, [sigToast]);

  useEffect(() => {
    if (cardPending || ff || !nextSounds.current.length) return;
    playSequence(nextSounds.current, undefined, nextCopies.current);
    nextSounds.current = [];
  }, [cardPending, ff]);

  // quiet cards fade by themselves, counting from when they show
  useEffect(() => {
    if (!cardShown || hold || leaving) return;
    const t = setTimeout(() => dismiss(), CARD_AUTO_MS);
    return () => clearTimeout(t);
  }, [cardShown, hold, leaving, dismiss]);

  /**
   * Open a sheet, or close it if it is the one already open. Sheets always show the newest turn, so opening one
   * takes the result card away first. Focus goes back to the opener when the sheet closes; Details on the card
   * goes away with the card, so the Log button stands in for it.
   */
  const toggleSheet = useCallback((id: SheetId) => {
    const from = document.activeElement as HTMLElement | null;
    openerRef.current = from?.closest('.flashcard') || !from || from === document.body
      ? mainRef.current?.querySelector<HTMLElement>('.logbtn') ?? null
      : from;
    dismiss(true);
    setSheet((s) => (s === id ? null : id));
  }, [dismiss]);

  /** Close the open sheet: it slides down and fades (1.16), then goes. Opening another or acting closes it at once. */
  const sheetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeSheet = useCallback(() => {
    const el = mainRef.current?.querySelector<HTMLElement>(':scope > .sheet');
    if (!el || prefersReducedMotion()) { setSheet(null); return; }
    if (el.classList.contains('leaving')) return;
    el.classList.add('leaving');
    sheetTimer.current = setTimeout(() => setSheet(null), SHEET_LEAVE_MS);
  }, []);
  // anything else that changes the sheet cancels a close in progress
  useEffect(() => () => { if (sheetTimer.current) { clearTimeout(sheetTimer.current); sheetTimer.current = null; } }, [sheet]);

  // While a sheet is open, everything behind it on the Play screen is out of reach (the top bar stays, for the Status button).
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    for (const el of Array.from(main.children)) {
      if (sheet && !el.classList.contains('sheet')) el.setAttribute('inert', '');
      else el.removeAttribute('inert');
    }
  }, [sheet]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ff && !sheet) {
        // while the repeat plays, Esc or P pauses it and Enter or Space skips to its end; on the summary they go on
        const onControl = e.target instanceof window.Element && !!e.target.closest('button, a, input, select, textarea');
        if ((e.key === 'Enter' || e.key === ' ') && onControl) return;
        if (!ff.done && (e.key === 'Escape' || e.key === 'p' || e.key === 'P')) { e.preventDefault(); pauseFf(); return; }
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          e.preventDefault();
          if (ff.done) dismissFf(); else skipFf();
        }
        return;
      }
      if (sheet) {
        // a sheet takes the keyboard: Esc closes it, and nothing behind it reacts
        if (e.key === 'Escape') { e.preventDefault(); closeSheet(); }
        return;
      }
      if (cardPending) {
        if (leaving) return;
        // Enter or Space on a focused button or link does that control's job, not the card's
        const onControl = e.target instanceof window.Element && !!e.target.closest('button, a, input, select, textarea');
        if ((e.key === 'Enter' || e.key === ' ') && onControl) return;
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); if (cardShown) dismiss(); else revealCard(); return; }
        if (/^[1-9]$/.test(e.key)) {
          e.preventDefault();
          // 2.6.6: while the card still waits for the moves, a key only plays them to their end and shows it
          if (!cardShown) { revealCard(); return; }
          // A number key skips the card and also picks that action, but only after a calm turn.
          // Anything else (a threat, a hurt, an ending) would be choosing blind, so the key just dismisses.
          const calm = !hold && !run.ended && run.event?.kind !== 'threat';
          const a = shownActions[Number(e.key) - 1];
          dismiss(true);
          if (calm && a && !a.disabled && !a.targets) setTimeout(() => choose(a), 0);
        }
        return;
      }
      if (run.ended) return;
      // 2.8.1: preventDefault tells the Android back button (native.ts) that Esc closed something, so the app stays open
      if (e.key === 'Escape') { if (picking || about || chosen || scenePick) e.preventDefault(); openMenu(null); setAbout(null); return; }
      const n = Number(e.key);
      if (!n || n < 1) return;
      if (picking) {
        const it = (picking.foods ?? picking.rests ?? picking.targets ?? [])[n - 1];
        if (it) pickOption(it.id);
      } else {
        const a = shownActions[n - 1];
        if (a) choose(a);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet, cardPending, cardShown, revealCard, leaving, hold, run.ended, run.event, picking, shownActions, choose, doAct, dismiss, ff, dismissFf, skipFf, pauseFf, openMenu, pickOption, about, chosen, scenePick]);

  // 2.8.0 (his note, Dec 22: "It's show, not tell"): on the board the tour asks you to do each thing, and goes on
  // when you have. It reads the game through this ref.
  const tourRef = useRef({ pickId: null as string | null, walkTo: [] as string[], pos: '', turns: 0, world: false, picking: null as string | null, sheet: null as SheetId | null });
  tourRef.current = { pickId: boardPick && walkTo.has(boardPick) ? boardPick : null, walkTo: [...walkTo], pos: posKey, turns: run.turnsTaken, world: boardWorldOn, picking: picking?.id ?? null, sheet };
  const tourPaused = cardPending || !!ff || !!run.ended || view.event?.kind === 'threat';
  // the first-play tour (1.16): once, on a calm screen with nothing else open
  const [tour, setTour] = useState<TourStep[] | null>(null);
  const tourReady = !tutorial.tourSeen && !run.ended && !cardPending && !ff && !sheet && !picking;
  const { onTourDone } = p;
  useEffect(() => {
    if (!tourReady || tour || tourSwitchedOff()) return;
    const t = setTimeout(() => {
      const eat = shownActions.find((a) => a.id === 'eat' && !a.disabled);
      const steps = HexBoard ? boardTour(run.name, eat?.label, tourRef) : tourSteps(run.name);
      if (steps.length) setTour(steps); else onTourDone(true, 0);
    }, prefersReducedMotion() ? 0 : TOUR_DELAY_MS);
    return () => clearTimeout(t);
  }, [tourReady, tour, run.name, onTourDone]); // eslint-disable-line react-hooks/exhaustive-deps
  const endTour = useCallback((skipped: boolean, seen: number) => { setTour(null); onTourDone(skipped, seen); }, [onTourDone]);

  const mapAlert = shownView.neighbours.some((n) => n.danger === 'dangerous') ? 'dangerous'
    : shownView.neighbours.some((n) => n.danger === 'wary') ? 'wary' : null;
  const threat = !cardPending && !ff && run.event?.kind === 'threat';
  const canTravel = !cardPending && !ff && !run.ended && view.actions.some((a) => a.id === 'travel' && !a.disabled);

  let head: ReactNode = null;
  let body: ReactNode;
  let dockClass = 'actions';
  if (ff && !ff.done) {
    dockClass += ' hascard';
    head = <span>⏩ {ff.label}, turn after turn…</span>;
    body = (
      <div className="ffctl">
        <button className="btn center wide ffpause" onClick={pauseFf}>⏸ Pause</button>
        <button type="button" className="linkbtn" onClick={skipFf}>Skip to the end</button>
      </div>
    );
  } else if (ff) {
    dockClass += ' hascard';
    body = <button className="btn center wide primary" autoFocus onClick={dismissFf}>Continue</button>;
  } else if (cardPending) {
    dockClass += ' hascard';
    body = (
      <button className={`btn center wide ${hold ? 'primary' : ''}`} onClick={() => (cardShown ? dismiss() : revealCard())}>
        {run.ended ? 'Continue' : `Continue to turn ${rep!.turn + 1}`}
      </button>
    );
  } else if (run.ended) {
    body = (
      <>
        <p className="endline"><b>{run.ended.type === 'win' ? 'Victory.' : run.ended.type === 'old_age' ? 'A full life.' : 'Life over.'}</b> {run.ended.cause}</p>
        <button className="btn primary center" onClick={p.onFinish}>Your legacy</button>
      </>
    );
  } else if (picking?.foods || picking?.rests) {
    // 2.1.0: the eat and Rest buttons flip over to the choices, like a battle menu; Back or Esc flips them back
    if (!p.account.settings.actionList) dockClass += ' grid2';
    dockClass += ' flipmenu';
    const pick = picking.foods?.find((o) => o.id === chosen);
    head = pick ? <span><b>{pick.label}:</b> {foodLine(pick)}. {pick.note}{pick.disabled ? <span className="why"> {pick.disabled}.</span> : null} <span className="dim">Tap again to eat.</span></span>
      // on the board the menu stays as short as the buttons it replaces (his note, Dec 22), so Back sits in this line
      : HexBoard ? <span className="dim">{picking.menuNote ?? (picking.foods ? 'Pick your food.' : 'How long?')} <button type="button" className="linkbtn menuback" onClick={() => openMenu(null)}>Back</button></span>
      : <span className="dim">{picking.menuNote ?? (picking.foods ? 'Pick your food.' : 'How long?')} (Back or Esc to go back)</span>;
    body = (
      <>
        {picking.foods?.map((o, i) => (
          <button key={o.id} className={`btn foodopt ${o.id === chosen ? 'chosen' : ''}`} data-food={o.id} disabled={!!o.disabled} title={o.note}
            onClick={() => pickOption(o.id)}>
            <span className="key">{i + 1}</span>{o.label}
            {/* 2.2.0: a food you can't take says why first and in full, so a phone doesn't cut the reason off */}
            {o.disabled
              ? <span className="hint whyfirst"><span className="why">{o.disabled}.</span> Food +{o.food}</span>
              : <span className="hint full">{foodLine(o)}</span>}
          </button>
        ))}
        {picking.rests?.map((o: RestOption, i) => (
          <button key={o.id} className="btn restopt" data-rest={o.id} disabled={!!o.disabled} onClick={() => pickOption(o.id)}>
            <span className="key">{i + 1}</span>{o.label}
            {/* 2.2.3 (his test note): "5 turns. Needs more cover. Energy +40, ...": the turns, then why it is locked, then what it does */}
            <span className="hint full">
              {o.turns} turn{o.turns === 1 ? '' : 's'}.{' '}
              {o.disabled ? <><span className="why">{o.disabled}.</span> </> : null}
              {o.hint}
            </span>
          </button>
        ))}
        {!HexBoard && <button className="btn center wide" onClick={() => openMenu(null)}>Back</button>}
      </>
    );
  } else if (picking) {
    if (!p.account.settings.actionList) dockClass += ' grid2';
    // 2.1.0: Lead flips over to a warning when danger is on the next step
    if (picking.menuNote) dockClass += ' flipmenu';
    head = picking.menuNote ? <span className="warnline"><b>{picking.menuNote}</b> <span className="dim">(Esc to cancel)</span></span>
      : <span className="dim">Where to? (Esc to cancel)</span>;
    body = (
      <>
        {picking.targets!.map((t, i) => {
          const n = view.neighbours.find((x) => x.id === t.id);
          return (
            <button key={t.id} className="btn" onClick={() => pickOption(t.id)}>
              <span className="key">{i + 1}</span>{t.label}
              {n?.danger || t.note ? (
                <span className="hint">
                  {n?.danger ? <>Danger: <span className={n.danger}>{n.danger}</span></> : null}
                  {n?.danger && t.note ? ' · ' : null}
                  {t.note ? <span className={t.note.startsWith('Cover') ? 'calm' : 'dim'}>{t.note}</span> : null}
                </span>
              ) : null}
            </button>
          );
        })}
        <button className="btn center wide" onClick={() => openMenu(null)}>Cancel</button>
      </>
    );
  } else {
    if (!p.account.settings.actionList) dockClass += ' grid2';
    const pickedAction = scenePicked ? view.actions.find((a) => a.id === scenePicked.id) : undefined;
    head = riskyPick && riskyAct ? <span><b>Keep eating.</b> {riskyAct.hint?.replace(/\.$/, '')}. <span className="dim">Tap the food again to do it.</span></span>
      : boardPick ? boardPickLine(view, run, boardPick, travelTo, walkTo, travelAct)
      : scenePicked && pickedAction ? scenePickLine(scenePicked, pickedAction, threat)
      : threat && foeInfo && run.event ? foeLine(run.event.name, view.actions)
      : threat && riskyAct && !about ? <span className="dim">Or tap a food in the scene twice to keep eating.</span>
      : hintLine(shownActions, about, threat);
    body = <ActionButtons actions={shownActions} threat={threat} about={about} onAbout={setAbout} onChoose={choose} picked={pickedAction?.id} />;
  }

  return (
    <div className="screen playshell">
      <PlayBar view={shownView} goalPulse={!cardPending && !ff && rep?.goal ? `${rep.turn}-${rep.goal.some((g) => g.good) ? 'up' : 'down'}` : undefined} onMenu={p.onMenu} onGuide={p.onGuide} onGoal={() => toggleSheet('goal')} onTest={TEST_OPEN_ALL ? () => toggleSheet('test') : undefined} rolling={!!ff && !ff.done}
        soundOn={p.account.settings.sound || p.account.settings.music} onSound={p.onSoundToggle}
        status={<StatusButton view={ff ? shownView : view} open={sheet === 'status'} onToggle={() => toggleSheet('status')} />} />
      <div className={`playmain ${tileActs ? 'tilemode' : ''} ${boardProp ? 'boardmode' : ''}`} ref={mainRef}>
        <EnvironmentPanel run={shown} view={shownView} classic={p.account.settings.classicScene}
          latest={ff ? undefined : run} holding={!!(cardPending && held)} barsView={!ff && cardShown && held ? view : undefined}
          skip={skipN} onSkip={sceneSkipped}
          mapAlert={mapAlert} onMap={() => toggleSheet('map')}
          chosenFood={picking?.id === 'eat' ? chosen : null} onFood={tapFood} onPlayer={tapPlayer} onFoe={tapFoe}
          scene={tileActs ? { ...tileActs, picked: scenePick, onPick: pickOnScene, onAct: actOnScene } : undefined}
          board={boardProp}
          sleeping={boardProp && ff && !ff.done && ff.res.steps.length >= 3 ? (ff.id === 'rest' ? 'sleep' : ff.id === 'nurse' ? 'nurse' : undefined) : undefined}
          ff={ff && !ff.done ? { turn: Math.min(ff.i + 2, ff.res.steps.length), of: ff.res.steps.length } : undefined} alarm={ffAlarm} still={!!ff}
          result={ff ? (ff.done && <FastForwardCard ff={ff} onDismiss={dismissFf} onDetails={() => { dismissFf(); toggleSheet('log'); }} />)
            : cardPending ? (cardShown &&
              <Flashcard run={run} hold={hold} leaving={leaving} onDismiss={() => dismiss()} onDetails={() => toggleSheet('log')} />
            ) : sigToast === run.turnsTaken && rep?.sigs && (
              <SigFired key={sigToast} sigs={rep.sigs} species={run.species} sex={sexOf(run)} toast />
            )} />
        <TurnFeed entries={feed.filter((e) => e.step <= shown.turnsTaken)} />
        {activeTip && (
          <TipStrip text={tipText(activeTip, tipCtx)} onGotIt={() => onTipSeen(activeTip)} onHide={p.onHideTips} onGuide={p.onGuide} />
        )}
        <Dock head={head} onLog={() => toggleSheet('log')} actionsClass={dockClass}>
          {body}
        </Dock>
        {sheet && (
          <Sheet key={sheet} title={SHEET_TITLE[sheet]} panel={sheet} opener={openerRef.current} onClose={closeSheet}>
            {sheet === 'status' && <MetersPanel view={shownView} species={run.species} onGoal={() => toggleSheet('goal')} />}
            {sheet === 'log' && <><TurnLogPanel run={shown} /><FieldGuide seen={eventsSeen} /></>}
            {sheet === 'goal' && <GoalPanel run={shown} />}
            {sheet === 'test' && <TestPanel turn={run.turnsTaken} onPlayed={() => setSheet(null)} />}
            {sheet === 'map' && (
              <SurroundingsPanel view={shownView} emoji={SPECIES[run.species].emoji} canTravel={canTravel}
                onTravel={(id) => doAct('travel', id)}
                pixel={!p.account.settings.classicScene && canDrawPixels()} sprite={run.species as SpriteId} />
            )}
          </Sheet>
        )}
      </div>
      {tour && <Tour steps={tour} onDone={endTour} paused={tourPaused} />}
    </div>
  );
}

// ---------------- debrief ----------------

function Delta(p: { from: number; to: number; unit?: string }) {
  const d = p.to - p.from;
  const cls = d > 0 ? 'up' : d < 0 ? 'down' : 'same';
  return (
    <span className="delta">
      <b>{p.to}{p.unit ?? ''}</b>
      {d !== 0 && <span className={`arrow ${cls}`}> {d > 0 ? '▲' : '▼'} ({d > 0 ? '+' : ''}{d})</span>}
    </span>
  );
}

function GainBar(p: { label: ReactNode; before: number; after: number; lo?: number; hi: number; right?: ReactNode; emoji?: string; note?: ReactNode }) {
  const lo = p.lo ?? 0;
  const span = Math.max(1, p.hi - lo);
  const b = Math.max(0, Math.min(1, (Math.max(p.before, lo) - lo) / span));
  const a = Math.max(0, Math.min(1, (p.after - lo) / span));
  return (
    <div className="gainrow">
      <div className="row spread small">
        <span>{p.emoji ? `${p.emoji} ` : ''}{p.label}</span>
        <span>{p.right}</span>
      </div>
      <div className="gaintrack">
        <div className="gainbase" style={{ width: `${b * 100}%` }} />
        <div className="gainadd" style={{ left: `${b * 100}%`, width: `${Math.max(0, a - b) * 100}%` }} />
      </div>
      {p.note && <div className="small gainnote">{p.note}</div>}
    </div>
  );
}

function levelNote(level: number, into: number, span: number, unit: string): ReactNode {
  return <><span className="arrow up">Level {level} reached.</span> {into} of {span}{unit} toward level {level + 1}.</>;
}

function Debrief(p: {
  report: DebriefReport; species: SpeciesId; account: Account; onAgain: (sex?: Sex) => void; onMenu: () => void;
}) {
  const r = p.report;
  // 2.6.8 (his ask): Live again asks female or male too, for species whose lives differ by sex.
  // The same button turns into the pick, as on the species screen.
  const [picking, setPicking] = useState(false);
  const split = splitsBySex(p.species);
  const pay = r.payout;
  const title = r.end.type === 'win' ? 'Victory' : r.end.type === 'old_age' ? 'A full life' : 'Death';
  useEffect(() => { if (r.levelAfter > r.levelBefore) playSfx('levelup', 0.6); }, [r]);
  // 2.6.14: count what players do here (Live again, Main menu, Details, or leaving the game), and after how long
  const shownAt = useRef(Date.now());
  const sent = useRef<Set<string>>(new Set());
  const note = useCallback((action: 'again' | 'menu' | 'details' | 'left') => {
    if (sent.current.has(action)) return;
    sent.current.add(action);
    trackSummaryAction(p.species, r.end.type, action, (Date.now() - shownAt.current) / 1000, p.account.lives);
  }, [p.species, r.end.type, p.account.lives]);
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') note('left'); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', onHide); };
  }, [note]);
  return (
    <div className="screen pad stack">
      <EndingArt kind={r.end.type === 'win' ? 'win' : r.end.type === 'old_age' ? 'old_age' : 'death'} species={p.species} />
      <PixelHeading text={title} className={`endtitle ${r.end.type}`} />
      <p>{r.end.cause} {r.name ?? 'You'} lived {r.turns} turn{r.turns === 1 ? '' : 's'}.</p>
      {/* 2.6.13 (first-life drop-off): what this life opened, then Live again, come straight after the line on how it ended */}
      {r.coaching && (
        <div className="card coach" data-panel="coaching">
          <b>What I take with me</b>
          <p>{r.coaching.ended} {r.coaching.suggestion}</p>
          <p>I have {p.account.gp[p.species]} Gene Points to spend on the next screen. {r.coaching.spend}</p>
        </div>
      )}
      {r.signatureOpened && (
        <div className="card sigcard newsig" data-panel="signature">
          <b className="pickname"><SpeciesSprite id={p.species} px={2} /> New: {TRAITS[r.signatureOpened].name}</b>
          <div className="small">{TRAITS[r.signatureOpened].benefit}.</div>
          <div className="small dim">Ready from your next life as {lifeNoun(p.species)}.</div>
        </div>
      )}
      {r.traitTierUps.map((t, i) => <div key={i} className="card"><b>{t}</b></div>)}
      {r.unlocks.map((u, i) => <div key={i} className="card"><b>{u}</b></div>)}
      {r.levelAfter > r.levelBefore && r.newPerks.map((perk) => (
        <div key={perk.name} className="card"><b>New perk: {perk.name}</b><div className="small">{perk.text}</div></div>
      ))}
      {split && picking ? (
        <div className="sexpick" role="group" aria-label={`Live again as a female or male ${SPECIES[p.species].name.toLowerCase()}`} data-panel="again-sex">
          {(['female', 'male'] as Sex[]).map((s) => (
            <button key={s} type="button" className="btn primary" data-sex={s} onClick={() => { note('again'); p.onAgain(s); }}>{sexLabel(p.species, s)}</button>
          ))}
        </div>
      ) : (
        <button className="btn primary center" data-action="again" onClick={() => { if (split) { setPicking(true); return; } note('again'); p.onAgain(); }}>Live again as {SPECIES[p.species].name}</button>
      )}
      <button className="btn center" onClick={() => { note('menu'); p.onMenu(); }}>Main menu</button>
      {r.young && r.young.length > 0 && <YoungFamily species={p.species} young={r.young} />}
      {/* 2.6.13 (first-life drop-off): the XP sums fold away under one line, so the unlocks and Live again are seen first */}
      <details className="card debriefmore" data-panel="experience" onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) note('details'); }}>
        {/* 2.6.16: one block beside the arrow and Details, so a narrow phone keeps "Experience +110 XP" on one line */}
        <summary>
          <span className="expsum">
            <span className="expmain"><b>Experience</b> <span className="arrow up">+{pay.xp} XP</span></span>
            {r.levelAfter > r.levelBefore && <span className="explevel">Level {r.levelAfter} reached</span>}
          </span>
        </summary>
        <table>
          <tbody>
            <tr><td>Time survived ({r.turns} turn{r.turns === 1 ? '' : 's'})</td><td className="num">{pay.survival}</td></tr>
            <tr><td>Goal progress</td><td className="num">{pay.goal}</td></tr>
            <tr><td>Goal bonus</td><td className="num">{pay.feats}</td></tr>
            <tr><td>New discoveries</td><td className="num">{pay.discoveries}</td></tr>
            <tr><td>Ending bonus</td><td className="num">&times;{pay.endingMult}</td></tr>
            <tr><td>Difficulty bonus</td><td className="num">&times;{pay.difficulty}</td></tr>
            <tr><td><b>Account XP</b></td><td className="num"><b className="arrow up">▲ +{pay.xp}</b></td></tr>
            <tr><td>Gene Points ({SPECIES[p.species].name})</td><td className="num"><span className="arrow up">▲ +{pay.gpGain}</span>{pay.gpLost ? ' (full)' : ''}</td></tr>
          </tbody>
        </table>
        {(() => {
          const xpAfter = p.account.xp;
          const xpBefore = xpAfter - pay.xp;
          const lvl = r.levelAfter;
          const up = r.levelAfter > r.levelBefore;
          return (
            <>
              <GainBar
                label={<b>Account level {up ? <span className="arrow up">{r.levelBefore} ▲ {r.levelAfter}</span> : r.levelAfter}</b>}
                before={xpBefore}
                after={up ? xpForLevel(lvl) : xpAfter}
                lo={up ? xpForLevel(r.levelBefore) : xpForLevel(lvl)}
                hi={up ? xpForLevel(lvl) : xpForLevel(lvl + 1)}
                right={<span className="arrow up">▲ (+{pay.xp} XP)</span>}
                note={up ? levelNote(lvl, xpAfter - xpForLevel(lvl), xpForLevel(lvl + 1) - xpForLevel(lvl), ' XP') : undefined}
              />
            </>
          );
        })()}
        {r.masteryAfter > r.masteryBefore && (() => {
          const lvA = masteryLevel(r.masteryAfter);
          const lvB = masteryLevel(r.masteryBefore);
          const top = MASTERY_STEPS.length - 1;
          const lo = MASTERY_STEPS[Math.min(lvA, top)];
          const hi = MASTERY_STEPS[Math.min(top, lvA + 1)];
          const up = lvA > lvB;
          // On a level-up the bar shows the level just finished, full, and a line says where the new level starts.
          // (1.14.1: before this, 30 mastery landing exactly on level 1 drew an empty bar.)
          return (
            <GainBar
              emoji={SPECIES[p.species].emoji}
              label={<>{SPECIES[p.species].name} mastery, level {up ? <span className="arrow up">{lvB} ▲ {lvA}</span> : lvA}</>}
              before={r.masteryBefore}
              after={up ? lo : r.masteryAfter}
              lo={up ? MASTERY_STEPS[lvB] : lo}
              hi={up ? lo : Math.max(hi, lo + 1)}
              right={<Delta from={r.masteryBefore} to={r.masteryAfter} />}
              note={up ? (lvA >= top ? `Level ${lvA} reached, the highest.` : levelNote(lvA, r.masteryAfter - lo, hi - lo, '')) : undefined}
            />
          );
        })()}
        {r.famChanges.length > 0 && (
          <>
            <h3>Codex</h3>
            {r.famChanges.map((f) => (
              <GainBar key={f.id} emoji={CODEX_NOTES[f.id].emoji} label={CODEX_NOTES[f.id].name}
                before={f.before} after={f.after} hi={100} right={<Delta from={f.before} to={f.after} />} />
            ))}
          </>
        )}
      </details>
      {r.notes.map((n, i) => <p key={i} className="small dim">{n}</p>)}
    </div>
  );
}

// ---------------- codex and account ----------------

function Codex(p: { account: Account; onBack: () => void }) {
  const ids: CodexId[] = ['mouse', 'deer', 'wolf', 'hawk', 'fox'];
  return (
    <div className="screen pad stack codex">
      <ScreenHead title="Codex" onBack={p.onBack} />
      <p className="small dim">Learn an animal to play as it. Seeing, escaping, watching and beating it all count.</p>
      <div className="codexgrid">
      {ids.map((id) => {
        const f = p.account.codex[id];
        const e = CODEX_NOTES[id];
        return (
          <div key={id} className={`card codexcard ${f > 0 ? '' : 'unmet'}`}>
            <div className="pickhead">
              <span className="pickart"><MenuSprite id={id} px={3} locked={f === 0} /></span>
              <span className="pickinfo"><b className="pickname">{f > 0 ? e.name : '???'}</b><span className="badge">{f}/100</span></span>
            </div>
            <div className="meter"><div style={{ width: `${f}%` }} /></div>
            {e.notes.filter(([need]) => f >= need).map(([, text], i) => <div key={i} className="small">{text}</div>)}
            {f === 0 && <div className="small dim">Not met yet.</div>}
          </div>
        );
      })}
      </div>
    </div>
  );
}

function AccountScreen(p: { account: Account; onBack: () => void }) {
  const a = p.account;
  return (
    <div className="screen pad stack account">
      <ScreenHead title="Account" onBack={p.onBack} />
      <div className="levelline">
        <span className="badge">Level {a.level}</span>
        <div className="meter" aria-hidden="true"><div style={{ width: `${levelProgress(a) * 100}%` }} /></div>
        <span className="small dim">{a.xp} of {xpForLevel(a.level + 1)} XP</span>
      </div>
      {/* his ask, Dec 29: Perks fold open and shut, so the species are close at hand */}
      <details className="perkfold">
      <summary><h3><Icon id="star" size={16} />Perks</h3><span className="small dim">{PERKS.filter((x) => a.level >= x.level).length} of {PERKS.length} unlocked</span></summary>
      <div className="perkgrid">
      {PERKS.map((perk) => {
        const got = a.level >= perk.level;
        return (
          <div key={perk.name} className={`card perk ${got ? 'got' : 'locked'}`}>
            <div className="row spread"><b>{got ? <Icon id="star" size={16} /> : <Icon id="lock" size={16} />} {perk.name}</b>
              <span className={`badge ${got ? 'lucky' : 'dimtag'}`}>{got ? `Level ${perk.level}` : `At level ${perk.level}`}</span></div>
            <div className="small dim">{perk.text}</div>
          </div>
        );
      })}
      </div>
      </details>
      <h3><Icon id="paw" size={16} />Species</h3>
      <div className="specgrid">
        {(Object.keys(SPECIES) as SpeciesId[]).map((id) => (
          // 1.12.5: a hidden species stays a secret here until it is found, as on the species screen
          SPECIES[id].group === 'hidden' && !a.unlocked[id] ? (
            <div key={id} className="card specrow" data-secret="true">
              <span className="pickart"><SpeciesSprite id={id} px={2} locked /></span>
              <span><b>???</b><span className="small dim">A hidden species, found by how you play</span></span>
            </div>
          ) : (
            <div key={id} className="card specrow" data-named={id}>
              <span className="pickart"><MenuSprite id={id} px={2} locked={!a.unlocked[id]} /></span>
              <span><b>{SPECIES[id].name}</b>
                <span className="small dim">Mastery {masteryLevel(a.mastery[id])} &middot; {a.wins[id] === 1 ? '1 win' : `${a.wins[id]} wins`}</span></span>
            </div>
          )
        ))}
      </div>
    </div>
  );
}
