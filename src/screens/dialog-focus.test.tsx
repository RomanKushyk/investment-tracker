// @vitest-environment jsdom
// A confirmed asset delete takes its row away, so the invoker is gone and the dialog names where
// focus goes: the next asset's «Змінити», else the previous one's, else «Додати актив» (APG,
// Dialog: focus goes to another element that provides logical work flow).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, type FakeApi } from '../__fixtures__/fake-api';
import { uk } from '../i18n/messages';

vi.mock('sonner', () => ({
  Toaster: () => null,
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  }),
}));

const SEED = buildSeedBackup('2026-07-28T12:00:00');

let api: FakeApi;
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
vi.mock('../components/charts/YieldLines', () => ({ YieldLines: () => null }));

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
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
const { useDraft } = await import('../state/draft');

function serve(assets: Asset[]) {
  const ids = new Set(assets.map((a) => a.id));
  api = fakeApi(
    {
      assets,
      transactions: (SEED.transactions as Transaction[]).filter((t) => ids.has(t.assetId)),
      prices: SEED.prices.filter((p) => ids.has(p.assetId)),
    },
    { today: '2026-07-28' },
  );
}

beforeEach(() => serve(SEED.assets as Asset[]));
afterEach(() => {
  cleanup();
  useDraft.setState(useDraft.getInitialState(), true);
  wide = true;
});

function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const find = (name: string) => screen.findByRole('button', { name }, { timeout: 5000 });

/** The assets' names in the order the screen draws them, read off their «Змінити» buttons. */
const names = () => {
  const lead = uk.assets.editAria('');
  return screen
    .getAllByRole('button')
    .map((b) => b.getAttribute('aria-label') ?? '')
    .filter((label) => label.startsWith(lead))
    .map((label) => label.slice(lead.length));
};

/** Presses «Редагувати», and gives the assets' names once their buttons are drawn. */
async function startEditing() {
  fireEvent.click(await find(uk.edit.edit));
  await waitFor(() => expect(names().length).toBeGreaterThan(0));
  return names();
}

/** Deletes `asset` by its «Видалити», as the keyboard does, and confirms. */
async function confirmDelete(asset: string) {
  const remove = await find(uk.assets.deleteAria(asset));
  remove.focus();
  fireEvent.click(remove);
  const dialog = await screen.findByRole('alertdialog');
  fireEvent.click(within(dialog).getByRole('button', { name: uk.assets.deleteAction }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
}

const editOf = (asset: string) => screen.getByLabelText(uk.assets.editAria(asset));

describe.each([
  ['desktop', true],
  ['360', false],
])('/portfolio at %s, a confirmed asset delete', (_width, desktop) => {
  it('moves focus to the next asset’s «Змінити»', async () => {
    wide = desktop;
    open('/portfolio');
    const [first, second] = await startEditing();
    await confirmDelete(first);
    await waitFor(() => expect(document.activeElement).toBe(editOf(second)));
  });

  it('moves focus to the previous asset’s «Змінити» when the last one went', async () => {
    wide = desktop;
    open('/portfolio');
    const all = await startEditing();
    await confirmDelete(all[all.length - 1]);
    await waitFor(() => expect(document.activeElement).toBe(editOf(all[all.length - 2])));
  });

  it('moves focus to «Додати актив» when it was the only one', async () => {
    wide = desktop;
    serve([SEED.assets[0] as Asset]);
    open('/portfolio');
    const [only] = await startEditing();
    await confirmDelete(only);
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: uk.assets.add })),
    );
  });
});
