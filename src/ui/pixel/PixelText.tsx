import type { ReactNode } from 'react';

/**
 * A small 5 by 7 pixel font of our own, for headings and the logo. Each glyph is seven rows of five; '#' is lit.
 * Letters are drawn in capitals; anything the font lacks becomes a space. The words are always also in the page
 * as real text (see PixelHeading), so screen readers, search and copy all still work.
 */
export const GLYPHS: Record<string, string> = {
  A: '.###.#...##...#######...##...##...#', B: '####.#...##...#####.#...##...#####.', C: '.###.#...##....#....#....#...#.###.',
  D: '####.#...##...##...##...##...#####.', E: '######....#....####.#....#....#####', F: '######....#....####.#....#....#....',
  G: '.###.#...##....#.####...##...#.####', H: '#...##...##...#######...##...##...#', I: '.###...#....#....#....#....#...###.',
  J: '..###...#....#....#....##..#..##...', K: '#...##..#.#.#..##...#.#..#..#.#...#', L: '#....#....#....#....#....#....#####',
  M: '#...###.###.#.##.#.##...##...##...#', N: '#...##...###..##.#.##..###...##...#', O: '.###.#...##...##...##...##...#.###.',
  P: '####.#...##...#####.#....#....#....', Q: '.###.#...##...##...##.#.##..#..##.#', R: '####.#...##...#####.#.#..#..#.#...#',
  S: '.#####....#.....###.....#....#####.', T: '#####..#....#....#....#....#....#..', U: '#...##...##...##...##...##...#.###.',
  V: '#...##...##...##...##...#.#.#...#..', W: '#...##...##...##.#.##.#.##.#.#.#.#.', X: '#...##...#.#.#...#...#.#.#...##...#',
  Y: '#...##...#.#.#...#....#....#....#..', Z: '#####....#...#...#...#...#....#####',
  0: '.###.#...##..###.#.###..##...#.###.', 1: '..#...##....#....#....#....#...###.', 2: '.###.#...#....#...#...#...#...#####',
  3: '####.....#....#.###.....#....#####.', 4: '...#...##..#.#.#..#.#####...#....#.', 5: '######....####.....#....##...#.###.',
  6: '.###.#....#....####.#...##...#.###.', 7: '#####....#...#...#...#....#....#...', 8: '.###.#...##...#.###.#...##...#.###.',
  9: '.###.#...##...#.####....#....#.###.',
  '!': '..#....#....#....#....#.........#..', '?': '.###.#...#....#...#...#.........#..', ':': '.......#..............#............',
  '.': '..............................#....', ',': '.........................#...#.....', '-': '...............###.................',
  "'": '..#....#...........................', '&': '.##..#..#..##...##.##..#.#..#..##.#',
};

const SPACE = 3;
/** Width in font pixels of a line of text. */
export function pixelTextWidth(text: string): number {
  let w = 0;
  for (const ch of text.toUpperCase()) w += (GLYPHS[ch] ? 6 : SPACE + 1);
  return Math.max(0, w - 1);
}

/** Lit pixels of a line as horizontal runs: [x, y, length]. */
export function pixelRuns(text: string): [number, number, number][] {
  const runs: [number, number, number][] = [];
  let x0 = 0;
  for (const ch of text.toUpperCase()) {
    const g = GLYPHS[ch];
    if (!g) { x0 += SPACE + 1; continue; }
    for (let y = 0; y < 7; y++) {
      let start = -1;
      for (let x = 0; x <= 5; x++) {
        const on = x < 5 && g[y * 5 + x] === '#';
        if (on && start < 0) start = x;
        if (!on && start >= 0) { runs.push([x0 + start, y, x - start]); start = -1; }
      }
    }
    x0 += 6;
  }
  return runs;
}

/** A line of pixel text. Decorative: put the same words in the page as text beside it. */
export function PixelText(p: { text: string; className?: string; shadow?: string }) {
  const runs = pixelRuns(p.text);
  const w = pixelTextWidth(p.text) + 1;
  return (
    <svg className={`pixeltext ${p.className ?? ''}`} viewBox={`0 0 ${w} 8`} shapeRendering="crispEdges" aria-hidden="true"
      style={{ aspectRatio: `${w} / 8` }}>
      <g fill={p.shadow ?? '#0c0e15'}>{runs.map(([x, y, l], i) => <rect key={i} x={x + 1} y={y + 1} width={l} height={1} />)}</g>
      <g fill="currentColor">{runs.map(([x, y, l], i) => <rect key={i} x={x} y={y} width={l} height={1} />)}</g>
    </svg>
  );
}

/** A heading drawn in pixel letters, with its words kept as hidden real text. Extra content (a badge) follows the pixels. */
export function PixelHeading(p: { text: string; level?: 1 | 2; className?: string; children?: ReactNode; id?: string }) {
  const Tag = p.level === 1 ? 'h1' : 'h2';
  return (
    <Tag className={`pxhead ${p.className ?? ''}`} id={p.id}>
      <span className="sr">{p.text}</span>
      <PixelText text={p.text} />
      {p.children}
    </Tag>
  );
}
