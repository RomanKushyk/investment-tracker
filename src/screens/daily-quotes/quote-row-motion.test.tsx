// @vitest-environment jsdom
// tables.md «Перенесено»: the accrual ghost and its tag fade out over 150 ms on the first keystroke,
// and a fetch fill fades in the input's text and zooms the chip in over 200 ms, 50 ms apart per row.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { makeFormat } from '@quirenote/core/money';
import { SEED_ASSETS } from '@quirenote/core/seed';
import { uk } from '../../i18n/messages';
import { QuoteRow } from './QuoteRow';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const asset = SEED_ASSETS.find((a) => a.id === 'ovdp8976')!;
const ghostId = `quote-${asset.id}-suggested`;

function props(over: Partial<ComponentProps<typeof QuoteRow>> = {}) {
  return {
    asset,
    index: 2,
    raw: undefined,
    yesterday: 15846.3,
    chip: undefined,
    offer: undefined,
    verdict: undefined,
    suggestion: undefined,
    onChange: vi.fn(),
    onAcceptOffer: vi.fn(),
    onDismissOffer: vi.fn(),
    onAcceptSuggestion: vi.fn(),
    onDismissSuggestion: vi.fn(),
    ...over,
  } satisfies ComponentProps<typeof QuoteRow>;
}

const classes = (el: Element | null) => el?.getAttribute('class')?.split(/\s+/) ?? [];
const tag = () =>
  [...document.querySelectorAll('span')].find(
    (s) => s.textContent === uk.dailyQuotes.chip.suggested,
  ) ?? null;

describe('the accrual ghost on the first keystroke', () => {
  afterEach(() => vi.useRealTimers());

  it('fades the figure and its tag out over 150 ms, then unmounts them', () => {
    vi.useFakeTimers();
    const { rerender } = render(<QuoteRow {...props({ suggestion: 15914.25 })} />);
    expect(document.getElementById(ghostId)).not.toBeNull();

    rerender(<QuoteRow {...props({ suggestion: 15914.25, raw: '1' })} />);
    const ghost = document.getElementById(ghostId);
    expect(ghost).not.toBeNull();
    for (const leaving of [ghost, tag()]) {
      expect(classes(leaving)).toEqual(
        expect.arrayContaining(['animate-out', 'fade-out', 'duration-150', 'fill-mode-forwards']),
      );
    }
    // The input no longer names the ghost while it leaves.
    expect(document.getElementById(`quote-${asset.id}`)!.getAttribute('aria-describedby')).toBe(
      null,
    );

    // On a timer, never `animationend`, which a throttled tab never delivers (*Interaction rules*).
    act(() => vi.advanceTimersByTime(149));
    expect(document.getElementById(ghostId)).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(document.getElementById(ghostId)).toBeNull();
    expect(tag()).toBeNull();
  });

  it('unmounts them at once under reduced motion', () => {
    vi.useFakeTimers();
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (media: string) => ({ matches: true, media }) as MediaQueryList,
    );
    const { rerender } = render(<QuoteRow {...props({ suggestion: 15914.25 })} />);
    rerender(<QuoteRow {...props({ suggestion: 15914.25, raw: '1' })} />);
    act(() => vi.advanceTimersByTime(0));
    expect(document.getElementById(ghostId)).toBeNull();
    expect(tag()).toBeNull();
  });
});

