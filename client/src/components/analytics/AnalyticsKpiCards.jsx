import {
  ArrowDownLeft,
  ArrowUpRight,
  BadgeIndianRupee,
  Minus,
  Percent,
  Plus,
  TrendingUp,
  Users,
} from 'lucide-react';
import { formatINR } from '../../utils/transactions';
import { useTranslation } from '../../i18n/language-context';
import { ANALYTICS_PALETTE, formatPercent } from '../../utils/analytics';

const SKELETON = (
  <span className="inline-block h-7 w-24 rounded-md bg-stone-200/70 animate-pulse align-middle" />
);

function KpiCard({ icon: Icon, label, value, sublabel, accent, loading }) {
  return (
    <div
      className="rounded-2xl border p-4 transition-all duration-200 hover:shadow-md"
      style={{
        background: `linear-gradient(135deg, #FFFFFF 55%, ${accent}14)`,
        borderColor: ANALYTICS_PALETTE.line,
        borderTop: `3px solid ${accent}`,
      }}
    >
      <div className="flex items-center justify-between">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{ background: `${accent}1A` }}
        >
          <Icon size={18} color={accent} />
        </div>
      </div>
      <p className="text-[22px] sm:text-[24px] font-bold leading-tight mt-2.5" style={{ color: ANALYTICS_PALETTE.darkText }}>
        {loading ? SKELETON : value}
      </p>
      <p className="text-[12.5px] font-medium mt-0.5" style={{ color: ANALYTICS_PALETTE.muted }}>
        {label}
      </p>
      {sublabel && !loading && (
        <p className="text-[11px] mt-0.5" style={{ color: ANALYTICS_PALETTE.muted }}>
          {sublabel}
        </p>
      )}
    </div>
  );
}

export default function AnalyticsKpiCards({ overview, loading, error, rangeLabel, numbers }) {
  const { t } = useTranslation();

  if (error) {
    return (
      <div
        className="rounded-2xl border p-5 text-[13.5px]"
        style={{ background: '#FEF2F2', borderColor: '#FECACA', color: '#991B1B' }}
      >
        {t('analytics.kpiError')}
      </div>
    );
  }

  const o = overview || {};
  const out = o.supporting || {};

  const creditTxn = out.creditTransactions != null ? ` ${t('analytics.txnSuffix', { count: out.creditTransactions })}` : '';
  const paymentTxn = out.paymentTransactions != null ? ` ${t('analytics.txnSuffix', { count: out.paymentTransactions })}` : '';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <KpiCard
        icon={ArrowUpRight}
        label={t('analytics.kpiTotalCreditPeriod')}
        value={formatINR(o.totalCredit)}
        sublabel={`${t('analytics.kpiCreditSublabel')}${creditTxn}`}
        accent={ANALYTICS_PALETTE.deepEmerald}
        loading={loading}
      />
      <KpiCard
        icon={ArrowDownLeft}
        label={t('analytics.kpiTotalPaymentsPeriod')}
        value={formatINR(o.totalPayments)}
        sublabel={`${t('analytics.kpiPaymentSublabel')}${paymentTxn}`}
        accent="#0F766E"
        loading={loading}
      />
      <KpiCard
        icon={BadgeIndianRupee}
        label={t('analytics.kpiOutstanding')}
        value={formatINR(o.outstandingBalance)}
        sublabel={rangeLabel ? t('analytics.kpiAsOfDate', { date: rangeLabel.split(' to ').pop() }) : t('analytics.kpiAsOfPeriodEnd')}
        accent="#B45309"
        loading={loading}
      />
      <KpiCard
        icon={Users}
        label={t('analytics.kpiTotalCustomers')}
        value={o.totalCustomers ?? 0}
        sublabel={t('analytics.kpiAllCustomers')}
        accent="#2563EB"
        loading={loading}
      />
      <KpiCard
        icon={TrendingUp}
        label={t('analytics.kpiAvgCreditPeriod')}
        value={formatINR(o.averageCreditPerCustomer)}
        sublabel={t('analytics.kpiPeriodCreditPerCustomer')}
        accent="#4338CA"
        loading={loading}
      />
      <KpiCard
        icon={Percent}
        label={t('analytics.kpiCollectionRatePeriod')}
        value={formatPercent(o.collectionRate)}
        sublabel={t('analytics.kpiPaymentsOverCredit')}
        accent={ANALYTICS_PALETTE.champagneGold}
        loading={loading}
      />
      <KpiCard
        icon={Plus}
        label={t('analytics.kpiTotalToReceive')}
        value={formatINR(numbers?.totalToReceive ?? 0)}
        sublabel={t('analytics.kpiTotalToReceiveSublabel')}
        accent="#16A34A"
        loading={loading}
      />
      <KpiCard
        icon={Minus}
        label={t('analytics.kpiAdvanceHeld')}
        value={formatINR(numbers?.advanceHeld ?? 0)}
        sublabel={t('analytics.kpiAdvanceHeldSublabel')}
        accent="#DC2626"
        loading={loading}
      />
      <KpiCard
        icon={BadgeIndianRupee}
        label={t('analytics.kpiNetPosition')}
        value={formatINR(numbers?.netPosition ?? 0)}
        sublabel={t('analytics.kpiNetPositionSublabel')}
        accent="#7C3AED"
        loading={loading}
      />
    </div>
  );
}
