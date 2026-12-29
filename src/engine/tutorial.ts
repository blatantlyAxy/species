import { meterAlerts } from './alerts';
import { LOCATIONS, SEASON_LEN } from './data';
import { stageOf } from './run';
import { stepTravel } from './stepTravel';
import type { Coaching, RunState, RunView, SpeciesId, TipId } from './types';

// First-time tips and first-death coaching. Pure rules, no UI. Wording is a draft in the narrator-as-the-animal
// voice (first person, short sentences); the language pass will finalise it.

/** Tips in the order they are offered when more than one is eligible at once. */
const ORDER: TipId[] = ['first_turn', 'meter_low', 'predator', 'flashcard', 'nest', 'feed', 'travel', 'hurt', 'season', 'shortcut'];

export interface TipContext {
  /** The run as the panels show it (the previous turn while a flashcard is up). */
  run: RunState;
  view: RunView;
  /** True while the flashcard is showing the result of the player's action. */
  cardUp: boolean;
}

/** Which tips are triggered right now, in offer order. The caller drops the ones already seen. */
export function triggeredTips(c: TipContext): TipId[] {
  const { run, view } = c;
  if (c.cardUp) return ['flashcard'];
  const rep = run.report;
  const out: TipId[] = [];
  const has = (t: TipId) => out.push(t);
  if (run.turnsTaken === 0 && !run.ended) has('first_turn');
  // the first calm result, which shows as a line in the log under the scene instead of a card (1.15)
  // 2.8.0: the board build shows rather than tells, so the feed and shortcut tips are cut there (his call, Dec 22)
  if (!stepTravel() && !run.ended && rep && rep.turn > 0 && !rep.threat && rep.afterArrival.hp >= rep.before.hp && !rep.young) has('feed');
  if (!run.ended && meterAlerts(view).some((a) => a.meter !== 'safety')) has('meter_low');
  if (!run.ended && run.event?.kind === 'threat' && run.event.pred) has('predator');
  if (!run.ended && rep && rep.turn > 0 && (stepTravel() ? /^(Travel|Walk|Fly|Lead the herd|Follow the herd)/ : /^(Travel|Lead the herd|Follow the herd)/).test(rep.action)) has('travel');
  if (!run.ended && rep && rep.turn > 0 && rep.afterArrival.hp < rep.before.hp) has('hurt');
  if (!run.ended && run.age > 0 && (run.age + run.startOffset) % SEASON_LEN === 0) has('season');
  if (!stepTravel() && !run.ended && run.turnsTaken > 0 && view.actions.some((a) => a.repeat)) has('shortcut');
  // the mouse's one rule that is easy to miss: a grown mouse with no litter yet learns that nests need cover
  if (!run.ended && run.species === 'mouse' && stageOf(run) !== 'juvenile' && !run.nest && run.litters < 2 && run.event?.kind !== 'threat') has('nest');
  return ORDER.filter((t) => out.includes(t));
}

const THREAT_OPTIONS: Record<SpeciesId, string> = {
  mouse: 'hide, bolt, or gamble',
  deer: 'hide, bolt, stand and fight, or warn the herd',
  wolf: 'stand my ground, back down or slip away',
  hare: 'lie flat, sprint away, or gamble',
  moose: 'stand still, crash away, kick out, or swim the river where there is one',
  tiger: 'stand my ground, give way or slip away',
  mayfly: 'settle on a reed or lift away',
  dormouse: 'freeze, scurry up a tree, or gamble',
  hawk: 'take to the air, strike with my talons or give way',
};

