import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { REPO } from './repo-root';

// Every key `src/` writes to browser storage is in `/privacy`'s list (*Legal documents*). Read as
// written: an evasion (a cast, `Object.assign`, a computed method) or a library's own write passes.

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

const MODULE = /\.tsx?$/;
const NOT_SHIPPED = /\.(test|d)\.tsx?$/;

const walk = (dir: string): string[] =>
  readdirSync(join(REPO, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return walk(rel);
    return MODULE.test(e.name) && !NOT_SHIPPED.test(e.name) ? [rel] : [];
  });

// Named `/src/…`, so that a relative import between two of them resolves to the other.
const FILES = walk('src').map((rel) =>
  ts.createSourceFile(
    `/${rel}`,
    stripTs(readFileSync(join(REPO, rel), 'utf8'), rel),
    ts.ScriptTarget.Latest,
    true,
    rel.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  ),
);

/** One program over every file, bound and never type-checked: `noResolve` adds no file, and an
 *  import between two of them still resolves. */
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
const checker = bind(FILES);

const where = (n: ts.Node) => {
  const sf = n.getSourceFile();
  return `${sf.fileName.slice(1)}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;
};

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

/** The declaration an identifier names, an import followed to its export. */
function declOf(id: ts.Identifier): ts.Declaration | undefined {
  const symbol = symbolOf(id);
  return symbol?.valueDeclaration ?? symbol?.declarations?.[0];
}

/** What an identifier names, an import followed to its export and a shorthand `{ x }` to its `x`. */
function symbolOf(id: ts.Identifier): ts.Symbol | undefined {
  let symbol =
    ts.isShorthandPropertyAssignment(id.parent) && id.parent.name === id
      ? checker.getShorthandAssignmentValueSymbol(id.parent)
      : checker.getSymbolAtLocation(id);
  if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
  return symbol;
}

/** The package and name an identifier is imported as, read off its own import: a package is no
 *  file of the program, so the checker cannot follow it there. A local re-export is its import. */
function importOf(id: ts.Identifier): { from: string; name: string } | undefined {
  const symbol = ts.isExportSpecifier(id.parent)
    ? checker.getExportSpecifierLocalTargetSymbol(id.parent)
    : checker.getSymbolAtLocation(id);
  const spec = symbol?.declarations?.[0];
  if (!spec || !ts.isImportSpecifier(spec)) return undefined;
  const from = spec.parent.parent.parent.moduleSpecifier;
  return ts.isStringLiteral(from)
    ? { from: from.text, name: (spec.propertyName ?? spec.name).text }
    : undefined;
}

/** The function a node sits in, by the name a reader would search for. */
function owner(node: ts.Node): string {
  for (let n: ts.Node | undefined = node.parent; n; n = n.parent) {
    if ((ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n)) && n.name)
      return n.name.getText();
    if (
      (ts.isArrowFunction(n) || ts.isFunctionExpression(n)) &&
      ts.isVariableDeclaration(n.parent)
    ) {
      return n.parent.name.getText();
    }
  }
  return '<module>';
}

const every = (visit: (n: ts.Node) => void) => {
  for (const sf of FILES)
    sf.forEachChild(function down(n) {
      visit(n);
      n.forEachChild(down);
    });
};

/** Every identifier in the walk by what it names: a function's calls, a parameter's assignments
 *  and an array's other readers are found here. */
const REFS = new Map<ts.Symbol, ts.Identifier[]>();
every((n) => {
  const symbol = ts.isIdentifier(n) ? symbolOf(n) : undefined;
  if (!symbol) return;
  const refs = REFS.get(symbol);
  if (refs) refs.push(n as ts.Identifier);
  else REFS.set(symbol, [n as ts.Identifier]);
});
const refsTo = (name: ts.Identifier) => {
  const symbol = symbolOf(name);
  return (symbol && REFS.get(symbol)) ?? [];
};

/** Is this identifier written to: `x = …`, `x += …`, `x++`, `[x] = …`, `for (x of …)`? */
const assigned = (id: ts.Identifier): boolean => {
  const p = id.parent;
  // Inside a destructuring target, the identifier is written when the pattern is.
  if (
    ts.isArrayLiteralExpression(p) ||
    ts.isShorthandPropertyAssignment(p) ||
    ts.isSpreadElement(p) ||
    (ts.isPropertyAssignment(p) && p.initializer === id)
  ) {
    let target: ts.Node = p;
    while (
      ts.isArrayLiteralExpression(target.parent) ||
      ts.isObjectLiteralExpression(target.parent) ||
      ts.isPropertyAssignment(target.parent) ||
      ts.isSpreadElement(target.parent)
    ) {
      target = target.parent;
    }
    if (
      (ts.isBinaryExpression(target.parent) &&
        target.parent.left === target &&
        target.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken) ||
      (ts.isForOfStatement(target.parent) && target.parent.initializer === target)
    ) {
      return true;
    }
  }
  if (ts.isForOfStatement(p) || ts.isForInStatement(p)) return p.initializer === id;
  return (
    (ts.isBinaryExpression(p) &&
      p.left === id &&
      p.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      p.operatorToken.kind <= ts.SyntaxKind.LastAssignment) ||
    ((ts.isPrefixUnaryExpression(p) || ts.isPostfixUnaryExpression(p)) &&
      (p.operator === ts.SyntaxKind.PlusPlusToken || p.operator === ts.SyntaxKind.MinusMinusToken))
  );
};

/** The call an identifier is the callee of, named bare or as a member: `f(…)`, `mod.f(…)`. */
function calleeOf(id: ts.Identifier): ts.CallExpression | undefined {
  const callee = ts.isPropertyAccessExpression(id.parent) && id.parent.name === id ? id.parent : id;
  const call = callee.parent;
  return ts.isCallExpression(call) && call.expression === callee ? call : undefined;
}

const refused: string[] = [];
const refuse = (n: ts.Node, why: string): string[] => {
  refused.push(`${where(n)} ${n.getText()} ${why}`);
  return [];
};

/** Every key an expression can be: a literal, a `const` it names, a parameter at each call of its
 *  function, or a place in a `for…of` over a `const` array of arrays. Nothing else is read. */
function keys(node: ts.Node, depth = 0): string[] {
  const n = unwrap(node);
  if (depth > 20) return refuse(n, 'is followed too deep');
  if (ts.isStringLiteralLike(n)) return [n.text];
  if (ts.isTemplateExpression(n)) {
    return n.templateSpans.reduce(
      (heads, span) =>
        heads.flatMap((head) =>
          keys(span.expression, depth + 1).map((k) => head + k + span.literal.text),
        ),
      [n.head.text],
    );
  }
  if (!ts.isIdentifier(n)) return refuse(n, `is a ${ts.SyntaxKind[n.kind]} the guard cannot read`);
  const decl = declOf(n);
  if (!decl) return refuse(n, 'names nothing the guard can follow');
  if (
    ts.isVariableDeclaration(decl) &&
    ts.isIdentifier(decl.name) &&
    decl.initializer &&
    ts.getCombinedNodeFlags(decl) & ts.NodeFlags.Const
  ) {
    return keys(decl.initializer, depth + 1);
  }
  if (ts.isParameter(decl)) return argumentsOf(decl, depth);
  if (ts.isBindingElement(decl) && ts.isArrayBindingPattern(decl.parent)) {
    return placesOf(decl, n, depth);
  }
  return refuse(n, `is a ${ts.SyntaxKind[decl.kind]} the guard cannot read`);
}

/** A parameter is every argument its function is called with, under any name an import gives it;
 *  a function handed on as a value could be called with anything. */
const following = new Set<ts.ParameterDeclaration>();
function argumentsOf(param: ts.ParameterDeclaration, depth: number): string[] {
  const fn = param.parent;
  const at = fn.parameters.indexOf(param);
  const name = ts.isFunctionDeclaration(fn)
    ? fn.name
    : ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name)
      ? fn.parent.name
      : undefined;
  if (!name || param.dotDotDotToken || !ts.isIdentifier(param.name)) {
    return refuse(param, 'is a parameter of no named function');
  }
  if (refsTo(param.name).some(assigned)) return refuse(param, 'is assigned past its arguments');
  // A function that hands the key to itself adds no key; followed once, not once per call.
  if (following.has(param)) return [];
  following.add(param);
  // Each overload's own name declares; it calls nothing.
  const declares = (id: ts.Identifier) =>
    (ts.isFunctionDeclaration(id.parent) || ts.isVariableDeclaration(id.parent)) &&
    id.parent.name === id;
  return refsTo(name)
    .filter((id) => !declares(id))
    .flatMap((id) => {
      if (ts.isImportSpecifier(id.parent) || ts.isExportSpecifier(id.parent)) return [];
      const call = calleeOf(id);
      if (!call) return refuse(id, `hands \`${name.text}\` on, so its key cannot be followed`);
      const arg = call.arguments[at];
      return arg ? keys(arg, depth + 1) : refuse(call, 'passes no key');
    });
}

