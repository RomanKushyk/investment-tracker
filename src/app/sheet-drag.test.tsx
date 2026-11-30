// @vitest-environment jsdom
// The «Ще» sheet's drag down to close, through the real router and shells below md: the release
// rule (a quarter of the height or 0.4 px/ms, vaul's), where a drag may start, and the taps it
// must leave alone (mobile-bar-and-sheet.md § Implementation amendment: the drag).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, ME_EMAIL, ME_USER_ID, type FakeApi } from '../__fixtures__/fake-api';
import { NAV_TRIGGER_ID } from './nav-ids';

let api: FakeApi;
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
vi.stubGlobal('scrollTo', () => {});
// Below md throughout: the sheet is the mobile shell's.
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
vi.stubGlobal(
  'ResizeObserver',
  globalThis.ResizeObserver ??
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
);
afterAll(() => vi.unstubAllGlobals());

const { routes } = await import('../routes');
const { session } = await import('../auth/app');
const { useSettings } = await import('../state/settings');

// jsdom has no pointer capture: a ledger of who holds which pointer, as the browser keeps it.
const proto = HTMLElement.prototype as Partial<HTMLElement>;
const captured = new WeakMap<Element, number>();
beforeEach(async () => {
  proto.setPointerCapture = function (this: Element, id: number) {
    captured.set(this, id);
  };
  proto.releasePointerCapture = function (this: Element) {
    captured.delete(this);
  };
  proto.hasPointerCapture = function (this: Element, id: number) {
    return captured.get(this) === id;
  };
  // A touch press is captured by its target before any handler runs (Pointer Events, implicit
  // pointer capture).
  document.addEventListener('pointerdown', implicitCapture, true);
  api = fakeApi({}, { today: '2026-07-28' });
  api.claims = { sub: ME_USER_ID, email: ME_EMAIL };
  await session.respond({});
});
function implicitCapture(e: PointerEvent) {
  if (e.pointerType === 'touch') captured.set(e.target as Element, e.pointerId);
}
afterEach(() => {
  document.removeEventListener('pointerdown', implicitCapture, true);
  cleanup();
  useSettings.setState(useSettings.getInitialState(), true);
  vi.restoreAllMocks();
});

const HEIGHT = 400;

async function openSheet() {
  const client = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries: ['/settings'] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(client.isFetching()).toBe(0));
  await act(async () => void fireEvent.click(document.getElementById(NAV_TRIGGER_ID)!));
  const sheet = await waitFor(() => {
    const found = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(found).not.toBeNull();
    return found!;
  });
  // jsdom lays nothing out: the sheet's height is the one number the rule reads.
  vi.spyOn(sheet, 'getBoundingClientRect').mockReturnValue({ height: HEIGHT } as DOMRect);
  return { router, sheet };
}

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const scrim = () => document.querySelector<HTMLElement>('.bg-scrim');
const head = (sheet: HTMLElement) => sheet.querySelector('h2')!;
const viewport = (sheet: HTMLElement) =>
  sheet.querySelector<HTMLElement>('[data-radix-scroll-area-viewport]')!;

/**
 * A finger from `from` down by `dy` (up when negative) over `ms`, in three moves, on a clock the
 * hook reads. `release: false` leaves the finger down, mid-drag; `click` sends the click a browser
 * may send with the release, in its task. `on` takes the moves, where they land past the press.
 */
async function drag(
  from: Element,
  dy: number,
  ms: number,
  { release = true, pointerType = 'touch', click = false, on = from } = {},
) {
  let now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const at = (y: number) => ({
    clientX: 100,
    clientY: 300 + y,
    pointerId: 1,
    pointerType,
    isPrimary: true,
    button: 0,
    buttons: 1,
  });
  await act(async () => {
    fireEvent.pointerDown(from, at(0));
    for (const step of [1, 2, 3]) {
      now += ms / 3;
      fireEvent.pointerMove(on, at((dy * step) / 3));
    }
    if (release) fireEvent.pointerUp(on, at(dy));
    if (click) fireEvent.click(on, { detail: 1 });
  });
}

