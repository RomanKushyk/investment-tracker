// @vitest-environment jsdom
import { __unstable__loadDesignSystem } from '@tailwindcss/node';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StrictMode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { createBrowserRouter, Navigate, Outlet, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { stripCss } from '../__fixtures__/palette';
import { RouterProvider } from '../__fixtures__/router';
import { useEditMode } from '../hooks/useEditMode';
import { holdReloadedPlace, keepShellPlaces, keyThisEntry, SCROLL_STORE } from './scroll-store';

vi.mock('sonner', () => ({
  Toaster: () => null,
  toast: Object.assign(vi.fn(), { error: vi.fn(), dismiss: vi.fn() }),
}));

// A push while the logout loads fires `navigateerror`, then its own `navigate`, and the load lands; a
// traversal cancels it, with `navigateerror` only before any push; a Stop fires `navigateerror` alone.
const load = vi.hoisted(() => ({ pending: false, cancelled: false, pushed: false }));
// The viewport side of 768, and whoever listens for a crossing.
const shell = vi.hoisted(() => ({ desktop: false, crossing: new Set<() => void>() }));
// What `GET /me` and the relay have answered, which the dock draws by.
const who = vi.hoisted(() => ({
  role: 'user' as 'user' | 'super_admin' | undefined,
  status: 'signedIn' as 'signedIn' | 'signedOut' | 'unknown',
  pending: undefined as number | undefined,
}));

vi.mock('../auth/app', () => ({
  hasAuthEnvironment: true,
  // Sets out through the logout, minus the `location.assign` the page never makes.
  leaveThroughLogout: () => {
    load.pending = true;
    return true;
  },
  session: {
    restore: () => Promise.resolve(),
    signOut: () => Promise.resolve({ logout: 'https://auth.test/logout?client_id=c' }),
    signingOut: () => false,
  },
  useSessionStatus: () => who.status,
  useSessionSigningOut: () => false,
  useSessionUnanswered: () => false,
}));
vi.mock('../hooks/useIsDesktop', async () => {
  const { useSyncExternalStore } = await import('react');
  const subscribe = (listener: () => void) => {
    shell.crossing.add(listener);
    return () => void shell.crossing.delete(listener);
  };
  return {
    useIsDesktop: () => useSyncExternalStore(subscribe, () => shell.desktop),
    subscribeToBreakpoint: subscribe,
  };
});
vi.mock('../hooks/queries', () => ({
  useAccountRead: () => {},
  useSettingsCopy: () => {},
  useViewDayRollover: () => {},
  useViewPending: () => false,
  useRole: () => who.role,
  usePendingCount: (enabled: boolean) => (enabled ? who.pending : undefined),
  COUNT_PAGE: 100,
}));
vi.mock('../hooks/useReminders', () => ({ useReminderToast: () => {} }));
vi.mock('../components/loading/LoadingStatus', () => ({ LoadingStatus: () => null }));
vi.mock('./SidebarRail', () => ({ SidebarRail: () => null }));
vi.mock('./AppHeader', () => ({ AppHeader: () => null }));
// The header's figure, which the real `AppHeader` below reads: whole ₴ with the unit apart (K2).
vi.mock('../hooks/useCapitalCard', () => ({
  useCapitalCard: () => ({
    value: '149 016 ₴',
    parts: [
      { type: 'figure', value: '149 016' },
      { type: 'literal', value: ' ' },
      { type: 'currency', value: '₴' },
    ],
    pct: '+3,08 %',
    counter: '3 589,03 $',
    net: 3.08,
  }),
}));
// The real dock, whose «Ще» is the sheet's trigger, and the two shells' account controls, each a
// «Вийти» of `useSignOut`'s.
vi.mock('./Sidebar', async (original) => {
  const { Dialog } = await import('radix-ui');
  const { useSignOut } = await import('../hooks/useSignOut');
  function Account({ shell: name }: { shell: string }) {
    const { rows, leaving, leave } = useSignOut();
    return (
      <button type="button" data-testid={name} onClick={() => void leave()}>
        {`${rows}:${leaving ? 'busy' : 'idle'}`}
      </button>
    );
  }
  return {
    ...(await original<typeof import('./Sidebar')>()),
    Sidebar: () => <Account shell="panel" />,
    // The drag Layout hands the sheet, on its box and its scrim as the real one wears it, and the
    // focus it hands on as it closes.
    MoreSheet: ({
      drag,
      onCloseAutoFocus,
    }: Partial<Parameters<typeof import('./Sidebar').MoreSheet>[0]>) => (
      <Dialog.Portal>
        <Dialog.Overlay ref={drag?.scrim} />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={onCloseAutoFocus}
          {...drag?.sheet}
        >
          <Dialog.Title>nav</Dialog.Title>
          <Account shell="sheet" />
        </Dialog.Content>
      </Dialog.Portal>
    ),
  };
});

const { Layout } = await import('./Layout');
const { RouteChanges } = await import('./RouteChanges');
const { NAV_TRIGGER_ID } = await import('./nav-ids');
// The real header, which `Layout` above mounts as a stub.
const { AppHeader } = await vi.importActual<typeof import('./AppHeader')>('./AppHeader');
const here = dirname(fileURLToPath(import.meta.url));

const navigation = () => (globalThis as unknown as { navigation: EventTarget }).navigation;
const marked = () =>
  (history.state as { quirenoteDrawer?: boolean } | null)?.quirenoteDrawer === true;
let push: ReturnType<typeof vi.spyOn>;
let back: ReturnType<typeof vi.spyOn>;

// Over jsdom's own history, as `main.tsx` mounts it: the router's entries and the marker share one stack.
// Under `Root`'s owner of route changes, with `/outside` a signed-out page beside the shell.
function mount(page = <p>screen</p>, { strict = false } = {}) {
  // `main.tsx`'s order: the entry keyed before the router reads it, the places kept before a render.
  keyThisEntry();
  const router = createBrowserRouter([
    {
      element: (
        <RouteChanges>
          <Outlet />
        </RouteChanges>
      ),
      children: [
        { path: 'outside', element: <h1>outside</h1> },
        { element: <Layout />, children: [{ path: '*', element: page }] },
      ],
    },
  ]);
  keepShellPlaces(router);
  // `main.tsx` mounts under StrictMode, whose simulated unmount runs every effect's cleanup once.
  const tree = <RouterProvider router={router} />;
  render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  return router;
}

// jsdom traverses on a task, so `popstate` comes after the call that asked for it.
const settle = () => act(() => new Promise((done) => setTimeout(done, 20)));
const more = () => document.getElementById(NAV_TRIGGER_ID)!;
const openSheet = () => act(() => void fireEvent.click(more()));
const dock = () => screen.queryByRole('navigation', { name: 'Навігація' });
const escape = () => act(() => void fireEvent.keyDown(document.body, { key: 'Escape' }));
const signOut = (from: string) => act(() => void fireEvent.click(screen.getByTestId(from)));
const cross = async (desktop: boolean) => {
  shell.desktop = desktop;
  await act(() => shell.crossing.forEach((listener) => listener()));
};
// The user's Stop, which leaves the page here; told from a push a microtask later.
const stop = () =>
  act(async () => {
    load.pending = false;
    navigation().dispatchEvent(new Event('navigateerror'));
  });

const sameDocument = () =>
  Object.assign(new Event('navigate'), { destination: { sameDocument: true } });

beforeEach(() => {
  load.pending = false;
  load.cancelled = false;
  load.pushed = false;
  shell.desktop = false;
  who.role = 'user';
  who.status = 'signedIn';
  who.pending = undefined;
  history.replaceState(null, '', '/allocation');
  vi.stubGlobal('navigation', new EventTarget());
  // The dock measures its band for the toaster; jsdom has no observer to do it with.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const realPush = History.prototype.pushState;
  const realBack = History.prototype.back;
  push = vi.spyOn(history, 'pushState').mockImplementation(function (this: History, ...args) {
    if (load.pending) {
      load.pushed = true;
      navigation().dispatchEvent(new Event('navigateerror'));
    }
    navigation().dispatchEvent(sameDocument());
    realPush.apply(this, args);
  });
  back = vi.spyOn(history, 'back').mockImplementation(function (this: History) {
    if (load.pending) {
      load.pending = false;
      load.cancelled = true;
      if (!load.pushed) navigation().dispatchEvent(new Event('navigateerror'));
    }
    navigation().dispatchEvent(sameDocument());
    realBack.call(this);
  });
  // jsdom lays nothing out, so a scroll is its position alone, which `ScrollRestoration` reads.
  vi.spyOn(window, 'scrollTo').mockImplementation(((x: number | ScrollToOptions, y?: number) => {
    const top = typeof x === 'object' ? x.top : y;
    Object.defineProperty(window, 'scrollY', { value: top ?? window.scrollY, configurable: true });
  }) as typeof window.scrollTo);
});
afterEach(async () => {
  cleanup();
  await settle();
  Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
  // Back to a page restored from the back/forward cache ends a latch a test left set.
  dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the sheet's history", () => {
  // The hardware Back closes the sheet and stays on the route, through one entry it pushes.
  it('pushes one marker on open and spends it on close', async () => {
    mount();
    await openSheet();
    expect(marked(), 'the open pushed no marker').toBe(true);
    await escape();
    await settle();
    expect(back).toHaveBeenCalledTimes(1);
    expect(marked(), 'the close left the marker current').toBe(false);
  });

  // A drag down is the X's close: one Back spent on the marker, the route and the closed sheet kept.
  it('spends the marker on a drag-close as on the X', async () => {
    mount();
    await openSheet();
    const sheet = screen.getByRole('dialog');
    vi.spyOn(sheet, 'getBoundingClientRect').mockReturnValue({ height: 400 } as DOMRect);
    (sheet as Partial<HTMLElement>).setPointerCapture = () => {};
    const at = (clientY: number) => ({
      clientY,
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      buttons: 1,
    });
    await act(() => {
      fireEvent.pointerDown(sheet, at(100));
      fireEvent.pointerMove(sheet, at(160));
      fireEvent.pointerMove(sheet, at(260));
      fireEvent.pointerUp(sheet, at(260));
    });
    await settle();
    expect(back).toHaveBeenCalledTimes(1);
    expect(marked(), 'the drag-close left the marker current').toBe(false);
    expect(location.pathname, 'the drag-close left the route').toBe('/allocation');
    expect(screen.queryByRole('dialog'), 'the Back reopened the sheet').toBeNull();
  });

  it('spends the marker when crossing 768 with the sheet open', async () => {
    mount();
    await openSheet();
    await cross(true);
    await settle();
    expect(back).toHaveBeenCalledTimes(1);
    expect(marked()).toBe(false);
  });
});

// While the page leaves through Cognito's logout the sheet makes no history act: a traversal would
// cancel the logout, and a push would read as a Stop.
describe("the sheet while the page leaves through Cognito's logout", () => {
  it('closes without cancelling the logout', async () => {
    mount();
    await openSheet();
    await signOut('sheet');
    await escape();
    await settle();
    expect(screen.queryByTestId('sheet'), 'the sheet stayed open').toBeNull();
    expect(load.cancelled, 'closing the sheet cancelled the logout').toBe(false);
  });

  it('opens on a busy «Вийти»', async () => {
    shell.desktop = true;
    mount();
    await signOut('panel');
    await cross(false);
    await openSheet();
    expect(push, 'the open pushed while the page leaves').not.toHaveBeenCalled();
    expect(screen.getByTestId('sheet').textContent, "the sheet's «Вийти» is not busy").toBe(
      'shown:busy',
    );
  });

  it('reopens on a busy «Вийти» after closing', async () => {
    mount();
    await openSheet();
    await signOut('sheet');
    await escape();
    await settle();
    await openSheet();
    expect(screen.getByTestId('sheet').textContent).toBe('shown:busy');
    expect(load.cancelled).toBe(false);
  });

  it('crosses 768 without cancelling the logout, the panel busy', async () => {
    mount();
    await openSheet();
    await signOut('sheet');
    await cross(true);
    await settle();
    expect(load.cancelled, 'crossing 768 cancelled the logout').toBe(false);
    expect(screen.getByTestId('panel').textContent).toBe('shown:busy');
  });

  // Found still here, the sheet's marker is put back in step, so the next Back is the sheet's
  // again: closed, a marker left current would swallow it; open, a missing one would leave the route.
  it('spends a marker left current once a Stop leaves the page here', async () => {
    mount();
    await openSheet();
    await signOut('sheet');
    await escape();
    await settle();
    expect(marked(), 'the close spent the marker while the page leaves').toBe(true);
    await stop();
    await settle();
    expect(back).toHaveBeenCalledTimes(1);
    expect(marked(), 'the marker outlived the Stop').toBe(false);
    expect(load.cancelled).toBe(false);
  });

  it('pushes the marker an open sheet lacks once a Stop leaves the page here', async () => {
    shell.desktop = true;
    mount();
    await signOut('panel');
    await cross(false);
    await openSheet();
    expect(push, 'the open pushed while the page leaves').not.toHaveBeenCalled();
    await stop();
    expect(push).toHaveBeenCalledTimes(1);
    expect(marked(), 'the open sheet has no marker after the Stop').toBe(true);
  });

  // A route change leaves the pause running; when a Stop ends it, the router's entry sits on top of
  // the marker and the sheet is closed: nothing is left to put in step.
  it('keeps the pause across a route change and makes no history act when a Stop ends it', async () => {
    const router = mount();
    await openSheet();
    await signOut('sheet');
    await act(() => router.navigate('/overview'));
    await stop();
    await settle();
    expect(back, 'the route change walked back').not.toHaveBeenCalled();
    expect(marked(), 'a marker was pushed over the new route').toBe(false);
    expect(router.state.location.pathname).toBe('/overview');
  });

  // A route change ends the slot's latch, not the load: the sheet still makes no history act.
  it('closes and crosses 768 without cancelling the logout after a route change', async () => {
    const router = mount();
    await openSheet();
    await signOut('sheet');
    await act(() => router.navigate('/overview'));
    await openSheet();
    await escape();
    await settle();
    expect(load.cancelled, 'closing the sheet after a route change cancelled the logout').toBe(
      false,
    );
    await openSheet();
    await cross(true);
    await settle();
    expect(load.cancelled, 'crossing 768 after a route change cancelled the logout').toBe(false);
  });

  it('spends a marker left current when Back restores the page', async () => {
    mount();
    await openSheet();
    await signOut('sheet');
    await escape();
    await settle();
    expect(marked(), 'the close spent the marker while the page leaves').toBe(true);
    await act(() => void dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await settle();
    expect(marked(), 'the marker outlived the restore').toBe(false);
  });

  // The user's Back cancels the load and pops the marker: the page is here, and the sheet's own.
  it("takes the sheet's history back after a Back while the page leaves", async () => {
    mount();
    await openSheet();
    await signOut('sheet');
    await act(() => history.back());
    await settle();
    expect(screen.queryByTestId('sheet'), 'Back left the sheet open').toBeNull();
    push.mockClear();
    await openSheet();
    expect(push, 'the sheet stayed without its marker').toHaveBeenCalledTimes(1);
    expect(marked()).toBe(true);
  });

  // A load the page starts in place of the logout, as a reload, still takes the page: no Stop.
  // The tap REPLACED the marker; the entry it wrote is spent once a Stop finds the page here.
  it('spends the entry a tap on its own route wrote once a Stop leaves the page here', async () => {
    const router = mount();
    await openSheet();
    await signOut('sheet');
    await act(() => router.navigate('/allocation', { replace: true }));
    await settle();
    expect(back, 'the sheet walked back over the logout').not.toHaveBeenCalled();
    await stop();
    await settle();
    expect(back, 'the entry the tap wrote outlived the Stop').toHaveBeenCalledTimes(1);
  });

  it('walks back no further once a Back has left the entry a tap on its own route wrote', async () => {
    const router = mount();
    await openSheet();
    await signOut('sheet');
    await act(() => router.navigate('/allocation', { replace: true }));
    await act(() => history.back());
    await settle();
    expect(back, "the sheet walked back after the user's Back").toHaveBeenCalledTimes(1);
    expect(location.pathname).toBe('/allocation');
  });

  it('keeps the pause when another load replaces the logout', async () => {
    mount();
    await openSheet();
    await signOut('sheet');
    await escape();
    await settle();
    await act(async () => {
      navigation().dispatchEvent(new Event('navigateerror'));
      navigation().dispatchEvent(
        Object.assign(new Event('navigate'), { destination: { sameDocument: false } }),
      );
    });
    await settle();
    expect(back, 'the sheet walked back over the replacing load').not.toHaveBeenCalled();
  });
});

// The real edit guard over unsaved work, as `/allocation` mounts it.
function Editing() {
  const { pathname } = useLocation();
  const { editing, start, asking, keepEditing, discard } = useEditMode(true);
  return (
    <>
      <h1 tabIndex={-1}>{pathname}</h1>
      <p data-testid="edit">{`${pathname}:${editing ? 'editing' : 'idle'}:${asking ? 'asking' : 'quiet'}`}</p>
      <button type="button" onClick={start}>
        edit
      </button>
      <button type="button" onClick={keepEditing}>
        keep
      </button>
      <button type="button" onClick={discard}>
        discard
      </button>
    </>
  );
}

describe('the sheet over unsaved work', () => {
  let go: ReturnType<typeof vi.spyOn>;
  const press = (name: string) => act(() => void fireEvent.click(screen.getByText(name)));
  const edit = () => screen.getByTestId('edit').textContent;
  // On `/allocation` after `/portfolio`, editing, so a Back has a route to leave for.
  const arrive = async () => {
    history.replaceState(null, '', '/portfolio');
    const router = mount(<Editing />);
    await act(() => router.navigate('/allocation'));
    await press('edit');
    return router;
  };

  beforeEach(() => {
    const realGo = History.prototype.go;
    // `go(0)` reloads the document (HTML, `history.go`), which jsdom cannot: recorded, not run.
    go = vi.spyOn(history, 'go').mockImplementation(function (this: History, delta?: number) {
      if (delta) realGo.call(this, delta);
    });
  });

  it('closes by Escape without reloading the page or asking', async () => {
    await arrive();
    await openSheet();
    await escape();
    await settle();
    expect(go, 'the close reloaded the page').not.toHaveBeenCalled();
    expect(edit()).toBe('/allocation:editing:quiet');
    expect(marked(), 'the close left the marker current').toBe(false);
  });

  it('closes by Back without reloading the page or asking', async () => {
    await arrive();
    await openSheet();
    await act(() => history.back());
    await settle();
    expect(go, 'the close reloaded the page').not.toHaveBeenCalled();
    expect(edit()).toBe('/allocation:editing:quiet');
    expect(screen.queryByTestId('sheet'), 'Back left the sheet open').toBeNull();
    expect(marked()).toBe(false);
  });

  it('closes by crossing 768 without reloading the page or asking', async () => {
    await arrive();
    await openSheet();
    await cross(true);
    await settle();
    expect(go, 'the close reloaded the page').not.toHaveBeenCalled();
    expect(edit()).toBe('/allocation:editing:quiet');
    expect(marked()).toBe(false);
  });

  it('asks before a link in the open sheet leaves the route', async () => {
    const router = await arrive();
    await openSheet();
    await act(() => router.navigate('/portfolio'));
    expect(edit()).toBe('/allocation:editing:asking');
    await press('keep');
    expect(edit()).toBe('/allocation:editing:quiet');
    await act(() => router.navigate('/portfolio'));
    await press('discard');
    await settle();
    expect(edit()).toBe('/portfolio:idle:quiet');
  });

  it('asks before Back leaves the route with the sheet closed', async () => {
    await arrive();
    await act(() => history.back());
    await settle();
    expect(edit()).toBe('/allocation:editing:asking');
    await press('keep');
    await settle();
    expect(edit()).toBe('/allocation:editing:quiet');
    expect(location.pathname).toBe('/allocation');
  });

  // A sheet link to the route on screen REPLACES the marker (NavLink's same-path default).
  it('closes on a tap on its own route and spends the entry the tap wrote', async () => {
    const router = await arrive();
    await press('discard');
    await openSheet();
    await act(() => router.navigate('/allocation', { replace: true }));
    await settle();
    expect(screen.queryByTestId('sheet'), 'the tap left the sheet open').toBeNull();
    expect(back, 'the entry the tap wrote stayed on the stack').toHaveBeenCalledTimes(1);
    await press('edit');
    await act(() => history.back());
    await settle();
    expect(
      go.mock.calls.filter(([delta]: unknown[]) => !delta),
      'Back reloaded the page',
    ).toEqual([]);
    expect(edit()).toBe('/allocation:editing:asking');
  });

  it('asks before a tap on its own route, and closes on Discard', async () => {
    const router = await arrive();
    await openSheet();
    await act(() => router.navigate('/allocation', { replace: true }));
    expect(edit()).toBe('/allocation:editing:asking');
    await press('discard');
    await settle();
    expect(
      go.mock.calls.filter(([delta]: unknown[]) => !delta),
      'the close reloaded the page',
    ).toEqual([]);
    expect(back, 'the entry the tap wrote stayed on the stack').toHaveBeenCalledTimes(1);
    expect(edit()).toBe('/allocation:idle:quiet');
    expect(screen.queryByTestId('sheet')).toBeNull();
  });

  // Forward lands on the entry the tap wrote: another key, the same URL, the same index.
  it('keeps the work when Forward pops to an entry of the same URL', async () => {
    const router = await arrive();
    await press('discard');
    await openSheet();
    await act(() => router.navigate('/allocation', { replace: true }));
    await settle();
    await press('edit');
    await act(() => history.forward());
    await settle();
    expect(go, 'Forward reloaded the page').not.toHaveBeenCalled();
    expect(edit()).toBe('/allocation:editing:quiet');
  });

  it('keeps the work when Back pops to an earlier entry of the same URL', async () => {
    const router = await arrive();
    await press('discard');
    await act(() => router.navigate('/allocation'));
    await press('edit');
    await act(() => history.back());
    await settle();
    expect(go).not.toHaveBeenCalled();
    expect(edit()).toBe('/allocation:editing:quiet');
  });

  // The close spent the marker, so the next Back is the route's own and the guard asks first.
  it('leaves the route on the next Back after the sheet closes, asking first', async () => {
    await arrive();
    await openSheet();
    await escape();
    await settle();
    await act(() => history.back());
    await settle();
    expect(edit()).toBe('/allocation:editing:asking');
    await press('discard');
    await settle();
    expect(edit()).toBe('/portfolio:idle:quiet');
    expect(location.pathname).toBe('/portfolio');
  });
});

// motion.md § Signed: on a route change focus moves to the new title (`preventScroll`), never left on
// `body`, and the scroll goes to the top on a push and is restored on Back. A first load moves
// neither: the browser's own load already lands the reader at the top of the document.
describe('a route change', () => {
  const title = () => screen.getByRole('heading', { level: 1 });
  const scrolled = (y: number) =>
    act(() => void Object.defineProperty(window, 'scrollY', { value: y, configurable: true }));
  // The sheet's exit, which Radix's `Presence` waits out as it does the real `animate-sheet-out`:
  // jsdom computes no animation, so the sheet's is read live off its state, as a browser's is.
  const exiting = () => {
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const style = computed(el, pseudo);
      if (el.getAttribute('role') !== 'dialog') return style;
      return new Proxy(style, {
        get: (target, key) => {
          if (key === 'animationName')
            return el.getAttribute('data-state') === 'closed' ? 'out' : 'in';
          const value: unknown = Reflect.get(target, key, target);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    });
  };
  const exited = (sheet: HTMLElement) =>
    act(
      () =>
        void sheet.dispatchEvent(
          Object.assign(new Event('animationend'), { animationName: 'out' }),
        ),
    );

  // Each route's title, as `ScreenHeader` draws it.
  function Titled() {
    const { pathname } = useLocation();
    return <h1 tabIndex={-1}>{pathname}</h1>;
  }
  // The read a screen waits on, answered when the test says.
  const read = new EventTarget();
  const answer = () => act(() => void read.dispatchEvent(new Event('answer')));
  function useAnswered() {
    const [answered, setAnswered] = useState(false);
    useEffect(() => {
      const on = () => setAnswered(true);
      read.addEventListener('answer', on);
      return () => read.removeEventListener('answer', on);
    }, []);
    return answered;
  }
  // A title that arrives after the route, as a screen whose read is still out.
  function Late() {
    const { pathname } = useLocation();
    return useAnswered() ? <h1 tabIndex={-1}>{pathname}</h1> : null;
  }
  // The placeholder's title, then the screen's, another node in the same place.
  function Swapped() {
    const { pathname } = useLocation();
    return useAnswered() ? (
      <h1 key="screen" tabIndex={-1}>
        {pathname}
      </h1>
    ) : (
      <h1 key="placeholder" tabIndex={-1} data-placeholder>
        {pathname}
      </h1>
    );
  }

  it('focuses the new title without scrolling to it, on a push and on Back', async () => {
    const router = mount(<Titled />);
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await act(() => router.navigate('/balances'));
    expect(document.activeElement, 'focus left off the title').toBe(title());
    expect(title().textContent).toBe('/balances');
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    await act(() => history.back());
    await settle();
    expect(title().textContent).toBe('/allocation');
    expect(document.activeElement, 'Back left focus off the title').toBe(title());
  });

  it('moves no focus on the first load', () => {
    mount(<Titled />);
    expect(document.activeElement).toBe(document.body);
  });

  // From the control that was pressed, which holds focus until the title arrives.
  it('focuses a title that arrives after the route', async () => {
    const router = mount(<Late />);
    await act(() => more().focus());
    await act(() => router.navigate('/balances'));
    expect(document.activeElement).toBe(more());
    await answer();
    expect(document.activeElement, 'the late title took no focus').toBe(title());
  });

  it("hands focus from the placeholder's title to the screen's, never leaving it on body", async () => {
    const router = mount(<Swapped />);
    await act(() => router.navigate('/balances'));
    expect(document.activeElement?.hasAttribute('data-placeholder')).toBe(true);
    await answer();
    expect(title().hasAttribute('data-placeholder')).toBe(false);
    expect(document.activeElement, 'the swap left focus on body').toBe(title());
  });

  // Tabbing away and back to the pressed control is a move of the person's, as any other.
  it('leaves a focus the person moved before the title arrived', async () => {
    const router = mount(<Late />);
    await act(() => more().focus());
    await act(() => router.navigate('/balances'));
    await act(() => screen.getByRole('link', { name: 'Розподіл' }).focus());
    await act(() => more().focus());
    await answer();
    expect(document.activeElement, 'the late title took focus back').toBe(more());
  });

  // A press on the page, which moves focus to `body` with no `focusin`, is the person's too.
  it('leaves the page alone after a press before the title arrived', async () => {
    const router = mount(<Late />);
    await act(() => router.navigate('/balances'));
    await act(() => void fireEvent.pointerDown(document.querySelector('main')!));
    await answer();
    expect(document.activeElement, 'the late title took focus after a press').toBe(document.body);
  });

  it('scrolls to the top on a push and restores the place on Back', async () => {
    const router = mount(<Titled />);
    await scrolled(500);
    await act(() => router.navigate('/balances'));
    expect(window.scrollY, 'a push kept the scroll').toBe(0);
    await scrolled(200);
    await act(() => history.back());
    await settle();
    expect(window.scrollY, 'Back did not restore the place').toBe(500);
    await act(() => history.forward());
    await settle();
    expect(window.scrollY, 'Forward did not restore the place').toBe(200);
  });

  // AC3: the sheet's marker is a same-URL entry, never a route change.
  it.each([
    ['Escape', escape],
    ['Back', () => act(() => history.back())],
  ])('moves neither focus nor scroll when the sheet opens and closes by %s', async (_, close) => {
    mount(<Titled />);
    await scrolled(300);
    await openSheet();
    await close();
    await settle();
    expect(window.scrollY).toBe(300);
    expect(document.activeElement, 'focus did not return to «Ще»').toBe(more());
  });

  // A sheet link to the route on screen replaces the marker and keeps the place (`preventScrollReset`,
  // which the sheet's links set there); the Back that spends that entry restores it too.
  it('keeps the place when a sheet link to the route on screen closes it', async () => {
    const router = mount(<Titled />);
    await scrolled(300);
    await openSheet();
    const seen: number[] = [];
    const scroll = window.scrollTo;
    vi.mocked(scroll).mockImplementation(((x: number | ScrollToOptions, y?: number) => {
      const top = (typeof x === 'object' ? x.top : y) ?? window.scrollY;
      seen.push(top);
      Object.defineProperty(window, 'scrollY', { value: top, configurable: true });
    }) as typeof window.scrollTo);
    await act(() => router.navigate('/allocation', { replace: true, preventScrollReset: true }));
    await settle();
    expect(back, 'the entry the tap wrote stayed on the stack').toHaveBeenCalledTimes(1);
    // Not a jump to the top and back: the Back alone would land on 300 either way.
    expect(seen, 'the tap reset the scroll on its way').not.toContain(0);
    expect(window.scrollY).toBe(300);
  });

  // Radix hands focus back to «Ще» a task after the sheet unmounts; a route change keeps it on the title.
  it('focuses the new title, not «Ще», when a sheet link leaves the route', async () => {
    exiting();
    const router = mount(<Titled />);
    await act(() => more().focus());
    await openSheet();
    const sheet = screen.getByRole('dialog');
    await act(() => router.navigate('/balances'));
    // Not before the sheet lets go: through its exit the page under it is `aria-hidden`, where a
    // focused title is not announced.
    expect(sheet.isConnected, 'the sheet left without its exit').toBe(true);
    expect(document.querySelector('main h1')).not.toBe(document.activeElement);
    await exited(sheet);
    await settle();
    expect(screen.queryByTestId('sheet')).toBeNull();
    expect(document.activeElement, 'focus went back to «Ще»').toBe(title());
  });

  it('moves neither focus nor scroll on a navigation the edit guard holds', async () => {
    history.replaceState(null, '', '/portfolio');
    const router = mount(<Editing />);
    await act(() => router.navigate('/allocation'));
    await act(() => void fireEvent.click(screen.getByText('edit')));
    const button = screen.getByText('keep');
    await act(() => button.focus());
    await scrolled(400);
    await act(() => router.navigate('/portfolio'));
    expect(screen.getByTestId('edit').textContent).toBe('/allocation:editing:asking');
    expect(document.activeElement, 'a held link moved focus').toBe(button);
    expect(window.scrollY, 'a held link moved the scroll').toBe(400);
    await act(() => void fireEvent.click(button));
    await act(() => button.focus());
    await act(() => history.back());
    await settle();
    expect(screen.getByTestId('edit').textContent).toBe('/allocation:editing:asking');
    expect(document.activeElement, 'a held Back moved focus').toBe(button);
    expect(window.scrollY, 'a held Back moved the scroll').toBe(400);
  });

  // RoleGate sends a super-admin from `/` on with a replace: still the load, which moves nothing.
  it('moves no focus on a redirect that replaces the first route', async () => {
    history.replaceState(null, '', '/');
    function Redirected() {
      const { pathname } = useLocation();
      return pathname === '/' ? <Navigate to="/admin/users" replace /> : <Titled />;
    }
    const router = mount(<Redirected />);
    await settle();
    expect(location.pathname).toBe('/admin/users');
    expect(document.activeElement, 'the redirect moved focus').toBe(document.body);
    await act(() => router.navigate('/admin/archive'));
    expect(document.activeElement, 'the push after it moved none').toBe(title());
  });

  it('focuses the title when a push from outside mounts the shell', async () => {
    history.replaceState(null, '', '/outside');
    const router = mount(<Titled />);
    await act(() => router.navigate('/balances'));
    expect(document.activeElement, 'the shell arrived with focus on body').toBe(title());
  });

  it('focuses the title on Back from a page outside the shell', async () => {
    const router = mount(<Titled />);
    await act(() => router.navigate('/outside'));
    await act(() => history.back());
    await settle();
    expect(location.pathname).toBe('/allocation');
    expect(document.activeElement, 'Back into the shell left focus on body').toBe(title());
  });

  // Sign-in reaches the shell with a replace; the person has acted, so it is no longer the load.
  // StrictMode's simulated unmount must not end the watch a mount from outside armed.
  it('focuses a late title when a push from outside mounts the shell under StrictMode', async () => {
    history.replaceState(null, '', '/outside');
    const router = mount(<Late />, { strict: true });
    await act(() => router.navigate('/balances'));
    await answer();
    expect(document.activeElement, 'the late title took no focus').toBe(title());
  });

  it('focuses the title when a replace after the person acted mounts the shell', async () => {
    history.replaceState(null, '', '/outside');
    const router = mount(<Titled />);
    // The address typed and the button pressed.
    await act(() => void fireEvent.keyDown(document.body, { key: 'a' }));
    await act(() => router.navigate('/balances', { replace: true }));
    expect(document.activeElement, 'sign-in left focus on body').toBe(title());
  });

  // A screen that puts focus somewhere on arrival, a dialog it opens included, keeps it.
  it('leaves a focus the arriving screen placed itself', async () => {
    function Placing() {
      const { pathname } = useLocation();
      return (
        <>
          <h1 tabIndex={-1}>{pathname}</h1>
          {pathname === '/balances' && (
            <button type="button" ref={(button) => button?.focus()}>
              placed
            </button>
          )}
        </>
      );
    }
    const router = mount(<Placing />);
    await act(() => router.navigate('/balances'));
    await settle();
    expect(document.activeElement?.textContent, 'the title took the placed focus').toBe('placed');
  });

  it('leaves a focus a dialog the arriving screen opened placed', async () => {
    function Asking() {
      const { pathname } = useLocation();
      return (
        <>
          <h1 tabIndex={-1}>{pathname}</h1>
          {pathname === '/balances' &&
            createPortal(
              <div role="alertdialog" aria-label="ask">
                <button type="button" ref={(button) => button?.focus()}>
                  asked
                </button>
              </div>,
              document.body,
            )}
        </>
      );
    }
    const router = mount(<Asking />);
    await act(() => router.navigate('/balances'));
    await settle();
    expect(document.activeElement?.textContent, "the title took the dialog's focus").toBe('asked');
  });

  // A second route change while the sheet still leaves keeps the hand-off: Radix's late return to
  // «Ще» must not take the newest title's focus.
  it('focuses the newest title when the route changes again as the sheet leaves', async () => {
    exiting();
    const router = mount(<Titled />);
    await act(() => more().focus());
    await openSheet();
    const sheet = screen.getByRole('dialog');
    await act(() => router.navigate('/balances'));
    await act(() => router.navigate('/yield'));
    expect(sheet.isConnected, 'the sheet left without its exit').toBe(true);
    await exited(sheet);
    await settle();
    expect(title().textContent).toBe('/yield');
    expect(document.activeElement, 'focus went back to «Ще»').toBe(title());
  });

  // The router's own places end with the `Layout` that held them, and a reload restores before the
  // screen has drawn: both are brought back once it has, never onto its blank or its placeholder.
  describe("the shell's place across its edge and a reload", () => {
    // A screen behind its read: the placeholder's busy root, then another node, the screen's.
    function Held() {
      const { pathname } = useLocation();
      return useAnswered() ? (
        <div key="screen">
          <h1 tabIndex={-1}>{pathname}</h1>
        </div>
      ) : (
        <div key="placeholder" aria-busy="true">
          {pathname}
        </div>
      );
    }
    // Where the page was asked to scroll, by either form of `scrollTo`.
    const askedFor = () =>
      (vi.mocked(window.scrollTo).mock.calls as [number | ScrollToOptions, number?][]).map(
        ([x, y]) => (typeof x === 'object' ? x.top : y),
      );
    // A reloaded entry, as `main.tsx` boots it: the key stays with the entry across the reload.
    const reloaded = (key: string) => {
      history.replaceState({ usr: null, key, idx: 0 }, '', '/transactions');
      sessionStorage.setItem(SCROLL_STORE, JSON.stringify({ [key]: 300, other: 500 }));
      keyThisEntry();
      holdReloadedPlace();
    };

    afterEach(() => sessionStorage.clear());

    it('brings the place back on Back from a signed-out page, and a push still opens at the top', async () => {
      const router = mount(<Titled />);
      await scrolled(300);
      await act(() => router.navigate('/outside'));
      // The signed-out page is shorter.
      await scrolled(0);
      await act(() => history.back());
      await settle();
      expect(title().textContent).toBe('/allocation');
      expect(window.scrollY, 'Back into the shell lost the place').toBe(300);
      await act(() => router.navigate('/outside'));
      await scrolled(150);
      await act(() => router.navigate('/balances'));
      expect(window.scrollY, 'a push into the shell kept a place').toBe(0);
    });

    it('waits for a screen behind its read, and brings the place back when it draws', async () => {
      const router = mount(<Held />);
      await answer();
      await scrolled(300);
      await act(() => router.navigate('/outside'));
      await scrolled(0);
      vi.mocked(window.scrollTo).mockClear();
      await act(() => history.back());
      await settle();
      expect(window.scrollY, 'the placeholder was scrolled to the place').toBe(0);
      expect(askedFor(), 'the place was asked for before the screen drew').not.toContain(300);
      await answer();
      expect(window.scrollY, 'the screen drew and the place stayed away').toBe(300);
    });

    it.each([
      ['a blank', Late],
      ['a placeholder', Held],
    ])("brings a reloaded entry's place back once the screen replaces %s", async (name, Screen) => {
      reloaded(`reloaded-${name}`);
      mount(<Screen />);
      expect(window.scrollY, 'the reload restored onto the blank').toBe(0);
      expect(askedFor(), 'the place was asked for before the screen drew').not.toContain(300);
      await answer();
      expect(window.scrollY, 'the reload lost the place').toBe(300);
      expect(sessionStorage.getItem(SCROLL_STORE), 'the router can still restore early').toBeNull();
    });

    it('leaves a reloaded entry that the person left before its screen drew at the top', async () => {
      reloaded('reloaded-left');
      const router = mount(<Late />);
      await act(() => router.navigate('/balances'));
      await answer();
      expect(window.scrollY, 'the reloaded place followed a push').toBe(0);
    });

    it('opens a fresh load at the top, under a key of its own', async () => {
      history.replaceState(null, '', '/transactions');
      sessionStorage.setItem(SCROLL_STORE, JSON.stringify({ default: 800 }));
      keyThisEntry();
      holdReloadedPlace();
      const router = mount(<Late />);
      await answer();
      expect(router.state.location.key, 'the load shares the key every fresh load has').not.toBe(
        'default',
      );
      expect(window.scrollY, 'a fresh load took a place').toBe(0);
    });
  });
});

// Below md the dock carries the role's screens and «Ще», the sheet's one trigger
// (mobile-bar-and-sheet.md § Signed; open-values-shell-controls.md § Signed, E1).
describe('the dock', () => {
  const tabs = () =>
    Array.from(dock()!.querySelectorAll('a, button')).map(
      (el) => el.getAttribute('aria-label') ?? el.textContent,
    );
  const placeholders = () => dock()!.querySelectorAll('[data-placeholder]').length;

  it("draws a user's four screens and «Ще», the route's own tab current", async () => {
    history.replaceState(null, '', '/overview');
    mount();
    expect(tabs()).toEqual(['Огляд', 'Розподіл', 'Дохідність', 'Атрибути', 'Ще']);
    expect(screen.getByRole('link', { name: 'Огляд' }).getAttribute('aria-current')).toBe('page');
    expect(more().hasAttribute('data-current'), '«Ще» marked on a dock route').toBe(false);
    expect(placeholders()).toBe(0);
  });

  // The current page's link is in the sheet; «Ще» says it holds it, by its look and its name, never
  // by a second `aria-current` (WAI-ARIA 1.2: one current element in a set).
  it('marks «Ще» on a route the dock does not hold', async () => {
    history.replaceState(null, '', '/balances');
    mount();
    expect(dock()!.querySelector('[aria-current]')).toBeNull();
    expect(more().hasAttribute('data-current')).toBe(true);
    expect(more().getAttribute('aria-label')).toBe('Ще, зокрема поточна сторінка');
  });

  it('carries the one `NAV_TRIGGER_ID` and opens the sheet', async () => {
    mount();
    expect(document.querySelectorAll(`#${NAV_TRIGGER_ID}`)).toHaveLength(1);
    expect(more().textContent).toBe('Ще');
    await openSheet();
    expect(screen.getByTestId('sheet')).not.toBeNull();
  });

  it("stands at a user's layout with four placeholders while `/me` is out", async () => {
    who.role = undefined;
    mount();
    expect(placeholders()).toBe(4);
    expect(dock()!.querySelectorAll('a')).toHaveLength(0);
    expect(tabs()).toEqual(['Ще']);
  });

  it('is «Ще» alone signed out', async () => {
    who.role = undefined;
    who.status = 'signedOut';
    mount();
    expect(placeholders()).toBe(0);
    expect(tabs()).toEqual(['Ще']);
  });

  it("draws the super-admin's two screens with the count, then «Ще»", async () => {
    who.role = 'super_admin';
    who.pending = 3;
    mount();
    expect(tabs()).toEqual(['Архів цін', 'Користувачі, 3', 'Ще']);
    expect(placeholders()).toBe(0);
  });

  // shell.md § Mobile: a focused control never sits under the dock (WCAG 2.4.11), so the root's
  // scroll padding is the dock's height, 6 + 48 + 6 (its glass edge is a shadow), its 12 inset,
  // and the focus ring's 2 offset + 2 outline past the control's box.
  it("pads the root's scroll by the dock's height, its inset and the ring", async () => {
    mount();
    const nav = dock()!;
    expect(nav.className.split(/\s+/)).toContain('p-1.5');
    for (const tab of nav.querySelectorAll('a, button')) {
      expect(tab.className.split(/\s+/)).toContain('h-12');
    }
    expect(nav.hasAttribute('data-dock')).toBe(true);
    const css = stripCss(readFileSync(join(here, '../index.css'), 'utf8'), 'index.css');
    const rule = /:root:has\(\[data-dock\]\)\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/scroll-padding-bottom:\s*calc\(76px \+ env\(safe-area-inset-bottom\)\)/);
  });

  it('is not drawn at 768 and up', async () => {
    shell.desktop = true;
    mount();
    expect(dock()).toBeNull();
    await cross(false);
    expect(dock()).not.toBeNull();
    await cross(true);
    expect(dock()).toBeNull();
  });
});

// mobile-bar-and-sheet.md § Implementation amendment: the dock on scroll (#804), wave 5's B3 turned
// to the bottom edge.
describe('the dock on scroll', () => {
  const innerHeight = window.innerHeight;
  const away = () => dock()!.parentElement!.hasAttribute('data-away');
  const scrollTo = (y: number) =>
    act(() => {
      Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
      dispatchEvent(new Event('scroll'));
    });
  const tab = () => screen.getByRole('link', { name: 'Розподіл' });

  beforeEach(() => {
    Object.defineProperty(window, 'innerHeight', { value: 740, configurable: true });
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      value: 3000,
      configurable: true,
    });
  });
  afterEach(() => {
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: innerHeight, configurable: true });
    delete (document.documentElement as { scrollHeight?: number }).scrollHeight;
  });

  it('leaves on a scroll down past 60 and returns on any scroll up', async () => {
    mount();
    await scrollTo(40);
    await scrollTo(400);
    expect(away(), 'still shown after scrolling down past 60').toBe(true);
    await scrollTo(399);
    expect(away(), 'still away after a scroll up').toBe(false);
  });

  it('stays within the first 60 px and at the end of the page', async () => {
    mount();
    await scrollTo(30);
    await scrollTo(60);
    expect(away(), 'away within the first 60').toBe(false);
    await scrollTo(1000);
    expect(away()).toBe(true);
    await scrollTo(3000 - 740);
    expect(away(), 'away at the end of the page').toBe(false);
    await scrollTo(1000);
    // A fractional scroll position at a DPR above 1 stops short of the whole-pixel height.
    await scrollTo(3000 - 740 - 0.5);
    expect(away(), 'away half a pixel short of the end').toBe(false);
  });

  it('returns on a route change, which may fire no scroll', async () => {
    const router = mount();
    await scrollTo(1000);
    expect(away()).toBe(true);
    await act(() => router.navigate('/yield'));
    expect(away(), 'a new screen opened with the dock away').toBe(false);
  });

  it('returns when keyboard focus lands in it, and holds while it stays', async () => {
    mount();
    await scrollTo(1000);
    expect(away()).toBe(true);
    await act(() => {
      fireEvent.keyDown(document.body, { key: 'Tab' });
      tab().focus();
    });
    expect(tab().matches(':focus-visible'), 'the probe is not keyboard focus').toBe(true);
    expect(away(), 'a Tab into the hidden dock left it away').toBe(false);
    await scrollTo(1400);
    expect(away(), 'left with keyboard focus inside').toBe(false);
  });

  // A tap focuses the tab in Chrome and the focus outlives the route change; it must not pin the dock.
  it('leaves with a tapped tab focused', async () => {
    mount();
    await act(() => {
      fireEvent.mouseDown(tab());
      tab().focus();
    });
    expect(tab().matches(':focus-visible'), 'the probe is keyboard focus').toBe(false);
    await scrollTo(1000);
    expect(away(), 'a tapped tab pinned the dock').toBe(true);
  });

  // In Chrome a key on a tapped tab makes its focus visible with no focus event, which jsdom does not
  // model; so the compiled stylesheet keeps a dock holding keyboard focus on screen, at once.
  it('moves away only while no keyboard focus is inside', async () => {
    mount();
    const css = stripCss(readFileSync(join(here, '../index.css'), 'utf8'), 'index.css');
    const ds = await __unstable__loadDesignSystem(css, { base: join(here, '..') });
    const rules = ds
      .candidatesToCss(dock()!.parentElement!.className.split(/\s+/))
      .filter((rule): rule is string => rule !== null);
    const moves = rules.filter((rule) => /(^|[\s;{])translate\s*:/.test(rule));
    expect(moves).toHaveLength(1);
    expect(moves[0]).toContain('[data-away]:not(:has(:is(:focus-visible)))');
    const still = rules.filter((rule) => /transition-property\s*:\s*none/.test(rule));
    expect(still).toHaveLength(1);
    expect(still[0]).toContain(':has(:is(:focus-visible))');
  });

  it('comes back when a key turns a tapped tab into keyboard focus', async () => {
    mount();
    await act(() => {
      fireEvent.mouseDown(tab());
      tab().focus();
    });
    await scrollTo(1000);
    expect(away()).toBe(true);
    // Chrome's flip of the tapped tab to `:focus-visible`, which jsdom does not make.
    const nav = dock()!;
    const query = nav.querySelector.bind(nav);
    vi.spyOn(nav, 'querySelector').mockImplementation((selector: string) =>
      selector === ':focus-visible' ? tab() : query(selector),
    );
    await act(() => void fireEvent.keyUp(tab(), { key: 'ArrowDown' }));
    expect(away(), 'still away once the key made the focus visible').toBe(false);
  });

  it('stays in the tab order and the accessibility tree while away', async () => {
    mount();
    await scrollTo(1000);
    expect(away()).toBe(true);
    const nav = dock()!;
    for (const el of [nav, nav.parentElement!]) {
      expect(el.hasAttribute('aria-hidden')).toBe(false);
      expect(el.hasAttribute('inert')).toBe(false);
    }
    for (const control of nav.querySelectorAll('a, button')) {
      expect(control.getAttribute('tabindex')).not.toBe('-1');
    }
  });
});

