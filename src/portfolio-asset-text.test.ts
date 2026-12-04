// The neutral yield-type tag's words on its own fill, over every plane a /portfolio row sits on
// (portfolio-asset-mark.md § Signed, wave 34; WCAG 1.4.3). The fill is `Tag`'s `bg-ink/6`, which
// `screens/portfolio-asset-mark.test.tsx` pins on the rendered tag.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  channels,
  composite,
  ratio,
  resolve,
  rowPlanes,
  stripCss,
  themeBlocks,
} from './__fixtures__/palette';
import { TD } from './components/ui/table-anatomy';

const here = dirname(fileURLToPath(import.meta.url));
const CSS = stripCss(readFileSync(join(here, 'index.css'), 'utf8'), 'index.css');
const BLOCKS = themeBlocks(CSS);

const TEXT_FLOOR = 4.5;
const TAG_FILL = 0.06;

describe.each(['light', 'dark'] as const)("the neutral tag on /portfolio's rows, %s", (theme) => {
  const ink = channels(resolve(BLOCKS, theme, 'ink'));
  const veil = (alpha: number, plane: string) => composite({ ch: ink, alpha }, plane);
  // Read off the table cell's own classes; a record's zebra below md is one of the same planes.
  const rows = rowPlanes(CSS, theme, TD);
  const least = (text: string) =>
    Math.min(...rows.map((row) => ratio(resolve(BLOCKS, theme, text), veil(TAG_FILL, row))));

  it('reads its `ink` words at 4.5 : 1 or more on every plane', () => {
    expect(least('ink')).toBeGreaterThanOrEqual(TEXT_FLOOR);
  });

  // The control: the rejected recipe falls under the floor on these planes, so they do bite.
  it('would not hold `muted` words on the same fill', () => {
    expect(least('muted')).toBeLessThan(TEXT_FLOOR);
  });
});
