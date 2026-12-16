# Mayfly tile movement test (Phaser)

A small side app for trying tile-by-tile movement before 2.8.0. One deer, one meadow, nothing saved.
It is not part of the game: the game's own build, tests and deploys never touch this folder.

- **Address:** https://species-proto.startswithakshay.workers.dev (its own Worker, apart from dev, test and live)
- **Deploys:** on every push to the `proto-phaser` branch (`.github/workflows/proto.yml`)
- **Engine:** Phaser 4 draws the meadow (tilemap, deer, path, camera). React draws the panel underneath.
- **Shared with the game:** the deer's stats and drain, upkeep, foraging cost and six-turn seasons come from
  `src/engine`; the pixel art palette, deer sprite and ground colours from `src/ui/pixel/art.ts`; the sounds from
  `src/ui/sound`. Nothing in the game was changed for this.

## What to try

- Tap a tile: dots show the way, coloured by the turn each step lands in. Tap it again, or press Walk there.
- Walk further than 5 steps to see a walk spread over turns, with the Energy you'd arrive with.
- Eat on clover (pink flowers) twice and it is grazed down; it grows back over a few turns, not in winter.
- Rest gets Energy back. Seasons change every 6 turns.
- Drag the meadow to look around. Keys: arrows step, Enter walks, E eats, R rests, Esc clears the way.

## First-guess rules (only for this test)

Steps per turn = 2 + half of Mobility (5 for the deer). Grass and clover cost 1 Energy a step, tall brush 2,
the stream 3, rocks can't be crossed. Eating or resting uses up the rest of the turn.

## Run it

```
npm install
npm run dev     # local
npm test        # rule checks
npm run build
```
