import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// Wave 11's C2 (notices-and-toasts.md § Signed, controls-and-overlays.md § Signed): every inline
// status chip and stale or failed line is a glyph in its tone and a word in `ink`, with no fill,
// padding or edge, because a tint on the glass barely shows and a hue alone is colour alone.
const here = dirname(fileURLToPath(import.meta.url));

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

/** The text from `start` to `end`, both included, `end` searched after `start`. */
function between(file: string, start: string, end: string): string {
  const source = stripTs(readFileSync(join(here, file), 'utf8'), file).replace(/\r\n/g, '\n');
  const from = source.indexOf(start);
  expect(from, `${file}: «${start}» is gone`).toBeGreaterThanOrEqual(0);
  const to = source.indexOf(end, from);
  expect(to, `${file}: «${end}» no longer follows «${start}»`).toBeGreaterThan(from);
  return source.slice(from, to + end.length);
}

type Tone = 'info' | 'warn' | 'muted';
/** `chip`: the label size from wave 18; `line`: an 11 px line; `sentence`: the 12 / 18 prose its
 *  notice keeps; `inherit`: a line in its table cell's own size. */
type Size = 'chip' | 'line' | 'sentence' | 'inherit';

const SITES: { name: string; text: () => string; glyphs: [string, Tone][]; size: Size }[] = [
  {
    name: 'the quote row’s provenance chip',
    text: () => between('screens/daily-quotes/QuoteRow.tsx', 'function ProvenanceChipPill', '</>'),
    glyphs: [
      ['RefreshCw', 'info'],
      ['Clock', 'warn'],
      ['Pencil', 'muted'],
    ],
    size: 'chip',
  },
  {
    name: 'the daily quotes’ progress pill',
    text: () => between('screens/DailyQuotes.tsx', '{progress && (', 't.dailyQuotes.filled('),
    glyphs: [['ListChecks', 'info']],
    size: 'chip',
  },
  {
    name: 'CashShortChip',
    text: () => between('components/ui/CashShortChip.tsx', 'export function', '</span>\n'),
    glyphs: [['TriangleAlert', 'warn']],
    size: 'chip',
  },
  {
    name: 'the targets’ Σ',
    text: () => between('screens/Allocation.tsx', 'key={sum}', 't.targets.sumOff('),
    glyphs: [
      ['Check', 'muted'],
      ['TriangleAlert', 'warn'],
    ],
    size: 'chip',
  },
  {
    name: 'AheadChip',
    text: () =>
      between('screens/TransactionPanel.tsx', 'function AheadChip(', '{t.transaction.ahead}'),
    glyphs: [['CalendarClock', 'info']],
    size: 'chip',
  },
  {
    name: 'the archive’s prodOnly notice',
    text: () =>
      between(
        'screens/archive/Repairs.tsx',
        "refused?.kind === 'prodOnly'",
        't.archive.repairs.refused.prodOnly',
      ),
    glyphs: [['Info', 'info']],
    size: 'sentence',
  },
  {
    name: 'the coupon card’s overdue date',
    text: () =>
      between(
        'screens/daily-quotes/CouponDueCard.tsx',
        'due.overdueDays > 0 &&',
        'f.dateShort(due.date)',
      ),
    glyphs: [['TriangleAlert', 'warn']],
    size: 'chip',
  },
  {
    name: 'the users’ stale line',
    text: () => between('screens/AdminUsers.tsx', 'function ReadLine(', 't.users.stale('),
    glyphs: [['TriangleAlert', 'warn']],
    size: 'line',
  },
  {
    name: 'the archive’s refresh-failed line',
    text: () =>
      between('screens/ArchiveAdmin.tsx', 'failure !== undefined ? (', 'r.refreshFailed('),
    glyphs: [['TriangleAlert', 'warn']],
    size: 'line',
  },
  {
    name: 'the run log’s more-failed line',
    text: () =>
      between('screens/archive/RunLog.tsx', 'log.moreFailed &&', 't.archive.read.offline'),
    glyphs: [['TriangleAlert', 'warn']],
    size: 'line',
  },
  {
    name: 'the run log’s incomplete line',
    text: () => between('screens/archive/RunLog.tsx', 'result.complete === false', 'r.incomplete('),
    glyphs: [['TriangleAlert', 'warn']],
    size: 'inherit',
  },
  {
    name: 'the run log’s stale line',
    text: () =>
      between('screens/archive/RunLog.tsx', 'function Stale(', 't.archive.runs.staleStatus('),
    glyphs: [['TriangleAlert', 'warn']],
    size: 'line',
  },
];

