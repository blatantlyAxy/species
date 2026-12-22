import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { foodState, goalDetail, meterAlerts, SPECIES } from '../engine';
import type { Action, MeterAlert, RunState, RunView } from '../engine';
import { Minimap } from './Minimap';
import { MeterIcon } from './pixel/Art';
import type { SpriteId } from './pixel/art';

// Pieces of the one-screen Play screen (v1.3): the Status button, the bars and map drawn over the scene,
// the sheets that hold the details, and the action dock.

/**
 * A report line for the turn's card, without the meter sums it ends with ("You eat well. Food +22, Energy -5."
 * becomes "You eat well."). The card's chips already show what the whole turn did to each meter, after time passing
 * and after meters stop at their limits, so the action's own sums there would disagree with them. The Log keeps them.
 */
export function cardLine(text: string): string {
  const words = text.replace(/\s*(?:(?:Health|Food|Hunger|Energy|Safety) [+-]\d+(?: \(full\))?(?:, |\.$))+$/, '').trim();
  return words || text;
}

/**
 * A panel that slides over the Play screen below the top bar. Esc and the close button shut it. Focus moves to
 * its close button when it opens and back to `opener` when it closes. Give each sheet its own `key`.
 */
export function Sheet(p: { title: string; panel: string; opener: HTMLElement | null; onClose: () => void; children: ReactNode }) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const { opener } = p;
  useEffect(() => {
    closeRef.current?.focus();
    return () => { if (opener?.isConnected) opener.focus(); };
  }, [opener]);
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} data-sheet={p.panel}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); p.onClose(); } }}>
      <div className="sheethead">
        <h2 id={titleId} className="sheettitle">{p.title}</h2>
        <button ref={closeRef} type="button" className="barbtn" aria-label={`Close ${p.title}`} onClick={p.onClose}>✕</button>
      </div>
      <div className="sheetbody">{p.children}</div>
    </div>
  );
}

/** The Status button in the top bar. It names the most urgent meter, or says all is well. */
export function StatusButton(p: { view: RunView; open: boolean; onToggle: () => void }) {
  const alerts = meterAlerts(p.view);
  const top: MeterAlert | undefined = alerts[0];
  const more = alerts.length - 1;
  const level = top?.level ?? 'ok';
  const spoken = alerts.length ? `Status: ${alerts.map((a) => a.label).join(', ')}` : 'Status: all meters fine';
  return (
    <button type="button" className={`statusbtn ${level}`} aria-haspopup="dialog" aria-expanded={p.open}
      aria-label={spoken} title={spoken} onClick={p.onToggle} data-panel="status">
      <span className="statusdot" aria-hidden="true">{top ? '!' : ''}</span>
      <span className="statuslabel">{top ? top.label : 'Status'}</span>
      {more > 0 && <span className="statusmore" aria-hidden="true">+{more}</span>}
    </button>
  );
}

/** Health, Food, Energy and Safety as thin bars on the ground strip of the scene (Energy and Safety since 2.1.0). */
export function SceneBars(p: { view: RunView }) {
  const { view } = p;
  const fs = foodState(view.satiety);
  const alerts = meterAlerts(view);
  const level = (m: 'energy' | 'safety') => alerts.find((a) => a.meter === m)?.level ?? 'ok';
  const levelText = (m: 'energy' | 'safety') => alerts.find((a) => a.meter === m)?.label.toLowerCase();
  return (
    <div className="scenebars" data-panel="scene-bars">
      <SceneBar cls="hp" label="Health" value={view.hp} max={view.maxHp} />
      <SceneBar cls={`food ${fs}`} label="Food" value={view.satiety} max={100}
        text={fs === 'fed' ? undefined : fs === 'hungry' ? 'hungry' : 'starving'} />
      {/* 2.1.0: Energy and Safety always in view too, amber under the warning line and red under the critical one (Adam's note) */}
      <SceneBar cls={`en ${level('energy')}`} label="Energy" value={Math.round(view.energy)} max={100} text={levelText('energy')} />
      <SceneBar cls={`safe ${level('safety')}`} label="Safety" value={Math.round(view.safety)} max={100} text={levelText('safety')} />
    </div>
  );
}

