import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Inbox, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import inventoryService from '../../services/inventoryService';
import { ANALYTICS_PALETTE } from '../../utils/analytics';
import { formatINR } from '../../utils/transactions';

const TYPE_LABEL = {
  opening: 'movementTypeOpening',
  purchase: 'movementTypePurchase',
  sale: 'movementTypeSale',
  adjustment: 'movementTypeAdjustment',
  return_in: 'movementTypeReturnIn',
  return_out: 'movementTypeReturnOut',
  bill_cancel: 'movementTypeBillCancel',
  bill_delete: 'movementTypeBillDelete',
};

const fmtNum = (v) => Number(v || 0).toLocaleString('en-IN');

const fmtDate = (value) => {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return '—';
  }
};

export default function StockHistoryDrawer({ product, onClose }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [fetched, setFetched] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    inventoryService
      .getProductHistory(product._id, { page, limit: 20 })
      .then((res) => {
        if (cancelled) return;
        setData(res.data);
        setError(false);
      })
      .catch(() => { if (!cancelled) setError(true); })
      .finally(() => { if (!cancelled) setFetched(true); });
    return () => { cancelled = true; };
  }, [product._id, page]);

  const summary = data?.summary;
  const movements = data?.movements || [];
  const totalPages = data?.totalPages || 1;
  const current = data?.page || page;
  // Stale while the requested page differs from the loaded one.
  const loading = !fetched || !data || data.page !== page;

  const typeName = (type) => t(`inventory.${TYPE_LABEL[type] || 'movementTypeAdjustment'}`);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" style={{ background: 'rgba(0,0,0,0.4)' }} onClick={onClose}>
      <div
        className="bg-white h-full w-full max-w-xl shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-5 py-4 border-b flex-shrink-0" style={{ borderColor: ANALYTICS_PALETTE.line }}>
          <div className="min-w-0">
            <h3 className="text-[16px] font-bold truncate" style={{ color: ANALYTICS_PALETTE.darkText }}>
              {product.name}
            </h3>
            <p className="text-[12px]" style={{ color: ANALYTICS_PALETTE.muted }}>
              {t('inventory.historyTitle')} · {t('inventory.historySub')}
            </p>
          </div>
          <button type="button" onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: '#F5F5F3', color: '#78716C' }}>
            <X size={16} />
          </button>
        </div>

        {/* Summary strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 px-5 py-3 border-b flex-shrink-0" style={{ borderColor: ANALYTICS_PALETTE.line }}>
          {[
            { label: t('inventory.historyInbound'), value: fmtNum(summary?.inbound), color: '#047857' },
            { label: t('inventory.historyOutbound'), value: fmtNum(summary?.outbound), color: '#B45309' },
            { label: t('inventory.historyPurchaseValue'), value: formatINR(summary?.purchaseValue), color: ANALYTICS_PALETTE.deepEmerald },
            { label: t('inventory.historyMovements'), value: fmtNum(summary?.movements), color: ANALYTICS_PALETTE.muted },
          ].map((s) => (
            <div key={s.label} className="rounded-xl px-3 py-2" style={{ background: '#FAFAF7' }}>
              <p className="text-[10.5px] font-medium" style={{ color: ANALYTICS_PALETTE.muted }}>{s.label}</p>
              <p className="text-[14px] font-bold" style={{ color: s.color }}>{s.value}</p>
            </div>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-5 space-y-2.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-12 rounded-xl bg-stone-100 animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="px-5 py-16 flex flex-col items-center gap-2 text-center">
              <p className="text-[13px]" style={{ color: ANALYTICS_PALETTE.danger }}>{t('inventory.errorTitle')}</p>
            </div>
          ) : movements.length === 0 ? (
            <div className="px-5 py-16 flex flex-col items-center gap-2 text-center">
              <Inbox size={26} color={ANALYTICS_PALETTE.muted} />
              <p className="text-[13px]" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.historyNoRecords')}</p>
            </div>
          ) : (
            <ul className="divide-y" style={{ borderColor: ANALYTICS_PALETTE.line }}>
              {movements.map((m) => {
                const inbound = m.direction === 'in';
                return (
                  <li key={m._id} className="flex items-start gap-3 px-5 py-3">
                    <span className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                      style={{ background: inbound ? ANALYTICS_PALETTE.emeraldSoft : ANALYTICS_PALETTE.goldSoft }}>
                      {inbound
                        ? <ArrowDownLeft size={15} color="#047857" />
                        : <ArrowUpRight size={15} color="#B45309" />}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
                          {typeName(m.type)}
                        </p>
                        <p className="text-[13px] font-bold flex-shrink-0" style={{ color: inbound ? '#047857' : '#B45309' }}>
                          {inbound ? '+' : '−'}{fmtNum(m.quantity)}{m.unit ? ` ${m.unit}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                        <span className="text-[11px]" style={{ color: ANALYTICS_PALETTE.muted }}>{fmtDate(m.movementDate)}</span>
                        {m.balanceAfter != null && (
                          <span className="text-[11px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                            {t('inventory.historyBalAfter')}: {fmtNum(m.balanceAfter)}
                          </span>
                        )}
                        {m.reason && (
                          <span className="text-[11px] truncate" style={{ color: ANALYTICS_PALETTE.muted }}>· {m.reason}</span>
                        )}
                        {m.supplier && (
                          <span className="text-[11px] truncate" style={{ color: ANALYTICS_PALETTE.muted }}>
                            · {t('inventory.supplierLabel')}: {m.supplier}
                          </span>
                        )}
                      </div>
                      {m.totalCost > 0 && (
                        <p className="text-[11px] mt-0.5" style={{ color: ANALYTICS_PALETTE.muted }}>
                          {formatINR(m.unitCost)} × {fmtNum(m.quantity)} = {formatINR(m.totalCost)}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Pagination */}
        {!loading && !error && movements.length > 0 && (
          <div className="flex items-center justify-between px-5 py-3 border-t flex-shrink-0" style={{ borderColor: ANALYTICS_PALETTE.line }}>
            <span className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
              {t('inventory.pageInfo', { page: current, total: totalPages })}
            </span>
            <div className="flex items-center gap-2">
              <button type="button" disabled={current <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[12px] font-semibold disabled:opacity-40"
                style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText }}>
                <ChevronLeft size={13} /> {t('inventory.pagePrev')}
              </button>
              <button type="button" disabled={current >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[12px] font-semibold disabled:opacity-40"
                style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText }}>
                {t('inventory.pageNext')} <ChevronRight size={13} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
