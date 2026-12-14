import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  History,
  Inbox,
  PackagePlus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import { ANALYTICS_PALETTE } from '../../utils/analytics';
import { formatINR } from '../../utils/transactions';

const PAGE_SIZE = 10;

const fmtNum = (v) => Number(v || 0).toLocaleString('en-IN');

const STATUS_STYLE = {
  ok: { bg: ANALYTICS_PALETTE.emeraldSoft, color: '#047857' },
  low: { bg: ANALYTICS_PALETTE.goldSoft, color: '#92400E' },
  out: { bg: '#FEF2F2', color: '#DC2626' },
};

const COLUMNS = [
  { key: 'name', labelKey: 'colProduct', sortable: true, align: 'left' },
  { key: 'category', labelKey: 'colCategory', sortable: true, align: 'left' },
  { key: 'brand', labelKey: 'colBrand', sortable: true, align: 'left' },
  { key: 'stockQuantity', labelKey: 'colStock', sortable: true, align: 'right' },
  { key: 'minStockLevel', labelKey: 'colMin', sortable: true, align: 'right' },
  { key: 'stockValue', labelKey: 'colValue', sortable: true, align: 'right' },
  { key: 'soldQuantity', labelKey: 'colSold', sortable: true, align: 'right' },
  { key: 'expiryDate', labelKey: 'colExpiry', sortable: true, align: 'left' },
  { key: 'status', labelKey: 'colStatus', sortable: false, align: 'left' },
  { key: 'actions', labelKey: 'colActions', sortable: false, align: 'right' },
];

const fmtDate = (value) => {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return '—';
  }
};

