import { Dialog as RadixDialog } from 'radix-ui';
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import {
  NavigationType,
  Outlet,
  ScrollRestoration,
  useLocation,
  useNavigationType,
} from 'react-router';

import { ViewClock } from '../components/loading/Loadable';
import { LoadingStatus } from '../components/loading/LoadingStatus';
import { useAccountRead, useSettingsCopy, useViewDayRollover } from '../hooks/queries';
import { subscribeToBreakpoint, useIsDesktop } from '../hooks/useIsDesktop';
import { useReminderToast } from '../hooks/useReminders';
import { pageLeaving, subscribeToLeaving } from '../hooks/useSignOut';
import { AppHeader } from './AppHeader';
import { Backdrop } from './Backdrop';
import { Dock } from './Dock';
import { LEGAL_LINE_ROOM, useScreenLegalLine } from './legal-line';
import { NAV_TRIGGER_ID, SIDEBAR_COLLAPSE_ID, SIDEBAR_ID } from './nav-ids';
import { useRouteFocus } from './route-focus';
import { ScreenEntry } from './ScreenEntry';
import { SCROLL_STORE, useHeldPlace } from './scroll-store';
import { useSheetDrag } from './sheet-drag';
import { MoreSheet, Sidebar } from './Sidebar';
import { SidebarRail } from './SidebarRail';
import { useSettings } from '../state/settings';

/** Marks the one history entry the sheet pushes, so Back can be told apart. */
interface SheetHistoryState {
  quirenoteDrawer?: boolean;
}

const isMarked = () => (window.history.state as SheetHistoryState | null)?.quirenoteDrawer === true;
const pushMarker = () =>
  window.history.pushState({ ...window.history.state, quirenoteDrawer: true }, '');

