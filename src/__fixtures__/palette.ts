import { expect } from 'vitest';

// The colour guards' one reader of `index.css`; pure, so each guard hands the text in.
// `resolve` reads what renders, following `var()` as the cascade does (CSS Variables L1 §3);
// `declaredHex` reads the literal hex, for what cannot follow `var()`: the favicon's «q» and the
// browser chrome.

/** Quote-aware, because `index.css` holds a comment opener inside a string; loud on an open
 *  comment or string, because truncating would let every assertion pass over a partial file. */
export function stripCss(source: string, what: string): string {
  let out = '';
  let quote = '';
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      // A CSS string cannot hold a raw newline, form feed included (CSS Syntax 3 §3.3, §4.3.5).
      if (c === '\n' || c === '\r' || c === '\f') {
        throw new Error(`${what} has an unterminated string`);
      }
      out += c;
      if (c === '\\') {
        out += source[++i] ?? '';
        // An escaped line break continues the string; CR LF is one break (CSS Syntax 3 §3.3).
        if (source[i] === '\r' && source[i + 1] === '\n') out += source[++i];
      } else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
      out += c;
    } else if (c === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) throw new Error(`${what} has an unterminated /* comment`);
      i = end + 1;
    } else {
      out += c;
    }
  }
  if (quote) throw new Error(`${what} has an unterminated string`);
  return out;
}

/** Each index from `from` that sits outside a string, so a brace in a string value is no rule. */
function* code(source: string, from: number): Generator<number> {
  let quote = '';
  for (let i = from; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else yield i;
  }
}

/** Bounded by its own braces, so a later rule cannot answer for this one. */
export function ruleBody(source: string, opener: string): string {
  const at = source.indexOf(opener + ' {');
  expect(at, `${opener} must be findable — index.css's shape changed`).toBeGreaterThan(-1);
  let depth = 0;
  for (const i of code(source, source.indexOf('{', at))) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(at, i + 1);
  }
  throw new Error(`${opener} is never closed`);
}

export type Blocks = { light: string; dark: string };
export type Theme = keyof Blocks;

/** The two theme blocks of an already-stripped stylesheet. */
export const themeBlocks = (css: string): Blocks => ({
  light: ruleBody(css, '@theme'),
  dark: ruleBody(css, "[data-theme='dark']"),
});

/** The eight asset slots in their signed order (`asset-palette-parchment.md` § The keys are ordinal). */
export const ASSET_SLOTS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'] as const;

export const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const rgbHex = (ch: number[]) =>
  '#' + ch.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');

/** sRGB → linear channels. WCAG's 0.03928 and IEC's 0.04045 split 8-bit values identically. */
export const linear = (hex: string) =>
  channels(hex)
    .map((c) => c / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));

