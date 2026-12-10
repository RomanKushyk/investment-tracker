// @vitest-environment jsdom
// The profile, rendered through the real router, shell, client and relay over a fake of the user API
// and the relay's passkey list.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, ME_EMAIL, ME_USER_ID, type FakeApi } from '../__fixtures__/fake-api';
import { recordExits } from '../__fixtures__/exits';
import { carryReauthentication, reauthenticationFor } from '../auth/google';
import type { SignInDeps } from '../auth/sign-in';
import { uk } from '../i18n/messages';
import type { BotCheckProps } from './sign-in/BotCheck';

const SEED = buildSeedBackup('2026-07-28T12:00:00');
const TODAY = '2026-07-28';
const rowsOfSeed = () => ({
  assets: SEED.assets as Asset[],
  transactions: SEED.transactions as Transaction[],
  prices: SEED.prices,
});

// The API a page is served by, behind the one `fetch` the page was given; `hold` keeps a route's
// answer back until the test lets it go, and `fail` answers it 500.
let api: FakeApi;
const held = new Map<string, Promise<void>>();
const failing = new Set<string>();
vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = new URL(String(input), 'http://localhost').pathname.replace(/^\/relay/, '');
  await held.get(path);
  if (failing.has(path)) {
    return new Response('{"error":"internal"}', {
      status: 500,
      headers: { 'content-type': 'application/json' },
    });
  }
  return api.fetch(input, init);
});
function hold(path: string): () => void {
  let release!: () => void;
  held.set(path, new Promise<void>((r) => (release = r)));
  return () => {
    held.delete(path);
    release();
  };
}

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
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

// Whether Google sign-in is on, as a refresh would have said: the first refresh settles it for the
// page's life, so a test sets it here. `leaving` lends jsdom's host a listed site, which Cognito's
// logout returns to, and records where the page left for: Cognito's logout, or Google.
const google = vi.hoisted(() => ({ on: false }));
const leaving = vi.hoisted(() => ({
  site: undefined as string | undefined,
  to: [] as string[],
  google: [] as string[],
  causes: [] as unknown[],
}));
vi.mock('../auth/app', async (original) => {
  const { throughLogout } = await import('../auth/signed-out');
  return {
    ...(await original<typeof import('../auth/app')>()),
    useGoogle: () => google.on,
    leaveThroughLogout: (logout: string | undefined, to: string, cause?: unknown) => {
      const out = throughLogout(logout, leaving.site, leaving.site ?? '', to);
      if (out === undefined) return false;
      leaving.to.push(out.url);
      leaving.causes.push(cause);
      return true;
    },
    leaveFor: (url: string) => void leaving.google.push(url),
  };
});

// THE PROOF IS SIGN-IN'S, tested there: here each call answers as a case needs, and the widget's
// events are driven by hand, as SignIn.test does.
const signIn = vi.hoisted(() => ({ address: vi.fn(), password: vi.fn() }));
vi.mock('../auth/sign-in', async (original) => ({
  ...(await original<typeof import('../auth/sign-in')>()),
  signInWithAddress: signIn.address,
  signInWithPassword: signIn.password,
}));
const check = vi.hoisted(() => ({ props: undefined as BotCheckProps | undefined }));
vi.mock('./sign-in/BotCheck', () => ({
  BotCheck: (props: BotCheckProps) => {
    check.props = props;
    return <div data-bot-check />;
  },
}));

const writeText = vi.fn<(text: string) => Promise<void>>();
Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

const { routes } = await import('../routes');
const { session, showAnswer } = await import('../auth/app');

beforeEach(async () => {
  api = fakeApi(rowsOfSeed(), { today: TODAY });
  api.claims = { sub: ME_USER_ID, email: ME_EMAIL };
  google.on = false;
  leaving.site = undefined;
  leaving.to = [];
  leaving.google = [];
  leaving.causes = [];
  sessionStorage.clear();
  check.props = undefined;
  signIn.address.mockReset();
  signIn.password.mockReset();
  writeText.mockReset().mockResolvedValue(undefined);
  await session.respond({});
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  held.clear();
  failing.clear();
  // The held answer is the module's: one a failing case left behind would stand over every next one.
  showAnswer(undefined);
});

function mount(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const client = new QueryClient();
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { view, router, client, main: () => view.container.querySelector('main')! };
}

/** The profile once the account and the passkey list are on it: a slow read keeps their
 *  placeholders up for a while after it answers. */
async function open(path = '/profile') {
  const page = mount(path);
  await waitFor(() => {
    expect(page.main()?.textContent).toContain(ME_EMAIL);
    expect(page.main()?.querySelector('[data-placeholder="passkey"]')).toBeNull();
  });
  return page;
}

const wait = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const text = (el: Element) => el.textContent ?? '';
const p = uk.profile;

describe('the page', () => {
  it('shows the account, the data, the sessions and the sign-in, in that order', async () => {
    const { main } = await open();
    const page = text(main());
    const at = [p.sections.account, p.sections.data, 'Сеанси', p.sections.signIn].map((l) =>
      page.indexOf(l),
    );
    expect(at.every((i) => i >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(page).toContain(ME_EMAIL);
    expect(page).toContain(ME_USER_ID);
    expect(page).toContain('28.07.2026');
    expect(page).toContain(String(SEED.assets.length));
    expect(page).toContain(String(SEED.transactions.length));
  });

  // The owner's rulings: every account holds a password while registration is closed, so the row
  // would have no varying source; a role is shown where it names a privilege.
  it('has no password row, and no role row for a plain user', async () => {
    const page = text((await open()).main());
    expect(page).not.toContain(p.role);
    expect(page).not.toContain('Пароль');
  });

  it('names the super-admin’s role', async () => {
    api.role = 'super_admin';
    const page = text((await open()).main());
    expect(page).toContain(p.role);
    expect(page).toContain(p.superAdmin);
  });

  it('shows the Google row only while Google sign-in is on', async () => {
    expect(text((await open()).main())).not.toContain(p.google);
    cleanup();
    // The unmount's exit runs a microtask later (`route-exit.ts`), before the next page mounts.
    await act(async () => {});
    google.on = true;
    api.googleLinked = true;
    const page = text((await open()).main());
    expect(page).toContain(p.google);
    expect(page).toContain(p.linked);
  });

  it('reads an empty dataset as 0, 0 and «—»', async () => {
    api.rows = { assets: [], transactions: [], prices: [] };
    const { main } = await open();
    const values = [...main().querySelectorAll('[data-fact]')].map((f) => [
      f.getAttribute('data-fact'),
      text(f.querySelector('dd')!),
    ]);
    expect(values).toEqual(
      expect.arrayContaining([
        ['assets', '0'],
        ['transactions', '0'],
        ['firstActivity', '—'],
      ]),
    );
  });

  it('leads to Settings by a link', async () => {
    const { main } = await open();
    const link = [...main().querySelectorAll('a')].find((a) => text(a) === p.copyData.open);
    expect(link?.getAttribute('href')).toBe('/settings');
  });
});

describe('the passkeys', () => {
  it('shows one card each, an empty name as «Ключ доступу», and the day it was made', async () => {
    api.passkeys = [
      { name: 'Roaming passkey', createdAt: '2026-10-22' },
      { name: '', createdAt: '2026-10-23' },
    ];
    const { main } = await open();
    const cards = [...main().querySelectorAll('[data-passkey]')].map(text);
    expect(cards).toEqual([
      `Roaming passkey${p.passkeys.created('22.10.2026')}`,
      `${p.passkeys.unnamed}${p.passkeys.created('23.10.2026')}`,
    ]);
  });

  // Wave 26: transparent on a solid `hairline`, its radius round(58 × .26). The edge's 1 px comes out
  // of the padding, so a card stays as tall as its `h-[58px]` placeholder and the list does not shift.
  it('draws each card on a solid `hairline` edge with no fill, its padding giving the edge room', async () => {
    api.passkeys = [{ name: 'Roaming passkey', createdAt: '2026-10-22' }];
    const { main } = await open();
    const cards = [...main().querySelectorAll('[data-passkey]')];
    expect(cards).toHaveLength(1);
    for (const card of cards) {
      const list = card.className.split(/\s+/);
      expect(list).toEqual(
        expect.arrayContaining(['rounded-[15px]', 'border', 'border-hairline', 'py-[11px]']),
      );
      for (const gone of ['bg-panel', 'border-dashed', 'py-3'])
        expect(list, gone).not.toContain(gone);
    }
  });

  it.each([
    ['none', [] as const, p.passkeys.none],
    ['a Google session', 'google' as const, p.passkeys.google],
    ['a failed read', 'failed' as const, p.passkeys.failed],
  ])('says so for %s, in a line that is announced', async (_, answer, note) => {
    api.passkeys = answer === 'google' || answer === 'failed' ? answer : [];
    const { main } = await open();
    const line = [...main().querySelectorAll('[role="status"]')].find((s) => text(s) === note);
    expect(line, `no status line reads ${note}`).toBeDefined();
    expect(main().querySelectorAll('[data-passkey]')).toHaveLength(0);
  });

  it('holds three rows while the list is out, and announces what lands', async () => {
    const release = hold('/auth/passkey/list');
    const view = render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/profile'] })} />
      </QueryClientProvider>,
    );
    const main = () => view.container.querySelector('main')!;
    await waitFor(() => expect(text(main())).toContain(ME_EMAIL));
    // Laid out unseen at first, as a read that answers soon shows nothing, then shown.
    const blocks = () => [...main().querySelectorAll('[data-placeholder="passkey"]')];
    expect(blocks()).toHaveLength(3);
    for (const b of blocks())
      expect(b.className.split(/\s+/)).toEqual(
        expect.arrayContaining(['h-[58px]', 'rounded-[15px]']),
      );
    expect(blocks().every((b) => b.closest('.invisible') !== null)).toBe(true);
    await wait(1100);
    expect(blocks().every((b) => b.closest('.invisible') === null)).toBe(true);
    const status = main().querySelector('[data-passkeys-note]');
    expect(status?.getAttribute('role')).toBe('status');
    release();
    await waitFor(() => expect(text(status!)).toBe(p.passkeys.none));
    expect(main().querySelectorAll('[data-placeholder="passkey"]')).toHaveLength(0);
  });

  // The account first: a list shown under an account still on its way moves the page as it lands.
  it('stays held until the account lands, whatever the list answered', async () => {
    api.passkeys = [{ name: 'Roaming passkey', createdAt: '2026-10-22' }];
    const release = hold('/me/account');
    const client = new QueryClient();
    const router = createMemoryRouter(routes, { initialEntries: ['/profile'] });
    const view = render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(api.passkeyLists).toBe(1));
    await wait(1100);
    const main = view.container.querySelector('main')!;
    expect(main.querySelectorAll('[data-placeholder="passkey"]')).toHaveLength(3);
    expect(main.querySelectorAll('[data-passkey]')).toHaveLength(0);
    release();
    await waitFor(() => expect(main.querySelectorAll('[data-passkey]')).toHaveLength(1));
  });

  // The list changes only from another device's sign-in, which this tab cannot learn of.
  it('is read again on every visit', async () => {
    const { router } = await open();
    expect(api.passkeyLists).toBe(1);
    await act(() => router.navigate('/settings'));
    await act(() => router.navigate('/profile'));
    await waitFor(() => expect(api.passkeyLists).toBe(2));
    // Once, not again a moment later.
    await wait(50);
    expect(api.passkeyLists).toBe(2);
  });
});

