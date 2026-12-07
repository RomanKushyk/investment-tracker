# Privacy and Terms (wave 13)

/privacy and /terms share one frame for every reader: the signed-out shell's wide card (680, about 80 characters a line, WCAG 1.4.8). Wave 9 already signed that shell (glow, glass card, glass bar), so the pages inherit it. Two parts of the document were still solid-card: «Зміст», an inline list, and Privacy §8's storage list, one `panel` box, the fill wave 12 found all but vanishes on dark glass. This wave settles both.

*Overturned for the bar by #885: the shell's bar is dissolved into the page ([signed-out.md](signed-out.md#implementation-amendment-the-dissolved-bar-885)).*

## Renders

The live pages in wave 9's frame, signed out; the page is the same signed in. Nothing scrolls sideways in any frame.

![/privacy, 1440: the top and §8, dark and light](renders/w13f-privacy-1440.jpeg)

![/privacy, 360: the top and §8, dark and light](renders/w13f-privacy-360.jpeg)

![/terms, 1440: the top and the foot with the links, dark and light](renders/w13f-terms-1440.jpeg)

![/terms, 360: the top and the foot, dark and light](renders/w13f-terms-360.jpeg)

## Signed

- **Frame.** Wave 9's, unchanged: the glow, the glass bar (57, hairline foot) and the glass card. Held from the record:
  - 680 at md and up (about 80 characters, WCAG 1.4.8) and 336 at 360, r24, padding 28 / 22, top-anchored 64 / 16;
  - the order: «До Quirenote», the title, «Останнє оновлення», the intro, «Зміст», the numbered sections;
  - the type, the 16 px landing, and the links under the card.
  - *Overturned for the bar by #885: it is dissolved into the page, 56 with no hairline ([signed-out.md](signed-out.md#implementation-amendment-the-dissolved-bar-885)).*
