import { FOE_X, GROUND_Y, PACK_X, PLAYER_LIFT, PLAYER_X, SCENE_W, SPRITE_PX, YOUNG_X, foeTop, isFlying } from './art';
import type { SpriteId } from './art';
import type { SfxId } from '../sound/recipes';

/**
 * 2.4.0: the set pieces. A hunter arriving, and how its attack ended (you got away, it hurt you, it killed you, or
 * it took one of your herd), and your own Hide and Bolt, each play as a short move on the scene: one to two seconds,
 * on its own layer over the picture. Pure: it says what to draw at a time, and PixelScene draws it. Every predator
 * has its arrival and its result moves here as data, and the tests check that; a hunter with none falls back to the
 * plain cut (the 1.12.3 lesson: a missing piece must never break a turn). A tap skips to the end; reduced motion shows
 * only the end. The end state stays on screen until the next turn: the foe gone, you hidden or carried off, a few dark
 * red pixels on the ground where blood was drawn.
 */
export type Outcome = 'safe' | 'hurt' | 'killed';

export interface PieceSpec {
  /** A new key plays the piece once. */
  key: string;
  /** Your animal's sprite. */
  player: SpriteId;
  /** A hunter arriving this turn: its predator id and its sprite. */
  arrive?: { pred: string; foe: SpriteId };
  /** How a hunter's attack ended this turn. mateLost: it took one of your herd instead of you. */
  result?: { pred: string; foe: SpriteId; outcome: Outcome; mateLost?: boolean };
  /** Your own move, when it shows: Hide sinks you into the grass, Bolt dashes you off and back. */
  move?: 'hide' | 'bolt';
  /** Dark red marks left on the ground by the attack, kept for the turn. */
  marks?: 'you' | 'mate';
  /**
   * 2.4.1: arrive and result are one hunter's whole attack (the Test sheet): it comes in and stalks first, then
   * strikes. Without it the result plays first: last turn's hunter strikes, then a new one arrives.
   */
  approachFirst?: boolean;
  /**
   * 2.8.0 groundwork (the hex board's flip, Phaser preview): the moments that are not a hunter's attack, so every
   * time the board turns over to the scene something plays. mate: a mate comes to you (hares box first, a hawk
   * circles in); young: little ones are born (or an egg is laid, or the grown young leave); proud: a rank won or a goal
   * step; startle: hurt by the world; still: the end of a life that no hunter took.
   */
  moment?: { kind: 'mate' | 'young' | 'proud' | 'startle' | 'still' | 'grow'; count?: number; young?: 'born' | 'weaned' | 'laid';
    /** how a mate moment goes (his note: mating, a rival and a mate running off must look different): love, the two of
     * you nuzzle and a heart pops; box, hares box and then a heart; sky, a hawk's mate circles in; rival, a darker one of
     * your kind fights you; away, the mate comes close, then bolts. */
    style?: 'love' | 'box' | 'sky' | 'rival' | 'away';
    /** a rival: you won and it runs off (else it pushes you back) */
    won?: boolean };
}

export interface Actor {
  sprite: SpriteId; x: number; y: number; flip: boolean;
  /** Drawn white: the hit flash. */
  flash?: boolean;
  /** Drawn darker: a rival of your own kind, or a pack wolf behind the lead one. */
  dark?: boolean;
  /** 1 for a small herd-mate, 2 (the default) for a full-size animal. */
  scale?: number;
  /** A shadow on the ground under it. */
  shadow?: boolean;
}

export interface PieceDraw {
  actors: Actor[];
  /** Dark red pixels on the ground. */
  specks: { x: number; y: number }[];
  /** Pale speed lines behind a dive or a dash: x, y and a length along dx, dy. */
  streaks: { x: number; y: number; dx: number; dy: number }[];
  /** Dust: pale pixels kicked up. */
  puffs: { x: number; y: number }[];
  /** Water thrown up by a leaping fish. */
  splash: { x: number; y: number }[];
  /** Grass tufts drawn in front, to hide you. */
  tufts: number[];
  /** A fox's tail showing in the grass before it slinks out. */
  tail: { x: number; y: number } | null;
  /** The whole scene shakes sideways this many pixels (a stoop hitting the ground). */
  shake: number;
  /** The scene leaves these out while the piece draws them. */
  hideFoe: boolean;
  hidePlayer: boolean;
  hideMates: number;
  /** 2.8.0 groundwork: little hearts rising (a mate). */
  hearts: { x: number; y: number }[];
  /** 2.8.0 groundwork: the scene leaves your young out while the piece draws them. */
  hideYoung: boolean;
}

export const SPECK = '#7a1f1f';

const clamp = (u: number) => Math.min(1, Math.max(0, u));
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const ease = (u: number) => 1 - (1 - clamp(u)) ** 2;
const easeIn = (u: number) => clamp(u) ** 2;
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
/** Two quick steps a beat, so a moving animal reads as running and not sliding. */
const stepBob = (t: number) => Math.floor(t / 70) % 2;

const playerTop = (player: SpriteId) => GROUND_Y - SPRITE_PX - (isFlying(player) ? PLAYER_LIFT : 0);
const GROUND_TOP = GROUND_Y - SPRITE_PX;

function blank(): PieceDraw {
  return { actors: [], specks: [], streaks: [], puffs: [], splash: [], tufts: [], tail: null, shake: 0, hideFoe: false, hidePlayer: false, hideMates: 0, hearts: [], hideYoung: false };
}

/** The red marks under you (or where your herd-mate stood), left by a hit. */
function marksFor(kind: 'you' | 'mate'): { x: number; y: number }[] {
  const x = kind === 'you' ? PLAYER_X + 8 : 4;
  return [{ x, y: GROUND_Y + 1 }, { x: x + 5, y: GROUND_Y + 2 }, { x: x + 9, y: GROUND_Y + 1 }, { x: x + 13, y: GROUND_Y + 3 }];
}

/** A little ring of dust around a point, spreading over 300 ms from `at`. */
function dust(t: number, at: number, x: number, y: number, out: PieceDraw['puffs']) {
  const u = seg(t, at, at + 300);
  if (u <= 0 || u >= 1) return;
  const r = 2 + Math.round(u * 7);
  for (const [dx, dy] of [[-1, 0], [1, 0], [-0.7, -0.6], [0.7, -0.6], [0, -1], [-0.4, -0.3], [0.4, -0.3]]) {
    out.push({ x: Math.round(x + dx * r), y: Math.round(y + dy * r * 0.6) });
  }
}

