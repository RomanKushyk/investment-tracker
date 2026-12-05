// @vitest-environment jsdom
// The password field's show/hide eye: the `ink` 5 % veil it takes on hover (controls.md § Signed,
// H2), drawn inside the field's border so its corner is concentric (*Shape system*), and nothing
// else about it moving.
import { cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { TAP_44 } from '../../components/ui/tap-target';

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
afterAll(() => vi.unstubAllGlobals());
afterEach(cleanup);

const { PasswordInput } = await import('./parts');

function Harness({ invalid }: { invalid: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <PasswordInput
      id="pw"
      inputRef={ref}
      autoComplete="current-password"
      value=""
      busy={false}
      invalid={invalid}
      describedBy={undefined}
      onChange={() => {}}
    />
  );
}

// The attribute, because an svg's `className` is an `SVGAnimatedString`.
const cls = (el: Element) => el.getAttribute('class')!.split(/\s+/);

function parts(invalid: boolean) {
  const { container } = render(<Harness invalid={invalid} />);
  const button = container.querySelector('button[aria-controls="pw"]')!;
  const input = container.querySelector('input#pw')!;
  const veil = button.firstElementChild!;
  const svg = button.querySelector('svg')!;
  return { button, input, veil, svg };
}

/** The one number a `^prefix-[Npx]$` class carries, or undefined. */
const px = (list: string[], pattern: RegExp) => {
  const hit = list.map((c) => c.match(pattern)).find(Boolean);
  return hit ? Number(hit[1]) : undefined;
};

describe.each([false, true])('the password eye, invalid %s', (invalid) => {
  it("hovers with the ink 5 % veil on a box inside the field's border, concentric with its corner", () => {
    const { button, input, veil, svg } = parts(invalid);

    expect(cls(button)).toContain('group/eye');
    // The veil and nothing else hovers: no opacity, no fade.
    expect(cls(veil).filter((c) => c.includes('hover'))).toEqual(['group-hover/eye:bg-ink/5']);
    // The glyph takes no colour step and no element fades.
    expect(
      [...cls(button), ...cls(svg)].filter((c) => /hover|opacity/.test(c)),
      'a hover on the button or the glyph',
    ).toEqual([]);
    // The glyph paints above the veil.
    expect(veil.contains(svg)).toBe(true);
    // Flush in the field's corner, which is the premise of the arithmetic below.
    expect(cls(button.parentElement!)).toEqual(
      expect.arrayContaining(['absolute', 'top-0', 'right-0']),
    );

    const fieldRadius = px(cls(input), /^rounded-\[(\d+)px\]$/);
    const veilRadius = px(cls(veil), /^rounded-\[(\d+)px\]$/);
    const veilSize = px(cls(veil), /^size-\[(\d+)px\]$/);
    // Tailwind's spacing step is 4 px.
    const fieldHeight = px(cls(input), /^h-(\d+)$/)! * 4;
    const box = px(cls(button), /^size-(\d+)$/)! * 4;
    expect(box).toBe(fieldHeight);

    expect(fieldRadius).toBe(9);
    expect(veilSize).toBeDefined();
    const inset = (box - veilSize!) / 2;
    // Inside the 1 px border, and `outer = inner + gap`.
    expect(inset).toBeGreaterThan(1);
    expect(veilRadius).toBe(fieldRadius! - inset);
  });

  it('at rest keeps its box, its glyph, the 44 hit area and the arrow', () => {
    const { button, input, veil, svg } = parts(invalid);

    expect(cls(button)).toEqual(expect.arrayContaining(TAP_44.split(' ')));
    expect(cls(button)).toEqual(expect.arrayContaining(['size-9', 'text-muted']));
    for (const el of [button, veil, svg])
      expect(
        cls(el).filter((c) => /^cursor-|:cursor-/.test(c)),
        'a cursor class',
      ).toEqual([]);
    // Transparent at rest.
    expect(cls(veil).filter((c) => c.startsWith('bg-'))).toEqual([]);
    expect(cls(svg)).toContain('size-4');
    expect(svg.getAttribute('stroke-width')).toBe('2');
    expect(cls(input)).toEqual(
      expect.arrayContaining(['pr-9', invalid ? 'border-neg' : 'border-field-border']),
    );
  });
});
