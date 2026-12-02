import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// THE ACCENT'S CONSUMERS, WHICH ARE THE HALF A CONTRAST TEST CANNOT SEE.
// `palette-mirror.test.ts` proves the family holds its values; nothing there notices if the
// primary button goes back to `bg-ink` or the capital line back to gain green, since the
// tokens would still be declared and still clear their bars.
//
// NO COLOUR MATHS HERE, DELIBERATELY: every assertion below is about which token a file NAMES
// rather than what the value reads, so this one imports no palette reader.
//
// SOURCE TEXT, the house idiom: this file runs in the suite's `node` environment.
const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, rel), 'utf8');

/** The comments these files carry NAME every token asserted below, so an unstripped match is
 *  satisfied by prose about a token instead of the token.
 *
 *  Copied SIGNATURE AND ALL rather than imported:
 *  `ts-reader-census.test.ts` holds every copy to one text. */
function stripTs(source: string, file: string): string {
  const sf = ts.createSourceFile(
    file,
    source,
    // Parsed JSDoc puts a comment's own tokens in the walk: a `//` inside a JSDoc type is then
    // cut on its own, and the rest of the block is left.
    { languageVersion: ts.ScriptTarget.Latest, jsDocParsingMode: ts.JSDocParsingMode.ParseNone },
    true,
  );
  // Not in the public typings; typescript-estree reads the same field and throws on it too.
  const [error] = (sf as unknown as { parseDiagnostics: ts.Diagnostic[] }).parseDiagnostics;
  if (error) {
    const why = ts.flattenDiagnosticMessageText(error.messageText, ' ');
    throw new Error(`${file} does not parse: ${why}`);
  }
  const cuts: [number, number][] = [];
  // Returns nothing: a truthy return stops TypeScript's iteration.
  const cut = (pos: number, end: number) => {
    cuts.push([pos, end]);
  };
  // Every comment is trivia before some token; JSX text is a token, never trivia.
  const visit = (node: ts.Node): void => {
    if (!ts.isTokenKind(node.kind)) return node.getChildren(sf).forEach(visit);
    if (node.kind === ts.SyntaxKind.JsxText) return;
    ts.forEachTrailingCommentRange(source, node.pos, cut);
    ts.forEachLeadingCommentRange(source, node.pos, cut);
  };
  visit(sf);
  let out = '';
  let at = 0;
  for (const [pos, end] of cuts) {
    // At position 0 the leading scan starts collecting at once and repeats the trailing scan.
    if (pos < at) continue;
    out += source.slice(at, pos) + source.slice(pos, end).replace(/[^\r\n\u2028\u2029]/g, '');
    at = end;
  }
  return out + source.slice(at);
}

describe('the primary button is the accent', () => {
  const variants = stripTs(
    read('components/ui/button-variants.ts'),
    'components/ui/button-variants.ts',
  );

  /** An anchor rather than a whole-file match: `bg-accent` anywhere in this file would
   *  satisfy a bare search, including on the `outline` arm, which must not have it.
   *
   *  RESOLVED INSIDE EACH `it`, NEVER IN THE DESCRIBE BODY. An `expect()` that runs while
   *  vitest COLLECTS the file throws before any test registers, so a renamed anchor would
   *  take every other guard here down with it instead of failing one assertion. */
  const primary = () => {
    const m = variants.match(/\bprimary:\s*'([^']*)'/);
    expect(
      m,
      "the `primary` variant is no longer a single-quoted class string — this file's anchor is gone",
    ).not.toBeNull();
    return m![1];
  };

  it.each([
    ['the fill', 'bg-accent'],
    ['the label', 'text-accent-fg'],
    ['the hover step', 'hover:bg-accent-hover'],
    ['the pressed step', 'active:bg-accent-pressed'],
  ])('takes %s from the accent family (`%s`)', (_label, utility) => {
    expect(primary().split(/\s+/)).toContain(utility);
  });

  it('is off `ink`, which stays in this file for the tracks and the outline edge', () => {
    // TOKEN-EXACT: a `\b` is satisfied by a hyphen, so `/\bbg-ink\b/` also matches inside
    // `hover:bg-ink-hover`, and two regexes that read as independent floors were one.
    const utilities = primary().split(/\s+/);
    expect(utilities).not.toContain('bg-ink');
    expect(utilities).not.toContain('hover:bg-ink-hover');
  });
});

describe("the coupon card does not spend the screen's one accent fill", () => {
  // `/` IS THE SCREEN THAT HAD TWO: its main CTA and the coupon-due card carried the same
  // filled variant, and both are at rest whenever a bond's next coupon date has passed — so
  // one main CTA per screen was broken BY THE CLOCK rather than by a click.
  //
  // A SOURCE GUARD BECAUSE THE BROWSER CHECK IS NOT A GATE: the card only renders on some
  // dates, so a later reading might not reproduce it.
  //
  // THIS PINS ONE CONTROL, NOT THE INVARIANT. While `primary` stays the Button's default
  // variant a bare `<Button>` can spend a screen's fill without naming it — #115 has both
  // halves.
  const card = stripTs(
    read('screens/daily-quotes/CouponDueCard.tsx'),
    'screens/daily-quotes/CouponDueCard.tsx',
  );

  it('leaves the coupon card the outline, not the fill', () => {
    const confirm = card.match(/<Button[^>]*onClick=\{handleConfirm\}[^>]*>/);
    expect(
      confirm,
      'the coupon card no longer has a confirm Button — the anchor is gone',
    ).not.toBeNull();
    expect(confirm![0]).toContain('variant="outline"');
  });

  it('keeps its way out a ghost, so the pair still reads as trigger and escape', () => {
    // An outline beside an outline is a different control: if the skip takes an edge too, the
    // card has two equal buttons and the demotion cost the confirm its emphasis.
    const skip = card.match(/<Button[^>]*onClick=\{onSkip\}[^>]*>/);
    expect(skip, 'the coupon card no longer has a skip Button').not.toBeNull();
    expect(skip![0]).toContain('variant="ghost"');
  });
});

