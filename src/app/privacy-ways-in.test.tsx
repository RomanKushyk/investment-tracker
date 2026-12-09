// @vitest-environment jsdom
// `/privacy` and the ways in to it, through the real router and shells: under the signed-out card,
// on the links line in the panel and the drawer, and in the profile's «Ваші дані».
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, ME_EMAIL, ME_USER_ID, type FakeApi } from '../__fixtures__/fake-api';
import { en, uk } from '../i18n/messages';
import { NAV_TRIGGER_ID, SIDEBAR_COLLAPSE_ID } from './nav-ids';

let api: FakeApi;
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
// jsdom lays nothing out; the page scrolls itself to its top on arrival.
vi.stubGlobal('scrollTo', () => {});
const breakpoint = { desktop: true };
vi.stubGlobal('matchMedia', (query: string) => ({
  get matches() {
    return query.includes('min-width') && breakpoint.desktop;
  },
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
const { session, showAnswer } = await import('../auth/app');
const { useSettings } = await import('../state/settings');
const { settingsCopy } = await import('../lib/api');
const { WIDE_MARGIN } = await import('./SignedOutShell');
const { AppFailure } = await import('./Boundaries');

const SECTIONS = [
  'controller',
  'data',
  'purposes',
  'recipients',
  'transfers',
  'retention',
  'rights',
  'cookies',
  'changes',
];

beforeEach(async () => {
  api = fakeApi({}, { today: '2026-07-28' });
  api.claims = { sub: ME_USER_ID, email: ME_EMAIL };
  await session.respond({});
});
afterEach(() => {
  cleanup();
  breakpoint.desktop = true;
  useSettings.setState(useSettings.getInitialState(), true);
  showAnswer(undefined);
  vi.restoreAllMocks();
});

async function open(path: string) {
  const client = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(client.isFetching()).toBe(0));
  return { page: view.container, router };
}

const privacyLinks = (root: ParentNode) => [...root.querySelectorAll('a[href="/privacy"]')];
const heading = (root: ParentNode) => root.querySelector('h1')?.textContent;

/** Follows a link and reads where it landed. */
async function follow(link: Element, router: Awaited<ReturnType<typeof open>>['router']) {
  await act(async () => void fireEvent.click(link));
  return router.state.location.pathname;
}

describe('the page', () => {
  it.each([
    ['uk', uk],
    ['en', en],
  ] as const)('reads in %s, with every section the contents list names', async (language, t) => {
    useSettings.setState({ language });
    const { page } = await open('/privacy');
    expect(heading(page)).toBe(t.privacy.title);
    const contents = [...page.querySelectorAll('nav a[href^="#"]')].map((a) =>
      a.getAttribute('href'),
    );
    expect(contents).toEqual(SECTIONS.map((id) => `#${id}`));
    for (const id of SECTIONS) {
      const section = page.querySelector(`#${id}`);
      expect(section, `no section #${id}`).not.toBeNull();
      expect(section!.textContent).toContain(
        t.privacy.sections[id as keyof typeof t.privacy.sections].title,
      );
      // One level under the page's title.
      expect(section!.querySelector(':scope > h2')?.textContent).toContain(
        t.privacy.sections[id as keyof typeof t.privacy.sections].title,
      );
    }
  });

  it('is the same page signed out, with no app shell and no data request', async () => {
    const signedIn = (await open('/privacy')).page.innerHTML;
    cleanup();
    await session.signOut();
    const { page } = await open('/privacy');
    expect(page.innerHTML).toBe(signedIn);
    expect(page.querySelector('#app-sidebar')).toBeNull();
    expect(api.seen).toEqual([]);
  });

  // A language chosen here is the account's, as in the portfolio shell; signed out, there is none.
  it.each([
    ['signed in', 'in'],
    ['signed out', 'out'],
  ] as const)('%s, a language chosen on it is sent to the account or not', async (_, state) => {
    if (state === 'out') await session.signOut();
    const starts = vi.spyOn(settingsCopy, 'start');
    const { page } = await open('/privacy');
    expect(starts.mock.calls.length > 0).toBe(state === 'in');
    const english = [...page.ownerDocument.querySelectorAll('[role="radio"]')].find(
      (radio) => radio.textContent === uk.settings.language.en,
    );
    await act(async () => void fireEvent.click(english!));
    await new Promise((resolve) => setTimeout(resolve, 700));
    const sent = api.seen.filter((r) => r.method === 'PATCH' && r.path === '/me/settings');
    expect(sent.map((r) => JSON.parse(r.body) as unknown)).toEqual(
      state === 'in' ? [{ language: 'en' }] : [],
    );
  });

  it('leads back to the app with «До Quirenote»', async () => {
    const { page, router } = await open('/privacy');
    const back = [...page.querySelectorAll('a')].find((a) => a.textContent === uk.privacy.back);
    expect(back?.getAttribute('href')).toBe('/');
    expect(await follow(back!, router)).toBe('/');
  });
});

const classesOf = (el: Element) => [...el.classList];

// THE WAY BACK TO THE LIST (legal.md § Wave 37): one arrow at every width, pinned once the list is
// wholly above the window, in either scroll direction; no section carries a link of its own.
describe('the contents arrow', () => {
  const arrows = (root: ParentNode) => [...root.querySelectorAll('a[href="#contents"]')];

  it.each([
    ['uk', uk],
    ['en', en],
  ] as const)(
    'is one arrow named %s from the contents copy, with no visible text',
    async (language, t) => {
      useSettings.setState({ language });
      const { page } = await open('/privacy');
      const [arrow, ...more] = arrows(page);
      expect(more, 'more than one link back to the list').toEqual([]);
      expect(arrow?.getAttribute('aria-label')).toBe(t.privacy.contents);
      expect(arrow?.textContent).toBe('');
      expect(arrow?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
      expect(page.querySelector('#contents')?.tagName).toBe('NAV');
    },
  );

  it('closes no section with a link, and keeps a real 44 × 44 box at every width', async () => {
    const { page } = await open('/privacy');
    expect(page.querySelectorAll('section a[href="#contents"]')).toHaveLength(0);
    const [arrow] = arrows(page);
    expect(arrow!.closest('[class*="max-md:hidden"], [class~="md:hidden"]')).toBeNull();
    // A real box, not `TAP_44`'s overlay, which grows the area below md only.
    expect(classesOf(arrow!)).toContain('size-11');
    // The 36 glass face at r9 inside it.
    const face = arrow!.querySelector('.glass')!;
    expect(classesOf(face)).toEqual(expect.arrayContaining(['size-9', 'rounded-[9px]']));
  });

  it('leaves the arrow its margin from md up: R is its 24 from the window, its 36 and 16 to the card', async () => {
    expect(WIDE_MARGIN).toBe(24 + 36 + 16);
    const { page } = await open('/privacy');
    const card = page.querySelector('[data-document]')!.closest('.glass')!;
    expect(classesOf(card)).toContain('md:max-w-(--wide-card)');
    expect(page.querySelector('main')!.style.getPropertyValue('--wide-card')).toContain(
      `${2 * WIDE_MARGIN}px`,
    );
    // The arrow is no longer stood beside the card: it is outside it.
    expect(card.contains(arrows(page)[0]!)).toBe(false);
  });

  // jsdom has no `IntersectionObserver`, and the page feature-detects it; this one is driven by hand.
  describe.each([
    ['from md up', true],
    ['below md', false],
  ])('%s', (_, desktop) => {
    let live: Set<{ notify: IntersectionObserverCallback; watched: Element[] }>;
    beforeEach(() => {
      breakpoint.desktop = desktop;
      live = new Set();
      class Watcher {
        watched: Element[] = [];
        constructor(public notify: IntersectionObserverCallback) {
          live.add(this);
        }
        observe(el: Element) {
          this.watched.push(el);
        }
        unobserve() {}
        disconnect() {
          live.delete(this);
        }
      }
      Object.defineProperty(globalThis, 'IntersectionObserver', {
        value: Watcher,
        configurable: true,
      });
    });
    afterEach(() => {
      delete (globalThis as Partial<typeof globalThis>).IntersectionObserver;
    });
    const entry = (isIntersecting: boolean, top: number) =>
      ({ isIntersecting, boundingClientRect: { top } }) as IntersectionObserverEntry;

    async function arrived() {
      const { page } = await open('/privacy');
      const arrow = arrows(page)[0] as HTMLAnchorElement;
      const [watcher] = live;
      expect(watcher?.watched).toEqual([page.querySelector('#contents')]);
      const see = (isIntersecting: boolean, top: number) =>
        act(() =>
          watcher!.notify([entry(isIntersecting, top)], watcher as unknown as IntersectionObserver),
        );
      // Hidden is three things at once: out of the tab order, no pointer, invisible.
      const hidden = () => {
        const states = [
          arrow.closest('[inert]') !== null,
          arrow.classList.contains('pointer-events-none'),
          arrow.classList.contains('opacity-0'),
        ];
        expect(new Set(states).size, `inert, pointer and opacity disagree: ${states}`).toBe(1);
        return states[0];
      };
      return { page, arrow, see, hidden };
    }

    it('shows the arrow once the list is above the window, and hides it when the list is back', async () => {
      const { see, hidden } = await arrived();
      // At the top, the list is in view.
      expect(hidden()).toBe(true);
      // Scrolled down past it.
      await see(false, -10);
      expect(hidden()).toBe(false);
      // Scrolled up until it shows again.
      await see(true, 40);
      expect(hidden()).toBe(true);
      // Scrolled down past it, then up without reaching it: still above the window, still shown.
      await see(false, -10);
      await see(false, -400);
      expect(hidden()).toBe(false);
      // Not reached yet: the list is below the fold.
      await see(false, 900);
      expect(hidden()).toBe(true);
    });

    it('does not hide while it holds focus', async () => {
      const { arrow, see, hidden } = await arrived();
      await see(false, -10);
      act(() => arrow.focus());
      await see(true, 40);
      expect(hidden()).toBe(false);
      act(() => arrow.blur());
      expect(hidden()).toBe(true);
    });

    it('names itself in a tooltip on keyboard focus', async () => {
      const { arrow, see } = await arrived();
      await see(false, -10);
      act(() => arrow.focus());
      const tip = await waitFor(() => {
        const found = document.body.querySelector('[role="tooltip"]');
        expect(found).not.toBeNull();
        return found!;
      });
      expect(tip.textContent).toBe(uk.privacy.contents);
      // Above the face in the window's corner, below it in the top slot.
      const placed = document.body.querySelector('[data-radix-popper-content-wrapper] [data-side]');
      expect(placed?.getAttribute('data-side')).toBe(desktop ? 'top' : 'bottom');
    });

    it('moves focus to the list on a press, which draws no ring', async () => {
      const { page, arrow, see } = await arrived();
      await see(false, -10);
      await act(async () => void fireEvent.click(arrow));
      const list = page.querySelector('#contents')!;
      expect(document.activeElement).toBe(list);
      expect(list.getAttribute('tabindex')).toBe('-1');
      expect(classesOf(list)).toContain('focus-ring-none');
    });
  });
});

// PRIVACY §8 (legal.md § Signed, «Storage list»): wave 6's zebra records, in the card's column.
describe('the storage list', () => {
  it('is zebra rows on the column’s edge, with no box and no hairlines, stacked at every width', async () => {
    const { page } = await open('/privacy');
    const uses = Object.values(uk.privacy.sections.cookies.rows);
    const use = [...page.querySelectorAll('#cookies div')].find((d) => d.textContent === uses[0]);
    const list = use?.parentElement?.parentElement;
    expect(list, 'the entries are not in a list of rows').toBeDefined();
    const rows = [...list!.children];
    expect(rows).toHaveLength(uses.length);

    // Pulled 12 into the card's padding, so the text keeps the column's edge.
    expect(classesOf(list!)).toContain('-mx-3');
    const restyled = [list!, ...rows].flatMap(classesOf);
    for (const gone of ['bg-panel', 'rounded-[16px]', 'border-t', 'border-hairline']) {
      expect(restyled, `the box's ${gone} is still there`).not.toContain(gone);
    }
    expect(restyled.filter((c) => c === 'border' || c.startsWith('border-'))).toEqual([]);
    expect(restyled.filter((c) => /^(sm|md|lg|xl):(flex-row|grid)/.test(c))).toEqual([]);

    for (const row of rows) {
      for (const token of ['rounded-[11px]', 'px-3', 'py-2.5', 'even:bg-ink/3']) {
        expect(classesOf(row), `a row lacks ${token}`).toContain(token);
      }
      const [name, text] = [...row.children];
      expect(name?.textContent).not.toBe('');
      for (const token of ['text-small', 'font-semibold', 'text-ink']) {
        expect(classesOf(name!), `a name lacks ${token}`).toContain(token);
      }
      for (const token of ['text-small', 'text-muted']) {
        expect(classesOf(text!), `a use lacks ${token}`).toContain(token);
      }
    }
  });
});

// A route change keeps the window's scroll, and a load scrolls to its `#id` before the sections exist.
describe('arriving', () => {
  it('opens at its top from a page scrolled down, and Forward leaves the browser its place', async () => {
    const scrolled = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { page, router } = await open('/profile');
    const link = await waitFor(() => {
      const found = privacyLinks(page.querySelector('main')!)[0];
      expect(found).toBeDefined();
      return found!;
    });
    // The shell's own scroll, on its load and on Back, is `Layout.test.tsx`'s; this page's is here.
    scrolled.mockClear();
    await follow(link, router);
    expect(scrolled.mock.calls).toEqual([[{ top: 0, behavior: 'instant' }]]);
    await act(async () => void (await router.navigate(-1)));
    scrolled.mockClear();
    await act(async () => void (await router.navigate(1)));
    expect(heading(page)).toBe(uk.privacy.title);
    expect(scrolled).not.toHaveBeenCalled();
  });

  it('opens at the section its address names', async () => {
    // jsdom lays nothing out, so it has no `scrollIntoView` to spy on.
    const shown = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      value: shown,
      configurable: true,
    });
    try {
      await open('/privacy#rights');
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
    expect(shown.mock.contexts.map((section) => (section as Element).id)).toEqual(['rights']);
  });
});

describe('under the signed-out card', () => {
  it.each(['/sign-in', '/apply'])(
    '%s carries the link, and it reaches the notice',
    async (path) => {
      await session.signOut();
      const { page, router } = await open(path);
      // On `/apply` the first layer links the notice too; this is the shell's own.
      const link = privacyLinks(page).find((a) => a.textContent === uk.privacy.link);
      expect(link).toBeDefined();
      expect(link?.hasAttribute('aria-current')).toBe(false);
      expect(await follow(link!, router)).toBe('/privacy');
      expect(heading(page)).toBe(uk.privacy.title);
    },
  );

  // The answer holds a sign-out that may still be running, so its page stays: the notice opens beside it.
  it('under an answer opens the notice in a new tab, and says so', async () => {
    showAnswer({ answer: 'pending', email: ME_EMAIL });
    const { page } = await open('/settings');
    expect(heading(page)).toBe(uk.auth.pending.title);
    const [link] = privacyLinks(page);
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toContain('noopener');
    expect(link?.textContent).toBe(`${uk.privacy.link} ${uk.privacy.newTab}`);
  });

  it('names the page it is on', async () => {
    const { page } = await open('/privacy');
    const [link] = privacyLinks(page);
    expect(link?.getAttribute('aria-current')).toBe('page');
  });
});

describe('the links line', () => {
  it('carries the link in the panel, and it reaches the notice', async () => {
    const { page, router } = await open('/settings');
    const [link] = privacyLinks(page.querySelector('#app-sidebar')!);
    expect(link?.textContent).toBe(uk.privacy.link);
    // The links take a line of their own over the version
    // (`docs/superpowers/specs/2026-11-05-layout-refresh/rail-and-account-foot.md` § Signed).
    expect(link?.parentElement?.nextElementSibling?.textContent).toBe('v0.0.0');
    expect(await follow(link!, router)).toBe('/privacy');
  });

  it('carries the link in the «Ще» sheet', async () => {
    breakpoint.desktop = false;
    const { page } = await open('/settings');
    await act(async () => void fireEvent.click(page.ownerDocument.getElementById(NAV_TRIGGER_ID)!));
    const dialog = await waitFor(() => {
      const found = page.ownerDocument.querySelector('[role="dialog"]');
      expect(found).not.toBeNull();
      return found!;
    });
    expect(privacyLinks(dialog)).toHaveLength(1);
  });

  // The rail takes no link; while it is collapsed the screen's legal line carries it
  // (rail-and-account-foot.md § Wave 39, R5).
  it('is not in the collapsed rail, and stands on the screen’s legal line', async () => {
    const { page } = await open('/settings');
    expect(page.querySelector('main [data-legal-line]')).toBeNull();
    await act(async () => void fireEvent.click(page.querySelector(`#${SIDEBAR_COLLAPSE_ID}`)!));
    // The panel the collapse leaves stays, inert, for its fade (rail-and-account-foot.md § Wave 29).
    await waitFor(() => expect(privacyLinks(page.querySelector('#app-sidebar')!)).toHaveLength(0));
    expect(privacyLinks(page.querySelector('main [data-legal-line]')!)).toHaveLength(1);
  });
});

describe('the profile’s «Ваші дані»', () => {
  it('carries a row that reaches the notice', async () => {
    const { page, router } = await open('/profile');
    const link = await waitFor(() => {
      const found = privacyLinks(page.querySelector('main')!)[0];
      expect(found).toBeDefined();
      return found!;
    });
    expect(link.textContent).toBe(uk.profile.privacy.open);
    expect(page.querySelector('main')!.textContent).toContain(uk.profile.privacy.title);
    expect(await follow(link, router)).toBe('/privacy');
  });
});

// THE WAY HOME (legal.md § Wave 37, L1): on the legal pages the bar's plate and «quirenote» are one
// link to `/`, signed in and out; every other page in the shell keeps the lockup as it is.
describe('the way home', () => {
  const barLinks = (root: ParentNode) => [...root.querySelector('header')!.querySelectorAll('a')];

  it.each([
    ['/privacy', 'in'],
    ['/privacy', 'out'],
    ['/terms', 'in'],
    ['/terms', 'out'],
  ] as const)(
    '%s, signed %s, is the bar’s lockup, a link to / named by its wordmark',
    async (path, state) => {
      if (state === 'out') await session.signOut();
      const { page } = await open(path);
      const links = barLinks(page);
      expect(links).toHaveLength(1);
      const home = links[0]!;
      expect(home.getAttribute('href')).toBe('/');
      // The plate is drawn inside it and stays out of the name, which is the wordmark alone.
      expect(home.querySelector('[aria-hidden="true"] > svg')).not.toBeNull();
      expect(home.hasAttribute('aria-label')).toBe(false);
      expect(home.textContent).toBe('quirenote');
    },
  );

  // `/` is the app signed in, and `/sign-in` signed out.
  it.each([
    ['in', '/'],
    ['out', '/sign-in'],
  ] as const)('signed %s, leads to %s', async (state, landing) => {
    if (state === 'out') await session.signOut();
    const { page, router } = await open('/terms');
    expect(await follow(barLinks(page)[0]!, router)).toBe(landing);
  });

  it.each(['/sign-in', '/apply'])('%s keeps the lockup as no link', async (path) => {
    await session.signOut();
    const { page, router } = await open(path);
    expect(router.state.location.pathname).toBe(path);
    expect(barLinks(page)).toEqual([]);
  });

  it('an answer keeps the lockup as no link', async () => {
    showAnswer({ answer: 'pending', email: ME_EMAIL });
    const { page } = await open('/settings');
    expect(heading(page)).toBe(uk.auth.pending.title);
    expect(barLinks(page)).toEqual([]);
  });

  // Read on arrival, before the sign-in it completes moves it on.
  it('/auth/callback keeps the lockup as no link', () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/auth/callback'] });
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    expect(router.state.location.pathname).toBe('/auth/callback');
    expect(barLinks(container)).toEqual([]);
  });

  it('the app failure keeps the lockup as no link', () => {
    const { container } = render(
      <MemoryRouter>
        <AppFailure />
      </MemoryRouter>,
    );
    expect(barLinks(container)).toEqual([]);
  });
});
