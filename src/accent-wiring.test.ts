import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { beforeAll, describe, expect, it } from 'vitest';

import { buttonVariants } from './components/ui/button-variants';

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
  // One case of the census below, which counts `/`'s fills with the card at none; these two keep
  // the pair's reading, trigger and escape.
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

/* ──────────── one accent fill per view, counted ──────────── */

// *Interaction rules*: the accent is the ten of 60 / 30 / 10, one filled CTA per view. A view is a
// route's page, or a dialog or sheet on its own (Carbon's exclusion). The variant is required, so
// every fill is named and this walk finds it; which view a component's fills land in is declared
// below, since importing a component is not rendering it beside its importer.
// WHAT IT CANNOT SEE: an element handed to a receiver (children, a slot prop, a call such as
// `push`) renders as often as the receiver places it, and a listed render prop as often as its
// owner calls it. Refusing those positions refuses correct slots, so they stay with review.

/** What each view can show: the components holding a fill there, with the fills each puts in
 *  this view (its own, times the sites it renders at here, one unless said). A holder whose fills
 *  come to more than one names what keeps them apart; two holders with a fill are never apart. */
type Holder = { component: string; fills: number; sites?: number; apart?: string };
const VIEWS: { view: string; holds: Holder[] }[] = [
  {
    view: '/',
    holds: [
      {
        component: 'screens/DailyQuotes.tsx#DailyQuotes',
        fills: 2,
        apart:
          "`stickyActions` (below md, the keyboard up) draws the fixed bar's save, else the row's",
      },
      // Renders whenever a coupon date has passed, beside the save.
      { component: 'screens/daily-quotes/CouponDueCard.tsx#CouponDueCard', fills: 0 },
    ],
  },
  {
    view: '/overview',
    holds: [{ component: 'screens/overview/FirstLook.tsx#FirstLook', fills: 1 }],
  },
  {
    view: '/allocation',
    holds: [
      {
        component: 'components/ui/EditActions.tsx#EditActions',
        fills: 2,
        apart: 'while editing only, save in batch mode and done in entity mode',
      },
    ],
  },
  {
    view: '/portfolio',
    holds: [
      {
        component: 'components/ui/EditActions.tsx#EditActions',
        fills: 2,
        apart: 'while editing only, save in batch mode and done in entity mode',
      },
    ],
  },
  {
    view: "/portfolio's asset dialog",
    holds: [{ component: 'components/forms/AssetForm.tsx#AssetForm', fills: 1 }],
  },
  // The form beside the ledger, on the page.
  {
    view: '/transactions',
    holds: [{ component: 'screens/TransactionPanel.tsx#TransactionPanel', fills: 1 }],
  },
  {
    view: 'a repair confirm',
    holds: [{ component: 'screens/archive/Repairs.tsx#ConfirmStart', fills: 1 }],
  },
  {
    view: 'a ruling confirm',
    holds: [{ component: 'screens/admin-users/ConfirmRuling.tsx#ConfirmRuling', fills: 1 }],
  },
  {
    view: "/profile's re-authentication dialog",
    holds: [
      {
        component: 'screens/profile/Reauthentication.tsx#Primary',
        fills: 4,
        sites: 4,
        apart: "one per `step.name`: the caller's confirm, first, password, confirmed",
      },
    ],
  },
  { view: 'the failure page', holds: [{ component: 'app/Boundaries.tsx#Failed', fills: 1 }] },
  { view: 'not found', holds: [{ component: 'app/Boundaries.tsx#NotFound', fills: 1 }] },
  {
    view: '/sign-in',
    holds: [
      { component: 'screens/sign-in/SignIn.tsx#SignIn', fills: 5, apart: 'one per `step.name`' },
    ],
  },
  { view: '/apply', holds: [{ component: 'screens/sign-in/Apply.tsx#Apply', fills: 1 }] },
  {
    view: 'an answer in place of a route',
    holds: [
      {
        component: 'screens/sign-in/Answer.tsx#AnswerScreen',
        fills: 3,
        apart: '`held.answer`: terms, scheduled (when cancellable), noApplication',
      },
    ],
  },
];

