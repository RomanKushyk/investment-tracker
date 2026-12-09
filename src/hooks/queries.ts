import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import type { StagedImport } from '@quirenote/core/backup/parts';
import { todayIso } from '@quirenote/core/dates';
import type { PeriodOption } from '@quirenote/core/period';
import type { Asset, Transaction } from '@quirenote/core/types';
import {
  dayQuotes,
  viewBody,
  type BalancesBody,
  type DayQuotes,
  type SeriesBody,
  type ViewBody,
} from '@quirenote/core/view/serve';
import { UNPATCHED_TOAST } from '../app/toast-over-sheet';
import { session } from '../auth/app';
import { useT } from '../i18n/useT';
import { repo, settingsCopy } from '../lib/api';
import { accountKey, meKey } from '../lib/me-key';
import {
  ApiError,
  type AccountData,
  type AdminUsersPage,
  type ArchiveOperation,
  type ArchiveOperationsPage,
  type ArchiveStart,
  type BalancesData,
  type CouponReopen,
  type DayData,
  type DeletionOutcome,
  type DeletionTiming,
  type MeData,
  type QuotesData,
  type Ruling,
  type RulingReply,
  type SeriesData,
  type StartReply,
  type TermsOutcome,
  type UserStatus,
  type ViewData,
} from '../lib/repository';
import { DRAFT_SAVE_KEY, useDraft } from '../state/draft';
import { useToday } from './useToday';

export type { TermsOutcome };

// THE READS. Every screen and form takes its slice of ONE query, `GET /view`'s body, through a
// selector made at module level (`slices.ts`): `select` runs again only when the data or the
// function changes, and what it returns is shared structurally, so a consumer of one slice does not
// render when another moves (*Core is pure*). The two wide figures are reads of their own, the
// curve by period and the table by page (*Cloud target*), and so are a day other than today and
// the archive's quotes.
//
// Fresh for a bounded while, then revalidated with the validator the API gave: a 304 hands back
// what is held, so the read costs a request and no body. A write, and the clock finding a new day,
// invalidate the key (`useWrite`, `useViewDayRollover`); TanStack's own refetch on focus and on
// mount takes everything else once it has gone stale, a curve, a page or a day cached off screen
// included. A change another tab makes is not announced; the write that would overwrite it is a 412.
export const viewKey = ['view'] as const;

/** The longest the view is shown without asking whether it has moved. A sole user's other device is
 *  the only thing that changes it behind this tab, and a write from here against a tag that moved is
 *  refused, so the window bounds how long a screen can be behind, never what is lost. */
export const VIEW_STALE_MS = 5 * 60_000;

// `networkMode: 'always'`: the default pauses a read made offline with no answer, which a screen
// would show as loading for ever. The transport retries, and a read that cannot be answered fails.
const FRESH = { staleTime: VIEW_STALE_MS, retry: false, networkMode: 'always' } as const;

export const viewQuery = queryOptions({
  queryKey: viewKey,
  queryFn: ({ client }) => repo.readView(client.getQueryData<ViewData>(viewKey)),
  ...FRESH,
});

export const seriesQuery = (period: PeriodOption) =>
  queryOptions({
    queryKey: [...viewKey, 'series', period] as const,
    queryFn: ({ client, queryKey }) =>
      repo.readSeries(period, client.getQueryData<SeriesData>(queryKey)),
    ...FRESH,
  });

/** The table's pages, one read each. A refetch reads them again from the first (query-core walks
 *  `getNextPageParam` until it names none), each with the validator its page held. */
export const balancesQuery = infiniteQueryOptions({
  queryKey: [...viewKey, 'balances'] as const,
  queryFn: ({ client, queryKey, pageParam }) =>
    repo.readBalances(
      pageParam,
      client
        .getQueryData<InfiniteData<BalancesData, number>>(queryKey)
        ?.pages.find((p) => p.page === pageParam),
    ),
  initialPageParam: 0,
  getNextPageParam: (last) => last.next,
  ...FRESH,
});

