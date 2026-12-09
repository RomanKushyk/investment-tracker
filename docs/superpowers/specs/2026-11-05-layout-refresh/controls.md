# Interactive controls (wave 17)

Buttons, segmented toggles, selects and dropdowns, and switches, in the owner's order: "unify the families, then fit the glass, then the states". Today there are two segmented families (six copies of an `ink` track with a `card` thumb, and the sidebar's `accent` thumb), a switch with an `ink` on-fill, an outlined secondary button and solid popovers. Segmented toggles and switches could be fully reworked where best practice supports it. The result is one glass knob shared by the segmented control, the switch and the secondary button, glass popovers with a check, a two-tone focus ring and an `ink` overlay for hover.

It overturns the sidebar's `accent` segmented chip and the `ink` switch track, and it gives the secondary button of wave 8's held button set ([forms-and-dialogs.md](forms-and-dialogs.md#signed)) a glass surface.

## Renders

Every pick together on the signed glass (wave 15's light values included), at 1440 and 360, light and dark: Settings, /overview's period popover, the delete dialog, 360 Settings and the asset form, /seasonality, and the focus walk. No frame scrolls sideways. The 360 dialogs' button rows are drawn as the code has them; wave 16's W1 applies unchanged.

![The controls together: Settings, the period popover, the delete dialog, 360, /seasonality and the focus walk](renders/w17g.jpeg)

The selected segment's label, three ways, in light at 2×: T1 `accent`, T2 `accent-pressed` (signed), T3 `ink`.

![The selected label: T1, T2, T3, light, 2×](renders/w17g-text.png)

## Signed

- **The glass knob,** one object shared by the segmented control, the switch and the B4 button.
  - Sheen: white 62 % → transparent at 40 % (light); `ink` 6 % → transparent at 40 % (dark).
  - Fill: `card` 72 % in light, 82 % in dark (the button 92 %).
  - Edge: 1 px `ink` 6 %.
  - Bevel in light: `inset 1px 1px 0 #fff`, `inset -1px -1px 0` `ink` 16 %, and a `0 2px 6px` `ink` 12 % drop.
  - Bevel in dark: `inset 1px 1px 0` `ink` 12 %, `inset -1px -1px 0` `page` 60 %, and a `0 2px 6px` `page` 80 % drop.
    - *Overturned by wave 38: the edge, the bevels and the drop give way to a lit top edge and a soft drop in both themes ([Wave 38](#wave-38-the-disabled-filled-button-and-the-glass-knob)).*
  - The white is wave 15's `glass-rim` light value.
- **The segmented control (D2),** one shared component for Settings (theme, language, currency), the sidebar (theme, currency), Seasonality's axis, the Repairs source, PriceMode and the /yield «Окремо / Разом».
  - The well: `ink` 6 % in light or `page` 55 % in dark, a 1 px `ink` 8 % edge, and an inset shadow (`0 1px 2px` `ink` 14 % light; `0 1px 3px` `page` 90 % dark).
  - The selected segment: the glass knob tinted, `accent` 16 % light / 22 % dark mixed into `card` at 88 % / 92 %, with the sheen and bevel.
    - *Overturned by wave 38: the bevel gives way to the family's lit top edge and soft drop ([Wave 38](#wave-38-the-disabled-filled-button-and-the-glass-knob)).*
  - Its label is 700: `accent-pressed` in light, `accent` in dark (T2, picked at sign-off). Unselected labels are `muted` 600.
    - *Amended by #885: on the bare page, in the signed-out bar, an unselected label is `ink` 600 ([signed-out.md](signed-out.md#implementation-amendment-the-dissolved-bar-885)).*
  - The state cue is the raised tinted knob and its coloured bold label. The knob has no 3:1 boundary against the well, which falls short of the brief's WCAG 1.4.11 goal; the owner accepted that cost of D2.
  - Radii come from the shape system, the segment round(h × .26) and the track concentric: 28 → 7 / 12; the sidebar's 22 → 6 / 9; PriceMode's 16 → 4 / 7.
    - *Overturned by wave 26: PriceMode's segments are 24 px, so 24 → 6 / 9 ([open-values-shell-controls.md](open-values-shell-controls.md#signed)).*
  - Motion: the knob slides in 300 ms on `ease-soft`, with a press of .97.
  - Semantics: a radiogroup with arrow keys. PriceMode alone stays a single `aria-pressed` toggle, and gains `TAP_44`.
    - *Overturned by wave 26: PriceMode joins the radiogroup, with 24 px segments and no `TAP_44` ([open-values-shell-controls.md](open-values-shell-controls.md#signed)).*
- **The switch (S2 with D2's knob).**
  - 40 × 22 r6, padding 2, the knob 16 r4, travel 18.
  - On: an `accent` fill and edge, and a 10 px `accent` check in the knob.
  - Off: the well, a 1 px `field-border` edge and the inset shadow.
  - The knob is the glass knob tinted: `accent` 16 % light / 22 % dark mixed into `card`, at 94 %, with a `0 1px 4px` drop. The off knob takes the tint too.
    - *Overturned by wave 38: the knob takes the family's lit top edge and soft drop ([Wave 38](#wave-38-the-disabled-filled-button-and-the-glass-knob)).*
- **Buttons (B4).** The secondary (today's `outline`) becomes the glass knob at button scale with `ink` text. Held: the primary `accent` fill, ghost, `outlineDanger`, `danger`, the sizes (md 40 / r10, 44 / r11 below md) and wave 16's stacking. The hand-rolled buttons are each mapped against this set, or the reason is recorded: TransactionPanel's delete-confirm and cancel, QuoteRow's dashed pill, `GoogleButton`'s 1 px edge.
- **The popover (P2).** The Select list and the DatePicker take the dialogs' glass.
  - *Answered by wave 26: the popover keeps `card` 70 % / 80 %; the thicker fill is the dialogs' alone ([open-values-shell-controls.md](open-values-shell-controls.md#signed)).*
  - `card` 70 % light / 80 % dark, `blur(30px) saturate(180%)`.
  - The sheen and bevel as above, with a `0 8px 24px` drop.
  - The `field-border` edge, r14 for the select and r16 for the date picker.
  - The chosen item carries a 14 px `accent` check at the row's end. The highlight stays the `page` fill, and the chosen day keeps its `ink` cell.
    - *Overturned by the owner's ruling on #704: the highlighted row takes the `ink` 5 % veil, pointer and keyboard alike (`docs/DECISIONS.md` § Interaction rules).*
  - The trigger is wave 8's field (36 / r9, `page` fill).
- **Focus (F2).** On `:focus-visible`, a 2 px `accent` outline at offset 2, plus `0 0 0 2px` `card` appended to the control's own shadows, so the ring always has `card` inside it, even on an `accent` track or a `neg` fill. It appears at once: `outline-color` leaves the transition, which ends today's fade from `currentColor`. The `[data-filled-track]` `page`-ring override retires with the `ink` tracks. `docs/DECISIONS.md` gains a focus-ring entry, since it has none today.
- **Hover (H2).** Neutral controls (ghost, B4, unselected segments, list rows) take an `ink` 5 % overlay; the primary steps to `accent-hover`.
- **Disabled and busy.** Disabled is 50 % and busy 70 %, now also on the Select and the Switch.
  - *Overturned by wave 38 for the primary and the danger: disabled is the variant's own hue in `card` with a `muted` label ([Wave 38](#wave-38-the-disabled-filled-button-and-the-glass-knob)).*
- **Records superseded.** `appearance-language` and `settings` (the `panel` track), `parchment-sidebar` (the sidebar's `accent` chip), `switch-border` (the `ink` on-fill).
- **New copy.** None.

## Rejected

- **Round G, none picked** ("not good enough"; the next round should "belong to the glass"): G1, a raised neutral thumb on a recessed track; G2, an outlined group with a tonal selected segment and a check; G3, an `accent` thumb on a tinted track everywhere; G4, a Select in the Settings list and G1 elsewhere.
- **D1, a neutral glass knob:** no cue beyond the object.
- **D3, the neutral knob with the nav's 2 px `accent` indicator:** the bar's curved ends anti-alias, and it reads partly as an underline.
- **D4, a proud knob with a `field-border` ring:** it breaks the shape system's concentric rule by 3 px, and the sidebar row grows.
- **T1, `accent` for the selected label in light:** under AA for 12 px text on the tinted knob. **T3, `ink`:** the label loses its colour cue.
- **S1, the `accent` track alone:** on and off differ by colour and the knob's side only. **S3, today's `ink` track:** the heaviest mark on a card. **S4, the 52 × 32 M3 size:** each Settings row grows by 10 px.
- **B1, today's 1.5 px `ink` outline:** the darkest line on a glass card. **B2, tonal:** spends a little accent on every secondary. **B3, neutral filled:** flat beside the glass knobs.
- **P1, a solid card with the check:** the one solid floating surface among glass dialogs and toasts. **P3 and P4, a tonal chosen row:** two marks for one state.
- **F1, today's single ring:** on an `accent` or `neg` fill only the 2 px of backdrop separates ring from fill. **F3, 3 px:** heavy on small controls.
- **H1, opacity .85:** a fade reads as "less available", the opposite of a hover.

## Settled by research

- **Every segmented set is a radio group with arrow keys.** APG: "A radio group is a set of checkable buttons … where no more than one of the buttons can be checked at a time". Today's `aria-pressed` sets (Settings currency, sidebar currency, Seasonality) change.
- **A menu marks its selected item with a check** (Apple, Fluent, shadcn).
- **One accent-filled primary per view** (Carbon; Apple "one or two").
- **Controls on glass carry their own near-opaque fill; glass is not stacked on glass** (Apple Materials).
- **Every state reaches 3:1 and is never shown by colour alone** (WCAG 1.4.11; Apple), the goal D2's knob falls short of, as recorded above.
- **A button needs no boundary when it has visible text.** WCAG 1.4.11's Understanding: "This success criterion does not require that controls have a visual boundary indicating the hit area"; it calls delineating "a best practice". That allows B4.
- **The switch's accent track** follows M3 `SwitchTokens` (on track `Primary`), Fluent and shadcn; **its check** follows M3's optional handle icons and Apple ("Avoid relying solely on different colors to communicate state").
- **The glass popover** follows Apple ("Use the regular variant … such as alerts, sidebars, or popovers").
- **The two-tone ring** follows GOV.UK's two-tone focus, Fluent's paired strokes and WCAG 2.4.11's note on overlays and blur; WCAG 2.4.13 asks for "a solid 2 CSS pixel thick perimeter".
- **The hover overlay** is the sidebar's own `sb-item-hover-bg` (`ink` 5 %).

## Implementation checks

- `filled-track.test.ts` (`bg-ink` ⇔ `data-filled-track`) retires.
- `floating-edges.test.ts` holds: the popover keeps `field-border`.
- New tests: radiogroup roles and arrow keys on every set; the Select's check on the chosen item; disabled on the Select and the Switch.
- The check on the tinted switch knob was not checked for contrast.
- A merged drawing is immutable, so the supersessions above are recorded in `docs/DECISIONS.md`.

## Wave 28: the scroll surface

Brief #526. The owner's look: a filled rail running the full length, and a filled thumb twice the rail's width laid over it, centred on its axis. Neither has a border, nothing behind them is filled, and the rail's radius is a quarter of its width. Five steps settled the rest, with every bar on the live app restyled in place over the shipped fake API and seed. Each step took one round, except step 3, which took three: the owner asked for a glass thumb after round 1, then for the colour schema of Settings' language switch after round 2.

It overturns today's rail (`2+2+4+2+2` with a `panel-border` stroke, thumb r1, rail r5) and the overlay thumb in [rail-and-account-foot.md](rail-and-account-foot.md#signed), which points here. It holds the rail's inset from a rounded corner and the § Перенесено rules below, the gutter on the root and the reserve-versus-`overlay` rule.

### Renders

![The ledger's box at 1280, light and dark, at rest, hovered and dragged, at size and at 6×](renders/w28f1.jpeg)

![The drawer's nav at a true 360, light and dark, at rest, hovered and dragged](renders/w28f2.jpeg)

![Both axes and the Corner at 820, the collapsed rail and the top dialog, light and dark](renders/w28f3.jpeg)

![The native bar in Chrome, and forced colours on the Scroller and the window](renders/w28f4.jpeg)

The rounds: [step 1, the thumb's width](renders/w28s1.jpeg); [step 2, its radius](renders/w28s2.jpeg); step 3, the colours, in [round 1](renders/w28s3a.jpeg), [round 2, a glass thumb](renders/w28s3b.jpeg) and [round 3, the language switch's colours](renders/w28s3c.jpeg); [step 4, the native bar](renders/w28s4.jpeg); [step 5, forced colours](renders/w28s5.jpeg).

### Signed

- **Geometry (steps 1 and 2).**
  - The thumb is 8 wide, r2: *Shape system*'s `round(8 × 0.26)`, which the owner's quarter ratio also gives.
    - *Overturned by the owner on #527: the thumb is 6 wide, r2 by *Shape system*’s `round(6 × 0.26)` ([The thumb at 6](#the-thumb-at-6-the-owners-ruling-on-527)).*
  - The rail is 4 wide (half the thumb), r1 (a quarter of the rail), centred on the thumb's axis.
    - *Overturned by the owner on #527: the rail is 3 wide, half the thumb, and keeps r1 ([The thumb at 6](#the-thumb-at-6-the-owners-ruling-on-527)).*
  - The Scrollbar box is the thumb's width with no padding, so the thumb runs the rail's full length. The rail is a pseudo-element or an absolutely positioned layer inside it, never in the flow, where it would push the thumb.
  - The margin stays 8 on all four sides, `overlay`'s 2. The reserve is `2 × 8 + 8 − 4 = 20`, the 4 being the ring allowance.
    - *Overturned by the owner on #527: the reserve is `2 × 8 + 6 − 4 = 18` ([The thumb at 6](#the-thumb-at-6-the-owners-ruling-on-527)).*
  - The hit area is the Scrollbar box, so it narrows from today's 12 to 8. A reserving bar keeps 8 on either side, the band WCAG 2.5.8's spacing rule asks of a modified bar. `overlay`'s 2 px margin falls short of that band, as it does today.
    - *Overturned by the owner on #527: the hit area is 6 ([The thumb at 6](#the-thumb-at-6-the-owners-ruling-on-527)).*
  - The horizontal bar is the same construction turned. The `Corner` is 8 × 8 and unfilled.
    - *Overturned by the owner on #527: the `Corner` is 6 × 6 ([The thumb at 6](#the-thumb-at-6-the-owners-ruling-on-527)).*
- **The thumb (step 3, round 3, F3).**
  - Fill `accent`; hovered `accent-hover`; dragged `accent-pressed`. It is the accent the language switch's knob is tinted with, as the toggle switch's on track fills with it, stepping as the primary does.
  - The glass knob's finish: `glass-knob-sheen` to transparent at 40 % across the thumb's short side (from the left on a vertical bar, from the top on a horizontal one), the `ink` 6 % inset ring, the bevel (`glass-bevel-top`, `glass-bevel-bottom`) and `shadow-glass-knob`.
    - *Overturned by wave 38: the ring, the bevel and the drop give way to one lit edge along the long side ([The thumb follows the knob](#the-thumb-follows-the-knob-888)).*
- **The rail.** `glass-well`: its fill, its `ink` 8 % inset ring and `shadow-glass-well`.
  - *Overturned by the owner on #527: the rail keeps the fill and the ring, without `shadow-glass-well` ([The thumb at 6](#the-thumb-at-6-the-owners-ruling-on-527)).*
- **No border.** The rail, the thumb and the Scrollbar take `border-width` 0, and the Scrollbar no background. The glass's 1 px inset edges are drawn by `box-shadow`, so the thumb and the rail carry the knob's and the well's edges.
- **Contrast.**
  - At rest the thumb's body holds 3 : 1 against its rail and against the card in both themes. Hovered it holds more. Dragged it holds more in light and less in dark, where `accent-pressed` is the darker step, but still above 3 : 1.
  - RECORDED SHORTFALL: in light the thumb's lit edge, the white bevel and the start of the sheen, falls under 3 : 1 against the card for its first 2 px. The body clears it.
    - *Amended by wave 38: the white bevel is now one lit line on the long side; the shortfall holds ([The thumb follows the knob](#the-thumb-follows-the-knob-888)).*
  - The rail is decorative and falls under 3 : 1 against glass, so on a card it reads as a faint groove.
  - The readings are on the review page, for #527's tests to pin.
- **Motion.** The colour changes at `transition-control-colors` 200 ms, instantly under reduced motion. Nothing changes width on hover.
- **The native bar (step 4, G3).**
  - `::-webkit-scrollbar` draws the same bar: 12 px; the track takes a 4 px transparent border, `background-clip: padding-box` and radius 5, which leaves a 4 px r1 rail.
    - *Overturned by the owner on #527: the track takes a 4.5 px border and radius 5.5 ([The thumb at 6](#the-thumb-at-6-the-owners-ruling-on-527)).*
  - The thumb takes a 2 px transparent border and radius 4, which leaves 8 px r2, with the finish's bevel, ring and sheen. The knob's outer drop is left out, as the platform clips the bar to its box.
    - *Overturned by the owner on #527: the thumb takes a 3 px border and radius 5 ([The thumb at 6](#the-thumb-at-6-the-owners-ruling-on-527)).*
    - *Overturned by wave 38: the bevel and the ring give way to one lit edge along the long side ([The thumb follows the knob](#the-thumb-follows-the-knob-888)).*
  - The track and the thumb both take `background-clip: padding-box`. `:hover` sets only `background-color` to `accent-hover` and `:active` to `accent-pressed`, so the clip holds; the `background` shorthand would reset it.
  - The sheen follows the orientation through `::-webkit-scrollbar-thumb:vertical` and `:horizontal`.
  - The standard pair, `scrollbar-width: thin` and `scrollbar-color: accent transparent`, applies only under `@supports not selector(::-webkit-scrollbar)`.
- **Forced colours (step 5, H1).**
  - Under `forced-colors: active` the thumb is `CanvasText` and the rail `GrayText`.
  - The webkit rules sit inside `@media not (forced-colors: active)`, so the platform draws its own forced bar there.

### Rejected

- **Step 1.** A thumb of 4: its visible thumb is no wider than today's, and its 2 px rail is lost on glass. A thumb of 12: three times today's, and a fifth of the 64 px rail's column.
- **Step 2.** r1, the rail's radius repeated: the ends read square at size. r4, a capsule: it overturns *Shape system*'s "nothing is a capsule".
- **Step 3, round 1.**
  - A, today's tokens: on the new filled rail the resting `faint` thumb all but vanishes against `panel-border` in light.
  - B, a `muted` thumb, `ink` on hover, on `panel-border`: plain where the owner asked for glass.
  - C, an `ink` thumb on `faint`: the heaviest mark on the page.
  - D, `ink` at 12 / 40 / 60 / 70 %: the translucent thumb shows the rail through it.
- **Step 3, round 2.**
  - The glass knob as it ships (E1, E3 without rings) and the tinted knob (E2) vanish on a glass card. The knob reads in a segmented control because it sits in a darker well, while this thumb's sides lie on the card.
  - The knob's finish on `muted` (E4), and at 88 % in the well (E5): neutral where the owner asked for the language switch's colours.
- **Step 3, round 3.**
  - F1, the switch's own tinted knob in its well: as faint as that knob, with no word to carry it.
  - F2, the selected word's `segment-label`: in light it is already the darkest step, so its hover veil barely moves it.
- **Step 4.**
  - Today's pair: grey beside copper Scroller thumbs, with a webkit block that never paints in Chrome.
  - The standard pair alone, on a clear or a `glass-well` track: no rail half the thumb's width, and Chrome's thin thumb is fully round.
- **Step 5.**
  - No rule: the bar is forced to `Canvas` and disappears.
  - `ButtonText` on `ButtonBorder`: the two are one colour in both palettes.
  - The thumb only: High Contrast loses the rail.

### Settled by research

- **A thumb wider than its track.** Android's Holo fast scroller is built this way. `FastScroller.java` centres the track on the thumb, `(thumb.getWidth() - trackWidth) / 2`: a 6 dp thumb on a 1 dp line. WinUI, VS Code, Radix Themes, Mantine, shadcn/ui, IntelliJ and libadwaita keep the thumb inside its track.
- **The width.** Shipped bars sit at 6–8: the Radix demo 6, shadcn/ui about 7, libadwaita's `$_slider_width: 8px`, Material 8. WCAG 2.2's Understanding 2.5.8: "If a scrollbar's dimensions have been modified by the author then there must be a passing amount of spacing between the scrollbar and the content of the page."
- **Contrast.** Understanding 1.4.11 asks 3 : 1 of "visual information required to identify a state, such as the check in a checkbox or the thumb of a slider". Its user-agent exception covers only a component "not modified by the author", which a restyled bar is. Adrian Roselli reads thumb, track and page as adjacent, needing "at least a 3:1 contrast ratio with each other".
- **The native bar.** MDN `::-webkit-scrollbar`: a non-`auto` `scrollbar-color` or `scrollbar-width` "will override ::-webkit-scrollbar-* styling". Reproduced in the shipped Chrome: under today's `thin` on `*` the webkit rules never apply, and they apply once both properties are `auto`. Firefox has only the standard pair. Safari added `scrollbar-color` in 26.2.
- **Forced colours.** CSS Color Adjust 1 forces `background-color` "using CanvasText as the opposite of Canvas", but "its alpha channel is taken from the original background-color value", and leaves author system colours alone. No library checked (Radix Themes, OverlayScrollbars, SimpleBar, Fluent UI) ships a rule for its custom bar.
- **Radix.** The installed `react-scroll-area` 1.2.18 captures the pointer on the Scrollbar, and the thumb is its child, so the bar's hit area is the Scrollbar box. It floors the thumb's length at 18.

### Implementation checks

- #527:
  - One source of the thumb's width, the rail and its radius derived from it, pinned by a test. The rail is a centred layer inside a thumb-wide Scrollbar, never a Scrollbar narrower than the thumb, which would shrink the hit area further.
    - *Overturned by the owner on #527: the rail’s width derives from the thumb’s, and its radius is a fixed 1 ([The thumb at 6](#the-thumb-at-6-the-owners-ruling-on-527)).*
  - Rail, thumb and Scrollbar at `border-width` 0, and the Scrollbar unfilled, in both orientations.
  - The sheen's direction follows the orientation.
  - `Scroller.tsx`'s header and `field-border.test.ts`'s `faint` pin lose the resting-thumb argument: the thumb is `accent` now, and `faint` no longer paints it.
  - *Scrolling* in `docs/DECISIONS.md` is rewritten to this construction, the 20 reserve included.
    - *Overturned by the owner on #527: the reserve is 18 ([The thumb at 6](#the-thumb-at-6-the-owners-ruling-on-527)).*
  - Contrast pinned: the thumb body's 3 : 1 against the rail and the card at rest, in both themes, and the light edge's shortfall recorded beside it.
  - The forced-colours block and the `@media not (forced-colors: active)` guard on the webkit rules.
- The Select's list draws no bar. Radix injects `scrollbar-width: none` and `::-webkit-scrollbar { display: none }` on its viewport, unlayered, so they outrank the app's base-layer rules, and step 4's native bar never reaches it. Measured in the shipped Chrome: the list's viewport scrolls and computes `scrollbar-width: none`.
  - *Overturned by #901: the list scrolls through `Scroller` ([Implementation amendment](#implementation-amendment-the-selects-list-through-scroller-901)).*

### The thumb at 6: the owner's ruling on #527

While #527 built the section above, the owner asked for a thumb 6 wide. The values follow from it, except where the owner ruled; there are no new renders.

- **The thumb** is 6 wide, r2 by *Shape system*'s `round(6 × 0.26)`. Its fill, finish, motion and forced colours are as signed above.
- **The rail** is 3 wide, half the thumb, and keeps r1. The owner's ruling keeps r1 over the quarter ratio's 0.75.
  - Its colours are the segmented well's edge and body: the `glass-well` fill and its `ink` 8 % ring, without `shadow-glass-well`. That shadow is sized for a 28 px well, and its blur fills a 3 px rail, which then reads as the ring's grey.
    - *Overturned in dark by the owner: see The rail's edge in dark, below.*
- **Centred on the true axis.** A 3 px rail in a 6 px thumb has its edges on half pixels.
  - The owner ruled to centre it at the cost of soft edges below DPR 2. The other option was a whole-pixel rail half a pixel off the axis, as Android's `FastScroller` floors `(thumb.getWidth() - trackWidth) / 2`.
- **The box.** The Scrollbar is 6 wide and the hit area 6. The margin stays 8, `overlay`'s 2, and the reserve is `2 × 8 + 6 − 4 = 18`. The `Corner` is 6 × 6.
  - RECORDED SHORTFALL: WCAG 2.5.8's spacing. A reserving bar's 24 px circle, centred 11 from the edge, reaches 23, and the content begins at 22, so it overlaps a row by 1 px. The 8 px thumb met the band exactly; the 6 px ruling gives that pixel up.
- **The native bar** keeps its 12 px box.
  - The track takes a 4.5 px transparent border and radius 5.5, which leaves a 3 px r1 rail. The thumb takes a 3 px border and radius 5, which leaves 6 px r2.
  - CSS Values 4 floors a border width over one device pixel "down to the nearest integer number of device pixels", so below DPR 2 the page's own rail draws 4.
- **The rail's edge in dark (the owner's ruling).** The edge is its own token, `scroll-rail-edge`: the well's `ink` 8 % ring in light, `ink` 16 % in dark, where a hairline on a dark plane reads weaker. Apple's separator colour likewise roughly doubles its alpha in dark, rgba(60, 60, 67, 0.29) to rgba(84, 84, 88, 0.6) ([WebKit's system-colour listing](https://webkit.googlesource.com/WebKit/+/master/LayoutTests/fast/css/apple-system-control-colors-expected.txt)). The segmented well keeps its 8 % in both themes.
- **Overturned above:** the thumb's width, the rail's width, radius and inset shadow, the reserve, the hit area, the `Corner`, the native borders and radii, and the implementation check's derived radius. Each of those lines points here.

### Implementation amendment: the Select's list through Scroller (#901)

The Select's long list scrolled on Radix's own viewport and drew no bar, which the *Implementation checks* above recorded as the one exception to *Scrolling*. It is no exception now, and draws nothing new: the rail, thumb and margins are `Scroller`'s.

- The scrolling list is a `Scroller` whose viewport is Radix's, composed as Radix's "With custom scrollbar" does: `Select.Viewport asChild` around the Scroll Area's viewport.
- It takes no `radius`, so the rows' 5 px inset holds and the 18 gutter is reserved on the bar's side while a bar shows, as on the DatePicker's sheet.
- The viewport takes no tab stop: its rows are the focus targets, and Radix's viewport is `role="presentation"`, which axe refuses a focusable element.
- A short Select keeps Radix's own viewport.

## Wave 38: the disabled filled button and the glass knob

#113. A disabled primary or danger was the whole button at 50 %, which since #95 puts a near-white label on a pale bronze: legible in neither theme, and in dark under APCA's floor for disabled text. The owner's rulings before the rounds: the label reads at least 3.11 : 1 and |Lc| 30 against its own fill, in both themes, on every plane; the rule covers every filled variant; busy holds at 70 %. During round 3 the owner added a fifth step, the secondary knob in light, which read with an odd outline and not as glass; at the first sign-off, a sixth, the same knob in dark, which showed an underline and part of a broken outline.

It overturns line 53's 50 % for the filled variants, and the glass knob's edge and drop in both themes for the whole knob family (§ Signed, the glass knob).

### Renders

At 1440 and 360, light and dark, on the seed: /allocation in edit mode with nothing changed (the disabled Save beside the ghost Cancel and the sidebar's selected segments), Settings' clear-all confirm before anything is typed (the disabled danger), /settings in both themes (the button knobs, the switches, the theme segment), and /allocation in English.

![/allocation, nothing changed, 1440, light](renders/w38f-alloc-1440-light.jpeg)

![/allocation, nothing changed, 1440, dark](renders/w38f-alloc-1440-dark.jpeg)

![/allocation, nothing changed, 360, light and dark](renders/w38f-alloc-360-light.jpeg) ![](renders/w38f-alloc-360-dark.jpeg)

![Settings' clear-all confirm before anything is typed, 1440, light](renders/w38f-clearall-1440-light.jpeg)

![Settings' clear-all confirm before anything is typed, 1440, dark](renders/w38f-clearall-1440-dark.jpeg)

![/settings: the button knobs, the switches and the theme segment, 1440, light](renders/w38f-settings-1440-light.jpeg)

![/settings: the button knobs, the switches and the theme segment, 1440, dark](renders/w38f-settings-1440-dark.jpeg)

![/allocation in English, 1440, light](renders/w38f-alloc-1440-light-en.jpeg)

Every round's variants, side by side on the page, a glass card and a glass dialog, stay on the review page.

### Signed

- **The disabled filled button (C, L1, E1).**
  - Fill: the variant's own hue mixed 26 % into `card`, opaque: `accent` for the primary, `neg` for the danger.
  - Label: `muted`, at the variant's weight.
  - No edge and no shadow; the base ring stays transparent. Opacity 1: nothing composites with the plane behind, so the pair reads the same on the page, a glass card and a glass dialog.
  - The label stays at or above 3.11 : 1 and |Lc| 30 against its fill in both themes, and under the enabled pair.
  - Busy holds at 70 % of the enabled button: it keeps its full hue and, in light, a light label, where disabled turns to a dark label on a pale fill, so the two never read alike.
  - Disabled and enabled change by colour alone, riding `transition-control`.
  - Outline and ghost keep `gated` at 50 %.
- **The knob's edge and drop (K1 in light, D1 in dark), for the whole family:** the button knob, the selected segment's knob, the switch's knob and the toast's action knob.
  - The fill and the sheen are held, in both themes.
  - The 1 px `ink` 6 % ring, both diagonal bevels and `shadow-glass-knob`'s single drop leave both themes.
  - Light: `inset 0 1px 0` `glass-rim` (the lit top edge), `0 1px 2px` `ink` 6 % and `0 4px 14px` `ink` 8 %.
  - Dark: `inset 0 1px 0` `ink` 12 % (`glass-bevel-top`), `0 1px 2px` `page` 60 % and `0 4px 14px` `page` 70 %.
  - One object in both themes: a lit top edge and a soft drop. A focusable knob appends the focus halo as before.

### Rejected

- **Step 1, the family.**
  - **A, the segmented well:** in dark its fill all but matches the enabled knob's, so a disabled Save and «Назад» differ only by their labels; primary and danger look the same.
  - **B, an `ink` 6 % veil:** primary and danger look the same, and with `muted` its light label is as strong as the enabled primary's.
  - **D, the fill alone at 30 %:** translucent, so its reading moves with the plane behind it and a guard pins one plane at a time.
- **Step 2, the label.**
  - **L2, `muted` softened toward its fill:** a thin margin over the floor in dark, and a new token per variant.
  - **L3, `muted` tinted with its own hue:** no outside precedent, and a coloured label on a tint is the selected segment's grammar.
  - Ruled out before rendering: `accent-pressed` (the selected segment's label on the same tint), `field-border` (under the floor in dark), `ink` 70 % (as strong as enabled).
- **Step 3, the edge.** An own-hue hairline, the well's `ink` 8 % hairline, the well's inset shadow: each adds a mark to a control that does nothing yet, where the field draws none. The dashed edge left with A and B.
- **Step 5, the knob in light.**
  - **K0, as signed:** the white top-left line is lost on a near-white fill, so the ring, the bottom-right bevel and the drop read as a drawn outline.
  - **K2, one hairline darker at the foot (WinUI):** still a drawn edge.
  - **K3, a soft bevel (Radix classic):** heavier than everything around it.
  - **K4, no edge and an elevated shadow (Material 3):** reads as a material card, not glass.
- **Step 6, the knob in dark.**
  - **D0, as signed:** a light line on the top and left and a dark one lost on the bottom and right read as a broken outline with an underline.
  - **D2, one even hairline (WinUI dark):** the clearest boundary, but a drawn outline, which light gave up in step 5.
  - **D3, no edge:** the knob nearly disappears into a dark card, its fill being `card` at 92 %.

### Settled by research

- **Disabled is exempt from contrast, and readable anyway.** WCAG 2.2's Understanding 1.4.3: inactive components "are not required to meet contrast requirements". NN/g: "you still want people to be able to read them". APCA sets Lc 30 for "placeholder text and disabled element text".
- **The field draws a disabled label well under 3 : 1** (M3, Carbon, Fluent, Polaris, GOV.UK's 50 %); this app reads higher by the owner's ruling.
- **A pale own hue for a disabled primary** follows Primer (`button-primary-bgColor-disabled`) and Polaris; neutral grey is M3's, Carbon's and Fluent's.
- **No border and no shadow on a disabled button:** Primer, Polaris and Carbon set `box-shadow: none`; Fluent's primary border goes transparent.
- **Glass in light gets its depth from shadow, its edge from light.** Apple, WWDC25 "Meet Liquid Glass": "Shadows also play an important role in helping elements feel grounded and defined"; a contrasting border appears only under Increase Contrast.

### Implementation checks

- `disabledTone: 'gated'` stops fading the primary and the danger; their disabled fill and label are the tokens above, and `busy` keeps 70 %.
- A guard through `src/__fixtures__/palette.ts` pins each pair's reading, the floor (3.11 : 1, |Lc| 30) and the ceiling (under the enabled pair), and fails on the 50 % fade.
- Outline and ghost keep `disabled:opacity-50`; `button-variants.test.ts`'s `aria-disabled` rule holds.
- The knob family's edge and drop are one declaration per theme, shared by `glass-button`, `glass-knob`, `glass-knob-tint` and `switch-knob`. The bevel tokens stay: the glass material reads them.
- The scroll thumb follows the knob family, by the owner's ruling at #113's planning. It is rendered before its code.
- #113 builds the disabled filled button; the knob's edge and drop, with the scroll thumb, are built by an issue of their own.

### The thumb follows the knob: #888

The owner ruled at #113's planning that the scroll thumb follows the knob family, rendered before its code. One round on /transactions' ledger box, at 1440 in both themes, settled how a lit edge and a drop translate to a 6 px bar.

![The ledger box's thumb, 2×, light](renders/w38t-light.png) ![The ledger box's thumb, 2×, dark](renders/w38t-dark.png)

#### Signed

- **T2.** The ring and both diagonal bevels leave the thumb; a 1 px lit edge, `glass-bevel-top`, runs along its long side, turned with the sheen: `inset 1px 0 0` on a vertical bar, `inset 0 1px 0` on a horizontal one. No drop.
- The `Scroller`'s thumb and the native `::-webkit-scrollbar-thumb` take the same edge. Fill, sheen, width and radius are wave 28's.

#### Rejected

- **T1, the lit edge with the knob's two-layer drop:** the wide layer blurs past twice the thumb's width, a smudge around the rail.
- **T3, the lit edge with only the drop's near layer:** a shadow no platform draws on a thumb, for a separation the thumb's fill already gives.

#### Settled by research

- **No platform draws a shadow or a highlight on a scroll thumb:** Chromium's Mac and Fluent thumbs are one rounded fill; WinUI's thumb stroke is transparent and its ScrollBar resources name no shadow; Chromium Aura, Android and Flutter draw none; GNOME's overlay bar sets `box-shadow: none`. Where a thumb has an edge, it is a 1 px contrast ring (Apple's default knob, "a dark knob with a light border"). The lit edge is the family's own cue, kept by the owner's ruling.

## Перенесено

Rules of the scroll surface that no code, test or decision records.

- **The rail's inset from a rounded corner is the exception to concentric nesting:** never `R − r` or `R − 2r`, because concentricity is invisible on a shape this thin and a bar that leaves its edge by that much reads as floating in the gutter.
- **The Select's list is the one exception to *Scrolling*:** Radix owns its viewport and will not nest a ScrollArea, so it keeps the platform's bar, dressed from the page's tokens.
  - *Corrected by wave 28: the list draws no bar at all, because Radix hides it ([Wave 28](#wave-28-the-scroll-surface), Implementation checks).*
  - *Overturned by #901: the list scrolls through `Scroller` ([Implementation amendment](#implementation-amendment-the-selects-list-through-scroller-901)).*
- **Nothing in a `Scroller`'s viewport sizes against its height:** Radix wraps the content in an auto-height `display: table` box, so `min-h-full` resolves against nothing and `mt-auto` gets no free space.
