// @vitest-environment jsdom
// The asset form's motion (forms-and-dialogs.md § Перенесено): a field's error line fades and
// slides in over 220 ms, and a field's hover edge changes over 150 ms — on every field the form
// draws, its triggers included, while the one field recipe keeps its own timing elsewhere.
import { zodResolver } from '@hookform/resolvers/zod';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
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

afterEach(cleanup);

const f = makeFormat('uk');

function Harness({ defaults }: { defaults: AssetFormInput }) {
  const form = useForm<AssetFormInput, unknown, AssetFormValues>({
    resolver: zodResolver(assetFormSchema('create', 'uk')),
    defaultValues: defaults,
  });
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