/** The caller and its settings, read by the shell on every load before the view (`useAccountRead`):
 *  outside the view's key, so reading the view again asks nothing of it, and held for the view's
 *  window. Neither a write of the dataset nor a settings change invalidates it: the copy holds the
 *  change already. */
export const meQuery = queryOptions({
  queryKey: meKey,
  queryFn: ({ client }) => repo.readMe(client.getQueryData<MeData>(meKey)),
  ...FRESH,
  // A reader that mounts on a signed-out answer reads it again only once someone has signed in: the
  // read resets the gate to pending, which remounts the screens and their readers without end.
  retryOnMount: ({ state }) =>
    !(state.error instanceof ApiError && state.error.signedOut && session.status() === 'signedOut'),
});

/** The profile's fields, held for the view's window. A write invalidates it, since the counts move
 *  with the dataset. */
export const accountQuery = queryOptions({
  queryKey: accountKey,
  queryFn: ({ client }) => repo.readAccount(client.getQueryData<AccountData>(accountKey)),
  ...FRESH,
});

export const dayQuery = (date: string) =>
  queryOptions({
    queryKey: [...viewKey, 'day', date] as const,
    queryFn: ({ client, queryKey }) => repo.readDay(date, client.getQueryData<DayData>(queryKey)),
    ...FRESH,
  });

/** Under the view's key, so a write (which may link an asset), a new day and a sign-out reach it. */
export const quotesQuery = queryOptions({
  queryKey: [...viewKey, 'quotes'] as const,
  queryFn: ({ client, queryKey }) => repo.readQuotes(client.getQueryData<QuotesData>(queryKey)),
  ...FRESH,
});

// What a consumer in the shell holds before the first read answers: the body of a portfolio with
// no rows, by the function the server composes it with.
const emptyView = (): ViewBody =>
  viewBody({
    assets: [],
    transactions: [],
    userPrices: [],
    archiveRows: [],
    paymentDates: [],
    today: todayIso(),
    fx: undefined,
  });
const emptyDay = (date: string): DayQuotes => dayQuotes([], { user: [], archive: [] }, date);

/** Whether the view may be read: only once `GET /me` has answered a portfolio's role. A super-admin
 *  holds no portfolio, and a role still unknown is denied by default (*Not found and failures*). */
function useViewAllowed(): boolean {
  return useRole() === 'user';
}

function useViewRead<T>(select: (body: ViewBody) => T) {
  return useQuery({ ...viewQuery, select, enabled: useViewAllowed() });
}

/** A slice of the view. Until the read answers it is the slice of an empty portfolio: the screens
 *  wait behind `Loadable` and never show it, and the shell reads `useViewReady` beside it. */
export function useView<T>(select: (body: ViewBody) => T): T {
  const { data } = useViewRead(select);
  const empty = useMemo(
    () => (data === undefined ? select(emptyView()) : undefined),
    [data, select],
  );
  return data !== undefined ? data : (empty as T);
}

const nothing = () => null;
/** Whether the view has been read at least once. */
export function useViewReady(): boolean {
  return useViewRead(nothing).isSuccess;
}

export type ViewGate = 'pending' | 'ready' | 'signedOut';

/** Where a screen stands with the view. A read that failed is thrown to the screen's boundary,
 *  where the failed-screen state is (*Not found and failures*), unless a view is in hand to show;
 *  a caller nobody has signed in asks for none, and gets `signedOut`. */
export function useViewGate(): ViewGate {
  const gate = useViewStanding();
  if (gate instanceof Error) throw gate;
  return gate;
}

/** Whether the view's first read is out, for the shell, which has no boundary to throw to: not
 *  before `/me` has named a user, since until then the view is not asked for. */
