# Decisions

Current state only, one topic per section: what is decided, why, and what stays rejected. Rewritten in place when a decision changes — the history is `git log -p` on this file. Code cites a topic by its heading; the table at the end resolves the old `D<n>` numbers still found in comments.

## Core is pure
**Decision.** The domain layer is `packages/core`, declared in `pnpm-workspace.yaml` as
`@quirenote/core` and imported by the SPA and by `infra/` alike — no React, no store, no
UI, and no climbing back out into `src/` or `infra/`; `src/lib/` holds the client of the API. The reference
seed is domain and travels with it. IT IS CONSUMED FROM SOURCE: its `exports` point at `.ts`, there
is no build step and it carries no `tsconfig.json`, so the SPA's compiler options and the backend's
each compile the same files and a browser-only type fails one of them. `infra/` is a workspace
member, so ONE INSTALL covers both trees and the backend's handlers bundle the package rather than
externalising it. The zone is enforced by lint KEYED TO THE PACKAGE PATH, and because a selector
that stops matching still parses green, a test lints text at a path inside the package rather than
reading the config back. Pure modules return keys and tokens, never assembled prose. THE PROSE THE
APP MAILS LIVES IN `packages/email`, the second package: each message in both languages, rendered
with React Email to HTML and text, consumed from source the same way and imported by `infra/`,
whose config therefore compiles JSX. Mail's copy cannot sit in `core`, which returns keys, nor in
`src/`, which `infra/` never imports. EVERY SCREEN
TAKES ITS FIGURES FROM `/view`'S BODY through ONE SELECTOR, bound at module level in
`src/hooks/slices.ts` and handed to `useView`, but for the two figures too wide for it, Yield's curve
of a period and the pages of Balances' table, which `useSeries` and `useBalancesPages` read from
`/view/series` and `/view/balances` by the screen's period and the pages scrolled to; the component formats, tweens
and converts what it gets, and a source test holds each reader to one call with a selector so
bound, which lint holds as well. The figures are `view/`'s composers, each a function of the ledger
and of whichever of the period option, the caller's `today` and the archive's schedules it reads.
`buildView` runs them all, the windowed ones once per period option and the rest once, and its
type is the `view` member of `/view`'s payload, which `viewBody` completes with the rows the
editors read. No file of `src/` outside the tests calls one, and a source test pins it so:
`src/hooks/slices.test.ts` calls them, over a fixture of the ledgers as stored, as the oracle the
slices are held to, and the tests' fake of the API composes its bodies with `viewBody`.
One figure of the package is computed on one of the eight analytics screens: Balances'
`pageHasNotHeldQuote`, whether the page it shows holds a marked cell, which decides its footnote. The clock is an input: nothing in the package reads it for a figure. New code reads and
writes through `repository.ts`, which holds the tag a write goes under, and never calls the
transport itself. A dependency is a decision, and it is recorded under the topic it
serves rather than in a register of its own. The seam test against `infra/schema/user.ts` sits in
`infra/src/`, so the edge between them runs one way.
**Why.** The domain layer is the part a move to a server does not touch, and the repository is the
client of the server it moved to. A `package.json` is a boundary and relative imports were crossing it, which is
what a package removes; it was taken while the shared surface was small rather than after server
derivation widened it. Two programs compiling one source is the property worth paying for — it is
what catches a browser-only type before a backend build does, and it is the reason no compiled
artifact sits between them. A figure a screen composes for itself is one the server does not have,
so `/view` would have to rebuild it — a second implementation, which is what serving the import
rules out. A selector is bound at module level because TanStack Query runs `select` again only
when the data or the function changes and shares what it returns with the last answer, so a
consumer of one slice does not render when another moves (query-core's `queryObserver`, and its
render-optimizations guide): made in a render, it runs again on every one.
**Rejected.** A component calling the transport itself: it bypasses the one surface that holds the
tag a write goes under and puts a tab's writes in order. ·
A composer only the server calls: the screens' inline copies would stay a second implementation with
nothing checking that the two agree. · Every screen in every period block: the Balances chart is one
point per snapshot, six times over. ·
English returned from the package: the language is a parameter, never a default. · Project
references and `composite`: a referenced project may not set `noEmit`, and references check against
emitted `.d.ts` — the dual-source check above, given up. · `--packages=external` on the handler
bundle: esbuild externalises anything shaped like a package path, and a package name is not one of
its two exceptions, so the import would survive as a bare require Lambda cannot resolve. ·
`injectWorkspacePackages`: `dedupeInjectedDeps` defaults true, so it symlinks anyway. · A
`projects` key in the vitest config: one root pattern already collects every tree, and naming
projects is how the backend's tests get lost. · A selector made where it is
used: it runs again on every render. · A query for each screen, or a key for each slice: the same
rows would be read again for each. · Every consumer reading the whole body: any change would render
every one.

## Persistence today
**Decision.** The portfolio is the server's. The app reads it over the API into memory and writes
it through `repository.ts`, the one client of the user API (*Cloud target*), and keeps none of it
between loads: a sign-out empties the memory, the tag a write goes under, a settings change not yet
sent and the quote draft's stored keys (*Auth model*), and the transport asks the browser's HTTP cache to store no answer,
since nothing clears that. What the browser's own storage holds is the person's settings, the
draft of the day's quotes with what that day records (the forget compares the two, since the day's
read may be out of memory by then), and the last good Inzhur payload with its parse record, each under a key
of its own. Every persisted setting joins `partialize` in the commit
that adds it. A STORED VALUE IS SCOPED BY WHAT IT NAMES, and there are three kinds.
One the platform answers each time it is asked — reduced motion, the colour the OS resolves, the
viewport's side of the breakpoint — is DERIVED and stored nowhere. One naming a thing only this
device holds, or offering to defer to what this device's platform answers, is PER-DEVICE and stays
with that device: a provider payload's cache under a key of its own, and THE THEME, whose `system`
defers to the OS's colour scheme. The
rest are a person's choices, and THEY FOLLOW THE ACCOUNT: the default
currency, the language, the period, both suggestion switches, the reminder switch and its lead, the
dismissed reminders with the skipped coupons among them, the collapsed nav groups and the rail. The
rate a conversion uses is none of them: it is the server's row, which `/view` serves as `fx`
(*External sources*), and the store holds none. A `dataset` or `usdRate` key a profile still holds,
from a build that kept one, is read past, and the store's next write leaves it out. `currency` is the tab's and persists nowhere. THE THEME IS THE PREFERENCE
`system | light | dark`, `system` by default, and the resolved colour is never stored. THE
DEVICE'S STORE HOLDS ITS OWN THEME AND A COPY of the account's settings, which EVERY `GET /me`
ANSWER overwrites, `/me` being read on every load before the view, the theme excepted, because a
paint comes before that answer: the shell's first render
reads the rail, and a signed-out page has no account at all, so there the copy is what applies and
the signed-out bar's language control writes it and nothing else. THE APPLICATION IS THE ONE
SIGNED-OUT WRITE THE LANGUAGE MAKES: `/apply` sends the page's language, `POST /applications`
stores it as the pending row's `settings`, and approval carries it into the account, so the
first sign-in reads the language the applicant chose. A CHANGE WRITES THE COPY AT ONCE
and reaches the account as `PATCH /me/settings` naming only the fields that changed, sent once changes
have been quiet for `SETTINGS_PATCH_DELAY_MS` and one write at a time (`settings-copy.ts`), and the
screen never waits on it. A FIELD IS THE DEVICE'S, NOT THE ACCOUNT'S, from its change until the answer
to the write that carried it, and for any read begun before that answer, which may have been
answered before the write landed and would put back what the person has just chosen. A write that
fails leaves the copy, and the next answer restores the account's; a write that lands is not read
back, since the copy holds what it sent. A LIST CHANGED BEFORE THE ACCOUNT
HAS ANSWERED IS NOT SENT: it goes whole, and would carry the rest of a list that may be the last
account's, so the answer replaces it. A signed-out page has no token and sends nothing. The end of an
account, by a sign-out or by a session that turns out to be another account's, leaves the copy and
drops a change not yet sent, so the next account's first answer overwrites the copy, and the copy
never fills an account. AN ANSWER CAN MOVE A SETTING UNDER A SCREEN THAT IS MOUNTED, so the lead time
field reads the store again when the answer moves it, and the rail's focus handoff follows a press and a
move of the rail under focus held in the sidebar, which takes the focused control away, so an answer
leaves focus anywhere else where it is. THE ACCOUNT'S SETTINGS ARE ONE NULLABLE
TEXT COLUMN ON `app_user`, its fields as JSON and NULL reading as their defaults; A WRITE MERGES THE
FIELDS IT NAMES onto those stored and leaves the rest as they are, `PATCH /me/settings` being that
write and `GET /me` the read (*Cloud target*); and the sanitiser of those fields, `migrateSettings`'
rule for each, is core's (`settings.ts`), so both sides run it: the server on a write and on the
read `GET /me` serves, and the app's `migrateSettings` for the account's ten. The backup's `settings` member is the default currency alone, with no per-device field and no
rate: a restore the person opts into sets it as any other change of it does.
The JSON backup envelope is format 18: it names no dataset, no database version and no rate, an asset's
colour key is its ordinal slot, `c1` to `c8`, and it refuses a newer, an
older and an unreadable version, A `__proto__` KEY in any object the schemas read — the envelope, settings, a row, its
`inzhur` — and AN ASSET ID THAT IS ANY OWN PROPERTY NAME OF `Object.prototype`
(`__proto__`, `constructor`, `toString`, `valueOf`, `hasOwnProperty` and the rest), both by place
and before the row schemas. THE FILE CARRIES PER-UNIT PRICES, NOT THE STORE'S ₴ SNAPSHOTS, as the
rows `GET /state` answers (*Cloud target*): the export divides each quote by the units held that
day, dropping one no price reproduces — of a position held none of, of an asset no row has moved,
or valued at nothing — and a day left with none, and the import rebuilds each day's snapshot from
the prices, each quote in kopecks as `/view` rounds it and `savedAt` the day's latest witness time. It refuses a price naming no asset, a second price for one asset and day, and one not above
zero;
import validates fully, shows a diff against the dataset the API holds, then replaces it in staged
parts one pointer move commits (*Cloud target*) — a key the file omits is REMOVED — after a safety
backup, that dataset as the API exports it, that cannot be cancelled. CSV is export-only, and A TEXT CELL
NEVER
STARTS A FORMULA: one beginning with a character OWASP's CSV Injection page lists — `=`,
`+`, `-`, `@`, tab, CR, LF, or the full-width `＝＋－＠` — is written after an apostrophe. A number
is never guarded, so a negative amount stays a number; the JSON backup writes every note as typed,
since it is restored into the store rather than opened in a spreadsheet. THE BACKUP WRITES
THE MODEL'S SHAPE, NOT THE STORE'S: `buildBackup` projects every row onto its schema's keys, so a key
the model retired never reaches the file and needs no migration. A VALUE the reader refuses — a
moving row with no count, the retired `tax` type, an asset id such as `constructor` — has nothing
to project and still fails the envelope, and the download is shut; the CSV export, which validates
nothing, is the way out.
**Why.** Replace-never-merge is why the diff exists: yesterday's backup silently dropping today's
work is what the dialog must state before the press. The envelope's version tracks what a build
ACCEPTS, not how long ago it shipped, so two live builds cannot share a number and disagree about
fields — which is why a projecting writer bumps nothing, and why dropping the dataset, then the
database version and then the rate from the envelope each bumped it: a file that still names one is
an older build's. A colour key names a slot, never a holding (*Design pipeline*), so a file whose
keys name holdings is format 16's, and format 17's reader stopped at `c4`; widening the keys is a
reader change, so format 18 refuses both as older and never migrates either.
A strict reader needs a strict writer, so the file is read back through the parser before it is
saved and a download that fails it is shut, both destructive dialogs' backup and the import's
safety backup with it. The export is terminal, the server the only truth and the file there to be
restored into it, so nothing downstream waits for a field this build has never heard of. The file
carries what the server stores, and the quote the conversion drops is one the server cannot store
either. zod drops a `__proto__` key before any
schema sees it, and an assignment to that key on a plain quote map stores nothing, so a file
carrying it would lose a key or an asset's prices in silence — against the rule that nothing partial passes; `secure-json-parse` and `bourne` refuse the
key by default too. A plain quote map with no own key for an asset id such as `constructor` answers
`quotes[id]` with the inherited member, so a quote the file never carried reads as present and the
day as complete; `qs` drops any key `Object.prototype` owns by default, and the import refuses the
file instead of dropping the asset, by the same rule. The import is the only door for an arbitrary
asset id — the form stamps a UUID and the seed's ids are fixed — so from this build on no store gains
such an id, and one check there covers every map keyed by an asset id, the ones built later
included. OWASP lists those
characters as ones a
spreadsheet can read as starting a formula, and names exfiltrating the sheet's contents among the
attacks; a note and an asset's name are free text. The guard goes by the value's run-time type, as
`csv-stringify`'s `escape_formulas` does: only a number is exempt here, and in an unvalidated store
every other value is text, a column added later included. Every other reader pays for it: a
program reading the file gets the apostrophe as part of the cell, and the JSON backup stays the
lossless copy. It holds while the file is as exported — OWASP warns Excel may drop it on a save
and re-open. A setting that names a thing only this device holds is wrong on the next device however it feels, and
feeling UI-ish is no rule: VS Code's sync takes every user setting except those of `machine` or
`machine-overridable` scope and those a user excludes, and syncs the display language, view layout
and visibility and the "do not show again" choices. The theme stays with the device because the
colour scheme it can defer to or override is the device's own, and a phone and a desk can want
different ones: Slack keeps its dark mode per device, and Discourse's selector writes a cookie that
overrides the account's preference. Under `prefers-color-scheme`, `light` also means no preference
expressed, so a stored resolved colour cannot say "follow the system", and an OS that switches by
the hour would stay at whichever colour was resolved last. The language offers no `system`, an OS
guess rewriting every figure's grammar (*Language, numbers, fonts*), so the app never defers it to
the device and by the rule it is the person's; W3C's i18n guidance is not to decide a locale from
`Accept-Language` alone and to store the choice for later visits. A Skip passes a coupon occurrence
in the walk (*Coupon cadence*), so a browser cannot own it. The copy covers every account setting,
not only what a signed-out page shows, because the first render reads the store synchronously, and a
rail read from the network would open as the panel and then close. A write of the whole object, from
a device that loaded before another's change or from an older build that does not know a newer
field, would put back what it holds; a JSON merge patch (RFC 7396) changes the members it names and
leaves the rest untouched. The gate reads `app_user` on every authorized request, so the settings
are one more column on a row already read. A column added later on DSQL arrives plain and nullable,
and a default or a `NOT VALID` CHECK follows as a statement of its own, never a NOT NULL
(`infra/docs/dsql-constraints.md`), so a typed column per setting makes every new setting a
migration where a text column makes it none — persist doctrine's third rule, kept on the server.
A run of changes is one choice, so a change waits for the quiet and is sent once; the wait is the
interval in which the route's throttle refills a token, so a run cannot send faster than the route
takes. Mastodon's web client saves its settings behind a debounce of its own and sends nothing for a
caller who is not signed in. The wait is trailing only, where Mastodon's also fires at the first
change: a leading edge would be a second request for every run. The answer is held off the fields
the person has touched as TanStack Query's guide to optimistic updates cancels outgoing refetches,
"so they don't overwrite our optimistic update", except that the view's read is not cancelled: the
first read of a page has nothing to fall back to, and one cancelled would leave it with no answer.
The overwrite is by field, and by the account's answer and not by what it changed since the last,
because a write that failed has to be put right by the next answer, which a comparison with the last
would not see. A merge patch replaces an array whole, so a list changed on a copy that is still the
last account's would carry that account's remaining entries to this one.
**Rejected.** A library's own dump format: the envelope has to be app-owned, human-readable and
domain-validated. · Preserving unknown keys through the round trip, as a relay does: it becomes
right the day the backup carries data between two builds as a sync or merge channel, where a
projecting writer would destroy the other build's fields. · Passing a formula cell through as
typed: quoting does not stop a spreadsheet evaluating it. · Quoting every cell, OWASP's other
sanitisation step: for a comma reader RFC 4180 already quotes a cell a comma, a quote or a line
break would split, and read at `;` any cell but a line's first opens its quote after a comma,
mid-field, so wrapping does not reach the residual below. · OWASP's tab prefix, offered as
Excel-resistant: the cell would then begin with a tab, which the same page lists among the
characters no cell should begin with, and neither `csv-stringify` nor Papa Parse uses it. ·
Guarding by content, a numeric-looking text exempt: the note `-5` is text and would reach the sheet
as a number. · Guarding past the first character: OWASP warns a separator inside a cell starts a
new one — read with `;` as its separator, uk-UA's list separator, the comma file splits at a
note's `;`, and `x;=…` opens as a formula. Neither library guards past the first character, and
whether such a guard is complete turns on spreadsheet parsing no test here reaches, so that
residual is accepted. · A hardened JSON parser in place of `JSON.parse`: it throws one `SyntaxError`
for the whole text, where the report addresses every issue by table, row and field. · Quote maps as
`Map` or null-prototype objects, OWASP's remedy: a `Map` turns every read into `.get` and needs
converting at both ends of the JSON backup, which cannot hold one; a null-prototype object does not
survive the store or the backup, since `structuredClone` and a JSON round trip both return an
ordinary object, so that route is an `Object.hasOwn` read at every site that reads a map by an asset id, plus a guard
to keep them that way. One refusal at the only door for such an id covers every file imported from
now on. · Storing the resolved colour: it cannot represent "follow the system". · A `system`
language: an OS guess would rewrite every figure on screen (*Language, numbers, fonts*). · The theme
on the account, as Mastodon and Grafana keep the colour scheme, GitLab its colour mode on the user's
row and VS Code its colour theme among the user settings it syncs: it can defer to an answer each
device's platform gives for itself, the owner ruled it the device's, and with `system` the default a
person who never picks one sees each device's own. · A copy of the language alone: the rail and the
nav groups also paint before the account answers. · Filling an empty account from the device's copy:
the copy outlives a sign-out, so a new account on that device would inherit the last one's choices
and, in its skipped coupons, that account's asset ids. · Cancelling the view's read when a setting
changes: a page's first read would be left with no answer. · Putting only what the account changed
since its last answer on the copy: a write that failed would never be put right. · A leading edge on
the wait: a run of changes would cost two requests. · Keeping a list changed before the first answer, by
putting its changed key on the answer's list: the copy would compare two lists to find the key, for a
change made in the moments before the answer. · A settings table of typed columns, GitLab's
and Discourse's shape: each new setting becomes a migration, its default and its CHECK each a
further statement and the CHECK only `NOT VALID`, to hold what the sanitiser already holds on every
read. · `jsonb` for the column: supported with no index, nothing queries inside the settings, and a
column's type is an alteration DSQL cannot make later — the reason `bond_terms` holds its schedule
as text. · A stored reduced-motion switch, as Mastodon keeps one: the OS already holds the answer,
and this app obeys it everywhere (*Interaction rules*).

## Derived figures and the seed
**Decision.** Every portfolio figure is derived from stored data and none is hard-coded; value at a
date is `units(a, D) × price(a, D)`, the price being the latest observation at or before D from
either source, the user's or the archive's, the newer winning and the user's on a same-day tie, so
nothing is prefilled because nothing is written. The server stores per-unit prices and
the app reads what it derives (*Cloud target*): core rebuilds the series from the ledger and both
sources' per-unit prices, and `GET /view` serves it, one snapshot per grid day from the first that values anything —
every day a held asset is observed on, every transaction day, and the day before each period opens,
resolved by the window composer — each asset at that day's units × price, rounded once to the
kopeck as the figure is made, and no save time. The latest grid day closes every window, so a
transaction dated after the last observation closes them at carried prices, a full exit at none;
no grid day falls after the caller's day, so a transaction or a price dated later adds none, and
`buildView` reads the ledger to that day (`ledgerAsOf`), the server's Kyiv day when the API answers
(*Metric families and windows*), so a
transaction or a quote snapshot dated after it counts in none of the view's figures until its day, the
next payouts' projection included, so a sale entered ahead of a coupon's date leaves that coupon
projected until the sale's day; an asset whose only buy is dated ahead composes as one with no
transaction yet; the readers that keep every row are named under *Metric families and windows*. A
position the ledger holds none of that day has no quote, as the quotes form asks for none, and every figure that
values it reads 0 from the ledger; one the ledger cannot count, or a held one no source has observed at or
before the day, is absent, never 0. Each quote names the
observation that priced it, its date and its source, so a carried price can be told from one
observed that day; how it renders is #64's. A bond's price carried across a coupon's payment date
is the price before it, cum that coupon, beside the coupon already in cash until the next
observation; the flag is what tells it. Every golden ledger whose quotes a per-unit price can
express, the seed among them, rebuilds to a series holding every quote it stored, and every
composer's output over every period is pinned to the stored series' but for the figures a carried
price predicts — a day quoting some held positions and not others, which the rest complete at their
carried price — listed per ledger, exactly in each snapshot's own quote order and to float noise in
the store's order, since the composers sum in key order; on a ledger with archive rows every figure
that moves is listed under the rule that moves it. The app shows none of those moves:
`src/hooks/slices.test.ts` holds the slice of each analytics screen and of the capital card, the
Yield curve and each page of the Balances table to the composers over the stored rows on every
golden ledger, so the seed's newest stored day, which quotes one position, still leaves the
rest awaiting on Balances, whose chart ends on the last complete snapshot. Beside that chart `GET /view`
serves each asset's value series, `balances.byAsset`: one row per snapshot day, the asset keyed
from its first purchase on with its Balances cell, 0 on a day the ledger holds none, and no key on
a day it is held, or cannot be counted, and no source has priced, so a line breaks there instead of
dropping to 0. Automation stays suggest-only wherever the app
still decides: the user's Save is the sole write path. A hand-entered value is MARKED; an archive
one is not.
The seed also exists as a backup file, `buildSeedBackup`, under fixed uuids, since the API's door
takes no id like `'asset-1'` or `'d1'`; `seed.test.ts` pins them, and that the file rebuilds the
seed's own ledger and series. The app seeds nothing, at boot or after an erase: a profile holds the
seed only once it has imported that file, and an empty store stays empty.
**Why.** The seed exists as the reference the pinned figures reproduce, and it reconciles by
construction rather than through exclusion rules — which is why its pinned figures MAY move when the
ledger model requires it. The identity was proven before the archive joined, so each figure the
join and its carried prices move is listed, not absorbed. Every mature tool reads a price at a date
as the latest at or before it — Beancount bisects its price list, hledger reads the price "on or
before the valuation date", DuckDB's AsOf join and GnuCash's nearest-before lookup do the same, and
Portfolio Performance's daily index values each security that way on every calendar day — where
carrying the ₴ value valued a late buy at nothing until its day was quoted, the seam
`headlineTotalAsOf` describes. The newer observation wins whatever its source because an OVDP price
drops ex-coupon on the payment date (*Metric families and windows*), and a carried pre-coupon user
price beside the coupon already recorded counts it twice; the user's wins a tie as hledger's P
directive and GnuCash's price-editor source do. A carried price is flagged, not capped: regulators
ask for stale-price monitoring, not a cutoff (SEC Rule 2a-5, GIPS 2020 2.A.21), and Ghostfolio
stores its carried prices distinguished by `isCarriedForward`. The window bounds sit on the grid
because the opening position is read the day before the window opens and the close on its last
day, and a point there values that day's units where the last stored value before it valued another
day's; transaction days because units and cash move then; an observation of an asset held none of
makes no day, since the archive captures a fund sold out or not yet bought every night, and each
such night would add a point at the held positions' carried prices. No grid day falls after the
caller's day because one would close every window in the future, at a carried price or at one
observed ahead of the day. Ghostfolio ends every range but a calendar year at `endOfDay(new Date())`
when no end is given, and Portfolio Performance's last-X, since-X, month-to-date and year-to-date periods
end on the day they are relative to; unlike both, the caller's day is a grid day only when
something is observed or transacted on it, so a window closes on the latest grid day at or before
it. The ledger is cut before the composers run, at `buildView`'s entry, so every composer keeps its
signature and the
golden master, which runs the composers directly, pins what each did; a row ahead is absent rather
than counted as of its date because it is entered ahead on purpose — a coupon known to be coming, a
planned deposit — and Ghostfolio tags such an activity a draft and leaves drafts out of every
portfolio read, hledger-ui hides future-dated transactions by default, and Portfolio Performance counts
only the transactions inside the reporting period. A ₴ figure is kopeck-grained, as Portfolio Performance rounds a position's value
to the currency's minor unit once, at valuation; unrounded, a value divided into a price and
multiplied back carries float noise into every figure built on it. A non-zero quote of a position
the ledger holds none of has no per-unit price that reproduces it, so a ledger carrying one is not
expressible. The lookup is silent, so without the mark an observed value and a carried one read
identically. The per-asset series rides in the view because drawing a line per asset from the
paged Balances read is the Chatty I/O antipattern; it is one row per day, every asset beside the
date, because a line breaks only where a row stands without the value — recharts' and Chart.js's
null point — and Grafana's data plane inserts nulls so every series in a wide frame shares one
time field.
**Rejected.** A minimal purpose-built fixture: checkpoints that move with the fixture cannot catch a
regression · A 0 for a held asset no source has priced yet: the corruption `quotesAsOf` refuses · A
quote without its observation: a carried price could not be told from an observed one, and the mark
would have nothing to read · Valuing every calendar day, as Portfolio Performance does: the grid is
where the data and the readers are, and a linked portfolio gets a day per archive capture anyway ·
The user's price first wherever it is, as a `coalesce` reads: a carried user price outranking a
newer archive one is Ghostfolio's #7775 · A cutoff on how far a price carries: the flag is the
reader's to act on · Valuing a position before its first price at that first price, as Portfolio
Performance does: a price from after the day is no observation of it · A 0 quote for a position held
none of, before its first unit or after its last: Balances would show it on every such day as a
saved quote of a position not held, marked, and Portfolio Performance's snapshot holds no position
of 0 shares · Refusing a date ahead at entry, or a hint in the forms: rows are entered ahead on
purpose · A cut inside each composer: every composer would make it, and one that did not would be
#358's disagreement again, where a cut made before the composers run is one no composer can miss.

## Metric families and windows
**Decision.** Two metric families, both permanent and never conflated: capital gain and total
return. The annualized column divides every row by ONE span, the selected window's, and a row whose
holding falls well short of it renders muted; the «Атрибути» item's dashed expected reference alone
takes the item's own span, the stored expected return a year counted linearly from 0 % on its line's
first day, a total-return rate drawn beside a capital-gain line with the gap named (wave 35's
`attributes-chart.md`); per-asset XIRR is the money-weighted column, and its
annualization mark tests the WINDOW's length, not the asset's. A window's opening position is valued
the day BEFORE it opens; on the rebuilt series that day, when it values anything, and the closing
day are grid days, carried where nothing was observed on them, so the opening position is read off
a point rather than off the last value before it. Where the rule below leaves a position ABSENT on that day, `/yield` starts
it late: its window opens the day after the first snapshot inside the window, before its last day,
to quote it while the ledger holds units of it, or cannot count them, its opening is that quote, and
its row, its line and its short-basis mark start there; one no such snapshot quotes keeps its basis,
its row and its line absent over the window. Units are `Σ quantity deltas` over the
ledger, never a stored total, each
quantity counted as a whole number of 1e-8 units; a position's value counts at a date only while
the ledger holds units of it then, on its last quote's own day, and on the
last valuation day, so a sold-out one counts its proceeds alone and one whose units the ledger
cannot count on those days keeps its last quote; Balances and `/yield`'s curve read each snapshot by that rule on
its own day, and a Balances cell shows a stored quote the rule leaves out, marked, the mark meaning only
that, while on the series rebuilt from per-unit prices a position held none of has no quote and its
cell reads «—», unmarked; a day asks for an asset's quote only while the ledger holds units of it, or, where it cannot
count them, from its first purchase on, and Balances' complete row and `/`'s progress pill ask by
that one rule, which `/`'s pending-change block counts by too, and the quote-missing reminder asks by
it of an asset with no Inzhur link alone, as the archive prices a linked one; a coupon
or a redemption is owed only while the ledger
holds units at the end of the day before its date, or cannot count them, and the coupon and
maturity reminders, `/`'s coupon card, `/attributes`' next coupon, the next payouts on Overview and
Payouts, and Seasonality's expected coupons and coupon-season card pass one it held none of; a
position held, or uncounted, that no snapshot values, never quoted, or bought after its
last quote's day or the last valuation day held none of it, has its own value, share and capital gain
ABSENT and the rebalance plan proposes nothing for it, while one the ledger holds none of, or that
no row moves and no snapshot quotes, is worth 0; the close of Overview's capital gain and of
`/yield`'s table counts units to the ledger's last row, where their flows end too, and the ledger
`buildView` hands them ends on the caller's day (*Derived figures and the seed*), though its
quotes stop at the window's end; free
cash AT A DATE is the ledger's signed sum up to it, a payout contributing
`amount − coalesce(tax_withheld, 0)`; a coupon derives from its RATE. A withholding is a FIELD on
the payout it was taken from, never a row of its own. Nothing bounds free cash, so a share is taken
only of a USABLE total, positive and finite, only while free cash is at or above zero, and only of a
value at or above zero; otherwise it is ABSENT and renders «—» with the accessible name "cannot be computed", and the rebalance plan
proposes nothing. Free cash below zero or unreadable carries a `warn` warning on every screen
that shows a share. Every display formatter renders a non-finite figure as «—», whatever produced
it; a field's own value stays the field boundary's. A bond's price ON the payment date of a coupon
before maturity is EX that coupon: the DCF re-derivation (`futureFlows`) discounts only flows
strictly after the pricing date, and a quote suggested for that date already deducts the coupon.
Every figure of the eight analytics screens but the capital card and `/`'s yield
card is the view's, which `buildView` cuts at the caller's day: the Kyiv day the server reads, the view being
read again when `useToday()`, one clock every reader shares, finds a new local day (the tag it is
answered under names the Kyiv day, so a view that has not moved costs a 304), so Balances lists the
snapshots and the Payouts log the payouts dated on or before today; the reminders, the coupon due
cards, both forms, the ledger on `/transactions`, the delete counts, the export and the import
preview read every row.
**Why.** The day before is the only boundary at which each transaction counts exactly once, and it
makes the full history collapse onto its unwindowed twin. A late start reads its opening off a price
the store holds, as Morningstar starts a fund's return at its first priced month and MSCI includes a
security at its first close: a later price carried back, or the purchase price, values a day no
observation covers, and leaving out a position held throughout drops it from a period it was in. Capital gain is realized plus unrealized,
and the unrealized half is measured only on what is still held; `quotesAsOf` merges snapshots, so a
last quote outlives its sale and would count it twice. A snapshot dated after the sale can still
quote the position, the same double count one day at a time; `buildBalanceRow` shows it because a
listed day's cells hide nothing stored, and the mark says the total left it out. A per-unit price stored on
a day a later sale emptied values the units held, none, so the rebuilt series has no quote there to
show; its price stays in the store, since a `snapshot.patch` on that day leaves every price it does
not name, until a patch names it `null` or a `snapshot.delete` or `.move` on that day, and
*Cloud target* says how `GET /state` carries it. A snapshot stores a value, not a price
per unit: a quote taken on a day the ledger held none values none of the units bought later,
wherever the latest snapshot falls, and a last valuation day that held none values the position at
nothing, so units bought after it wait for their own quote; the rebuilt series carries prices, not
values, so on it a late buy is valued from its own day, and these rules say what a stored ₴
snapshot can say. The quotes screen's baseline is priced as that series would price the day before
anything is observed on it, the units held on the day at the latest price before it from either
source, so a trade since that price is no change there. The suggested quote carries that baseline
forward at the same count: its daily accrual and every coupon it subtracts for the gap are the
drafted day's units' coupon, whatever the position held on a coupon's own record date — a bond's
dirty price climbs and drops per unit, and a position follows that path at one count. A reader that
asked for a quote of a position no longer held would nag every day after a sell-out or a maturity,
for a quote the total then leaves out; Portfolio Performance's held-securities price update asks
only for the positions in that day's snapshot, which holds none with 0 shares. The NBU depository
pays a coupon or a redemption to the holders it fixes at the end of the operational day before the
payment date
(`reference/OVDP-COUPON-STRUCTURE.md`), so a holder who sold by then is owed nothing, and a
reminder would ask for a payout that never comes; the calendar day before differs from it only
across a non-working day, when the depository settles nothing. Fractional quantities summed as floats
can miss 0 after a full sale: a residue above it reads as held, and the feed reads one below it as
more sold than bought; whole 1e-8 units sum exactly, and 1e-8 is Portfolio Performance's share
precision. A stored coupon amount goes stale on the
next purchase where a rate does not; tax runs the other way, rates changing, so a computed
withholding eventually lies where a recorded one cannot. The withholding is READ off the payout
rather than skipped, which is two columns of one row and not an exclusion returning by another
door; without it free cash overstates by every hryvnia ever withheld, and per-asset XIRR silently
turns from net to gross. A share off a negative total reads in the hundreds of percent, a top-up
off one is a negative buy, and `Intl` prints `NaN` as a word — each keeps rendering and keeps being
wrong, where an absent figure says it cannot be computed. Negative cash that leaves the total
positive still shrinks it: the shares sum past 100 %, a deep enough shortfall puts one past it
alone, and the plan trims off the shortfall. The «—» alone is silent about the cause; the ledger is
the cause nothing else can see, so a short ledger is named. An unvalued position read as 0 is a
total loss and a buy of its whole target, from its first buy until its day is quoted; one the
ledger holds none of is a known 0, which is how a new asset's first buy is proposed. Ex on the
payment date is the provider's own convention, OBSERVED across a coupon boundary in the archive
rather than inferred: each row there fits its own date, and the step lands on the payment date
itself, the one date where ex and cum disagree, which confirms `futureFlows`' same-day rule.
**Rejected.** Per-asset annualization: a fixed-coupon bond would beat its own contract, and XIRR is
already the per-asset answer. · A stored balance beside the derived one: no screen ever let anyone
enter the observation, so the second source of truth could only ever carry the previous figure
forward, and a chip comparing the two reported a gap neither of them could close. · Dropping the
closing quote of any asset sold in a window: it zeroed a part-sold position. · Counting a flow
due on the pricing date: on such a payment date the provider's quote misses that reading by the
whole coupon. · Valuing an unquoted position at cost: it changes total capital on every screen and
rewrites the documented seam, where a buy lowers it until its day is quoted. · A decimal library
for units: a runtime dependency in the pure package the app and the server both bundle. · A
tolerance in each closed-position test: the residue would still reach every figure that multiplies
units. · Testing the last quote's own day in place of the last valuation day: the quote of a
sold-out holding would value a different one bought back after a day that held none. · A cut in
each screen: every screen would make it, and one that did not would disagree with the rest about
the same figure; the cut is `buildView`'s, and `src/one-composer.test.ts` holds each reader to a
slice of the view.