describe('the account read', () => {
  it('shows nothing new for a second, then holds every value and every control', async () => {
    const release = hold('/me/account');
    const client = new QueryClient();
    const view = render(
      <QueryClientProvider client={client}>
        <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/profile'] })} />
      </QueryClientProvider>,
    );
    const main = () => view.container.querySelector('main')!;
    await wait(900);
    expect(text(main())).toBe('');
    await wait(200);
    expect(text(main())).toContain(p.sections.account);
    expect(main().querySelectorAll('[data-dash]').length).toBeGreaterThan(0);
    expect(text(main())).not.toContain(ME_EMAIL);
    expect(main().querySelectorAll('a, button')).toHaveLength(0);
    release();
    await waitFor(() => expect(text(main())).toContain(ME_EMAIL));
  });

  // Once shown, the boxes stay their own while at least, so their fade-in always completes.
  it('keeps the held boxes for a while once shown, even when the read lands at once', async () => {
    const release = hold('/me/account');
    const view = render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/profile'] })} />
      </QueryClientProvider>,
    );
    const main = () => view.container.querySelector('main')!;
    await wait(1100);
    expect(main().querySelectorAll('[data-dash]').length).toBeGreaterThan(0);
    release();
    await wait(100);
    expect(text(main())).not.toContain(ME_EMAIL);
    await waitFor(() => expect(text(main())).toContain(ME_EMAIL));
  });

  it('that fails shows the failed-screen state inside the shell', async () => {
    failing.add('/me');
    const { main, view } = mount('/profile');
    await waitFor(() => expect(text(main())).toContain(uk.boundary.failed.title));
    // The shell stands: the sidebar is still there around it.
    expect(view.container.querySelector('#app-sidebar')).not.toBeNull();
  });

  // The address, the ID and the role are the load's `/me`; the rest is the profile's own read (#600).
  it('takes the profile’s fields from /me/account, sent once for the visit', async () => {
    api.role = 'super_admin';
    const { main } = await open();
    const reads = (path: string) => api.seen.filter((r) => r.path === path).length;
    expect([reads('/me'), reads('/me/account')]).toEqual([1, 1]);
    const page = text(main());
    expect(page).toContain(ME_EMAIL);
    expect(page).toContain(ME_USER_ID);
    expect(page).toContain(p.superAdmin);
    expect(page).toContain('28.07.2026');
    expect(page).toContain(String(SEED.assets.length));
    expect(page).toContain(String(SEED.transactions.length));
  });

  it('stays held while /me/account is out, though /me has answered', async () => {
    const release = hold('/me/account');
    const { main } = mount('/profile');
    await waitFor(() => expect(api.seen.some((r) => r.path === '/me')).toBe(true));
    await wait(1100);
    expect(main().querySelectorAll('[data-dash]').length).toBeGreaterThan(0);
    expect(text(main())).not.toContain(ME_EMAIL);
    release();
    await waitFor(() => expect(text(main())).toContain(ME_EMAIL));
  });

  it('that fails on /me/account shows the failed-screen state inside the shell', async () => {
    failing.add('/me/account');
    const { main, view } = mount('/profile');
    await waitFor(() => expect(text(main())).toContain(uk.boundary.failed.title));
    expect(view.container.querySelector('#app-sidebar')).not.toBeNull();
  });

  // Signed out, the shell is never drawn: `/sign-in` takes the route's place.
  it('is not made, and the route goes to /sign-in, when nobody is signed in', async () => {
    await session.signOut();
    const { view, router } = mount('/profile');
    // Past the delay, after which a page that were made would show its held boxes.
    await wait(1100);
    expect(router.state.location.pathname).toBe('/sign-in');
    expect(view.container.querySelector('#app-sidebar')).toBeNull();
    expect(api.seen.filter((r) => r.path.startsWith('/me'))).toHaveLength(0);
    expect(api.passkeyLists).toBe(0);
  });
});

describe('copying the account ID', () => {
  const copyButton = (main: Element) =>
    [...main.querySelectorAll('button')].find((b) => text(b).includes(p.copy))!;

  it('writes it, reads «Скопійовано» for 2 s once written, and announces it', async () => {
    const { main } = await open();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const button = copyButton(main());
    await act(async () => void fireEvent.click(button));
    expect(writeText).toHaveBeenCalledWith(ME_USER_ID);
    expect(text(button)).toBe(p.copied);
    const status = main().querySelector('[data-copy-status]')!;
    expect(status.getAttribute('role')).toBe('status');
    expect(text(status)).toBe(p.copiedStatus);
    act(() => void vi.advanceTimersByTime(1999));
    expect(text(button)).toBe(p.copied);
    act(() => void vi.advanceTimersByTime(1));
    expect(text(button)).toBe(p.copy);
    expect(text(status)).toBe('');
  });

  // Primer's copy pattern: never a silent failure, and the value left selected to copy by hand.
  it('that the browser refuses says so for 2 s, announced, with the ID selected', async () => {
    writeText.mockRejectedValue(new DOMException('blocked', 'NotAllowedError'));
    const { main } = await open();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const button = copyButton(main());
    await act(async () => void fireEvent.click(button));
    expect(text(button)).toBe(p.copyFailed);
    expect(text(main().querySelector('[data-copy-status]')!)).toBe(p.copyFailedStatus);
    expect(document.getSelection()?.toString()).toBe(ME_USER_ID);
    act(() => void vi.advanceTimersByTime(2000));
    expect(text(button)).toBe(p.copy);
  });
});