/** `for (const [from, to] of RENAMES)`: `to` is each row's place in a `const` array of arrays. */
function placesOf(el: ts.BindingElement, id: ts.Identifier, depth: number): string[] {
  const at = el.parent.elements.indexOf(el);
  const list = el.parent.parent.parent;
  const loop = list.parent;
  if (!ts.isForOfStatement(loop)) return refuse(id, 'is destructured outside a `for…of`');
  if (!(ts.getCombinedNodeFlags(list) & ts.NodeFlags.Const)) {
    return refuse(id, 'is a `let` row place, which the loop body can reassign');
  }
  const over = unwrap(loop.expression);
  const decl = ts.isIdentifier(over) ? declOf(over) : undefined;
  const rows =
    decl &&
    ts.isVariableDeclaration(decl) &&
    ts.getCombinedNodeFlags(decl) & ts.NodeFlags.Const &&
    decl.initializer &&
    unwrap(decl.initializer);
  if (!rows || !ts.isArrayLiteralExpression(rows) || !ts.isIdentifier(over)) {
    return refuse(id, 'is destructured from what the guard cannot read');
  }
  // Read anywhere but its loops, the array could gain a row the guard never sees.
  const elsewhere = refsTo(over).filter(
    (r) => r !== decl.name && !(ts.isForOfStatement(r.parent) && r.parent.expression === r),
  );
  const [past] = elsewhere;
  if (past) return refuse(past, 'is read past the loop, so its rows can change');
  return rows.elements.flatMap((row) => {
    const r = unwrap(row);
    return ts.isArrayLiteralExpression(r) && r.elements[at]
      ? keys(r.elements[at], depth + 1)
      : refuse(row, 'is no row the guard can read');
  });
}