/** sRGB → relative luminance, WCAG 2.x. */
export function luminance(hex: string): number {
  const lin = linear(hex);
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function ratio(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** A block's own level: a nested rule's (`@keyframes`, `@media`) declarations are not its own. */
function ownLevel(block: string): string {
  let depth = 0;
  let out = '';
  let last = 0;
  for (const i of code(block, 0)) {
    if (block[i] === '{' && ++depth === 2) out += block.slice(last, i);
    else if (block[i] === '}' && --depth === 1) last = i + 1;
  }
  return out + block.slice(last);
}

/** One block's own declaration, raw; the last one wins, as in the cascade, and the last in a
 *  block may omit its `;`. `undefined` is not an error: the dark block inherits `@theme`. */
export function declaredIn(block: string, name: string): string | undefined {
  const all = [...ownLevel(block).matchAll(new RegExp(`--color-${name}:\\s*([^;}]+)`, 'g'))];
  return all.length ? all[all.length - 1][1].trim() : undefined;
}

export function declared(block: string, name: string): string {
  const value = declaredIn(block, name);
  expect(value, `--color-${name} is not declared in this block`).toBeDefined();
  return value!;
}

/** The declaration the cascade uses for a theme: its own block's, else `@theme`'s. */
function inTheme(blocks: Blocks, theme: Theme, name: string): string {
  const value = declaredIn(blocks[theme], name) ?? declaredIn(blocks.light, name);
  expect(value, `--color-${name} is declared in neither ${theme} nor @theme`).toBeDefined();
  return value!;
}

/** The colour that renders: a `var(--color-x)` chain followed to its hex. */
export function resolve(blocks: Blocks, theme: Theme, name: string, seen: string[] = []): string {
  expect(seen, `--color-${name} resolves in a cycle: ${[...seen, name].join(' → ')}`).not.toContain(
    name,
  );
  const value = inTheme(blocks, theme, name);
  const alias = value.match(/^var\(\s*--color-([a-z0-9-]+)\s*(?:,\s*(.+))?\)$/);
  if (alias) return resolve(blocks, theme, alias[1], [...seen, name]);
  const hex = value.toLowerCase();
  expect(hex, `--color-${name} is neither a hex nor a --color-* alias (got \`${value}\`)`).toMatch(
    /^#[0-9a-f]{6}$/,
  );
  return hex;
}

/** A translucent token's channels and alpha, through the cascade like `resolve`: a dark block
 *  that omits it renders `@theme`'s, and the one-for-one palette guard is what refuses that. */
export function veilOf(blocks: Blocks, theme: Theme, name: string): { ch: number[]; alpha: number } {
  const value = inTheme(blocks, theme, name);
  const m = value.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/);
  expect(m, `--color-${name} is not an rgba(…) veil (got ${value})`).not.toBeNull();
  return { ch: [+m![1], +m![2], +m![3]], alpha: +m![4] };
}

/** Source-over on an opaque plane (Compositing and Blending L1 §5.1): what a veil renders as. */
export function composite(veil: { ch: number[]; alpha: number }, behind: string): string {
  const b = channels(behind);
  return rgbHex(veil.ch.map((c, i) => c * veil.alpha + b[i] * (1 - veil.alpha)));
}

/** A `color-mix(in srgb, var(--color-x) N%, transparent)` token as the veil it paints. */
export function mixOf(blocks: Blocks, theme: Theme, name: string): { ch: number[]; alpha: number } {
  const value = inTheme(blocks, theme, name);
  const m = value.match(
    /^color-mix\(in srgb, var\(--color-([a-z0-9-]+)\) ([0-9.]+)%, transparent\)$/,
  );
  expect(m, `--color-${name} is not one token mixed with transparent (got ${value})`).not.toBeNull();
  return { ch: channels(resolve(blocks, theme, m![1])), alpha: +m![2] / 100 };
}

/** A `color-mix(in srgb, var(--color-x) N%, var(--color-y))` token, one opaque token into another,
 *  as the colour it paints. */
export function mixInto(blocks: Blocks, theme: Theme, name: string): string {
  const value = inTheme(blocks, theme, name).replace(/\s+/g, ' ');
  const m = value.match(
    /^color-mix\( ?in srgb, var\(--color-([a-z0-9-]+)\) ([0-9.]+)%, var\(--color-([a-z0-9-]+)\) ?\)$/,
  );
  expect(m, `--color-${name} is not one token mixed into another (got ${value})`).not.toBeNull();
  const top = { ch: channels(resolve(blocks, theme, m![1])), alpha: +m![2] / 100 };
  return composite(top, resolve(blocks, theme, m![3]));
}

/** APCA-W3 0.0.98G's signed Lc, the text on its background: apca-w3@0.1.9's `APCAcontrast` over
 *  `sRGBtoY`, whose constants these are; it carries the published floor for disabled text, Lc 30. */
export function apca(text: string, bg: string): number {
  const y = (hex: string) => {
    const [r, g, b] = channels(hex).map((c) => Math.pow(c / 255, 2.4));
    const raw = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
    return raw > 0.022 ? raw : raw + Math.pow(0.022 - raw, 1.414);
  };
  const [t, b] = [y(text), y(bg)];
  if (Math.abs(b - t) < 0.0005) return 0;
  if (b > t) {
    const s = (Math.pow(b, 0.56) - Math.pow(t, 0.57)) * 1.14;
    return s < 0.1 ? 0 : (s - 0.027) * 100;
  }
  const s = (Math.pow(b, 0.65) - Math.pow(t, 0.62)) * 1.14;
  return s > -0.1 ? 0 : (s + 0.027) * 100;
}

/** A tinted knob (the segmented `glass-knob-tint`, the switch's `switch-knob`), `accent` mixed into
 *  `card` and that at an alpha, as the veil it paints; one level deeper than `mixOf` reads. */
export function knobTintOf(
  blocks: Blocks,
  theme: Theme,
  name = 'glass-knob-tint',
): { ch: number[]; alpha: number } {
  const value = inTheme(blocks, theme, name).replace(/\s+/g, ' ');
  const m = value.match(
    /^color-mix\( ?in srgb, color-mix\(in srgb, var\(--color-accent\) ([0-9.]+)%, var\(--color-card\)\) ([0-9.]+)%, transparent ?\)$/,
  );
  expect(m, `--color-${name} is not accent into card at an alpha (got ${value})`).not.toBeNull();
  const tint = composite(
    { ch: channels(resolve(blocks, theme, 'accent')), alpha: +m![1] / 100 },
    resolve(blocks, theme, 'card'),
  );
  return { ch: channels(tint), alpha: +m![2] / 100 };
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

/** `saturate(s)` by Filter Effects 1's matrix, on sRGB values or on linear light: engines differ on
 *  the space a filter function runs in, so a reading takes both. */
export function saturate(hex: string, s: number, space: 'srgb' | 'linear'): string {
  const m = [
    [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s],
    [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s],
    [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s],
  ];
  const v = channels(hex).map((c) => (space === 'linear' ? toLinear(c / 255) : c / 255));
  const out = m.map((r) => Math.min(1, Math.max(0, r[0] * v[0] + r[1] * v[1] + r[2] * v[2])));
  return rgbHex(out.map((c) => 255 * (space === 'linear' ? toSrgb(c) : c)));
}

/** The glass's `saturate()` as a factor, read off the utility. */
export function glassSaturation(css: string): number {
  const filter = ruleBody(css, '@utility glass').match(/\bbackdrop-filter:[^;]*saturate\(([0-9.]+)%\)/);
  expect(filter, 'the glass utility declares no saturate()').not.toBeNull();
  return +filter![1] / 100;
}

/** The bare page and each glow peak on it, what text with no surface under it reads against; dark's
 *  grain at its mean, and light's white grain left out, since it only lightens. */
export function barePlanes(css: string, theme: Theme): string[] {
  const blocks = themeBlocks(css);
  const page = resolve(blocks, theme, 'page');
  const planes = [page, ...[1, 2, 3, 4].map((n) => composite(mixOf(blocks, theme, `glow-${n}-peak`), page))];
  if (theme === 'light') return planes;
  const url = blocks.dark.match(/--glow-grain:\s*url\("data:image\/svg\+xml,([^"]+)"\)/);
  expect(url, 'dark declares no --glow-grain tile').not.toBeNull();
  const opacity = +decodeURIComponent(url![1]).match(/<rect [^>]*opacity='([0-9.]+)'/)![1];
  return planes.map((b) => composite({ ch: [128, 128, 128], alpha: opacity }, b));
}

/** Every plane the glass can show over the page and each glow peak (the blur only averages them),
 *  for a reading to take the least contrasting.
 *  A dialog passes its own `fill`, the opaque planes it can also float over, and its `veil`. */
export function glassPlanes(
  css: string,
  theme: Theme,
  { fill: fillName = 'glass-fill', over = [], veil }: { fill?: string; over?: string[]; veil?: string } = {},
): string[] {
  const blocks = themeBlocks(css);
  const s = glassSaturation(css);
  let backdrops = barePlanes(css, theme);
  backdrops.push(...over.map((name) => resolve(blocks, theme, name)));
  if (veil) backdrops = backdrops.map((b) => composite(veilOf(blocks, theme, veil), b));
  const fill = mixOf(blocks, theme, fillName);
  const sheen = mixOf(blocks, theme, 'glass-sheen');
  return backdrops.flatMap((b) =>
    (['srgb', 'linear'] as const).flatMap((space) => {
      const plane = composite(fill, saturate(b, s, space));
      return [plane, composite(sheen, plane)];
    }),
  );
}

/** The planes a table row lays over the glass: bare, the zebra, the hover veil, and the hover on
 *  an even row. The two steps are read off the cell's own classes, so a change to the row moves
 *  every reading taken on it. */
export function rowPlanes(css: string, theme: Theme, cell: string): string[] {
  const step = (variant: string) => {
    const found = cell.match(new RegExp(`\\bgroup-${variant}/row:bg-ink/(\\d+)\\b`));
    expect(found, `the cell declares its ${variant} veil as a step of ink`).not.toBeNull();
    return +found![1] / 100;
  };
  const [zebra, hover] = [step('even'), step('hover')];
  const ink = channels(resolve(themeBlocks(css), theme, 'ink'));
  const veil = (alpha: number, plane: string) => composite({ ch: ink, alpha }, plane);
  return glassPlanes(css, theme).flatMap((plane) => [
    plane,
    veil(zebra, plane),
    veil(hover, plane),
    veil(hover, veil(zebra, plane)),
  ]);
}

/** The literal hex a theme declares; an alias is refused, since this reader's consumers
 *  cannot follow one. */
export function declaredHex(blocks: Blocks, theme: Theme, name: string): string {
  const value = inTheme(blocks, theme, name);
  expect(value, `--color-${name} is not a plain hex in ${theme} — resolve the alias here`).toMatch(
    /^#[0-9a-fA-F]{6}$/,
  );
  return value.toLowerCase();
}
