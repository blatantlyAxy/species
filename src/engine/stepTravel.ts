// 2.8.0 groundwork (Phaser preview only): each place is an area of hexes you walk around (see area.ts), and you cross
// into the next place from the edge that faces it. Off everywhere else, so dev, test and live and the simulation are
// unchanged. The preview's app turns it on at load.
let on = false;
export const setStepTravel = (v: boolean) => { on = v; };
export const stepTravel = () => on;
