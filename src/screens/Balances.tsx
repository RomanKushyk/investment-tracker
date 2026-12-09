import { Wallet } from 'lucide-react';

import { ScreenLegalLine } from '../app/LegalLine';
import { BalancesArea } from '../components/charts/BalancesArea';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Fact, RecordCard, RecordList } from '../components/ui/RecordCard';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { pageHasNotHeldQuote } from '@quirenote/core/view/balances';
import { useEnterOnArrival } from '../app/screen-entry';
import { HeldBox } from '../app/ScreenEntry';
import { useHold } from '../hooks/loading';
import { balancesQuery, useBalancesPages, useView } from '../hooks/queries';
import { selectBalances } from '../hooks/slices';
import { useFormat } from '../hooks/useFormat';
import { useT } from '../i18n/useT';
import { TableBox } from '../components/ui/TableBox';
import { TABLE, TD, TH, THEAD, TH_NUM, TR } from '../components/ui/table-anatomy';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { useNearEnd } from '../hooks/useNearEnd';
import { BalancesMoreRecord, BalancesMoreRows, BalancesTablePlaceholder } from './placeholders';

// One source for the glyph: the cell that wears it and the legend that explains it must never disagree.
const NOT_HELD_MARK = '*';

export function Balances() {
  const f = useFormat();
  const t = useT();
  const desktop = useIsDesktop();
  const { chart: chartData, earliest, assets } = useView(selectBalances);

  // The table is one row per snapshot, read a page at a time, the next as the reader nears the end
  // (#189, #743).
  const { body, loadingMore, more } = useBalancesPages();
  // The table is a read of its own: its rows are held once the read has been out for a while, and
  // until then the same box is laid out unseen, so nothing moves when they are drawn.
  const held = useHold(body === undefined, [balancesQuery.queryKey]);
  const waiting = held || body === undefined;
  const table = useEnterOnArrival(waiting);
  const rows = body?.rows ?? [];
  const nearEnd = useNearEnd(more, rows.length);
  // A page not read yet states no emptiness and no count: those are for a page that was read.
  const empty = body !== undefined && rows.length === 0;
  // The cells line up with the assets the page names, so the heads are named from that list.
  const columns = (body?.assets ?? []).map((id) => ({
    id,
    name: assets.find((a) => a.id === id)?.name ?? id,
  }));
  // Derived once for both forms: the footnote has to know whether this page holds
  // a marked cell before either form has drawn one.
  const hasNotHeldQuote = pageHasNotHeldQuote(rows);

  // A polite live region: a page that lands is announced as the count it changes, never row by row.
  const count = (
    <div className="text-small text-muted">
      <span role="status">
        {body &&
          t.analytics.prose.showingSnapshots(
            rows.length,
            body.total,
            earliest ? f.date(earliest) : '—',
          )}
      </span>
    </div>
  );

  const note = hasNotHeldQuote && (
    <div className="text-small text-muted">
      {NOT_HELD_MARK} {t.analytics.balances.notHeldQuote}
    </div>
  );

  return (
    <div>
      <ScreenHeader title={t.screen.balances.title} subtitle={t.screen.balances.subtitle} />

      <Card radius={24} className="mb-3.5 p-[22px] max-md:mb-4">
        {chartData.length === 0 ? (
          <EmptyState message={t.analytics.empty.chart} icon={Wallet} height={260} />
        ) : (
          <BalancesArea data={chartData} />
        )}
      </Card>

      {/* Below md the rows load as the window nears their end, so the line stands above them
          (mobile-bar-and-sheet.md § Wave 39, M3); from md up they scroll in their own box. */}
      {!desktop && <ScreenLegalLine className="mb-4" />}

      {/* ONE MECHANISM FOR ONE DECISION: `max-md:hidden` + `md:hidden` still built the
          min-width table on a phone, mounted a `ScrollArea` for it and ran the row
          derivation twice. `useIsDesktop` mounts one branch and only one. */}
      {waiting ? (
        <HeldBox drawn={held}>
          <BalancesTablePlaceholder
            desktop={desktop}
            headers={[
              t.analytics.snapshot,
              ...assets.map((a) => a.name),
              t.analytics.cash,
              t.analytics.totalUah,
            ]}
          />
        </HeldBox>
      ) : desktop ? (
        <Card ref={table} radius={24} className="px-[22px] py-2.5">
          {/* The table scrolls in a box of its own, so its header can stick (*Scrolling*). Card
              sets no overflow: a rounded card clipping its own content is where the square
              platform track came from. */}
          <TableBox>
            <table
              aria-busy={loadingMore || undefined}
              className={`${TABLE} min-w-[640px] text-table`}
            >
              <thead className={THEAD}>
                <tr>
                  <th scope="col" className={TH}>
                    {t.analytics.snapshot}
                  </th>
                  {columns.map((c) => (
                    <th key={c.id} scope="col" className={TH_NUM}>
                      {c.name}
                    </th>
                  ))}
                  <th scope="col" className={TH_NUM}>
                    {t.analytics.cash}
                  </th>
                  <th scope="col" className={TH_NUM}>
                    {t.analytics.totalUah}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.date} className={TR}>
                    <td className={`${TD} font-semibold whitespace-nowrap`}>{f.date(row.date)}</td>
                    {row.cells.map((cell, i) => (
                      <td
                        key={columns[i].id}
                        className={`${TD} text-right`}
                        title={
                          cell.status === 'value' && cell.notHeld
                            ? t.analytics.balances.notHeldQuote
                            : undefined
                        }
                      >
                        {cell.status === 'value' && f.num(cell.amount)}
                        {cell.status === 'pending' && (
                          <span className="text-faint">{t.analytics.balances.pending}</span>
                        )}
                        {cell.status === 'none' && '—'}
                        {/* A FIXED SLOT, not an appended glyph: the column is right-aligned, so hanging
                            the mark off the digits would push a marked row out of line. Every cell gets
                            the slot or none does. */}
                        {hasNotHeldQuote && (
                          <span className="inline-block w-2 text-left text-muted">
                            {cell.status === 'value' && cell.notHeld ? NOT_HELD_MARK : ''}
                          </span>
                        )}
                      </td>
                    ))}
                    <td className={`${TD} text-right`}>{f.num(row.cash)}</td>
                    <td className={`${TD} text-right font-bold`}>
                      {row.total === null ? (
                        <span className="text-faint">—</span>
                      ) : (
                        f.num(row.total)
                      )}
                    </td>
                  </tr>
                ))}
                {loadingMore && <BalancesMoreRows columns={columns.length + 3} />}
              </tbody>
            </table>
            <div ref={nearEnd} aria-hidden="true" className="h-px" />
          </TableBox>
          {/* Under the box, not in a row: a cell spans the table's min-width, so it would centre
              off the visible box and take the rows' hover band. */}
          {empty && <EmptyState message={t.analytics.empty.table} icon={Wallet} height={104} />}

          {note && <div className="mt-2.5">{note}</div>}
          <div className="mt-2.5">{count}</div>
        </Card>
      ) : (
        /* THIS IS THE SCREEN THE CARD FORM EXISTS FOR. Balances is `3 + N assets`
         columns, so its width GROWS with the portfolio and a fixed horizontal scroll is
         a different number next year. One `dt` per asset makes the record grow in
         HEIGHT instead, which the page already scrolls. */
        <div ref={table} aria-busy={loadingMore || undefined} className="flex flex-col gap-2.5">
          {empty && (
            <Card radius={24} className="p-[22px]">
              <EmptyState message={t.analytics.empty.table} icon={Wallet} height={104} />
            </Card>
          )}
          <RecordList>
            {rows.map((row, i) => (
              <RecordCard
                key={row.date}
                index={i}
                title={<span className="font-mono">{f.date(row.date)}</span>}
              >
                {row.cells.map((cell, ci) => (
                  <Fact key={columns[ci].id} label={columns[ci].name}>
                    {/* The same mark in both shells, and it names itself — a glyph with nothing in
                      the accessible tree behind it is not a message. */}
                    {cell.status === 'value' && (
                      <span title={cell.notHeld ? t.analytics.balances.notHeldQuote : undefined}>
                        {f.num(cell.amount)}
                        {cell.notHeld && (
                          <span className="font-normal text-muted">{NOT_HELD_MARK}</span>
                        )}
                      </span>
                    )}
                    {/* A partial row keeps its treatment exactly: the total stays `—` rather than a
                      number that would read as complete. */}
                    {cell.status === 'pending' && (
                      <span className="font-normal text-faint">{t.analytics.balances.pending}</span>
                    )}
                    {cell.status === 'none' && '—'}
                  </Fact>
                ))}
                <Fact label={t.analytics.cash}>{f.num(row.cash)}</Fact>
                <Fact label={t.analytics.totalUah}>
                  {row.total === null ? (
                    <span className="font-normal text-faint">—</span>
                  ) : (
                    f.num(row.total)
                  )}
                </Fact>
              </RecordCard>
            ))}
            {loadingMore && <BalancesMoreRecord />}
          </RecordList>
          {/* Takes no room of its own: the gap above it is given back, and its 1 px below. */}
          <div ref={nearEnd} aria-hidden="true" className="-mt-2.5 -mb-px h-px" />
          {note && <div className="px-1">{note}</div>}
          <div className="px-1">{count}</div>
        </div>
      )}
      {desktop && <ScreenLegalLine />}
    </div>
  );
}
