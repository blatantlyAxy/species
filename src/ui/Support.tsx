import { PixelHeading } from './pixel/PixelText';
import { Component, useState } from 'react';
import type { ReactNode } from 'react';
import { BUILD_DATE, FEEDBACK_EMAIL, FEEDBACK_SUBJECT, VERSION } from './version';
import { LOG_LIVES, clearLogs, formatLife, lifeTitle, logFileName, loggedLives } from './playLog';

export const RUN_STORAGE_KEY = 'species_run_v1';
export const ACCOUNT_STORAGE_KEY = 'species_account_v1';

async function copyText(text: string, fallbackEl?: HTMLTextAreaElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      if (fallbackEl) {
        fallbackEl.focus();
        fallbackEl.select();
        return document.execCommand('copy');
      }
    } catch { /* ignore */ }
    return false;
  }
}

function readStored(key: string): any {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

/** Crash report: error plus the run log. Only used on crashes. */
export function buildCrashReport(err: unknown): string {
  const e = err instanceof Error ? err : new Error(String(err));
  const run = readStored(RUN_STORAGE_KEY);
  const acc = readStored(ACCOUNT_STORAGE_KEY);
  const lines: string[] = [
    `Species crash report`,
    `Version ${VERSION} (build ${BUILD_DATE})`,
    `Time ${new Date().toISOString()}`,
    `Browser ${typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown'}`,
    '',
    `Error: ${e.message}`,
    (e.stack ?? '').split('\n').slice(0, 8).join('\n'),
    '',
  ];
  if (acc) lines.push(`Account: level ${acc.level}, ${acc.lives} lives`);
  if (run) {
    lines.push(
      `Run: ${run.species}, seed ${run.rng}, turn ${run.age}, at ${run.loc}`,
      `Vitals: hp ${run.hp}, satiety ${Math.round(run.satiety)}, energy ${Math.round(run.energy)}, safety ${Math.round(run.safety)}`,
      `Stats: ${JSON.stringify(run.stats)}`,
      `Event: ${run.event ? run.event.id : 'none'}`,
      '',
      'Run log (last 60 lines):',
      ...(run.history ?? []).slice(-60),
    );
  } else {
    lines.push('No run in progress.');
  }
  return lines.join('\n');
}

export function VersionFooter(p: { onFeedback: () => void }) {
  return (
    <div className="footer small dim">
      <span>Species v{VERSION} &middot; build {BUILD_DATE}</span>
      <button className="linkbtn" onClick={p.onFeedback}>Send feedback</button>
    </div>
  );
}

const CATEGORIES = ['Bug', 'Balance', 'Idea', 'Confusing', 'Other'] as const;

/**
 * Hand a life's log to the player's own share sheet (as a .txt file where the device can share files, else as text).
 * Returns 'fallback' where the device has no share sheet; the caller then saves the file and copies the text.
 */
export async function shareLog(text: string, fileName: string, title: string): Promise<'shared' | 'cancelled' | 'fallback'> {
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as any;
  try {
    if (typeof File !== 'undefined' && typeof nav.canShare === 'function' && typeof nav.share === 'function') {
      const file = new File([text], fileName, { type: 'text/plain' });
      if (nav.canShare({ files: [file] })) {
        await nav.share({ files: [file], title, text: title });
        return 'shared';
      }
    }
    if (typeof nav.share === 'function') {
      await nav.share({ title, text });
      return 'shared';
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return 'cancelled';
  }
  return 'fallback';
}

/** Save the text as a file through the browser's download. Best effort. */
function downloadText(text: string, fileName: string): boolean {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return true;
  } catch { return false; }
}

/** The "Send a life's log" part of the feedback screen. Nothing leaves the device unless the player presses Send log. */
function LogSender(p: { note: string; category: string }) {
  const [lives, setLives] = useState(() => loggedLives());
  const [pick, setPick] = useState(() => lives[0]?.id ?? '');
  const [status, setStatus] = useState('');
  const [mailHref, setMailHref] = useState('');
  const life = lives.find((l) => l.id === pick) ?? lives[0];
  const subject = `${FEEDBACK_SUBJECT} [Log]`;
  const text = () => (life ? formatLife(life, p.note ? `[${p.category}] ${p.note}` : '') : '');

  const send = async () => {
    if (!life) return;
    setMailHref('');
    const t = text();
    const res = await shareLog(t, logFileName(life), subject);
    if (res === 'shared') { setStatus('Sent to the app you picked. Thank you.'); return; }
    if (res === 'cancelled') { setStatus('Not sent.'); return; }
    const saved = downloadText(t, logFileName(life));
    const copied = await copyText(t);
    setStatus(
      saved && copied ? `Saved as ${logFileName(life)} and copied. Attach the file, or paste the log, into an email${FEEDBACK_EMAIL ? ` to ${FEEDBACK_EMAIL}` : ''}.`
        : copied ? `Copied. Paste the log into an email${FEEDBACK_EMAIL ? ` to ${FEEDBACK_EMAIL}` : ''}.`
          : saved ? `Saved as ${logFileName(life)}. Attach it to an email${FEEDBACK_EMAIL ? ` to ${FEEDBACK_EMAIL}` : ''}.`
            : 'Could not send or copy the log on this device.',
    );
    if (FEEDBACK_EMAIL) setMailHref(`mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent('My Species log is attached (or pasted below).\n\n')}`);
  };

  return (
    <div className="stack logsend" data-part="log">
      <div className="fbsub">Send a life's log</div>
      <p className="small dim">
        The game keeps a detailed log of your last {LOG_LIVES} lives on this device: every turn's choice, the dice rolls and odds,
        what happened and why, your meters, the game version, your settings and your browser type. It stays here unless you press Send log.
      </p>
      {lives.length === 0 ? (
        <p className="small dim">No lives logged yet. Logs start with lives played on v{VERSION} or later.</p>
      ) : (
        <>
          <div className="stack loglist" role="radiogroup" aria-label="Which life">
            {lives.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={l.id === life?.id}
                className={`btn chipbtn logpick ${l.id === life?.id ? 'on' : ''}`} onClick={() => { setPick(l.id); setStatus(''); setMailHref(''); }}>
                {lifeTitle(l)}
              </button>
            ))}
          </div>
          <button className="btn primary center" onClick={send}>Send log</button>
          <button className="btn center" onClick={async () => { setMailHref(''); setStatus((await copyText(text())) ? 'Log copied.' : 'Could not copy the log on this device.'); }}>
            Copy log
          </button>
          {status && <div className="small" style={{ color: 'var(--good)' }}>{status}</div>}
          {mailHref && <a className="btn center" href={mailHref}>Open email</a>}
          <button className="linkbtn small" onClick={() => { clearLogs(); setLives([]); setPick(''); setStatus('Logs cleared.'); setMailHref(''); }}>
            Clear logs
          </button>
        </>
      )}
      {lives.length === 0 && status && <div className="small" style={{ color: 'var(--good)' }}>{status}</div>}
    </div>
  );
}

