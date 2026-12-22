// 2.8.0 groundwork (Phaser preview only): travel takes two steps. The first puts you on the trail between two places
// (a turn of its own, with its own danger), the second brings you in. Off everywhere else, so dev, test and live and
// the simulation are unchanged. The preview's app turns it on at load.
let on = false;
export const setStepTravel = (v: boolean) => { on = v; };
export const stepTravel = () => on;
