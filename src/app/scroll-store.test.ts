// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { forgetScrollPlaces, SCROLL_STORE } from './scroll-store';

afterEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
});

// The shell's saved places are this document's alone: the router keys every fresh load `default`
// and restores before the view renders, so a place carried over a reload is stale or clamped.
describe("the shell's saved places", () => {
  it('are forgotten when the document starts, under one key that does not pile up', () => {
    sessionStorage.setItem(SCROLL_STORE, JSON.stringify({ default: 800 }));
    forgetScrollPlaces();
    expect(sessionStorage.getItem(SCROLL_STORE)).toBeNull();
    expect(SCROLL_STORE).toBe('quirenote-scroll');
  });

  it('leave a start that cannot reach the storage to go on', () => {
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(() => forgetScrollPlaces()).not.toThrow();
  });
});
