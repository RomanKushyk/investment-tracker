// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { EditMode } from '../../hooks/useEditMode';
import { EditActions } from './EditActions';

// #889: the Save is gated while there is nothing to save, and busy while the save runs, so a
// pressed Save never reads like one you may never press (button-variants.ts, the tones).
const mode: EditMode = {
  editing: true,
  start: () => {},
  requestExit: () => {},
  exit: () => {},
  asking: false,
  keepEditing: () => {},
  discard: () => {},
};

// The batch Save by its name, disabled in both states: the tone is all that differs.
const save = () => {
  const button = screen.getByRole('button', { name: /^(Зберегти|Save)$/ });
  expect(button).toHaveProperty('disabled', true);
  return button.className.split(/\s+/);
};

// The batch Cancel is disabled only while the save runs, so it is busy, never gated (#892).
const cancel = () => {
  const button = screen.getByRole('button', { name: /^(Скасувати|Cancel)$/ });
  expect(button).toHaveProperty('disabled', true);
  return button.className.split(/\s+/);
};

afterEach(cleanup);

describe("the batch Save's disabled tone follows its cause", () => {
  it('is gated with nothing to save', () => {
    render(<EditActions mode={mode} variant="batch" onSave={() => {}} saveDisabled />);
    expect(save()).toContain('disabled:bg-accent-disabled');
    expect(save()).not.toContain('disabled:opacity-70');
  });

  it('is busy while the save runs', () => {
    render(<EditActions mode={mode} variant="batch" onSave={() => {}} saveDisabled busy />);
    expect(save()).toContain('disabled:opacity-70');
    expect(save().filter((c) => c.startsWith('disabled:bg-'))).toEqual([]);
  });
});

describe("the batch Cancel's disabled tone is busy while the save runs", () => {
  it('reads 70 %, not the gated 50 %', () => {
    render(<EditActions mode={mode} variant="batch" onSave={() => {}} saveDisabled busy />);
    expect(cancel()).toContain('disabled:opacity-70');
    expect(cancel()).not.toContain('disabled:opacity-50');
  });
});