/** A component holding a fill that renders at more than one site: how many, and why they do not
 *  stack in one view. A wrapper would otherwise carry its fill anywhere unseen. */
const REPEATED: [component: string, sites: number, why: string][] = [
  ['components/ui/EditActions.tsx#EditActions', 2, '/allocation and /portfolio, a page each'],
  ['screens/profile/Reauthentication.tsx#Primary', 4, "three steps and the caller's confirm step"],
  [
    'screens/profile/Reauthentication.tsx#Reauthentication',
    2,
    "/profile's delete and sign-out-everywhere dialogs, one open at a time",
  ],
  ['screens/archive/Repairs.tsx#ConfirmStart', 2, 'two panels, each its own modal dialog'],
  ['app/Boundaries.tsx#Failed', 2, 'the screen boundary and the app boundary, one at a time'],
  ['app/Boundaries.tsx#NotFound', 6, 'each in place of a page the role may not see'],
];

const BUTTON = 'components/ui/Button.tsx#Button';
const VARIANTS = 'components/ui/button-variants.ts#buttonVariants';

const sourcesUnder = (dir: string): string[] =>
  readdirSync(join(here, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) return sourcesUnder(rel);
    return /\.tsx?$/.test(e.name) && !/\.(test|spec)\.tsx?$|\.d\.ts$/.test(e.name) ? [rel] : [];
  });

/** A render prop whose function renders a fill once, as `file#Component prop`, and why. */
const RENDER_PROPS: [site: string, why: string][] = [
  [
    'screens/profile/SignOutEverywhere.tsx#SignOutEverywhere confirm',
    "Reauthentication renders it as its `confirm` step, one `step.name` of the dialog's",
  ],
];

const isFn = (n: ts.Node) =>
  ts.isFunctionDeclaration(n) ||
  ts.isArrowFunction(n) ||
  ts.isFunctionExpression(n) ||
  ts.isMethodDeclaration(n) ||
  ts.isAccessor(n) ||
  ts.isConstructorDeclaration(n);

/** A function's component name, the declaration's or the `const` it initialises through one
 *  wrapping call such as `forwardRef(...)`. A name TypeScript reads as a host element, one that
 *  starts with a lower-case letter (`isIntrinsicJsxName`), names no component. */
function component(fn: ts.Node): string | undefined {
  let name: ts.Node | undefined;
  if (ts.isFunctionDeclaration(fn)) name = fn.name;
  else if (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) {
    // Through a wrapping call only as its first argument, the one `forwardRef` and `memo` render.
    const wrapped = ts.isCallExpression(fn.parent);
    const bound = !wrapped
      ? fn.parent
      : fn.parent.arguments[0] === fn
        ? fn.parent.parent
        : undefined;
    if (bound && ts.isVariableDeclaration(bound)) name = bound.name;
  }
  return name && ts.isIdentifier(name) && !/^[a-z]/.test(name.text) ? name.text : undefined;
}

/** The components a function sits in, outermost first, its own last; none when any is not one. */
function pathOf(fn: ts.Node): string | undefined {
  const names: string[] = [];
  for (let p: ts.Node | undefined = fn; p; p = p.parent) {
    if (!isFn(p)) continue;
    const name = component(p);
    if (!name) return undefined;
    names.unshift(name);
  }
  return names.join('.');
}

function enclosingFn(node: ts.Node): ts.Node | undefined {
  for (let p = node.parent; p; p = p.parent) if (isFn(p)) return p;
  return undefined;
}

/** Why a node may render more than once per render of its component: a count reads each written
 *  site once, so a fill or a fill holder's tag sits in its component's own body. */
