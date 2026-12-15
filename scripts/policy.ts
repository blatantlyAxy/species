import { LOCATIONS, getActions, getView } from '../src/engine';
import type { RunState } from '../src/engine';

/**
 * How the bot picks food (2.1.0). "staple" eats the everyday food wherever there is one, as Forage did in 1.18;
 * "smart" reads the weather, the place and its own condition and picks the best trade.
 */
export const FOOD_POLICY: 'staple' | 'smart' = process.env.POLICY === 'smart' ? 'smart' : 'staple';

const BURROW_MARGIN = Number(process.env.T_MARGIN ?? 8);

const EXPOSURE_COST = { low: -4, normal: 0, high: 6 } as const;

/** The food the bot would eat now, or null when the menu has nothing it can eat. */
export function pickFood(run: RunState, prefer: string[] = []): { id: string; target: string } | null {
  const eat = getActions(run).find((a) => a.id === 'eat');
  const ok = (eat?.foods ?? []).filter((o) => !o.disabled);
  if (!ok.length) return null;
  for (const id of prefer) if (ok.some((o) => o.id === id)) return { id: 'eat', target: id };
  if (FOOD_POLICY === 'staple') {
    const staple = ok.find((o) => o.kind === 'staple') ?? ok.find((o) => o.kind !== 'rich') ?? ok[0];
    return { id: 'eat', target: staple.id };
  }
  const hurt = run.hp <= 4;
  const score = (o: (typeof ok)[number]) => {
    const p = (o.odds ?? (o.kind === 'staple' || o.kind === 'poor' || o.kind === 'safe' || o.kind === 'special' ? 100 : 100)) / 100;
    const odds = o.odds !== undefined ? o.odds / 100 : 1;
    void p;
    return o.food * odds - o.energy * 0.8 - EXPOSURE_COST[o.exposure] * (hurt ? 2 : 1) - (run.safety < 50 && o.exposure === 'high' ? 8 : 0);
  };
  const best = ok.slice().sort((x, y) => score(y) - score(x))[0];
  return { id: 'eat', target: best.id };
}

