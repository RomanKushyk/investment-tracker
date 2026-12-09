# The 360 bar, the «Ще» sheet and the docks (wave 5)

Wave 1 put a floating dock at 360 (Огляд · Розподіл · Дохідність · Атрибути · Ще) but left open what «Ще» opens. This wave settles that surface (its form, anatomy, states and motion), the dock for each role, and how the 360 top bar behaves on scroll. Every frame is 360 × 740, over the signed /overview, with the wave-4 glass.

## Renders

![The «Ще» sheet closed, 360, dark](renders/w5m-fo00.jpeg)
![The «Ще» sheet 16 ms into opening, 360, dark](renders/w5f-seq-16.jpeg)
![The «Ще» sheet 40 ms into opening, 360, dark](renders/w5f-seq-40.jpeg)
![The «Ще» sheet open at 260 ms, 360, dark](renders/w5m-fo16.jpeg)

Stills of the sheet's motion: closed, 16 ms and 40 ms into the opening, and open at 260 ms.

![The «Ще» sheet for a user, 360, dark](renders/w5f-user-dark.jpeg)
![The «Ще» sheet for the super-admin, 360, dark](renders/w5f-admin-dark.jpeg)
![The «Ще» sheet signed out, 360, dark](renders/w5f-out-dark.jpeg)
![The «Ще» sheet for a user, 360, light](renders/w5f-user-light.jpeg)
![The «Ще» sheet for the super-admin, 360, light](renders/w5f-admin-light.jpeg)
![The «Ще» sheet signed out, 360, light](renders/w5f-out-light.jpeg)

