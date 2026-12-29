import {
  AlertTriangle,
  ArrowDownRight,
  BadgeIndianRupee,
  Boxes,
  Info,
  Layers,
  Percent,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ChartCard } from '../components/analytics/AnalyticsCharts';
import RangeFilter from '../components/analytics/RangeFilter';
import ProductPerformanceTable from '../components/productSales/ProductPerformanceTable';
import {
  BreakdownPieChart,
  MonthlySalesTrendChart,
  ProductBarChart,
} from '../components/productSales/ProductSalesCharts';
import { useBusiness } from '../context/business-context';
import { useTranslation } from '../i18n/language-context';
import DashboardLayout from '../layouts/DashboardLayout';
import productSalesService from '../services/productSalesService';
import { ANALYTICS_PALETTE, REPORT_RANGE_PRESETS, buildRangeParams, formatPercent, todayInputValue } from '../utils/analytics';
import { formatINR } from '../utils/transactions';

const EQUIPMENT_CATEGORIES = ['tractor_services', 'equipment_rental', 'transport', 'workshop'];
const PAGE_MAX_H = 'max-h-[320px]';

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
      <p className="text-[21px] sm:text-[23px] font-bold leading-tight mt-2.5" style={{ color: ANALYTICS_PALETTE.darkText }}>
        {loading ? <span className="inline-block h-6 w-20 rounded-md bg-stone-200/70 animate-pulse align-middle" /> : value}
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

// ─── Compact product list panel ──────────────────────────────────────────────