function SceneBar(p: { cls: string; label: string; value: number; max: number; text?: string }) {
  const pct = Math.max(0, Math.min(100, (p.value / p.max) * 100));
  const kind = p.cls.split(' ')[0];
  // the change floats up beside the number for a moment each time the bar moves (1.15), so a turn without a card
  // still shows what it did; since 1.16 the bar glides and a pale "ghost" shows what was lost before it drains
  const prev = useRef(p.value);
  const [bump, setBump] = useState<{ d: number; k: number } | null>(null);
  useEffect(() => {
    const d = Math.round(p.value - prev.current);
    prev.current = p.value;
    if (!d) return;
    setBump((b) => ({ d, k: (b?.k ?? 0) + 1 }));
    const t = setTimeout(() => setBump(null), 1400);
    return () => clearTimeout(t);
  }, [p.value]);
  return (
    <div className={`scenebar ${p.cls}`} role="meter" aria-label={p.label} aria-valuemin={0} aria-valuemax={p.max} aria-valuenow={p.value}
      aria-valuetext={`${p.value} of ${p.max}${p.text ? `, ${p.text}` : ''}`}>
      <span className="sblabel" aria-hidden="true">
        {(kind === 'hp' || kind === 'food') && <MeterIcon kind={kind} food={kind === 'food' ? foodState(p.value) : undefined} />}{p.label}
      </span>
      <span className="sbtrack" aria-hidden="true">
        <span className="sbghost" style={{ width: `${pct}%` }} />
        <span className={`sbfill ${bump ? (bump.d > 0 ? 'rise' : 'drop') : ''}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="sbnum" aria-hidden="true">{p.value}
        {bump && <span key={bump.k} className={`sbbump ${bump.d > 0 ? 'up' : 'down'}`}>{bump.d > 0 ? '+' : ''}{bump.d}</span>}
      </span>
    </div>
  );
}

/** A small copy of the map in the corner of the scene. Tapping it opens the full map. */
export function CornerMap(p: {
  view: RunView; emoji: string; alert: 'wary' | 'dangerous' | null; onOpen: () => void; pixel?: boolean; sprite?: SpriteId | null;
}) {
  const label = p.alert ? `Open the map. A neighbouring place is ${p.alert}.` : 'Open the map';
  return (
    <button type="button" className="cornermap" aria-label={label} title={label} onClick={p.onOpen}>
      <span className="cornermapart" aria-hidden="true">
        <Minimap map={p.view.map} emoji={p.emoji} canTravel={false} onTravel={() => {}} panel="cornermap" pixel={p.pixel} sprite={p.sprite} />
      </span>
      {p.alert && <span className={`tabdot ${p.alert}`} aria-hidden="true" />}
    </button>
  );
}

/** The bottom of the Play screen: a line for hints and notes, the Log button, and the actions (or the result's Continue). */
export function Dock(p: {
  head: ReactNode; onLog: () => void; actionsClass: string; children: ReactNode;
}) {
  return (
    <div className="dock">
      <div className="dockhead">
        <span className="dockhint" aria-live="polite">{p.head}</span>
        <button type="button" className="linkbtn logbtn" onClick={p.onLog}>Log</button>
      </div>
      {/* the actions make their own sounds, so they skip the tap click; Continue keeps it */}
      <div className={p.actionsClass} data-panel="actions" data-sfx={p.actionsClass.includes('hascard') ? undefined : 'off'}>
        {p.children}
      </div>
    </div>
  );
}

/** What the hint line says: the hint of the action whose ⓘ is pressed, or a pointer to the ⓘ buttons. */
export function hintLine(actions: Action[], about: string | null, threat: boolean): ReactNode {
  const a = actions.find((x) => x.id === about);
  if (a) {
    return (
      <>
        <b>{a.label}:</b> {a.hint}{a.disabled ? <span className="why"> {a.hint ? '· ' : ''}{a.disabled}</span> : null}
        {a.repeat && <> {a.repeat.hint}</>}
      </>
    );
  }
  if (threat || !actions.some((x) => x.hint)) return null;
  return <span className="dim">Tap ⓘ to see what an action does.</span>;
}

/**
 * The action buttons. On a calm turn each hint sits behind the action's ⓘ button and shows in the hint line;
 * during a threat every hint is on its button, because the odds are the choice. A greyed-out action always says why.
 */
export function ActionButtons(p: {
  actions: Action[]; threat: boolean; about: string | null; onAbout: (id: string | null) => void; onChoose: (a: Action) => void;
  /** 2.8.0 groundwork: the action of the thing tapped once on the tile scene, lit up. */
  picked?: string;
}) {
  return (
    <>
      {p.actions.map((a, i) => {
        const showHint = p.threat && !!a.hint;
        const hasInfo = !p.threat && !!a.hint;
        return (
          <div key={a.id} className={`dockcell ${hasInfo ? 'hasinfo' : ''}`} data-act={a.id}>
            <button className={`btn ${p.picked === a.id ? 'picked' : ''}`} disabled={!!a.disabled} onClick={() => p.onChoose(a)}>
              <span className="key">{i + 1}</span>{a.label}
              {(showHint || a.disabled) && (
                <span className="hint">{showHint ? a.hint : null}{a.disabled ? <span className="why"> {showHint ? '· ' : ''}{a.disabled}</span> : null}</span>
              )}
            </button>
            {hasInfo && (
              <button type="button" className="infobtn" aria-label={`About ${a.label}`} aria-pressed={p.about === a.id}
                onClick={() => p.onAbout(p.about === a.id ? null : a.id)}>ⓘ</button>
            )}
          </div>
        );
      })}
    </>
  );
}

const STEP_MARK = { done: '✓', now: '▶', later: '·' } as const;

/**
 * The Goal sheet (1.14): the whole goal, the stages on the way with what is done, and what is stopping you from
 * the next stage right now, read from the live game state. Opened by the goal pill in the top bar.
 */
export function GoalPanel(p: { run: RunState }) {
  const g = goalDetail(p.run);
  const def = SPECIES[p.run.species];
  return (
    <div className="goalpanel" data-panel="goal">
      <p className="goalwhole"><span aria-hidden="true">{def.emoji} </span>{g.goal}</p>
      {g.steps.length > 0 && (
        <ol className="goalsteps">
          {g.steps.map((s) => (
            <li key={s.label} className={s.state}>
              <span className="gmark" aria-hidden="true">{STEP_MARK[s.state]}</span>
              <span className="glabel">{s.label}{s.state === 'done' ? <span className="srhead"> (done)</span> : s.state === 'now' ? <span className="srhead"> (you are here)</span> : null}</span>
              {s.note && <span className="gnote">{s.note}</span>}
            </li>
          ))}
        </ol>
      )}
      {g.blockers.length > 0 && (
        <div className={`goalblock ${g.outOfReach ? 'lost' : ''}`}>
          <h3>{g.outOfReach ? 'Out of reach in this life' : 'What is stopping you now'}</h3>
          <ul>{g.blockers.map((b) => <li key={b}>{b}</li>)}</ul>
        </div>
      )}
      {g.next && (
        <div className="goalnext">
          <h3>{g.blockers.length ? 'Then' : 'Nothing is in the way'}</h3>
          <p>{g.next}</p>
        </div>
      )}
      {g.notes.length > 0 && <ul className="goalnotes">{g.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
    </div>
  );
}
