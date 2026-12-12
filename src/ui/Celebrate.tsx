import { useEffect, type CSSProperties } from 'react';
import type { HiddenId } from '../engine';
import { PixelSprite } from './pixel/PixelSprite';
import { celebrateBuzz } from './native';
import { playSfx } from './sound/audio';

// The full-screen moment for finding a hidden species. It plays once, on the life that first finds it,
// between the end of that life and its results. Motion is decoration only: with reduced motion it all just shows.

const HIDDEN: Record<HiddenId, { title: string; how: (name: string) => string; more: string }> = {
  mayfly: {
    title: 'The Mayfly',
    how: (name) => `${name} lived a whole life without resting once. Something with no time to rest has noticed.`,
    more: 'A mayfly lives a single day. Its life arrives in a later update, and until then it waits in your Codex.',
  },
  dormouse: {
    title: 'The Dormouse',
    how: (name) => `${name} kept eating long after it was full. Something round and sleepy has noticed.`,
    more: 'A dormouse eats until it is plump, then sleeps the winter away. Its life arrives in a later update, and until then it waits in your Codex.',
  },
};

/** A small swarm drifting up the screen. Fixed positions so every viewing looks the same and tests stay steady. */
const SWARM = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  delay: ((i * 0.53) % 4).toFixed(2),
  dur: (5 + ((i * 1.7) % 4)).toFixed(2),
  size: 4 + (i % 3) * 2,
  drift: ((i % 5) - 2) * 14,
}));

export function HiddenFind(p: { id: HiddenId; name?: string; onContinue: () => void }) {
  const info = HIDDEN[p.id];
  useEffect(() => {
    // a short buzz on phones that allow it; nothing happens elsewhere
    celebrateBuzz();
    playSfx('mayfly', 0.3);
  }, []);
  return (
    <div className="screen reveal" role="dialog" aria-modal="true" aria-labelledby="reveal-title" data-panel="hidden-find">
      <div className="swarm" aria-hidden="true">
        {SWARM.map((m, i) => (
          <span key={i} style={{
            left: `${m.left}%`, width: m.size, height: m.size,
            animationDelay: `${m.delay}s`, animationDuration: `${m.dur}s`, '--drift': `${m.drift}px`,
          } as CSSProperties} />
        ))}
      </div>
      <div className="revealeyebrow">Hidden species found</div>
      <div className="revealstage">
        <div className="revealrays" aria-hidden="true" />
        <PixelSprite id={p.id} px={9} className="revealsprite" label={info.title} />
      </div>
      <h2 id="reveal-title" className="revealtitle">{info.title}</h2>
      <div className="revealbadge">Now waiting in your Codex</div>
      <p className="revealhow">{info.how(p.name ?? 'You')}</p>
      <p className="revealmore small dim">{info.more}</p>
      <button type="button" className="btn primary center revealgo" autoFocus onClick={p.onContinue}>See how the life went</button>
    </div>
  );
}
