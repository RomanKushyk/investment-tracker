// @vitest-environment jsdom
// The share bar parts neighbouring segments with a 2 px gap (`charts.md` § Forms, A3), a CSS gutter
// laid between adjacent items only: a lone segment has nothing to part, and a zero share draws no
// item, or it would still take a gutter on each side.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { ColorKey } from '@quirenote/core/types';
import { ShareBar } from './ShareBar';

afterEach(cleanup);

const drawn = (segments: { colorKey: ColorKey; pct: number }[]) => {
  const { container } = render(<ShareBar segments={segments} />);
  const bar = container.firstElementChild!;
  return { bar, parts: [...bar.children] as HTMLElement[] };
};

describe('the share bar’s segments', () => {
  it('are parted by a 2 px gap', () => {
    const { bar, parts } = drawn([
      { colorKey: 'c1', pct: 60 },
      { colorKey: 'c2', pct: 40 },
    ]);
    expect(bar.className).toContain('gap-[2px]');
    expect(parts).toHaveLength(2);
  });

  it('leave a lone segment with nothing to part', () => {
    const { parts } = drawn([{ colorKey: 'c1', pct: 100 }]);
    expect(parts).toHaveLength(1);
  });

  it('draw no item for a zero share, so the drawn neighbours keep a single gap', () => {
    const { parts } = drawn([
      { colorKey: 'c1', pct: 50 },
      { colorKey: 'c2', pct: 0 },
      { colorKey: 'c3', pct: 50 },
    ]);
    expect(parts).toHaveLength(2);
    expect(parts[0].className).toContain('bg-c1');
    expect(parts[1].className).toContain('bg-c3');
  });

  it('draw nothing when every share is zero', () => {
    const { parts } = drawn([
      { colorKey: 'c1', pct: 0 },
      { colorKey: 'c2', pct: 0 },
    ]);
    expect(parts).toHaveLength(0);
  });

  it('keep each width at its share, tweened, in the same 12 px rounded bar', () => {
    const { bar, parts } = drawn([
      { colorKey: 'c1', pct: 60 },
      { colorKey: 'c2', pct: 40 },
    ]);
    expect(bar.className).toContain('h-3');
    expect(bar.className).toContain('rounded-[3px]');
    expect(parts.map((p) => p.style.width)).toEqual(['60%', '40%']);
    parts.forEach((p) => expect(p.className).toContain('transition-[width]'));
  });
});