- **«Зміст» (T2).** The inline numbered list stays where the record has it.
  - At md and up: once that list has scrolled out of view, a «↑ Зміст» link pins to the window's foot, 24 up, in the margin left of the card, with its right edge 16 off it. It is wave-4 glass at r9 (round(34 × 0.26)), padding 8 / 12, a 14 px arrow-up glyph and «Зміст» 13 / 600 in `ink`. It jumps to the list smoothly, and instantly under reduced motion.
    - *Refined for the md band by [The md band](#the-md-band): the card narrows so the margin always holds the link.*
    - *Overturned by wave 37: an arrow only, with a tooltip, in the window's lower-right corner, shown by position ([Wave 37](#wave-37-the-way-home-and-the-contents-arrow)).*
  - Below md: each section closes with a static «↑ Зміст»: 12 / 18 `muted`, underlined, a 12 px glyph, 12 above, with a 44 hit area.
    - *Overturned by wave 18: 12 px text takes the small role, 12 / 16 ([type.md](type.md#signed)).*
    - *Overturned by wave 37: the per-section links go, and one arrow pins at the top slot's right end ([Wave 37](#wave-37-the-way-home-and-the-contents-arrow)).*
  - Its copy reuses `privacy.contents`; the glyph is aria-hidden.
- **Storage list (K2).** Privacy §8, «Cookie та сховище браузера», as wave 6's records. Each row is padded 10 / 12 at r11, with even rows on `ink` 3 %, pulled 12 into the card's padding so the text keeps the column's edge.
  - The name is 12 / 18 semibold in `ink`; the use and the duration are 12 / 18 in `muted`, sharing one line.
    - *Overturned by wave 18: 12 px text takes the small role, 12 / 16 ([type.md](type.md#signed)).*
  - No box and no hairlines. It is stacked at every width, as the record rules.
  - Held from the record: every entry and its words, the names being the code's own, and nothing scrolling sideways at 360.
- **Contrast.** The zebra is decorative.
- **New copy:** none.

## The md band

The signed frame draws 1440, where the margin left of the 680 card is wide enough for the pinned link. From md (768) up to where it stops being wide enough, it is not, and the owner ruled what the link does there.

- **The card narrows.** From md up, the legal card is `min(680, the window's width − 2R)`, where R is the widest pinned link, the English «↑ Contents», rounded up to a whole pixel, plus 16 from the card and 16 to the window's edge. The link therefore stands in the margin with its right edge 16 off the card, never over it, at every width from md up, and md stays the only breakpoint. The card's width and the link's place read one number.
  - *Amended by wave 37: R is the arrow's 24 from the window, its 36 and 16 to the card, 76 in all; the arrow stands at the window's edge, not the card's ([Wave 37](#wave-37-the-way-home-and-the-contents-arrow)).*
- **Below md** nothing changes: no pinned link, the card is the signed 336 at 360.
  - *Overturned by wave 37: below md one arrow pins at the top slot's right end ([Wave 37](#wave-37-the-way-home-and-the-contents-arrow)).*
- **Rejected, A:** hold the link 16 off the window's edge and let it lie over the card's padding below the fit width. It is a translucent box over text at the window's foot (WCAG 2.2 Understanding 2.4.11, NN/g on sticky headers).
- **Rejected, B:** show the pinned link only where it fits and the per-section links below that width. It makes a second breakpoint, and NN/g found repeated per-section back links ignored.
- **Settled by research.** USWDS in-page navigation sets the main landmark's maximum width so that the navigation fits; GOV.UK's split pane reserves a fixed width for its back-to-top; WCAG 2.2 Understanding Reflow takes adjusting or relocating content as no loss of information or function.

## Rejected

- **T1, the inline list only (today):** nothing follows the reader down the page, so from §7 the way back to «Зміст» is a long scroll.
- **T3, a sticky rail beside the card** (USWDS in-page navigation, the current section marked): it needs the margin and fits only on wide windows, it repeats the inline list, and it needs a scroll-spy, which the page has none of today.
- **K1, the `panel` box (today)** (r16, rows split by hairlines): `panel` all but vanishes on dark glass, the fill wave 12 replaced, and the hairline rules are wave 6's retired row lines.
- **K3, a table at md and up** («Назва · Призначення · Строк» on wave 6's 7 % band, falling back to K2 at 360): new copy (three column heads), it overturns "stacked at every width" at md and up, and two-part names wrap in the 36 % column.

## Settled by research

- **The contents stay near the top, in the body.** NN/g: "Tables of contents are almost always found near the top of the page"; in the body they are "nonsticky", in a side rail sticky.
- **The way back is a small pinned link.** GOV.UK keeps its contents list in the column and pins only a small "↑ Contents" link at the window's foot on desktop (contents_list_with_body, the back-to-contents link). NN/g on back-to-top links.
- **Each storage entry is a name, what it does and how long it lasts.** GOV.UK Cookies page: "List the cookies individually… the cookie name… what the cookie does… when the cookie will expire".
- **The zebra rows** reuse wave 6's R2 records and the record's stacked rows.

## Implementation checks

- `privacy-ways-in.test.tsx` and `terms-ways-in.test.tsx` collect every `a[href^="#"]` and expect exactly the section ids in order. Two fixes work: point the «↑ Зміст» links at the list (an id such as `#contents`, outside that count), or narrow both queries to the nav.
- The byte-identical signed-in and signed-out check holds.

## Not drawn

- Not redrawn: Butterick advises against monospace for body prose. The house rules JetBrains Mono for body text, and that holds.
- Not redrawn: #575 (the deletion route in the copy) is still open, and is copy, not layout.

## Wave 37: the way home and the contents arrow

Brief #878 (on the issue). Once a reader had scrolled /privacy or /terms, nothing led home: the bar's lockup was no link, and since #885 the bar scrolls away with «До Quirenote». The owner also redrew the «↑ Зміст» after #739: an arrow only, and below md one pinned arrow in place of a link per section. Five steps settled both, drawn on the live pages. The owner's ruling at step 2 settled the brief's step 4, the place below md, so step 3 drew the place from md up and step 4 the anatomy. #876 builds the way home and #877 the arrow.

Two rulings came before the rounds, on research:
- **The arrow shows by position.** Below md it pins once the contents list is above the window, in either scroll direction. #877 had it show on scroll down and hide on scroll up. No source shows a control on scroll down, and since #885 nothing comes back on scroll up.
- **The way home is a link on the legal pages only.** /sign-in, /apply, the answers, /auth/callback and the app failure keep the lockup as it is.

It amends T2's pinned link, the per-section links and [The md band](#the-md-band) in this file, and B2's bar in [signed-out.md](signed-out.md); each amended line points here. It holds the frame, «Зміст» as an inline list, its jump and the storage list.

### Renders

The live pages, signed out; the page is the same signed in. Each sheet, left to right: the top and mid-page in dark, then the same in light. At 1440 the light pair shows the hovers: the lockup's veil and the arrow's tooltip. At 360 a third frame in each theme is the page after the jump. /terms at 360 stands on §6, «Ваші дані», with its inline link to the privacy notice clear.

![/privacy, 1440: the top and mid-page, dark and light](renders/w37f-privacy-1440.jpeg)

![/terms, 1440: the top and mid-page, dark and light](renders/w37f-terms-1440.jpeg)

![/privacy, 768: the top and mid-page, dark and light](renders/w37f-privacy-768.jpeg)

![/terms, 768: the top and mid-page, dark and light](renders/w37f-terms-768.jpeg)

![/privacy, 360: the top, mid-page and after the jump, dark and light](renders/w37f-privacy-360.jpeg)

![/terms, 360: the top, §6 and after the jump, dark and light](renders/w37f-terms-360.jpeg)

The rounds are on the review page, part 8.

### Signed

- **The way home (step 1, L1).** On /privacy and /terms, signed in and out, the plate and «quirenote» are one link to `/`.
  - Its name is «quirenote»; the plate stays `aria-hidden`.
  - Its box is 44 tall, padded 8 / 10 and pulled back by the same, so nothing in the bar moves.
  - Hover lays the ghost veil, `ink` 5 %, on that box at r11, over 220 ms on `ease-soft`. Focus takes the base ring. A press takes the house press, `active:scale-[.97]`.
  - «До Quirenote» stays at the top of the card.
- **What stays pinned (step 2, W1).** The arrow alone. Nothing home is pinned once the bar has scrolled away.
- **The arrow is at the right at every width** (the owner's ruling at step 2).
- **From md up (step 3, R2).**
  - The arrow stands in the window's lower-right corner: the face's right edge 24 from the window's right edge, its foot 24 above the window's foot and its safe area. "The window" here is its width less any scrollbar.
  - [The md band](#the-md-band)'s rule holds with R = 24 + 36 + 16 = 76: the card is `min(680, window − 2R)`, on the same width, so 16 always stands between the card and the arrow.
- **Below md.**
  - The arrow takes the top slot's right end: its 44 hit area centred in the bar's 56 row under the safe area (the face from 10 to 46), the face's right edge 12 from the window.
  - The per-section «↑ Зміст» links go.
- **Anatomy (step 4, A4).**
  - A 36 square of wave-4 glass at r9, with lucide's `ArrowUp` at 16 (stroke 2) in `ink`, in a 44 × 44 hit area. No visible text.
  - Its name is «Зміст» / "Contents" (`privacy.contents`); the glyph is `aria-hidden`.
  - Focus takes the base ring round the face. A press takes the house press, `active:scale-[.97]`.
  - A tooltip reads the name: on hover after the rail's 300 ms delay, on keyboard focus at once, and a press closes it. It wears the rail tooltip's surface (r8, `field-border` edge, `card`, 12 / 16 medium `ink`, the popover shadow). It stands 8 from the face, above it from md up and below it in the top slot, and 16 inside the window.
- **When it shows.**
  - Shown once the contents list is wholly above the window, in either scroll direction. Hidden when any of the list is back in view.
  - Hidden, it is `inert` and takes no pointer. It does not hide while it holds focus.
  - A press jumps to the list and moves focus to it, as a route change moves focus to its heading ([motion.md](motion.md#signed)). Like that heading, the list draws no ring. The address gains `#contents`. So the list arrives in view, the arrow no longer holds focus, and it hides, as the renders after the jump show.
  - A bar that comes back on scroll up, if one is ever added, takes the slot, and the arrow yields it.
- **Motion (step 5, M3).**
  - 300 ms on `ease-soft`, in and out. Below md it slides down from above the window while it fades; from md up it rises 8 while it fades.
  - Under reduced motion it appears and hides at once, and the jump is instant.
- **Focus not obscured.** Below md, no element that takes focus is ever wholly under the arrow, and the jump still lands the list 16 below the window's top. From md up the arrow never stands over the card, so it covers nothing that takes focus.
- **No new copy.**

### NN/g's points, followed or ruled against

- **"Website Logos Should Link to the Homepage"** (*Homepage Links*): followed, on the legal pages.
- **"offer both clickable logos and actual Home links"**: followed. «До Quirenote» stays.
- **No Home link on the page it leads to**: followed. /sign-in is `/` for a reader who is signed out, and the lockup is no link there.
- **"Place a persistent Back to Top button in the lower right side of the page"** (*Back-to-Top*): followed from md up, at the owner's ruling. Below md the arrow stands at the top slot's right end.
- **"An icon only … may not convey the right meaning"**: ruled against by the owner. The arrow has no visible label; the tooltip names it to the mouse and the keyboard.
- **Show it "after users scroll a few pages AND indicate that they want to scroll up"**: ruled against. It shows by position, as GOV.UK's contents link does.
- **"Have one sticky Back to Top link per page"**: followed. The per-section links go.
- **"Consider Whether a Sticky Header Is Needed at All"** (*Sticky Headers*): followed. The bar stays non-sticky, and nothing home is pinned.
- **The partially persistent header** ("(re)appears … as soon as the user starts scrolling up"): not drawn. The arrow yields the slot if one is ever added.
- **"A slide-in animation that is roughly 300–400ms long"**: followed, at 300 ms.

### Rejected

- **Step 1.**
  - L2, the wordmark underlining on hover: the brand's wordmark would wear a text-link mark.
  - L3, no hover mark: the mouse gets nothing but the cursor.
- **Step 2.**
  - W2, a home plate pinned beside the arrow at every width: two pinned controls.
  - W3, the plate pinned at 360 only: the pinned set would differ by width.
- **Step 3.** R1, beside the card's right edge: on a wide window it floats mid-margin, away from the corner where the button is expected.
- **Step 4.**
  - A1, a 44 glass square: the largest box over the text at 360.
  - A2 alone: nothing names the arrow to a sighted reader.
  - A3, a bare glyph: at 360 it stands on the text with nothing behind it.
- **Step 5.**
  - M1, a fade alone: at 360 nothing says where the arrow came from.
  - M2, Material's slide at 360 and a fade from md up: two motions by width, on two curves the app uses nowhere else.
- **Before the rounds.**
  - Show on scroll down, hide on scroll up (#877 as written): the opposite of every source, and the slot is empty on scroll up.
  - A bar that returns on scroll up below md: it would overturn #885's non-sticky bar.
  - Show on scroll up only (NN/g): the reverse of the owner's design.
  - The lockup as a link on every page of the shell: on /sign-in it leads to itself, and on an answer or /auth/callback it shows the same answer again or abandons a sign-in that is still finishing.

### Settled by research

- **The link's name is the wordmark.** WCAG H30: when text sits beside the image, "the images may have an empty text alternative". govuk-frontend and USWDS name the link by the brand alone.
- **The same name signed in and out.** WCAG 3.2.4: "Components that have the same functionality within a set of web pages are identified consistently."
- **Shown by position.** GOV.UK's `contents-list-with-body.js` shows its contents link when `!entry.isIntersecting && entry.boundingClientRect.top < 0`. Wikipedia's Vector shows its sticky header on the same test.
- **The hit area.** WCAG 2.5.5 and Apple's "a hit region of at least 44x44 pt".
- **The glyph's contrast.** WCAG 1.4.11 asks 3 : 1 of the glyph, the one thing that identifies the control.
- **The tooltip.** It opens on hover and on keyboard focus (WAI-ARIA APG tooltip pattern), and WCAG 1.4.13 holds: it can be dismissed, hovered and stays put.
- **Focus not obscured.** WCAG 2.4.11 fails a focused component that sticky content hides entirely. Below md the arrow covers only the end of the text column, so no focusable element can lie wholly under it.
- **Reduced motion.** Apple HIG favours fades or nothing over movement; WCAG C39 disables the motion.

### Implementation checks

- **#876.**
  - A render test pins the lockup on /privacy and /terms: a link to `/` named «quirenote», signed in and out.
  - The same test sees no link in the bar on /sign-in, /apply, an answer, /auth/callback or the app failure.
  - In the chrome-devtools MCP, at 1440, 768 and 360, both themes:
    - the link's box is 44 tall and at least 44 wide, and nothing else in the bar moves;
    - hover shows the veil at r11, and the focus ring shows.
- **#877.**
  - **Place.** In the chrome-devtools MCP:
    - At 768, 1024 and 1440 the face's right edge stands 24 from the window's right edge, the scrollbar excluded, and its foot stands 24 above the window's foot. The card's right edge + 16 ≤ the face's left edge.
    - At 360 the face spans 10 to 46 below the safe area, and its right edge is 12 from the window.
    - The first 768 reading is today's build, to record where the shipped link stands.
  - **Anatomy.** A render test pins the arrow: no visible text, the name «Зміст» («Contents» in English), and a 44 × 44 hit area at every width.
    - `TAP_44` only grows the area below md, so from md up the 44 is a real box around the 36 face.
    - The browser check reads the face at 36 and r9, and the glyph at 16.
  - **When it shows.**
    - Below md no section carries a «↑ Зміст» link.
    - A test drives the list above and back into the window, scrolling both ways. Hidden, the arrow is `inert`.
    - A press moves focus to the list, and the arrow then hides.
  - **Motion.** 300 ms on `ease-soft`: a slide from above below md, a rise of 8 from md up, each with the fade. Under reduced motion it appears and hides at once, and the jump is instant.
  - **The tooltip.** It opens on hover after 300 ms and on keyboard focus at once; Escape and a press close it. It stands 8 from the face, 16 inside the window.
    - `Tooltip.tsx` is fixed today at `side="right"`, 16 off, and its only provider wraps the rail.
    - Without a provider around them, the legal pages throw.
  - **Focus not obscured.** At 360, tabbing through /privacy and /terms, no focused element is wholly under the arrow. A jump still lands the list 16 below the top.
  - **/terms §6 at 360, both themes.** With its inline link to the privacy notice in view, `elementFromPoint` at the link's centre returns the link: no removed per-section link's 44 overlay stands over it.
  - **Rings and presses.** By keyboard the arrow and the lockup each show the base ring, and the list shows none after the jump. A press scales each to .97.
  - **The tests that pin the old design are rewritten to this one, not loosened.**
    - `terms-ways-in.test.tsx` counts a per-section «↑ Зміст» link with the `TAP_44` classes.
    - `privacy-ways-in.test.tsx` pins the pinned link on `--wide-card` with `2 * WIDE_MARGIN`.
    - Both still see exactly the section anchors in order in the list.
- **Not measured here.** The glyph's contrast on its glass is a test's figure, not the spec's.
- **Not drawn.** The horizontal safe areas. The shell's bar and card do not take them either, so a landscape phone's side inset is the shell's question, not this wave's.
