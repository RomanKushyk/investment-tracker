// @vitest-environment jsdom
// A list that holds what left it for the length of its exit (notices-and-toasts.md § Signed: the
// coupon cards fold away over 300 ms and the blocks below slide up). Mounted, because the drop is a
// timer that reads `matchMedia`.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { holdLeaving, useHeldList, type Held } from './useHeldList';

interface Item {
  id: string;
  v: number;
}
const item = (id: string, v = 0): Item => ({ id, v });
const keyOf = (i: Item) => i.id;
const held = (i: Item, leaving = false): Held<Item> => ({ key: i.id, item: i, leaving });
const ids = (list: readonly Held<Item>[]) => list.map((h) => `${h.key}${h.leaving ? '*' : ''}`);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** jsdom has no `matchMedia`; the drop timer reads it at every step. */
function prefersReducedMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query === '(prefers-reduced-motion: reduce)',
  }));
}

describe('holdLeaving', () => {
  it('keeps an item that left, marked leaving, at its old index', () => {
    const [a, b, c] = [item('a'), item('b'), item('c')];
    expect(ids(holdLeaving([held(a), held(b), held(c)], [a, c], keyOf))).toEqual(['a', 'b*', 'c']);
    expect(ids(holdLeaving([held(a), held(b), held(c)], [c], keyOf))).toEqual(['a*', 'b*', 'c']);
  });

  it('keeps what already left leaving, with the item it held', () => {
    const [a, b] = [item('a'), item('b', 1)];
    const next = holdLeaving([held(a), held(b, true)], [a], keyOf);
    expect(ids(next)).toEqual(['a', 'b*']);
    expect(next[1].item).toBe(b);
  });

  it('is not leaving once an item has come back, and holds its new value', () => {
    const [a, b] = [item('a'), item('b', 1)];
    const back = item('b', 2);
    const next = holdLeaving([held(a), held(b, true)], [a, back], keyOf);
    expect(ids(next)).toEqual(['a', 'b']);
    expect(next[1].item).toBe(back);
  });

  it('puts new items in the order of items', () => {
    const [a, c, d] = [item('a'), item('c'), item('d')];
    expect(ids(holdLeaving([held(a)], [c, a, d], keyOf))).toEqual(['c', 'a', 'd']);
  });

  it('is the items alone when nothing left', () => {
    const [a, b] = [item('a'), item('b')];
    expect(ids(holdLeaving([], [a, b], keyOf))).toEqual(['a', 'b']);
  });
});

describe('useHeldList', () => {
  const [a, b, c] = [item('a'), item('b'), item('c')];
  const mount = (items: Item[]) =>
    renderHook((props: { items: Item[] }) => useHeldList(props.items, keyOf, 300), {
      initialProps: { items },
    });

  it('drops what left at ms and not before', () => {
    prefersReducedMotion(false);
    vi.useFakeTimers();
    const { result, rerender } = mount([a, b]);
    rerender({ items: [a] });
    expect(ids(result.current)).toEqual(['a', 'b*']);
    act(() => vi.advanceTimersByTime(299));
    expect(ids(result.current)).toEqual(['a', 'b*']);
    act(() => vi.advanceTimersByTime(1));
    expect(ids(result.current)).toEqual(['a']);
  });

  it('drops two that leave 100 ms apart at their own ms', () => {
    prefersReducedMotion(false);
    vi.useFakeTimers();
    const { result, rerender } = mount([a, b, c]);
    rerender({ items: [b, c] });
    act(() => vi.advanceTimersByTime(100));
    rerender({ items: [c] });
    expect(ids(result.current)).toEqual(['a*', 'b*', 'c']);
    act(() => vi.advanceTimersByTime(200));
    expect(ids(result.current)).toEqual(['b*', 'c']);
    act(() => vi.advanceTimersByTime(99));
    expect(ids(result.current)).toEqual(['b*', 'c']);
    act(() => vi.advanceTimersByTime(1));
    expect(ids(result.current)).toEqual(['c']);
  });

  it('keeps one that comes back, and its timer does not drop it', () => {
    prefersReducedMotion(false);
    vi.useFakeTimers();
    const { result, rerender } = mount([a, b]);
    rerender({ items: [a] });
    act(() => vi.advanceTimersByTime(100));
    rerender({ items: [a, b] });
    expect(ids(result.current)).toEqual(['a', 'b']);
    act(() => vi.advanceTimersByTime(500));
    expect(ids(result.current)).toEqual(['a', 'b']);
  });

  it('drops after 0 ms under reduced motion', () => {
    prefersReducedMotion(true);
    vi.useFakeTimers();
    const { result, rerender } = mount([a, b]);
    rerender({ items: [a] });
    act(() => vi.advanceTimersByTime(0));
    expect(ids(result.current)).toEqual(['a']);
  });

  it('clears its timers when it unmounts', () => {
    prefersReducedMotion(false);
    vi.useFakeTimers();
    const { rerender, unmount } = mount([a, b]);
    rerender({ items: [a] });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
