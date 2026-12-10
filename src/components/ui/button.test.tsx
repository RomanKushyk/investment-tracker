// @vitest-environment jsdom
// A busy Button says so to assistive technology: it is `aria-busy`, and a polite status beside it
// carries the words. Gated and enabled ones carry neither.
import { cleanup, render, screen } from '@testing-library/react';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

// Set before the stores load: the persisted settings read `localStorage` as they load.
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
const { useSettings } = await import('../../state/settings');
const { Button } = await import('./Button');

afterAll(() => vi.unstubAllGlobals());
afterEach(() => {
  cleanup();
  useSettings.setState(useSettings.getInitialState(), true);
});

const described = (button: HTMLElement) =>
  (button.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);

/** The one status element the button is described by, outside the button. */
function statusOf(button: HTMLElement) {
  const ids = described(button);
  const found = ids
    .map((id) => document.getElementById(id))
    .filter((el): el is HTMLElement => el?.getAttribute('role') === 'status');
  expect(found).toHaveLength(1);
  expect(button.contains(found[0])).toBe(false);
  return found[0];
}

describe('a busy Button', () => {
  it('is aria-busy and described by a polite status that says «Зачекайте…»', () => {
    render(
      <Button variant="primary" disabled disabledTone="busy">
        Зберегти
      </Button>,
    );
    const button = screen.getByRole('button');
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(statusOf(button).textContent).toBe('Зачекайте…');
  });

  it('says «Working…» in English', () => {
    useSettings.setState({ language: 'en' });
    render(
      <Button variant="primary" disabled disabledTone="busy">
        Save
      </Button>,
    );
    const button = screen.getByRole('button');
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(statusOf(button).textContent).toBe('Working…');
  });

  it('keeps the caller’s own aria-describedby beside the status, and only that once it is no longer busy', () => {
    const { rerender } = render(
      <>
        <p id="hint">x</p>
        <Button variant="primary" disabled disabledTone="busy" aria-describedby="hint">
          S
        </Button>
      </>,
    );
    const button = screen.getByRole('button');
    expect(described(button)).toHaveLength(2);
    expect(described(button)).toContain('hint');
    expect(statusOf(button).textContent).toBe('Зачекайте…');

    rerender(
      <>
        <p id="hint">x</p>
        <Button variant="primary" disabled={false} disabledTone="busy" aria-describedby="hint">
          S
        </Button>
      </>,
    );
    expect(button.getAttribute('aria-describedby')).toBe('hint');
    expect(button.getAttribute('aria-busy')).toBeNull();
  });

  it('mounts its status empty, so the words that come are a change in a live region', () => {
    const { rerender } = render(
      <Button variant="primary" disabledTone="busy">
        S
      </Button>,
    );
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');

    rerender(
      <Button variant="primary" disabled disabledTone="busy">
        S
      </Button>,
    );
    expect(screen.getByRole('status')).toBe(status);
    expect(status.textContent).toBe('Зачекайте…');
  });
});

describe('a Button with no variant', () => {
  it('fails the typecheck, so no bare Button spends the accent fill unnamed', () => {
    // @ts-expect-error The variant is required (#115).
    const bare = <Button>Save</Button>;
    expect(bare.type).toBe(Button);
  });
});

describe('a Button that is not busy', () => {
  it.each([
    ['gated', <Button variant="primary" disabled disabledTone="gated" key="g" />],
    ['disabled with no tone', <Button variant="primary" disabled key="d" />],
    ['enabled with the busy tone', <Button variant="primary" disabledTone="busy" key="e" />],
  ])('%s carries neither aria-busy nor aria-describedby', (_name, ui) => {
    render(ui);
    const button = screen.getByRole('button');
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(button.getAttribute('aria-describedby')).toBeNull();
  });
});
