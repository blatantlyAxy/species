import { LOCATIONS, getActions, getView } from '../src/engine';
import { countPred, pathStep } from '../src/engine/world';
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
    // 2.6.3: when there is nowhere to carry the cubs, the wild dogs have to be faced, whatever the Health
    return has('fight') && (run.hp > 6 || !has('submit')) ? { id: 'fight' } : has('submit') ? { id: 'submit' } : { id: acts[0].id };
  }
  if (FOOD_POLICY === 'smart' && view.energy < 40 && !run.nest) {
    const deep = getActions(run).find((a) => a.id === 'rest')?.rests?.find((r) => r.id === 'deep' && !r.disabled);
    if (deep) return { id: 'rest', target: 'deep' };
  }
  if (view.energy < 25 && has('rest')) return { id: 'rest' };
  if (view.hp < view.maxHp * 0.5 && view.satiety > 40 && has('rest')) return { id: 'rest' };

  // 2.6.7: a male mouse or a jack: eat, go to her scent, court her
  if ((run.species === 'mouse' || run.species === 'hare') && run.sex === 'male') {
    if (view.satiety < 40 && has('forage')) return choose('forage');
    if (has('court')) return { id: 'court' };
    if (run.scent && run.scent.loc !== run.loc && view.energy > 20) {
      const t = getActions(run).find((a) => a.id === 'travel');
      const dest = t?.targets?.find((x) => x.id === run.scent!.loc);
      if (dest && has('travel')) return { id: 'travel', target: dest.id };
    }
    if (view.satiety < 75 && has('forage')) return choose('forage');
    if (view.energy < 50 && has('rest')) return { id: 'rest' };
    if (has('forage')) return choose('forage');
    return { id: 'rest' };
  }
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
  const travelTo0 = (to: string) => {
    const t = getActions(run).find((a) => a.id === 'travel');
    return t?.targets?.some((x) => x.id === to) && has('travel') ? { id: 'travel', target: to } : null;
  };
  // 2.6.10: a stag: spar up the ranks, fatten, roar in the rut, then take his hinds to the Glen
  if (run.species === 'deer' && run.sex === 'male') {
    if (view.satiety < 40 && has('forage')) return choose('forage');
    const toGlen = () => {
      const step = pathStep(run.loc, 'sheltered_glen');
      return step.next && view.energy > 12 ? travelTo0(step.next) : null;
    };
    if ((run.hinds ?? 0) >= 3) {
      if (run.loc !== 'sheltered_glen') return toGlen() ?? (has('forage') && view.satiety < 70 ? choose('forage') : { id: 'rest' });
      if (view.satiety < 75 && has('forage')) return choose('forage');
      return { id: 'rest' };
    }
    // roar near the Glen, so the winter walk there is short
    const nearGlen = pathStep(run.loc, 'sheltered_glen').dist <= 1;
    const rutSoon = view.seasonName === 'Autumn' || (view.seasonName === 'Summer' && run.age >= 5);
    if (rutSoon && !nearGlen && view.energy > 30 && view.satiety > 50) { const g = toGlen(); if (g) return g; }
    if (has('roar') && view.energy > 20 && view.satiety > 45) return { id: 'roar' };
    if (has('spar') && view.energy > 30 && view.satiety > 55 && view.hp > view.maxHp * 0.6) return { id: 'spar' };
    if (view.satiety < 80 && has('forage')) return choose('forage');
    if (view.energy < 60) return { id: 'rest' };
    if (has('forage')) return choose('forage');
    return { id: 'rest' };
  }
  // 2.6.10: a moose cow: call from the water in the rut, carry through winter, keep the calf from wolves
  if (run.species === 'moose' && run.sex === 'female') {
    if (view.satiety < 40 && has('forage')) return choose('forage');
    if (run.calf?.stage === 'with' && countPred(run.world, run.loc, 'wolf') > 0 && view.energy > 12) {
      const t = getActions(run).find((a) => a.id === 'travel');
      const safe = t?.targets?.find((x) => countPred(run.world, x.id, 'wolf') === 0);
      if (safe && has('travel')) return { id: 'travel', target: safe.id };
    }
    if (has('call')) return { id: 'call' };
    if (!run.calf && view.seasonName === 'Autumn' && view.biome !== 'river' && view.satiety > 45 && view.energy > 20) {
      const a = pathStep(run.loc, 'shallow_ford'); const b = pathStep(run.loc, 'reed_bank');
      const step = a.dist <= b.dist ? a : b;
      if (step.next) return travelTo0(step.next) ?? { id: 'rest' };
    }
    if (view.satiety < (run.calf ? 85 : 70) && has('forage')) return choose('forage');
    if (view.energy < 60) return { id: 'rest' };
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
    // 2.6.11: the male hunts for the chicks and carries each catch home
    if (run.nest && run.sex === 'male') {
      if (run.carrying) {
        if (view.satiety < 15 && has('eatcatch')) return { id: 'eatcatch' };
        if (run.nest.loc !== run.loc) return travelTo((id) => id === run.nest!.loc) ?? { id: 'rest' };
        return { id: 'deliver' };
      }
      if (view.satiety < 25) return feed() ?? { id: 'rest' };
      if (view.energy < 14) return { id: 'rest' };
      if (has('provide')) return { id: 'provide' };
    }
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
  const feedBig = () => (has('scavenge') ? { id: 'scavenge' } : has('stalk') ? choose('stalk') : has('hunt_small') ? choose('hunt_small') : null);
  const b = run.breed;
  const denCover = (id: string) => LOCATIONS[id as keyof typeof LOCATIONS].cover >= 3;
  // 2.6.0: a den, then nursing at it, then (tigress) lessons on big kills or (wolf) the pups' first deer hunt
  const denPlay = (): { id: string; target?: string } | null => {
    if (b?.stage === 'ready') {
      if (has('den')) return { id: 'den' };
      return travelTo(denCover) ?? null;
    }
    if (b?.stage === 'den') {
      if (b.loc !== run.loc) return travelTo((id) => id === b.loc) ?? { id: 'rest' };
      if (has('tend') && view.satiety >= 15) return { id: 'tend' };
      if (view.satiety < 30) return (run.species === 'wolf' ? (has('hunt_deer') ? choose('hunt_deer') : has('hunt_small') ? choose('hunt_small') : null) : feedBig()) ?? { id: 'rest' };
      if (has('tend')) return { id: 'tend' };
    }
    return null;
  };
  if (run.species === 'tiger' && run.sex === 'female') {
    const terr = run.territory ?? [];
    const d = denPlay();
    if (d) return d;
    if (b?.stage === 'teach') {
      if (has('stalk') && view.satiety < 92) return choose('stalk');
      if (has('hunt_small') && view.satiety < 60) return choose('hunt_small');
      if ((run.world.deer[run.loc] ?? 0) < 1) {
        const t = getActions(run).find((a) => a.id === 'travel');
        if (t?.targets && has('travel')) {
          const best = t.targets.slice().sort((x, y) => (run.world.deer[y.id] ?? 0) - (run.world.deer[x.id] ?? 0))[0];
          return { id: 'travel', target: best.id };
        }
      }
      return { id: 'rest' };
    }
    if (view.satiety < 55) { const f = feedBig(); if (f) return f; }
    if (has('mate')) return { id: 'mate' };
    const ghost = (run.traits as string[]).includes('ghost_stripes');
    const deepNext = ghost && LOCATIONS[run.loc].cover < 3 && view.energy > 30 ? travelTo(denCover) : null;
    if (deepNext && terr.length < 1) return deepNext;
    if (has('mark') && terr.length < 1) return { id: 'mark' };
    if (terr.length < 1) {
      const go = travelTo((id) => !terr.includes(id));
      if (go && view.energy > 30) return go;
    } else if (!terr.includes(run.loc) && !b) {
      const go = travelTo((id) => terr.includes(id));
      if (go) return go;
    }
    if (has('stalk') && view.satiety < 85) return choose('stalk');
    if (has('hunt_small') && view.satiety < 85) return choose('hunt_small');
    return { id: 'rest' };
  }
  if (run.species === 'tiger') {
    const terr = run.territory ?? [];
    if (view.satiety < 55) { const f = feedBig(); if (f) return f; }
    if (has('court')) return { id: 'court' };
    if (run.scent && run.scent.loc !== run.loc && view.energy > 20) {
      const go = travelTo((id) => id === run.scent!.loc) ?? travelTo((id) => LOCATIONS[id as keyof typeof LOCATIONS].adj.includes(run.scent!.loc));
      if (go) return go;
    }
    if (has('mark') && terr.length < 2) return { id: 'mark' };
    if (terr.length < 2 && view.energy > 18) {
      const go = travelTo((id) => !terr.includes(id) && id !== run.birth.loc);
      if (go) return go;
    }
    // patrol: walk to the mark that is oldest
    if (terr.length >= 2 && run.marks && view.energy > 30) {
      const stale = terr.filter((id) => id !== run.loc).sort((x, y) => (run.marks![x] ?? 0) - (run.marks![y] ?? 0))[0];
      if (stale && run.age - (run.marks[stale] ?? run.age) >= 6) {
        const go = travelTo((id) => id === stale) ?? travelTo((id) => LOCATIONS[id as keyof typeof LOCATIONS].adj.includes(stale));
        if (go) return go;
      }
    }
    if (has('stalk') && view.satiety < 85) return choose('stalk');
    if (has('hunt_small') && view.satiety < 85) return choose('hunt_small');
    return { id: 'rest' };
  }
  // wolf
  {
    const d = denPlay();
    if (d) return d;
  }
  if (b?.stage === 'alone' && has('howl') && view.satiety >= 35 && view.energy >= 10) return { id: 'howl' };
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
  if (has('mate')) return { id: 'mate' };
  if (has('share')) return { id: 'share' };
  if (has('leave')) return { id: 'leave' };
  if (b?.stage === 'teach') {
    if (has('hunt_deer')) return choose('hunt_deer');
    const t = getActions(run).find((a) => a.id === 'travel');
    if (t?.targets && has('travel') && (run.world.deer[run.loc] ?? 0) < 1) {
      const best = t.targets.slice().sort((x, y) => (run.world.deer[y.id] ?? 0) - (run.world.deer[x.id] ?? 0))[0];
      return { id: 'travel', target: best.id };
    }
  }
  if (b?.stage === 'alone' && has('howl')) return { id: 'howl' };
  if (b?.stage === 'paired' && run.standing < 3 && has('howl') && view.energy > 30) return { id: 'howl' };
  if (has('hunt_deer') && view.satiety < 85) return choose('hunt_deer');
  if (has('howl')) return { id: 'howl' };
  return { id: 'rest' };
}