// The 360 bar (mobile-bar-and-sheet.md § Implementation amendment: the dissolved bar): wave 24's
// lockup on the left, drawn by the shared `Mark` (mark.test.ts holds it the logo's one drawing),
// and the role's side on the right. At md the collapsed header beside the rail carries no lockup.
describe('the 360 bar', () => {
  const bar = (desktop: boolean) => {
    render(<AppHeader desktop={desktop} />);
    return document.querySelector('header')!;
  };
  const plate = (header: Element) =>
    [...header.querySelectorAll('span[aria-hidden="true"]')].find((s) => s.querySelector('svg'));
  const wordmark = (header: Element) =>
    [...header.querySelectorAll('span')].find((s) => s.textContent === 'quirenote');

  it.each([['user'], ['super_admin'], [undefined]] as const)(
    'draws the 28 plate and «quirenote» in 15 / 600 for %s',
    (role) => {
      who.role = role;
      const header = bar(false);
      const mark = plate(header);
      expect(mark, 'no plate').toBeDefined();
      expect(mark!.className.split(/\s+/)).toEqual(
        expect.arrayContaining(['size-[28px]', 'rounded-[7px]', 'bg-logo-outline']),
      );
      expect(wordmark(header)?.className.split(/\s+/)).toEqual(
        expect.arrayContaining(['font-display', 'text-sub', 'text-ink']),
      );
    },
  );

  it("carries a user's capital alone, named for a screen reader", () => {
    who.role = 'user';
    const header = bar(false);
    expect(header.textContent).toBe('quirenoteЗагальний капітал: 149 016 ₴');
    expect(header.querySelector('.sr-only')?.textContent).toBe('Загальний капітал: ');
    expect(header.querySelector('.text-display-header')).not.toBeNull();
  });

  it("carries the super-admin's shield and role, and nothing while the role is unknown", () => {
    who.role = 'super_admin';
    expect(bar(false).textContent).toBe('quirenoteСуперадміністратор');
    cleanup();
    who.role = undefined;
    expect(bar(false).textContent).toBe('quirenote');
  });

  it('draws no lockup in the collapsed header at md, where the rail holds the plate', () => {
    who.role = 'super_admin';
    const header = bar(true);
    expect(plate(header)).toBeUndefined();
    expect(wordmark(header)).toBeUndefined();
    expect(header.textContent).toBe('Суперадміністратор');
  });
});

// motion.md: "The shell never moves: the sidebar, header, dock and glow stay put".
describe('the backdrop', () => {
  it('stays mounted across a route change', async () => {
    shell.desktop = true;
    const router = mount();
    await act(() => router.navigate('/overview'));
    const backdrop = document.querySelector('[data-backdrop]');
    expect(backdrop, 'the shell mounts no backdrop').not.toBeNull();
    await act(() => router.navigate('/balances'));
    expect(document.querySelector('[data-backdrop]')).toBe(backdrop);
    expect(backdrop!.isConnected).toBe(true);
  });
});
