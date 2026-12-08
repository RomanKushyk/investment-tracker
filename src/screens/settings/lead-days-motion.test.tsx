// @vitest-environment jsdom
// Automation's lead time (forms-and-dialogs.md § Перенесено): its error fades and slides in over
// 220 ms. Mounted on the seed through the router and a fake of the API.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { RouterProvider } from '../../__fixtures__/router';
import { fakeApi, type FakeApi } from '../../__fixtures__/fake-api';
import { uk } from '../../i18n/messages';

const SEED = buildSeedBackup('2026-07-28T12:00:00');

let api: FakeApi;
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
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
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
afterAll(() => vi.unstubAllGlobals());

const { routes } = await import('../../routes');

afterEach(cleanup);

async function open() {
  api = fakeApi(
    {
      assets: SEED.assets as Asset[],
      transactions: SEED.transactions as Transaction[],
      prices: SEED.prices,
    },
    { today: '2026-07-28' },
  );
  const client = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries: ['/settings'] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(
    () => {
      expect(document.querySelector('main h1')).not.toBeNull();
      expect(client.isFetching()).toBe(0);
    },
    { timeout: 3_000 },
  );
}

describe('the lead time’s error', () => {
  it('fades and slides in over 220 ms', async () => {
    await open();
    const field = screen.getByLabelText(uk.settings.reminders.leadAriaLabel);
    fireEvent.change(field, { target: { value: 'abc' } });
    const list = screen.getByText(uk.settings.reminders.leadInvalid).className.split(/\s+/);
    expect(list).toEqual(
      expect.arrayContaining(['animate-in', 'fade-in', 'slide-in-from-top-1', 'duration-220']),
    );
    expect(list).not.toContain('duration-200');
  });
});

// forms-and-dialogs.md § Signed: the sub-rows below the reminders switch reveal and hide with
// their height over 300 ms, so the rows under them follow and do not jump.
describe('Automation’s sub-rows', () => {
  const foldOf = (el: Element | null) => {
    for (let n = el; n !== null; n = n.parentElement) {
      if (n.classList.contains('transition-[grid-template-rows]')) return n;
    }
    return null;
  };

  it('folds their height over 300 ms with the reminders switch, both ways', async () => {
    await open();
    const gate = screen.getByRole('switch', { name: uk.settings.reminders.title });

    fireEvent.click(gate);
    const shut = foldOf(screen.getByText(uk.settings.reminders.leadTitle));
    expect(shut).not.toBeNull();
    expect(shut!.className.split(/\s+/)).toEqual(
      expect.arrayContaining(['grid-rows-[0fr]', 'duration-300', 'ease-soft']),
    );

    fireEvent.click(gate);
    const opened = foldOf(screen.getByText(uk.settings.reminders.leadTitle));
    expect(opened!.className.split(/\s+/)).toEqual(
      expect.arrayContaining([
        'grid-rows-[1fr]',
        'starting:grid-rows-[0fr]',
        'duration-300',
        'ease-soft',
      ]),
    );
  });
});
