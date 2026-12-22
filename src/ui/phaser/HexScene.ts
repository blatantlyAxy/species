// 2.8.0 groundwork: the hex board demo's picture (see hexWorld.ts for its rules). Big pointy-top hexes around your
// deer: each hex shows its ground and what grows there (a bite you take leaves it thinner), and its colour says how
// dangerous it is. Hunters are never drawn on the board; they show only when they attack. The board slides so your
// deer stays in the middle. Drawn at the screen's own pixel density so the hex edges stay sharp on a phone.
import * as Phaser from 'phaser';
import { FOOD_SPRITES, PAL, SPRITES, type FoodSpriteId, type SpriteId } from '../pixel/art';
import { around, dist, key, terrainOf, toXY, type Hex, type Terrain } from './hexWorld';
import type { BoardHex, BoardModel } from './hexBoard';

export type HexView = { m: BoardModel; rings: 1 | 2; picked: Hex | null; still: boolean };

const INK = 0x1a1c2c;
const GOLD = 0xffd34e;
const AMBER = 0xf2b544;
const RED = 0xe0484f;
/** The board carries the season on its own: autumn browns the meadows, winter lays snow and ice. */
const SEASON_GROUND: Record<number, Partial<Record<Terrain, { fill: number; mark: number }>>> = {
  0: { meadow: { fill: 0x74bc4e, mark: 0x58993e } },
  1: {},
  2: { meadow: { fill: 0xa89a48, mark: 0x84743a }, forest: { fill: 0x5a5a2c, mark: 0x8a4a22 }, scrub: { fill: 0x9a6a3c, mark: 0x6e4826 } },
  3: { meadow: { fill: 0xd6dde8, mark: 0xaab4c6 }, forest: { fill: 0x3a5a4a, mark: 0xe8eef6 }, scrub: { fill: 0xb8b4b0, mark: 0x8a8070 },
    water: { fill: 0x9ec8e8, mark: 0xe8f4fc }, rock: { fill: 0xa0a6b6, mark: 0xe8eef6 } },
};
const GROUND: Record<Terrain, { fill: number; mark: number }> = {
  meadow: { fill: 0x6aae4a, mark: 0x4e8f3c },
  forest: { fill: 0x2f6a3a, mark: 0x1f4a2a },
  scrub: { fill: 0x8a7448, mark: 0x5e4c2c },
  water: { fill: 0x3f80c4, mark: 0x9ccaf0 },
  rock: { fill: 0x8b93a7, mark: 0x5f667a },
};

type Pt = { x: number; y: number };

export class HexScene extends Phaser.Scene {
  ready: Promise<HexScene>;
  private resolveReady!: (s: HexScene) => void;
  private view: HexView | null = null;
  private size = 40; // css px from a hex's centre to a corner
  private dpr = 1;
  private w = 0; private h = 0;
  private ground!: Phaser.GameObjects.Graphics;
  private danger!: Phaser.GameObjects.Graphics;
  private marks!: Phaser.GameObjects.Graphics;
  private icons: Phaser.GameObjects.Image[] = [];
  private mateImgs: Phaser.GameObjects.Image[] = [];
  private me!: Phaser.GameObjects.Image;
  private mates: Phaser.GameObjects.Image[] = [];
  private fawn!: Phaser.GameObjects.Image;
  private shown: Hex = { q: 0, r: 0 };
  private shownTurn = 0;
  private busy = false;

  constructor(private onTap: (h: Hex) => void) {
    super({ key: 'hex' });
    this.ready = new Promise((res) => { this.resolveReady = res; });
  }

