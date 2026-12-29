// 2.8.0 groundwork: the tile map drawn by Phaser. The land is the same picture as before (paintMap in mapArt.ts,
// without the animal); Phaser adds your animal on top as its own sprite, so it can walk the trail tile by tile,
// breathe while it waits, and squash a little as it lands. Game rules are untouched: a walk is only the picture of
// a Travel the game already allows.
import * as Phaser from 'phaser';
import { PAL, SPRITES } from '../pixel/art';
import type { SpriteId } from '../pixel/art';
import { MAP_H, MAP_W, MARK_R, toRGBA } from '../pixel/mapArt';
import type { MapPicture, Rect } from '../pixel/mapArt';
import { MOVE, type Pt } from './walk';

const GOLD = 0xffd34e;
const INK = 0x1a1c2c;

/** Where the animal's feet go when it stands on a place (or a tile): just above the marker, as the old map drew it. */
const feet = (p: Pt) => ({ x: p.x, y: p.y - MARK_R });

export class MapScene extends Phaser.Scene {
  /** Resolves once Phaser has made the scene, so the React side can talk to it. */
  readonly ready: Promise<this>;
  private resolveReady!: (s: this) => void;
  private landCanvas = document.createElement('canvas');
  private land!: Phaser.Textures.CanvasTexture;
  private animal!: Phaser.GameObjects.Image;
  private shadow!: Phaser.GameObjects.Ellipse;
  private trail!: Phaser.GameObjects.Graphics;
  private breathe?: Phaser.Tweens.Tween;
  private spriteId: SpriteId | null = null;
  private walking = false;

  constructor(private view: Rect) {
    super('map');
    this.ready = new Promise((r) => { this.resolveReady = r; });
  }

  create() {
    this.landCanvas.width = MAP_W;
    this.landCanvas.height = MAP_H;
    this.land = this.textures.addCanvas('land', this.landCanvas)!;
    this.add.image(0, 0, 'land').setOrigin(0, 0);
    this.trail = this.add.graphics().setDepth(5);
    this.shadow = this.add.ellipse(0, 0, 9, 2.5, 0x000000, 0.35).setDepth(9).setVisible(false);
    this.animal = this.add.image(0, 0, '__WHITE').setOrigin(0.5, 1).setDepth(10).setVisible(false);
    const cam = this.cameras.main;
    cam.setOrigin(0, 0).setZoom(MOVE.detail).setScroll(this.view.x, this.view.y);
    this.resolveReady(this);
  }

  /** Bring the picture in line with the game: the land, the camera's window, and where the animal stands. */
  sync(pic: MapPicture, view: Rect, sprite: SpriteId | null | undefined, here: Pt | null) {
    const ctx = this.landCanvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(MAP_W, MAP_H);
      img.data.set(toRGBA(pic));
      ctx.putImageData(img, 0, 0);
      this.land.refresh();
    }
    this.setSprite(sprite ?? null);
    if (this.walking) return;
    this.view = view;
    this.cameras.main.setScroll(view.x, view.y);
    this.stand(here);
  }

  private setSprite(id: SpriteId | null) {
    if (id === this.spriteId) return;
    this.spriteId = id;
    const rows = id ? SPRITES[id] : null;
    if (!rows) { this.animal.setVisible(false); this.shadow.setVisible(false); return; }
    const top = Math.max(0, rows.findIndex((r) => /[^.]/.test(r)));
    let bottom = rows.length - 1;
    while (bottom > top && !/[^.]/.test(rows[bottom])) bottom--;
    const key = `animal-${id}`;
    if (!this.textures.exists(key)) {
      const c = document.createElement('canvas');
      c.width = 16; c.height = bottom - top + 1;
      const g = c.getContext('2d');
      if (g) for (let j = top; j <= bottom; j++) [...rows[j]].forEach((ch, i) => {
        if (ch === '.' || !PAL[ch]) return;
        g.fillStyle = PAL[ch];
        g.fillRect(i, j - top, 1, 1);
      });
      this.textures.addCanvas(key, c);
    }
    this.animal.setTexture(key);
  }

  /** Put the animal on a spot at once, breathing gently while it waits for you. */
  private stand(p: Pt | null, breathe = true) {
    if (!p || !this.spriteId) { this.animal.setVisible(false); this.shadow.setVisible(false); return; }
    const f = feet(p);
    this.animal.setVisible(true).setPosition(f.x, f.y).setScale(1, 1);
    this.shadow.setVisible(true).setPosition(f.x, f.y);
    if (breathe && !this.breathe) {
      this.breathe = this.tweens.add({ targets: this.animal, scaleY: 0.95, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  /**
   * Walk the hops given, one tile at a time, and resolve on the last one. `view` moves the camera's window along
   * with the walk (the corner map follows you to your new place).
   */
  walk(from: Pt, hops: Pt[], view?: Rect): Promise<void> {
    if (!this.spriteId || !hops.length) return Promise.resolve();
    this.walking = true;
    this.breathe?.stop();
    this.breathe = undefined;
    this.stand(from, false);
    const total = hops.length * MOVE.stepMs + MOVE.arriveMs;
    if (view) {
      const cam = this.cameras.main;
      this.tweens.add({ targets: cam, scrollX: view.x, scrollY: view.y, duration: total, ease: 'Sine.easeInOut' });
      this.view = view;
    }
    const marks = MOVE.showPath ? this.drawWay(hops) : [];
    return new Promise((resolve) => {
      let i = 0;
      const next = () => {
        if (i >= hops.length) {
          this.time.delayedCall(MOVE.arriveMs, () => {
            this.trail.clear();
            for (const m of marks) m.destroy();
            this.walking = false;
            this.stand(hops[hops.length - 1]);
            resolve();
          });
          return;
        }
        const a = { x: this.animal.x, y: this.animal.y };
        const b = feet(hops[i]);
        if (b.x !== a.x) this.animal.setFlipX(b.x < a.x);
        const mark = marks[i];
        this.tweens.addCounter({
          from: 0, to: 1, duration: MOVE.stepMs, ease: 'Sine.easeInOut',
          onUpdate: (tw) => {
            const k = tw.getValue() ?? 0;
            const x = a.x + (b.x - a.x) * k; const y = a.y + (b.y - a.y) * k;
            this.animal.setPosition(x, y - Math.sin(k * Math.PI) * MOVE.hopPx).setScale(1, 1);
            this.shadow.setPosition(x, y);
          },
          onComplete: () => {
            if (mark) this.tweens.add({ targets: mark, alpha: 0, duration: 140 });
            // land: a quick squash and back
            this.animal.setScale(1 + MOVE.squash * 0.6, 1 - MOVE.squash);
            this.tweens.add({ targets: this.animal, scaleX: 1, scaleY: 1, duration: MOVE.stepMs * 0.6, ease: 'Back.easeOut' });
            i++;
            next();
          },
        });
      };
      next();
    });
  }

  /** The tiles of the way ahead, as small gold squares with a dark edge. Returns one mark per hop. */
  private drawWay(hops: Pt[]): Phaser.GameObjects.Rectangle[] {
    this.trail.clear();
    const t = MOVE.tile;
    const last = hops[hops.length - 1];
    this.trail.lineStyle(1, GOLD, 0.9).strokeRect(Math.floor(last.x / t) * t + 0.5, Math.floor(last.y / t) * t + 0.5, t - 1, t - 1);
    return hops.slice(0, -1).map((h) => this.add.rectangle(h.x, h.y, 3, 3, GOLD).setStrokeStyle(1, INK).setDepth(6));
  }
}
