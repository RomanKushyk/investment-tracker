// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppToaster } from './app/AppToaster';

// AN ACTIONABLE TOAST IS NOT TIME-BASED (controls-and-overlays.md A3): it stays until its one action
// is used or it is closed, and using the action dismisses it. The failed-fetch toast's own options
// are pinned in `useQuoteFetch.test.ts`; this holds what sonner does with them.
// The toaster reads the breakpoint; desktop is the width these cases hold at.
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
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  act(() => toast.dismiss());
  act(() => vi.runOnlyPendingTimers());
  cleanup();
  vi.useRealTimers();
});

const shown = (label: string) =>
  [...document.querySelectorAll('[data-sonner-toast]')].filter(
    (el) => el.getAttribute('data-removed') !== 'true' && el.textContent?.includes(label),
  ).length;

describe('a toast that carries an action', () => {
  it('still leaves on the timer when it carries none, so the clock below is real', () => {
    render(<AppToaster />);
    act(() => void toast.error('Plain'));
    act(() => vi.advanceTimersByTime(0));
    expect(shown('Plain')).toBe(1);
    act(() => vi.advanceTimersByTime(10_000));
    expect(shown('Plain')).toBe(0);
  });

  it('stays past the timer, and leaves once its action is used', () => {
    const onClick = vi.fn();
    render(<AppToaster />);
    act(
      () =>
        void toast.error('Offline', {
          duration: Infinity,
          closeButton: true,
          action: { label: 'Use cached', onClick },
        }),
    );
    act(() => vi.advanceTimersByTime(0));
    expect(shown('Offline')).toBe(1);
    act(() => vi.advanceTimersByTime(10_000));
    expect(shown('Offline'), 'the actionable toast left on the timer').toBe(1);

    const action = document.querySelector<HTMLButtonElement>('[data-action]')!;
    act(() => fireEvent.click(action));
    act(() => vi.advanceTimersByTime(1_000));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(shown('Offline'), 'using the action left the toast up').toBe(0);
  });
});
