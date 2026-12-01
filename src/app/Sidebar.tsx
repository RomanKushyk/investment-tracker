import {
  Archive,
  ArrowDownUp,
  CalendarDays,
  CalendarRange,
  ChartLine,
  ChartPie,
  ChevronDown,
  ChevronLeft,
  CircleDollarSign,
  CircleUser,
  LayoutGrid,
  LogIn,
  LogOut,
  type LucideIcon,
  Monitor,
  Moon,
  Settings,
  Shield,
  Sun,
  Table,
  Tags,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Dialog as RadixDialog } from 'radix-ui';
import { Children, Fragment, isValidElement, type ReactNode, useEffect, useState } from 'react';
import { Link, matchPath, NavLink, useLocation } from 'react-router';

import { useSessionAddress } from '../auth/app';
import { useRole } from '../hooks/queries';
import { useSignOut } from '../hooks/useSignOut';
import { useT } from '../i18n/useT';
import type { accountRows } from './account-rows';
import { LEGAL_LINKS } from './legal-links';
import { InSheet } from './in-sheet';
import { PanelLink } from './panel-link';
import { usePendingBadge, usersName } from './pending-count';
import { SIDEBAR_COLLAPSE_ID, SIDEBAR_ID } from './nav-ids';
import { THEME_ORDER, useSettings, type Theme } from '../state/settings';
import { useCapitalCard } from '../hooks/useCapitalCard';
import { Scroller } from '../components/ui/Scroller';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { TAP_44 } from '../components/ui/tap-target';
import { keepOpenForToasts } from '../components/ui/toaster-press';
import type { SheetDrag } from './sheet-drag';

// Route -> dictionary KEY: the key is language-independent, so the list stays a
// constant and the compiler checks it against the dictionary.
export const ANALYTICS = [
  { to: '/overview', key: 'overview', Icon: LayoutGrid },
  { to: '/balances', key: 'balances', Icon: Wallet },
  { to: '/payouts', key: 'payouts', Icon: CircleDollarSign },
  { to: '/yield', key: 'yield', Icon: ChartLine },
  { to: '/attributes', key: 'attributes', Icon: Tags },
  { to: '/seasonality', key: 'seasonality', Icon: CalendarRange },
  { to: '/portfolio', key: 'portfolio', Icon: Table },
  { to: '/allocation', key: 'allocation', Icon: ChartPie },
] as const;

/** The four a user's dock holds below md, in its order; the «Ще» sheet holds the rest
 *  (mobile-bar-and-sheet.md § Signed). */
export const DOCKED = ['/overview', '/allocation', '/yield', '/attributes'] as const;
const docked = (to: string) => (DOCKED as readonly string[]).includes(to);

// The plate's corner is round(side × 0.26) (*Shape system*) and the «q» is 22/40 of the side.
const PLATE = {
  40: { plate: 'size-[40px] rounded-[10px]', q: 'size-[22px]' },
  28: { plate: 'size-[28px] rounded-[7px]', q: 'size-[15px]' },
} as const;

// The logo: the «q» knocked into its plate, the counter showing the plate. `aria-hidden`
// because the wordmark beside it says the brand. KEEP THIS THE ONLY INLINE SVG IN THE FILE:
// mark.test.ts reads every path in this source as the logo's. *Brand*
export function Mark({ size }: { size: keyof typeof PLATE }) {
  return (
    <span
      aria-hidden="true"
      className={`grid flex-none place-items-center bg-logo-outline ${PLATE[size].plate}`}
    >
      <svg viewBox="0 0 120 120" className={PLATE[size].q}>
        <path
          className="fill-card"
          fillRule="evenodd"
          d="M47 21 H73 A15 15 0 0 1 88 36 V62 A15 15 0 0 1 73 77 H47 A15 15 0 0 1 32 62 V36 A15 15 0 0 1 47 21 Z M54 37 H64 A6 6 0 0 1 70 43 V55 A6 6 0 0 1 64 61 H54 A6 6 0 0 1 48 55 V43 A6 6 0 0 1 54 37 Z"
        />
        <path
          className="fill-card"
          d="M75 49 H83 A5 5 0 0 1 88 54 V94 A5 5 0 0 1 83 99 H75 A5 5 0 0 1 70 94 V54 A5 5 0 0 1 75 49 Z"
        />
      </svg>
    </span>
  );
}

