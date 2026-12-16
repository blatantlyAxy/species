import { StrictMode, useEffect, useRef, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import * as Phaser from 'phaser';
import { MeadowScene, TURN_COLOURS } from './MeadowScene';
import { STEPS_PER_TURN, TILES, TURN_DRAIN, eatPreview, seasonName, tileAt } from './rules';
import { store } from './store';
import { initSound } from '../../../src/ui/sound/audio';
import { SEASON_LEN } from '../../../src/engine';
import './styles.css';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

function Meadow() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host.current!,
      backgroundColor: '#14161f',
      pixelArt: true,
      scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
      scene: [MeadowScene],
      banner: false,
    });
    return () => game.destroy(true);
  }, []);
  return <div className="meadow" ref={host} aria-label="Meadow. Tap a tile to see the way there, tap it again to walk." />;
}

function Bar({ label, value, kind }: { label: string; value: number; kind: 'en' | 'food' }) {
  const low = value <= 25;
  return (
    <div className={`bar ${kind}${low ? ' low' : ''}`}>
      <span>{label}</span>
      <span className="track"><span className="fill" style={{ width: `${Math.max(0, value)}%` }} /></span>
      <span className="num">{Math.round(value)}</span>
    </div>
  );
}

function Panel() {
  useSyncExternalStore(store.subscribe, store.getVersion);
  const { s, plan, walking, note } = store;
  const here = TILES[tileAt(s, s.deer)];
  const food = eatPreview(s);
  const seasonTurn = (s.turn % SEASON_LEN) + 1;

  return (
    <section className="panel">
      <header className="when">
        <b>Turn {s.turn + 1}</b>
        <span>{seasonName(s.turn)}, turn {seasonTurn} of {SEASON_LEN}</span>
      </header>

      <Bar label="Energy" value={s.energy} kind="en" />
      <Bar label="Food" value={s.food} kind="food" />

      <div className="steps" aria-label={`${s.stepsLeft} of ${STEPS_PER_TURN} steps left this turn`}>
        <span>Steps this turn</span>
        <span className="pips">
          {Array.from({ length: STEPS_PER_TURN }, (_, i) => <i key={i} className={i < s.stepsLeft ? 'on' : ''} />)}
        </span>
      </div>

      <div className="plan" aria-live="polite">
        {plan ? (
          <>
            <p className="to">
              To {TILES[tileAt(s, plan.to)].name.toLowerCase()}: {plan.steps.length} {plan.steps.length === 1 ? 'step' : 'steps'},{' '}
              {plan.turnsCrossed === 0 ? 'this turn' : `${plan.turnsCrossed + 1} turns`}
            </p>
            <p className="cost">
              Energy {plan.energy} for the walk{plan.turnsCrossed ? `, plus ${TURN_DRAIN.energy} each turn that passes` : ''}.
              You arrive with {Math.max(0, plan.energyOnArrival)}.
              {plan.energyOnArrival < 0 && <b className="warn"> Not enough Energy to get there.</b>}
            </p>
            {plan.turnsCrossed > 0 && (
              <p className="key">
                <i style={{ background: hex(TURN_COLOURS[0]) }} />this turn
                <i style={{ background: hex(TURN_COLOURS[1]) }} />next turn
                {plan.turnsCrossed > 1 && <><i style={{ background: hex(TURN_COLOURS[2]) }} />later</>}
              </p>
            )}
          </>
        ) : (
          <p className="here">
            On {here.name.toLowerCase()}. {food.why ?? `Eating here gives Food +${food.food} for ${food.energy} Energy.`}
          </p>
        )}
        <p className={`note ${note.tone}`}>{note.text}</p>
      </div>

      <div className="actions">
        <button className="btn primary" disabled={!plan || walking} onClick={() => void store.walk()}>
          Walk there
        </button>
        <button className="btn" disabled={walking || !!food.why} onClick={() => void store.eat()}>
          Eat
        </button>
        <button className="btn" disabled={walking} onClick={() => void store.rest()}>
          Rest
        </button>
      </div>
      <footer>
        <button className="link" disabled={walking} onClick={() => void store.reset()}>Start over with a new deer</button>
        <span>Tile movement test for Mayfly 2.8.0. Nothing here is saved.</span>
      </footer>
    </section>
  );
}

function App() {
  useEffect(() => {
    initSound();
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ')) return;
      const dirs: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      if (dirs[e.key]) { e.preventDefault(); void store.nudge(...dirs[e.key]); }
      else if (e.key === 'Enter') void store.walk();
      else if (e.key === 'e' || e.key === 'E') void store.eat();
      else if (e.key === 'r' || e.key === 'R') void store.rest();
      else if (e.key === 'Escape') store.clearPlan();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <main className="shell">
      <Meadow />
      <Panel />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
