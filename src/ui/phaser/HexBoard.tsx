// 2.8.0 groundwork: the hex board as a React piece: a Phaser game sized to its box at the screen's pixel density,
// drawing a BoardModel (see hexBoard.ts). Used by the demo (HexDemo.tsx) and by the game's play screen.
import { watchSize } from '../resize';
import { useEffect, useRef } from 'react';
import * as Phaser from 'phaser';
import { HexScene } from './HexScene';
import type { BoardModel } from './hexBoard';
import type { Hex } from './hexWorld';

export default function HexBoard(p: {
  model: BoardModel; rings: 1 | 2; picked: Hex | null; still: boolean;
  onTap: (h: Hex) => void; onScene?: (s: HexScene) => void; className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<HexScene | null>(null);
  const props = useRef(p);
  props.current = p;

  useEffect(() => {
    const el = host.current!;
    const sc = new HexScene((h) => props.current.onTap(h));
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w0 = el.clientWidth || 360, h0 = el.clientHeight || 360;
    const game = new Phaser.Game({
      type: Phaser.AUTO, parent: el, backgroundColor: '#1a1c2c', banner: false, audio: { noAudio: true },
      antialias: true, roundPixels: true,
      scale: { mode: Phaser.Scale.NONE, width: Math.round(w0 * dpr), height: Math.round(h0 * dpr) },
      scene: sc,
    });
    const size = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      game.scale.resize(Math.round(w * dpr), Math.round(h * dpr));
      game.canvas.style.width = `${w}px`; game.canvas.style.height = `${h}px`;
      game.scale.refresh();
      scene.current?.layout(w, h, dpr);
    };
    const ro = watchSize(size) ?? new ResizeObserver(size);
    ro.observe(el);
    sc.ready.then((r) => {
      scene.current = r;
      size();
      const q = props.current;
      r.sync({ m: q.model, rings: q.rings, picked: q.picked, still: q.still });
      q.onScene?.(r);
      (window as unknown as { __hexScene?: HexScene }).__hexScene = r;
    });
    return () => { ro.disconnect(); scene.current = null; game.destroy(true); };
  }, []);

  useEffect(() => { scene.current?.sync({ m: p.model, rings: p.rings, picked: p.picked, still: p.still }); }, [p.model, p.rings, p.picked, p.still]);

  return <div className={p.className ?? 'hexboard'} ref={host} />;
}
