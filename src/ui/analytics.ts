import { currentArm, forgetFirstLife } from './firstLife';
import type { Account, RunState, SpeciesId } from '../engine';
import { SIGNATURE_OF } from '../engine/data';
import { isNativeApp } from './native';
import { STAGE } from './stage';
import { VERSION } from './version';
import { phError, phForget, phSetOn, phStart, phTrack } from './posthog';

// Anonymous play counts with Google Analytics 4 (1.16), and the same events to PostHog (2.2, see posthog.ts). Which species people play, how long a life lasts, how it
// ends and where players stop. Nothing about the player: no name (not even the animal's), no email, no account.
//
// Off unless all of these hold:
// - GA_MEASUREMENT_ID below is a real "G-" id (empty: nothing loads, nothing is sent),
// - this is the website, not the iPhone or Android app (the store listings say no data is collected),
// - on dev and test copies too, with stage "dev" or "test" on every event and debug mode on, so their plays show in
//   GA4's DebugView and can be filtered out of the live numbers (stage is "live" on the real game),
// - the player has not turned off "Count my plays anonymously" in Settings,
// - the browser does not send Global Privacy Control or Do Not Track.
//
// Google Analytics keeps no cookies here (client_storage: none). A random id kept in this game's own save lets
// returning plays on one device count as one player. Google signals and ad personalisation are off.

/** The GA4 measurement id of the Mayfly web stream (1.16). Empty would switch counting off everywhere. */
export const GA_MEASUREMENT_ID = 'G-JT7MZKCQYH';

const CLIENT_KEY = 'mayfly_stats_id';
const VALID_ID = /^G-[A-Z0-9]{4,}$/;

type Params = Record<string, string | number | boolean | undefined>;
type Gtag = (...args: unknown[]) => void;
interface StatsWindow { dataLayer?: unknown[]; gtag?: Gtag }

let shareStats = true;
let started = false;

/** True when the game may count plays at all on this build, before the player's own switch. */
export function statsAvailable(id: string = GA_MEASUREMENT_ID): boolean {
  if (!VALID_ID.test(id)) return false;
  if (isNativeApp()) return false;
  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.globalPrivacyControl === true || nav.doNotTrack === '1') return false;
  }
  return true;
}

/** A random id for this device's plays, made once. It is not linked to anything about the player. */
function clientId(): string {
  try {
    const old = localStorage.getItem(CLIENT_KEY);
    if (old && /^\d+\.\d+$/.test(old)) return old;
    const fresh = `${Math.floor(Math.random() * 2_000_000_000)}.${Math.floor(Date.now() / 1000)}`;
    localStorage.setItem(CLIENT_KEY, fresh);
    return fresh;
  } catch {
    return `${Math.floor(Math.random() * 2_000_000_000)}.${Math.floor(Date.now() / 1000)}`;
  }
}

/** Load Google's tag once, the first time it is needed. */
function start(): Gtag | null {
  const w = window as unknown as StatsWindow;
  if (started) return w.gtag ?? null;
  started = true;
  w.dataLayer = w.dataLayer || [];
  // gtag.js reads the arguments object itself, so this must push `arguments`, not an array
  // eslint-disable-next-line prefer-rest-params
  w.gtag = function gtag() { w.dataLayer!.push(arguments); } as Gtag;
  w.gtag('js', new Date());
  w.gtag('config', GA_MEASUREMENT_ID, {
    client_storage: 'none',
    client_id: clientId(),
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    // the address without its query, so nothing a page put in the address is sent
    page_location: `${location.origin}${location.pathname}`,
    page_referrer: '',
    app_version: VERSION,
    stage: STAGE || 'live',
    ...(STAGE ? { debug_mode: true } : {}),
  });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
  document.head.appendChild(s);
  return w.gtag;
}

/** Follow the player's Settings switch. Turning it on starts counting from the next event. */
export function setShareStats(on: boolean): void {
  shareStats = on;
  phSetOn(on);
  // PostHog starts as the game opens (page view, error tracking), not only at the first event (2.2)
  if (on && statsAvailable()) phStart(clientId());
}

/** A detailed play event for PostHog only (2.2, see playEvents.ts and ANALYTICS.md). Never throws. */
export function trackDetail(name: string, params: Params = {}, beacon = false): void {
  if (!shareStats || !statsAvailable()) return;
  phTrack(name, withArm(params), clientId(), beacon);
}

