// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { __unstable__loadDesignSystem } from '@tailwindcss/node';
import { act, cleanup, render } from '@testing-library/react';
import { toast } from 'sonner';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { stripCss } from './__fixtures__/palette';
import { AppToaster } from './app/AppToaster';
import { BELL_GLYPH } from './app/toast-glyphs';
import { TAP_44 } from './components/ui/tap-target';

// THE TOAST'S GLYPH AND ITS ONE ACTION (notices-and-toasts.md § Signed, controls-and-overlays.md
// A3): each kind carries its own glyph shape at 18 / 2, and the action is the B4 knob at 28 / r7.
// The toaster reads the breakpoint; desktop is the width these cases hold at.
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: query.includes('min-width'),
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
const here = dirname(fileURLToPath(import.meta.url));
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
const read = (rel: string) => stripTs(readFileSync(join(here, rel), 'utf8'), rel);

/** The stylesheet's design system, built once for the file. */
let built: ReturnType<typeof __unstable__loadDesignSystem> | undefined;
const designSystem = () =>
  (built ??= __unstable__loadDesignSystem(
    stripCss(readFileSync(join(here, 'index.css'), 'utf8'), 'index.css'),
    { base: here },
  ));

afterEach(() => {
  act(() => toast.dismiss());
  cleanup();
});