function notOnce(node: ts.Node): { why: string; prop?: [fn: ts.Node, name: string] } | undefined {
  for (let p = node.parent; p; p = p.parent) {
    if (isFn(p)) {
      if (component(p)) return undefined;
      const attr = ts.isJsxExpression(p.parent) ? p.parent.parent : undefined;
      if (attr && ts.isJsxAttribute(attr)) {
        const name = attr.name.getText();
        return { why: `sits in the \`${name}\` render prop`, prop: [p, name] };
      }
      return { why: 'sits in a nested function' };
    }
    if (ts.isIterationStatement(p, false)) return { why: 'sits in a loop' };
    // React Router renders a route's element once, for the route that matches.
    if (
      ts.isPropertyAssignment(p) &&
      ['element', 'errorElement'].includes(p.name.getText()) &&
      relative(here, p.getSourceFile().fileName) === 'routes.tsx'
    ) {
      return undefined;
    }
    if (
      ts.isVariableDeclaration(p) ||
      (ts.isBinaryExpression(p) &&
        p.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        p.operatorToken.kind <= ts.SyntaxKind.LastAssignment)
    ) {
      return { why: 'is held in a variable' };
    }
    if (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) {
      return { why: 'is held in an object' };
    }
  }
  return { why: 'sits outside any component' };
}

/** The variants an expression can evaluate to, read through a conditional's two branches; any
 *  other shape, a value known only at run time among them, is unread. */
function variantsOf(expr: ts.Expression): string[] | undefined {
  if (ts.isStringLiteralLike(expr)) return [expr.text];
  if (ts.isParenthesizedExpression(expr)) return variantsOf(expr.expression);
  if (ts.isConditionalExpression(expr)) {
    const yes = variantsOf(expr.whenTrue);
    const no = variantsOf(expr.whenFalse);
    return yes && no ? [...yes, ...no] : undefined;
  }
  return undefined;
}

/** Where an identifier plays no part a render can hide behind: an import or export, its own
 *  declaration, a type, or a property's name. */
function inert(node: ts.Identifier): boolean {
  const p = node.parent;
  return (
    ts.isImportSpecifier(p) ||
    ts.isImportClause(p) ||
    ts.isNamespaceImport(p) ||
    ts.isExportSpecifier(p) ||
    ts.isTypeQueryNode(p) ||
    ts.isTypeReferenceNode(p) ||
    ts.isQualifiedName(p) ||
    ((ts.isFunctionDeclaration(p) || ts.isVariableDeclaration(p)) && p.name === node) ||
    (ts.isPropertyAssignment(p) && p.name === node) ||
    (ts.isJsxAttribute(p) && p.name === node)
  );
}

/** Tags and callees resolved through TypeScript's binder, never by spelling: an alias, a
 *  namespace import or a same-named type elsewhere then neither hides a site nor adds one. */