type Kind = 'setItem' | 'persist' | 'ScrollRestoration';
interface Site {
  kind: Kind;
  at: string;
  keys: string[];
}

/** React Router's own key when `storageKey` is not given (`SCROLL_RESTORATION_STORAGE_KEY`). */
const ROUTER_SCROLL_KEY = 'react-router-scroll-positions';
/** The packages whose writes the guard reads by a named import: any other way in is refused. */
const PACKAGES = new Set(['zustand/middleware', 'react-router', 'react-router-dom']);
const READS = new Set(['getItem', 'setItem', 'removeItem']);
/** Storage the guard reads no key of, and React Router's transitions store
 *  (`remix-router-transitions`): any use of one is a kind it does not know. */
const UNREAD = new Set([
  'indexedDB',
  'caches',
  'cookieStore',
  'openDatabase',
  'cookie',
  'viewTransition',
  // React Router's hook behind `ScrollRestoration`, which takes its key unseen.
  'UNSAFE_useScrollRestoration',
  // zustand's runtime rename of a persisted store's key.
  'setOptions',
]);

/** A reference to the storage objects that is no `getItem`/`setItem`/`removeItem` call on them,
 *  allowed by function and only typed to those three, so what it hands out writes by `setItem`. */
const HANDS_OUT: [file: string, site: string, returns: string, area: string][] = [
  [
    'src/auth/app.ts',
    'tabStorage',
    "Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined",
    // The notice says its hand-offs last until the tab closes.
    'sessionStorage',
  ],
];
const handedOut: string[] = [];

