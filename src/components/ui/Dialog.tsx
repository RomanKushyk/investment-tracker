import { AlertDialog as RadixAlertDialog, Dialog as RadixDialog } from 'radix-ui';
import { Fragment, useRef, type ReactNode } from 'react';

import { useIsDesktop } from '../../hooks/useIsDesktop';
import { Scroller } from './Scroller';
import { DIALOG_GUTTER, DIALOG_RADIUS } from './scroller-geometry';
import { holdSheet } from './sheet-open';
import { keepOpenForToasts } from './toaster-press';

// The app's dialog idiom; Radix provides the focus trap, Escape and the scroll lock, the wrapper
// gives focus back to the control that opened it, and every dialog renders a title for its
// accessible name. A HOST MUST KEEP RENDERING A CLOSED DIALOG rather than unmounting it: Radix
// holds the node until the closed-state animation ends, so unmounting skips the exit.
export const DialogTitle = RadixDialog.Title;

// `scrim`, THE APP'S ONE VEIL: it must darken in BOTH themes, so it cannot be an alpha
// over a token that inverts — a per-theme alpha over a fixed dark hue is the job.
// Below md the scrim fades over 220 both ways, the sheet's own timing.
const OVERLAY_CLASS =
  'bg-scrim fixed inset-0 z-50 data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:duration-300 max-md:data-[state=open]:duration-220 data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=closed]:duration-220';
// The dialog glass: its own thicker fill over the scrim, and wave 8's `field-border` edge in place
// of the glass stroke. Its light reading over the veil is a ruled shortfall, at the fill's value.
// The edge is drawn inside the box, where the border sat, so each panel pads 1 px: its content
// keeps its place and cannot paint over the edge. SHEET leaves the padding to its user.
const SURFACE =
  'glass [--glass-fill:var(--color-glass-dialog-fill)] [--glass-edge:var(--color-field-border)] fixed z-50 overflow-hidden rounded-3xl';

/** Below md, the inset sheet (M2): 12 from the sides, above the larger of the bottom safe area
 *  and the keyboard — iOS keeps reporting the safe area under the keyboard, so a sum would float
 *  it above the keyboard by the home indicator's inset — and capped so its top stays 68 down, or
 *  12 below a toast's foot (`--toast-clear`). It travels its height plus that offset, so it starts
 *  wholly off screen, and takes no tap while it leaves. The DatePicker's sheet is this one. It
 *  transitions `--sheet-bottom` alone, whatever `duration-*` the panel wears, so the keyboard's
 *  lift moves `bottom` and the cap together; the cap has no timing of its own, and `--toast-clear`
 *  times its return. */
export const SHEET = `${SURFACE} max-md:inset-x-[12px] max-md:[--sheet-bottom:max(calc(12px+env(safe-area-inset-bottom)),calc(var(--keyboard-inset,0px)+12px))] max-md:bottom-(--sheet-bottom) max-md:max-h-[calc(100dvh-var(--toast-clear)-var(--sheet-bottom))] max-md:[transition-property:--sheet-bottom] max-md:data-[state=open]:animate-sheet-in max-md:data-[state=closed]:animate-sheet-out max-md:data-[state=closed]:pointer-events-none`;

