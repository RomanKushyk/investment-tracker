// @vitest-environment jsdom
// The Select's scrolling list is a `Scroller` whose viewport is Radix's own (controls.md § Wave 28,
// Implementation amendment): the one bar the app draws, and no platform bar, on a list too long to fit.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { Select } from './Select';

// Radix's Select asks for these, which jsdom does not carry.
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};

// Radix mounts an `auto` bar only once a resize shows the viewport overflowing, and jsdom lays
// nothing out: every box reads 100 across and its content 300, and an observer fires at once.
const SIZES = { offsetWidth: 100, offsetHeight: 100, scrollWidth: 300, scrollHeight: 300 };
const saved = new Map<string, PropertyDescriptor | undefined>();
const savedObserver = globalThis.ResizeObserver;

beforeAll(() => {
  for (const [key, value] of Object.entries(SIZES)) {
    saved.set(key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key));
    Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value });
  }
  globalThis.ResizeObserver = class {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe() {
      this.callback([], this as unknown as ResizeObserver);
    }
    unobserve() {}
    disconnect() {}
  };
});

afterAll(() => {
  for (const [key, descriptor] of saved) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
  }
  globalThis.ResizeObserver = savedObserver;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const OPTIONS = Array.from({ length: 10 }, (_, i) => ({ value: `v${i}`, label: `Row ${i}` }));
const VIEWPORT = '[data-radix-select-viewport][data-radix-scroll-area-viewport]';
const classes = (el: Element) => (el.getAttribute('class') ?? '').split(/\s+/);

function open(scrollList: boolean) {
  render(<Select scrollList={scrollList} value="v2" options={OPTIONS} onValueChange={() => {}} />);
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
  return screen.getByRole('listbox');
}

describe('a scrolling list', () => {
  it('has one element that is both the Select’s viewport and the Scroller’s', () => {
    expect(open(true).querySelectorAll(VIEWPORT)).toHaveLength(1);
  });

  // The rows are the focus targets and Radix's viewport carries `role=presentation`, which axe
  // refuses a focusable element, so the Scroller's keyboard stop is left off.
  it('takes no tab stop on that viewport', () => {
    expect(open(true).querySelector(VIEWPORT)?.hasAttribute('tabindex')).toBe(false);
  });

  it('draws the Scroller’s rail and thumb once the list overflows', async () => {
    const list = open(true);
    await waitFor(() => {
      const bar = list.querySelector<HTMLElement>('[data-orientation=vertical]');
      expect(bar).not.toBeNull();
      expect(bar!.children).toHaveLength(1);
      expect(classes(bar!.firstElementChild!)).toContain('scroll-thumb');
    });
  });

  // Radix's viewport sets the `overflow` shorthand and ScrollArea flips `overflowY` under it when the
  // bar mounts, which React warns of unless the longhand is held still.
  it('mounts its bar without a style collision', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const list = open(true);
    await waitFor(() => expect(list.querySelector('[data-orientation=vertical]')).not.toBeNull());
    expect(error).not.toHaveBeenCalled();
  });

  it('keeps the arrow keys moving the highlight', async () => {
    open(true);
    const rows = screen.getAllByRole('option');
    await waitFor(() => expect(rows[2].hasAttribute('data-highlighted')).toBe(true));
    fireEvent.keyDown(rows[2], { key: 'ArrowDown' });
    await waitFor(() => expect(rows[3].hasAttribute('data-highlighted')).toBe(true));
    expect(rows[2].hasAttribute('data-highlighted')).toBe(false);
  });
});

describe('a short list', () => {
  it('keeps Radix’s own viewport and draws no bar', () => {
    const list = open(false);
    expect(list.querySelector('[data-radix-scroll-area-viewport]')).toBeNull();
    expect(list.querySelector('[data-orientation]')).toBeNull();
  });
});
