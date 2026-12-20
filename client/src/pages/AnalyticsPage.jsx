import { BarChart3, Download, FileSpreadsheet, FileText, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import AnalyticsKpiCards from '../components/analytics/AnalyticsKpiCards';
import {
  ChartCard,
  CollectionRateChart,
  CreditDistributionChart,
  DailyCollectionChart,
  MonthlyCreditPaymentChart,
  OutstandingTrendChart,
} from '../components/analytics/AnalyticsCharts';
import CustomerAnalytics from '../components/analytics/CustomerAnalytics';
import MonthlyReport from '../components/analytics/MonthlyReport';
import PaymentPerformance from '../components/analytics/PaymentPerformance';
import RangeFilter from '../components/analytics/RangeFilter';
import Toast from '../components/ui/Toast';
import { useTranslation } from '../i18n/language-context';
import DashboardLayout from '../layouts/DashboardLayout';
import analyticsService from '../services/analyticsService';
import transactionService from '../services/transactionService';
import { ANALYTICS_PALETTE, buildRangeParams, todayInputValue } from '../utils/analytics';

const currentMonthKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const monthStartInput = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

export default function AnalyticsPage() {
  const { t } = useTranslation();
  const [preset, setPreset] = useState('30d');
  const [customStart, setCustomStart] = useState(monthStartInput());
  const [customEnd, setCustomEnd] = useState(todayInputValue());
  const [applied, setApplied] = useState({ preset: '30d' });

  const [overview, setOverview] = useState(null);
  const [numbers, setNumbers] = useState(null);
  const [range, setRange] = useState(null);
  const [monthly, setMonthly] = useState(null);
  const [daily, setDaily] = useState(null);
  const [customers, setCustomers] = useState(null);
  const [collections, setCollections] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [month, setMonth] = useState(currentMonthKey());
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [reportError, setReportError] = useState(false);

  const [exporting, setExporting] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [toast, setToast] = useState(null);

  const rangeParams = useMemo(
    () => buildRangeParams(applied.preset, applied.startDate, applied.endDate),
    [applied]
  );

  // ── Main analytics batch ──
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      analyticsService.getOverview(rangeParams),
      analyticsService.getMonthly(rangeParams),
      analyticsService.getDaily(rangeParams),
      analyticsService.getCustomers(rangeParams),
      analyticsService.getCollections(rangeParams),
      transactionService.getNumbers(),
    ])
      .then(([ov, mo, da, cu, co, num]) => {
        if (cancelled) return;
        setOverview(ov.data.overview || null);
        setNumbers(num.data.numbers || null);
        setRange(ov.data.range || null);
        setMonthly(mo.data);
        setDaily(da.data);
        setCustomers(cu.data);
        setCollections(co.data);
        setError(false);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [rangeParams, refreshTick]);

  // ── Monthly report ──
  useEffect(() => {
    let cancelled = false;

    analyticsService
      .getReports({ month })
      .then((res) => {
        if (cancelled) return;
        setReport(res.data);
        if (res.data?.month?.key) setMonth(res.data.month.key);
        setReportError(false);
      })
      .catch(() => {
        if (!cancelled) setReportError(true);
      })
      .finally(() => {
        if (!cancelled) setReportLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [month, refreshTick]);

  const handlePresetChange = (value) => {
    setPreset(value);
    if (value !== 'custom') {
      setLoading(true);
      setApplied({ preset: value });
    }
  };

  const handleApplyCustom = () => {
    if (!customStart || !customEnd) return;
    setLoading(true);
    setApplied({ preset: 'custom', startDate: customStart, endDate: customEnd });
  };

  const handleRefresh = () => {
    setLoading(true);
    setReportLoading(true);
    setRefreshTick((t) => t + 1);
  };

  const handleMonthChange = (value) => {
    setReportLoading(true);
    setMonth(value);
  };

  const handleExport = useCallback(
    async (kind) => {
      const actions = {
        pdf: () => analyticsService.exportReport(rangeParams),
        transactions: () => analyticsService.exportTransactions(rangeParams),
        monthly: () => analyticsService.exportMonthly(rangeParams),
      };
      try {
        setExporting(kind);
        await actions[kind]();
        setToast({ message: t('analytics.exportSuccess'), type: 'success' });
      } catch {
        setToast({ message: t('analytics.exportError'), type: 'error' });
      } finally {
        setExporting('');
      }
    },
    [rangeParams, t]
  );

  const monthlyData = monthly?.months || [];
  const dailyData = daily?.days || [];

  const distributionData = useMemo(() => {
    const rows = (customers?.topByOutstanding || []).filter((c) => c.outstandingBalance > 0);
    if (rows.length === 0) return [];
    const top = rows.slice(0, 6).map((c) => ({ name: c.name, value: c.outstandingBalance }));
    const rest = rows.slice(6).reduce((sum, c) => sum + c.outstandingBalance, 0);
    if (rest > 0) top.push({ name: t('analytics.others'), value: Math.round(rest * 100) / 100 });
    return top;
  }, [customers, t]);

  const monthlyEmpty = !loading && (!monthly || !monthly.hasData);
  const dailyEmpty = !loading && (!daily || !daily.hasData);
  const distributionEmpty = !loading && distributionData.length === 0;

  const exportBtnClass =
    'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-semibold border transition disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <DashboardLayout breadcrumb={t('analytics.breadcrumb')}>
      <div className="space-y-5">
        {/* Header */}
        <div
          className="rounded-2xl border p-5"
          style={{
            background: `linear-gradient(135deg, ${ANALYTICS_PALETTE.warmWhite} 0%, #FFFFFF 55%, ${ANALYTICS_PALETTE.goldSoft} 100%)`,
            borderColor: ANALYTICS_PALETTE.line,
          }}
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
                style={{ background: ANALYTICS_PALETTE.deepEmerald }}
              >
                <BarChart3 size={22} color="#FFFFFF" />
              </div>
              <div>
                <h1 className="text-[22px] sm:text-[25px] font-bold leading-tight" style={{ color: ANALYTICS_PALETTE.darkText }}>
                  {t('analytics.title')}
                </h1>
                <p className="text-[12.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                  {t('analytics.subtitle')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRefresh}
                className={exportBtnClass}
                style={{ color: ANALYTICS_PALETTE.deepEmerald, borderColor: ANALYTICS_PALETTE.line, background: '#FFFFFF' }}
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> {t('analytics.refresh')}
              </button>
              <button
                type="button"
                disabled={exporting === 'pdf'}
                onClick={() => handleExport('pdf')}
                className={exportBtnClass}
                style={{ color: '#FFFFFF', background: ANALYTICS_PALETTE.deepEmerald, borderColor: ANALYTICS_PALETTE.deepEmerald }}
              >
                <FileText size={14} /> {exporting === 'pdf' ? t('analytics.preparing') : t('analytics.pdfReport')}
              </button>
              <button
                type="button"
                disabled={exporting === 'transactions'}
                onClick={() => handleExport('transactions')}
                className={exportBtnClass}
                style={{ color: ANALYTICS_PALETTE.darkEmerald, background: ANALYTICS_PALETTE.champagneGold, borderColor: ANALYTICS_PALETTE.champagneGold }}
              >
                <Download size={14} /> {exporting === 'transactions' ? t('analytics.preparing') : t('analytics.transactionsCsv')}
              </button>
              <button
                type="button"
                disabled={exporting === 'monthly'}
                onClick={() => handleExport('monthly')}
                className={exportBtnClass}
                style={{ color: ANALYTICS_PALETTE.darkText, borderColor: ANALYTICS_PALETTE.line, background: '#FFFFFF' }}
              >
                <FileSpreadsheet size={14} /> {exporting === 'monthly' ? t('analytics.preparing') : t('analytics.monthlyCsv')}
              </button>
            </div>
          </div>
        </div>

        {/* Range filter */}
        <RangeFilter
          preset={preset}
          onPresetChange={handlePresetChange}
          customStart={customStart}
          customEnd={customEnd}
          onCustomStartChange={setCustomStart}
          onCustomEndChange={setCustomEnd}
          onApply={handleApplyCustom}
          disabled={loading}
          rangeLabel={range?.label}
        />

        {/* KPI cards */}
        <AnalyticsKpiCards
          overview={overview}
          loading={loading}
          error={error}
          rangeLabel={range?.label}
          numbers={numbers}
        />

        {/* Charts */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <ChartCard
            title={t('analytics.chartMonthlyCreditTitle')}
            subtitle={t('analytics.chartMonthlyCreditSub')}
            loading={loading}
            error={error}
            empty={monthlyEmpty}
            onRetry={handleRefresh}
          >
            <MonthlyCreditPaymentChart data={monthlyData} />
          </ChartCard>

          <ChartCard
            title={t('analytics.chartDailyTitle')}
            subtitle={t('analytics.chartDailySub')}
            loading={loading}
            error={error}
            empty={dailyEmpty}
            onRetry={handleRefresh}
          >
            <DailyCollectionChart data={dailyData} />
          </ChartCard>

          <ChartCard
            title={t('analytics.chartOutstandingTitle')}
            subtitle={t('analytics.chartOutstandingSub')}
            loading={loading}
            error={error}
            empty={monthlyEmpty}
            onRetry={handleRefresh}
          >
            <OutstandingTrendChart data={monthlyData} />
          </ChartCard>

          <ChartCard
            title={t('analytics.chartRateTitle')}
            subtitle={t('analytics.chartRateSub')}
            loading={loading}
            error={error}
            empty={monthlyEmpty}
            onRetry={handleRefresh}
          >
            <CollectionRateChart data={monthlyData} />
          </ChartCard>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <ChartCard
            title={t('analytics.chartDistributionTitle')}
            subtitle={t('analytics.chartDistributionSub')}
            loading={loading}
            error={error}
            empty={distributionEmpty}
            onRetry={handleRefresh}
            height={300}
          >
            <CreditDistributionChart data={distributionData} />
          </ChartCard>

          <PaymentPerformance data={collections} loading={loading} error={error} />
        </div>

        {/* Customer analytics */}
        <CustomerAnalytics data={customers} loading={loading} error={error} />

        {/* Monthly report */}
        <MonthlyReport
          data={report}
          loading={reportLoading}
          error={reportError}
          month={month}
          onMonthChange={handleMonthChange}
          availableMonths={report?.availableMonths || []}
        />
      </div>

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
