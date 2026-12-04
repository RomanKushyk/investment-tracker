import { ArrowUp, ChevronLeft } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router';

import { SignedOutShell } from '../../app/SignedOutShell';
import { session, useSessionStatus } from '../../auth/app';
import { TAP_44 } from '../../components/ui/tap-target';
import { useSettingsCopy } from '../../hooks/queries';
import { useFormat } from '../../hooks/useFormat';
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

  // The link back to the list is pinned only once the list has left the top of the window.
  const contents = useRef<HTMLElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const list = contents.current;
    // Feature-detected: without it the inline list is the way back.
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
      // The glass is a box round the link, which takes the focus: the glass's own shadow has no halo.
      pinned={
        <div
          inert={!away || undefined}
          className={`pointer-events-auto rounded-[9px] glass transition-control ${away ? 'opacity-100' : 'opacity-0'}`}
        >
          <a
            href="#contents"
            className="flex items-center gap-1 rounded-[9px] px-3 py-2 text-body font-semibold text-ink"
          >
            <ArrowUp aria-hidden className="size-3.5 flex-none" strokeWidth={2} />
            {t.privacy.contents}
          </a>
        </div>
      }
    >
      {/* `index.css` scrolls the root smoothly while this is mounted, instantly under reduced
          motion. */}
      <div data-document className="flex flex-col">
        <div className="mb-3">
          <Link
            to="/"
            className={`inline-flex items-center gap-1 text-[12px] leading-[18px] text-muted transition-control-colors hover:text-ink ${TAP_44}`}
          >
            <ChevronLeft aria-hidden className="size-3.5 flex-none" strokeWidth={2} />
            {t.privacy.back}
          </Link>
        </div>
        <Title>{title}</Title>
        <p className="text-[12px] leading-[18px] text-muted">{dated(f.date(updated))}</p>
        {intro.map((paragraph, i) => (
          <p key={i} className={i === 0 ? 'mt-3' : 'mt-2'}>
            {paragraph}
          </p>
        ))}

        <nav
          ref={contents}
          id="contents"
          aria-label={t.privacy.contents}
          className="mt-5 scroll-mt-4"
        >
          <div aria-hidden className="mb-2 text-[10px] tracking-[.12em] text-muted uppercase">
            {t.privacy.contents}
          </div>
          <ol className="flex list-decimal flex-col gap-1 pl-5 leading-[21px] text-muted">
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
            <h2
              id={`${id}-title`}
              className="font-display text-[15px] leading-[22.5px] font-semibold text-ink"
            >
              {i + 1}. {section.title}
            </h2>
            <Body blocks={section.body} />
            {after?.(id)}
            <a
              href="#contents"
              className={`mt-3 flex w-fit items-center gap-1 text-small text-muted underline underline-offset-2 transition-control-colors hover:text-ink md:hidden ${TAP_44}`}
            >
              <ArrowUp aria-hidden className="size-3 flex-none" strokeWidth={2} />
              {t.privacy.contents}
            </a>
          </section>
        ))}
      </div>
    </SignedOutShell>
  );
}
