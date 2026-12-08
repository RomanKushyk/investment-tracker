import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  apca,
  channels,
  composite,
  declaredIn,
  mixInto,
  ratio,
  resolve,
  stripCss,
  themeBlocks,
  type Theme,
} from './__fixtures__/palette';
import { buttonVariants } from './components/ui/button-variants';

// controls.md § Wave 38: a disabled filled button is its own hue in `card` under a `muted` label,
// readable against its fill and quieter than the enabled pair. The readings live here, not there.
const here = dirname(fileURLToPath(import.meta.url));
const BLOCKS = themeBlocks(stripCss(readFileSync(join(here, 'index.css'), 'utf8'), 'index.css'));

const FILLED = { primary: ['accent', 'accent-fg'], danger: ['neg', 'card'] } as const;
type Filled = keyof typeof FILLED;
const THEMES: Theme[] = ['light', 'dark'];
const CASES = (Object.keys(FILLED) as Filled[]).flatMap((v) => THEMES.map((t) => [v, t] as const));

/** A colour token as it paints: one opaque token mixed into another, or a hex down an alias chain. */
function paint(theme: Theme, name: string): string {
  const raw = declaredIn(BLOCKS[theme], name) ?? declaredIn(BLOCKS.light, name);
  return raw?.startsWith('color-mix(')
    ? mixInto(BLOCKS, theme, name)
    : resolve(BLOCKS, theme, name);
}

/** The pair a disabled button draws, read off its classes: a whole-button fade composites fill and
 *  label over `card`; a disabled fill and label are tokens of their own. */
function disabledPair(variant: Filled, theme: Theme): { fill: string; label: string } {
  const classes = buttonVariants({ variant }).split(/\s+/);
  const [fill, label] = FILLED[variant];
  const fade = classes.find((c) => /^disabled:opacity-\d+$/.test(c));
  if (fade) {
    const alpha = Number(fade.split('-').pop()) / 100;
    const card = resolve(BLOCKS, theme, 'card');
    const at = (name: string) => composite({ ch: channels(paint(theme, name)), alpha }, card);
    return { fill: at(fill), label: at(label) };
  }
  const own = (prefix: string) => {
    const c = classes.find((k) => k.startsWith(prefix));
    expect(c, `${variant} draws no ${prefix}… when disabled`).toBeDefined();
    return paint(theme, c!.slice(prefix.length));
  };
  return { fill: own('disabled:bg-'), label: own('disabled:text-') };
}

// Each pair's reading, so a token that drifts is caught before the floor is.
const PINNED: Record<Filled, Record<Theme, number>> = {
  primary: { light: 4.45, dark: 3.85 },
  danger: { light: 4.21, dark: 4.38 },
};

describe('a disabled filled button reads its label against its own fill', () => {
  it.each(CASES)('%s, %s: at least 3.11 : 1', (variant, theme) => {
    const { fill, label } = disabledPair(variant, theme);
    const r = ratio(label, fill);
    expect(r, `${variant} ${theme} reads ${r.toFixed(2)} : 1`).toBeGreaterThanOrEqual(3.11);
  });

  it.each(CASES)('%s, %s: at least APCA Lc 30', (variant, theme) => {
    const { fill, label } = disabledPair(variant, theme);
    const lc = Math.abs(apca(label, fill));
    expect(lc, `${variant} ${theme} reads Lc ${lc.toFixed(1)}`).toBeGreaterThanOrEqual(30);
  });

  it.each(CASES)('%s, %s: quieter than the enabled pair', (variant, theme) => {
    const { fill, label } = disabledPair(variant, theme);
    const [on, onLabel] = FILLED[variant];
    const enabled = ratio(paint(theme, onLabel), paint(theme, on));
    expect(ratio(label, fill)).toBeLessThan(enabled);
  });

  it.each(CASES)('%s, %s: reads as pinned', (variant, theme) => {
    const { fill, label } = disabledPair(variant, theme);
    expect(ratio(label, fill)).toBeCloseTo(PINNED[variant][theme], 2);
  });

  // Opaque, so the page, a glass card and a glass dialog behind it change nothing.
  it.each(Object.keys(FILLED) as Filled[])(
    '%s draws no fade over the plane behind it',
    (variant) => {
      expect(buttonVariants({ variant })).not.toMatch(/disabled:opacity-/);
    },
  );
});

describe('the APCA reader matches apca-w3', () => {
  // apca-w3@0.1.9: APCAcontrast(sRGBtoY(text), sRGBtoY(bg)).
  it.each([
    ['#888888', '#ffffff', 63.0565],
    ['#ffffff', '#000000', -107.8847],
  ])('%s on %s reads Lc %d', (text, bg, lc) => {
    expect(apca(text, bg)).toBeCloseTo(lc, 3);
  });
});
