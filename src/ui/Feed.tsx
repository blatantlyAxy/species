import { useState } from 'react';
import { EVENTS, needsPlayer, sexOf, traitName } from '../engine';
import type { ActiveEvent, RunState } from '../engine';
import { cardLine } from './PlayParts';

// The turn feed (1.15): routine turns are a line each in a small log under the scene, not a card. Only a choice
// (a threat, a mate, a meal worth stopping for) or a real moment (a hurt, a birth, the end) gets a card. The first
// time an event happens its whole text shows; after that it is one line, and a tap on the line reads it again.

export interface FeedEntry {
  /** Unique in a life: the turn count it belongs to and its place in that turn. */
  key: string;
  /** turnsTaken of the run this line describes, so a playback or a held card can hide lines still to come. */
  step: number;
  /** The turn number shown before the line. */
  turn: number;
  kind: 'act' | 'event' | 'note' | 'sig';
  text: string;
  /** The whole text, when the line is short for it. A tap shows it. */
  full?: string;
  /** Meter changes, already worded: "Food +11 · Energy -9". */
  deltas?: string;
  tone?: 'good' | 'bad' | 'warn' | 'plain' | 'gold';
  /** An event met for the first time: shown whole, with a NEW mark. */
  isNew?: boolean;
}

/** The most lines a life keeps in memory for the feed; the screen shows only the last few. */
const KEEP = 40;
/** Lines on screen. */
export const FEED_LINES = 3;

/** "Food +11 · Energy -9" between two moments, skipping meters that did not move. */
function deltaText(a: { hp: number; satiety: number; energy: number }, b: { hp: number; satiety: number; energy: number }): string {
  const parts: string[] = [];
  const add = (name: string, d: number) => { if (d) parts.push(`${name} ${d > 0 ? '+' : ''}${d}`); };
  add('Health', Math.round(b.hp - a.hp));
  add('Food', Math.round(b.satiety - a.satiety));
  add('Energy', Math.round(b.energy - a.energy));
  return parts.join(' · ');
}

/** One line for an event already met: its name, and the one detail that changes each time (where a scent comes from). */
export function shortEvent(ev: ActiveEvent): string {
  const scent = / It carries the scent of (.+?) from (.+?)\.$/.exec(ev.text);
  if (scent) return `${ev.name}: ${scent[1]}, from ${scent[2]}.`;
  const tail = / (Your keen nose wakes you in time|You wake in time|You wake too late to run)\.$/.exec(ev.text);
  return tail ? `${ev.name}. ${tail[1]}.` : `${ev.name}.`;
}

/** Lines that only say time passed: the bars and the action's own line already carry that. */
const ROUTINE_NOTE = /^Food -\d+, Energy -\d+ over time\.$/;

/**
 * The feed lines one turn adds: what your action did, then what the new turn brought. An event that needs you
 * (a threat, a mate) gets no line: the event box under the scene shows it whole, as before.
 */
