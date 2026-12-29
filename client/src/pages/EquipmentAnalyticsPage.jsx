import {
  AlertTriangle,
  BadgeIndianRupee,
  CalendarCheck,
  ClipboardCheck,
  Clock,
  Gauge,
  IndianRupee,
  Info,
  RefreshCw,
  Sparkles,
  Tractor,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ChartCard } from '../components/analytics/AnalyticsCharts';
import RangeFilter from '../components/analytics/RangeFilter';
import EquipmentPerformanceTable from '../components/equipment/EquipmentPerformanceTable';
import {
  MonthlySalesTrendChart,
  ProductBarChart,
} from '../components/productSales/ProductSalesCharts';
import { useBusiness } from '../context/business-context';
import { useTranslation } from '../i18n/language-context';
import DashboardLayout from '../layouts/DashboardLayout';
import equipmentAnalyticsService from '../services/equipmentAnalyticsService';
import {
  ANALYTICS_PALETTE,
  REPORT_RANGE_PRESETS,
  buildRangeParams,
  formatPercent,
  todayInputValue,
} from '../utils/analytics';
import { formatINR } from '../utils/transactions';

// Business categories where machine usage (not product sales) is the point.
const EQUIPMENT_CATEGORIES = ['tractor_services', 'equipment_rental', 'transport', 'workshop'];
const PAGE_MAX_H = 'max-h-[340px]';

const monthStartInput = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

const num = (value) => Number(value || 0).toLocaleString('en-IN');

// ─── KPI card ────────────────────────────────────────────────────────────────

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
      <div
        className="w-9 h-9 rounded-xl flex items-center justify-center"
        style={{ background: `${accent}1A` }}
      >
        <Icon size={18} color={accent} />
      </div>
      <p
        className="text-[21px] sm:text-[23px] font-bold leading-tight mt-2.5"
        style={{ color: ANALYTICS_PALETTE.darkText }}
      >
        {loading ? (
          <span className="inline-block h-6 w-20 rounded-md bg-stone-200/70 animate-pulse align-middle" />
        ) : (
          value
        )}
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

// ─── Compact equipment list panel ────────────────────────────────────────────