/** The 2-frame white flash on whoever is hit at `at`. */
const flashAt = (t: number, at: number) => (t >= at && t < at + 60) || (t >= at + 120 && t < at + 180);

/** You, hit at `at`: knocked back a few pixels and a stumble, then you settle back. */
function hitYou(spec: PieceSpec, t: number, at: number, d: PieceDraw) {
  const top = playerTop(spec.player);
  const back = Math.round(8 * ease(seg(t, at, at + 150)) * (1 - seg(t, at + 600, at + 900)));
  const stumble = t >= at && t < at + 250 ? 2 : 0;
  d.hidePlayer = true;
  d.actors.push({ sprite: spec.player, x: PLAYER_X - back, y: top + stumble, flip: false, flash: flashAt(t, at), shadow: true });
  dust(t, at, PLAYER_X + 16, GROUND_Y - 4, d.puffs);
  if (t >= at) d.specks.push(...marksFor('you'));
}

/** You standing at your spot, drawn on this layer (while the scene leaves you out). */
const youAt = (spec: PieceSpec, x = PLAYER_X, dy = 0, flip = false): Actor =>
  ({ sprite: spec.player, x, y: playerTop(spec.player) + dy, flip, shadow: true });

// ---------------- arrivals ----------------

type Play = (spec: PieceSpec, t: number) => PieceDraw;

/** A hawk's shadow sweeps over the ground first, then the hawk glides in from the top right to circle. */
const hawkArrive: Play = (spec, t) => {
  const d = blank();
  d.hideFoe = t < 1300;
  const su = seg(t, 0, 600);
  if (su > 0 && su < 1) {
    // its shadow, a dark smudge racing along the ground from the right
    const sx = Math.round(lerp(SCENE_W, PLAYER_X - 10, su));
    d.puffs.push(...[0, 3, 6, 9, 12].map((i) => ({ x: sx + i, y: GROUND_Y - 1 })));
  }
  const u = ease(seg(t, 350, 1300));
  if (t >= 350 && t < 1300) {
    d.actors.push({ sprite: spec.arrive!.foe, x: lerp(SCENE_W + 6, FOE_X, u), y: lerp(-34, foeTop(spec.arrive!.foe), u), flip: true });
  }
  return d;
};

/** Two or three wolves creep in from the right, one after another, crouched low. */
const packArrive: Play = (spec, t) => {
  const d = blank();
  d.hideFoe = t < 1500;
  for (let i = PACK_X.length - 1; i >= 0; i--) {
    const start = i * 400;
    const u = ease(seg(t, start, start + 700));
    if (t < start) continue;
    d.actors.push({ sprite: 'wolf_crouch', x: lerp(SCENE_W + 4, PACK_X[i], u) + (u < 1 ? stepBob(t) : 0), y: GROUND_TOP - (i ? 2 : 0), flip: true, dark: i > 0, shadow: true });
  }
  return d;
};

/** A fox: its tail shows in the grass first, then it slinks out low and stands. */
const foxArrive: Play = (spec, t) => {
  const d = blank();
  d.hideFoe = t < 1200;
  if (t < 600) d.tail = { x: FOE_X + 22 + (Math.floor(t / 150) % 2), y: GROUND_Y - 6 };
  const u = ease(seg(t, 550, 1200));
  if (t >= 550 && t < 1200) d.actors.push({ sprite: spec.arrive!.foe, x: lerp(FOE_X + 34, FOE_X, u), y: GROUND_TOP + Math.round(lerp(6, 0, u)), flip: true, shadow: true });
  return d;
};

/** A walker (a rival, a rival tiger) comes in from the right edge, step by step. */
const walkArrive: Play = (spec, t) => {
  const d = blank();
  d.hideFoe = t < 1000;
  const u = ease(seg(t, 0, 1000));
  if (t < 1000) d.actors.push({ sprite: spec.arrive!.foe, x: lerp(SCENE_W + 2, FOE_X, u), y: foeTop(spec.arrive!.foe) + (u < 1 ? stepBob(t) : 0), flip: true, dark: spec.arrive!.foe === spec.player, shadow: true });
  return d;
};

/** Swallows: a fast swoop down from the sky and up to their spot. */
const swoopArrive: Play = (spec, t) => {
  const d = blank();
  d.hideFoe = t < 700;
  const u = seg(t, 0, 700);
  if (t < 700) {
    const x = lerp(SCENE_W + 6, FOE_X, u);
    const y = foeTop(spec.arrive!.foe) + Math.round(Math.sin(Math.PI * u) * 30) - Math.round((1 - u) * 20);
    d.actors.push({ sprite: spec.arrive!.foe, x, y, flip: true });
    d.streaks.push({ x: x + 30, y: y + 12, dx: 8, dy: -3 });
  }
  return d;
};

/** A trout leaps out of the water in an arc and lands back with a ring of splashes. */
const troutArrive: Play = (spec, t) => {
  const d = blank();
  d.hideFoe = t < 900;
  const u = seg(t, 0, 800);
  if (t < 800) {
    const y = GROUND_TOP - Math.round(Math.sin(Math.PI * u) * 22) + Math.round((1 - u) * 10);
    d.actors.push({ sprite: spec.arrive!.foe, x: lerp(FOE_X + 18, FOE_X, u), y, flip: true });
  }
  for (const at of [0, 780]) {
    const s = seg(t, at, at + 260);
    if (s > 0 && s < 1) for (let i = -3; i <= 3; i++) d.splash.push({ x: FOE_X + 16 + i * Math.round(2 + s * 3), y: GROUND_Y + 2 - Math.round(Math.abs(Math.sin((i + s * 3) * 1.3)) * (1 - s) * 5) });
  }
  return d;
};

/** Crows wheel in: three of them circling down onto the spot. */
const crowsArrive: Play = (spec, t) => {
  const d = blank();
  d.hideFoe = t < 1200;
  if (t < 1200) {
    for (let i = 0; i < 3; i++) {
      const u = seg(t, i * 120, 1200);
      const ang = u * Math.PI * 2 + i * 2.1;
      const r = lerp(36, i ? 14 : 0, ease(u));
      d.actors.push({ sprite: 'crow', x: FOE_X + Math.cos(ang) * r, y: foeTop('crow') + Math.sin(ang) * r * 0.4 - (1 - u) * 16, flip: Math.sin(ang) > 0, dark: i > 0, scale: i ? 1 : 2 });
    }
  }
  return d;
};