// «Вийти на всіх пристроях»: the confirmed state without its timer, the refusal, and the copy
// character for character.
describe('signing out everywhere', () => {
  const E = {
    open: 'Вийти всюди…',
    confirmTitle: 'Вийти на всіх пристроях?',
    confirmBody:
      'Вхід завершиться на кожному пристрої, зокрема на цьому. Далі підтвердьте, що це ви.',
    cancel: 'Скасувати',
    proceed: 'Продовжити',
    title: 'Підтвердьте, що це ви',
    lead: 'Перш ніж вийти на всіх пристроях, підтвердьте вхід.',
    confirm: 'Підтвердити',
    checking: 'Перевіряємо…',
    passkeyTitle: 'Підтвердьте ключем доступу',
    usePassword: 'Підтвердити паролем',
    notFinished:
      'Підтвердження ключем доступу не завершено: його скасовано, або на цьому пристрої немає ключа для цієї адреси.',
    retry: 'Спробувати ще раз',
    passwordTitle: 'Введіть пароль',
    missing: 'Вкажіть пароль.',
    wrong: 'Неправильний пароль.',
    tooMany: 'Забагато спроб. Спробуйте пізніше.',
    pending: 'Перевірка безпеки ще триває. Спробуйте ще раз за мить.',
    busy: 'Виходимо…',
    confirmedTitle: 'Ви підтвердили, що це ви',
    confirmedLead: 'Тепер можна вийти на всіх пристроях, зокрема на цьому.',
    action: 'Вийти всюди',
    failed: 'Не вдалося вийти на всіх пристроях. Спробуйте ще раз.',
    expired: 'Час на підтвердження минув. Підтвердьте ще раз.',
  };
  const LOGOUT = 'https://auth.dev.quirenote.com/logout?client_id=c';
  const SITE = 'https://dev.quirenote.com';

  const dialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
  const buttonIn = (root: ParentNode | null, name: string) =>
    [...(root?.querySelectorAll('button') ?? [])].find((b) => text(b) === name);
  const press = async (el: HTMLElement | undefined) => {
    expect(el, 'nothing to press').toBeDefined();
    el!.focus();
    await act(async () => void fireEvent.click(el!));
  };
  const pass = (token = 'token') => act(() => check.props!.onToken(token));
  const alerts = () => [...(dialog()?.querySelectorAll('[role="alert"]') ?? [])].map(text);
  const statuses = () => [...(dialog()?.querySelectorAll('[role="status"]') ?? [])].map(text);

  /** The page, the confirmation, and «Продовжити»: the first state. */
  async function toTheStep() {
    const view = await open();
    await press(buttonIn(view.main(), E.open));
    await press(buttonIn(dialog(), E.proceed));
    return view;
  }
  /** The first state passed and pressed, answered with no passkey: the password step. */
  async function toThePassword() {
    signIn.address.mockResolvedValue({ kind: 'password', email: ME_EMAIL });
    const view = await toTheStep();
    pass();
    await press(buttonIn(dialog(), E.confirm));
    await waitFor(() => expect(text(dialog()!)).toContain(E.passwordTitle));
    return view;
  }
  async function typeAndConfirm(password = 'secret') {
    const field = dialog()!.querySelector<HTMLInputElement>('input[type="password"]')!;
    fireEvent.change(field, { target: { value: password } });
    pass();
    await press(buttonIn(dialog(), E.confirm));
  }

  it('stands in a «Сеанси» card, whose outline button opens the confirmation', async () => {
    const { main } = await open();
    const card = [...main().querySelectorAll('section, div')].find(
      (c) => text(c).startsWith('Сеанси') && buttonIn(c, E.open),
    );
    expect(card, 'no «Сеанси» card holds «Вийти всюди…»').toBeDefined();
    expect(text(card!)).toContain('Вийти на всіх пристроях');
    expect(dialog()).toBeNull();
    await press(buttonIn(main(), E.open));
    expect(text(dialog()!)).toContain(E.confirmTitle);
    expect(text(dialog()!)).toContain(E.confirmBody);
    // At and above md the drawn order, «Скасувати» then «Продовжити».
    expect([...dialog()!.querySelectorAll('button')].map(text)).toEqual([E.cancel, E.proceed]);
  });

  it('closes on «Скасувати» and sends nothing', async () => {
    const { main } = await open();
    await press(buttonIn(main(), E.open));
    await press(buttonIn(dialog(), E.cancel));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(api.everywhereSent).toEqual([]);
  });

  // `motion.md` § Signed, E2, reaching re-authentication's steps (`open-values-shell-controls.md`).
  it('fades the confirmation out through the exit as the first state takes its place', async () => {
    const { exits, restore } = recordExits();
    try {
      await toTheStep();
      expect(exits).toHaveLength(1);
      expect(exits[0]).toContain(E.confirmTitle);
      expect(text(dialog()!)).toContain(E.title);
      expect(dialog()!.querySelector('.animate-in')).toBeNull();
    } finally {
      restore();
    }
  });

  it('swaps to the first state: the address shown, the check, its heading focused', async () => {
    await toTheStep();
    const panel = dialog()!;
    expect(text(panel)).toContain(E.title);
    expect(text(panel)).toContain(E.lead);
    expect(text(panel)).toContain(ME_EMAIL);
    expect(panel.querySelector('[data-bot-check]')).not.toBeNull();
    expect(check.props?.action).toBe('sign-in');
    expect(document.activeElement?.textContent).toBe(E.title);
    expect(signIn.address).not.toHaveBeenCalled();
  });

  it('refuses a press before the check’s token, and sends nothing', async () => {
    await toTheStep();
    await press(buttonIn(dialog(), E.confirm));
    expect(alerts()).toContain(E.pending);
    expect(signIn.address).not.toHaveBeenCalled();
  });

  it('opens the passkey sheet for the account’s own address; cancelled, says so with a retry', async () => {
    let finish!: (outcome: unknown) => void;
    signIn.address.mockImplementation(
      (_: string, __: string, ___: SignInDeps, onPasskey: (email: string) => unknown) => {
        onPasskey(ME_EMAIL);
        return new Promise((resolve) => (finish = resolve));
      },
    );
    await toTheStep();
    pass('t1');
    await press(buttonIn(dialog(), E.confirm));
    expect(signIn.address).toHaveBeenCalledWith(
      ME_EMAIL,
      't1',
      expect.anything(),
      expect.any(Function),
    );
    await waitFor(() => expect(text(dialog()!)).toContain(E.passkeyTitle));
    expect(buttonIn(dialog(), E.usePassword)).toBeDefined();
    await act(async () => finish({ kind: 'refused', reason: 'notFinished' }));
    expect(alerts()).toContain(E.notFinished);
    expect(buttonIn(dialog(), E.retry)).toBeDefined();
    await press(buttonIn(dialog(), E.usePassword));
    expect(text(dialog()!)).toContain(E.passwordTitle);
  });

  it('refuses an empty password on its field, sending nothing', async () => {
    await toThePassword();
    await press(buttonIn(dialog(), E.confirm));
    const field = dialog()!.querySelector('input[type="password"]')!;
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(text(dialog()!)).toContain(E.missing);
    expect(signIn.password).not.toHaveBeenCalled();
  });

  it.each([
    ['wrong', E.wrong],
    ['tooMany', E.tooMany],
  ] as const)('says a %s refusal under the row, the password kept', async (reason, sentence) => {
    await toThePassword();
    signIn.password.mockResolvedValue({ kind: 'refused', reason });
    await typeAndConfirm('kept');
    expect(signIn.password).toHaveBeenCalledWith(ME_EMAIL, 'kept', 'token', expect.anything());
    await waitFor(() => expect(alerts()).toContain(sentence));
    expect(dialog()!.querySelector<HTMLInputElement>('input[type="password"]')!.value).toBe('kept');
    expect(api.everywhereSent).toEqual([]);
  });

  // Wave 41 in the dialog: the password answers the first state's session, and the widget enters
  // the body's slot only once none is held (signed-out.md § Wave 41, step 3).
  describe('on the first state’s session', () => {
    const SESSION = { session: 'select-session', username: ME_EMAIL };
    const widget = () => dialog()!.querySelector('[data-bot-check]');
    const field = () => dialog()!.querySelector<HTMLInputElement>('input[type="password"]')!;
    async function toTheHeldPassword() {
      signIn.address.mockResolvedValue({ kind: 'password', email: ME_EMAIL, held: SESSION });
      await toTheStep();
      pass();
      await press(buttonIn(dialog(), E.confirm));
      await waitFor(() => expect(text(dialog()!)).toContain(E.passwordTitle));
    }
    const typeOnly = async (password: string) => {
      fireEvent.change(field(), { target: { value: password } });
      await press(buttonIn(dialog(), E.confirm));
    };

    it('shows no widget, and answers the held session at the press with no token', async () => {
      await toTheHeldPassword();
      expect(widget()).toBeNull();
      signIn.password.mockResolvedValue({ kind: 'refused', reason: 'tooMany' });
      await typeOnly('kept');
      expect(signIn.password).toHaveBeenCalledWith(ME_EMAIL, 'kept', SESSION, expect.anything());
      expect(signIn.address).toHaveBeenCalledTimes(1);
    });

    // The slot opens only once no session is held: never under a proof that succeeded.
    it('opens no slot while the action runs on a password the held session proved', async () => {
      await toTheHeldPassword();
      signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
      const release = hold('/auth/sign-out/global');
      await typeOnly('kept');
      await waitFor(() => expect(buttonIn(dialog(), E.busy)).toBeDefined());
      expect(widget()).toBeNull();
      release();
      await waitFor(() => expect(dialog()).toBeNull());
    });

    // Nothing reached Cognito, so the session is still the one to answer.
    it('keeps the held session through an offline refusal', async () => {
      await toTheHeldPassword();
      signIn.password.mockResolvedValueOnce({ kind: 'refused', reason: 'offline' });
      await typeOnly('kept');
      await waitFor(() => expect(signIn.password).toHaveBeenCalledTimes(1));
      expect(widget()).toBeNull();
      signIn.password.mockResolvedValueOnce({ kind: 'refused', reason: 'wrong' });
      await press(buttonIn(dialog(), E.confirm));
      await waitFor(() => expect(signIn.password).toHaveBeenCalledTimes(2));
      expect(signIn.password.mock.calls[1]?.[2]).toEqual(SESSION);
    });

    it('takes its widget after a refused password, and the next press starts on its token', async () => {
      await toTheHeldPassword();
      signIn.password.mockResolvedValue({ kind: 'refused', reason: 'wrong' });
      await typeOnly('kept');
      await waitFor(() => expect(alerts()).toContain(E.wrong));
      expect(widget()).not.toBeNull();
      expect(field().value).toBe('kept');

      await press(buttonIn(dialog(), E.confirm));
      expect(signIn.password).toHaveBeenCalledTimes(1);
      pass('fresh-token');
      await waitFor(() => expect(signIn.password).toHaveBeenCalledTimes(2));
      expect(signIn.password.mock.calls[1]?.slice(0, 3)).toEqual([ME_EMAIL, 'kept', 'fresh-token']);
    });

    it('keeps «Перевіряємо…» through an expired session, and starts afresh on the widget’s token', async () => {
      await toTheHeldPassword();
      signIn.password.mockResolvedValueOnce({ kind: 'stale' });
      await typeOnly('kept');
      await waitFor(() => expect(widget()).not.toBeNull());
      expect(buttonIn(dialog(), E.checking)?.getAttribute('aria-disabled')).toBe('true');
      expect(alerts()).toEqual([]);
      expect(field().value).toBe('kept');

      signIn.password.mockResolvedValueOnce({ kind: 'refused', reason: 'wrong' });
      pass('fresh-token');
      await waitFor(() => expect(signIn.password).toHaveBeenCalledTimes(2));
      expect(signIn.password.mock.calls[1]?.slice(0, 3)).toEqual([ME_EMAIL, 'kept', 'fresh-token']);
      expect(signIn.address).toHaveBeenCalledTimes(1);
    });
  });

  // RFC 9470 §3: the client repeats the request with the fresh sign-in; no second press.
  it('signs out everywhere at once once the password proves it, and lands signed out', async () => {
    const view = await toThePassword();
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    const release = hold('/auth/sign-out/global');
    await typeAndConfirm();
    await waitFor(() => expect(buttonIn(dialog(), E.busy)).toBeDefined());
    const confirm = buttonIn(dialog(), E.busy);
    expect(confirm, '«Підтвердити» does not read «Виходимо…»').toBeDefined();
    // Busy without `disabled`, which would drop focus to the page.
    expect(confirm!.disabled).toBe(false);
    expect(confirm!.getAttribute('aria-disabled')).toBe('true');
    expect(dialog()!.contains(document.activeElement)).toBe(true);
    expect(buttonIn(dialog(), E.cancel)!.getAttribute('aria-disabled')).toBe('true');
    // A sent sign-out cannot be recalled: Escape is inert while it runs.
    fireEvent.keyDown(dialog()!, { key: 'Escape' });
    expect(dialog()).not.toBeNull();
    release();
    await waitFor(() => expect(view.router.state.location.pathname).toBe('/sign-in'));
    // Arrived as a sign-out: `/sign-in` says so, and uses the entry's state up.
    await waitFor(() => expect(text(view.view.container)).toContain(uk.auth.signedOut));
    expect(api.everywhereSent).toEqual([{ sub: ME_USER_ID }]);
    expect(session.status()).toBe('signedOut');
  });

  it('runs the action at once after a passkey, the status in the lead’s line', async () => {
    signIn.address.mockImplementation(
      async (_: string, __: string, ___: SignInDeps, onPasskey: (email: string) => unknown) => {
        onPasskey(ME_EMAIL);
        return { kind: 'signedIn', offerPasskey: false };
      },
    );
    const release = hold('/auth/sign-out/global');
    const view = await toTheStep();
    pass();
    await press(buttonIn(dialog(), E.confirm));
    await waitFor(() => expect(statuses()).toContain(E.busy));
    expect(buttonIn(dialog(), E.usePassword)!.getAttribute('aria-disabled')).toBe('true');
    release();
    await waitFor(() => expect(view.router.state.location.pathname).toBe('/sign-in'));
  });

  // GOOGLE ON: this device leaves through Cognito's logout, the only way its session cookie goes.
  it('leaves through Cognito’s logout when the answer names one', async () => {
    api.logout = LOGOUT;
    leaving.site = SITE;
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    const view = await toThePassword();
    await typeAndConfirm();
    await waitFor(() => expect(leaving.to).toHaveLength(1));
    const url = new URL(leaving.to[0]!);
    expect(`${url.origin}${url.pathname}`).toBe('https://auth.dev.quirenote.com/logout');
    expect(url.searchParams.get('logout_uri')).toBe(`${SITE}/sign-in`);
    expect(view.router.state.location.pathname).toBe('/profile');
  });

  it('lands signed out when the session was already over here', async () => {
    api.everywhere = ['endedHere'];
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    const view = await toThePassword();
    await typeAndConfirm();
    await waitFor(() => expect(view.router.state.location.pathname).toBe('/sign-in'));
    expect(session.status()).toBe('signedOut');
  });

  // A SESSION OVER HERE WHILE GOOGLE IS ON leaves through Cognito's logout, as every sign-out does.
  it('leaves through Cognito’s logout when a session over here names one', async () => {
    api.everywhere = ['endedHere'];
    api.logout = LOGOUT;
    leaving.site = SITE;
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    await toThePassword();
    await typeAndConfirm();
    await waitFor(() => expect(leaving.to).toHaveLength(1));
    const url = new URL(leaving.to[0]!);
    expect(`${url.origin}${url.pathname}`).toBe('https://auth.dev.quirenote.com/logout');
    expect(url.searchParams.get('logout_uri')).toBe(`${SITE}/sign-in`);
    expect(session.status()).toBe('signedOut');
  });

  // THE REFRESH COOKIE DIED while the dialog waited, the access cookie gone: one refresh says so.
  it('lands signed out after a plain refusal whose refresh is refused', async () => {
    api.everywhere = ['cookieGone'];
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    const view = await toThePassword();
    await typeAndConfirm();
    await waitFor(() => expect(view.router.state.location.pathname).toBe('/sign-in'));
    expect(session.status()).toBe('signedOut');
  });

  // Back from Cognito's logout the page may be restored as it left, signed out: the dialog goes.
  it('closes on a back/forward restore once the page had set out', async () => {
    api.logout = LOGOUT;
    leaving.site = SITE;
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    const added = vi.spyOn(globalThis, 'addEventListener');
    const pageshows = () => added.mock.calls.filter(([type]) => type === 'pageshow').length;
    try {
      await toThePassword();
      const before = pageshows();
      await typeAndConfirm();
      await waitFor(() => expect(leaving.to).toHaveLength(1));
      // The dialog listens anew from an effect once the page has set out; a restore before that
      // finds the listener of a page still here.
      await waitFor(() => expect(pageshows()).toBeGreaterThan(before));
      const restored = new Event('pageshow');
      Object.defineProperty(restored, 'persisted', { value: true });
      act(() => void window.dispatchEvent(restored));
      await waitFor(() => expect(dialog()).toBeNull());
    } finally {
      added.mockRestore();
    }
  });

  // A back/forward restore of a page still signed in keeps the dialog and its proof.
  it('stays open through a back/forward restore while nothing has left', async () => {
    api.everywhere = ['failed'];
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    await toThePassword();
    await typeAndConfirm();
    await waitFor(() => expect(buttonIn(dialog(), E.action)).toBeDefined());
    const restored = new Event('pageshow');
    Object.defineProperty(restored, 'persisted', { value: true });
    act(() => void window.dispatchEvent(restored));
    await wait(50);
    expect(dialog()).not.toBeNull();
  });

  // A FAILED ACTION KEEPS THE PROOF: the confirmed state, and «Вийти всюди» retries it.
  it('lands a failed action on the confirmed state, whose press retries it', async () => {
    api.everywhere = ['failed'];
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    const view = await toThePassword();
    await typeAndConfirm();
    await waitFor(() => expect(text(dialog()!)).toContain(E.confirmedTitle));
    expect(text(dialog()!)).toContain(E.confirmedLead);
    expect(alerts()).toContain(E.failed);
    expect(session.status()).toBe('signedIn');
    await press(buttonIn(dialog(), E.action));
    await waitFor(() => expect(view.router.state.location.pathname).toBe('/sign-in'));
    expect(api.everywhereSent).toHaveLength(2);
    expect(signIn.password).toHaveBeenCalledTimes(1);
  });

  // A press the server refuses as too old returns to the first state, said as a status.
  it('returns to the first state when the sign-in is too old', async () => {
    api.everywhere = ['failed', 'tooOld'];
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    await toThePassword();
    await typeAndConfirm();
    await waitFor(() => expect(buttonIn(dialog(), E.action)).toBeDefined());
    await press(buttonIn(dialog(), E.action));
    await waitFor(() => expect(statuses()).toContain(E.expired));
    expect(text(dialog()!)).toContain(E.title);
    expect(text(dialog()!)).toContain(E.lead);
    expect(session.status()).toBe('signedIn');
  });

  // A STOP while Cognito's logout loads leaves the page here, signed out: the dialog can go.
  it('lets go once the page that set out for the logout stays', async () => {
    api.logout = LOGOUT;
    leaving.site = SITE;
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    const navigation = new EventTarget();
    const added = vi.spyOn(navigation, 'addEventListener');
    vi.stubGlobal('navigation', navigation);
    try {
      await toThePassword();
      await typeAndConfirm();
      await waitFor(() => expect(leaving.to).toHaveLength(1));
      expect(dialog()).not.toBeNull();
      // The dialog listens from an effect once the page has set out, after the leave was recorded.
      await waitFor(() =>
        expect(added).toHaveBeenCalledWith('navigateerror', expect.any(Function)),
      );
      act(() => void navigation.dispatchEvent(new Event('navigateerror')));
      await waitFor(() => expect(dialog()).toBeNull());
    } finally {
      vi.stubGlobal('navigation', undefined);
    }
  });

  // No Navigation API to say so: Escape is the way out once nothing is left to send.
  it('closes on Escape once the sign-out has finished and the page has not left', async () => {
    api.logout = LOGOUT;
    leaving.site = SITE;
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    await toThePassword();
    await typeAndConfirm();
    await waitFor(() => expect(leaving.to).toHaveLength(1));
    fireEvent.keyDown(dialog()!, { key: 'Escape' });
    await waitFor(() => expect(dialog()).toBeNull());
  });

  // A touch screen has no Escape: once nothing is left to send, «Скасувати» is the way out.
  it('frees «Скасувати» once the page has set out', async () => {
    api.logout = LOGOUT;
    leaving.site = SITE;
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    await toThePassword();
    await typeAndConfirm();
    await waitFor(() => expect(leaving.to).toHaveLength(1));
    const cancel = buttonIn(dialog(), E.cancel)!;
    expect(cancel.getAttribute('aria-disabled')).not.toBe('true');
    await press(cancel);
    await waitFor(() => expect(dialog()).toBeNull());
  });

  // Another account ends the run too: the proof still out lands nowhere.
  it('ends a proof still out when the tab’s account changes', async () => {
    let finish!: (outcome: unknown) => void;
    await toThePassword();
    signIn.password.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    await typeAndConfirm();
    api.claims = { sub: 'another-account', email: 'b@example.com' };
    await act(async () => void (await session.respond({})));
    await waitFor(() => expect(dialog()).toBeNull());
    await act(async () => finish({ kind: 'signedIn', offerPasskey: false }));
    await wait(50);
    expect(api.everywhereSent).toEqual([]);
  });

  // Focus stays on the pressed button; the heading takes it only when a step arrives.
  it('keeps focus on «Підтвердити» pressed after a too-old return', async () => {
    api.everywhere = ['failed', 'tooOld'];
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    await toThePassword();
    await typeAndConfirm();
    await waitFor(() => expect(buttonIn(dialog(), E.action)).toBeDefined());
    await press(buttonIn(dialog(), E.action));
    await waitFor(() => expect(statuses()).toContain(E.expired));
    signIn.address.mockImplementation(() => new Promise(() => {}));
    pass();
    await press(buttonIn(dialog(), E.confirm));
    expect(document.activeElement?.textContent).toBe(E.checking);
  });

  // THE PROOF WAS ONE ACCOUNT'S: another one in this tab ends the dialog, so its retry cannot
  // sign the other out everywhere.
  it('closes when the tab’s account changes, and sends nothing for the new one', async () => {
    api.everywhere = ['failed'];
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    await toThePassword();
    await typeAndConfirm();
    await waitFor(() => expect(buttonIn(dialog(), E.action)).toBeDefined());
    api.claims = { sub: 'another-account', email: 'b@example.com' };
    await act(async () => void (await session.respond({})));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(api.everywhereSent).toEqual([{ sub: ME_USER_ID }]);
  });

  // A start that answers after the dialog closed opens no sheet over the page it left.
  it('opens no passkey sheet for a start that answers after the dialog closed', async () => {
    let answer!: () => void;
    const opened: unknown[] = [];
    signIn.address.mockImplementation(
      (_: string, __: string, ___: SignInDeps, onPasskey: (email: string) => unknown) =>
        new Promise((resolve) => {
          answer = () => {
            opened.push(onPasskey(ME_EMAIL));
            resolve({ kind: 'refused', reason: 'notFinished' });
          };
        }),
    );
    await toTheStep();
    pass();
    await press(buttonIn(dialog(), E.confirm));
    await press(buttonIn(dialog(), E.cancel));
    await waitFor(() => expect(dialog()).toBeNull());
    await act(async () => answer());
    expect(opened).toEqual([false]);
  });

  // «Скасувати» stays live while a proof is checked; a late answer lands nowhere.
  it('closes while a proof is checked, and the late answer sends nothing', async () => {
    let finish!: (outcome: unknown) => void;
    await toThePassword();
    signIn.password.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    await typeAndConfirm();
    expect(buttonIn(dialog(), E.checking)).toBeDefined();
    const cancel = buttonIn(dialog(), E.cancel)!;
    expect(cancel.getAttribute('aria-disabled')).not.toBe('true');
    await press(cancel);
    await waitFor(() => expect(dialog()).toBeNull());
    await act(async () => finish({ kind: 'signedIn', offerPasskey: false }));
    await wait(50);
    expect(api.everywhereSent).toEqual([]);
  });

  // AN ACCOUNT WITH NO PASSWORD proves it through Google: alone, or beside its passkey.
  describe('through Google', () => {
    const G = {
      google: 'Продовжити з Google',
      completing: 'Завершуємо підтвердження через Google.',
      failed: 'Підтвердження через Google не завершено.',
      reminder: 'Залишилася 1 хвилина.',
    };
    // A code is redeemed once per page, whoever asks: each return brings its own.
    let codes = 0;
    const callback = () => `/auth/callback?code=c${++codes}&state=s`;
    const timer = () => dialog()?.querySelector('[role="timer"]');
    const onlyGoogle = () => {
      google.on = true;
      api.googleLinked = true;
      api.passwordSet = false;
    };
    /** Back from Google in this tab, its sign-in `ago` seconds old. */
    async function back(ago = 0, path = callback()) {
      onlyGoogle();
      // As Cognito's: issued now, for a sign-in `ago` seconds old.
      const issued = Math.floor(Date.now() / 1000);
      api.claims = { ...api.claims, auth_time: issued - ago, iat: issued };
      carryReauthentication(sessionStorage);
      const view = mount(path);
      await waitFor(() => expect(view.router.state.location.pathname).toBe('/profile'));
      await waitFor(() => expect(dialog()).not.toBeNull());
      return view;
    }

    for (const passkeys of [[], 'google'] satisfies FakeApi['passkeys'][]) {
      it(`offers Google alone, with no check, when the list is ${JSON.stringify(passkeys)}`, async () => {
        onlyGoogle();
        api.passkeys = passkeys;
        await toTheStep();
        const panel = dialog()!;
        expect(text(panel)).toContain(E.title);
        expect(text(panel)).toContain(ME_EMAIL);
        expect(buttonIn(panel, G.google)).toBeDefined();
        expect(buttonIn(panel, E.confirm)).toBeUndefined();
        expect(panel.querySelector('[data-bot-check]')).toBeNull();
      });
    }

    it('leaves for Google naming the account, this tab marked, «Скасувати» busy', async () => {
      onlyGoogle();
      await toTheStep();
      await press(buttonIn(dialog(), G.google));
      await waitFor(() => expect(leaving.google).toHaveLength(1));
      expect(api.googleBegun).toEqual([{ sub: ME_USER_ID }]);
      expect(reauthenticationFor(sessionStorage)).toBe('signOutEverywhere');
      expect(buttonIn(dialog(), E.cancel)?.getAttribute('aria-disabled')).toBe('true');
      expect(buttonIn(dialog(), G.google)?.getAttribute('aria-disabled')).toBe('true');
    });

    it('offers Google, not the password, beside a passkey of an account with none', async () => {
      onlyGoogle();
      api.passkeys = [{ name: '', createdAt: '2026-07-01' }];
      signIn.address.mockImplementation(
        (_: string, __: string, ___: SignInDeps, onPasskey: (email: string) => unknown) => {
          onPasskey(ME_EMAIL);
          return new Promise(() => {});
        },
      );
      await toTheStep();
      expect(dialog()!.querySelector('[data-bot-check]')).not.toBeNull();
      pass();
      await press(buttonIn(dialog(), E.confirm));
      await waitFor(() => expect(text(dialog()!)).toContain(E.passkeyTitle));
      expect(buttonIn(dialog(), E.usePassword)).toBeUndefined();
      await press(buttonIn(dialog(), G.google));
      await waitFor(() => expect(leaving.google).toHaveLength(1));
      expect(api.googleBegun).toEqual([{ sub: ME_USER_ID }]);
    });

    it('holds the callback card while the code is redeemed, saying what it finishes', async () => {
      onlyGoogle();
      carryReauthentication(sessionStorage);
      const release = hold('/auth/google/complete');
      const view = mount(callback());
      // Still held a moment on, not only as first drawn.
      await wait(50);
      expect(text(view.view.container)).toContain(E.checking);
      expect(text(view.view.container)).toContain(G.completing);
      expect(view.router.state.location.pathname).toBe('/auth/callback');
      release();
      await waitFor(() => expect(view.router.state.location.pathname).toBe('/profile'));
    });

    // Back on /profile the step is confirmed, and nothing runs without the press.
    it('comes back to the confirmed state, and signs out only on the press', async () => {
      const view = await back();
      await waitFor(() => expect(text(dialog()!)).toContain(E.confirmedTitle));
      expect(text(dialog()!)).toContain(E.confirmedLead);
      expect(document.activeElement?.textContent).toBe(E.confirmedTitle);
      expect(reauthenticationFor(sessionStorage)).toBeUndefined();
      await wait(50);
      expect(api.everywhereSent).toEqual([]);
      await press(buttonIn(dialog(), E.action));
      await waitFor(() => expect(view.router.state.location.pathname).toBe('/sign-in'));
      expect(api.everywhereSent).toEqual([{ sub: ME_USER_ID }]);
    });

    it('uses up its arrival, so a reload of /profile opens nothing', async () => {
      const first = await back();
      expect(first.router.state.location.state).toBeNull();
      cleanup();
      await open('/profile');
      await wait(50);
      expect(dialog()).toBeNull();
      expect(api.everywhereSent).toEqual([]);
    });

    it('reads a callback this tab did not begin as a sign-in’s, and opens nothing', async () => {
      onlyGoogle();
      const view = mount(callback());
      await waitFor(() => expect(view.router.state.location.pathname).not.toBe('/auth/callback'));
      expect(view.router.state.location.pathname).not.toBe('/profile');
      expect(dialog()).toBeNull();
      expect(api.everywhereSent).toEqual([]);
    });

    for (const [name, refuse, path] of [
      ['a refused code', () => (api.googleComplete = 'refused'), callback],
      ['another account', () => (api.googleComplete = 'anotherAccount'), callback],
      ['a cancel at Google', () => undefined, () => '/auth/callback?error=access_denied&state=s'],
    ] as const) {
      it(`returns to the first state after ${name}, said, with no trip through logout`, async () => {
        refuse();
        leaving.site = SITE;
        api.logout = LOGOUT;
        await back(0, path());
        await waitFor(() => expect(alerts()).toContain(G.failed));
        expect(text(dialog()!)).toContain(E.title);
        expect(buttonIn(dialog(), G.google)).toBeDefined();
        expect(leaving.to).toEqual([]);
        expect(reauthenticationFor(sessionStorage)).toBeUndefined();
        expect(session.status()).toBe('signedIn');
      });
    }

    // The time left: whole minutes rounded up, seconds from 60, one reminder; the expired sentence
    // at zero.
    it('counts the window from the sign-in, then returns to the first state at zero', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true });
      await back(30);
      // The window the dialog counts: the session's sign-in in this device's clock, which the
      // token's whole-second `auth_time` trails; it still starts at the sign-in, 30 s back.
      expect(Math.abs(Date.now() / 1000 - 30 - session.authTime()!)).toBeLessThan(5);
      const until = (session.authTime()! + 300) * 1000;
      // To a moment `ms` before the window closes, half a second off any change of figure, so the
      // real time the clock also advances by cannot cross one.
      const to = (ms: number) =>
        act(async () => void vi.advanceTimersByTime(until - ms - Date.now()));
      await waitFor(() => expect(text(timer()!)).toBe('Залишилося 5\u00a0хв'));
      expect(statuses()).not.toContain(G.reminder);
      await to(240_500);
      expect(text(timer()!)).toBe('Залишилося 5\u00a0хв');
      await to(239_500);
      expect(text(timer()!)).toBe('Залишилося 4\u00a0хв');
      await to(60_500);
      expect(text(timer()!)).toBe('Залишилося 2\u00a0хв');
      expect(statuses()).not.toContain(G.reminder);
      await to(59_500);
      expect(text(timer()!)).toBe('Залишилося 60\u00a0с');
      expect(statuses()).toContain(G.reminder);
      await to(39_500);
      expect(text(timer()!)).toBe('Залишилося 40\u00a0с');
      await to(-500);
      expect(statuses()).toContain(E.expired);
      expect(document.activeElement?.textContent).toBe(E.expired);
      expect(text(dialog()!)).toContain(E.title);
      expect(buttonIn(dialog(), G.google)).toBeDefined();
      expect(timer()).toBeFalsy();
      expect(api.everywhereSent).toEqual([]);
    });

    // A window that ran out while the action was out is said once the action answers.
    it('returns to the first state when the window ran out during a failed action', async () => {
      await back(298);
      api.everywhere = ['failed'];
      const release = hold('/auth/sign-out/global');
      await press(buttonIn(dialog(), E.action));
      await wait(2500);
      release();
      await waitFor(() => expect(statuses()).toContain(E.expired));
      expect(text(dialog()!)).toContain(E.title);
    });

    // One sentence at a time: a press leaves the expired one behind, as «Підтвердити» does.
    it('drops the expired sentence once Google is pressed again', async () => {
      await back();
      api.everywhere = ['tooOld'];
      await press(buttonIn(dialog(), E.action));
      await waitFor(() => expect(statuses()).toContain(E.expired));
      failing.add('/auth/google/begin');
      await press(buttonIn(dialog(), G.google));
      await waitFor(() => expect(alerts()).toContain(G.failed));
      expect(statuses()).not.toContain(E.expired);
    });

    // A STOP before Google's page loads leaves this one here: nothing is bound for Google.
    it('lets go once a trip to Google is halted', async () => {
      const navigation = new EventTarget();
      const added = vi.spyOn(navigation, 'addEventListener');
      vi.stubGlobal('navigation', navigation);
      try {
        onlyGoogle();
        await toTheStep();
        await press(buttonIn(dialog(), G.google));
        await waitFor(() => expect(leaving.google).toHaveLength(1));
        // The dialog listens from an effect once it is bound for Google.
        await waitFor(() =>
          expect(added).toHaveBeenCalledWith('navigateerror', expect.any(Function)),
        );
        act(() => void navigation.dispatchEvent(new Event('navigateerror')));
        await waitFor(() =>
          expect(buttonIn(dialog(), E.cancel)?.getAttribute('aria-disabled')).toBeNull(),
        );
        expect(buttonIn(dialog(), G.google)?.getAttribute('aria-disabled')).toBeNull();
        expect(reauthenticationFor(sessionStorage)).toBeUndefined();
      } finally {
        vi.stubGlobal('navigation', undefined);
      }
    });

    // A trip abandoned by a reload ends there: a later callback in the tab is a sign-in's.
    it('forgets a mark the tab still carries when /profile loads', async () => {
      carryReauthentication(sessionStorage);
      await open('/profile');
      expect(reauthenticationFor(sessionStorage)).toBeUndefined();
    });

    // A region in place before its words, so the reminder is announced however late the step lands.
    it('inserts the reminder’s region empty, then fills it', async () => {
      // Each mutation that adds the reminder's words into a region already in the document.
      const filledInPlace: string[] = [];
      const seen = new MutationObserver((records) => {
        for (const record of records) {
          const region = record.target;
          if (!(region instanceof Element) || region.getAttribute('role') !== 'status') continue;
          for (const node of record.addedNodes) {
            if (node.textContent === G.reminder) filledInPlace.push(node.textContent);
          }
        }
      });
      seen.observe(document.body, { childList: true, subtree: true });
      try {
        await back(250);
        await waitFor(() => expect(statuses()).toContain(G.reminder));
        expect(filledInPlace).toEqual([G.reminder]);
      } finally {
        seen.disconnect();
      }
    });

    it('shows the time left on a failed action too, whichever proof came before it', async () => {
      // The proof is mocked, so the session's own sign-in carries the time it names.
      api.claims = { ...api.claims, auth_time: Math.floor(Date.now() / 1000) };
      await session.respond({});
      api.everywhere = ['failed'];
      signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
      await toThePassword();
      await typeAndConfirm();
      await waitFor(() => expect(alerts()).toContain(E.failed));
      expect(text(timer()!)).toBe('Залишилося 5\u00a0хв');
    });
  });
});

