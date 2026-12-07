// @vitest-environment jsdom
// tables.md «Перенесено»: the pending-change figure tweens to its new value over about 300 ms, as
// the headline figures on /overview do; under reduced motion the tween stops and the update stays.
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SEED_ASSETS } from '@quirenote/core/seed';
import { PendingChange } from './PendingChange';

const assets = SEED_ASSETS.filter((a) => a.id === 'reit');
const props = {
  assets,
  units: { reit: 1 },
  previous: { reit: { value: 100, date: '2026-07-25' } },
  selectedDate: '2026-07-27',
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const figure = () => document.querySelector('.text-kpi')?.textContent ?? '';

describe('the pending-change figure', () => {
  it('tweens to its new value rather than jumping', () => {
    const { rerender } = render(<PendingChange {...props} drafts={{ reit: '150' }} />);
    act(() => vi.advanceTimersByTime(400));
    expect(figure()).toMatch(/50,00/);

    rerender(<PendingChange {...props} drafts={{ reit: '200' }} />);
    // The frame the draft changes on still shows the old figure.
    expect(figure()).toMatch(/50,00/);
    act(() => vi.advanceTimersByTime(100));
    expect(figure()).not.toMatch(/50,00|100,00/);
    act(() => vi.advanceTimersByTime(300));
    expect(figure()).toMatch(/100,00/);
  });

  // A NET OF ZERO IS NOT A GAIN, and no frame of a tween across zero shows a gain as a loss.
  it('tints each frame by the figure it shows, across zero too', () => {
    const { rerender } = render(<PendingChange {...props} drafts={{ reit: '150' }} />);
    rerender(<PendingChange {...props} drafts={{ reit: '50' }} />);
    for (let ms = 0; ms <= 400; ms += 20) {
      act(() => vi.advanceTimersByTime(20));
      const el = document.querySelector('.text-kpi')!;
      const text = el.textContent ?? '';
      const tint = el.className.match(/text-(pos|neg|muted)/)?.[1];
      const sign = text.startsWith('+') ? 'pos' : /^[−-]/.test(text) ? 'neg' : 'muted';
      expect(`${text} ${tint}`).toBe(`${text} ${sign}`);
    }
    expect(figure()).toMatch(/50,00/);
  });

  it('updates at once under reduced motion', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (media: string) => ({ matches: true, media }) as MediaQueryList,
    );
    const { rerender } = render(<PendingChange {...props} drafts={{ reit: '150' }} />);
    expect(figure()).toMatch(/50,00/);
    rerender(<PendingChange {...props} drafts={{ reit: '200' }} />);
    expect(figure()).toMatch(/100,00/);
  });
});
