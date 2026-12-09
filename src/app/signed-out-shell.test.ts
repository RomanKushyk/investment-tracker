import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterAll, describe, expect, it, vi } from 'vitest';

import {
  barePlanes,
  composite,
  knobTintOf,
  mixOf,
  ratio,
  resolve,
  stripCss,
  themeBlocks,
  type Theme,
} from '../__fixtures__/palette';

// `auth/app.ts` reads `location.hostname` as it loads, and `SignedOutShell` reaches it through
// `Sidebar`, so every module that reaches it comes in after the stub.
vi.stubGlobal('location', new URL('http://localhost:3300/'));
// The build inlines the version; the legal line under the card prints it.
vi.stubGlobal('__APP_VERSION__', '0.0.0');
afterAll(() => vi.unstubAllGlobals());

const { SignedOutShell } = await import('./SignedOutShell');
const { uk } = await import('../i18n/messages');

// THE SIGNED-OUT SHELL ON THE GLOW (signed-out.md § Signed): the glow behind a dissolved bar and
// one glass card, on every page that has no portfolio behind it.
const html = renderToStaticMarkup(
  createElement(
    MemoryRouter,
    { initialEntries: ['/sign-in'] },
    createElement(SignedOutShell, null, createElement('p', null, 'x')),
  ),
);

/** The opening tag that starts at `from`. */
const tagAt = (from: number) => html.slice(from, html.indexOf('>', from) + 1);
/** The class tokens of an opening tag, split on whitespace. */
const classesOf = (tag: string) => (tag.match(/\sclass="([^"]*)"/)?.[1] ?? '').split(/\s+/);

const HEADER_AT = html.indexOf('<header');
const header = html.slice(HEADER_AT, html.indexOf('</header>') + '</header>'.length);

describe('the glow sits behind the shell', () => {
  it('renders the glow before the bar, over the page fill the shell keeps', () => {
    const glowAt = html.search(/<div\b[^>]*\bdata-backdrop\b/);
    expect(glowAt, 'the shell renders no `data-backdrop`').toBeGreaterThan(-1);
    expect(classesOf(tagAt(glowAt)), 'the backdrop is not the glow').toContain('glow');
    expect(glowAt, 'the glow comes after the bar').toBeLessThan(HEADER_AT);

    expect(html.startsWith('<div'), 'the shell does not open on its root').toBe(true);
    const root = classesOf(tagAt(0));
    expect(root, 'the root does not isolate the glow’s layer').toContain('isolate');
    expect(root, 'the page fill under the glow is gone').toContain('bg-page');
  });
});

// The signed-in bar's form (mobile-bar-and-sheet.md § Implementation amendment: the dissolved bar),
// on every signed-out page (signed-out.md § Implementation amendment: the dissolved bar).
describe('the bar is dissolved into the page', () => {
  const bar = classesOf(tagAt(HEADER_AT));
  const ROW_AT = html.indexOf('<div', HEADER_AT);
  const row = classesOf(tagAt(ROW_AT));

  // The header and its row both: a surface on either puts the band back.
  it.each([
    ['header', bar],
    ['row', row],
  ])('the %s has no fill, no glass, no blur, no edge, and scrolls with the page', (_, classes) => {
    expect(
      classes.filter((c) =>
        /^(?:[\w-]+:)?(?:bg-|glass|backdrop-|border|shadow|ring|sticky$|fixed$|absolute$)/.test(c),
      ),
      'the bar wears a surface, an edge or a pin',
    ).toEqual([]);
  });

  it('stands under the top safe area, a 56 row padded 36 from md and 12 below', () => {
    expect(bar, 'the bar sits under the notch').toContain('pt-[env(safe-area-inset-top)]');
    for (const token of ['h-14', 'px-9', 'max-md:px-3'])
      expect(row, `the row lost \`${token}\``).toContain(token);
  });
});

describe('the card is the one glass card', () => {
  it('wears the glass at r24 and draws its edge inside, so nothing moves «Продовжити»', () => {
    const cardAt = html.indexOf('<div', html.indexOf('<main'));
    expect(cardAt, 'the shell renders no card').toBeGreaterThan(-1);
    const card = classesOf(tagAt(cardAt));
    expect(card).toContain('glass');
    expect(card).toContain('rounded-3xl');
    expect(
      card.filter((c) => /^(?:[\w-]+:)?(?:border|bg-|ring|shadow)/.test(c)),
      'an outer edge or a fill of its own',
    ).toEqual([]);
  });
});

describe('the bar holds the plate, the wordmark and the language control', () => {
  it('draws the 28 plate and the wordmark', () => {
    expect(header, 'the plate is not the 28 at r7').toContain('size-[28px] rounded-[7px]');
    expect(header, 'the wordmark is gone').toContain('>quirenote<');
  });

  it('carries the language control and no theme control', () => {
    expect(header).toContain(`aria-label="${uk.settings.language.ariaLabel}"`);
    expect(header, 'a theme control sits in the bar').not.toContain(uk.settings.theme.ariaLabel);
  });

  // `muted` on the well falls under 4.5 : 1 over a light glow peak; an unselected segment is
  // operable, so WCAG 1.4.3 holds it to 4.5 (signed-out.md § Implementation amendment).
  it('labels the unselected language in `ink` on the bare page', () => {
    const idle = [...header.matchAll(/<button[^>]*role="radio"[^>]*>/g)]
      .map((m) => m[0])
      .filter((tag) => tag.includes('aria-checked="false"'));
    expect(idle, 'no unselected language segment').toHaveLength(1);
    const classes = classesOf(idle[0]);
    expect(classes).toContain('text-ink');
    expect(classes).not.toContain('text-muted');
  });
});

// With no surface, the bar's text reads on the bare page and each glow peak, never a card, as the
// signed-in bar's does (`sidebar-plane.test.ts`).
describe('the bar’s text reads on the bare page', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const CSS = stripCss(readFileSync(join(here, '../index.css'), 'utf8'), 'index.css');
  const BLOCKS = themeBlocks(CSS);
  const THEMES: Theme[] = ['light', 'dark'];

  const planes = (theme: Theme) => barePlanes(CSS, theme);
  const well = (theme: Theme) => (plane: string) =>
    composite(mixOf(BLOCKS, theme, 'glass-well'), plane);

  it.each(THEMES)('the wordmark clears 4.5 : 1 in %s', (theme) => {
    const ink = resolve(BLOCKS, theme, 'ink');
    expect(Math.min(...planes(theme).map((plane) => ratio(ink, plane)))).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it.each(THEMES)('the plate clears 3 : 1 in %s', (theme) => {
    const plate = resolve(BLOCKS, theme, 'logo-outline');
    expect(Math.min(...planes(theme).map((plane) => ratio(plate, plane)))).toBeGreaterThanOrEqual(
      3,
    );
  });

  it.each(THEMES)('the idle language segment clears 4.5 : 1 on its well in %s', (theme) => {
    const ink = resolve(BLOCKS, theme, 'ink');
    const least = Math.min(...planes(theme).map((plane) => ratio(ink, well(theme)(plane))));
    expect(least).toBeGreaterThanOrEqual(4.5);
  });

  it.each(THEMES)('the selected language segment clears 4.5 : 1 on its knob in %s', (theme) => {
    const label = resolve(BLOCKS, theme, 'segment-label');
    const knob = (plane: string) => composite(knobTintOf(BLOCKS, theme), well(theme)(plane));
    const least = Math.min(...planes(theme).map((plane) => ratio(label, knob(plane))));
    expect(least).toBeGreaterThanOrEqual(4.5);
  });
});
