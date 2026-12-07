import { ArrowUp, ChevronLeft } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router';

import { SignedOutShell } from '../../app/SignedOutShell';
import { session, useSessionStatus } from '../../auth/app';
import { TAP_44 } from '../../components/ui/tap-target';
import { Tooltip, TooltipProvider } from '../../components/ui/Tooltip';
import { useSettingsCopy } from '../../hooks/queries';
import { useFormat } from '../../hooks/useFormat';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import type { Block } from '../../i18n/messages';
import { rich } from '../../i18n/rich';
import { useT } from '../../i18n/useT';
import { Title } from '../sign-in/parts';

const LINK = 'text-accent underline underline-offset-2';

/** A sentence of a document, its links in place; one into the app stays in it. */
function Sentence({ text }: { text: string }) {
  return rich(text, (label, href, key) =>
    href.startsWith('/') ? (
      <Link key={key} to={href} className={LINK}>
        {label}
      </Link>
    ) : (
      <a key={key} href={href} className={LINK}>
        {label}
      </a>
    ),
  );
}

function Body({ blocks }: { blocks: Block[] }) {
  return blocks.map((block, i) =>
    typeof block === 'string' ? (
      <p key={i} className="mt-2">
        <Sentence text={block} />
      </p>
    ) : (
      <ul key={i} className="mt-2 flex list-disc flex-col gap-1.5 pl-5">
        {block.map((item, j) => (
          <li key={j}>
            <Sentence text={item} />
          </li>
        ))}
      </ul>
    ),
  );
}

/** `/privacy`'s and `/terms`'s one frame (*Legal documents*): a page with no portfolio behind it, so
 *  the signed-out shell for every reader, and nothing waits on the session or reads data. Signed
 *  in, a language chosen here is the account's, as in the portfolio shell. `after` adds what one
 *  section carries below its text. */
export function LegalDocument({
  title,
  updated,
  dated,
  intro,
  sections,
  after,
}: {
  title: string;
  /** The day the text last changed, `YYYY-MM-DD`. */
  updated: string;
  /** The line that prints it. */
  dated: (date: string) => string;
  intro: string[];
  sections: Record<string, { title: string; body: Block[] }>;
  after?: (id: string) => ReactNode;
}) {
  const t = useT();
  const f = useFormat();
  const entries = Object.entries(sections);
  // Loaded first, the page asks the relay who is signed in, as `/sign-in` does.
  useEffect(() => void session.restore(), []);
  useSettingsCopy(useSessionStatus() === 'signedIn');

  // A route change keeps the window's scroll, and a load scrolls to its `#id` before the sections
  // exist: arriving, the page goes to the section its address names, Back and Forward included;
  // with none, to its top, unless Back or Forward restores the place.
  const { hash } = useLocation();
  const [arrival] = useState({ hash, by: useNavigationType() });
  useLayoutEffect(() => {
    const section = arrival.hash && document.getElementById(arrival.hash.slice(1));
    if (section) section.scrollIntoView({ behavior: 'instant' });
    else if (arrival.by !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' });
  }, [arrival]);

  // The arrow back to the list shows once the list is wholly above the window, in either scroll
  // direction, and never hides while it holds focus (legal.md § Wave 37).
  const contents = useRef<HTMLElement>(null);
  const [away, setAway] = useState(false);
  const [focused, setFocused] = useState(false);
  const shown = away || focused;
  const desktop = useIsDesktop();
  useEffect(() => {
    const list = contents.current;
    // Feature-detected: without it the arrow never shows, and the list is reached by scrolling.
    if (!list || typeof IntersectionObserver === 'undefined') return;
    const seen = new IntersectionObserver((entries) => {
      const entry = entries.at(-1);
      if (entry) setAway(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    seen.observe(list);
    return () => seen.disconnect();
  }, []);

  return (
    <SignedOutShell
      wide
      home
      pinned={
        <TooltipProvider>
          {/* The trigger is the hit area, so the offset is the spec's gap to the face less the
              face's inset in it (legal.md § Wave 37). */}
          <Tooltip
            label={t.privacy.contents}
            side={desktop ? 'top' : 'bottom'}
            sideOffset={4}
            collisionPadding={16}
          >
            {/* From md up the window's lower-right corner, below md the top slot's right end
                (legal.md § Wave 37). Hidden, it slides out the way it came. */}
            <a
              href="#contents"
              aria-label={t.privacy.contents}
              inert={!shown || undefined}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onClick={() => contents.current?.focus({ preventScroll: true })}
              className={`group fixed z-10 grid size-11 place-items-center transition-control duration-300 ease-soft focus-ring-none active:scale-[.97] max-md:top-[calc(6px+env(safe-area-inset-top))] max-md:right-2 md:right-5 md:bottom-[calc(20px+env(safe-area-inset-bottom))] ${shown ? 'opacity-100' : 'pointer-events-none opacity-0 max-md:-translate-y-[calc(100%+6px+env(safe-area-inset-top))] md:translate-y-2'}`}
            >
              {/* The base ring goes round the face, not the hit area, on a box of its own that
                  takes the halo: glass's shadow has no room for it. */}
              <span className="rounded-[9px] shadow-(--focus-halo) group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-focus group-focus-visible:outline-solid group-focus-visible:[--focus-halo:0_0_0_2px_var(--color-card)]">
                <span className="grid size-9 place-items-center rounded-[9px] glass">
                  <ArrowUp aria-hidden className="size-4 text-ink" strokeWidth={2} />
                </span>
              </span>
            </a>
          </Tooltip>
        </TooltipProvider>
      }
    >
      {/* `index.css` scrolls the root smoothly while this is mounted, instantly under reduced
          motion. */}
      <div data-document className="flex flex-col text-body">
        <div className="mb-3">
          <Link
            to="/"
            className={`inline-flex items-center gap-1 text-small text-muted transition-control-colors hover:text-ink ${TAP_44}`}
          >
            <ChevronLeft aria-hidden className="size-3.5 flex-none" strokeWidth={2} />
            {t.privacy.back}
          </Link>
        </div>
        <Title>{title}</Title>
        <p className="text-small text-muted">{dated(f.date(updated))}</p>
        {intro.map((paragraph, i) => (
          <p key={i} className={i === 0 ? 'mt-3' : 'mt-2'}>
            {paragraph}
          </p>
        ))}

        <nav
          ref={contents}
          id="contents"
          // The arrow moves focus here, as a route change moves it to its heading: no ring.
          tabIndex={-1}
          aria-label={t.privacy.contents}
          className="mt-5 scroll-mt-4 focus-ring-none"
        >
          <div aria-hidden className="mb-2 text-label-caps text-muted uppercase">
            {t.privacy.contents}
          </div>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-muted">
            {entries.map(([id, section]) => (
              <li key={id}>
                <a href={`#${id}`} className={LINK}>
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {entries.map(([id, section], i) => (
          <section key={id} id={id} aria-labelledby={`${id}-title`} className="mt-7 scroll-mt-4">
            <h2 id={`${id}-title`} className="font-display text-sub text-ink">
              {i + 1}. {section.title}
            </h2>
            <Body blocks={section.body} />
            {after?.(id)}
          </section>
        ))}
      </div>
    </SignedOutShell>
  );
}