export function Feedback(p: { context: string; onClose: () => void }) {
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('Idea');
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const body = `[${cat}] ${text.trim()}\n\n--\nSpecies v${VERSION} (build ${BUILD_DATE})\n${p.context}`;
  const mailto = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(`${FEEDBACK_SUBJECT} [${cat}]`)}&body=${encodeURIComponent(body)}`;
  const empty = text.trim().length === 0;
  return (
    <div className="screen pad stack">
      <PixelHeading text="Send feedback" />
      <p className="small dim">Tell us what you noticed. The version and where you are in the game are attached automatically.</p>
      <div className="row">
        {CATEGORIES.map((c) => (
          <button key={c} className={`btn chipbtn ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>
        ))}
      </div>
      <textarea
        className="fbtext" rows={6} value={text} onChange={(e) => setText(e.target.value)}
        placeholder="What happened? What did you expect? What did you feel?"
      />
      <div className="small dim">Attached: v{VERSION}, build {BUILD_DATE}. {p.context}</div>
      {FEEDBACK_EMAIL && (
        <a className={`btn primary center ${empty ? 'disabledlink' : ''}`} href={empty ? undefined : mailto} aria-disabled={empty}>
          Send by email
        </a>
      )}
      <button
        className={`btn ${FEEDBACK_EMAIL ? '' : 'primary'} center`} disabled={empty}
        onClick={async () => setStatus((await copyText(body)) ? 'Copied. Paste it wherever you were asked to send feedback.' : 'Could not copy automatically. Select the text above and copy it.')}
      >
        Copy feedback
      </button>
      {status && <div className="small" style={{ color: 'var(--good)' }}>{status}</div>}
      <LogSender note={text.trim()} category={cat} />
      <button className="btn center" onClick={p.onClose}>Back to the game</button>
    </div>
  );
}

export function CrashScreen(p: { error: unknown; onDiscardRun: () => void }) {
  const report = buildCrashReport(p.error);
  const [status, setStatus] = useState('');
  let areaRef: HTMLTextAreaElement | null = null;
  return (
    <div className="console">
      <div className="screen flash bad">
        <div className="flashtitle">Something broke</div>
        <p>Sorry about that. Your progress is saved on this device. Please copy the report below and send it along; it has what is needed to reproduce the problem.</p>
        <textarea className="fbtext" rows={8} readOnly value={report} ref={(el) => { areaRef = el; }} />
        <button className="btn primary center" onClick={async () => setStatus((await copyText(report, areaRef)) ? 'Copied.' : 'Select the text and copy it manually.')}>
          Copy crash report
        </button>
        {status && <div className="small" style={{ color: 'var(--good)' }}>{status}</div>}
        <button className="btn center" onClick={() => location.reload()}>Reload the game</button>
        <button className="btn center" onClick={p.onDiscardRun}>Abandon this life and reload</button>
      </div>
      <div className="footer small dim"><span>Species v{VERSION} &middot; build {BUILD_DATE}</span></div>
    </div>
  );
}

export class CrashBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) { return { error }; }
  componentDidMount() {
    window.addEventListener('error', this.onWin);
    window.addEventListener('unhandledrejection', this.onRej);
  }
  componentWillUnmount() {
    window.removeEventListener('error', this.onWin);
    window.removeEventListener('unhandledrejection', this.onRej);
  }
  onWin = (e: ErrorEvent) => this.setState({ error: e.error ?? new Error(e.message) });
  onRej = (e: PromiseRejectionEvent) => this.setState({ error: e.reason });
  discard = () => {
    try { localStorage.removeItem(RUN_STORAGE_KEY); } catch { /* ignore */ }
    location.reload();
  };
  render() {
    if (this.state.error) return <CrashScreen error={this.state.error} onDiscardRun={this.discard} />;
    return this.props.children;
  }
}
