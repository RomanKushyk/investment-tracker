import { Fragment, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';

import { LanguageControl } from '../components/LanguageControl';
import { Card } from '../components/ui/Card';
import { TAP_44 } from '../components/ui/tap-target';
import { useT } from '../i18n/useT';
import { Backdrop } from './Backdrop';
import { LEGAL_LINKS } from './legal-links';
import { ScreenEntry } from './ScreenEntry';
import { Mark } from './Sidebar';

/** A page with no portfolio behind it (*Two shells, one breakpoint*): the mark and the language
 *  control over one card, top-anchored so a change in its height moves no button, and the privacy
 *  notice's and the terms' links under it (*Legal documents*). `wide` is the documents' own
 *  measure; `notice="tab"` opens the links beside a page that must stay. `screen` names what the
 *  card shows when it is no route's, as the held answer, which stays one screen across routes. */
export function SignedOutShell({
  wide = false,
  notice = 'here',
  screen,
  children,
}: {
  wide?: boolean;
  notice?: 'here' | 'tab';
  screen?: string;
  children: ReactNode;
}) {
  const t = useT();
  const { pathname } = useLocation();
  return (
    // `isolate`, so the glow's -1 layer paints over this `bg-page` and under the content.
    <div className="isolate min-h-dvh bg-page text-ink">
      <Backdrop />
      <header className="flex h-[57px] items-center justify-between border-b border-hairline glass-band px-9 max-md:px-3">
        <div className="flex items-center gap-2.5">
          <Mark size={28} />
          <span className="font-display text-sub text-ink">quirenote</span>
        </div>
        <LanguageControl />
      </header>
      <main className="flex flex-col items-center px-3 pt-16 pb-12 max-md:pt-4 max-md:pb-4">
        <Card
          radius={24}
          className={`flex w-full flex-col p-7 max-md:p-[22px] ${wide ? 'max-w-[680px]' : 'max-w-[440px]'}`}
        >
          {/* Keyed by route, as the shell's box is: each page leaves through the exit and enters. */}
          <ScreenEntry key={screen ?? pathname} className="flex flex-col">
            {children}
          </ScreenEntry>
        </Card>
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
