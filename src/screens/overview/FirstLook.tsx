import { ArrowDownUp, CalendarDays, ChevronRight, Table } from 'lucide-react';
import { useId } from 'react';
import { Link } from 'react-router';

import { buttonVariants } from '../../components/ui/button-variants';
import { Card } from '../../components/ui/Card';
import { useT } from '../../i18n/useT';

// Each step's screen and its nav glyph, by the names nav-glyphs.test.ts pins.
const STEPS = [
  { key: 'asset', to: '/portfolio', Icon: Table },
  { key: 'purchase', to: '/transactions', Icon: ArrowDownUp },
  { key: 'quote', to: '/', Icon: CalendarDays },
] as const;

/** The first look (empty-loading-error.md § Signed, F2): shown while the account holds no asset, so
 *  it keeps no state and cannot be dismissed. */
export function FirstLook() {
  const t = useT().analytics.overview.firstLook;
  const id = useId();
  return (
    <Card radius={24} className="mb-7 p-[22px]">
      {/* The DOM keeps the 360 order, title · lead · steps · action; from lg the grid only moves
        the action under the lead, so reading and focus order stay one sequence. */}
      <section
        aria-labelledby={id}
        className="grid gap-x-8 gap-y-4 lg:grid-cols-2 lg:grid-rows-[auto_1fr]"
      >
        <div className="lg:col-start-1 lg:row-start-1">
          {/* A sibling of the sections' h2s, so an h2; h3 is its type role (wave 25). */}
          <h2 id={id} className="text-h3">
            {t.title}
          </h2>
          <p className="mt-1 text-body text-muted">{t.lead}</p>
        </div>
        <ol className="flex flex-col lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {STEPS.map(({ key, to, Icon }, i) => (
            <li key={key} className="group/step">
              {/* The whole row is the link (GOV.UK task list); zebra and hover as the tables', and
                the radius by the Shape system from the row's own rendered height, not a table row's. */}
              <Link
                to={to}
                className="flex items-center gap-3 rounded-[14px] px-3 py-2.5 transition-control select-none group-even/step:bg-ink/3 hover:bg-ink/5 active:scale-[.97]"
              >
                <span className="flex-none font-mono text-small text-muted">{i + 1}</span>
                <Icon size={18} aria-hidden="true" className="flex-none text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold text-accent underline underline-offset-2">
                    {t.steps[key].title}
                  </span>
                  <span className="block text-small text-muted">{t.steps[key].line}</span>
                </span>
                <ChevronRight size={16} aria-hidden="true" className="flex-none text-muted" />
              </Link>
            </li>
          ))}
        </ol>
        <div className="lg:col-start-1 lg:row-start-2">
          <Link
            to="/portfolio"
            className={buttonVariants({ variant: 'primary', className: 'max-md:w-full' })}
          >
            {t.action}
          </Link>
        </div>
      </section>
    </Card>
  );
}
