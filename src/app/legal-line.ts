import { useIsDesktop } from '../hooks/useIsDesktop';
import { useSettings } from '../state/settings';

/** The room the line takes at a screen's end, its 16 above and its 16 tall line, which a box
 *  capped to the window counts so the page does not scroll by it. */
export const LEGAL_LINE_ROOM = 32;

/** Whether a screen of the portfolio shell draws the legal line: below md, and from md up while the
 *  rail is collapsed; the open panel's foot carries both (rail-and-account-foot.md § Wave 39, R5). */
export function useScreenLegalLine(): boolean {
  const desktop = useIsDesktop();
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  return !desktop || collapsed;
}