// Radius is proportional to the short side, so it is the caller's to pass alongside
// the padding that sets the height. The drawn box does NOT change below the
// breakpoint — `TAP_44` grows the region around it, which is what holds the radii
// where they are. *Shape system*
function pillClass(padY: string, radius: string, type = 'text-body') {
  return ({ isActive }: { isActive: boolean }) =>
    `block w-full ${radius} ${TAP_44} px-3 ${padY} text-left ${type} transition-control select-none active:scale-[.97] ` +
    (isActive
      ? // SAID TWICE, WHICH IS THE WHOLE POINT: a tint AND an inset left edge, because
        // 1.4.1 does not accept a state carried by colour alone. An INSET SHADOW and not
        // a pseudo-element — `TAP_44` owns `::after` on every pill below the breakpoint,
        // and a real border would move the label and break the radii.
        'bg-accent-tint font-bold text-ink shadow-[inset_2px_0_0_var(--color-sb-indicator),var(--focus-halo)]'
      : // HOVER LIVES IN THIS ARM ONLY. In the shared prefix it outranks the active
        // arm — `hover:` is a class higher and Tailwind emits it later — so pointing
        // at the route you are already on repaints it and takes away both halves.
        'bg-transparent font-normal text-sb-item hover:bg-sb-item-hover-bg hover:text-sb-item-hover');
}

// The panel's row (shell.md § Signed, G1): 13 + the body's 18 + 13 is 44, at r12 = 0.26 × 44.
const ROW = pillClass('py-[13px]', 'rounded-[12px]');

// The glyph takes its colour ON ITSELF: the glyph rank names an idle and an active
// state and no third, so the pill's hover must reach the label alone. It eases on its
// own too — `transition-property` does not inherit onto an svg.
function NavItem({
  Icon,
  label,
  isActive,
  count,
}: {
  Icon: LucideIcon;
  label: string;
  isActive: boolean;
  /** A number at the pill's right edge, `aria-hidden`: the link's name carries it. */
  count?: string;
}) {
  return (
    <span className="flex items-center gap-3">
      <Icon
        size={18}
        strokeWidth={2}
        aria-hidden
        className={`flex-none transition-control-colors ${isActive ? 'text-accent' : 'text-sb-icon'}`}
      />
      <span className="flex-1 truncate">{label}</span>
      {count !== undefined && (
        // C1, solid accent (rail-and-account-foot.md § Signed): it reads on its own fill on any row.
        <span
          aria-hidden
          className="grid h-[18px] min-w-5 flex-none animate-in place-items-center rounded-[5px] bg-accent px-[5px] text-label font-bold text-accent-fg duration-300 fade-in"
        >
          {count}
        </span>
      )}
    </span>
  );
}

/**
 * A nav group and its collapse control. A boxed glyph acts on the shell, a bare one on
 * the content it labels; the sidebar leaves sideways, a group closes down. Three bands
 * — before the active row, the row, after — and only the outer two fold: copying the
 * active link gives two `aria-current="page"` links, and auto-expanding rewrites the
 * persisted set on every navigation into the group. Radius 9 is borrowed from the account
 * row, not derived — the row draws no box. *Shape system*
 */
