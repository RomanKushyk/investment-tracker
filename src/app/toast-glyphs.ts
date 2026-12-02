import { Bell, CircleAlert, CircleCheck, Info, type LucideIcon } from 'lucide-react';
import { createElement } from 'react';

// The toast's glyph per kind (notices-and-toasts.md § Signed): its shape carries the
// severity, so only the error takes a tone. A `.ts` of elements, so react-refresh has no component
// file to complain of.
const glyph = (icon: LucideIcon, tone: string) =>
  createElement(icon, { size: 18, strokeWidth: 2, 'aria-hidden': true, className: tone });

export const TOAST_ICONS = {
  success: glyph(CircleCheck, 'text-ink'),
  error: glyph(CircleAlert, 'text-neg'),
  info: glyph(Info, 'text-ink'),
};

/** The app-open reminder nudge's glyph, in place of `info`. */
export const BELL_GLYPH = glyph(Bell, 'text-ink');
