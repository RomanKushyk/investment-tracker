import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { __unstable__loadDesignSystem, compile } from '@tailwindcss/node';
import ts from 'typescript';
import { beforeAll, describe, expect, it } from 'vitest';

import { stripCss } from './__fixtures__/palette';
import { REPO, skipped } from './repo-root';

// EVERY CONSTRAINED BOX SCROLLS THROUGH `Scroller` (Scrolling): a box that scrolls on its own overflow
// shows the platform's bar, which cuts a rounded panel's corner and takes layout width on one OS only.
// Each class, and the stylesheet, is judged by the CSS Tailwind writes, so every spelling is read.
// TRUST BOUNDARY: classes, the built stylesheet and the text of string and template literals under
// `src` are read, with the inline styles written by a property, an assignment or `setProperty`; an
// overflow assembled at run time from other values, and the inline style a third-party primitive
// injects from `node_modules`, are not.

const CSS = stripCss(readFileSync(join(REPO, 'src/index.css'), 'utf8'), 'index.css');
// A box scrolls on `auto`, `scroll` or `overlay`; a custom property can carry one out of sight, so an
// overflow read through one fails too. `text-overflow` and `overflow-wrap` are not the property.
const SCROLLS =
  /(?<![\w-])overflow(?:-[xy]|-block|-inline)?\s*:\s*[^;}]*?(\b(?:auto|scroll|overlay)\b|var\()/i;
const NAME = /^overflow(?:-?(?:x|y|block|inline))?$/i;
const VALUE = /\b(?:auto|scroll|overlay)\b/i;

// A box that must scroll on its own overflow, with the reason; each entry is spent by a hit, or it fails.
const EXEMPT: [file: string, word: string, reason: string][] = [];

const scriptKind = (name: string) => (/x$/.test(name) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

const walk = (dir: string): string[] =>
  readdirSync(join(REPO, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return skipped(e.name) || e.name === '__fixtures__' ? [] : walk(rel);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [rel] : [];
  });

/** A source file, parsed; one that does not parse throws rather than being half read. */
function parse(rel: string) {
  const sf = ts.createSourceFile(
    rel,
    readFileSync(join(REPO, rel), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    scriptKind(rel),
  );
  // Not in the public typings; typescript-estree reads the same field and throws on it too.
  const [error] = (sf as unknown as { parseDiagnostics: ts.Diagnostic[] }).parseDiagnostics;
  if (error)
    throw new Error(
      `${rel} does not parse: ${ts.flattenDiagnosticMessageText(error.messageText, ' ')}`,
    );
  return sf;
}

/** The name a property, an access or a computed key spells. */
const nameOf = (n: ts.Node): string =>
  ts.isPropertyAccessExpression(n)
    ? n.name.text
    : ts.isElementAccessExpression(n)
      ? nameOf(n.argumentExpression)
      : ts.isComputedPropertyName(n)
        ? nameOf(n.expression)
        : ts.isIdentifier(n) || ts.isStringLiteralLike(n)
          ? n.text
          : '';

/** Whether a string anywhere under `root`, in either branch of a ternary too, names a scrolling value. */
function holdsScroll(root: ts.Node) {
  let found = false;
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteralLike(n) && VALUE.test(n.text)) found = true;
    ts.forEachChild(n, visit);
  };
  visit(root);
  return found;
}

/** Every whitespace-separated word of every string and template part, so a comment is not one, and
 *  every piece of code that sets a scrolling overflow inline: a property or an assignment named for
 *  one, a `setProperty` of one, or any string whose text holds one as CSS (`cssText`, `style`). */
function scan(root: ts.Node) {
  const words: string[] = [];
  const inline: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n))
      words.push(...n.text.split(/\s+/).filter(Boolean));
    // A template's literal parts joined, each substitution standing as a blank.
    const text = ts.isStringLiteralLike(n)
      ? n.text
      : ts.isTemplateExpression(n)
        ? [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(' ')
        : undefined;
    if (
      (text !== undefined && SCROLLS.test(text)) ||
      (ts.isPropertyAssignment(n) && NAME.test(nameOf(n.name)) && holdsScroll(n.initializer)) ||
      (ts.isBinaryExpression(n) &&
        n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        NAME.test(nameOf(n.left)) &&
        holdsScroll(n.right)) ||
      (ts.isCallExpression(n) &&
        nameOf(n.expression) === 'setProperty' &&
        n.arguments.length > 1 &&
        NAME.test(nameOf(n.arguments[0])) &&
        holdsScroll(n.arguments[1]))
    )
      inline.push(n.getText());
    ts.forEachChild(n, visit);
  };
  visit(root);
  return { words, inline };
}