/** Raises one toast on the app's own toaster and returns its element. */
async function raise(show: () => void, type: string): Promise<HTMLElement> {
  render(<AppToaster />);
  // Sonner adds a toast on the next task, never in the call.
  await act(async () => {
    show();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const el = document.querySelector<HTMLElement>(`[data-sonner-toast][data-type="${type}"]`);
  expect(el, `no ${type} toast was drawn`).not.toBeNull();
  return el!;
}

const glyphOf = (el: HTMLElement) => {
  const svg = el.querySelector('[data-icon] svg');
  expect(svg, 'the toast draws no glyph').not.toBeNull();
  return svg!;
};

describe('each kind of toast shows its glyph at 18 / 2', () => {
  it.each([
    ['success', () => toast.success('Saved'), 'lucide-circle-check', 'text-ink'],
    ['error', () => toast.error('Failed'), 'lucide-circle-alert', 'text-neg'],
    ['info', () => toast.info('Note'), 'lucide-info', 'text-ink'],
  ] as const)('%s', async (type, show, shape, tone) => {
    const svg = glyphOf(await raise(show, type));
    expect(svg.classList.contains(shape), `the ${type} glyph is not ${shape}`).toBe(true);
    expect(svg.classList.contains(tone), `the ${type} glyph is not in ${tone}`).toBe(true);
    expect(svg.getAttribute('width')).toBe('18');
    expect(svg.getAttribute('height')).toBe('18');
    expect(svg.getAttribute('stroke-width')).toBe('2');
  });

  it('gives the app-open reminder toast the bell, in ink', async () => {
    const svg = glyphOf(await raise(() => toast.info('Reminder', { icon: BELL_GLYPH }), 'info'));
    expect(svg.classList.contains('lucide-bell')).toBe(true);
    expect(svg.classList.contains('text-ink')).toBe(true);
    expect([svg.getAttribute('width'), svg.getAttribute('stroke-width')]).toEqual(['18', '2']);
    expect(read('hooks/useReminders.ts'), 'the reminder toast lost its bell').toMatch(
      /toast\.info\(text, \{ icon: BELL_GLYPH \}\)/,
    );
  });
});

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sources(full));
    else if (/\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

// An untyped toast has no slot in sonner's `icons`, so it would draw no glyph at all: a neutral
// toast is `toast.info`, and the kinds the spec does not sign are not raised.
// THE ONE EXCEPTION is `toast-over-sheet.ts`, which raises nothing: its two `toast.message` calls
// update a standing toast by id, which keeps that toast's own type and so its glyph, and the options
// it holds are the action to give back, not one raised (`toaster-press.test.ts` pins both).
// `toast-time-left.ts` is the other: its one call hands a standing toast the time it had left.
const UPDATES = 'app/toast-over-sheet.ts';
const TIME_LEFT = 'app/toast-time-left.ts';
describe('no toast is raised without a signed glyph', () => {
  it('raises no bare, message, warning, loading, custom or promise toast', () => {
    const bare = sources(here).flatMap((file) => {
      const rel = relative(here, file).split(sep).join('/');
      const src = read(rel);
      if (!/from 'sonner'/.test(src)) return [];
      return [
        ...src.matchAll(
          /(?<![.\w])toast(?:\.(?:message|warning|loading|custom|promise))?\s*(?:<[^>]*>)?\(/g,
        ),
      ].map((m) => `${rel}: ${m[0]}`);
    });
    expect(bare, 'a toast was raised bare, or the updates by id changed').toEqual([
      `${UPDATES}: toast.message(`,
      `${UPDATES}: toast.message(`,
      `${TIME_LEFT}: toast.message(`,
    ]);
  });

  // An actionable toast is not time-based (A3): every options object raised with an action stays.
  it('raises every toast that carries an action with duration Infinity', () => {
    const timed: string[] = [];
    let actionable = 0;
    for (const file of sources(here)) {
      const rel = relative(here, file).split(sep).join('/');
      if (rel === UPDATES) continue;
      const src = read(rel);
      if (!/from 'sonner'/.test(src)) continue;
      const sf = ts.createSourceFile(rel, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visit = (n: ts.Node): void => {
        if (ts.isObjectLiteralExpression(n)) {
          const named = (name: string) =>
            n.properties.find(
              (p): p is ts.PropertyAssignment =>
                ts.isPropertyAssignment(p) && p.name.getText(sf) === name,
            );
          if (named('action')) {
            actionable++;
            if (named('duration')?.initializer.getText(sf) !== 'Infinity')
              timed.push(`${rel}: ${n.getText(sf).slice(0, 60)}`);
          }
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(actionable, 'no actionable toast found, so the check reads nothing').toBeGreaterThan(0);
    expect(timed).toEqual([]);
  });

  // Sonner merges a raise under a known id onto that toast's last fields, so a toast that stood over a
  // sheet (`toast-over-sheet.ts`) hands its patched timer, close and action to the next raise of its
  // id: every raise under a fixed id starts from the keys that patch leaves, before it states its own.
  // `useSignOut` counts its id up with each failure, so no raise of it merges onto another.
  const CALLS = new Set(['error', 'success', 'info']);
  const PATCHED = new Set(['duration', 'closeButton', 'action', 'cancel']);
  const COUNTED_IDS = new Set(['hooks/useSignOut.ts']);
  it('raises every toast under a fixed id from the keys the over-sheet patch leaves', () => {
    const unstarted: string[] = [];
    let fixed = 0;
    for (const file of sources(here)) {
      const rel = relative(here, file).split(sep).join('/');
      if (rel === UPDATES || COUNTED_IDS.has(rel)) continue;
      const src = read(rel);
      if (!/from 'sonner'/.test(src)) continue;
      const sf = ts.createSourceFile(rel, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visit = (n: ts.Node): void => {
        const options =
          ts.isCallExpression(n) &&
          ts.isPropertyAccessExpression(n.expression) &&
          n.expression.expression.getText(sf) === 'toast' &&
          CALLS.has(n.expression.name.text)
            ? n.arguments[1]
            : undefined;
        if (
          options !== undefined &&
          ts.isObjectLiteralExpression(options) &&
          options.properties.some((p) => ts.isPropertyAssignment(p) && p.name.getText(sf) === 'id')
        ) {
          fixed++;
          const props = options.properties;
          const start = props.findIndex(
            (p) => ts.isSpreadAssignment(p) && p.expression.getText(sf) === 'UNPATCHED_TOAST',
          );
          // Before every other spread and every key it clears, or it would clear what they state.
          const after = props.findIndex(
            (p, i) =>
              i !== start &&
              (ts.isSpreadAssignment(p) ||
                (p.name !== undefined && PATCHED.has(p.name.getText(sf)))),
          );
          if (start === -1 || (after !== -1 && after < start))
            unstarted.push(`${rel}: ${options.getText(sf).slice(0, 60)}`);
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(fixed, 'no toast under a fixed id found, so the check reads nothing').toBeGreaterThan(0);
    expect(unstarted).toEqual([]);
  });

  it('reads every spelling it forbids', () => {
    const forbidden =
      /(?<![.\w])toast(?:\.(?:message|warning|loading|custom|promise))?\s*(?:<[^>]*>)?\(/;
    for (const call of ['toast(t)', 'toast.message(t)', 'toast.warning(t)', 'toast.loading(t)'])
      expect(call, call).toMatch(forbidden);
    for (const call of ['toast.info(t)', 'toast.error(t)', 'toast.success(t)', 'toast.dismiss(id)'])
      expect(call, call).not.toMatch(forbidden);
    expect('t.importing.toast.success(n)').not.toMatch(forbidden);
  });
});

// A3: the action is a 28 px r7 B4 knob, 12 / 600 `ink`, in both themes from the tokens, with the
// app's focus ring over sonner's `outline: 0`. A cancel, should one be raised, wears the same.
describe("the toast's buttons are the B4 knob", () => {
  const KNOB = [
    '!glass-button',
    'hover:!bg-glass-button-hover',
    '!text-ink',
    '!h-7',
    '!rounded-[7px]',
    '!px-2.5',
    '!text-small',
    '!font-semibold',
    '!whitespace-nowrap',
    '!border-0',
    '!m-0',
    'focus-visible:!outline-2',
    'focus-visible:!outline-offset-2',
    'focus-visible:!outline-focus',
    '!cursor-default',
    ...TAP_44.split(' '),
  ];

  const buttons = async () => {
    const el = await raise(
      () =>
        toast.error('Failed', {
          action: { label: 'Use', onClick: () => {} },
          cancel: { label: 'Keep', onClick: () => {} },
        }),
      'error',
    );
    const action = el.querySelector<HTMLElement>('[data-action]');
    const cancel = el.querySelector<HTMLElement>('[data-cancel]');
    expect(action && cancel, 'the toast drew no action or no cancel').toBeTruthy();
    return { action: [...action!.classList], cancel: [...cancel!.classList] };
  };

  it('dresses the action and the cancel alike, as the knob', async () => {
    const { action, cancel } = await buttons();
    expect(action).toEqual(expect.arrayContaining(KNOB));
    expect(cancel).toEqual(expect.arrayContaining(KNOB));
  });

  // The toast's glass beats sonner's unlayered fill only as an important utility, and so must the
  // opaque `card` it falls back to without blur or under reduced transparency.
  it('builds the toast glass important, its two fallbacks included', async () => {
    const ds = await designSystem();
    const [glass] = ds.candidatesToCss(['!glass']);
    for (const at of [
      '@supports not (backdrop-filter: blur(1px))',
      '@media (prefers-reduced-transparency: reduce)',
    ]) {
      const block = glass!.slice(glass!.indexOf(at));
      expect(block, at).toMatch(/^[^}]*background-color: var\(--color-card\) !important;/);
    }
  });

  it('paints every class from a theme token, never a literal colour', async () => {
    const { action } = await buttons();
    const ds = await designSystem();
    const rules = ds.candidatesToCss(action);
    const unknown = action.filter((_, i) => !rules[i]);
    expect(unknown, 'a class that builds nothing').toEqual([]);
    const all = rules.join('\n');
    expect(all).not.toMatch(/(?:color|background(?:-color)?|outline-color)\s*:\s*(?:#|rgb)/);
    expect(all).toMatch(/var\(--color-ink\)/);
    expect(all).toMatch(/var\(--color-focus\)/);
  });
});