export function tipText(id: TipId, c: TipContext): string {
  const { run, view } = c;
  switch (id) {
    case 'first_turn':
      return 'Food, Energy and Safety drop over time. Status warns me when one runs low.';
    case 'meter_low':
      return 'I am running low. Eat or rest before it gets worse.';
    case 'predator':
      // 2.8.0 board (his note: show, not tell): say what to do; the buttons already show the choices and their odds
      if (stepTravel()) return run.species === 'mayfly' ? 'Something is watching me. Pick a way out.' : 'Something is watching me. Pick a way out, or tap a food twice to keep eating.';
      return `Something is watching me. I can ${THREAT_OPTIONS[run.species]}. ${run.showOdds ? 'Each choice shows its odds.' : 'Each choice tests a stat.'}`;
    case 'flashcard':
      return 'This is what just happened. Tap to go on.';
    case 'feed':
      return 'Small things go in the log. A card stops me only to choose, or when I am hurt.';
    case 'travel':
      // the board build: a place is a board you walk, and the place next door shows up near its edge
      if (stepTravel()) return 'Walk to an edge, then tap the place next door twice to cross into it.';
      return view.tier >= 1
        ? 'Each place has its own food and cover. The map shows what is nearby.'
        : 'Each place has its own food and cover. For now I can only see where I stand.';
    case 'hurt':
      // on the board my own spot is the eat menu, so the tip names the button (2.8.0)
      return stepTravel() ? 'That cost me Health. Tap Rest to heal.' : 'That cost me Health. Tap me to rest, and I will heal.';
    case 'season':
      return 'The season changed. Food and cold change with it.';
    case 'nest': {
      const here = LOCATIONS[run.loc];
      if (here.cover >= 2) return `I am mature, and can mate. ${here.name} has cover.`;
      const near = here.adj.filter((id) => LOCATIONS[id].cover >= 2).map((id) => LOCATIONS[id].name);
      return 'I am mature, and can mate. Cover needed. ' +
        (near.length ? `Nearest cover in ${near[0]}.` : stepTravel() ? 'World shows where to find it.' : 'The map shows where to find it.');
    }
    case 'shortcut':
    {
      // the actions that repeat are the ones on screen, named as the buttons name them
      // 2.8.0 board: the last food is on the eat menu, not a button of its own, so it is named as a food you pick
      const names = stepTravel()
        ? [...(view.actions.some((a) => a.id === 'eat_again' && a.repeat) ? ['A food you pick'] : []), ...view.actions.filter((a) => a.repeat && a.id !== 'nurse_all' && a.id !== 'eat_again').map((a) => a.label)]
        : view.actions.filter((a) => a.repeat && a.id !== 'nurse_all').map((a) => a.label);
      const all = view.actions.find((a) => a.id === 'nurse_all');
      const which = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? 'Rest';
      const allName = all ? all.label.replace(/ \(.*\)$/, '') : '';
      return `${which} keep${names.length > 1 ? '' : 's'} going repeatedly. ` +
        (all ? (run.species === 'hawk' ? `${allName} keeps feeding until the chicks fledge. ` : `${allName} keeps nursing until the young are weaned. `) : '') +
        'They stop when I am threatened, requested to mate, or if I am sick or hungry.';
    }
  }
}

// ---- first-death coaching ----

type Kind = 'hawk' | 'fox' | 'wolf' | 'starved' | 'cold' | 'sick' | 'kick' | 'packmate' | 'other';

function deathKind(run: RunState): Kind {
  const end = run.ended;
  if (!end || end.type !== 'death') return 'other';
  if (end.killedBy === 'hawk' || end.killedBy === 'fox' || end.killedBy === 'wolf') return end.killedBy;
  const c = end.cause.toLowerCase();
  if (c.includes('starv')) return 'starved';
  if (c.includes('froze')) return 'cold';
  if (c.includes('sickness')) return 'sick';
  if (c.includes('deer')) return 'kick';
  if (c.includes('pack-mate') || c.includes('strange wolf')) return 'packmate';
  return 'other';
}

const COACH: Record<Kind, Coaching> = {
  hawk: {
    ended: 'A hawk caught me.',
    suggestion: 'Hawks hunt open ground and shy from thick cover. Next time I will stay near cover, and hide when its shadow falls.',
    spend: 'Senses help me hide, and Mobility helps me bolt.',
  },
  fox: {
    ended: 'A fox caught me.',
    suggestion: 'A fox stalks, then pounces. Thick cover helps me hide, and I will keep some Energy in reserve so I can still bolt.',
    spend: 'Senses help me hide, and Mobility helps me bolt.',
  },
  wolf: {
    ended: 'The wolves caught me.',
    suggestion: 'I cannot beat a wolf pack head on. Next time I will hide in cover, or bolt early while I still have Energy.',
    spend: 'Mobility helps me outrun them, and Senses help me spot them first.',
  },
  starved: {
    ended: 'I starved.',
    suggestion: 'I will eat before my Food runs low, and move to a richer place when the food runs thin. Clover Field is the best.',
    spend: 'Strength, Stamina and Intelligence make me hungrier, so I will keep those low.',
  },
  cold: {
    ended: 'The cold killed me.',
    suggestion: 'Winter is hard outside sheltered ground. Next time I will reach the Sheltered Glen before the cold sets in, and keep off Windy Ridge.',
    spend: 'Health helps me last longer, and the Thick Coat mutation shrugs the cold off.',
  },
  sick: {
    ended: 'Sickness killed me.',
    suggestion: 'Sickness strikes in summer and autumn. I will keep my Health up, and eat and rest so I can take a hit.',
    spend: 'More Health helps me shake sickness off.',
  },
  kick: {
    ended: 'A deer kicked me dead.',
    suggestion: 'A failed hunt can end in a kick. Next time I will rest to heal first, and take the small prey when my Health is low.',
    spend: 'Strength and Mobility make a hunt more likely to land.',
  },
  packmate: {
    ended: 'A strange wolf beat me.',
    suggestion: 'When a strange wolf blocks my path and my Health is low, I will give way. I will fight only when I am strong and well.',
    spend: 'Strength decides a fight.',
  },
  other: {
    ended: 'My life ended.',
    suggestion: 'I will watch my meters and take the safer choice when a threat shows up.',
    spend: 'Health, Senses and Mobility are good places to start.',
  },
};

export function coachingFor(run: RunState): Coaching {
  return COACH[deathKind(run)];
}

