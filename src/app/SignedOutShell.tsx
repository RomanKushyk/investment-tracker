import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';

import { LanguageControl } from '../components/LanguageControl';
import { Card } from '../components/ui/Card';
import { TAP_44 } from '../components/ui/tap-target';
import { useT } from '../i18n/useT';
import { Backdrop } from './Backdrop';
import { LEGAL_LINKS } from './legal-links';
import { ScreenEntry } from './ScreenEntry';
import { Mark } from './Sidebar';

/** What a `wide` card leaves free on each side from md up, so the pinned box beside it, the
 *  widest «↑ Зміст» and 16 either side of it, is never over text and never off the window. */
export const WIDE_MARGIN = 133;

const LOCKUP = 'flex items-center gap-2.5';

/** A page with no portfolio behind it (*Two shells, one breakpoint*): a dissolved bar with the
 *  mark and the language control over one card, top-anchored so a change in its height moves no
 *  button, and the privacy notice's and the terms' links under it (*Legal documents*). `wide` is the documents' own
 *  measure; `notice="tab"` opens the links beside a page that must stay. `screen` names what the
 *  card shows when it is no route's, as the held answer, which stays one screen across routes.
 *  `pinned` stands outside the card, whose glass would hold a fixed box to itself: from md up, in
 *  the margin left of a `wide` card at the window's foot. `home` makes the lockup a link to `/`,
 *  which only the legal pages ask for: elsewhere it would lead to itself or drop a sign-in. */
export function SignedOutShell({
  wide = false,
  home = false,
  notice = 'here',
  screen,
  pinned,
  children,
}: {
  wide?: boolean;
  home?: boolean;
  notice?: 'here' | 'tab';
  screen?: string;
  pinned?: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const { pathname } = useLocation();
  const lockup = (
    <>
      <Mark size={28} />
      <span className="font-display text-sub text-ink">quirenote</span>
    </>
  );
  return (
    // `isolate`, so the glow's -1 layer paints over this `bg-page` and under the content.
    <div className="isolate min-h-dvh bg-page text-ink">
      <Backdrop />
      {/* Dissolved into the page as the signed-in bar is: no fill, no edge, not sticky, its row
          under the notch (signed-out.md § Implementation amendment: the dissolved bar). */}
      <header className="pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 items-center justify-between px-9 max-md:px-3">
          {home ? (
            // A box pulled back by its own padding, so the lockup does not move (legal.md § Wave 37).
            <Link
              to="/"
              className={`${LOCKUP} -mx-2.5 -my-2 rounded-[11px] px-2.5 py-2 transition-control duration-220 ease-soft hover:bg-ink/5 active:scale-[.97]`}
            >
              {lockup}
            </Link>
          ) : (
            <div className={LOCKUP}>{lockup}</div>
          )}
          <LanguageControl onBare />
        </div>
      </header>
      <main
        className="flex flex-col items-center px-3 pt-16 pb-12 max-md:pt-4 max-md:pb-4"
        // The card's width and the pinned box's both read this: `100%` is the box inside the
        // main's 12 on each side, so the 24 puts it back to the window's width.
        style={
          wide
            ? ({ '--wide-card': `min(680px, 100% + 24px - ${2 * WIDE_MARGIN}px)` } as CSSProperties)
            : undefined
        }
      >
        <Card
          radius={24}
          className={`flex w-full flex-col p-7 max-md:p-[22px] ${wide ? 'max-w-[680px] md:max-w-(--wide-card)' : 'max-w-[440px]'}`}
        >
          {/* Keyed by route, as the shell's box is: each page leaves through the exit and enters. */}
          <ScreenEntry key={screen ?? pathname} className="flex flex-col">
            {children}
          </ScreenEntry>
        </Card>
        {pinned && (
          // The same 12 and the same width as the card, so the box's left edge is the card's.
          <div className="pointer-events-none fixed inset-x-0 bottom-6 z-10 flex justify-center px-3 max-md:hidden">
            <div className="relative w-full md:max-w-(--wide-card)">
              <div className="absolute right-full bottom-0 mr-4">{pinned}</div>
            </div>
          </div>
        )}
        <div className="mt-4 text-center">
          {LEGAL_LINKS.map(([to, document], i) => (
            <Fragment key={to}>
              {i > 0 && (
                <span aria-hidden className="mx-2 text-small text-muted">
                  ·
                </span>
              )}
              <NavLink
                to={to}
                {...(notice === 'tab' && { target: '_blank', rel: 'noopener' })}
                className={`text-small text-muted underline underline-offset-2 transition-control-colors hover:text-ink ${TAP_44}`}
              >
                {t[document].link}
                {notice === 'tab' && <span className="sr-only"> {t.privacy.newTab}</span>}
              </NavLink>
            </Fragment>
          ))}
        </div>
      </main>
    </div>
  );
}
