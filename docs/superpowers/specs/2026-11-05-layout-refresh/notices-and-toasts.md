# Notices and toasts (wave 11)

The app's notices fall into three families: the reminder strip on / and /overview, the inline status chips, and the toasts. There is no shared notice component. Wave 8 signed the success and error toasts; everything else was still in the pre-glass look, and the status tints barely read as boxes on the glass. This wave moves all three families onto the glass, and settles where a toast goes while the «Ще» sheet is open at 360.

## Renders

At 1440: the «Нагадування» card on /overview, the card and the chips on /, and the toasts (neutral ×2, success, persistent error).

![/overview, the «Нагадування» card, 1440, dark](renders/w11f-strip-1440-dark.jpeg)

![/, the «Нагадування» card and the chips, 1440, dark](renders/w11f-dq-1440-dark.jpeg)

![Toasts: neutral ×2, success, persistent error, 1440, dark](renders/w11f-toasts-1440-dark.jpeg)

![/overview, the «Нагадування» card, 1440, light](renders/w11f-strip-1440-light.jpeg)

![/, the «Нагадування» card and the chips, 1440, light](renders/w11f-dq-1440-light.jpeg)

![Toasts: neutral ×2, success, persistent error, 1440, light](renders/w11f-toasts-1440-light.jpeg)

At 360: the same three frames, plus a toast while «Ще» is open, which moves to the top.

![/overview, the «Нагадування» card, 360, dark](renders/w11f-strip-360-dark.jpeg)

![/, the «Нагадування» card and the chips, 360, dark](renders/w11f-dq-360-dark.jpeg)

![Toasts: neutral ×2, success, persistent error, 360, dark](renders/w11f-toasts-360-dark.jpeg)

![A toast at the top while «Ще» is open, 360, dark](renders/w11f-sheet-360-dark.jpeg)

![/overview, the «Нагадування» card, 360, light](renders/w11f-strip-360-light.jpeg)

![/, the «Нагадування» card and the chips, 360, light](renders/w11f-dq-360-light.jpeg)

![Toasts: neutral ×2, success, persistent error, 360, light](renders/w11f-toasts-360-light.jpeg)

![A toast at the top while «Ще» is open, 360, light](renders/w11f-sheet-360-light.jpeg)

## Signed

