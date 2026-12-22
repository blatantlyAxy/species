// 2.8.0 groundwork: the tile scene, drawn by Phaser. The place you stand in, from above, as tiles (field.ts lays it
// out). Your deer hops tile by tile to the food you pick, eats it, and the tile is left grazed; your herd follows.
// The other actions are on the scene too: the ways out to the places next door, cover to hide by, your herd, the
// hunters. Tap a thing once to see what it does, twice to do it. Game rules are untouched: each walk is only the
// picture of an action the game already allows.
import * as Phaser from 'phaser';
import { FOOD_SPRITES, PAL, SPRITES, groundLook } from '../pixel/art';
import type { Biome, FoodSpriteId, SpriteId } from '../pixel/art';
import { BUSH, FIELD, OPEN, ROCK, TREE, WATER, besideOf, colOf, coverTiles, exitTiles, findWay, foodTiles, makeField, rowOf, seeded, steps, tileOf } from './field';
import type { Field } from './field';

const GOLD = 0xffd34e;
const INK = 0x1a1c2c;
const RED = 0xe0484f;
const WHITE = 0xf4f4f4;
const T = FIELD.tile;

/** What a thing on the scene stands for. */
export type SceneOn = 'self' | 'herd' | 'foe' | 'cover' | 'food' | 'exit';
/** One action on the scene: what you tap for it, and for a way out, which place it leads to. */
export interface SceneAct {
  key: string; on: SceneOn; place?: string;
  disabled?: boolean;
  /** One tap does it (it opens a menu of its own, like Rest). */
  direct?: boolean;
}
/** A way out of the field, toward a place next door: where it lies on the map, and how it looks. */
export interface SceneWay { id: string; dx: number; dy: number; tone: 'goal' | 'danger' | 'plain' }

export interface FieldState {
  biome: Biome; season: number; place: string; player: SpriteId; foe?: SpriteId; foes: number; mates: number;
  foods: { id: string; sprite: FoodSpriteId; disabled?: boolean }[];
  chosen: string | null;
  acts: SceneAct[];
  ways: SceneWay[];
  /** The action tapped once, waiting for a second tap. */
  picked: string | null;
  /** Nothing moves: the shortcut is playing, or reduce motion is on. */
  still: boolean;
}
export interface FieldTaps { food: (id: string) => void; act: (key: string) => void; clear: () => void }

/** What the scene remembers about each place while the game is open: where you stand, your herd, what you grazed. */
const memory = new Map<string, { season: number; at: number; mates: number[]; grazed: Set<number> }>();

interface Beast { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Ellipse; at: number; scale: number }

// colours
const hex = (s: string) => parseInt(s.slice(1), 16);
const css = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
function mix(a: string, b: string, k: number): string {
  const x = hex(a); const y = hex(b);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k);
  return css((ch(16) << 16) | (ch(8) << 8) | ch(0));
}

/** The centre of a tile's floor, where an animal's feet go. */
const floor = (f: Field, i: number) => ({ x: colOf(f, i) * T + T / 2, y: rowOf(f, i) * T + T - 2 });

export class FieldScene extends Phaser.Scene {
  readonly ready: Promise<this>;
  private resolveReady!: (s: this) => void;
  private state: FieldState | null = null;
  private field!: Field;
  private fieldKey = '';
  private groundCanvas = document.createElement('canvas');
  private groundTex!: Phaser.Textures.CanvasTexture;
  private grazedCanvas = document.createElement('canvas');
  private grazedTex!: Phaser.Textures.CanvasTexture;
  private grazedLayer: Phaser.GameObjects.Image[] = [];
  private foodLayer = new Map<number, Phaser.GameObjects.Image>();
  private placed = new Map<string, number[]>();
  private marks!: Phaser.GameObjects.Graphics;
  private dots: Phaser.GameObjects.Rectangle[] = [];
  private me!: Beast;
  private mates: Beast[] = [];
  private foes: Beast[] = [];
  private rings: Phaser.GameObjects.Ellipse[] = [];
  private exits = new Map<string, number>();
  private hintG!: Phaser.GameObjects.Graphics;
  private pickTile = new Map<string, number>();
  private breathe?: Phaser.Tweens.Tween;
  private busy = false;
  /** How long one hop takes now: quicker for a long way out. */
  private pace = FIELD.hopMs;

  constructor(private taps: FieldTaps) {
    super('field');
    this.ready = new Promise((r) => { this.resolveReady = r; });
  }

