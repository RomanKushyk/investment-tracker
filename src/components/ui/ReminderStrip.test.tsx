// @vitest-environment jsdom
// notices-and-toasts.md § Signed, R3: the reminders are one glass card named «Нагадування»; each
// row carries its severity on the glyph, no row has a tint, and the zebra sits on the even rows.
import { makeFormat } from '@quirenote/core/money';
import type { Reminder } from '@quirenote/core/reminders';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RouterProvider } from '../../__fixtures__/router';
import { uk } from '../../i18n/messages';
import { moreRemindersLabel, reminderText } from './reminder-labels';

// Core's order: overdue, then warn, then info.
const FIXTURE = vi.hoisted(() => {
  const all: Reminder[] = [
    {
      id: 'coupon-overdue:a1:2026-12-01',
      kind: 'coupon-overdue',
      severity: 'overdue',
      date: '2026-12-01',
      days: -7,
      assetId: 'a1',
    },
    {
      id: 'quote-missing:2026-12-08',
      kind: 'quote-missing',
      severity: 'warn',
      date: '2026-12-08',
      days: 0,
    },
    {
      id: 'coupon-upcoming:a2:2026-12-10',
      kind: 'coupon',
      severity: 'info',
      date: '2026-12-10',
      days: 2,
      assetId: 'a2',
    },
    {
      id: 'maturity:a3:2026-12-12',
      kind: 'maturity',
      severity: 'info',
      date: '2026-12-12',
      days: 4,
      assetId: 'a3',
    },
    {
      id: 'coupon-upcoming:a4:2026-12-14',
      kind: 'coupon',
      severity: 'info',
      date: '2026-12-14',
      days: 6,
      assetId: 'a4',
    },
  ];
  return {
    all,
    list: [] as Reminder[],
    names: { a1: 'Alpha', a2: 'Bravo', a3: 'Charlie', a4: 'Delta' } as Record<string, string>,
  };
});
// Reads two settings so a store write re-renders the strip, as the real hook does.
vi.mock('../../hooks/useReminders', async () => {
  const { useSettings } = await import('../../state/settings');
  return {
    useReminders: () => {
      const dismissed = useSettings((s) => s.dismissedReminders);
      useSettings((s) => s.reminderLeadDays);
      return {
        reminders: FIXTURE.list.filter((r) => !dismissed.includes(r.id)),
        names: FIXTURE.names,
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
afterAll(() => vi.unstubAllGlobals());

const { ReminderStrip } = await import('./ReminderStrip');
const { useSettings } = await import('../../state/settings');

beforeEach(() => {
  FIXTURE.list = FIXTURE.all.map((r) => ({ ...r }));
});
afterEach(() => {
  cleanup();
  useSettings.setState(useSettings.getInitialState(), true);
});

const classes = (el: Element | null | undefined) => el?.getAttribute('class')?.split(/\s+/) ?? [];
const dismissers = () => screen.getAllByRole('button', { name: uk.reminders.dismiss });
const rows = () => dismissers().map((button) => button.parentElement!);
const glyph = (row: Element, name: string) => row.querySelector(`svg.lucide-${name}`);

function mount(place: 'daily-quotes' | 'overview' = 'overview') {
  const router = createMemoryRouter([{ path: '/', element: <ReminderStrip place={place} /> }], {
    initialEntries: ['/'],
  });
  return render(<RouterProvider router={router} />);
}
const expand = () =>
  fireEvent.click(screen.getByRole('button', { name: moreRemindersLabel(2, uk) }));

describe('the reminders card', () => {
  it.each(['overview', 'daily-quotes'] as const)(
    'is one section named «Нагадування» on %s',
    (place) => {
      const { container } = mount(place);
      const region = screen.getByRole('region', { name: uk.reminders.title });
      expect(region.tagName).toBe('SECTION');
      expect(container.querySelectorAll('section')).toHaveLength(1);
    },
  );

  it('is one glass card at r24', () => {
    const { container } = mount();
    const glass = container.querySelectorAll('.glass');
    expect(glass).toHaveLength(1);
    expect(classes(glass[0])).toContain('rounded-3xl');
  });

  it('names itself with the 11 px label role in muted', () => {
    mount();
    const label = document.getElementById(
      screen.getByRole('region').getAttribute('aria-labelledby')!,
    )!;
    expect(label.textContent).toBe(uk.reminders.title);
    expect(classes(label)).toEqual(
      expect.arrayContaining(['text-label-caps', 'uppercase', 'text-muted']),
    );
  });

  it('is named in the language the person chose', () => {
    mount();
    act(() => useSettings.setState({ language: 'en' }));
    expect(screen.getByRole('region', { name: 'Reminders' })).toBeTruthy();
  });

  it('renders nothing with no reminder to show', () => {
    FIXTURE.list = [];
    expect(mount().container.firstChild).toBeNull();
    cleanup();
    FIXTURE.list = FIXTURE.all.filter((r) => r.kind === 'quote-missing').map((r) => ({ ...r }));
    expect(mount('daily-quotes').container.firstChild).toBeNull();
  });
});

describe('a row', () => {
  it('carries its severity on the glyph: shape and tone, at 16 / 2.25', () => {
    mount();
    const [overdue, warn, info] = rows();
    const cases = [
      [overdue, 'clock', 'text-neg'],
      [warn, 'circle-alert', 'text-warn'],
      [info, 'info', 'text-info'],
    ] as const;
    for (const [row, shape, tone] of cases) {
      const svg = glyph(row, shape)!;
      expect(svg, `${shape} is not in its row`).not.toBeNull();
      expect(classes(svg)).toContain(tone);
      expect(svg.getAttribute('width')).toBe('16');
      expect(svg.getAttribute('stroke-width')).toBe('2.25');
    }
  });

  it('reads the sentence and its bold link in ink, the ✕ at 13 and .85', () => {
    mount();
    const [overdue] = rows();
    expect(classes(overdue)).toContain('text-ink');
    const link = screen.getByRole('link', { name: uk.reminders.openDailyQuotes });
    expect(classes(link)).toContain('font-bold');
    expect(classes(link).filter((c) => c.startsWith('text-'))).toEqual([]);
    const close = within(overdue).getByRole('button', { name: uk.reminders.dismiss });
    expect(close.querySelector('svg.lucide-x')?.getAttribute('width')).toBe('13');
    expect(classes(close)).toContain('opacity-85');
  });

  it('changes its glyph when its severity changes', () => {
    mount();
    expect(glyph(rows()[0], 'clock')).not.toBeNull();
    FIXTURE.list[0].severity = 'warn';
    act(() => useSettings.setState({ reminderLeadDays: 8 }));
    expect(glyph(rows()[0], 'clock')).toBeNull();
    expect(classes(glyph(rows()[0], 'circle-alert'))).toContain('text-warn');
  });

  it('has no tint fill', () => {
    mount();
    expect(rows().flatMap((row) => classes(row).filter((c) => c.includes('tint')))).toEqual([]);
  });

  it('is padded 9 / 10 at r11 and pulled 10 into the card’s padding', () => {
    const { container } = mount();
    for (const row of rows()) {
      expect(classes(row)).toEqual(
        expect.arrayContaining(['rounded-[11px]', 'px-2.5', 'py-[9px]']),
      );
      expect(classes(row.parentElement!.parentElement)).toContain('-mx-2.5');
    }
    expect(classes(container.querySelector('.glass'))).toEqual(
      expect.arrayContaining(['px-[22px]', 'pt-4', 'pb-3.5']),
    );
  });

  it('is zebra-striped on the even rows at ink 3 %', () => {
    mount();
    const [first, second, third] = rows();
    expect(classes(second)).toContain('bg-ink/3');
    expect(classes(first)).not.toContain('bg-ink/3');
    expect(classes(third)).not.toContain('bg-ink/3');
  });
});

describe('«+N»', () => {
  it('is the card’s last line, 12 px muted, with no zebra', () => {
    const { container } = mount();
    const more = screen.getByRole('button', { name: moreRemindersLabel(2, uk) });
    expect(container.querySelector('.glass')!.lastElementChild).toBe(more);
    expect(classes(more)).toEqual(expect.arrayContaining(['text-small', 'text-muted']));
    expect(classes(more)).not.toContain('bg-ink/3');
  });
});

describe('the held behaviour', () => {
  it('orders the rows overdue → warn → info', () => {
    mount();
    expand();
    const f = makeFormat('uk');
    const expected = FIXTURE.all.map((r) =>
      reminderText(r, r.assetId === undefined ? '' : FIXTURE.names[r.assetId], f, uk),
    );
    rows().forEach((row, i) => expect(row.textContent).toContain(expected[i]));
    expect(rows()).toHaveLength(5);
  });

  it('shows three, staggers them in, and expands the rest in place', () => {
    mount();
    expect(rows()).toHaveLength(3);
    const [first, second, third] = rows();
    expect(classes(second)).toContain('delay-75');
    expect(classes(third)).toContain('delay-150');
    for (const row of [first, second, third]) {
      expect(classes(row)).toEqual(expect.arrayContaining(['animate-in', 'slide-in-from-top-1']));
    }
    expand();
    expect(rows()).toHaveLength(5);
    expect(screen.queryByRole('button', { name: moreRemindersLabel(2, uk) })).toBeNull();
  });

  it('suppresses quote-missing on `/` and carries no link there', () => {
    const { container } = mount('daily-quotes');
    expect(screen.queryByText(uk.reminders.quoteMissing, { exact: false })).toBeNull();
    expect(container.querySelectorAll('a')).toHaveLength(0);
  });

  it('links quote-missing to the quotes on `/overview`', () => {
    mount();
    expect(screen.getByRole('link', { name: uk.reminders.enterQuotes })).toBeTruthy();
  });

  it('is not a live region', () => {
    const { container } = mount();
    expect(
      container.querySelectorAll('[aria-live],[role="status"],[role="alert"],[role="log"]'),
    ).toHaveLength(0);
  });
});