/** The text a node names a member or a global by: an identifier, or a string that indexes one
 *  (`x['setItem']`). A string in a type names nothing. */
const nameOf = (n: ts.Node): string | undefined =>
  ts.isIdentifier(n)
    ? n.text
    : ts.isStringLiteralLike(n) &&
        ((ts.isElementAccessExpression(n.parent) && n.parent.argumentExpression === n) ||
          (ts.isPropertyAssignment(n.parent) && n.parent.name === n))
      ? n.text
      : undefined;

/** The expression a name stands for: its member access, or the name itself. */
const refOf = (n: ts.Node): ts.Node =>
  (ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) ||
  (ts.isElementAccessExpression(n.parent) && n.parent.argumentExpression === n)
    ? n.parent
    : n;

/** The method a call reads off `ref` — `ref.getItem(…)`, `ref['setItem'](…)` — or none. */
function methodCalled(ref: ts.Node): string | undefined {
  const use = ref.parent;
  const member =
    ts.isPropertyAccessExpression(use) && use.expression === ref
      ? use.name.text
      : ts.isElementAccessExpression(use) &&
          use.expression === ref &&
          ts.isStringLiteralLike(use.argumentExpression)
        ? use.argumentExpression.text
        : undefined;
  return member && ts.isCallExpression(use.parent) && use.parent.expression === use
    ? member
    : undefined;
}

const SITES: Site[] = [];
const site = (kind: Kind, at: ts.Node, found: string[]) =>
  SITES.push({ kind, at: where(at), keys: found });

