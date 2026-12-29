// 2.8.0 groundwork: is the map drawn by Phaser? Set at build time by SPECIES_PHASER=1 (vite.config.ts). Every other
// build folds this to false, so the Phaser map and Phaser itself drop out of it.
declare const __PHASER_MAP__: boolean;

export const PHASER_MAP: boolean = typeof __PHASER_MAP__ === 'boolean' && __PHASER_MAP__;