export function pickForTrace(run: RunState): { id: string; target?: string } {
  const view = getView(run);
  const acts = getActions(run).filter((a) => !a.disabled);
  const ev = run.event;
  // 2.1.0: the old one-button eats are foods on the menu now. The staple bot eats each animal's everyday food:
  // a wolf tests the herd, a hawk dives on voles. The smart bot picks the best trade on the menu.
  const OLD: Record<string, string[]> = {
    forage: [], hunt_small: ['voles_w', 'pounce_t', 'dive', 'wf_voles', 'perch'], hunt_deer: ['test_herd'], stalk: ['stalk_deer'], stoop: ['stoop_hare'],
  };
  const foodFor = (id: string) => {
    if (FOOD_POLICY === 'smart' || id === 'forage') return pickFood(run);
    const f = OLD[id].length ? pickFood(run, OLD[id]) : null;
    return f && OLD[id].includes(f.target) ? f : null;
  };
  const has = (id: string): any => (id in OLD ? foodFor(id) : acts.find((a) => a.id === id));
  const choose = (id: string) => (id in OLD ? foodFor(id)! : { id });

  if (ev && ev.kind === 'threat') {
    // 2.2.0: with a signature carried the bot plays to it (lives without one are untouched, so the snapshot holds)
    const carries = (t: string) => (run.traits as string[]).includes(t);
    const chance = (id: string) => {
      const h = getActions({ ...run, showOdds: true }).find((x) => x.id === id && !x.disabled)?.hint ?? '';
      const m = /\((\d+)%\)/.exec(h);
      return m ? Number(m[1]) : -1;
    };
    // a burrow is worth about one hit dodged, so a mouse with Burrow Dash bolts when the odds are close
    if (run.species === 'mouse' && carries('burrow_dash') && view.energy > 30 && chance('bolt') >= chance('hide') - BURROW_MARGIN) return { id: 'bolt' };
    // a hawk with Razor Talons fights a rival or crows when the fight is the better roll
    if (run.species === 'hawk' && carries('razor_talons') && run.hp > 3 && (ev.pred === 'rival_hawk' || ev.pred === 'crows')
      && chance('fight') >= chance('bolt')) return { id: 'fight' };
    if (run.species === 'mouse') return has('hide') ? { id: 'hide' } : { id: acts[0].id };
    if (run.species === 'deer') return has('warn') ? { id: 'warn' } : { id: acts[0].id };
    if (run.species === 'hare' || run.species === 'dormouse' || run.species === 'mayfly') return has('hide') ? { id: 'hide' } : { id: acts[0].id };
    if (run.species === 'moose') return has('swim') ? { id: 'swim' } : has('fight') ? { id: 'fight' } : { id: acts[0].id };
    if (run.species === 'hawk') return has('bolt') ? { id: 'bolt' } : has('fight') && run.hp > 4 ? { id: 'fight' } : { id: acts[0].id };
    return has('fight') && run.hp > 6 ? { id: 'fight' } : { id: 'submit' };
  }
  if (FOOD_POLICY === 'smart' && view.energy < 40 && !run.nest) {
    const deep = getActions(run).find((a) => a.id === 'rest')?.rests?.find((r) => r.id === 'deep' && !r.disabled);
    if (deep) return { id: 'rest', target: 'deep' };
  }
  if (view.energy < 25 && has('rest')) return { id: 'rest' };
  if (view.hp < view.maxHp * 0.5 && view.satiety > 40 && has('rest')) return { id: 'rest' };

  if (run.species === 'mouse') {
    if (view.satiety < 40 && has('forage')) return choose('forage');
    if (has('nurse')) return { id: 'nurse' };
    if (has('breed')) return { id: 'breed' };
    if (view.satiety < 70 && has('forage')) return choose('forage');
    // move to a place with cover for breeding
    const loc = view.locName;
    if (loc === 'Open Meadow' || loc === 'Shallow Ford') {
      const t = getActions(run).find((a) => a.id === 'travel');
      const dest = t?.targets?.find((x) => x.label === 'Clover Field' || x.label === 'Birch Edge');
      if (dest && has('travel')) return { id: 'travel', target: dest.id };
    }
    if (has('forage')) return choose('forage');
    return { id: 'rest' };
  }
  if (run.species === 'deer') {
    if (view.satiety < 40 && has('forage')) return choose('forage');
    if (has('vie') && view.energy > 24 && view.satiety > 50) return { id: 'vie' };
    if (run.age >= 6 && has('lead')) return { id: 'lead' };
    if (run.age >= 5 && has('follow')) return { id: 'follow' };
    if (has('settle')) return { id: 'settle' };
    if (has('forage')) return choose('forage');
    return { id: 'rest' };
  }
  const travelTo = (want: (id: string) => boolean) => {
    const t = getActions(run).find((a) => a.id === 'travel');
    const dest = t?.targets?.find((x) => want(x.id));
    return dest && has('travel') ? { id: 'travel', target: dest.id } : null;
  };
  if (run.species === 'hare') {
    if (view.satiety < 40 && has('forage')) return choose('forage');
    if (has('nurse')) return { id: 'nurse' };
    if (run.nest && run.nest.loc !== run.loc) return travelTo((id) => id === run.nest!.loc) ?? { id: 'rest' };
    if (has('breed')) return { id: 'breed' };
    if (has('forage')) return choose('forage');
    return { id: 'rest' };
  }
  if (run.species === 'moose') {
    if (has('rut') && view.hp > 5) return { id: 'rut' };
    if (view.satiety < 70 && has('forage')) return choose('forage');
    return { id: 'rest' };
  }
  if (run.species === 'mayfly') {
    if (has('lay')) return { id: 'lay' };
    if (has('swarm')) return { id: 'swarm' };
    if (view.biome !== 'river') return travelTo((id) => id === 'shallow_ford' || id === 'reed_bank') ?? { id: 'rest' };
    return { id: 'rest' };
  }
  if (run.species === 'hawk') {
    const feed = () => (has('stoop') ? choose('stoop') : has('hunt_small') ? choose('hunt_small') : null);
    if (run.nest) {
      if (run.nest.loc !== run.loc) return travelTo((id) => id === run.nest!.loc) ?? { id: 'rest' };
      if (view.satiety < 25) return feed() ?? { id: 'rest' };
      if (has('nurse')) return { id: 'nurse' };
    }
    if (has('breed')) return { id: 'breed' };
    if (view.satiety < 55) return feed() ?? travelTo((id) => id === 'open_meadow' || id === 'windy_ridge') ?? { id: 'rest' };
    const spring = view.seasonName === 'Spring' || view.seasonName === 'Summer';
    if (spring && run.age >= 6 && view.biome !== 'forest' && view.biome !== 'highlands') {
      return travelTo((id) => id === 'deep_pines' || id === 'windy_ridge' || id === 'birch_edge') ?? { id: 'rest' };
    }
    if (view.satiety < 80) return feed() ?? { id: 'rest' };
    return { id: 'rest' };
  }
  if (run.species === 'dormouse') {
    if (has('hibernate') && (run.fat ?? 0) >= 75) return { id: 'hibernate' };
    if (has('hibernate') && view.seasonName === 'Winter') return { id: 'hibernate' };
    if (has('forage')) return choose('forage');
    return { id: 'rest' };
  }
  if (run.species === 'tiger') {
    const terr = run.territory ?? [];
    if (view.satiety < 55) {
      if (has('scavenge')) return { id: 'scavenge' };
      if (has('stalk')) return choose('stalk');
      if (has('hunt_small')) return choose('hunt_small');
    }
    if (has('mate')) return { id: 'mate' };
    // 2.2.0: with Ghost Stripes the tiger makes its territory where the cover is deep (if it can reach one)
    const ghost = (run.traits as string[]).includes('ghost_stripes');
    const deepNext = ghost && LOCATIONS[run.loc].cover < 3 && view.energy > 30
      ? travelTo((id) => LOCATIONS[id as keyof typeof LOCATIONS].cover >= 3) : null;
    if (deepNext && terr.length < 1) return deepNext;
    if (has('mark') && terr.length < 1) return { id: 'mark' };
    if (terr.length < 1) {
      const go = travelTo((id) => !terr.includes(id));
      if (go && view.energy > 30) return go;
    } else if (!terr.includes(run.loc)) {
      const go = travelTo((id) => terr.includes(id));
      if (go) return go;
    }
    if (has('stalk') && view.satiety < 85) return choose('stalk');
    if (has('hunt_small') && view.satiety < 85) return choose('hunt_small');
    return { id: 'rest' };
  }
  // wolf
  if (view.satiety < 60) {
    if (has('scavenge')) return { id: 'scavenge' };
    if (has('hunt_deer')) return choose('hunt_deer');
    const t = getActions(run).find((a) => a.id === 'travel');
    if (t?.targets && has('travel') && (run.world.deer[run.loc] ?? 0) < 1) {
      const best = t.targets.slice().sort((x, y) => (run.world.deer[y.id] ?? 0) - (run.world.deer[x.id] ?? 0))[0];
      return { id: 'travel', target: best.id };
    }
    if (has('hunt_small')) return choose('hunt_small');
  }
  if (has('challenge') && view.hp > 7 && run.standing >= (5 - run.rank) * 0.8) return { id: 'challenge' };
  if (has('hunt_deer') && view.satiety < 85) return choose('hunt_deer');
  if (has('howl')) return { id: 'howl' };
  return { id: 'rest' };
}
