import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// THE GLYPH AND THE IMPORT ARE ONE OBJECT, WHICH IS WHY THIS PIN EXISTS: each route is given
// an import NAME rather than a shape to copy, so a glyph cannot be re-picked inside a
// component — the failure *Design pipeline* names for hexes. The glyph has TWO icon states and
// no third: none for hover.
//
// Paths resolve from THIS file, not from `process.cwd()`.
const here = dirname(fileURLToPath(import.meta.url));

/** Not cosmetic — `Sidebar.tsx`'s own prose names the glyph's icon states.
 *
 *  Copied SIGNATURE AND ALL rather than imported — the house idiom is a guard that stands
 *  alone, and a copy that drifts in shape cannot be folded back if they are ever pooled. */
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

const SIDEBAR = stripTs(readFileSync(join(here, 'app', 'Sidebar.tsx'), 'utf8'), 'Sidebar.tsx');

/** The route-to-glyph table, route by route. `Search` for ⌘K and `FileText` for «Податки» are
 *  deliberately absent: their furniture does not ship. */
const TABLE = [
  ['/', 'CalendarDays'],
  ['/transactions', 'ArrowDownUp'],
  ['/overview', 'LayoutGrid'],
  ['/balances', 'Wallet'],
  ['/payouts', 'CircleDollarSign'],
  ['/yield', 'ChartLine'],
  ['/attributes', 'Tags'],
  ['/seasonality', 'CalendarRange'],
  ['/portfolio', 'Table'],
  ['/allocation', 'ChartPie'],
  ['/settings', 'Settings'],
  // The account's address is the profile's link
  // (`docs/superpowers/specs/2026-11-05-layout-refresh/rail-and-account-foot.md` § Signed);
  // signed out the same glyph labels the status row.
  ['/profile', 'CircleUser'],
  // The super-admin's two routes, under «Адміністрування»
  // (`docs/superpowers/specs/2026-11-05-layout-refresh/super-admin.md` § Signed).
  ['/admin/users', 'Users'],
  ['/admin/archive', 'Archive'],
] as const;

/** The glyphs that wear none of the routes. A chevron folds a group or collapses the shell and the
 *  theme track's three are segments — controls, which is why group headers stay glyphless; the
 *  account's two label its sign-out and its sign-in entry, whose link `sidebar-structure.test.ts`
 *  pins; the shield marks the super-admin's band, a state and no route; the X closes the «Ще»
 *  sheet. Listed so the import assertion can tell them from a route's icon. */
const CONTROLS = [
  'ChevronDown',
  'ChevronLeft',
  'LogIn',
  'LogOut',
  'Monitor',
  'Moon',
  'Shield',
  'Sun',
  'X',
];

/** Matched TO ITS OWN `/>` rather than the first `>`: an arbitrary variant may hold one
 *  (`[&>path]:…`), and a tag cut short there fails the anatomy checks on correct markup
 *  while answering the hover check with a fragment that cannot contain a hover. */
const DRAWN = /<Icon\b[\s\S]*?\/>/g;

/** A slice bound that FAILS RATHER THAN WIDENS: `indexOf` returning -1 makes `slice(a, -1)`
 *  mean "to the end", which is how a bounded read quietly becomes an unbounded one. */
function until(from: number, mark: string, what: string): string {
  const end = SIDEBAR.indexOf(mark, from);
  expect(end, `${what}: \`${mark}\` is gone, so this pin has no bound`).toBeGreaterThan(-1);
  return SIDEBAR.slice(from, end);
}

/** Uniqueness asserted rather than assumed: every check below shares this precondition, so
 *  none can pass vacuously on a file that draws no glyph at all. */
function one(): string {
  const tags = SIDEBAR.match(DRAWN) ?? [];
  expect(tags.length, 'the glyphs are no longer drawn through one tag').toBe(1);
  return tags[0]!;
}

/** Matched whole rather than by scanning back for a brace, which latches onto unrelated code
 *  above a default or namespace import. Type-only members are dropped: a type is not a glyph. */
function imported(): string[] {
  const m = SIDEBAR.match(/import\s*\{([^}]*)\}\s*from\s*'lucide-react'/);
  expect(m, 'the named `lucide-react` import is gone').not.toBeNull();
  return m![1]!
    .split(',')
    .map((n) => n.trim())
    .filter((n) => n !== '' && !n.startsWith('type '));
}

/** Each read from a BOUNDED block rather than by proximity: the one table lives in
 *  two shapes here, and a window-based match lets one block's glyph answer for its
 *  neighbour's route on any edit that shortens the first block. */
function pairs(): string[][] {
  const out: string[][] = [];
  const from = SIDEBAR.indexOf('const ANALYTICS = [');
  expect(from, '`ANALYTICS` is gone').toBeGreaterThan(-1);
  const table = until(from, '] as const', '`ANALYTICS`');
  for (const m of table.matchAll(/\{\s*to:\s*'([^']+)'[^}]*?\bIcon:\s*(\w+)\s*\}/g)) {
    out.push([m[1]!, m[2]!]);
  }
  // Each block is cut at its own closing tag, so the next link's glyph is out of reach. A row is a
  // `NavLink` or the panel's `PanelLink` (`panel-link.tsx`).
  // `to` is matched as a LITERAL, so the `ANALYTICS`-driven row — which carries `to={to}` —
  // contributes no pair here and is read from the table instead. That is why three inline
  // plus eight mapped is twelve rather than a double count.
  for (const block of SIDEBAR.split(/<(?:Nav|Panel)Link\b/).slice(1)) {
    const close = block.search(/<\/(?:Nav|Panel)Link>/);
    expect(close, 'a link no longer closes — its block has no bound').toBeGreaterThan(-1);
    const body = block.slice(0, close);
    const to = body.match(/^\s*to="([^"]+)"/);
    // `\bIcon=` so a second glyph prop (`ActiveIcon=`, `TrailingIcon=`) cannot
    // answer for the route's own.
    const icon = body.match(/\bIcon=\{(\w+)\}/);
    if (to && icon) out.push([to[1]!, icon[1]!]);
  }
  return out;
}

