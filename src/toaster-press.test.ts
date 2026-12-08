// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { toast } from 'sonner';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { stripCss } from './__fixtures__/palette';
import { AppToaster } from './app/AppToaster';
import { UNPATCHED_TOAST } from './app/toast-over-sheet';
import { holdSheet } from './components/ui/sheet-open';
import { en, uk } from './i18n/messages';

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
    // Its layout height and the inset as live CSS, never a resolved `bottom`, which an inset change
    // leaves stale; never its box, which the rise and the scroll-away translate.
    expect(
      dock,
      'the band carries a resolved bottom, which an inset change leaves stale',
    ).not.toMatch(/getComputedStyle\(el\)\.bottom/);
    expect(dock, 'the band is not its height plus the live inset').toMatch(
      /setProperty\('--dock-h', `calc\(\$\{el\.offsetHeight\}px \+ var\(--dock-bottom\)\)`\)/,
    );
    expect(dock, 'the dock and the toaster read different insets').toMatch(
      /\[--sheet-bottom:var\(--dock-bottom\)\]/,
    );
    const css = stripCss(readFileSync(join(here, 'index.css'), 'utf8'), 'index.css');
    expect(css, 'the dock’s offset is not live CSS on the root').toMatch(
      /:root \{[^}]*--dock-bottom: calc\(12px \+ env\(safe-area-inset-bottom\)\);/,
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

// A MOVED TOAST KEEPS ITS TIME. Sonner keys its list by position, so a move remounts every toast and
// restarts its 4 s from the start; the toaster hands each the time it had left. A success, which
// keeps its 4 s over a sheet, so these stand whatever a sheet does to the other kinds.
describe('below md a moved toast keeps the time it had left', () => {
  const frame = (...children: ReturnType<typeof createElement>[]) =>
    createElement('div', null, createElement(AppToaster), ...children);
  const ran = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  /** Raised, and sonner's own `setTimeout(0)` publishes landed. */
  function stand(make: () => unknown = () => toast.success('Saved')) {
    wide = false;
    const view = render(frame());
    act(() => void make());
    ran(0);
    return {
      view,
      open() {
        view.rerender(frame(sheet('open')));
        ran(0);
      },
      close() {
        view.rerender(frame());
        ran(0);
      },
    };
  }

  afterEach(() => vi.restoreAllMocks());

  describe('hidden page', () => {
    let hidden = false;
    beforeEach(() => {
      hidden = false;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    });
    afterEach(() => {
      delete (document as { hidden?: boolean }).hidden;
    });
    const show = (to: boolean) =>
      act(() => {
        hidden = to;
        document.dispatchEvent(new Event('visibilitychange'));
      });

    it('pauses while the page is hidden, and the move hands on what is left', () => {
      const { open } = stand();
      ran(1000);
      show(true);
      ran(10000);
      expect(shown(), 'it timed out on a hidden page').toBe(1);
      show(false);
      ran(1000);
      open();
      // 1000 before the pause and 1000 after it: 2000 left at the move.
      ran(1750);
      expect(shown(), 'the move restarted its 4 s, or the pause was lost').toBe(1);
      ran(500);
      expect(shown(), 'it kept more than the time it had left').toBe(0);
    });
  });

  it('leaves 4 s after it was raised when a sheet opens 3 s in', () => {
    const { open } = stand();
    ran(3000);
    open();
    ran(750);
    expect(shown()).toBe(1);
    ran(500);
    expect(shown(), 'the move restarted its 4 s').toBe(0);
  });

  it('leaves at its 4 s after moving to the top and back', () => {
    const { open, close } = stand();
    ran(1000);
    open();
    ran(1000);
    close();
    ran(1750);
    expect(shown()).toBe(1);
    ran(500);
    expect(shown(), 'a move restarted its 4 s').toBe(0);
  });

  it('holds a toast with no timer through both moves', () => {
    const { open, close } = stand(() => toast('Held', { duration: Infinity }));
    ran(1000);
    open();
    ran(1000);
    close();
    ran(20000);
    expect(shown(), 'a move gave an untimed toast a timer').toBe(1);
  });

  it('pauses while hovered, and the move hands on what is left', async () => {
    const { open } = stand();
    ran(1000);
    // The pause is read from the list, in a mutation observer's microtask.
    await act(async () => {
      fireEvent.mouseMove(list());
      await Promise.resolve();
    });
    ran(5000);
    expect(shown(), 'it timed out under the pointer').toBe(1);
    await act(async () => {
      fireEvent.mouseLeave(list());
      await Promise.resolve();
    });
    ran(1000);
    open();
    // 1000 before the pause and 1000 after it: 2000 left at the move.
    ran(1750);
    expect(shown(), 'the move restarted its 4 s, or the pause was lost').toBe(1);
    ran(500);
    expect(shown(), 'it kept more than the time it had left').toBe(0);
  });

  // The sheet's patch writes no timer first, and undoes a timer written after it on its next
  // pass, so the toast alone cannot tell a hand-off that was refused from one that was repaired.
  it('hands no time to a toast held over a sheet', () => {
    const { open } = stand(() => toast.error('E'));
    ran(1000);
    const update = vi.spyOn(toast, 'message');
    open();
    ran(8000);
    expect(shown(), 'a held toast was given a timer by the move').toBe(1);
    expect(document.querySelector('[data-close-button]'), 'a held toast shows a close').toBeNull();
    const timers = update.mock.calls.map(([, data]) => data?.duration);
    expect(
      timers.filter((duration) => duration !== Infinity),
      'a timer was written to a toast the sheet holds',
    ).toEqual([]);
    expect(timers.length, 'the sheet no longer patches the toast it holds').toBeGreaterThan(0);
  });
});

// WAVE 36: A TOAST OVER AN OPEN SHEET (notices-and-toasts.md § Wave 36). Below md every toast shows
// its whole sentence with no control, and only a success without an action times out; when the last
// sheet closes the ones still standing get their close and their action and stay until used.
describe('below md a toast over an open sheet (wave 36)', () => {
  const SENTENCE = en.sync.staleWrite;
  const noop = () => {};
  /** Sonner adds a toast, then applies the patch, in separate `setTimeout(0)` tasks, and a timer set
   *  inside a fake tick lands a millisecond on: a few milliseconds a pass, not none. */
  function settle() {
    for (let pass = 0; pass < 3; pass++) act(() => vi.advanceTimersByTime(5));
  }
  const withSheet = () => createElement('div', null, createElement(AppToaster), sheet('open'));
  const withoutSheet = () => createElement('div', null, createElement(AppToaster));
  /** What `useSignOut` raises (`src/hooks/useSignOut.ts`). */
  const signOutFailed = () =>
    toast.error(SENTENCE, { id: 'sign-out-failed', duration: Infinity, closeButton: true });
  /** What `useQuoteFetch` raises when it holds an answer to offer (`useQuoteFetch.ts`). */
  const fetchFailed = (onClick: () => void = noop) =>
    toast.error('fetch failed', {
      id: 'quote-fetch-failed',
      ...UNPATCHED_TOAST,
      duration: Infinity,
      closeButton: true,
      action: { label: 'Use values', onClick },
    });
  const standing = (title: string) =>
    [...document.querySelectorAll('[data-sonner-toast]')].filter(
      (el) =>
        el.getAttribute('data-removed') !== 'true' &&
        el.querySelector('[data-title]')?.textContent === title,
    ).length;
  const closeButton = () => document.querySelector<HTMLElement>('[data-close-button]');
  const action = () => document.querySelector<HTMLElement>('[data-action]');

  beforeEach(() => {
    wide = false;
  });

  describe('shows no control and the whole sentence', () => {
    it('on the sign-out failure: no close button, the sentence in full, no clamp', () => {
      render(withSheet());
      act(() => void signOutFailed());
      settle();
      expect(closeButton(), 'the close is under the sheet’s focus trap').toBeNull();
      expect(document.querySelector('[data-title]')!.textContent).toBe(SENTENCE);
      const item = document.querySelector('[data-sonner-toast]')!;
      // The update by id keeps the toast's own type, so its glyph.
      expect(item.getAttribute('data-type'), 'the update turned the error into another kind').toBe(
        'error',
      );
      expect(
        item.querySelector('[data-icon] svg'),
        'the update took the glyph away',
      ).not.toBeNull();
      expect(item.className).not.toMatch(/line-clamp/);
      expect(document.querySelector('[data-title]')!.className).not.toMatch(/line-clamp/);
    });

    it('on the quote-fetch failure: no close button and no action', () => {
      render(withSheet());
      act(() => void fetchFailed());
      settle();
      expect(standing('fetch failed')).toBe(1);
      expect(closeButton(), 'a close over the sheet').toBeNull();
      expect(action(), 'an action over the sheet').toBeNull();
      expect(document.querySelector('[data-button]'), 'a button over the sheet').toBeNull();
    });

    it('on a toast already standing when the sheet opens', () => {
      const view = render(withoutSheet());
      act(() => void fetchFailed());
      settle();
      expect(closeButton(), 'the toast had no close before the sheet').not.toBeNull();
      expect(action(), 'the toast had no action before the sheet').not.toBeNull();

      view.rerender(withSheet());
      settle();
      expect(closeButton(), 'a close appeared under the sheet').toBeNull();
      expect(action(), 'an action appeared under the sheet').toBeNull();
      expect(standing('fetch failed'), 'the toast was lost on the way up').toBe(1);
    });
  });

  // Sonner keeps every toast ever raised in its history, a dismissed one apart; a patch on one
  // that no list holds would put it back on the screen.
  it('does not bring back a toast an earlier mount left in sonner’s history', () => {
    const first = render(withoutSheet());
    act(() => void toast('Gone'));
    settle();
    first.unmount();

    render(withSheet());
    settle();
    expect(standing('Gone'), 'a toast from before came back').toBe(0);
  });

  describe('times out only a success without an action', () => {
    it('dismisses a success on its 4 s', () => {
      render(withSheet());
      act(() => void toast.success('Saved'));
      settle();
      expect(standing('Saved')).toBe(1);
      act(() => vi.advanceTimersByTime(4000 + 500));
      expect(standing('Saved'), 'a success outlived its 4 s').toBe(0);
    });

    const stays: [string, () => void][] = [
      ['an error', () => void toast.error('E')],
      ['an info', () => void toast.info('I')],
      ['a neutral toast', () => void toast('N')],
      [
        'a success with an action',
        () => void toast.success('S', { action: { label: 'Undo', onClick: noop } }),
      ],
    ];
    it.each(stays)('keeps %s past its 4 s', (_name, raiseIt) => {
      render(withSheet());
      act(raiseIt);
      settle();
      act(() => vi.advanceTimersByTime(8000));
      expect(shown(), 'the toast timed out under the sheet').toBe(1);
    });
  });

  describe('hands the toast its close and its action when the last sheet closes', () => {
    it('stands above the dock with its close, and stays until closed', () => {
      const view = render(withSheet());
      act(() => void fetchFailed());
      settle();
      expect(closeButton(), 'a close over the sheet').toBeNull();

      view.rerender(withoutSheet());
      settle();
      expect(list().dataset.yPosition).toBe('bottom');
      const close = closeButton();
      expect(close, 'the close did not come back').not.toBeNull();
      expect([en.toast.close, uk.toast.close]).toContain(close!.getAttribute('aria-label'));
      expect(action(), 'the action did not come back').not.toBeNull();
      act(() => vi.advanceTimersByTime(20000));
      expect(shown(), 'the toast timed out above the dock').toBe(1);

      fireEvent.click(close!);
      act(() => vi.advanceTimersByTime(1000));
      expect(shown()).toBe(0);
    });

    it('stands until its action is used, and the action is its own', () => {
      const onClick = vi.fn();
      const view = render(withSheet());
      act(() => void fetchFailed(onClick));
      settle();
      expect(action(), 'an action over the sheet').toBeNull();
      view.rerender(withoutSheet());
      settle();
      act(() => vi.advanceTimersByTime(20000));
      expect(shown()).toBe(1);

      fireEvent.click(action()!);
      expect(onClick).toHaveBeenCalledTimes(1);
      act(() => vi.advanceTimersByTime(1000));
      expect(shown()).toBe(0);
    });

    it('gives an error raised over the sheet a close, and no timer', () => {
      const view = render(withSheet());
      act(() => void toast.error('E'));
      settle();
      expect(closeButton()).toBeNull();

      view.rerender(withoutSheet());
      settle();
      expect(closeButton(), 'the error has no close above the dock').not.toBeNull();
      act(() => vi.advanceTimersByTime(20000));
      expect(shown(), 'the error timed out above the dock').toBe(1);
    });
  });

  // Sonner keeps a toast's last fields for good and merges a raise under a known id onto them, so
  // what the patch wrote (no timer, a close, the action it handed back) is the next raise's own.
  describe('raised again under its id, after it stood over a sheet, is raised anew', () => {
    /** What `useWrite` raises on a stale tag (`src/hooks/queries.ts`). */
    const staleWrite = () => toast.error(SENTENCE, { id: 'stale-write', ...UNPATCHED_TOAST });
    /** What `useQuoteFetch` raises when it holds no answer to offer. */
    const nothingToOffer = () =>
      toast.error('fetch failed', { id: 'quote-fetch-failed', ...UNPATCHED_TOAST });
    /** Out of the list, not only on its way: a toast still marked for removal would take a raise
     *  under its id with it, and hide what the raise inherited. */
    const left = () => {
      for (let pass = 0; pass < 3; pass++) act(() => vi.advanceTimersByTime(500));
      expect(document.querySelectorAll('[data-sonner-toast]').length, 'the toast stayed').toBe(0);
    };
    const closeOver = () => {
      fireEvent.click(closeButton()!);
      left();
    };
    const times = (why: string) => {
      expect(closeButton(), `${why}: a close it never had`).toBeNull();
      expect(action(), `${why}: an action it never had`).toBeNull();
      act(() => vi.advanceTimersByTime(4000 + 500));
      expect(shown(), `${why}: no timer`).toBe(0);
    };

    it('times out and has no close, after the hand-off and a press of its close', () => {
      const view = render(withSheet());
      act(() => void staleWrite());
      settle();
      view.rerender(withoutSheet());
      settle();
      closeOver();

      act(() => void staleWrite());
      settle();
      times('after the hand-off');
    });

    it('times out and has no close, after it was swiped away over the sheet', () => {
      const view = render(withSheet());
      act(() => void staleWrite());
      settle();
      act(() => void toast.dismiss('stale-write'));
      left();
      view.rerender(withoutSheet());
      settle();

      act(() => void staleWrite());
      settle();
      times('after the swipe');
    });

    it('offers nothing after it offered an answer that was handed back', () => {
      const view = render(withSheet());
      act(() => void fetchFailed());
      settle();
      view.rerender(withoutSheet());
      settle();
      closeOver();

      act(() => void nothingToOffer());
      settle();
      times('with no answer held');
    });

    it('has no cancel after one was handed back', () => {
      const cancelable = (cancel?: { label: string; onClick: () => void }) =>
        toast.error('E', { id: 'cancelable', ...UNPATCHED_TOAST, ...(cancel ? { cancel } : {}) });
      const view = render(withSheet());
      act(() => void cancelable({ label: 'No', onClick: noop }));
      settle();
      view.rerender(withoutSheet());
      settle();
      expect(
        document.querySelector('[data-cancel]'),
        'the cancel did not come back',
      ).not.toBeNull();
      closeOver();

      act(() => void cancelable());
      settle();
      expect(document.querySelector('[data-cancel]'), 'a cancel it never had').toBeNull();
    });
  });

  describe('tells the sheets where its foot is', () => {
    const root = () => document.documentElement.style;
    let foot = 0;
    beforeEach(() => {
      foot = 100;
      const real = HTMLElement.prototype.getBoundingClientRect;
      // jsdom lays nothing out: a toast's foot is what the test says it is.
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.hasAttribute('data-sonner-toast')
          ? ({ top: foot - 40, bottom: foot, height: 40 } as DOMRect)
          : real.call(this);
      });
    });
    afterEach(() => {
      vi.restoreAllMocks();
      root().removeProperty('--toast-foot');
      root().removeProperty('--toast-return');
    });
    const frames = (count = 2) => act(() => vi.advanceTimersByTime(16 * count));

    it('is the lowest visible foot + 12, up at once and back over 220 ms', () => {
      render(withSheet());
      act(() => void toast('A', { id: 'a' }));
      settle();
      frames();
      expect(root().getPropertyValue('--toast-foot')).toBe('112px');
      expect(root().getPropertyValue('--toast-return'), 'it rises over time').toBe('0ms');

      foot = 150;
      frames();
      expect(root().getPropertyValue('--toast-foot'), 'it did not follow the foot').toBe('162px');
      expect(root().getPropertyValue('--toast-return')).toBe('0ms');

      act(() => void toast.dismiss('a'));
      act(() => vi.advanceTimersByTime(100));
      frames();
      expect(root().getPropertyValue('--toast-foot'), 'it held a toast that left').toBe('0px');
      expect(root().getPropertyValue('--toast-return'), 'its return is instant').toBe('220ms');
    });

    it('is 0 where no toast stands, and is not written once the sheet has closed', () => {
      const view = render(withSheet());
      frames();
      expect(root().getPropertyValue('--toast-foot')).toBe('0px');

      act(() => void toast('A'));
      settle();
      frames();
      expect(root().getPropertyValue('--toast-foot')).toBe('112px');

      view.rerender(withoutSheet());
      settle();
      foot = 300;
      frames();
      expect(root().getPropertyValue('--toast-foot'), 'it follows a toast with no sheet').toBe(
        '112px',
      );
    });
  });

  describe('lets every sheet’s cap give way to it', () => {
    it('reads it in «Ще» and in the dialogs, and moves it between the 68 floor and the foot', () => {
      for (const file of ['app/Sidebar.tsx', 'components/ui/Dialog.tsx'])
        expect(read(file), `${file} does not cap its top by the toast's clearance`).toMatch(
          /max-h-\[calc\(100dvh-var\(--toast-clear\)-var\(--sheet-bottom\)\)\]/,
        );
      const css = stripCss(readFileSync(join(here, 'index.css'), 'utf8'), 'index.css');
      // Registered, so it interpolates; and ending on the floor, so the whole return is seen.
      expect(css, 'an unregistered property changes in one jump').toMatch(
        /@property --toast-clear \{[^}]*syntax: '<length>';[^}]*inherits: true;[^}]*initial-value: 68px;/,
      );
      expect(css, 'the clearance lost its 68 floor').toMatch(
        /--toast-clear: max\(68px, var\(--toast-foot, 0px\)\);/,
      );
      expect(css, 'the root does not transition it').toMatch(
        /transition: --toast-clear var\(--toast-return, 0ms\) var\(--ease-soft\);/,
      );
    });
  });

  describe('changes nothing where no sheet is up', () => {
    const actionable = () => toast.error('E', { action: { label: 'A', onClick: noop } });

    it('below md with no sheet: its action, no close, and its 4 s', () => {
      render(withoutSheet());
      act(() => void actionable());
      settle();
      expect(action()).not.toBeNull();
      expect(closeButton()).toBeNull();
      act(() => vi.advanceTimersByTime(4000 + 500));
      expect(shown()).toBe(0);
    });

    it('at md and up with a sheet open: its action, no close, its 4 s, at the bottom', () => {
      wide = true;
      render(withSheet());
      act(() => void actionable());
      settle();
      expect(list().dataset.yPosition).toBe('bottom');
      expect(action()).not.toBeNull();
      expect(closeButton()).toBeNull();
      act(() => vi.advanceTimersByTime(4000 + 500));
      expect(shown()).toBe(0);
    });
  });
});