function NavGroup({
  groupKey,
  label,
  children,
}: {
  groupKey: string;
  label: string;
  children: ReactNode;
}) {
  const t = useT();
  const { pathname } = useLocation();
  const collapsed = useSettings((s) => s.collapsedNavGroups.includes(groupKey));
  const toggle = useSettings((s) => s.toggleNavGroup);

  const items = Children.toArray(children);
  // A REAL narrowing, not `isValidElement<{ to?: string }>`, which is a cast an object
  // `To` walks straight through — the pill then vanishes on collapse with no type
  // error. `matchPath` is what NavLink resolves with, so the two cannot drift apart.
  const isActive = (child: ReactNode) => {
    if (!isValidElement(child)) return false;
    const to = (child.props as { to?: unknown }).to;
    return typeof to === 'string' && matchPath({ path: to, end: to === '/' }, pathname) !== null;
  };
  const activeIndex = items.findIndex(isActive);
  const before = activeIndex === -1 ? items : items.slice(0, activeIndex);
  const after = activeIndex === -1 ? [] : items.slice(activeIndex + 1);

  const fold = (rows: ReactNode[], key: string) =>
    rows.length === 0 ? null : (
      <div
        key={key}
        // `[1fr]` → `[0fr]` animates a list of unknown height with no measurement, so
        // the reveal needs no ResizeObserver; an empty band renders NOTHING, because a
        // zero-height flex item still draws the gap. *Interaction rules*
        className={`grid transition-[grid-template-rows] ease-soft ${
          collapsed ? 'grid-rows-[0fr] duration-220' : 'grid-rows-[1fr] duration-300'
        }`}
      >
        {/* `inert` while collapsed, and NOT belt-and-braces: `[0fr]` with
            `overflow-hidden` clips PAINT, so every link stays in the tab order. */}
        <div
          inert={collapsed || undefined}
          className="flex min-h-0 flex-col gap-0.5 overflow-hidden max-md:gap-0"
        >
          {rows}
        </div>
      </div>
    );

  return (
    <>
      <button
        type="button"
        onClick={() => toggle(groupKey)}
        aria-expanded={!collapsed}
        aria-label={collapsed ? t.nav.expandGroup(label) : t.nav.collapseGroup(label)}
        // A REAL box, not an overlay: this row draws no fill in any state, so it
        // pushes the first pill down instead of overlapping it, which is what
        // tap-target.ts requires. `TAP_44_BOX` squares the box and this one has a
        // label to hold.
        className="group mx-3 mb-1.5 flex h-[18px] items-center rounded-[9px] text-label-caps text-muted uppercase transition-control select-none hover:text-sb-item-hover active:scale-[.97] max-md:mb-0 max-md:h-11"
      >
        {label}
        <ChevronDown
          size={14}
          strokeWidth={2}
          aria-hidden
          // STRONGER than the label beside it, and it follows the label on hover: a
          // caption must not out-read its control. `transition-[rotate,color]` and not
          // `transition-transform` — Tailwind compiles `-rotate-90` to `rotate`.
          className={`ml-auto text-sb-item transition-[rotate,color] duration-220 ease-soft group-hover:text-sb-item-hover ${collapsed ? '-rotate-90' : ''}`}
        />
      </button>

      {fold(before, 'before')}
      {/* The active pill survives the collapse: it was never inside what closes. */}
      {activeIndex !== -1 && items[activeIndex]}
      {fold(after, 'after')}
    </>
  );
}

/** A user's two groups; in the sheet, without the four the dock holds. */
function PortfolioNav({ sheet = false }: { sheet?: boolean }) {
  const t = useT();
  return (
    <>
      {/* THE RETIRED `"settings"` KEY can still sit in a returning user's
          `collapsedNavGroups`, inert, so do not reuse the name. */}
      <NavGroup groupKey="entry" label={t.nav.groupEntry}>
        <PanelLink to="/" className={ROW}>
          {({ isActive }) => (
            <NavItem Icon={CalendarDays} label={t.nav.dailyQuotes} isActive={isActive} />
          )}
        </PanelLink>
        <PanelLink to="/transactions" className={ROW}>
          {({ isActive }) => (
            <NavItem Icon={ArrowDownUp} label={t.nav.transactions} isActive={isActive} />
          )}
        </PanelLink>
      </NavGroup>

      {/* A caption says a group begins; this says the one above it ENDED, which a
          gap cannot. A border and never an SVG — see `Mark`. Below md, in the «Ще» sheet, the
          rows stand on a 44 pitch with neither (mobile-bar-and-sheet.md § Signed, the user's
          frame), or the sheet outgrows 360 × 740. */}
      <div className="mx-3 my-2 border-t border-hairline max-md:hidden" />

      <NavGroup groupKey="analytics" label={t.nav.groupAnalytics}>
        {ANALYTICS.map(({ to, key, Icon }) =>
          sheet && docked(to) ? null : (
            <PanelLink key={to} to={to} className={ROW}>
              {({ isActive }) => <NavItem Icon={Icon} label={t.nav[key]} isActive={isActive} />}
            </PanelLink>
          ),
        )}
      </NavGroup>
    </>
  );
}

/** The super-admin's group, in the recipe of Settings and the eight Analytics routes:
 *  «Користувачі» with the applications waiting, then «Архів цін». */
function AdminNav() {
  const t = useT();
  const badge = usePendingBadge();
  return (
    <NavGroup groupKey="admin" label={t.nav.groupAdmin}>
      <NavLink to="/admin/users" aria-label={usersName(t, badge)} className={ROW}>
        {({ isActive }) => (
          <NavItem Icon={Users} label={t.nav.users} isActive={isActive} count={badge?.shown} />
        )}
      </NavLink>
      <NavLink to="/admin/archive" className={ROW}>
        {({ isActive }) => <NavItem Icon={Archive} label={t.nav.archive} isActive={isActive} />}
      </NavLink>
    </NavGroup>
  );
}