// «Видалити обліковий запис», the copy character for character. The day a 30-day deletion
// promises is the device's, the press on 30.10.2026 in Kyiv.
describe('deleting the account', () => {
  const D = {
    section: 'Видалення',
    title: 'Видалити обліковий запис',
    helper: 'Разом з ним видаляються портфель і способи входу. Спершу підтвердьте, що це ви.',
    open: 'Видалити обліковий запис…',
    superAdmin: 'Єдиного суперадміністратора видалити не можна.',
    confirmTitle: 'Видалити обліковий запис?',
    body: 'Видаляться портфель — активи, транзакції й ціни, які ви вводили, — і способи входу: пароль, ключі доступу, вхід через Google. З резервних копій бази дані зникнуть протягом 35 днів після видалення. Копію даних можна завантажити в Налаштуваннях.',
    nowMeans: '«Видалити одразу» — скасувати буде неможливо.',
    laterMeans:
      '«Видалити через 30 днів» — до кінця 29.11.2026 видалення можна скасувати: увійдіть і натисніть «Скасувати видалення».',
    typeToConfirm: `Введіть ${ME_EMAIL} для підтвердження`,
    now: 'Видалити одразу',
    later: 'Видалити через 30 днів',
    cancel: 'Скасувати',
    title2: 'Підтвердьте, що це ви',
    lead: 'Перш ніж видалити обліковий запис, підтвердьте вхід.',
    confirm: 'Підтвердити',
    passwordTitle: 'Введіть пароль',
    confirmedTitle: 'Ви підтвердили, що це ви',
    confirmedNow: 'Тепер можна видалити обліковий запис.',
    confirmedLater: 'Тепер можна запланувати видалення після 29.11.2026.',
    actionNow: 'Видалити обліковий запис',
    actionLater: 'Запланувати видалення',
    busyNow: 'Видаляємо…',
    busyLater: 'Плануємо видалення…',
    failedNow: 'Не вдалося видалити обліковий запис. Спробуйте ще раз.',
    failedLater: 'Не вдалося запланувати видалення. Спробуйте ще раз.',
    deleted: 'Обліковий запис видалено.',
    scheduled: (date: string) =>
      `Обліковий запис буде видалено після ${date}. Щоб скасувати, увійдіть до кінця цього дня й натисніть «Скасувати видалення».`,
    expired: 'Час на підтвердження минув. Підтвердьте ще раз.',
    google: 'Продовжити з Google',
  };
  const LOGOUT = 'https://auth.dev.quirenote.com/logout?client_id=c';
  const SITE = 'https://dev.quirenote.com';

  const dialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
  const buttonIn = (root: ParentNode | null, name: string) =>
    [...(root?.querySelectorAll('button') ?? [])].find((b) => text(b) === name);
  const press = async (el: HTMLElement | undefined) => {
    expect(el, 'nothing to press').toBeDefined();
    el!.focus();
    await act(async () => void fireEvent.click(el!));
  };
  const pass = (token = 'token') => act(() => check.props!.onToken(token));
  const alerts = () => [...(dialog()?.querySelectorAll('[role="alert"]') ?? [])].map(text);
  const field = () => dialog()!.querySelector<HTMLInputElement>('input:not([type="password"])')!;
  /** What the panel shows, without the words only a screen reader hears. */
  const visible = (el: Element) => {
    const copy = el.cloneNode(true) as Element;
    copy.querySelectorAll('.sr-only').forEach((n) => n.remove());
    return text(copy);
  };
  const landed = (view: { view: { container: HTMLElement } }, line: string) =>
    waitFor(() => expect(text(view.view.container)).toContain(line));

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-10-30T09:00:00Z'),
      shouldAdvanceTime: true,
    });
  });

  async function toTheConfirmation() {
    const view = await open();
    await press(buttonIn(view.main(), D.open));
    return view;
  }
  /** The confirmation armed and one timing pressed, answered with no passkey: the password step. */
  async function toThePassword(timing: string) {
    signIn.address.mockResolvedValue({ kind: 'password', email: ME_EMAIL });
    const view = await toTheConfirmation();
    fireEvent.change(field(), { target: { value: ME_EMAIL } });
    await press(buttonIn(dialog(), timing));
    pass();
    await press(buttonIn(dialog(), D.confirm));
    await waitFor(() => expect(text(dialog()!)).toContain(D.passwordTitle));
    return view;
  }
  async function typeAndConfirm(password = 'secret') {
    signIn.password.mockResolvedValue({ kind: 'signedIn', offerPasskey: false });
    const input = dialog()!.querySelector<HTMLInputElement>('input[type="password"]')!;
    fireEvent.change(input, { target: { value: password } });
    pass();
    await press(buttonIn(dialog(), D.confirm));
  }

  it('stands last, in a «Видалення» card, whose outline button opens the confirmation', async () => {
    const { main } = await open();
    const page = text(main());
    expect(page.indexOf(D.section)).toBeGreaterThan(page.indexOf(p.sections.signIn));
    const card = [...main().querySelectorAll('div')].find(
      (c) => text(c).startsWith(D.section) && buttonIn(c, D.open),
    );
    expect(card, 'no «Видалення» card holds the trigger').toBeDefined();
    expect(text(card!)).toContain(D.title);
    expect(text(card!)).toContain(D.helper);
    expect(dialog()).toBeNull();
  });

  // The only super-admin is refused before any press, with no trigger.
  it('refuses the only super-admin in the card, with no button', async () => {
    api.role = 'super_admin';
    api.soleSuperAdmin = true;
    const { main } = await open();
    expect(text(main())).toContain(D.superAdmin);
    expect(text(main())).not.toContain(D.helper);
    expect(buttonIn(main(), D.open)).toBeUndefined();
  });

  it('offers it to a super-admin who is not the only one', async () => {
    api.role = 'super_admin';
    const { main } = await open();
    expect(buttonIn(main(), D.open)).toBeDefined();
  });

  // The address arms both timings, as typed whatever its case and edge spaces.
  it('opens with focus in the field, both timings unarmed until the address is typed', async () => {
    await toTheConfirmation();
    const panel = dialog()!;
    for (const line of [D.confirmTitle, D.body, D.nowMeans, D.laterMeans, D.typeToConfirm]) {
      expect(visible(panel)).toContain(line);
    }
    const link = [...panel.querySelectorAll('a')].find((a) => text(a).startsWith('Налаштуваннях'));
    expect(link?.getAttribute('href')).toBe('/settings');
    expect(document.activeElement).toBe(field());
    expect([...panel.querySelectorAll('button')].map(text)).toEqual([D.now, D.later, D.cancel]);
    expect(buttonIn(panel, D.now)!.disabled).toBe(true);
    expect(buttonIn(panel, D.later)!.disabled).toBe(true);
    fireEvent.change(field(), { target: { value: ME_EMAIL.slice(1) } });
    expect(buttonIn(panel, D.now)!.disabled).toBe(true);
    fireEvent.change(field(), { target: { value: `  ${ME_EMAIL.toUpperCase()} ` } });
    expect(buttonIn(panel, D.now)!.disabled).toBe(false);
    expect(buttonIn(panel, D.later)!.disabled).toBe(false);
  });

  it('closes on «Скасувати» and on Escape, sending nothing', async () => {
    const { main } = await toTheConfirmation();
    await press(buttonIn(dialog(), D.cancel));
    await waitFor(() => expect(dialog()).toBeNull());
    await press(buttonIn(main(), D.open));
    fireEvent.keyDown(dialog()!, { key: 'Escape' });
    await waitFor(() => expect(dialog()).toBeNull());
    expect(api.deletionSent).toEqual([]);
  });

  // Either timing reaches the same step, with deletion's own lead.
  it.each([D.now, D.later])('swaps «%s» to the re-authentication step', async (timing) => {
    await toTheConfirmation();
    fireEvent.change(field(), { target: { value: ME_EMAIL } });
    await press(buttonIn(dialog(), timing));
    expect(text(dialog()!)).toContain(D.title2);
    expect(text(dialog()!)).toContain(D.lead);
    expect(dialog()!.querySelector('[data-bot-check]')).not.toBeNull();
    expect(api.deletionSent).toEqual([]);
  });

  // RFC 9470 §3: the proof runs the deletion at once; the landing says what became of it.
  it('deletes at once once the password proves it, and lands saying so', async () => {
    const view = await toThePassword(D.now);
    const release = hold('/me/deletion');
    await typeAndConfirm();
    await waitFor(() => expect(buttonIn(dialog(), D.busyNow)).toBeDefined());
    expect(buttonIn(dialog(), D.busyNow)!.getAttribute('aria-disabled')).toBe('true');
    // A sent deletion cannot be recalled: Escape is inert while it runs.
    fireEvent.keyDown(dialog()!, { key: 'Escape' });
    expect(dialog()).not.toBeNull();
    release();
    await waitFor(() => expect(view.router.state.location.pathname).toBe('/sign-in'));
    await landed(view, D.deleted);
    expect(api.deletionSent).toEqual([{ timing: 'now' }]);
    expect(session.status()).toBe('signedOut');
  });

  // A read answered in the deletion's window, its rows gone and its identity not yet, is held as an
  // answer; the landing drops it, or it would stand over `/sign-in`, signed out.
  it.each([
    [D.now, D.busyNow, D.deleted],
    [D.later, D.busyLater, D.scheduled('29.11.2026')],
  ])(
    'lands «%s» saying so even when a read met the gate while it ran',
    async (timing, busy, line) => {
      const view = await toThePassword(timing);
      const release = hold('/me/deletion');
      await typeAndConfirm();
      await waitFor(() => expect(buttonIn(dialog(), busy)).toBeDefined());
      act(() => showAnswer({ answer: 'noApplication', email: ME_EMAIL }));
      release();
      await waitFor(() => expect(view.router.state.location.pathname).toBe('/sign-in'));
      await landed(view, line);
      expect(text(view.view.container)).not.toContain(uk.auth.noApplication.title);
    },
  );

  // Through Cognito's logout the page sets out from here; a Stop leaves it, and no answer may
  // stand over it saying who is signed in.
  it('drops an answer held while the rows went when it leaves through Cognito’s logout', async () => {
    api.logout = LOGOUT;
    leaving.site = SITE;
    const view = await toThePassword(D.now);
    const release = hold('/me/deletion');
    await typeAndConfirm();
    await waitFor(() => expect(buttonIn(dialog(), D.busyNow)).toBeDefined());
    act(() => showAnswer({ answer: 'noApplication', email: ME_EMAIL }));
    release();
    await waitFor(() => expect(leaving.to).toHaveLength(1));
    await wait(50);
    expect(text(view.view.container)).not.toContain(uk.auth.noApplication.title);
  });

  // A 202 whose day no calendar has is no day to promise.
  it('says a schedule that named no calendar day failed', async () => {
    api.deletionDate = '2026-02-30';
    await toThePassword(D.later);
    await typeAndConfirm();
    await waitFor(() => expect(alerts()).toContain(D.failedLater));
  });

  it('schedules it once the password proves it, the landing naming the stored day', async () => {
    // The landing names the day the API stored, which wins over the device's.
    api.deletionDate = '2026-12-01';
    const view = await toThePassword(D.later);
    const release = hold('/me/deletion');
    await typeAndConfirm();
    await waitFor(() => expect(buttonIn(dialog(), D.busyLater)).toBeDefined());
    release();
    await waitFor(() => expect(view.router.state.location.pathname).toBe('/sign-in'));
    await landed(view, D.scheduled('01.12.2026'));
    expect(api.deletionSent).toEqual([{ timing: 'later' }]);
    expect(session.status()).toBe('signedOut');
  });

  // GOOGLE ON: the page leaves through Cognito's logout, the cause carried across it in the tab.
  it.each([
    [D.now, { kind: 'deleted' }],
    [D.later, { kind: 'scheduled', date: '2026-11-29' }],
  ])('leaves «%s» through Cognito’s logout carrying %j', async (timing, cause) => {
    api.logout = LOGOUT;
    leaving.site = SITE;
    const view = await toThePassword(timing);
    await typeAndConfirm();
    await waitFor(() => expect(leaving.to).toHaveLength(1));
    expect(new URL(leaving.to[0]!).searchParams.get('logout_uri')).toBe(`${SITE}/sign-in`);
    expect(leaving.causes).toEqual([cause]);
    expect(view.router.state.location.pathname).toBe('/profile');
  });

  // A failure keeps the proof; the confirmed state's press asks again with no new one.
  it.each([
    [D.now, D.failedNow, D.actionNow, 'now'],
    [D.later, D.failedLater, D.actionLater, 'later'],
  ])(
    'lands a failed «%s» on the confirmed state, whose press asks again',
    async (timing, failed, action, sent) => {
      api.deletions = ['failed'];
      const view = await toThePassword(timing);
      await typeAndConfirm();
      await waitFor(() => expect(alerts()).toContain(failed));
      expect(text(dialog()!)).toContain(D.confirmedTitle);
      await press(buttonIn(dialog(), action));
      await waitFor(() => expect(view.router.state.location.pathname).toBe('/sign-in'));
      expect(api.deletionSent).toEqual([{ timing: sent }, { timing: sent }]);
      expect(signIn.password).toHaveBeenCalledTimes(1);
    },
  );

  it('returns a sign-in past its five minutes to the first state, saying so', async () => {
    api.deletions = ['tooOld'];
    await toThePassword(D.now);
    await typeAndConfirm();
    await waitFor(() => expect(text(dialog()!)).toContain(D.expired));
    expect(text(dialog()!)).toContain(D.lead);
    expect(session.status()).toBe('signedIn');
  });

  // The API's refusal stands over the page's read: another super-admin left meanwhile.
  it('says the only super-admin’s refusal, and reads the account again', async () => {
    api.role = 'super_admin';
    api.deletions = ['sole'];
    await toThePassword(D.now);
    const reads = () =>
      api.seen.filter((r) => r.method === 'GET' && r.path === '/me/account').length;
    const before = reads();
    await typeAndConfirm();
    await waitFor(() => expect(alerts()).toContain(D.superAdmin));
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
    expect(session.status()).toBe('signedIn');
  });

  describe('through Google', () => {
    let codes = 0;
    const callback = () => `/auth/callback?code=d${++codes}&state=s`;
    const onlyGoogle = () => {
      google.on = true;
      api.googleLinked = true;
      api.passwordSet = false;
    };

    it.each([
      [D.now, 'delete:now'],
      [D.later, 'delete:later'],
    ])('leaves for Google from «%s», this tab marked %s', async (timing, mark) => {
      onlyGoogle();
      await toTheConfirmation();
      fireEvent.change(field(), { target: { value: ME_EMAIL } });
      await press(buttonIn(dialog(), timing));
      await press(buttonIn(dialog(), D.google));
      await waitFor(() => expect(leaving.google).toHaveLength(1));
      expect(reauthenticationFor(sessionStorage)).toBe(mark);
    });

    // The card refuses the only super-admin before any press, and a return from Google opens nothing.
    it('opens nothing for the only super-admin back from Google', async () => {
      onlyGoogle();
      api.role = 'super_admin';
      api.soleSuperAdmin = true;
      carryReauthentication(sessionStorage, 'delete:now');
      const view = mount(callback());
      await waitFor(() => expect(view.router.state.location.pathname).toBe('/profile'));
      await waitFor(() => expect(text(view.main())).toContain(D.superAdmin));
      await wait(50);
      expect(dialog()).toBeNull();
      // The return is spent: an account read later that no longer names them opens nothing.
      api.soleSuperAdmin = false;
      await act(() => view.client.invalidateQueries());
      await waitFor(() => expect(text(view.main())).toContain(D.helper));
      await wait(50);
      expect(dialog()).toBeNull();
    });

    // Back on /profile the deletion is confirmed, and nothing runs without the press.
    it.each([
      ['delete:now', D.confirmedNow, D.actionNow, 'now'],
      ['delete:later', D.confirmedLater, D.actionLater, 'later'],
    ] as const)(
      'comes back from %s confirmed, deleting only on the press',
      async (mark, lead, action, sent) => {
        onlyGoogle();
        carryReauthentication(sessionStorage, mark);
        const view = mount(callback());
        await waitFor(() => expect(view.router.state.location.pathname).toBe('/profile'));
        await waitFor(() => expect(text(dialog() ?? document.body)).toContain(D.confirmedTitle));
        expect(text(dialog()!)).toContain(lead);
        await wait(50);
        expect(api.deletionSent).toEqual([]);
        await press(buttonIn(dialog(), action));
        await waitFor(() => expect(view.router.state.location.pathname).toBe('/sign-in'));
        expect(api.deletionSent).toEqual([{ timing: sent }]);
      },
    );
  });
});
