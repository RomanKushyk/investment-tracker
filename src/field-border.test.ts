import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { ratio, resolve, stripCss, themeBlocks } from './__fixtures__/palette';
import { FIELD_EDGES, FIELD_FILLS, fieldVariants } from './components/ui/field-variants';

// THE FIELD EDGE, at its bar
// (`docs/superpowers/specs/2026-11-05-layout-refresh/forms-and-dialogs.md` § Signed): no field
// boundary reads below 3 : 1 (WCAG 1.4.11) on any of the three surfaces a field is drawn on. Two
// halves and neither catches the other — the CSS half is arithmetic on tokens no other test in
// the repo reads, and the markup half is the one recipe that points at the token,
// `fieldVariants`, which no file may copy.
const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, rel), 'utf8');
const CSS = stripCss(read('index.css'), 'index.css');

/* ─────────────────────────── the CSS half ─────────────────────────── */

const BLOCKS = themeBlocks(CSS);

/** `panel` binds: on /transactions six fields sit on `card` inside a `panel`. Named and
 *  never quoted as a hex — a hex goes stale the moment the plane moves, and it did. */
const SURFACES = ['page', 'card', 'panel'] as const;
const THEMES = ['light', 'dark'] as const;

describe('the field edge clears 3 : 1 on every surface, in both themes', () => {
  for (const theme of THEMES) {
    for (const edge of ['field-border', 'pos-border'] as const) {
      it(`${theme} \`${edge}\` is at or above 3 : 1 on page, card and panel`, () => {
        const value = resolve(BLOCKS, theme, edge);
        for (const surface of SURFACES) {
          expect(
            ratio(value, resolve(BLOCKS, theme, surface)),
            `${edge} reads under 3 : 1 on ${surface} — the boundary is gone at the bar`,
          ).toBeGreaterThanOrEqual(3);
        }
      });
    }
  }

  for (const theme of THEMES) {
    it(`${theme} saved edge is at least as strong as idle, and within 1.10x`, () => {
      const idle = resolve(BLOCKS, theme, 'field-border');
      const saved = resolve(BLOCKS, theme, 'pos-border');
      for (const surface of SURFACES) {
        const s = resolve(BLOCKS, theme, surface);
        const [ri, rs] = [ratio(idle, s), ratio(saved, s)];
        expect(
          rs,
          `on ${surface} a row LOSES its boundary the moment its value is accepted`,
        ).toBeGreaterThanOrEqual(ri);
        // AND WITHIN A BAND, which catches the opposite drift: a saved edge pulled far ahead
        // of idle makes accepting a value a restyle rather than a confirmation.
        expect(
          rs / ri,
          `on ${surface} the saved edge has pulled away from the idle one`,
        ).toBeLessThanOrEqual(1.1);
      }
    });
  }

  it('declares `field-border` in `@theme` AND in the dark block', () => {
    expect(BLOCKS.light).toMatch(/--color-field-border:\s*#[0-9a-fA-F]{6}/);
    expect(BLOCKS.dark).toMatch(/--color-field-border:\s*#[0-9a-fA-F]{6}/);
  });

  // `faint` is a TEXT and INDICATOR rank, apart from `field-border`'s control rank: lifted to
  // the control rank, the two greys stop saying different things.
  it('leaves `faint` at the rank it was derived for, in both blocks', () => {
    expect(
      resolve(BLOCKS, 'light', 'faint'),
      'light `faint` was lifted to a control rank, beside `field-border`\u2019s',
    ).toBe('#b4aa9a');
    expect(resolve(BLOCKS, 'dark', 'faint')).toBe('#6e6a65');
  });
});

/* ────────────────────────── the markup half ────────────────────────── */

/** Copied SIGNATURE AND ALL rather than imported:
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

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx$/.test(entry) && !/\.test\.tsx$/.test(entry)) out.push(full);
  }
  return out;
}

/** A field is `rounded-[9px]` AND `h-9`. The radius alone conscripts a sidebar nav pill
 *  and a `Select` option row, which a first cut of this file learned by failing on them. */
const FIELD_LINE = (line: string) => /rounded-\[9px\]/.test(line) && /\bh-9\b/.test(line);

/** The palette's other border colours — one in a field's colour arm is the defect this
 *  file exists to catch, so any token spellable `border-*` that is not a field state
 *  belongs here. Hand-kept, because the palette gives no way to tell a border rank from a
 *  text one by name; the order is the four greys, then the floating-surface edge, so the
 *  next one added has an obvious place. */
const OTHER_EDGE = /\bborder-(hairline|faint|panel-border|muted|drawer-edge)\b/;

/** The edges a field may wear, every one a state. `ink` is absent deliberately: it is the
 *  HOVER destination, never a rest. */
const FIELD_EDGE = /\bborder-(field-border|neg|pos-border|warn)\b/;

/** A FIELD SITE: one `className` attribute carrying the recipe. Asked of the TSX tree,
 *  not the text — which element a class name belongs to is a question about the tree, and
 *  no reading of the joined string tells a ternary's arms from the part every state
 *  wears. Names resolve through TypeScript's checker, and what it cannot read is reported by
 *  the test that reads every class list, never taken for a list that draws no edge. */
const trees = new Map<string, ts.SourceFile>();
function parse(file: string): ts.SourceFile {
  const hit = trees.get(file);
  if (hit) return hit;
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  // Named `/file`, so that a relative import between two of them resolves to the other.
  const sf = ts.createSourceFile(`/${file}`, read(file), ts.ScriptTarget.Latest, true, kind);
  trees.set(file, sf);
  return sf;
}

/** Is this operator a STATE rather than a join? `a && 'border-x'` draws nothing when `a` is
 *  false, which is a state exactly as a ternary's other arm is. */
const isStateOperator = (n: ts.BinaryExpression) =>
  n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
  n.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
  n.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken;

type Fn = ts.ArrowFunction | ts.FunctionExpression | ts.FunctionDeclaration;
/** A parameter bound to the arguments a call gave it, with the bindings those are read in: one
 *  argument, or every argument from its place on for a rest parameter. */
type Env = Map<ts.ParameterDeclaration, Given[]>;
/** A node the walk is to read, with the bindings it is read in. */
type Given = { node: ts.Node; env: Env };
type Lit = ts.ObjectLiteralExpression | ts.ArrayLiteralExpression;
type Held = { lit: Lit; env: Env }[];

/** One program over every file the walk reads, bound and never type-checked. Every file is a
 *  root: `noResolve` adds none, but an import between two roots still resolves. */
function bind(files: ts.SourceFile[]): ts.TypeChecker {
  const byName = new Map(files.map((sf) => [sf.fileName, sf]));
  const host: ts.CompilerHost = {
    getSourceFile: (name) => byName.get(name),
    getDefaultLibFileName: () => '/lib.d.ts',
    writeFile: () => {},
    getCurrentDirectory: () => '/',
    getCanonicalFileName: (name) => name,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    fileExists: (name) => byName.has(name),
    readFile: () => undefined,
  };
  const options: ts.CompilerOptions = {
    noResolve: true,
    noLib: true,
    types: [],
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowImportingTsExtensions: true,
    jsx: ts.JsxEmit.ReactJSX,
  };
  return ts.createProgram([...byName.keys()], options, host).getTypeChecker();
}

/** The declaration an identifier names, as the compiler would pick it: an import is followed to
 *  its export, and a shorthand `{ x }` to the `x` it reads. */
function declOf(checker: ts.TypeChecker, id: ts.Identifier): ts.Declaration | undefined {
  let symbol =
    ts.isShorthandPropertyAssignment(id.parent) && id.parent.name === id
      ? checker.getShorthandAssignmentValueSymbol(id.parent)
      : checker.getSymbolAtLocation(id);
  if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
  return symbol?.declarations?.[0];
}

/** A file's path relative to `src/`, for a node of one of the walk's own files. */
const fileOf = (n: ts.Node) => n.getSourceFile().fileName.slice(1);

const unwrap = (n: ts.Node): ts.Node => {
  while (
    ts.isParenthesizedExpression(n) ||
    ts.isAsExpression(n) ||
    ts.isSatisfiesExpression(n) ||
    ts.isNonNullExpression(n)
  ) {
    n = n.expression;
  }
  return n;
};

/** What a function hands back, its own `return`s and none of a nested function's. */
function returnsOf(fn: Fn): ts.Expression[] {
  if (!fn.body) return [];
  if (!ts.isBlock(fn.body)) return [fn.body];
  const out: ts.Expression[] = [];
  fn.body.forEachChild(function visit(n) {
    if (ts.isReturnStatement(n)) {
      if (n.expression) out.push(n.expression);
    } else if (!ts.isFunctionLike(n)) n.forEachChild(visit);
  });
  return out;
}

/** A function's parameters bound to one call's arguments, each read in the caller's bindings. */
function bindArgs(fn: Fn, at: Env, call: ts.CallExpression, caller: Env): Env {
  const inner: Env = new Map(at);
  fn.parameters.forEach((p, i) => {
    const args = p.dotDotDotToken ? call.arguments.slice(i) : call.arguments.slice(i, i + 1);
    if (args.length > 0 || p.dotDotDotToken) {
      inner.set(
        p,
        args.map((node) => ({ node, env: caller })),
      );
    }
  });
  return inner;
}

const rootOf = (d: ts.Node): ts.Node => (ts.isBindingElement(d) ? rootOf(d.parent.parent) : d);

const keyOf = (access: ts.PropertyAccessExpression | ts.ElementAccessExpression) =>
  ts.isPropertyAccessExpression(access)
    ? access.name.text
    : ts.isStringLiteralLike(access.argumentExpression)
      ? access.argumentExpression.text
      : undefined;

const nameOf = (p: ts.PropertyAssignment) =>
  ts.isIdentifier(p.name) || ts.isStringLiteralLike(p.name) || ts.isNumericLiteral(p.name)
    ? p.name.text
    : undefined;

/** Reads one class list the way the compiler binds it: every name goes through the checker, so
 *  a shadowed one is the declaration in scope and an imported one is the export it names. What
 *  it cannot read it records in `unreadable`, never as a class list that draws no edge. */
class Walk {
  readonly unreadable = new Map<ts.Node, string>();
  /** One entry per state, each holding that state's alternatives. */
  readonly branches: string[][][] = [];
  /** The nodes being read now, each with the bindings it is read in, not those read so far: a
   *  cycle is cut, and a helper called twice is read both times. */
  private readonly reading = new Map<ts.Node, Env[]>();

  /** `conditional: false` skips a state's branches — what separates a class list's SHARED part
   *  from its arms. */
  constructor(
    private readonly checker: ts.TypeChecker,
    private readonly conditional = true,
  ) {}

  private refuse(node: ts.Node, why: string): never[] {
    if (!this.unreadable.has(node)) this.unreadable.set(node, why);
    return [];
  }

  read(node: ts.Node | undefined, env: Env = new Map()): string[] {
    if (!node) return [];
    const open = this.reading.get(node) ?? [];
    // The same node in the same bindings is a cycle; in a call's new bindings it is a nested
    // call, a cycle only once it is open past a depth.
    if (open.includes(env) || open.length > 8) return this.refuse(node, 'reads itself');
    open.push(env);
    this.reading.set(node, open);
    const out = this.strings(node, env);
    open.pop();
    return out;
  }

  private strings(node: ts.Node, env: Env): string[] {
    const go = (n: ts.Node | undefined, at = env) => this.read(n, at);
    if (ts.isStringLiteralLike(node)) return [node.text];
    if (ts.isTemplateExpression(node)) {
      // CONCATENATED, NOT LISTED: a span abuts the text beside it, so listing the two halves
      // let a joined read see `border-` and `hairline` as separate words.
      let out = node.head.text;
      const spans: string[] = [];
      for (const s of node.templateSpans) {
        const values = go(s.expression);
        if (values.length === 1) out += values[0] + s.literal.text;
        else {
          spans.push(...values);
          out += ` ${s.literal.text}`;
        }
      }
      return [out, ...spans];
    }
    if (ts.isConditionalExpression(node)) {
      if (!this.conditional) return [];
      const arms = [go(node.whenTrue), go(node.whenFalse)];
      this.branches.push(arms);
      return arms.flat();
    }
    if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.kind;
      if (isStateOperator(node)) {
        if (!this.conditional) return [];
        // `&&` draws its right side or nothing, and `['']` and not `[]` says so: a state that
        // draws NOTHING is known, where an empty result means the walk could not read it. `||`
        // and `??` draw one side OR THE OTHER, so both are alternatives and both are read.
        if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
          const right = go(node.right);
          this.branches.push([right, ['']]);
          return right;
        }
        const arms = [go(node.left), go(node.right)];
        this.branches.push(arms);
        return arms.flat();
      }
      if (op === ts.SyntaxKind.PlusToken) return [...go(node.left), ...go(node.right)];
      // A comparison or arithmetic is a boolean or a number and draws no class; reading
      // `role !== 'user'` as a class would walk into the repository.
      return [];
    }
    if (
      ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isSatisfiesExpression(node) ||
      ts.isNonNullExpression(node) ||
      ts.isJsxExpression(node)
    ) {
      return go(node.expression);
    }
    if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap((e) => go(e));
    if (
      ts.isNumericLiteral(node) ||
      ts.isPrefixUnaryExpression(node) ||
      ts.isTypeOfExpression(node) ||
      node.kind === ts.SyntaxKind.TrueKeyword ||
      node.kind === ts.SyntaxKind.FalseKeyword ||
      node.kind === ts.SyntaxKind.NullKeyword ||
      (ts.isIdentifier(node) && node.text === 'undefined')
    ) {
      return [];
    }
    if (
      ts.isArrowFunction(node) ||
      ts.isFunctionExpression(node) ||
      ts.isFunctionDeclaration(node)
    ) {
      return returnsOf(node).flatMap((r) => go(r));
    }
    if (ts.isCallExpression(node)) return this.call(node, env);
    if (ts.isIdentifier(node)) return this.named(node, env).flatMap((g) => go(g.node, g.env));
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      // `CLASSES.field` is the ONE property, never its siblings — a sibling answering for a
      // field is how a class map hid a field that drew no edge.
      return this.objectsOf(node.expression, env).flatMap(({ lit, env: at }) =>
        this.membersOf(lit, keyOf(node), at).flatMap((m) => go(m.node, m.env)),
      );
    }
    // An options object, as cva's: it draws nothing itself.
    if (ts.isObjectLiteralExpression(node)) return [];
    return this.refuse(node, `is a ${ts.SyntaxKind[node.kind]}`);
  }

  private call(node: ts.CallExpression, env: Env): string[] {
    const callee = unwrap(node.expression);
    if (ts.isPropertyAccessExpression(callee)) {
      return callee.name.text === 'join' || callee.name.text === 'trim'
        ? this.read(callee.expression, env)
        : this.refuse(node, `calls \`.${callee.name.text}\``);
    }
    if (!ts.isIdentifier(callee)) return this.refuse(node, 'calls what the walk cannot name');
    const args = () => node.arguments.flatMap((a) => this.read(a, env));
    const decl = declOf(this.checker, callee);
    // Made outside the program (`cva`, `clsx`): a join of its arguments.
    if (!decl) return args();
    // The recipe's own classes are the sanctioned route: walking into `cva('h-9 rounded-[9px] …')`
    // would make every caller a copy.
    if (fileOf(decl) === RECIPE) return [];
    const fns = this.functionsOf(callee, env);
    if (fns.length > 0) {
      return fns.flatMap(({ fn, env: at }) => {
        const inner = bindArgs(fn, at, node, env);
        return returnsOf(fn).flatMap((r) => this.read(r, inner));
      });
    }
    const made = ts.isVariableDeclaration(decl) && decl.initializer && unwrap(decl.initializer);
    if (
      made &&
      ts.isCallExpression(made) &&
      ts.isIdentifier(made.expression) &&
      !declOf(this.checker, made.expression)
    ) {
      return [...this.read(made, env), ...args()];
    }
    return this.refuse(node, `calls a ${ts.SyntaxKind[decl.kind]}`);
  }

  /** What an identifier stands for: the nodes it was given. A parameter that no call bound is
   *  its default, which is what draws when none is given, and with no default it is a caller's
   *  value, read at the caller's own attribute and standing for nothing here. */
  private named(id: ts.Identifier, env: Env): Given[] {
    const d = declOf(this.checker, id);
    if (!d) return this.refuse(id, 'names nothing the program declares');
    const unset: Given[] =
      (ts.isParameter(d) || ts.isBindingElement(d)) && d.initializer
        ? [{ node: d.initializer, env }]
        : [];
    if (ts.isParameter(d)) return env.get(d) ?? unset;
    if (ts.isBindingElement(d)) {
      const root = rootOf(d);
      let sources: Given[] | undefined;
      if (ts.isParameter(root) && !root.dotDotDotToken) {
        // No call bound it, so what draws is the parameter's own default object.
        sources =
          env.get(root) ?? (root.initializer ? [{ node: root.initializer, env }] : undefined);
        if (!sources) return unset;
      } else if (ts.isVariableDeclaration(root) && root.initializer) {
        sources = [{ node: root.initializer, env }];
      }
      if (!sources || d.parent.parent !== root) {
        return this.refuse(id, 'is destructured from what the walk cannot read');
      }
      const held = sources.flatMap((s) => this.objectsOf(s.node, s.env));
      const at = d.parent.elements.indexOf(d);
      const key = (d.propertyName ?? d.name).getText();
      // Each value that leaves the name out draws the default, as for a parameter no call gave.
      const given = held.flatMap(({ lit, env: e }) => {
        const found = ts.isArrayBindingPattern(d.parent)
          ? ts.isArrayLiteralExpression(lit) && lit.elements[at]
            ? [{ node: lit.elements[at], env: e }]
            : []
          : this.membersOf(lit, key, e);
        return found.length > 0 ? found : unset;
      });
      return given.length > 0 ? given : unset;
    }
    if (ts.isVariableDeclaration(d) && d.initializer) return [{ node: d.initializer, env }];
    if (ts.isFunctionDeclaration(d)) return [{ node: d, env }];
    return this.refuse(id, `names a ${ts.SyntaxKind[d.kind]}`);
  }

  /** The object and array literals an expression names. */
  private objectsOf(node: ts.Node, env: Env): Held {
    node = unwrap(node);
    if (ts.isObjectLiteralExpression(node) || ts.isArrayLiteralExpression(node)) {
      return [{ lit: node, env }];
    }
    if (ts.isConditionalExpression(node)) {
      return [...this.objectsOf(node.whenTrue, env), ...this.objectsOf(node.whenFalse, env)];
    }
    if (ts.isIdentifier(node)) {
      return this.named(node, env).flatMap((g) => this.objectsOf(g.node, g.env));
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      return this.objectsOf(node.expression, env).flatMap(({ lit, env: at }) =>
        this.membersOf(lit, keyOf(node), at).flatMap((m) => this.objectsOf(m.node, m.env)),
      );
    }
    return this.refuse(node, 'is no object the walk can read');
  }

  /** What a literal holds under `key`, or everything it holds when the key is not a literal. */
  private membersOf(lit: Lit, key: string | undefined, env: Env): Given[] {
    if (ts.isArrayLiteralExpression(lit)) return lit.elements.map((node) => ({ node, env }));
    return lit.properties.flatMap((p) => {
      if (ts.isPropertyAssignment(p)) {
        return key === undefined || nameOf(p) === key ? [{ node: p.initializer, env }] : [];
      }
      if (ts.isShorthandPropertyAssignment(p)) {
        return key === undefined || p.name.text === key ? [{ node: p.name, env }] : [];
      }
      return this.refuse(p, `is a ${ts.SyntaxKind[p.kind]} the walk cannot read`);
    });
  }

  /** The functions an expression names — a declaration, a `const` that holds one, or what a call
   *  returns, as `pillClass(…)` does for `ROW` in `app/Sidebar.tsx` — each with the bindings it
   *  closes over. */
  private functionsOf(node: ts.Node, env: Env, depth = 0): { fn: Fn; env: Env }[] {
    node = unwrap(node);
    if (depth > 8) return [];
    if (
      ts.isArrowFunction(node) ||
      ts.isFunctionExpression(node) ||
      ts.isFunctionDeclaration(node)
    ) {
      return [{ fn: node, env }];
    }
    if (ts.isIdentifier(node)) {
      const decl = declOf(this.checker, node);
      if (!decl) return [];
      if (ts.isFunctionDeclaration(decl)) return [{ fn: decl, env }];
      return ts.isVariableDeclaration(decl) && decl.initializer
        ? this.functionsOf(decl.initializer, env, depth + 1)
        : [];
    }
    if (ts.isCallExpression(node)) {
      return this.functionsOf(node.expression, env, depth + 1).flatMap(({ fn, env: at }) => {
        const inner = bindArgs(fn, at, node, env);
        return returnsOf(fn).flatMap((r) => this.functionsOf(r, inner, depth + 1));
      });
    }
    return [];
  }
}