const ARRIVE: Record<string, { ms: number; play: Play; sounds: { at: number; id: SfxId }[] }> = {
  hawk: { ms: 1300, play: hawkArrive, sounds: [] },
  rival_hawk: { ms: 1300, play: hawkArrive, sounds: [] },
  wolf: { ms: 1500, play: packArrive, sounds: [{ at: 200, id: 'growl' }] },
  fox: { ms: 1200, play: foxArrive, sounds: [{ at: 0, id: 'rustle' }] },
  rival: { ms: 1000, play: walkArrive, sounds: [{ at: 600, id: 'growl' }] },
  rival_tiger: { ms: 1000, play: walkArrive, sounds: [] },
  tiger: { ms: 1000, play: walkArrive, sounds: [] },
  swallow: { ms: 700, play: swoopArrive, sounds: [] },
  trout: { ms: 900, play: troutArrive, sounds: [] },
  crows: { ms: 1200, play: crowsArrive, sounds: [] },
  // 2.6.0: wild dogs come as a pack, like wolves (they use the wolf sprite for now)
  dholes: { ms: 1500, play: packArrive, sounds: [{ at: 200, id: 'growl' }] },
};

// ---------------- results ----------------

/** The hawk folds and drops on you. You dart into the grass, it hits you, or it lifts you away. */
const hawkResult: Play = (spec, t) => {
  const d = blank();
  const r = spec.result!;
  const foe = r.foe;
  const pt = playerTop(spec.player);
  d.hideFoe = true;
  const hide = spec.move === 'hide' && r.outcome === 'safe';
  const HIT = 650;
  // climb a little, fold, drop
  if (t < 250) {
    const u = ease(seg(t, 0, 250));
    d.actors.push({ sprite: foe, x: lerp(FOE_X, FOE_X + 6, u), y: lerp(foeTop(foe), -14, u), flip: true });
  } else if (t < HIT) {
    const u = easeIn(seg(t, 250, HIT));
    const tx = hide ? PLAYER_X + 6 : PLAYER_X + 2;
    const ty = r.outcome === 'safe' ? pt - 2 : pt - 8;
    const x = lerp(FOE_X + 6, tx, u); const y = lerp(-14, ty, u);
    d.actors.push({ sprite: foe === 'hawk' ? 'hawk_dive' : foe, x, y, flip: true });
    d.streaks.push({ x: x + 22, y: y + 2, dx: 10, dy: -12 }, { x: x + 28, y: y + 8, dx: 8, dy: -10 });
  }
  if (r.outcome === 'safe') {
    if (hide) {
      // you sink into the grass and the hawk passes over
      const sink = Math.round(8 * ease(seg(t, 0, 300)) * (1 - seg(t, 1200, 1450)));
      d.hidePlayer = true;
      d.actors.unshift(youAt(spec, PLAYER_X, sink));
      if (sink > 2) d.tufts.push(PLAYER_X + 2, PLAYER_X + 14, PLAYER_X + 24);
    } else {
      // you dart off into the grass to the left and come back
      const out = ease(seg(t, 300, 520)) * (1 - ease(seg(t, 1150, 1450)));
      const x = PLAYER_X - Math.round(26 * out);
      d.hidePlayer = true;
      d.actors.unshift(youAt(spec, x, Math.round(6 * out), t >= 300 && t < 1150 && out < 0.98));
      if (out > 0.6) d.tufts.push(x + 4, x + 18);
      dust(t, 300, PLAYER_X + 16, GROUND_Y - 2, d.puffs);
    }
    // it pulls up and climbs out
    if (t >= HIT && t < 1250) {
      const u = ease(seg(t, HIT, 1250));
      d.actors.push({ sprite: foe, x: lerp(PLAYER_X + 8, SCENE_W + 8, u), y: lerp(pt - 2, -40, u), flip: false });
    }
  } else if (r.outcome === 'hurt') {
    hitYou(spec, t, HIT, d);
    if (t >= HIT && t < 1300) {
      const u = ease(seg(t, HIT + 80, 1300));
      d.actors.push({ sprite: foe, x: lerp(PLAYER_X + 4, SCENE_W + 8, u), y: lerp(pt - 10, -40, u), flip: false });
    }
  } else {
    // it takes you up and away
    d.hidePlayer = true;
    const u = easeIn(seg(t, HIT + 150, 1500));
    const fx = lerp(PLAYER_X + 2, SCENE_W + 6, u); const fy = lerp(pt - 8, -60, u);
    if (t < HIT) d.actors.unshift(youAt(spec));
    else if (t < 1500) {
      d.actors.push({ sprite: spec.player, x: fx - 2, y: fy + 12, flip: false, flash: flashAt(t, HIT) });
      d.actors.push({ sprite: foe, x: fx, y: fy, flip: false });
    }
    if (t >= HIT) d.specks.push(...marksFor('you'));
  }
  return d;
};

