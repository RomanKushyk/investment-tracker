// Wave 33's gates over the shipped asset tokens in both themes (`asset-palette-parchment.md`
// § Signed). The checks and thresholds are the dataviz skill's `validate_palette.js` with
// `pairs: 'all'`, ported because the script is not in the repo: OKLCH lightness band, chroma
// floor, every-pair CVD separation under Machado–Oliveira–Fernandes (2009) at severity 1.0, and
// the normal-vision floor. Its contrast check against `card` is `palette-mirror.test.ts`'s.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { COLOR_KEYS } from '@quirenote/core/colors';
import {
  ASSET_SLOTS as SLOTS,
  linear,
  ratio,
  resolve,
  stripCss,
  themeBlocks,
} from './__fixtures__/palette';

const here = dirname(fileURLToPath(import.meta.url));
const BLOCKS = themeBlocks(stripCss(readFileSync(join(here, 'index.css'), 'utf8'), 'index.css'));

const BAND = { light: [0.43, 0.77], dark: [0.48, 0.67] } as const;
const CHROMA_FLOOR = 0.1;
const CVD_TARGET = 8;
const NORMAL_FLOOR = 15;
// The app's own colours an asset main keeps its distance from; the owner chose 5 over 10 so the
// palette could stay near the parchment.
const SEMANTIC = [
  'accent',
  'warn',
  'pos',
  'neg',
  'info',
  'payout-dividend',
  'payout-coupon',
  'logo-outline',
];
const SEMANTIC_FLOOR = 5;
const MACHADO = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
};

function oklab([r, g, b]: number[]): number[] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const simulate = (hex: string, kind: keyof typeof MACHADO) =>
  MACHADO[kind].map((row) =>
    Math.min(
      1,
      Math.max(
        0,
        row.reduce((sum, k, i) => sum + k * linear(hex)[i], 0),
      ),
    ),
  );

/** Euclidean distance in OKLab, ×100; no `kind` is unsimulated vision. */
function deltaE(a: string, b: string, kind?: keyof typeof MACHADO): number {
  const [p, q] = [a, b].map((hex) => oklab(kind ? simulate(hex, kind) : linear(hex)));
  return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

// The keys are ordinal (`asset-palette-parchment.md` § The keys are ordinal): a slot's key names its
// place, never a holding, since any asset may take slot 1.
it('an asset can hold the keys c1 to c8, in the signed order', () => {
  expect(COLOR_KEYS).toEqual([...SLOTS]);
  expect(COLOR_KEYS.slice(0, 4)).toEqual(['c1', 'c2', 'c3', 'c4']);
});

it('the signed order begins with the keys an asset can hold today', () => {
  expect(SLOTS.slice(0, COLOR_KEYS.length)).toEqual(COLOR_KEYS);
});

describe.each(['light', 'dark'] as const)('the eight asset slots in %s', (theme) => {
  const main = (slot: string) => resolve(BLOCKS, theme, slot);
  // Every pair, not neighbours: the order is then a key assignment only.
  const pairs = SLOTS.flatMap((a, i) => SLOTS.slice(i + 1).map((b) => [a, b] as const));

  it('gates all twenty-eight pairs', () => {
    expect(pairs).toHaveLength(28);
  });

  it.each(SLOTS.flatMap((slot) => SEMANTIC.map((token) => [slot, token] as const)))(
    '`%s` is not `%s` and sits at least 5 from it',
    (slot, token) => {
      expect(main(slot)).not.toBe(resolve(BLOCKS, theme, token));
      expect(deltaE(main(slot), resolve(BLOCKS, theme, token))).toBeGreaterThanOrEqual(
        SEMANTIC_FLOOR,
      );
    },
  );

  it.each(SLOTS)('`%s` sits inside the lightness band', (slot) => {
    const [L] = oklab(linear(main(slot)));
    expect(L).toBeGreaterThanOrEqual(BAND[theme][0]);
    expect(L).toBeLessThanOrEqual(BAND[theme][1]);
  });

  it.each(SLOTS)('`%s` clears the chroma floor', (slot) => {
    const [, a, b] = oklab(linear(main(slot)));
    expect(Math.hypot(a, b)).toBeGreaterThanOrEqual(CHROMA_FLOOR);
  });

  it.each(pairs)('`%s` and `%s` stay apart under protan and deutan', (a, b) => {
    const worst = Math.min(deltaE(main(a), main(b), 'protan'), deltaE(main(a), main(b), 'deutan'));
    expect(worst).toBeGreaterThanOrEqual(CVD_TARGET);
  });

  it.each(pairs)('`%s` and `%s` stay apart under normal vision', (a, b) => {
    expect(deltaE(main(a), main(b))).toBeGreaterThanOrEqual(NORMAL_FLOOR);
  });

  // Text never takes a series colour: an avatar's letters are its tint-text on its tint, at AA.
  it.each(SLOTS)('`%s`’s tint-text holds 4.5 : 1 on its tint', (slot) => {
    const text = resolve(BLOCKS, theme, `${slot}-tint-text`);
    expect(ratio(text, resolve(BLOCKS, theme, `${slot}-tint`))).toBeGreaterThanOrEqual(4.5);
  });

  // A share printed on the fill (`charts.md` § Signed › Forms, A3): near-black or white, whichever
  // reads more.
  it.each(SLOTS)('`%s`’s label is the one of the two with more contrast on its fill', (slot) => {
    const dark = resolve(BLOCKS, theme, 'on-fill-dark');
    const light = resolve(BLOCKS, theme, 'on-fill-light');
    const best = ratio(dark, main(slot)) >= ratio(light, main(slot)) ? dark : light;
    expect(resolve(BLOCKS, theme, `${slot}-label`)).toBe(best);
  });
});
