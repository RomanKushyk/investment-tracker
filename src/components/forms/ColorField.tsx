import { Check, ChevronDown } from 'lucide-react';
import { Popover, RadioGroup } from 'radix-ui';
import { useId, useRef, useState } from 'react';

import { COLOR_KEYS } from '@quirenote/core/colors';
import type { ColorKey } from '@quirenote/core/types';
import { useT } from '../../i18n/useT';
import { fieldVariants } from '../ui/field-variants';
import { TAP_44 } from '../ui/tap-target';

// One map for the field's 14 px dot and the palette's 28 px swatch.
const BG: Record<ColorKey, string> = {
  c1: 'bg-c1',
  c2: 'bg-c2',
  c3: 'bg-c3',
  c4: 'bg-c4',
  c5: 'bg-c5',
  c6: 'bg-c6',
  c7: 'bg-c7',
  c8: 'bg-c8',
};

// The chosen swatch: a 2 px `card` halo, a 2 px `ink` ring, then the focus halo (focus-ring.test).
const CHOSEN = 'shadow-[0_0_0_2px_var(--color-card),0_0_0_4px_var(--color-ink),var(--focus-halo)]';

// The asset dialog's «Колір» (palette.md § Signed, D2): a field that shows the colour as a dot and
// its name, opening a palette of eight swatches. The palette is a radio group, so the arrows move
// and select (WAI-ARIA radio pattern); the field adds the open and close keys on top.
export function ColorField({
  value,
  onChange,
  label,
}: {
  value: ColorKey;
  onChange: (key: ColorKey) => void;
  label: string;
}) {
  const names = useT().asset.colorName;
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          ref={triggerRef}
          type="button"
          // The field's own label would name it alone, and the colour is the value it holds.
          aria-label={`${label}: ${names[value]}`}
          // Enter and Space open it as a native button's click; Down is added here.
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
            }
          }}
          className={fieldVariants({
            fill: 'page',
            edge: 'rest',
            // The asset form's fields hover over 150 ms, and this field is the asset form's alone.
            className: `flex w-full items-center justify-between gap-2 px-3 font-mono text-body text-ink duration-150 active:scale-[.97] max-md:text-base ${TAP_44}`,
          })}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden className={`size-3.5 flex-none rounded-full ${BG[value]}`} />
            <span className="truncate">{names[value]}</span>
          </span>
          <ChevronDown size={14} strokeWidth={2.5} className="text-muted" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          aria-labelledby={titleId}
          // Radix's non-modal popover skips this hand-back after a press outside, which would
          // leave focus on the body; the palette signs it for every way of closing.
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            triggerRef.current?.focus();
          }}
          // The radio swallows Enter's default, but the event still reaches here.
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              setOpen(false);
            }
          }}
          className="z-50 w-[328px] animate-in rounded-[14px] glass px-3.5 pt-3 pb-3.5 duration-200 zoom-in-95 [--glass-edge:var(--color-field-border)] fade-in"
        >
          <div id={titleId} className="mb-2.5 text-label-caps text-muted uppercase">
            {label}
          </div>
          <RadioGroup.Root
            aria-label={label}
            value={value}
            onValueChange={(v) => onChange(v as ColorKey)}
            // The root is focusable for Radix's hand-off; a press on a gap would park focus there.
            onMouseDown={(e) => {
              if (!(e.target as Element).closest('[role="radio"]')) e.preventDefault();
            }}
            className="grid grid-cols-[repeat(4,72px)] gap-x-1 gap-y-3"
          >
            {COLOR_KEYS.map((k) => {
              const chosen = k === value;
              return (
                <RadioGroup.Item
                  key={k}
                  value={k}
                  // A real press picks and closes. Radix selects an arrow move through `click()`,
                  // which has no `detail`, so the arrows select without closing.
                  onClick={(e) => {
                    if (e.detail > 0) setOpen(false);
                  }}
                  className="group flex min-h-11 flex-col items-center gap-1 focus-ring-none"
                >
                  <span
                    aria-hidden
                    className={`relative grid size-7 place-items-center rounded-[7px] transition-control group-focus-visible:outline-2 group-focus-visible:outline-offset-[6px] group-focus-visible:outline-focus group-focus-visible:outline-solid ${BG[k]} ${chosen ? CHOSEN : ''}`}
                  >
                    {chosen && <Check size={14} strokeWidth={2.75} className="text-card" />}
                  </span>
                  <span
                    className={
                      chosen ? 'text-label font-semibold text-ink' : 'text-label text-muted'
                    }
                  >
                    {names[k]}
                  </span>
                </RadioGroup.Item>
              );
            })}
          </RadioGroup.Root>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