/** The pack springs: you run off and they pull up, the lead wolf hits you, or it drags you (or a herd-mate) away. */
const packResult: Play = (spec, t) => {
  const d = blank();
  const r = spec.result!;
  d.hideFoe = true;
  const HIT = 700;
  const lunge = (to: number) => {
    // the lead wolf leaps from its crouch at 300 ms, the other two run in behind
    const u = ease(seg(t, 300, HIT));
    const hop = Math.round(Math.sin(Math.PI * seg(t, 300, HIT)) * 7);
    return { x: lerp(PACK_X[0], to, u), y: GROUND_TOP - hop };
  };
  const backers = (endX: number[], leaveAt: number) => {
    for (let i = 2; i >= 1; i--) {
      const u = ease(seg(t, 350, 800));
      const away = ease(seg(t, leaveAt, leaveAt + 600));
      const x = lerp(lerp(PACK_X[i], endX[i - 1], u), SCENE_W + 10 + i * 12, away);
      d.actors.push({ sprite: t < 300 ? 'wolf_crouch' : 'wolf', x: x + (u > 0 && u < 1 ? stepBob(t) : 0), y: GROUND_TOP - 2, flip: away === 0, dark: true, shadow: true });
    }
  };
  if (r.mateLost) {
    // the pack goes past you for one of the herd: it is pulled down and dragged off right
    d.hideMates = 1;
    const mateTop = GROUND_Y - 22;
    const lead = lunge(6);
    backers([70, 92], 900);
    if (t < HIT) d.actors.push({ sprite: 'deer', x: 1, y: mateTop, flip: false, scale: 1 });
    const drag = ease(seg(t, 950, 1700));
    if (t < 950) d.actors.push({ sprite: t < 300 ? 'wolf_crouch' : 'wolf', x: lead.x, y: lead.y, flip: true, shadow: true });
    else if (t < 1700) {
      const x = lerp(6, SCENE_W + 20, drag);
      d.actors.push({ sprite: 'deer', x: x - 10, y: mateTop + 6, flip: true, scale: 1 });
      d.actors.push({ sprite: 'wolf', x, y: GROUND_TOP, flip: false, shadow: true });
    }
    if (t >= HIT && t < HIT + 200) d.actors.push({ sprite: 'deer', x: 1, y: mateTop, flip: false, scale: 1, flash: flashAt(t, HIT) });
    if (t >= HIT) d.specks.push(...marksFor('mate'));
    // you and the rest of the herd scatter a step left and come back
    const out = ease(seg(t, HIT, HIT + 250)) * (1 - ease(seg(t, 1300, 1700)));
    d.hidePlayer = true;
    // hurt as well: a kick in the scramble, so you flash too
    const kicked = r.outcome !== 'safe' && t >= HIT + 120 && t < HIT + 280;
    d.actors.unshift({ ...youAt(spec, PLAYER_X - Math.round(10 * out)), sprite: spec.player === 'deer' && out > 0.2 ? 'deer_run' : spec.player, flash: kicked && Math.floor((t - HIT) / 60) % 2 === 0 });
    return d;
  }
  if (r.outcome === 'safe') {
    // you run off left, the lead wolf pulls up in the middle, and the pack turns back
    const out = ease(seg(t, 350, 650));
    const back = ease(seg(t, 1100, 1500));
    const x = lerp(lerp(PLAYER_X, -36, out), PLAYER_X, back);
    d.hidePlayer = true;
    const running = (out > 0 && out < 1) || (back > 0 && back < 1);
    d.actors.unshift({ ...youAt(spec, x, running ? stepBob(t) : 0, out > 0 && back === 0), sprite: running && spec.player === 'deer' ? 'deer_run' : spec.player });
    dust(t, 350, PLAYER_X + 8, GROUND_Y - 2, d.puffs);
    const lead = lunge(80);
    const away = ease(seg(t, 1000, 1500));
    const lx = lerp(lead.x, SCENE_W + 8, away);
    if (t < 1500) d.actors.push({ sprite: t < 300 ? 'wolf_crouch' : 'wolf', x: lx, y: lead.y, flip: away === 0, shadow: true });
    backers([96, 112], 1000);
    return d;
  }
  const lead = lunge(PLAYER_X + 22);
  if (r.outcome === 'hurt') {
    hitYou(spec, t, HIT, d);
    const away = ease(seg(t, 900, 1500));
    if (t < 1500) d.actors.push({ sprite: t < 300 ? 'wolf_crouch' : 'wolf', x: lerp(lead.x, SCENE_W + 8, away), y: lead.y, flip: away === 0, shadow: true });
    backers([92, 108], 900);
    return d;
  }
  // killed: the lead wolf turns and drags you off to the right
  d.hidePlayer = true;
  const drag = ease(seg(t, 950, 1700));
  if (t < 950) {
    d.actors.unshift({ ...youAt(spec), flash: flashAt(t, HIT) });
    d.actors.push({ sprite: t < 300 ? 'wolf_crouch' : 'wolf', x: lead.x, y: lead.y, flip: true, shadow: true });
  } else if (t < 1700) {
    const x = lerp(PLAYER_X + 22, SCENE_W + 30, drag);
    d.actors.push({ sprite: spec.player, x: x - 26, y: playerTop(spec.player) + 4, flip: true });
    d.actors.push({ sprite: 'wolf', x, y: GROUND_TOP, flip: false, shadow: true });
  }
  backers([92, 108], 950);
  if (t >= HIT) d.specks.push(...marksFor('you'));
  return d;
};

/**
 * Any other hunter on foot or wing (a fox, a rival, a rival tiger, a swallow, a trout, crows): it comes at you, then
 * misses, hits or carries you off. A rival of your own kind has a short clash instead of a pounce.
 */
