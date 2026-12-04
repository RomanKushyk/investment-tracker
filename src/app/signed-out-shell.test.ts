import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterAll, describe, expect, it, vi } from 'vitest';

import {
  composite,
  glassPlanes,
  knobTintOf,
  mixOf,
  ratio,
  resolve,
  ruleBody,
  stripCss,
  themeBlocks,
  type Theme,
} from '../__fixtures__/palette';

// `auth/app.ts` reads `location.hostname` as it loads, and `SignedOutShell` reaches it through
// `Sidebar`, so every module that reaches it comes in after the stub.
vi.stubGlobal('location', new URL('http://localhost:3300/'));
afterAll(() => vi.unstubAllGlobals());

const { SignedOutShell } = await import('./SignedOutShell');
const { uk } = await import('../i18n/messages');

// THE SIGNED-OUT SHELL ON THE GLOW (signed-out.md § Signed): the glow behind a glass bar and one
// glass card, on every page that has no portfolio behind it.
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

describe('the bar is a glass band', () => {
  const bar = classesOf(tagAt(HEADER_AT));

  it('wears the band, with one hairline toward the content and the signed height', () => {
    for (const token of ['glass-band', 'border-b', 'border-hairline', 'h-[57px]'])
      expect(bar, `the bar lost \`${token}\``).toContain(token);
  });

  it('paints no fill of its own, is square, and takes none of the card’s ring, bevel or shadow', () => {
    expect(
      bar.filter((c) => /^(?:[\w-]+:)?bg-/.test(c)),
      'a fill fights the band’s',
    ).toEqual([]);
    expect(
      bar.filter((c) => /^(?:[\w-]+:)?rounded/.test(c)),
      'a full-bleed bar is square',
    ).toEqual([]);
    expect(
      bar.filter((c) => /^(?:[\w-]+:)?glass$/.test(c)),
      'the card’s glass draws a ring along the viewport’s edges',
    ).toEqual([]);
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
});

// The band's fill over the glow is the only plane the bar's text reads on, and F1's opaque card
// is the one it falls back to (reduced transparency, or no `backdrop-filter`).
describe('the bar’s text reads on the band and on its fallback', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const CSS = stripCss(readFileSync(join(here, '../index.css'), 'utf8'), 'index.css');
  const BLOCKS = themeBlocks(CSS);
  const THEMES: Theme[] = ['light', 'dark'];

  // The planes are `glass-fill`'s, so a band on another fill would leave every reading vacuous.
  it('takes the fill the planes are computed from', () => {
    expect(ruleBody(CSS, '@utility glass-band')).toContain(
      'background-color: var(--color-glass-fill);',
    );
  });

  const planes = (theme: Theme) => [...glassPlanes(CSS, theme), resolve(BLOCKS, theme, 'card')];
  const well = (theme: Theme) => (plane: string) =>
    composite(mixOf(BLOCKS, theme, 'glass-well'), plane);

  it.each(THEMES)('the wordmark clears 4.5 : 1 in %s', (theme) => {
    const ink = resolve(BLOCKS, theme, 'ink');
    expect(Math.min(...planes(theme).map((plane) => ratio(ink, plane)))).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it.each(THEMES)('the idle language segment clears 4.5 : 1 on its well in %s', (theme) => {
    const muted = resolve(BLOCKS, theme, 'muted');
    const least = Math.min(...planes(theme).map((plane) => ratio(muted, well(theme)(plane))));
    expect(least).toBeGreaterThanOrEqual(4.5);
  });

  it.each(THEMES)('the selected language segment clears 4.5 : 1 on its knob in %s', (theme) => {
    const label = resolve(BLOCKS, theme, 'segment-label');
    const knob = (plane: string) => composite(knobTintOf(BLOCKS, theme), well(theme)(plane));
    const least = Math.min(...planes(theme).map((plane) => ratio(label, knob(plane))));
    expect(least).toBeGreaterThanOrEqual(4.5);
  });
});
