import { Toaster } from 'sonner';

import { TAP_44 } from '../components/ui/tap-target';
import { useT } from '../i18n/useT';
import { TOAST_ICONS } from './toast-glyphs';

// The B4 knob (controls-and-overlays.md § Signed). Sonner's own `outline: 0` hides the app's ring,
// so the ring is put back; its halo rides the knob's shadow.
const TOAST_KNOB = `!glass-button hover:!bg-glass-button-hover !text-ink !h-7 !m-0 !rounded-[7px] !border-0 !px-2.5 !text-small !font-semibold !whitespace-nowrap !transition-control active:scale-[.97] focus-visible:!outline-2 focus-visible:!outline-offset-2 focus-visible:!outline-focus !col-start-2 !justify-self-start ${TAP_44}`;

/** The app's one toaster, mounted beside the router by `main.tsx`. A component only so the close
 *  button can be named in the language on screen, which sonner takes nowhere but here. */
export function AppToaster() {
  const t = useT();
  return (
    <>
      {/* Every value below is set here rather than in the stylesheet: sonner injects its CSS
          unlayered, which beats any layered utility, so the toast and its parts take `!` classes. */}
      <Toaster
        // Sonner focuses its list on its hotkey and hides the list's outline; the halo goes too.
        className="focus-ring-none"
        // Sonner swaps to this offset at its own breakpoint, not the app's.
        // The bottom pays back `env(safe-area-inset-bottom)` whenever that is larger, so
        // the toast never sits under the home indicator where `viewport-fit=cover`
        // extends the page.
        //
        // THE BOTTOM IS A `max()`, so a toast never covers the sticky action bar that raised
        // it, the control reached for next. `/` publishes the bar's measured height
        // while it is up, and `--keyboard-inset` is the strip iOS gives the keyboard
        // without shrinking the layout viewport. The open «Ще» sheet publishes its height,
        // measured to the screen's edge, for the same reason: «Вийти» is the control
        // reached for next.
        //
        // `max()` and NOT a sum, which is the part worth reading twice: summed, the two
        // safe-area terms double-count — the bar already pads itself past the home
        // indicator — so the toast would float further above it on exactly the devices
        // where the gap is already largest. As a max, each term is a floor and the
        // tallest wins.
        mobileOffset={{
          left: '12px',
          right: '12px',
          bottom:
            'max(14px, env(safe-area-inset-bottom), calc(var(--keyboard-inset, 0px) + var(--action-bar-h, 0px) + 14px), calc(var(--drawer-band-h, 0px) + 14px))',
        }}
        // AND THE SAME FLOOR ON THE DESKTOP OFFSET: sonner's breakpoint and the app's `md` do
        // not line up, and in the band between them the action bar is on screen while sonner
        // still uses this offset. The other three sides are omitted on purpose: sonner fills
        // a missing key with its own default.
        offset={{
          bottom:
            'max(24px, calc(var(--keyboard-inset, 0px) + var(--action-bar-h, 0px) + 14px), calc(var(--drawer-band-h, 0px) + 14px))',
        }}
        // THE TOASTER TAKES ITS OWN PRESSES: an open dialog sets `pointer-events: none` on the
        // body, which the toast would inherit, passing its presses to whatever lies beneath.
        // No modal dialog closes for such a press (`keepOpenForToasts`).
        style={{ pointerEvents: 'auto' }}
        icons={TOAST_ICONS}
        toastOptions={{
          closeButtonAriaLabel: t.toast.close,
          // The close sits INSIDE the trailing edge, so its tap overlay stays on the toast
          // (`docs/superpowers/specs/2026-11-05-layout-refresh/notices-and-toasts.md` § Signed).
          // Sonner gives its buttons the hand; only a link shows it (*Interaction rules*).
          classNames: {
            // The glass on its own edge, with the popover shadow, so the toast loses its shadow in
            // dark with the popovers. A grid: the glyph, the sentence and the close on the first
            // row, the one action under the sentence on the next, one gap for both.
            toast: `!glass [--shadow-glass:var(--shadow-popover)] !border-0 !rounded-[13px] !py-[14px] !px-4 !gap-2.5 !grid !grid-cols-[auto_1fr] !items-start`,
            icon: '!size-[18px] !m-0 [&_svg]:!m-0',
            content: '!col-start-2',
            closeButton: `!relative !top-auto !right-auto !left-auto !col-start-3 !row-start-1 !size-7 !shrink-0 !transform-none not-data-[disabled=true]:!cursor-default !rounded-[7px] !border-field-border !bg-card !text-ink !transition-control hover:!bg-card-hover active:scale-[.97] ${TAP_44}`,
            actionButton: `!cursor-default ${TOAST_KNOB}`,
            cancelButton: `!cursor-default ${TOAST_KNOB}`,
            // The body role, over sonner's own line heights.
            title: '!text-body',
            description: '!text-body',
          },
          // Sonner paints from its own `theme` prop, light by default; the palette makes the text
          // follow the app's theme, with no second source of truth for which is on.
          style: {
            fontFamily: 'var(--font-sans)',
            color: 'var(--color-ink)',
          },
        }}
      />
    </>
  );
}