const pounceResult: Play = (spec, t) => {
  const d = blank();
  const r = spec.result!;
  const foe = r.foe;
  const fly = isFlying(foe);
  const rival = r.pred === 'rival' || r.pred === 'rival_tiger';
  const pt = playerTop(spec.player);
  const fy0 = foeTop(foe);
  d.hideFoe = true;
  const HIT = 650;
  const reach = rival ? PLAYER_X + 28 : PLAYER_X + 20;
  const go = ease(seg(t, 200, HIT));
  const hop = fly ? 0 : Math.round(Math.sin(Math.PI * seg(t, 200, HIT)) * (rival ? 3 : 8));
  const ax = lerp(FOE_X, reach, go);
  const ay = fly ? lerp(fy0, pt - 4, go) : fy0 - hop;
  const isCrows = r.pred === 'crows';
  const extraCrows = (cx: number, cy: number) => {
    if (!isCrows) return;
    for (let i = 1; i <= 2; i++) {
      const ang = t / 160 + i * 2.2;
      d.actors.push({ sprite: 'crow', x: cx + Math.cos(ang) * 14, y: cy - 6 + Math.sin(ang) * 5, flip: Math.sin(ang) > 0, dark: true, scale: 1 });
    }
  };
  if (r.outcome === 'safe') {
    const leave = ease(seg(t, rival ? 1000 : HIT + 50, 1400));
    if (spec.move === 'hide') {
      const sink = Math.round(8 * ease(seg(t, 0, 300)) * (1 - seg(t, 1150, 1400)));
      d.hidePlayer = true;
      d.actors.unshift(youAt(spec, PLAYER_X, sink));
      if (sink > 2) d.tufts.push(PLAYER_X + 2, PLAYER_X + 14, PLAYER_X + 24);
    } else if (rival) {
      // a short clash: both rear up twice, dust flies, and it backs off
      const rear = t > 500 && t < 1000 ? (Math.floor((t - 500) / 120) % 2) * 3 : 0;
      d.hidePlayer = true;
      d.actors.unshift(youAt(spec, PLAYER_X + (rear ? 2 : 0), -rear));
      if (t > 500 && t < 1000) dust(t, 520 + Math.floor((t - 500) / 240) * 240, PLAYER_X + 40, GROUND_Y - 4, d.puffs);
    } else {
      dust(t, HIT - 100, PLAYER_X + 24, GROUND_Y - 2, d.puffs);
    }
    if (t < 1400) {
      const x = lerp(ax, SCENE_W + 8, leave);
      const y = fly ? lerp(ay, -30, leave) : ay;
      d.actors.push({ sprite: foe, x, y, flip: leave === 0, dark: foe === spec.player, shadow: !fly });
      extraCrows(x, y);
    }
    return d;
  }
  if (r.outcome === 'hurt') {
    hitYou(spec, t, HIT, d);
    const leave = ease(seg(t, 950, 1450));
    if (t < 1450) {
      const x = lerp(ax, SCENE_W + 8, leave);
      const y = fly ? lerp(ay, -30, leave) : ay;
      d.actors.push({ sprite: foe, x, y, flip: leave === 0, dark: foe === spec.player, shadow: !fly });
      extraCrows(x, y);
    }
    return d;
  }
  // killed: carried off (up for a flyer, right for the rest)
  d.hidePlayer = true;
  const off = easeIn(seg(t, 900, 1600));
  if (t < 900) {
    d.actors.unshift({ ...youAt(spec), flash: flashAt(t, HIT) });
    d.actors.push({ sprite: foe, x: ax, y: ay, flip: true, dark: foe === spec.player, shadow: !fly });
    extraCrows(ax, ay);
  } else if (t < 1600) {
    const x = lerp(reach, SCENE_W + 30, off);
    const y = fly ? lerp(ay, -50, off) : ay;
    d.actors.push({ sprite: spec.player, x: x - 24, y: fly ? y + 12 : pt + 4, flip: true });
    d.actors.push({ sprite: foe, x, y, flip: false, dark: foe === spec.player, shadow: !fly });
  }
  if (t >= HIT) d.specks.push(...marksFor('you'));
  return d;
};

type ResultPlay = { ms: number; play: Play; sounds: (o: Outcome, mate: boolean) => { at: number; id: SfxId }[] };
const HAWK_RESULT: ResultPlay = {
  ms: 1500, play: hawkResult,
  sounds: (o) => [{ at: 0, id: 'flaps' }, { at: 250, id: 'dive_whistle' }, ...(o === 'safe' ? [{ at: 700, id: 'flaps' as SfxId }] : [{ at: 650, id: 'strike' as SfxId }])],
};
const PACK_RESULT: ResultPlay = {
  ms: 1700, play: packResult,
  sounds: (o, mate) => [{ at: 300, id: 'paws_fast' }, { at: 620, id: 'snarl_lunge' },
    ...(mate ? [{ at: 700, id: 'loss_bleat' as SfxId }, { at: 900, id: 'scatter' as SfxId }] : o === 'safe' ? [] : [{ at: 700, id: 'strike' as SfxId }])],
};
const POUNCE_RESULT: ResultPlay = {
  ms: 1600, play: pounceResult,
  sounds: (o) => (o === 'safe' ? [] : [{ at: 650, id: 'strike' as SfxId }]),
};
/** Each predator's result move. A Record, so a new predator without one fails the typecheck (the tests check it too). */
const RESULT: Record<string, ResultPlay> = {
  hawk: HAWK_RESULT, rival_hawk: HAWK_RESULT,
  wolf: PACK_RESULT, dholes: PACK_RESULT,
  fox: POUNCE_RESULT, rival: { ...POUNCE_RESULT, sounds: (o) => [{ at: 450, id: 'snarl' }, ...POUNCE_RESULT.sounds(o, false)] },
  rival_tiger: { ...POUNCE_RESULT, sounds: (o) => [{ at: 500, id: 'hunt_swipe' }, ...POUNCE_RESULT.sounds(o, false)] },
  tiger: { ...POUNCE_RESULT, sounds: (o) => [{ at: 500, id: 'hunt_swipe' }, ...POUNCE_RESULT.sounds(o, false)] },
  swallow: POUNCE_RESULT, trout: { ...POUNCE_RESULT, sounds: (o) => [{ at: 200, id: 'splash' }, ...POUNCE_RESULT.sounds(o, false)] },
  crows: { ...POUNCE_RESULT, sounds: (o) => [{ at: 100, id: 'crow_caws' }, ...POUNCE_RESULT.sounds(o, false)] },
};

// ---------------- your own moves ----------------

/** Hide: you sink into the grass, half covered by a tuft, and come back up. */
const hideMove: Play = (spec, t) => {
  const d = blank();
  const sink = Math.round(8 * ease(seg(t, 0, 300)) * (1 - seg(t, 800, 1100)));
  d.hidePlayer = true;
  d.actors.push(youAt(spec, PLAYER_X, sink));
  if (sink > 2) d.tufts.push(PLAYER_X + 2, PLAYER_X + 14, PLAYER_X + 24);
  return d;
};

/** Bolt: you dash off the left edge with dust behind you, and run back in. */
const boltMove: Play = (spec, t) => {
  const d = blank();
  const out = ease(seg(t, 0, 350));
  const back = ease(seg(t, 650, 1100));
  const x = lerp(lerp(PLAYER_X, -36, out), PLAYER_X, back);
  const running = (out > 0 && out < 1) || (back > 0 && back < 1);
  d.hidePlayer = true;
  d.actors.push({ ...youAt(spec, x, running ? stepBob(t) : 0, out > 0 && back === 0), sprite: running && spec.player === 'deer' ? 'deer_run' : spec.player });
  if (out > 0 && out < 1) d.streaks.push({ x: x + 34, y: GROUND_Y - 14, dx: 10, dy: 0 }, { x: x + 34, y: GROUND_Y - 8, dx: 14, dy: 0 });
  dust(t, 0, PLAYER_X + 20, GROUND_Y - 2, d.puffs);
  return d;
};

const MOVES: Record<'hide' | 'bolt', { ms: number; play: Play; sounds: { at: number; id: SfxId }[] }> = {
  hide: { ms: 1100, play: hideMove, sounds: [] },
  bolt: { ms: 1100, play: boltMove, sounds: [] },
};

