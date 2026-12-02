// @vitest-environment jsdom
// The /overview hero's area (shell.md § Page): a picture of the capital whose figures are printed
// beside it, cropped to the window's own range, and no stop of its own for a keyboard.
import { cleanup, render } from '@testing-library/react';
import { cloneElement, type ReactElement } from 'react';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

vi.stubGlobal('matchMedia', (query: string) => ({
  matches: query.includes('prefers-reduced-motion'),
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
afterAll(() => vi.unstubAllGlobals());

// jsdom lays nothing out, so the container hands its chart a fixed size: 400 × 110.
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: ({
    children,
  }: {
    children: ReactElement<{ width?: number; height?: number }>;
  }) => cloneElement(children, { width: 400, height: 110 }),
}));

const { CapitalArea } = await import('./CapitalArea');

afterEach(cleanup);

const DATES = ['2026-06-27', '2026-07-03', '2026-07-10', '2026-07-25'];
/** Every y the curve's path names, control points included, in the 110 box. */
const ys = (container: HTMLElement) =>
  [
    ...container
      .querySelector('.recharts-area-curve')!
      .getAttribute('d')!
      .matchAll(/([\d.]+),([\d.]+)/g),
  ].map((m) => Number(m[2]));

describe('the hero’s area', () => {
  it('spans the window’s own range: the lowest total on the floor, the highest at the top', () => {
    const { container } = render(
      <CapitalArea
        data={DATES.map((date, i) => ({ date, total: [148_000, 148_100, 149_000, 149_016][i] }))}
      />,
    );
    const y = ys(container);
    expect(Math.max(...y)).toBeCloseTo(110, 0);
    expect(Math.min(...y)).toBeCloseTo(2, 0);
  });

  it('draws a flat window at the top, filled to the floor, not as a bare line half way up', () => {
    const { container } = render(
      <CapitalArea data={DATES.map((date) => ({ date, total: 149_016.36 }))} />,
    );
    for (const y of ys(container)) expect(y).toBeCloseTo(2, 0);
  });

  it('is no stop for a keyboard, and nothing for a screen reader: its figures are printed beside it', () => {
    const { container } = render(
      <CapitalArea data={DATES.map((date, i) => ({ date, total: 100_000 + i * 1000 }))} />,
    );
    const svg = container.querySelector('svg.recharts-surface')!;
    expect(svg).not.toBeNull();
    expect(svg.getAttribute('tabindex')).toBeNull();
    expect(svg.getAttribute('role')).not.toBe('application');
  });
});