/** A tap: no move between the press and the release, then the click a browser sends. */
async function tap(on: Element) {
  const at = { clientX: 100, clientY: 300, pointerId: 1, pointerType: 'touch', isPrimary: true };
  await act(async () => {
    fireEvent.pointerDown(on, at);
    fireEvent.pointerUp(on, at);
    // A pointer's click counts 1; a keyboard's is 0.
    fireEvent.click(on, { detail: 1 });
  });
}

describe('a drag down on the «Ще» sheet', () => {
  it('closes it from the head past a quarter of its height, and focus returns to «Ще»', async () => {
    const { sheet } = await openSheet();
    await drag(head(sheet), 120, 1000);
    await waitFor(() => expect(dialog()).toBeNull());
    await waitFor(() => expect(document.activeElement?.id).toBe(NAV_TRIGGER_ID));
  });

  it('follows the finger, never above rest, and fades the scrim with the distance', async () => {
    const { sheet } = await openSheet();
    await drag(head(sheet), 100, 1000, { release: false });
    expect(sheet.style.translate).toBe('0px 100px');
    expect(scrim()?.style.opacity).toBe('0.75');
  });

  it('closes on a short fling faster than 0.4 px/ms', async () => {
    const { sheet } = await openSheet();
    await drag(head(sheet), 30, 30);
    await waitFor(() => expect(dialog()).toBeNull());
  });

  it('springs back from a short, slow drag and stays open', async () => {
    const { sheet } = await openSheet();
    await drag(head(sheet), 30, 1000);
    expect(dialog()).toBe(sheet);
    expect(sheet.style.translate).toBe('0px 0px');
    expect(scrim()?.style.opacity).toBe('');
  });

  it('stops at rest when a drag down turns back up past where it began', async () => {
    const { sheet } = await openSheet();
    const at = (clientY: number) => ({
      clientY,
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      buttons: 1,
    });
    await act(async () => {
      fireEvent.pointerDown(head(sheet), at(300));
      fireEvent.pointerMove(head(sheet), at(340));
      fireEvent.pointerMove(head(sheet), at(250));
    });
    expect(sheet.style.translate).toBe('0px 0px');
  });

  it('does not move on a drag up from rest', async () => {
    const { sheet } = await openSheet();
    await drag(head(sheet), -120, 100, { release: false });
    expect(sheet.style.translate).toBe('');
  });

  // The browser took the gesture: the drag is no release, however far it went.
  it('springs back on a pointercancel past a quarter, and stays open', async () => {
    const { sheet } = await openSheet();
    await drag(head(sheet), 200, 100, { release: false });
    await act(async () => void fireEvent.pointerCancel(head(sheet), { pointerId: 1 }));
    expect(dialog()).toBe(sheet);
    expect(sheet.style.translate).toBe('0px 0px');
  });

  it('follows the first finger alone, and a second finger lifting decides nothing', async () => {
    const { sheet } = await openSheet();
    await drag(head(sheet), 60, 1000, { release: false });
    const second = (clientY: number) => ({
      clientX: 200,
      clientY,
      pointerId: 2,
      pointerType: 'touch',
      isPrimary: false,
      buttons: 1,
    });
    await act(async () => {
      fireEvent.pointerDown(head(sheet), second(100));
      fireEvent.pointerMove(head(sheet), second(500));
      fireEvent.pointerUp(head(sheet), second(500));
    });
    expect(dialog(), 'the second finger closed the sheet').toBe(sheet);
    expect(sheet.style.translate).toBe('0px 60px');
  });

  // A press whose release the sheet never saw (an Escape mid-drag, a release outside) is over.
  it('does not move under a hovering mouse after a press it lost', async () => {
    const { sheet } = await openSheet();
    const at = (clientY: number, buttons: number) => ({
      clientY,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      buttons,
    });
    await act(async () => {
      fireEvent.pointerDown(head(sheet), at(300, 1));
      fireEvent.pointerMove(head(sheet), at(400, 0));
    });
    expect(sheet.style.translate).toBe('');
    // Lost mid-drag, the press springs the sheet back rather than leaving it down.
    await act(async () => {
      fireEvent.pointerDown(head(sheet), at(300, 1));
      fireEvent.pointerMove(head(sheet), at(380, 1));
      fireEvent.pointerMove(head(sheet), at(390, 0));
      fireEvent.pointerMove(head(sheet), at(420, 0));
    });
    expect(dialog()).toBe(sheet);
    expect(sheet.style.translate).toBe('0px 0px');
  });

  // The press decides where a drag may start, not where the pointer has wandered by the slop.
  it('drags from the head even when the pointer crosses a scrolled body', async () => {
    const { sheet } = await openSheet();
    Object.defineProperty(viewport(sheet), 'scrollTop', { value: 120, configurable: true });
    const row = sheet.querySelector('a[href="/balances"]')!;
    await drag(head(sheet), 60, 1000, { pointerType: 'mouse', on: row, release: false });
    expect(sheet.style.translate).toBe('0px 60px');
  });

  it('starts no link drag, which would cancel this one', async () => {
    const { sheet } = await openSheet();
    const row = sheet.querySelector('a[href="/balances"]')!;
    expect(fireEvent.dragStart(row), 'the link drag was let through').toBe(false);
  });

  it('is held back by text selected in the sheet, never by a selection behind it', async () => {
    const { sheet } = await openSheet();
    const behind = document.querySelector('main h1, main h2')!;
    window.getSelection()!.selectAllChildren(behind);
    await drag(head(sheet), 60, 1000, { release: false });
    expect(sheet.style.translate, 'a selection behind the sheet held it').toBe('0px 60px');
    await act(async () => void fireEvent.pointerUp(head(sheet), { pointerId: 1 }));
    window.getSelection()!.selectAllChildren(head(sheet));
    await drag(head(sheet), 60, 1000, { release: false });
    expect(sheet.style.translate, 'a selection in the sheet let it go').toBe('0px 0px');
    window.getSelection()!.removeAllRanges();
  });

  it("leaves the sheet in place when the scrollbar's thumb is pulled down", async () => {
    // The recipe `scroller.test.tsx` mounts the real bar with: an overflow, and a ResizeObserver
    // that reports at once.
    const keys = ['offsetWidth', 'offsetHeight', 'scrollWidth', 'scrollHeight'] as const;
    const saved = keys.map((k) => Object.getOwnPropertyDescriptor(HTMLElement.prototype, k));
    const sizes = { offsetWidth: 100, offsetHeight: 100, scrollWidth: 100, scrollHeight: 300 };
    for (const k of keys) {
      Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: () => sizes[k] });
    }
    const savedObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      callback: ResizeObserverCallback;
      constructor(callback: ResizeObserverCallback) {
        this.callback = callback;
      }
      observe() {
        this.callback([], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect() {}
    };
    try {
      const { sheet } = await openSheet();
      const thumb = await waitFor(() => {
        const found = viewport(sheet).parentElement!.querySelector(
          ':scope > [data-orientation="vertical"] > *',
        );
        expect(found).not.toBeNull();
        return found!;
      });
      // Radix captures the pointer on the thumb, so the moves are the thumb's.
      for (const pointerType of ['mouse', 'touch']) {
        await drag(thumb, 200, 100, { pointerType });
        expect(dialog(), pointerType).toBe(sheet);
        expect(sheet.style.translate, pointerType).toBe('');
      }
    } finally {
      keys.forEach((k, i) => {
        if (saved[i]) Object.defineProperty(HTMLElement.prototype, k, saved[i]);
        else Reflect.deleteProperty(HTMLElement.prototype, k);
      });
      globalThis.ResizeObserver = savedObserver;
    }
  });
});

