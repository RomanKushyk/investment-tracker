// @vitest-environment jsdom
// The asset form's motion (forms-and-dialogs.md § Перенесено): a field's error line fades and
// slides in over 220 ms, and a field's hover edge changes over 150 ms — on every field the form
// draws, its triggers included, while the one field recipe keeps its own timing elsewhere.
import { zodResolver } from '@hookform/resolvers/zod';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { makeFormat } from '@quirenote/core/money';
import {
  assetFormSchema,
  type AssetFormInput,
  type AssetFormValues,
} from '@quirenote/core/schemas';
import { uk } from '../../i18n/messages';
import { fieldVariants } from '../ui/field-variants';
import { assetFormDefaults } from './asset-form';

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
afterAll(() => vi.unstubAllGlobals());

const feed = vi.hoisted(() => ({ failed: false }));
vi.mock('../../hooks/useInzhurAssets', () => ({
  useInzhurAssets: () => ({
    data: undefined,
    lastGood: undefined,
    isFetching: false,
    isError: feed.failed,
    fetchAssets: () => Promise.resolve(),
  }),
}));

const { AssetFormFields } = await import('./AssetForm');

afterEach(() => {
  cleanup();
  feed.failed = false;
});

const f = makeFormat('uk');

function Harness({
  defaults,
  onForm,
}: {
  defaults: AssetFormInput;
  onForm?: (form: UseFormReturn<AssetFormInput, unknown, AssetFormValues>) => void;
}) {
  const form = useForm<AssetFormInput, unknown, AssetFormValues>({
    resolver: zodResolver(assetFormSchema('create', 'uk')),
    defaultValues: defaults,
  });
  onForm?.(form);
  return (
    <form onSubmit={form.handleSubmit(() => {})}>
      <AssetFormFields form={form} mode="create" layout="dialog" avatarColorKey="c1" />
      <button type="submit">save</button>
    </form>
  );
}

const classes = (el: Element) => el.className.split(/\s+/);
// Every control the one field recipe draws: its height and radius are the recipe's alone.
const fields = () =>
  [...document.querySelectorAll('input, button')].filter((el) => {
    const c = classes(el);
    return c.includes('h-9') && c.includes('rounded-[9px]');
  });

// A bond linked to the provider: every field the dialog can draw is on screen at once.
const LINKED: AssetFormInput = {
  ...assetFormDefaults(f, undefined, 0),
  inzhur: { kind: 'bond', ref: '' },
};

describe('the asset form’s fields hover over 150 ms', () => {
  it('on every field it draws: the inputs, the selects, the date pickers and the colour', () => {
    render(<Harness defaults={LINKED} />);
    // Name, Code, Expected, Target, Coupon rate · Colour · Yield type, Schedule, the picker ·
    // First purchase, Maturity, Next coupon.
    expect(fields()).toHaveLength(12);
    for (const el of fields()) expect(classes(el), el.outerHTML).toContain('duration-150');
  });

  it('on the manual ref field, which stands where the picker was', () => {
    render(<Harness defaults={LINKED} />);
    fireEvent.click(screen.getByRole('button', { name: uk.asset.picker.toManual }));
    expect(fields()).toHaveLength(12);
    for (const el of fields()) expect(classes(el), el.outerHTML).toContain('duration-150');
  });

  it('while the recipe itself keeps the default, so a field elsewhere is unchanged', () => {
    expect(
      fieldVariants()
        .split(/\s+/)
        .filter((c) => c.startsWith('duration-')),
    ).toEqual([]);
  });
});

describe('the asset form’s error lines', () => {
  it('fade and slide in over 220 ms', async () => {
    render(<Harness defaults={assetFormDefaults(f, undefined, 0)} />);
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await waitFor(() => expect(screen.getByText(uk.asset.message.name)).toBeTruthy());
    const lines = [...document.querySelectorAll('label > span.text-neg')];
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(classes(line)).toEqual(
        expect.arrayContaining(['animate-in', 'fade-in', 'slide-in-from-top-1', 'duration-220']),
      );
      expect(classes(line)).not.toContain('duration-200');
    }
  });
});