const CENTRED_ACROSS = 'md:left-1/2 md:w-[calc(100vw-32px)] md:-translate-x-1/2';
// At md and up, centred. `dvh`, not `vh`: `100vh` is the height with the toolbars RETRACTED, so a
// fraction of it runs under the chrome. `dvh` knows nothing about the keyboard, which on iOS does
// not resize the layout viewport, so both the BOUND and the CENTRE subtract `--keyboard-inset`.
// `* 0.5` and NOT `/ 2`: Tailwind reads a slash in an arbitrary value as the opacity modifier.
// The cap is the caller's to pick, never appended: two `md:max-h` on one panel resolve by
// stylesheet order, not by which came last.
const PANEL_CAP = 'md:max-h-[calc((100dvh-var(--keyboard-inset,0px))*0.85)]';
// The import's band takes its own, signed cap (forms-and-dialogs.md § Перенесено). It holds no
// field, so no keyboard opens over it and the bound leaves `--keyboard-inset` out.
const IMPORT_CAP = 'md:max-h-[calc(100dvh-48px)]';
const PANEL_CLASS = `${SHEET} ${CENTRED_ACROSS} md:top-1/2 md:translate-y-[calc(-50%-var(--keyboard-inset,0px)*0.5)] md:data-[state=open]:animate-in md:data-[state=open]:fade-in md:data-[state=open]:zoom-in-95 data-[state=open]:duration-300 md:data-[state=closed]:animate-out md:data-[state=closed]:fade-out md:data-[state=closed]:zoom-out-95 data-[state=closed]:duration-220 grid grid-rows-[auto_minmax(0,1fr)_auto] p-px`;
// TOP-ANCHORED at every width, so a flow whose steps grow downward keeps its top edge; below md it
// takes the sheet's side inset. The keyboard only shortens the cap, which the Scroller holds.
const TOP_PANEL_CLASS = `${SURFACE} max-md:inset-x-[12px] ${CENTRED_ACROSS} top-4 md:top-16 data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95 data-[state=open]:duration-300 data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=closed]:zoom-out-95 data-[state=closed]:duration-220 p-px`;
const TOP_CAP =
  'max-h-[calc(100dvh-var(--keyboard-inset,0px)-34px)] md:max-h-[calc(100dvh-var(--keyboard-inset,0px)-130px)]';

// THE PANEL IS THREE BANDS AND ONLY THE MIDDLE ONE SCROLLS: a title that slides away
// takes "what am I confirming" with it, and a Save button that scrolls has to be
// hunted for. A GRID AND NOT A FLEX COLUMN, because a scrolling box needs a parent
// whose height is DEFINITE — `flex-1` under a `max-h`-clamped container is not, so
// `h-full` quietly becomes `auto` and the footer paints over the fields.
//
// The two bands sit OUTSIDE the body's Scroller and never see `--rail-gutter`, so they pad by
// the inset it gives its content at the panel's radius, and all three line up.

export function DialogHeader({ children }: { children: ReactNode }) {
  return (
    <div className="pt-6 pb-4" style={DIALOG_GUTTER}>
      {children}
    </div>
  );
}

export function DialogFooter({ children }: { children: ReactNode }) {
  return (
    <div className="pt-4 pb-6" style={DIALOG_GUTTER}>
      {children}
    </div>
  );
}

/** The drawn order is the focus order (W1, WCAG 2.4.3), so the buttons swap in the DOM; keyed, so
 *  crossing md moves a focused button rather than relabelling it as the other one. */
export function DialogActions({ cancel, children }: { cancel: ReactNode; children?: ReactNode }) {
  const desktop = useIsDesktop();
  const dismiss = <Fragment key="cancel">{cancel}</Fragment>;
  const actions = <Fragment key="actions">{children}</Fragment>;
  return (
    <div className="flex flex-col gap-2.5 md:flex-row md:flex-wrap md:justify-end">
      {desktop ? [dismiss, actions] : [actions, dismiss]}
    </div>
  );
}

/** The scrolling band. It passes the PANEL's radius even though it usually reaches no
 *  corner, so the rail holds the same line it holds in a dialog with no footer that
 *  does. One position, not two. */
export function DialogBody({
  children,
  className = '',
}: {
  children: ReactNode;
  /** Layout for the CONTENT box inside the scrollport — `flex`, `gap`, nothing else.
   *  NOT the same target as `Scroller`'s prop of the same name, which is the viewport:
   *  a `max-h-…` sent here lands on the content and makes it shrink and clip instead
   *  of scroll. The height is the grid row's job. */
  className?: string;
}) {
  return (
    // BOTH floors: a grid item's automatic minimum size is its content on EITHER axis,
    // so a field wider than the panel makes this refuse to shrink and the root clips
    // the surplus with no rail to reach it.
    <div className="min-h-0 min-w-0">
      {/* `both`, not `vertical`: a dialog holds whatever a caller puts in it, and the
          axis a Scroller does not manage is `overflow: hidden`. */}
      <Scroller radius={DIALOG_RADIUS} orientation="both">
        {/* The caller's layout goes on an inner box, never the viewport: the viewport
            is a fixed-height parent, so a `flex flex-col` there makes the content a
            flex ITEM and the fields compress to fit instead of overflowing. */}
        <div className={className}>{children}</div>
      </Scroller>
    </div>
  );
}

