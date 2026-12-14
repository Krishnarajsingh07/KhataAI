import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import { formatINR } from '../../utils/transactions';
import { ANALYTICS_PALETTE, formatPercent } from '../../utils/analytics';

const PAGE_SIZE = 10;

const COLUMNS = [
  { key: 'name', labelKey: 'equipmentAnalytics.colEquipment', sortable: true, align: 'left' },
  { key: 'bookings', labelKey: 'equipmentAnalytics.colBookings', sortable: true, align: 'right' },
  { key: 'completedJobs', labelKey: 'equipmentAnalytics.colJobs', sortable: true, align: 'right' },
  { key: 'operatingHours', labelKey: 'equipmentAnalytics.colHours', sortable: true, align: 'right' },
  { key: 'operatingDays', labelKey: 'equipmentAnalytics.colDays', sortable: true, align: 'right' },
  { key: 'rentalRevenue', labelKey: 'equipmentAnalytics.colRevenue', sortable: true, align: 'right' },
  { key: 'averageRevenuePerJob', labelKey: 'equipmentAnalytics.colAvgJob', sortable: true, align: 'right' },
  { key: 'utilizationPct', labelKey: 'equipmentAnalytics.colUtilization', sortable: true, align: 'right' },
  { key: 'growth', labelKey: 'equipmentAnalytics.colGrowth', sortable: false, align: 'right' },
  { key: 'lastUsed', labelKey: 'equipmentAnalytics.colLastUsed', sortable: false, align: 'right' },
];

const num = (value) => Number(value || 0).toLocaleString('en-IN');

const formatDate = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-IN');
};

