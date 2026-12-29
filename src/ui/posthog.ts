import posthog from 'posthog-js/dist/module.slim.no-external';
// the two parts of PostHog's error tracking, taken alone so the rest of the full bundle stays out
import { platformName } from './native';
import { STAGE } from './stage';
import { VERSION } from './version';

// Anonymous play counts with PostHog (2.2), next to Google Analytics. The same events GA4 gets (life_start,
// life_end, life_leave, life_resume, tour and unlock events), with the same fields, so both tools tell the same story.
// analytics.ts decides whether anything may be sent at all (the website only, the player's Settings switch, Global
// Privacy Control and Do Not Track); this file only forwards what it is handed.
//
// Kept small on purpose: the slim build with no outside scripts, so nothing else is ever downloaded from PostHog.
// Errors (2.2): uncaught errors, failed promises and crashes the game's crash screen catches are sent as PostHog
// exceptions, each with the game state of that moment (species, turn, place, meters) so it can be traced.
// No session recording, no click autocapture (a button can carry the animal's name), no surveys, no feature flags,
// no cookies or local storage of PostHog's own: the game's own random play id is passed in, as it is for GA4, so
// returning plays on one device count as one player. Page views and page leaves are sent, with the address cut down
// to the game's address without anything after it.

/** The Mayfly project's public key in PostHog (US region). It only lets the game send events, not read them. */
export const POSTHOG_KEY = 'phc_xXGzf9un5jQjGhUEZ93WsSKpTxvRPhBvfcWxdUEbTYh2';
export const POSTHOG_HOST = 'https://us.i.posthog.com';

/** 2.8.0: the game's own copy of that address. The Worker passes /m/ through to PostHog, so ad blockers that
 *  hide posthog.com (uBlock, Brave) no longer hide players. On the game's own site it is the same site; on itch and
 *  in the store apps it is the Worker of the same copy (dev, test or live). */
export function proxyHost(loc: { protocol: string; hostname: string; origin: string } | undefined = typeof location === 'undefined' ? undefined : location, stage: string = STAGE): string {
  if (loc && loc.protocol === 'https:' && /^species(-dev|-test)?\.startswithakshay\.workers\.dev$/.test(loc.hostname)) return `${loc.origin}/m`;
  return `https://species${stage ? '-' + stage : ''}.startswithakshay.workers.dev/m`;
}

type Params = Record<string, string | number | boolean | undefined>;

let ready = false;
let failed = false;

function cleanUrl(u: unknown): unknown {
  if (typeof u !== 'string') return u;
  try { const x = new URL(u); return `${x.origin}${x.pathname}`; } catch { return u; }
}

/** Cut every address in an event down to site and path, and drop full referrer addresses. */
function scrub(bag: Record<string, unknown>): void {
  for (const k of Object.keys(bag)) {
    const low = k.toLowerCase();
    if (low.includes('referrer')) delete bag[k];
    else if (low.endsWith('url')) bag[k] = cleanUrl(bag[k]);
  }
}

/** Calls made while the error-tracking code is still loading, run once PostHog has started. */
const waiting: Array<() => void> = [];
let loading = false;

/** Run `fn` now if PostHog is running, or once it has started. */
function whenReady(fn: () => void): void {
  if (ready) { try { fn(); } catch { /* ignore */ } return; }
  if (waiting.length < 200) waiting.push(fn);
}

/**
 * Start PostHog once, the first time an event is sent. Returns false if it may not run here. The error-tracking
 * code (the minified ErrorTracking bundle) loads first, as a separate import: loading it at the top breaks the
 * node test scripts, which have no `location`.
 */
function start(distinctId: string): boolean {
  if (ready || loading) return true;
  if (failed || !POSTHOG_KEY.startsWith('phc_')) return false;
  // the test scripts run the game in jsdom: no PostHog there (its timers would keep a test from ever finishing)
  if (typeof navigator === 'undefined' || /jsdom|Node\.js/i.test(navigator.userAgent)) return false;
  loading = true;
  import('posthog-js/dist/extension-bundles')
    .then(({ ErrorTrackingExtensions }) => ErrorTrackingExtensions, () => undefined)
    .then((ext) => {
      loading = false;
      if (!init(distinctId, ext)) { waiting.length = 0; return; }
      for (const fn of waiting.splice(0)) { try { fn(); } catch { /* ignore */ } }
    });
  return true;
}

