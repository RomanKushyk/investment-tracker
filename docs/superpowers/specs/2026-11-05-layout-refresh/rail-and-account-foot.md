# The rail, the collapsed shell and the account foot (wave 21)

The coverage audit of the old sheets found the shell's collapsed, signed-out and role states undrawn, and the account foot in conflict with the owner's earlier rulings. Wave 1 drew the rail with no capital and no header, and never said so; the code keeps the capital in `AppHeader` while the rail is collapsed (`Layout.tsx`: `showHeader = !desktop || collapsed`), as `parchment-sidebar` T4 ruled. As wave 1 draws it, the rail is too tall for a 13" laptop window. This wave settles where the capital lives, the rail at a short window, the account foot, and the rail's hover label and counts.

It overturns wave 1's foot drawing and its rail foot ([shell.md](shell.md#signed)); wave 1's 64 / 44 r12 rail geometry stands. It also overturns `parchment-5h`'s "badges are accent-tint only".

## Renders

Every pick together, expanded and collapsed, at 1440, 1024 and 768, in both themes.

![The rail, the collapsed header and the foot at 1440, 1024 and 768](renders/w21f.jpeg)

The expanded panel's foot (A2), signed in, signed out, and while `/me` is unread, in both themes at 1:1.

![The foot as shipped: signed in, signed out and unread](renders/w21s3-A2.jpeg)

The collapsed rail's foot: currency, Settings, profile and «Вийти»; signed out, «Увійти» alone.

