# Mayfly tile test: Godot 4

The same one-deer meadow as `proto/phaser` and `proto/pixi`, built in Godot 4 so the three engines can be compared
side by side. It is not part of the game and never deploys it.

- **Address:** https://species-proto-godot.startswithakshay.workers.dev
- **Deploys:** on every push to `proto-phaser` that touches this folder (`.github/workflows/proto-godot.yml`),
  which downloads Godot, exports for the web and uploads to its own Worker.
- **Rules:** `rules.gd` is a hand-written GDScript copy of `proto/phaser/src/rules.ts`. Godot can't run Mayfly's
  TypeScript rules, so the deer's numbers are copied in by hand. That copying is what a Godot move would mean for all
  5,800 lines of the game's rules.
- **Art:** the same pictures, written out as PNGs by `tools/export-art.ts` (run from `proto/phaser` with
  `npx tsx ../godot/tools/export-art.ts`).
- **Sound:** none. Mayfly's sounds are made live with Web Audio, which Godot doesn't use.
