import { Check, ChevronDown } from 'lucide-react';
import { Select as RadixSelect } from 'radix-ui';
import type { ReactNode } from 'react';

import { fieldVariants, type FieldFill } from './field-variants';
import { Scroller } from './Scroller';
import { TAP_44 } from './tap-target';

// A generic string-value select on the app's field shape. `bg` is an explicit
// variant, not a className override, so a caller cannot end up with two
// same-property utilities fighting over generated-CSS order.
export interface SelectOption {
  value: string;
  label: string;
  // Muted secondary text after the label ("Fund name · fund-slug"). It sits
  // OUTSIDE Radix's ItemText on purpose: the trigger shows the selected item's
  // ItemText only, so a picked option reads as its label alone.
  hint?: string;
}

export function Select({
  value,
  onValueChange,
  options,
  placeholder,
  className = '',
  invalid = false,
  bg = 'page',
  disabled = false,
  disabledTone = 'gated',
  onOpenChange,
  status,
  scrollList = false,
  id,
  ariaLabelledBy,
  ariaDescribedBy,
}: {
  value: string;
  onValueChange: (v: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  /**
   * The form-error idiom the inputs take: border `neg` plus `aria-invalid`.
   * Without it a select cannot say it is the field at fault, so a form-level
   * "check the highlighted fields" names nothing.
   */
  invalid?: boolean;
  // Wave 8's field rests on `page`; `card` stays for a surface that still draws it.
  bg?: FieldFill;
  disabled?: boolean;
  // The Button's two tones: `busy` is a wait, so it dims less than a gate.
  disabledTone?: 'gated' | 'busy';
  // Fires on open/close — the Inzhur picker fetches its list on first open.
  onOpenChange?: (open: boolean) => void;
  // Non-selectable row(s) after the options: the picker's loading and empty rows
  // and its stale footer.
  status?: ReactNode;
  // An explicit opt-in, not a className override, so the existing short selects
  // keep their exact unbounded height; only a whole-feed picker needs the cap.
  scrollList?: boolean;
  /**
   * Accessible naming for a Select whose only visible label is the value it
   * displays — a picker in a header row has no `<label>` to point at.
   *
   * `aria-labelledby`, NEVER `aria-label`: a trigger's accessible name is
   * computed from its CONTENTS, which here is the selected value, and
   * `aria-label` replaces that — so the control announces its purpose and never
   * what it is set to. Pass BOTH ids, the hidden label's and the trigger's own,
   * and the name is the concatenation.
   */
  id?: string;
  ariaLabelledBy?: string;
  /** The element that explains the current selection — e.g. a resolved window. */
  ariaDescribedBy?: string;
}) {
  const rows = (
    <>
      {options.map((o) => (
        <RadixSelect.Item
          key={o.value}
          value={o.value}
          // `py-3` below the breakpoint grows the row to the hit area
          // rather than overlaying it: a list row's drawn box IS its
          // highlight fill, and an overlay would make adjacent rows fight
          // over the shared area. The radius is CONCENTRIC (14 − 5), not
          // proportional, so the height does not move it. The highlight is the
          // hover too (Radix focuses the row under the pointer), so it takes the
          // hover's veil, eased over 150 ms (loading-and-compositions.md § Перенесено).
          // *Interaction rules*
          className="flex cursor-default items-center justify-between gap-2 rounded-[9px] px-3 py-2 font-mono text-body transition-control duration-150 focus-ring-none data-[highlighted]:bg-ink/5 max-md:py-3"
        >
          <span>
            <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
            {o.hint !== undefined && <span className="text-muted"> · {o.hint}</span>}
          </span>
          <RadixSelect.ItemIndicator>
            <Check size={14} strokeWidth={2.5} aria-hidden className="text-accent" />
          </RadixSelect.ItemIndicator>
        </RadixSelect.Item>
      ))}
      {status}
    </>
  );
  return (
    <RadixSelect.Root
      value={value}
      onValueChange={onValueChange}
      onOpenChange={onOpenChange}
      disabled={disabled}
    >
      <RadixSelect.Trigger
        id={id}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={invalid || undefined}
        aria-busy={(disabled && disabledTone === 'busy') || undefined}
        // `max-md:text-base` for the same reason the fields take 16: this trigger
        // DISPLAYS a value, and a select reading 13px beside an input reading 16
        // is the pair looking mismatched on the one screen where it shows. It is
        // a button, so it never triggers the iOS zoom itself.
        className={fieldVariants({
          fill: bg,
          edge: invalid ? 'invalid' : 'rest',
          className: `flex w-full items-center justify-between gap-2 px-3 font-mono text-body text-ink active:scale-[.97] disabled:pointer-events-none ${disabledTone === 'busy' ? 'disabled:opacity-70' : 'disabled:opacity-50'} max-md:text-base ${TAP_44} ${className}`,
        })}
      >
        {/* THE VALUE TRUNCATES, and it has to: the longest yield-type label in
            the asset form's two-column row at 360 wrapped to two lines inside a
            36px box with no rounded edge around it. `min-w-0` is the half that
            does the work — a flex item's floor is its content, so `truncate`
            alone cannot shrink it. */}
        <span className="min-w-0 truncate">
          <RadixSelect.Value placeholder={placeholder} />
        </span>
        <RadixSelect.Icon>
          <ChevronDown size={14} strokeWidth={2.5} className="text-muted" />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={6}
          // 14, not the 16 a surface would take: the items sit in this popover's
          // corners at a uniform 5px inset, so this is the concentric case, 9 + 5.
          // The DatePicker keeps 16 because its only corner-adjacent child is an
          // absolutely-placed arrow, not a box that hugs all four. The glass draws
          // its edge inside the box, so `p-px` keeps the scrolling viewport off it.
          className="z-50 animate-in overflow-hidden rounded-[14px] glass p-px duration-200 zoom-in-95 [--glass-edge:var(--color-field-border)] fade-in"
          style={{ width: 'var(--radix-select-trigger-width)' }}
        >
          {scrollList ? (
            <Scroller
              className="max-h-60 py-1"
              wrapViewport={(viewport) => (
                // overflowY unset: ScrollArea flips it when the bar mounts, under the Select's `overflow`
                // shorthand, and React warns on a shorthand/longhand collision.
                <RadixSelect.Viewport asChild style={{ overflowY: undefined }}>
                  {viewport}
                </RadixSelect.Viewport>
              )}
            >
              {rows}
            </Scroller>
          ) : (
            <RadixSelect.Viewport className="p-1">{rows}</RadixSelect.Viewport>
          )}
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
