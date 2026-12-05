// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { holdReloadedPlace, keyThisEntry, SCROLL_STORE } from './scroll-store';

afterEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
  history.replaceState(null, '', '/');
});

// The boot's two reads of the history, before the router reads either: the place a reload kept is
// taken out of the storage, so the router has nothing to restore ahead of the screen, and the entry
// is keyed, since the router keys every entry without one `default`.
describe("the shell's saved places at boot", () => {
  it('are taken out of the storage, under one key that does not pile up', () => {
    sessionStorage.setItem(SCROLL_STORE, JSON.stringify({ default: 800 }));
    holdReloadedPlace();
    expect(sessionStorage.getItem(SCROLL_STORE)).toBeNull();
    expect(SCROLL_STORE).toBe('quirenote-scroll');
  });

  it.each(['removeItem', 'getItem'] as const)(
    'leave a boot that cannot reach the storage, at %s, to go on',
    (method) => {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('denied', 'SecurityError');
      });
      expect(() => holdReloadedPlace()).not.toThrow();
    },
  );
});

describe('the entry at boot', () => {
  it('is given a key of its own when it has none', () => {
    history.replaceState(null, '', '/transactions');
    keyThisEntry();
    const key = (history.state as { key?: unknown } | null)?.key;
    expect(key).toEqual(expect.any(String));
    expect(key).not.toBe('default');
    expect(key).not.toBe('');
  });

  it('keeps what a state without a key already holds', () => {
    history.replaceState({ idx: 2, usr: 'kept' }, '', '/transactions');
    keyThisEntry();
    expect(history.state).toEqual({ idx: 2, usr: 'kept', key: expect.any(String) });
  });

  it('keeps the key it has', () => {
    history.replaceState({ key: 'k', idx: 3, usr: 1 }, '', '/transactions');
    keyThisEntry();
    expect(history.state).toEqual({ key: 'k', idx: 3, usr: 1 });
  });

  it('keeps its address', () => {
    history.replaceState(null, '', '/transactions?page=2#rows');
    keyThisEntry();
    expect(location.pathname + location.search + location.hash).toBe('/transactions?page=2#rows');
  });
});