describe('a fetch fill', () => {
  const at = '2026-07-28T09:00:00.000Z';
  const auto = { chip: 'auto', at } as const;
  const chipOf = () => document.querySelector(`[title="${uk.dailyQuotes.provenance.auto}"]`);
  const onInput = (animate: { mock: { contexts: unknown[] } }) =>
    animate.mock.contexts.filter((el) => el === document.getElementById(`quote-${asset.id}`));

  it('zooms the chip in over 200 ms and fades the input’s text in, 50 ms per row', () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    const { rerender } = render(<QuoteRow {...props()} />);
    rerender(<QuoteRow {...props({ raw: '15900', chip: auto, fill: 1 })} />);

    const chip = chipOf() as HTMLElement;
    expect(classes(chip)).toEqual(expect.arrayContaining(['duration-200', 'zoom-in-95']));
    expect(chip.style.animationDelay).toBe('100ms');

    const input = document.getElementById(`quote-${asset.id}`)!;
    const calls = animate.mock.contexts.flatMap((el, i) =>
      el === input ? [animate.mock.calls[i]] : [],
    );
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toEqual([{ color: 'transparent' }, {}]);
    expect(calls[0][1]).toEqual(expect.objectContaining({ duration: 200, delay: 100 }));
  });

  it('plays again on the next fill, though it writes the same value at the same time', () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    const { rerender } = render(<QuoteRow {...props()} />);
    rerender(<QuoteRow {...props({ raw: '15900', chip: auto, fill: 1 })} />);
    const first = chipOf();
    rerender(<QuoteRow {...props({ raw: '15900', chip: auto, fill: 2 })} />);
    expect(chipOf()).not.toBe(first);
    expect(onInput(animate)).toHaveLength(2);
  });

  it('plays nothing for an accepted offer: it is no fill', () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    const { rerender } = render(
      <QuoteRow {...props({ raw: '15910', chip: { chip: 'manual' } })} />,
    );
    rerender(<QuoteRow {...props({ raw: '15900', chip: auto })} />);
    expect(classes(chipOf())).toContain('duration-150');
    expect((chipOf() as HTMLElement).style.animationDelay).toBe('');
    expect(onInput(animate)).toHaveLength(0);
  });

  it('fades no text in on a row that mounts already filled', () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    render(<QuoteRow {...props({ raw: '15900', chip: auto, fill: 1 })} />);
    expect(onInput(animate)).toHaveLength(0);
  });

  it('keeps the held 150 ms re-key for a value typed over the fill', () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    const { rerender } = render(<QuoteRow {...props()} />);
    rerender(<QuoteRow {...props({ raw: '15900', chip: auto, fill: 1 })} />);
    rerender(<QuoteRow {...props({ raw: '15901', chip: { chip: 'manual' }, fill: 1 })} />);
    const chip = document.querySelector(`[title="${uk.dailyQuotes.provenance.manual}"]`)!;
    expect(classes(chip)).toContain('duration-150');
    expect(classes(chip)).not.toContain('duration-200');
    expect(onInput(animate)).toHaveLength(1);
  });

  // The kill-switch shortens the animation and keeps its delay, so a backwards fill would hold
  // the chip blank through it.
  it('under reduced motion fades no text in, and holds no chip blank through its delay', () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (media: string) => ({ matches: true, media }) as MediaQueryList,
    );
    const { rerender } = render(<QuoteRow {...props()} />);
    rerender(<QuoteRow {...props({ raw: '15900', chip: auto, fill: 1 })} />);
    expect(onInput(animate)).toHaveLength(0);
    expect(classes(chipOf())).toContain('motion-reduce:fill-mode-none');
  });
});

// tables.md § Signed: the fetch offer grows in with its height over 300 ms and folds away over
// 220 ms on accept or dismiss.
describe('the fetch offer', () => {
  afterEach(() => vi.useRealTimers());

  const offer = { value: 15900, stale: false, at: '2026-08-26T09:00:00.000Z' };
  const accept = () =>
    screen.queryByRole('button', { name: uk.dailyQuotes.useFetched(makeFormat('uk').num(15900)) });
  const foldOf = (el: Element | null) => {
    for (let n = el; n !== null; n = n.parentElement) {
      if (n.classList.contains('transition-[grid-template-rows]')) return n;
    }
    return null;
  };

  it('grows in over 300 ms from nothing, with no second fade of its own', () => {
    const { rerender } = render(<QuoteRow {...props()} />);
    expect(accept()).toBeNull();

    rerender(<QuoteRow {...props({ offer })} />);
    const fold = foldOf(accept());
    expect(classes(fold)).toEqual(
      expect.arrayContaining([
        'grid-rows-[1fr]',
        'starting:grid-rows-[0fr]',
        'duration-300',
        'ease-soft',
        '-mt-2',
      ]),
    );
    expect(classes(fold!.firstElementChild!.firstElementChild)).toEqual(
      expect.arrayContaining(['fade-in', 'duration-300']),
    );
    expect(classes(accept()!.parentElement)).not.toContain('animate-in');
  });

  it('folds away over 220 ms when the offer goes, and is gone at the end of it', () => {
    vi.useFakeTimers();
    const { rerender } = render(<QuoteRow {...props({ offer })} />);
    rerender(<QuoteRow {...props()} />);

    const fold = foldOf(accept());
    expect(classes(fold)).toEqual(expect.arrayContaining(['grid-rows-[0fr]', 'duration-220']));
    expect(classes(fold!.firstElementChild!.firstElementChild)).toEqual(
      expect.arrayContaining(['animate-out', 'fade-out', 'duration-220']),
    );
    act(() => vi.advanceTimersByTime(219));
    expect(accept()).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(accept()).toBeNull();
  });

  it('answers no press while it leaves', () => {
    vi.useFakeTimers();
    const p = props({ offer });
    const { rerender } = render(<QuoteRow {...p} />);
    rerender(<QuoteRow {...props({ onAcceptOffer: p.onAcceptOffer })} />);
    fireEvent.click(accept()!);
    fireEvent.click(screen.getByRole('button', { name: uk.dailyQuotes.keepMyValue }));
    expect(p.onAcceptOffer).not.toHaveBeenCalled();
    expect(p.onDismissOffer).not.toHaveBeenCalled();
  });
});