## Coupon cadence
**Decision.** Where a linked bond's published payment dates are passed, a roll lands on the first of
them past the payout dedupe window of the date it steps off. When the date stepped off is not within
the window of a published one, the first stands only up to half a period past the period's step, or
the roll steps instead; a schedule with no period has no step to bound it. Where the dates are
passed, the walk starts on the published date the stored coupon date stands for: the nearest within
half a period, the earlier at an equal distance, and the maturity in place of one past it. With none
that near, or a schedule with no period, the stored date stands and the roll bridges from it. A
semiannual roll handed the dates steps off the published date the date it is handed stands for, by
the same rule, and reports the bond matured where that is the maturity. So for a semiannual bond the
confirm on `/`, which rolls off the date its card offered, does not move `nextCoupon` onto the
published date a hand edit's payout records, and the payout keeps the offered date. A monthly or
quarterly roll steps off the date as handed, so a hand edit more than the dedupe window off a
published date still rolls onto it: the bridge measures half a period off the date before, and month
lengths differ, so that half can be shorter than the half the start reaches from the date after, and
a mapped step could pass a date the walk bridged short of. The maturity a walk falls back to with no
coupon date stored is not mapped. A payout recorded within the
dedupe window of the stored date settles the occurrence the stored date stands for, unless another
published date within the window of the payout, owed and with no other payout beside it, claims the
payout. Otherwise the walk takes a payout, and a skipped date as it takes a payout's, as every
occurrence within the dedupe window of it, until a payout names its coupon; a Skip never counts as
the other payout that pays a claimant. That is unambiguous while a bond's payment dates sit further
apart than the alias reaches, four times the window, which the feed-fixture test holds for every bond
the captures list. A Skip passes
every occurrence within the window of the skipped date; the reminders and `/`'s coupon card read the
walk that way, with the dismissals and no dates. Where the walk is handed both the dismissals and
the dates, which no reader is yet, a Skip within the window of the stored date settles the
occurrence the stored date stands for, unless another published date would claim a payout on the
skipped date.
Nothing writes the start back: it is derived at every read. `/view`'s build passes
the archive's dates to the walk behind the next payouts on Overview and Payouts, `/attributes`' next
coupon, and Seasonality's expected coupons and coupon-season card; the confirm's roll on `/` and the
gap a suggested quote subtracts pass the feed's. The reminders, the occurrence `/`'s coupon card
asks about and the composers as the screens call them pass none until the app reads `/view`. Where
no published date is taken, a semiannual fixed coupon steps `OVDP_COUPON_PERIOD_DAYS` from the
stored date: in the walk, the gap a suggested quote subtracts, save the fold onto the maturity
below, and the confirm's roll on `/`. For a
semiannual coupon with the dates passed, the gap counts forward from the start through the same roll,
the step that bridges to the first date served included, and a date inside the dedupe window of the
last date it took is that payment. Behind the start it steps back as the roll steps forward: onto the
latest published date before the dedupe window of the date it steps from, which off the published
dates stands only up to half a period before the step back, else the step back. Before the first
date served the step back is the period, as without the dates, so a coupon paid where an issue's
period departs from the step, or one a roll bridged to, is placed off its day; the ledger read below
for a start on the maturity is the one exception. From a stored date no calendar has, a start
clamped onto a maturity no calendar has, or a schedule other than semiannual, the gap counts the
published dates as given. A step past the maturity, or one falling short of it by no more than twice
the payout dedupe window, lands on the maturity, so the final period absorbs a short stub. Without
the dates, a semiannual stored date inside the dedupe window before the maturity and the maturity
are one coupon: the gap starts on the maturity, as once the confirm rolls onto it, so it counts the
coupon there, and the coupon before as for a start on the maturity. The walk, the reminders and
`/`'s coupon card still offer the stored date, and the confirm records it and rolls from it onto the
maturity. A Skip of it, as a payout on it, settles the maturity's coupon too, so the reminders and
`/`'s coupon card then offer no coupon.
The schedule's months name each occurrence by the month of its place in the first year's cycle,
and the final coupon, paid with the principal, by its own. Without the dates the gap counts back
from its start in the same steps. Where the start is the maturity, folded or clamped onto, and
no published date answers the first step back, the coupon before it is the latest one recorded in the
ledger, where one is, dated by its first entry. A monthly or
quarterly coupon keeps the month grid, whose roll clamps to a shorter month's last day and onto the
maturity. Without the dates, from a stored date not past the maturity, the grid's gap stops at the
maturity. On a maturity the calendar has, it counts the final coupon there, and takes a grid date
inside the dedupe window before the maturity and the maturity as one coupon, counted on the
maturity. On and past a maturity no calendar has it counts nothing, as the walk owes nothing there.
The gap's grid keeps the stored date's day of the month, clamped only in a shorter month, while the
roll steps on from the day it clamped to. After such a clamp the walk can
offer an earlier day outside the window where the grid date is inside it, and name two payments
where the gap counts one. Otherwise the walk, the reminders and `/`'s coupon card offer that grid
date, and the confirm records it and rolls from it onto the maturity. From a stored date on the
maturity, the grid behind it is dated by a payout the ledger records within a period before the
maturity, each payout dated by its first entry. That is the latest before the maturity's dedupe
window. Where none is there, or it lies no more than the window after a period before the latest
inside the window, it is the latest inside the window. The grid steps back whole periods from it, and
where it sits inside the window it is the final coupon, counted on the maturity. With none recorded,
the grid steps back from the maturity. A stored date past the
maturity is not folded onto it: the grid counts it once and nothing after it, as the semiannual gap
does, while the grid behind it counts as before, a grid date between the maturity and it included.
**Why.** Resolution No. 80 sets an OVDP coupon as a fixed amount per period, the number of periods a
year being the issuer's ([80-2001-п](https://zakon.rada.gov.ua/laws/show/80-2001-%D0%BF)), and an
issue's published dates are spaced by one fixed period, which the feed-fixture test in
`accrual.test.ts` measures. A month grid misses most of the provider's dates, and clamping a 31st
to a shorter month moves every later date for good. A period counted in days has no month end:
QuantLib applies its end-of-month rule only to tenors in months or years
([schedule.cpp](https://github.com/lballabio/QuantLib/blob/master/ql/time/schedule.cpp)). A fixed
step can land just short of a maturity off its grid; Strata's `SMART_FINAL` combines a final stub
of less than 7 days with the period before it and keeps one of 7 days or more
([StubConvention.java](https://github.com/OpenGamma/Strata/blob/main/modules/basics/src/main/java/com/opengamma/strata/basics/schedule/StubConvention.java)).
The fold here is wider because a recorded payout settles every occurrence within the dedupe window
of it: a final period up to twice that could be settled at both ends by one payout, and its coupon
and principal never offered. Without the dates, no semiannual step lands inside the window before
the maturity, so only a stored date can sit there, and the walk takes a payout on it for the
maturity's too and names one payment. Starting the gap on the maturity counts it before the confirm
as after it. A grid date can land inside that window, and a payout on it settles the maturity too,
so the grid's gap counts the two as one payment, as the walk does where it offers the same date. From
a date on or past the maturity the roll reports the bond matured, so the walk offers a stored date
past it alone and nothing after it, as nothing steps on from a date past a schedule's end: QuantLib's
`Schedule` refuses a first date past the termination date
([schedule.cpp](https://github.com/lballabio/QuantLib/blob/966a4cc101049ca36a888b2ce223aa96d3f3b22d/ql/time/schedule.cpp#L124-L130)).
Behind such a date the gap still counts the grid, a date past the maturity included, as the
semiannual step back does. An
OVDP pays its final coupon with the principal on the maturity date: every bond in the feed captures
makes its last payment on its maturity, which the feed-fixture test in
`accrual.test.ts` measures. The price drops on the day the coupon is paid, so the gap places the one
coupon there. Seasonality adds a whole coupon for each month the schedule names, and
fixed-day steps cross month ends over the years, so naming each occurrence's own month would count
a semiannual coupon three or four times a year. Behind a stored date on the grid, the grid's date is
the coupon's, whatever day a payout was entered on. A fold or a clamp leaves no step back from the
maturity, and the confirm records each payout on its occurrence's date before it rolls. On a month
grid the roll onto the maturity also loses the day the grid pays on, and the schedule standards keep
the date a final stub starts from as a datum of its own: QuantLib's
backward schedule steps whole tenors back from a given next-to-last date, and from the termination
date without one
([schedule.cpp](https://github.com/lballabio/QuantLib/blob/966a4cc101049ca36a888b2ce223aa96d3f3b22d/ql/time/schedule.cpp#L195-L205));
Strata's `lastRegularEndDate` is the start of the final stub, the end date in its absence
([PeriodicSchedule.java](https://github.com/OpenGamma/Strata/blob/main/modules/basics/src/main/java/com/opengamma/strata/basics/schedule/PeriodicSchedule.java));
FpML's `lastRegularPeriodEndDate` is given only where a final stub exists
([CalculationPeriodDates](https://www.fpml.org/spec/fpml-5-6-1-wd-1/html/confirmation/schemaDocumentation/schemas/fpml-ird-5-6_xsd/complexTypes/CalculationPeriodDates/lastRegularPeriodEndDate.html)).
The app stores none, and the ledger holds it: the payout the confirm recorded on the grid date. The
confirm rolls onto the maturity from a grid date a period or less before it, so the read reaches no
further back. A payout inside the maturity's window settles the maturity itself, so the semiannual
read leaves it out. A month grid's last date can sit inside that window, and then the payouts within
the period cannot always tell its payout from a final coupon entered early: a late hand entry of the
coupon before it, which the walk takes for that coupon within the dedupe window, can write the same
dates. Read that way, the payout inside the window is the last grid date's, the owner's choice over
the early final coupon. A later entry, which the walk does not take for its coupon, can write the
same dates too, and is read as the early final coupon. The fixed
step still misses where an issue's period departs from it, as one listed bond's does
(`reference/OVDP-COUPON-STRUCTURE.md`), and the record date moves with it, so a trade dated between
the two record dates is judged on the wrong one. With the dates, a semiannual gap counts forward of
the start the dates the walk given them steps through, one per dedupe window, as a payout settles
every occurrence within the window of it; behind the start, down to the first date served, its steps
mirror the roll's. The feed captures still list each payment made in the days before them, so a gap
ending beside a recent payment finds it published. A schedule
other than semiannual keeps the published dates as given: the bonds the feed serves are spaced by
the semiannual period, which the feed-fixture test measures. A published date inside the
dedupe window of the date stepped off is that same occurrence, as `couponRecorded` takes a payout inside it for it, so a
roll off a date beside a published one, short of the last, passes that occurrence. The provider
drops a bond's older payments, so the dates served can start a period or more after the stored date,
or after the paid date a confirm on `/` rolls off. A next date more than half a period past the step
leaves at least one payment out between, so the step bridges to it; a nearer one is the step's own
occurrence. From a date still listed none between can have been dropped, so nothing bounds the roll.
QuantLib's `Schedule` takes any list of dates beside its rule-based form, as the roll takes the
published dates beside its step
([schedule.hpp](https://github.com/lballabio/QuantLib/blob/master/ql/time/schedule.hpp)).
The stored date is an estimate of a payment, not a reference instant: the form fills it from the
feed, a confirm made without the feed steps the period and lands beside a published date where the
issue's period departs from the step, and a hand edit can land further. A changed date is the same
payment — every message about one interest event carries the same event reference (SMPG Corporate
Actions Global Market Practice Part 1, §3.6.2,
[docx](https://www.smpg.info/sites/smpg/files/files/2026-03/1_SMPG_CA_GMP_Part_1_SR2026_ISO20022_v1.0_0.docx))
— and the information the issuer CSD provides is the golden source, which investor CSDs and
custodians must not change (ECB AMI-SeCo SCoRE Corporate Actions rulebook, Standard 3,
[pdf](https://www.ecb.europa.eu/press/intro/publications/pdf/ecb.amiseco202512_scorecarulebook.en.pdf)).
The stored date's period overlaps most the published period ending nearest it, and by at least half
only within half a period, so that is the date it names. Half a period is measured as the bridge
measures it, on the step from the stored date, which a month-end clamp shortens. A tie has to be
named — pandas' `merge_asof` breaks one to the earlier key and polars' `join_asof` to the later
([join.pyx](https://github.com/pandas-dev/pandas/blob/v3.0.6/pandas/_libs/join.pyx),
[asof/mod.rs](https://github.com/pola-rs/polars/blob/py-2.0.0/crates/polars-ops/src/frame/join/asof/mod.rs))
— and the earlier date shows a payment rather than hiding one, as an unpaid income event stays
pending. The stored date's alias gives a payout to one payment, as Actual Budget's import matcher
claims each candidate once
([sync.ts](https://unpkg.com/@actual-app/core@26.10.0/src/server/accounts/sync.ts)): a payout
beside the stored date goes to the start unless another owed and unpaid published date beside it
claims it. The walk's own match stays the window, as Actual's schedules mark an occurrence paid by
any transaction in reach, though their source names the hazard where occurrences sit close: a
lookback "would cause yesterday's transaction to falsely match today's occurrence"
([schedules.ts](https://unpkg.com/@actual-app/core@26.10.0/src/shared/schedules.ts)). One payout
settles two published dates only within twice the window of each other, and the alias hands it to
another only within four times the window of the start: the payout within the window of the stored
date, the claimant within the window of the payout, and the start no further from the stored date
than the claimant. No period Resolution No. 80 sets brings dates that close: a coupon period of three
months for the long-term issues with early redemption and the amortising ones, of six for the rest,
an amortising bond repaid "в момент здійснення купонних платежів", and an early redemption falling
only on "одна з дат, на які здійснюються купонні платежі". The feed-fixture test holds every bond the
captures list, the offer page's included, to dates further apart than the alias reaches; a bond
first served later is not held. The
cost is accepted: a hand edit up to half a period past an unrecorded published date reopens that
date in the walk, and a payout recorded beside it, or beside the stored date and claimed by no other
date, settles it. A published date past the maturity yields the maturity, as the roll's own clamp
does.
**Rejected.** Storing a linked bond's dates on the asset: a copy that would not follow the archive's
later terms. · Counting the units within a tolerance window around a stepped date instead of taking
the published one: the record date would still be a guess. · The stored date as a fixed anchor for
the grid: it overloads the "Next coupon" field, and an edit silently rewrites the rule. · A month
grid keeping the first date's day: it changes none of the misses. · A stored roll convention for the
month-based schedules now: it reaches the asset row, the backup format, the CSV and the cluster's
schema, so it waits for the cutover. · A schedule's months bounded to its first year: a month the
position pays in again after a sale and a buy-back drops out. · Reading every coupon behind the
stored date off the ledger: a payout entered days late moves the coupon onto its own date, and an
earlier stray entry stands in for it. · Starting on the first published date on or after the stored
one: that is how a schedule finds the next coupon after a settlement date, a reference instant
(QuantLib's `Schedule::nextDate` is a lower bound), and it skips the date a confirm's step landed a
day past. · The payout dedupe window alone as the start's reach: a posting-lag tolerance for matching
cash to an event, and outside it a changed date becomes a second payment. · A stored identity, the
published date the pointer stands for, kept through hand edits (RFC 5545's `RECURRENCE-ID`, MT564's
`CORP`): a field on the asset row, the backup format, the CSV and the cluster's schema, which waits
for the cutover, and a confirm made without the feed would still need the nearest date as its
fallback. · Giving a payout beside the stored date to the published date nearest the payout, or to
none when another is beside it: a late payout for the start goes to a date already paid or not owed.
· Counting behind the start the published dates, then stepping back only from the earliest of them:
a start past the last date served loses the steps the roll took to reach it. · The confirm recording
the payout on the published date instead of the offered one: the card shows the offered date and says
history is never rewritten, so the row would carry a date the user did not confirm. · `/` offering
the published date: its walk passing the dates waits for the app reading `/view`, as above. · Without
the dates, counting the one coupon on the stored date inside the window before the maturity: it is
the date the walk offers and the confirm records, and the merge with the dates keeps its first date,
but it sits up to the window before the day the price drops. · Matching payouts to occurrences one to
one now, nearest first and each claimed once, as the alias claims: it rewrites the predicate the walk,
the reminders and a payout's rollback all read, for a shape no period Resolution No. 80 sets
produces, and a payout naming its coupon replaces the window where it is present.

## Language, numbers, fonts
**Decision.** Ukrainian is the default language, English the second, and the number grammar
separates completely per language: Ukrainian groups on whitespace and reads both `,` and `.` as the
decimal, English keeps the comma as grouping, and when both marks appear the last one is the
decimal. A currency token beside the number is dropped before the grammar reads it; a token alone or
any other letter is not, so `12abc` stays refused. The ₴/$ toggle converts the DISPLAY of headline
KPIs and the sidebar capital only, at the rate `/view` serves (*External sources*) and to «—» where
it serves none; tables stay in ₴, and dates are `dd.MM.yyyy`. Faces: Manrope
(`--font-sans`, which `body` reads) for headings, prose, labels, nav, buttons and KPI figures,
JetBrains Mono (`--font-mono`) for data: tables, figures in rows, fields, chart text and IDs; `td`,
row headers and native fields take it by element; the rest, Select and DatePicker among them, by
`font-mono`. `body` sets
`font-variant-numeric: tabular-nums`. Google's button alone takes Google Sans Medium at 14/20, the
face and the size Google's guidelines fix for it (`type.md`); its Cyrillic subset carries the
Ukrainian label (*Auth model*).
Every size is a ROLE, a `--text-<role>` token carrying its own px line height: label 11/14, small
12/16, body 13/18, table 13/18, sub 15/20, h3 17/22, kpi 22/26 (600, −.01em) and title 26/32, plus
the display row, all 600 −.01em: the collapsed-header capital 18/23, the «Атрибути» hero 36/44, and
/overview's capital 46/52 (32/40 below md), tiles 30/36 and «Отриманий дохід» 24/32, their line
heights Material 3's steps (androidx `TypeScaleTokens`), as the hero's is. A tile figure that will
not fit steps the four tiles down to kpi, then h3, together, K2's −.01em kept, and past h3 the grid
drops columns, the size decided again from the top; a fluid size or a compact figure would break the
role table or lose the exact figure (`kpi-figure-fit.md`). The label has two recipes:
caps at +.12em and 500 for section titles, sidebar groups, column heads and the source over the
archive's hero, which names the card's subject, not the figure; sentence case at +.04em and 600 for
a label over a figure. A kpi or display figure in money sets its unit apart (K2): the
digits at the role in their sign colour, the ₴ or $ at 70 % (`--text-unit`), 500, `muted`, .18em
from them. `makeFormat` hands the figure back in parts that join to the one string, and
`src/components/ui/Amount.tsx` draws them, keeping the Ukrainian NBSP in the text and narrowing it to
.18em with `word-spacing`. Tables, the sidebar's one-line capital and inline amounts keep one
string. Nothing renders under 11 px; fields stay 16 below md. `src/type-census.test.ts` reads every
file of `src` and refuses any size, line height or tracking off the roles, the fields' 16 and
Google's button aside. A field holding an unsaved number STORES A LANGUAGE-FREE
SPELLING and derives what it shows. A mark the typist PRESSES is read as this language's own; a mark
that ARRIVES BY PASTE is read by the grammar, the only way to keep refusing a European `1234,567`
under English.
**Why.** A face without Cyrillic drops the app into a system fallback the moment the default
language applies. Manrope's figures are proportional and it ships `tnum`, so the one rule on `body`
is what buys the aligned KPI column, and `src/ui-face.test.ts` fails if the face and the rule are
ever separated. A missing rate is NaN rather than 0 or one held from before, so the display boundary
(*Metric families and windows*) renders every figure converted with it «—». Overview adds two cases
for what a «—» cannot carry: it paints a «—» `muted`, since it has no sign for a colour to name, and
a sentence built around the figure («+ … реінвестовано») gives way to the bare «—». The roles follow
Apple's macOS text styles (Subheadline 11/14, Title 2 17/22, Title 1 22/26, Large Title 26/32), and
11 is Apple's iOS minimum and M3's Label S. A px line height per role, never a box height, lets WCAG
1.4.12's spacing overrides grow the box rather than clip it. The header capital's 23 is the leading
Apple pairs with its one 18 pt style (iOS Title 3, Small), the same ratio as h3. The hero's 44 is
Material 3's display-small (36/44), and Carbon sets its 36 px step at 1.22. `body` takes the
body role's size alone: a px line height inherits as a length, so a box that set a size without its
role's line height would get an 18 px line box. The parts
follow `Intl.NumberFormat.formatToParts`, whose values concatenate to `format()`, so the copied text
and the screen reader's are unchanged. CSS Text 3 counts the NBSP as a word-separator, which is why
`word-spacing` can narrow Manrope's space to the signed .18em without dropping the character. The
unit takes a zero line height: an inherited px line would set the smaller glyph lower and grow the
figure's line box.
**Rejected.** One locale-blind parser: what a field SHOWS must be what its parser READS. · Judging a
pasted mark the way a typed one is judged: it turns a refusal into a silent thousandfold. · A
conversion at a default rate or one held from an earlier answer: a figure at a rate nobody served is
a wrong number that reads as a right one. · The sidebar's legal line at 11/14.25: no published scale
pairs 11 with it, and the census would carry a permanent exception. · Holding the header capital's
1.15, or the hero's 1.05: both are under the 120 % floor of book typography's line-spacing range. · K1, the unit at full
size: at display sizes the ₴ competes with the digits. · K3, the decimals at 70 % as well: they read as less
true. · Dropping the NBSP and spacing the unit by margin: the figure's text would stop being the
string every other surface prints.

## Shape system
**Decision.** Nothing in the app is a capsule. A standalone control takes `round(min(w, h) × 0.26)`
off its SHORT side; a box nested against a parent's corner takes `outer = inner + gap`, the gap
being padding plus any border. A segmented control is both at once — segment proportional, track
concentric. A full-bleed bar takes square corners. Only asset avatars and colour dots stay round.
The logo's plate takes the rule; the «q» inside it is drawn geometry. The rule binds controls
and surfaces, not data marks: a chart's bar takes a fixed 4 on the corners its wave rounds, and
its baseline stays square. A placeholder's chart block stands in for the plot, not a surface: it
takes a fixed 6 wherever it nests. Measure the RENDERED
height, never the class list. A control whose label wraps keeps the radius
of its one-line height, as Primer's wrapping button keeps its own.
**Why.** Proportional describes an object and concentric describes containment, so reaching for the
wrong one gives an answer that looks derived while being arbitrary. A data mark's radius is read as
data, so it stays small and does not grow with the mark (eBay Playbook, Polaris Viz). A skeleton
takes one small radius whatever it nests in (MUI, Ant Design, Chakra), as Apple's concentric corner
falls back to a minimum.
**Rejected.** A track given its own proportional value: the two curves then diverge at every corner.
A chart's parts at the proportional value: parts of one bar would take different radii.

## Scrolling
**Decision.** Nothing scrolls with the platform's bar — every constrained box goes through
`Scroller`. Radix's Select owns its list's scroll element, so `Select` hands that element to
`Scroller` through `wrapViewport` (Radix's documented `Select.Viewport asChild` composition), and
that viewport takes no tab stop, because its rows are the focus targets. `scroll-census.test.ts`
refuses any class or inline style that scrolls a box outside `Scroller`.
The bar is the thumb's width, 6, and the thumb runs its full length at r2: `accent`,
`accent-hover` hovered and `accent-pressed` dragged, its sheen across the short side and the glass
knob's lit edge along the long side, with no drop: no platform shadows a thumb, and a 6 px bar
would blur. A 3 px rail at r1, half the thumb, is a layer centred inside the bar
on its true axis, half pixels and all, so the hit area stays the bar's 6. It takes the well's fill
and its own edge, `scroll-rail-edge`: the well's `ink` 8 % ring in light, 16 % in dark, where a
hairline reads weaker; the well's inset shadow is left out, as its blur fills a rail. Nothing
else is stroked or filled. The margin is 8, equal on all four sides, and the reserved gutter is
`2m + 6 − 4`, the 4 being the ring allowance; `max(8, ceil(R × (1 − 1/√2)))` guards a corner
rounder than any the app has. The gutter is the ScrollArea ROOT's padding: a caller that passes
`radius` reserves it on both inline sides, fixed; one that does not takes it on the side its bar
runs, while a bar shows. The rail's column, too narrow to hold it, and the top-anchored dialog
pass `overlay`, which floats the bar at the edge on a 2px margin instead. The page's own bar draws
the same rail and thumb through `::-webkit-scrollbar`, the standard `thin` pair only where those
rules do not exist. Under forced colours the thumb is
`CanvasText` and the rail `GrayText`, and the page keeps the platform's forced bar.
Every table scrolls in its own box on both axes (`TableBox`), with the header sticky at its top
(the owner's ruling). The box follows the ledger's rule: it fills the viewport down to 80 px from
its bottom, `max(200px, 100dvh − top − 80px)`, its top measured off the layout (`useDocumentTop`).
It reaches its card's edge, so the fixed gutter takes the card's padding's place. The header band
and the zebra are painted per cell, rounded at the row's ends, under one sticky `thead`.
The ledger takes the same band and zebra at md and up in its own box, and a record that runs over
more than one row is a `tbody` of its own, its zebra counted by type; below md it is a list of
two-line rows.
The archive panel's run log and spot check take the band and the zebra but no box: they sit
mid-page, and the page scrolls them (the owner's ruling).
**Why.** A square-cornered platform track cuts a rounded panel's corner, and takes layout width on
one OS and none on another, so a screen reflows differently per platform. Padding on the scrolling
element is INSIDE the scroll box: away from the ends of the range, content slides under the rail.
A restyled bar is the author's, so WCAG 1.4.11's 3 : 1 applies to its thumb: the body holds it
against the rail and every glass plane, and the light theme's lit edge falls short (`scroller-contrast.test.ts`). The bar's WCAG 2.5.8 spacing circle reaches into the content, a recorded shortfall of the owner's ruling. A non-`auto` `scrollbar-width` or `-color` silences every
`::-webkit-scrollbar` rule (MDN). The look is `controls.md` § Wave 28, with the owner's thumb of 6
and rail r1 from its amendment, and the thumb's edge from § Wave 38, The thumb follows the knob. An odd rail in an even thumb is centred at the cost of soft edges
below DPR 2, the owner's ruling over an integer floor off its axis; the native track's border floors to whole device pixels (CSS Values 4), so there the page's rail draws wider.
A header cannot stick to the page while a horizontal `Scroller` wraps its table, and the tables
need that sideways scroll at narrow desktop widths. A radius on a `tr` paints nothing, and a
pseudo-element on one becomes a cell of its own and shifts every column. Mid-page, the box floors
at 200 px inside a page that already scrolls, a few rows at a time: Spectrum's TableView "should not
be placed within a scrollable container", and Baymard finds such inline areas trap the scroll.
**Rejected.** Gating the gutter on whether a rail is showing: the panel then flips between symmetric
and lopsided as its content grows, which `overlay` does not, being fixed by one caller's width.
A page-level sticky header, impossible inside the horizontal `Scroller`. Separately sticky header
cells: each rasterises on its own, and the first reads a shade lighter. A box on the archive's
tables too.

## Two shells, one breakpoint
**Decision.** Two layouts and one switch — `md`, 768px, WRITTEN TWICE, in the markup and in
`useIsDesktop`, and the two must stay one number. Below it a floating glass dock, 12 from the sides
and the bottom at r18, holds the role's screens and «Ще», and «Ще» opens an inset sheet with the rest
of the sidebar's composition: a Radix `Dialog`, so the focus trap, Escape, scroll lock and focus
return to «Ще» are the library's. A route the sheet holds marks «Ще» by its look and its name, the
page's own link in the sheet carrying `aria-current`. A focused control scrolls clear of the dock,
whose height, inset and the ring's reach pad the root's scroll. The dock leaves on a scroll down
and returns on any scroll up or a route change, as Material's bottom bar does; it holds at the top,
at the page's end and while keyboard focus is inside it, and stays in the tab order and the
accessibility tree while away, so a Tab or a screen reader reaches it without scrolling.
At and above it the sidebar is one floating glass card, a panel or a 64px icon rail, and the choice persists. The panel
stands 16 from the top, the left and the bottom at r26, the rail 8 from them at r22, and the card
morphs between the two: its inset, width, height and radius ride the shell's one width tween, and
the contents cross-fade inside it. It is one surface: no band in it, a hairline says where the
account begins. Collapsed, the header beside the rail is dissolved into the page, no fill, no edge,
not sticky, a row 8 from the top whose centre line is the plate's. It carries the figure and the
dated NBU rate, which a 64px shell cannot hold, and for the super-admin the role. Below md the
bar takes the same form, scrolling away with the page: the lockup, then the capital alone or the
role. 44 × 44
is HIT AREA, never geometry: a transparent centred overlay grows the pressable region and leaves
every radius where the shape system put it. That is the narrow shell's rule: at md and up the
ledger's ✕ keeps its 20 px drawn box and its hit area fills its own cell, which runs down every row
of the record beside its lines: the record's full height and 44 wide, never past its record,
because a 44 overlay at the rows' pitch would hand the next record's top to this ✕ (WCAG 2.2
SC 2.5.8 leaves overlapping targets out of the measure; Carbon's data table sizes a row action to
its row). The sidebar's rows and the rail's items, its menu
included, are drawn 44 because the signed design draws them so, at their own r12: a geometry, not a
hit area grown into one. The menu is an item like its neighbours, as Material's rail header and
WinUI's pane toggle are, so no control in the rail lacks their hover. Exactly one
branch mounts per shell; within the desktop card, the contents a toggle leaves stay for the tween,
inert, then go, so the keyboard and a screen reader meet one state. A page with no
account's work behind it — `/sign-in` and `/apply`, a refused caller, the first sign-in, the app that
failed, and `/privacy` and `/terms` for every reader, signed in or not — mounts NEITHER: a top bar
with the mark and the language control over one top-anchored card and the legal line under it, `md`
still its only breakpoint. The legal line stands at each screen's end below md and beside the
collapsed rail, which takes none, and the panel's foot carries it otherwise (*Legal documents*).
THE ACCOUNT IS EVERY FOOT'S LAST ROW, AT ONE GEOMETRY WHICHEVER WAY THE RELAY ANSWERS:
in the panel and the sheet two rows above the links line, which carries the privacy notice's and
the terms' links over the version's line (*Legal documents*), the second a pill in Settings' recipe; in
the rail two items, the rail's foot reading in the panel's order — currency, which the super-admin
has not, Settings, profile, account. Signed in the rows are the address and «Вийти», the address a NAV LINK to `/profile` named
«Профіль: » and the address, at the row's height with the pill's states, current there where
Settings is not, and the rail's item the same link with the address in its tooltip; signed out «Ви
не ввійшли» and «Увійти», a LINK to `/sign-in` with the counterpart of the sign-out's glyph, the
rail drawing «Увійти» alone after Settings. The entry is a plain
link and never a nav link, since `/sign-in/x` falls into the shell. Their slot, and the rail's
profile item beside it, is HELD at the signed-in height until the relay answers, after a load it
never answered too, so Settings does not move when a signed-in answer lands; in the rail a
signed-out one sets it one item lower, as the signed foot draws it. It is closed from the first render only on a host
with no auth environment, which has nothing to sign in to. While a sign-out runs every «Вийти» in
the shell is busy, the session telling each of them, so one mounted meanwhile joins nothing and a
failure raises one toast. Nothing holds a sign-out that succeeded, unsaved work included: every
«Вийти» stays busy over the signed-in rows while the page leaves, one the rail, a crossing of 768 or
a reopened sheet mounts meanwhile too, and the slot answers signed out only when the page is still
here after Back, a Stop or a route change, by the next route change at the latest. UNTIL THE LOAD
ENDS THE SHEET MAKES NO HISTORY ACT: it opens and closes, and crosses 768, without its marker, a
route change included, and puts the marker back in step once a Stop, Back or a restore finds the
page still here. A Stop is the `navigateerror` no `navigate` follows. «Увійти» there is a plain visit to `/sign-in`; the line that
says so is a sign-out's own arrival's, the logout's landing included. A logout the relay names that
is no URL is none: the sign-out goes its own way to `/sign-in`.
THE ROLE DECIDES WHAT THE SHELL HOLDS, from `GET /me`. A user's holds
the capital, «Ввід», «Аналітика» and the currency. The super-admin's holds none of them: a band under
the lockup names the role, a shield and «Суперадміністратор», in the panel,
folded to the shield in the rail with the word as its text and tooltip, and inline in the header bar;
its one group is «Адміністрування» with «Користувачі» and «Архів цін», which below md are the dock's
two screens beside «Ще», so its sheet holds no group; its footer keeps the theme
alone, Settings and the account. A dock shorter than a user's fits its tabs and is centred, every tab
as wide as the widest label or a user's tab. WHILE APPLICATIONS WAIT, «КОРИСТУВАЧІ» CARRIES THEIR COUNT:
one page of the pending list, «99+» when full, solid `accent`, on the pill, at the
corner of the rail's box and of the dock's tab, the visible figure hidden and the link's name
saying it; none while that read is out or failed or none wait. NEITHER ROLE'S ITEMS ARE DRAWN UNTIL `/me` ANSWERS: the panel's head stands at
its plate with no capital line and the foot's track row unseen at a user's layout, the rail holds a user's foot,
the header bar its height, the dock a user's layout of four placeholder tabs and «Ще», rising at the
first paint, so a user's shell never moves and the super-admin's band arrives with its
nav; a failed `/me` keeps the shell so (*Not found and failures*).
A dialog's button row switches at `md` too, through `useIsDesktop`, never at the dialog's own
container width (*Forms and layout*). BELOW `md` A DIALOG IS AN INSET SHEET THAT RISES FROM THE
BOTTOM, 12 from the sides and 12 above the larger of the bottom safe area and the keyboard, the
date picker the same sheet; at and above it the dialog is centred. Re-authentication alone stays
top-anchored at both, with the sheet's side inset below `md`.
**Why.** The rail floats as the panel does because a sidebar floats inset in both states (Apple,
WWDC25: "sidebars are now inset"; shadcn/ui's floating sidebar keeps one inset), and one container
morphs rather than two swapping, as Material 3's `WideNavigationRail` animates one container's
width; a swap jumped the card's corner 8 at the press. The header beside it follows the page, as the
360 bar already leaves on scroll, so the rail is the one glass beside the content. Below md a tab bar
of the role's screens with a «More» tab is the platform's navigation, and the sheet may cover the bar
while open (Apple HIG, *Tab bars*); placeholders hold the user's dock while the role is unknown, so
the role's tabs fade in over a bar that never jumps, and the super-admin's shrinks to its three. Growing controls to 44 would rewrite five radii and a concentric chain as a side effect of
an accessibility fix. A control with no drawn box gets real padding instead, an overlay reaching
past its own control handing the tap to the neighbour. Both shells carry an account's work — a
user's capital and reminders, the super-admin's administration — that such a caller does not have,
and the card is top-anchored
because a centred one moves its button under the pointer whenever its height changes. A sign-out
must be visible and reachable from every page that has a session (OWASP's *Logout Button*, ASVS
7.4.4), and the owner ruled it last; a foot is anchored to the bottom and grows upward, so
rows appearing on the session's answer would move every target above them — held, they fade into
their slot, whose height is the same answered either way, so nothing above it moves under a resting
pointer. By the time a guard for unsaved work could ask, the relay has revoked the session and the
work has gone with the account's figures, so a sign-out passes it. Where the page is still here
after a later act of the user's, the slot answers signed out: a busy «Вийти» under a signed-in label
would misstate the session (NN/g's visibility of system status), and the swap moves no target. It
never answers the press itself, which asked to leave. A
sheet that closes is not a Stop the user chose: a traversal while the logout loads cancels it (HTML,
*apply the history step*), and only that load clears Cognito's session cookie, which its `/logout`
must be invoked in the browser to do; a push fires `navigateerror`, the Stop's own signal, then its own `navigate` (HTML,
*fire a push/replace/reload navigate event*), which is what tells the two apart. A route change
answers the slot but not the load, which still runs.
A centred dialog leaves its buttons mid-screen, away from the thumb; a sheet is the platform's
answer for a scoped task (Apple HIG, *Sheets*). The keyboard covers the home indicator, so its
edge replaces the safe area rather than stacking on it, as UIKit's keyboard layout guide rests on
the safe area and Ionic drops its safe-area padding while the keyboard shows; iOS keeps reporting
the inset under the keyboard (WebKit 217754), so a sum would float the sheet above the keyboard by the home indicator's inset.
Re-authentication keeps its top edge because its steps swap and grow while its title and timer
must stand still.
Signed out, a portfolio route paints none of the shell. The gate above `Layout` draws nothing
until the relay has answered, as Auth0's `withAuthenticationRequired` and Clerk's `<Protect>`
render nothing while auth loads, then sends a definite signed-out answer to `/sign-in` in the
entry's place, carrying its path, query and hash, as the router's own auth example does; a sign-in
there returns to it, replacing `/sign-in`'s entry, and Google's round trip carries it in this
tab's storage. The place is parsed against the origin and refused for another host or a signed-out
page, never prefix-matched (OWASP's *Unvalidated Redirects and Forwards*). A session that ended
while the tab held it is said on `/sign-in` (OWASP's *Session Management*: "clear messaging
explaining the need to reauthenticate"), and so is unsaved work the reset discarded with it, which
nothing keeps (*Auth model*). Whether a screen's guard held any is taken as the account is
forgotten, since the reset unmounts the screen and its guard. The quote draft outlives `/`, so its
loss is said on any route: `/` keeps with the draft what its day records, since that read may be
out of memory by then, and the forget compares the draft against it; a save that lands moves it. A save in flight may already
have landed, so what it carries is not said to be discarded, and a quote typed after it was sent
is; the forget finds it in the mutation cache, which outlives the screen that sent it. A load that never had a session says nothing. Only a
definite answer redirects: a load the relay never answered keeps the shell, since a lost connection
says nothing of the cookie, and a host with no auth environment has nothing to sign in to. A sign-out
lands itself, with its own line, so the gate is quiet for the shell it was pressed under, whatever
route that shell is on by then: the shell stands signed out only where a Stop or a restore leaves a
sign-out's page during Cognito's logout, and the entry is that page's one control that reaches
`/sign-in`. It offers sign-in alone because
the sign-in card is one link from the application. It is a link because it goes to a route (APG's link
pattern), and the status row keeps the slot's shape where a blank row would read as nothing loaded.
The super-admin administers from an account of its own (NIST SP 800-53 AC-6(2)), and two accounts
make the wrong one easy to be in: NN/g's *Modes in User Interfaces* asks for at least two indicators
of the active mode, and WCAG 2.2 SC 1.4.1 for no colour alone, so the band says the role in words
beside a shield.
**Rejected.** A theme control in the rail: one glyph cannot show the two states it is not in, where
currency's box shows the state you are in. · An account menu: a second press for one item, where
the menus it copies switch accounts. · An avatar: only asset avatars and colour dots are round. ·
A sign-out offered to every visitor regardless of session: a way out for someone never in. · The
slot folding shut on a signed-out answer: it moves Settings under a resting pointer. · An Apply
control in the shell: the sign-in card is one link from the application. · «Гість» as the status:
the app has no guest mode. · A person glyph on the entry: it would read as the profile the status
row stands for. · A dialog for unsaved work before a sign-out: once the session is revoked it could
keep nothing. · Telling a Stop from a push in place of the pause: a close is a real traversal, which
cancels the logout whatever the listener reads. · The slot's latch as the pause: a route change
ends it while the logout still loads. · `CloseWatcher` in place of the
marker: iOS Safari has none, so the marker and its pause stay there. · A gear beside the mark for the
super-admin: the gear is Settings. · A tinted edge for the role: colour alone. · Skeleton nav rows
while `/me` is out: they misstate one role's count, ten items or one. · The shell over an empty
`main` for a signed-out visitor: it reads as an app with no auth, its one way in a footer link. ·
The shell painted while the relay answers: a signed-out visitor sees it before `/sign-in`.

## Not found and failures
**Decision.** The router's own fallback is never shown: three boundaries replace it. THE ROOT ROUTE
CARRIES THE APP-FAILURE PAGE, for a throw in `Root`, in `Layout` or on a signed-out page. It stands
in the signed-out frame, having no shell left to keep, and owns `<html lang>` and the theme while
`Root` is not mounted. A PATHLESS ROUTE BETWEEN `Layout` AND THE SCREENS carries the failed-screen
state, so a screen that throws keeps the sidebar and reaching any route clears it. A `*` among the
screens catches every other path, `/sign-in/x` too, inside the shell. Each state is an answer's
block — a muted glyph, the title, the lead, one button — and in the shell its card sits where the
signed-out card does. The two failures share their words and one reload; not found sends a user to
`/` and the super-admin to `/admin/archive` until `/status` exists, though the super-admin's `/`
lands on `/admin/users`: the not-found keeps that way out (the owner's ruling).
NO STATE SHOWS THE ERROR, a status code or a stack: the router and React log what a boundary
catches. THE ONE EXCEPTION IS THE SUPER-ADMIN'S TWO PAGES, THE ARCHIVE PANEL AND THE USERS PAGE,
whose reads do not throw: a failure there names
the route's error key, or the HTTP status where the route has none, and reads again, because their
one operator decides what to do next from that answer; a ruling's refusal is said in its
confirmation, with the key.
A READ THAT FAILS IS A THROW: a screen behind the view throws the error of a first read
that failed, and so does one of the wide figures (a curve, a page of the table, a day other than
the caller's), and so do the profile's `GET /me/account` and the shell's `GET /me`, which every
screen waits for, and the failed-screen state is what shows, the sidebar kept; an answer already in
hand stays on screen when a later read of it fails. BESIDE THE
SUPER-ADMIN'S PAGES, THE PROFILE'S PASSKEY LIST DOES NOT THROW: it is the
relay's read, apart from the account above it, so a failure is one sentence in its card that asks
for a reload, and the account stays on screen. EVERY SCREEN WAITS FOR THE ROLE: `GET /me`, read on
every load before the view, names it, and until it answers no screen is chosen and the shell draws
neither role's items (*Two shells, one breakpoint*). A failed first read is the failed-screen state
on every route, since with the role unknown no route's content can be chosen, and the device's copy
of the settings stays as it is. THE VIEW IS NOT ASKED FOR UNTIL `/me` HAS NAMED A USER, so every
other role, and a role still unknown, reads no portfolio: a portfolio route is a user's alone and
answers any other role not found, the super-admin's `/` excepted, which is `/admin/users`. A SCREEN WAITS FOR ITS FIRST READ WITH ITS BOXES HELD, and
shows neither an empty portfolio nor a spinner: the shell alone until the read has been out for a
second, then every box whose size is known in place for a while at least, a figure as «—», a list as three rows, a chart
as one block, a form with its title and its fields held, and nothing in it that can be reached; one
line outside the screen, which carries `aria-busy`, tells a screen reader that the portfolio is
loading (*Cloud target*).
**Why.** GOV.UK asks for the same page for all unexpected problems, and for no jargon like 404, no
"oops" and no red. OWASP logs the details and returns none to the user, and the console is this
app's log. React Router renders a boundary in place of its own route's element, so where a boundary
sits decides what survives the throw. A cold Lambda makes a first visit wait, and the screens' own
empty-portfolio states would state something false meanwhile: an editor opened over an empty list
is the one failure a user reads as their data gone.
Primer's loading patterns warn that "Seeing a loading indicator flash on the screen could be
distracting and make the product feel slower than it is", so a warm read shows none, and React holds
a Suspense fallback before revealing content for the same reason. NN/g draws the line at a second:
"If a page takes less than 1 second to load, skeleton screens or spinners aren't necessary"
(*Skeleton Screens 101*). Few screen readers honour
`aria-busy` (Adrian Roselli, *More Accessible Skeletons*), so each block is hidden from them and the
status line speaks, outside the busy element since WAI-ARIA 1.2 lets assistive technology hold the
changes of one until its busy period ends. The shell's role gate is a convenience, not the control:
OWASP's Authorization Cheat Sheet allows a client-side check only "for improving the user
experience", and the API's `superAdminOnly` refuses everyone else. The same sheet's "deny access by
default" is why the view waits for a named role, at one `/me` round trip on a user's load, the
waterfall TanStack Query's *Dependent Queries* names; Backstage's `RequirePermission` and
Mattermost's permission gate likewise render nothing until the roles they hold are known. A
portfolio route is not found for the super-admin as GitHub answers 404, not 403, for what the caller
may not see, and RFC 9110 lets a server "hide" a forbidden target so.
**Rejected.** `HydrateFallback`, `Suspense` and a route loader: the read is a query whose state the
screen reads itself, and nothing suspends. · A centred spinner, or «—» with no boxes: the layout
would jump when the data lands, and an empty box reads as an empty portfolio. · A placeholder from
the first frame, or after less than a second: under a second none is needed (NN/g), and one that
flashes reads as the app being slower than it is (Primer). · After more than a second: a cold read
would sit on an empty screen for as long as that. · A "Try again" that re-renders in place: a location change is
the only reset this app's router has, a render that threw usually throws again on the same data, and
a reload also drops the in-memory caches a re-render keeps. · A real 404 status: the host rewrites
every app path to the SPA with a 200. · Reporting errors to a service. · The view read beside `/me`
and ignored for the super-admin: every such load would send a portfolio read the server refuses. ·
The role remembered on the device to keep the two side by side: a stale one reads a portfolio as the
wrong role. · A portfolio route sending the super-admin home: it hides that the address means nothing
for that role.

## Brand
**Decision.** The product is Quirenote and the domain is `quirenote.com`. The logo is a solid «q»
knocked into a plate (wave 24, `docs/superpowers/specs/2026-11-05-layout-refresh/brand.md`), all
fill with nothing baked in, and it is DRAWN IN FOUR PLACES: `Mark` in `src/app/Sidebar.tsx`,
`public/favicon.svg`, `scripts/build-touch-icon.mjs`, and the PNGs it writes. Edit the logo and all
four move. Two tokens per theme: the plate is `logo-outline` and the «q» is `card`, so the logo
inverts with the app; the favicon and the script hold those values as literals, having no token to
read. `Mark` takes the lockup's two plate sizes, one for the sidebar and the rail and one for the
360 bar and the signed-out header. The tab is its own drawing on the small pixel grid, a two-colour
plate and «q» whose light pair is the default branch, because Safari ignores the colour-scheme
query. The
home-screen icon is an opaque square in the light pair, unmasked; mail's `public/email/mark-light.png`
and `mark-dark.png` are the sidebar's plate at 2× per theme, with transparent corners.
`src/app/mark.test.ts` pins all of them against the spec's geometry and the stylesheet's tokens, and
reads each PNG back.
**Why.** Filled shapes, few of them, survive small sizes where thin strokes blur into one tone, and
a separate small drawing keeps the «q»'s counter open in a tab (Apple, Material, Primer). The box is
the drawing's own and is not cropped to the ink.
**Rejected.** A hosted DNS zone: a standing monthly charge for records any registrar serves free.

## The price archive
**Decision.** A daily job archives prices into Aurora DSQL; the app reads it only through the figures
the `/view` routes serve, and the one way into it from a user stack is `archive_reader`, read-only (*Cloud target*). It buys
the provider's DEALER QUOTE, which exists nowhere else, and the funds' NAV series, both captured
nightly from the provider's offer page (*External sources*); a night the page is not read is a
dealer quote the archive will never hold. NBU
fair value is a different basis, archived from each bond's issuance, and the two are NEVER merged.
The observation key is `(as_of, instrument_ref, basis, source)` and immutable: a wrong key is a
DROP/CREATE of a live archive. `as_of` is per source, the observer writes every day, an imported
file is not archived but its rows are, and the provider's FX rate is stored nowhere at all. The
capture journal is append-only, and a day's provider rows hold the latest value seen that day: the
01:00 capture writes them, and the firings at 10:00, 13:00 and 16:00 Kyiv check a captured day's page
and rewrite in place, at the check's time, every row of an instrument whose price, yields or status
changed, the page journaled beside the first. A check that changes nothing writes nothing, a failed
one waits for the next, and a basis the page stopped serving stays. NBU's file does not change once
published and is never checked. Where an
imported history stops short of a source's first capture in this archive, the days between are a
SEAM: prices that existed and that the archive does not hold. It closes on a day where the
provider's own publication is found, a copy of its page included, and nowhere else. The provider
moved that history into its app, whose chart (`infra/src/chart-history.ts`) prices each open fund's
`buy` and `nav` on every calendar day: a one-off import copies a chart point onto each key the
archive lacks, under its own `parser_version`, a copied observation and not an imputation. It never
displaces a held row, which must agree with it to the digit unless the run's committed exclusions
name that key; a listed key that agrees, or that holds nothing on a day the capture never read,
refuses, and the run's own day is
left to that night's capture. Like the file, it widens `listed_from` only. Elsewhere the seam is
ABSENT in the archive: no other source, basis or derivation stands in for its NAV. A reader meets it as a real gap — between
`listed_from` and `last_seen_on` the fund existed, so a day there with no row is unobserved, never
delisted — and `diagnose` counts a seam's days and lists the latest of them by date. A day before
the first capture can be OBSERVED from a snapshot of the provider's offer page the Wayback Machine
holds (`infra/src/wayback.ts`): every basis the page served, dated by the Kyiv day of the snapshot's
`Memento-Datetime` as a capture is dated, under its own `parser_version`. That is the provider's
quote imported from a third party's copy, an observation and not an imputation. It never displaces
a row already held, which must agree with it, and like a capture it widens the instrument's bounds.
A `sell` day before the first capture can also be DERIVED: the owner's position value divided by
the units held (`infra/src/derived-sell.ts`). A ref is held in dated holdings: the first opens on
or after a purchase or reinvestment, each later one on one, and no position change falls inside a
holding. Each is checked against the copied `sell` inside it, the first from the change that opened
it, and the last also against the captured era up to the next change; one no quote reaches is
written only where the run parameters mark it unchecked, as the owner ruled for some of REIT's.
The copied quotes are imported first, so a mark one of them reaches refuses. That is a provenance
of its own beside the captured, the imported and the copied rows, an imputation and never a
measurement, told apart by its own `parser_version`. It never displaces an
observed row, never stands in for `nav`, and is never evidence for another derivation, an
unchecked holding no more than a checked one: not the `sell / nav` factor, not another divisor, and
not its own re-run, which checks against rows it did not derive and refuses a day it already
derived otherwise or no longer writes. It widens no instrument's `listed_from`. A date the tracker
repeats with an equal value is read once, where the fund-history import refuses every repeat.
**Why.** Writing every day keeps a zero delta distinct from an unknown one — a row missing on a
quiet day is byte-identical to a capture that never ran. Premises are kept forever, conclusions
never. A NAV the archive never received can only be concluded, not observed: statistical exchange
flags such a fill as a receiver's imputation (SDMX observation status I), apart from data that
existed and was not collected (L). A derived `sell` is that imputation, and it is only as good as
the units it divides by, so it is tied to a holding a measured quote confirms, as GnuCash and
Beancount, deriving a price from a transaction, divide by that transaction's own units; where no
quote reaches a holding, the run's own parameters say so, so a reader can tell the two. A repeat
is refused where `ON CONFLICT DO NOTHING` would keep one of two different values unseen; an equal
repeat hides nothing. A chart point is the provider's present telling of a past day where a capture
is what it served then, so where the two differ the held row stays and the difference is named, as
a statistical archive keeps each release beside its revision. A day's quote is its last one, as a
closing price is the last price of the trading day: the provider's dealers revise yields by hand
in working hours, Ghostfolio overwrites today's quote on every gather and GnuCash replaces an
earlier price for the same day, while the journal keeps every page that was read, so what was
believed at 01:00 stays readable.
**Rejected.** Leaving a revision to the next day's row: every yield revised by hand reached the
archive a day late. · Checking hourly, or at night: three checks cover the working hours, and
nobody revises a yield outside them. · Alarming on a price that did not move: maintenance, a weekend and a holiday all trip
it, so every capture alarm is structural and none reads a price. · Archiving the price file beside
its rows: the rows are the premise, the packaging is not. · Filling the seam's NAV from the owner's
position values: value over units is the dealer's `sell`, and reaching `nav` takes the spread as
well — an imputation from three figures, none of them a NAV. · Watching for a new cut of the price
file: with the history moved into the provider's app, the watch would wait on a file with no sign of
coming; a file published after all is imported manually, and the import writes only the days the
archive lacks.

## External sources
**Decision.** The list is closed: the provider's asset feed, which the browser fetches only when
the asset form's picker opens — the quotes screen's press reads the archive through `GET
/view/quotes` (*Cloud target*), so no press reaches the provider, and `/attributes`' YTM at purchase is the view's, solved on the server against the archive's terms, so the picker is the one reader of the feed — its bond offer page, which the capture reads, its price files and the CMS document
list that names them, its app's fund charts, and the National Bank — daily fair-value files and
the official rate. The
offer page carries the dealer quote: the catalogue in the page's serialized state, decoded with
`devalue`, the site's own serializer, and the bonds' schedules in the CMS zone entry
`assets.bond-units`, found by that UID in whichever island's props hold it, the state carrying them
empty. They are compared as the parser reads them: two that read differently for a bond, or one
it cannot read in full, leave the bond with no schedule, and one listing it with no rows says
nothing. The page changes day at Kyiv midnight, and the capture reads it once a day and again at
each of the three checks (*The price archive*), every read a full fetch: it answers `no-store`
with no validator. A sell price that is not
above zero is no quote: the entry is skipped as `no_price`, so it is neither observed nor held to a
schedule. The page names a fund by its core id alone, so a fund is keyed through the
id/slug pairs the asset feed published, and an id outside them is skipped by name. The price files
are listed in the provider's CMS, `api.inzhur.reit/cms`, one document category per fund, which each
fund's offer page requests to render its documents. The import sends the page's own request for a
category id it holds fixed, so an id the CMS no longer answers throws rather than yielding a guessed
link; each upload's URL carries a random suffix, so the link is re-read from that list on every run
and no file URL is polled. The chart is the one request the provider's own app sends for a fund's
price history, `api.inzhur.reit/core/api/v1/assets/<id>/graph`, read from the app's compiled code;
the import asks it once for the two open funds, by the ids the offer page keys them with, and
refuses an answer for any other asset. SMIDA's open-data API is alive and is never fetched by our code,
categorically; `stockmarket.gov.ua` is dead. Every request the capture makes to a source, each
redirect hop included, is first checked against its host's `robots.txt` — a file RFC 9309 always
allows, read per that RFC under the product token `quirenote-price-capture`. A disallowed hop fails
the fetch without being requested and is not retried: the refusal settles its day, as a day NBU
publishes no file does, so no later firing asks again. The capture refuses the asset feed on that
rule: it redirects into `/dashboard/`, which the provider's crawl rules disallow. The official rate
is the user stack's fetch, not the capture's: each user cluster keeps one row per Kyiv day, stored
ahead by a schedule once NBU has set tomorrow's rate, in a transaction holding that insert alone.
`infra/src/official-rate.ts` also holds the read `GET /view` makes:
today's row, else a fetch stored the same way, else the latest earlier rate under its own date. A
failed fetch is stored nowhere, and the same reader does not ask again inside RFC 2308's ceiling
on caching a failure. The fetch is no crawl and checks no
`robots.txt`. THE APP FETCHES NO RATE AND STORES NONE: it converts at `/view`'s `fx`, the rate with
the day it is NBU's for, and a figure converted with none reads «—» (*Language, numbers, fonts*).
It shows the rate once, on Overview's Total-capital card, as a line under the figure in the other
currency: «НБУ», the rate and the day, whatever the day is, or «НБУ — курс недоступний» with none.
«НБУ» is a link to NBU's open-data page in the UI's language, which opens in the same tab and wears
no icon.
**Why.** A blanket `Disallow` is final even where a statute licenses the use: any exception is a
rule every future source inherits with no bright line. And a false "this source is dead" does not
fail loudly, it stops anyone looking again. RFC 9309 binds the URI requested and exempts none
reached by a redirect; Scrapy, Nutch and Heritrix each check the target before requesting it. The
offer page serves every price, rate and schedule the feed served for the instruments it listed,
and reshaped into the feed's entries it is read by the feed's own parser, so the archive keeps one
basis across the switch. Strapi, the CMS behind the page, keys every dynamic-zone entry by
`__component`, the component's UID, and the UID outlives the island the page renders it in. Of two
entries that disagree, either could be the stale one, and a guessed schedule reaches `bond_terms`
as a revision where a missing one is refused and counted. A matured bond leaves quotation (ASX
removes a bond from Official Quotation following its maturity), and price validation treats a zero
price as an error to raise, not a value (Infront Data Manager's Zero Price Check); the provider
has listed a matured bond as `active` at 0. NBU Board Resolution 148 sets a date's official rate on the working day
before it takes effect, and weekends and holidays keep the last one, so every date answers and a
stored row is final. A Lambda's module scope cannot hold the day's rate, each concurrent request
running in an environment of its own, so it is a row. Serving the last good rate on a failure is
RFC 5861's stale-if-error, and the rate keeps its own date. RFC 9309
scopes robots rules to crawlers, and bank.gov.ua's robots file disallows nothing. NBU's
open-data terms require a reference to the source of any further use, "including a hyperlink to the
data administrator's open data web page", so the rate carries one wherever it shows. A rate is NBU's
for a day, so the date on it is true whether the day is today or an earlier one, and the line has
no second state for the earlier. The GOV.UK Design System says to avoid opening links in a new tab
and not to use an external link icon.
**Rejected.** Crawling a disallowed path while claiming to respect the site's rules: self-refuting.
· Checking the first URL only: a redirect would then carry a fetch past the rules unseen. · Any
other path on the provider's API host: it publishes no robots.txt, but none of the conventional
OpenAPI or versioned paths answers, and guessing at an undocumented API is not a source anyone
published — the document list and the chart are read because the provider's own page, and its own
app, send those requests. · The chart as a nightly source, or the archive rebuilt from it: it
carries no `sell`, the one basis `/view` reads, prices two instruments where the page prices every
listed bond and fund, and restates past days the capture observed. · A
hand-written decoder for the page's state: the site's serializer reads it exactly. · Naming the
island that holds the schedules: its export is the generic `default` and its URL carries a build
hash, so the next re-layout breaks it again. · A regex over the page text for `paymentSchedule`: it
reads a schedule without the ISIN it belongs to. · Exempting a matured bond from the schedule rule
instead: its 0 would still be archived as a price. · The rate in
the archive: a user stack cannot write it, and the archive keeps the provider's conversion out on
purpose. · A rate fetched live per request and cached in memory: the next concurrent request runs
where that memory is not. · A rate the person types, or fetches from the browser on a press and
applies: nothing says it is last year's, and the browser would depend on NBU's CORS policy where
one stored row serves every viewer. · A date shown only for a rate from an earlier day: it adds a
second state for a date that is always true. · The rate in the subtitle, or beside the converted totals of
the header and the sidebar: it shows once, on the card. · A new-tab link, or an external-link icon.

## Alerting
**Decision.** No SNS topic, and the alarms carry no `AlarmActions` at all: CloudWatch publishes
every state change to EventBridge regardless of actions, so delivery is EventBridge → AWS User
Notifications → the Console Mobile App, and an alarm with no action still alerts. The channel
measures itself: the capture emits its channel count on every run, healthy or not, readable with no
delivery at all. Backup freshness, the free tier on monthly actives and the age of the official
rate served take the same shape, each watched by the stack that owns it. A count that could not be read THROWS rather than publishing
zero, which on a `GreaterThan` alarm is the healthy side. THE CAPTURE'S OWN SILENCE AND ERROR
ALARMS COUNT ITS SCHEDULED RUN ALONE: the schedule's input marks the event, the handler logs a line
that it ran and, when it throws, one that it failed, and a metric filter reads each. The function's
`Invocations` and `Errors` count every manual mode as well, so a diagnosis read passed for the day's
capture and a failed import for a failed one. A timeout or crash the handler cannot catch logs no
failure: one that fails every attempt Lambda makes, or that Lambda holds past the capture's event-age
cap, lands in the dead-letter queue, which `DlqAlarm` watches, and one a retry recovers is seen by
nothing. THE DAILY SWEEP OF CLEARED DATA TAKES THE SAME TWO ALARMS, counted off its own log group
as the capture's are: a run that finishes logs one line, and a run that threw, or in which a
collection failed, a failed one, so a run that stops for want of time is no failure, and nor is a
lost write conflict, the contention the next run retries. A run that threw logs no run line, and
one cut off by its timeout logs nothing, no dead-letter queue standing behind a user-stack
schedule. ITS SILENCE ALARM READS TWO DAYS, as the rate job's does: the sliding window can miss a
daily run that lands later than the day before, so one day with no run line raises nothing and a
second does, well inside the thirty days. The job runs in both environments and
its watch in prod alone. THE HOURLY PURGE OF DUE DELETIONS TAKES THE SAME TWO, off its own log
group, a refused or failed deletion being its failed line; its silence reads one day, which an
hourly run fills whatever minute it lands. The set overshoots the always-free tier
knowingly; THE COUNT GROWS AT TWO PER PUBLISHER PLUS ONE PER WATCHED VALUE — a check's silence and
its errors, then one alarm for each published number a threshold can be right for — and `DlqAlarm`
sits outside that rule, its depth published by SQS rather than by any check here. A REQUEST PATH IS
NO CHECK: no traffic is its normal state and a failure it catches is answered as a 500, so it adds
the watched value alone — the view function's archive refusals, alarmed on a second in an hour, since
the grant's revoke and re-grant refuses a connection landing between the two. A JOB THAT PUBLISHES
NOTHING ADDS NOTHING when a watched value already sees it fail: AWS Backup refuses an Idle DSQL
cluster, so prod's user cluster is woken by one read-only session before each night's plan, and a
missed wake that costs a backup shows as that cluster's backup age.
`infra/src/stack-split.test.ts` holds the names and the overshoot as a subtraction, after a
thirteenth alarm passed every gate.
**Why.** An alarm that cannot deliver is worse than none: it turns an unmonitored system into one
everybody believes is monitored. A liveness signal cannot arrive through the channel it is checking,
so its primary form is a value someone can look at.
**Rejected.** An SNS topic with an email subscription: three subscriptions across two topics died
within seconds of confirmation, invisibly — do not add the topic back. · AWS Backup's own
`NumberOfRecoveryPointsCompleted` in place of a per-cluster check: it is dimensioned by VAULT, so
one cluster's nightly job keeps the number up while another has silently left the selection. · The
rate job as the wake, a wake on a FAILED backup event, or a backup started outside the plan: a
dedicated wake keeps the backup off another job's schedule and inside the plan's own. · Scheduler's
`InvocationAttemptCount` for the capture's silence: it watches the trigger, not the run. · A second
function for the manual modes: it would move the diagnosis route's invoke grant, the boundaries and
`CaptureFunctionName`.

## Cloud target
**Decision.** Aurora DSQL with Lambda, IAM auth and EventBridge, and no VPC. At the migration the
DERIVATION MOVES TO THE SERVER: the API Lambda imports the same `@quirenote/core` modules the app uses —
an import, never a port — while raw rows stay on the export/import path. The environment split stops
at USER data, and it is THREE STACKS: the archive and its capture, deployed from `dev` alone because
one archive serves every environment, and one DSQL cluster of user data per environment, deployed
from the branch that owns it. The migration runner follows the schema it applies rather than the
stack it started in, so each user cluster has a runner that can reach no other cluster at all. Any
statement over the archive is bounded by a SQL date window, and completeness names both bounds, the
row limit first. A USER STACK READS THE ARCHIVE AS `archive_reader` ALONE: `SELECT` on every table
in the archive's `public` schema, those the capture creates later included. Each time the grant
runs it checks the reader's effective privileges over every object type PostgreSQL keeps
privileges on, and what it owns, and fails the deploy when the reader can do more than read: write
a table, column, sequence or large object it was given, create in a schema, database or tablespace,
pass a read or a schema's use on, run a function as its owner, use a foreign server, alter a system
setting, own anything, hold a role attribute beyond LOGIN or a membership, or be given by a default,
its own or PUBLIC's, a write, a CREATE or a grant option. It repairs nothing it did not grant, and
fails closed: the reader is left with no mapping until an admin removes the privilege.
The role is mapped to `quirenote-backend-archive-reader`, a fixed-name role the ARCHIVE stack owns
with `dsql:DbConnect` on that cluster and nothing else, whose trust admits a user stack's view
function by a pattern on `aws:PrincipalArn`, the one role that assumes it. The
archive's identifier reaches a user stack as a deploy parameter the workflow reads off the archive's
outputs. The mapping is granted by a custom resource in the archive stack, admin's second holder
there beside the capture, which revokes every mapping and grants the current one on its creation and
whenever one of its properties changes: the role's ARN, the cluster, the hash of its own code or
its timeout.
THE DERIVED READ IS `GET /view`: `buildView` for all six periods over the series rebuilt from the
caller's prices and the archive's, the official rate and its day beside it, and the rows the editors
read, which a figure is cut from and a form is not: every asset and every transaction, uncut and in
the order the composers read them, a row dated after the caller's day included; the quotes the user
RECORDED on the caller's day, each asset's latest recorded one before it with the day it was
recorded, and the latest witness time of any price the user recorded; and each asset's delete
counts. The account's settings are no part of it: they ride `GET /me`, read beside it. A quote is recorded when a `user_price` row of the user gives it, priced as a stored day is,
so a carried grid day and an archive price are none and a price on a day its position holds none
gives none. The delete counts are what `asset.delete` removes: the asset's transactions and every
price row of it, a day its position held none included. One core function composes the quotes for
any day, and only the caller's day rides `/view`, every recorded day growing with the history:
another day is a read of its own. The
rules from core's types to the body live in core (`view/serve.ts`), so the derivation identifier
covers them; the
mapping of rows into those types stays in `infra/`, outside it: `infra/src/ledger.ts` reads the
rows of the caller's live dataset and `app_user.data_version` in one read-only transaction, and
`infra/src/sell-observations.ts` reads the archive's sell rows and, for each linked ref, the
schedule of its latest `bond_terms` row with its amounts and its dates each once, and digests each.
Core hands the dates and the schedule to the build under the assets linked to that ref as a bond,
and Attributes' composer solves each bond's YTM at purchase against that schedule when the view is
built, never stored. The
archive is read for the linked refs from a week before the first transaction on or before the
caller's day, so the first held day finds the observation before it. TWO VALIDATORS, NEVER ONE:
the read's tag is WEAK and composed from seven inputs — the caller, the write's strong tag, a digest
of the sell rows read, a digest of the schedules served, the rate served with its day, the Kyiv
day and the derivation identifier — while a write's precondition is the caller and `data_version`
alone, as a strong tag. `If-None-Match`
compares weakly and `*` matches;
`If-Match` on the read compares strongly, so the read's own tag answers 412. The answer is
`private, no-cache`. STALENESS IS A HEADER: the 200 names its derivation in `derivation-id`, which
CORS exposes beside `etag`. `/view`'S BODY IS CODED IN THE HANDLER by the request's
`Accept-Encoding` — brotli at a middle quality, else gzip, else plain — under `Vary:
Accept-Encoding`, the weak tag the same whatever the coding (RFC 9110 §8.8.1), and its 304 carries
the tag, the policy and that `Vary` and nothing else (§15.4.5); the mobile figures' paint measured
past the budget the rule set (#368 holds them). The other four reads go plain and name no `Vary`.
THE TWO WIDE FIGURES ARE READS OF THEIR OWN: the yield curve differs in each of six periods, and a
Balances row carries each cell's state, the day's cash and its total, so `GET /view/series?period`
answers the yield curve of one period and
`GET /view/balances?page` one page of the Balances table, each through `/view`'s gate and read, its
tag the read's seven inputs and its route and parameter, and each cut at the caller's day as
`buildView` cuts; `/view` itself carries each asset's value series once, unwindowed, for
/overview's row lines (*Derived figures and the seed*). Once the gate admits the caller and before
the ledger is read, a `period` off
core's list, or none, is refused by name with a 400 `invalid_query`, never read as another; no
`page` is the first, and a
page is digits with no sign or leading zero. Pages count from 0, newest first in a TOTAL order — the
date, then the quotes the row shows — by one size core names for the server and the screen alike. A
page past the last is empty, every page names the `next` one or null, and the page names its assets
in the order of its cells.
A PAST DAY IS A READ OF ITS OWN: `GET /view/day?date` answers the facts `/view` carries for the
caller's day, for the day it names, composed by the same core function and cut at no day, as a form
reads every row. A day with nothing recorded, before the first row, after the last or between two,
answers with no quote and each held position's value before it — the units held on the day at the
latest price before it, the user's or the archive's, as the capital carries the day — if any, so the
quotes screen's pending change is the price move alone and, on a day nothing is observed on yet,
equals the capital's move on save. It goes
through `/view`'s gate and read with `/view`'s cache policy, 304 and `derivation-id`, its tag the
read's seven inputs and its route and date, so it reads the rate its body does not use. Once the gate admits the
caller and before the ledger is read, a `date` that is no calendar date in yyyy-MM-dd, by the door a
snapshot's day is written through, or none, is refused by name with a 400 `invalid_query`.
TODAY'S QUOTES ARE THE ARCHIVE'S, A READ OF THEIR OWN: `GET /view/quotes` answers each linked ref's
quote of the caller's day in the provider feed's shape — `kind` from the link, every basis served,
the rates, the status, a bond's latest terms with amounts — with the time it was observed, and a ref
with no `sell` that day its latest earlier one and that day, so the quotes screen's press reads the
archive and never the provider (Ghostfolio's client likewise asks its own API, which answers from
stored market data). It reads a linked asset whatever its transactions. It goes through `/view`'s
gate and read with its cache policy, 304 and `derivation-id`, its tag the read's seven inputs, its
route and a digest of every field it serves: a check rewrites a rate or a status in place with the
price unchanged (*The price archive*), so a digest of prices alone would answer 304 to a stale body.
THE WRITE IS `POST /mutations` AND THE EXPORT `GET /state`, one function behind the same gate. A
write is a list of ops — `asset.add`, `.patch`, `.delete`, `.prune`, `transaction.add`, `.patch`,
`.delete`, `snapshot.patch`, `.delete`, `.move` and `dataset.clear`, and no `account.*` — applied in
order in ONE TRANSACTION, each op seeing those before it and two allowed on one entity; it lands
whole or not at all, and a refusal names the index of the op that failed. AN UPDATE IS A PATCH, NEVER
A REPLACEMENT: an asset's or a transaction's is a JSON merge patch of its row, `null` removing a
member, and the merged row is validated whole by core's row schemas; a day's merges its quotes the
same way, `null` removing an asset's price that day, and its `savedAt` is the witness time of the
prices it writes. A body
past its byte bound is 413 and more ops than its op bound 400; more mutated rows than its row bound,
which sits under DSQL's per-transaction ceiling, is 409 `too_many_rows` with the count, as is the
cluster's own `54000`; each refusal names its bound. The write's precondition is the STRONG tag, a
digest of the caller and `data_version` that carries neither: no `If-Match`, or `*`, is 428, a stale
one 412, another account's too whatever its version, and the 200 carries the new tag in its `etag`
header and in its body. `/view`'s body carries the current one as `etag`, beside its own
weak validator. `GET /state` answers the live dataset under that tag, `private, no-store`. A
SNAPSHOT IS STORED AS PER-UNIT PRICES: `snapshot.patch` sets the price of each asset it quotes,
dividing the quote by the units held that day and dropping, naming it, one whose units or value is
not above zero, which leaves that asset's stored price; a `null` removes the asset's price that day,
and an asset the patch does not name keeps its own; and
`snapshot.move` revalues each price at the old day's units and divides it by the new day's, onto a day
with nothing stored. THE EXPORT AND THE IMPORT CARRY THOSE PRICES, NOT ₴ QUOTES: one row per stored
price, with its asset, day and witness time, a price on a day its position holds none included. The
server stores no ₴ quote, and `/view` derives one on read. `GET /state` answers them by day, then
asset, a witness time absent where the store recorded none. THE IMPORT IS STAGED, shaped as S3's
multipart upload. `POST /imports` opens it with a manifest — each table's row count and the digest
of its parts — and answers 201 with its id, any staging open before becoming garbage. `PUT
/imports/{id}/parts/{part}` stages one part, bounded in rows and bytes and numbered as S3 numbers
parts, under a `Content-Digest` SHA-256 of its body that a mismatch refuses 400; the same body under
its number again is a no-op and another body 409. Each row passes core's door, and every rule the
whole dataset owes is a key, so a part carrying a duplicate id, a row naming no asset or a second
price for one asset and day is refused 422 naming the rule and stages nothing: assets go in before
the parts that name them. `POST /imports/{id}/commit`, under the strong `If-Match` as a write is,
checks that the parts run from 1 with no gap, that the SHA-256 of their digests in order is the
manifest's, and that each table holds the rows promised, refusing 409 with what differs, then moves
the live pointer, closes the staging and bumps `data_version` in one row update; sent again after it
landed it answers the current tag. `DELETE /imports/{id}` closes the staging, 204. An import idle
past its limit is gone. A price row is written as it stands, a witness time the file leaves out left
out again.
THE ACCOUNT'S SETTINGS ARE WRITTEN BY `PATCH /me/settings`, on the write's function and behind the same
gate, and READ FROM `GET /me`, which every load sends before `/view`: there is no `GET /me/settings`,
and `/view` carries none. They are a singleton under the caller, AIP-156's `users/{user}/config` and Microsoft
Graph's `/me/mailboxSettings`, so they take a path of their own under `/me`, and nothing writes through
`/me` itself. The body is a JSON merge patch
(RFC 7396) of the ten fields *Persistence today* names, sent as `application/merge-patch+json`: a
field it names takes its value, `null` resets it to its default, and one it leaves out stays as
stored (a value its rule refuses among them, which a read serves as the default, or as its strings
when it is a list holding a non-string), as does a member of the stored object that no field of
this build is for, written back after the fields;
a list is replaced whole, "it is not possible to patch part of a target that is not an object,
such as to replace just some of the values in an array" (RFC 7396 §2), so of two lists sent
the later one stands. Once the gate admits the caller, a medium other than that is 415 naming it in
`Accept-Patch`, a body past the byte bound 413, and one that is not JSON or not an object 400. Then
EACH FIELD THE SANITISER REFUSES IS 422 `invalid_settings` and named with a code, `unknown-key` for
a name that is no account setting — the theme and every per-device field among them, even to reset
it — and `invalid` for a value its field does not accept, a list holding anything but strings
included. A patch is applied whole or refused whole, and the 200 answers the settings in full. The
write is made from the text the row holds and lands only where the row still holds that text, and is
made again from what the row holds when it does not, or when the cluster reports a serialization
failure, so two writers naming different fields keep both; one that changes nothing writes nothing;
and the stored text may not pass the request's byte bound, 413. A SETTINGS WRITE MOVES NO
`data_version` and takes no `Idempotency-Key`: a period change costs no read, no tab's
`If-Match` goes stale, and a patch applied twice leaves one state. The text lives on the row
`data_version` lives on, so a settings write and a mutation touching the row at once conflict at
commit, and the one that loses is retried.
THE CALLER IS `GET /me`, on the write's function and behind the same gate, READ ON EVERY LOAD
BEFORE `/view`, which waits for it to name a user (*Not found and failures*): it answers the row's `userId`, `email` and `role` and
the account's settings, from the gate's read alone, with no pool call and no query of its own. The
shell needs the role on every load and the device's copy needs the account's settings, so one
read carries both and `/view` carries neither; GitHub's authenticated user carries `site_admin`,
Mastodon's `verify_credentials` its `role`, and Microsoft Graph serves the signed-in user at
`GET /me` beside `/me/mailboxSettings`. THE PROFILE'S FIELDS ARE `GET /me/account`, read by
`/profile` alone: `memberSince` as the Kyiv day of `decided_at`, `googleLinked` from the pool's
`identities` on the caller's own user, `passwordSet` from the same user and its configured factors,
the live dataset's `assets` and `transactions` and its `firstTransaction` day, and `soleSuperAdmin`
for the only active super-admin, whom a deletion refuses. A FIELD IT DOES NOT HOLD IS OMITTED, NEVER NULL (OIDC Core §5.3.2), so an account with no transaction has no
`firstTransaction`; it carries nothing a screen does not use, the minimum ASVS 5.0.0 14.2.6 asks
for: no status, application, decider, version, dataset, theme or sign-in history. `PASSWORDSET` IS A
PASSWORD OF THE ACCOUNT'S OWN: `PASSWORD` among `AdminGetUserAuthFactors`' configured factors and
the user `CONFIRMED`, since the factors list an invitation's password too
(`docs/reference/COGNITO-POOL-PARAMS.md`), and an approved account that only ever signs in through
Google keeps that one, `FORCE_CHANGE_PASSWORD`, "until they sign in and set their password"
(`AdminCreateUser`), and past the pool's validity days "an administrator must reset their password"
(`PasswordPolicyType`). It never becomes the account's own (*Auth model*), so that account has no
password, registration closed or not. Its reader is the re-authentication step on `/profile`,
which offers Google where no password is, alone or beside a passkey. Both reads are IAM-authorized, so a Google
sign-in's token, which lacks the admin scope, does not limit them. It looks the caller up by the
token's `cognito:username`, since a `sub` names a local user only. ITS ONE READER IS THE PROFILE,
`/profile`, three of whose choices are deliberate: it draws no «Пароль» row, since GitHub's *Password and authentication* page
offers an action, not a status; it names the role for the super-admin alone,
as «Суперадміністратор», since a role is shown where it names a privilege, as Grafana lists one per
organization, and so holds no role row while the read is out; and a copy the browser refuses reads
«Не скопійовано» on its button for the 2 s «Скопійовано» would, is said in the same status line and
leaves the ID selected to copy by hand, rather than showing success alone (Primer's copy
pattern: "Don't let a copy fail silently"); it takes the address, the ID and the role from the
load's `GET /me`. EACH TAG IS WEAK and a DIGEST OF ITS BODY (RFC 9110 §8.8.3): the profile's 304
needs the pool's answer as much as a 200 does, so a tag composed from inputs would save no read;
`private, no-cache`, as `/view`. A settings write moves `/me`'s tag and leaves `/me/account`'s as it
was; a write of the dataset moves `/me/account`'s alone. Nothing writes through either.
THE ARCHIVE'S DIAGNOSIS IS `GET /admin/archive/diagnosis`, a super-admin read on this API, served by a
function of its own: past the gate it invokes the archive's capture function synchronously with the
`diagnose` event and answers the capture's body unchanged; 502 `capture_failed` when the capture throws
or cannot be invoked, 504 `capture_timeout` when it does not answer inside the invoke's own timeout,
which sits under the function's, and both under the HTTP API's fixed 30 s. Any other event runs the
capture's scheduled write, so the route sends that literal and nothing it was given. A USER STACK
INVOKES THE CAPTURE FUNCTION FOR IT, in both environments, since the archive is the one store both
already read: the capture's name reaches the stack as a deploy parameter the workflow reads off the
archive's `FunctionName` output, as the cluster identifier does, and `lambda:InvokeFunction` on that
one function is the grant, which each environment's boundary allows by the capture's name alone, and
the deploy reads the name again once the archive has deployed, as it does the cluster. The capture
applies its schema before any mode, so a diagnose can land a schema change ahead of the scheduled
run. AWS counts one Lambda waiting on another as an anti-pattern for what the wait costs; each read
holds two executions of the account's concurrency, so the route admits one request a second, and a
read that answers 504 leaves the capture running to its own timeout.
THE CAPTURE'S `observe` AND `importFundHistory` ARE OPERATIONS ON THIS API, for the super-admin, and
no other mode is reachable from it. `POST /admin/archive/operations` takes `{mode: 'observe',
source, from, to}` or `{mode: 'importFundHistory', refs}`, refuses with 422 and the field a body the
capture would refuse or misread, records the start in `archive_operation` (who, when, the
parameters, a deadline) and answers 202 with a `Location` to the operation, which
`GET /admin/archive/operations/{id}` and the list, newest first and keyset-paged, answer with its
state and the mode's own result: RFC 9110 §15.3.3's status monitor for a 202, and AIP-151's
operation, its failure an error beside the state. The body's schema is built from the capture's own
source and fund tables and checks a calendar day, so the route takes nothing the capture refuses, and
the document's body is made from it. A STEP FUNCTIONS STANDARD WORKFLOW RUNS EACH START, IN
PRODUCTION ALONE: named by the operation's id, it invokes the capture with the mode's event and then
a recorder that writes the outcome; a capture error, caught as `States.ALL` because
`States.TaskFailed` matches no timeout, goes to the recorder too; a Lambda service error is retried
and a capture's own is not, while the recorder's own error is, a second attempt changing nothing
the first wrote; and every task and the run have a timeout. A run still going a minute past the
run's timeout reads failed, `deadline_exceeded`, as a Kubernetes Job past its deadline does, and the
recorder finishes a run only inside that deadline. The start is sent once: one Step Functions refused,
answering below 500, or one its credentials let nothing send, answers 502 and is recorded failed,
`start_failed`, when that record lands; any other failure may have begun the run, so it answers 202
like any other and the recorder or the deadline settles it.
Dev deploys no state machine and no grant to start one: its start answers 405 with `Allow: GET`, a
method "disabled by configuration" (RFC 9110 §10.2.1), and its list and read answer. Production then
depends on nothing in dev, as AWS's guidance on environments and NIST SP 800-53 CM-4(1) keep the two
apart. A run repeated writes nothing its first wrote, the capture's writes being idempotent by their
key, and is recorded as a run of its own. The recorder connects as admin, as every function of this
stack that reaches its cluster does.
THE CLIENT BUILDS THE OPS in `src/lib/writes.ts`, which the repository calls. A repository write is
a list of ops sent as one request under the strong tag `/view` or the last write gave, one write
at a time, so a tab is never refused against its own tag, and a read of the view sent before one of
its writes landed does not move that tag back. An update is a
patch, so a member its caller left `undefined`, which a form's update meant as a removal, goes out as `null`. A
day's save sends a `null` for each quote the stored day holds and the drafts no longer do, and no
`savedAt`, the server stamping the witness time. An asset goes out without `inzhur.units`, which
its door refuses, and with `createdAt` cut at the second, as the backup cuts it. A transaction that
creates its asset sends `asset.add` before `transaction.add` in its one request: the transaction
names the asset, and the request lands both or neither. The targets of the assets a save changes are
one list of `asset.patch` ops, within a request's bound of ops. A coupon confirmed from its card is
one list of the payout, the reinvest when it is ticked and the `asset.patch` that rolls `nextCoupon`,
and the delete of a confirmed coupon's payout is one list of the delete and the `asset.patch` that
moves the pointer back. A delete past the row
bound is the one write that is several requests: the 409 `too_many_rows` is answered with
`asset.prune`, each step a request of its own under the tag the last gave, until one answers no row
remaining, and then `asset.delete` is sent again. It stops at a reply that is not a write and at a
count that is missing or does not fall. The `dropped` that `snapshot.patch` and `snapshot.move`
answer is returned to the caller beside each op's answer.
THE CLIENT DRIVES THE IMPORT AND READS THE EXPORT in `src/lib/backup.ts`, which the repository calls,
and core cuts the parts (`backup/parts.ts`). Core refuses a file before anything is sent: a row that
fails a door the routes apply, `assetRecordSchema`, `transactionRecordSchema` or `priceRowSchema`, an
id that is no uuid, an asset row naming no asset or a deposit or withdrawal naming one, or a row whose
body alone passes the byte bound, is a fault in the importer's codes, since a part the route refuses
stages nothing and the commit then finds the manifest unmet. The rules between rows, a key twice or a
price naming no asset, are the importer's. A value no column takes, a NUL in a text or a date in year
0000, passes those doors: its part is refused 422 naming its table and no row, and the import aborts.
The rows go assets, then transactions, then prices, in parts within the route's bounds of rows and
of bytes, the bytes counted as bytes, numbered from 1, each a JSON object of the tables it holds. A part may hold the last assets and the
first rows naming them, since the route stages a part's assets first. An asset goes out without `inzhur.units`. Each part is put after the one before it answered,
under the SHA-256 of its exact bytes as `Content-Digest`, and the manifest's digest is the SHA-256
of the raw digests joined in part order. The commit goes under the tag the caller read. A 412 there
leaves the import open and comes back as a conflict naming it, for the caller to commit under the
new tag or to abort; a 5xx there is sent once more; any other failure of a part or of the commit, a
second 5xx and an answer with no tag among them, aborts the import and is returned. A 429 and an
answer lost in transit are the transport's, which sends the same bytes under the same number again. The export is `GET /state` read through the same row doors, and the CSV's
snapshots are cut from its prices by `snapshotsOfPrices`: one for each day priced, and none for a
day `/view`'s series merely carries an asset onto.
THE DIALOG REPLACES NOTHING BEHIND THE PERSON'S BACK. The diff it shows is the file against the
export read when the file was picked, and the press reads the export again and compares its tag with
the first's: a dataset that has moved since is shown again, with a caution, and replaced by nothing.
The safety backup is that second export, handed to the browser before the first part is sent, and
the commit goes under its tag; a commit refused 412 closes its import and shows the difference
again. An export moves no tag of the repository's: a write goes under what the view on screen was
read at, never under a newer one.
THE APP READS `/view` THROUGH ONE QUERY. `src/hooks/queries.ts` names the reads (`viewQuery`, and
`seriesQuery`, `balancesQuery`, `dayQuery` and `quotesQuery` under the same `['view']` key), none
asked for until
`GET /me` has named a user, and each is the
repository's, which sends the validator it last had for that read in `If-None-Match` and hands back
what it holds when the answer is 304, so a read of an unchanged view moves no body and renders
nothing. A screen or a form takes its SLICE with `useView(selector)`, the selector bound at module
level in `src/hooks/slices.ts`; until the read answers, a consumer in the shell is handed the slice
of an empty portfolio, `viewBody` over no rows, and reads `useViewReady` beside it. A SCREEN THAT
READS THE PORTFOLIO WAITS BEHIND THE VIEW (`Loadable`), and is the not-found for the super-admin,
who holds none: the shell alone until the read has been out
for `PLACEHOLDER_AFTER_MS`, a second, then the screen's drawn placeholders (`src/screens/placeholders.tsx`) for at least `PLACEHOLDER_HOLD_MS`, then the screen; a refetch shows
none, a first read that failed throws to the failed-screen state (*Not found and failures*), and a
caller nobody has signed in asks for nothing and sees neither the portfolio nor a placeholder, the
transport sending nothing without a token (*Auth model*). The curve of a period, a page of the
table and a day other than the caller's are reads of their own, nothing until their first answer
lands, so the curve's charts on /yield and on each /attributes item, Balances' table and the quotes
screen's rows hold their own boxes by the same rule while theirs is out, and keep the one they had
until the next lands (the curve), add the
next page under the rows shown as the reader nears the box's end, one page out at a time (the table, a
TanStack infinite query whose refetch reads every page again from the first), or are an empty day
(the day), Save waiting for the day it would write over. A first read of one of them that fails throws to
the failed-screen state as the view's does, a period whose read failed included, since the curve
kept in the meantime is the last one's, while a next page of the table that fails leaves the rows
shown; a caller nobody has signed in fails nothing. A READ IS FRESH FOR A BOUNDED WHILE,
`VIEW_STALE_MS`, and revalidated after it: TanStack's refetch on mount and on focus takes every read
that has gone stale, a curve, a page or a day cached off screen included, so moving between
screens within the window sends nothing, and a screen opened after it costs a request that is
usually a 304. A write invalidates the key and hands back the invalidation's promise, so a mutation
settles only once the view it may have changed has been read again and a control that waits on it
is never idle beside the old figure; the clock finding a new day (`useViewDayRollover`) does the
same. A CHANGE ANOTHER TAB OR DEVICE MAKES IS ANNOUNCED TO NO ONE: the write that would overwrite it
goes under a tag the API has moved, is refused 412, changes nothing, and says so once, in one
toast whichever control sent it, the failure message a control has of its own being for any other
refusal, while the view is read again; it is never sent again. The tag a
write goes under is the last the view or a write gave, which a sign-out or an account change forgets, and one that finds
none reads the dataset's own with the export. The transport asks the browser to store no answer
(`cache: 'no-store'`).
**Why.** One implementation cannot be a second source of truth, which is the objection to server
derivation and the reason importing core answers it. The archive is public reference data, so a second
copy would be a second history to keep honest and worthless anyway, its value being its
accumulation; user data is the opposite on both counts. AWS's guidance for DSQL keeps the admin role
out of everyday connections. A DSQL mapping binds the role behind an ARN, not the ARN: a role
replaced under its own name is refused while the mapping still lists it, and only a revoke and a
grant re-bind it (`infra/docs/dsql-constraints.md`). So the mapping names a role whose stack re-runs
the grant, and the trust names a pattern, because IAM stores a `Principal` ARN as the role's unique
id and a condition key's ARN as written. The grant runs at deploy and the capture creates its tables
at run time, so the reader's tables come from default privileges, which DSQL applies to a table
`admin` creates afterwards; the archive holds public reference data only, so no table in it is one
the reader should not see, and a test lists the tables and views the infra modules create so that
a new one is reviewed before the reader can read it. A privilege can come from a name, a column,
`PUBLIC`, a membership or a default set for one schema or for all of them, so the check reads what
the reader can do rather than where a grant came from. RFC 9110 §8.8.3 marks a tag weak when it
cannot meet the strong validator's characteristics, which a wall-clock day defeats, and §13.1.1
requires strong comparison for `If-Match`, so one tag serving both would fail every precondition.
Composing beats hashing the body: §8.8.1 blesses a digest only where it need not be recalculated
for each validation request, and under `no-cache` each request is one. The caller is an input
because every `data_version` starts at 0 and RFC 9111 §4.3.1 lets a cache validate a response it
cannot choose. The write's strong tag is an input, not `data_version`, so a change to how it is
built moves every read's validator: a read the held validator still matched would be answered 304,
and a tab would keep a tag no write matches. The strong tag names the caller too, so a tag read
under one account and sent under another's token, which a tab whose cookie another tab's sign-in replaced can do, is a 412 rather
than a write into the wrong dataset: RFC 9110 §8.8.3 gives a tag to the representations of one
resource, so sending another's is the client's error. The client closes it for a write: `forget()`
drops the tag the tab holds, and an operation begun for the old account sends nothing after. An
import commits under the tag of an export read in an earlier operation, which `forget()` does not
reach, so there the tag is what refuses it. The pair is digested, as the weak tag digests its inputs and as Rails digests the validators it is given, the
current user's id among those its documentation suggests, so the id is not served in a header CORS
exposes. `must-revalidate` binds only a stale response and lets a shared cache reuse one sent
with `Authorization` (RFC 9111 §5.2.2.2). None of AIP-185, Azure's, Zalando's or GitHub's API
guidelines puts a version in a response body, which can neither route nor cheaply reject; Next.js
sends its deployment id as a header. A header takes no `X-` (RFC 6648). The dates' digest leaves out the day of their row, which
every nightly capture moves without changing the dates. The lookback only bounds
the SQL window, wider than any gap between two of the archive's observations of one ref, since a
cutoff on carrying a price is rejected (*Derived figures and the seed*). API Gateway's HTTP APIs do
not compress and nothing sits in front of this one, so the handler codes the body itself: brotli
at a middle quality, as an origin codes a dynamic answer (Cloudflare's 4), and gzip at zlib's
default level. Only `/view` is coded, the body every first paint waits for; the other reads each
serve one screen's figure or form, and only the full-history curve is read by two, /yield and
/attributes, asked for once the figures are up. A cache keys a stored response by at least its
method and target URI (RFC 9111 §2), but a client keeping one tag per route would be answered 304
for a period or a page it never
stored, so the route and its parameter join the tag. The editors' rows ride the boot read because a
form waiting for a read of its own would cost a request per screen: Microsoft's Chatty I/O
antipattern says "Reduce the number of I/O requests by packaging the data into larger, fewer
requests", and TanStack Query advises restructuring the API "so you can fetch both of these in a
single query". The quotes come from the user's own rows because the rebuilt series quotes a carried
grid day and an archive price too, and a screen prefilling from it would save them back as
observations.
AIP-158 answers an offset it cannot fulfil "200 OK with an empty result set" and no next token, an
empty token being "the only way to communicate 'end-of-collection'", and Azure's guidelines omit
`nextLink` on the last page: an end read off a short page is wrong whenever the last page is full.
PostgreSQL warns that different LIMIT/OFFSET values "will give inconsistent results unless you
enforce a predictable result ordering", and a snapshot has no key but its date, so rows of one date
fall back to what they show. Payload 2.0 joins a query parameter sent twice with commas, so a
repeated one fails the list rather than picking a value. AIP-211 has a service "check authorization
before validating any request", so a caller the gate refuses hears that whatever the query says. RFC 9110 §8.8 has a successful state-changing request's validator describe the new
state, so writes chain without a read between them; `If-Match` compares strongly, and `*` is refused
before that comparison, which counts it a match, because RFC 6585 §3's 428 is for a request that
names no state. A request is one transaction because its effect and its stored response must commit
together (*User schema and deletes*), and applying ops in order defines what two on one entity mean,
as JSON:API's atomic extension, Spanner and Datastore do. The tag names no caller and every user's
first is `"0"`, so a browser that kept one user's export could revalidate it for the next: no cache
keeps it. The quotes screen saves a quote for a position held none of on purpose, and no per-unit
price reproduces one, so it is dropped rather than refused. A replacement deletes whatever its
sender did not send: AIP-134's example of a `PUT` that "unintentionally wiped out data because the
previous version did not know about it" is why Google APIs "generally use the `PATCH` HTTP verb
only". RFC 7396 has null values "indicate the removal of existing values in the target", and a
member a merge patch leaves out stays as it is. A price is a fact about an asset on a
day, not about a position, and every tracker read for the ruling keeps it so: Portfolio Performance
holds `prices` on the `Security` and its CSV export walks that list; Ghostfolio keys `MarketData` by
data source, symbol and date with no relation to a user, and exports every stored price of the
user's own custom asset profiles that its activities name, with no filter on holdings; and in
Beancount, Ledger, GnuCash and Wealthfolio a price names a commodity and a date, and no holding. A ₴
quote cannot carry three such prices: one on a day its position holds none, one whose held value
rounds below a kopeck, and one whose day now holds other units than it was stored at, which a quote
rounded to kopecks at those units can give back as a different price. `/view` carries each on to
later held days, so a file of quotes loses or shifts a price a restore must keep. A dataset outgrows
one transaction's row ceiling, and practice stages parts unseen until a commit: S3 "constructs the
object from the uploaded parts" on completion, and Azure's block "doesn't become part of a blob
until it's committed". The commit's checks are S3's composite checksum, whose part numbers "must be
consecutive and begin with 1", and a digest the client sends and the server verifies, as S3, Azure,
GCS and tus do and RFC 9530 names. DSQL defers a foreign key only to the end of its own transaction
— "the DEFERRABLE option applies to foreign key constraints only" — so a rule the keys hold is met
at the part that breaks it, as Salesforce loads "parent objects before their master-detail children"
and Spanner "must always load the parent before the children"; the client checks the whole file
first, as Ghostfolio validates "before any data is persisted". A part is "a few hundred rows rather
than thousands", AWS's loading guidance. A commit sent again answers 200 as AIP-155 answers a
duplicate, with the tag the next write needs, and an abort is 204 as S3's and tus's are.
The caller cuts by bytes as well as rows because an asset's name has no bound of its own and the
route counts the body's bytes, and a row that no cut can fit is the file's fault. A refused part or
commit aborts the import: a refused part stages nothing, so the manifest can no longer be met, where
a 412 leaves everything staged and means the dataset moved under the tag, which `If-Match` is for,
and what the file replaces is for the caller to diff again. A commit answered 5xx is sent once more
because that answer does not say whether the pointer moved, and the route answers it again either
way, 200 with the tag if it landed and the commit itself if it did not; a part answered 5xx is not
sent again, since the dataset is not replaced either way and the failure reported is then the true
one. The CSV's days are the stored prices',
the facts the export carries.
A settings write is a route of its own because it is the one write that must not move
`data_version`: a `/mutations` op bumps it, and every other tab's `If-Match` would go stale at each
change of period. Its read rides `/view` as Grafana's page boots with a `window.grafanaBootData`
whose `user` carries the signed-in user's theme, and as Mastodon's `InitialStateSerializer` lists
`:settings`; Grafana changes preferences by `PATCH /api/user/preferences`, "Update one or more
preferences without modifying the others." RFC 5789 §2 says "The server MUST apply the entire set of
changes atomically" and, where it cannot, "MUST NOT apply any of the changes"; §2.2 answers a
malformed patch document 400, one in a format the resource does not take 415 with an `Accept-Patch`
header, and a patch the server understands and cannot process 422. AIP-134's update "should include
the fully-populated resource", so the 200 answers the ten fields with their defaults filled. DSQL
reports two transactions that "attempted to modify the same row" as a serialization failure at
commit, OC000, so a merge made from a read is guarded by the write's own condition on the text it
read, as the version bump is by the version it read. The column's ceiling is DSQL's "Maximum size of
a column that's not part of an index", 1 MiB, which is also the most a request carries: the stored
text is held to it, so a write that would outgrow it is refused by name and not by the cluster.
A merge patch keeps what it leaves out and `JSON.stringify` leaves out a member whose value is
`undefined`, so a removal sent as `undefined` would keep the stored value: RFC 7396 spells a removal
`null`. A save of N targets as N requests spends N of the route's burst of five and its two requests
a second, where one list lands whole as a request does and is, in Microsoft's Chatty I/O
antipattern, "packaging the data into larger, fewer requests". Emptying an asset is the client's to
drive (*User schema and deletes*). A loop driven by a count the server answers ends only if the
count falls, so one that does not is returned rather than asked again.
The reads share a key prefix because one invalidation of it then reads again every read mounted, and
TanStack Query's guide on invalidations from mutations has a mutation whose `onSuccess` returns the
invalidation's promise stay pending until it finishes. A read's `staleTime` is bounded, not zero and not
infinite: zero would read the view again at every mount of a screen, where the owner's rule is the
fewest reads the client can bear, and infinite would leave a screen as old as its page. THE
PROFILE'S PASSKEY LIST HAS NO WINDOW, read at every mount and every focus: it changes through a
passkey registered elsewhere, on another device or in another tab, which this tab cannot learn of,
so a window would show the old list exactly when someone looks for the new one. A window
that ends lets TanStack Query's refetch on mount and on focus ask whether the view moved, which a
conditional read answers without the body, so no hook of ours invalidates on focus: it would send a
request for every read mounted at every focus, the window's included, and TanStack's own focus
refetch goes through a query's mounted observers, which a curve, a page or a day cached off screen
has none of, while a stale one is read again on its next mount. The only thing that changes the
view behind a tab is the sole user's other tab or device, and a write from this one against a tag
that moved is refused, so the window bounds how long a screen is behind and never what is lost.
The browser's HTTP cache is asked to store nothing because it would keep the portfolio on disk past
a sign-out, which nothing clears (OWASP's HTML5 Security Cheat Sheet: "do not assume client-side
storage provides confidentiality"); the client revalidates what it holds in memory. A write waits
for the one before it because, of two sent together under one tag, the one that commits later is
refused with a 412 against the tag the first moved, and the tab would have refused itself.
A day other than the caller's shows as empty rather than as the last
one picked because its rows are the baseline of a form, which would stand under another date.
**Rejected.** A service worker: the most browser-divergent layer in the plan, bought for an offline
the plan had already given up. · A mapping naming a user stack's function role: the archive deploys
from `dev` alone, so a role `main` replaced could not be granted again. · A `Principal` naming those
roles by ARN: it goes stale when SAM replaces one. · `Fn::ImportValue` for the identifier: an
imported output pins the stack exporting it, and the user stack deploys first. · A grant by a
fixed list of table names: it ran before the capture had created a fresh archive's tables, or a
newly added one, and failed the deploy. · Revoking each extra privilege by its source: a source the
sweep does not name survives it, and there is always another to name. · One validator for the read
and the write: a weak tag never satisfies `If-Match`. · A hash of the body as the read's tag: it
rebuilds the body to answer a 304. · `must-revalidate`. · Trimming `/view`'s repeats, an `assets`
list in place of each embedded asset or the period-invariant fields hoisted out of the six blocks:
the coding removes the repetition already, and they would change the composers' types, the golden
master and the screens that read those fields. · Node's default brotli quality: it spends far
longer per answer than a middle quality. · A deployment version in the body: AIP-185
versions an API, and the data tag `/view`'s body carries is a precondition a client sends back, not
the version of anything deployed. · Copying the model route's exact `If-None-Match` comparison: a
tag sent without its `W/` must still match. · Clamping a page past the last to the last: one URL
would answer another page as the rows grow, and a client's miscounted page would read as data. · A
default period: a stale tab's retired one would be answered as another. · Refusing two ops on one entity, as DynamoDB and Azure
do: neither gives a reason, and in-order application already defines the result. · Retrying a 412:
it is the precondition doing its work. · A backup of snapshots rebuilt from the prices, a day a later
edit left valuing nothing quoting nothing: the file holds no price for that day, so no restore can
write it back. · Hiding such a day from the export: its rows still refuse a move onto a day the client cannot
see. · Deleting such a price at the ledger edit: deleting a buy and adding it back wipes the prices
the user entered. · Quotes plus a per-unit price only where no quote can carry one: two encodings in
one row, and its quotes, rounded at each day's present units, still shift a price whose day's units
a later edit changed. · Deferring the import's whole-dataset rules to the commit, as pg_dump and
Spanner's import load before they key: DSQL defers no primary key and no foreign key past a part's
own transaction, and data tables without keys would let a row reach another generation. · Recording
a refused part so the commit can name its rule: none of the multipart protocols weighed remembers a
failed part, and S3 answers the commit `InvalidPart`. · Letting a second body overwrite a part, as
S3 and Azure do: a part's number then names whichever body arrived last, and the manifest's digest
would decide which. · `snapshot.put`, replacing the day: a day's quotes as the server gives them
back name no asset the day holds none of, and the screen prefills from them, so a day written again
deleted that asset's price, which no quote can carry, and answered that nothing was dropped. · A
put replacing only the positions the day holds: still a replacement, so a held position its sender
left out lost its price, the loss AIP-134 gives. · Every recorded day in `/view`: its size follows
the history, and the quotes screen reads one day. · The rebuilt series as the source of the recorded
quotes: it quotes a carried grid day and an archive price as well. · The settings as an op of
`/mutations`: it bumps `data_version`, so a period change costs a `/view` read and every other tab's
write is refused 412. · A `PATCH /me` with a `settings` member: nothing writes through `/me`, and a path of the settings'
own keeps the write to them. · A `GET /me/settings` beside `GET /me`: `/me` already carries the
settings on every load, so it is a second copy no screen calls. AIP-156 says a singleton "should", not "must", define a
Get; Mastodon's web client reads its settings from its boot payload (`InitialStateSerializer`) and keeps
`GET /api/v1/preferences` for third-party clients, which this app has none of; and every exposed endpoint
is one more for the inventory OWASP API9:2023 asks for. · A `GET /me/settings` read on every load,
with `/me` read only where the account is shown: the shell needs the role on every load, so `/me` is
read on every load anyway and a load would send three requests. · A `PUT` of the whole settings
object: it deletes what its sender did not send, such as a field a build that loaded before does not
know (AIP-134, above). · The settings kept on `/view` beside a light `/me`: two answers of one load
would each carry them and each overwrite the device's copy. · Dropping a name that is no setting, as a read does: a client sending a
theme would be answered 200 and find it stored nowhere. · Salvaging a list's strings, as a read
does: the write would store something other than what was sent and answer 200. · Taking
`application/json` as a patch as well: the route takes one patch format, and RFC 5789 §2.2 answers
any other 415. · A write that merges into the text the gate read without a condition on it: of two
writers naming different fields, the later would put back the earlier's. · Writing back only
what a read serves, the fields this build has with the values its rules accept or, for a list, its
strings: a backend rolled
back to a build that predates a setting, or accepts fewer values of one, would delete it at the
next patch of any other. · A day's save naming only the drafts: the merge keeps the quote they
cleared. · The targets of N assets as N requests: a burst of five, and a failure partway leaves a
plan half saved. · A coupon's payout, reinvest and roll, or a payout's delete and its reopening, as
requests of their own: a payout that landed alone settles the occurrence and takes the card away
with no reinvest or roll left to press, and a delete that landed alone loses the occurrence from the
due cards, the reminders and income. · An asset's last prune and its delete in one request: when the
delete still does not fit the bound the whole request is refused, and the prune with it. · Putting
an import's parts at once: a part naming an asset no earlier part staged is refused. · Carrying on
past a refused part: it stages nothing, so the commit's counts and digest cannot be met by the file.
· The CSV's snapshots from `/view`'s series: they quote the days an asset is carried onto, which the
file would present as recorded. · A `staleTime` of zero: every screen mounted would read the view again. · An infinite one, with
an invalidation when the page is shown again: a request for every read mounted at every focus, and
a hook where TanStack's own refetch of what has gone stale does the work. · An export that moves
the tag a write goes under: a tab would then write from a view older than the tag it sends, the
lost update the precondition is there to refuse. · The browser's HTTP cache, and a cache of the
view in storage (`experimental_createQueryPersister`): a portfolio left on the device past its
account's sign-out, which empties memory and leaves a persister's copy standing; a restore while the
session is still being asked for, since the view's read is mounted by then and a persister restores
in place of its query function, so the portfolio would paint before the app knows who is signed in
(*Auth model*); and figures older than their window shown before they are read again. The screen
shows its placeholders instead. A persister is taken up only where, at 360 with Slow 4G and CPU ×4
as delivered (*Measurement*), the page's first contentful paint, which waits on no API answer, is
at or under 2.5 s at p75 (web.dev's LCP "good" line) while the figures' paint is over it; #411
found the first not so.
· The last day kept while another loads: its baselines would stand under a date they are not
before. · A Lambda that waits on the capture to run an operation: AWS counts one Lambda calling
another an anti-pattern, and an asynchronous invoke is retried twice by default. · Lambda durable
functions: a new SDK and replay determinism for a few runs a year. · Lambda destinations on the
capture: configured on the archive's function, one for every environment. · An EventBridge rule on
an execution's status as the recorder: its events are delivered on a best-effort basis. · A
`timed_out` state beside `failed`: no caller would branch on it, and AIP-216 adds only states useful
to a caller. · An `Idempotency-Key` on a start: it would fold two deliberate runs into one record.

## API shape
**Decision.** No version in the path: every route is `/<resource>…`, its segments in kebab-case.
The document generated from the template (`infra/src/openapi.ts`) tags each operation with its
first path segment alone, and lists each tag once with a description, in the order its operations
first appear, which is the order Swagger UI shows its groups in. An `operationId` is camelCase,
`-` included. The caller's own singletons are paths under `/me`: `/me/settings`, `/me/terms`,
`/me/deletion` and `/me/account`, as Microsoft Graph serves `/me/mailboxSettings` beside `/me`.
A read without a body is a GET; a write takes the method whose semantics it has: POST,
PUT, PATCH or DELETE. A safe read with a body would be a QUERY (RFC 10008); it is a POST that writes
nothing instead, because an HTTP API takes no `QUERY` route key, routes a QUERY through an `ANY`
route, and its CORS cannot admit one that carries cookies (#393). The one such read is
`/auth/passkey/list`. No route key, method or CORS setting takes `QUERY`. `CreateRoute` refuses the
route key; a REST API's `PutMethod` refuses the method, from the CLI and from CloudFormation alike;
and `ImportApi` and `ReimportApi`, which CloudFormation calls to create and update the API from
SAM's body, answer "Method QUERY is not supported" to `QUERY` among the CORS methods. `ReimportApi`
reads a `query` operation as an unexpected attribute: a warning that `FailOnWarnings` turns into a
refusal; without it the import succeeds, ignores the key and leaves the path with no route. With
`AllowMethods: *` the preflight answers a literal `*`, which the Fetch standard reads as a wildcard
only when the request's credentials mode is not "include".
**Why.** A version in the path exists so that independent clients can move at their own pace (Google
AIP-185, written for APIs with many consumers). Here the only client is the SPA, deployed from the
same commit as the API, so a breaking change is a deploy, not a version: Zalando's guidelines forbid
URL versioning and ask for kebab-case segments. The two deploy in separate workflows, so a renamed
route answers 404 to one side for the minutes between them, and to a tab still on the old bundle
until it reloads, and so does a body that loses a member the old bundle requires; that
window is accepted rather than paid for with a route kept under both names. Grouping by resource is how Stripe and GitHub
organise their references, and each operation already states its security posture on its own.
**Rejected.** `/v1` on every route: a promise of coexisting versions nothing would keep. · Tags by
audience (public, user, admin), OAS 3.2's `kind: audience`: the posture is already each
operation's `security`, and a group would split one resource's routes across two places. · The
list as a QUERY through an `ANY` route on an API of its own with no CORS, mapped at
`auth/passkey/list`, the relay answering its own preflight: a second API and a hand-written CORS on
the relay, for a read that answers `no-store` and is never retried, so the caching and retries the
method allows would buy nothing. · The API's CORS moved into every handler, since API Gateway
ignores a handler's CORS headers while the API has its own: each path would need an OPTIONS route
or a catch-all, and the API declares neither.

## Auth model
**Decision.** Cognito Essentials behind a JWT authorizer, and ONE POOL PER
ENVIRONMENT — a shared one would spend a production monthly active user on every dev sign-in and put
dev identities in the table a real portfolio is keyed by. The passkey relying party is the
environment's own APEX: an RP ID cannot change afterwards without stranding every credential
registered against it, and `reference/COGNITO-POOL-PARAMS.md` carries its cost. SIGN-IN GOES THROUGH
A RELAY ON A CONFIDENTIAL CLIENT — RFC 10017's token-mediating backend, `/auth/*` on the API — which
holds the only copy of the client secret, so no sign-in skips it. WHERE EACH TOKEN LIVES: the
refresh token in a `__Host-Http-` cookie on the API host, HttpOnly, Secure and SameSite=Strict,
which the relay alone sets and reads; the ID token, which the authorizer checks, comes back in the
relay's body and is held in the app's memory. THE ACCESS TOKEN STAYS WITH THE RELAY: it registers a
passkey, and it also authorizes `DeleteUser` and an address change the pool asks no verification
for, and RFC 10017 §6.2.2.3 says a backend whose token "features a superset of the scopes requested
by the frontend" "SHOULD NOT return it to the frontend". It is sealed into one more `__Host-Http-`
cookie, because §6.1.3.2 says a BFF whose cookies hold access tokens "SHOULD encrypt its cookie
contents": AES-256-GCM under a key HKDF draws from the client secret, as Auth.js draws its own from
`AUTH_SECRET`, so there is no second secret to store. The cookie lives as long as the token and is
cleared wherever the refresh cookie is, and revoking a refresh token revokes every access token it
issued (AWS, *Ending user sessions with token revocation*).
SIGN-IN IS THE APP'S OWN SCREEN, not managed login: a deviation from RFC 10017 §7.3, which says a
browser app on OAuth or OpenID Connect "MUST use a redirect-based flow", ruled by the owner knowing
it. It is IDENTIFIER-FIRST because the pool is — Cognito issues no passkey challenge without a
username — so the address goes first with `WEB_AUTHN` preferred, an account with a passkey gets the
OS sheet at once, and every other answer leads to the password, proved over SRP so it never leaves
the page. THE PASSWORD ANSWERS THE ADDRESS STEP'S SESSION rather than starting afresh, so a sign-in
solves one bot check: it selects `PASSWORD_SRP` on that session, `SELECT_CHALLENGE`'s or a passkey
challenge's no credential has answered, then answers the verifier. The session answers once and
lives three minutes. The selection checks no password, so an expired session is refused there and
never reads as a wrong one: the press then starts afresh with a token, the typed password kept.
Cognito answers an address with no account along the same chain, and its lockout at the selection
(`docs/reference/COGNITO-POOL-PARAMS.md`). THE FIRST SIGN-IN SETS THE
ACCOUNT'S OWN PASSWORD: the invitation's temporary one answers `NEW_PASSWORD_REQUIRED`, and the new
password answers that same challenge, under the name the proof signed in as — no second start, so no
second token, and the temporary password is not kept. A refused new password leaves the session
usable; it lives three minutes too, and an expired one returns to the password step, the typed new
password kept for the way back (WCAG 2.2.5). The pool's rule is on screen before any refusal. The new
password travels in the body, as that challenge takes it — Cognito has no SRP form for setting
one. THE TEMPORARY PASSWORD NEVER BECOMES THE ACCOUNT'S OWN: it sits in an
invitation mail, and OWASP ASVS 5.0 6.4.1 says initial secrets "must not be permitted to become the
long term password". So the pool keeps a password history of 1, which refuses it at the first
sign-in. One is the current password alone: Microsoft Entra's rule on a change ("The last password
can't be used again") and the least that meets 6.4.1, and nothing cited asks for more. The relay
answers that refusal apart from a weak password, and the app says it in a sentence of its own that
names the temporary password, since under a history of 1 it can be no other. THEN A PASSKEY IS
OFFERED, and again after every password sign-in while
`ListWebAuthnCredentials` lists none; an answer Cognito cannot give offers nothing, and no «not now»
is remembered. REGISTRATION AND THAT LIST GO THROUGH THE RELAY, `/auth/passkey/list`, `/start` and
`/complete`, which makes each call with the token it sealed: token-authorized operations, which take
no secret and no IAM grant. No passkey call writes a cookie, so none takes the lock below, and Start
stays the one fetch before the OS dialog, the most Safari before 17.4 waits through. EACH CALL NAMES
THE ACCOUNT ITS TAB SHOWS, the ID token's `sub`, and the relay acts only when the sealed token is that
account's: the cookie is the browser's, and another tab's sign-in replaces it. The sealed token lives
as long as the ID token set beside it. The list and Start each first ask for the account, which
refreshes both when under a minute is left; Complete, after the OS dialog, names the account Start
was given. A GOOGLE SIGN-IN'S TOKEN MAKES NO PASSKEY CALL: those calls require
`aws.cognito.signin.user.admin`, which every API sign-in's token carries and a Google sign-in's lacks,
the client allowing only `openid email profile`. So no offer follows a Google sign-in, and a tab whose
cookie another tab's Google sign-in replaced lists and registers none until it signs in with its
password again. THE RELAY TELLS THAT TOKEN APART: one whose `scope` lacks the admin scope is answered
403 `insufficient_scope` before Cognito is asked, as RFC 6750 §3.1 answers a good token short of a
scope, and never the 401 that a missing, unopenable or another account's cookie gets, or a token
Cognito no longer takes; only the 403 lets the profile say «Ви увійшли через Google» of the session
it is in.
COGNITO'S LOCKOUT ANSWERS
429, told from a wrong password by its message alone. OWASP's Authentication Cheat Sheet lists a
locked account among the cases one generic error should cover. What that guards against, a
difference that shows whether an account exists (CWE-204), the lockout does not add: an address
with no account is locked out after as many failures and answered alike, and a locked-out account
with a passkey is still offered it (`reference/COGNITO-POOL-PARAMS.md`). THE RELAY ANSWERS
`PasswordResetRequiredException` AS A WRONG PASSWORD, 401, the app offering no reset: AWS documents
that answer in its place for an imported user while user existence errors are prevented (*Managing
user existence error responses*), and some addresses with no account meet it at every start, so a
401 there does not show that the address holds one. The address step, having asked for no
password, shows it as a sign-in that couldn't finish. The SRP maths is Amplify
JS's, ported onto `BigInt` and WebCrypto; the WebAuthn JSON is `@simplewebauthn/browser`, because
the native `parseRequestOptionsFromJSON` arrives in Safari 18.4 and the build targets Safari 16 —
though sign-in starts at 16.4, the first to send the `Sec-Fetch-Site` the relay admits a caller by. ONE
WEB LOCK ACROSS TABS covers every relay call that writes the cookies — refresh, the sign-in's
respond, sign-out — held until the answer lands: two refreshes with one token fork the family and
the jar keeps whichever answer lands last, and a refresh answering after another tab's sign-in
writes an ended family's token over the new cookie. The relay and the pool are looked up by the
page's host, which is what the relay admits a caller by. THE PORTFOLIO SHELL ASKS FOR THE SESSION ON
EVERY LOAD — the session is the browser's, not the portfolio's — and once the relay has answered, a
page asks no more; so a sign-out
is offered only once the relay says someone is signed in. The account's address is the ID token's
`email`, READ AND NEVER VERIFIED, a label only: the ID token is the client's to read, and the API
verifies every token it is sent.
The relay reads the secret from Cognito with `DescribeUserPoolClient` and caches it per execution
environment, so there is no second copy to drift and no store to pay for; its routes refuse a
request without the custom header or from another site before anything else. THE TURNSTILE SECRET
HAS NO SUCH READER, so it is an SSM SecureString named for its environment, which the deploy writes
from that environment's GitHub secret on every run and each function that checks a token reads once per
execution environment, again after a failed read, dropping a value siteverify calls invalid; the SDK
that reads it loads on that first read, which the relay's other routes never make. OWASP: "It is even better when the consumer
of the secret retrieves the secret"; Parameter Store's standard tier costs nothing and is meant for
"secrets for low-risk environments", and the secret mints no token. The three stores refused for
the Cognito secret fall away for this one: written by the deploy, the parameter is no hand copy; it
carries no monthly charge; and it is not held in the function's configuration. THE API ANSWERS ON
ITS OWN HOST ALONE: CORS names the deployed hosts the app maps — the apex, `www` and `dev` — and no
other origin, and the generated `execute-api` endpoint is disabled, so every call arrives at the
host the relay's `__Host-` cookies are set on. THE REFRESH TOKEN IS BOUNDED AND ROTATES, which answers the three refresh requirements the browser BCP singles out and no
more: that section incorporates RFC 9700, whose replay rule Cognito meets only in part — past the
grace window it refuses a rotated-out token and revokes nothing, and inside the window a replay
succeeds and forks the family, so the app refreshes once at a time across tabs. THE RELAY KEEPS THE
FAMILY'S ORIGINAL, to revoke on a replay that arrives with it: only the live token or the sign-in's
own ends every branch when revoked, and the relay cannot know which branch is live. A second
`__Host-Http-` cookie holds it, set at sign-in and never re-set; a replay revokes the original sent
beside it. SIGN-OUT AND A COMPLETED SIGN-IN REVOKE BOTH REFRESH COOKIES' TOKENS, a token both hold
once:
the two can belong to two families — a refresh answering after a new sign-in overwrites one —
Cognito revokes a family and never the browser, and a token forgotten unrevoked refreshes until its
family's lifetime ends, while revoking a dead one costs a call (RFC 7009 §2.2). A sign-out that
cannot revoke one keeps every cookie for its retry; a sign-in completes regardless, the old family
capped by its own lifetime. Cognito has no inactivity expiry, so the idle timeout is the refresh
cookie's `Max-Age`, re-set on every refresh — a UX bound and not a security boundary. The original's cookie
lives as long as the family can instead — each rotated token is valid "for the remaining
duration of the original refresh token" it replaced, AWS says — so a live family whose session
idled out still has its original in the browser, and the next sign-in there revokes it.
GOOGLE IS THE ONE SIGN-IN THAT LEAVES THE PAGE, and still not for managed login: `/auth/google/begin`
answers an authorize URL naming `identity_provider=Google`, which Cognito says "silently redirects
your user to the sign-in page for that identity provider", and Cognito's code comes back to
`/auth/callback`, which hands it to `/auth/google/complete` under the one lock. The relay redeems it
at the token endpoint with the secret in Basic, and sets the cookies as any sign-in does. THE FLOW IS
BOUND TO THE BROWSER THAT BEGAN IT — PKCE "securely bound to the client and the user agent", RFC 9700
§2.1.1 — a fresh state and S256 verifier per redirect in one more `__Host-Http-` cookie, for the
fifteen minutes Auth.js keeps its own pair; a code arriving with no verifier or another flow's state
is refused before it is redeemed and leaves any flow in progress alone, and a code the token
endpoint refuses spends its own. THE APP LEARNS WHETHER GOOGLE IS ON FROM THE REFRESH ANSWER every
load already asks for, so knowing costs no call of its own — Supabase publishes the same flag on
`GET /settings`. The relay reads it from the client's providers, again once five minutes old, since
a deploy that turns Google on or off changes the client and not the relay. Until the answer lands the
card holds the pair and the link beneath it, which the pair arriving later would push under a
pointer; after a load the relay never answered the link shows, and a pair arriving later fades in. BEGIN SENDS `prompt=select_account`, which Cognito forwards to Google, so
after a sign-out the next Google sign-in asks which account rather than signing the last one straight
back in. EVERY SIGN-OUT WHILE GOOGLE IS ON LEAVES THROUGH COGNITO'S LOGOUT, the only way its session
cookie is cleared — `GlobalSignOut` "doesn't clear the managed login session cookie" — so the relay
names the endpoint and the app goes there, to land on `/sign-in` or `/apply`, the two sign-out URLs
the client lists; a tokenless sign-out too, since nothing the relay holds says whether the browser
has a session there. SIGN-OUT EVERYWHERE ENDS EVERY SESSION THE ACCOUNT HOLDS, THIS DEVICE'S LAST, and
only behind a sign-in under five minutes old: `/auth/sign-out/global` reads the window from the
`auth_time` of the access token it sealed, which a refresh never resets, and refuses a token five
minutes old or more as `insufficient_user_authentication`, and one that is not the tab's account
as `not_authorized`.
THE SESSION MUST STILL BE COGNITO'S: the token's own claims cannot say whether a sign-out or another
device already ended it, so Cognito is asked with the token itself — `GetUser` for an API sign-in's,
`/oauth2/userInfo` for a Google one's, which lacks the admin scope — and a token it refuses ends no
other session; this browser's is over, its cookies cleared as a refused refresh clears them, so a
retry after a lost answer leaves no dead cookie, and while Google is on it names Cognito's logout
too. A BROWSER NO COOKIE CAN SERVE IS OVER HERE TOO: a request with no refresh cookie and no access
token that opens is answered the same way, so a Google session leaves through the logout. The refresh
cookie decides, as it does on the refresh route: it is re-set on every refresh and outlives the access
cookie, which lives only as long as its token, so an access cookie missing or unopenable beside a
refresh cookie stays a plain `not_authorized`, which the app settles with one refresh. THE RELAY
ENDS THEM, with `AdminUserGlobalSignOut` on its own pool by IAM and the token's pool username, because a Google sign-in's token lacks the `aws.cognito.signin.user.admin` scope
`GlobalSignOut` takes; then it revokes and clears this browser's cookies as a sign-out does, and
names Cognito's logout while Google is on. Any other refusal, or a failure before Cognito ends
them, ends nothing, so a retry still carries what it ends; after it, this browser is signed out though a revoke
fails, since every token is dead. NOT EVERYTHING ENDS AT ONCE: Cognito says other requests "might be valid until your user's
token expires", and the API's authorizer checks the signature and `exp` alone, so an ID token
already issued is accepted for the rest of its hour, and another device's tab reads until its next
refresh is refused. A RE-AUTHENTICATION THROUGH GOOGLE NAMES THE TAB'S ACCOUNT to begin, which then
sends `prompt=login` — Cognito "requires users to re-authenticate even if they have an existing
session" and forwards it to Google — and binds that account to the flow; a code that comes back as
another account is refused, its tokens revoked and this browser's session kept, and the answer
names Cognito's logout, which alone clears the managed-login session that account left. Google "does not
support Google Account reauth requests", so a live Google session can pass without asking: that gap
is Google's, and the five minutes still hold. The button is Google's: its colours per theme and its
face, Google Sans Medium, as the branding guidelines fix them for "the app verification process", and
the bundle's own G cropped to its box.
Registration is an APPLICATION,
not an open door, and THE DOOR CARRIES A BOT CHECK OF ITS OWN, Cognito's threat protection being a
paid tier: `/apply` holds a Cloudflare Turnstile widget in Managed mode, and the route verifies its
token with siteverify, once the body names the current terms version (*Legal documents*), the caller's IP address as `remoteip`, before the cluster is asked. A missing,
refused or replayed token, or a pass solved for another form or host, answers one 403; a siteverify
that cannot answer admits nobody. SIGN-IN CARRIES ONE TOO, because Cognito's lockout is per account
and credential stuffing tries many accounts once each, which it never sees; NIST SP 800-63B-4
§3.2.2 lists a bot challenge before authentication among the ways to avoid malicious lockout, one
per attempt rather than per screen. Every `/auth/start` carries a token from the widget of the step
that sends it — the address step, the passkey retry, which takes its widget with its sentence, and
the password step once it holds no session, after a refused password or an expired session, its
widget then entering above the button — checked the same way
under the action `sign-in` once the body, the configuration and the client secret have been read, so
no failure of ours spends the single-use token. A press before the token waits on the password step;
on the address step and the retry it is refused with a sentence, because their start opens the
passkey sheet, and WebKit keeps a click's gesture across a fetch for ten seconds and no other wait.
A start that carries no token is refused as a refused one is. THE DEV API ADMITS A TEST BYPASS, AND
PRODUCTION HOLDS NONE: Turnstile detects an automated browser, as Cloudflare's testing page says of
every suite, so on the dev server `?botcheck=test` renders Cloudflare's always-pass test sitekey,
and the dev server's proxy adds `x-bot-check-bypass` from a file outside the repository, so the page
never holds it. The dev relay's start passes a header that matches a dev-only SecureString, compared
as SHA-256 digests in constant time, without asking siteverify; it refuses one that does not match,
leaves a request without it to siteverify, and logs a pass as one line that never carries the value.
The gate is a secret the server holds, as Clerk's Testing Tokens and Firebase App Check's debug
token are; production names no parameter, grants no read and writes none, ASVS 5.0 13.4.2 asking
that debug modes be off in production, and `/applications` has no bypass anywhere. Three were
refused: Cloudflare's test secret, whose keys are public and which passes any token while naming
another host and no action; trusting `localhost`, which `Origin` and `Sec-Fetch-Site` let any caller
claim; and an allow-list of accounts, exactly the target credential stuffing has. The deploy writes
the parameter from dev's GitHub secret and fails when it is unset, shorter than the relay's floor or
holds whitespace, since a skipped write would leave a revoked value live and a short one is a
guessable credential; the relay admits nobody on a stored value under that floor, so an empty header
never matches a blank one. It keeps a read for the default TTL of AWS's Parameters and Secrets
extension, so a junk header costs one read per window and the deploy that writes a rotated secret
revokes the old one within it.
Sign-up
writes the row that carries status and role, and approval mints the identity — so approve is a
Cognito write and a row REPLACEMENT, a DSQL primary key being immutable. A DECLINED APPLICATION IS
DELETED AT THE DECISION, ITS IDENTITY WITH IT: a `pending` row owns no account and no dataset, so
neither outlives it, and the address may apply again, as Mastodon and Lemmy let a deleted applicant.
While a registration window is open a decline keeps nobody out, the gate admitting any verified
address that holds no row and whose identity the pool still holds enabled.
Reject disables the identity under the address, deletes the row guarded on `pending`, then deletes
the identity and any Google profile `ListUsers` finds under the address, which the alias misses.
The row delete is the point of no return, DSQL letting the earliest commit win against
a racing approve, and the one step nothing undoes comes after it, where the Saga pattern puts it and
where Mastodon suspends and GitLab blocks before they delete. A delete that fails answers 500 and
leaves an identity no row admits and no call can retry, the row being gone: an operator deletes it. Rejecting an `active` account stays a status and a disable, the account
owning a dataset, and is the one `rejected` row. Once the row is decided it signs the account out
everywhere (ASVS 5.0 7.4.2), as the deletion does: the disable already revoked the local profile's
tokens, so the sign-out reaches a Google profile left unlinked. A failed sign-out answers 500 with
the row rejected, and rejecting again retries it, past the Saga pattern's point of no return.
`POST /admin/users/{id}/enable` undoes it, the identity first and then the row back to `active`,
refusing a pending application with `undecided`, as Okta and Mastodon keep approve and unsuspend
apart, and an account already on with `already_decided`, AIP-216 making a transition from the
wrong state an error. AN ACCOUNT HOLDER DELETES THEIR OWN ACCOUNT through
`POST /me/deletion`, behind a sign-in under five minutes old, read from the ID token's `auth_time`
and refused at five minutes as sign-out everywhere refuses. The backend owns it, as Auth0, Okta and
Entra keep deletion, `DeleteUser` taking an access token no page holds; a function of its own serves
it, so the one behind every portfolio write holds no delete. The deletion ends every session first,
`AdminUserGlobalSignOut` on the local account and on each Google profile under the address, so no
other device takes a fresh token while the rows go; an ID token already issued is turned away by
the row's absence once it is gone. AN OPEN WINDOW'S GATE ASKS THE POOL BEFORE IT PROVISIONS AND
AGAIN AFTER, `AdminGetUser` by the token's `cognito:username`, matched on its `sub`: Cognito's
revoked tokens still pass a check of signature and expiry, which is the authorizer's, and a Google
profile signed in again keeps its username under a new `sub`. A token whose identity is gone, or
disabled, as a declined application's local account is before its row goes, is answered
`no_application`; a write its identity did not outlive is taken back, CWE-367's recheck after the
use, and so is a write the pool cannot confirm afterwards, whoever made it: fail-safe, the next
request of a caller who does exist provisions again, where leaving it could strand a row no
identity can delete. The deletion deletes the rows once more after the identity, so a gate that
wrote between the two is caught by that pass and one that wrote after it by its own recheck. The
check runs on the one path that writes for a row-less token, and only while a window is open; ASVS 5.0 7.4.1's
other answers, a list of terminated tokens or a per-user cutoff, would refuse nothing the row's
absence does not already refuse elsewhere. THE IDENTITY GOES LAST, after the row: while it stands its holder
can sign in and ask again, and a deletion that stopped between the two is finished by the same
route. It asks for no terms, erasure waiting on no acceptance. The only active super-admin is
refused, no path back in existing without one, and `GET /me/account` names them so the page refuses before any press.
THE SAME PRESS MAY SCHEDULE THE DELETION INSTEAD, behind the same sign-in: every session ends first,
then the account is held and the route answers 202 with the last day it can be cancelled. A HELD
ACCOUNT IS REFUSED `scheduled` ON EVERY ROUTE, the deletion's included, a 403 that carries the day
and whether this sign-in may cancel. `DELETE /me/deletion` cancels, and only for a sign-in made
after the request, read from `auth_time`, which a refresh never resets: an ID token already issued
is accepted for the rest of its hour, so a tab still holding the older sign-in is told it may not,
and is signed out rather than offered a cancel that fails. A sign-in in the request's own second
counts as before it. The cancel asks for no sign-in fresher than that one, and none waiting answers
204 as a DELETE of nothing does. THE PAGE THAT PRESSED SIGNS OUT AT ONCE, before any read can meet
the gate, and lands on `/sign-in` with the deletion's own sentence, the scheduled one naming the day
the route stored: the app mails nothing, so that sentence is the notice. FROM THE END OF THE LAST DAY THE GATE ANSWERS `no_application`, as
it answers a token whose account is gone, so no gate offers a cancel after the day. Cognito fires
no trigger on a deletion, so whoever deletes an identity by hand clears its `app_user` row too, and
nothing watches for one. AN OPERATOR DELETES AN ACCOUNT ON REQUEST through `DELETE /admin/users/{id}`,
behind the super-admin gate: an `active` or `rejected` one, never the caller's own, the demo or a
pending application, which a decline deletes and which answers `undecided`, not the gate's
`pending`. It runs the deletion's core in purge's order, sessions, identities, then the rows last,
because the operator's next ask is what finishes a deletion cut short and the row is what that ask
finds; a row already gone is a deletion that finished. The app mails nothing, so the operator tells
the person. THE
APPLICATION IS THE APP'S
OWN FORM, `/apply`, one address posted with no cookie, since its route reads none; the endpoint
answers every address with one constant, so the form can say only that it was recorded. A CALLER THE
API REFUSES on a route every user may call — pending, rejected, no application, forbidden, terms, scheduled — sees that
answer IN PLACE of the route that asked, held in memory, and every way out it offers is a sign-out but
two, each the answer's own write after which the route that asked reads again with no sign-in: the
terms step's acceptance and the window's cancel; an
admin route also answers `forbidden` to an active user who is not a super-admin, so its `forbidden` is
not read that way. A PORTFOLIO ROUTE ANSWERS `forbidden` TO A SUPER-ADMIN (`userOnly`), who
administers from an account of its own (NIST SP 800-53 AC-6(2)) and whose shell sends no such read.
The gate admits `user` rather than refusing `super_admin`, OWASP's "deny access by default", so a role
added later reads no portfolio until somebody says why it may. The account's own routes stay open to
it, `/me`, `/me/account`, `/me/settings` and `/me/terms`, and `user-only.test.ts` holds every other
route on the view and mutations functions to the rule. THE DATA ROUTES HAVE ONE TRANSPORT, `src/lib/transport.ts`, which the
repository calls. It sends the ID token as a bearer, and no cookie, to the API the page's host names, and hands
each answer back as a typed reply: the six refusals apart, `scheduled` only with the day it names; a 304 and a 412, a 409 for a write still running,
a 422 for an invalid op or for a reused key, a 413, a 428 and a 429 each as a kind of its
own, a 401 for a sign-in too old (`insufficient_user_authentication`) as a 401's kind marked so; any other answer by its status and body. A body goes as the text it was given, under
`application/json` unless its caller names a type, as `PATCH /me/settings` must. Nothing is sent where
the host names no API, nor where the account is signed out or a sign-out is running, the pair held
meanwhile being the account's that is leaving; the reply to the latter two is a 401's kind. It shows
a refusal only for a route every user may call, which the first segment of its path names, and only
when no sign-out has begun and the account has not changed since the request did: the session counts
a sign-out when it begins, because its status changes only once the relay answers, and an account
change when a signed-in answer names another account than the one held with no sign-out between,
the cookie another tab replaced. A sign-out that begins, or an account change, during a call ends it
before its next send, since the next token may be another account's and a write would carry the
first one's tag. A 412 is never sent again. ANY OTHER 401 IS A TOKEN API GATEWAY'S JWT AUTHORIZER
REFUSED before a handler ran, which RFC 6750 §3.1 lets the client renew and send again: the
session asks the relay for a pair past the refused one, one refresh shared by every call refused
together and none where another call has replaced it already, and the call goes again one time
under the same `Idempotency-Key`, a call marked once included. A relay that refuses ends the
session, a 401's kind, and the shell lands on `/sign-in` saying so; a renewal the relay could not
answer is asked again on a token's schedule and then returned as a lost connection; none is asked
once a sign-out has begun; a renewed pair the API refuses too is a failure by its status, the failed-screen
state with the shell kept, never an empty screen.
A 429, a lost connection and a 409 for a write still running are sent again after a Full Jitter wait
drawn from up to half a second and doubled at each retry, at most four times, and are then returned
as they stand. A token the relay could not be reached for, a refresh the network lost or a load it
never answered, is asked for again on the same schedule and then returned as a lost connection. An
attempt waits only as long as API Gateway can take to answer, `ANSWER_MS` as the relay's calls do,
and one it does not answer is a lost connection. A keyed write goes under one `Idempotency-Key` for
all its attempts, so an answer lost in transit finds the 200 the server stored. A `derivation-id` that differs from the build's is
returned with the answer and acted on by nothing: `pnpm dev` defines the build's from the local
checkout and proxies to the deployed API, so on a branch the deploy lacks a reload on a difference
would not end. A SIGN-OUT THE RELAY HAS ANSWERED, OR AN ACCOUNT CHANGE, EMPTIES WHAT THE PAGE HOLDS OF THE ACCOUNT:
the query cache, the tag a write goes under, a settings change not yet sent and the quote draft with
its stored keys, by one wire (`src/lib/api.ts`) whichever control began it, so the next account on
the page reads its own and finds none of the last one's. The device's copy of the settings stays,
and the next account's first answer overwrites it (*Persistence today*). The repository forgets first, because the reset starts the screens'
reads at once and they are the next account's. What it began for the account ends with it: a write
still waiting its turn, an asset delete between its steps or an import between its parts sends
nothing more, and an answer to any of its calls, a read's included, that comes after is returned as
a 401's kind, so no tag, ops or file of the last account go out under the next one's token. Another tab's sign-out or sign-in reaches a page only when its own
refresh meets the cookie, as a refusal or as the other account's pair; until then it shows what it
last read. The queries are reset and not removed, since a removed query leaves the screens
mounted over it on their last figures and a read in flight unsettled; a load the relay never answered says nothing of the account and clears nothing. A
portfolio route asks the API only with a token, so signed out it sends nothing and shows no
portfolio and no placeholder. A SIGN-OUT THAT LANDS ON `/sign-in` SAYS SO THERE, ONCE: the fact rides the navigation
as router state, and the page replaces its own history entry the moment it arrives, a status line
above the title that submit empties and holds. Through Cognito's logout the page arrives by a load
from another origin, which router state cannot cross, so this tab's session storage carries the fact
and the page forgets it once read. THE AUTH PAGES WARN AGAINST SELF-XSS IN THE CONSOLE, in a
production build only, once per page load and in the page's language: a styled headline, then the
whole warning in plain text.
**Why.** Nothing decided at token-issue time can revoke anything, at any lifetime, so authorization
belongs to the API, read from that row on every request. A refresh token script can read outlives
the page that stole it; one in an HttpOnly cookie, exchangeable only with a secret the browser never
holds, leaves injected script the ID token and nothing longer-lived. The access token is kept off the
page because nothing in Cognito narrows what its holder may do: `DeleteUser` evaluates no IAM, an
API sign-in's token carries `aws.cognito.signin.user.admin` and no other scope, and the pool offers
no trigger on a deletion. `DeleteUser` refuses the ID token (`reference/COGNITO-POOL-PARAMS.md`).
A finished sign-out should land on a page that "clearly indicates" the user is no longer signed in
(web.dev, *sign-out best practices*), announced as a status without taking focus (WCAG 4.1.3); the
browser keeps `history.state` across a reload and Back/Forward, so a fact read and left in place
would be said again on every one of them.
The offer is Google's passkey journey — "authenticating the user as usual, let them know they can
create a passkey, trigger the OS dialog for passkey creation, and then let them know that the
passkey was successfully created" — and Amplify UI's Authenticator, which lists the credentials
after a sign-in and prompts only on an empty list. It prompts when the list errors too; here that
would invite the `InvalidStateError` of a passkey that already exists, of which web.dev says "The
site shouldn't treat this as an error."
The IETF's `Idempotency-Key` draft is what lets a client send a POST again, and it names 409 as the
one refusal a client sends again with no correction; a 412 is the precondition doing its work, which
sending it again unchanged cannot change. AWS's backoff study shows exponential backoff alone still
leaves clusters of calls and jitter spreads them, and says most AWS SDKs support both in their
standard retry mode; its Builders' Library calls a retry "selfish", hence a bound. The window starts at
the half second in which the API's two requests per second refill one token.
OWASP ASVS 5.0.0 7.5.2 asks that users can "terminate any or all currently active sessions" while
"having authenticated again with at least one factor"; no Cognito API lists a user's sessions, so
its view half is not met. A session terminated "disallows any further use of the session" (ASVS
7.4.1), which Firebase checks with `checkRevoked` and Supabase by finding the session before its
logout. OIDC Core §12.2 has a refreshed ID token's `auth_time` "represent the
time of the original authentication", RFC 9470 names a token whose authentication is too old for
the call `insufficient_user_authentication`, and Firebase's own server check processes a sign-in
only "in the last 5 minutes". A hint naming another user than the one signed in "MUST return an
error" (OIDC Core §3.1.2.1); Cognito takes no hint, and Keycloak refuses the same case after a
`prompt=login`, Firebase's reauthentication as `auth/user-mismatch`.
Self-XSS "tricks you into executing malicious code in your web browser" (Chrome); Google's account
pages, Facebook and Discord have answered it with a console warning, which Facebook and Discord
keep out of development builds. Chrome's and Firefox's own guard is a gate on the first paste into
DevTools, and Chrome's lifts once the console history holds five entries. Styling with `%c` (MDN)
reaches no screen reader, so the plain line carries the meaning.
**Rejected.** A portfolio kept in the browser as a cache keyed by the account's `sub`: nothing
client-side is confidential (OWASP), so a shared browser would hold the last account's figures
until something cleared them, and what is not kept needs no clearing. · As the relying party, a Cognito prefix domain — a later move to the custom one strips
the passkeys registered against it — or the auth host, which would scope every credential to managed
login alone. · A post-confirmation trigger creating the row: AWS does not invoke it for an
admin-created or a federated user, the two routes into the pool that matter. ·
Cognito groups as the role: status and role are application state, decided and stored by the
approval this system performs, so a group is a second place for them to live and the two can
disagree; freshness is the lesser argument, a group riding on tokens that last an hour. · Letting an
open-registration sign-in approve its own earlier application: convenience, and a way to overturn a
rejection by signing up again. · A public client, the app signing in with Cognito itself: `InitiateAuth` hands
the refresh token to whoever calls it, and injected script could run a sign-in of its own. · The full
BFF, every data call proxied through a function holding the session: each call would spend the
account's shared Lambda concurrency, and a refusal that must land before any Lambda is invoked could
only land inside one. · The secret in an SSM SecureString, which CloudFormation cannot create, so a
hand copy per environment; in Secrets Manager under a key of its own, a fixed monthly charge on the
standing "no" list; or in an environment variable, where AWS points to Secrets Manager instead. ·
The Turnstile secret in the function's environment, through a NoEcho parameter as Google's travels:
it reads back in plain text to anyone who may describe the function, where AWS and OWASP point to a
store the function reads; or in Secrets Manager, the same monthly charge. ·
Managed login as the sign-in surface, the redirect RFC 10017 §7.3 asks for: the owner ruled for the
in-app screen. · Amplify JS: it never computes a `SECRET_HASH`, so it cannot talk to a confidential
client. · `cognito-srp-helper`: one maintainer, a bundle far past the port, no `sideEffects: false`, and
`@types/node` at run time. · Passkey autofill (conditional UI): it needs a challenge before anyone
types, and this pool gives none without a username. · Build-time settings for the relay and the
pool: a build can disagree with the host serving it, and the host cannot. · A who-am-I route to learn
the answers: every authenticated route reads the same row and answers them, so the first read
the app makes serves. `GET /me`
is no such route: it is read on every load for the caller and the settings, and its refusals are
the gate's, as every other route's. · The
signed-out confirmation as a toast: it leaves on a timer, and a toast here
reports on the page the user stays on. · Deciding the offer from the address step's answer, a
`SELECT_CHALLENGE` without `WEB_AUTHN`: it depends on which way the user reached the password, and no
source documents it as a signal. · The access token in the page, where the relay handed it: any
script there could delete the account or change its address. · WAF on the pool, which does block
`DeleteUser`: a fixed monthly charge per web ACL and per rule, on the standing "no" list. ·
Suppressing that scope in a pre-token-generation trigger: the three passkey calls require it, so it
ends passkeys. · The access token in a plain HttpOnly cookie: RFC 10017 §6.1.3.2 asks for it
encrypted, and malware reading the cookie store would hold a token that calls `DeleteUser`, which the
refresh token cannot do without the secret. · A refresh per passkey call, keeping no access token:
each call rotates the family, so each would take the cross-tab lock, and Start would wait on it
before its fetch — a wait after which Safari before 17.4 opens no dialog. · Passkey calls for
whichever account the cookie holds: a tab another tab's sign-in replaced would bind a passkey to an
account it does not show. · A standing watch for a
deleted identity: an EventBridge rule on `DeleteUser` needs a CloudTrail trail, which this account
has none of, and is delivered best effort; a daily reconciliation would add alarms under
*Alerting*. With the token off the page, nobody deletes an identity unseen. · Beginning Google as
the sign-in page loads,
Ory's flow-first shape: an invocation and a flow cookie for every visit, and a flow gone stale by
the time of a late click. · A Google flag in the host table: a deploy that drops the credentials
would leave the button standing. · Leaving through Cognito's logout only after a Google sign-in: one
more cookie to remember one, and the relay guessing at a session only Cognito can see. ·
`prompt` left out, or `login`, for a sign-in: without it a live Google session signs the last
account straight back in; `login` asks for a fresh sign-in every time, which only a
re-authentication wants. · The session confirmed by a refresh: it rotates the family, and with the
grace window a sign-out everywhere that then failed would leave the browser on a rotated-out token.
· The sealed token's claims alone: they pass for a session a sign-out already ended. · Sign-out everywhere as an API route: this device's cookies are the
relay's, and would wait on a second call. · `GlobalSignOut` with the user's own token: a Google
sign-in's lacks the scope it takes. · A re-authentication answered by whichever account Google
returns: it would sign this browser into another account in place of the one the tab shows. · The flow's pair encrypted, as Auth.js
keeps its own: HttpOnly and `__Host-` already keep it from script and other hosts, and neither half
is a token — the verifier redeems nothing without the code Cognito sends to this browser, which
lives five minutes. · A reset-required account answered apart, as Amplify JS makes it a
`RESET_PASSWORD` step: the app has no reset to lead it to. · Retries left to TanStack Query: its
default is none for a mutation, and three for a query after a wait that doubles from a second with no
jitter, so a write would not be sent again on a lost answer unless each caller said so. · A reload
when the `derivation-id` differs: a checkout with a commit under `packages/core/src` the deployed API
lacks differs from it for as long as it stands.

## User schema and deletes
**Decision.** DSQL's DDL is create-time-only and a later constraint is `NOT VALID` for life;
`infra/docs/dsql-constraints.md` carries the measured matrix. The generated DDL is APPLIED BY A
RUNNER, and the deploy that ships it is what starts it: the runner rewrites each statement on the
way out to what DSQL accepts and records each in a ledger keyed by its content hash, so a file may
be re-run after it grows statements and only the new ones execute. `deploy-backend.yml` plans
against the stack it has just updated and, where anything is pending, rehearses on that cluster and
applies — in a job of its own, with no human in front of it and a failure that opens an issue. A
hand dispatch is the repair path and the only way to bootstrap. EVERY RUN REPORTS ITS OWN WALL TIME,
per file and for the run, because a rehearsal replays the whole history — its ledger lives inside
the throwaway schema, so nothing is ever skipped — and that cost grows with every file added. The
runner holds back enough of its invocation to drop that schema and REFUSES TO SEND A STATEMENT WITH
THAT RESERVE ALREADY SPENT, naming it and what each file it ran cost, rather than being killed
at a ceiling already set to the service maximum. That bounds when a statement STARTS and not how
long it runs: one wait that overruns alone is still a kill, and a rehearsal killed that way is not
applied, the overrun being possibly the SQL's own. NOTHING BOUNDS ONE STATEMENT BUT LAMBDA'S
`Timeout`: DSQL refuses `statement_timeout` in each spelling probed, and its transaction-age cap,
measured on a plain statement and not on a wait, refuses a statement only after it returns. The
kill is the accepted residual, and its cost is a bare timeout: an apply killed inside an index wait
leaves the job `submitted`, not cancelled, and a re-run resumes it through `sys.jobs`; a rehearsal
killed that way leaves its throwaway schema for an operator to drop by hand. The connect is outside
the question: it precedes every statement, so a hung one is killed with no schema made and no
ledger row open, and `connectionTimeoutMillis` stays unset at the price of a hung connect reading
as the same bare timeout. A REFUSED REHEARSAL IS REPAIRED BY AN APPLY:
the statement it refused was never judged, and replaying the whole history it can never get
further, while an apply resumes off the ledger. THE CODE IS LIVE BEFORE THE SCHEMA, the SQL riding
in the deployed bundle, so every migration MUST BE WRITTEN expand/contract-compatible with the code
already running — the ordering imposes that on each migration's author, and nothing in the pipeline
can check it.
Foreign keys are `ON DELETE RESTRICT`, never cascading, and deleting an asset is an APPLICATION
cascade inside the request's one transaction, children before the parent: `asset.delete` counts the
asset's rows first and is refused with that count when they would pass the request's row bound, and
`asset.prune` deletes as many as the bound leaves, prices first and then transactions newest first,
and answers how many remain, so each step the client drives leaves a valid dataset. A user, their one account and their live dataset
are written in the SAME transaction by the gate's open-registration insert, by approval's rekey and
by the bootstrap mode — each idempotent, so a re-run leaves one account and one dataset. The
gate's and the bootstrap's retry on a serialization failure; approval's does not, a retry there
re-running an insert whichever concurrent approval won has already made. A PENDING application is
written by neither and provisions nothing: approval DELETES that row to rekey it onto the minted
`sub`, and a decline deletes it outright; a key restricted on delete would refuse either. The demo identity is written by a
migration, so its account is too, in a file of its own.
A USER'S DATA IS A DATASET: a `dataset` row keyed `(user_id, id)`, its id unique on its own, and
`app_user` names two of them — the live one and the one an import is staging. Each pointer's key
ends at the user's own dataset, and a dataset a pointer names is refused deletion. `asset`,
`transaction` and `user_price` lead every primary key with `dataset_id`, and every key between them
carries it, so no row reaches another generation; the account stays the user's, so `transaction`
also carries `user_id`, held to the dataset's owner by a key of its own. EVERY STATEMENT OVER THOSE
THREE, OR OVER AN IMPORT'S MANIFEST AND PARTS, JOINS ONE OF THE CALLER'S GENERATIONS ITSELF: the
live pointer — `JOIN app_user u ON u.dataset_id = … WHERE u.user_id = $1` — or, from the import's
module and the collector alone, the staging pointer `u.import_dataset_id`, or, from the collector
alone, a dataset of the caller's that neither names, each stated `IS DISTINCT FROM`, or, from the
account's deletion alone, every dataset of the caller's, tied to the caller's row and to nothing
else. A guard over
`infra/src`'s modules, reading PostgreSQL's parse tree, refuses one whose own conditions — `WHERE`
and inner-join conjuncts and `=` key-sets — do not tie each data table to one of those, that reaches
two, or that reads a data table's own `user_id`; each such statement also has a test against a
second generation. Moving the live pointer off a dataset bumps `data_version` in the same
transaction, `/view`'s tag being composed from the version and not the pointer; `dataset.clear`
moves it to a new, empty dataset in one request, whatever the old one holds. GARBAGE IS A DATASET
NEITHER POINTER NAMES — what a commit, a clear, an abort or a new begin leaves, and an import idle
past its limit, whose pointer the collector clears — and every later `POST /mutations` that
answers 200 and every import request that succeeds removes one bounded batch of it, children first,
in statements of their own after its transaction, their failure logged; a commit as many as the
function's remaining time allows. A DAILY SWEEP COLLECTS WHAT NO WRITE REACHES, for a user who
never writes again: a function of its own on a schedule, in both environments, reads `dataset` and
`app_user` alone for the users holding a dataset neither pointer names or a staging, and runs the
collector's batches for each while its remaining time allows, so every statement over a data table
still joins one caller's generation. A run that stops early leaves the rest for the next. THE BOUND
IS THIRTY DAYS from «Стерти дані», kept with room to spare: collection of a cleared dataset starts
at the first run after the clear, and an idle import's at the first after its limit, a day past it
at most. Nothing collects on a read or on a settings write.
Every account holder
has a dataset: a backfill gave the ones provisioned before the switch theirs, and provisioning
writes one with the account. No portfolio route reads or writes the super-admin's, which the
bootstrap writes, since every one refuses that role (*Auth model*); `GET /me/account` still counts
its rows for the profile. A write's idempotency keys live in `mutation_key`, one row per user
and key, restricted on the user's delete; a row holds a claim's token and window, and its stored
response whole or not at all. An import's manifest lives in `import_manifest`, keyed by the
generation it stages, and each staged part in `import_part`, keyed by that manifest, each restricted
on the delete of what it names. The account's settings are `app_user.settings`, one nullable text
column. `app_user.terms_version`, a date, and `terms_accepted_at` hold the terms an account accepted
and when; both nullable, NULL until a version is accepted, and `app_user_terms_ck` refuses one
without the other. `app_user.deletion_due`, a date, and `deletion_requested_at` hold a scheduled
deletion's last day and when it was asked for; both nullable, NULL while none waits, and
`app_user_deletion_ck` refuses one without the other. An archive operation a super-admin starts is
a row of `archive_operation`, keyed by a random id because no user owns it, its starter an audit
note no key names, as `decided_by` is.
AN ACCOUNT IS DELETED BY AN APPLICATION CASCADE TOO, over every table that holds its data —
`app_user`, `account`, `dataset`, `asset`, `transaction`, `user_price`, `mutation_key`,
`import_manifest` and `import_part` — and a census test holds every table the user cluster's
migrations make to that list or to the list of tables that hold nobody's data, so a table added
later fails until it is placed. One core, `account-delete.ts`, deletes whichever account it is
given: every session first; then each data table in bounded batches over every generation the
account holds, the live one and a staging included, children first, each batch a statement of its
own under the row ceiling; then, in one transaction, the pointers, the datasets, the account and the
row, so no request between them finds a row to provision a dataset for; the identity; then the
rows once more, which an open window's gate provisioned if it found the identity still standing
between the two (*Auth model*). Every
step finds done what an earlier call did, so a deletion cut short at any step completes when asked
again. THE ROWS LEAVE THE WORKING DATABASE WITHIN THE REQUEST, not through the sweep, so the
backups' retention runs from the deletion and not from a collection weeks later. The address then
applies again as any new one. The demo row and the only active super-admin are refused before
anything is touched. A DELETION MAY WAIT THIRTY DAYS, the account held by `deletion_due` and
`deletion_requested_at` until the end of its last day: the 30th Kyiv day, counting the day after the
press as the first, with no roll past a weekend or holiday (Civil Code arts. 253 and 255), one rule
in `packages/core` for the page that promises the day and the route that stores it. THE GATE ALONE
READS THE HOLD of all the requests, in the statement that reads the row, and refuses every route
before any read, so no read of the portfolio carries a filter for it, which is how the tombstone's
objection is met: a census holds both columns to the gate, the deletion route, its core and the
purge. THE PURGE IS A SWEEP: a
job of its own, in both environments, hourly on Kyiv's clock, deletes each account whose last day
has ended with the same core's steps, its sessions and identities first and its rows last,
since nobody asks again and the row is what the next run finds when one fails. The identities are
those under the address and those the row's `sub` keys, which the admin deletion reaches too:
Cognito maps a Google profile's address again at each sign-in, so the address alone can miss it.
A super-admin a deletion holds is no other active one, the gate admitting them nowhere, so the last free one is
refused as the only one. The address stays taken until then.
EVERY `POST /mutations` CARRIES AN `Idempotency-Key`, a UUID unique per user and
read lowercased; one missing or malformed is 400, and the bounds and its format are checked before
anything is claimed. A CLAIM COMMITS FIRST, in a transaction of its own, under a token of the
request's; the effect, the version bump and the stored response then commit together, under that
token. The same fingerprint — the method, the route and the decoded body canonicalised as RFC 8785
does, `If-Match` left out — replays the stored response; another body is 422 `key_reused`; a live
claim is 409 `request_in_flight`; a claim past its window, which outlasts the function's timeout, or
a key past its lifetime, is taken over by a compare-and-set on its token. ONLY A SUCCESS IS STORED: a
refusal releases the claim. Each later success deletes a bounded number of the caller's expired keys
in a statement of its own, its failure logged, and nothing sweeps keys on a schedule. A serialization
failure, `40001` or `XX000`, is retried after short delays, the key row read first, which answers a
commit that landed under the error; a stale `If-Match` is 412, never 409, and never retried. A SCHEMA THE CODE WILL NEED SHIPS A MERGE BEFORE THAT CODE, the code
being live before the schema — except a table no deployed code writes, which may be recreated in the
merge that switches its reader, the reader failing until the migration applies. A migration that
drops a table refuses first while it holds a row. A version cut carries every merge since the last
one, so production meets each window at once: approval, the bootstrap and the gate, which reads the
terms on every signed-in route, wait there for the cut's migrations.
**Why.** Generated DDL carries no `IF NOT EXISTS` and DSQL has no cross-statement rollback, so a
file that fails partway cannot be retried — the retry dies on the first statement, which already
exists. The mutated-row ceiling is per transaction and one asset's saved prices can exceed it, while
a request is one transaction so that it lands whole; so an asset that does not fit is refused and
emptied in steps the client drives, as AIP-135 refuses a delete while children are present and S3
deletes only an empty bucket. A cascading key would not remove the ceiling, cascaded rows counting
against it. The key is resolved before the precondition because a retry of a request that landed
carries a tag gone stale by then; the claim commits apart from the effect so two requests holding
one key cannot both apply, Brandur's separate phase and Powertools' in-progress record; and the
stored response commits with the effect because DSQL can answer an error for a transaction that
committed, the Builders' Library's rule that the token and the mutation are one ACID operation. `transaction.account_id` is NOT NULL against a composite key, so a user
without an account is not an empty state any screen can render — every write is refused — and both
rows living in one database makes one transaction the whole answer to a partial failure. `ON
CONFLICT DO NOTHING` prevents a duplicate row and not the commit-time conflict optimistic
concurrency reports, which is why the retry is not that clause's job. An import must replace a
dataset larger than one transaction and leave readers the old one or the new, so it stages the new
one beside the live one and moves one pointer — the shape index aliases, Iceberg and Git refs take
— and DSQL refuses a changed primary key, so a generation needs keys of its own. The account
decides who gets one because it is what provisioning writes, and a pending row owns nothing. The
account is the user's rather than the generation's: one row per provider per user stays a
constraint, clearing a dataset moves only a pointer, and Ghostfolio keys its activities to an
account the same way. A generation is the LEADING KEY, not a filter beside `user_id`, which is why
the tombstone's objection is answered by that guard and those tests rather than by care: a
statement that skips the pointer reads every generation. Garbage is found as git finds it, by
reachability, and git's maintenance runs "after they have written data". A user who never writes
again would keep a cleared dataset for good, and the notice promises a period, so one daily job
collects what no write reaches, as Mastodon's cleanup scheduler runs once a day and removes
discarded statuses past thirty days in batches. A scheduled deletion is swept the same way:
Mastodon's suspended-user cleanup reads its deletion requests past their thirty days every minute,
GitLab's ghost-user worker puts a failed one back in its queue, and a job that finds its work in the
row can run again safely, which Google's SRE book names as what makes a periodic job safe. A dataset is never
unreferenced at birth nor referenced again once dropped; a mutation begun before a commit or a clear
conflicts with it on `app_user`, and a part begun before an abort or a new begin writes the manifest
row the collector deletes before the dataset, so under DSQL's write-write adjudication the two
cannot both land and no grace period is owed — git's and Iceberg's guard a writer they cannot see. A
staging that nothing supersedes expires as Azure's uncommitted blocks and GCS's resumable sessions
do, a while after the last part. A batch follows AWS's DSQL guidance on batch size, under the row
ceiling with room for the request's own.
GitLab creates a table its code needs BEFORE that code deploys; this pipeline has only the
after-code slot, so the expand takes a deploy of its own.
**Rejected.** Replacing a dataset in place behind a lock: a failed import leaves the data locked
and half-replaced. · A one-time Scheduler schedule per scheduled deletion: the schedule and the row
would be two records of one fact, creating one takes `iam:PassRole` on the deletion function, and
its retries stop at 185 attempts or a day, so a sweep would still stand behind it. · Tombstones: a `deleted_at` puts a filter in every read that the first forgotten one
turns into deleted data rendered as live. · A migration started by the capture function: the
schedule and the DLQ behind it would each become a starter, and what may start one is the deploy
that ships it, plus an operator watching. · A required reviewer in front of the apply, built and
removed: the rule gates a whole ENVIRONMENT, so it needed a `migrate-prod` of its own — `prod` also
admits the frontend deploy — and the click it bought carried no evidence, being spent before the
rehearsal ran, on a statement count, by the person who had just fast-forwarded `main`. A failure
that reaches the task list is the stronger half of what it was for. · Provisioning the account
lazily, on first write: the get-or-create race, moved into the one path that cannot absorb one. ·
An outbox or a saga around the two writes: both buy atomicity from outside a database that already
gives it. · A CHECK enumerating `provider`:
no constraint here names a specific holding, and a CHECK added after the fact is `NOT VALID` for
life, so a widened vocabulary would be a rule the rows already there were never held to. · A `since`
bound on the rehearsal, replaying only what the plan reported pending: the ledger a rehearsal reads
is the empty one inside its own throwaway schema, so the files a bound would skip are the ones the
rest resolve against. · A raised runner `Timeout`: it already sits at the service maximum, so there
is no headroom to buy. · A connection `statement_timeout`: DSQL refuses the parameter at connect,
by `SET` and by `set_config`, so there is no server-side bound to adopt. · A client-side bound on a
wait, with a fresh connection for the teardown: `pg`'s `query_timeout` stops waiting for the reply
while the statement runs on in the server, a cancel request is unprobed here, and no recorded run
has come near the ceiling, so either would be a second connection path guarding a failure never
observed. · Steps inside one request that commit on their own: the request would land
in part, which no stored response describes. · Storing a refusal: a corrected request under the
same key would replay it. · A scheduled sweep of expired keys: *Alerting* prices a scheduled
function at two alarms, and a key costs nothing until its owner writes again. · Collecting garbage
on a read: practice collects where data is written — git after a command that writes, SQLite at
commit — and the reads stay read-only transactions. · A timestamp per part so parts could be staged
in parallel: the manifest row is what makes a late part conflict with the commit and the collector.

## Legal documents
**Decision.** THE PRIVACY NOTICE LIVES WHOLE AT `/privacy` AND IN FIRST LAYER AT COLLECTION; THE
TERMS OF USE LIVE WHOLE AT `/terms` AND ARE ACCEPTED BY PRESSING «ПОДАТИ ЗАЯВКУ», OR «ПРИЙНЯТИ
УМОВИ» ON THE STEP. `/privacy` is one
public route in the signed-out shell for every reader, signed in or not, so it waits on no session,
reads no data and swaps no shell; signed in, a language chosen there is the account's. «До
Quirenote» and the bar's lockup lead back to `/`, the lockup on the legal pages only: on `/sign-in`
it would lead to itself, and on an answer or `/auth/callback` it would drop what is still
finishing. Under `/apply`'s button stand three sentences naming Quirenote, the
purpose, Cloudflare's check, and the page's language and the record of the accepted terms, each
with its purpose, with the link;
they ask no agreement to the processing and carry no checkbox, and the link opens a new tab, so what was typed stays. The link also stands under every
signed-out card (under a refused caller's answer it opens a new tab: the answer may hold a sign-out
still running, which leaving would lose), on the links line over the version in the panel and the
«Ще» sheet, and as a row in the profile's «Ваші дані». THE LEGAL LINE — the notice's and the terms' links
and the version, at 12/16 in `muted` — STANDS ON EVERY SCREEN the panel's foot is not beside: under every
signed-out card, and at the end of each screen of the portfolio shell below md and, from md up, while
the rail is collapsed; the rail itself takes none. Below md /balances holds it between its chart and
its rows, which load as the window nears their end; signed out, a screen that draws nothing else
leaves the line alone at its top, and while `/me` is out, or a placeholder holds the page, it waits
for the content. The notice is written under Law 2297-VI and gives every GDPR Art. 13 item; the
controller is named, Роман Кушик, a private individual, with no street address or city, and support@
is the contact. Ukrainian prevails and the English says no more; a test fails if a mapped item is
missing or empty, or if the English holds a section the Ukrainian lacks. The application's line
names the page's language, the invitation's purpose says it is written in it, and the account's
line names the language mail is written in, which approval carries across. THE NOTICE NAMES
THE MAIL AN ACCOUNT RECEIVES — the welcome, verification codes, a new passkey, the account disabled
or active again, its deletion scheduled, cancelled or done — as a contract purpose, and AWS as the
sender of it and of the invitation; `/apply`'s recorded answer says only notices about the account
follow the invitation. No advertising is sent, so no consent is asked. The periods it states are
the code's: a declined application is deleted when declined, and an account deleted in Profile goes
at once or after its 30 days, which can be cancelled until then (*User schema and deletes*); erased
data leaves the working database within 30 days, backups keep 35, function logs 30, CloudTrail's
event history 90. Profile is named, not linked: `/profile` needs a session and the page has readers
without one. CORRESPONDENCE, which no code holds, is kept 12 months after a thread's last message
and deleted sooner on request from the same address, out of the Trash the same day; a message from
an address that holds no account when it writes is deleted by hand once answered, and everything
else waits for the sweep. A deletion in Profile tells the mailbox nothing, so the period runs from
the mail alone.
`/terms` shares `/privacy`'s frame. «Умови» stands beside «Конфіденційність» under every signed-out
card and on the panel's and the «Ще» sheet's links line, and as its own row after the privacy row in the
profile's «Ваші дані». The operator is a private individual, so the terms are a free contract of
adhesion under the Civil Code and NO PUBLIC OFFER: Law 675-VIII is not claimed to apply, and an
offer waits for a paid plan. One sentence DIRECTLY ABOVE «Подати заявку» names that button and links
`/terms` alone, in a new tab; there is no checkbox, and the privacy first layer stays a text of its
own under the button. THE VERSION IS THE EFFECTIVE DATE THE PAGE PRINTS, one constant in
`packages/core` that `/apply` posts and `POST /applications` accepts alone: a body with a valid
address and any other version, or none, is answered `terms_outdated`; the row stores it with the
time of acceptance, and approval carries both across. An address applying again records nothing: the
first application's acceptance stands, and an application made before the terms holds none. AN
ACCOUNT WHOSE ROW HOLDS NO VERSION MEETS THE STEP: its application predates the terms, or it came
through open registration, or it is the bootstrap super-admin, and no role is exempt. THE REFUSAL IS
THE SERVER'S: the gate answers such a caller `terms` on every route but `POST /me/terms`, after
every status, so a pending applicant never meets it; the app shows the step in place of the route
that asked, as it shows the other answers. The step's line stands directly above «Прийняти умови»
and names it, its privacy first layer under the buttons; accepting posts the current version, which
the route records with the time unless the row already holds one, and the route that asked opens
with no second sign-in; «Відхилити й вийти» signs out. Another version, or none, is answered
`terms_outdated`. The contract purpose on `/privacy`, and the first layers of the step and of
`/apply`, name the record of the accepted version and its time, in the same words. The terms make five commitments no code holds: a
notice in the app before material changes take effect, a notice in the app before the service
closes, a letter before a breach closes an account unless the breach threatens the service or other
users, the user's data used only to provide the service, and a dispute tried by correspondence
before a court. The notice makes one: a daily Apps Script trigger in the owner's Gmail trashes
every thread under the label a filter on `to:support@quirenote.com` gives the forwarded mail whose
last message is over 330 days old, so with the Trash's 30 days nothing outlives 12 months while the
trigger runs. The script and its setup are in `docs/reference/SUPPORT-MAIL-SWEEP.md`, whose fence
`scripts/support-mail-sweep.test.ts` runs against a fake Gmail; nothing in this repository watches
the trigger. The notice's storage list names every key `src/` writes to the browser, each with its
purpose and how long it lasts, and `src/storage-entries.test.ts` holds those writes to the list.
**Why.** EDPB Guidelines 2/2023 count local and session storage under ePrivacy Art. 5(3), so each
entry is named with its purpose and duration, not only the cookies. GDPR Art. 13 and 2297-VI Art.
12(2) ask for the information "at the time when personal data
are obtained"; WP260 rev.01 ¶36 wants a first layer shown as the form is filled, ¶17 "one single
place or one complete document", and ¶11 a link "clearly visible on each page of this website under
a commonly used term", a word on the page and not a glyph; the European Commission's site footer "is
present on every page" and GOV.UK's is used "at the bottom of every page". EDPB 2/2019 ¶20
keeps a contract's necessity apart from consent, so the notice asks no agreement. Art. 13(1)(c) and
(e) ask for "the purposes of the processing" and "the recipients", so the account's mail is named in
both; AhaSend's and Targetsmtp's notices put account and security mail under Art. 6(1)(b), and
Art. 6(1)(c) would need EU or member-state law, which 2297-VI is not. Law 2704-VIII Art.
27(6) lets a translation say no more than the Ukrainian. Linear, Notion and GitHub serve their
policies outside the app, and Mastodon puts its link by the version in its sidebar. Retention is
periods the code enforces first (GDPR Art. 5(1)(e), recital 39; 2297-VI Art. 6(8)). Art. 13(2)(a)
asks for "the period for which the personal data will be stored", and WP260's annex finds it "not
sufficient for the data controller to generically state that personal data will be kept as long as
necessary", so the account's 30 days stand on the page. Recital 39 wants "time limits ... for
erasure or for a periodic review" and the ICO accepts that "Automated systems can flag records for
review, or delete information after a pre-determined period"; the sweep reads
`GmailThread.getLastMessageDate()`, and Gmail deletes a message for good 30 days into the Trash.
WP260 ¶11 accepts "clearly signposting" a route as well as linking it; Discord names "the User
Settings menu" unlinked. The sources and
the item-by-item mapping are in brief #497. The terms
rest on Civil Code Art. 205 ч. 2 (conduct shows the will), Art. 207 ч. 1 (a reference to another
document) and Art. 634 (adhesion); Art. 50 ч. 2 and Art. 633 keep a public contract to a registered
entrepreneur. Courts hold a line "directly above or below the action button" (*Oberstein v. Live
Nation*, 9th Cir. 2023) and fail one off to the side or whose words miss the button (*Chabolla v.
ClassPass*, 9th Cir. 2025); WP260 ¶8 keeps privacy information apart from "general terms of use".
Enforcement rests on "the exact version of terms presented to the user at the time of acceptance";
Mastodon keys its terms by a `date` `effective_date` and Google archives its terms by date.
Liability rests on Art. 906 ч. 2's cap for a free service, Art. 614 ч. 3 and Art. 617, no further,
as Art. 634 ч. 2 lets a joining party contest more. The sources and the mapping are in brief #514.
The step follows GitLab, whose "existing users must
accept the terms on their next GitLab interaction" and are signed out on declining, and whose API
refuses a user who has not accepted ("must accept the Terms of Service in order to perform this
action"): a gate in the app alone would leave the API open to a caller who never saw the terms.
Terms shown at the next sign-in, with no way further without assent, were upheld in *Plazza v.
Airbnb* (S.D.N.Y. 2018). The terms apply from approval or from acceptance on the step (Civil Code
Art. 640 ч. 1, Art. 631 ч. 2). The write is a POST, as GitLab's accept and Mastodon's acceptance
are: a PUT would replace a version already held (RFC 9110 §9.3.4), and "POST must be used if the
method has side effects" (AIP-136). The sources are in brief #554.
**Rejected.** An Art. 27 representative: the app targets no EU market (recital 23; EDPB 3/2018,
Example 10). · The first layer collapsed behind «Детальніше»: collapsed text reads as unseen under
¶36. · A rail item, glyphs or a popover: glyphs lift the rail's 725 fit point and show no term, and
a popover leaves the link two presses away (wave 39's R1–R4). · The line at the end of /balances below
md: "Infinite scrolling (without a Load More button) can make it impossible to access the footer"
(NN/g). · The line at the top of every screen: every screen starts lower, and no product puts its
legal links there. · The app shell on `/privacy` when
signed in: the page would wait on the session and swap shells. · A cookie banner: every cookie and
storage entry is strictly necessary. · A checkbox for the terms: pressing the named button is the
act. · The terms and the notice in one sentence under the button (Vercel, Linear, Notion): WP260 ¶8.
· An integer version counter (GitLab): a printed date and an id would be two values to keep in step.
· A public offer, or opting into Law 675-VIII: the terms keep the right to refuse an account, so
they propose no contract «з кожним, хто звернеться» (Civil Code Art. 641 ч. 1 абз. 3, Art. 633,
Art. 627). · A role exempt from the step: it costs one press, and an exemption is one more branch
in the gate. · A
pending application taking the terms again when its address applies again: approval reads the row
before its Cognito calls, so a write there is lost or races it. · Correspondence kept while the
account exists, by a monthly comparison of the mailbox against live accounts: a skipped check makes
the notice false. · Correspondence deleted on request alone: it states no period. · A monthly sweep
by hand: Gmail's `older_than:` cannot see a thread's last message, and a skipped month or a Trash
left full outlives 12 months.

## Git model
**Decision.** `dev` integrates and deploys to dev.quirenote.com; `main` is production and moves only
by fast-forward, when a version is cut or on demand. Every change reaches `dev` on a
`<type>/<kebab-title>` branch and arrives by squash-merge, no diff too small — `dependabot/…` is the
one naming exception. No merge commits; rulesets hold both branches to linear history with no bypass
actors. Every `gh` call runs under the pinned `GH_CONFIG_DIR` and `gh auth switch` is FORBIDDEN. No
git artifact carries AI attribution.
**Why.** "Small enough to skip the branch" drifts one commit at a time, and only in one direction.
Two accounts share the machine's keyring, so switching the global default yanks another repository's
session — `origin` is an SSH alias, so `git push` is unaffected.
**Rejected.** Promotion on a calendar: a fence around the judgement a version bump already makes.

## Work tracking and documentation
**Decision.** GitHub Issues and the Project's `Status` field are the only task list; nothing in the
repository says what to do next. An issue is worked only from `Ready` — criteria a test or a browser
check can verify — one issue, one branch, closed by `Closes #N`. Milestones are releases, and every
open issue, once triaged, sits in the version milestone it is planned for, none below the next
release; work is picked from the lowest open one, so milestone order is work order, except that an
`observation` is picked once the date in its title has come, whatever its milestone, and never
before. Inside that milestone the order of its cards on the Project board is the pick order when
the owner names no issue, its topmost `Ready` card with no open blocker the pick; the
`order-milestone` skill rewrites it, putting every `bug` with no open blocker on top, after a
triage, a planned epic and a version cut, and an unnamed pick takes the board as it stands. An issue
is read, explored and planned in plan mode, every plan item tied to a criterion and naming its
check, and the plan is approved before the first write for it — the board move, the branch —
however small the diff. Delete, never archive; a figure lives in a test or not at
all; `CLAUDE.md` is rules.
**Why.** A task list in two places disagrees with itself. An issue with no milestone has no place in
that order, and the sort decays one triage at a time; an observation waits for its day, not its
turn. Bug-first is a rule of the order alone, so once the order is rewritten the pick is the
board's topmost `Ready` card with no open blocker, where a pass by label could take one from below
it; the rewrites after the events that change the order keep it current, and a drag between them
is the owner's choice, which a rewrite before every pick would undo. A triaged issue is
criteria, not a diff, and the gap between the two is cheaper to close in a ten-line plan than in a
finished change, and nothing claimed or branched before that plan has to be undone. A figure
written into prose goes stale in silence and passes every gate; a test fails.
**Rejected.** Jira or ticket keys: one person, no board. · A `Backlog` milestone: it holds exactly
the issues nobody has ordered. · A pick-order file in the repository: a closed issue stays in it
until the next rewrite, where a closed card leaves its column by itself. · Documentation ratchets:
a guard bumped on every routine edit is a rehearsal for bumping it unread. · Skipping the plan for
a diff that fits one sentence: "too small to plan" drifts to the size of whatever the author is
holding, the way "too small to review" did.

## Review, gates, tests
**Decision.** `/code-review` runs on the whole branch diff before every squash-merge, documentation
included; findings are fixed, or declined in the squash commit body with the reason. One round is
the norm and three is the cap; a fourth means the branch is wrong, so a root-cause comment on the
issue comes first. The gates are lint, typecheck, test and `format:check`, which skips Markdown on
purpose, plus `tsc --noEmit -p infra` when `infra/` or the domain package changes. A site that
DISPATCHES on a transaction type answers for every type or it does not compile, and a suite iterates
a `Record<TxType, …>` rather than a literal array; `unnamedType` returns its fallback rather than
throwing, that arm being reachable by a row an unmigrated store still holds. A CloudFormation
assertion that depends on an intrinsic reads the tag off the PARSED document, never a regex over the
template text, and a guard over how a query's names resolve reads each statement through
PostgreSQL's own parser, `libpg-query`, never a pattern over the query text. A suite that needs
Postgres takes the worker's one PGlite from `freshDb`, emptied for each test, and only that helper
may build one — a lint zone, not a test reading source. Isolation is per schema: a test that adds,
grants or sets anything outside one fails the next call, and a built-in edited in place is shared.
A suite on the user schema takes it from `userDb`, unless it tests the migrations themselves, as
`user-schema.test.ts` does. `userDb` migrates once, runs the suite's own step
for any tables of its own, and then empties every table with one `TRUNCATE` for as long as the
catalogue keeps the shape the migrations and that step left. A test that changed that shape, or
left a transaction open, gets `freshDb`'s reset and the migrations again.
The suite runs `vitest run`'s default worker count, one fewer than the cores, capped at four, and
watch mode takes the same. A hook whose answer moves with state it subscribes to is tested mounted, with
Testing Library's `renderHook`, in a file that opts into jsdom by its `@vitest-environment` comment;
the suite stays `node`, and such a test advances a fake clock inside `act`. THE USER-API TRANSPORT IS
TESTED AGAINST MOCK SERVICE WORKER 2, in node: `src/lib/transport.test.ts` serves the routes with
handlers and listens with `onUnhandledRequest: 'error'`, so a request no handler names is halted, and
one test sends such a request to keep the option live. `src/lib/writes.test.ts` serves a fake of the
user API the same way, which applies the ops with core's schemas and merge patch, a request landing
whole or not at all, so that a list the builders make is read back from the day or the export.
**Why.** These documents carry figures, contracts and instructions no type checker reads, and a gate
whose verdict moves with whether an agent happens to be running is not a gate. `toJS()` discards an
unknown tag and keeps the scalar, so a `!GetAtt` and a literal spelt the same way are one value to a
parsed template. A pattern over SQL re-derives a grammar it never finishes: each construct it learns
to skip, a nested query or a quoted name, is one more it can misread. A PGlite keeps the memory it
booted with after `close()`, so a cluster per test grew every worker until a full run left the
machine none to spare; per-test isolation stops at the database or schema in the tools this follows,
and cluster-level state is shared there too. Replaying the migrations was the larger part of a
user-schema test's reset; Django's `TransactionTestCase` likewise "resets the database after the test
runs by truncating all tables", and pytest-postgresql builds its template once from a `load` list of
files and functions. A count of objects misses a column added in place, so the shape hashes the rows
numbered past `initdb`; it leaves out what PostgreSQL rewrites on its own: `TRUNCATE` "can change
the filenode while preserving the OID", and `VACUUM` and `ANALYZE` update the page and row estimates.
A worker's memory does not shrink as the cores grow,
so a count that scales with them spends memory a loaded machine may not have; the one fewer is kept
for the main thread, whose single Vite server serves every worker. React deprecated
`react-test-renderer` and points to `@testing-library/react`; TanStack Query's testing guide mounts
a hook with `renderHook` inside a `QueryClientProvider`, and its suite, like usehooks-ts', runs
Vitest on jsdom. Testing Library's `waitFor` recognises fake timers only through a `jest` global, so
under Vitest's it polls on a clock nothing advances. Vitest's guide recommends Mock Service Worker and
shows `onUnhandledRequest: 'error'`, which halts a request no handler names; the test that sends one
fails under a version that renames the option, where the request would otherwise go through.
**Rejected.** Exempting a one-line docs branch: "too small to review" drifts to the size of whatever
the author is holding. · Asking the planner (`EXPLAIN` in PGlite) which sort keys are expressions:
`SELECT DISTINCT` and `count(DISTINCT …)` sort on expressions by design, so every query would need
an approved plan to compare against. · A cluster, or a `clone()`, per test: each keeps its memory. ·
Refusing a built-in edited in place by hashing every catalogue row: every row `initdb` made would
need the columns PostgreSQL rewrites on its own, to guard against what no suite does. The shape
hashes only what is numbered past `initdb`, and so stays clear of the built-ins. · An event trigger to flag a
changed schema: PostgreSQL fires none for roles, databases or `ALTER SYSTEM`, so the catalogue
measure stays anyway, and the trigger would sit in every cluster a suite inspects. · Rolling each
test back in a wrapping transaction: these suites run their own `BEGIN` and `COMMIT`. · `'50%'` workers: it rounds
against every core, so a four-core runner would drop to two. · A budget over total memory: it cannot
see what the machine's other apps hold. · Sizing from free memory: the worker count, and so the
gate, would move with the machine's load. · `vmMemoryLimit`: it recycles only the vm pools' workers.
· jsdom for the whole suite, or a project of its own: every other test passes without a DOM, and
`src/vitest-scope.test.ts` keeps one project. · Vitest Browser Mode: a
Playwright provider and a browser project for a hook that needs no layout. · MSW 3: `@vitest/mocker`
declares `msw ^2.4.9`, and 3.0.2 renamed that option `onUnhandledFrame` and let a request through
under the old name.

## Dependabot
**Decision.** Security only, and deliberately no `.github/dependabot.yml`, the file that turns the
dependency tree into routine version PRs. The ADVISORY in the lockfile is the unit, not the PR and
not the alert: draining either list is not draining the advisories. A transitive advisory whose fix
its parent's range admits is fixed by the unpinned in-range update, `pnpm update <pkg> -r`, never by
an override and never by `pnpm audit --fix`. `.github/workflows/advisories.yml` runs `pnpm audit` on
`dev` daily and opens one issue for what it finds, naming each advisory, whether that update clears
it, and the command; while that issue is open it opens no other. An advisory accepted as it stands
goes in `auditConfig.ignoreGhsas`, with its reason; pnpm drops that GHSA on every version line it
sits on. Every third-party action is pinned to a full commit SHA with its release in a trailing
`# vX.Y.Z` comment, the manifest for the pins; no workflow step runs `npx`, and the Lambda bundler
is the lockfile's esbuild. Dependabot creates no alert for a SHA-pinned action, so the same daily job
audits the pins and files them into the same issue: each pin at the longest release tag on its commit,
against GitHub's global advisories endpoint, which matches the range itself; a pin whose comment's
tag no longer points at its commit is filed too, and when no release tag is on the commit it is
asked at the comment's version. A lookup that fails fails the run; a subpath action, which it does
not audit, is filed as such. The fix is a hand edit of the SHA and comment.
`reference/DEPENDABOT.md` carries the two ecosystems, their fixes and where overrides live.
**Why.** Every merge here costs a review, so version churn taxes the gate that protects the app and
buys no security. GitHub's squash preserves the PR author, so the button would land a bot-authored
commit on a branch that forbids the force-push it would take to undo. Dependabot opens no pull request
for a transitive pnpm advisory: its security job asks pnpm for `<pkg>@<version>`, which pnpm leaves
undone where the locked version already satisfies the parent's range, and the job ends
`security_update_not_possible`
([dependabot-core#15766](https://github.com/dependabot/dependabot-core/issues/15766),
[pnpm#12744](https://github.com/pnpm/pnpm/issues/12744)). GitHub's preset auto-triage rule, "enabled
by default for public repositories", dismisses development-only npm alerts
([auto-triage rules](https://docs.github.com/en/code-security/dependabot/dependabot-auto-triage-rules/about-dependabot-auto-triage-rules)),
and a dismissed alert leaves its version in the lockfile. So the alert list understates the lockfile
and nothing reaches the task list on its own; `pnpm audit` reads the lockfile itself, and an issue
lands in `Triage` on the board. By default pnpm takes no
version younger than a day while an older one fits the range
([supply-chain security](https://pnpm.io/supply-chain-security)), and the locked version always
does, so the in-range update takes no release that new.
**Rejected.** Routine version-update PRs: one person, one review per merge, no advisory closed. ·
`pnpm audit --fix update`: it rewrites direct specifiers across the manifests and adds
`minimumReleaseAgeExclude` entries, version churn and a weaker release-age guard. · An override where
the range admits the fix: it outlives the advisory and pins the tree. · `open-pull-requests-limit: 0`
with grouped security updates: it shapes Dependabot's PRs and leaves the pnpm refusal that stops
them. · Renovate's `lockFileMaintenance`: it re-resolves every dependency to the latest
([options](https://docs.renovatebot.com/configuration-options/)). · A pull request from the
workflow: it needs Actions allowed to create pull requests, for a fix that is one local command. ·
zizmor's `known-vulnerable-actions` run as is: it is fetched outside the lockfile, and it skips a
pinned commit no tag is on, which reads as clean. · Failing the run on such a commit: a floating
major like `aws-actions/setup-sam`'s `v3` moves on at every release, so the job would go red for a
stale comment rather than file it.

## Deployment
**Decision.** Amplify Hosting as a manual-deploy app, fed by a GitHub Actions workflow that builds,
deploys and polls the job to completion, taking its environment from the ref. ONE WORKFLOW, TWO
ARTIFACTS: a SECOND Vite build appends the API reference page to the same `dist/` on every branch
but `main`, so it sits behind the dev site's basic auth and is absent from production. The GitHub
OIDC deploy roles deliberately cannot change the app: the SPA 200 rewrite stays console-managed.
THE RESPONSE HEADERS SHIP WITH THE BUILD: `public/customHttp.yml`, which Amplify applies from the
zip's root, sets the cache rules and the security headers, and the workflow's last job reads the
headers of three pages back from the live host against that file, reaching dev through the
`dev` environment's `DEV_BASIC_AUTH` secret. THE OIDC TOKEN IS GRANTED TO JOBS THAT RUN NO
DEPENDENCY CODE: every workflow is read-only at the top level, and `id-token: write` sits on the
jobs that assume a role. Both deploy workflows install, test, lint and build in a `build` job
with no token, upload what the deploy needs as an artifact kept one day, and deploy from a job
that checks out, downloads, assumes the role and runs no dependency code; the
frontend's header read-back is a third job, holding no token either. The split denies the token,
not the payload: a compromised build step still ships its bundle. HSTS climbs hstspreload.org's ramp with
`includeSubDomains` and no `preload`; the Permissions-Policy is OWASP's list with both publickey
features and `clipboard-write` at `(self)`, the last for the profile's copy, which Chromium refuses
on the page itself under `()`; `/auth/callback` alone takes `no-referrer`. THE CONTENT-SECURITY-POLICY IS
STRICT AND HASH-BASED: `script-src` admits two inline scripts by SHA-256, `index.html`'s theme boot
and the loader the build writes in place of its entry tag, with `'strict-dynamic'` carrying that
trust to the modules the loader imports; `object-src`, `base-uri` and `frame-ancestors` are `'none'`,
`connect-src` names both API hosts, the Inzhur host and Turnstile's, for the feedback beacon its
api.js sends from the page, and never Cognito, which the relay calls; `frame-src` admits
Turnstile's origin alone; styles keep
`'unsafe-inline'`, fonts ship as files, zod runs `jitless`, and the read-back hashes each page's
inline scripts against the policy both ways and refuses any external one. It is enforced, with
no reporting endpoint, and a change to it is walked on dev as a Report-Only policy beside it.
ONE DEPLOY ROLE PER ENVIRONMENT, frontend and backend alike, each trusting that
environment's `sub` and its branch's `ref` and reaching only what that environment deploys, the
shared archive being `dev`'s. ONE EXECUTION ROLE AND ONE PERMISSIONS BOUNDARY PER ENVIRONMENT, in
this account: each deploy role passes CloudFormation its own environment's execution role, which
reaches clusters and pools by an `env` tag every one carries and generated names by a pattern cut
where the two stack names first differ, and creates or changes no role without its environment's
boundary, which allows exactly the actions that environment's stack roles are granted. The four
policies are files under `infra/iam/`; a test holds each execution role's statements to the services
the resource types it deploys use, three to one action each while a template still needs it, each
boundary to its environment's grants, and the Deny statements to a closed list.
ONE DERIVATION IDENTIFIER FOR BOTH BUILDS: the git tree hash of `HEAD:packages/core/src`, which
`scripts/derivation-id.ts` computes and the SPA build, the Lambda bundle step and the test config
each define as `__DERIVATION_ID__`. A change to the derivation code moves it with no change to
data. A commit touching only a test or a fixture there moves it too; a dependency bump does not,
the lockfile lying outside the tree. `GET /view` composes it into its tag and sends it as
`derivation-id`. The SQL that reads the rows, and its mapping into core's types, stay in `infra/`,
outside the tree, so a change there moves no identifier, and a revalidating client keeps the body it
holds until another of the tag's inputs moves, the Kyiv day at the latest; `infra/src/ledger.test.ts`
and `infra/src/sell-observations.test.ts` pin the mappings.
NO STEP GATES THE BACKEND DEPLOY ON WHAT THE PUSH CHANGED: every run the path filter admits
deploys, once its checks pass, the stacks its branch owns.
THE FRONTEND GOES LIVE AFTER ITS COMMIT'S BACKEND: a job between the frontend's `build` and
`deploy`, holding `actions: read` and `contents: read` and no OIDC grant, finds the newest commit at or
before its own that touches a path the backend's filter admits, and deploys once a backend run on
its branch of that commit or of a descendant up to its own has succeeded, `migrate` included. It
waits while such a run is still going, and when none succeeded it fails before `deploy`, naming the
run, or the commit when no run exists.
The backend may still run ahead of the SPA, never the SPA ahead of the backend.
Cloudflare sits in front: the apex, `www` and `dev` are proxied; the
certificate-validation CNAME and the mail records never are. CLOUDFLARE WEB ANALYTICS IS OFF: the
zone's `rum` setting is `off`, so the proxy injects no beacon into an HTML answer, and nothing in
the repo adds or removes one. A PUBLIC RUN CARRIES NO EMAIL ADDRESS:
the repository is public, so a run's log and artifacts are readable by anyone while they are kept.
`migrate.yml` masks the address its bootstrap is given in the job's first step, reading it from the
event payload because a step prints its `env:` block before its script runs, and the migration
runner neither returns nor logs one. A bootstrap must never run with debug logging, and a run that
did has its logs deleted: the runner's diagnostic log carries the job's inputs from before any step.
A LAMBDA LOG LINE NAMES NO ADDRESS EITHER: a handler names an account by its sub, the pre-sign-up
trigger names a federated sign-up by a SHA-256 prefix of its username, and a query's error is logged
through `infra/src/log.ts` by its name, SQLSTATE, constraint and, outside class 22, its message, never
its `detail`; the migration runner rethrows one as a copy without the server's fields. The archive
grant's role DDL and a connection's close log their errors whole, neither holding a row.
`infra/src/log-identifiers.test.ts` reads every console call in `infra/src` for a name that holds an
address or a username.
**Why.** A git-connected Amplify app has no build-status badge, and an Actions badge is real
deployment status when the workflow performs the deploy. Proxying keeps repeat traffic off origin
egress, the one cost line a flood can move — and a record left grey publishes the address its
proxied neighbour hides. Web Analytics' automatic setup, once on for a proxied site, injects
its script "on all pages (sub-domains) under the zone" unless rules narrow it, the OAuth callback
page among them, where RFC 9700 §4.2.4 says the page "SHOULD NOT include third-party resources or
links to external sites". The injected tag names a beacon version Cloudflare moves on its own, so
a hash-based CSP cannot list it in advance. The headers ship in the zip because AWS documents a
manual deploy's `customHttp.yml` as overriding the console's, so a header lives in review and in
`git log` rather than in a console no deploy can restore; the read-back catches a host that serves
something else. The ID token the API accepts lives in JavaScript memory, so script injected into
the app reaches it: RFC 10017 §6.2 names that as the token-mediating backend's residual risk. web.dev's
strict CSP is a nonce or a hash with `'strict-dynamic'`, which ignores host sources, and a static
host has no per-request nonce; the entry tag's name changes with every build while the loader's text
does not, so the loader is what the header can name, and a module it imports needs no hash. Zod probes
`new Function` when a schema is built, and a strict policy reports the caught throw. Sonner and Radix
write `<style>` elements with no nonce. Vite inlines a small font as `data:`, which `font-src 'self'`
refuses. A violation report keeps the query string, so a report from the callback would carry
the OAuth code. OWASP's
Secure Headers list is the base, and three of its entries break this app: `Clear-Site-Data`'s
`"storage"` deletes what the app keeps, `publickey-credentials-get=()` refuses passkey sign-in, and
its HSTS value skips hstspreload.org's ramp. The callback's
URL holds the OAuth code, and RFC 9700 §4.2.4 gives `no-referrer` as the example for that page.
Dev's basic-auth pair is already standing configuration, an Amplify branch setting, so a second
copy as a secret adds a place to re-set on rotation and nothing an operator types per run.
The reference page is a build step rather than a flag because a flag is how
this pattern fails: a disable switch that turns out to be dead code and ships the page anyway. A
step that does not run cannot. OWASP's Logging Cheat Sheet counts an email address among the data
to remove, mask or hash before it is logged. GitHub's secure-use guidance masks a sensitive value
that is not a secret with `::add-mask::` and calls redaction not guaranteed; a mask rewrites log
lines and never an uploaded file, so it guards the log alone, and the report drops the address
outright. `pg` quotes the refused row in a `detail` field and a `22P02`'s refused value in the
message, and the Node runtime client's `Errors.js` spreads an uncaught error's own enumerable fields
over the line it prints. An address is guessable by dictionary, so none is hashed; a Google subject
is an id Google assigns, so its hash is a pseudonym an operator recomputes from a username and
nobody inverts. The Actions runner writes the whole job message to its diagnostic log before the first step
runs, and GitHub adds that log to the run's archive when anyone who can run the workflow re-runs it
with debug logging, or when `ACTIONS_RUNNER_DEBUG` is set to `true`. Any step of a job holding
`id-token: write` can mint its OIDC token: GitHub's OIDC reference lists the request URL and the
request token as environment variables on the runner, with a plain `curl` example, and pnpm's
refusal of dependency lifecycle scripts stops install-time code alone — the suite, a lint plugin,
the bundler and a smoke test's `require` all run dependency code on import. GitHub's workflow syntax
takes `permissions` at the top level or per job, its secure-use guide wants read access by default,
raised for individual jobs, and OpenSSF Scorecard's Token-Permissions check reads the same shape —
while leaving `id-token` out of the permissions it flags, so a top-level grant of it passes
Scorecard. `upload-artifact` and `download-artifact` are GitHub's way to share data between jobs, and
an artifact's retention is settable down to one day. SLSA v1.0 puts "use compromised dependency" out
of its scope, which is the payload the split leaves. GitHub creates an
environment a workflow names but nobody made, with no protection rules. IAM reads a GitHub token's
`ref` and `environment` claims as condition keys, "to implement environment-based access
controls, such as separate permissions for development, staging, and production environments". AWS's
least-privilege guidance for CloudFormation: "An IAM principal with permissions to create a role and
attach any policy can escalate their own permissions". CDK's bootstrap example boundary likewise
refuses a role created without it. The CDK guide on two execution roles in one account: "Unless you
can very precisely scope down the IAM permissions given to the CloudFormation execution role, there
are no permission isolation benefits", so the split is worth what its scoping is worth — the Service
Authorization Reference lists `aws:ResourceTag` on every cluster and pool action the roles grant,
and `iam:PassRole` takes no `iam:PermissionsBoundary` key, which is why production's roles are
denied by name. CloudFormation truncates a stack name inside a generated name, so the pattern is
cut at the first character the two stack names differ in. The identifier is that tree because every change under it,
or to the script that hashes it, runs both deploy workflows, which a test holds against both
path filters. The two sides still disagree while either deploys, and for as long as one fails
or is cancelled, so a reader of the identifier takes a mismatch as normal. And it is read from
the commit, never the working tree, so the Windows checkout's CRLF and the runner's LF name one
object. Rails includes the current action's template digest in its ETag by default for
the same need: "When our views change, they should … bust browser caches." A deploy gated on
the push's own diff is correct only against a watermark of the last commit deployed successfully:
Nx's `nx-set-shas`, which computes that base, states the case — a few failed deployments in a row
accumulate changes that are not getting deployed, so a retry must include "every commit since the
last time we deployed successfully" — and reads that commit from the last successful run. A gate
would have to keep that watermark, and a skipped deploy is worse than a wasted one. The server
goes first and the client follows: Kubernetes' version-skew policy upgrades `kube-apiserver` before
any client, which must not be "newer than the existing API server version"; Fowler's parallel
change expands the interface before it migrates the clients; Vercel names the failure — "Version
skew occurs when different versions of your application run on client and server" — and solves it
with version locking Amplify does not offer. The schema already follows the same order under
*User schema and deletes*. The two workflows start on the same push and nothing else orders them,
and the backend's path filter starts no run for a push outside it, so the commit to wait for is
found in the history: GitHub's `*` "does not match slash" in a filter, git's `glob` pathspec is
fnmatch with `FNM_PATHNAME`, and the job's list is held equal to the filter by a test. Any success in
that range deploys, because every commit in it carries the same backend code. GitHub's REST guide
says to "Poll only as often as you need to, on a fixed schedule", and the `GITHUB_TOKEN`'s 1,000
requests an hour are shared by the repository's workflows, so the job polls on a fixed interval
well inside that budget.
**Rejected.** A proxied validation record: the answer becomes the edge's own address and the
certificate stops renewing. · The security headers in the console: CI has no `UpdateApp`, so
nothing in the repo could restore them. · `Clear-Site-Data`: it deletes the app's storage. ·
`X-XSS-Protection`: MDN warns it "can create XSS vulnerabilities in otherwise safe websites". ·
HSTS `preload`: hstspreload.org advises against it, and leaving the list takes months. · `integrity`
on the entry tag in place of the loader: its hash moves with every build, so the header would have
to be generated, and WebKit refused the pair under `'strict-dynamic'` (its bug 270784). · A CSP
nonce: a static host has no per-request value. · `data:` in `font-src`: every inlined subset then
ships inside the CSS whether a page uses it or not. · `default-src`: web.dev's and OWASP's strict
templates omit it, and each fetch directive the app needs is named. · Cognito's endpoint in
`connect-src`: the relay makes every Cognito call, and an allowed host is a place injected script
can send a token. · A CSP reporting endpoint: the report
carries the callback's query string. · Dev's
pair read from `amplify:GetBranch`: its `basicAuthCredentials` keeps the user but answers a
transformed password, which dev refuses with `401`. · A Web Analytics rule excluding `/auth/*` alone: it meets RFC 9700
but leaves a third-party script on every other page, which a hash-based CSP would have to admit
by host. · An environment secret for the bootstrap's address: masked from the job's start, but an operator's input would become standing configuration in each environment. ·
One deploy role trusting `environment:*`: it trusts any environment a workflow names. · One role
for both environments with the workflow choosing the target: a `dev` job holds production's stack and
its runner, whose `bootstrap` mode mints a super-admin. · One execution role for both environments:
a template deployed to `dev` reached production through the roles it created, the role's own grants
and `iam:PassRole`. · An account per environment: strongly recommended by the Well-Architected
security pillar and still open; it adds the account's limits and the `*` grants to the split, and
only dev would move, so nothing about it gets harder after the release. · A deploy id as the derivation
identifier: the two builds' always differ. · A commit SHA: the two builds' differ whenever one
side last deployed without the other. · A hash of each bundle: a Vite output and an esbuild
output never agree. · A `changed` step gating the backend deploy on the push's diff: correct only
against a watermark of the last successful deploy. · A `workflow_run` trigger for the frontend:
GitHub runs it from the default branch's file with `GITHUB_REF` set to that branch, so a production
deploy started that way is refused by the `prod` environment. · One workflow with the frontend's
jobs needing the backend's: the frontend cancels a run in progress and the backend queues and never
cancels one, and the path filters would have to be re-derived inside one run. · A third-party
wait action: dependency code in the job, for a call `gh` already makes.

## Design pipeline
**Decision.** The reference is the signed layout refresh,
`docs/superpowers/specs/2026-11-05-layout-refresh/`: one file per area holding the signed values,
and `renders/` holding the signed frames. The areas #670 took on are built; a wave signed after
it is built by the epic its file names, and until that epic closes, what ships is what the code,
`navigation-map.md` and these decisions record. Email is the one surface drawn outside it, in
`docs/superpowers/specs/2026-11-07-email/`.
The pipeline is brief → a design session that signs a new or amended section of that spec, with
its renders committed and its row in the folder's README → the UI task, which may not start before
that section merges. A SIGNED LINE IS NOT REWRITTEN: a later section overturns it by saying so, and
the overturned line gains only a pointer to the section that did, as the folder's README says;
signed renders are not edited. The signed spec wins a layout dispute, the brief wins copy and
behaviour, and colours come only from theme tokens: the `@theme` block of `src/index.css` holds
every value, in both themes, and a spec section that changes one names the token and its value.
The asset colours are wave 33's parchment palette (`asset-palette-parchment.md`): eight slots,
every pair of them passing the dataviz validator's gates on `card` in both themes, each at least
5 from the semantic colours. A slot under 3 : 1 there, or on the least of the planes a mark is
painted on, takes the relief rule, so every place an asset colour appears also names the asset.
They label and tell assets apart and nothing else: only the asset paint sites read them. THE APP'S
OWN COLOURS ARE THE PARCHMENT the assets held before wave 20 — copper, bronze and slate — declared
once per theme as `parchment-*` primitives that only the app's tokens alias (the accent, the logo,
info, the payouts, the sidebar's active marks, the glow); an asset slot never aliases one, and
no component reads one directly. A translucent tint of bronze stays an `rgba()` literal, the form
the veil readers parse. 3 : 1 (WCAG 1.4.11) binds any
boundary that identifies a component or its state, in both themes, and anything under it carries
its reason where the value is declared.
**Why.** The spec owns the RESULT and the code owns the mechanism: a signed frame has no
intermediate widths, no viewport height and no second language, so where it is silent the code
decides — and says where it decided.
**Rejected.** Rewriting a signed line in place to match a later ruling: the spec is the only record
of what was signed and what overturned it, and `git log` does not say which ruling a line answers.
Linking the private review pages as the reference: a reader without them has nothing to check
against, so the signed frames are committed beside the spec. The parchment as a literal in each
token that wears it: one re-valued alone drifts off the rest, where an alias cannot.

## Measurement
**Decision.** Geometry and colour are read through the chrome-devtools MCP, never Playwright's
headless Chromium, where lengths are honest and border and outline THICKNESSES are not. Drop a
calibration probe before recording any figure, disable transitions before reading anything
animatable, check `document.visibilityState` before believing a motion reading, and RELOAD rather
than flip `data-theme`. Read the rendered box, never the class list. The dev server's port is pinned
with `strictPort`, but that only says where THIS checkout binds, so confirm the `Quirenote` title
before trusting whatever answers there. THE FIGURES' PAINT is the Element Timing entry `figures`:
the paint of the hero's capital figure on `/overview` (its `elementtiming`), read as `renderTime` from a
`PerformanceObserver` of type `element`, with the screen's entry the figure's card rises in skipped
as `prefers-reduced-motion` skips it (`ScreenEntry`), and the skip read on the card, no animation
running on it: left running, the entry lands at the first frame in some loads and a rise's length
(300 ms) later in
others, so it reads the animation and not the figures. The exit's copy of a leaving screen carries
no `elementtiming`, so it adds no entry. It is taken at p75 over at least 20 runs
with p95 as the tail, a cold function and a warm one kept apart, the cache disabled, at 360 with
`emulate`'s Slow 4G and a CPU slowdown of ×4 as delivered, and on the desktop unthrottled. A CPU
rate is relative to the host and not a speed (Lighthouse's throttling doc, *Calibrating the CPU
slowdown*), so the rate `emulate` is given is raised until a loop of several hundred milliseconds,
timed in the page with the slowdown and without it, reads about four times as long with it, and the
figures are taken at that rate. The figures are kept in the issue that took them, never here.
**Why.** A wrong instrument puts wrong figures through review with full confidence, and the reviewer
has nothing to check them against but the arithmetic of the classes. A background tab freezes
transitions and never fires `animationend`, which reads as "the animation is broken". The shell
and the loading state's words paint before the view answers, so a first or largest contentful paint
can stop the clock on a screen with no figures in it; the attribute is on a screen that mounts only
once the view has answered, so an entry for it is never the loading state's. A slowdown that was
asked for and not delivered makes every mobile figure taken under it look faster than the phone's.
**Rejected.** Sampling a property mid-transition: a focus ring answers differently depending on when
the sample lands. · LCP for the figures' paint: it names the largest element painted, which need
not be the figures, and a larger one painted later would move it. · A `performance.mark` from an
effect: it stamps when the code ran, not when the browser painted. · The entry with a fade
running: its time is the first frame's in some loads and the fade's end in others. · One short loop
per run as the host's gate: its readings with the slowdown and without it overlap, so a run that
was not slowed passes.

## Interaction rules
**Decision.** Every interaction animates, soft and fluid; every pressable but the rail's items,
which answer to hover alone, takes a small active scale, and `prefers-reduced-motion: reduce` is a
global kill-switch. One exception: keyboard focus
landing in the hidden dock places it at once, so the ring never paints on a moving bar
(WCAG 2.4.11). A click target never moves
under a hovering pointer, but for one exception: once the password step holds no session, its bot
check's slot opens above «Увійти» on sign-in and above «Підтвердити» in re-authentication, sliding the
button down over 300 ms (*Auth model*). The widget then stands between the field and the action, where
it gates. Reminders derive their ids and write nothing, so a dismissal expires when
its occurrence stops being produced. A reminder's close hides that reminder; a coupon is settled by a
Skip on its card or a recorded payout, and with coupon suggestions on, a closed reminder's card still
arrives on its date. The
theme is ONE list of values redefined per theme, and BOTH
controls that write it write that one field, so neither has a value of its own to fall out of step.
The sidebar's ACTIVE ROUTE is a tint plus a 2px inset left indicator, and the dock's the same tint
with the indicator on top, never a fill, so a state is never colour alone. COLOUR IS RATIONED 60 / 30 / 10: the canvas and its surfaces are the sixty, text
and borders and the chart series the thirty, the accent the ten, so a second action beside a filled
one takes the glass knob or a ghost. The fill is opt-in, as React Spectrum's required `variant` makes
it: a Button and `buttonVariants()` have no default variant, so every fill is named at its site, and
`accent-wiring.test.ts` counts them, one per view (a dialog or sheet is its own), naming the
condition that keeps any two apart. A chart with one hue draws in the ten: the capital line and
/seasonality's bars, whose day bars name who pays in words rather than in colour.
Every neutral control (the ghost, the knob, a list row, a text control, the toast's close) hovers with an `ink` 5 % veil and never fades; the primary steps to
`accent-hover`. On a control with a fill of its own, the knob or the toast's `card` close, the veil
is folded into that fill, so it steps on any ground. A text control takes the veil on its own padded
box, pulled back so its text keeps its edge, rather than the ghost variant, which would set its
colour, weight and height. An opacity under a hover stands at four sites only: the two ✕ glyphs
brighten from their signed .85 rest, the reverse of a fade; a ledger row reveals its delete; and
`danger` keeps its fade under B4.
`hover-fade.test.ts` reads every class in `src`, and the stylesheet as Tailwind builds it, through
the CSS Tailwind writes, and names each site with its owner. A list row's highlight is
its hover, since the Select moves keyboard focus to the row under the pointer, so the highlighted
row takes the veil whether the pointer or the arrow keys put it there. Gain and loss belong to
DELTAS: an informational chip's glyph reads `info` or `muted` and its words `ink`, a text selection
reads `selection`, and neither borrows
`pos`, so a fetch that worked flashes in `ink` with a check.
ONLY A LINK SHOWS THE HAND: every other pressable keeps the browser's arrow, a button styled as a
link included. A button, a label and a checkbox take it from the browser; a Select row, a `div`,
and sonner's toast buttons, whose own CSS draws the hand, set `cursor-default`; a disabled close
keeps sonner's `not-allowed`. `cursor-pointer.test.ts` holds the rule and pins those sites; its
header states what it reads.
A ROUTE CHANGE INTO OR INSIDE THE SHELL MOVES FOCUS TO THE NEW SCREEN'S TITLE, its one `<h1>`,
without scrolling to it. The load moves nothing: the document's first entry, and a redirect that
replaces it before the person has acted, as `/` sends a super-admin on. A focus the arriving screen placed itself, a
dialog it opened included, stands. A title that arrives after the route, behind a read still out
or in place of the placeholder's, takes focus when it lands, until the person moves focus or
presses; one closed with the «Ще» sheet takes it once the sheet lets go. INSIDE THE SHELL the
window's scroll goes to the top on a push, the route on screen re-tapped included, and is restored
on Back and Forward (`ScrollRestoration` in `Layout`); in the sheet a tap on the route on screen
keeps the place. Back or Forward into the shell from a signed-out page, and a reload, bring the
place back once the screen has drawn, never onto its blank or placeholder; a fresh load, which the
boot gives an entry key of its own, opens at the top, as Back after a reload into an entry before it
does, since the other places live for one document. `RouteChanges.tsx`, `route-focus.ts`,
`panel-link.tsx` and `scroll-store.ts` hold it, `Layout.test.tsx` and `scroll-store.test.ts` pin it.
A CLOSED DIALOG GIVES FOCUS BACK TO THE CONTROL THAT OPENED IT while that control is still in the
document and nothing else has taken focus; where its act removes the control, the host names the
next logical one. A deleted asset hands it to the next asset's «Змінити», else the previous
one's, else «Додати актив»; «Відхилити», which takes «Скасувати» away with the editing header,
to «Редагувати»; a ruling that takes a user's row off, to the next row's first action, else the
previous row's, else the list's caption. A focus the act's own navigation placed, the new screen's
title, stands. `Dialog.tsx` holds the return, `AssetDialogs.tsx`, `EditActions.tsx` and
`focus-fixup.ts` the names; `dialog-focus-return.test.tsx`, `dialog-focus.test.tsx`,
`edit-actions-focus.test.tsx` and `admin-users.test.tsx` pin it.
A SCREEN'S BLOCKS ENTER ONCE, the one motion that owns entry: on a route change, and when its
content replaces the blank or the placeholder after a load, the screen's top-level blocks rise and
fade in, in reading order, as wave 19 signs E2 (`motion.md`); content held on a read of its own,
/balances' table, the quote rows of another day, /yield's curve and the archive's answer, enters the
same way, each box as a block, when it is drawn, never ahead of the blocks above it. A refetch and a block mounted later move nothing, a press goes through at
once, reduced motion skips it, and no card fades or staggers in on its own. `screen-entry.ts` holds
it, `screen-entry.test.tsx` and `entry-census.test.ts` pin it.
A SCREEN LEAVES IN PLACE: on every route change, push, replace, Back and Forward, the signed-out
pages' included, and on every step swap of sign-in, the application and its answer, and
re-authentication, an inert copy of the leaving screen or step stays where it stood and fades out
over 90 ms on `cubic-bezier(.4,0,1,1)` while the new one enters under it (`motion.md`, E2). A drawn
placeholder leaves the same way when its content arrives, the screen's after the view read and each
read's of its own (/balances' table, /yield's curve, the quote rows of another day, the archive's
answer), as A2 signs. It never
paints outside the box it stands in, a screen whose card left with it standing in the new screen's;
the shell's overlays stack above it, a press goes through it, and nothing inside it plays again. A
history move that keeps the route, a held navigation, a Back the browser animated itself, a step
whose screen leaves with it, a placeholder never drawn, a hidden page and reduced motion play none.
`route-exit.ts` and `ScreenEntry.tsx` (`HeldBox` for a placeholder) hold it, `route-exit.test.tsx`,
`screen-entry.test.tsx` and `signed-out-exit.test.tsx` pin it.
A BLOCK THAT APPEARS, LEAVES OR CHANGES SIZE FOLDS ITS HEIGHT through a one-row grid between `0fr`
and `1fr`: it is clipped only while it moves, enters from `@starting-style`, leaves on a timer,
`inert` while it goes, and carries its parent's gap inside the fold. `Reveal.tsx` holds it, and
`reveal.test.tsx` pins it.
**Why.** A fade reads as "less available", the opposite of a hover. A hover that paints a ground
token is invisible on that ground: the outline's `panel` hover vanished on the import drop target's
`panel`. In dark the veil sets a row further from the glass than the `page` fill does, and a highlight
that differs by input would show the one state two ways. A dismissal on `animationend` never lands in
a throttled tab, so it commits on a timer. A zero-height flex item still draws its parent's gap, and a
clip left on a shown group cuts a focus ring and a `TAP_44` overlay. A leaving block holds controls
the form has already reset, and input landing there during the exit undoes the reset with nothing on
screen to explain it; an inert node hit-tests as `pointer-events: none` and leaves the tab order
(HTML Standard, *inert subtrees*), as Svelte's outro sets it.
WCAG 1.4.1 does not accept a state said in colour alone, so the indicator is the half that survives
a colour-blind reading. A green highlight on a reminder or a run of selected text says "up" about
something that has no direction.
The hand means a link: CSS UI 4 defines `pointer` as "a pointer that indicates a link"
([css-ui-4](https://www.w3.org/TR/css-ui-4/)); Microsoft's guidelines say "The hand pointer must
mean ‘this target is a link’ and nothing else"
([Mouse and pointers](https://learn.microsoft.com/en-us/windows/win32/uxguide/inter-mouse)); and
Radix Themes gives interactive elements that "don’t link to another page" the regular arrow
([Cursors](https://www.radix-ui.com/themes/docs/theme/cursors)). A `div`'s `auto` "behaves as text
over selectable text" (CSS UI 4), so a row left on it shows the I-beam, not the arrow; Radix Themes
and shadcn/ui set their select rows to `default`.
A page load already starts a screen reader at the document's top and its title; a client route
change does not, and a heading is what user testing found clearest to land on (Gatsby with Fable).
BBC GEL: focusing the heading "is not recommended when the application is first loaded"
([Routing](https://bbc.github.io/gel/foundations/routing)). A removed focused node drops focus to
the viewport with no event (HTML, focus fixup), which the APG calls "a loss of focus"
([Keyboard interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/)), so a late
title is watched for; no router waits for one, so the watch ends with the person's first move.
For a push or a replace the Navigation API "resets the scroll position to the top", and for a
traverse "restores the scroll position" ([HTML](https://html.spec.whatwg.org/multipage/nav-history-apis.html)),
which it delays for a traverse or a reload "until any handlers' returned promises settle", here the
screen's draw; Material's bottom navigation sends a tap on the active item "to the top of the view".
React Router keys every entry without a state `default`, which every fresh load in a tab would
share, so the boot keys the entry as the router's own framework script does before it restores. The
sheet's tap on its own route writes an entry that a Back then spends, and that Back restores the
place, so a reset there would only jump to the top and back. The load ends at the person's first
press or key in this document, so sign-in's replace into the shell is a route change; not the HTML
standard's sticky activation, which Chrome reports set on a fresh load.
A dialog returns focus itself because Radix's own return is to a `Dialog.Trigger`, which a row's
button, a key handler and a sibling opener cannot wrap; the maintainer calls the trigger "an
integral part of the accessibility of the pattern (focus management, attributes, etc)" and turns a
prop for restoring elsewhere away as a duplicate of `onCloseAutoFocus`
([discussion 1234](https://github.com/radix-ui/primitives/discussions/1234)). The APG: "When a
dialog closes, focus returns to the element that invoked the dialog", and if it "no longer
exists. Then, focus is set on another element that provides logical work flow"
([Dialog (Modal)](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)); for a deleted item
Arizona's guide has focus "move to next item in list", "or move to previous item if last was
deleted", "or move to container if list is empty"
([Focus management](https://accessibility.arizona.edu/web-apps/focus-management)), so the list's
container here is its caption, the screen's title being the screen's, not the list's.
The entry is played from script once per screen, as Motion staggers children when their parent
enters a variant ([stagger](https://motion.dev/docs/stagger)), not on each mount, which is where a
CSS animation starts (CSS Animations 1); its fill is backwards because a transform left on a block
would hold the containing block of anything fixed inside it (CSS Transforms 1).
The exit is played from script for the same reason the entry is, and because the platform's way
holds the page: a View Transition captures the old screen and then waits for React to render the
new route, and "During this time, the page is frozen" (Chrome's same-document guide) while "all
pointer hit testing must target its document element" (CSS View Transitions 1), so a press in that
wait is lost. React's own `<ViewTransition>` renders first, after React 19.3, and still skips
popstate. Motion's `AnimatePresence` keeps a leaving component "before the component is removed
from the DOM"; a copy does that without a second live screen, whose title and effects would answer
too.
**Rejected.** A motion library: the theme tokens and the utilities already in the tree carry it.
Focus on a first load, which the browser's own load already places. A tap on the route on screen
that keeps the place everywhere, as Next.js's link does while the page is in view: the standard
and Material reset it.
One `ScrollRestoration` in `Root`, as React Router asks ("Apps should only render one of these"): the
legal pages' own anchors and arrival then fought the router, a plain `#id` entry read as a Back to
the key every such entry shares, and a reload restored before the data, clamped.
The router's restore at the shell's mount: it runs before the screen draws, so a reload clamps to
the placeholder.
A hand on every pressable, as Bootstrap 5.3's reboot, MUI's and Primer's `ButtonBase` and the GOV.UK
button draw it: it spends the one cursor that says "link" on controls that are not links.
The `page` highlight with the veil laid over it on hover: in dark the veil lifts `page` back to
`card`, so the row under the pointer is the hardest to see.
The 1.5px `ink` outline for the secondary: the darkest line on a glass card (controls.md B1).
A View Transition for the exit, as wave 19 drew it: a press while the new route renders is lost,
the page frozen. Capturing the shell too, under a name of its own: a captured element does not
"respond to hit-testing", so a press on the sidebar during the fade is lost as well. The old and new
screen captured as one pair: a screen read further down jumps to its own top as it fades.
`interpolate-size: allow-keywords` for the fold, which MDN does not mark Baseline, and measuring a
block with a `ResizeObserver`, which the grid fold makes unnecessary.

## Focus ring
**Decision.** The ring is two-tone: on `:focus-visible` a 2px `focus` outline (the accent) at offset
2, and inside it a `0 0 0 2px card` halo, `--focus-halo`, that fills the offset. The base rule paints
the halo alone. A control with a shadow of its own loses that rule to its utility, so it lists
`var(--focus-halo)` LAST in its own shadow, after what it draws. The halo is registered, not
inherited, and paints nothing unfocused. The ring is at full colour on the frame focus lands: no
class in `src` transitions `outline-color`. Each built-in has a twin without it:
`transition-control` for `transition`, and `transition-control-colors` for `transition-colors`, so
no site's list widens. The halo eases in and out with `box-shadow`. An element that hides the ring
uses `focus-ring-none`, which drops the halo with the outline; `outline-none` alone would leave a
lone `card` box. `focus-ring.test.ts` holds each of these over `src`'s class strings through the
CSS Tailwind generates. Its allow-list names the shadows of what does not take focus, or whose halo
is held elsewhere. CSS a library injects and inline styles are outside what it reads, so sonner's
list, which hides its outline and takes focus on the toaster's hotkey, carries `focus-ring-none` by
hand, and its toast, which it also draws with `outline: 0`, takes the ring back with important
`focus-visible:` outline classes and its halo last in its own `--shadow-glass`, held by a test of
its own.
**Why.** A single accent ring on an `accent` or `neg` fill has only the backdrop between ring and
fill. Two colours keep the ring readable on any fill: WCAG technique C40 combines "the outline and
box-shadow properties", and GOV.UK draws its focus the same way. WCAG 2.4.13 asks for "a solid 2
CSS pixel thick perimeter". Tailwind writes `outline-color` into `transition` and
`transition-colors`, so a ring would fade in from `currentColor`.
**Rejected.** The single ring, and a 3px ring (heavy on small controls), in the spec's F1 and F3.
Tailwind's `--tw-ring-offset-shadow` slot, which composes on its own but sits before the control's
shadow and is not public. Redefining `transition` with a same-named `@utility`: Tailwind adds it on
top of the core rule (tailwindcss discussion #16997), so it wins only by sort order.

## Forms and layout
**Decision.** `/` and `/transactions` are composed the way `/payouts` is — a `1.6fr 1fr` grid, one
column when it collapses, `/transactions` mirrored so the ledger leads. Inside a grid track the
track is the bound, so a card carries no width cap; the form's cap survives only in the stacked
column. The asset form derives more than it asks, and a deposit is a portfolio-level row that names
no asset. The asset dialog does ask for the colour: a «Колір» field opens the eight swatches on
create and edit, while the default is still derived, the cycled slot, and the quick-create asks
nothing. A transaction names no source of funds and nothing replaced it — the type and the asset
carry that fact in every row. The avatar's code takes one or two letters, suggested on create from
the name's first two characters until the user types it. Naming a bond from the provider list fills
its maturity, next coupon,
cadence and rate: facts about the instrument, so overwriting them is right where overwriting a typed
code is not. A payout also asks what was WITHHELD from it, READ BACK on the two surfaces that owe
it: a line on the ledger row, and a withheld and a net-of-tax column on the payout log. Both draw
NOTHING where a payout carries none — no dash, no zero, no empty line, the net cell included, a
row's net being its amount already. Every type asks for a NOTE, absent rather than empty and refused
by a sentence rather than capped by the control. Every field is drawn by ONE RECIPE,
`fieldVariants`: its states are one axis (rest, invalid, saved, proposed), and no file spells
the recipe by hand. A DIALOG'S BUTTONS ARE ONE ROW, `DialogActions` (W1): below `md` a column of
full-width buttons, the action first and «Скасувати» last, destructive or not, several actions
keeping their order above it and the discard dialog's «Продовжити редагування» taking the dismissive
place; at `md` and up a right-aligned row with «Скасувати» leading. The elements swap in the DOM,
never by `-reverse` or `order-`; account deletion stays stacked at every width. A dialog is r24
and a field r9. W1 supersedes three records: `import-dialog`'s "the destructive one LAST",
`floating-edges`' "Dialog · over its overlay, r20" and `asset-form`'s "radius 10".
**Why.** A figure that is written, stored and derived from but shown nowhere cannot be checked: a
wrong withholding understates the tax, overstates the net and lifts that asset's XIRR in silence.
The note's cap is a DRAWN number rather than a stored one, counted in characters and not lines
because `transaction_note_ck` must enforce the same bound and SQL cannot check a line count. A
copied field recipe drifts, and a hover on an invalid edge replaces the only error cue with ink.
The drawn order of a dialog's buttons is its focus order (WCAG 2.4.3), and Material, Apple, GOV.UK
and Fluent all stack the action above the dismissive one; none puts Cancel on top.
**Rejected.** A `textarea` for the note: a hundred characters is a line, not a paragraph, and THE
ONE FIELD RECIPE that holds every field edge draws a box of one fixed height, which a textarea is
not. A dialog row that stacks only when its pair does not fit (W2), or equal halves while each fits
(W3): the layout would hang on a label's width, which a narrower phone or a larger text size moves.

## Where the old numbers went

Code comments still cite `D<n>`. This table says which topic above now holds each number; a number in the last row has no "why" left outside code and tests. New code cites a topic heading, never a number.

| Topic | Numbers |
|---|---|
| Core is pure | D8 |
| Persistence today | D2 D9 D11 D12 D16 D24 D29 D113 D122 D125 D126 D127 D128 D129 |
| Derived figures and the seed | D5 D33 D34 D75 D133 |
| Metric families and windows | D13 D35 D18 D21 D23 D78 D79 D80 D81 D85 D112 D119 D120 D121 |
| Language, numbers, fonts | D54 D55 D58 D87 |
| Shape system | D56 |
| Scrolling | D65 |
| Two shells, one breakpoint | D66 |
| Brand | D40 D42 D131 |
| The price archive | D19 D20 D26 D27 D28 D70 D30 D69 D31 D43 D50 D51 D52 D64 D71 D74 D111 D132 |
| External sources | D72 D83 D82 D86 |
| Alerting | D44 D45 D47 |
| Cloud target | D37 D46 D48 D91 D97 D49 D63 D89 D90 D92 D135 D136 |
| Auth model | D32 D36 D38 D39 D62 |
| User schema and deletes | D99 D100 D101 D137 D138 |
| Git model | D6 D59 D67 D60 D73 D107 |
| Work tracking and documentation | D3 D95 D96 D98 D102 D103 D105 D106 D108 D130 |
| Review, gates, tests | D4 D10 D53 D76 D84 D109 |
| Dependabot | D104 D110 |
| Deployment | D15 D61 |
| Design pipeline | D14 D77 |
| Measurement | D115 |
| Interaction rules | D7 D17 D22 D25 D57 D114 D68 |
| Forms and layout | D88 D93 D94 D116 D118 D123 D117 D124 D134 |
| Retired | D1 D41 |
