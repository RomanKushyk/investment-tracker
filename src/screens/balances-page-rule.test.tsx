// The Balances table's page is more than a box-full, so the second page is asked for only once the
// reader scrolls (#743). The size is core's, the box's height is `TableBox`'s rule and a row is
// `TD`'s: this pins the three against one another, with none of them mocked. A 360 record is taller
// than a 36 px row, so the same size overfills any phone.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { BALANCES_PAGE_SIZE } from '@quirenote/core/view/balances-page';
import { TableBox } from '../components/ui/TableBox';
import { TD } from '../components/ui/table-anatomy';

// The tallest desktop screen StatCounter lists (2560 × 1600); a viewport is never taller than its screen.
const TALLEST_VIEWPORT = 1600;
// `h-9`, which `TD` opens with.
const ROW = 36;

describe('the Balances page size', () => {
  it('fills a box on the tallest screen, so the next page is asked for only once the reader scrolls', () => {
    expect(TD.split(' ')[0]).toBe('h-9');
    // The box is the viewport less its top, which is never negative, less what it leaves below.
    const rule = /100dvh-var\(--table-top,\d+px\)-(\d+)px/.exec(
      renderToStaticMarkup(<TableBox>{null}</TableBox>),
    );
    expect(rule, 'the box no longer sizes itself against the viewport').not.toBeNull();
    const below = Number(rule![1]);
    expect(BALANCES_PAGE_SIZE * ROW).toBeGreaterThan(TALLEST_VIEWPORT - below);
  });
});