function census() {
  const root = join(here, '..');
  const { config } = ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile);
  const { options } = ts.convertCompilerOptionsFromJson(config.compilerOptions, root);
  const rels = sourcesUnder('');
  const program = ts.createProgram(
    rels.map((rel) => join(here, rel)),
    // Only symbols are read, so no library or `@types` is loaded.
    { ...options, noEmit: true, noLib: true, types: [] },
  );
  const checker = program.getTypeChecker();
  const relOf = (sf: ts.SourceFile) => relative(here, sf.fileName).replace(/\\/g, '/');
  const declOf = (id: ts.Node): string | undefined => {
    // A shorthand's own symbol is the property; the value it names is the binding read.
    let sym =
      ts.isShorthandPropertyAssignment(id.parent) && id.parent.name === id
        ? checker.getShorthandAssignmentValueSymbol(id.parent)
        : checker.getSymbolAtLocation(id);
    if (sym && sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym);
    const decl = sym?.declarations?.[0];
    if (!decl || !sym) return undefined;
    // A component is keyed by its path, so two nested ones of one name stay two.
    const init =
      ts.isVariableDeclaration(decl) && decl.initializer && ts.isCallExpression(decl.initializer)
        ? decl.initializer.arguments[0]
        : ts.isVariableDeclaration(decl)
          ? decl.initializer
          : decl;
    const path = init && isFn(init) ? pathOf(init) : undefined;
    return `${relOf(decl.getSourceFile())}#${path ?? sym.name}`;
  };

  const fills = new Map<string, number>();
  const components = new Set<string>();
  const sites = new Map<string, number>();
  const refused: string[] = [];
  const values: { decl: string; where: string }[] = [];
  const holderTags: { decl: string; node: ts.Node; where: string; rel: string }[] = [];
  const propsUsed = new Map<string, number>();
  /** Refuses a node that may render more than once, unless it sits in a listed render prop. */
  const once = (node: ts.Node, rel: string, where: string, what: string) => {
    const found = notOnce(node);
    if (!found) return true;
    if (found.prop) {
      const [fn, name] = found.prop;
      const outer = enclosingFn(fn);
      const site = `${rel}#${(outer && pathOf(outer)) ?? '<module>'} ${name}`;
      if (RENDER_PROPS.some(([s]) => s === site)) {
        propsUsed.set(site, (propsUsed.get(site) ?? 0) + 1);
        return true;
      }
    }
    refused.push(`${where} ${what} ${found.why}`);
    return false;
  };

  for (const rel of rels) {
    const sf = program.getSourceFile(join(here, rel));
    if (!sf) throw new Error(`${rel} is not in the program`);
    const where = (n: ts.Node) =>
      `${rel}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;
    const key = (n: ts.Node) => {
      const fn = enclosingFn(n);
      return `${rel}#${(fn && pathOf(fn)) ?? '<module>'}`;
    };
    const fill = (n: ts.Node, expr: ts.Expression | undefined, what: string) => {
      if (!expr) return void refused.push(`${where(n)} ${what} names no variant`);
      const named = variantsOf(expr);
      if (!named) return void refused.push(`${where(n)} ${what}'s variant is unread`);
      if (!named.includes('primary') || !once(n, rel, where(n), `a filled ${what}`)) return;
      fills.set(key(n), (fills.get(key(n)) ?? 0) + 1);
    };
    const tags = new Set<ts.Node>();

    const visit = (node: ts.Node): void => {
      if (isFn(node) && component(node)) {
        const path = pathOf(node);
        if (path) components.add(`${rel}#${path}`);
      }
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName;
        const id = ts.isPropertyAccessExpression(tag) ? tag.name : tag;
        tags.add(id);
        const decl = declOf(id);
        if (decl) {
          sites.set(decl, (sites.get(decl) ?? 0) + 1);
          holderTags.push({ decl, node, where: where(node), rel });
        }
        if (decl === BUTTON) {
          if (node.attributes.properties.some(ts.isJsxSpreadAttribute)) {
            refused.push(`${where(node)} <Button> takes spread props`);
          }
          const attr = node.attributes.properties.find(
            (p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText(sf) === 'variant',
          );
          const init = attr?.initializer;
          fill(node, init && ts.isJsxExpression(init) ? init.expression : init, '<Button>');
        }
      }
      if (ts.isJsxClosingElement(node)) {
        const tag = node.tagName;
        tags.add(ts.isPropertyAccessExpression(tag) ? tag.name : tag);
      }
      if (ts.isCallExpression(node) && declOf(node.expression) === VARIANTS) {
        tags.add(
          ts.isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression,
        );
        // Button's own call forwards the variant its caller names, and the caller is read.
        if (key(node) !== BUTTON) {
          const [arg] = node.arguments;
          if (!arg || !ts.isObjectLiteralExpression(arg)) {
            refused.push(`${where(node)} buttonVariants() takes no object literal`);
          } else if (arg.properties.some((p) => !ts.isPropertyAssignment(p))) {
            refused.push(`${where(node)} buttonVariants() takes a spread or shorthand`);
          } else {
            const prop = arg.properties.find(
              (p): p is ts.PropertyAssignment => p.name?.getText(sf) === 'variant',
            );
            fill(node, prop?.initializer, 'buttonVariants()');
          }
        }
      }
      if (ts.isIdentifier(node) && !tags.has(node) && !inert(node)) {
        const decl = declOf(node);
        if (decl) values.push({ decl, where: where(node) });
      }
      node.forEachChild(visit);
    };
    visit(sf);
  }
  // A component rendering a fill holder carries its fills too, so the holders close over every
  // component that renders one, and each of their tags sits in a component's own body.
  const holders = new Set(fills.keys());
  const ownerOf = (t: (typeof holderTags)[number]) => {
    const fn = enclosingFn(t.node);
    return `${t.rel}#${(fn && pathOf(fn)) ?? '<module>'}`;
  };
  for (let grew = true; grew;) {
    grew = false;
    for (const t of holderTags) {
      if (holders.has(t.decl) && !holders.has(ownerOf(t))) {
        holders.add(ownerOf(t));
        grew = true;
      }
    }
  }
  for (const t of holderTags) {
    if (holders.has(t.decl)) once(t.node, t.rel, t.where, `<${t.decl.split('#')[1]}>`);
  }
  return { fills, holders, components, sites, refused, values, propsUsed };
}