// forms-and-dialogs.md § Signed: a group that appears or leaves folds its height over 300 ms, the
// failure note over 220 ms, and the two ref controls swap by a crossfade over 220 ms.
describe('the asset form’s groups fold their height', () => {
  const foldOf = (el: Element | null) => {
    for (let n = el; n !== null; n = n.parentElement) {
      if (n.classList.contains('transition-[grid-template-rows]')) return n;
    }
    return null;
  };
  // The yield type's option carries the same words.
  const caption = () =>
    screen.queryByText(uk.asset.field.fixedCouponGroup, { selector: 'div.text-label-caps' });
  const innerOf = (fold: Element | null) => fold?.firstElementChild?.firstElementChild ?? null;

  it('opens the fixed-coupon group from nothing and shuts it, its gap inside the fold', () => {
    let form: UseFormReturn<AssetFormInput, unknown, AssetFormValues> | undefined;
    render(
      <Harness
        defaults={{ ...assetFormDefaults(f, undefined, 0), yieldType: 'dividends' }}
        onForm={(x) => (form = x)}
      />,
    );
    expect(caption()).toBeNull();

    act(() => form!.setValue('yieldType', 'fixed_coupon'));
    const fold = foldOf(caption());
    expect(classes(fold!)).toEqual(
      expect.arrayContaining([
        'grid-rows-[1fr]',
        'starting:grid-rows-[0fr]',
        'duration-300',
        'ease-soft',
        '-mt-2.5',
      ]),
    );
    expect(classes(innerOf(fold)!)).toContain('mt-2.5');

    act(() => form!.setValue('yieldType', 'dividends'));
    expect(classes(foldOf(caption())!)).toEqual(
      expect.arrayContaining(['grid-rows-[0fr]', 'duration-300']),
    );
  });

  it('opens the Inzhur group with its switch and shuts it with it', () => {
    render(<Harness defaults={assetFormDefaults(f, undefined, 0)} />);
    expect(screen.queryByText(uk.asset.picker.helper)).toBeNull();
    const gate = screen.getByRole('switch', { name: uk.asset.field.linkToInzhur });

    fireEvent.click(gate);
    expect(classes(foldOf(screen.getByText(uk.asset.picker.helper))!)).toEqual(
      expect.arrayContaining(['grid-rows-[1fr]', 'starting:grid-rows-[0fr]', 'duration-300']),
    );

    fireEvent.click(gate);
    expect(classes(foldOf(screen.getByText(uk.asset.picker.helper))!)).toEqual(
      expect.arrayContaining(['grid-rows-[0fr]', 'duration-300']),
    );
  });

  describe('the ref control’s swap', () => {
    const wrapperOf = (control: Element) => control.closest('label')!.parentElement!;
    const picker = () => wrapperOf(screen.getByText(uk.asset.picker.placeholder));
    const manual = () => wrapperOf(screen.getByPlaceholderText(uk.asset.placeholder.bondRef));

    it('crossfades over 220 ms, and only once something has been swapped', () => {
      render(<Harness defaults={LINKED} />);
      expect(classes(picker())).not.toContain('animate-in');

      fireEvent.click(screen.getByRole('button', { name: uk.asset.picker.toManual }));
      const toManual = manual();
      expect(classes(toManual)).toEqual(
        expect.arrayContaining(['animate-in', 'fade-in', 'duration-220']),
      );

      fireEvent.click(screen.getByRole('button', { name: uk.asset.picker.toPicker }));
      const toPicker = picker();
      expect(toPicker).not.toBe(toManual);
      expect(classes(toPicker)).toEqual(
        expect.arrayContaining(['animate-in', 'fade-in', 'duration-220']),
      );
    });

    it('folds the failure note in over 220 ms when the feed fails', () => {
      const { rerender } = render(<Harness defaults={LINKED} />);
      expect(screen.queryByText(uk.asset.picker.failed)).toBeNull();

      feed.failed = true;
      rerender(<Harness defaults={LINKED} />);
      expect(classes(foldOf(screen.getByText(uk.asset.picker.failed))!)).toEqual(
        expect.arrayContaining(['grid-rows-[1fr]', 'starting:grid-rows-[0fr]', 'duration-220']),
      );
    });
  });
});