![The collapsed rail's foot, signed in and signed out](renders/w21s3-rail.jpeg)

The hover label on «Виплати», with the item's H2 hover, light over dark: T1 (signed), T2, T3 from the left.

![The rail's hover label: T1, T2, T3](renders/w21s4-tips.jpeg)

The count at «3» and «99+» on the super-admin's rail with its role strip, in the row and on the 360 role dock, light over dark: C1 (signed) and C2.

![The count: C1 and C2](renders/w21s4-counts.jpeg)

## Signed

- **The collapsed shell's header (R1),** at md and up, only while the rail is collapsed; below md it is wave 5's 360 bar.
  - 56 px tall, sticky, the wave 4 / 15 glass (`card` 80 % dark, 70 % light, blur 30, saturate 180), a 1 px hairline under it, square corners (a full-bleed band), padding 0 36.
    - *Overturned by wave 29: the header is dissolved into the page, with no surface, no edge and no stickiness, 8 from the top, its line on the plate's ([Wave 29](#wave-29-the-floating-rail)).*
  - Left: «ЗАГАЛЬНИЙ КАПІТАЛ» in the label role (11 / 14, caps, .12em, `muted`) over the figure (Manrope 18 / 600, `ink`).
    - *Answered by wave 25: header capital 18 joins the display row, with K2 ([open-values-charts-type.md](open-values-charts-type.md#signed)).*
  - Right: the change (11 / 600, `pos` or `neg`) over «$ · НБУ rate» (11, `muted`); the dataset caution sits here as today.
    - *Answered by wave 26: the line is wave 23's dated H3 line, and there is no caution: it was the DEMO badge ([open-values-shell-controls.md](open-values-shell-controls.md#signed)).*
  - The super-admin: the shield (18, `accent`) and «Суперадмін» (Manrope 15 / 600) instead of the figure.
    - *Overturned by wave 26: «Суперадміністратор» at every site ([open-values-shell-controls.md](open-values-shell-controls.md#signed)).*
- **The rail (O3), tighter gaps, scroll below 670 px.**
  - 64 wide, flush left, glass, a 1 px hairline on the right, padding 8 / 0, no gaps; items 44 × 44 at r12, icons 20; group hairlines 28 × 1 with 2 px margins. The hit areas touch without overlapping.
    - *Overturned by wave 29: the rail floats as a 64 glass card 8 from the top, the left and the bottom at r22, on the panel's full glass with no hairline; inside it the rest of this line holds ([Wave 29](#wave-29-the-floating-rail)).*
  - The foot: the currency box (40 × 32, r9, `field-border`), Settings, profile, «Вийти».
  - 669 px tall: it fits from 670; below that it scrolls inside `Scroller` with the overlay thumb (4 px, `ink` 28 %, never a gutter).
    - *Overturned by wave 29: the card fits from 725, and below that the band still scrolls inside it ([Wave 29](#wave-29-the-floating-rail)).*
    - *Overturned by wave 28: the overlay bar is the 8 px `accent` glass thumb on its 4 px `glass-well` rail, still never a gutter ([controls.md](controls.md#wave-28-the-scroll-surface)).*
    - *Overturned by the owner on #527: the thumb is 6 px on a 3 px rail ([controls.md](controls.md#the-thumb-at-6-the-owners-ruling-on-527)).*
  - Signed out, «Увійти» alone replaces profile and «Вийти».
  - The super-admin: a 64 × 40 full-bleed role strip under the menu (`accent-tint`, the shield 18 in `accent`), then «Користувачі» (with the count) and «Архів цін».
    - *Overturned by wave 29: the strip spans the card's inner width and no longer bleeds under the safe area ([Wave 29](#wave-29-the-floating-rail)).*
- **The expanded panel's foot (A2, as shipped).**
  - Settings, a hairline, then the address as the profile link: a 36 px row at r9, the profile glyph 18 in `sb-icon`, the address 12 px in `sb-item`.
  - Then «Вийти» as a full 44 px r12 row in Settings' recipe, last (the owner's ruling).
  - Signed out: «Ви не ввійшли» as a 36 px status row in `muted`, then «Увійти» as the row.
  - While `/me` is unread, the slot is held empty at the signed-in rows' height, so nothing moves when the answer lands.
  - Legal: «Конфіденційність · Умови» (11 / 14.25, links underlined in `sb-item`), the version on a second line 4 px under it in `sb-label`.
    - *Overturned by the owner's ruling on #689: both lines take the label role, 11 / 14 ([type.md](type.md#signed)).*
  - On /profile the address row takes the nav row's active state, in the panel, the «Ще» sheet and the dock.
- **The rail's hover label (T1, as shipped).**
  - `card` fill, a 1 px `field-border` edge, r8, padding 6 / 10, 12 / 16 at 500 in `ink`, and a `0 4px 12px` `ink` 10 % shadow in light only. It is today's `Tooltip.tsx`.
  - Wave 15's glass scope names it as the one solid floating label.
- **The count (C1), solid accent.**
  - `accent` fill, `accent-fg` text, 11 / 700.
  - On the rail and the dock, a 16 px box at r4, 2 px inside the item's corner; in the row, 20 × 18 at r5, right-aligned.
- **Motion.** The collapse keeps today's 260 ms width tween and the header's 220 ms fade with a 4 px rise, on `ease-soft`; reduced motion makes both instant. No new motion was decided.
  - *Overturned by wave 29: one glass card morphs between the panel and the rail, both ways, on the same 260 ms tween; the header's fade holds ([Wave 29](#wave-29-the-floating-rail)).*
- **The `sb-*` tokens.**
  - Kept: `sb-item`, `sb-item-hover`, `sb-icon`, `sb-indicator`, `sb-label`.
  - Retired once the implementation confirms them unused: `sb-bg`, `sb-field`, `sb-footer-bg`, `sb-divider` (the hairline replaces it), `sb-border`, `sb-item-active-bg` (wave 1's `accent-tint` replaces it).
- **Records.**
  - Wave 1's foot drawing (the tile and the glyph-only sign-out) and its rail foot are replaced by A2 and the rail above.
  - `parchment-sidebar` T4 (the capital in the header) is kept by R1; its 56 px rail and its T3 / T7 measurements retire.
  - `sign-out` T7, `own-account`'s address link and `terms-of-use`'s two-line foot are kept.
  - `admin-users` T2's count gains «99+» at wave 5 / 10 geometry.
  - `super-admin-shell`, `sign-in-entry` and `account-way-in-and-out` are answered by the states above.
- **Wave 24 moves the fit point.** The rail head takes the 40 plate over the burger and grows by 18 px, so the 670 px fit point moves to about 688, measured at implementation ([brand.md](brand.md#signed)).
  - *Overturned by wave 29: the card fits from 725 ([Wave 29](#wave-29-the-floating-rail)).*

## Rejected

- **R2, a compact figure in the rail's head** («149 тис.» over «₴ · +3,1 %»): a rounded figure, no dollar figure, and no room for the dataset caution.
- **R3, no capital while collapsed:** on every screen but «Огляд» the figure is a press away.
- **O1, the whole rail scrolls:** no precedent, and the account and sign-out start below the fold on a short window.
- **O2, the foot condenses behind «…»:** Settings, the currency and «Вийти» take two presses wherever the rail is collapsed.
- **A1, wave 1's foot** (a 34 px tile with «Профіль» over the address, a glyph-only «Вийти»): it overturns the owner's rulings in `sign-out`, "the sign-out a pill like its neighbours" and "the sign-out last", and a glyph-only sign-in reads as a puzzle when signed out.
- **A3, wave 1's tile with the rulings on «Вийти»:** its one-line legal overrides `terms-of-use`'s two lines.
- **T2, P2 glass:** over the dark rail the glass nearly vanishes. **T3, an `ink` chip:** a loud new surface for a passing label.
- **C2, `accent` tint:** on the rail and the dock the icon's strokes show through «99+», and the count reads weaker than the glyph it marks.

## Settled by research

- **Where a headline figure goes when a sidebar collapses** is not covered: WinUI's NavigationView, Material's rail and Apple HIG are silent, so R1 is a design choice.
- **A rail is not built to scroll.** Material's rail holds "three to no more than seven app destinations when collapsed", and its scrolling is off by default; WinUI's compact pane says nothing on overflow. No source scrolls a rail, so O3 keeps every item and scrolls only the last pixels at the shortest windows.
- **The 99 cap** is Fluent's `overflowCount = 99`.

## Settled by the brief

- **The hover label's behaviour.** It opens on hover after 300 ms (200 to skip between items) and at once on keyboard focus; it closes on Escape and on pointer-out; it sits 16 px to the item's right, centred on it; its text is the item's accessible name.
- **The count's cap.** Over 99 it reads «99+», named «понад 99» to screen readers, and the box grows to the left (padding 3 on the rail and dock, 5 in the row).
- **No legal line in the rail.** The expanded panel, the signed-out pages and /profile carry it.
  - *Amended by wave 39: the rail still takes none, and while it is collapsed the line stands at the end of each screen ([Wave 39](#wave-39-the-legal-links-and-the-version-while-the-rail-is-collapsed)).*
- **The super-admin's foot** has the same rows, under wave 10's theme-only control.

## Not drawn

- No new motion: the collapse keeps today's tweens, so none was played.
  - *Overturned by wave 29: the morph is drawn, collapsing and expanding ([Wave 29](#wave-29-the-floating-rail)).*

## Wave 29: the floating rail

Brief #798. The owner's look: the collapsed shell floats as a glass card with the plate, as the expanded panel does (#719), in the panel's colours. Four steps settled it, drawn on the live app over the shipped fake API and seed, each frame restyled in place. Step 3 took two rounds: during its first the owner ruled that the plate sits on the header's line, then asked for the header to be dissolved into the page beside the floating card. During the final the owner ruled that the card morphs on expanding as well as collapsing. Step 4 drew two variants other than the brief's: M1, today's swap at the press, and M2, the one card morphing (the brief's M1). The brief's "the inset and radius change at the end of the width tween" was not drawn, as today's code swaps the two surfaces at the press rather than tweening one.

It overturns O3's flush rail, its band edge and its fit point, R1's band header, the role strip's bleed, and this file's "no new motion" (each line points here). It holds everything inside the rail, the foot, the counts, the hover label, the header's contents, and the expanded panel.

### Renders

The collapsed shell for a user and the super-admin at 1440 × 900, 768 × 900 and 1440 × 700 (under the fit point), in both themes.

![The floating rail and the dissolved header for a user and the super-admin, at 1440, 768 and 1440 × 700, light and dark](renders/w29f1.jpeg)

The expanded panel beside the collapsed card, and the card's head, foot and the super-admin's strip at 3×.

![The panel beside the card, and the card's head, foot and role strip at 3×](renders/w29f2.jpeg)

The morph at 30 fps, collapsing, then expanding, nine stills each: 0, 33, 67, 100, 133 and 167 ms, then the end three times, as `ease-soft` is within a pixel of it from 200 ms on.

![Collapsing: the panel morphs into the rail card](renders/w29f3.jpeg)

![Expanding: the rail card morphs into the panel](renders/w29f4.jpeg)

The rounds: [step 1, the inset](renders/w29s1.jpeg); [step 2, the radius](renders/w29s2.jpeg); step 3, the header, in [round 1](renders/w29s3a.jpeg) and [round 2, the dissolved header](renders/w29s3b.jpeg); step 4, the motion: [M1, the swap at the press](renders/w29s4.jpeg), beside M2, which is the collapse above.

### Signed

- **The card (step 1, B).**
  - 64 wide, 8 from the top, the left and the bottom, each `max(8px, env(safe-area-inset-…))` on its side, so `100dvh − 16` tall with no inset. The aside is the left inset plus the card, 72 wide with no inset.
  - Inside, as O3 signed it: padded 8 / 0 with no gaps, the 40 plate, the 44 menu, the items, the 28 × 1 rule and the foot. The super-admin's 40-tall `accent-tint` strip spans the card's inner width.
  - **The fit point is 725**: the rail's 709 plus 8 above and 8 below. Below it the middle band scrolls inside the card with the overlay bar, as O3 had it.
- **The radius (step 2): 22**, concentric with the items, 12 + the 10 around them.
- **The surface.** The panel's full `glass`: `glass-fill`, `glass-sheen`, `glass-bevel-top` and `-bottom`, the `ink` 6 % ring, and `shadow-glass` in light, with its opaque `card` and `hairline` fallback under `@supports not (backdrop-filter)` and `prefers-reduced-transparency`. `glass-band` and the right hairline leave the rail. No new token.
- **The header (step 3, round 2, J2), at md and up while collapsed.**
  - Dissolved into the page: no fill, no edge, not sticky. A 56 px row 8 from the top of the content column, padded 0 36, that scrolls with the content.
  - Its contents are R1's as answered by waves 25 and 26: the capital, or the super-admin's shield and «Суперадміністратор», on the left; the change over the dated rate line on the right.
  - Its centre line is 36, the plate's, which stands 8 into the card (the owner's ruling: the plate sits on the header's line). So the header's top offset is the card's, `max(8px, env(safe-area-inset-top))`, in place of its own safe-area padding, and the two lines stay equal under a top inset.
  - Its arrival keeps the 220 ms fade with a 4 px rise on `ease-soft`. Below md, wave 5's 360 bar is unchanged.
- **The motion (step 4, M2), both ways.**
  - One glass card morphs on the 260 ms `ease-soft` tween. Collapsing: inset 16 → 8, width 260 → 64, radius 26 → 22, height `100dvh − 32` → `100dvh − 16`. The aside's width, inset plus card, rides the same tween.
  - The contents cross-fade inside the card: the panel's fade out over the first 45 % of the progress, and the rail's fade in over the rest. Expanding runs the same in reverse (the owner's ruling).
  - Reduced motion makes it instant.

### Rejected

- **Step 1.**
  - A, a 64 card at the panel's 16: fits from 741, so a 1536 × 864 screen's Chrome window starts to scroll the rail.
  - C, a 56 card at 8 in today's 64 column: the items sit 6 from the card's edge, and the active tint all but fills it.
  - D, a 64 card at 12: fits from 733, and a third inset beside the panel's 16 and the 360 sheet's 12.
- **Step 2.** The panel's 26: on a 10 px gap it flares past the items. The standalone 17: it pinches the items' corners.
- **Step 3, round 1.**
  - H1, R1's flush band and hairline, and H3, the band with a fade for its foot: on a band's line at 28 the plate touches the card's top edge with no gap.
  - H2, a floating glass card for the header (J1 in round 2): a second glass card over the content, with content showing in the gaps around it.
- **Step 4.** M1, the held swap at the press: the card's corner jumps 8 up and 8 left as the panel vanishes in one frame.

### Settled by research

- **A sidebar floats inset.** Apple, WWDC25 "Get to know the new design system": "sidebars are now inset and built with Liquid Glass". shadcn/ui's floating sidebar holds one 8 px inset in both states (`sidebar.tsx`, `p-2`).
- **The fit point.** StatCounter's desktop shares put 1536 × 864 second, which is 1920 × 1080 at 125 %. With the roughly 80 px of browser UI that W3C's Reflow Understanding figure shows and a 48 px taskbar, that screen leaves Chrome about 736, inside 725 and outside 741.
- **The radius.** Apple: "concentric shapes calculate their radius by subtracting padding from the parent's", which is *Shape system*'s nested rule.
- **The header.** WinUI keeps the frame flush and lets the header dock to the page; Apple floats toolbars as glass. The dissolved header follows the page, as wave 5's 360 bar already leaves on scroll.
- **The motion.** Material 3's `WideNavigationRail` animates one container's width between its collapsed and expanded rails (`animateDpAsState`), and shadcn/ui transitions its floating sidebar's own width (`transition-[left,right,width]`).
- **Overflow.** Material 3 caps a collapsed rail at seven items, with scrolling off by default, and shadcn/ui clips its icon rail. No source scrolls a whole rail, so O3's inner scroll holds.

### Implementation checks

- #799:
  - One surface for both states, so the morph has one element to tween. Today `Sidebar.tsx` swaps two branches and tweens only the aside.
  - The fit point pinned at 725 (`sidebar-rail.test.ts` pins 709 for the rail inside the card), and the 8 px inset paid outside the card with the safe area.
  - The flush rail's pins (`glass-band`, the right hairline, the strip's bleed) rewritten. R1's band at md and up (`sticky`, `md:glass-band`, the `border-b` hairline and the `bg-page` it shares with the 360 bar) dropped there and pinned, the 360 bar's kept; today only `md:glass-band` is pinned. `glass-band` retires if nothing else wears it.
  - The header's centre line and the plate's are equal, pinned.
  - At 768 the content column narrows by 7 (72 against 65).
  - `docs/DECISIONS.md` (*Two shells, one breakpoint*) and `navigation-map.md` (the shell, the header bar) rewritten to the floating card.
- In the morph's frames the overlay bar stays clear of the card's rounded corners, as it sits in the middle band.

## Wave 30: the change line on the bare glow

Brief #803, an amendment to wave 29. J2 takes the collapsed header's fill away, so its change line (`text-label`, `pos` or `neg`) reads on the bare page and the glow, where glow spot 1 (85 % 0 %) sits under it. There, light `pos` and `neg` and dark `neg` missed WCAG 1.4.3's 4.5 : 1, because the glow's caps were set for `muted` alone. One step settled it, drawn on the live app over the shipped fake API and seed, with wave 29's card and J2's header restyled in place. The final corrected step 1's values: their planes left out dark's grain, which `glassPlanes` composites at its mean.

It overturns the three token values below and the glow caps' reason, which named `muted` alone: in [shell.md](shell.md#backdrop) under Backdrop and Settled by research, and in [glass-light.md](glass-light.md#signed) (each line points here). The caps themselves hold. J2 holds whole.

### Renders

A user's /balances at 1440 × 900 and 768 × 900, light over dark, with wave 29's card and the dissolved header in A's tokens.

![A user's /balances at 1440 and 768, light over dark, the dissolved header with A's tokens](renders/w30f1.jpeg)

The header's right end under A, at 1440 and 768, gain and loss, in light and then in dark.

![The header's right end under A in light, at 1440 and 768, gain and loss](renders/w30f2.png)

![The header's right end under A in dark, at 1440 and 768, gain and loss](renders/w30f3.png)

The super-admin's /admin/archive at 1440 and 768: the shield header, unchanged by A.

![The super-admin's /admin/archive at 1440 and 768, light over dark](renders/w30f4.jpeg)

/overview at 1440, today on the left and A on the right, because A moves every `pos` / `neg` site in the app.

![/overview at 1440: today beside A, light over dark](renders/w30f5.jpeg)

The round: step 1's variants in [light](renders/w30s1-light.png) and [dark](renders/w30s1-dark.png), and J2 beside C over the whole window in [light](renders/w30s1-frames-light.jpeg) and [dark](renders/w30s1-frames-dark.jpeg).

### Signed

- **The remedy (step 1, A): three token values move**, by OKLCH lightness alone, with hue and chroma held:
  - light `pos` `#2f6b3f` → `#286439`
  - light `neg` `#a03c30` → `#9b382c`
  - dark `neg` `#d9776a` → `#e68275`
- **What holds.** Dark `pos`, both `muted`, `ink` and `accent` hold. No new token. `pos-tint`, `neg-tint`, `pos-tint-text`, `neg-tint-text` and `pos-border` keep their values, as none sits on the bare page.
- **The rule.** `pos` and `neg` clear 4.5 : 1 on the bare page at every glow peak, with the grain at its mean, as `muted` already must. Text on the bare page is held to the darkest background it can land on, not to the window a render happens to show.
- **J2 holds whole:** no fill, no edge, not sticky, a 56 row 8 from the top, the change (11 / 14 at 600) over the dated rate line, the centre line on the plate's. The super-admin's shield (`accent`, a graphic held to 3 : 1) is unchanged.
- **Every other `pos` / `neg` site** moves with the tokens and reads stronger on its card.

### Rejected

- **B, the change in `ink` after a 12 px `TrendingUp` / `TrendingDown` glyph in `pos` / `neg`:** a new mark, as no change in the app carries a direction glyph, and the line's colour moves from the figure to a 12 px icon.
- **C, spot 1's peak dimmed (12.5 % light, 16 % dark):** it dims the backdrop at the top right of every screen, and fixes one peak of four. Light `pos` still misses on the other three, wherever else it lands on the bare page.
- **D, the change in `ink` with no colour:** the one change in the app without its gain or loss colour.

### Settled by research

- **The floor.** WCAG 2.2 SC 1.4.3, "at least 4.5:1". Large text starts at 14 pt bold, so 11 px is not exempt. W3C F83 fails a background image that does not keep that contrast. WebAIM: "We recommend usually testing the area where contrast is lowest."
- **The text moves, not the background.** Primer: "All contrast values for text and borders are calculated against bgColor-muted", one text token set against the darker of its backgrounds. A is that rule, with the glow's peak as the darker background.
- **Colour is not alone.** WCAG 1.4.1: the change keeps its sign («+», «−»), so colour is never its only cue.

### Implementation checks

- #799:
  - The three values in `src/index.css` (`--color-pos` in light, `--color-neg` in both), and nothing else in the theme.
  - `glow.test.ts`'s three `muted` pins (each spot's bare peak, the /balances date range on spot 1, and dark's grain at its mean) extended to `pos` and `neg`. The figures live there.
  - The `#a03c30` in `self-xss-warning.test.tsx` is its own stub of `neg-tint-text`, which holds. It is not the old `neg`, and stays.

## Wave 39: the legal links and the version while the rail is collapsed

Brief #903 (on the issue). The owner's ruling on #627: every screen shows «Конфіденційність», «Умови» and the version. The panel and the «Ще» sheet already carry them (wave 21's A2), and /profile carries the links; the collapsed rail, the screens below md with the sheet closed and the signed-out shell's version did not. Three steps settled it, drawn on the live app over the fake API and the seed. The brief's steps 2 and 3, the rail's glyphs and its version, fell away when step 1 put the words on the page, and its step 4, the signed-out version line, became step 2, one recipe for every surface. This section holds the whole wave; [signed-out.md](signed-out.md#wave-39-the-version-under-the-card) and [mobile-bar-and-sheet.md](mobile-bar-and-sheet.md#wave-39-the-legal-line-with-the-sheet-closed) hold its frames and its lines there. #627 builds it.

It amends *Settled by the brief*'s "No legal line in the rail" (it points here). The rail itself is unchanged, and so is wave 21's A2.

### Renders

The collapsed shell at 1280 × 900, at the end of /balances, signed in, signed out, while `/me` is unanswered, and the super-admin on /admin/archive, dark over light. The signed-out frame is composed from the rail's own parts on an empty screen, since the shell stands signed out only while a sign-out's page is restored, and a screen behind the view draws nothing then (`navigation-map.md`, *Signed out*).

![The collapsed shell at 1280: signed in, signed out, /me unanswered and the super-admin, dark over light](renders/w39f1.jpeg)

/balances in English, 1280 × 900, dark.

![/balances in English at 1280, dark](renders/w39f4.jpeg)

The rounds: [step 1, the rail](renders/w39s1.jpeg); [step 2, the line's anatomy](renders/w39s2.jpeg); [step 3, the place at 360](renders/w39s3.jpeg); [after review, the shell signed out](renders/w39s4.jpeg). The signed-out and 360 frames are in the two sections linked above.

### Signed

- **Where (step 1, R5).** The rail takes no legal item and no version. While it is collapsed at md and up, the legal line stands 16 under the end of each screen's content, centred on the content column. With the panel open, wave 21's A2 foot carries both, and the line is not drawn.
  - **The fit point holds at 725**, the sum `sidebar-rail.test.ts` pins, which the renders' rail heights reproduce. The rail is unchanged: every item shows from a 725 window (§ Wave 29); below it the routes' band scrolls and the pinned foot stays whole.
  - From md up /balances scrolls its rows in their own box, so its end is reachable and the line keeps its place there.
- **The line (step 2, A3)**, one recipe at every site of this wave:
  - one centred line at 12 / 16 (the small role): «Конфіденційність» · «Умови» · `v` + the `package.json` version, printed as written;
  - the links in `LEGAL_LINKS` order, underlined at offset 2, `ink` on hover; the «·» separators 8 from each side; all in `muted`;
  - below md each link keeps its 44 hit area (`TAP_44`).
  - **The colour is `muted`, not the panel's `sb-label`.** The line stands on the bare page and the glow, where `sb-label` falls under WCAG 1.4.3's 4.5 : 1 and `muted` clears it, the token the glow's caps were set for (shell.md § Backdrop).
- **States.**
  - Signed in and the super-admin: drawn, at the end of the screen.
  - While `/me` is unanswered the screen draws nothing, and the line arrives with the screen's content: it never stands alone under the bar, and nothing moves when the answer lands.
  - Signed out, a screen behind the view draws nothing (`Loadable`), and no content ever arrives: the line stands alone at its top, in the title's place (the owner's ruling after review). /settings and the not-found screen draw signed out, and the line stands at their end, as signed in.
- **Copy.** None new: `privacy.link`, `terms.link` («Privacy», «Terms»), and the version.
- **Motion.** None new: the line enters and leaves with its screen (motion.md, E2).

### Rejected

- **Step 1.**
  - R1, two 44 glyph items stacked in the rail's foot: the fit point moves from 725 to 813, so the routes scroll on a 1536 × 864 screen's window; and a glyph shows no term.
  - R2, the two glyphs side by side in one 44 row: 769, still scrolling there, with targets narrower than the rail's items and no precedent.
  - R3, one item opening a popover with both links and the version (GitLab's Help, Grafana's Help node): the links two presses away, WP260's weaker app reading.
  - R4, the two items after a 28 × 1 rule at the end of the routes' band: below 818 they scroll out of view.
- **Step 2** (its A1–A3 are this wave's, not wave 21's).
  - A1, the panel's two lines at 11 / 14 in `muted`: it shrinks today's signed-out links and upper-cases the version through the caps label.
  - A2, today's signed-out line with the caps version under it: two lines in two sizes.
  - The panel's `sb-label` for any of it: under 4.5 : 1 on the bare page.

### Settled by research

- **A link on each page, under its word.** WP260 rev.01 ¶11: "A direct link to this privacy statement/ notice should be clearly visible on each page of this website under a commonly used term", and "Positioning or colour schemes that make a text or link less noticeable … are not considered easily accessible." Its app reading, "never more than "two taps away"", is the weaker one. Of the variants, only R5 puts the word itself on every screen.
- **A footer on every page.** The European Commission's component library: "The site footer component is present on every page", carrying "privacy and accessibility statements". GOV.UK Design System: "Use the footer at the bottom of every page of your service."
- **No rail gives the legal links glyphs of their own.** GitLab's sidebar puts "Privacy statement", "Terms and privacy" and its version behind one Help item (`super_sidebar/components/help_center.vue`); Grafana's Help node carries the version as its subtitle. Material's rail holds "Three to seven main destinations", and Apple's HIG asks to "Avoid putting critical information or actions at the bottom of a sidebar".
- **The version with the links, on one line.** Grafana's footer joins its links and its version in one list (`Footer.tsx`).
- **The version signed out** stands on #627's ruling: OWASP WSTG finds exposed version information "not necessarily in itself a vulnerability", Grafana and Jenkins show it, and the version is in the public bundle. Jira hides it from anonymous users, which #627 weighed.

### Implementation checks

- #627:
  - One component draws the line for every site of this wave: the signed-out shell, the collapsed shell and the 360 shell. It reads `LEGAL_LINKS` and `__APP_VERSION__`, as `PanelFoot` does.
  - Re-point `sidebar-rail.test.ts`'s "neither the capital nor the version": the rail still takes no version, and its 709 / 725 sums hold. Re-point `privacy-ways-in.test.tsx` and `terms-ways-in.test.tsx`'s "is not in the collapsed rail": the rail still has no link, and the screen at md+ collapsed does.
  - A render test: at md and up the line is drawn only while the rail is collapsed, after the screen's content; while `/me` is unanswered it is not drawn; signed out it stands at the top of a screen behind the view and at the end of /settings and the not-found screen.
  - The brief's other checks fall away with R5: no glyph joins `nav-glyphs.test.ts`'s import set, and no new fit point is pinned.
  - `muted` on every bare-page plane is already pinned (`glow.test.ts`); a test pins the line to `muted` and to the small role.
  - In the chrome-devtools MCP, at 1280 collapsed and expanded, both themes: the line at the end of /balances and /admin/archive with the rail collapsed, none with the panel open.
  - DECISIONS: *Two shells, one breakpoint* and *Legal documents*, whose "the collapsed rail has none" and Rejected "A footer on every route" are answered here; `navigation-map.md`'s rail and links-and-version rows.

## Wave 40: creating a passkey on /profile

Brief #459 (its amendment on the issue). The offer's «Більше не питати» box ([signed-out.md](signed-out.md#wave-40-a-box-that-stops-the-passkey-offer)) stops the offer for good, so the account needs a way to a passkey without it. The owner replaced a `/profile` switch with «Створити ключ доступу» on the «Вхід» card. Two steps settled it, drawn on the live card over the fake API. #908 builds it, after #565 (the shared re-authentication step) and #589 (the passkey-added email).

It overturns no signed line. It narrows wave 12's "No empty card carries an action" (empty-loading-error.md), which points here. It adds a header and an action to the «Ключі доступу» block. The passkey cards stay as wave 26 signed them, and so does the Google fact. The deletion card's accepted shift (§ Перенесено) extends to the block's outcome sentence, and that line points here.

### Renders

The «Вхід» card at 1280:
- dark, with no passkey;
- with one passkey while the OS sheet is open;
- a not-created sentence;
- a Google session;
- the card held while `/me/account` is out;
- light, both list states.

![The «Вхід» card at 1280: idle with no passkey, busy with one, the outcome, a Google session, held, and light](renders/w40f3.jpeg)

At 360, dark and light.

![The «Вхід» card at 360: dark and light, no passkey and one passkey busy, the outcome](renders/w40f4.jpeg)

The rounds: [step 4, the overturned switch](renders/w40s4.jpeg); [step 4 again, the button's place](renders/w40s5.jpeg); [step 5, the block with no passkey](renders/w40s6.jpeg).

### Signed

- **The card's rule.** Each sign-in method on «Вхід» is a block: its title, its items or its state, and its own action. #558's authenticator row and recovery codes take the same shape.
- **The header (step 5, E2).**
  - The «Ключі доступу» block opens in `SettingRow`'s shape: the title at 13 semibold, then «Вхід відбитком, обличчям або блокуванням екрана замість пароля.» / "Sign in with your fingerprint, face or screen lock instead of a password." at 12 / 16 in `muted`, 3 under it.
  - The passkey cards follow, 10 below.
  - There is no "none yet" line: with no passkey, the header and its action are the block. The note line keeps its other sentences, a failure and a Google session.
- **The button (step 4, H).** «Створити ключ доступу» / "Create a passkey", the offer's own label.
  - It stands at the header's right: `outline` at `md` (40 at r10, 44 at r11 below md) with FIDO's mark, 8 before the label, as on the offer.
  - When the row is too narrow, at 360 among others, it wraps under the header's text, as every `SettingRow`'s action does.
- **States.**
  - Pressed, the re-authentication step comes first (`Reauthentication.tsx`, not redrawn). The OS sheet cannot open from that first press: Safari before 17.4 keeps a press's gesture across one fetch, which Start spends (*Auth model*; `addPasskey`).
    - So for this host, a password or passkey proof lands on the step's confirmed state instead of acting at once. This is an exception to `/profile`'s "no second press" (`navigation-map.md`, interaction 5).
    - The confirmed state carries «Створити ключ доступу» as its action. That press runs Start and opens the sheet. The action goes busy, and a refusal is the step's own sentence under its row, inside the dialog. A created passkey closes the dialog, and the list lands.
  - #908 rules whether a proof still fresh skips the step. If it does, the card's button opens the sheet itself, and the busy and outcome states below are the card's, as drawn.
  - While the sheet is open from the card, the button is at its busy 70 % with the label unchanged.
  - Created: the new card lands in the list, and no sentence follows.
  - Not created or refused, from the card: the offer's sentence, 12 / 16 in `neg`, `role="alert"`, under the block, faded in over 200 ms.
  - A Google session draws no button. The list's note stands as today, naming the Google session, the reason the block can neither list nor create.
  - Held: the button is an `ink` 7 % block of its size, like `/profile`'s other held actions.
  - The list failed to read: the button stays, since creating needs no list, and the note says the list could not be read. An outcome sentence that follows stands under the note.
- **Nothing moves.** Measured at 1280 and 360: the button stands at the same height whether the card is held, the list is empty or holds a passkey, so a landing never moves it. Besides a landing list, only the outcome sentence grows the block, and it moves only the deletion card, as a landing list does.
- **Motion.** None new: the button's `transition-control` and the sentence's fade.
- **Tokens.** `ink`, `muted`, `neg`, `hairline`, the `glass-button` fill and its hover.

### Rejected

- **The switch, the first step 4** («Пропонувати ключ доступу під час входу» as a `SettingRow` with S2, S2 picked among S1–S3). The owner replaced it: the offer exists to get a passkey made, and the button makes one directly.
- **Step 4 again.**
  - U, under the list (Google Account, Bitwarden, Discourse): it moves with every landing, and sinks under a long list.
  - F, under the heading above the cards (FIDO's figure): a desktop row unlike every other `/profile` action.
- **Step 5.**
  - E1, today's «Ключів доступу ще немає.» alone: it says what is missing, not what the button gives.
  - E3, the helper and the note: two `muted` lines saying overlapping things.

### Settled by research

- **Creating a passkey belongs in the account area.** FIDO's required pattern: "Allow people to create, view, and manage passkeys in Account Settings". Google: "revisit and create a new passkey in the future, such as from the security settings". Kinde clears its permanent decline "by registering a passkey from the account portal".
- **In the list's header, secondary.** GitHub puts "Add a passkey" in its list's header and Stripe beside its Passkeys heading, both secondary. GOV.UK's summary card: "You can add card actions in the header".
- **The explanation, not a "none" line.** FIDO's figure, Bitwarden and Discourse show the explanation and the action. Carbon: "Empty states should replace the element that would ordinarily show". Wave 12's empty card (E2, no action) governs the data screens' cards, not a settings block.
- **«Створити ключ доступу».** 7 of 8 shipped Ukrainian strings use it (Chromium, Firefox, Google's own button, Microsoft's prompt), and Google and FIDO say "Create a passkey".
- **A bind takes re-authentication and a notice.** NIST SP 800-63B-4 § 4.1.2.1 asks for authentication "at either the maximum AAL currently available in the subscriber account or the maximum AAL at which the new authenticator will be used, whichever is lower", and that "the CSP SHALL notify the subscriber via a mechanism independent of the transaction". #565 and #589 carry them.

### Implementation checks

- #908:
  - `Passkeys` in `Profile.tsx` takes the header and the button; the note's "none" sentence (`profile.passkeys.none`) goes, and its failure and Google sentences stay.
  - The button hosts #565's step and then `addPasskey`; the list is read again after a creation.
  - `profile.test.tsx`:
    - the button creates and the list lands, for a user and for the super-admin;
    - a refusal shows the offer's sentence;
    - a Google session draws no button;
    - the held block's size matches the button;
    - with the list failed, the button stays.
  - `messages.ts` gains the header's helper in both languages; `messages.test.ts` holds the parity. The button reuses `auth.addPasskey.create` and its outcome sentences.
  - The re-authentication step hosts the creation with its own `ReauthLines` (`lead`, `confirmedLead`, `action`, `busy`, `failed`), which #908 writes in both languages: the `action` is «Створити ключ доступу», and the `failed` lines are the offer's sentences. For this host a proof stops on the confirmed state, and its press is the one that opens the OS sheet. *Auth model* records it, and `navigation-map.md` interaction 5 names the exception.
  - In the chrome-devtools MCP at 1280 and 360, both themes: the button does not move between held, empty and one passkey.
  - `navigation-map.md` § `/profile`, the Sign-in row and interactions 1 and 5 (the confirmed state this host stops on).

## Перенесено

Rules of the sign-in entry, the sign-out and /profile that no code, test or decision records.

- **Why the entry is «Увійти» and not «Вхід».** «Вхід» is a noun, where the «Вийти» it replaces in the slot is a verb.

The sign-out:

- **No confirmation before signing out.** NN/g: "Do not use confirmation dialogs for routine actions".
- **A failure of the shell's sign-out is a toast, never a sentence under the control.** The rail has no room for one, and one mechanism serves all three shells.
- **The failure toast leaves when it is closed or a retry succeeds,** not at the retry's press.
- **After a Stop the logout is not sent again.** The halt is the user's own act, and the page would leave against it.
- **No timer ends the busy state.** No clock knows whether a redirect is still loading.
- **Back to a restored page does not reload it.** The page restored holds no figures to clear.

/profile:

- **The deletion card's shift is accepted** when the passkey list lands above it: a press in it only opens the confirmation.
  - *Extended by wave 40: the passkey block's outcome sentence shifts it too ([Wave 40](#wave-40-creating-a-passkey-on-profile)).*
- **«Скопійовано» replaces «Копіювати» in place,** with no motion of its own: an exception to *Interaction rules*.
- **No fact names how the current session signed in.** Cognito's ID-token page says its `amr` claim is rolling out gradually and may not be available to a pool, so the page cannot rely on it. The one place the page names the method is the passkey card's note after a Google sign-in (*Auth model*).
- **No «Пошта підтверджена» fact.** OIDC makes `email_verified` optional, and the address is a label (*Auth model*).