export default function ProductStockTable({ products = [], loading, error, onRetry, onAction }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [sortKey, setSortKey] = useState('name');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);

  const categories = useMemo(
    () => [...new Set(products.map((p) => p.category).filter(Boolean))].sort(),
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category && p.category !== category) return false;
      if (status && p.status !== status) return false;
      if (!q) return true;
      const haystack = `${p.name || ''} ${p.category || ''} ${p.brand || ''} ${p.supplier || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [products, search, category, status]);

  const sorted = useMemo(() => {
    const rows = [...filtered];
    const dir = sortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (sortKey === 'expiryDate') {
        const at = av ? new Date(av).getTime() : Infinity;
        const bt = bv ? new Date(bv).getTime() : Infinity;
        return (at - bt) * dir;
      }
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
      setSortDir(key === 'name' || key === 'category' || key === 'brand' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const resetPage = (fn) => (value) => { fn(value); setPage(1); };

  const headerCell = 'px-3 py-3 text-[11.5px] font-semibold whitespace-nowrap';
  const bodyCell = 'px-3 py-2.5 text-[12.5px] whitespace-nowrap';

  const selectClass = 'px-3 py-2 rounded-xl border text-[12.5px] outline-none bg-white';
  const selectStyle = { borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText };

  return (
    <div className="rounded-2xl border overflow-hidden" style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}>
      {/* Header + filters */}
      <div className="flex flex-col gap-3 px-5 py-3.5 border-b" style={{ borderColor: ANALYTICS_PALETTE.line }}>
        <div>
          <h3 className="text-[15px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
            {t('inventory.tableTitle')}
          </h3>
          <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
            {t('inventory.tableSub')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: ANALYTICS_PALETTE.muted }} />
            <input
              type="search"
              value={search}
              onChange={(e) => resetPage(setSearch)(e.target.value)}
              placeholder={t('inventory.searchPlaceholder')}
              className="pl-8 pr-3 py-2 rounded-xl border text-[12.5px] outline-none w-full"
              style={selectStyle}
            />
          </div>
          <select value={category} onChange={(e) => resetPage(setCategory)(e.target.value)} className={selectClass} style={selectStyle}>
            <option value="">{t('inventory.filterCategory')}</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={status} onChange={(e) => resetPage(setStatus)(e.target.value)} className={selectClass} style={selectStyle}>
            <option value="">{t('inventory.filterStatus')}</option>
            <option value="ok">{t('inventory.statusOk')}</option>
            <option value="low">{t('inventory.statusLow')}</option>
            <option value="out">{t('inventory.statusOut')}</option>
          </select>
        </div>
      </div>

      {/* Body */}
      {error ? (
        <div className="px-5 py-12 flex flex-col items-center gap-2 text-center">
          <AlertTriangle size={24} color={ANALYTICS_PALETTE.danger} />
          <p className="text-[13px]" style={{ color: ANALYTICS_PALETTE.darkText }}>{t('inventory.errorTitle')}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="text-[12.5px] font-semibold underline" style={{ color: ANALYTICS_PALETTE.deepEmerald }}>
              {t('inventory.retry')}
            </button>
          )}
        </div>
      ) : loading ? (
        <div className="p-5 space-y-2.5">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-9 rounded-lg bg-stone-100 animate-pulse" />)}
        </div>
      ) : sorted.length === 0 ? (
        <div className="px-5 py-12 flex flex-col items-center gap-2 text-center">
          <Inbox size={24} color={ANALYTICS_PALETTE.muted} />
          <p className="text-[13px]" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.noResults')}</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr style={{ background: '#FAFAF7' }}>
                  {COLUMNS.map((col) => (
                    <th key={col.key} className={headerCell}
                      style={{ color: ANALYTICS_PALETTE.muted, textAlign: col.align, borderBottom: `1px solid ${ANALYTICS_PALETTE.line}` }}>
                      {col.sortable ? (
                        <button type="button" onClick={() => toggleSort(col.key)}
                          className="inline-flex items-center gap-1"
                          style={{ color: sortKey === col.key ? ANALYTICS_PALETTE.deepEmerald : ANALYTICS_PALETTE.muted }}>
                          {t(`inventory.${col.labelKey}`)}
                          {sortKey === col.key && (sortDir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                        </button>
                      ) : t(`inventory.${col.labelKey}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => {
                  const badge = STATUS_STYLE[row.status] || STATUS_STYLE.ok;
                  const statusLabel = row.status === 'out' ? t('inventory.statusOut') : row.status === 'low' ? t('inventory.statusLow') : t('inventory.statusOk');
                  return (
                    <tr key={row._id} style={{ borderBottom: `1px solid ${ANALYTICS_PALETTE.line}` }}>
                      <td className={bodyCell} style={{ textAlign: 'left' }}>
                        <span className="font-medium" style={{ color: ANALYTICS_PALETTE.darkText }}>{row.name}</span>
                        {row.allowNegativeStock && (
                          <span className="ml-2 px-1.5 py-0.5 rounded-md text-[10px] font-semibold" style={{ background: '#EFF6FF', color: '#1D4ED8' }}>
                            –ve ok
                          </span>
                        )}
                      </td>
                      <td className={bodyCell} style={{ color: ANALYTICS_PALETTE.muted }}>{row.category || '—'}</td>
                      <td className={bodyCell} style={{ color: ANALYTICS_PALETTE.muted }}>{row.brand || '—'}</td>
                      <td className={bodyCell} style={{ textAlign: 'right', fontWeight: 600, color: ANALYTICS_PALETTE.darkText }}>
                        {fmtNum(row.stockQuantity)}{row.unit ? <span style={{ color: ANALYTICS_PALETTE.muted }}> {row.unit}</span> : null}
                      </td>
                      <td className={bodyCell} style={{ textAlign: 'right', color: ANALYTICS_PALETTE.muted }}>{fmtNum(row.minStockLevel)}</td>
                      <td className={bodyCell} style={{ textAlign: 'right', color: ANALYTICS_PALETTE.darkText }}>
                        {row.hasCost ? formatINR(row.stockValue) : '—'}
                      </td>
                      <td className={bodyCell} style={{ textAlign: 'right', color: ANALYTICS_PALETTE.muted }}>{fmtNum(row.soldQuantity)}</td>
                      <td className={bodyCell} style={{ color: ANALYTICS_PALETTE.muted }}>{fmtDate(row.expiryDate)}</td>
                      <td className={bodyCell} style={{ textAlign: 'left' }}>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold"
                          style={{ background: badge.bg, color: badge.color }}>
                          {statusLabel}
                        </span>
                      </td>
                      <td className={bodyCell} style={{ textAlign: 'right' }}>
                        <div className="inline-flex items-center gap-1">
                          <button type="button" title={t('inventory.actionAdd')} onClick={() => onAction('add', row)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center"
                            style={{ background: ANALYTICS_PALETTE.emeraldSoft, color: '#047857' }}>
                            <PackagePlus size={14} />
                          </button>
                          <button type="button" title={t('inventory.actionAdjust')} onClick={() => onAction('adjust', row)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center"
                            style={{ background: ANALYTICS_PALETTE.goldSoft, color: '#92400E' }}>
                            <SlidersHorizontal size={14} />
                          </button>
                          <button type="button" title={t('inventory.actionHistory')} onClick={() => onAction('history', row)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center"
                            style={{ background: '#F5F5F3', color: '#57534E' }}>
                            <History size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t" style={{ borderColor: ANALYTICS_PALETTE.line }}>
            <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
              {t('inventory.showingCount', { from: start + 1, to: Math.min(start + PAGE_SIZE, sorted.length), count: sorted.length })}
            </p>
            <div className="flex items-center gap-2">
              <button type="button" disabled={currentPage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[12px] font-semibold disabled:opacity-40"
                style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText }}>
                <ChevronLeft size={13} /> {t('inventory.pagePrev')}
              </button>
              <span className="text-[12px] font-medium" style={{ color: ANALYTICS_PALETTE.muted }}>
                {t('inventory.pageInfo', { page: currentPage, total: totalPages })}
              </span>
              <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[12px] font-semibold disabled:opacity-40"
                style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText }}>
                {t('inventory.pageNext')} <ChevronRight size={13} />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