export function useViewPending(): boolean {
  const allowed = useViewAllowed();
  return useViewStanding() === 'pending' && allowed;
}

function useViewStanding(): ViewGate | Error {
  const { data, status, error } = useViewRead(nothing);
  const me = useQuery(meQuery);
  if (data !== undefined) return 'ready';
  // The view waits for `/me`, so a caller nobody has signed in hears it there.
  if (me.error instanceof ApiError && me.error.signedOut) return 'signedOut';
  if (status === 'error') {
    if (error instanceof ApiError && error.signedOut) return 'signedOut';
    return error;
  }
  return 'pending';
}

/** A first read that failed, with no answer for its key to show, is thrown to the screen's boundary
 *  as the view's is: it would otherwise stay pending for ever. A caller nobody has signed in asks
 *  for nothing, and fails nothing. */
function throwFailedFirstRead(data: unknown, error: Error | null): void {
  if (data !== undefined || error === null) return;
  if (error instanceof ApiError && error.signedOut) return;
  throw error;
}

/** The yield curve of one period, nothing until the first read answers: an empty curve would read as
 *  a portfolio with no snapshots. A period read after another keeps the curve it had until the new
 *  one lands, so the chart does not blank between two periods; one whose read fails is thrown. */
export function useSeries(period: PeriodOption): SeriesBody | undefined {
  const { data, error } = useQuery({
    ...seriesQuery(period),
    placeholderData: keepPreviousData,
    enabled: useViewAllowed(),
  });
  throwFailedFirstRead(data, error);
  return data;
}

/** The Balances table's pages read so far, nothing until the first answers; `more` asks for the next
 *  while one exists, nothing is out and the last read of one did not fail. */
export function useBalancesPages(): {
  body: Pick<BalancesBody, 'assets' | 'rows' | 'total'> | undefined;
  loadingMore: boolean;
  more: (() => void) | undefined;
} {
  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useInfiniteQuery({ ...balancesQuery, enabled: useViewAllowed() });
  throwFailedFirstRead(data, error);
  const next = useCallback(() => void fetchNextPage({ cancelRefetch: false }), [fetchNextPage]);
  return {
    body:
      data === undefined
        ? undefined
        : {
            assets: data.pages[0].assets,
            rows: data.pages.flatMap((p) => p.rows),
            total: data.pages[data.pages.length - 1].total,
          },
    loadingMore: isFetchingNextPage,
    // Not while anything is out, nor after a next page failed: a fresh observer reports the end in
    // view at once, and the read would be made again without end.
    more: hasNextPage && !isFetching && !isFetchNextPageError ? next : undefined,
  };
}

/** The caller, nothing until the read answers; one whose first read fails is thrown to the screen's
 *  boundary. */
export function useMe(): MeData | undefined {
  const { data, error } = useQuery(meQuery);
  throwFailedFirstRead(data, error);
  return data;
}

/** The profile's fields, nothing until the read answers; one whose first read fails is thrown to
 *  the screen's boundary. */
export function useAccount(): AccountData | undefined {
  const { data, error } = useQuery(accountQuery);
  throwFailedFirstRead(data, error);
  return data;
}

/** `GET /me` on every load, before the view, so the settings copy takes the account's answer and
 *  the shell its role. A failure throws nothing here: the shell stays, and `useRoleGate` fails the
 *  screens. Mounted once, where the shell is. */
export function useAccountRead(): void {
  useQuery(meQuery);
}

/** The caller's role, nothing while `GET /me` is out or after it fails. The shell draws by it, and
 *  draws neither role's items without it. */
export function useRole(): MeData['role'] | undefined {
  return useQuery(meQuery).data?.role;
}

export type RoleGate = MeData['role'] | 'pending' | 'signedOut';

/** Where the screens stand with the caller's role: `pending` while `GET /me` is out, `signedOut` for
 *  a caller nobody has signed in, the role once it answers. A first read that failed is thrown to the
 *  screens' boundary: with the role unknown, no route's content can be chosen. */
