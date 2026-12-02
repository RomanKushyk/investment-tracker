// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { toast } from 'sonner';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppToaster } from './app/AppToaster';
import { holdSheet } from './components/ui/sheet-open';

// A TOAST TAKES ITS OWN PRESSES, EVEN UNDER A MODAL.
// The toaster turns pointer events back on, so every MODAL dialog that closes on an outside press
// must not count a press on a toast as one — a popover is not modal, and a toast press always
// reached it. And WHERE it stands (notices-and-toasts.md § Placement): clear of the dock below md,
// and at the top while a sheet is open, where it covers none of the sheet's controls.
const here = dirname(fileURLToPath(import.meta.url));
/** Comments cut, so a sentence about a prop cannot answer for the prop. The canonical reader,
 *  copied whole as the house idiom has it (`ts-reader-census.test.ts`). */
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

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sources(full));
    else if (/\.tsx$/.test(entry) && !/\.test\.tsx$/.test(entry)) out.push(full);
  }
  return out;
}

describe('a press on a toast', () => {
  // AN ALERT DIALOG IS EXEMPT: it never closes on an outside press, so there is nothing to keep.
  // Scanned under EVERY NAME the `radix-ui` Dialog is imported as, and the sites are named, so a
  // new dialog or a new alias fails here until it is looked at.
  it('closes no modal dialog that an outside press would close', () => {
    const tags = sources(here).flatMap((file) => {
      const src = stripTs(readFileSync(file, 'utf8'), file);
      const aliases = [...src.matchAll(/import \{([^}]*)\} from 'radix-ui'/g)]
        .flatMap((m) => m[1]!.split(','))
        .map((name) => name.trim())
        .filter((name) => /^Dialog\b/.test(name))
        .map((name) => name.split(/\s+as\s+/)[1] ?? name);
      return aliases.flatMap((alias) =>
        [...src.matchAll(new RegExp(`<${alias}\\.Content\\b[\\s\\S]*?>`, 'g'))].map((m) => ({
          file: relative(here, file).split(sep).join('/'),
          tag: m[0],
        })),
      );
    });
    expect(
      tags.map(({ file }) => file).sort(),
      'a modal dialog appeared or vanished — guard it, then name it here',
    ).toEqual(['app/Sidebar.tsx', 'components/ui/DatePicker.tsx', 'components/ui/Dialog.tsx']);
    // A spread after the guard could hand the prop back to whatever the caller passes.
    const unguarded = tags
      .filter(({ tag }) => !/onInteractOutside=\{keepOpenForToasts\}(?![\s\S]*\{\.\.\.)/.test(tag))
      .map(({ file }) => file);
    expect(unguarded, 'a modal dialog closes when a toast above it is pressed').toEqual([]);
  });

  it('reaches the toast, which names its close button in the language on screen', () => {
    const toaster = read('app/AppToaster.tsx');
    expect(toaster, 'a toast under a modal lets its presses fall through').toMatch(
      /style=\{\{ pointerEvents: 'auto' \}\}/,
    );
    expect(toaster, "the close button takes sonner's English name").toMatch(
      /closeButtonAriaLabel: t\.toast\.close/,
    );
  });
});

