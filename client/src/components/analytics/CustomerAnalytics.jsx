import { AlertCircle, ExternalLink, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../i18n/language-context';
import { formatINR, getBalanceBadge } from '../../utils/transactions';
import { ANALYTICS_PALETTE } from '../../utils/analytics';

const TABS = [
  { key: 'topByOutstanding', labelKey: 'tabTopOutstanding', hintKey: 'tabTopOutstandingHint' },
  { key: 'topByPayments', labelKey: 'tabTopPayments', hintKey: 'tabTopPaymentsHint' },
  { key: 'topByCredit', labelKey: 'tabHighestCredit', hintKey: 'tabHighestCreditHint' },
  { key: 'zeroOutstanding', labelKey: 'tabZeroOutstanding', hintKey: 'tabZeroOutstandingHint' },
  { key: 'overdue', labelKey: 'tabOverdue', hintKey: 'tabOverdueHint' },
];

const formatISTDate = (dateVal) => {
  if (!dateVal) return '—';
  return new Date(dateVal).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

function DueStatusCell({ dueStatus }) {
  const { t } = useTranslation();
  if (!dueStatus || !dueStatus.hasDueData) {
    return <span style={{ color: ANALYTICS_PALETTE.muted }}>—</span>;
  }
  if (dueStatus.isOverdue) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
        <AlertCircle size={11} /> {t('analytics.overdueDays', { count: dueStatus.overdueDays })}
      </span>
    );
  }
  if (dueStatus.nextDueDate) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        {t('analytics.dueOn', { date: formatISTDate(dueStatus.nextDueDate) })}
      </span>
    );
  }
  return <span style={{ color: ANALYTICS_PALETTE.muted }}>—</span>;
}

function CustomerRow({ customer, onOpenLedger }) {
  const { t } = useTranslation();
  const badge = getBalanceBadge(customer.outstandingBalance);
  const hasPhone = Boolean(customer.phone);
  return (
    <tr className="border-t hover:bg-stone-50 transition" style={{ borderColor: ANALYTICS_PALETTE.line }}>
      <td className="px-4 py-3">
        <button
          type="button"
          onClick={() => onOpenLedger(customer._id)}
          className="text-[13.5px] font-semibold text-left hover:underline"
          style={{ color: ANALYTICS_PALETTE.darkText }}
        >
          {customer.name}
        </button>
      </td>
      <td className="px-4 py-3 text-[12.5px] whitespace-nowrap" style={{ color: ANALYTICS_PALETTE.muted }}>
        {hasPhone ? `+91 ${customer.phone}` : t('analytics.notAvailable')}
      </td>
      <td className="px-4 py-3 text-[13px] text-right whitespace-nowrap" style={{ color: ANALYTICS_PALETTE.darkText }}>
        {formatINR(customer.totalCredit)}
      </td>
      <td className="px-4 py-3 text-[13px] text-right whitespace-nowrap" style={{ color: ANALYTICS_PALETTE.darkText }}>
        {formatINR(customer.totalPayments)}
      </td>
      <td className="px-4 py-3 text-right whitespace-nowrap">
        <span
          className="inline-flex px-2.5 py-0.5 rounded-full text-[11.5px] font-bold border"
          style={{ background: badge.bg, color: badge.color, borderColor: badge.border }}
        >
          {badge.shortLabel}
        </span>
      </td>
      <td className="px-4 py-3 whitespace-nowrap">
        <DueStatusCell dueStatus={customer.dueStatus} />
      </td>
      <td className="px-4 py-3 text-right">
        <button
          type="button"
          onClick={() => onOpenLedger(customer._id)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold transition border"
          style={{ color: ANALYTICS_PALETTE.deepEmerald, borderColor: ANALYTICS_PALETTE.line, background: '#FFFFFF' }}
        >
          {t('analytics.viewLedger')} <ExternalLink size={12} />
        </button>
      </td>
    </tr>
  );
}

export default function CustomerAnalytics({ data, loading, error }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('topByOutstanding');

  const openLedger = (id) => navigate(`/customers/${id}`);
  const rows = data?.[activeTab] || [];
  const activeMeta = TABS.find((tab) => tab.key === activeTab);

  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}
    >
      <div className="px-5 py-4 border-b" style={{ borderColor: ANALYTICS_PALETTE.line }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users size={18} color={ANALYTICS_PALETTE.deepEmerald} />
            <h3 className="text-[16px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
              {t('analytics.customerPerfTitle')}
            </h3>
          </div>
          {data && (
            <div className="flex flex-wrap gap-3 text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
              <span>{t('analytics.customersCount', { count: data.counts?.total ?? 0 })}</span>
              <span>{t('analytics.withBalanceCount', { count: data.counts?.withOutstanding ?? 0 })}</span>
              <span>{t('analytics.overdueCount', { count: data.counts?.overdue ?? 0 })}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 mt-3">
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                title={t(`analytics.${tab.hintKey}`)}
                className="px-3 py-1.5 rounded-full text-[12px] font-semibold transition border"
                style={
                  active
                    ? { background: ANALYTICS_PALETTE.deepEmerald, color: '#FFFFFF', borderColor: ANALYTICS_PALETTE.deepEmerald }
                    : { background: '#FFFFFF', color: ANALYTICS_PALETTE.darkText, borderColor: ANALYTICS_PALETTE.line }
                }
              >
                {t(`analytics.${tab.labelKey}`)}
                {data?.[tab.key]?.length ? <span className="ml-1 opacity-70">({data[tab.key].length})</span> : null}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="p-5 space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-9 rounded-lg bg-stone-100 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <p className="py-10 text-center text-[13px]" style={{ color: ANALYTICS_PALETTE.danger }}>
          {t('analytics.customerError')}
        </p>
      ) : activeTab === 'overdue' && data && !data.dueDataAvailable ? (
        <div className="py-10 text-center text-[13px]" style={{ color: ANALYTICS_PALETTE.muted }}>
          {t('analytics.customerNoDueData')}
        </div>
      ) : rows.length === 0 ? (
        <div className="py-10 text-center text-[13px]" style={{ color: ANALYTICS_PALETTE.muted }}>
          {t('analytics.customerEmpty', { label: activeMeta ? t(`analytics.${activeMeta.labelKey}`) : '' })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead>
              <tr className="text-left text-[11px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                <th className="px-4 py-2.5 font-medium">{t('analytics.colCustomer')}</th>
                <th className="px-4 py-2.5 font-medium">{t('analytics.colMobile')}</th>
                <th className="px-4 py-2.5 font-medium text-right">{t('analytics.colCredit')}</th>
                <th className="px-4 py-2.5 font-medium text-right">{t('analytics.colPayments')}</th>
                <th className="px-4 py-2.5 font-medium text-right">{t('analytics.colOutstanding')}</th>
                <th className="px-4 py-2.5 font-medium">{t('analytics.colDueStatus')}</th>
                <th className="px-4 py-2.5 font-medium text-right">{t('analytics.colAction')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <CustomerRow key={`${activeTab}-${c._id}`} customer={c} onOpenLedger={openLedger} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