// ---------------- 2.8.0 groundwork: the moments that are not an attack ----------------

/** A rising heart: a few small ones drifting up from a point, starting at `at`. */
function risingHearts(t: number, at: number, x: number, y: number, d: PieceDraw, n = 3) {
  for (let i = 0; i < n; i++) {
    const a0 = at + i * 200;
    const u = seg(t, a0, a0 + 760);
    if (u <= 0 || u >= 1) continue;
    d.hearts.push({ x: Math.round(x + (i - 1) * 7 + Math.sin(u * 6 + i) * 2), y: Math.round(y - u * 18) });
  }
}

/** A mate comes to you. How it goes depends on the style: see PieceSpec.moment. */
const mateMoment: Play = (spec, t) => {
  const d = blank();
  const m = spec.moment!;
  const st = m.style ?? 'love';
  const top = playerTop(spec.player);
  d.hidePlayer = true;
  const other = (x: number, y: number, flip = true, dark = false): Actor => ({ sprite: spec.player, x, y, flip, dark, shadow: !isFlying(spec.player) });
  if (st === 'sky' || isFlying(spec.player)) {
    // the mate sweeps a wide curve in from the top right and settles alongside; you dip and rise together
    const walk = ease(seg(t, 0, 900));
    const a = lerp(Math.PI * 0.15, Math.PI, walk);
    const mx = lerp(SCENE_W + 10, PLAYER_X + 30, walk) + Math.sin(a) * 10 * (1 - walk);
    const my = lerp(-24, top, walk) - Math.sin(a) * 6 * (1 - walk);
    const dip = t > 900 ? Math.round(Math.sin((t - 900) / 140) * 3) : 0;
    d.actors.push(youAt(spec, PLAYER_X, dip), other(mx, my + (t > 900 ? -dip : 0)));
    risingHearts(t, 1000, PLAYER_X + 30, top - 4, d);
    return d;
  }
  if (st === 'rival') {
    // a darker one of your kind walks in, you face off, clash three times with sparks, and one of you gives way
    const walk = ease(seg(t, 0, 700));
    let rx = lerp(SCENE_W + 8, PLAYER_X + 34, walk);
    let yx = PLAYER_X;
    const clashT = t - 900;
    if (clashT > 0 && clashT < 700) {
      const beat = clashT % 233;
      const lunge = beat < 90 ? Math.round(ease(beat / 90) * 6) : Math.round(6 * (1 - seg(beat, 90, 233)));
      rx -= lunge; yx += lunge;
      if (beat < 40) { d.shake = 1; dust(t, t - beat, PLAYER_X + 30, top + 10, d.puffs); }
      if (beat < 60) d.streaks.push({ x: PLAYER_X + 30, y: top + 6, dx: 0, dy: -6 }, { x: PLAYER_X + 26, y: top + 8, dx: -4, dy: -4 }, { x: PLAYER_X + 34, y: top + 8, dx: 4, dy: -4 });
    }
    const after = seg(t, 1650, 2150);
    if (m.won) {
      // it turns and runs off fast to the right
      if (after > 0) {
        rx = lerp(PLAYER_X + 34, SCENE_W + 40, easeIn(after));
        if (after < 1) d.streaks.push({ x: rx - 10, y: GROUND_Y - 12, dx: -12, dy: 0 });
        dust(t, 1650, PLAYER_X + 50, GROUND_Y - 2, d.puffs);
      }
      const proud = t > 2050 ? -2 : 0;
      d.actors.push(youAt(spec, yx, proud));
      if (after < 1) d.actors.push(other(rx, top + (walk > 0 && walk < 1 ? stepBob(t) : 0), after <= 0, true));
    } else {
      // it shoves you back and stands its ground
      if (after > 0) yx = PLAYER_X - Math.round(ease(after) * 12);
      d.actors.push(youAt(spec, yx), other(rx, top - (t > 2000 ? 2 : 0), true, true));
      if (after > 0 && after < 1) dust(t, 1650, PLAYER_X + 10, GROUND_Y - 2, d.puffs);
    }
    return d;
  }
  if (st === 'away') {
    // the mate comes close, you step toward it, and it bolts off: speed lines and dust, no heart
    const walk = ease(seg(t, 0, 800));
    const step = Math.round(ease(seg(t, 800, 1100)) * 6);
    const bolt = easeIn(seg(t, 1100, 1600));
    const mx = bolt > 0 ? lerp(PLAYER_X + 40, SCENE_W + 40, bolt) : lerp(SCENE_W + 8, PLAYER_X + 40, walk);
    d.actors.push(youAt(spec, PLAYER_X + step));
    if (bolt < 1) d.actors.push(other(mx, top + ((walk > 0 && walk < 1) || (bolt > 0) ? stepBob(t) : 0), bolt === 0));
    if (bolt > 0 && bolt < 1) d.streaks.push({ x: mx - 12, y: GROUND_Y - 14, dx: -14, dy: 0 }, { x: mx - 8, y: GROUND_Y - 8, dx: -10, dy: 0 });
    dust(t, 1100, PLAYER_X + 46, GROUND_Y - 2, d.puffs);
    return d;
  }
  if (st === 'box') {
    // hares meet, rear up and box twice, then a heart
    const walk = ease(seg(t, 0, 900));
    const mx = lerp(SCENE_W + 8, PLAYER_X + 30, walk);
    const box = t > 900 && t < 1500 ? (Math.floor((t - 900) / 150) % 2) * 3 : 0;
    d.actors.push(youAt(spec, PLAYER_X + (box ? 2 : 0), -box), other(mx - (box ? 2 : 0), top + (walk > 0 && walk < 1 ? stepBob(t) : 0) - (box ? 3 - box : 0)));
    if (box) dust(t, 900 + Math.floor((t - 900) / 300) * 300, PLAYER_X + 30, GROUND_Y - 4, d.puffs);
    risingHearts(t, 1550, PLAYER_X + 30, top - 4, d, 1);
    return d;
  }
  // love: it walks up close, you both lower your heads and touch noses, a big heart pops, then small ones drift up
  const walk = ease(seg(t, 0, 900));
  const mx = lerp(SCENE_W + 8, PLAYER_X + 24, walk);
  const nuzzle = t > 900 && t < 1700 ? 2 : 0;
  d.actors.push(youAt(spec, PLAYER_X + (nuzzle ? 1 : 0), nuzzle), other(mx - (nuzzle ? 1 : 0), top + (walk > 0 && walk < 1 ? stepBob(t) : 0) + nuzzle));
  if (walk > 0 && walk < 1) dust(t, 0, mx + 20, GROUND_Y - 2, d.puffs);
  if (t > 1100 && t < 1500) d.hearts.push({ x: PLAYER_X + 28, y: top - 6 - Math.round(seg(t, 1100, 1300) * 4) });
  risingHearts(t, 1400, PLAYER_X + 30, top - 8, d);
  return d;
};

