// The same meadow as the Phaser test, drawn with PixiJS 8. PixiJS only draws: the tile grid, the camera that follows
// the deer, dragging, and the hop and eat animations are all written here by hand, which is the point of comparing.
import { Application, Container, Graphics, Rectangle, Sprite, Text, Texture, TextureStyle, type Ticker } from 'pixi.js';
import { MAP_H, MAP_W, TILE_ORDER, seasonOf, type Pos } from '../../phaser/src/rules';
import { store, type Show } from '../../phaser/src/store';
import { T, paintDeer, paintTileset } from '../../phaser/src/textures';
import { playSfx } from '../../../src/ui/sound/audio';

export const TURN_COLOURS = [0xffd34e, 0xff8a3d, 0x9aa0b8];
const STEP_MS = 170;
const centre = (p: Pos) => ({ x: p.x * T + T / 2, y: p.y * T + T / 2 });
const ease = (k: number) => 0.5 - Math.cos(k * Math.PI) / 2;

export async function startMeadow(host: HTMLElement): Promise<() => void> {
  TextureStyle.defaultOptions.scaleMode = 'nearest';
  const app = new Application();
  await app.init({ resizeTo: host, background: '#14161f', antialias: false, autoDensity: true, resolution: Math.min(devicePixelRatio, 2) });
  host.appendChild(app.canvas);

  const s = store.s;
  let season = seasonOf(s.turn);
  const tilesCanvas = document.createElement('canvas');
  paintTileset(tilesCanvas, season);
  const sheet = Texture.from(tilesCanvas);
  const frames = TILE_ORDER.map((_, i) => new Texture({ source: sheet.source, frame: new Rectangle(i * T, 0, T, T) }));
  const deerCanvas = document.createElement('canvas');
  paintDeer(deerCanvas);

  const world = new Container();
  app.stage.addChild(world);
  const tiles: Sprite[][] = s.tiles.map((row, y) => row.map((k, x) => {
    const sp = new Sprite(frames[TILE_ORDER.indexOf(k)]);
    sp.position.set(x * T, y * T);
    world.addChild(sp);
    return sp;
  }));
  const path = new Graphics();
  world.addChild(path);
  const deer = new Sprite(Texture.from(deerCanvas));
  deer.anchor.set(0.5, 0.5);
  const at = centre(s.deer);
  deer.position.set(at.x, at.y - 3);
  world.addChild(deer);
  const fx = new Graphics();
  world.addChild(fx);

  // ---- camera: whole-number zoom, follows the deer, can be dragged, centred when the meadow is smaller than the view
  let zoom = 3, camX = 0, camY = 0, following = true;
  const view = () => ({ w: app.screen.width / zoom, h: app.screen.height / zoom });
  const clampCam = () => {
    const { w, h } = view();
    const mw = MAP_W * T, mh = MAP_H * T;
    camX = w >= mw ? -(w - mw) / 2 : Math.max(0, Math.min(mw - w, camX));
    camY = h >= mh ? -(h - mh) / 2 : Math.max(0, Math.min(mh - h, camY));
  };
  const fit = () => {
    zoom = Math.max(2, Math.min(Math.floor(app.screen.width / (T * 8)), Math.floor(app.screen.height / (T * 9))));
    world.scale.set(zoom);
  };
  const aimAtDeer = (k: number) => {
    const { w, h } = view();
    camX += (deer.x - w / 2 - camX) * k;
    camY += (deer.y - h / 2 - camY) * k;
  };
  fit(); aimAtDeer(1); clampCam();
  app.renderer.on('resize', () => { fit(); clampCam(); });

  // ---- a small tween helper on the ticker
  type Tw = { t: number; dur: number; step: (k: number) => void; done: () => void };
  const tweens = new Set<Tw>();
  const tween = (dur: number, step: (k: number) => void) => new Promise<void>((done) => tweens.add({ t: 0, dur, step, done }));
  const wait = (ms: number) => tween(ms, () => {});

  let seen = -1;
  const tick = (tk: Ticker) => {
    for (const tw of [...tweens]) {
      tw.t += tk.deltaMS;
      const k = Math.min(1, tw.t / tw.dur);
      tw.step(k);
      if (k >= 1) { tweens.delete(tw); tw.done(); }
    }
    if (following) aimAtDeer(0.2);
    clampCam();
    world.position.set(Math.round(-camX * zoom), Math.round(-camY * zoom));
    if (store.version !== seen) { seen = store.version; redraw(); }
  };
  app.ticker.add(tick);

  function redraw() {
    const st = store.s;
    st.tiles.forEach((row, y) => row.forEach((k, x) => { tiles[y][x].texture = frames[TILE_ORDER.indexOf(k)]; }));
    const now = seasonOf(st.turn);
    if (now !== season) { season = now; paintTileset(tilesCanvas, season); sheet.source.update(); }
    path.clear();
    const plan = store.plan;
    if (!plan) return;
    for (const p of plan.steps) {
      const c = centre(p);
      path.rect(c.x - 2, c.y - 1, 4, 4).fill({ color: 0x1a1c2c, alpha: 0.55 });
      path.rect(c.x - 2, c.y - 2, 4, 4).fill(TURN_COLOURS[Math.min(p.turn, 2)]);
    }
    for (let i = 1; i < plan.steps.length; i++) {
      if (plan.steps[i].turn === plan.steps[i - 1].turn) continue;
      const c = centre(plan.steps[i]);
      path.rect(c.x - 4.5, c.y - 4.5, 9, 9).stroke({ width: 1, color: TURN_COLOURS[Math.min(plan.steps[i].turn, 2)] });
    }
    const end = plan.steps[plan.steps.length - 1];
    if (end) path.rect(end.x * T + 0.5, end.y * T + 0.5, T - 1, T - 1).stroke({ width: 1, color: TURN_COLOURS[Math.min(end.turn, 2)] });
  }

  // ---- taps and drags
  app.stage.eventMode = 'static';
  app.stage.hitArea = app.screen;
  let down: { x: number; y: number; cx: number; cy: number } | null = null;
  let dragged = false;
  app.stage.on('pointerdown', (e) => { down = { x: e.global.x, y: e.global.y, cx: camX, cy: camY }; dragged = false; });
  app.stage.on('globalpointermove', (e) => {
    if (!down) return;
    const dx = e.global.x - down.x, dy = e.global.y - down.y;
    if (!dragged && Math.hypot(dx, dy) < 10) return;
    dragged = true; following = false;
    camX = down.cx - dx / zoom; camY = down.cy - dy / zoom;
  });
  const up = (e: { global: { x: number; y: number } }) => {
    if (!down) return;
    const wasDrag = dragged;
    down = null; dragged = false;
    if (wasDrag) return;
    const wx = e.global.x / zoom + camX, wy = e.global.y / zoom + camY;
    store.tapTile({ x: Math.floor(wx / T), y: Math.floor(wy / T) });
  };
  app.stage.on('pointerup', up);
  app.stage.on('pointerupoutside', () => { down = null; dragged = false; });

  // ---- animations
  const pulse = (colour: number) => tween(420, (k) => {
    const e = 1 - (1 - k) ** 3;
    fx.clear();
    if (k < 1) fx.circle(deer.x, deer.y + 3, 4 + 10 * e).stroke({ width: 1, color: colour, alpha: 1 - e });
  });

  let lastStep = 0;
  async function hop(to: Pos, turnEnded: boolean, seasonChanged: boolean) {
    following = true;
    deer.scale.x = store.s.facing < 0 ? -1 : 1;
    const from = { x: deer.x, y: deer.y + 3 };
    const c = centre(to);
    if (turnEnded) { playSfx('whoosh'); void pulse(0xffd34e); }
    if (seasonChanged) playSfx('season');
    if (performance.now() - lastStep > 380) { playSfx('step'); lastStep = performance.now(); }
    await tween(STEP_MS + (turnEnded ? 220 : 0), (k) => {
      const e = ease(k);
      deer.position.set(from.x + (c.x - from.x) * e, from.y + (c.y - from.y) * e - 3 - Math.sin(e * Math.PI) * 2.5);
    });
  }

  async function eatShow() {
    playSfx('eat_munch');
    const base = deer.y;
    const bits = Array.from({ length: 7 }, (_, i) => {
      const g = new Graphics().rect(0, 0, 1, 1).fill(i % 3 ? 0x4e9a48 : 0xf2a2b0);
      g.position.set(deer.x + (store.s.facing > 0 ? 5 : -5), base + 6);
      world.addChild(g);
      return { g, dx: (Math.random() - 0.5) * 10, dy: -4 - Math.random() * 6, delay: i * 60 };
    });
    void tween(520 + 6 * 60, (k) => {
      const ms = k * (520 + 360);
      for (const b of bits) {
        const kk = Math.max(0, Math.min(1, (ms - b.delay) / 520));
        b.g.position.set(deer.x + (store.s.facing > 0 ? 5 : -5) + b.dx * kk, base + 6 + b.dy * kk);
        b.g.alpha = 1 - kk;
      }
      if (k >= 1) bits.forEach((b) => b.g.destroy());
    });
    await tween(880, (k) => { deer.y = base + Math.abs(Math.sin(k * Math.PI * 4)) * 1.5; });
    deer.y = base;
    void pulse(0x6fdc7a);
  }

  async function restShow() {
    playSfx('rest');
    for (let i = 0; i < 3; i++) {
      const z = new Text({ text: 'z', style: { fontFamily: 'monospace', fontSize: 32, fill: '#5ec2ff' } });
      z.scale.set(0.25);
      z.position.set(deer.x + 4, deer.y - 6);
      world.addChild(z);
      const x0 = z.x, y0 = z.y;
      void wait(i * 220).then(() => tween(700, (k) => { z.position.set(x0 + (3 + i * 2) * k, y0 - 8 * k); z.alpha = 1 - k; if (k >= 1) z.destroy(); }));
    }
    await tween(520, (k) => { deer.scale.y = 1 - 0.15 * Math.sin(k * Math.PI); });
    void pulse(0x5ec2ff);
  }

  const off = store.onShow(async (sh: Show) => {
    if (sh.kind === 'step') return hop(sh.to, sh.turnEnded, sh.seasonChanged);
    if (sh.kind === 'eat') return eatShow();
    if (sh.kind === 'rest') return restShow();
    if (sh.kind === 'season') { playSfx('season'); void pulse(0xffffff); return wait(250); }
    if (sh.kind === 'reset') {
      const c = centre(store.s.deer);
      deer.position.set(c.x, c.y - 3); deer.scale.set(1, 1); following = true;
      playSfx('born');
    }
  });

  return () => { off(); app.destroy(true, { children: true, texture: true }); };
}