  create() {
    this.groundCanvas.width = FIELD.cols * T; this.groundCanvas.height = FIELD.rows * T;
    this.grazedCanvas.width = T; this.grazedCanvas.height = T;
    this.groundTex = this.textures.addCanvas('ground', this.groundCanvas)!;
    this.grazedTex = this.textures.addCanvas('grazed', this.grazedCanvas)!;
    this.add.image(0, 0, 'ground').setOrigin(0, 0).setDepth(0);
    this.marks = this.add.graphics().setDepth(3);
    this.hintG = this.add.graphics().setDepth(3);
    this.tweens.add({ targets: this.hintG, alpha: 0.35, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.me = this.beast(1);
    const cam = this.cameras.main;
    cam.setRoundPixels(true);
    cam.setBounds(0, 0, FIELD.cols * T, FIELD.rows * T);
    this.fit(this.scale.width, this.scale.height);
    this.scale.on('resize', (size: Phaser.Structs.Size) => this.fit(size.width, size.height));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.tap(p.worldX, p.worldY));
    this.resolveReady(this);
    if (this.state) this.sync(this.state);
  }

  /** Zoom so the whole width of the field shows, in whole steps so the pixels stay square; never below twice size. */
  private fit(w: number, h: number) {
    const cam = this.cameras.main;
    this.cameras.resize(w, h);
    const zoom = Math.max(FIELD.zoom, Math.floor(w / (FIELD.cols * T)));
    cam.setZoom(zoom);
  }

  /** Bring the picture in line with the game. */
  sync(s: FieldState) {
    this.state = s;
    if (!this.groundTex) return;
    const key = `${s.place}|${s.biome}|${s.season}`;
    this.setSprite(this.me, s.player);
    if (key !== this.fieldKey) this.build(s, key);
    this.layExits();
    this.setMates(s.mates);
    this.setFoes(s.foe, s.foes);
    this.placeFoods();
  }

  private act(on: SceneOn, place?: string): SceneAct | undefined {
    return this.state?.acts.find((a) => a.on === on && (place === undefined || a.place === place));
  }

  private mem() {
    const s = this.state!;
    let m = memory.get(s.place);
    if (!m) {
      m = { season: s.season, at: this.field.start, mates: [], grazed: new Set() };
      memory.set(s.place, m);
    }
    // a new season grows the grass back; you and your herd stay where you were
    if (m.season !== s.season) { m.season = s.season; m.grazed.clear(); }
    return m;
  }

  // ---- the ground -------------------------------------------------------------------------------------------------

  private build(s: FieldState, key: string) {
    this.fieldKey = key;
    this.foeKey = '';
    this.field = makeField(s.place, s.biome);
    this.paintGround(s);
    const m = this.mem();
    for (const g of this.grazedLayer) g.destroy();
    this.grazedLayer = [];
    for (const t of m.grazed) this.addGrazed(t, false);
    for (const f of this.foodLayer.values()) f.destroy();
    this.foodLayer.clear();
    this.place(this.me, m.at);
    for (const b of this.mates) { b.img.destroy(); b.shadow.destroy(); }
    this.mates = [];
    this.breathing();
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.centerOn(this.me.img.x, this.me.img.y - T / 2);
    cam.startFollow(this.me.img, true, 0.14, 0.14, 0, T / 2);
    if (!s.still) cam.fadeIn(220, 26, 28, 44);
  }

  private paintGround(s: FieldState) {
    const f = this.field;
    const g = this.groundCanvas.getContext('2d');
    if (!g) return;
    const look = groundLook(s.biome, s.season);
    const winter = s.season === 3;
    const light = look.light; const dark = look.dark; const edge = mix(light, dark, 0.45);
    const px = (x: number, y: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
    const blob = (cx: number, cy: number, rx: number, ry: number, c: string) => {
      g.fillStyle = c;
      for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
        if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1.05) g.fillRect(cx + x, cy + y, 1, 1);
      }
    };
    g.fillStyle = light;
    g.fillRect(0, 0, this.groundCanvas.width, this.groundCanvas.height);
    const r = seeded(`ground:${s.place}:${s.season}`);
    for (let i = 0; i < f.ground.length; i++) {
      const x0 = colOf(f, i) * T; const y0 = rowOf(f, i) * T;
      // the tile's edge, a dotted line on its top and left, so each tile reads as one step
      for (let k = 0; k < T; k += 2) { px(x0 + k, y0, edge); px(x0, y0 + k, edge); }
      // tufts, and flowers in a meadow outside winter
      for (let k = 0; k < 2; k++) {
        if (r() < 0.45) continue;
        const tx = x0 + 3 + Math.floor(r() * 9); const ty = y0 + 4 + Math.floor(r() * 9);
        px(tx, ty, dark); px(tx + 1, ty - 1, dark); px(tx + 2, ty, dark);
        if (!winter && s.biome === 'meadow' && r() < 0.35) px(tx + 1, ty - 2, look.accent);
      }
      if (winter && r() < 0.5) px(x0 + 2 + Math.floor(r() * 12), y0 + 2 + Math.floor(r() * 12), '#ffffff');
      const cx = x0 + T / 2; const cy = y0 + T / 2;
      switch (f.ground[i]) {
        case BUSH: {
          blob(cx, cy + 3, 6, 2, dark);
          blob(cx, cy, 6, 5, winter ? '#7d8a78' : PAL.V);
          blob(cx - 1, cy - 1, 4, 3, winter ? '#c3ccdc' : PAL.v);
          if (!winter && r() < 0.5) { px(cx - 2, cy - 2, PAL.r); px(cx + 2, cy, PAL.r); }
          break;
        }
        case TREE: {
          const leaf = s.biome === 'forest' ? look.accent : PAL.V;
          blob(cx + 1, cy + 4, 7, 2, mix(dark, PAL.k, 0.3));
          blob(cx, cy, 7, 7, mix(leaf, PAL.k, 0.35));
          blob(cx - 1, cy - 1, 6, 6, leaf);
          blob(cx - 3, cy - 3, 2, 2, mix(leaf, winter ? '#ffffff' : '#f4f4f4', winter ? 0.8 : 0.25));
          break;
        }
        case ROCK: {
          blob(cx, cy + 4, 6, 2, mix(dark, PAL.k, 0.3));
          blob(cx, cy + 1, 6, 4, PAL.D);
          blob(cx, cy, 5, 4, PAL.G);
          blob(cx - 1, cy - 2, 3, 1, winter ? '#ffffff' : PAL.g);
          break;
        }
        case WATER: {
          const water = winter ? '#9fbcd4' : s.biome === 'river' ? look.accent : PAL.u;
          g.fillStyle = water; g.fillRect(x0, y0, T, T);
          const lite = winter ? '#e8eef6' : '#bfe6ff';
          for (let k = 0; k < 2; k++) { const rx = x0 + 2 + Math.floor(r() * 9); const ry = y0 + 3 + Math.floor(r() * 10); g.fillStyle = lite; g.fillRect(rx, ry, 4, 1); }
          break;
        }
        default:
      }
    }
    // where water meets the bank, a darker line
    for (let i = 0; i < f.ground.length; i++) {
      if (f.ground[i] !== WATER) continue;
      const above = rowOf(f, i) > 0 ? f.ground[i - f.cols] : WATER;
      if (above !== WATER) { g.fillStyle = mix(dark, PAL.k, 0.2); g.fillRect(colOf(f, i) * T, rowOf(f, i) * T, T, 1); }
    }
    this.groundTex.refresh();
    // a grazed tile: the grass cropped short, a little bare earth
    const z = this.grazedCanvas.getContext('2d');
    if (z) {
      z.clearRect(0, 0, T, T);
      const rz = seeded('grazed');
      for (let k = 0; k < 26; k++) {
        const x = 2 + Math.floor(rz() * 12); const y = 3 + Math.floor(rz() * 11);
        z.fillStyle = k % 3 === 0 ? PAL.B : k % 3 === 1 ? mix(dark, PAL.b, 0.4) : dark;
        z.fillRect(x, y, k % 3 === 0 ? 1 : 2, 1);
      }
      this.grazedTex.refresh();
    }
  }

