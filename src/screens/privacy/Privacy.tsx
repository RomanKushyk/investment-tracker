import { SCROLL_STORE } from '../../app/scroll-store';
import { REAUTHENTICATING } from '../../auth/google';
import { RETURN_TO } from '../../auth/return-to';
import { RETURNING } from '../../auth/signed-out';
import { INZHUR_LAST_FETCH_KEY, INZHUR_LAST_PARSE_KEY } from '../../hooks/useInzhurAssets';
import type { Dict } from '../../i18n/messages';
import { useT } from '../../i18n/useT';
import { DRAFT_KEY, SETTINGS_KEY } from '../../lib/storage-keys';
import { LegalDocument } from '../legal/LegalDocument';

/** The day the notice's text last changed; it reads at the top (*Legal documents*). */
const UPDATED = '2026-12-09';

type Rows = Dict['privacy']['sections']['cookies']['rows'];

/** Each entry by the code's untranslated name, the copy saying what it is for: the relay's cookies
 *  are in `infra/src/auth-relay.ts`, and `src/storage-entries.test.ts` holds `src/`'s keys here. */
const ENTRIES: [name: string | undefined, row: keyof Rows][] = [
  ['__Host-Http-refresh', 'refresh'],
  ['__Host-Http-origin', 'origin'],
  ['__Host-Http-access', 'access'],
  ['__Host-Http-google', 'google'],
  // Named in the copy: it is Cognito's, on another host.
  [undefined, 'cognito'],
  [SETTINGS_KEY, 'settings'],
  [DRAFT_KEY, 'draft'],
  [`${INZHUR_LAST_FETCH_KEY}, ${INZHUR_LAST_PARSE_KEY}`, 'inzhur'],
  [`${RETURNING}, ${REAUTHENTICATING}`, 'handoff'],
  [RETURN_TO, 'returnTo'],
  [SCROLL_STORE, 'scroll'],
];

/** The privacy notice, whole (WP260 ¶17). */
export function Privacy() {
  const p = useT().privacy;
  return (
    <LegalDocument
      title={p.title}
      updated={UPDATED}
      dated={p.updated}
      intro={p.intro}
      sections={p.sections}
      after={(id) =>
        id === 'cookies' && (
          <div className="-mx-3 mt-3 flex flex-col">
            {ENTRIES.map(([name, row]) => (
              <div key={row} className="rounded-[11px] px-3 py-2.5 even:bg-ink/3">
                <div className="text-small font-semibold text-ink">
                  {name ?? p.sections.cookies.cognitoName}
                </div>
                <div className="text-small text-muted">{p.sections.cookies.rows[row]}</div>
              </div>
            ))}
          </div>
        )
      }
    />
  );
}
