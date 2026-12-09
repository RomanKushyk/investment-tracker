import { Archive, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

import { SOURCES } from '@quirenote/core/archive';
import { kyivDateIso, kyivTimeHm } from '@quirenote/core/dates';
import { LoneLegalLine, ScreenLegalLine } from '../app/LegalLine';
import { NotFound } from '../app/Boundaries';
import { useEnterOnArrival } from '../app/screen-entry';
import { HeldBox } from '../app/ScreenEntry';
import { useSessionStatus } from '../auth/app';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { useArchiveDiagnosis, useArchiveRuns, useMe, type ReadFailure } from '../hooks/queries';
import { useFormat } from '../hooks/useFormat';
import { useT } from '../i18n/useT';
import { CoverageCard } from './archive/Coverage';
import { Figures } from './archive/Figures';
import { Repairs } from './archive/Repairs';
import { RunLog } from './archive/RunLog';
import { SpotCheck } from './archive/SpotCheck';

// THE SUPER-ADMIN'S ARCHIVE PANEL, under «Адміністрування». The route is the super-admin's
// alone: until `GET /me` answers nothing is drawn, so no other role sees it arrive, and anyone
// else gets the app's not-found. A failed `/me` throws, as the profile's does.
export function ArchiveAdmin() {
  const signedIn = useSessionStatus() === 'signedIn';
  // Signed out the page draws nothing, and the legal line takes its top (§ Wave 39).
  return signedIn ? <Gate /> : <LoneLegalLine />;
}

function Gate() {
  const me = useMe();
  if (me === undefined) return null;
  return me.role === 'super_admin' ? <Panel me={me.userId} /> : <NotFound />;
}

function Panel({ me }: { me: string }) {
  const t = useT();
  const diagnosis = useArchiveDiagnosis();
  const log = useArchiveRuns();
  const { data, failure, fetching } = diagnosis;
  // The first read's failure is a card that holds the retry; a refresh's keeps the answer in hand.
  const firstFailed = data === undefined && failure !== undefined && !fetching;
  const unread = data === undefined && failure === undefined && !fetching;
  // A press in a card that leaves takes focus to the slot's busy button, and a first read that
  // fails takes it on to the card's retry; a failure found on arrival moves nothing.
  const slot = useRef<HTMLButtonElement>(null);
  const retry = useRef<HTMLButtonElement>(null);
  const toSlot = useRef(false);
  const readHere = useRef(false);
  useEffect(() => {
    if (fetching && toSlot.current) slot.current?.focus();
    toSlot.current = false;
  }, [fetching]);
  useEffect(() => {
    if (firstFailed && readHere.current && document.activeElement === document.body) {
      retry.current?.focus();
    }
  }, [firstFailed]);
  const readFromCard = () => {
    toSlot.current = true;
    readHere.current = true;
    diagnosis.read();
  };

  // The figures and the groups below the log are the answer's, and enter once it lands.
  const arrive = useEnterOnArrival(data === undefined);

  if (failure?.kind === 'refused' || log.failure?.kind === 'refused') return <NotFound />;
  const day = data === undefined ? undefined : kyivDateIso(new Date(diagnosis.at));
  // Dashes and bars in a held box until the read lands, which leaves as the answer's own box enters.
  const figures = <Figures answer={data} className="" />;
  const groups = (
    <>
      {SOURCES.map((source) => (
        <CoverageCard key={source} source={source} answer={data} day={day} className="" />
      ))}
      <SpotCheck answer={data} className="" />
    </>
  );

  return (
    <div>
      <ScreenHeader
        title={t.screen.archive.title}
        subtitle={t.screen.archive.subtitle}
        actions={
          unread || firstFailed ? undefined : (
            <Slot
              diagnosis={diagnosis}
              failure={data === undefined ? undefined : failure}
              button={slot}
            />
          )
        }
      />
      {/* The operator's order: the figures, then the repairs and the log above the long group
          list, where a start's result is read. */}
      <div className="flex flex-col gap-3.5" aria-busy={fetching && data === undefined}>
        {unread ? (
          <ReadCard
            glyph={<Archive size={16} aria-hidden />}
            title={t.archive.read.unread}
            lead={t.archive.read.unreadLead}
            action={t.archive.read.start}
            actionGlyph={<Archive size={16} aria-hidden />}
            onAction={readFromCard}
          />
        ) : firstFailed ? (
          <ReadCard
            glyph={<TriangleAlert size={16} aria-hidden className="text-warn" />}
            title={t.archive.read.failed}
            lead={<FailureSentence failure={failure} />}
            action={t.archive.read.retry}
            actionGlyph={<RefreshCw size={16} aria-hidden />}
            onAction={readFromCard}
            button={retry}
          />
        ) : (
          <Answer held={data === undefined} arrive={arrive}>
            {figures}
          </Answer>
        )}
        <Repairs start={log.start} className="" />
        <RunLog log={log} me={me} className="" />
        {!unread &&
          !firstFailed &&
          (data === undefined ? (
            <HeldBox className="flex flex-col gap-3.5">{groups}</HeldBox>
          ) : (
            <div ref={arrive} className="flex flex-col gap-3.5">
              {groups}
            </div>
          ))}
      </div>
      <ScreenLegalLine />
    </div>
  );
}

/** The figures' box: held until the read lands, then the answer's own, which enters. A component of
 *  its own so that React removes the groups' held box below first: this one leaves the page's flow
 *  before the exit reads where a box stood. */
function Answer({
  held,
  arrive,
  children,
}: {
  held: boolean;
  arrive: (box: Element | null) => (() => void) | undefined;
  children: ReactNode;
}) {
  return held ? <HeldBox>{children}</HeldBox> : <div ref={arrive}>{children}</div>;
}

/** The snapshot's time and the one button that reads again, busy while a read is out. */
function Slot({
  diagnosis,
  failure,
  button,
}: {
  diagnosis: ReturnType<typeof useArchiveDiagnosis>;
  failure: ReadFailure | undefined;
  button: RefObject<HTMLButtonElement | null>;
}) {
  const t = useT();
  const f = useFormat();
  const r = t.archive.read;
  const { data, at, fetching } = diagnosis;
  const stamp =
    data === undefined ? '' : `${f.date(kyivDateIso(new Date(at)))}, ${kyivTimeHm(new Date(at))}`;
  return (
    <>
      {fetching ? (
        <span className="text-label text-muted">
          {data === undefined ? r.reading : r.refreshingAt(stamp)}
        </span>
      ) : failure !== undefined ? (
        <span className="inline-flex items-center gap-[5px] text-small text-ink">
          <TriangleAlert size={12} strokeWidth={2.25} aria-hidden className="shrink-0 text-warn" />
          {r.refreshFailed(stamp)}
          <FailureCode failure={failure} />
        </span>
      ) : (
        <span className="text-label text-muted">{r.stamp(stamp)}</span>
      )}
      {/* `aria-disabled`, never `disabled`, while it reads: disabling would drop the focus a
          press just took there. */}
      <Button
        ref={button}
        variant="outline"
        size="header"
        aria-disabled={fetching || undefined}
        className="aria-disabled:opacity-70"
        onClick={() => {
          if (!fetching) diagnosis.read();
        }}
      >
        <RefreshCw size={16} aria-hidden className={fetching ? 'animate-spin' : undefined} />
        {fetching ? (data === undefined ? r.starting : r.refreshing) : r.refresh}
      </Button>
    </>
  );
}

function FailureCode({ failure }: { failure: ReadFailure }) {
  const t = useT();
  if (failure.kind === 'key') return <span className="font-mono">{failure.key}</span>;
  if (failure.kind === 'status') return <span className="font-mono">HTTP {failure.status}</span>;
  return <span>{t.archive.read.offline}</span>;
}

/** What the card says of a failed read: the route's key with its sentence, else the status. */
function FailureSentence({ failure }: { failure: ReadFailure | undefined }) {
  const t = useT();
  const r = t.archive.read;
  if (failure?.kind === 'key') {
    return (
      <>
        {r[failure.key]} <span className="font-mono">{failure.key}</span>
      </>
    );
  }
  if (failure?.kind === 'status') return <>{r.status(failure.status)}</>;
  return <>{r.offline}</>;
}

export function ReadCard({
  glyph,
  title,
  lead,
  action,
  actionGlyph,
  onAction,
  button,
}: {
  glyph: ReactNode;
  title: string;
  lead: ReactNode;
  action: string;
  actionGlyph: ReactNode;
  onAction: () => void;
  button?: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <Card radius={24} className="p-[22px]">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex text-muted">{glyph}</span>
        <div className="min-w-0 flex-1">
          <div className="text-body font-semibold">{title}</div>
          <div className="mt-[3px] text-small text-muted">{lead}</div>
          <div className="mt-3.5">
            <Button ref={button} variant="outline" size="md" onClick={onAction}>
              {actionGlyph}
              {action}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