/** The theme track's three glyphs, keyed by the value each writes. These are CONTROLS —
 *  nothing here names a route, and `nav-glyphs.test.ts` holds that record. */
const THEME_GLYPH: Record<Theme, LucideIcon> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

/**
 * THE SIDEBAR'S ONE COMPOSITION, laid out two ways. The panel is THREE ROWS AND ONLY THE
 * MIDDLE ONE SCROLLS, for the reason `Dialog` records: a scrolling box needs a parent whose
 * height is DEFINITE. The «Ще» sheet's body is this composition less what the shell around it
 * carries — the lockup and the capital are the header bar's, the dock's screens and the
 * super-admin's two are the dock's — and all of it scrolls (mobile-bar-and-sheet.md § Signed).
 */
function SidebarPanel({
  variant,
  onCollapse,
}: {
  variant: 'panel' | 'sheet';
  onCollapse?: () => void;
}) {
  // NEITHER ROLE'S ITEMS UNTIL `GET /me` NAMES ONE, and none for any other role, so no role sees the
  // other's arrive or leave. The super-admin holds no portfolio: no capital, no currency.
  const role = useRole();
  const admin = role === 'super_admin';
  const panel = variant === 'panel';

  // The rows are drawn 44 tall, so their hit regions are their boxes and the 2 gap keeps them
  // apart at every width. The super-admin's two are the dock's below md, so its sheet has none.
  const nav =
    role === 'user' || (admin && panel) ? (
      <div
        key={role}
        className="flex animate-in flex-col gap-0.5 duration-300 ease-soft fade-in max-md:gap-0"
      >
        {admin ? <AdminNav /> : <PortfolioNav sheet={!panel} />}
      </div>
    ) : null;

  // Held at a user's layout, unseen, while the role is unknown.
  const held = role !== 'user' && !admin;

  if (!panel) {
    return (
      <Scroller>
        {nav}
        {/* 8 under the last row: the segments' `TAP_44` reach, 11 past a 22 segment 3 inside its
            well, and the row drawn 44 with none, so the sheet fits 360 × 740 whole. */}
        <PanelFoot className={nav === null ? '' : 'mt-2'} held={held} />
      </Scroller>
    );
  }

  // THE COLUMN IS SPELLED OUT: an implicit `auto` column grows to the widest unbreakable line in
  // it, and an address is one — a long one widened the whole band.
  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto]">
      {/* ── band 1 — the lockup and the capital line, fixed ─────────────── */}
      {/* THE CAPITAL IS THE PANEL'S ALONE — below the breakpoint the header bar carries it, and
          both read the same hook so they cannot disagree. */}
      <div className="mb-[14px] flex flex-col gap-3">
        <PanelHead
          line={admin ? 'none' : role === 'user' ? 'capital' : 'held'}
          onCollapse={onCollapse}
        />
        {admin && <RoleBand />}
      </div>

      {/* ── band 2 — the navigation, the only part that scrolls ─────────── */}
      <Scroller>{nav}</Scroller>

      {/* ── band 3 — the foot, pinned ─────────────────────────────────── */}
      <PanelFoot className="mt-[14px] px-1" held={held} />
    </div>
  );
}

/**
 * ON THE SURFACE IT STANDS ON, no band of its own: a hairline says where the account begins
 * (rail-and-account-foot.md § Signed, A2). In the panel `px-1` is `Scroller`'s focus-ring
 * allowance, so the foot's glyphs stand under the nav's; in the sheet it is inside the Scroller.
 */
