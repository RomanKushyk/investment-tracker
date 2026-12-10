// @vitest-environment jsdom
// The conditional-group reveal folds its height (forms-and-dialogs.md, tables.md and
// notices-and-toasts.md § Signed): a one-row grid between 0fr and 1fr, clipped only while it moves,
// leaving on a timer.
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Reveal } from './Reveal';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const classes = (el: Element | null | undefined) => el?.getAttribute('class')?.split(/\s+/) ?? [];

function parts(container: HTMLElement) {
  const outer = container.firstElementChild;
  const clip = outer?.firstElementChild;
  const inner = clip?.firstElementChild;
  return { outer, clip, inner };
}

const probe = (show: boolean, extra: Partial<Parameters<typeof Reveal>[0]> = {}) => (
  <Reveal show={show} className="probe" {...extra}>
    x
  </Reveal>
);

describe('Reveal folds its height', () => {
  it('shows through a one-row grid that opens from nothing, clipped only while it moves', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(probe(false));
    expect(container.firstChild).toBeNull();

    rerender(probe(true));
    const { outer, clip, inner } = parts(container);
    expect(classes(outer)).toEqual(
      expect.arrayContaining([
        'grid',
        'grid-cols-[minmax(0,1fr)]',
        'transition-[grid-template-rows]',
        'ease-soft',
        'grid-rows-[1fr]',
        'starting:grid-rows-[0fr]',
        'duration-300',
      ]),
    );
    expect(classes(clip)).toEqual(expect.arrayContaining(['min-h-0', 'overflow-hidden']));
    expect(classes(inner)).toEqual(
      expect.arrayContaining([
        'probe',
        'animate-in',
        'fade-in',
        'slide-in-from-top-2',
        'duration-300',
      ]),
    );

    act(() => vi.advanceTimersByTime(300));
    expect(classes(clip)).not.toContain('overflow-hidden');
  });

  it('hides by folding to 0fr and unmounts on a timer at the end of it', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(probe(false));
    rerender(probe(true));
    act(() => vi.advanceTimersByTime(300));

    rerender(probe(false));
    const { outer, clip, inner } = parts(container);
    expect(classes(outer)).toEqual(expect.arrayContaining(['grid-rows-[0fr]', 'duration-300']));
    expect(classes(clip)).toContain('overflow-hidden');
    expect(classes(inner)).toEqual(
      expect.arrayContaining([
        'animate-out',
        'fade-out',
        'fill-mode-forwards',
        'slide-out-to-top-2',
      ]),
    );

    act(() => vi.advanceTimersByTime(299));
    expect(container.firstChild).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(container.firstChild).toBeNull();
  });

  it('takes its in and out durations from the props, from the written-out literals', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(probe(false, { inMs: 220, outMs: 220 }));
    rerender(probe(true, { inMs: 220, outMs: 220 }));
    for (const el of [parts(container).outer, parts(container).inner]) {
      expect(classes(el)).toContain('duration-220');
      expect(classes(el)).not.toContain('duration-300');
    }
    act(() => vi.advanceTimersByTime(220));
    expect(classes(parts(container).clip)).not.toContain('overflow-hidden');

    rerender(probe(false, { inMs: 220, outMs: 220 }));
    for (const el of [parts(container).outer, parts(container).inner]) {
      expect(classes(el)).toContain('duration-220');
    }
    act(() => vi.advanceTimersByTime(219));
    expect(container.firstChild).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(container.firstChild).toBeNull();
  });

  it('opens at one duration and shuts at another', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(probe(false, { inMs: 300, outMs: 220 }));
    rerender(probe(true, { inMs: 300, outMs: 220 }));
    expect(classes(parts(container).outer)).toContain('duration-300');
    act(() => vi.advanceTimersByTime(300));
    rerender(probe(false, { inMs: 300, outMs: 220 }));
    expect(classes(parts(container).outer)).toContain('duration-220');
    expect(classes(parts(container).inner)).toContain('duration-220');
  });

  it('is the same node when it is shown again 100 ms into its exit, and stays', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(probe(false));
    rerender(probe(true));
    act(() => vi.advanceTimersByTime(300));
    rerender(probe(false));
    const node = container.firstElementChild;
    act(() => vi.advanceTimersByTime(100));

    rerender(probe(true));
    expect(container.firstElementChild).toBe(node);
    expect(classes(parts(container).outer)).toContain('grid-rows-[1fr]');
    act(() => vi.advanceTimersByTime(300));
    expect(container.firstElementChild).toBe(node);
    expect(classes(parts(container).clip)).not.toContain('overflow-hidden');
  });

  it('opens a group that mounts shown with no start and no clip', () => {
    const { container } = render(probe(true));
    const { outer, clip } = parts(container);
    expect(classes(outer)).not.toContain('starting:grid-rows-[0fr]');
    expect(classes(outer)).toContain('grid-rows-[1fr]');
    expect(classes(clip)).not.toContain('overflow-hidden');
  });

  // Wave 41's slot opens with its height and the widget's fade alone (signed-out.md M2).
  it('fades with no slide for distance={0}, in and out', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(probe(false, { distance: 0 }));
    rerender(probe(true, { distance: 0 }));
    const slides = (el: Element | null | undefined) =>
      classes(el).filter((c) => c.startsWith('slide-'));
    expect(classes(parts(container).inner)).toEqual(
      expect.arrayContaining(['animate-in', 'fade-in']),
    );
    expect(slides(parts(container).inner)).toEqual([]);

    act(() => vi.advanceTimersByTime(300));
    rerender(probe(false, { distance: 0 }));
    expect(classes(parts(container).inner)).toContain('fade-out');
    expect(slides(parts(container).inner)).toEqual([]);
  });

  it('appends outerClassName to the fold, and className stays on the inner box', () => {
    const { container } = render(probe(true, { outerClassName: '-mt-2.5' }));
    expect(classes(parts(container).outer)).toContain('-mt-2.5');
    expect(classes(parts(container).inner)).toContain('probe');
    expect(classes(parts(container).inner)).not.toContain('-mt-2.5');
  });

  it('is a single fading div with no fold for fold={false}, and still leaves on a timer', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(probe(false, { fold: false }));
    rerender(probe(true, { fold: false }));
    const only = container.firstElementChild;
    expect(classes(only)).toEqual(
      expect.arrayContaining(['probe', 'animate-in', 'fade-in', 'duration-300']),
    );
    expect(classes(only)).not.toContain('grid');
    expect(only?.firstElementChild).toBeNull();

    act(() => vi.advanceTimersByTime(300));
    rerender(probe(false, { fold: false }));
    expect(classes(container.firstElementChild)).toContain('animate-out');
    act(() => vi.advanceTimersByTime(299));
    expect(container.firstChild).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(container.firstChild).toBeNull();
  });

  it('is instant under reduced motion: the hide unmounts after a zero-delay tick', () => {
    vi.useFakeTimers();
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (media: string) => ({ matches: true, media }) as MediaQueryList,
    );
    const { container, rerender } = render(probe(false));
    rerender(probe(true));
    act(() => vi.advanceTimersByTime(0));
    expect(classes(parts(container).clip)).not.toContain('overflow-hidden');

    rerender(probe(false));
    act(() => vi.advanceTimersByTime(0));
    expect(container.firstChild).toBeNull();
  });
});

describe('Reveal holds a leaving group inert', () => {
  it('marks nothing inert while the group is shown or entering', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(probe(true));
    expect(container.querySelector('[inert]')).toBeNull();

    rerender(probe(false));
    act(() => vi.advanceTimersByTime(300));
    rerender(probe(true));
    expect(container.querySelector('[inert]')).toBeNull();
  });

  it('marks the leaving group inert, and drops it when the group is shown again mid-exit', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(probe(true));
    rerender(probe(false));
    const node = container.firstElementChild;
    expect(parts(container).inner!.hasAttribute('inert')).toBe(true);

    act(() => vi.advanceTimersByTime(100));
    rerender(probe(true));
    expect(container.querySelector('[inert]')).toBeNull();
    act(() => vi.advanceTimersByTime(300));
    expect(container.querySelector('[inert]')).toBeNull();
    expect(container.firstElementChild).toBe(node);
  });

  it('marks the leaving group inert for fold={false} too', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(probe(true, { fold: false }));
    rerender(probe(false, { fold: false }));
    expect(container.firstElementChild!.hasAttribute('inert')).toBe(true);
  });
});