function EquipmentListPanel({
  title,
  subtitle,
  rows,
  emptyLabel,
  renderMeta,
  loading,
  error,
  onRetry,
  icon: Icon,
  accent,
}) {
  const { t } = useTranslation();
  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}
    >
      <div
        className="flex items-center gap-2 px-5 py-3.5 border-b"
        style={{ borderColor: ANALYTICS_PALETTE.line }}
      >
        {Icon && (
          <span
            className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: `${accent}1A` }}
          >
            <Icon size={15} color={accent} />
          </span>
        )}
        <div>
          <h3 className="text-[14.5px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
            {title}
          </h3>
          {subtitle && (
            <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {loading ? (
        <div className="p-4 space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-8 rounded-lg bg-stone-100 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="px-5 py-10 flex flex-col items-center gap-2 text-center">
          <AlertTriangle size={22} color={ANALYTICS_PALETTE.danger} />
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
      ) : rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-[12.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
          {emptyLabel}
        </p>
      ) : (
        <ul className={`divide-y ${PAGE_MAX_H} overflow-y-auto`} style={{ borderColor: ANALYTICS_PALETTE.line }}>
          {rows.map((row, index) => (
            <li key={row._id} className="flex items-center gap-3 px-5 py-2.5">
              <span
                className="w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-bold flex-shrink-0"
                style={{ background: ANALYTICS_PALETTE.emeraldSoft, color: ANALYTICS_PALETTE.deepEmerald }}
              >
                {index + 1}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-[12.5px] font-medium truncate" style={{ color: ANALYTICS_PALETTE.darkText }}>
                  {row.name}
                </p>
                {(row.category || row.brand) && (
                  <p className="text-[11px] truncate" style={{ color: ANALYTICS_PALETTE.muted }}>
                    {[row.category, row.brand].filter(Boolean).join(' · ') || '—'}
                  </p>
                )}
              </div>
              <div className="text-right flex-shrink-0">{renderMeta(row)}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── AI insights panel ───────────────────────────────────────────────────────

function EquipmentInsightsPanel({ insights, loading, error, onRetry }) {
  const { t } = useTranslation();

  const rows = useMemo(() => {
    if (!insights) return [];
    const out = [];
    if (insights.mostUsedEquipment) {
      out.push({
        icon: Trophy,
        accent: ANALYTICS_PALETTE.deepEmerald,
        text: t('equipmentAnalytics.insightMostUsed', {
          name: insights.mostUsedEquipment.name,
          hours: num(insights.mostUsedEquipment.operatingHours),
          bookings: num(insights.mostUsedEquipment.bookings),
        }),
      });
    }
    if (insights.highestRevenueEquipment) {
      out.push({
        icon: BadgeIndianRupee,
        accent: '#B45309',
        text: t('equipmentAnalytics.insightHighestRevenue', {
          name: insights.highestRevenueEquipment.name,
          revenue: formatINR(insights.highestRevenueEquipment.rentalRevenue),
        }),
      });
    }
    if (insights.leastUsedEquipment) {
      out.push({
        icon: TrendingDown,
        accent: '#0F766E',
        text: t('equipmentAnalytics.insightLeastUsed', {
          name: insights.leastUsedEquipment.name,
          hours: num(insights.leastUsedEquipment.operatingHours),
        }),
      });
    }
    if (insights.idleEquipmentNames?.length) {
      out.push({
        icon: Wrench,
        accent: '#DC2626',
        text: t('equipmentAnalytics.insightIdle', {
          names: insights.idleEquipmentNames.join(', '),
        }),
      });
    }
    return out;
  }, [insights, t]);

  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}
    >
      <div
        className="flex items-center gap-2.5 px-5 py-3.5 border-b"
        style={{
          background: `linear-gradient(135deg, #FFFFFF 60%, ${ANALYTICS_PALETTE.goldSoft})`,
          borderColor: ANALYTICS_PALETTE.line,
        }}
      >
        <span
          className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: ANALYTICS_PALETTE.deepEmerald }}
        >
          <Sparkles size={16} color="#FFFFFF" />
        </span>
        <div>
          <h3 className="text-[15px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
            {t('equipmentAnalytics.insightsTitle')}
          </h3>
          <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
            {t('equipmentAnalytics.insightsSub')}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="p-5 space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-9 rounded-lg bg-stone-100 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="px-5 py-10 flex flex-col items-center gap-2 text-center">
          <AlertTriangle size={22} color={ANALYTICS_PALETTE.danger} />
          <button
            type="button"
            onClick={onRetry}
            className="text-[12.5px] font-semibold underline"
            style={{ color: ANALYTICS_PALETTE.deepEmerald }}
          >
            {t('equipmentAnalytics.retry')}
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-[12.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
          {t('equipmentAnalytics.insightNone')}
        </p>
      ) : (
        <ul className="divide-y" style={{ borderColor: ANALYTICS_PALETTE.line }}>
          {rows.map((row, i) => (
            <li key={i} className="flex gap-3 px-5 py-3">
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                style={{ background: `${row.accent}1A` }}
              >
                <row.icon size={15} color={row.accent} />
              </span>
              <p className="text-[13px] font-medium" style={{ color: ANALYTICS_PALETTE.darkText }}>
                {row.text}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function EquipmentAnalyticsPage() {
  const { t } = useTranslation();
  const { activeBusiness } = useBusiness();

  const [preset, setPreset] = useState('month');
  const [customStart, setCustomStart] = useState(monthStartInput());
  const [customEnd, setCustomEnd] = useState(todayInputValue());
  const [applied, setApplied] = useState({ preset: 'month' });

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const rangeParams = useMemo(
    () => buildRangeParams(applied.preset, applied.startDate, applied.endDate),
    [applied]
  );

  useEffect(() => {
    let cancelled = false;
    equipmentAnalyticsService
      .getAnalytics(rangeParams)
      .then((res) => {
        if (cancelled) return;
        setData(res.data);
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
    setRefreshTick((t) => t + 1);
  };

  const summary = data?.summary;
  const range = data?.range;
  const insights = data?.insights;

  const equipment = useMemo(() => data?.equipment || [], [data]);
  const mostUsed = useMemo(() => data?.mostUsedEquipment || [], [data]);
  const leastUsed = useMemo(() => data?.leastUsedEquipment || [], [data]);
  const idleEquipment = useMemo(() => data?.idleEquipment || [], [data]);
  const utilization = useMemo(() => data?.utilization || [], [data]);
  const monthlyTrend = useMemo(() => data?.monthlyTrend || [], [data]);

  const hasData = Boolean(data?.hasData);
  const notLoading = !loading;
  const hoursDataAvailable = Boolean(summary?.hoursDataAvailable);

  // The shared chart formats money when the series is literally called
  // "revenue" — map the equipment rows so axes/tooltips stay in ₹.
  const revenueRows = useMemo(
    () => (data?.revenueByEquipment || []).map((r) => ({ ...r, revenue: r.rentalRevenue })),
    [data]
  );

  const trendRows = useMemo(
    () =>
      monthlyTrend.map((m) => ({
        label: m.label,
        revenue: m.revenue,
        quantity: m.operatingHours,
        bookings: m.bookings,
      })),
    [monthlyTrend]
  );

  const growth = summary?.growth?.revenue;

  const isEquipmentBusiness = EQUIPMENT_CATEGORIES.includes(activeBusiness?.category);
  const showCaptureNotice = notLoading && !error && hasData && !hoursDataAvailable;

  const mostEmpty = notLoading && mostUsed.length === 0;
  const leastEmpty = notLoading && leastUsed.length === 0;
  const utilEmpty = notLoading && utilization.length === 0;
  const revenueEmpty = notLoading && revenueRows.length === 0;
  const trendEmpty = notLoading && (trendRows.length === 0 || !hasData);

  return (
    <DashboardLayout breadcrumb={t('equipmentAnalytics.breadcrumb')}>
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
                <Tractor size={22} color="#FFFFFF" />
              </div>
              <div>
                <h1
                  className="text-[22px] sm:text-[25px] font-bold leading-tight"
                  style={{ color: ANALYTICS_PALETTE.darkText }}
                >
                  {t('equipmentAnalytics.title')}
                </h1>
                <p className="text-[12.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                  {t('equipmentAnalytics.subtitle')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-semibold border transition self-start lg:self-auto"
              style={{
                color: ANALYTICS_PALETTE.deepEmerald,
                borderColor: ANALYTICS_PALETTE.line,
                background: '#FFFFFF',
              }}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />{' '}
              {t('equipmentAnalytics.refresh')}
            </button>
          </div>
        </div>

        {/* Category-aware note */}
        {!isEquipmentBusiness && (
          <div
            className="flex items-start gap-2.5 rounded-2xl border px-4 py-3"
            style={{ background: ANALYTICS_PALETTE.goldSoft, borderColor: '#EBD9B4' }}
          >
            <Info size={16} className="mt-0.5 flex-shrink-0" style={{ color: '#92400E' }} />
            <p className="text-[12.5px]" style={{ color: '#78350F' }}>
              {t('equipmentAnalytics.categoryNote')}
            </p>
          </div>
        )}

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
          presets={REPORT_RANGE_PRESETS}
          namespace="equipmentAnalytics"
        />

        {/* Error banner */}
        {error && !loading && (
          <div
            className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3"
            style={{ background: 'var(--danger-soft)', borderColor: '#FECACA' }}
          >
            <p className="text-[13px] font-medium" style={{ color: '#991B1B' }}>
              {t('equipmentAnalytics.errorTitle')}
            </p>
            <button
              type="button"
              onClick={handleRefresh}
              className="text-[12.5px] font-semibold underline flex-shrink-0"
              style={{ color: '#991B1B' }}
            >
              {t('equipmentAnalytics.retry')}
            </button>
          </div>
        )}

        {/* KPI cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            icon={BadgeIndianRupee}
            label={t('equipmentAnalytics.kpiRevenue')}
            value={formatINR(summary?.totalRentalRevenue)}
            sublabel={
              growth?.available
                ? `${t('equipmentAnalytics.kpiRevenueSub')} · ${formatPercent(growth.changePct)}`
                : t('equipmentAnalytics.kpiRevenueSub')
            }
            accent={ANALYTICS_PALETTE.deepEmerald}
            loading={loading}
          />
          <KpiCard
            icon={Clock}
            label={t('equipmentAnalytics.kpiHours')}
            value={
              hoursDataAvailable ? num(summary?.totalOperatingHours) : t('equipmentAnalytics.hoursUnavailable')
            }
            sublabel={
              summary?.totalOperatingDays > 0
                ? `${t('equipmentAnalytics.kpiHoursSub')} · ${num(summary.totalOperatingDays)} ${t(
                    'equipmentAnalytics.colDays'
                  ).toLowerCase()}`
                : t('equipmentAnalytics.kpiHoursSub')
            }
            accent="#0F766E"
            loading={loading}
          />
          <KpiCard
            icon={CalendarCheck}
            label={t('equipmentAnalytics.kpiBookings')}
            value={num(summary?.totalBookings)}
            sublabel={t('equipmentAnalytics.kpiBookingsSub')}
            accent="#2563EB"
            loading={loading}
          />
          <KpiCard
            icon={ClipboardCheck}
            label={t('equipmentAnalytics.kpiJobs')}
            value={num(summary?.totalCompletedJobs)}
            sublabel={t('equipmentAnalytics.kpiJobsSub')}
            accent="#4338CA"
            loading={loading}
          />
          <KpiCard
            icon={Gauge}
            label={t('equipmentAnalytics.kpiUtilization')}
            value={formatPercent(summary?.fleetUtilizationPct)}
            sublabel={t('equipmentAnalytics.kpiUtilizationSub', {
              active: num(summary?.activeEquipmentCount),
              total: num(summary?.equipmentCount),
            })}
            accent="#B45309"
            loading={loading}
          />
          <KpiCard
            icon={IndianRupee}
            label={t('equipmentAnalytics.kpiAvgJob')}
            value={formatINR(summary?.averageRevenuePerJob)}
            sublabel={t('equipmentAnalytics.kpiAvgJobSub')}
            accent="#059669"
            loading={loading}
          />
          <KpiCard
            icon={Tractor}
            label={t('equipmentAnalytics.kpiFleet')}
            value={num(summary?.equipmentCount)}
            sublabel={t('equipmentAnalytics.kpiFleetSub')}
            accent="#0F172A"
            loading={loading}
          />
          <KpiCard
            icon={Wrench}
            label={t('equipmentAnalytics.kpiIdle')}
            value={num(summary?.idleEquipmentCount)}
            sublabel={t('equipmentAnalytics.kpiIdleSub')}
            accent="#6B7280"
            loading={loading}
          />
        </div>

        {/* Operating-hours capture guidance — shown only when the ledger has
            equipment bookings but no hour-billed usage to measure. */}
        {showCaptureNotice && (
          <div
            className="rounded-2xl border px-5 py-4"
            style={{ background: '#FFFBEB', borderColor: '#FDE68A' }}
          >
            <div className="flex items-start gap-2.5">
              <Info size={17} className="mt-0.5 flex-shrink-0" style={{ color: '#92400E' }} />
              <div>
                <p className="text-[13.5px] font-semibold" style={{ color: '#78350F' }}>
                  {t('equipmentAnalytics.captureTitle')}
                </p>
                <p className="text-[12.5px] mt-1" style={{ color: '#78350F' }}>
                  {t('equipmentAnalytics.captureBody')}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Charts row 1 */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <ChartCard
            title={t('equipmentAnalytics.chartMostTitle')}
            subtitle={t('equipmentAnalytics.chartMostSub')}
            loading={loading}
            error={error}
            empty={mostEmpty}
            onRetry={handleRefresh}
            height={300}
          >
            <ProductBarChart
              data={mostUsed}
              dataKey="operatingHours"
              name={t('equipmentAnalytics.seriesHours')}
              color={ANALYTICS_PALETTE.deepEmerald}
            />
          </ChartCard>

          <ChartCard
            title={t('equipmentAnalytics.chartLeastTitle')}
            subtitle={t('equipmentAnalytics.chartLeastSub')}
            loading={loading}
            error={error}
            empty={leastEmpty}
            onRetry={handleRefresh}
            height={300}
          >
            <ProductBarChart
              data={leastUsed}
              dataKey="operatingHours"
              name={t('equipmentAnalytics.seriesHours')}
              color="#B45309"
            />
          </ChartCard>
        </div>

        {/* Charts row 2 */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <ChartCard
            title={t('equipmentAnalytics.chartUtilTitle')}
            subtitle={t('equipmentAnalytics.chartUtilSub')}
            loading={loading}
            error={error}
            empty={utilEmpty}
            onRetry={handleRefresh}
            height={300}
          >
            <ProductBarChart
              data={utilization}
              dataKey="utilizationPct"
              name={t('equipmentAnalytics.colUtilization')}
              color="#0F766E"
            />
          </ChartCard>

          <ChartCard
            title={t('equipmentAnalytics.chartRevenueTitle')}
            subtitle={t('equipmentAnalytics.chartRevenueSub')}
            loading={loading}
            error={error}
            empty={revenueEmpty}
            onRetry={handleRefresh}
            height={300}
          >
            <ProductBarChart
              data={revenueRows}
              dataKey="revenue"
              name={t('equipmentAnalytics.seriesRevenue')}
              color={ANALYTICS_PALETTE.champagneGold}
            />
          </ChartCard>
        </div>

        {/* Monthly trend */}
        <ChartCard
          title={t('equipmentAnalytics.chartTrendTitle')}
          subtitle={t('equipmentAnalytics.chartTrendSub')}
          loading={loading}
          error={error}
          empty={trendEmpty}
          onRetry={handleRefresh}
          height={320}
        >
          <MonthlySalesTrendChart
            data={trendRows}
            revenueName={t('equipmentAnalytics.seriesRevenue')}
            quantityName={t('equipmentAnalytics.seriesHours')}
          />
        </ChartCard>

        {/* Most / least used lists */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <EquipmentListPanel
            icon={TrendingUp}
            accent="#0F766E"
            title={t('equipmentAnalytics.chartMostTitle')}
            subtitle={t('equipmentAnalytics.chartMostSub')}
            rows={mostUsed}
            emptyLabel={t('equipmentAnalytics.chartEmpty')}
            loading={loading}
            error={error}
            onRetry={handleRefresh}
            renderMeta={(row) => (
              <>
                <p className="text-[12.5px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
                  {num(row.operatingHours)}
                  {row.operatingHours > 0 ? (
                    <span className="font-normal" style={{ color: ANALYTICS_PALETTE.muted }}>
                      {' '}
                      {t('equipmentAnalytics.colHours')}
                    </span>
                  ) : null}
                </p>
                <p className="text-[11px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                  {num(row.bookings)} {t('equipmentAnalytics.seriesBookings')}
                </p>
              </>
            )}
          />

          <EquipmentListPanel
            icon={TrendingDown}
            accent="#B45309"
            title={t('equipmentAnalytics.chartLeastTitle')}
            subtitle={t('equipmentAnalytics.chartLeastSub')}
            rows={leastUsed}
            emptyLabel={t('equipmentAnalytics.chartEmpty')}
            loading={loading}
            error={error}
            onRetry={handleRefresh}
            renderMeta={(row) => (
              <>
                <p className="text-[12.5px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
                  {num(row.operatingHours)}
                  {row.operatingHours > 0 ? (
                    <span className="font-normal" style={{ color: ANALYTICS_PALETTE.muted }}>
                      {' '}
                      {t('equipmentAnalytics.colHours')}
                    </span>
                  ) : null}
                </p>
                <p className="text-[11px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                  {num(row.bookings)} {t('equipmentAnalytics.seriesBookings')}
                </p>
              </>
            )}
          />
        </div>

        {/* Idle equipment + insights */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <EquipmentListPanel
            icon={Wrench}
            accent="#DC2626"
            title={t('equipmentAnalytics.idleTitle')}
            subtitle={
              idleEquipment.length > 0
                ? t('equipmentAnalytics.idleCount', { count: num(idleEquipment.length) })
                : t('equipmentAnalytics.idleSub')
            }
            rows={idleEquipment}
            emptyLabel={t('equipmentAnalytics.idleEmpty')}
            loading={loading}
            error={error}
            onRetry={handleRefresh}
            renderMeta={(row) => (
              <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                {[row.category, row.brand].filter(Boolean).join(' · ') || '—'}
              </p>
            )}
          />

          <EquipmentInsightsPanel
            insights={insights}
            loading={loading}
            error={error}
            onRetry={handleRefresh}
          />
        </div>

        {/* Equipment performance table */}
        <EquipmentPerformanceTable
          equipment={equipment}
          loading={loading}
          error={error}
          onRetry={handleRefresh}
        />

        {/* Empty state */}
        {notLoading && !error && !hasData && (
          <div
            className="rounded-2xl border px-5 py-14 flex flex-col items-center gap-2 text-center"
            style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}
          >
            <span
              className="w-12 h-12 rounded-2xl flex items-center justify-center"
              style={{ background: ANALYTICS_PALETTE.emeraldSoft }}
            >
              <Tractor size={22} color={ANALYTICS_PALETTE.deepEmerald} />
            </span>
            <p className="text-[15px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
              {t('equipmentAnalytics.emptyTitle')}
            </p>
            <p className="text-[12.5px] max-w-md" style={{ color: ANALYTICS_PALETTE.muted }}>
              {t('equipmentAnalytics.emptyBody')}
            </p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
