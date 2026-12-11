import type { RunView } from './types';

// Meter warnings for the Status button. Pure rules, no UI. The first-time "running low" tip uses the same
// thresholds, so the tip and the warning always agree.

export type AlertMeter = 'hp' | 'hunger' | 'energy' | 'safety';

export interface MeterAlert {
  meter: AlertMeter;
  /** One word for the Status button, such as "Hungry". */
  label: string;
  /** warn: worth a look soon. bad: act this turn. */
  level: 'warn' | 'bad';
}

type Meters = Pick<RunView, 'hp' | 'maxHp' | 'satiety' | 'energy' | 'safety'>;

/** Health is low at a third of the maximum and critical at a fifth. */
const hpLevel = (v: Meters): MeterAlert['level'] | null =>
  v.hp * 5 <= v.maxHp ? 'bad' : v.hp * 3 <= v.maxHp ? 'warn' : null;

/** Below the first number is a warning, below the second is critical. Higher is better for all three. */
const BELOW: Record<Exclude<AlertMeter, 'hp'>, { key: 'satiety' | 'energy' | 'safety'; warn: number; bad: number; label: string }> = {
  hunger: { key: 'satiety', warn: 30, bad: 15, label: 'Hungry' },
  energy: { key: 'energy', warn: 25, bad: 10, label: 'Tired' },
  safety: { key: 'safety', warn: 30, bad: 15, label: 'Exposed' },
};

/** Every meter that needs attention, the most urgent first (critical before warning, then Health, Food, Energy, Safety). */
export function meterAlerts(v: Meters): MeterAlert[] {
  const out: MeterAlert[] = [];
  const hp = hpLevel(v);
  if (hp) out.push({ meter: 'hp', label: 'Hurt', level: hp });
  for (const meter of ['hunger', 'energy', 'safety'] as const) {
    const t = BELOW[meter];
    const value = v[t.key];
    if (meter === 'energy' && value <= 0) out.push({ meter, label: 'Exhausted', level: 'bad' });
    else if (value < t.bad) out.push({ meter, label: t.label, level: 'bad' });
    else if (value < t.warn) out.push({ meter, label: t.label, level: 'warn' });
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'bad' ? -1 : 1));
}

/** How the Food bar looks: green when fed, amber when hungry, red when starving. Same thresholds as the Hungry warning. */
export type FoodState = 'fed' | 'hungry' | 'starving';

export function foodState(satiety: number): FoodState {
  return satiety < BELOW.hunger.bad ? 'starving' : satiety < BELOW.hunger.warn ? 'hungry' : 'fed';
}
