// The one place both halves read from: the Phaser meadow (drawing, taps) and the React panel (meters, buttons).
// The state lives in rules.ts; this keeps the current plan and a short note, and tells both halves when anything changed.

import { eat, eatPreview, newMeadow, planTo, rest, samePos, stepTo, type MeadowState, type Plan, type Pos } from './rules';

export type Note = { text: string; tone: 'plain' | 'good' | 'warn' };

/** Things the meadow animates. The panel never sees these. */
export type Show =
  | { kind: 'step'; to: Pos; turnEnded: boolean; seasonChanged: boolean }
  | { kind: 'eat' }
  | { kind: 'rest' }
  | { kind: 'season' }
  | { kind: 'reset' };

class Store {
  s: MeadowState = newMeadow();
  plan: Plan | undefined;
  walking = false;
  note: Note = { text: 'Tap a tile to see the way there.', tone: 'plain' };
  version = 0;
  private subs = new Set<() => void>();
  private shows = new Set<(sh: Show) => Promise<void> | void>();

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  getVersion = () => this.version;
  onShow(f: (sh: Show) => Promise<void> | void) { this.shows.add(f); return () => { this.shows.delete(f); }; }

  private changed() { this.version++; this.subs.forEach((f) => f()); }
  private async show(sh: Show) { for (const f of this.shows) await f(sh); }
  private say(text: string, tone: Note['tone'] = 'plain') { this.note = { text, tone }; }

  /** A tap on a tile: the first tap shows the way, a second tap on the same tile walks it. */
  tapTile(p: Pos) {
    if (this.walking) return;
    if (this.plan && samePos(this.plan.to, p)) { void this.walk(); return; }
    this.plan = planTo(this.s, p);
    if (!this.plan) this.say(samePos(this.s.deer, p) ? 'Your deer is here.' : "Your deer can't get there.", 'warn');
    else this.say('Tap the same tile again, or Walk there.');
    this.changed();
  }

  clearPlan() { this.plan = undefined; this.changed(); }

  async walk() {
    const plan = this.plan;
    if (!plan || this.walking) return;
    this.walking = true;
    this.changed();
    let turns = 0;
    for (const st of plan.steps) {
      const r = stepTo(this.s, st);
      if (!r.ok) {
        this.say(r.why === 'tired' ? 'Too tired to go on. Rest to get Energy back.' : 'Something is in the way.', 'warn');
        break;
      }
      if (r.turnEnded) turns++;
      this.plan = planTo(this.s, plan.to);
      this.changed();
      await this.show({ kind: 'step', to: st, turnEnded: r.turnEnded, seasonChanged: r.seasonChanged });
    }
    if (samePos(this.s.deer, plan.to)) {
      this.say(turns ? `Arrived after ${turns + 1} turns of walking.` : 'Arrived this turn.', 'good');
      this.plan = undefined;
    }
    this.walking = false;
    this.changed();
  }

  /** One step with the arrow keys. */
  async nudge(dx: number, dy: number) {
    if (this.walking) return;
    const to = { x: this.s.deer.x + dx, y: this.s.deer.y + dy };
    this.plan = planTo(this.s, to);
    if (!this.plan || this.plan.steps.length !== 1) { this.plan = undefined; this.say('Something is in the way.', 'warn'); this.changed(); return; }
    await this.walk();
  }

  async eat() {
    if (this.walking) return;
    const r = eat(this.s);
    if (!r.ok) { this.say(eatPreview(this.s).why ?? 'Nothing to eat here.', 'warn'); this.changed(); return; }
    this.plan = undefined;
    this.say(`Ate well: Food +${r.food}. Eating took the rest of the turn.`, 'good');
    this.changed();
    await this.show({ kind: 'eat' });
    if (r.seasonChanged) await this.show({ kind: 'season' });
  }

  async rest() {
    if (this.walking) return;
    const r = rest(this.s);
    this.plan = undefined;
    this.say(r.gained ? `Rested: Energy +${r.gained} before the turn's cost.` : 'Already rested. The turn passes.', 'good');
    this.changed();
    await this.show({ kind: 'rest' });
    if (r.seasonChanged) await this.show({ kind: 'season' });
  }

  async reset() {
    if (this.walking) return;
    this.s = newMeadow();
    this.plan = undefined;
    this.say('A new deer. Tap a tile to see the way there.');
    this.changed();
    await this.show({ kind: 'reset' });
  }
}

export const store = new Store();