- **Reminders (R3).** One glass card (wave-4 glass, r24, padding 16 / 22 / 14). It is a `<section>` labelled by «Нагадування», 10 px caps `muted` (new copy, en "Reminders").
  - *Overturned by wave 18: the label role, 11 px ([type.md](type.md#signed)).*
  - Each row is the glyph at 16 / 2.25 in the tone (Clock `neg` for overdue, CircleAlert `warn`, Info `info`), the sentence 13 / 1.5 in `ink`, the link bold in `ink`, and ✕ 13 at .85.
  - Rows are padded 9 / 10 at r11 and pulled 10 into the card's padding, with zebra on even rows at `ink` 3 %.
  - «+N» is the last line, 12 px `muted`, with no zebra.
  - Held from the record: the order (overdue → warn → info), the cap of 3 then a muted «+N», the stagger in, the 220 ms collapse out and the expand in place. No reminders means no card at all.
  - On /, quote-missing is suppressed and no row carries a link.
  - No live region: the reminders are page content at load.
- **Chips (C2).** Glyph and word, with no fill, padding or edge. Each chip keeps its own type size, weight and caps; the word is in `ink`. The glyph is 12 px on 10 px chips and 14 px on 12 px pills, stroke 2.25, in the tone:
  - *Overturned by wave 18: chips are 11 px, the label size ([type.md](type.md#signed)).*
  - «авто»: RefreshCw `info`, with «отримано HH:MM» after it.
  - «станом на»: Clock `warn`.
  - «вручну»: Pencil `muted`.
  - The progress pill: ListChecks `info`.
  - CashShortChip: TriangleAlert `warn`. It keeps role=status and its sr-only detail.
  - Σ = 100: Check `muted`, which retires its `pos-tint`, as the record asks (information is never `pos`). Σ ≠ 100: TriangleAlert `warn`.
  - AheadChip: CalendarClock `info`.
  - The archive's prodOnly line: Info `info` beside its sentence, with no tint block (role=status kept).
- **Blocks that stay tinted.** The import dialog's `neg-tint` replace banner and `warn-tint` warnings, on the wave-8 glass dialog. With the strip off its tint, `neg-tint` is now reserved for irreversible-harm blocks alone: the import banner and the danger zone.
- **Toasts.** Wave-4 glass, a 1 px `field-border` edge, r13, padding 14 / 16, gap 10, 13 / 1.45, the popover shadow. The glyph is 18 / 2:
  - *Overturned by wave 22: the toast's edge is wave 15's glass edge, and its one action sits under the sentence ([controls-and-overlays.md](controls-and-overlays.md#signed)).*
  - success: circle-check in `ink`;
  - error: circle-alert in `neg`;
  - neutral (N2): bell for the reminder nudge and info for other notices, both in `ink`. A neutral toast has no severity, so it takes no tone.
  - The persistent sign-out error keeps the close button (28 / r7, `field-border`, 44 overlay below md).
    - *Amended by wave 36: over an open sheet it shows no close button until the sheet closes ([Wave 36](#wave-36-a-toast-over-an-open-sheet)).*
- **Placement.**
  - 1440: 356 wide, right 24, bottom 24.
  - 360: 12 a side, 12 above the dock's top edge. Where /'s action bar is taller, the higher of the two decides.
  - With «Ще» open (P1): at the top, 12 from the edges, over the bar. Above the sheet and the top of the screen are the same place. The toast covers the bar for its 4 s, and changes side only while the sheet is open.
    - *Overturned by wave 22: toasts sit at the top while any M2 sheet is open ([controls-and-overlays.md](controls-and-overlays.md#settled-by-the-brief)).*
    - *Amended by wave 36: every open sheet stands at least 12 below the toast, which shows its whole sentence with no control, and only a success times out ([Wave 36](#wave-36-a-toast-over-an-open-sheet)).*
- **Severity by shape.** The glyph's shape carries the severity everywhere, never the tone alone.
- **Held.** `info`, never `pos`, carries information. A refusal never takes a toast. Toasts keep r13 and their `field-border` edge.
  - *Overturned by wave 22: toasts lose the `field-border` edge ([controls-and-overlays.md](controls-and-overlays.md#signed)).*
- **New copy:** «Нагадування», in both languages.

## Rejected

- **R1, tinted banners (today):** one banner per reminder on its tint, r16. On glass the boxes barely show, and three coloured slabs above the title read as banners, which users learn to skip.
- **R2, glass banners with a tone bar** (r12 = round(45 × 0.26), a 3 px leading bar and the glyph): still three separate boxes above the title, and the bar and the glyph repeat one cue.
- **C1, tint chips (today):** the tints barely show on the glass, and the tones differ by hue only. That is colour alone, which the record forbids.
- **C3, outlined chips** (a 1 px edge in the tone, r5 / r6): on this screen an outlined box with a glyph reads as a button, and the outline button sits right below.
- **N1, a text-only neutral toast (today):** the one toast kind without a glyph, so it reads as unfinished next to the signed two.
- **N3, the neutral glyph in `info`:** a tone on a toast the record says carries none. `info` beside an `ink` check implies a severity scale the app does not have.
- **P2, the toast over the sheet's foot** (at the bottom, 24 up): it covers «Вийти» and the legal links, and a tap meant for «Вийти» lands on the toast.

## Settled by research

- **A tone needs a distinct glyph and words, not hue.** WCAG 1.4.1 counts lightness only at 3:1. Atlassian: "Don't rely on color alone to convey the severity of the message."
- **Banners get missed.** GOV.UK: "Use notification banners sparingly"; NN/g on banner blindness. Primer: "Do not display more than one banner … reduce alert fatigue."
- **Upcoming payments are a section, not an alert.** NAB "Upcoming": "the next three predicted bills". The one card also follows Fluent's one message bar with a count, and wave 6's zebra records.
- **A reminder present at load is page content, not a live region.** WCAG 4.1.3 covers changes.
- **Glyph-and-word chips** follow wave 10's S3 and Carbon's icon indicator.
- **The neutral toast's glyph in `ink`** follows wave 8's anatomy (circle-check in `ink`) and the reminders record: "no severity tint".
- **The top position** follows sonner's top position; Carbon toasts enter top right.

## Implementation checks

- `rows-ahead-mark.test.ts` pins AheadChip's full class list.
- `archive-repairs.test.tsx` keeps the prodOnly role=status.
- `floating-edges.test.ts` (the toast's edge and shadow) and `toaster-press.test.ts` are unchanged, but the offsets gain the dock lift and the sheet's top position.
- No test pins `ReminderStrip`'s classes. The copy in `reminder-labels.test.ts` is unchanged; «Нагадування» is new copy in both languages.
- Outside this wave: AssetForm's stale line holds a hard-coded English «as of» in `AssetForm.tsx`, not i18n.

## Not drawn

- The import dialog. Its blocks are held, on the wave-8 dialog.
- «+N» expanded, and a dismiss mid-collapse. The record's motion is held.
- A toast over /'s action bar.

## Wave 36: a toast over an open sheet

Brief #833 (on the issue). Below md, a toast stands at the top while a sheet is open (P1, widened by wave 22 to any M2 sheet). A sheet's top is capped at 68, so a toast of more than two lines reaches into the head of a sheet near the cap. At 360 the stale-write failure covered the sheet's title and ✕, and a tap meant for the ✕ landed on the toast. Four steps settled it, drawn on the live app over the shipped fake API and seed, with that toast's copy in both languages. The owner then widened the rule from the toast too tall for the band to every toast over a sheet, after research on toast timing.

It amends, and each amended line points here:
- P1 and the sign-out failure's close button in this file;
- wave 22's toast placement, A3 and its one-action rule ([controls-and-overlays.md](controls-and-overlays.md));
- wave 8's failure close box ([forms-and-dialogs.md](forms-and-dialogs.md));
- the sheet's cap ([mobile-bar-and-sheet.md](mobile-bar-and-sheet.md)). It holds the toast's anatomy, its copy, its place at md and up, and where it stands with no sheet open.

### Renders

The stale-write toast over «Ще», over the asset dialog, and over the date picker's sheet opened from that dialog, at 360 × 740 and 700 × 740. At 360 the frames are light in Ukrainian and dark in English; at 700, dark in Ukrainian and light in English.

![The toast over «Ще», 360 and 700](renders/w36f1.jpeg)

![The toast over the asset dialog, 360 and 700](renders/w36f2.jpeg)

![The toast over the date picker's sheet on the asset dialog, 360 and 700](renders/w36f3.jpeg)

The rounds: [step 1, where a toast too tall for the band stands](renders/w36s1.jpeg); step 1b, what shows of its text, in [round 1](renders/w36s2a.jpeg) and [round 2, E5](renders/w36s2b.jpeg); [step 2, the timer](renders/w36s3.jpeg); [step 3, the arrival, 100 ms apart](renders/w36s4.jpeg).

### Signed

- **Where (step 1, B).** P1's place is held: at the top, 12 from the edges, `max(12px, env(safe-area-inset-top))` from the top. Every open sheet's top stands at the larger of its own top and the toast's foot + 12, where the foot is the toaster's lowest visible edge. A sheet whose top already stands 12 or more below the foot does not move; one above that gives way, its body scrolling in what remains. The rule is the formula alone, with no threshold by the toast's length.
- **What shows (step 1b, round 2, E5).** While a sheet is open the toast shows its whole sentence, with no clamp, and carries no control: no ✕ and no action. A sheet's focus trap keeps the keyboard out of anything outside it, so a control there could not be reached by keyboard.
- **How long (step 2, T4, and the owner's scope ruling).**
  - A success confirmation without an action keeps its timer, sonner's 4 s.
  - Every other toast (error, info, neutral, and any toast with an action) has no timer while a sheet is open.
  - When the last sheet closes, it stands above the dock as the 360 placement puts it, with the ✕ (wave 8's 28 / r7, the 44 overlay below md) and its one action, if any, until it is closed or used.
- **Motion (step 3, M3).** The toast keeps sonner's entrance: 400 ms on `ease`, from one toast-height above, fading in. The sheet's top follows the toast's foot at every frame, never closer than 12, so it holds still until the toast's foot comes within 12 of it. When the toast leaves while the sheet is open, the sheet's top returns on the sheet's out timing, 220 ms `ease-soft`. When the sheet closes, it leaves as signed, and the toast enters above the dock as sonner draws a toast. Reduced motion: each change in one frame.
- **Scope.** Every toast raised or standing while a sheet is open, below md. That includes a success raised just before its own dialog closes. With no sheet open, and at md and up, toasts are as signed before.
- **No new copy.**

### Rejected

- **Step 1.**
  - A alone, two lines with a tap for the rest: kept with B in round 1, then narrowed out by E5, because its tap target could not be reached by keyboard over a sheet.
  - C, the message as a row inside the sheet: each sheet would host a slot, and the toaster would hand its message to whichever sheet is open.
  - D, two lines tall with the rest scrolling inside the toast: a scroll inside a toast that times out, against a swipe that dismisses it.
- **Step 1b, round 1.** All four depend on a tap on the toast, which a sheet's focus trap keeps from the keyboard (WCAG 2.1.1).
  - E1, the toast opening in place, the sheet giving way again.
  - E2, opening over the head, which covers the top of the ✕ while open.
  - E3, a modal sheet carrying the full text, a sheet over a sheet for a status message.
  - E4, the text moving into the sheet.
- **Step 2.**
  - T1, sonner's 4 s for every toast: shorter than the stale-write sentence takes to read, and that message is shown nowhere else.
  - T2, a duration scaled to the text: still a time limit with no way to extend it.
  - T3, held while the sheet is open, then 4 s above the dock: a time limit once the sheet closes.
- **Step 3.**
  - M1, the sheet folding on the fold's 300 ms open timing (`ease-soft`) while the toast enters: two curves, and the sheet arrives first.
  - M2, the sheet making room first and the toast entering after: the sheet moves with no visible cause, and the message arrives late.
- **Scope.**
  - Every toast over a sheet held until closed, success included: each confirmation of a dialog's save would wait above the dock for a close.
  - The toast too tall for the band alone: a short error over a sheet would still time out, and toasts over a sheet would behave two ways.
- **Not drawn.**
  - The toast at the sheet's foot (P2, rejected above).
  - Above the foot over the body: it covers operable rows by the same rule.
  - A shorter copy: the owner kept copy length out of scope.
  - Holding the toast back until the sheet closes, as Chrome's toast guidance suggests: here the toast is not hidden behind the sheet, nothing is covered, and the stale-write reason is needed while the user is still in the form.

### Settled by research

- **Covering a focused control fails.** WCAG 2.4.11, Understanding: "A notification implemented as sticky content, such as a cookie banner, will fail this success criterion if it entirely obscures a component receiving focus." 2.4.12 fails on any part covered. Material 2: avoid placing a snackbar "in front of frequently used touch targets or navigation".
- **A modal is operated from inside.** ARIA 1.2, `aria-modal`: "When a modal element is displayed, authors MUST ensure the interface can be controlled using only descendants of the modal element." APG: "Windows under a modal dialog are inert." Radix's focus scope pulls focus back from anything outside the dialog, sonner's hotkey included, while `aria-hidden` spares live regions, so the toast is still announced.
- **Timing.** WCAG 2.2.1, Understanding: a toast needs no adjustable time "if there is an alternative that does not rely on a timer"; otherwise "each message would need to meet this success criterion". At the adult reading rates Brysbaert's meta-analysis and the IReST norms report, the stale-write sentence takes longer to read than sonner's 4 s.
- **Errors stay, success may time out.** Salesforce: "All Toasts should persist (be sticky) until the user closes it except for the Success Toast without a link." Atlassian: "Never use auto dismiss flags for any critical warning or error messages". Fluent: timed dismissal "is best when there is no further action to take, like for a successful confirmation toast". Chrome: "Prefer persistent toast notifications that remain present until they are dismissed, except for frequent, low importance events". Carbon and Spectrum persist every toast by default, and an actionable one until it is dismissed.
- **Toasts stack above modals.** Atlassian: "When a modal is active, flags should always be visible above the modal." No product moves a sheet for a toast; B moves it only by the rule that keeps its head clear.
- **Sonner's own behaviour.** When the toaster's position changes, its list is a new one, keyed by position (`index.mjs`): the toast enters again and its timer starts over. There is no height or line cap, and its reduced-motion rule removes its transitions.

### Implementation checks

- **#834's browser check, in the chrome-devtools MCP.** At 360 and 700, light and dark, with the stale-write toast raised in Ukrainian over «Ще», the asset dialog, and the date picker's sheet on that dialog:
  - `elementFromPoint` at the centre of «Ще»'s ✕ and title, the dialog's title, and the date picker's ‹ returns that control or a node inside it;
  - the toaster's lowest visible edge + 12 is at or above every open sheet's top.
- **Tests.**
  - `toaster-press.test.ts`: a one-line toast keeps P1's place; while a sheet is open, a toast carries no ✕ and no action, and only a success carries a timer.
  - A toast still standing when the last sheet closes gets its ✕ and its action.
  - Under reduced motion, nothing animates.
- **The timer of a moved toast is #835's.** A success raised just before its dialog closes moves above the dock as that dialog leaves.

### Not drawn

- The keyboard up under a dialog sheet (#837).
- Two toasts at once: sonner's stack is held, and the rule measures from its lowest visible edge.
- An actionable or info toast over a sheet: the rule applies by scope; only the stale-write error was drawn.

## Перенесено

Rules of the reminders that no code, test or decision records.

- **The reminders have no restore control of their own.** Dismissed reminders come back only from Налаштування → Автоматизація → «Повернути відхилені (N)».
