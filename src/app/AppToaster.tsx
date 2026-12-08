import { Toaster } from 'sonner';

import { useSheetOpen } from '../components/ui/sheet-open';
import { TAP_44 } from '../components/ui/tap-target';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { useT } from '../i18n/useT';
import { TOAST_ICONS } from './toast-glyphs';
import { useToastClear, useToastsOverSheet } from './toast-over-sheet';
import { useToastTimeLeft } from './toast-time-left';

// The B4 knob (controls-and-overlays.md § Signed). Sonner's own `outline: 0` hides the app's ring,
// so the ring is put back; its halo rides the knob's shadow.
const TOAST_KNOB = `!glass-button hover:!bg-glass-button-hover !text-ink !h-7 !m-0 !rounded-[7px] !border-0 !px-2.5 !text-small !font-semibold !whitespace-nowrap !transition-control active:scale-[.97] focus-visible:!outline-2 focus-visible:!outline-offset-2 focus-visible:!outline-focus !col-start-2 !justify-self-start ${TAP_44}`;

// 12 above whichever is higher: the dock, or `/`'s action bar riding the keyboard.
const CLEAR =
  'calc(var(--dock-h, 0px) + 12px), calc(var(--keyboard-inset, 0px) + var(--action-bar-h, 0px) + 12px)';
// Over a sheet: 12 from the top, or clear of a notch.
const TOP = 'max(12px, env(safe-area-inset-top))';

/** The app's one toaster, mounted beside the router by `main.tsx`. A component only so the close
 *  button can be named in the language on screen, which sonner takes nowhere but here. */
export function AppToaster() {
  const t = useT();
  const desktop = useIsDesktop();
  const sheetOpen = useSheetOpen();
  // Below md a sheet takes the screen's foot (notices-and-toasts.md § Wave 36).
  const over = !desktop && sheetOpen;
  // Over a sheet the toast stands at the top, over the bar, with no control and no timer but a
  // success's; every sheet's top stays 12 below its foot (`toast-over-sheet.ts`).
  // Top-right, not centre: centre's `translateX(-50%)` would undo the band's side insets.
  const position = over ? 'top-right' : 'bottom-right';
  useToastsOverSheet(over);
  useToastClear(over);
  // After the sheet's patch: the time it hands on is read from the store as the patch left it.
  const toaster = useToastTimeLeft(position);
  return (
    <>
      {/* Every value below is set here rather than in the stylesheet: sonner injects its CSS
          unlayered, which beats any layered utility, so the toast and its parts take `!` classes. */}
      <Toaster
        // Sonner focuses its list on its hotkey and hides the list's outline; the halo goes too.
        // Sonner takes its phone geometry below 600, the app below md: in the band between, the
        // list spans the width 12 a side here, as sonner's own rule draws it below 600.
        className="focus-ring-none max-md:!right-3 max-md:!left-3 max-md:!w-auto"
        ref={toaster}
        position={position}
        // Sonner swaps to this offset at its own breakpoint, not the app's.
        // THE BOTTOM IS A `max()` of floors, never a sum: the dock, and `/`'s action bar over
        // the keyboard, each already pad past the home indicator, so a sum would double-count
        // it. Each publishes its height while it is up; the higher edge decides.
        mobileOffset={{
          top: TOP,
          left: '12px',
          right: '12px',
          bottom: `max(14px, env(safe-area-inset-bottom), ${CLEAR})`,
        }}
        // The same floors on the desktop offset, which sonner still uses up to md. The left and
        // right are omitted on purpose: sonner fills a missing key with its own 24.
        offset={{ top: TOP, bottom: `max(24px, ${CLEAR})` }}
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
            // row, the one action under the sentence on the next, one gap for both. Sonner's
            // `outline: 0` hides the app's ring, so it is put back as on the knob, the halo last.
            toast: `!glass [--shadow-glass:var(--shadow-popover),var(--focus-halo)] focus-visible:!outline-2 focus-visible:!outline-offset-2 focus-visible:!outline-focus !border-0 !rounded-[13px] !py-[14px] !px-4 !gap-2.5 !grid !grid-cols-[auto_1fr] !items-start max-md:!w-full`,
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
