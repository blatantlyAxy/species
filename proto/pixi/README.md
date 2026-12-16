# Mayfly tile test: PixiJS 8

The same one-deer meadow as `proto/phaser`, drawn with PixiJS 8 so the engines can be compared side by side.
It shares the Phaser test's rules, store and art (`proto/phaser/src/rules.ts`, `store.ts`, `textures.ts`) and the
same React panel. PixiJS only draws, so the tile grid, camera, dragging and animations are hand-written in
`src/Meadow.ts`.

- **Address:** https://species-proto-pixi.startswithakshay.workers.dev
- **Deploys:** on every push to `proto-phaser` that touches it (`.github/workflows/proto-pixi.yml`)