every((n) => {
  if (
    (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) &&
    n.moduleSpecifier &&
    ts.isStringLiteral(n.moduleSpecifier) &&
    PACKAGES.has(n.moduleSpecifier.text)
  ) {
    const clause = ts.isImportDeclaration(n) ? n.importClause : undefined;
    if (ts.isExportDeclaration(n)) refuse(n, 're-exports a package the guard reads by import');
    else if (
      clause?.name ||
      (clause?.namedBindings && ts.isNamespaceImport(clause.namedBindings))
    ) {
      refuse(n, 'imports a package the guard reads by name, whole');
    }
  }
  // What a dynamic import binds, the checker cannot tie to the module's functions.
  if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
    refuse(n, 'loads a module the guard cannot follow');
  }

  const name = nameOf(n);
  if (name === undefined) return;
  const ref = refOf(n);
  if (name === 'setItem') {
    const call = ref.parent;
    if (ref !== n && ts.isCallExpression(call) && call.expression === ref) {
      site(
        'setItem',
        call,
        call.arguments[0] ? keys(call.arguments[0]) : refuse(call, 'passes no key'),
      );
    } else {
      refuse(n, 'is a `setItem` the guard does not see called');
    }
  }
  if (UNREAD.has(name)) refuse(n, 'is storage the guard does not read');
  if (name === 'localStorage' || name === 'sessionStorage') {
    if (READS.has(methodCalled(ref) ?? '')) return;
    const file = n.getSourceFile().fileName.slice(1);
    if (HANDS_OUT.some(([f, fn, , area]) => f === file && fn === owner(n) && area === name)) {
      handedOut.push(`${file} ${owner(n)}`);
    } else {
      refuse(n, 'is a use of storage the guard does not read');
    }
  }
  if (!ts.isIdentifier(n) || ts.isImportSpecifier(n.parent)) return;
  const imported = importOf(n);
  if (!imported || !PACKAGES.has(imported.from)) return;
  if (imported.name === 'persist') {
    const call = calleeOf(n);
    if (!call || call.expression !== n) {
      refuse(n, 'is a `persist` the guard does not see called');
      return;
    }
    const options = call.arguments[1] && unwrap(call.arguments[1]);
    const props = options && ts.isObjectLiteralExpression(options) ? options.properties : undefined;
    const given = props?.find(
      (p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && p.name.getText() === 'name',
    );
    site(
      'persist',
      call,
      given && !props?.some(ts.isSpreadAssignment)
        ? keys(given.initializer)
        : refuse(call, 'names its storage nowhere the guard reads'),
    );
  }
  if (imported.name === 'ScrollRestoration') {
    const element = n.parent;
    if (
      !(ts.isJsxSelfClosingElement(element) || ts.isJsxOpeningElement(element)) ||
      element.tagName !== n
    ) {
      refuse(n, 'is a `ScrollRestoration` the guard does not see drawn');
      return;
    }
    const props = element.attributes.properties;
    const given = props.find(
      (p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === 'storageKey',
    );
    const value =
      given?.initializer && ts.isJsxExpression(given.initializer)
        ? given.initializer.expression
        : given?.initializer;
    site(
      'ScrollRestoration',
      element,
      props.some(ts.isJsxSpreadAttribute)
        ? refuse(element, 'spreads props the guard cannot read')
        : !given
          ? [ROUTER_SCROLL_KEY]
          : value
            ? keys(value)
            : refuse(given, 'gives no key'),
    );
  }
});

/** Every name `/privacy` lists, read off `ENTRIES` the same way: a row naming two joins them. */
function listed(): string[] {
  const sf = FILES.find((f) => f.fileName === '/src/screens/privacy/Privacy.tsx');
  let rows: ts.ArrayLiteralExpression | undefined;
  sf?.forEachChild(function down(n) {
    if (ts.isVariableDeclaration(n) && n.name.getText() === 'ENTRIES' && n.initializer) {
      const init = unwrap(n.initializer);
      if (ts.isArrayLiteralExpression(init)) rows = init;
    }
    n.forEachChild(down);
  });
  return (rows?.elements ?? []).flatMap((row) => {
    const r = unwrap(row);
    if (!ts.isArrayLiteralExpression(r) || !r.elements[0]) return refuse(row, 'is no row');
    const name = unwrap(r.elements[0]);
    // Cognito's row: named in the copy, on another host.
    if (ts.isIdentifier(name) && name.text === 'undefined') return [];
    return keys(name).flatMap((k) => k.split(', '));
  });
}
const LISTED = listed();

describe('the privacy notice lists every key the app writes to browser storage', () => {
  it('reads each kind of write site, so an empty pass cannot look green', () => {
    const kinds: Kind[] = ['setItem', 'persist', 'ScrollRestoration'];
    expect(kinds.filter((k) => !SITES.some((s) => s.kind === k))).toEqual([]);
    expect(SITES.length).toBeGreaterThanOrEqual(8);
    expect(LISTED).toContain('quirenote-settings');
  });

  it('meets no write site it cannot read', () => {
    expect(refused).toEqual([]);
  });

  it('hands out storage only where its list says, each once', () => {
    expect(handedOut).toEqual(HANDS_OUT.map(([file, site]) => `${file} ${site}`));
  });

  // Typed to the three methods, an index write on what it hands out does not compile.
  it('types what it hands out to getItem, setItem and removeItem alone', () => {
    const typed = HANDS_OUT.map(([file, site]) => {
      const fn = FILES.find((f) => f.fileName === `/${file}`)?.statements.find(
        (s): s is ts.FunctionDeclaration => ts.isFunctionDeclaration(s) && s.name?.text === site,
      );
      return fn?.type?.getText();
    });
    expect(typed).toEqual(HANDS_OUT.map(([, , returns]) => returns));
  });

  it('writes no key the notice does not name', () => {
    const unnamed = SITES.flatMap((s) =>
      s.keys.filter((k) => !LISTED.includes(k)).map((k) => `${k} (${s.at})`),
    );
    expect(unnamed).toEqual([]);
  });
});
