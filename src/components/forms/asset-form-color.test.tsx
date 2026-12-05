// @vitest-environment jsdom
// Where the «Колір» field stands in the asset form: in the dialog beside «Код», never in the
// quick-create, and a pick repaints the avatar preview at once (palette.md § Signed, D2).
import { zodResolver } from '@hookform/resolvers/zod';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { assetFromForm } from '@quirenote/core/asset-builder';
import { makeFormat } from '@quirenote/core/money';
import {
  assetFormSchema,
  type AssetFormInput,
  type AssetFormValues,
} from '@quirenote/core/schemas';
import type { ColorKey } from '@quirenote/core/types';
import { uk } from '../../i18n/messages';
import { assetFormDefaults } from './asset-form';

// The language lives in a persisted store, which writes through on every change.
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
// The date pickers ask which shell they are in; the phone one is enough here.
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
// A Switch inside a <form> measures its hidden input, and jsdom has no observer to do it with.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
afterAll(() => vi.unstubAllGlobals());

// No feed: the Inzhur link group is off, and nothing here reads it.
vi.mock('../../hooks/useInzhurAssets', () => ({
  useInzhurAssets: () => ({
    data: undefined,
    lastGood: undefined,
    isFetching: false,
    isError: false,
    fetchAssets: () => Promise.resolve(),
  }),
}));

const { AssetFormFields } = await import('./AssetForm');
const { useSettings } = await import('../../state/settings');

afterEach(() => {
  cleanup();
  useSettings.setState({ language: 'uk' });
});

const f = makeFormat('uk');
const FILLED = { name: 'Gold bond', code: 'GB', expectedPct: '14', targetPct: '40' };

function Harness({
  layout,
  defaults,
  avatarColorKey = 'c1',
  onValues = () => {},
}: {
  layout: 'dialog' | 'inline';
  defaults: AssetFormInput;
  avatarColorKey?: ColorKey;
  onValues?: (values: AssetFormValues) => void;
}) {
  const form = useForm<AssetFormInput, unknown, AssetFormValues>({
    resolver: zodResolver(assetFormSchema('create', 'uk')),
    defaultValues: defaults,
  });
  return (
    <form onSubmit={form.handleSubmit(onValues)}>
      <AssetFormFields form={form} mode="create" layout={layout} avatarColorKey={avatarColorKey} />
      <button type="submit">save</button>
    </form>
  );
}

// The date pickers are popover buttons too, so the colour's is found through its label.
const trigger = () =>
  screen.getByText(uk.asset.field.color).closest('label')!.querySelector('button')!;
const classes = (el: Element) => el.className.split(/\s+/);
const NAMES = uk.asset.colorName;
const namingAColour = () =>
  [...document.querySelectorAll('button')].filter((b) =>
    Object.values(NAMES).some((name) => b.textContent.includes(name)),
  );

describe('the dialog asks for the colour beside the code', () => {
  it('shows «Колір» as a field, on the cycled default, in a row that is two columns from md', () => {
    render(<Harness layout="dialog" defaults={assetFormDefaults(f, undefined, 5)} />);
    const colour = screen.getByText(uk.asset.field.color).closest('label')!;
    expect(trigger().textContent).toContain('Трояндовий');
    const row = colour.parentElement!;
    expect(row.contains(screen.getByText(uk.asset.field.code).closest('label'))).toBe(true);
    expect(classes(row)).toEqual(expect.arrayContaining(['grid', 'md:grid-cols-2']));
    // One column below md: the unprefixed class would hold the pair on one row at 360.
    expect(classes(row)).not.toContain('grid-cols-2');
  });

  it('shows the chosen colour, not a default, when the form opens on one', () => {
    render(
      <Harness
        layout="dialog"
        defaults={{ ...assetFormDefaults(f, undefined, 0), colorKey: 'c7' }}
        avatarColorKey="c1"
      />,
    );
    expect(trigger().textContent).toContain('Патиновий');
  });

  it('repaints the avatar preview the moment a colour is picked', async () => {
    render(<Harness layout="dialog" defaults={assetFormDefaults(f, undefined, 0)} />);
    const avatar = screen.getByText('GB');
    expect(classes(avatar)).toContain('bg-c1-tint');
    fireEvent.click(trigger());
    await waitFor(() => expect(screen.getByRole('radiogroup')).toBeTruthy());
    fireEvent.click(screen.getByRole('radio', { name: 'Сланцевий' }), { detail: 1 });
    expect(classes(avatar)).toContain('bg-c3-tint');
    expect(classes(avatar)).not.toContain('bg-c1-tint');
  });

  it('submits the picked colour with the rest of the form', async () => {
    const onValues = vi.fn();
    render(
      <Harness
        layout="dialog"
        defaults={{ ...assetFormDefaults(f, undefined, 0), ...FILLED }}
        onValues={onValues}
      />,
    );
    fireEvent.click(trigger());
    await waitFor(() => expect(screen.getByRole('radiogroup')).toBeTruthy());
    fireEvent.click(screen.getByRole('radio', { name: 'Моховий' }), { detail: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await waitFor(() => expect(onValues).toHaveBeenCalled());
    expect(onValues.mock.calls[0][0].colorKey).toBe('c8');
  });
});

describe('the quick-create asks for no colour', () => {
  it('shows no «Колір» field and no palette button', () => {
    render(<Harness layout="inline" defaults={assetFormDefaults(f)} />);
    expect(screen.queryByText(uk.asset.field.color)).toBeNull();
    expect(namingAColour()).toEqual([]);
  });

  it('submits no colour, so the builder takes the cycled default', async () => {
    const onValues = vi.fn();
    render(
      <Harness
        layout="inline"
        defaults={{ ...assetFormDefaults(f), ...FILLED }}
        onValues={onValues}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await waitFor(() => expect(onValues).toHaveBeenCalled());
    const values: AssetFormValues = onValues.mock.calls[0][0];
    expect(values.colorKey).toBeUndefined();
    expect(assetFromForm(values, '2026-08-01', 5).colorKey).toBe('c6');
  });
});