/** Read separately because `pairs()` takes the eight from the DECLARATION: a correct table
 *  proves nothing if the render hands every route the same glyph. */
function mapped(): string {
  const at = SIDEBAR.indexOf('ANALYTICS.map(');
  expect(at, '`ANALYTICS.map` is gone — the eight no longer render from the table').toBeGreaterThan(
    -1,
  );
  return until(at, '</PanelLink>', '`ANALYTICS.map`');
}

describe('every route wears the glyph it was given', () => {
  it('imports the fourteen the table names, and no glyph it does not', () => {
    expect(
      imported()
        .filter((n) => !CONTROLS.includes(n))
        .sort(),
      'the import and the table disagree',
    ).toEqual(TABLE.map(([, icon]) => icon).sort());
  });

  it('still imports the controls, which are not icons on routes', () => {
    const names = imported();
    for (const control of CONTROLS) expect(names, `${control} left the import`).toContain(control);
  });

  // ATTACHED, not merely imported: an icon on the wrong route is the defect a name-only
  // check cannot see.
  it('attaches all fourteen to their own routes', () => {
    expect(
      pairs()
        .map((p) => p.join(' '))
        .sort(),
      'a route and its glyph came apart',
    ).toEqual(TABLE.map((p) => p.join(' ')).sort());
  });

  // AND THE EIGHT REACH THE ROW FROM THE TABLE: the assertion above reads them out of the
  // declaration, so a render handing every analytics route one hard-coded glyph satisfies it.
  it('renders the analytics eight from their own row, not one fixed glyph', () => {
    const block = mapped();
    expect(block, '`ANALYTICS.map` no longer destructures `Icon`').toMatch(
      /\(\s*\{[^}]*\bIcon\b[^}]*\}\s*\)\s*=>/,
    );
    expect(block, 'the mapped row takes a glyph other than its own row').toMatch(/\bIcon=\{Icon\}/);
  });

  // ONE DRAWING SITE, so the anatomy cannot drift per item. The item glyph differs between
  // idle and active in stroke COLOUR only.
  it('draws all eleven through one tag — 18px, stroke 2, aria-hidden', () => {
    const tag = one();
    expect(tag, 'the glyph is not 18px').toMatch(/size=\{18\}/);
    expect(tag, 'the glyph left the drawn stroke weight').toMatch(/strokeWidth=\{2\}/);
    // The BARE attribute: `aria-hidden="false"` contains the substring and puts the glyph
    // back in the tree, which is the defect this line catches.
    expect(tag, 'the glyph is not `aria-hidden`, or is hidden={false}').toMatch(
      /aria-hidden(?!\s*=\s*\{?["']?false)/,
    );
    expect(tag, 'the glyph can be squeezed — it left `flex-none`').toMatch(/\bflex-none\b/);
  });

  // THE ROW IS AN ORDER AND A GAP, both of which `navigation-map.md` records as this route's
  // expected value. Without this the glyph can move after the label or lose its gap with
  // every other assertion still green.
  it('puts the glyph before the label, on the drawn 12px gap', () => {
    const at = SIDEBAR.indexOf('function NavItem');
    expect(at, '`NavItem` is gone — the row moved and this pin must follow').toBeGreaterThan(-1);
    // Bounded on the RETURNED JSX, never on a brace: the destructured signature closes with
    // `}: {` and `}) {` before the JSX starts, and A STRIPPED JSX COMMENT ENDING `*/}` LEAVES
    // A BARE `}` AT COLUMN 0 — both cut a brace-hunting bound short.
    const open = SIDEBAR.indexOf('return (', at);
    expect(open, '`NavItem` no longer returns JSX').toBeGreaterThan(-1);
    const body = until(open, '\n  );', '`NavItem`');
    expect(body, 'the row lost the drawn 12px gap').toMatch(/\bgap-3\b/);
    expect(body.indexOf('<Icon'), 'the glyph is no longer drawn in the row').toBeGreaterThan(-1);
    expect(
      body.indexOf('<Icon') < body.indexOf('{label}'),
      'the glyph no longer comes before the label',
    ).toBe(true);
  });

  // BOUND TO THE STATE, not merely present in the tag: asserting both names appear is
  // satisfied by a tag that SWAPS them, painting the current route muted and the rest accent.
  it('binds `accent` to the current route and `sb-icon` to the rest', () => {
    expect(one(), 'the two colours are not bound to `isActive` in that order').toMatch(
      /isActive\s*\?\s*'text-accent'\s*:\s*'text-sb-icon'/,
    );
  });

  // `pillClass`'s idle arm hangs the hover on the ANCHOR, so a `hover:` here would reach a
  // fourth state the glyph does not have.
  it('keeps hover off the glyph, which has no state for it', () => {
    expect(one(), 'the glyph took a hover of its own').not.toMatch(/hover:/);
  });
});