function PanelFoot({ className, held }: { className: string; held: boolean }) {
  const t = useT();
  // A GLANCE AND A PREFERENCE SIDE BY SIDE, the one place the foot's two tracks
  // differ: `setCurrency` writes the session value only, so reading one KPI in `$` is
  // gone on reload, while `setTheme` writes the field the Appearance card writes.
  const { currency, setCurrency, theme, setTheme } = useSettings();
  const admin = useRole() === 'super_admin';
  return (
    <div className={className}>
      {/* Every utility past `flex gap-2` is `TAP_44` arithmetic: below the breakpoint the
            22 px segments' overlays reach 11 past them, and Settings, drawn 44, has none, so
            the margin is 11; the row wraps 22 apart where a safe-area inset narrows the foot. */}
      {/* Held at a user's layout, unseen, while the role is unknown; the super-admin's theme
            track alone takes the row. */}
      <div
        className={`mb-2 flex gap-2 max-md:mb-[11px] max-md:flex-wrap max-md:gap-y-[22px] ${held ? 'invisible' : ''}`}
      >
        {/* The one segmented control at the sidebar's size (controls.md § Signed, D2). The
              glyph's word and the symbol's ISO code are `sr-only`, so each name CONTAINS
              the visible label (2.5.3). */}
        <SegmentedControl
          aria-label={t.settings.theme.ariaLabel}
          size="sm"
          className="flex-1"
          value={theme}
          onChange={(v) => setTheme(v)}
          options={THEME_ORDER.map((value) => {
            const Glyph = THEME_GLYPH[value];
            return {
              value,
              label: (
                <>
                  <Glyph aria-hidden className="size-3.5" />
                  <span className="sr-only">{t.settings.theme[value]}</span>
                </>
              ),
            };
          })}
        />
        {!admin && (
          <SegmentedControl
            aria-label={t.settings.currency.title}
            size="sm"
            className="flex-1"
            value={currency}
            onChange={(c) => setCurrency(c)}
            options={[
              {
                value: 'UAH',
                label: (
                  <>
                    ₴<span className="sr-only"> UAH</span>
                  </>
                ),
              },
              {
                value: 'USD',
                label: (
                  <>
                    $<span className="sr-only"> USD</span>
                  </>
                ),
              },
            ]}
          />
        )}
      </div>

      {/* Settings keeps the nav's row recipe: the eleventh route reads like ten. */}
      <PanelLink to="/settings" className={ROW}>
        {({ isActive }) => <NavItem Icon={Settings} label={t.nav.settings} isActive={isActive} />}
      </PanelLink>

      <AccountRows />

      {/* The privacy notice's and the terms' links (*Legal documents*), on a line of their own
            over the version's, which they would not fit beside. Below the breakpoint they carry
            `TAP_44`, whose overlay reaches 15 past the 14 px line, and «Вийти» or «Увійти» above
            is drawn 44 with none, so the gap is 15. `sb-label` is the caption rank in here, and
            its shortfall is recorded rather than repaired: a second grey is a re-mint the palette
            forbids. */}
      <div className="mt-2.5 flex h-[14px] items-center justify-center gap-2 max-md:mt-[15px]">
        {LEGAL_LINKS.map(([to, document], i) => (
          <Fragment key={to}>
            {i > 0 && (
              <span aria-hidden className="text-label text-sb-label">
                ·
              </span>
            )}
            <NavLink
              to={to}
              className={`block text-label text-sb-item underline underline-offset-2 transition-control-colors hover:text-sb-item-hover ${TAP_44}`}
            >
              {t[document].link}
            </NavLink>
          </Fragment>
        ))}
      </div>
      <div className="mt-1 text-center text-label-caps text-sb-label uppercase">
        v{__APP_VERSION__}
      </div>
    </div>
  );
}

/**
 * The account's place in a foot, in both shells. HELD, invisible and inert, until the
 * relay answers, and closed only where there is no auth environment; `accountRows` says why.
 * Keyed by that state, so what it holds fades in when it shows.
 */
export function AccountFold({
  rows,
  children,
}: {
  rows: ReturnType<typeof accountRows>;
  children: ReactNode;
}) {
  const shown = rows === 'shown' || rows === 'entry';
  return (
    // The column spelled out for the panel's reason: an implicit `auto` one grows to the address.
    <div
      className={`grid grid-cols-[minmax(0,1fr)] ${rows === 'closed' ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'}`}
    >
      {/* Clipped only while it holds or is closed: shown, a clip would cut a pill's focus ring
          and its `TAP_44` overlay. */}
      <div
        key={rows}
        inert={!shown || undefined}
        className={`min-h-0 ${shown ? 'animate-in duration-200 ease-soft fade-in' : 'invisible overflow-hidden'}`}
      >
        {children}
      </div>
    </div>
  );
}

// ONE GEOMETRY FOR BOTH ANSWERS: the held slot is the signed-in rows' height, so the signed-out
// rows take the same row and pill, or Settings moves when the relay answers.
const ACCOUNT_STEP = 'mt-0.5 max-md:mt-2';
const ACCOUNT_ROW = `${ACCOUNT_STEP} flex h-[36px] items-center px-3 text-small text-sb-item`;
const ACCOUNT_PILL = `${ACCOUNT_STEP} ${ROW({ isActive: false })}`;
// The address as the profile's link: the pill's states at the row's height and size, 9 + the 18
// glyph + 9 = 36.
const ACCOUNT_LINK = pillClass('py-[9px]', 'rounded-[9px]', 'text-small');

