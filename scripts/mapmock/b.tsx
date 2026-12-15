import { renderToStaticMarkup } from 'react-dom/server';
import { Resvg } from '@resvg/resvg-js';
import { writeFileSync } from 'node:fs';
import { MapB, type MockNode } from './MinimapB';
const BASE: Omit<MockNode, 'known' | 'here' | 'adjacent' | 'danger'>[] = [
  { id: 'open_meadow', name: 'Open Meadow', biome: 'meadow', food: 3, cover: false },
  { id: 'clover_field', name: 'Clover Field', biome: 'meadow', food: 3, cover: true },
  { id: 'birch_edge', name: 'Birch Edge', biome: 'forest', food: 2, cover: true },
  { id: 'deep_pines', name: 'Deep Pines', biome: 'forest', food: 1, cover: true },
  { id: 'shallow_ford', name: 'Shallow Ford', biome: 'river', food: 2, cover: false },
  { id: 'reed_bank', name: 'Reed Bank', biome: 'river', food: 2, cover: true },
  { id: 'windy_ridge', name: 'Windy Ridge', biome: 'highlands', food: 1, cover: false },
  { id: 'sheltered_glen', name: 'Sheltered Glen', biome: 'highlands', food: 2, cover: true },
];
const PATHS: [string, string][] = [
  ['open_meadow', 'clover_field'], ['open_meadow', 'birch_edge'], ['open_meadow', 'shallow_ford'],
  ['clover_field', 'birch_edge'], ['shallow_ford', 'reed_bank'], ['clover_field', 'reed_bank'],
  ['birch_edge', 'deep_pines'], ['deep_pines', 'windy_ridge'], ['windy_ridge', 'sheltered_glen'], ['deep_pines', 'sheltered_glen'],
];
function go(out: string, season: number, known: string[], danger: Record<string, MockNode['danger']>) {
  const nodes: MockNode[] = BASE.map((b) => ({ ...b, known: known.includes(b.id), here: b.id === 'reed_bank', adjacent: ['shallow_ford', 'clover_field'].includes(b.id), danger: danger[b.id] }));
  const svg = renderToStaticMarkup(<MapB nodes={nodes} paths={PATHS} season={season} />);
  writeFileSync(out.replace('.png', '.svg'), svg);
  writeFileSync(out, new Resvg(svg, { fitTo: { mode: 'width', value: 368 } }).render().asPng());
}
const k = ['reed_bank', 'shallow_ford', 'clover_field', 'open_meadow'];
go('/tmp/mock/b-spring.png', 0, k, { shallow_ford: 'wary' });
go('/tmp/mock/b-winter.png', 3, k, { shallow_ford: 'wary' });
go('/tmp/mock/b-autumn-allknown.png', 2, BASE.map((b) => b.id), { shallow_ford: 'wary', deep_pines: 'dangerous', birch_edge: 'wary' });
console.log('ok');