export function Layout() {
  const { pathname, key } = useLocation();
  const navigationType = useNavigationType();
  // HERE BECAUSE THE LAYOUT SPANS EVERY PORTFOLIO ROUTE: the toast fires once on app open, whatever
  // screen the person lands on. Theme and language are `Root`'s.
  useReminderToast();
  // The view is cut at the day, so a tab left open past midnight reads it again.
  useViewDayRollover();
  // A change to a setting is sent to the account while this shell is mounted, and the account's
  // answer is read beside the view on every load (*Persistence today*).
  useSettingsCopy();
  useAccountRead();

  // `desktop` is read from the media query rather than expressed only in CSS, because
  // a sheet needs a focus trap and a focus trap has to know which shell is mounted.
  const desktop = useIsDesktop();
  const [sheetOpen, setSheetOpen] = useState(false);
  // `persist` reads localStorage synchronously, so the first render carries the device's copy;
  // the account's answer may change it after (*Persistence today*).
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const setCollapsed = useSettings((s) => s.setSidebarCollapsed);

  // A route change closes the sheet, ADJUSTED DURING RENDER and not in an effect: an
  // effect runs after the commit, so the sheet would paint once over the new route
  // and then close. The RAW setter, never `toggleSheet` — render must stay free of
  // history side effects, and the router has already pushed its own entry on top of
  // the marker, so popping would walk back to the route just left.
  const [lastPath, setLastPath] = useState(pathname);
  // A SHEET LINK TO THE ROUTE ON SCREEN closes it too, and it REPLACED the marker (NavLink's
  // same-path default), so the entry it wrote is spent further down, or the next Back would stay put.
  const [lastKey, setLastKey] = useState(key);
  const [replacedMarker, setReplacedMarker] = useState<string | null>(null);
  if (lastKey !== key) {
    setLastKey(key);
    if (lastPath === pathname && sheetOpen && navigationType === NavigationType.Replace) {
      setSheetOpen(false);
      setReplacedMarker(key);
    }
  }
  // A route change that closes the sheet moves focus to the title once the sheet lets go, below.
  const [titleAfterSheet, setTitleAfterSheet] = useState(false);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    // Kept through a second change while the sheet still leaves: its title is the one to focus.
    setTitleAfterSheet((after) => after || sheetOpen);
    setSheetOpen(false);
  }
  const main = useRef<HTMLElement>(null);
  useHeldPlace(main);
  const armTitle = useRouteFocus(main, pathname, titleAfterSheet);

  // CROSSING THE BREAKPOINT IS THE OTHER CASE, and it cannot fold into the line above:
  // NOTHING IS PUSHED ON TOP OF THE MARKER HERE, so it stays the CURRENT entry and the
  // next Back press is swallowed popping a synthetic entry with the same URL.
  //
  // Handled by SUBSCRIBING rather than by comparing values during render: a change
  // callback is a place where both `setState` and `history.back()` are allowed, and
  // add/remove is symmetric, so StrictMode's double-subscribe still fires it once.
  //
  // The close stays OUTSIDE the marker guard: `sheetOpen` left true behind a shell
  // that no longer renders the sheet springs it open again on the way back down.
  useEffect(
    () =>
      subscribeToBreakpoint(() => {
        if (!pageLeaving() && isMarked()) window.history.back();
        setSheetOpen(false);
      }),
    [],
  );

  // The sheet makes no history act while the page leaves, and puts its marker back in step when it
  // stays (*Two shells, one breakpoint*); an effect, so it reads the sheet this commit drew.
  const leaving = useSyncExternalStore(subscribeToLeaving, pageLeaving);
  const wasLeaving = useRef(leaving);
  useEffect(() => {
    const stayed = wasLeaving.current && !leaving;
    wasLeaving.current = leaving;
    if (!stayed) return;
    if (sheetOpen && !isMarked()) pushMarker();
    else if (!sheetOpen && isMarked()) window.history.back();
  }, [leaving, sheetOpen]);

  // The entry an own-route tap wrote is spent only while it is still the current one: once the page
  // stays, after a Back already left it, and on a re-run that has already spent it.
  useEffect(() => {
    const current = (window.history.state as { key?: string } | null)?.key;
    if (!leaving && replacedMarker !== null && current === replacedMarker) window.history.back();
  }, [replacedMarker, leaving]);

  // THE SIDEBAR'S CONTROLS DISAPPEAR WHEN THE RAIL FLIPS, so focus held in it falls to
  // `<body>` and a keyboard user Tabs from the top of the document to get the navigation
  // back; it moves to whichever trigger replaced them. A press names that trigger, and so
  // does a flip with focus inside the sidebar, whoever moved the rail: the account's answer
  // does too, and removes the panel with the link that held focus. An answer with focus
  // elsewhere leaves it there. The name is set in a store listener, which runs before the
  // commit while the focused control is still in the document. The effect spends the name
  // it finds, so it is inert on the first render and under StrictMode's second invocation.
  const focusAfter = useRef<string | undefined>(undefined);
  useEffect(
    () =>
      useSettings.subscribe((state, previous) => {
        if (state.sidebarCollapsed === previous.sidebarCollapsed) return;
        if (document.getElementById(SIDEBAR_ID)?.contains(document.activeElement)) {
          focusAfter.current = state.sidebarCollapsed ? NAV_TRIGGER_ID : SIDEBAR_COLLAPSE_ID;
        }
      }),
    [],
  );
  useEffect(() => {
    if (focusAfter.current === undefined) return;
    document.getElementById(focusAfter.current)?.focus();
    focusAfter.current = undefined;
  }, [collapsed]);

  function pressRail(next: boolean) {
    focusAfter.current = next ? NAV_TRIGGER_ID : SIDEBAR_COLLAPSE_ID;
    setCollapsed(next);
  }

  // The hardware Back button closes the sheet INSTEAD OF LEAVING THE ROUTE, through
  // one synthetic history entry. It keeps the URL and SPREADS the router's own state,
  // so `idx`/`key` survive and popping back is a no-op navigation. A HANDLER AND NOT
  // AN EFFECT: StrictMode runs an effect's body, cleanup, then body again, so the push
  // ran twice and the pop once and the stack grew a dead entry per open.
  function toggleSheet(next: boolean) {
    if (next && !pageLeaving()) {
      pushMarker();
    } else if (!next && !pageLeaving() && isMarked()) {
      // Closing has to SPEND the entry it pushed, and THE GUARD KEEPS IT FROM FIRING
      // WHEN THE MARKER IS NOT THE CURRENT ENTRY: after a route change the router's own
      // entry sits on top, and popping would walk back to the route just left.
      window.history.back();
    }
    // A hand-off the last close never made, say the shell crossed 768 mid-exit, is not this one's.
    if (next) setTitleAfterSheet(false);
    setSheetOpen(next);
  }

  // Back has already popped the marker, so this only mirrors it into state — never
  // `history.back()` again. Always listening: a pop with the sheet closed is a no-op.
  useEffect(() => {
    const onPop = () => setSheetOpen(false);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // The sheet's drag down closes it through the same close as the X, marker and all.
  const drag = useSheetDrag(() => toggleSheet(false));

  // Radix returns focus to «Ще» once the sheet unmounts, past its exit and with the page no longer
  // `aria-hidden`; after a route change the title takes it there instead.
  function closeAutoFocus(event: Event) {
    if (!titleAfterSheet) return;
    event.preventDefault();
    setTitleAfterSheet(false);
    armTitle();
  }

  const showHeader = !desktop || collapsed;
  const legalLine = useScreenLegalLine();

  return (
    <RadixDialog.Root open={sheetOpen} onOpenChange={toggleSheet}>
      {/* Outside every screen, so it is not under a busy root; mounted empty, so its text is a change. */}
      <LoadingStatus />
      {/* The window's scroll inside the shell: top on a push, restored on Back and Forward;
          `useHeldPlace` restores the edge and a reload. */}
      <ScrollRestoration storageKey={SCROLL_STORE} />
      <Backdrop />
      {/* `dvh`, not `vh`: `100vh` is the height with the toolbars RETRACTED, so a
          `min-h-screen` shell sits under the chrome. */}
      <div className="flex min-h-dvh">
        {desktop && (
          <Sidebar collapsed={collapsed} onCollapse={() => pressRail(true)}>
            <SidebarRail onExpand={() => pressRail(false)} />
          </Sidebar>
        )}
        {/* The safe-area insets live on this column ONCE rather than on the header and
            every screen: `viewport-fit=cover` extends the page under a notch, so the
            inline edges are paid back where the content column begins. */}
        <div className="flex min-w-0 flex-1 flex-col pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
          {showHeader && <AppHeader desktop={desktop} />}
          {/* Below md the content clears the dock by 96 above the bottom safe area (shell.md § Mobile). */}
          <main
            ref={main}
            className="min-w-0 flex-1 px-9 pt-8 pb-12 max-md:px-3 max-md:pt-4 max-md:pb-[calc(96px+env(safe-area-inset-bottom))]"
            // The boxes capped to the window count the legal line's room under the screen (§ Wave 39).
            style={{ '--legal-line': `${legalLine ? LEGAL_LINE_ROOM : 0}px` } as CSSProperties}
          >
            <ViewClock>
              {/* Keyed by route, so every screen change is a new screen whose blocks enter. */}
              <ScreenEntry key={pathname}>
                <Outlet />
              </ScreenEntry>
            </ViewClock>
          </main>
        </div>
      </div>
      {!desktop && <Dock />}
      {!desktop && <MoreSheet drag={drag} onCloseAutoFocus={closeAutoFocus} />}
    </RadixDialog.Root>
  );
}
