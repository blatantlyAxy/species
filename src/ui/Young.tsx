import type { SpeciesId, TurnReport, YoungKind, YoungRecord } from '../engine';
import { SpeciesSprite } from './pixel/Art';
import type { SpriteId } from './pixel/art';

// The young (1.14): a small card moment when they are born or weaned, and the whole family on the end screen.
// A tester's idea: seeing the litter makes a win feel earned, not just ticked off.

const SPRITE: Record<YoungKind, SpriteId | null> = { pups: 'mouse', leverets: 'hare', cubs: 'tiger', calves: 'moose', eggs: null, chicks: 'hawk' };
const ONE: Record<YoungKind, string> = { pups: 'pup', leverets: 'leveret', cubs: 'cub', eggs: 'egg', calves: 'calf', chicks: 'chick' };
const MANY: Record<YoungKind, string> = { pups: 'pups', leverets: 'leverets', cubs: 'cubs', eggs: 'eggs', calves: 'calves', chicks: 'chicks' };
const SHOWN_MAX = 6;

const word = (kind: YoungKind, n: number) => `${n.toLocaleString('en-GB')} ${n === 1 ? ONE[kind] : MANY[kind]}`;

/** One warm line for the card. */
export function youngLine(y: NonNullable<TurnReport['young']>): string {
  const n = y.count;
  if (y.moment === 'weaned') {
    if (y.kind === 'chicks') return `${word('chicks', n)} fledged. They step off the nest, open their wings and are gone over the trees.`;
    return y.kind === 'leverets'
      ? `${word('leverets', n)} weaned. They lope off into the meadow, quick and ready for the world.`
      : `${word('pups', n)} weaned. They scatter into the grass to start lives of their own.`;
  }
  switch (y.kind) {
    case 'pups': return `${word('pups', n)}, pink and blind, curled up together in the nest at ${y.place}.`;
    case 'leverets': return `${word('leverets', n)}, already furred and wide-eyed, tucked in the grass at ${y.place}.`;
    case 'cubs': return `In the spring, the tigress will raise ${word('cubs', n)} of yours, not far from ${y.place}.`;
    case 'eggs': return `About ${word('eggs', n)} sink into the river at ${y.place}. Next year they rise as mayflies.`;
    case 'chicks': return `${word('chicks', n)}, white and fluffy, calling for food in a nest of sticks high up at ${y.place}.`;
    case 'calves': return n === 1 ? 'Next spring, a calf of yours will be born.' : 'Next spring, twin calves of yours will be born.';
  }
}

/** The young themselves: a row of little sprites, or for eggs a scatter of pale dots. */
export function YoungPics(p: { kind: YoungKind; count: number; px?: number }) {
  const sprite = SPRITE[p.kind];
  if (!sprite) {
    return <span className="youngeggs" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <span key={i} className="egg" />)}</span>;
  }
  const shown = Math.min(p.count, SHOWN_MAX);
  return (
    <span className="youngpics" aria-hidden="true">
      {Array.from({ length: shown }, (_, i) => <SpeciesSprite key={i} id={sprite} px={p.px ?? 2} className="young" />)}
      {p.count > shown && <span className="youngmore">+{p.count - shown}</span>}
    </span>
  );
}

/** The card's moment: the young, and a line about them. */
export function YoungMoment(p: { young: NonNullable<TurnReport['young']> }) {
  const y = p.young;
  return (
    <div className={`youngmoment ${y.moment}`} data-panel="young">
      <YoungPics kind={y.kind} count={y.count} />
      <div className="youngline">{youngLine(y)}</div>
    </div>
  );
}

/** The end screen's one-line total, such as "You raised 3 litters, 11 young." */
export function youngSummary(species: SpeciesId, ys: YoungRecord[]): string {
  if (!ys.length) return '';
  const kind = ys[0].kind;
  if (kind === 'eggs') return `You laid about ${word('eggs', ys.reduce((a, y) => a + y.born, 0))} on the river.`;
  if (kind === 'calves') {
    const n = ys.reduce((a, y) => a + y.born, 0);
    return n === 1 ? 'Next spring, a calf of yours will be born.' : `Next spring, ${word('calves', n)} of yours will be born.`;
  }
  const raised = ys.filter((y) => (y.raised ?? 0) > 0);
  const young = raised.reduce((a, y) => a + (y.raised ?? 0), 0);
  if (!raised.length) {
    return `${ys.length === 1 ? 'A litter was' : `${ys.length} litters were`} born, but none grew up this time.`;
  }
  const litters = `${raised.length} ${raised.length === 1 ? 'litter' : 'litters'}`;
  if (species === 'tiger') return `You fathered ${litters} of cubs, ${young} young in all.`;
  return `You raised ${litters}, ${young} young.`;
}

/** One line per litter for the end screen. */
function recordLine(y: YoungRecord): string {
  const where = `Turn ${y.turn}, ${y.place}`;
  if (y.kind === 'eggs') return `${where}: about ${word('eggs', y.born)} laid.`;
  if (y.kind === 'calves' || y.kind === 'cubs') return `${where}: ${word(y.kind, y.born)}.`;
  if (y.raised === undefined) return `${where}: ${word(y.kind, y.born)} born, not weaned.`;
  if (y.raised === y.born) return `${where}: ${word(y.kind, y.born)} born, all weaned.`;
  return `${where}: ${word(y.kind, y.born)} born, ${y.raised} weaned.`;
}

/** The whole family, on the end screen. */
export function YoungFamily(p: { species: SpeciesId; young: YoungRecord[] }) {
  const total = p.young.reduce((a, y) => a + (y.raised ?? 0), 0);
  const kind = p.young[0].kind;
  return (
    <div className="card youngfamily" data-panel="young-family">
      <b>{youngSummary(p.species, p.young)}</b>
      {total > 0 && <YoungPics kind={kind} count={total} px={2} />}
      {p.young.length > 1 || kind === 'pups' || kind === 'leverets'
        ? <ul className="younglist">{p.young.map((y, i) => <li key={i}>{recordLine(y)}</li>)}</ul>
        : null}
    </div>
  );
}