export function useRoleGate(): RoleGate {
  const { data, error } = useQuery(meQuery);
  if (data !== undefined) return data.role;
  if (error instanceof ApiError && error.signedOut) return 'signedOut';
  throwFailedFirstRead(data, error);
  return 'pending';
}

/** The terms accepted on the step. Recorded, every read the refusal left behind is reset, so the
 *  route that asked reads them again as it mounts, under the session it already has. */
export function useAcceptTerms(): () => Promise<TermsOutcome> {
  const qc = useQueryClient();
  return async () => {
    const outcome = await repo.acceptTerms();
    if (outcome === 'accepted') await qc.resetQueries();
    return outcome;
  };
}

/** The account deleted, now or once its window ends. Refused as the only super-admin, the profile's
 *  fields are read again, so its card says so in the trigger's place. */
export function useDeleteAccount(): (timing: DeletionTiming) => Promise<DeletionOutcome> {
  const qc = useQueryClient();
  return async (timing) => {
    const outcome = await repo.deleteAccount(timing);
    if (outcome.kind === 'sole') await qc.invalidateQueries({ queryKey: accountKey });
    return outcome;
  };
}

/** A held deletion cancelled from its gate. Cancelled, every read the gate left behind is reset, so
 *  the route that asked reads them again under the session it already has. */
export function useCancelDeletion(): () => Promise<'cancelled' | 'failed'> {
  const qc = useQueryClient();
  return async () => {
    const outcome = await repo.cancelDeletion();
    if (outcome === 'cancelled') await qc.resetQueries();
    return outcome;
  };
}

export const archiveDiagnosisKey = ['admin', 'archive', 'diagnosis'] as const;

// THE PANEL NAMES ITS FAILURES (*Not found and failures*, the archive panel's exception): the
// route's own error key, or the HTTP status where the route has none. A 403 is the router's
// not-found, which no other role may tell apart from a missing route.
export type ReadFailure<K extends string = ArchiveReadKey> =
  | { kind: 'refused' }
  | { kind: 'key'; key: K }
  | { kind: 'status'; status: number }
  | { kind: 'offline' };

const READ_KEYS = ['capture_failed', 'capture_timeout'] as const;
type ArchiveReadKey = (typeof READ_KEYS)[number];
/** The keys the users list names on a failed read (`RESPONSES` in `infra/src/admin-users.ts`). */
const USERS_READ_KEYS = ['invalid_request', 'internal'] as const;
export type UsersReadKey = (typeof USERS_READ_KEYS)[number];

function failureOf<K extends string>(error: Error, keys: readonly K[]): ReadFailure<K> {
  if (!(error instanceof ApiError)) return { kind: 'offline' };
  const reply = error.reply;
  switch (reply.kind) {
    case 'answer':
      return { kind: 'refused' };
    case 'unauthorized':
      return { kind: 'status', status: 401 };
    case 'throttled':
      return { kind: 'status', status: 429 };
    case 'failed': {
      if (reply.status === undefined) return { kind: 'offline' };
      const key =
        typeof reply.body === 'object' && reply.body !== null && 'error' in reply.body
          ? reply.body.error
          : undefined;
      const named = keys.find((k) => k === key);
      return named === undefined
        ? { kind: 'status', status: reply.status }
        : { kind: 'key', key: named };
    }
    default:
      return { kind: 'offline' };
  }
}

/** The archive's diagnosis, read on a press only and never on arrival, focus or a timer. Kept until
 *  the account's queries are reset at sign-out (the owner's ruling), and a refresh that fails keeps
 *  the answer in hand, as TanStack's error state does. */
