// @vitest-environment jsdom
// Every key an asset can hold paints on each surface that maps a key to a class: a key a map does not
// hold would print `undefined` into the class list and leave the surface unpainted. The keys are the
// signed eight (`asset-palette-parchment.md` § The keys are ordinal), not `COLOR_KEYS`, so the test
// goes red when the keys fall behind them.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { ColorKey } from '@quirenote/core/types';
import { ASSET_SLOTS } from './__fixtures__/palette';
import { AssetAvatar } from './components/ui/AssetAvatar';
import { ColorDot } from './components/ui/ColorDot';
import { ShareBar } from './components/ui/ShareBar';

afterEach(cleanup);

const classes = (el: Element) => el.getAttribute('class')?.split(/\s+/) ?? [];

describe.each(ASSET_SLOTS)('an asset in slot %s', (slot) => {
  const key = slot as ColorKey;

  it('draws the avatar on its tint, its letters in the tint text', () => {
    const { container } = render(<AssetAvatar code="AB" colorKey={key} />);
    const root = container.firstElementChild!;
    expect(classes(root)).toEqual(
      expect.arrayContaining([`bg-${key}-tint`, `text-${key}-tint-text`]),
    );
    expect(root.getAttribute('class')).not.toContain('undefined');
  });

  it('draws the colour dot in the slot’s colour', () => {
    const { container } = render(<ColorDot colorKey={key} />);
    const root = container.firstElementChild!;
    expect(classes(root)).toContain(`bg-${key}`);
    expect(root.getAttribute('class')).not.toContain('undefined');
  });

  it('draws the share bar’s segment in the slot’s colour', () => {
    const { container } = render(<ShareBar segments={[{ colorKey: key, pct: 100 }]} />);
    const segment = container.firstElementChild!.firstElementChild!;
    expect(classes(segment)).toContain(`bg-${key}`);
    expect(segment.getAttribute('class')).not.toContain('undefined');
  });
});