/** Little ones come up out of the grass at your feet one by one, with a puff, and hop once. Grown young (weaned)
 * hop off out of the picture to their own lives; an egg is laid: the nest appears with a little bounce. */
const youngMoment: Play = (spec, t) => {
  const d = blank();
  const m = spec.moment!;
  const n = Math.max(1, Math.min(YOUNG_X.length, m.count ?? 1));
  if (m.young === 'laid') {
    const u = ease(seg(t, 200, 700));
    const bounce = t > 700 && t < 1000 ? Math.round(Math.sin(((t - 700) / 300) * Math.PI) * 3) : 0;
    if (u > 0) d.actors.push({ sprite: 'nest', x: PLAYER_X + 30, y: GROUND_Y - 16 + Math.round((1 - u) * 8) - bounce, flip: false, scale: 1 });
    dust(t, 300, PLAYER_X + 38, GROUND_Y - 8, d.puffs);
    return d;
  }
  d.hideYoung = true;
  for (let i = 0; i < n; i++) {
    const x = YOUNG_X[i];
    if (m.young === 'weaned') {
      // 2.8.0 (his note: growing up needs a small to big animation): each grows to full size where it stands, with a
      // sparkle, then they bounce off to the left, one after another
      // they trot out past you to their own spot on the right as they grow, so the grown ones have room
      const g = ease(seg(t, 150 + i * 200, 750 + i * 200));
      const sc = lerp(1, 2, g);
      const size = Math.round(16 * sc);
      const home = PLAYER_X + 34 + i * 28;
      const gx = lerp(x, home, g);
      sparkle(t, 300 + i * 200, gx + size / 2, GROUND_Y - Math.round(size / 2), 6, d.puffs);
      const u = easeIn(seg(t, 1200 + i * 250, 1900 + i * 250));
      if (u >= 1) continue;
      const moving = (g > 0 && g < 1) || u > 0;
      d.actors.push({ sprite: spec.player, x: lerp(gx, SCENE_W + 10, u), y: GROUND_Y + 1 - size - (moving ? stepBob(t + i * 40) : 0), flip: false, scale: sc, shadow: false });
      continue;
    }
    const at = 200 + i * 300;
    const up = ease(seg(t, at, at + 350));
    if (up <= 0) continue;
    const hop = t > at + 450 && t < at + 650 ? 3 : 0;
    d.actors.push({ sprite: spec.player, x, y: GROUND_Y - 15 + Math.round((1 - up) * 14) - hop, flip: i === 1, scale: 1 });
    if (up < 1) d.tufts.push(x - 2, x + 8);
    dust(t, at, x + 8, GROUND_Y - 3, d.puffs);
  }
  return d;
};

/** Where a growing animal stands: its feet stay on the ground (or its perch line) and it grows up and out from there. */
function grownAt(spec: PieceSpec, sc: number, dy = 0): Actor {
  const full = SPRITE_PX;
  const h = Math.round((full / 2) * sc);
  return { sprite: spec.player, x: Math.round(PLAYER_X + full / 2 - h / 2), y: playerTop(spec.player) + full - h + dy, flip: false, scale: sc, shadow: !isFlying(spec.player) };
}

/** A ring of little sparkles around a point, out and gone over 350 ms from `at`. */
function sparkle(t: number, at: number, x: number, y: number, r0: number, out: PieceDraw['puffs']) {
  const u = seg(t, at, at + 350);
  if (u <= 0 || u >= 1) return;
  const r = r0 + Math.round(u * 6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    out.push({ x: Math.round(x + Math.cos(a) * r), y: Math.round(y + Math.sin(a) * r * 0.8) });
  }
}

/**
 * 2.8.0 (his note, Dec 22: "a proper small to big grow up animation"): you start small, and grow in three spurts. Each
 * spurt crouches a beat, then shoots up a size with sparkles round you and lines rising at your sides. Full grown, you
 * rear up once, proud.
 */
const SPURTS = [{ at: 350, from: 1, to: 1.34 }, { at: 950, from: 1.34, to: 1.67 }, { at: 1550, from: 1.67, to: 2 }];
const growMoment: Play = (spec, t) => {
  const d = blank();
  d.hidePlayer = true;
  let sc = 1;
  let dy = 0;
  for (const s of SPURTS) {
    if (t < s.at) break;
    const crouch = t < s.at + 90;
    const u = ease(seg(t, s.at + 90, s.at + 330));
    // a little overshoot, then it settles at the new size
    const over = t > s.at + 330 && t < s.at + 430 ? 0.08 : 0;
    sc = crouch ? s.from : lerp(s.from, s.to, u) + over;
    dy = crouch ? 1 : 0;
    const cx = PLAYER_X + SPRITE_PX / 2;
    const top = playerTop(spec.player) + SPRITE_PX - Math.round((SPRITE_PX / 2) * s.to);
    sparkle(t, s.at + 120, cx, top + Math.round((SPRITE_PX / 4) * s.to), Math.round(8 * s.to), d.puffs);
    if (t > s.at + 90 && t < s.at + 360) {
      const rise = Math.round(seg(t, s.at + 90, s.at + 360) * 6);
      d.streaks.push({ x: cx - Math.round(9 * s.to) - 2, y: GROUND_Y - 4 - rise, dx: 0, dy: -5 }, { x: cx + Math.round(9 * s.to) + 2, y: GROUND_Y - 4 - rise, dx: 0, dy: -5 });
    }
  }
  if (t >= 2150) {
    const rear = t < 2750 ? Math.round(Math.abs(Math.sin(((t - 2150) / 600) * Math.PI)) * 5) : 0;
    d.actors.push(youAt(spec, PLAYER_X, -rear));
    if (t < 2750) dust(t, 2550, PLAYER_X + 16, GROUND_Y - 2, d.puffs);
    return d;
  }
  d.actors.push(grownAt(spec, sc, dy));
  return d;
};