export function feedFor(after: RunState, seen: (id: string) => boolean): FeedEntry[] {
  const rep = after.report;
  if (!rep) return [];
  const step = after.turnsTaken;
  const out: FeedEntry[] = [];
  const k = (i: number) => `${step}.${i}`;
  // 2.3.1: a signature that worked gets its own gold line, so its log line is not also the action's or a note
  const sigName = (id: Parameters<typeof traitName>[0]) => traitName(id, sexOf(after));
  const sigNames = (rep.sigs ?? []).map((g) => `${sigName(g.id)}: `);
  const isSig = (l: string) => sigNames.some((n) => l.startsWith(n));
  const sigLines = (): FeedEntry[] => (rep.sigs ?? []).map((g, i) => ({
    key: k(50 + i), step, turn: rep.turn, kind: 'sig', tone: 'gold', text: `${sigName(g.id)}: ${g.lines.join(' ')}`,
  }));
  if (rep.turn > 0) {
    const first = rep.resolve.find((l) => !isSig(l)) ?? rep.resolve[0];
    let words = first !== undefined ? cardLine(first) : '';
    // 2.2.4: never name the action twice ("Gnaw roots and bark: Gnaw roots and bark: ...")
    const named = `${rep.action}: `.toLowerCase();
    if (words.toLowerCase().startsWith(named)) words = words.slice(named.length).replace(/^./, (c) => c.toUpperCase());
    const tone = rep.threat ? (rep.threat.outcome === 'safe' ? 'good' : 'bad') : rep.afterAction.hp < rep.before.hp ? 'bad' : 'plain';
    out.push({
      key: k(0), step, turn: rep.turn, kind: 'act',
      text: words ? `${rep.action}: ${words}` : rep.action,
      full: rep.resolve.length > 1 || (first && first !== words) ? rep.resolve.join(' ') : undefined,
      deltas: deltaText(rep.before, rep.afterAction) || undefined,
      tone,
    });
    out.push(...sigLines());
  }
  if (after.ended) return out;
  const nextTurn = rep.turn + 1;
  rep.arrival.forEach((line, i) => {
    if (ROUTINE_NOTE.test(line) || isSig(line)) return;
    const bad = /-\d+ Health|Health -\d+|You die|[Oo]ut of Energy|nearly gone/.test(line);
    const warn = !bad && /low|Rest soon|Rest now|starving|hungry/i.test(line);
    const firstSentence = /^.+?[.!?](?= |$)/.exec(line)?.[0] ?? line;
    const short = line.length > 70 && firstSentence.length < line.length;
    out.push({
      key: k(10 + i), step, turn: nextTurn, kind: 'note', text: short ? firstSentence : line, full: short ? line : undefined,
      tone: bad ? 'bad' : warn ? 'warn' : 'plain',
    });
  });
  const ev = after.event;
  // 2.2.0: a small find already has its line ("A small find. Food +8."), so it gets no second, title-case line
  const snack = ev && EVENTS.find((e) => e.id === ev.id)?.effect === 'snack';
  if (snack) {
    const line = out.find((e) => e.kind === 'note' && e.text.startsWith('A small find'));
    if (line) { line.tone = 'good'; line.full = `${ev!.text} ${line.text}`; }
  }
  if (ev && !snack && ev.kind !== 'quiet' && !needsPlayer(ev)) { // a quiet turn adds nothing to read
    const isNew = !seen(ev.id);
    out.push({
      key: k(99), step, turn: nextTurn, kind: 'event',
      text: isNew ? ev.name : shortEvent(ev), full: ev.text, isNew,
      tone: ev.kind === 'windfall' ? 'good' : ev.kind === 'weather' || ev.kind === 'hazard' ? 'warn' : 'plain',
    });
  }
  return out;
}

/** Add a turn's lines, keeping the last KEEP. */
export function pushFeed(feed: FeedEntry[], add: FeedEntry[]): FeedEntry[] {
  if (!add.length) return feed;
  const keys = new Set(feed.map((e) => e.key));
  const next = [...feed, ...add.filter((e) => !keys.has(e.key))];
  return next.length > KEEP ? next.slice(next.length - KEEP) : next;
}

/** The events a run met on its way from one state to the next, with their text as it read. */
export function eventsMet(states: RunState[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const s of states) if (s.event && !out[s.event.id]) out[s.event.id] = s.event.text;
  return out;
}

/** The small log under the scene: the last few lines, newest at the bottom and brightest. */
export function TurnFeed(p: { entries: FeedEntry[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const shown = p.entries.slice(-FEED_LINES);
  if (!shown.length) return null;
  return (
    <div className="feed" data-panel="feed" role="log" aria-live="polite" aria-label="What just happened">
      {shown.map((e, i) => {
        const age = shown.length - 1 - i; // 0 = newest
        const expanded = e.isNew || open === e.key;
        const body = (
          <>
            <span className="feedturn">T{e.turn}</span>
            {e.isNew && <span className="newtag">NEW</span>}
            <span className="feedtext">{expanded && e.kind === 'event' ? <><b>{e.text}</b> {e.full}</> : expanded && e.full ? e.full : e.text}</span>
            {e.deltas && <span className="feeddelta">{e.deltas}</span>}
          </>
        );
        const cls = `feedline ${e.kind} tone-${e.tone ?? 'plain'} age${Math.min(age, 2)} ${expanded ? 'open' : ''}`;
        return e.full && !e.isNew ? (
          <button key={e.key} type="button" className={cls} aria-expanded={expanded} title={expanded ? undefined : 'Tap to read it all'}
            onClick={() => setOpen(open === e.key ? null : e.key)}>{body}</button>
        ) : (
          <div key={e.key} className={cls}>{body}</div>
        );
      })}
    </div>
  );
}

/** Every event met so far, with its text as it first read, in the game's own order. Lives in the Turn log sheet. */
export function FieldGuide(p: { seen: Record<string, string> }) {
  const met = EVENTS.filter((e) => p.seen[e.id]);
  const total = new Set(EVENTS.map((e) => e.id)).size;
  return (
    <details className="fieldguide" data-panel="field-guide">
      <summary>Field guide: {met.length} of {total} events met</summary>
      {met.length === 0 ? <div className="small dim">Nothing yet. Each event you meet is kept here.</div> : met.map((e) => (
        <div key={e.id} className="fgrow"><b>{e.name}.</b> {p.seen[e.id]}</div>
      ))}
    </details>
  );
}