describe('the capital area chart is the accent', () => {
  const colors = stripTs(read('../packages/core/src/colors.ts'), '../packages/core/src/colors.ts');
  const area = stripTs(
    read('components/charts/BalancesArea.tsx'),
    'components/charts/BalancesArea.tsx',
  );

  /** Scoped, because `colors.ts` also holds `SERIES` and the tooltip objects: a whole-file
   *  `not.toMatch(/pos:/)` fails on a `pos:` key added to any of those. */
  const chartMap = () => {
    const at = colors.indexOf('export const CHART = {');
    expect(at, 'the `CHART` object is no longer declared as it was').toBeGreaterThan(-1);
    return colors.slice(at, colors.indexOf('};', at));
  };

  it('gives `CHART` the accent and takes the gain pair away', () => {
    // Gain and loss belong to DELTAS (*Interaction rules*): total capital over time has no
    // direction to report, so the line was a green saying "up" about the axis.
    const map = chartMap();
    expect(map).toMatch(/\baccent:\s*'var\(--color-chart-accent\)'/);
    expect(map, 'the area fades the accent itself, so a tint has no reader').not.toMatch(
      /\baccentTint:/,
    );
    expect(map).not.toMatch(/\bpos:/);
    expect(map).not.toMatch(/\bposTint:/);
  });

  it('paints the line, both dots and both stops of the fill from the accent', () => {
    // FIVE READS, COUNTED rather than merely present: all are the same token, so a bare
    // `toContain` passes with four of the five reverted.
    expect(area.match(/CHART\.accent\b/g) ?? []).toHaveLength(5);
    expect(area).not.toMatch(/CHART\.accentTint\b/);
    expect(area).not.toMatch(/CHART\.pos/);
  });

  it('fades the area from 32 % at the line to 0 at the baseline', () => {
    // `charts.md` § Signed › Anatomy: "A gradient of the series colour from 32 % to 0".
    const stops = [...area.matchAll(/<stop\b[^>]*\/>/g)].map((m) => m[0]);
    expect(stops).toHaveLength(2);
    expect(stops[0]).toMatch(/offset="0"/);
    expect(stops[0]).toMatch(/stopColor=\{CHART\.accent\}/);
    expect(stops[0]).toMatch(/stopOpacity=\{0\.32\}/);
    expect(stops[1]).toMatch(/offset="1"/);
    expect(stops[1]).toMatch(/stopColor=\{CHART\.accent\}/);
    expect(stops[1]).toMatch(/stopOpacity=\{0\}/);
    expect(area).toMatch(/<linearGradient\b[^>]*\bid=\{(\w+)\}/);
    const id = area.match(/<linearGradient\b[^>]*\bid=\{(\w+)\}/)![1];
    expect(area, 'the area is not filled with its own gradient').toContain(
      'fill={`url(#${' + id + '})`}',
    );
  });

  it('rings the hover dot in `card`, never the seeded white', () => {
    expect(
      area,
      "`activeDot` IS SPREAD AFTER recharts' own white ring, so a dot without a stroke of its " +
        'own leaves a literal white ring on a card that follows the theme',
    ).toMatch(/activeDot=\{(?:[^{}]*\?\s*false\s*:\s*)?ringed\(CHART\.accent\)\}/);
  });

  it('lets the stops be the only alpha the fill has', () => {
    // recharts' `Area` defaults `fillOpacity` to 0.6, which multiplies with the stops: left
    // out, the 32 % at the line reads as 19 %.
    expect(area).toMatch(/fillOpacity=\{1\}/);
  });

  // The /overview hero's area (shell.md § Page): stroke `accent` 1.6, fill `accent` 26 % → 0.
  describe("the hero's area", () => {
    const hero = stripTs(
      read('components/charts/CapitalArea.tsx'),
      'components/charts/CapitalArea.tsx',
    );

    it('paints the line and both stops from the accent, and nothing from the gain pair', () => {
      expect(hero.match(/CHART\.accent\b/g) ?? []).toHaveLength(3);
      expect(hero).not.toMatch(/CHART\.pos/);
      expect(hero).toMatch(/strokeWidth=\{1\.6\}/);
    });

    it('fades from 26 % at the line to 0, through its own gradient at full fill opacity', () => {
      const stops = [...hero.matchAll(/<stop\b[^>]*\/>/g)].map((m) => m[0]);
      expect(stops).toHaveLength(2);
      expect(stops[0]).toMatch(/offset="0"/);
      expect(stops[0]).toMatch(/stopOpacity=\{0\.26\}/);
      expect(stops[1]).toMatch(/offset="1"/);
      expect(stops[1]).toMatch(/stopOpacity=\{0\}/);
      const id = hero.match(/<linearGradient\b[^>]*\bid=\{(\w+)\}/)![1];
      expect(hero).toContain('fill={`url(#${' + id + '})`}');
      expect(hero).toMatch(/fillOpacity=\{1\}/);
    });
  });

  // The `chart-` alias is asserted in `palette-mirror.test.ts`, which reads `index.css`
  // through `stripCss` and this file does not: `index.css` argues from its own token text on
  // nearly every line, so an unstripped `toContain` there is satisfied by a comment.
});