function GrowthCell({ growth }) {
  if (!growth || !growth.available) {
    return <span style={{ color: ANALYTICS_PALETTE.muted }}>—</span>;
  }
  const up = growth.changePct > 0;
  const flat = growth.changePct === 0;
  const color = flat ? ANALYTICS_PALETTE.muted : up ? '#047857' : '#DC2626';
  return (
    <span className="inline-flex items-center gap-1 font-semibold" style={{ color }}>
      {!flat && (up ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
      {formatPercent(growth.changePct)}
    </span>
  );
}

export default function EquipmentPerformanceTable({ equipment = [], loading, error, onRetry }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('rentalRevenue');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return equipment;
    return equipment.filter((e) =>
      `${e.name || ''} ${e.category || ''} ${e.brand || ''}`.toLowerCase().includes(q)
    );
  }, [equipment, search]);

  const sorted = useMemo(() => {
    const rows = [...filtered];
    const dir = sortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'string' || typeof bv === 'string') {
        return String(av || '').localeCompare(String(bv || '')) * dir;
      }
      return ((Number(av) || 0) - (Number(bv) || 0)) * dir;
    });
    return rows;
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageRows = sorted.slice(start, start + PAGE_SIZE);

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const headerCell = 'px-3 py-3 text-[11.5px] font-semibold whitespace-nowrap';
  const bodyCell = 'px-3 py-2.5 text-[12.5px] whitespace-nowrap';

  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}
    >
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b"
        style={{ borderColor: ANALYTICS_PALETTE.line }}
      >
        <div>
          <h3 className="text-[15px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
            {t('equipmentAnalytics.tableTitle')}
          </h3>
          <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
            {t('equipmentAnalytics.tableSub')}
          </p>
        </div>
        <div className="relative">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: ANALYTICS_PALETTE.muted }}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t('equipmentAnalytics.searchPlaceholder')}
            className="pl-8 pr-3 py-2 rounded-xl border text-[12.5px] outline-none w-full sm:w-72"
            style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText }}
          />
        </div>
      </div>

      {/* Body */}
      {error ? (
        <div className="px-5 py-12 flex flex-col items-center gap-2 text-center">
          <AlertTriangle size={24} color={ANALYTICS_PALETTE.danger} />
          <p className="text-[13px]" style={{ color: ANALYTICS_PALETTE.darkText }}>
            {t('equipmentAnalytics.errorTitle')}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="text-[12.5px] font-semibold underline"
              style={{ color: ANALYTICS_PALETTE.deepEmerald }}
            >
              {t('equipmentAnalytics.retry')}
            </button>
          )}
        </div>
      ) : loading ? (
        <div className="p-5 space-y-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-9 rounded-lg bg-stone-100 animate-pulse" />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <div className="px-5 py-12 flex flex-col items-center gap-2 text-center">
          <Inbox size={24} color={ANALYTICS_PALETTE.muted} />
          <p className="text-[13px]" style={{ color: ANALYTICS_PALETTE.muted }}>
            {t('equipmentAnalytics.noResults')}
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr style={{ background: '#FAFAF7' }}>
                  {COLUMNS.map((col) => (
                    <th
                      key={col.key}
                      className={headerCell}
                      style={{
                        color: ANALYTICS_PALETTE.muted,
                        textAlign: col.align,
                        borderBottom: `1px solid ${ANALYTICS_PALETTE.line}`,
                      }}
                    >
                      {col.sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(col.key)}
                          className="inline-flex items-center gap-1"
                          style={{
                            color:
                              sortKey === col.key ? ANALYTICS_PALETTE.deepEmerald : ANALYTICS_PALETTE.muted,
                          }}
                        >
                          {t(col.labelKey)}
                          {sortKey === col.key &&
                            (sortDir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                        </button>
                      ) : (
                        t(col.labelKey)
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row._id} style={{ borderBottom: `1px solid ${ANALYTICS_PALETTE.line}` }}>
                    <td className={bodyCell} style={{ textAlign: 'left' }}>
                      <span className="font-medium" style={{ color: ANALYTICS_PALETTE.darkText }}>
                        {row.name}
                      </span>
                      {row.idle && (
                        <span
                          className="ml-2 px-1.5 py-0.5 rounded-md text-[10px] font-semibold"
                          style={{ background: '#FEF3C7', color: '#92400E' }}
                        >
                          {t('equipmentAnalytics.kpiIdle')}
                        </span>
                      )}
                    </td>
                    <td className={bodyCell} style={{ textAlign: 'right', color: ANALYTICS_PALETTE.darkText }}>
                      {num(row.bookings)}
                    </td>
                    <td className={bodyCell} style={{ textAlign: 'right', color: ANALYTICS_PALETTE.darkText }}>
                      {num(row.completedJobs)}
                    </td>
                    <td className={bodyCell} style={{ textAlign: 'right', color: ANALYTICS_PALETTE.darkText }}>
                      {row.operatingHours > 0 ? num(row.operatingHours) : '—'}
                    </td>
                    <td className={bodyCell} style={{ textAlign: 'right', color: ANALYTICS_PALETTE.darkText }}>
                      {row.operatingDays > 0 ? num(row.operatingDays) : '—'}
                    </td>
                    <td
                      className={bodyCell}
                      style={{ textAlign: 'right', fontWeight: 600, color: ANALYTICS_PALETTE.darkText }}
                    >
                      {formatINR(row.rentalRevenue)}
                    </td>
                    <td className={bodyCell} style={{ textAlign: 'right', color: ANALYTICS_PALETTE.darkText }}>
                      {row.completedJobs > 0 ? formatINR(row.averageRevenuePerJob) : '—'}
                    </td>
                    <td className={bodyCell} style={{ textAlign: 'right', color: ANALYTICS_PALETTE.darkText }}>
                      {row.utilizationPct > 0 ? formatPercent(row.utilizationPct) : '—'}
                    </td>
                    <td className={bodyCell} style={{ textAlign: 'right' }}>
                      <GrowthCell growth={row.growth} />
                    </td>
                    <td className={bodyCell} style={{ textAlign: 'right', color: ANALYTICS_PALETTE.muted }}>
                      {formatDate(row.lastUsed) || t('equipmentAnalytics.neverUsed')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div
            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t"
            style={{ borderColor: ANALYTICS_PALETTE.line }}
          >
            <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
              {t('equipmentAnalytics.showingCount', {
                from: start + 1,
                to: Math.min(start + PAGE_SIZE, sorted.length),
                count: sorted.length,
              })}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[12px] font-semibold disabled:opacity-40"
                style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText }}
              >
                <ChevronLeft size={13} /> {t('equipmentAnalytics.pagePrev')}
              </button>
              <span className="text-[12px] font-medium" style={{ color: ANALYTICS_PALETTE.muted }}>
                {t('equipmentAnalytics.pageInfo', { page: currentPage, total: totalPages })}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[12px] font-semibold disabled:opacity-40"
                style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText }}
              >
                {t('equipmentAnalytics.pageNext')} <ChevronRight size={13} />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