describe('a drag down on the body', () => {
  it('leaves the sheet in place while the body is scrolled away from its top', async () => {
    const { sheet } = await openSheet();
    Object.defineProperty(viewport(sheet), 'scrollTop', { value: 120, configurable: true });
    const row = sheet.querySelector('a[href="/balances"]')!;
    await drag(row, 200, 100);
    expect(dialog()).toBe(sheet);
    expect(sheet.style.translate).toBe('');
  });

  it('moves the sheet once the body is at its top', async () => {
    const { sheet } = await openSheet();
    const row = sheet.querySelector('a[href="/balances"]')!;
    await drag(row, 60, 1000, { release: false });
    expect(sheet.style.translate).toBe('0px 60px');
  });
});

// Every control in the sheet still answers a tap, and a drag that starts on it fires none.
describe('the controls under a drag', () => {
  const controls = {
    'a row': (sheet: HTMLElement) => sheet.querySelector('a[href="/balances"]')!,
    'a group label': (sheet: HTMLElement) => sheet.querySelector('button[aria-expanded]')!,
    'the X': (sheet: HTMLElement) => sheet.querySelector('button[aria-label="Закрити навігацію"]')!,
    'a theme radio': (sheet: HTMLElement) =>
      sheet.querySelector('[role="radio"][aria-checked="false"]')!,
    'an account row': (sheet: HTMLElement) => sheet.querySelector('a[href="/profile"]')!,
  };
  // What each tap changes, read before and after.
  const state = (router: { state: { location: { pathname: string } } }, sheet: HTMLElement) =>
    JSON.stringify({
      path: router.state.location.pathname,
      open: dialog() !== null,
      expanded: sheet.querySelector('button[aria-expanded]')?.getAttribute('aria-expanded'),
      checked: [...sheet.querySelectorAll('[role="radio"]')].map((r) =>
        r.getAttribute('aria-checked'),
      ),
    });

  it.each(Object.entries(controls))('%s still answers a tap', async (_, find) => {
    const { router, sheet } = await openSheet();
    const before = state(router, sheet);
    await tap(find(sheet));
    expect(state(router, sheet)).not.toBe(before);
  });

  // A mouse's click where it is released, and a short touch drag's, which Chrome sends inside its
  // 15 px tap slop.
  it.each(
    Object.entries(controls).flatMap(([name, find]) =>
      ['mouse', 'touch'].map((pointerType) => [name, pointerType, find] as const),
    ),
  )('%s fires nothing under a %s drag', async (_, pointerType, find) => {
    const { router, sheet } = await openSheet();
    const before = state(router, sheet);
    await drag(find(sheet), 12, 1000, { pointerType, click: true });
    expect(state(router, sheet)).toBe(before);
  });

  // The swallow is the drag's click alone: Enter on a row after a drag still follows it.
  it('lets a keyboard click through after a drag', async () => {
    const { router, sheet } = await openSheet();
    const row = controls['a row'](sheet);
    await drag(row, 30, 1000, { pointerType: 'mouse' });
    await act(async () => void fireEvent.click(row, { detail: 0 }));
    expect(router.state.location.pathname).toBe('/balances');
  });

  // A press that never moved the sheet is a click that wandered, and keeps it.
  it('lets a mouse click through that drifted up', async () => {
    const { router, sheet } = await openSheet();
    const row = controls['a row'](sheet);
    await drag(row, -6, 200, { pointerType: 'mouse', click: true });
    expect(router.state.location.pathname).toBe('/balances');
  });

  // The drag's click comes with its release; an activation a task later is someone's tap.
  it('swallows no click a task after the release', async () => {
    const { router, sheet } = await openSheet();
    const row = controls['a row'](sheet);
    await drag(row, 30, 1000);
    await act(() => new Promise((done) => setTimeout(done)));
    await act(async () => void fireEvent.click(row, { detail: 1 }));
    expect(router.state.location.pathname).toBe('/balances');
  });
});
