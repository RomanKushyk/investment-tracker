// @vitest-environment jsdom
// notices-and-toasts.md § Signed: a dismissed reminder folds its height away over 220 ms and the
// rows below slide up, where they jumped; the last one takes the card and its 22 px with it. The
// store drops it on a timer, never `animationend`.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { RouterProvider } from '../../__fixtures__/router';
import { uk } from '../../i18n/messages';

const FIXTURE = vi.hoisted(() =>
  ['2026-07-26', '2026-07-27', '2026-07-28'].map((date) => ({
    id: `quote-missing:${date}`,
    kind: 'quote-missing' as const,
    severity: 'warn' as const,
    date,
    days: 0,
  })),
);
vi.mock('../../hooks/useReminders', async () => {
  const { useSettings } = await import('../../state/settings');
  return {
    useReminders: () => {
      const dismissed = useSettings((s) => s.dismissedReminders);
      return {
        reminders: FIXTURE.filter((r) => !dismissed.includes(r.id)),
        names: {},
        ready: true,
      };
    },
  };
});

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
let reduce = false;
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: query.includes('prefers-reduced-motion') ? reduce : false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
afterAll(() => vi.unstubAllGlobals());

const { ReminderStrip } = await import('./ReminderStrip');
const { useSettings } = await import('../../state/settings');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  reduce = false;
  useSettings.setState(useSettings.getInitialState(), true);
});

const classes = (el: Element | null | undefined) => el?.getAttribute('class')?.split(/\s+/) ?? [];
const dismissers = () => screen.getAllByRole('button', { name: uk.reminders.dismiss });

function mount() {
  const router = createMemoryRouter([{ path: '/', element: <ReminderStrip place="overview" /> }], {
    initialEntries: ['/'],
  });
  return render(<RouterProvider router={router} />);
}

describe('a dismissed reminder', () => {
  it('folds its height away over 220 ms, fading, and is gone at the end of it', () => {
    mount();
    const banner = dismissers()[0].parentElement!;
    const fold = banner.parentElement!.parentElement!;
    expect(classes(fold)).toContain('grid-rows-[1fr]');

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fireEvent.click(dismissers()[0]);
    expect(classes(fold)).toEqual(
      expect.arrayContaining([
        'grid-rows-[0fr]',
        'duration-220',
        'ease-soft',
        'transition-[grid-template-rows]',
      ]),
    );
    expect(classes(fold)).not.toContain('-mb-2');
    expect(classes(banner)).toEqual(
      expect.arrayContaining(['animate-out', 'fade-out', 'duration-220', 'fill-mode-forwards']),
    );
    act(() => vi.advanceTimersByTime(219));
    expect(banner.isConnected).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    expect(banner.isConnected).toBe(false);
    expect(dismissers()).toHaveLength(2);
  });

  it('leaves the others where they are until they go themselves', () => {
    mount();
    const second = dismissers()[1].parentElement!.parentElement!.parentElement!;
    fireEvent.click(dismissers()[0]);
    expect(classes(second)).toContain('grid-rows-[1fr]');
    expect(classes(second)).not.toContain('-mb-2');
  });

  it('takes the card’s 22 px with the last one, over 220 ms', () => {
    const { container } = mount();
    const root = container.firstElementChild!;
    expect(classes(root)).toContain('mb-[22px]');

    for (const button of dismissers()) fireEvent.click(button);
    expect(classes(root)).toEqual(
      expect.arrayContaining([
        'mb-0',
        'grid-rows-[0fr]',
        'transition-[grid-template-rows,margin]',
        'duration-220',
      ]),
    );
    expect(classes(root)).not.toContain('mb-[22px]');
  });

  it('keeps the 22 px while another is still to go', () => {
    const { container } = mount();
    fireEvent.click(dismissers()[0]);
    expect(classes(container.firstElementChild)).toContain('mb-[22px]');
  });

  it('is gone at once under reduced motion', () => {
    mount();
    reduce = true;
    const banner = dismissers()[0].parentElement!;
    fireEvent.click(dismissers()[0]);
    expect(banner.isConnected).toBe(false);
  });
});