/**
 * THE ACCOUNT IS THE FOOT'S LAST ROW, above the links line: the address, the profile's link,
 * then «Вийти» in Settings' recipe. Signed out, the status and «Увійти», a plain `Link`:
 * `/sign-in/x` falls into the shell, where a `NavLink` would mark it current.
 */
function AccountRows() {
  const t = useT();
  const address = useSessionAddress();
  const { rows, leaving, leave } = useSignOut();

  return (
    <AccountFold rows={rows}>
      {/* In the fold, so it is held and closed with the rows it rules off. */}
      <div className="mx-3 my-2 border-t border-hairline" />
      {rows === 'entry' ? (
        <>
          <div className={ACCOUNT_ROW}>
            <div className="min-w-0 flex-1">
              <NavItem Icon={CircleUser} label={t.auth.notSignedIn} isActive={false} />
            </div>
          </div>
          <Link to="/sign-in" className={ACCOUNT_PILL}>
            <NavItem Icon={LogIn} label={t.auth.signInEntry} isActive={false} />
          </Link>
        </>
      ) : (
        <>
          {/* Named for where it goes, the whole address in its `title`, as the cut row showed it. */}
          <PanelLink
            to="/profile"
            aria-label={address === undefined ? t.profile.title : t.auth.profileLink(address)}
            title={address}
            className={({ isActive }) => `${ACCOUNT_STEP} ${ACCOUNT_LINK({ isActive })}`}
          >
            {({ isActive }) => (
              <NavItem Icon={CircleUser} label={address ?? t.auth.signedIn} isActive={isActive} />
            )}
          </PanelLink>
          {/* `aria-disabled` and never `disabled` while it runs: disabling drops the focus, and a
              sign-out that fails leaves this button as the retry. */}
          <button
            type="button"
            aria-disabled={leaving || undefined}
            onClick={() => void leave()}
            className={`${ACCOUNT_PILL} aria-disabled:opacity-70`}
          >
            <NavItem Icon={LogOut} label={t.auth.signOut} isActive={false} />
          </button>
        </>
      )}
    </AccountFold>
  );
}

/**
 * Publishes the open sheet's RENDERED height, to the screen's edge, as `--drawer-band-h`, so a
 * toast stands on the sheet instead of covering «Вийти» — `AppToaster` adds it to the toaster's
 * offset, as `DailyQuotes` does for its keyboard bar. A ref callback, so it runs while Radix keeps
 * the sheet mounted. The layout height and the resolved `bottom`, never the box: the rise's
 * transform would read a sheet still below the screen.
 */
function publishBand(el: HTMLDivElement | null) {
  if (!el) return;
  const root = document.documentElement;
  const write = () => {
    const height = el.offsetHeight + (parseFloat(getComputedStyle(el).bottom) || 0);
    root.style.setProperty('--drawer-band-h', `${height}px`);
  };
  write();
  const observer = new ResizeObserver(write);
  observer.observe(el);
  return () => {
    observer.disconnect();
    root.style.removeProperty('--drawer-band-h');
  };
}

/**
 * The lockup, with the capital under the wordmark where the panel shows it (shell.md § Signed, G1).
 * While the role is unknown the line's slot is HELD at its height, so the wordmark does not move
 * when a user's figure lands.
 */
function PanelHead({
  line,
  onCollapse,
}: {
  line: 'capital' | 'held' | 'none';
  onCollapse?: () => void;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-3">
      <Mark size={40} />
      <div className="min-w-0 flex-1">
        <div className="font-display text-h3 text-ink">quirenote</div>
        {line === 'capital' && <CapitalLine />}
        {line === 'held' && <div aria-hidden className="h-[14px]" />}
      </div>
      {onCollapse !== undefined && (
        // UNBOXED, AND THE INK IS THE OBJECT: a stroke here reads as a badge.
        <button
          type="button"
          id={SIDEBAR_COLLAPSE_ID}
          onClick={onCollapse}
          aria-label={t.nav.collapseNav}
          className="grid size-7 flex-none place-items-center rounded-[7px] text-sb-item transition-control hover:text-sb-item-hover active:scale-[.97]"
        >
          <ChevronLeft size={16} strokeWidth={2} aria-hidden />
        </button>
      )}
    </div>
  );
}

/**
 * The super-admin's band under the lockup: the role in words beside a shield, never colour alone
 * (WCAG 1.4.1), and never a gear, which is Settings.
 */