/**
 * Radix returns focus only to a `Dialog.Trigger`, and none of the app's dialogs has one: a row's
 * button, a key handler and a sibling opener open them. So the wrapper keeps the control that held
 * focus as the dialog opened and gives it back as it closes (WAI-ARIA APG, Dialog). A host that
 * places focus itself calls `preventDefault()`; one whose act removes the opener names the next
 * control, as `DeleteAssetDialog` does.
 */
function useReturnFocus(
  onOpenAutoFocus?: (event: Event) => void,
  onCloseAutoFocus?: (event: Event) => void,
) {
  const invoker = useRef<Element | null>(null);
  return {
    onOpenAutoFocus: (event: Event) => {
      invoker.current = document.activeElement;
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event);
      if (event.defaultPrevented) return;
      event.preventDefault();
      const to = invoker.current;
      invoker.current = null;
      // A focus placed meanwhile stands: the title a navigating act's route change took
      // (`route-focus.ts`) is not the opener's to overwrite.
      const active = document.activeElement;
      if (active !== null && active !== document.body) return;
      if (to instanceof HTMLElement) to.focus();
    },
  };
}

export function Dialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  width = 420,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called before focus returns to the opener; preventDefault() leaves focus to the caller. */
  onCloseAutoFocus?: (event: Event) => void;
  width?: 420 | 520;
  children: ReactNode;
}) {
  const widthClass = width === 520 ? 'md:max-w-[520px]' : 'md:max-w-[420px]';
  const focus = useReturnFocus(undefined, onCloseAutoFocus);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={OVERLAY_CLASS} />
        <RadixDialog.Content
          ref={holdSheet}
          aria-describedby={undefined}
          onInteractOutside={keepOpenForToasts}
          onOpenAutoFocus={focus.onOpenAutoFocus}
          onCloseAutoFocus={focus.onCloseAutoFocus}
          className={`${PANEL_CLASS} ${PANEL_CAP} ${widthClass}`}
        >
          {/* The panel only supplies the column; callers lay themselves out. */}
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

// Destructive-confirm variant: identical shell, Radix AlertDialog semantics, so an
// outside click never dismisses it.
export const AlertDialogTitle = RadixAlertDialog.Title;
export const AlertDialogDescription = RadixAlertDialog.Description;
export const AlertDialogCancel = RadixAlertDialog.Cancel;

export function AlertDialog({
  open,
  onOpenChange,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onEscapeKeyDown,
  width = 420,
  anchor = 'centre',
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenAutoFocus?: (event: Event) => void;
  /** Called before focus returns to the opener; preventDefault() leaves focus to the caller. */
  onCloseAutoFocus?: (event: Event) => void;
  /** Called before Esc closes; preventDefault() makes it inert. */
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  /** The wider band carries the import diff, and takes the import's cap. */
  width?: 420 | 480;
  /** `top`: the whole panel scrolls, its rail floating in the gutter the caller's bands draw, where
   *  a bot check wider than the content overhangs unclipped. */
  anchor?: 'centre' | 'top';
  children: ReactNode;
}) {
  // A container-query context, because the import diff reflows by the DIALOG's width.
  const widthClass = width === 480 ? 'md:max-w-[480px] @container' : 'md:max-w-[420px]';
  // The top anchor is capped by its Scroller, not its panel.
  const panel =
    anchor === 'top' ? TOP_PANEL_CLASS : `${PANEL_CLASS} ${width === 480 ? IMPORT_CAP : PANEL_CAP}`;
  const focus = useReturnFocus(onOpenAutoFocus, onCloseAutoFocus);
  return (
    <RadixAlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixAlertDialog.Portal>
        <RadixAlertDialog.Overlay className={OVERLAY_CLASS} />
        <RadixAlertDialog.Content
          // The top-anchored panel is no sheet: the foot of the screen is free.
          ref={anchor === 'centre' ? holdSheet : undefined}
          onOpenAutoFocus={focus.onOpenAutoFocus}
          onCloseAutoFocus={focus.onCloseAutoFocus}
          onEscapeKeyDown={onEscapeKeyDown}
          className={`${panel} ${widthClass}`}
        >
          {anchor === 'top' ? (
            <Scroller overlay className={TOP_CAP}>
              {children}
            </Scroller>
          ) : (
            children
          )}
        </RadixAlertDialog.Content>
      </RadixAlertDialog.Portal>
    </RadixAlertDialog.Root>
  );
}