function ProductListPanel({ title, subtitle, rows, emptyLabel, renderMeta, loading, error, onRetry, icon: Icon, accent }) {
  const { t } = useTranslation();
  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}
    >
      <div className="flex items-center gap-2 px-5 py-3.5 border-b" style={{ borderColor: ANALYTICS_PALETTE.line }}>
        {Icon && (
          <span className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${accent}1A` }}>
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
              {t('productSales.retry')}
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

function InsightsPanel({ insights, productById, loading, error, onRetry }) {
  const { t } = useTranslation();
  const insightRows = useMemo(() => {
    if (!insights) return [];
    const rows = [];
    const unitOf = (p) => (p ? productById.get(p.id)?.unit || '' : '');
    if (insights.topProduct) {
      rows.push({
        icon: Trophy,
        accent: '#B45309',
        text: t('productSales.insightTopProduct', {
          name: insights.topProduct.name,
          quantity: num(insights.topProduct.quantity),
          unit: unitOf(insights.topProduct),
        }),
      });
    }
    if (insights.highestRevenueProduct) {
      rows.push({
        icon: BadgeIndianRupee,
        accent: ANALYTICS_PALETTE.deepEmerald,
        text: t('productSales.insightTopRevenue', {
          name: insights.highestRevenueProduct.name,
          revenue: formatINR(insights.highestRevenueProduct.revenue),
        }),
      });
    }
    if (insights.lowestProduct) {
      rows.push({
        icon: TrendingDown,
        accent: '#B45309',
        text: t('productSales.insightLowestProduct', {
          name: insights.lowestProduct.name,
          quantity: num(insights.lowestProduct.quantity),
          unit: unitOf(insights.lowestProduct),
        }),
      });
    }
    if (insights.decliningProducts?.length) {
      rows.push({
        icon: ArrowDownRight,
        accent: '#DC2626',
        text: t('productSales.insightDeclining', {
          names: insights.decliningProducts.map((p) => p.name).join(', '),
        }),
      });
    }
    if (insights.restockProducts?.length) {
      rows.push({
        icon: Boxes,
        accent: '#4338CA',
        text: t('productSales.insightRestock', {
          names: insights.restockProducts.map((p) => p.name).join(', '),
        }),
        note: t('productSales.insightRestockNote'),
      });
    }
    return rows;
  }, [insights, productById, t]);

  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}
    >
      <div
        className="flex items-center gap-2.5 px-5 py-3.5 border-b"
        style={{ background: `linear-gradient(135deg, #FFFFFF 60%, ${ANALYTICS_PALETTE.goldSoft})`, borderColor: ANALYTICS_PALETTE.line }}
      >
        <span className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: ANALYTICS_PALETTE.deepEmerald }}>
          <Sparkles size={16} color="#FFFFFF" />
        </span>
        <div>
          <h3 className="text-[15px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
            {t('productSales.insightsTitle')}
          </h3>
          <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
            {t('productSales.insightsSub')}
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
            {t('productSales.retry')}
          </button>
        </div>
      ) : insightRows.length === 0 ? (
        <p className="px-5 py-10 text-center text-[12.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
          {t('productSales.insightNone')}
        </p>
      ) : (
        <ul className="divide-y" style={{ borderColor: ANALYTICS_PALETTE.line }}>
          {insightRows.map((row, i) => (
            <li key={i} className="flex gap-3 px-5 py-3">
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                style={{ background: `${row.accent}1A` }}
              >
                <row.icon size={15} color={row.accent} />
              </span>
              <div>
                <p className="text-[13px] font-medium" style={{ color: ANALYTICS_PALETTE.darkText }}>
                  {row.text}
                </p>
                {row.note && (
                  <p className="text-[11px] mt-0.5 flex items-center gap-1" style={{ color: ANALYTICS_PALETTE.muted }}>
                    <Info size={11} /> {row.note}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function ProductSalesAnalyticsPage() {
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
    productSalesService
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
  const topProducts = data?.topProducts || [];
  const leastProducts = data?.leastProducts || [];
  const zeroSalesProducts = data?.zeroSalesProducts || [];
  const decliningProducts = data?.decliningProducts || [];
  const categoryBreakdown = data?.categoryBreakdown || [];
  const brandBreakdown = data?.brandBreakdown || [];
  const monthlyTrend = data?.monthlyTrend || [];
  const allProducts = useMemo(() => data?.allProducts || [], [data]);
  const hasData = Boolean(data?.hasData);
  const notLoading = !loading;

  const productById = useMemo(() => new Map(allProducts.map((p) => [p._id, p])), [allProducts]);

  // Products that actually sold in the selected period (zero-sales products are
  // listed in their own panel, not the performance table).
  const soldProducts = useMemo(
    () => allProducts.filter((p) => p.quantity > 0 || p.salesCount > 0),
    [allProducts]
  );

  const revenueTop = useMemo(
    () => [...soldProducts].sort((a, b) => b.revenue - a.revenue).slice(0, 10),
    [soldProducts]
  );

  const kpiLoading = loading;
  const growth = summary?.growth?.revenue;

  const isEquipmentBusiness = EQUIPMENT_CATEGORIES.includes(activeBusiness?.category);

  const topEmpty = notLoading && topProducts.length === 0;
  const leastEmpty = notLoading && leastProducts.length === 0;
  const categoryEmpty = notLoading && categoryBreakdown.length === 0;
  const brandEmpty = notLoading && brandBreakdown.length === 0;
  const trendEmpty = notLoading && (monthlyTrend.length === 0 || !hasData);
  const revenueEmpty = notLoading && revenueTop.length === 0;

  return (
    <DashboardLayout breadcrumb={t('productSales.breadcrumb')}>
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
              <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: ANALYTICS_PALETTE.deepEmerald }}>
                <Layers size={22} color="#FFFFFF" />
              </div>
              <div>
                <h1 className="text-[22px] sm:text-[25px] font-bold leading-tight" style={{ color: ANALYTICS_PALETTE.darkText }}>
                  {t('productSales.title')}
                </h1>
                <p className="text-[12.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                  {t('productSales.subtitle')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-semibold border transition self-start lg:self-auto"
              style={{ color: ANALYTICS_PALETTE.deepEmerald, borderColor: ANALYTICS_PALETTE.line, background: '#FFFFFF' }}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> {t('productSales.refresh')}
            </button>
          </div>
        </div>

        {/* Category-aware note (equipment businesses) */}
        {isEquipmentBusiness && (
          <div
            className="flex items-start gap-2.5 rounded-2xl border px-4 py-3"
            style={{ background: ANALYTICS_PALETTE.goldSoft, borderColor: '#EBD9B4' }}
          >
            <Info size={16} className="mt-0.5 flex-shrink-0" style={{ color: '#92400E' }} />
            <p className="text-[12.5px]" style={{ color: '#78350F' }}>
              {t('productSales.equipmentNote')}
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
          namespace="productSales"
        />

        {/* Error banner */}
        {error && !loading && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3" style={{ background: 'var(--danger-soft)', borderColor: '#FECACA' }}>
            <p className="text-[13px] font-medium" style={{ color: '#991B1B' }}>
              {t('productSales.errorTitle')}
            </p>
            <button
              type="button"
              onClick={handleRefresh}
              className="text-[12.5px] font-semibold underline flex-shrink-0"
              style={{ color: '#991B1B' }}
            >
              {t('productSales.retry')}
            </button>
          </div>
        )}

        {/* KPI cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard icon={BadgeIndianRupee} label={t('productSales.kpiRevenue')} value={formatINR(summary?.totalRevenue)} sublabel={t('productSales.kpiRevenueSub')} accent={ANALYTICS_PALETTE.deepEmerald} loading={kpiLoading} />
          <KpiCard icon={Boxes} label={t('productSales.kpiQuantity')} value={num(summary?.totalQuantitySold)} sublabel={t('productSales.kpiQuantitySub')} accent="#0F766E" loading={kpiLoading} />
          <KpiCard icon={Layers} label={t('productSales.kpiSales')} value={num(summary?.totalSales)} sublabel={t('productSales.kpiSalesSub')} accent="#2563EB" loading={kpiLoading} />
          <KpiCard icon={Sparkles} label={t('productSales.kpiProducts')} value={num(summary?.uniqueProductsSold)} sublabel={t('productSales.kpiProductsSub', { count: num(summary?.catalogueSize) })} accent="#4338CA" loading={kpiLoading} />
          <KpiCard icon={Percent} label={t('productSales.kpiAvgPrice')} value={formatINR(summary?.averageSellingPrice)} sublabel={t('productSales.kpiAvgPriceSub')} accent="#B45309" loading={kpiLoading} />
          <KpiCard
            icon={growth?.available && growth.direction === 'down' ? TrendingDown : TrendingUp}
            label={t('productSales.kpiGrowth')}
            value={growth?.available ? formatPercent(growth.changePct) : t('productSales.kpiGrowthUnavailable')}
            sublabel={t('productSales.kpiGrowthSub')}
            accent={growth?.available && growth.direction === 'down' ? '#DC2626' : '#059669'}
            loading={kpiLoading}
          />
          <KpiCard icon={TrendingUp} label={t('productSales.kpiGrossProfit')} value={t('productSales.kpiCostUnavailable')} sublabel={t('productSales.kpiCostUnavailableSub')} accent="#6B7280" loading={kpiLoading} />
          <KpiCard icon={ArrowDownRight} label={t('productSales.kpiPurchaseCost')} value={t('productSales.kpiCostUnavailable')} sublabel={t('productSales.kpiCostUnavailableSub')} accent="#6B7280" loading={kpiLoading} />
        </div>

        {/* Charts row 1 */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <ChartCard title={t('productSales.chartTopTitle')} subtitle={t('productSales.chartTopSub')} loading={loading} error={error} empty={topEmpty} onRetry={handleRefresh} height={300}>
            <ProductBarChart data={topProducts} dataKey="quantity" name={t('productSales.seriesQuantity')} color={ANALYTICS_PALETTE.deepEmerald} />
          </ChartCard>

          <ChartCard title={t('productSales.chartLeastTitle')} subtitle={t('productSales.chartLeastSub')} loading={loading} error={error} empty={leastEmpty} onRetry={handleRefresh} height={300}>
            <ProductBarChart data={leastProducts} dataKey="quantity" name={t('productSales.seriesQuantity')} color="#B45309" />
          </ChartCard>
        </div>

        {/* Charts row 2 */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <ChartCard title={t('productSales.chartCategoryTitle')} subtitle={t('productSales.chartCategorySub')} loading={loading} error={error} empty={categoryEmpty} onRetry={handleRefresh} height={300}>
            <BreakdownPieChart data={categoryBreakdown} nameKey="category" />
          </ChartCard>

          <ChartCard title={t('productSales.chartBrandTitle')} subtitle={t('productSales.chartBrandSub')} loading={loading} error={error} empty={brandEmpty} onRetry={handleRefresh} height={300}>
            <BreakdownPieChart data={brandBreakdown} nameKey="brand" />
          </ChartCard>
        </div>

        {/* Monthly trend */}
        <ChartCard title={t('productSales.chartTrendTitle')} subtitle={t('productSales.chartTrendSub')} loading={loading} error={error} empty={trendEmpty} onRetry={handleRefresh} height={320}>
          <MonthlySalesTrendChart data={monthlyTrend} revenueName={t('productSales.seriesRevenue')} quantityName={t('productSales.seriesQuantity')} />
        </ChartCard>

        {/* Revenue comparison */}
        <ChartCard title={t('productSales.chartRevenueTitle')} subtitle={t('productSales.chartRevenueSub')} loading={loading} error={error} empty={revenueEmpty} onRetry={handleRefresh} height={320}>
          <ProductBarChart data={revenueTop} dataKey="revenue" name={t('productSales.seriesRevenue')} color={ANALYTICS_PALETTE.champagneGold} />
        </ChartCard>

        {/* Best / least sellers */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <ProductListPanel
            icon={Trophy}
            accent="#B45309"
            title={t('productSales.bestSellers')}
            subtitle={t('productSales.bestSellersSub')}
            rows={topProducts}
            emptyLabel={t('productSales.chartEmpty')}
            loading={loading}
            error={error}
            onRetry={handleRefresh}
            renderMeta={(row) => (
              <>
                <p className="text-[12.5px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
                  {num(row.quantity)}
                  {row.unit ? <span className="font-normal" style={{ color: ANALYTICS_PALETTE.muted }}> {row.unit}</span> : null}
                </p>
                <p className="text-[11px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                  {formatINR(row.revenue)}
                </p>
              </>
            )}
          />

          <ProductListPanel
            icon={TrendingDown}
            accent="#0F766E"
            title={t('productSales.leastSellers')}
            subtitle={t('productSales.leastSellersSub')}
            rows={leastProducts}
            emptyLabel={t('productSales.chartEmpty')}
            loading={loading}
            error={error}
            onRetry={handleRefresh}
            renderMeta={(row) => (
              <>
                <p className="text-[12.5px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
                  {num(row.quantity)}
                  {row.unit ? <span className="font-normal" style={{ color: ANALYTICS_PALETTE.muted }}> {row.unit}</span> : null}
                </p>
                <p className="text-[11px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                  {formatINR(row.revenue)}
                </p>
              </>
            )}
          />
        </div>

        {/* Zero sales / declining */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <ProductListPanel
            icon={Boxes}
            accent="#4338CA"
            title={t('productSales.zeroSales')}
            subtitle={t('productSales.zeroSalesSub')}
            rows={zeroSalesProducts}
            emptyLabel={t('productSales.chartEmpty')}
            loading={loading}
            error={error}
            onRetry={handleRefresh}
            renderMeta={(row) => (
              <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                {row.category || '—'}
              </p>
            )}
          />

          <ProductListPanel
            icon={ArrowDownRight}
            accent="#DC2626"
            title={t('productSales.decliningTitle')}
            subtitle={t('productSales.decliningSub')}
            rows={decliningProducts}
            emptyLabel={t('productSales.decliningEmpty')}
            loading={loading}
            error={error}
            onRetry={handleRefresh}
            renderMeta={(row) => (
              <>
                <p className="text-[12px] font-semibold" style={{ color: '#DC2626' }}>
                  {t('productSales.decliningLine', { previous: num(row.previousQuantity), current: num(row.quantity) })}
                </p>
                {row.growth?.available && (
                  <p className="text-[11px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                    {formatPercent(row.growth.changePct)}
                  </p>
                )}
              </>
            )}
          />
        </div>

        {/* AI insights */}
        <InsightsPanel insights={insights} productById={productById} loading={loading} error={error} onRetry={handleRefresh} />

        {/* Product performance table */}
        <ProductPerformanceTable products={soldProducts} loading={loading} error={error} onRetry={handleRefresh} />

        {/* Empty state when nothing has been sold at all */}
        {notLoading && !error && !hasData && (
          <div
            className="rounded-2xl border px-5 py-14 flex flex-col items-center gap-2 text-center"
            style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}
          >
            <span className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: ANALYTICS_PALETTE.emeraldSoft }}>
              <Layers size={22} color={ANALYTICS_PALETTE.deepEmerald} />
            </span>
            <p className="text-[15px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
              {t('productSales.emptyTitle')}
            </p>
            <p className="text-[12.5px] max-w-md" style={{ color: ANALYTICS_PALETTE.muted }}>
              {t('productSales.emptyBody')}
            </p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
