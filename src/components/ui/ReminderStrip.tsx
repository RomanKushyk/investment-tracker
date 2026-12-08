import { CircleAlert, Clock, Info, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router';

import type { Reminder, ReminderSeverity } from '@quirenote/core/reminders';
import { useFormat } from '../../hooks/useFormat';
import { useReminders } from '../../hooks/useReminders';
import { useSettings } from '../../state/settings';
import { TAP_44, TAP_44_BOX } from './tap-target';
import {
  moreRemindersLabel,
  reminderAction,
  REMINDER_STRIP_CAP,
  reminderText,
} from './reminder-labels';
import { useT } from '../../i18n/useT';
import { Card } from './Card';

// The reminders card above the screen content on `/` and `/overview` (notices-and-toasts.md
// § Signed, R3): one glass card with no severity of its own. Each row's glyph carries it by shape
// and tone, and the rows sit on the card's zebra.

// `info` reads the INFO family rather than the gain one — gain and loss belong to deltas, and a
// reminder is not a delta (*Interaction rules*).
const SEVERITY_TONE: Record<ReminderSeverity, string> = {
  info: 'text-info',
  warn: 'text-warn',
  overdue: 'text-neg',
};

const SEVERITY_ICON: Record<ReminderSeverity, typeof Info> = {
  info: Info,
  warn: CircleAlert,
  overdue: Clock,
};

// The stagger in (`docs/superpowers/specs/2026-11-05-layout-refresh/notices-and-toasts.md`
// § Signed) expressed in Tailwind's delay ladder, which is why the steps are
// uneven — the ladder has no rung at every multiple.
const STAGGER = ['', 'delay-75', 'delay-150', 'delay-200', 'delay-300'];

function ReminderRow({
  reminder,
  assetName,
  withAction,
  index,
  exiting,
  onDismiss,
}: {
  reminder: Reminder;
  assetName: string;
  withAction: boolean;
  index: number;
  /** Dismissed a moment ago — playing its exit before the store drops it. */
  exiting: boolean;
  onDismiss: () => void;
}) {
  const f = useFormat();
  const t = useT();
  const Icon = SEVERITY_ICON[reminder.severity];
  const action = withAction ? reminderAction(t)[reminder.kind] : undefined;
  return (
    <div
      className={`flex items-start gap-2.5 rounded-[11px] px-2.5 py-[9px] text-ink ${index % 2 === 1 ? 'bg-ink/3' : ''} ${
        exiting
          ? 'animate-out duration-220 fill-mode-forwards fade-out slide-out-to-top-1'
          : `animate-in duration-300 fade-in slide-in-from-top-1 ${STAGGER[index % STAGGER.length]}`
      }`}
    >
      <Icon
        size={16}
        strokeWidth={2.25}
        className={`mt-[2px] flex-none ${SEVERITY_TONE[reminder.severity]}`}
      />
      <div className="min-w-0 flex-1 text-body">
        {reminderText(reminder, assetName, f, t)}{' '}
        {action !== undefined && (
          // `nowrap` holds from `sm` up only: at 360 the content
          // column is too narrow for it, and an unwrappable link there pushes
          // the page into horizontal scroll.
          <Link
            to="/"
            // NO tap-target class, deliberately. This link is inline inside a
            // sentence, and an absolutely positioned pseudo-element resolves
            // against an inline element's FIRST line box — so on a wrapped link
            // the overlay lands somewhere nobody chose, and it reaches into the
            // body copy above. WCAG 2.5.8 exempts a target inline in a sentence
            // for that reason: the line height belongs to the prose.
            className="font-bold underline decoration-transparent transition-control hover:decoration-current active:scale-[.97] sm:whitespace-nowrap"
          >
            {action}
          </Link>
        )}
      </div>
      <button
        type="button"
        aria-label={t.reminders.dismiss}
        onClick={onDismiss}
        // A real box and not the overlay, which reached into the text column
        // beside it and put a dismiss under a tap on plain prose. Nothing is
        // redrawn: the control has no fill and no border.
        className={`${TAP_44_BOX} flex-none py-[2px] pr-[2px] pl-1.5 opacity-85 transition-control hover:opacity-100 active:scale-[.97]`}
      >
        <X size={13} strokeWidth={2.5} />
      </button>
    </div>
  );
}

// The commit rides a TIMEOUT, never `animationend`: a throttled or occluded tab
// never fires that event, and a dismissal must be recorded whatever the
// compositor is doing (*Interaction rules*).
const DISMISS_EXIT_MS = 220;

export function ReminderStrip({ place }: { place: 'daily-quotes' | 'overview' }) {
  const t = useT();
  const labelId = useId();
  const { reminders, names } = useReminders();
  const dismissReminder = useSettings((s) => s.dismissReminder);
  const [expanded, setExpanded] = useState(false);
  const [exiting, setExiting] = useState<string[]>([]);

  function dismiss(id: string) {
    if (exiting.includes(id)) return; // one exit per reminder
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      dismissReminder(id);
      return;
    }
    setExiting((ids) => [...ids, id]);
    window.setTimeout(() => {
      dismissReminder(id);
      setExiting((ids) => ids.filter((x) => x !== id));
    }, DISMISS_EXIT_MS);
  }

  // quote-missing is SUPPRESSED on `/` — the progress pill already says it.
  // Action links are an `/overview` affair for the same reason.
  const shown =
    place === 'overview' ? reminders : reminders.filter((r) => r.kind !== 'quote-missing');
  // Empty and all-dismissed are one state: nothing renders, zero height, no
  // placeholder — the screen is byte-identical to one that never had a strip.
  if (shown.length === 0) return null;

  const visible = expanded ? shown : shown.slice(0, REMINDER_STRIP_CAP);
  const hidden = shown.length - visible.length;

  const allOut = shown.every((r) => exiting.includes(r.id));

  return (
    // The card folds with its last row, padding and label included, so the screen below closes the
    // gap over the same 220 ms and does not jump when the strip returns `null`.
    <section
      aria-labelledby={labelId}
      className={`grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows,margin] duration-220 ease-soft ${
        allOut ? 'mb-0 grid-rows-[0fr]' : 'mb-[22px] grid-rows-[1fr]'
      }`}
    >
      <div className={`min-h-0 ${allOut ? 'overflow-hidden' : ''}`}>
        <Card radius={24} className="flex flex-col px-[22px] pt-4 pb-3.5">
          {/* A div, not a heading: the card sits above the screen's own h1, so an h2 would
              precede it. */}
          <div id={labelId} className="mb-2 text-label-caps text-muted uppercase">
            {t.reminders.title}
          </div>
          {visible.map((r, i) => {
            const out = exiting.includes(r.id);
            return (
              // Pulled into the card's padding so the zebra reaches past the text edge. The fold
              // clips only while it goes, so the rows below slide up and do not jump.
              <div
                key={r.id}
                className={`-mx-2.5 grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows] duration-220 ease-soft ${
                  out ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'
                }`}
              >
                <div className={`min-h-0 ${out ? 'overflow-hidden' : ''}`}>
                  <ReminderRow
                    reminder={r}
                    assetName={r.assetId === undefined ? '' : (names[r.assetId] ?? '')}
                    withAction={place === 'overview'}
                    index={i}
                    exiting={out}
                    onDismiss={() => dismiss(r.id)}
                  />
                </div>
              </div>
            );
          })}
          {hidden > 0 && (
            // A control, not a reminder: muted, untinted.
            <button
              type="button"
              onClick={() => setExpanded(true)}
              // The ghost's veil on its own box, not the variant, which would turn it `ink`; the
              // overlay gives the hit area, and the top margin the gap the overlay owes the row above.
              className={`mt-1 -ml-2.5 animate-in self-start rounded-[6px] px-2.5 py-1 text-small text-muted transition-control fade-in hover:bg-ink/5 active:scale-[.97] max-md:mt-2.5 ${TAP_44}`}
            >
              {moreRemindersLabel(hidden, t)}
            </button>
          )}
        </Card>
      </div>
    </section>
  );
}