  private addGrazed(t: number, fade: boolean) {
    const im = this.add.image(colOf(this.field, t) * T, rowOf(this.field, t) * T, 'grazed').setOrigin(0, 0).setDepth(1);
    if (fade) { im.setAlpha(0); this.tweens.add({ targets: im, alpha: 1, duration: 300 }); }
    this.grazedLayer.push(im);
  }

  // ---- the foods ----------------------------------------------------------------------------------------------------

  private foodTexture(id: FoodSpriteId): string {
    const key = `food-${id}`;
    if (this.textures.exists(key)) return key;
    const rows = FOOD_SPRITES[id] ?? FOOD_SPRITES.grass;
    const c = document.createElement('canvas');
    c.width = 8; c.height = 8;
    const g = c.getContext('2d');
    if (g) rows.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch === '.' || !PAL[ch]) return;
      g.fillStyle = PAL[ch]; g.fillRect(i, j, 1, 1);
    }));
    this.textures.addCanvas(key, c);
    return key;
  }

  /** Put each food on its tiles, light the one you picked, and show the way to it. */
  private placeFoods() {
    const s = this.state!;
    const m = this.mem();
    this.placed = foodTiles(this.field, s.foods.map((f) => f.id), m.grazed, this.exits.values());
    const keep = new Set<number>();
    for (const food of s.foods) {
      for (const t of this.placed.get(food.id) ?? []) {
        keep.add(t);
        const key = this.foodTexture(food.sprite);
        let im = this.foodLayer.get(t);
        const fresh = !im;
        if (!im) {
          const p = floor(this.field, t);
          im = this.add.image(p.x, p.y + 1, key).setOrigin(0.5, 1).setDepth(2);
          this.foodLayer.set(t, im);
        } else im.setTexture(key);
        im.setAlpha(food.disabled ? 0.45 : 1);
        // the food grids are 8 by 8, drawn twice size like the side view, so a food fills its tile
        if (fresh && !s.still) { im.setScale(0); this.tweens.add({ targets: im, scale: 2, duration: 260, ease: 'Back.easeOut' }); } else im.setScale(2);
      }
    }
    for (const [t, im] of this.foodLayer) if (!keep.has(t)) { im.destroy(); this.foodLayer.delete(t); }
    this.drawChoice();
  }

  private drawChoice() {
    this.marks.clear();
    for (const d of this.dots) d.destroy();
    this.dots = [];
    this.drawHints();
    const s = this.state!;
    if (this.busy) return;
    const box = (t: number, c = GOLD) => {
      this.marks.lineStyle(1, c, 1).strokeRect(colOf(this.field, t) * T + 0.5, rowOf(this.field, t) * T + 0.5, T - 1, T - 1);
    };
    const path = (goals: number[]) => {
      const way = findWay(this.field, this.mem().at, goals);
      if (way) this.dots = way.slice(0, -1).map((t) => this.dot(t));
    };
    if (s.chosen) {
      const tiles = this.placed.get(s.chosen) ?? [];
      tiles.forEach((t) => box(t));
      path(tiles);
      return;
    }
    const a = s.acts.find((x) => x.key === s.picked);
    if (!a) return;
    const tiles = this.tilesOf(a);
    tiles.forEach((t) => box(t, a.disabled ? 0x9aa0b4 : GOLD));
    if (a.disabled) return;
    if (a.on === 'exit' || a.on === 'food') path(tiles);
    if (a.on === 'cover') { const t = this.pickTile.get(a.key) ?? this.nearestCover(); if (t !== undefined) path(besideOf(this.field, t)); }
  }

  /** The tiles of the things that stand for an action. */
  private tilesOf(a: SceneAct): number[] {
    switch (a.on) {
      case 'self': return [this.me.at];
      case 'herd': {
        const way = a.place !== undefined ? this.exits.get(a.place) : undefined;
        return [...this.mates.map((b) => b.at), ...(way !== undefined ? [way] : [])];
      }
      case 'foe': return this.foes.map((b) => b.at);
      case 'exit': { const t = a.place !== undefined ? this.exits.get(a.place) : undefined; return t === undefined ? [] : [t]; }
      case 'food': return [...this.placed.values()].flat();
      case 'cover': { const t = this.pickTile.get(a.key) ?? this.nearestCover(); return t === undefined ? [] : [t]; }
      default: return [];
    }
  }

  private nearestCover(): number | undefined {
    const at = this.me.at;
    return coverTiles(this.field).sort((x, y) => steps(this.field, x, at) - steps(this.field, y, at))[0];
  }

  /** A soft blink on the things you can tap for an action that has no picture of its own yet: cover in a threat. */
  private drawHints() {
    this.hintG.clear();
    const s = this.state!;
    const hide = this.act('cover');
    if (!hide || hide.disabled || s.picked === hide.key || this.busy) return;
    const at = this.me.at;
    const near = coverTiles(this.field).filter((t) => steps(this.field, t, at) <= 5);
    this.hintG.fillStyle(WHITE, 0.9);
    const L = 4;
    for (const t of near) {
      const x0 = colOf(this.field, t) * T; const y0 = rowOf(this.field, t) * T; const x1 = x0 + T - 1; const y1 = y0 + T - 1;
      // corner brackets, so the bush still shows through
      this.hintG.fillRect(x0, y0, L, 1).fillRect(x0, y0, 1, L).fillRect(x1 - L + 1, y0, L, 1).fillRect(x1, y0, 1, L)
        .fillRect(x0, y1, L, 1).fillRect(x0, y1 - L + 1, 1, L).fillRect(x1 - L + 1, y1, L, 1).fillRect(x1, y1 - L + 1, 1, L);
    }
  }

  // ---- the ways out -------------------------------------------------------------------------------------------------

  /** Each place next door has a way out at the edge of the field, on its side of the map (the arrows are drawn over
   * the scene by TileScene, so they stay in sight however the field scrolls). */
  private layExits() {
    const s = this.state!;
    this.exits = exitTiles(this.field, [...s.ways].sort((a, b) => a.id.localeCompare(b.id)));
  }

  private dot(t: number) {
    return this.add.rectangle(colOf(this.field, t) * T + T / 2, rowOf(this.field, t) * T + T / 2, 3, 3, GOLD).setStrokeStyle(1, INK).setDepth(3);
  }

  // ---- the animals --------------------------------------------------------------------------------------------------

  private beast(scale: number): Beast {
    const shadow = this.add.ellipse(0, 0, 12 * scale, 3, 0x000000, 0.28).setDepth(4);
    const img = this.add.image(0, 0, '__WHITE').setOrigin(0.5, 1).setScale(scale);
    return { img, shadow, at: -1, scale };
  }

  private setSprite(b: Beast, id: SpriteId) {
    const key = `beast-${id}`;
    if (!this.textures.exists(key)) {
      const rows = SPRITES[id];
      const top = Math.max(0, rows.findIndex((r) => /[^.]/.test(r)));
      let bottom = rows.length - 1;
      while (bottom > top && !/[^.]/.test(rows[bottom])) bottom--;
      const c = document.createElement('canvas');
      c.width = 16; c.height = bottom - top + 1;
      const g = c.getContext('2d');
      if (g) for (let j = top; j <= bottom; j++) [...rows[j]].forEach((ch, i) => {
        if (ch === '.' || !PAL[ch]) return;
        g.fillStyle = PAL[ch]; g.fillRect(i, j - top, 1, 1);
      });
      this.textures.addCanvas(key, c);
    }
    if (b.img.texture.key !== key) b.img.setTexture(key);
  }

  private place(b: Beast, t: number) {
    b.at = t;
    const p = floor(this.field, t);
    b.img.setPosition(p.x, p.y).setDepth(10 + p.y);
    b.shadow.setPosition(p.x, p.y);
  }

  private breathing() {
    this.breathe?.stop();
    this.me.img.setScale(1);
    if (this.state?.still) { this.breathe = undefined; return; }
    this.breathe = this.tweens.add({ targets: this.me.img, scaleY: 0.95, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Your herd stands with you: open tiles one or two steps away, nearest first. */
  private spotsNear(t: number, n: number, not: Set<number>): number[] {
    const f = this.field;
    const out: number[] = [];
    const tries = [...f.reach].filter((i) => i !== t && !not.has(i) && steps(f, i, t) <= 2)
      .sort((a, b) => steps(f, a, t) - steps(f, b, t) || (rowOf(f, b) - rowOf(f, a)) || a - b);
    for (const i of tries) { if (out.length >= n) break; out.push(i); }
    return out;
  }

  private setMates(n: number) {
    const s = this.state!;
    const want = Math.max(0, Math.min(3, n));
    const m = this.mem();
    while (this.mates.length > want) { const b = this.mates.pop()!; b.img.destroy(); b.shadow.destroy(); }
    while (this.mates.length < want) {
      const b = this.beast(0.8);
      this.setSprite(b, s.player);
      const taken = new Set([this.me.at, ...this.mates.map((x) => x.at)]);
      const saved = m.mates[this.mates.length];
      const t = saved !== undefined && !taken.has(saved) ? saved : this.spotsNear(this.me.at, 1, taken)[0] ?? this.me.at;
      this.place(b, t);
      b.img.setFlipX(this.mates.length % 2 === 1);
      this.mates.push(b);
    }
    m.mates = this.mates.map((b) => b.at);
  }


  /** The hunters come in near you, where you can see them: a wolf pack of three, other hunters alone. */
  private foeKey = '';
  private setFoes(id: SpriteId | undefined, n: number) {
    const want = id ? Math.max(1, Math.min(3, n)) : 0;
    const key = `${this.fieldKey}|${id}|${want}`;
    if (key === this.foeKey) return;
    this.foeKey = key;
    while (this.foes.length > want) { const b = this.foes.pop()!; b.img.destroy(); b.shadow.destroy(); }
    for (const r of this.rings) r.destroy();
    this.rings = [];
    if (!id) return;
    while (this.foes.length < want) this.foes.push(this.beast(1));
    const f = this.field;
    const at = this.me.at;
    const herd = new Set([at, ...this.mates.map((b) => b.at)]);
    const mc = colOf(f, at); const mr = rowOf(f, at);
    // to your right (the corner map sits top left), four or five tiles off, close to your row so they are on screen
    const side = mc <= f.cols - 4 ? 1 : -1;
    const spots = [...f.reach].filter((i) => !herd.has(i) && !this.exitAt(i))
      .map((i) => ({ i, cost: Math.abs(colOf(f, i) - (mc + side * 4)) * 2 + Math.abs(rowOf(f, i) - mr) * 3 + (Math.sign(colOf(f, i) - mc) === side ? 0 : 20) }))
      .sort((a, b) => a.cost - b.cost || a.i - b.i);
    const used = new Set<number>();
    this.foes.forEach((b, k) => {
      this.setSprite(b, id);
      // the pack keeps together: each next one beside one already placed
      const pick = spots.find((s) => !used.has(s.i) && (k === 0 || [...used].some((u) => steps(f, u, s.i) <= 2)))
        ?? spots.find((s) => !used.has(s.i));
      const t = pick ? pick.i : at;
      used.add(t);
      this.place(b, t);
      b.img.setFlipX(b.img.x > this.me.img.x);
      const ring = this.add.ellipse(b.img.x, b.img.y, 16, 6, RED, 0.45).setDepth(3);
      if (!this.state?.still) this.tweens.add({ targets: ring, alpha: 0.12, duration: 600, yoyo: true, repeat: -1 });
      this.rings.push(ring);
    });
  }

  private exitAt(i: number): string | undefined {
    for (const [id, t] of this.exits) if (t === i) return id;
    return undefined;
  }

  // ---- taps ---------------------------------------------------------------------------------------------------------

  private tap(x: number, y: number) {
    if (!this.field || this.busy) return;
    const c = Math.floor(x / T); const r = Math.floor(y / T);
    if (c < 0 || r < 0 || c >= this.field.cols || r >= this.field.rows) return;
    const t = tileOf(this.field, c, r);
    const hit = (a: SceneAct | undefined) => { if (!a) return false; this.taps.act(a.key); return true; };
    if (this.foes.some((b) => b.at === t) && hit(this.act('foe'))) return;
    if (this.me.at === t && hit(this.act('self'))) return;
    if (this.mates.some((b) => b.at === t) && hit(this.act('herd'))) return;
    for (const [id, tiles] of this.placed) {
      if (!tiles.includes(t)) continue;
      if (!hit(this.act('food'))) this.taps.food(id);
      return;
    }
    const g = this.field.ground[t];
    if ((g === BUSH || g === TREE || g === ROCK) && besideOf(this.field, t).length) {
      const a = this.act('cover');
      if (a) { this.pickTile.set(a.key, t); this.taps.act(a.key); this.drawChoice(); return; }
    }
    this.taps.clear();
  }

  /** For the hidden buttons and the checks: the tiles of an action, and where the ways out are. */
  actTiles(key: string): number[] { const a = this.state?.acts.find((x) => x.key === key); return a ? this.tilesOf(a) : []; }

  /** The tile under a screen point, as the food there (for tests and the hidden buttons). */
  foodAt(id: string): number[] { return this.placed.get(id) ?? []; }
  isBusy() { return this.busy; }
  /** For checks: where you and your herd stand, and what is grazed. */
  debug() {
    const m = this.mem();
    return { at: m.at, mates: [...m.mates], grazed: [...m.grazed], foods: Object.fromEntries(this.placed), key: this.fieldKey,
      foes: this.foes.map((b) => b.at), exits: Object.fromEntries(this.exits), cols: this.field.cols };
  }

  // ---- walking and eating -------------------------------------------------------------------------------------------

  private hop(b: Beast, to: number): Promise<void> {
    const f = this.field;
    const a = { x: b.img.x, y: b.img.y };
    const p = floor(f, to);
    if (p.x !== a.x) b.img.setFlipX(p.x < a.x);
    b.at = to;
    return new Promise((resolve) => {
      this.tweens.addCounter({
        from: 0, to: 1, duration: this.pace, ease: 'Sine.easeInOut',
        onUpdate: (tw) => {
          const k = tw.getValue() ?? 0;
          const x = a.x + (p.x - a.x) * k; const y = a.y + (p.y - a.y) * k;
          b.img.setPosition(x, y - Math.sin(k * Math.PI) * FIELD.hopPx).setScale(b.scale).setDepth(10 + y);
          b.shadow.setPosition(x, y);
        },
        onComplete: () => {
          b.img.setScale(b.scale * (1 + FIELD.squash * 0.6), b.scale * (1 - FIELD.squash));
          this.tweens.add({ targets: b.img, scaleX: b.scale, scaleY: b.scale, duration: this.pace * 0.6, ease: 'Back.easeOut' });
          resolve();
        },
      });
    });
  }

  private async walkAlong(b: Beast, way: number[], dots: Phaser.GameObjects.Rectangle[] = []) {
    for (let i = 0; i < way.length; i++) {
      await this.hop(b, way[i]);
      const d = dots[i];
      if (d) this.tweens.add({ targets: d, alpha: 0, duration: 140, onComplete: () => d.destroy() });
    }
  }

  /**
   * Walk to the nearest tile of a food, one tile per hop. Resolves with the tile reached (null if there is no way).
   * When nothing should move, you are simply there.
   */
  async walkToFood(id: string): Promise<number | null> {
    if (!this.field || this.busy) return null;
    const tiles = this.placed.get(id) ?? [];
    // your herd steps aside, so the way goes straight past them
    const way = findWay(this.field, this.me.at, tiles);
    if (!way) return null;
    const goal = way.length ? way[way.length - 1] : this.me.at;
    const m = this.mem();
    if (this.state?.still || !way.length) {
      this.place(this.me, goal); m.at = goal;
      void this.herdFollows();
      return goal;
    }
    this.busy = true;
    this.marks.clear();
    for (const d of this.dots) d.destroy();
    const dots = way.slice(0, -1).map((t) => this.dot(t));
    this.marks.lineStyle(1, GOLD, 1).strokeRect(colOf(this.field, goal) * T + 0.5, rowOf(this.field, goal) * T + 0.5, T - 1, T - 1);
    this.dots = [];
    this.breathe?.stop(); this.breathe = undefined;
    await this.walkAlong(this.me, way, dots);
    m.at = goal;
    this.marks.clear();
    this.busy = false;
    this.breathing();
    void this.herdFollows();
    return goal;
  }

  /** Walk to the nearest of some tiles; with fast, each hop is quicker, so a long way still takes about a second. */
  private async walkTo(goals: number[], fast = false): Promise<number | null> {
    const way = findWay(this.field, this.me.at, goals);
    if (!way) return null;
    const goal = way.length ? way[way.length - 1] : this.me.at;
    const m = this.mem();
    if (this.state?.still || !way.length) { this.place(this.me, goal); m.at = goal; return goal; }
    if (fast) this.pace = Math.max(70, Math.min(FIELD.hopMs, Math.floor(1000 / way.length)));
    this.marks.clear();
    for (const d of this.dots) d.destroy();
    const dots = way.slice(0, -1).map((t) => this.dot(t));
    this.dots = [];
    this.breathe?.stop(); this.breathe = undefined;
    try { await this.walkAlong(this.me, way, dots); } finally { this.pace = FIELD.hopMs; }
    m.at = goal;
    return goal;
  }

  private wait(ms: number) { return new Promise<void>((r) => { if (this.state?.still) r(); else this.time.delayedCall(ms, () => r()); }); }

  /**
   * The second tap on a thing: the picture of its action, played before the game plays the action itself. Resolves
   * when the picture is done (at once when nothing should move).
   */
  async perform(key: string): Promise<void> {
    const a = this.state?.acts.find((x) => x.key === key);
    if (!a || !this.field || this.busy || a.disabled) return;
    this.busy = true;
    this.hintG.clear();
    try {
      const f = this.field;
      const out = a.place !== undefined ? this.exits.get(a.place) : undefined;
      if ((a.on === 'exit' || a.on === 'herd') && out !== undefined) {
        // out of the field the way the place lies; the herd comes too
        await this.walkTo([out], true);
        void this.herdFollows();
        await this.wait(250);
      } else if (a.on === 'cover') {
        const t = this.pickTile.get(a.key) ?? this.nearestCover();
        if (t !== undefined) await this.walkTo(besideOf(f, t), true);
        // down low and still
        if (!this.state?.still) await new Promise<void>((r) => this.tweens.add({ targets: this.me.img, scaleY: 0.78, scaleX: 1.1, duration: 220, ease: 'Quad.easeOut', onComplete: () => r() }));
        await this.wait(200);
      } else if (a.on === 'herd') {
        // the herd bolts away from the hunters, all at once
        const fx = this.foes.length ? this.foes.reduce((n, b) => n + colOf(f, b.at), 0) / this.foes.length : colOf(f, this.me.at) - 1;
        const away = colOf(f, this.me.at) >= fx ? 1 : -1;
        const goals = [...f.reach].filter((i) => Math.sign(colOf(f, i) - colOf(f, this.me.at)) === away && steps(f, i, this.me.at) >= 3 && steps(f, i, this.me.at) <= 4);
        if (goals.length) {
          await this.walkTo(goals, true);
          void this.herdFollows(true);
        }
        await this.wait(250);
      } else if (a.on === 'foe' && this.foes.length) {
        // a few hops at the pack, then a stamp
        const near = this.foes.slice().sort((x, y) => steps(f, x.at, this.me.at) - steps(f, y.at, this.me.at))[0];
        const way = findWay(f, this.me.at, besideOf(f, near.at));
        if (way && way.length) await this.walkTo([way[Math.min(way.length, 2) - 1]], true);
        this.me.img.setFlipX(near.img.x < this.me.img.x);
        if (!this.state?.still) await new Promise<void>((r) => this.tweens.add({ targets: this.me.img, y: this.me.img.y - 5, duration: 110, yoyo: true, repeat: 1, ease: 'Quad.easeOut', onComplete: () => r() }));
      } else if (a.on === 'self') {
        // two hops on the spot and a call that rings out over the herd
        const p = floor(f, this.me.at);
        if (!this.state?.still) {
          const ring = this.add.circle(p.x, p.y - 8, 4).setStrokeStyle(1, WHITE, 1).setDepth(250);
          this.tweens.add({ targets: ring, radius: 40, alpha: 0, duration: 700, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
          await new Promise<void>((r) => this.tweens.add({ targets: this.me.img, y: p.y - 6, duration: 120, yoyo: true, repeat: 1, ease: 'Quad.easeOut', onComplete: () => r() }));
          for (const b of this.mates) this.tweens.add({ targets: b.img, y: b.img.y - 3, duration: 100, yoyo: true });
          await this.wait(200);
        }
      } else if (a.on === 'food') {
        const goal = await this.walkTo([...this.placed.values()].flat(), true);
        if (goal !== null && !this.state?.still) {
          await new Promise<void>((r) => this.tweens.add({ targets: this.me.img, scaleY: 0.86, scaleX: 1.06, duration: 110, yoyo: true, repeat: 1, onComplete: () => r() }));
        }
      }
    } finally {
      this.busy = false;
    }
  }

  /** Your herd hops after you, each to an open tile beside you, one a little after the other. */
  private async herdFollows(fast = false) {
    const m = this.mem();
    const taken = new Set([this.me.at]);
    const goals = this.spotsNear(this.me.at, this.mates.length, taken);
    await Promise.all(this.mates.map(async (b, i) => {
      const goal = goals[i];
      if (goal === undefined || goal === b.at) return;
      const others = new Set([this.me.at, ...this.mates.filter((x) => x !== b).map((x) => x.at)]);
      const way = findWay(this.field, b.at, [goal], others) ?? findWay(this.field, b.at, [goal]);
      if (!way) return;
      if (this.state?.still) { this.place(b, goal); return; }
      await new Promise((r) => this.time.delayedCall(fast ? 40 + i * 50 : 120 + i * 140, r));
      await this.walkAlong(b, way);
    }));
    m.mates = this.mates.map((b) => b.at);
  }

  /** Eat on a tile: a few bites, bits of green, and the tile is left grazed. */
  munch(t: number): Promise<void> {
    if (!this.field) return Promise.resolve();
    const graze = () => {
      const m = this.mem();
      if (!m.grazed.has(t)) { m.grazed.add(t); this.addGrazed(t, !this.state?.still); }
      const food = this.foodLayer.get(t);
      if (food) {
        this.foodLayer.delete(t);
        if (this.state?.still) food.destroy();
        else this.tweens.add({ targets: food, alpha: 0, scale: 0.8, duration: 200, onComplete: () => food.destroy() });
      }
      this.placeFoods();
    };
    if (this.state?.still) { graze(); return Promise.resolve(); }
    this.busy = true;
    this.breathe?.stop(); this.breathe = undefined;
    const me = this.me.img;
    const p = floor(this.field, t);
    const bites = 3;
    return new Promise((resolve) => {
      this.tweens.add({
        targets: me, scaleY: 0.86, scaleX: 1.06, duration: FIELD.munchMs / (bites * 2), yoyo: true, repeat: bites - 1, ease: 'Quad.easeOut',
        onYoyo: () => {
          for (let k = 0; k < 2; k++) {
            const bit = this.add.rectangle(p.x + (me.flipX ? -5 : 5) + (k ? 2 : -1), p.y - 3, 1, 1, hex(k ? PAL.v : PAL.V)).setDepth(200);
            this.tweens.add({ targets: bit, y: bit.y - 5 - k * 2, x: bit.x + (k ? 2 : -2), alpha: 0, duration: 380, onComplete: () => bit.destroy() });
          }
        },
        onComplete: () => {
          me.setScale(1);
          graze();
          this.busy = false;
          this.breathing();
          resolve();
        },
      });
    });
  }
}
