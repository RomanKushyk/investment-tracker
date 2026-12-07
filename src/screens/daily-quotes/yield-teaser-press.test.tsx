import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { YieldTeaser } from './YieldTeaser';

// *Interaction rules*: every pressable presses to .97, the rail's yield link included.
describe('the yield link', () => {
  it('presses to .97', () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <YieldTeaser rows={[]} />
      </MemoryRouter>,
    );
    const link = markup.match(/<a [^>]*class="([^"]*)"/)?.[1].split(' ') ?? [];
    expect(link).toEqual(expect.arrayContaining(['transition-control', 'active:scale-[.97]']));
  });
});