function RoleBand() {
  const t = useT();
  return (
    // `mx-1` is `Scroller`'s focus-ring allowance, so the band spans the rows under it.
    <div className="mx-1 flex h-11 items-center gap-3 rounded-[12px] bg-ink/5 px-3">
      <Shield size={18} strokeWidth={2} aria-hidden className="flex-none text-sb-icon-active" />
      <span className="min-w-0 flex-1 truncate font-display text-body font-semibold text-ink">
        {t.nav.superAdmin}
      </span>
    </div>
  );
}

/**
 * ITS OWN COMPONENT so the hook is gated with the markup: `useCapitalCard` mounts an
 * rAF tween, and called from the panel it ran in the DRAWER variant too, animating a
 * number that is not on screen. The name is `sr-only`: a bare figure under the wordmark is
 * unlabelled.
 */
function CapitalLine() {
  const t = useT();
  const capital = useCapitalCard();
  return (
    <div className="truncate text-label text-muted">
      <span className="sr-only">{t.sidebar.totalCapital}: </span>
      {capital.value}
      <span aria-hidden> · </span>
      {/* BY SIGN, because `AppHeader` colours the same figure by sign. */}
      <span
        className={
          capital.pct === undefined ? '' : (capital.net ?? 0) < 0 ? 'text-neg' : 'text-pos'
        }
      >
        {capital.pct ?? '—'}
      </span>
    </div>
  );
}

/** The one card in each state: the rail 64 wide, 8 from the top, the left and the bottom at r22
 *  (rail-and-account-foot.md § Wave 29), the panel 260 at 16 and r26 (shell.md § Signed, G1). The
 *  insets are paid on the card, not the content column, because the card is that column's
 *  sibling, where `viewport-fit=cover` puts a cutout. */
const CARD_RAIL =
  'mt-[max(8px,env(safe-area-inset-top))] ml-[max(8px,env(safe-area-inset-left))] h-[calc(100dvh-max(8px,env(safe-area-inset-top))-max(8px,env(safe-area-inset-bottom)))] w-16 rounded-[22px]';
const CARD_PANEL =
  'mt-4 ml-[max(16px,env(safe-area-inset-left))] h-[calc(100dvh-16px-max(16px,env(safe-area-inset-bottom)))] w-[260px] rounded-[26px]';
/** Each state's contents at its own width, never the card's: the card eases between two widths,
 *  and contents that followed it would re-flow sideways for the length of the tween. */
const CONTENTS_RAIL = 'w-16';
const CONTENTS_PANEL = 'w-[260px] px-3.5 pt-4 pb-3';
/** The cross-fade: `ease-soft` split where its progress crosses 45 %, each half its own curve. The
 *  reduced-motion kill-switch zeroes durations, not delays, so the arrival drops its own. */
const LEAVE =
  'animate-out fade-out duration-30 ease-[cubic-bezier(.3461,.4015,.6695,.7305)] fill-mode-forwards';
const ARRIVE =
  'animate-in fade-in duration-230 delay-30 ease-[cubic-bezier(.1944,1,.4076,1)] fill-mode-backwards motion-reduce:delay-0';
/** The tween's length, for which the leaving contents are held. */
const MORPH_MS = 260;

/**
 * The DESKTOP shell, in flow and at two widths. The rail arrives as `children` so this
 * file never imports it and it can import the route table from here without the two
 * forming a cycle. One glass card holds either state and morphs between them (§ Wave 29, M2):
 * its inset, width, height and radius ride the aside's width tween. *Shape system*
 */