/** posthog.init with the game's settings. Without `ext` (it failed to load), events still go, errors don't. */
function init(distinctId: string, ext: unknown): boolean {
  try {
    posthog.init(POSTHOG_KEY, {
      api_host: proxyHost(),
      ui_host: 'https://us.posthog.com',
      persistence: 'memory',
      bootstrap: { distinctID: distinctId, isIdentifiedID: false },
      person_profiles: 'identified_only',
      autocapture: false,
      capture_pageview: true,
      capture_pageleave: true,
      disable_session_recording: true,
      disable_surveys: true,
      advanced_disable_flags: true,
      capture_exceptions: { capture_unhandled_errors: true, capture_unhandled_rejections: true, capture_console_errors: false },
      ...(ext ? { __extensionClasses: ext as never } : {}),
      capture_dead_clicks: false,
      enable_heatmaps: false,
      capture_performance: false,
      // a 30-turn repeat sends about 35 events at once; the default burst limit (100) would drop a few long ones
      rate_limiting: { events_per_second: 20, events_burst_limit: 300 },
      // addresses without their query or fragment, so nothing a page put in an address is sent; of the page that
      // linked to the game, only its site (reddit.com, itch.io) is kept
      before_send: (ev) => {
        if (!ev) return ev;
        for (const bag of [ev.properties, ev.$set_once, ev.$set]) if (bag) scrub(bag as Record<string, unknown>);
        return ev;
      },
    });
    posthog.register({ app_version: VERSION, stage: STAGE || 'live', platform: platformName() });
    ready = true;
    return true;
  } catch {
    failed = true;
    return false;
  }
}

/** Start PostHog now (the page view and error tracking begin here), if it may run. */
export function phStart(distinctId: string): void {
  try { start(distinctId); } catch { /* ignore */ }
}

// free roam's own (2.10.4): mode, sex, day, time, season and its meters
const STATE_KEYS = ['species', 'turn', 'place', 'hp', 'food', 'energy', 'safety', 'threat_up', 'mode', 'sex', 'day', 'time', 'season', 'health', 'water'];

/** The game state every later event carries (errors included), or none between lives. */
export function phContext(state: Params | null): void {
  if (!ready && !loading) return;
  whenReady(() => {
    if (state) posthog.register(Object.fromEntries(Object.entries(state).filter(([, v]) => v !== undefined)));
    else for (const k of STATE_KEYS) posthog.unregister(k);
  });
}

let errorsSent = 0;

function sendError(error: unknown, extra: Params): void {
  // a broken loop must not flood PostHog: at most 20 errors a page load
  if (++errorsSent > 20) return;
  try { posthog.captureException(error, { ...extra, app_version: VERSION, stage: STAGE || 'live' }); } catch { /* ignore */ }
}

/** Send a caught error (the crash screen) with where in the game it happened. */
export function phError(error: unknown, extra: Params, distinctId: string): void {
  try {
    if (!start(distinctId)) return;
    whenReady(() => sendError(error, extra));
  } catch { /* ignore */ }
}

/** Send one event to PostHog. Never throws. `beacon` is for the page being closed. */
export function phTrack(name: string, params: Params, distinctId: string, beacon = false): void {
  // the dev copy's test hook: a test can read what would be sent, as the cloud tests can't reach PostHog
  if (STAGE === 'dev') { const log = (globalThis as { __phLog?: { name: string; params: Params }[] }).__phLog; if (log) log.push({ name, params }); }
  try {
    if (!start(distinctId)) return;
    whenReady(() => posthog.capture(name, { ...params, app_version: VERSION, stage: STAGE || 'live' }, beacon ? { transport: 'sendBeacon' } : undefined));
  } catch { /* counting must never break the game */ }
}

/** Follow the player's Settings switch while PostHog is running (it also stops page-leave events). */
export function phSetOn(on: boolean): void {
  if (!ready && !loading) return;
  whenReady(() => { if (on) posthog.opt_in_capturing(); else posthog.opt_out_capturing(); });
}

/** Forget this device's play id in PostHog too (Erase save). */
export function phForget(): void {
  if (!ready && !loading) return;
  whenReady(() => posthog.reset());
}
