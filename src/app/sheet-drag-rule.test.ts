// The «Ще» sheet's release rule at its edges: vaul's quarter of the height or 0.4 px/ms
// (mobile-bar-and-sheet.md § Implementation amendment: the drag).
import { describe, expect, it } from 'vitest';

import { releaseCloses } from './sheet-drag';

describe('the release rule', () => {
  it('closes at a quarter of the height or faster than 0.4 px/ms, and not short of both', () => {
    expect(releaseCloses(100, 1000, 400)).toBe(true);
    expect(releaseCloses(99, 1000, 400)).toBe(false);
    expect(releaseCloses(41, 100, 400)).toBe(true);
    expect(releaseCloses(40, 100, 400)).toBe(false);
    expect(releaseCloses(0, 0, 400)).toBe(false);
  });
});
