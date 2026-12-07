// @vitest-environment jsdom
// The window line under the period select (loading-and-compositions.md § Перенесено): when the
// period or the clamp changes it crossfades its words and its colour over 220 ms.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

// Set before the stores load: the persisted settings read `localStorage` as they load.
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
const { useSettings } = await import('../../state/settings');
const { PeriodControl } = await import('./PeriodControl');

// Radix's Select asks for these, which jsdom does not carry.
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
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
afterEach(() => {
  cleanup();
  useSettings.setState(useSettings.getInitialState(), true);
});

// The attribute, since an SVG's `className` is no string.
const classes = (el: Element) => (el.getAttribute('class') ?? '').split(/\s+/);

/** The line the trigger is described by, and the one span inside it that carries its words. */
function line() {
  const trigger = screen.getByRole('combobox');
  const el = document.getElementById(trigger.getAttribute('aria-describedby')!)!;
  return { el, words: el.firstElementChild as HTMLElement };
}

// The seed's span: 3 months fits it, 12 months reaches further back than the data goes.
const mount = () => render(<PeriodControl from="2026-02-03" to="2026-07-27" />);

describe('the window line', () => {
  it('crossfades its words and its colour over 220 ms, in the colour of its clamp state', () => {
    useSettings.setState({ period: '12m' });
    mount();
    const first = line();
    expect(classes(first.words)).toEqual(
      expect.arrayContaining(['animate-in', 'fade-in', 'duration-220', 'text-warn-tint-text']),
    );
    for (const slow of ['duration-150', 'duration-200'])
      expect(classes(first.words)).not.toContain(slow);

    // The clamp ends: the words are another element, so the fade plays again, in the other colour.
    act(() => useSettings.setState({ period: '3m' }));
    const second = line();
    expect(second.el).toBe(first.el);
    expect(second.words).not.toBe(first.words);
    expect(classes(second.words)).toEqual(
      expect.arrayContaining(['animate-in', 'fade-in', 'duration-220', 'text-muted']),
    );
    expect(classes(second.words)).not.toContain('text-warn-tint-text');

    // Unclamped to unclamped, only the dates change: they fade as well.
    act(() => useSettings.setState({ period: '1m' }));
    const third = line();
    expect(third.words).not.toBe(second.words);
    expect(classes(third.words)).toContain('duration-220');
  });

  it('keeps the line itself in place and leaves it no colour or transition of its own', () => {
    useSettings.setState({ period: '12m' });
    mount();
    const { el } = line();
    expect(classes(el)).toContain('text-small');
    for (const own of [
      'text-muted',
      'text-warn-tint-text',
      'transition-control-colors',
      'duration-150',
    ])
      expect(classes(el), own).not.toContain(own);
  });
});