export function useArchiveDiagnosis() {
  const query = useQuery({
    queryKey: archiveDiagnosisKey,
    queryFn: () => repo.readArchiveDiagnosis(),
    enabled: false,
    gcTime: Infinity,
    retry: false,
    networkMode: 'always',
  });
  return {
    data: query.data,
    at: query.dataUpdatedAt,
    failure: query.error === null ? undefined : failureOf(query.error, READ_KEYS),
    fetching: query.isFetching,
    read: () => void query.refetch(),
  };
}

export const archiveOperationsKey = ['admin', 'archive', 'operations'] as const;
/** How often the log is read again while a start awaits its answer or a run is running. */
const RUN_POLL_MS = 10_000;

/** A start sent and not answered yet: the client's own row, which no server state names. */
export interface PendingStart {
  key: string;
  start: ArchiveStart;
  /** Whether the log had been read at the press, and the newest run it held then: a run listed
   *  above that one may be this start's own. */
  read: boolean;
  newest: string | undefined;
}

/** The archive's run log and the starts that feed it: read on arrival, after each start's answer,
 *  and every `RUN_POLL_MS` while a start is pending or a run running. */
export function useArchiveRuns() {
  const [pending, setPending] = useState<PendingStart[]>([]);
  // The runs starts' answers named, newest first, kept here and merged over the reads by id: a
  // read in flight answers what it read before the run was recorded, and never drops one.
  const [started, setStarted] = useState<readonly ArchiveOperation[]>([]);
  // When «Показати ще»'s read failed, so its error is told from a read again's: TanStack's own
  // flags move to whichever read is out next.
  const [moreFailedAt, setMoreFailedAt] = useState<number>();
  const query = useInfiniteQuery({
    queryKey: archiveOperationsKey,
    queryFn: ({ pageParam }) => repo.readArchiveOperations(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next,
    retry: false,
    networkMode: 'always',
    refetchInterval: (q) =>
      pending.length > 0 ||
      mergedOf(started, q.state.data?.pages)?.some((run) => run.state === 'running')
        ? RUN_POLL_MS
        : false,
  });
  // THE ONE LIST the log shows and decides from: the runs starts' answers named, over the runs
  // listed, in the route's order.
  const merged = mergedOf(started, query.data?.pages);

  async function start(request: ArchiveStart): Promise<StartReply> {
    const entry: PendingStart = {
      key: crypto.randomUUID(),
      start: request,
      read: merged !== undefined,
      newest: merged?.[0]?.id,
    };
    setPending((all) => [entry, ...all]);
    const reply = await repo.startArchiveOperation(request);
    if (reply.kind === 'started') setStarted((all) => [reply.operation, ...all]);
    setPending((all) => all.filter((e) => e !== entry));
    // Not over a «Показати ще» in flight, which would be dropped; the poll reads the log next.
    void query.refetch({ cancelRefetch: false });
    return reply;
  }

  // A run listed above the newest one a pending start saw is held back while it awaits its
  // answer, since it may be that start's own; one a start's answer has named is not.
  const named = new Set(started.map((run) => run.id));
  const runs = merged?.filter(
    (run, i) => named.has(run.id) || !pending.some((e) => isAbove(merged, i, e)),
  );
  const failed = query.error !== null;
  const moreFailed = failed && moreFailedAt === query.errorUpdatedAt;
  return {
    pending,
    runs,
    failure: failed ? failureOf(query.error, READ_KEYS) : undefined,
    /** A read again failed with rows in hand: the stale line over them, and when. */
    stale: failed && merged !== undefined && !moreFailed,
    failedAt: query.errorUpdatedAt,
    /** «Показати ще»'s own read failed; the rows in hand are as they were. */
    moreFailed,
    loading: query.isPending && query.isFetching,
    more: query.hasNextPage
      ? () =>
          void query
            .fetchNextPage()
            .then((r) => setMoreFailedAt(r.isFetchNextPageError ? r.errorUpdatedAt : undefined))
      : undefined,
    loadingMore: query.isFetchingNextPage,
    read: () => void query.refetch(),
    start,
  };
}

const adminUsersKey = ['admin', 'users'] as const;
const usersListKey = (status: UserStatus) => [...adminUsersKey, 'list', status] as const;
const pendingCountKey = [...adminUsersKey, 'count'] as const;
/** The count's one page: no route counts the applications, so a full page reads «99+». */
export const COUNT_PAGE = 100;

/** How many applications wait, read as one page of `COUNT_PAGE` once for the shell and again after
 *  every ruling; a read that fails keeps the last count. */
export function usePendingCount(enabled: boolean): number | undefined {
  return useQuery({
    queryKey: pendingCountKey,
    queryFn: async () => (await repo.readAdminUsers('pending', { limit: COUNT_PAGE })).users.length,
    enabled,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
    networkMode: 'always',
  }).data;
}

/** One filter's list, oldest first, paged by «Показати ще», as the run log's is. */
export function useAdminUsers(status: UserStatus) {
  // When «Показати ще»'s read failed, so its error is told from a read again's.
  const [moreFailedAt, setMoreFailedAt] = useState<number>();
  const query = useInfiniteQuery({
    queryKey: usersListKey(status),
    queryFn: ({ pageParam }) => repo.readAdminUsers(status, { cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next,
    refetchOnWindowFocus: false,
    retry: false,
    networkMode: 'always',
  });
  const rows = query.data?.pages.flatMap((page) => page.users);
  const failed = query.error !== null;
  const moreFailed = failed && moreFailedAt === query.errorUpdatedAt;
  return {
    rows,
    failure: failed ? failureOf(query.error, USERS_READ_KEYS) : undefined,
    /** A read again failed with rows in hand: the stale line over them, and when. */
    stale: failed && rows !== undefined && !moreFailed,
    failedAt: query.errorUpdatedAt,
    moreFailed,
    loading: query.isPending && query.isFetching,
    more: query.hasNextPage
      ? () =>
          void query
            .fetchNextPage()
            .then((r) => setMoreFailedAt(r.isFetchNextPageError ? r.errorUpdatedAt : undefined))
      : undefined,
    loadingMore: query.isFetchingNextPage,
    read: () => void query.refetch(),
  };
}

/** A ruling, then every list read again from its first page, since approve rekeys the row the
 *  cursor walks by (`infra/src/admin-users.ts`); a ruled row leaves at once, so it cannot be ruled
 *  on twice while the read is out. */
export function useRuleOnUser(): (ruling: Ruling, id: string) => Promise<RulingReply> {
  const client = useQueryClient();
  return async (ruling, id) => {
    const reply = await repo.ruleOnUser(ruling, id);
    if (reply.kind === 'gate') return reply;
    const ruled = (page: AdminUsersPage) =>
      reply.kind === 'done' ? { ...page, users: page.users.filter((u) => u.id !== id) } : page;
    for (const status of ['pending', 'active', 'rejected'] as const) {
      client.setQueryData<InfiniteData<AdminUsersPage, string | undefined>>(
        usersListKey(status),
        (data) =>
          data && {
            pages: data.pages.slice(0, 1).map(ruled),
            pageParams: data.pageParams.slice(0, 1),
          },
      );
    }
    void client.invalidateQueries({ queryKey: adminUsersKey });
    return reply;
  };
}

/** The runs listed, and over them the started runs no read lists yet, in the route's order. One
 *  the reads have moved past, listing after the oldest run listed, is let go. */
function mergedOf(
  started: readonly ArchiveOperation[],
  pages: ArchiveOperationsPage[] | undefined,
): ArchiveOperation[] | undefined {
  const rows = pages?.flatMap((page) => page.operations);
  const ids = new Set(rows?.map((run) => run.id));
  const oldest = rows?.at(-1);
  const unlisted = started.filter(
    (run) => !ids.has(run.id) && (oldest === undefined || !listsBefore(oldest, run)),
  );
  if (rows === undefined && unlisted.length === 0) return undefined;
  return [...unlisted, ...(rows ?? [])].sort((a, b) => (listsBefore(a, b) ? -1 : 1));
}

/** Whether `a` lists before `b`, as the route orders and pages its runs: `started_at DESC, id DESC`. */
const listsBefore = (a: ArchiveOperation, b: ArchiveOperation) =>
  a.startedAt > b.startedAt || (a.startedAt === b.startedAt && a.id > b.id);

/** Whether the `i`th run listed sits above the newest run `entry` saw at its press: all of them
 *  when the log it saw was empty, none when it had not been read. */
function isAbove(listed: ArchiveOperation[], i: number, entry: PendingStart): boolean {
  if (!entry.read) return false;
  if (entry.newest === undefined) return true;
  return i < listed.findIndex((run) => run.id === entry.newest);
}

/** What was recorded on `date`, and each position's value before it. The view carries the caller's day, so that day costs
 *  no read; another is read on its own, and is an empty day, and `pending`, until it lands, never
 *  the last one picked. */
export function useDayQuotes(date: string, today: DayQuotes): { day: DayQuotes; pending: boolean } {
  const carried = date === today.date;
  const allowed = useViewAllowed();
  const { data, error } = useQuery({ ...dayQuery(date), enabled: allowed && !carried });
  if (!carried) throwFailedFirstRead(data, error);
  const empty = useMemo(() => emptyDay(date), [date]);
  return { day: carried ? today : (data ?? empty), pending: !carried && data === undefined };
}

/** Today's archived quotes of the linked refs: read when the quotes screen opens with a linked
 *  asset, and again on every `read`, which sends the validator held and answers undefined when it
 *  fails — the held answer stays in `data`. A failed read throws nothing: the press reports it. */
export function useArchiveQuotes(linked: boolean): {
  data: QuotesData | undefined;
  isFetching: boolean;
  read: () => Promise<QuotesData | undefined>;
} {
  const allowed = useViewAllowed();
  const { data, isFetching, refetch } = useQuery({ ...quotesQuery, enabled: allowed && linked });
  const read = useCallback(async () => {
    const result = await refetch();
    return result.isError ? undefined : result.data;
  }, [refetch]);
  return { data, isFetching, read };
}

/** The device's copy of the account's settings sends its changes while the portfolio shell is
 *  mounted, or a legal document (`/privacy`, `/terms`) while signed in: the other pages have no
 *  account to send to. */
export function useSettingsCopy(sending = true): void {
  useEffect(() => (sending ? settingsCopy.start() : undefined), [sending]);
}

/** The view is cut at the caller's day, so a new day is a new view: read again when the clock finds
 *  one. Mounted once, where the shell is. */
export function useViewDayRollover(): void {
  const qc = useQueryClient();
  const today = useToday();
  const seen = useRef(today);
  useEffect(() => {
    if (seen.current === today) return;
    seen.current = today;
    void qc.invalidateQueries({ queryKey: viewKey });
  }, [today, qc]);
}

// THE WRITES. Each settles only once the view it may have changed has been read again, so a control
// that waits on its write is never idle beside the figure it had not changed yet. A write refused
// for a stale tag changed nothing, and says so once, whichever tab or control it came from.
/** What a write moves: the view, which its control waits for, and the counts the profile's read
 *  carries, which it does not. */
const refreshWritten = (qc: QueryClient) => {
  void qc.invalidateQueries({ queryKey: accountKey });
  return qc.invalidateQueries({ queryKey: viewKey });
};
const STALE_TOAST = 'stale-write';

/** What a control tells of a write that failed. A write refused for a stale tag has been told by
 *  `useWrite` already, once, and is not told again beside it. */
export function toastWriteFailure(error: unknown, message: string): void {
  if (error instanceof ApiError && error.stale) return;
  toast.error(message);
}

/** `saved` runs on the mutation, not the observer, so it runs after its screen has unmounted too. */
function useWrite<V, R>(
  write: (variables: V) => Promise<R>,
  { mutationKey, saved }: { mutationKey?: readonly unknown[]; saved?: (variables: V) => void } = {},
) {
  const qc = useQueryClient();
  const t = useT();
  return useMutation({
    mutationKey,
    mutationFn: write,
    onSuccess: (_, variables) => saved?.(variables),
    onError: (error) => {
      if (error instanceof ApiError && error.stale) {
        toast.error(t.sync.staleWrite, { id: STALE_TOAST, ...UNPATCHED_TOAST });
      }
    },
    onSettled: () => refreshWritten(qc),
  });
}

/** A saved day is what the draft's day now records, for the account's forget to compare against. */
function savedDraft({ date, quotes }: { date: string; quotes: Record<string, number> }): void {
  const draft = useDraft.getState();
  if (draft.date === date) draft.setBaseline({ recorded: quotes, ids: draft.baseline.ids });
}

export function useSaveSnapshot() {
  return useWrite(
    ({
      date,
      quotes,
      stored,
    }: {
      date: string;
      quotes: Record<string, number>;
      stored: Record<string, number>;
    }) => repo.saveSnapshot(date, quotes, stored),
    { mutationKey: DRAFT_SAVE_KEY, saved: savedDraft },
  );
}

export function useRecordTransaction() {
  return useWrite(({ tx, newAsset }: { tx: Transaction; newAsset?: Asset }) =>
    repo.recordTransaction(tx, newAsset),
  );
}

/** A due coupon's payout, its reinvest and the roll of the asset's pointer in one request. */
export function useRecordCoupon() {
  return useWrite(
    ({
      payout,
      reinvest,
      nextCoupon,
    }: {
      payout: Transaction;
      reinvest?: Transaction;
      nextCoupon?: string;
    }) => repo.recordCoupon(payout, reinvest, nextCoupon),
  );
}

// Standalone create (/portfolio "Add asset") —
// the TransactionPanel quick-create keeps the atomic recordTransaction path.
export function useAddAsset() {
  return useWrite((asset: Asset) => repo.addAsset(asset));
}

export function useUpdateAsset() {
  return useWrite(({ id, patch }: { id: string; patch: Partial<Asset> }) =>
    repo.updateAsset(id, patch),
  );
}

/** Every changed target in one request, so the save lands whole or not at all. */
export function useSaveTargets() {
  return useWrite((targets: readonly { id: string; targetPct: number }[]) =>
    repo.saveTargets(targets),
  );
}

export function useDeleteAsset() {
  return useWrite((id: string) => repo.deleteAsset(id));
}

export function useUpdateTransaction() {
  return useWrite(({ id, patch }: { id: string; patch: Partial<Transaction> }) =>
    repo.updateTransaction(id, patch),
  );
}

export function useDeleteTransaction() {
  return useWrite(({ id, reopen }: { id: string; reopen?: CouponReopen }) =>
    repo.deleteTransaction(id, reopen),
  );
}

export function useDeleteSnapshot() {
  return useWrite((date: string) => repo.deleteSnapshot(date));
}

// One-shot read of the dataset as the API holds it (backup download, CSV, import's diff) — a
// mutation, not a query: the export must reflect the dataset at click time, never a cached result.
// Nothing to invalidate.
export function useExportState() {
  return useMutation({ mutationFn: () => repo.exportState() });
}

// Whole-dataset replace (import) under the tag of the export the person confirmed against. It
// answers `conflict` when another write overtook that tag, for the dialog to show the new difference.
export function useReplaceAll() {
  return useWrite(({ etag, plan }: { etag: string; plan: StagedImport }) =>
    repo.replaceAll(etag, plan),
  );
}

export function useClearAll() {
  return useWrite<void, void>(() => repo.clearAll());
}
