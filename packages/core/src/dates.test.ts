import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  addMonths,
  dayBefore,
  daysBetween,
  kyivDateIso,
  kyivTimeHm,
  latestSnapshotDate,
  todayIso,
} from './dates';
import type { Snapshot } from './types';

describe('todayIso', () => {
  afterEach(() => vi.useRealTimers());

  it('formats the LOCAL date as yyyy-MM-dd', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 28, 12, 0, 0)); // local 28.07.2026
    expect(todayIso()).toBe('2026-07-28');
  });
});

describe('daysBetween', () => {
  it('matches the pinned 174-day global basis (03.02 -> 27.07)', () => {
    expect(daysBetween('2026-02-03', '2026-07-27')).toBe(174);
  });

  it('is 0 for the same date', () => {
    expect(daysBetween('2026-02-03', '2026-02-03')).toBe(0);
  });

  it('rounds firstPurchase-to-now spans used for "in N weeks" copy', () => {
    // 02.06 -> 27.07 = 55 days, which the copy reads as "in 8 weeks"
    expect(daysBetween('2026-06-02', '2026-07-27')).toBe(55);
  });
});

describe('latestSnapshotDate', () => {
  const snaps: Snapshot[] = [
    { date: '2026-07-25', quotes: {} },
    { date: '2026-07-27', quotes: { reit: 68702.1 } },
    { date: '2026-02-03', quotes: {} },
  ];

  it('picks the max date regardless of array order', () => {
    expect(latestSnapshotDate(snaps)).toBe('2026-07-27');
  });

  it('returns undefined for an empty list', () => {
    expect(latestSnapshotDate([])).toBeUndefined();
  });
});

describe('addMonths', () => {
  it('advances the month, keeping the day (REIT dividend 10.07 -> next 10.08)', () => {
    expect(addMonths('2026-07-10', 1)).toBe('2026-08-10');
  });

  it('rolls over the year', () => {
    expect(addMonths('2026-12-03', 1)).toBe('2027-01-03');
  });

  it("clamps to the target month's last day instead of overflowing", () => {
    expect(addMonths('2026-08-31', 6)).toBe('2027-02-28');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29'); // leap year keeps the 29th
  });
});

describe('kyivDateIso', () => {
  it("reads the Inzhur schedule's midnight-Kyiv instants on the payment day", () => {
    // Winter (UTC+2) and summer (UTC+3) instants of the same fixture bonds —
    // both equal the bond's own maturityDate, which a UTC slice would miss.
    expect(kyivDateIso(new Date('2027-03-23T22:00:00.000Z'))).toBe('2027-03-24');
    expect(kyivDateIso(new Date('2028-09-26T21:00:00.000Z'))).toBe('2028-09-27');
  });

  it('keeps the local calendar day across midnight UTC', () => {
    expect(kyivDateIso(new Date('2026-01-15T21:30:00Z'))).toBe('2026-01-15'); // 23:30 Kyiv
    expect(kyivDateIso(new Date('2026-01-15T22:30:00Z'))).toBe('2026-01-16'); // 00:30 Kyiv
  });
});

describe('kyivTimeHm (the "fetched 13:05" microcopy)', () => {
  it('reads the Kyiv wall clock on both DST sides — never a hardcoded offset', () => {
    expect(kyivTimeHm(new Date('2026-08-04T10:05:00.000Z'))).toBe('13:05'); // +3
    expect(kyivTimeHm(new Date('2026-01-15T11:05:00.000Z'))).toBe('13:05'); // +2
  });

  it('pads and renders midnight as 00:00', () => {
    expect(kyivTimeHm(new Date('2026-01-15T22:00:00.000Z'))).toBe('00:00');
    expect(kyivTimeHm(new Date('2026-01-15T07:09:00.000Z'))).toBe('09:09');
  });
});

describe('dayBefore (a window opens the day after its opening position)', () => {
  it('steps back one day, across months and years', () => {
    expect(dayBefore('2026-07-27')).toBe('2026-07-26');
    expect(dayBefore('2026-03-01')).toBe('2026-02-28');
    expect(dayBefore('2026-01-01')).toBe('2025-12-31');
  });

  it('handles a leap day, because UTC arithmetic is the whole reason it exists', () => {
    expect(dayBefore('2028-03-01')).toBe('2028-02-29');
  });
});