// A getter, since `useIsDesktop` keeps the first list it gets.
let wide = true;
vi.stubGlobal('matchMedia', (query: string) => ({
  get matches() {
    return query.includes('min-width') ? wide : false;
  },
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  act(() => toast.dismiss());
  act(() => vi.runOnlyPendingTimers());
  cleanup();
  vi.useRealTimers();
  wide = true;
});

function raise(...children: ReturnType<typeof createElement>[]) {
  const view = render(createElement('div', null, createElement(AppToaster), ...children));
  act(() => void toast('Saved'));
  act(() => vi.advanceTimersByTime(0));
  return view;
}
/** A sheet as Radix draws it: its Content carries the state it is in. */
const sheet = (state: 'open' | 'closed') =>
  createElement('div', { ref: holdSheet, 'data-state': state });
const list = () => document.querySelector<HTMLElement>('[data-sonner-toaster]')!;
const offset = (name: string) => list().style.getPropertyValue(name);
const shown = () =>
  [...document.querySelectorAll('[data-sonner-toast]')].filter(
    (el) => el.getAttribute('data-removed') !== 'true',
  ).length;

const DOCK = 'calc(var(--dock-h, 0px) + 12px)';
const BAR = 'calc(var(--keyboard-inset, 0px) + var(--action-bar-h, 0px) + 12px)';
const TOP = 'max(12px, env(safe-area-inset-top))';

describe('at md and up a toast stands at the bottom right', () => {
  it('is 356 wide, 24 from the right and the bottom', () => {
    raise();
    expect(list().dataset.yPosition).toBe('bottom');
    expect(list().dataset.xPosition).toBe('right');
    expect(offset('--width')).toBe('356px');
    expect(offset('--offset-right')).toBe('24px');
    expect(offset('--offset-bottom')).toMatch(/^max\(24px, /);
  });

  it('stays there while a dialog is open, which is no sheet at this width', () => {
    raise(sheet('open'));
    expect(list().dataset.yPosition).toBe('bottom');
  });
});

describe('below md a toast clears the dock', () => {
  it('stands 12 above the dock, or the keyboard and the action bar where they are higher', () => {
    wide = false;
    raise();
    for (const name of ['--offset-bottom', '--mobile-offset-bottom']) {
      expect(offset(name), `${name} does not clear the dock`).toContain(DOCK);
      expect(offset(name), `${name} lost the keyboard and the action bar`).toContain(BAR);
    }
  });

  it('takes 12 a side between sonner’s 600 and the app’s md, as it does below 600', () => {
    wide = false;
    raise();
    expect(list().className).toMatch(/(^| )max-md:!left-3( |$)/);
    expect(list().className).toMatch(/(^| )max-md:!right-3( |$)/);
    expect(list().className).toMatch(/(^| )max-md:!w-auto( |$)/);
    const item = document.querySelector('[data-sonner-toast]')!;
    expect(item.className).toMatch(/(^| )max-md:!w-full( |$)/);
  });

  it('is told the dock’s band while the dock is up, and forgets it after', () => {
    const dock = read('app/Dock.tsx');
    expect(dock, 'the dock no longer publishes its band').toMatch(/setProperty\('--dock-h'/);
    // Its layout height and resolved bottom, never its box, which the rise and the scroll-away
    // translate.
    expect(dock, 'the band is not measured to the screen’s edge').toMatch(
      /el\.offsetHeight \+ \(parseFloat\(getComputedStyle\(el\)\.bottom\) \|\| 0\)/,
    );
    expect(dock, 'a dock that left would keep lifting every toast').toMatch(
      /removeProperty\('--dock-h'\)/,
    );
  });
});

describe('below md a toast rises to the top while a sheet is open', () => {
  it('moves a standing toast to the top, 12 from the edges, and back when the sheet closes', () => {
    wide = false;
    const view = raise();
    expect(list().dataset.yPosition).toBe('bottom');

    view.rerender(createElement('div', null, createElement(AppToaster), sheet('open')));
    expect(list().dataset.yPosition, 'the toast stayed under the sheet').toBe('top');
    expect(shown(), 'the standing toast was lost on the way up').toBe(1);
    expect(offset('--offset-top')).toBe(TOP);
    expect(offset('--mobile-offset-top')).toBe(TOP);

    view.rerender(createElement('div', null, createElement(AppToaster)));
    expect(list().dataset.yPosition, 'the toast stayed at the top after the sheet').toBe('bottom');
    expect(shown()).toBe(1);
  });

  // Radix keeps a closing sheet mounted through its exit, and a save-and-close raises its toast in
  // that same handler: counted until it unmounts, the toast would enter at the top, then again below.
  it('lets go of the top the moment the sheet starts to close, not when it has left', async () => {
    wide = false;
    const view = render(createElement('div', null, createElement(AppToaster), sheet('open')));
    view.rerender(createElement('div', null, createElement(AppToaster), sheet('closed')));
    await act(async () => {
      await Promise.resolve();
    });
    act(() => void toast('Saved'));
    act(() => vi.advanceTimersByTime(0));
    expect(list().dataset.yPosition, 'a closing sheet still holds the top').toBe('bottom');
  });

  it('counts every sheet: «Ще», a dialog, a centred alert and the date picker', () => {
    const sites = {
      'app/Sidebar.tsx': 1,
      'components/ui/Dialog.tsx': 2,
      'components/ui/DatePicker.tsx': 1,
    };
    for (const [file, count] of Object.entries(sites)) {
      const held = read(file).match(/\bholdSheet\b/g) ?? [];
      // One import, then the uses.
      expect(held.length - 1, `${file} has a sheet the toaster does not know of`).toBe(count);
    }
    expect(read('components/ui/Dialog.tsx'), 'a top-anchored panel is no sheet').toMatch(
      /ref=\{anchor === 'centre' \? holdSheet : undefined\}/,
    );
  });
});