interface ClassList {
  /** Every string the list can produce, arms included. */
  parts: string[];
  /** Only the unconditional strings — the part every state wears. */
  shared: string[];
  /** One entry per state, each holding that state's alternatives. */
  branches: string[][][];
}

function classLists(file: string): ClassList[] {
  return REAL.classLists(parse(file));
}

/** A field in SOME STATE, never the union of states it never wears at once: a button
 *  switching `h-9 rounded-[5px]` for `h-11 rounded-[9px]` is a field in neither. */
const isField = (l: ClassList) =>
  l.branches.length === 0
    ? FIELD_LINE(l.parts.join(' '))
    : l.branches.some((states) => states.some((s) => FIELD_LINE([...l.shared, ...s].join(' '))));

const parsed = new Map<string, ClassList[]>();
function fieldSites(file: string): ClassList[] {
  const hit = parsed.get(file);
  if (hit) return hit;
  const sites = classLists(file).filter(isField);
  parsed.set(file, sites);
  return sites;
}

/** Every `.tsx` the walk reads, as a path relative to `src/`. */
const SOURCES = sourceFiles(here).map((f) => relative(here, f).split(sep).join('/'));

/** A placeholder draws the box a field will fill, in the field's size and radius, and is no
 *  field — which makes it the walk's live positive control. */
