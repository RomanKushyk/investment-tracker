// @vitest-environment jsdom
// The import over the API, driven through the row and its dialog (*Cloud target*): the safety backup
// comes from the API's export and goes to the browser before anything is staged, the diff is the
// file against what the API holds now, and a dataset that moved since the person looked is shown
// again, not replaced behind their back. A rejected file sends nothing.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildBackup } from '@quirenote/core/backup/json';
import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { fakeApi, type FakeApi } from '../../__fixtures__/fake-api';
import { uk } from '../../i18n/messages';

let api: FakeApi;
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
// A getter, since `useIsDesktop` keeps the first list it gets.
let wide = true;
let reduce = false;
vi.stubGlobal('matchMedia', (query: string) => ({
  get matches() {
    if (query.includes('prefers-reduced-motion')) return reduce;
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
// The browser's side of a download: what reached it, and in what order against the API's requests.
const saved: { name: string; text: string; after: number }[] = [];
vi.mock('../../lib/download', () => ({
  saveTextFile: vi.fn(async (name: string, text: string) => {
    saved.push({ name, text, after: api.seen.length });
    return 'saved';
  }),
}));
afterAll(() => vi.unstubAllGlobals());

const { ImportRow } = await import('./ImportRow');
const { session } = await import('../../auth/app');
const { useSettings } = await import('../../state/settings');

const SEED = buildSeedBackup('2026-07-28T12:00:00');
const TODAY = '2026-07-28';
const seedRows = () => ({
  assets: SEED.assets as Asset[],
  transactions: SEED.transactions as Transaction[],
  prices: SEED.prices,
});
/** The seed's file, as a person's disk holds it. */
const fileOf = (text = JSON.stringify(SEED), name = 'quirenote-backup.json') =>
  new File([text], name, { type: 'application/json' });

beforeEach(async () => {
  api = fakeApi(
    {
      assets: SEED.assets.slice(0, 2) as Asset[],
      transactions: SEED.transactions.slice(0, 2) as Transaction[],
      prices: [],
    },
    { today: TODAY },
  );
  saved.length = 0;
  await session.restore();
});
afterEach(() => {
  cleanup();
  useSettings.setState(useSettings.getInitialState(), true);
  wide = true;
});

function mount() {
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <ImportRow />
    </QueryClientProvider>,
  );
  const pick = async (file: File) => {
    const input = view.container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
  };
  return { ...view, pick };
}

const confirm = () => screen.findByRole('button', { name: uk.importing.preview.confirm });
const requests = (method: string, prefix: string) =>
  api.seen.filter((r) => r.method === method && r.path.startsWith(prefix));

describe('picking a file', () => {
  it('shows the diff of the file against what the API holds, and writes nothing', async () => {
    const { pick } = mount();

    await pick(fileOf());

    expect(await screen.findByRole('alertdialog')).toBeTruthy();
    expect(api.seen.map((r) => `${r.method} ${r.path}`)).toEqual(['GET /state']);
    expect(api.rows.assets).toHaveLength(2);
  });

  // S1 nested: transparent with the dashed `faint` edge alone at r16, so no fill sits on glass.
  it('draws the diff in a transparent panel on a dashed `faint` edge at r16', async () => {
    const { pick } = mount();

    await pick(fileOf());

    const panel = (await screen.findByText(uk.importing.preview.diffLabel)).parentElement;
    const list = panel?.className.split(/\s+/) ?? [];
    expect(list).toEqual(
      expect.arrayContaining(['rounded-2xl', 'border', 'border-dashed', 'border-faint']),
    );
    expect(list.filter((c) => c.startsWith('bg-'))).toEqual([]);
  });

  it('reports a file the importer refuses, and sends no request but the read', async () => {
    const broken = JSON.parse(JSON.stringify(SEED)) as { assets: Record<string, unknown>[] };
    broken.assets[0].createdAt = '2026-02-03T10:00:00Z';
    const { pick } = mount();

    await pick(fileOf(JSON.stringify(broken)));

    expect(await screen.findByText(uk.importing.report.title)).toBeTruthy();
    expect(api.seen.every((r) => r.method === 'GET')).toBe(true);
  });

  it('reports a file whose ids the API would refuse, before staging anything', async () => {
    // A seed id such as 'reit' passes the importer and fails the API’s UUID door.
    const legacy = buildBackup(
      [{ ...SEED.assets[0], id: 'reit' }] as Asset[],
      [],
      [],
      undefined,
      '2026-07-28T12:00:00',
    );
    const { pick } = mount();

    await pick(fileOf(JSON.stringify(legacy)));

    expect(await screen.findByText(uk.importing.report.title)).toBeTruthy();
    expect(requests('POST', '/imports')).toEqual([]);
  });
});

// forms-and-dialogs.md § Перенесено, the import panel's and the diff's motion. A leaving line
// unmounts on a timer, never `animationend` (*Interaction rules*).
describe('the motion', () => {
  const ENTER = ['animate-in', 'fade-in', 'slide-in-from-top-1', 'duration-220'];
  const LEAVE = ['animate-out', 'fade-out', 'duration-220', 'fill-mode-forwards'];
  const classes = (el: Element) => el.className.split(/\s+/);
  // The refusal line, not the status a Button carries right after itself.
  const line = () =>
    screen.queryAllByRole('status').find((s) => s.previousElementSibling?.tagName !== 'BUTTON') ??
    null;
  const wrongFile = () => new File(['x'], 'notes.txt', { type: 'text/plain' });

  afterEach(() => {
    vi.useRealTimers();
    reduce = false;
  });

  // The same file refused again is a new refusal: the line enters again and holds its full time.
  it('enters again and holds its full time when the same file is refused twice', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { pick } = mount();
    await pick(wrongFile());
    const first = line();
    act(() => vi.advanceTimersByTime(4900));
    await pick(wrongFile());
    expect(line()).not.toBe(first);
    expect(classes(line()!)).toEqual(expect.arrayContaining(ENTER));
    act(() => vi.advanceTimersByTime(4999));
    expect(classes(line()!)).toEqual(expect.arrayContaining(ENTER));
    act(() => vi.advanceTimersByTime(1));
    expect(classes(line()!)).toEqual(expect.arrayContaining(LEAVE));
  });

  it('enters again when a refusal arrives while the last one is leaving', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { pick } = mount();
    await pick(wrongFile());
    act(() => vi.advanceTimersByTime(5100));
    expect(classes(line()!)).toEqual(expect.arrayContaining(LEAVE));
    await pick(new File([], 'empty.json', { type: 'application/json' }));
    expect(classes(line()!)).toEqual(expect.arrayContaining(ENTER));
    act(() => vi.advanceTimersByTime(4999));
    expect(line()).not.toBeNull();
  });

  // Under reduced motion there is no fade to wait for, so the line's space goes with it.
  it('unmounts at once when it times out under reduced motion', async () => {
    reduce = true;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { pick } = mount();
    await pick(wrongFile());
    act(() => vi.advanceTimersByTime(5000));
    act(() => vi.advanceTimersByTime(0));
    expect(line()).toBeNull();
  });

  it('fades and slides the rejection line in over 220 ms', async () => {
    const { pick } = mount();
    await pick(wrongFile());
    expect(classes(line()!)).toEqual(expect.arrayContaining(ENTER));
    expect(classes(line()!)).not.toContain('duration-200');
  });

  it('fades the rejection line out over 220 ms when it times out, then unmounts it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { pick } = mount();
    await pick(wrongFile());
    act(() => vi.advanceTimersByTime(5000));
    expect(classes(line()!)).toEqual(expect.arrayContaining(LEAVE));
    act(() => vi.advanceTimersByTime(219));
    expect(line()).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(line()).toBeNull();
  });

  it('fades the rejection line out over 220 ms when the next file is picked', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { pick } = mount();
    await pick(wrongFile());
    await pick(fileOf());
    expect(classes(line()!)).toEqual(expect.arrayContaining(LEAVE));
    act(() => vi.advanceTimersByTime(220));
    expect(line()).toBeNull();
  });

  // The fold is the line's parent's parent, and not keyed: a repeat refusal re-keys the line alone,
  // so its height does not dip.
  it('folds the rejection line’s height over 220 ms as it comes and goes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { pick } = mount();
    await pick(wrongFile());
    const fold = line()!.parentElement!.parentElement!;
    expect(classes(fold)).toEqual(
      expect.arrayContaining([
        'grid',
        'transition-[grid-template-rows]',
        'duration-220',
        'ease-soft',
        'grid-rows-[1fr]',
        'starting:grid-rows-[0fr]',
      ]),
    );
    await pick(wrongFile());
    expect(line()!.parentElement!.parentElement).toBe(fold);
    act(() => vi.advanceTimersByTime(5000));
    expect(classes(fold)).toContain('grid-rows-[0fr]');
  });

  it('folds the diff’s warnings in over 300 ms', async () => {
    const { pick } = mount();
    await pick(fileOf());
    await screen.findByRole('alertdialog');
    api.rows.transactions.push(SEED.transactions[2] as Transaction);
    api.version += 1;
    fireEvent.click(await confirm());

    let fold: Element | null = (await screen.findByText(uk.importing.warning.dataMoved))
      .parentElement;
    while (fold !== null && !fold.classList.contains('transition-[grid-template-rows]')) {
      fold = fold.parentElement;
    }
    expect(fold).not.toBeNull();
    expect(classes(fold!)).toEqual(
      expect.arrayContaining(['grid-rows-[1fr]', 'duration-300', 'ease-soft']),
    );
    expect(classes(fold!.firstElementChild!.firstElementChild!)).toEqual(
      expect.arrayContaining(['fade-in', 'duration-300']),
    );
  });

  it('fades and slides the diff’s rows in over 220 ms', async () => {
    const { pick } = mount();
    await pick(fileOf());
    await screen.findByText(uk.importing.preview.diffLabel);
    const rows = [...document.querySelectorAll<HTMLElement>('[style*="animation-delay"]')];
    expect(rows.length).toBeGreaterThan(1);
    for (const row of rows) {
      expect(classes(row)).toEqual(expect.arrayContaining(ENTER));
      expect(classes(row)).not.toContain('duration-200');
    }
  });
});