/** The glyph drawn in its tone at stroke 2.25: inline as `<Glyph … />`, or picked as a
 *  `[Glyph, 'text-tone']` pair that one `<Glyph … />` draws. */
function drawsGlyph(text: string, glyph: string, tone: Tone): boolean {
  const tags = text.match(new RegExp(`<${glyph}\\b[^>]*/>`, 'g')) ?? [];
  const drawn = (tag: string) => tag.includes('strokeWidth={2.25}') && tag.includes('aria-hidden');
  const inline = tags.some((tag) => drawn(tag) && new RegExp(`\\btext-${tone}\\b`).test(tag));
  const picked =
    new RegExp(`\\[${glyph}, 'text-${tone}'\\]`).test(text) &&
    (text.match(/<Glyph\b[^>]*\/>/g) ?? []).some(drawn);
  return inline || picked;
}

describe('C2: every status chip and line is a glyph and a word', () => {
  it.each(SITES.map((s) => [s.name, s] as const))('%s paints no box', (_, site) => {
    const text = site.text();
    expect(text).not.toMatch(/-tint\b|-tint-text\b/);
    expect(text).not.toMatch(/(^|[\s"'`])(bg-|rounded|border\b|border-|ring-|outline-|shadow-)/);
    expect(text).not.toMatch(/(^|[\s"'`])p[xytrbl]?-/);
  });

  it.each(SITES.map((s) => [s.name, s] as const))(
    '%s draws its glyph in the tone, and its word in ink',
    (_, site) => {
      const text = site.text();
      for (const [glyph, tone] of site.glyphs)
        expect(drawsGlyph(text, glyph, tone), glyph).toBe(true);
      expect(text).toMatch(/\btext-ink\b/);
    },
  );

  it.each(SITES.map((s) => [s.name, s] as const))('%s keeps its size', (_, site) => {
    const text = site.text();
    if (site.size === 'chip') {
      expect(text).toMatch(/\btext-label\b/);
      expect(text).not.toMatch(/text-\[1[0-2]px\]|\btext-xs\b/);
    }
    if (site.size === 'line') {
      expect(text).toMatch(/text-\[11px\]|\btext-label\b/);
      expect(text).not.toMatch(/text-\[(10|12)px\]|\btext-(xs|sm)\b/);
    }
    if (site.size === 'sentence') expect(text).toMatch(/\btext-xs\b.*leading-\[18px\]/);
    if (site.size === 'inherit') expect(text).not.toMatch(/\btext-(\[\d+px\]|xs|label|sm)\b/);
  });

  it('gives each tone its own glyph shapes, and no site paints information in `pos`', () => {
    const toneOf = new Map<string, Tone>();
    for (const { glyphs } of SITES)
      for (const [glyph, tone] of glyphs) {
        expect(toneOf.get(glyph) ?? tone, `${glyph} in two tones`).toBe(tone);
        toneOf.set(glyph, tone);
      }
    for (const site of SITES)
      expect(site.text(), site.name).not.toMatch(/\b(text|bg|border)-pos\b/);
  });

  it('keeps CashShortChip and the prodOnly notice announced as a status, with the detail', () => {
    const chip = SITES.find((s) => s.name === 'CashShortChip')!.text();
    expect(chip).toContain('role="status"');
    expect(chip).toContain('className="sr-only"');
    expect(chip).toContain('{t.analytics.cashShortDetail}');
    expect(SITES.find((s) => s.name === 'the archive’s prodOnly notice')!.text()).toContain(
      'role="status"',
    );
  });
});
