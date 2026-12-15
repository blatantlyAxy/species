import posthog from 'posthog-js/dist/module.slim.no-external';
import { STAGE } from './stage';
import { VERSION } from './version';

// Anonymous play counts with PostHog (2.2), next to Google Analytics. The same events GA4 gets (life_start,
// life_end, life_leave, life_resume, tour and unlock events), with the same fields, so both tools tell the same story.
// analytics.ts decides whether anything may be sent at all (the website only, the player's Settings switch, Global
// Privacy Control and Do Not Track); this file only forwards what it is handed.
//
// Kept small on purpose: the slim build with no outside scripts, so nothing else is ever downloaded from PostHog.
// No session recording, no click autocapture (a button can carry the animal's name), no surveys, no feature flags,
// no cookies or local storage of PostHog's own: the game's own random play id is passed in, as it is for GA4, so
// returning plays on one device count as one player. Page views and page leaves are sent, with the address cut down
// to the game's address without anything after it.

/** The Mayfly project's public key in PostHog (US region). It only lets the game send events, not read them. */
export const POSTHOG_KEY = 'phc_xXGzf9un5jQjGhUEZ93WsSKpTxvRPhBvfcWxdUEbTYh2';
export const POSTHOG_HOST = 'https://us.i.posthog.com';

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

/** Start PostHog once, the first time an event is sent. Returns false if it could not start. */
function start(distinctId: string): boolean {
  if (ready) return true;
  if (failed || !POSTHOG_KEY.startsWith('phc_')) return false;
  try {
    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      persistence: 'memory',
      bootstrap: { distinctID: distinctId, isIdentifiedID: false },
      person_profiles: 'identified_only',
      autocapture: false,
      capture_pageview: true,
      capture_pageleave: true,
      disable_session_recording: true,
      disable_surveys: true,
      advanced_disable_flags: true,
      capture_exceptions: false,
      capture_dead_clicks: false,
      enable_heatmaps: false,
      capture_performance: false,
      // addresses without their query or fragment, so nothing a page put in an address is sent; of the page that
      // linked to the game, only its site (reddit.com, itch.io) is kept
      before_send: (ev) => {
        if (!ev) return ev;
        for (const bag of [ev.properties, ev.$set_once, ev.$set]) if (bag) scrub(bag as Record<string, unknown>);
        return ev;
      },
    });
    posthog.register({ app_version: VERSION, stage: STAGE || 'live' });
    ready = true;
    return true;
  } catch {
    failed = true;
    return false;
  }
}

/** Send one event to PostHog. Never throws. `beacon` is for the page being closed. */
export function phTrack(name: string, params: Params, distinctId: string, beacon = false): void {
  try {
    if (!start(distinctId)) return;
    posthog.capture(name, { ...params, app_version: VERSION, stage: STAGE || 'live' }, beacon ? { transport: 'sendBeacon' } : undefined);
  } catch { /* counting must never break the game */ }
}

/** Follow the player's Settings switch while PostHog is running (it also stops page-leave events). */
export function phSetOn(on: boolean): void {
  if (!ready) return;
  try { if (on) posthog.opt_in_capturing(); else posthog.opt_out_capturing(); } catch { /* ignore */ }
}

/** Forget this device's play id in PostHog too (Erase save). */
export function phForget(): void {
  if (!ready) return;
  try { posthog.reset(); } catch { /* ignore */ }
}