// W1: the drawn order is the focus order, switched by the shell at md and never by the dialog's
// own width: the action first below md, the dismissive one leading at md and up.
describe('the buttons', () => {
  const p = uk.importing.preview;
  const r = uk.importing.report;
  const broken = () => {
    const file = JSON.parse(JSON.stringify(SEED)) as { assets: Record<string, unknown>[] };
    file.assets[0].createdAt = '2026-02-03T10:00:00Z';
    return fileOf(JSON.stringify(file));
  };
  it.each([
    ['the preview', false, fileOf, [p.confirm, p.cancel]],
    ['the preview', true, fileOf, [p.cancel, p.confirm]],
    ['the report', false, broken, [r.another, r.close]],
    ['the report', true, broken, [r.close, r.another]],
  ])('%s orders them by the shell (desktop %s)', async (_, desktop, file, buttons) => {
    wide = desktop;
    const { pick } = mount();
    await pick(file());
    const action = await screen.findByRole('button', { name: buttons[desktop ? 1 : 0] });
    // The buttons only: a busy one's status sits beside it.
    const row = [...action.parentElement!.children].filter((b) => b.tagName === 'BUTTON');
    expect(row.map((b) => b.textContent)).toEqual(buttons);
  });
});

describe('confirming', () => {
  it('hands the browser the safety backup first, then stages the parts and commits under the tag', async () => {
    const { pick } = mount();
    await pick(fileOf());

    fireEvent.click(await confirm());

    await waitFor(() => expect(api.rows.assets).toHaveLength(4));
    expect(api.rows).toEqual(seedRows());
    // The safety backup is the dataset the API held, and it was saved before the import began.
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toMatch(/^quirenote-before-import-/);
    const firstImportRequest = api.seen.findIndex((r) => r.path.startsWith('/imports'));
    expect(saved[0].after).toBeLessThanOrEqual(firstImportRequest);
    expect(JSON.parse(saved[0].text)).toMatchObject({
      assets: [{ id: SEED.assets[0].id }, { id: SEED.assets[1].id }],
    });
    expect(requests('POST', '/imports/')).toHaveLength(1);
    expect(requests('POST', '/imports/')[0].headers['if-match']).toBe('"0"');
  });

  it('restores the default currency the file carries when the opt-in is ticked, and nothing else of the settings', async () => {
    const before = useSettings.getState();
    const { pick } = mount();
    await pick(fileOf(JSON.stringify({ ...SEED, settings: { currency: 'USD' } })));
    expect(await screen.findByText(uk.importing.settingsOptInHelper('$ USD'))).toBeTruthy();

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(await confirm());

    await waitFor(() => expect(useSettings.getState().defaultCurrency).toBe('USD'));
    const { defaultCurrency, currency, ...kept } = useSettings.getState();
    const { defaultCurrency: wasDefault, currency: wasCurrency, ...was } = before;
    expect([defaultCurrency, currency, wasDefault, wasCurrency]).toEqual([
      'USD',
      'USD',
      'UAH',
      'UAH',
    ]);
    expect(kept).toEqual(was);
  });

  it('shows the diff again, and replaces nothing, when the dataset moved since it was shown', async () => {
    const { pick } = mount();
    await pick(fileOf());
    await screen.findByRole('alertdialog');
    // Another tab recorded a transaction while the dialog was open.
    api.rows.transactions.push(SEED.transactions[2] as Transaction);
    api.version += 1;

    fireEvent.click(await confirm());

    expect(await screen.findByText(uk.importing.warning.dataMoved)).toBeTruthy();
    expect(requests('POST', '/imports')).toEqual([]);
    expect(api.rows.transactions).toHaveLength(3);

    // Confirmed against the diff now shown, it goes through.
    fireEvent.click(await confirm());
    await waitFor(() => expect(api.rows.transactions).toHaveLength(25));
  });

  it('shows the diff again, and replaces nothing, when the dataset changed with no row added or removed', async () => {
    const { pick } = mount();
    await pick(fileOf());
    await screen.findByRole('alertdialog');
    // Another tab edited a transaction and renamed an asset: the same ids, the same counts.
    const [first] = api.rows.transactions;
    api.rows.transactions[0] = { ...first, amount: first.amount + 1000 };
    api.rows.assets[0] = { ...api.rows.assets[0], name: 'Renamed elsewhere' };
    api.version += 1;

    fireEvent.click(await confirm());

    expect(await screen.findByText(uk.importing.warning.dataMoved)).toBeTruthy();
    expect(requests('POST', '/imports')).toEqual([]);
    expect(saved).toEqual([]);
    expect(api.rows.assets[0].name).toBe('Renamed elsewhere');
    expect(api.rows.transactions[0].amount).toBe(first.amount + 1000);

    // Confirmed against the diff now shown, it goes through.
    fireEvent.click(await confirm());
    await waitFor(() => expect(api.rows).toEqual(seedRows()));
  });

  it('shows the diff again, and closes the import, when the commit is refused for a stale tag', async () => {
    api.beforeCommit = (a) => {
      // Another tab wrote between the safety backup and the commit.
      a.beforeCommit = undefined;
      a.rows.transactions.push(SEED.transactions[2] as Transaction);
      a.version += 1;
    };
    const { pick } = mount();
    await pick(fileOf());

    fireEvent.click(await confirm());

    expect(await screen.findByText(uk.importing.warning.dataMoved)).toBeTruthy();
    // The import that could not commit is closed, and the dataset is the one the other tab left.
    expect(requests('DELETE', '/imports/')).toHaveLength(1);
    expect(api.rows.assets).toHaveLength(2);
    expect(api.rows.transactions).toHaveLength(3);

    fireEvent.click(await confirm());
    await waitFor(() => expect(api.rows.assets).toHaveLength(4));
    expect(api.rows.transactions).toHaveLength(25);
  });
});