const PLACEHOLDERS = 'screens/placeholders.tsx';

const RECIPE = 'components/ui/field-variants.ts';

/** Every non-test `.ts` module under `src/`. */
function moduleFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...moduleFiles(full));
    else if (/\.ts$/.test(entry) && !/\.(test|d)\.ts$/.test(entry)) out.push(full);
  }
  return out;
}
const MODULES = moduleFiles(here).map((f) => relative(here, f).split(sep).join('/'));

/** Every string a file spells, a template's literal text joined. */
function literals(file: string): string[] {
  const sf = parse(file);
  const out: string[] = [];
  sf.forEachChild(function visit(n) {
    if (ts.isStringLiteralLike(n)) out.push(n.text);
    else if (ts.isTemplateExpression(n)) {
      out.push([n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(' '));
    }
    n.forEachChild(visit);
  });
  return out;
}

/** Every file but the recipe's own that the call walk reads. */
const READ = [...SOURCES, ...MODULES].filter((f) => f !== RECIPE);

/** The files that import the recipe's FUNCTION as a value, asked of their import declarations:
 *  a type-only import of `FieldFill` calls nothing. */
const IMPORTERS = READ.filter((f) =>
  parse(f).statements.some(
    (s) =>
      ts.isImportDeclaration(s) &&
      ts.isStringLiteral(s.moduleSpecifier) &&
      /\/field-variants$/.test(s.moduleSpecifier.text) &&
      !s.importClause?.isTypeOnly &&
      s.importClause?.namedBindings !== undefined &&
      ts.isNamedImports(s.importClause.namedBindings) &&
      s.importClause.namedBindings.elements.some(
        (e) => !e.isTypeOnly && (e.propertyName ?? e.name).text === 'fieldVariants',
      ),
  ),
);

interface RecipeCall {
  className: string[];
  edge: string[];
  /** What its `fill` can be; empty when it names none and the recipe's default draws. */
  fill: string[];
  /** A spread, or an argument that is no object literal: what it passes cannot be read. */
  unreadable: boolean;
}

/** One resolver over every module the walk reads: the checker binds them once, and what a walk
 *  cannot read is kept once per node, for `report()`. */
function resolver(files: ts.SourceFile[]) {
  const checker = bind(files);
  const refused = new Map<ts.Node, string>();
  const keep = (walk: Walk) => {
    for (const [node, why] of walk.unreadable) if (!refused.has(node)) refused.set(node, why);
  };
  const lists = new Map<ts.SourceFile, ClassList[]>();
  const recipes = new Map<ts.SourceFile, RecipeCall[]>();

  /** Each `className` attribute in a file: every string it can draw, its shared part, its states. */
  function readLists(sf: ts.SourceFile): ClassList[] {
    const hit = lists.get(sf);
    if (hit) return hit;
    const out: ClassList[] = [];
    sf.forEachChild(function visit(n) {
      if (ts.isJsxAttribute(n) && n.name.getText(sf) === 'className') {
        const walk = new Walk(checker);
        const parts = walk.read(n.initializer);
        keep(walk);
        const shared = new Walk(checker, false).read(n.initializer);
        out.push({ parts, shared, branches: walk.branches });
      }
      n.forEachChild(visit);
    });
    lists.set(sf, out);
    return out;
  }

  /** Each `fieldVariants(…)` call in a file: what its `className` and its `edge` can be. */
  function readCalls(sf: ts.SourceFile): RecipeCall[] {
    const hit = recipes.get(sf);
    if (hit) return hit;
    const out: RecipeCall[] = [];
    sf.forEachChild(function visit(n) {
      if (
        ts.isCallExpression(n) &&
        ts.isIdentifier(n.expression) &&
        n.expression.text === 'fieldVariants'
      ) {
        const [arg] = n.arguments;
        const object = arg && ts.isObjectLiteralExpression(arg) ? arg : undefined;
        const prop = (name: string) =>
          (object?.properties ?? []).flatMap((p) => {
            const value =
              ts.isPropertyAssignment(p) && nameOf(p) === name
                ? p.initializer
                : ts.isShorthandPropertyAssignment(p) && p.name.text === name
                  ? p.name
                  : undefined;
            const walk = new Walk(checker);
            const strings = walk.read(value);
            keep(walk);
            return strings;
          });
        out.push({
          className: prop('className'),
          edge: prop('edge'),
          fill: prop('fill'),
          unreadable:
            (arg !== undefined && !object) ||
            (object?.properties.some(ts.isSpreadAssignment) ?? false),
        });
      }
      n.forEachChild(visit);
    });
    recipes.set(sf, out);
    return out;
  }

  /** Every part of every class list and recipe argument the walk could not read, once each. */
  function report(): string[] {
    for (const sf of files) {
      if (sf.fileName.endsWith('.tsx')) readLists(sf);
      readCalls(sf);
    }
    return [...refused].map(([node, why]) => {
      const at = node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1;
      return `${fileOf(node)}:${at} \`${node.getText().replace(/\s+/g, ' ').slice(0, 80)}\` ${why}`;
    });
  }

  return { classLists: readLists, recipeCalls: readCalls, report };
}

const REAL = resolver([...SOURCES, ...MODULES].map(parse));

/** Each `fieldVariants(…)` call in a file: what its `className` and its `edge` can be. */
function recipeCalls(file: string): RecipeCall[] {
  return REAL.recipeCalls(parse(file));
}

/** The files that call the recipe, asked of the calls themselves. */
const CALLERS = READ.filter((f) => recipeCalls(f).length > 0);

/** A class the recipe owns — its edge, fill, height or radius — written where CSS order picks
 *  between it and the recipe's own. Only a GEOMETRY change at a breakpoint is the caller's,
 *  winning by its media query: that is how QuoteRow's 44 px box below md is drawn. An edge or a
 *  fill at a breakpoint is still a second edge or fill. */
const ownedClass = (token: string) => {
  const parts = token.split(':');
  const utility = parts.pop()!.replace(/^!/, '');
  const responsive = parts.some((p) => /^(max-)?(sm|md|lg|xl|2xl)$/.test(p));
  if (/^(border(-|$)|bg-)/.test(utility)) return true;
  return !responsive && /^(h-|rounded(-|$))/.test(utility);
};

describe('the field recipe lives in one place', () => {
  // WITHOUT THIS THE BAN BELOW PASSES ON A BROKEN WALK: a walk that recognises nothing finds
  // no copy anywhere.
  it('still recognises a field-shaped class list', () => {
    expect(
      fieldSites(PLACEHOLDERS).length,
      'the walk no longer sees the field-shaped placeholder boxes',
    ).toBeGreaterThanOrEqual(1);
  });

  // Asked of the TREE, so a recipe split across lines or held in a local constant is a copy.
  it('no file spells the field recipe instead of calling `fieldVariants`', () => {
    const copies = SOURCES.filter((f) => f !== PLACEHOLDERS).filter(
      (f) => fieldSites(f).length > 0,
    );
    expect(copies, 'these files draw a field by hand — call `fieldVariants`').toEqual([]);
  });

  // The walk above reads `className` attributes only, so a recipe held in a constant — in a
  // `.ts` module like `tap-target.ts`, or exported from a `.tsx` — would pass it.
  it('no string anywhere holds the field recipe but `field-variants.ts`', () => {
    const copies = [...MODULES, ...SOURCES]
      .filter((f) => f !== RECIPE && f !== PLACEHOLDERS)
      .filter((f) => literals(f).some(FIELD_LINE));
    expect(copies, 'these files hold a second field recipe').toEqual([]);
  });

  // WITHOUT THIS THE CHECKS BELOW PASS ON A WALK THAT READS NO CALL.
  it('finds a call in every file that imports the recipe', () => {
    expect(CALLERS.length, 'the walk reads no `fieldVariants` call').toBeGreaterThan(0);
    expect(IMPORTERS.filter((f) => !CALLERS.includes(f))).toEqual([]);
  });

  // A SPREAD OR A FORWARDED OPTIONS OBJECT IS RED: the walk cannot read it, and it would clear
  // every check below with nothing checked. THE TRUST BOUNDARY: a class passed in through a
  // component's own `className` prop (Select, DatePicker), which is the caller's value and is
  // read at the caller's own attribute.
  it.each(CALLERS)('%s passes the recipe a readable object', (file) => {
    for (const { unreadable } of recipeCalls(file)) {
      expect(unreadable, `${file} spreads or forwards the recipe's options`).toBe(false);
    }
  });

  // THE EDGE, FILL, HEIGHT AND RADIUS ARE THE RECIPE'S: the same property in a caller's
  // `className` sits beside the recipe's own, and generated-CSS order picks which one paints.
  it.each(CALLERS)('%s passes no class the recipe owns', (file) => {
    for (const { className } of recipeCalls(file)) {
      const owned = className.flatMap((c) => c.split(/\s+/)).filter(ownedClass);
      expect(owned, `${file} restates the recipe in its className`).toEqual([]);
    }
  });

  it('reads every class list it checks, or names what it cannot', () => {
    expect(REAL.report(), 'the guard cannot read these class lists').toEqual([]);
  });

  // QuoteRow's empty, unghosted field is a resting field and hovers like one.
  it('draws QuoteRow on the rest edge when it is empty', () => {
    const edges = recipeCalls('screens/daily-quotes/QuoteRow.tsx').flatMap((c) => c.edge);
    expect(edges.sort()).toEqual(['invalid', 'proposed', 'rest', 'saved']);
  });
});

const classes = (c: string) => c.split(/\s+/).filter(Boolean);

describe('the one field recipe', () => {
  it.each(FIELD_FILLS)('is 36 px at r9 with a 1 px edge on `%s`', (fill) => {
    for (const edge of FIELD_EDGES) {
      expect(classes(fieldVariants({ fill, edge }))).toEqual(
        expect.arrayContaining(['h-9', 'rounded-[9px]', 'border', `bg-${fill}`]),
      );
    }
  });

  it('rests on `page` and the rest edge when a caller names neither', () => {
    expect(classes(fieldVariants())).toEqual(
      expect.arrayContaining(['bg-page', 'border-field-border', 'hover:border-ink']),
    );
    expect(fieldVariants()).not.toMatch(/\bbg-card\b/);
  });

  // P2: the Select's and the date picker's triggers are wave 8's field, on `page`. The rendered
  // classes are pinned beside each component; this holds the default the callers lean on.
  it.each(['components/ui/Select.tsx', 'components/ui/DatePicker.tsx'])(
    '%s rests its trigger on `page` when a caller names no fill',
    (file) => {
      expect(stripTs(read(file), file)).toMatch(/\bbg = 'page'/);
    },
  );

  // F2 (forms-and-dialogs.md § Signed), every form: the transaction form's four inputs take the
  // recessed `page` fill as the asset form's do. `card` there is the rejected F1.
  it("rests the transaction form's four inputs on `page`", () => {
    const calls = recipeCalls('screens/TransactionPanel.tsx');
    expect(calls, 'the walk reads no field on the transaction form').toHaveLength(4);
    for (const { fill } of calls) {
      expect(
        fill.filter((f) => f !== 'page'),
        'a transaction form field names a fill other than `page`',
      ).toEqual([]);
    }
  });

  // cva reads `null` as "no class for this variant", so a field would inherit `currentColor`.
  // The recipe's type refuses it; the directive below fails `pnpm typecheck` if that lapses.
  it('takes no `null` state', () => {
    // @ts-expect-error `null` is no state
    const refused = () => fieldVariants({ edge: null });
    expect(refused).toBeTypeOf('function');
  });

  // EVERY STATE DRAWS AN EDGE, or the field inherits `currentColor` in it (WCAG 1.4.11 holds
  // per state).
  it.each(FIELD_EDGES)('`%s` draws a field edge and no other', (edge) => {
    const c = fieldVariants({ edge });
    expect(c, `${edge} draws no field edge`).toMatch(FIELD_EDGE);
    expect(c, `${edge} names a non-field edge`).not.toMatch(OTHER_EDGE);
  });

  // A FIELD HOVERS TO `ink` BECAUSE A FIELD TAKES FOCUS: the hover has to be told apart from a
  // 2px `ink` focus ring on the same edge, and only the top of the ladder manages it.
  it.each(FIELD_EDGES)('`%s` never hovers to `faint` or `muted`', (edge) => {
    expect(fieldVariants({ edge })).not.toMatch(/hover:border-(faint|muted)\b/);
  });

  // The #3 bug: `hover:border-ink` outranks `border-neg` on specificity, so a hover on the
  // invalid state replaced the only error cue with ink.
  it('hovers to `ink` from rest and proposed only', () => {
    const hovering = FIELD_EDGES.filter((edge) => /hover:border-/.test(fieldVariants({ edge })));
    expect(hovering).toEqual(['rest', 'proposed']);
    for (const edge of hovering) expect(fieldVariants({ edge })).toMatch(/hover:border-ink\b/);
  });

  // Only a verdict keeps still under the pointer: a hover would paint over `neg` or `pos-border`.
  it('leaves only `invalid` and `saved` without a hover', () => {
    const still = FIELD_EDGES.filter((edge) => !/hover:border-ink\b/.test(fieldVariants({ edge })));
    expect(still).toEqual(['invalid', 'saved']);
  });

  it('says proposed with a dash, and no other state does', () => {
    const dashed = FIELD_EDGES.filter((edge) => /\bborder-dashed\b/.test(fieldVariants({ edge })));
    expect(dashed).toEqual(['proposed']);
  });

  it('rests on `field-border`, fails on `neg` and saves on `pos-border`', () => {
    expect(fieldVariants({ edge: 'rest' })).toMatch(/\bborder-field-border\b/);
    expect(fieldVariants({ edge: 'invalid' })).toMatch(/\bborder-neg\b/);
    expect(fieldVariants({ edge: 'saved' })).toMatch(/\bborder-pos-border\b/);
  });
});

// K2 (controls-and-overlays.md § Signed): one checkbox, its off edge on the field token.
describe('the checkbox', () => {
  it('puts the checkbox on the field token, and both sites on the checkbox', () => {
    const own = 'components/ui/Checkbox.tsx';
    const off = stripTs(read(own), own)
      .split('\n')
      .filter((l) => /\bbg-page\b/.test(l));
    expect(off.length, `${own}: the off arm vanished`).toBeGreaterThan(0);
    for (const line of off) expect(line).toMatch(/\bborder-field-border\b/);

    for (const file of [
      'screens/daily-quotes/CouponDueCard.tsx',
      'screens/settings/ImportDialog.tsx',
    ]) {
      const src = stripTs(read(file), file);
      expect(src, `${file} draws its own checkbox`).not.toMatch(/type="checkbox"/);
      expect(src, `${file} does not use the checkbox`).toMatch(/<Checkbox\b/);
    }
    const inked = SOURCES.filter((f) => /\baccent-ink\b/.test(stripTs(read(f), f)));
    expect(inked, 'these files tint a native control in ink').toEqual([]);
  });
});

describe('what the ruling deliberately does not touch', () => {
  it('the three dashed CONTAINERS keep `faint`', () => {
    for (const file of [
      'screens/daily-quotes/CouponDueCard.tsx',
      'screens/settings/ImportDialog.tsx',
      'screens/TransactionPanel.tsx',
    ]) {
      expect(stripTs(read(file), file), `${file} lost its dashed container edge`).toMatch(
        /border-dashed border-faint/,
      );
    }
  });

  // S1 nested: no fill sits on the glass, so the dashed edge is the panel's only mark, at r16.
  it.each(['screens/settings/ImportDialog.tsx', 'screens/TransactionPanel.tsx'])(
    'the nested dashed container in %s is transparent at r16',
    (file) => {
      const dashed = classLists(file)
        .map((l) => l.parts.join(' ').split(/\s+/))
        .filter((tokens) => tokens.includes('border-dashed') && tokens.includes('border-faint'));
      expect(dashed, `${file} has no dashed container`).toHaveLength(1);
      expect(dashed[0]).toContain('rounded-2xl');
      expect(dashed[0].filter((t) => t.startsWith('bg-'))).toEqual([]);
    },
  );

  // Wave 26: saved passkeys are not provisional, so they take a solid `hairline`, never the dash.
  it('the passkey cards take a solid `hairline` edge, not the dash', () => {
    const cards = classLists('screens/Profile.tsx')
      .map((l) => l.parts.join(' ').split(/\s+/))
      .filter((tokens) => tokens.includes('rounded-[15px]') && tokens.includes('border-hairline'));
    expect(cards, 'Profile.tsx has no hairline-edged passkey card').toHaveLength(1);
    expect(cards[0]).toContain('border');
    expect(cards[0]).not.toContain('border-dashed');
  });

  // `Select`'s two arms resolve to one token, so the prop was one behaviour with two
  // spellings. `isNewAsset` is NOT collateral: `transaction-form-reset.test.ts` pins it.
  it('drops the `borderColor` variant but keeps `isNewAsset`', () => {
    expect(stripTs(read('components/ui/Select.tsx'), 'components/ui/Select.tsx')).not.toMatch(
      /borderColor/,
    );
    expect(
      stripTs(read('screens/TransactionPanel.tsx'), 'screens/TransactionPanel.tsx'),
    ).not.toMatch(/borderColor=/);
    expect(stripTs(read('screens/TransactionPanel.tsx'), 'screens/TransactionPanel.tsx')).toMatch(
      /const isNewAsset = needsAsset && pickedNew;/,
    );
  });

  // THE ONE SITE THE FIELD CENSUS DOES NOT SEE, pinned so its coverage is not lost with it:
  // `QuoteRow`'s OfferLine button wears the rank at `rounded-[7px]` and no `h-9`, so it is a
  // control boundary and not a field.
  it('keeps the OfferLine button on the rank, though it is no field', () => {
    // THE RADIUS PAIRED WITH AN EDGE, the way `FIELD_LINE` pairs it with `h-9`: most
    // `rounded-[7px]` uses are pills and icon buttons carrying no border at all.
    const offer = classLists('screens/daily-quotes/QuoteRow.tsx')
      .map((l) => l.parts.join(' '))
      .filter((l) => /rounded-\[7px\]/.test(l) && /\bborder-dashed\b/.test(l));
    expect(offer.length, 'the OfferLine button lost its own radius').toBeGreaterThanOrEqual(1);
    for (const site of offer) {
      expect(site, 'the OfferLine button left the control-boundary rank').toMatch(
        /\bborder-field-border\b/,
      );
      // THE BAN AS WELL AS THE PRESENCE: pinning only that the rank is there hands back the
      // "added beside the token" defect on the one control the field census no longer sees.
      expect(site, 'the OfferLine button names a non-field edge').not.toMatch(OTHER_EDGE);
    }
  });
});

// Probe sources the guard reads as if they were files of the tree, to pin what it resolves.
function probe(files: Record<string, string>): {
  sites: string[];
  owned: string[];
  unreadable: string[];
} {
  const probed = Object.entries(files).map(([rel, text]) =>
    ts.createSourceFile(
      `/${rel}`,
      text,
      ts.ScriptTarget.Latest,
      true,
      rel.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    ),
  );
  const probing = resolver([...probed, parse(RECIPE)]);
  // Asked first, so that it has to read the class lists and the calls itself.
  const unreadable = probing.report();
  return {
    sites: probed
      .filter((sf) => sf.fileName.endsWith('.tsx'))
      .flatMap((sf) =>
        probing
          .classLists(sf)
          .filter(isField)
          .map(() => fileOf(sf)),
      ),
    owned: probed.flatMap((sf) =>
      probing
        .recipeCalls(sf)
        .flatMap((call) => call.className.flatMap((c) => c.split(/\s+/)))
        .filter(ownedClass),
    ),
    unreadable,
  };
}

/** A component whose `.map` callback declares its own `r`: the field below it reads the outer one. */
const shadowed = (outer: string, inner: string) =>
  [
    `const r = '${outer}';`,
    'export function Z({ items }: { items: string[] }) {',
    '  return (',
    '    <div>',
    '      {items.map((i) => {',
    `        const r = '${inner}';`,
    '        return <i key={i} className={r} />;',
    '      })}',
    '      <input className={`h-9 ${r} border border-field-border`} />',
    '    </div>',
    '  );',
    '}',
    '',
  ].join('\n');

const RECIPE_IMPORT = "import { fieldVariants } from '../components/ui/field-variants';\n";

describe('the resolver, on probe sources', () => {
  it('resolves a name to the declaration in scope, not the nearest one before it', () => {
    const { sites } = probe({
      'probe/Shadow.tsx': shadowed('rounded-[9px]', 'rounded-lg'),
    });
    expect(sites).toEqual(['probe/Shadow.tsx']);
  });

  it('does not take the inner declaration for the outer one', () => {
    const { sites } = probe({
      'probe/Inverse.tsx': shadowed('rounded-lg', 'rounded-[9px]'),
    });
    expect(sites).toEqual([]);
  });

  it('reads a class list held in an imported constant', () => {
    const { sites } = probe({
      'probe/classes.ts': "export const BOX = 'rounded-[9px]';\n",
      'probe/Imported.tsx':
        "import { BOX } from './classes';\nexport const Z = () => <input className={`h-9 ${BOX} border border-field-border`} />;\n",
    });
    expect(sites).toEqual(['probe/Imported.tsx']);
  });

  it('reads an owned class held in an imported constant passed to the recipe', () => {
    const { owned } = probe({
      'probe/edges.ts': "export const EDGE = 'border-hairline';\n",
      'probe/Call.tsx': `${RECIPE_IMPORT}import { EDGE } from './edges';\nexport const Z = () => <input className={fieldVariants({ className: \`w-full \${EDGE}\` })} />;\n`,
    });
    expect(owned).toEqual(['border-hairline']);
  });

  it('names a class list it cannot read, and never says it draws no edge', () => {
    const { unreadable, sites } = probe({
      'probe/Unread.tsx':
        "import { SOME } from 'some-package';\nexport const Z = () => <input className={`h-9 ${SOME}`} />;\n",
    });
    expect(unreadable).toHaveLength(1);
    expect(unreadable[0]).toMatch(/^probe\/Unread\.tsx:2 `SOME`/);
    expect(unreadable[0]).not.toMatch(/draws no/);
    expect(sites).toEqual([]);
  });

  it('reports a part it cannot read once, however many class lists reach it', () => {
    const { unreadable } = probe({
      'probe/Twice.tsx':
        "import { SOME } from 'some-package';\nconst X = `h-9 ${SOME}`;\nexport const Z = () => (\n  <>\n    <input className={X} />\n    <input className={X} />\n  </>\n);\n",
    });
    expect(unreadable).toHaveLength(1);
    expect(unreadable[0]).toMatch(/^probe\/Twice\.tsx:2 `SOME`/);
  });

  it('names a recipe argument it cannot read', () => {
    const { unreadable } = probe({
      'probe/CallUnread.tsx': `${RECIPE_IMPORT}import { SOME } from 'some-package';\nexport const Z = () => <input className={fieldVariants({ className: SOME })} />;\n`,
    });
    expect(unreadable).toHaveLength(1);
    expect(unreadable[0]).toMatch(/^probe\/CallUnread\.tsx:3 `SOME`/);
  });
});

/** A component drawing one input, with `expression` for its class list. */
const drawing = (setup: string, expression: string) =>
  `${setup}\nexport const Z = () => <input className={${expression}} />;\n`;

const LR = "const L = 'rounded-[9px]'; const R = 'rounded-lg';";
const PILL = 'const pill = (r: string) => `h-9 ${r}`;';
const CLASS_MAP = "const C = { a: 'rounded-[9px]', b: 'rounded-lg' };";

describe('the resolver reads each shape it has a rule for', () => {
  // A field is `h-9` and `rounded-[9px]` in ONE state, and nothing else is read as one.
  const FIELDS: [title: string, setup: string, expression: string, field: boolean][] = [
    [
      'the arms of a ternary are alternatives, never joined',
      '',
      "on ? 'h-9 rounded-[5px]' : 'h-11 rounded-[9px]'",
      false,
    ],
    [
      'a field in one arm of a ternary is a field',
      '',
      "on ? 'h-9 rounded-[9px]' : 'rounded-lg'",
      true,
    ],
    [
      'a `&&` state is its own state, not part of the shared text',
      '',
      "`${a ? 'rounded-[9px]' : 'x'} ${b && 'h-9'}`",
      false,
    ],
    [
      'a field only a `&&` state completes is a field',
      '',
      "`rounded-[9px] ${a ? 'x' : 'y'} ${b && 'h-9'}`",
      true,
    ],
    ['`||` reads its left side', LR, '`h-9 ${L || R}`', true],
    ['`??` reads its right side', LR, '`h-9 ${R ?? L}`', true],
    ['`+` joins both sides', '', "'h-9 ' + 'rounded-[9px]'", true],
    [
      'a comparison draws no class and is not walked',
      "import { A, B } from 'some-package';",
      '`h-9 rounded-[9px] ${A !== B}`',
      true,
    ],
    [
      'parentheses, `as`, `satisfies` and `!` are seen through',
      '',
      "(('h-9 rounded-[9px]' as string) satisfies string)!",
      true,
    ],
    [
      'a number, a sign, `typeof`, a boolean, `null` and `undefined` draw no class',
      '',
      '`h-9 rounded-[9px] ${0} ${-1} ${typeof x} ${true} ${false} ${null} ${undefined}`',
      true,
    ],
    ['a function value is its returns', '', "() => 'h-9 rounded-[9px]'", true],
    [
      'a function value is its own returns, not those of a nested function',
      '',
      "() => { const g = () => { return 'h-9 rounded-[9px]'; }; return 'rounded-lg'; }",
      false,
    ],
    ['a helper takes its arguments', PILL, "pill('rounded-[9px]')", true],
    [
      'a helper called twice is read both times',
      PILL,
      "`${pill('rounded-lg')} ${pill('rounded-[9px]')}`",
      true,
    ],
    [
      'a helper whose argument is a call to itself is not a cycle',
      PILL,
      "pill(pill('rounded-[9px]'))",
      true,
    ],
    [
      'a helper whose argument is a call to itself is read through both calls',
      PILL,
      "pill(pill('rounded-lg'))",
      false,
    ],
    [
      'a helper reads a destructured parameter from its argument',
      'const pill = ({ r }: { r: string }) => `h-9 ${r}`;',
      "pill({ r: 'rounded-[9px]' })",
      true,
    ],
    [
      'a rest parameter takes every argument from its place on',
      "const join = (...cs: string[]) => cs.join(' ');",
      "join('h-9', 'rounded-[9px]')",
      true,
    ],
    [
      'a rest parameter takes the arguments after the named ones',
      "const join = (first: string, ...cs: string[]) => `${first} ${cs.join(' ')}`;",
      "join('x', 'h-9', 'rounded-[9px]')",
      true,
    ],
    [
      'a default no argument overrides is drawn',
      "const pill = (r = 'rounded-[9px]') => `h-9 ${r}`;",
      'pill()',
      true,
    ],
    [
      'a default an argument overrides is not drawn',
      "const pill = (r = 'rounded-[9px]') => `h-9 ${r}`;",
      "pill('rounded-lg')",
      false,
    ],
    [
      'a destructured default the argument leaves out is drawn',
      "const pill = ({ r = 'rounded-[9px]' }: { r?: string }) => `h-9 ${r}`;",
      'pill({})',
      true,
    ],
    [
      'a destructured default the argument gives is not drawn',
      "const pill = ({ r = 'rounded-[9px]' }: { r?: string }) => `h-9 ${r}`;",
      "pill({ r: 'rounded-lg' })",
      false,
    ],
    [
      'the default object of a destructured parameter no call bound is drawn',
      "const pill = ({ r }: { r?: string } = { r: 'rounded-[9px]' }) => `h-9 ${r}`;",
      'pill()',
      true,
    ],
    [
      'the default object of a destructured parameter an argument overrides is not drawn',
      "const pill = ({ r }: { r?: string } = { r: 'rounded-[9px]' }) => `h-9 ${r}`;",
      "pill({ r: 'rounded-lg' })",
      false,
    ],
    [
      'a default the other arm of a class map leaves its name out for is drawn',
      "const { r = 'rounded-[9px]' } = on ? { r: 'rounded-lg' } : {};",
      '`h-9 ${r}`',
      true,
    ],
    [
      'a default every arm of a class map overrides is not drawn',
      "const { r = 'rounded-[9px]' } = on ? { r: 'rounded-lg' } : { r: 'rounded-lg' };",
      '`h-9 ${r}`',
      false,
    ],
    [
      'an array pattern whose other arm has no element at its place draws its default',
      "const [a = 'rounded-[9px]'] = on ? ['rounded-lg'] : [];",
      '`h-9 ${a}`',
      true,
    ],
    [
      'a default of a constant read through a pattern is drawn',
      "const { r = 'rounded-[9px]' } = {} as { r?: string };",
      '`h-9 ${r}`',
      true,
    ],
    [
      'a call made outside the program joins its arguments',
      "import { clsx } from 'clsx';",
      "clsx('h-9', 'rounded-[9px]')",
      true,
    ],
    [
      'a `cva` const is its base and its arguments',
      "import { cva } from 'class-variance-authority';\nconst v = cva('h-9', { variants: {} });",
      "v('rounded-[9px]')",
      true,
    ],
    ['a class map answers with the one property named', CLASS_MAP, '`h-9 ${C.b}`', false],
    ['a keyed access names its property, not its siblings', CLASS_MAP, "`h-9 ${C['b']}`", false],
    [
      'a quoted key is a name',
      "const Q = { 'sm': 'rounded-[9px]', 'lg': 'rounded-lg' };",
      '`h-9 ${Q.sm}`',
      true,
    ],
    [
      'a numeric key is a name',
      "const N = { 1: 'rounded-[9px]', 2: 'rounded-lg' };",
      "`h-9 ${N['1']}`",
      true,
    ],
    [
      'an element access reads the elements of an array',
      "const ARR = ['rounded-lg', 'rounded-[9px]'];",
      '`h-9 ${ARR[1]}`',
      true,
    ],
    ['a span abuts the text beside it', '', "`h-${'9'} rounded-[9px]`", true],
    [
      'an access chain is followed',
      "const P = { sm: { plate: 'rounded-[9px]' }, lg: { plate: 'rounded-lg' } };",
      '`h-9 ${P.sm.plate}`',
      true,
    ],
    [
      'a class map named by a ternary is read in both arms',
      "const P = on ? { a: 'rounded-[9px]' } : { a: 'rounded-lg' };",
      '`h-9 ${P.a}`',
      true,
    ],
    [
      'a shorthand member is read',
      "const r = 'rounded-[9px]'; const C = { r };",
      '`h-9 ${C.r}`',
      true,
    ],
    [
      'an object pattern takes the property it names',
      "const { r } = { r: 'rounded-[9px]', s: 'rounded-lg' };",
      '`h-9 ${r}`',
      true,
    ],
    [
      'an array pattern takes the index it names, first',
      "const [a, b] = ['rounded-lg', 'rounded-[9px]'];",
      '`h-9 ${a}`',
      false,
    ],
    [
      'an object pattern takes the property it renames',
      "const { a: r } = { a: 'rounded-[9px]', r: 'rounded-lg' };",
      '`h-9 ${r}`',
      true,
    ],
    [
      'a function declaration is its returns',
      "function g() { return 'h-9 rounded-[9px]'; }",
      'g',
      true,
    ],
    [
      'an array pattern takes the index it names, second',
      "const [a, b] = ['rounded-lg', 'rounded-[9px]'];",
      '`h-9 ${b}`',
      true,
    ],
  ];

  it.each(FIELDS)('%s', (_title, setup, expression, field) => {
    const { sites, unreadable } = probe({ 'probe/Row.tsx': drawing(setup, expression) });
    expect(unreadable).toEqual([]);
    expect(sites).toEqual(field ? ['probe/Row.tsx'] : []);
  });

  it('reads a parameter as the value of its caller, at the attribute of the caller', () => {
    const { sites, unreadable } = probe({
      'probe/Param.tsx':
        'export function Z({ r }: { r: string }) {\n  return <input className={`h-9 ${r}`} />;\n}\nexport function Y(p: { r: string }) {\n  return <input className={`h-9 ${p.r}`} />;\n}\n',
    });
    expect(unreadable).toEqual([]);
    expect(sites).toEqual([]);
  });

  it('reads the default of a prop no caller bound, because it is what draws when none is given', () => {
    const { sites, unreadable } = probe({
      'probe/Default.tsx':
        "export function Z({ r = 'rounded-[9px]' }: { r?: string }) {\n  return <input className={`h-9 ${r}`} />;\n}\nexport function Y(p: { r?: string }) {\n  const { r = 'rounded-lg' } = p;\n  return <input className={`h-9 ${r}`} />;\n}\n",
    });
    expect(unreadable).toEqual([]);
    expect(sites).toEqual(['probe/Default.tsx']);
  });

  it('reads the literal arm of a class map whose other arm is the value of a caller', () => {
    const { sites, unreadable } = probe({
      'probe/Mixed.tsx':
        "export function Z({ plate }: { plate: Record<string, string> }) {\n  const P = on ? plate : { a: 'rounded-[9px]' };\n  return <input className={`h-9 ${P.a}`} />;\n}\n",
    });
    expect(unreadable).toEqual([]);
    expect(sites).toEqual(['probe/Mixed.tsx']);
  });

  it('reads a shorthand recipe argument through the constant it names', () => {
    const { owned } = probe({
      'probe/edges.ts': "export const EDGE = 'border-hairline';\n",
      'probe/Short.tsx': `${RECIPE_IMPORT}import { EDGE } from './edges';\nconst className = \`w-full \${EDGE}\`;\nexport const Z = () => <input className={fieldVariants({ className })} />;\n`,
    });
    expect(owned).toEqual(['border-hairline']);
  });

  it('keeps what a `&&` state draws beside the nothing it draws when off', () => {
    const sf = ts.createSourceFile(
      '/probe/State.tsx',
      drawing('', "`rounded-[9px] ${b && 'h-9'}`"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const [list] = resolver([sf, parse(RECIPE)]).classLists(sf);
    expect(list.branches).toEqual([[['h-9'], ['']]]);
  });
});

describe('the resolver names each shape it cannot read', () => {
  const REFUSED: [title: string, setup: string, expression: string, why: RegExp][] = [
    [
      'a method it has no rule for',
      "const A = 'x';",
      '`h-9 ${A.toUpperCase()}`',
      /^probe\/Row\.tsx:2 `A\.toUpperCase\(\)` calls `\.toUpperCase`$/,
    ],
    [
      'a callee it cannot name',
      'declare const f: () => () => string;',
      '`h-9 ${f()()}`',
      / calls what the walk cannot name$/,
    ],
    [
      'a call to what is no function',
      'declare const render: () => string;',
      '`h-9 ${render()}`',
      / calls a VariableDeclaration$/,
    ],
    ['a node it has no rule for', '', '`h-9 ${new Foo()}`', / is a NewExpression$/],
    ['a name with no value', 'let r;', '`h-9 ${r}`', / names a VariableDeclaration$/],
    [
      'a nested pattern',
      "const { a: { b } } = { a: { b: 'x' } };",
      '`h-9 ${b}`',
      / is destructured from what the walk cannot read$/,
    ],
    [
      'a base that is no literal',
      'declare function getMap(): Record<string, string>;',
      '`h-9 ${getMap().a}`',
      / is no object the walk can read$/,
    ],
    [
      'a pattern on a rest parameter',
      'const f = (...[a]: string[]) => `h-9 ${a}`;',
      "`${f('rounded-[9px]')}`",
      / is destructured from what the walk cannot read$/,
    ],
    [
      'a spread in a class map',
      "const base = { x: 'a' }; const C = { ...base, a: 'rounded-[9px]' };",
      '`h-9 ${C.a}`',
      / is a SpreadAssignment the walk cannot read$/,
    ],
    ['a name that reads itself', 'const A = B; const B = A;', '`h-9 ${A}`', / reads itself$/],
    [
      'a helper that calls itself',
      'const f = (r: string): string => `h-9 ${f(r)}`;',
      "f('rounded-[9px]')",
      / reads itself$/,
    ],
    [
      'a callee that reads itself',
      'const a = b; const b = a;',
      '`h-9 ${a()}`',
      / calls a VariableDeclaration$/,
    ],
  ];

  it.each(REFUSED)('%s', (_title, setup, expression, why) => {
    const { unreadable } = probe({ 'probe/Row.tsx': drawing(setup, expression) });
    expect(unreadable).toHaveLength(1);
    expect(unreadable[0]).toMatch(why);
  });
});
