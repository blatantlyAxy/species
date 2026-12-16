import * as Phaser from 'phaser';
import { MAP_H, MAP_W, TILE_ORDER, seasonOf, type Pos } from './rules';
import { store, type Show } from './store';
import { T, paintDeer, paintTileset } from './textures';
import { playSfx } from '../../../src/ui/sound/audio';

/** Path dots by the turn they land in: this turn, next turn, later. Same colours as the panel's key. */
export const TURN_COLOURS = [0xffd34e, 0xff8a3d, 0x9aa0b8];
const STEP_MS = 170;

const centre = (p: Pos) => ({ x: p.x * T + T / 2, y: p.y * T + T / 2 });

export class MeadowScene extends Phaser.Scene {
  private layer!: Phaser.Tilemaps.TilemapLayer;
  private tilesCanvas = document.createElement('canvas');
  private tilesTex!: Phaser.Textures.CanvasTexture;
  private deer!: Phaser.GameObjects.Image;
  private path!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private season = -1;
  private seenVersion = -1;
  private dragFrom: { x: number; y: number; sx: number; sy: number } | null = null;
  private dragged = false;
  private following = false;
  private lastStepSound = 0;

  constructor() { super('meadow'); }

  create() {
    const s = store.s;
    this.season = seasonOf(s.turn);
    paintTileset(this.tilesCanvas, this.season);
    this.tilesTex = this.textures.addCanvas('tiles', this.tilesCanvas)!;
    const deerCanvas = document.createElement('canvas');
    paintDeer(deerCanvas);
    this.textures.addCanvas('deer', deerCanvas);

    const map = this.make.tilemap({ data: this.tileData(), tileWidth: T, tileHeight: T });
    const set = map.addTilesetImage('tiles', 'tiles', T, T, 0, 0)!;
    this.layer = map.createLayer(0, set, 0, 0) as Phaser.Tilemaps.TilemapLayer;

    this.path = this.add.graphics().setDepth(5);
    this.fx = this.add.graphics().setDepth(20);
    const at = centre(s.deer);
    this.deer = this.add.image(at.x, at.y - 3, 'deer').setDepth(10).setFlipX(s.facing < 0);

    const cam = this.cameras.main;
    cam.setRoundPixels(true);
    this.fit();
    this.follow();
    this.scale.on('resize', () => this.fit());

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragFrom = { x: p.x, y: p.y, sx: cam.scrollX, sy: cam.scrollY };
      this.dragged = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.dragFrom || !p.isDown) return;
      const dx = p.x - this.dragFrom.x, dy = p.y - this.dragFrom.y;
      if (!this.dragged && Math.hypot(dx, dy) < 10) return;
      this.dragged = true;
      cam.stopFollow();
      this.following = false;
      cam.setScroll(this.dragFrom.sx - dx / cam.zoom, this.dragFrom.sy - dy / cam.zoom);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const wasDrag = this.dragged;
      this.dragFrom = null;
      this.dragged = false;
      if (wasDrag) return;
      const w = cam.getWorldPoint(p.x, p.y);
      store.tapTile({ x: Math.floor(w.x / T), y: Math.floor(w.y / T) });
    });

    const off = store.onShow((sh) => this.play(sh));
    this.events.once('destroy', off);
    this.redraw();
  }

  /** Whole-number zoom so pixels stay square: about eight tiles across a phone, nine tiles tall on a wide screen.
   *  When the meadow is narrower or shorter than the view, it sits in the middle instead of against one edge. */
  private fit() {
    const { width, height } = this.scale.gameSize;
    const z = Math.max(2, Math.min(Math.floor(width / (T * 8)), Math.floor(height / (T * 9))));
    const cam = this.cameras.main.setZoom(z);
    const mw = MAP_W * T, mh = MAP_H * T, vw = width / z, vh = height / z;
    const bx = vw > mw ? -(vw - mw) / 2 : 0, by = vh > mh ? -(vh - mh) / 2 : 0;
    cam.setBounds(bx, by, Math.max(mw, vw), Math.max(mh, vh));
  }

  private tileData(): number[][] {
    return store.s.tiles.map((row) => row.map((k) => TILE_ORDER.indexOf(k)));
  }

  update() {
    if (store.version !== this.seenVersion) { this.seenVersion = store.version; this.redraw(); }
  }

  /** Bring the tiles and the path dots in line with the state. */
  private redraw() {
    const s = store.s;
    s.tiles.forEach((row, y) => row.forEach((k, x) => {
      const i = TILE_ORDER.indexOf(k);
      if (this.layer.getTileAt(x, y)?.index !== i) this.layer.putTileAt(i, x, y);
    }));
    const season = seasonOf(s.turn);
    if (season !== this.season) { this.season = season; paintTileset(this.tilesCanvas, season); this.tilesTex.refresh(); }

    const g = this.path.clear();
    const plan = store.plan;
    if (!plan) return;
    for (const st of plan.steps) {
      const c = centre(st);
      const col = TURN_COLOURS[Math.min(st.turn, 2)];
      g.fillStyle(0x1a1c2c, 0.55).fillRect(c.x - 2, c.y - 1, 4, 4);
      g.fillStyle(col, 1).fillRect(c.x - 2, c.y - 2, 4, 4);
    }
    // a marker where each new turn begins along the way
    for (let i = 1; i < plan.steps.length; i++) {
      if (plan.steps[i].turn === plan.steps[i - 1].turn) continue;
      const c = centre(plan.steps[i]);
      g.lineStyle(1, TURN_COLOURS[Math.min(plan.steps[i].turn, 2)], 1).strokeRect(c.x - 4.5, c.y - 4.5, 9, 9);
    }
    const end = plan.steps[plan.steps.length - 1];
    if (end) {
      const col = TURN_COLOURS[Math.min(end.turn, 2)];
      g.lineStyle(1, col, 1).strokeRect(end.x * T + 0.5, end.y * T + 0.5, T - 1, T - 1);
    }
  }

  private play(sh: Show): Promise<void> {
    if (sh.kind === 'step') {
      if (!this.following) this.follow();
      return this.hop(sh.to, sh.turnEnded, sh.seasonChanged);
    }
    if (sh.kind === 'eat') return this.eatShow();
    if (sh.kind === 'rest') return this.restShow();
    if (sh.kind === 'season') { playSfx('season'); this.pulse(0xffffff); return this.wait(250); }
    if (sh.kind === 'reset') {
      const c = centre(store.s.deer);
      this.deer.setPosition(c.x, c.y - 3).setFlipX(false);
      this.follow();
      playSfx('born');
    }
    return Promise.resolve();
  }

  private follow() { this.cameras.main.startFollow(this.deer, true, 0.2, 0.2); this.following = true; }

  private wait(ms: number) { return new Promise<void>((r) => this.time.delayedCall(ms, r)); }

  private hop(to: Pos, turnEnded: boolean, seasonChanged: boolean): Promise<void> {
    this.deer.setFlipX(store.s.facing < 0);
    const from = { x: this.deer.x, y: this.deer.y + 3 };
    const c = centre(to);
    if (turnEnded) { playSfx('whoosh'); this.pulse(0xffd34e); }
    if (seasonChanged) playSfx('season');
    // the footstep sound runs about 0.4 s, so it plays at most once in that time rather than piling up
    if (this.time.now - this.lastStepSound > 380) { playSfx('step'); this.lastStepSound = this.time.now; }
    return new Promise((resolve) => {
      this.tweens.addCounter({
        from: 0, to: 1, duration: STEP_MS + (turnEnded ? 220 : 0), ease: 'Sine.easeInOut',
        onUpdate: (tw) => {
          const k = tw.getValue() ?? 0;
          this.deer.setPosition(from.x + (c.x - from.x) * k, from.y + (c.y - from.y) * k - 3 - Math.sin(k * Math.PI) * 2.5);
        },
        onComplete: () => { this.deer.setPosition(c.x, c.y - 3); resolve(); },
      });
    });
  }

  /** A ring that opens out from the deer: a turn has passed. */
  private pulse(colour: number) {
    const ring = { r: 4, a: 1 };
    this.tweens.add({
      targets: ring, r: 14, a: 0, duration: 420, ease: 'Cubic.easeOut',
      onUpdate: () => { this.fx.clear().lineStyle(1, colour, ring.a).strokeCircle(this.deer.x, this.deer.y + 3, ring.r); },
      onComplete: () => this.fx.clear(),
    });
  }

  private eatShow(): Promise<void> {
    playSfx('eat_munch');
    const base = this.deer.y;
    for (let i = 0; i < 7; i++) {
      const bit = this.add.rectangle(this.deer.x + (store.s.facing > 0 ? 5 : -5), base + 6, 1, 1, i % 3 ? 0x4e9a48 : 0xf2a2b0).setDepth(15);
      this.tweens.add({ targets: bit, x: bit.x + (Math.random() - 0.5) * 10, y: bit.y - 4 - Math.random() * 6, alpha: 0, duration: 520, delay: i * 60, onComplete: () => bit.destroy() });
    }
    return new Promise((resolve) => {
      this.tweens.add({ targets: this.deer, y: base + 1.5, duration: 110, yoyo: true, repeat: 3, onComplete: () => { this.deer.y = base; this.pulse(0x6fdc7a); resolve(); } });
    });
  }

  private restShow(): Promise<void> {
    playSfx('rest');
    for (let i = 0; i < 3; i++) {
      const z = this.add.text(this.deer.x + 4, this.deer.y - 6, 'z', { fontFamily: 'monospace', fontSize: '8px', color: '#5ec2ff' })
        .setDepth(15).setResolution(4);
      this.tweens.add({ targets: z, x: z.x + 3 + i * 2, y: z.y - 8, alpha: 0, duration: 700, delay: i * 220, onComplete: () => z.destroy() });
    }
    return new Promise((resolve) => {
      this.tweens.add({ targets: this.deer, scaleY: 0.85, duration: 260, yoyo: true, onComplete: () => { this.pulse(0x5ec2ff); resolve(); } });
    });
  }
}