  create() {
    this.ground = this.add.graphics().setDepth(0);
    this.danger = this.add.graphics().setDepth(1);
    this.marks = this.add.graphics().setDepth(2);
    // red hexes breathe a little, so danger catches the eye without a word on the board
    this.tweens.add({ targets: this.danger, alpha: 0.55, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.me = this.add.image(0, 0, this.animal('deer')).setOrigin(0.5, 1).setDepth(20);
    this.fawn = this.add.image(0, 0, this.animal('deer')).setOrigin(0.5, 1).setDepth(21).setVisible(false);
    for (let i = 0; i < 2; i++) this.mates.push(this.add.image(0, 0, this.animal('deer')).setOrigin(0.5, 1).setDepth(19).setFlipX(i === 1));
    this.cameras.main.setBackgroundColor(INK);
    // a swipe (to zoom between the area and the world) is not a tap
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => { if (Math.hypot(p.upX - p.downX, p.upY - p.downY) < 14) this.tapAt(p.worldX, p.worldY); });
    this.resolveReady(this);
  }

  /** The board's box in css pixels, and the screen's pixel density. */
  layout(w: number, h: number, dpr: number) {
    this.w = w; this.h = h; this.dpr = dpr;
    if (this.view) this.draw(true);
  }

  isBusy() { return this.busy; }

  sync(v: HexView) {
    const prev = this.view;
    this.view = v;
    if (!this.ground) return;
    if (this.busy) return; // the move playing now draws the newest view when it ends
    const moved = prev && (this.shown.q !== v.m.at.q || this.shown.r !== v.m.at.r);
    const newTurn = prev && v.m.turn !== this.shownTurn;
    const ringsChanged = prev && prev.rings !== v.rings;
    if (!prev || prev.m.key !== v.m.key || ringsChanged) { this.shown = v.m.at; this.shownTurn = v.m.turn; this.draw(true); return; }
    // a herd walks up to three spots a turn (his pick, Dec 22), so a walk that far still plays, not jumps
    if (moved && !v.still && dist(this.shown, v.m.at) <= 3) { void this.playStep(this.shown, v); return; }
    if (moved) { this.shown = v.m.at; this.shownTurn = v.m.turn; this.draw(true); return; }
    if (newTurn && !v.still) {
      this.shownTurn = v.m.turn;
      this.draw(false);
      if (v.m.last === 'eat') void this.munch();
      if (v.m.last === 'rest') void this.settle();
      return;
    }
    this.shownTurn = v.m.turn;
    this.draw(false);
  }

  // ---- drawing ------------------------------------------------------------------------------------------------------

  /** Hex size: the rings you see, plus a sliver of the next, across the width; never taller than the box. */
  private fitSize(rings: 1 | 2) {
    const fit = this.view?.m.fit;
    if (fit) {
      // his note (Dec 22: "Why does the map zoom in and out ... I like the zoomed in version better"): a taller menu
      // makes the board's box shorter for a moment. The spots keep the size the tallest box gave them at this width,
      // so the board only crops at its edges, around you, and never zooms out.
      if (this.w !== this.tallFor) { this.tallFor = this.w; this.tallH = 0; }
      this.tallH = Math.max(this.tallH, this.h);
      return Math.max(24, Math.min(this.w / fit.w, this.tallH / fit.h));
    }
    // the outer ring may run a little off the sides: it is only a guess (two rings) or fog (one ring)
    const across = 2 * rings + 0.7;
    const byW = this.w / (across * Math.sqrt(3));
    const byH = this.h / (3 * rings + 2 + 0.3);
    return Math.max(24, Math.min(byW, byH));
  }

  private at(h: Hex): Pt { const p = toXY(h); return { x: p.x * this.size, y: p.y * this.size }; }

  private corners(c: Pt, s: number): Phaser.Math.Vector2[] {
    const out: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); out.push(new Phaser.Math.Vector2(c.x + s * Math.cos(a), c.y + s * Math.sin(a))); }
    return out;
  }

  private draw(recentre: boolean) {
    const v = this.view!;
    const m = v.m;
    this.size = this.fitSize(v.rings);
    const cam = this.cameras.main;
    cam.setZoom(this.dpr);
    if (recentre) { const c = this.at(m.look ?? m.at); cam.centerOn(c.x, c.y); }
    const g = this.ground, d = this.danger, mk = this.marks;
    g.clear(); d.clear(); mk.clear();
    for (const i of this.icons) i.destroy();
    this.icons = [];
    const inset = this.size * 0.94;
    const px = Math.max(1, Math.round(this.size / 22)); // one art pixel on the board
    const listed = new Map(m.hexes.map((b) => [key(b.h), b]));
    this.hasSteps = !m.ended && m.hexes.some((x) => x.step);
    for (const h of around(m.look ?? m.at, Math.max(m.fogTo, v.rings + 3))) {
      const b: BoardHex = listed.get(key(h)) ?? { h, terrain: terrainOf(h, m.seed), seen: 'fog', band: null };
      const c = this.at(h);
      const col = SEASON_GROUND[m.season]?.[b.terrain] ?? GROUND[b.terrain];
      const pts = this.corners(c, inset);
      g.fillStyle(col.fill, 1).fillPoints(pts, true);
      this.texture(g, h, c, b.terrain, px, col.mark);
      // a lighter rim on top, so each hex reads as a raised tile
      g.lineStyle(px, 0xffffff, 0.16).beginPath();
      g.moveTo(pts[3].x, pts[3].y); g.lineTo(pts[4].x, pts[4].y); g.lineTo(pts[5].x, pts[5].y); g.strokePath();
      if (b.seen === 'fog') {
        g.fillStyle(INK, 0.72).fillPoints(pts, true);
        continue;
      }
      const here = h.q === m.at.q && h.r === m.at.r;
      if (b.cover) this.leaves(g, h, c, inset, px, b.cover);
      if (b.crop) this.crop(c, b.crop.sprite, b.crop.left, b.crop.max, here);
      if (b.mate) this.mateOn(mk, c, px, v.m.herd.player);
      // danger: the colour of the hex itself
      const guess = b.seen === 'guess';
      if (b.band && b.band !== 'calm') {
        const colr = b.band === 'danger' ? RED : AMBER;
        d.fillStyle(colr, guess ? 0.16 : b.band === 'danger' ? 0.34 : 0.26).fillPoints(pts, true);
        d.lineStyle(guess ? px * 2 : px * 3, colr, guess ? 0.55 : 0.95).strokePoints(this.corners(c, inset - px * 2), true, true);
        // red also gets stripes, so it never depends on telling the colours apart
        if (b.band === 'danger') this.stripes(d, c, inset - px * 4, px, colr, guess ? 0.3 : 0.55);
      }
      if (guess) g.fillStyle(INK, 0.22).fillPoints(pts, true);
      // you can step there this turn: a bright rim with a dark edge, so it reads before any tap (his note, Dec 22);
      // the spots out of reach this turn sit a little darker, so the walkable ones stand out
      if (!m.ended && !here) {
        if (b.step) {
          const ring = this.corners(c, inset - px * 5);
          mk.lineStyle(px * 3, INK, 0.45).strokePoints(ring, true, true);
          mk.lineStyle(px * 2, 0xfff6d8, 0.85).strokePoints(ring, true, true);
        } else if (!guess && this.hasSteps) g.fillStyle(INK, 0.22).fillPoints(pts, true);
      }
      // the place your goal points at: a small gold flag at the top
      if (b.goal) {
        const fx = c.x + this.size * 0.32, fy = c.y - this.size * 0.62;
        mk.fillStyle(INK, 1).fillRect(fx - px, fy - px, px * 3, px * 12);
        mk.fillStyle(0xe9ecf5, 1).fillRect(fx, fy, px, px * 10);
        mk.fillStyle(GOLD, 1).fillTriangle(fx + px, fy, fx + px * 8, fy + px * 3, fx + px, fy + px * 6);
      }
      // a trail: a worn path of pale dots from one side of the hex to the other
      if (b.trail) {
        const t = toXY(b.trail);
        const len = Math.hypot(t.x, t.y) || 1;
        const ux = t.x / len, uy = t.y / len;
        for (let k = -3; k <= 3; k++) {
          const x = c.x + ux * k * this.size * 0.3, y = c.y + uy * k * this.size * 0.3;
          mk.fillStyle(INK, 0.5).fillRect(x - px * 1.5, y - px * 0.5, px * 4, px * 3);
          mk.fillStyle(0xe8d8a8, 0.95).fillRect(x - px, y - px, px * 3, px * 2);
        }
      }
      if (b.label) this.label(c, b.label, here);
    }
    // the hex you picked, in gold
    if (v.picked) {
      const c = this.at(v.picked);
      mk.lineStyle(px * 3, GOLD, 1).strokePoints(this.corners(c, inset - px), true, true);
      mk.lineStyle(px, INK, 1).strokePoints(this.corners(c, inset + px), true, true);
    }
    if (!this.busy) this.placeHerd(this.at(m.at));
  }

  /** A place's name on a small dark tab at the bottom of its hex (only names you need to read: the places next door). */
  private label(c: Pt, text: string, here: boolean) {
    const fs = this.size >= 60 ? 12 : 10;
    const t = this.add.text(c.x, c.y + this.size * (here ? 0.86 : 0.6), text, {
      fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: `${fs}px`, color: '#e9ecf5',
      backgroundColor: 'rgba(15,17,26,0.82)', padding: { x: 4, y: 2 }, resolution: this.dpr,
    }).setOrigin(0.5, 0.5).setDepth(25);
    const max = this.size * 1.6;
    if (t.width > max) t.setText(text.length > 12 ? `${text.slice(0, 11)}…` : text);
    this.icons.push(t as unknown as Phaser.GameObjects.Image);
  }

  /** Diagonal stripes clipped to a hex: drawn as short segments inside the hex's inner circle. */
  private stripes(g: Phaser.GameObjects.Graphics, c: Pt, s: number, px: number, col: number, alpha: number) {
    const rIn = s * Math.sqrt(3) / 2 - px;
    g.lineStyle(px * 2, col, alpha);
    for (let k = -4; k <= 4; k++) {
      const off = k * s * 0.26; // distance from centre, across the stripes
      if (Math.abs(off) >= rIn) continue;
      const half = Math.sqrt(rIn * rIn - off * off);
      // stripes run at 45 degrees: along (1, -1), offset along (1, 1)
      const ox = c.x + off * Math.SQRT1_2, oy = c.y + off * Math.SQRT1_2;
      g.lineBetween(ox - half * Math.SQRT1_2, oy + half * Math.SQRT1_2, ox + half * Math.SQRT1_2, oy - half * Math.SQRT1_2);
    }
  }

  /** A few marks of the ground's own, the same every time for a hex. */
  private texture(g: Phaser.GameObjects.Graphics, h: Hex, c: Pt, t: Terrain, px: number, col: number) {
    const r = (i: number) => { const x = Math.sin((h.q * 12.9898 + h.r * 78.233 + i * 37.719) * 43758.5453); return x - Math.floor(x); };
    const s = this.size;
    for (let i = 0; i < 5; i++) {
      const x = c.x + (r(i) - 0.5) * s * 1.1, y = c.y + (r(i + 9) - 0.5) * s * 0.9;
      if (t === 'water') { g.fillStyle(col, 0.7).fillRect(x, y, px * 4, px); g.fillRect(x + px * 2, y - px, px * 2, px); }
      else if (t === 'forest') { g.fillStyle(col, 1).fillTriangle(x, y - px * 6, x - px * 3, y, x + px * 3, y); g.fillRect(x - px / 2, y, px, px * 2); }
      else if (t === 'rock') { g.fillStyle(col, 1).fillRect(x, y, px * 3, px * 2); g.fillStyle(0xb8c2d0, 1).fillRect(x, y, px, px); }
      else { g.fillStyle(col, 1).fillRect(x, y, px, px * 2); g.fillRect(x + px * 2, y + px, px, px); }
    }
  }

  /** His pick (Dec 22, the tile glows' cover): leaves shade the hex, denser with more cover, so cover reads at a
   * glance. Pairs of dark leaf pixels on a grid, kept off the hex's rim. */
  private leaves(g: Phaser.GameObjects.Graphics, h: Hex, c: Pt, inset: number, px: number, cover: number) {
    const step = this.size * [0, 0.42, 0.3, 0.21][Math.min(3, cover)];
    if (!step) return;
    if (cover >= 3) g.fillStyle(0x1d3a22, 0.18).fillPoints(this.corners(c, inset), true);
    const r = inset * 0.82, half = r * Math.sqrt(3) / 2;
    const shift = ((h.q * 7 + h.r * 13) % 5) * px;
    for (let y = -r; y <= r; y += step) {
      const row = Math.round((y + r) / step);
      for (let x = -half + (row % 2 ? step / 2 : 0) + shift % step; x <= half; x += step) {
        if (Math.abs(x) > half || Math.abs(y) > r - Math.abs(x) * 0.577) continue;
        const X = Math.round(c.x + x), Y = Math.round(c.y + y);
        g.fillStyle(0x2f6038, 1).fillRect(X, Y, px * 2, px * 2);
        g.fillStyle(0x24492b, 1).fillRect(X + px * 2, Y + px * 2, px * 2, px * 2);
      }
    }
  }

  /** A mate on this hex: one of your kind, standing, with a small pixel heart over it. */
  private mateOn(mk: Phaser.GameObjects.Graphics, c: Pt, px: number, player: SpriteId) {
    const sc = this.beastScale();
    const img = this.add.image(c.x + this.size * 0.12, c.y + this.size * 0.45, this.animal(player)).setOrigin(0.5, 1).setScale(sc).setFlipX(true).setDepth(6);
    this.icons.push(img);
    // the heart floats just over its head, with a thin dark outline so it reads on any ground
    const p2 = px * 2;
    const hx = c.x + this.size * 0.12 - p2 * 2.5, hy = c.y + this.size * 0.45 - 16 * sc - p2 * 6;
    const rows = [[0, 0, 2], [3, 0, 2], [0, 1, 5], [1, 2, 3], [2, 3, 1]];
    mk.fillStyle(INK, 1);
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (const [dx, dy, w] of rows) mk.fillRect(hx + (dx + ox) * p2, hy + (dy + oy) * p2, w * p2, p2);
    mk.fillStyle(0xe8728f, 1);
    for (const [dx, dy, w] of rows) mk.fillRect(hx + dx * p2, hy + dy * p2, w * p2, p2);
  }

  private crop(c: Pt, sprite: FoodSpriteId, left: number, max: number, here: boolean) {
    if (max <= 0) return;
    const scale = this.size >= 60 ? 3 : 2;
    // his pick (Dec 22, painted in): food is clumps you can count, scattered over the hex (on your own hex, above you)
    if (this.view?.m.clumps) {
      const spots = here ? [[-0.42, -0.5], [0.4, -0.45], [0, -0.68]] : [[-0.3, -0.22], [0.3, -0.05], [-0.06, 0.24]];
      for (let i = 0; i < left && i < spots.length; i++) {
        const img = this.add.image(c.x + spots[i][0] * this.size, c.y + spots[i][1] * this.size, this.food(sprite)).setScale(scale).setDepth(5);
        this.icons.push(img);
      }
      return;
    }
    const gap = 8 * scale + 2;
    const y = c.y - this.size * (here ? 0.5 : 0.22);
    for (let i = 0; i < max; i++) {
      const x = c.x + (i - (max - 1) / 2) * gap;
      const img = this.add.image(x, y, this.food(sprite)).setScale(scale).setDepth(5).setAlpha(i < left ? 1 : 0.3);
      this.icons.push(img);
    }
  }

  /** Animals stay the same size on either board (art pixels of 2 or 3 screen pixels), so a big hex is roomier, not a zoom. */
  private beastScale() { return this.size >= 60 ? 3 : 2; }

  private placeHerd(c: Pt) {
    const sc = this.beastScale();
    this.me.setScale(sc).setPosition(c.x, c.y + this.size * 0.62).setAlpha(1);
    const ms = sc - 0.5, off = 8 * sc + 10;
    this.mates[0].setScale(ms).setPosition(c.x - off, c.y + this.size * 0.4);
    this.mates[1].setScale(ms).setPosition(c.x + off, c.y + this.size * 0.4);
    const herd = this.view?.m.herd;
    if (herd) {
      const k = this.animal(herd.player);
      for (const img of [this.me, ...this.mates, this.fawn]) if (img.texture.key !== k) img.setTexture(k);
      // his note (Dec 22): on the game's board you stand alone, herd and pack species too, so the board stays clear;
      // the herd or pack still shows in full on the scene. Only the old preview board draws them.
      const lone = !!this.view?.m.clumps || !!this.view?.m.look;
      this.mates[0].setVisible(!lone && herd.mates >= 1); this.mates[1].setVisible(!lone && herd.mates >= 2);
    }
    // your young at your feet
    this.fawn.setVisible(!!herd?.young).setScale(sc / 2).setPosition(c.x + 8 * sc * 0.55, c.y + this.size * 0.7);
  }

  // ---- motion -------------------------------------------------------------------------------------------------------

  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise((res) => this.tweens.add({ ...cfg, onComplete: () => res() }));
  }

  private async playStep(from: Hex, v: HexView) {
    this.busy = true;
    const a = this.at(from), b = this.at(v.m.at);
    const cam = this.cameras.main;
    // draw around the new hex first (it covers the old one too), then hop the herd across and slide the board
    this.size = this.fitSize(v.rings);
    this.draw(false);
    this.placeHerd(a);
    const dx = b.x - a.x, dy = b.y - a.y;
    const far = Math.max(0, dist(from, v.m.at) - 2) * 160;
    cam.pan(b.x, b.y, 520 + far, 'Sine.easeInOut');
    const hop = (img: Phaser.GameObjects.Image, delay: number) => this.tween({
      targets: img, x: img.x + dx, y: img.y + dy, duration: 480 + far, delay, ease: 'Sine.easeInOut',
    });
    this.me.setFlipX(dx < 0);
    await Promise.all([hop(this.me, 0), hop(this.mates[0], 90), hop(this.mates[1], 160), hop(this.fawn, 40)]);
    this.busy = false;
    this.shown = v.m.at; this.shownTurn = v.m.turn;
    this.draw(true);
    // the view may have moved on while the herd hopped
    const now = this.view!;
    if (now !== v) this.sync(now);
  }

  private async munch() {
    this.busy = true;
    const y = this.me.y;
    for (let i = 0; i < 3; i++) {
      await this.tween({ targets: this.me, y: y + this.size * 0.06, duration: 110, yoyo: true, ease: 'Sine.easeInOut' });
    }
    this.busy = false;
  }

  private async settle() {
    this.busy = true;
    await this.tween({ targets: [this.me, ...this.mates], scaleY: '*=0.8', duration: 260, yoyo: true, hold: 300, ease: 'Sine.easeInOut' });
    this.busy = false;
    this.draw(false);
  }

  /** The wolves break out of the hex they came from, lunge, and are gone again. */
  private async attack(from: Hex) {
    this.busy = true;
    const a = this.at(from), b = this.at(this.view!.m.at);
    const sc = this.beastScale();
    const wolves = [0, 1, 2].map((i) => this.add.image(a.x + (i - 1) * this.size * 0.4, a.y + this.size * (0.5 + (i % 2) * 0.15), this.animal('wolf'))
      .setOrigin(0.5, 1).setScale(sc).setDepth(30).setAlpha(0).setFlipX(b.x < a.x));
    const flash = this.add.graphics().setDepth(29);
    flash.fillStyle(RED, 0.35).fillPoints(this.corners(b, this.size * 0.94), true);
    await this.tween({ targets: wolves, alpha: 1, duration: 160 });
    await this.tween({ targets: wolves, x: `+=${(b.x - a.x) * 0.55}`, y: `+=${(b.y - a.y) * 0.55}`, duration: 260, ease: 'Quad.easeIn' });
    this.cameras.main.shake(180, 0.006 / this.dpr);
    await this.tween({ targets: [this.me, ...this.mates], x: '+=4', duration: 50, yoyo: true, repeat: 2 });
    await this.tween({ targets: wolves, alpha: 0, x: `-=${(b.x - a.x) * 0.3}`, y: `-=${(b.y - a.y) * 0.3}`, duration: 500, delay: 250 });
    await this.tween({ targets: flash, alpha: 0, duration: 300 });
    wolves.forEach((w) => w.destroy()); flash.destroy();
    this.busy = false;
  }

  // ---- taps and textures --------------------------------------------------------------------------------------------

  private tapAt(x: number, y: number) {
    if (!this.view || this.busy) return;
    // world point to axial, rounded to the nearest hex
    const q = (Math.sqrt(3) / 3 * x - y / 3) / this.size, r = (2 / 3 * y) / this.size;
    let rq = Math.round(q), rr = Math.round(r); const rs = Math.round(-q - r);
    const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - (-q - r));
    if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
    this.onTap({ q: rq, r: rr });
  }

  /** For checks: where a hex sits on the screen, in css pixels from the board's top left. */
  screenOf(h: Hex): Pt {
    const cam = this.cameras.main; const p = this.at(h);
    return { x: (p.x - cam.worldView.x) * cam.zoom / this.dpr, y: (p.y - cam.worldView.y) * cam.zoom / this.dpr };
  }

  /** For the tour's arrow: a hex's size on the screen, in css pixels from its centre to a corner. */
  cssSize(): number { return this.size * this.cameras.main.zoom / this.dpr; }

  private hasSteps = false;
  private tallFor = 0;
  private tallH = 0;

  debug() { return { size: this.size, at: this.view?.m.at, shown: key(this.shown), busy: this.busy, hexes: this.view?.m.hexes.filter((b) => b.id).map((b) => ({ id: b.id, h: b.h, step: !!b.step, seen: b.seen, cover: b.cover ?? 0, food: b.crop?.left ?? 0, mate: !!b.mate })) }; }

  private food(id: FoodSpriteId): string {
    const k = `food-${id}`;
    if (this.textures.exists(k)) return k;
    const rows = FOOD_SPRITES[id] ?? FOOD_SPRITES.grass;
    const c = document.createElement('canvas');
    c.width = 8; c.height = 8;
    const g = c.getContext('2d');
    if (g) rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.' && PAL[ch]) { g.fillStyle = PAL[ch]; g.fillRect(i, j, 1, 1); } }));
    this.textures.addCanvas(k, c)?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    return k;
  }

  private animal(id: SpriteId): string {
    const k = `hexbeast-${id}`;
    if (this.textures.exists(k)) return k;
    const rows = SPRITES[id];
    const top = Math.max(0, rows.findIndex((r) => /[^.]/.test(r)));
    let bottom = rows.length - 1;
    while (bottom > top && !/[^.]/.test(rows[bottom])) bottom--;
    const c = document.createElement('canvas');
    c.width = 16; c.height = bottom - top + 1;
    const g = c.getContext('2d');
    if (g) for (let j = top; j <= bottom; j++) [...rows[j]].forEach((ch, i) => { if (ch !== '.' && PAL[ch]) { g.fillStyle = PAL[ch]; g.fillRect(i, j - top, 1, 1); } });
    this.textures.addCanvas(k, c)?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    return k;
  }
}