describe('one accent fill per view', () => {
  // Built once before the tests, never while vitest collects: a throw there takes every guard
  // here down.
  let built: ReturnType<typeof census>;
  beforeAll(() => void (built = census()), 60_000);

  it('reads every variant, and refuses a fill written where it may render more than once', () => {
    expect(built.refused).toEqual([]);
  });

  it('uses each listed render prop exactly once', () => {
    expect(Object.fromEntries(built.propsUsed)).toEqual(
      Object.fromEntries(RENDER_PROPS.map(([site]) => [site, 1])),
    );
  });

  it('sees no Button, buttonVariants or fill holder passed around as a value', () => {
    // `as={Button}` or a holder in a table would render a fill past the walk.
    const watched = new Set([BUTTON, VARIANTS, ...built.holders]);
    expect(
      built.values.filter((v) => watched.has(v.decl)).map((v) => `${v.where} ${v.decl}`),
    ).toEqual([]);
  });

  it('places every component that holds a fill in a view', () => {
    const listed = new Set(VIEWS.flatMap((v) => v.holds.map((h) => h.component)));
    expect([...built.fills.keys()].filter((h) => !listed.has(h))).toEqual([]);
  });

  it.each(VIEWS.flatMap((v) => v.holds.map((h) => [v.view, h.component, h] as const)))(
    '%s: %s puts the fills it declares, and names what keeps them apart when more than one',
    (_view, component, { fills, sites = 1, apart }) => {
      expect(built.components.has(component), `${component} is not declared`).toBe(true);
      expect(sites, 'more sites than it renders at').toBeLessThanOrEqual(
        Math.max(built.sites.get(component) ?? 0, 1),
      );
      expect((built.fills.get(component) ?? 0) * sites, 'the fills it puts in this view').toBe(
        fills,
      );
      if (fills > 1) expect(apart, `${fills} fills with no condition between them`).toBeTruthy();
      else expect(apart, `an exception on ${fills} fill`).toBeUndefined();
    },
  );

  it.each(VIEWS.map((v) => [v.view, v.holds] as const))(
    '%s takes its fills from one component at most',
    (_view, holds) => {
      const filled = holds.filter((h) => built.fills.has(h.component)).map((h) => h.component);
      expect(filled.length, `fills from ${filled.join(' and ')}`).toBeLessThanOrEqual(1);
    },
  );

  it('declares each fill holder, or component rendering one, at more than one site', () => {
    const repeated = [...built.holders]
      .map((h) => [h, built.sites.get(h) ?? 0] as const)
      .filter(([, n]) => n > 1);
    expect(Object.fromEntries(repeated)).toEqual(
      Object.fromEntries(REPEATED.map(([c, n]) => [c, n])),
    );
  });

  it('refuses, at the type level, a call that names no variant', () => {
    // @ts-expect-error The variant is required: a bare call would spend the view's fill unnamed.
    expect(typeof buttonVariants({ size: 'md' })).toBe('string');
  });
});
