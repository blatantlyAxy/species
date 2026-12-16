// 2.4.0: one place that says whether things should move. Either the player's own Reduce motion switch in Settings,
// or the phone's (or computer's) own "reduce motion" setting, turns the set pieces, weather and flashes down to their end.

let chosen = false;

/** Set from the Settings switch. Also puts a class on the page so CSS animations end at once. */
export function setReduceMotion(on: boolean): void {
  chosen = on;
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('reducemotion', on);
}

/** True when nothing should move: the Settings switch, or the device asks for less motion. */
export function reducedMotion(): boolean {
  if (chosen) return true;
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