/** A rank won or a step toward the goal: you rear up tall twice, dust at your feet. */
const proudMoment: Play = (spec, t) => {
  const d = blank();
  const rear = t < 900 ? Math.round(Math.abs(Math.sin((t / 450) * Math.PI)) * 5) : 0;
  d.hidePlayer = true;
  d.actors.push(youAt(spec, PLAYER_X, -rear));
  if (t < 900) dust(t, Math.floor(t / 450) * 450 + 380, PLAYER_X + 16, GROUND_Y - 2, d.puffs);
  return d;
};

/** Hurt by the world (cold, a fall, hunger): you flinch back with a shiver, and settle. */
const startleMoment: Play = (spec, t) => {
  const d = blank();
  const back = Math.round(5 * ease(seg(t, 0, 160)) * (1 - seg(t, 500, 800)));
  const shiver = t > 160 && t < 600 ? (Math.floor(t / 50) % 2) : 0;
  d.hidePlayer = true;
  d.actors.push({ ...youAt(spec, PLAYER_X - back + shiver, t < 200 ? -3 : 0), flash: flashAt(t, 0) });
  dust(t, 60, PLAYER_X + 16, GROUND_Y - 2, d.puffs);
  return d;
};

/** The end of a life no hunter took: you lower slowly to the ground and stay there, still and darker. */
const stillMoment: Play = (spec, t) => {
  const d = blank();
  const u = ease(seg(t, 200, 1500));
  d.hidePlayer = true;
  d.actors.push({ ...youAt(spec, PLAYER_X - Math.round(u * 2), Math.round(u * 7)), dark: u > 0.6 });
  if (u > 0.85) d.tufts.push(PLAYER_X + 4, PLAYER_X + 18);
  return d;
};

const MOMENTS: Record<NonNullable<PieceSpec['moment']>['kind'], { ms: number; play: Play; sounds: { at: number; id: SfxId }[] }> = {
  mate: { ms: 2600, play: mateMoment, sounds: [] },
  young: { ms: 1500, play: youngMoment, sounds: [] },
  proud: { ms: 1000, play: proudMoment, sounds: [] },
  startle: { ms: 850, play: startleMoment, sounds: [] },
  still: { ms: 1800, play: stillMoment, sounds: [] },
  grow: { ms: 2900, play: growMoment, sounds: [] },
};

// ---------------- the piece as a whole ----------------

/** The parts of a piece that have moves, in the order they play: your move or the attack's end, then an arrival. */
function parts(spec: PieceSpec): { ms: number; play: Play; sounds: { at: number; id: SfxId }[] }[] {
  const out: { ms: number; play: Play; sounds: { at: number; id: SfxId }[] }[] = [];
  const r = spec.result;
  const rp = r ? RESULT[r.pred] : undefined;
  const ap = spec.arrive ? ARRIVE[spec.arrive.pred] : undefined;
  // 2.4.1: one hunter's whole attack: it comes in and stalks, then strikes
  if (spec.approachFirst && ap) out.push(ap);
  if (r && rp) out.push({ ms: rp.ms, play: rp.play, sounds: rp.sounds(r.outcome, !!r.mateLost) });
  else if (spec.move) out.push(MOVES[spec.move]);
  // 2.8.0 groundwork: this turn's moment (a mate, a birth...) plays before a new hunter comes in, never alongside it
  if (spec.moment && !(r && r.outcome === 'killed')) {
    const mo = MOMENTS[spec.moment.kind];
    // grown young take longer: they grow up first, then leave
    out.push(spec.moment.kind === 'young' && spec.moment.young === 'weaned' ? { ...mo, ms: 2500 } : mo);
  }
  if (!spec.approachFirst && ap && !(r && r.outcome === 'killed')) out.push(ap);
  return out;
}

/** True when the piece has anything to play (else the scene just cuts, as before 2.4.0). */
export const hasMoves = (spec: PieceSpec | undefined): boolean => !!spec && parts(spec).length > 0;

/** How long the piece runs, start to end. */
export function pieceMs(spec: PieceSpec): number {
  return parts(spec).reduce((s, p) => s + p.ms, 0);
}

/** The sounds the piece makes as it plays, at their times in ms. Not played when it is skipped or reduced motion is on. */
export function pieceSounds(spec: PieceSpec): { at: number; id: SfxId }[] {
  let base = 0;
  const out: { at: number; id: SfxId }[] = [];
  for (const p of parts(spec)) {
    out.push(...p.sounds.map((s) => ({ at: base + s.at, id: s.id })));
    base += p.ms;
  }
  return out;
}

/**
 * What to draw at time t (ms from the start; past the end gives the end state). The end state keeps what the piece
 * left: a foe that left is gone, a killed animal is gone, marks stay on the ground.
 */
export function pieceAt(spec: PieceSpec, t: number): PieceDraw {
  const ps = parts(spec);
  let base = 0;
  let d = blank();
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    const last = i === ps.length - 1;
    if (t < base + p.ms || last) { d = p.play(spec, Math.min(t - base, p.ms + 1)); break; }
    base += p.ms;
  }
  // after an attack ends the foe is gone until the new turn's scene takes over; a killed animal stays gone
  const r = spec.result;
  const struck = (spec.approachFirst && spec.arrive ? ARRIVE[spec.arrive.pred]?.ms ?? 0 : 0) + (r ? RESULT[r.pred]?.ms ?? 0 : 0);
  if (r && t >= pieceMs(spec) && (!spec.arrive || spec.approachFirst)) d.hideFoe = true;
  // 2.8.0 groundwork: a new hunter stays out of sight while this turn's moment plays before it comes in
  const ap = spec.arrive ? ARRIVE[spec.arrive.pred] : undefined;
  if (spec.moment && ap && !spec.approachFirst && t < pieceMs(spec) - ap.ms) d.hideFoe = true;
  if (r?.outcome === 'killed' && t >= struck) d.hidePlayer = true;
  if (r?.mateLost && t >= struck) d.hideMates = 1;
  // 2.4.1: the red marks show once the attack has landed, not before it (they used to be there from the start)
  if (spec.marks && (!r || t >= struck)) d.specks.push(...marksFor(spec.marks));
  return d;
}

/** For the tests: the predators that have an arrival move and a result move. */
export const ARRIVE_PREDS = Object.keys(ARRIVE);
export const RESULT_PREDS = Object.keys(RESULT);