export function Sidebar({
  collapsed,
  onCollapse,
  children,
}: {
  collapsed: boolean;
  onCollapse: () => void;
  children: ReactNode;
}) {
  // THE CONTENTS A TOGGLE LEAVES are held for their fade, inert, so the keyboard and a screen
  // reader meet one state only; `undefined` at rest, so a first paint fades nothing.
  const [shown, setShown] = useState(collapsed);
  const [leaving, setLeaving] = useState<boolean>();
  if (shown !== collapsed) {
    setShown(collapsed);
    setLeaving(shown);
  }
  useEffect(() => {
    if (leaving === undefined) return;
    // A timer, never `animationend`, which a throttled tab may never fire (*Interaction rules*).
    const id = setTimeout(() => setLeaving(undefined), MORPH_MS);
    return () => clearTimeout(id);
  }, [leaving, shown]);

  // ONE SLOT PER STATE, rail then panel, never reordered: a moved node is re-inserted, losing its
  // scroll and restarting its animations, so a toggle back mid-tween takes its contents up in place.
  // Not `aria-hidden` as well: `inert` already hides them, and the press still holds focus there.
  const contents = (rail: boolean) => {
    const motion = rail === collapsed ? (leaving === undefined ? '' : ARRIVE) : LEAVE;
    return (
      (rail === collapsed || rail === leaving) && (
        <div
          inert={rail !== collapsed || undefined}
          className={`absolute top-0 left-0 h-full ${rail ? CONTENTS_RAIL : CONTENTS_PANEL} ${motion}`}
        >
          {rail ? children : <SidebarPanel variant="panel" onCollapse={onCollapse} />}
        </div>
      )
    );
  };

  return (
    <aside
      id={SIDEBAR_ID}
      className={`sticky top-0 h-dvh flex-none overflow-hidden transition-[width] duration-[260ms] ease-soft ${
        collapsed
          ? 'w-[calc(max(8px,env(safe-area-inset-left))+64px)]'
          : 'w-[calc(max(16px,env(safe-area-inset-left))+260px)]'
      }`}
    >
      {/* `glass` carries the opaque fallback, and the clip hides the contents the card leaves. */}
      <div
        className={`relative overflow-hidden glass text-ink transition-[margin,width,height,border-radius] duration-[260ms] ease-soft ${collapsed ? CARD_RAIL : CARD_PANEL}`}
      >
        {contents(true)}
        {contents(false)}
      </div>
    </aside>
  );
}

/** The «Ще» sheet's box (mobile-bar-and-sheet.md § Signed, S1, and § Implementation amendment): the
 *  dialogs' fill, for their reason over the scrim, and its top never above 68, clear of a notch. */
export const MORE_SHEET =
  'glass [--glass-fill:var(--color-glass-dialog-fill)] fixed right-[max(12px,env(safe-area-inset-right))] bottom-(--sheet-bottom) left-[max(12px,env(safe-area-inset-left))] z-40 grid max-h-[calc(100dvh-68px-var(--sheet-bottom))] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden rounded-[20px] p-2 text-ink [--sheet-bottom:calc(12px+env(safe-area-inset-bottom))] data-[state=closed]:pointer-events-none data-[state=closed]:animate-sheet-out data-[state=open]:animate-sheet-in';

/**
 * The MOBILE shell's sheet, opened by the dock's «Ще». The box is a Radix `Dialog` by deliberate
 * reuse: it supplies the focus trap, Escape, focus return to «Ще», the `aria-hidden` background
 * and the scroll lock, and writing those by hand is a second untested copy. A drag down closes it,
 * from the head or from the body at its top; the X is its single-pointer twin (WCAG 2.5.7).
 */
export function MoreSheet({
  drag: { sheet, scrim },
  onCloseAutoFocus,
}: {
  drag: SheetDrag;
  /** Where focus goes once the sheet has closed; Radix's default is «Ще». */
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const t = useT();
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay
        ref={scrim}
        className="fixed inset-0 z-40 bg-scrim data-[state=closed]:animate-out data-[state=closed]:duration-220 data-[state=closed]:fade-out data-[state=open]:animate-in data-[state=open]:duration-220 data-[state=open]:fade-in"
      />
      {/* One step under the app's dialogs: the sheet is chrome, a dialog a question. */}
      <RadixDialog.Content
        {...sheet}
        ref={publishBand}
        aria-describedby={undefined}
        onInteractOutside={keepOpenForToasts}
        onCloseAutoFocus={onCloseAutoFocus}
        className={MORE_SHEET}
      >
        {/* The head is all handle: no pan or text selection takes a drag from it. */}
        <div className="relative flex h-11 touch-none items-center pl-3 select-none">
          <span
            aria-hidden
            className="absolute top-0.5 left-1/2 h-1 w-8 -translate-x-1/2 rounded-[1px] bg-field-border"
          />
          <RadixDialog.Title className="min-w-0 flex-1 font-display text-sub text-ink">
            {t.nav.more}
          </RadixDialog.Title>
          <RadixDialog.Close
            aria-label={t.nav.closeNav}
            className={`grid size-10 flex-none place-items-center rounded-[10px] text-sb-item transition-control hover:text-sb-item-hover active:scale-[.97] ${TAP_44}`}
          >
            <X size={18} strokeWidth={2} aria-hidden />
          </RadixDialog.Close>
        </div>
        <InSheet value>
          <SidebarPanel variant="sheet" />
        </InSheet>
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}