/** A crash the game's crash screen caught, to PostHog only. Never throws. */
export function trackError(error: unknown, extra: Params = {}): void {
  if (!shareStats || !statsAvailable()) return;
  phError(error, extra, clientId());
}

/** 2.6.17: every event from a player in the first-life split says which arm they are in (`mouse` or `random`). */
function withArm(params: Params): Params {
  const arm = currentArm();
  return arm ? { ...params, first_arm: arm } : params;
}

/** Send one event, if counting is on. Never throws. */
export function track(name: string, params0: Params = {}, beacon = false): void {
  if (!shareStats || !statsAvailable()) return;
  const params = withArm(params0);
  try {
    const gtag = start();
    gtag?.('event', name, { ...params, app_version: VERSION, stage: STAGE || 'live', ...(STAGE ? { debug_mode: true } : {}), ...(beacon ? { transport_type: 'beacon' } : {}) });
  } catch { /* counting must never break the game */ }
  // the same event, with the same fields, to PostHog (2.2); see posthog.ts
  phTrack(name, params, clientId(), beacon);
}

/** The ending in a few plain words, without the animal's name. */
function causeOf(run: RunState): string {
  const c = run.ended?.cause ?? '';
  const named = run.name ? c.split(run.name).join('').replace(/\s{2,}/g, ' ').trim() : c;
  return named.slice(0, 100);
}

/** A life begins. */
export function trackLifeStart(account: Account, run: RunState, traits: number): void {
  track('life_start', {
    species: run.species,
    life_number: account.lives + 1,
    first_life: account.lives === 0,
    mutations: traits,
    place: run.loc,
  });
  // 2.2.0: a life that carries its species' signature (how many players come back and pick it)
  const sig = SIGNATURE_OF[run.species];
  if (run.traits.includes(sig)) {
    track('signature_picked', { species: run.species, signature: sig, life_as: (account.livesAs?.[run.species] ?? 0) + 1 });
  }
}

/** 2.2.0: the first life as a species ended, so its signature is ready from the next one. */
export function trackSignatureUnlocked(species: SpeciesId, signature: string): void {
  track('signature_unlocked', { species, signature });
}

/** A life ends: how, after how many turns, and where. */
export function trackLifeEnd(run: RunState): void {
  if (!run.ended) return;
  track('life_end', {
    species: run.species,
    outcome: run.ended.type,
    cause: causeOf(run),
    turns: run.turnsTaken,
    place: run.loc,
  });
}

/** 2.6.14: what a player did on the end screen, and how many seconds after it showed. `action` is `again` (Live
 * again), `menu` (Main menu), `details` (opened the folded Experience sums) or `left` (the page was hidden or closed
 * there, sent by beacon). Most players who finished one life and stopped left from this screen (Dec 2026). */
export function trackSummaryAction(species: SpeciesId, outcome: string, action: 'again' | 'menu' | 'details' | 'left', seconds: number, lifeNumber: number): void {
  trackDetail('summary_action', {
    species,
    outcome,
    action,
    seconds: Math.round(seconds),
    life_number: lifeNumber,
    first_life: lifeNumber === 1,
  }, action === 'left');
}

/** A saved life is picked up again from the menu. */
export function trackLifeResume(run: RunState): void {
  track('life_resume', { species: run.species, turn: run.turnsTaken });
}

/** Where a player was when they left the game in the middle of a life. */
export function trackLeave(run: RunState, screen: string): void {
  track('life_leave', {
    species: run.species,
    turn: run.turnsTaken,
    place: run.loc,
    screen,
    threat: run.event?.kind === 'threat',
    hp: run.hp,
  }, true);
}

/**
 * Count where players stop: when the page is hidden or closed during a life that has not ended, send one
 * life_leave for that turn. Returns a function that stops watching.
 */
export function watchLeave(current: () => { run: RunState | null; screen: string }): () => void {
  let sentFor = '';
  const onHide = () => {
    if (document.visibilityState !== 'hidden') return;
    const { run, screen } = current();
    if (!run || run.ended) return;
    const key = `${run.species}:${run.name ?? ""}:${run.turnsTaken}`;
    if (key === sentFor) return;
    sentFor = key;
    trackLeave(run, screen);
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', onHide);
  return () => {
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', onHide);
  };
}

/** Forget this device's play id (used by Erase save). */
export function forgetStatsId(): void {
  try { localStorage.removeItem(CLIENT_KEY); } catch { /* nothing kept */ }
  forgetFirstLife();
  phForget();
}
