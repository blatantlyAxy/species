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
  // 2.6.0: a tigress's cubs and a wolf's pups, raised in a den
  if (y.den) {
    if (y.moment === 'weaned') return y.kind === 'cubs' ? `${word('cubs', n)} have learned to hunt. Soon they will go their own way.` : `${word('pups', n)} ran on their first hunt. They are wolves now.`;
    return y.kind === 'cubs' ? `${word('cubs', n)}, blind and small, in the den at ${y.place}.` : `${word('pups', n)}, deaf and blind, in the den at ${y.place}.`;
  }
  // 2.6.7: a male mouse or a jack fathers the litter, and she raises it
  if (y.sired) {
    // 2.6.10: a stag's hinds calve in spring
    if (y.kind === 'calves') return `Your hinds will have ${word('calves', n)} of yours in spring.`;
    return y.kind === 'leverets'
      ? `The jill will have ${word('leverets', n)} of yours, hidden in the grass near ${y.place}.`
      : `The female will raise ${word('pups', n)} of yours in her nest near ${y.place}.`;
  }
  if (y.moment === 'weaned') {
    if (y.kind === 'chicks') return `${word('chicks', n)} fledged and gone over the trees.`;
    // 2.6.10: a moose cow's calf, safe through its first spring
    if (y.kind === 'calves') return `${word('calves', n)} lived through ${n === 1 ? 'its' : 'their'} first spring, long-legged and strong.`;
    return y.kind === 'leverets'
      ? `${word('leverets', n)} weaned. They lope off into the meadow, quick and ready for the world.`
      : `${word('pups', n)} weaned, off to lives of their own.`;
  }
  switch (y.kind) {
    case 'pups': return `${word('pups', n)}, pink and blind, in the nest at ${y.place}.`;
    case 'leverets': return `${word('leverets', n)} hide in the grass at ${y.place}.`;
    case 'cubs': return `In the spring, your mate will raise ${word('cubs', n)} of yours, not far from ${y.place}.`;
    case 'eggs': return `About ${word('eggs', n)} sink into the river at ${y.place}. Next year they rise as mayflies.`;
    case 'chicks': return `${word('chicks', n)} call for food high up at ${y.place}.`;
    case 'calves': return n === 1 ? 'Next spring, a calf of yours will be born.' : 'Next spring, twin calves of yours will be born.';
  }
}

/** The young themselves: a row of little sprites, or for eggs a scatter of pale dots. */
export function YoungPics(p: { kind: YoungKind; count: number; px?: number; species?: SpeciesId }) {
  // 2.6.0: a wolf's pups are wolves, not mice
  const sprite = p.kind === 'pups' && p.species === 'wolf' ? 'wolf' : SPRITE[p.kind];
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
      <YoungPics kind={y.kind} count={y.count} species={y.species} />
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
  if (ys[0].sired) return `You fathered ${litters} of ${kind}, ${young} young in all.`;
  if (species === 'tiger' && !ys[0].den) return `You fathered ${litters} of cubs, ${young} young in all.`;
  if (ys[0].den) return `You raised ${litters} of ${kind}, ${young} young, and taught them to hunt.`;
  return `You raised ${litters}, ${young} young.`;
}

/** One line per litter for the end screen. */
function recordLine(y: YoungRecord): string {
  const where = `Turn ${y.turn}, ${y.place}`;
  if (y.kind === 'eggs') return `${where}: about ${word('eggs', y.born)} laid.`;
  if (y.den) return y.raised ? `${where}: ${word(y.kind, y.born)} born, ${y.raised} grew up to hunt.` : `${where}: ${word(y.kind, y.born)} born, not grown yet.`;
  if (y.sired) return `${where}: ${word(y.kind, y.born)} of yours, raised by ${y.kind === 'leverets' ? 'the jill' : 'their mother'}.`;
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
      {total > 0 && <YoungPics kind={kind} count={total} px={2} species={p.species} />}
      {p.young.length > 1 || kind === 'pups' || kind === 'leverets'
        ? <ul className="younglist">{p.young.map((y, i) => <li key={i}>{recordLine(y)}</li>)}</ul>
        : null}
    </div>
  );
}