let DS: Awaited<ReturnType<typeof __unstable__loadDesignSystem>>;
/** Each distinct word's CSS, in one call for the lot; a word that is not a class has none. */
const cssOf = (words: string[]) => {
  const unique = [...new Set(words)];
  const css = DS.candidatesToCss(unique);
  return new Map(unique.map((w, i) => [w, css[i] ?? '']));
};
const scrolls = (word: string) => SCROLLS.test(DS.candidatesToCss([word])[0] ?? '');
const build = async (css: string) =>
  stripCss(
    (await compile(css, { base: join(REPO, 'src'), onDependency: () => {} })).build([]),
    'the built stylesheet',
  );

beforeAll(async () => {
  DS = await __unstable__loadDesignSystem(CSS, { base: join(REPO, 'src') });
});

describe('a box scrolls through Scroller', () => {
  it('reads every spelling of a scrolling overflow, and nothing else', () => {
    for (const word of [
      'overflow-auto',
      'overflow-scroll',
      'overflow-y-auto',
      'overflow-x-scroll',
      'md:overflow-y-auto',
      '[overflow:auto]',
      '[overflow-y:scroll]',
      '[overflow-y:var(--o)]',
    ])
      expect(scrolls(word), word).toBe(true);
    for (const word of [
      'overflow-hidden',
      'overflow-clip',
      'overflow-visible',
      'overflow-y-hidden',
      'overscroll-contain',
      'scroll-smooth',
      'snap-y',
      'truncate',
    ])
      expect(scrolls(word), word).toBe(false);
    const inline = (code: string) =>
      scan(ts.createSourceFile('a.tsx', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX))
        .inline;
    for (const code of [
      `const s = { overflowY: 'auto' };`,
      `el.style.overflow = 'scroll';`,
      `el.style.setProperty('overflow-y', 'auto');`,
      `el.style.cssText = 'color: red; overflow: auto';`,
      `const s = { overflow: open ? 'hidden' : 'auto' };`,
    ])
      expect(inline(code), code).toHaveLength(1);
    for (const code of [`const s = { overflowY: undefined };`, `const s = { overflow: 'hidden' };`])
      expect(inline(code), code).toEqual([]);
  });

  it('lets no box under src scroll on its own overflow outside Scroller.tsx', () => {
    const files = walk('src').map((rel) => ({ rel, ...scan(parse(rel)) }));
    const css = cssOf(files.flatMap((f) => f.words));
    const found = files.flatMap(({ rel, words, inline }) => [
      ...new Set([
        ...words.filter((w) => SCROLLS.test(css.get(w)!)).map((w) => `${rel}: ${w}`),
        ...inline.map((s) => `${rel}: ${s}`),
      ]),
    ]);
    const exempt = EXEMPT.map(([file, word]) => `${file}: ${word}`);
    expect(
      found.filter((hit) => !exempt.includes(hit)),
      'a box scrolls on its own overflow: give it a Scroller',
    ).toEqual([]);
    expect(
      exempt.filter((hit) => !found.includes(hit)),
      'an EXEMPT entry matches no box',
    ).toEqual([]);
  });

  // Built, so an `@apply` and nesting are read as they render.
  it('scrolls nothing in the stylesheet', async () => {
    expect(SCROLLS.test(await build(CSS))).toBe(false);
    expect(await build(`${CSS}\n@layer base { .probe { @apply overflow-y-auto; } }`)).toMatch(
      SCROLLS,
    );
  });
});