The sheet for a user, the super-admin and a signed-out visitor, dark and light. The pages behind the super-admin («Користувачі», #541) and signed-out frames are stand-ins with their real headers: neither role has a portfolio, and these frames show the shell, not those pages.

![The super-admin's dock, fitted and centred, 360, dark](renders/w5f-admin-center-dark.jpeg)
![The super-admin's dock, fitted and centred, 360, light](renders/w5f-admin-center-light.jpeg)
![The signed-out dock, «Ще» alone and centred, 360, dark](renders/w5f-out-center-dark.jpeg)
![The signed-out dock, «Ще» alone and centred, 360, light](renders/w5f-out-center-light.jpeg)

The dock per role: it fits its tabs, is centred, and every tab has one width.

![The top bar gone while scrolling down, 360, dark](renders/w5f-bar-down-dark.jpeg)
![The glass top bar back while scrolling up, 360, dark](renders/w5f-bar-up-dark.jpeg)
![The glass top bar back while scrolling up, 360, light](renders/w5f-bar-up-light.jpeg)

The top bar: scrolling down sends it away; scrolling up brings the glass bar back.

## Signed

- **Form (S1).** An inset modal sheet, a sibling of the dock.
- **Entry and mechanism.** The dock's «Ще» tab is the trigger of Layout's single `RadixDialog.Root`. `NAV_TRIGGER_ID` moves from the burger to that tab, and the burger goes. The sheet keeps everything the drawer has:
  - modal, with a focus trap, Escape, and focus returned to «Ще»;
  - a tap on the scrim closes it;
  - the history marker for Back;
  - it closes on a route change and at the 768 crossing;
  - the sign-out pause and `keepOpenForToasts`;
  - `--drawer-band-h`, if it is still used.
- **Geometry.** Fixed at left/right 12 and bottom `calc(12px + env(safe-area-inset-bottom))`. Radius 19: the rows' r11 plus the sheet's 8 padding. `max-height: calc(100dvh − 80px)`, with the body in `Scroller`. At 360 × 740 nothing overflows. It grows upward from the dock line and covers the dock while open.
  - *Overturned by the owner on #721: radius 20, the sidebar's r12 rows plus the 8 padding; and the cap keeps the top at 68 or lower with insets, the signed 80 without ([Implementation amendment](#implementation-amendment-the-sheet-over-the-scrim-721)).*
- **Material.** The wave-4 glass (card 80 %, `blur(30px) saturate(180%)`, bevel + sheen). The fallbacks are wave 2's opaque cards.
  - *Overturned in light by wave 15: the light fill is `card` 70 %, with the lit edge ([glass-light.md](glass-light.md#signed)).*
  - *Overturned by the owner on #721: the sheet takes the dialogs' fill, `card` 90 % light and 92 % dark ([Implementation amendment](#implementation-amendment-the-sheet-over-the-scrim-721)).*
- **Head (44 px).**
  - A grabber, 32 × 4 r1 in `field-border`, decorative. A drag down may close the sheet; the close X is its single-pointer twin (WCAG 2.5.7).
    - *Amended on #805: a drag down closes the sheet by vaul's release rule ([Implementation amendment](#implementation-amendment-the-drag-805)).*
  - The title «Ще» in Manrope 16/600.
    - *Overturned by wave 18: 16 px maps to the sub role, 15 / 20 ([type.md](type.md#signed)).*
  - The close X, 18 px in a 40 box with a `TAP_44` hit area.
- **Body (A3, collapsible),** top to bottom:
  - The sidebar's `NavGroup` «Ввід» (Щоденні котирування, Транзакції) and «Аналітика» (Баланси, Виплати, Сезонність, Портфель). These are the screens not in the dock, with full labels: «Щоденні котирування» is not shortened.
  - Rows are 44 px; every link target is at least 44 px tall.
  - The group labels are the collapse control, in a 44 px box. The collapse state is the one persisted `collapsedNavGroups` set the desktop sidebar uses. The chevron turns −90° when closed. The fold takes 300 ms open and 220 ms closed on `ease-soft`, and an active row stays visible in a collapsed group.
  - The theme + currency row, as in `SidebarPanel`: theme only for the super-admin, held unseen while the role is unknown or signed out.
  - A hairline, then Settings and `AccountRows`, then the legal links and the version.
- **States.** The contents follow `SidebarPanel` role for role.
  - A user gets the full sheet.
  - The super-admin gets the theme control alone (no portfolio, so no currency) and no portfolio screens.
  - Signed out gives no screens and the preferences row held, unseen, at a user's layout, as the drawer does today, then «Ви не ввійшли» and «Увійти».
- **Motion.** The sheet comes in by `translateY(calc(100% + 12px))` → 0 over 260 ms and leaves over 220 ms, both on `ease-soft`. The scrim fades over 220 ms. These are the drawer's own tokens (`--animate-drawer-in/out`). Under `prefers-reduced-motion` the app's global kill-switch applies (DECISIONS, *Interaction rules*), so the sheet and scrim appear and leave in one frame. That corrects the brief, which said "opacity only".
- **Top bar (B2 + B3).** Sticky, 56 px plus the top safe area, square, with a hairline bottom, in the wave-4 glass. It holds the mark and «quirenote»; its right side follows the role.
  - *Overturned by wave 24: the mark is a 28 plate at r7 with the «q» at 15 ([brand.md](brand.md#signed)).*
  - *Overturned by the owner on #721: the bar is dissolved into the page as wave 29's J2, with no glass, no edge, no stickiness and no scroll-hide ([Implementation amendment](#implementation-amendment-the-dissolved-bar-722)).*
  - Past its own height, scrolling down slides it to `translateY(-100%)` (220 ms); any scroll up brings it back (260 ms), on `ease-soft`.
  - It always shows within the first 56 px of scroll and while focus is inside it (WCAG 2.4.11). It appears instantly under reduced motion.
  - Right side: the capital for a user; shield + «Суперадміністратор» for the super-admin; nothing while the role is unknown or signed out.
- **Dock per role.** It follows the bar's role rule (`AppHeader.tsx`: "the capital is a user's; the super-admin's bar names the role in its place"). The tabs are the role's own screens, then «Ще», which belongs to every role.
  - *Amended by the owner on #721: the dock leaves on scroll down and returns on scroll up ([Implementation amendment](#implementation-amendment-the-dock-on-scroll-804)).*
  - A user keeps the full-width dock signed in wave 1: four tabs + «Ще».
  - The super-admin's tabs are «Архів цін», «Користувачі» (with the pending count from `GET /admin/users`, status Заявки) and «Ще».
  - Signed out or a role not yet known, the dock is «Ще» alone.
    - *Overturned by wave 26: while the role is not yet known, the user's dock is drawn with placeholder tabs and rises at the first paint (E1); signed out keeps «Ще» alone ([open-values-shell-controls.md](open-values-shell-controls.md#signed)).*
  - With fewer than five tabs the dock fits its tabs and is centred.
  - All tabs share one width: max(a user tab's width, the widest label). A user tab is 63 px; the super-admin's tabs are 67 px each, so «Користувачі» fills its pill almost to the edge.
  - The count is a 16 px square at r4 (round(16 × 0.26)), in `accent` / `accent-fg`, never a capsule.

## Rejected

- **S2, a full-bleed bottom sheet:** its square top edge, which a full-bleed band takes in this app, reads as a band against the rounded dock and cards; M3's 28 dp rounded top would break the house shape rule.
- **S3, a full-screen «Ще» page:** it needs a new route and a decision about what Back means there, and it loses the dialog's scrim, focus trap and marker.
- **S4, today's left drawer** in the signed sidebar anatomy: it repeats the dock's four screens, it is taller than 740 so the account row needs a scroll, and it opens from the left while its entry, «Ще», sits at the bottom right.
- **A1, grouped rows** (six 44 px rows, each with a chevron): its cost was none new, as the rows reuse the sidebar's row anatomy; A3's groups were picked instead.
- **A2, a 3 × 2 screen grid** (72 px tiles at r11): a second link anatomy alongside the rows, and every label has to fit about 100 px, so it needs «Котирування».
- **B1, the solid bar as signed, and B3 alone:** a solid-only or a hide-only bar.
- **D1, a full-width dock for every role:** a wide bar with one tab at its end.
- **D2, a fitted dock anchored right:** not picked.

## Settled by research

- **The surface is modal:** focus is trapped, Escape closes it and focus returns to «Ще» (WAI-ARIA APG Dialog). The app's existing Radix Dialog already does all three.
- **A visible close control.** A tap on the scrim closes the sheet, and so does Back, through the drawer's existing history marker. Any drag has a single-pointer twin (WCAG 2.2, 2.5.7).
- **No detents:** "People don't generally expect to resize sheets" (Apple HIG, Sheets).
- **The sheet may cover the dock while open** (Apple HIG, Tab bars).
- **The inset sheet** follows M3's modal bottom sheet (scrim, drag down to dismiss) and the dock's own geometry.
- **The groups** are the signed desktop sidebar's group labels.
- **The glass bar** follows Apple's bars and their scroll-edge effect (HIG, Scroll views); **the hiding bar** follows M3's scroll|enterAlways|snap behaviour (TopAppBar.md).

## Implementation checks

- Layout keeps its single `RadixDialog.Root`; the «Ще» tab becomes its trigger, `NAV_TRIGGER_ID` moves to that tab, and the burger goes.
- The sheet's body reuses `NavGroup` from `src/app/Sidebar.tsx` and the persisted `collapsedNavGroups` set; its contents follow `SidebarPanel`.
- The body scrolls through `Scroller`. The close X takes `TAP_44`.
- The super-admin's pending count comes from `GET /admin/users`, status Заявки.
- Tests an implementation re-points: `Layout.test.tsx`, `super-admin-shell.test.tsx`, `sidebar-structure.test.ts`, `sidebar-plane.test.ts`, `toaster-press.test.ts`, `useSignOut.test.tsx`, `privacy-ways-in.test.tsx`, `terms-ways-in.test.tsx`, `profile-ways-in.test.tsx`.

## Not drawn

- The pages behind the super-admin and signed-out frames: «Користувачі» is #541's own brief.
- Not decided here: the screens behind the links, a drag gesture's thresholds, and the implementation.

## Implementation amendment: the sheet over the scrim (#721)

Two values the owner ruled on once the build measured them, and two the build follows from the signed frames.

- **The fill.** Over the scrim, on the plane the page behind can put under it, the plain glass at `card` 70 % put the rows (`sb-item`) and the group labels (`muted`) under WCAG 1.4.3's 4.5 : 1 in light. The sheet takes the dialogs' fill, `--color-glass-dialog-fill` (`card` 90 % light, 92 % dark), which wave 26 gave dialogs over the scrim for the same reason ([open-values-shell-controls.md](open-values-shell-controls.md#signed), item 6). On it they clear 4.5 in both themes. The sheet keeps the glass edge, not the dialogs' `field-border`. `glass-surfaces.test.ts` pins the reading.
- **The radius.** The rows the sheet reuses are the sidebar's, drawn at r12 (shell.md § Signed, G1), so the sheet is r20: the rows plus its 8 padding.
- **The pitch, as the user's frame draws it.** Below md the groups stand on a 44 pitch, with no rule between them and no gap between rows, and the foot starts 8 under the last row: the segments' `TAP_44` reach. At 360 × 740 the body then fits whole.
- **The cap, with insets.** The sheet's top never rises above 68: `max-height: calc(100dvh − 68px − its bottom offset)`, which is the signed `100dvh − 80px` where the bottom safe area is 0, and keeps the head clear of a notch where it is not, as the M2 sheet holds it ([forms-and-dialogs.md](forms-and-dialogs.md#settled-in-implementation-715)).
  - *Amended by wave 36: while a toast stands over the sheet, its top also stays at least 12 below the toast ([notices-and-toasts.md](notices-and-toasts.md#wave-36-a-toast-over-an-open-sheet)).*

## Implementation amendment: the dissolved bar (#722)

The owner's ruling on #721, "use same disolved header", and two answers given in #722's question round.

- **The form.** The bar takes the collapsed header's form, wave 29's J2 ([rail-and-account-foot.md](rail-and-account-foot.md#wave-29-the-floating-rail)): no fill, no edge and no stickiness, a 56 px row under the top safe area on the page's 12 gutter, scrolling away with the content. A bar that scrolls away has nothing to hide, so B3's scroll-hide goes with B2's glass. The dock's own hide is #804's.
- **What holds.** Wave 24's lockup on the left (the 28 plate at r7, «quirenote» 15 / 600, 10 apart), and the right side by role: the capital for a user, the shield and «Суперадміністратор» for the super-admin, nothing while the role is unknown or signed out.
- **The capital.** The figure alone, its caption, change and dollar total gone as `renders/w5f-bar-up-dark.jpeg` draws its right side, in whole ₴ at the collapsed header's display size, 18 / 600 with K2's ₴ ([open-values-charts-type.md](open-values-charts-type.md#signed)). Material 3's small app bar sets its title in Title Large (22 / 28) and iOS's Headline is 17 / 22 Semibold: a bar's lead text stands above body size.
- **Its name.** A screen reader hears «Загальний капітал: » before the figure, unseen, as the sidebar's capital line does (W3C technique C7; WebAIM, *Invisible content*).
- **Contrast.** With no fill, the bar's text stands on the bare page and the glow, as the collapsed header's does: `ink`, `muted` and wave 30's `pos` and `neg` clear 4.5 : 1 there, and the shield 3 : 1. `sidebar-plane.test.ts` pins the reading.

## Implementation amendment: the dock on scroll (#804)

The owner's ruling on #721, "hide the dock on scroll down and show on scroll up", and one answer given in #804's question round.

- **The rule.** B3 turned to the bottom edge. Past the dock's own 60 of scroll, scrolling down slides it off by its height plus its bottom offset over 220 ms; any scroll up brings it back over 260 ms, both on `ease-soft`. Material's bottom app bar hides on scroll down and iOS 26's tab bar minimises on it (`tabBarMinimizeBehavior(.onScrollDown)`).
- **What holds it.** It always shows within the first 60 of scroll and at the end of the page, and a route change brings it back, since a new screen may open without scrolling; Android apps call Material's `slideUp()` on a destination change for the same reason. Keyboard focus inside it holds it and brings a hidden dock back with no slide, so the ring paints on a placed dock (WCAG 2.4.11, "when an item gets keyboard focus, it is at least partially visible"). That includes a key pressed on a tapped tab, which makes its focus visible with no focus event. The focus a tap leaves on a tab does not hold it: Selectors 4 indicates no focus after a touchscreen interaction, and Material's hiding bar clears its focus as it goes.
- **Still reachable.** Away, the dock stays in the tab order and the accessibility tree, so a keyboard reaches it with Tab and a screen reader by its landmark. Material turns the hide off under TalkBack; the web cannot detect a screen reader, and a reader's swipe may move no focus, so its cursor can rest on the dock while it is away.
- **The property.** The hide moves the dock's `translate`, not its `transform`, which the rise's keyframes hold. Under reduced motion it leaves and returns in one frame.

## Implementation amendment: the drag (#805)

The owner's "hide md menu on swipe" on #805, and the release rule this wave left open (*Not drawn*: a drag gesture's thresholds).

- **The rule.** Released past a quarter of the sheet's height, or faster than 0.4 px/ms over the whole drag, the sheet closes; otherwise it springs back. These are vaul's `CLOSE_THRESHOLD` and `VELOCITY_THRESHOLD` (`vaul@1.1.2/dist/index.mjs`), the drawer shadcn/ui builds on Radix Dialog. Material's modal bottom sheet, this sheet's model, is dismissed by a drag down and names no number.
- **Where a drag starts.** On the head, or on the body while its `Scroller` is at its top. A press inside a scrolled body, on a `select` or over selected text scrolls or selects instead, as vaul's does, and a press on a `Scroller`'s bar or thumb scrolls the body. Where the press lands decides, not where the pointer has wandered by the slop. A press becomes a drag past 10 px for a finger and 2 for anything else, and only downward. Only the pointer that pressed drags: a second finger moves nothing and decides nothing. The sheet follows the pointer and never rises above rest, since it has no detents (*Settled by research*).
- **What it moves.** The drag moves the sheet's `translate`, not its `transform`, which the rise and the leave hold, and the scrim's opacity falls with the distance. A close is the X's close, history marker and focus return included, and its leave runs on from where the finger let go. The spring back takes the rise's 260 ms on `ease-soft`. Under reduced motion the sheet still follows the finger, and the close and the spring back land in one frame through the global kill-switch.
- **Taps.** A drag that moved the sheet fires no click on the control it started on: a mouse sends one where it is released, and Chrome sends one after a touch drag inside its tap slop, which is wider than the drag's. Only the click that comes with the release is swallowed. A press that never moved the sheet keeps its click, and a keyboard click is never swallowed. A link's native drag is not started, so a mouse can drag from a row.
- **The twin.** The X stays the single-pointer way to close (WCAG 2.2, 2.5.7).

## Wave 39: the legal line with the sheet closed

Brief #903. With «Ще» closed, no screen below md but /profile showed the legal links, and none showed the version: the sheet's foot carried them. Wave 39's line now stands on every screen; its recipe, its research and the steps before this one are in [rail-and-account-foot.md](rail-and-account-foot.md#wave-39-the-legal-links-and-the-version-while-the-rail-is-collapsed). This section holds step 3, the place below md. The sheet's own lines are unchanged.

### Renders

/overview at its end and /balances between its chart and its rows, at 360 × 740, dark and light.

![/overview and /balances at 360, dark and light, the legal line with the sheet closed](renders/w39f3.jpeg)

The round: [step 3, M1, M2 and M3 on /overview and /balances](renders/w39s3.jpeg).

### Signed

- **The place (step 3, M3).** The line stands 16 under the end of each screen's content, so at a page's end it stands above the 96 and the bottom safe area that `main` keeps for the returned dock. The states are those at md and up: signed out, the line stands at the top of a screen behind the view, which draws nothing, and at the end of /settings and the not-found screen.
- **/balances below md** is the one exception. There it loads more rows as the window nears its end, so the line stands 16 under the chart and 16 above the rows. From md up its rows scroll in their own box, and the line keeps its end.
- **The line** is wave 39's A3: «Конфіденційність» · «Умови» · `v` + the `package.json` version, 12 / 16 in `muted`, each link with its 44 hit area.
- **No horizontal scroll** at 360.

### Rejected

- **M1, the end of every screen, /balances included:** on /balances the line moves away each time a page of rows loads, and is reached only once the whole history has loaded.
- **M2, under the bar at the top of every screen:** every screen starts lower, the two shells place it apart, and the research found no product with legal links at a page's top.
- **A Load More button on /balances** (NN/g's remedy): it changes the screen's loading, outside this wave.

### Settled by research

- **The footer under an endless list.** NN/g, *Infinite Scrolling*: "Infinite scrolling (without a Load More button) can make it impossible to access the footer of a website." It is the reason DECISIONS' *Legal documents* rejected "a footer on every route"; M3 answers it by moving the line off the one endless list.
- **The footer itself** is the EC's and GOV.UK's, as at md and up.

### Implementation checks

- #627:
  - A render test at 360: the line after the content on the shell's screens, and on /balances between the chart and the rows.
  - In the chrome-devtools MCP, at a true 360, both themes, «Ще» closed: the line on /overview at the page's end, clear of the returned dock, and on /balances above the rows; no horizontal scroll.
  - `navigation-map.md`'s rows for the 360 shell and /balances.
