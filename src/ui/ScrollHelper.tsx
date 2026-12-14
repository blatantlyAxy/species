import { useEffect, useState } from 'react';
import { onScrollWatch, pageScroll, scrollBox, scrollRoom, scrollWatch } from './frame';

// 1.14.4: in the itch.io frame, a small arrow on the right edge pages the screen down (and up again once at the end) for as
// long as no swipe, wheel or key has moved it. Where scrolling works, the first swipe hides it for good; where it does
// not (a Safari player after 1.14.3), every button stays in reach. It sits halfway down the frame, the part least
// likely to be under a browser's own bars. See frame.ts.

type Show = 'down' | 'up' | null;

function decide(onlyIfBroken: boolean): Show {
  const el = scrollBox();
  if (!el) return null;
  const broken = scrollWatch.deadSwipes + scrollWatch.deadWheels > 0;
  if (scrollWatch.gestureWorked && !broken) return null;
  if (onlyIfBroken && !broken) return null;
  const r = scrollRoom(el);
  if (r.down > 24) return 'down';
  if (r.up > 24) return 'up';
  return null;
}

/** quiet: on the play screen, where the arrow could cover a button's info mark, it shows only once a swipe has failed. */
export function ScrollHelper(p: { quiet?: boolean }) {
  const quiet = !!p.quiet;
  const [show, setShow] = useState<Show>(() => decide(quiet));
  useEffect(() => {
    const update = () => setShow(decide(quiet));
    const off = onScrollWatch(update);
    update();
    // a safety net for layout changes nothing reports (fonts, images)
    const t = setInterval(update, 1500);
    return () => { off(); clearInterval(t); };
  }, [quiet]);
  if (!show) return null;
  return (
    <button type="button" className="btn scrollhelp" data-part="scrollhelp"
      aria-label={show === 'down' ? 'Scroll down' : 'Scroll up'}
      onClick={() => pageScroll(show === 'down' ? 1 : -1)}>
      <span aria-hidden="true">{show === 'down' ? '▼' : '▲'}</span>
    </button>
  );
}
