import {
  AlertTriangle,
  BadgeIndianRupee,
  BellRing,
  Boxes,
  CalendarClock,
  Hourglass,
  Info,
  PackageCheck,
  PackagePlus,
  PackageX,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Truck,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ChartCard } from '../components/analytics/AnalyticsCharts';
import RangeFilter from '../components/analytics/RangeFilter';
import {
  MonthlyMovementChart,
  MovementByProductChart,
  StockBreakdownBarChart,
} from '../components/inventory/InventoryCharts';
import ProductStockTable from '../components/inventory/ProductStockTable';
import StockHistoryDrawer from '../components/inventory/StockHistoryDrawer';
import StockMovementModal from '../components/inventory/StockMovementModal';
import { useBusiness } from '../context/business-context';
import { useTranslation } from '../i18n/language-context';
import DashboardLayout from '../layouts/DashboardLayout';
import inventoryService from '../services/inventoryService';
import { ANALYTICS_PALETTE, buildRangeParams, todayInputValue } from '../utils/analytics';
import { formatINR } from '../utils/transactions';

const EQUIPMENT_CATEGORIES = ['tractor_services', 'equipment_rental', 'transport', 'workshop'];
const AGRI_CATEGORIES = ['agriculture', 'agricultural_chemicals'];
const AGRI_CHEM = 'agricultural_chemicals';

const INVENTORY_RANGE_PRESETS = [
  { value: 'today', labelKey: 'inventory.rangeToday' },
  { value: 'yesterday', labelKey: 'inventory.rangeYesterday' },
  { value: 'week', labelKey: 'inventory.rangeWeek' },
  { value: 'month', labelKey: 'inventory.rangeMonth' },
  { value: 'lastMonth', labelKey: 'inventory.rangeLastMonth' },
  { value: '3m', labelKey: 'inventory.range3m' },
  { value: '6m', labelKey: 'inventory.range6m' },
  { value: 'year', labelKey: 'inventory.rangeYear' },
  { value: 'custom', labelKey: 'inventory.rangeCustom' },
];

const MOVEMENT_TYPES = [
  { value: 'opening', labelKey: 'movementTypeOpening' },
  { value: 'purchase', labelKey: 'movementTypePurchase' },
  { value: 'sale', labelKey: 'movementTypeSale' },
  { value: 'adjustment', labelKey: 'movementTypeAdjustment' },
  { value: 'return_in', labelKey: 'movementTypeReturnIn' },
  { value: 'return_out', labelKey: 'movementTypeReturnOut' },
  { value: 'bill_cancel', labelKey: 'movementTypeBillCancel' },
  { value: 'bill_delete', labelKey: 'movementTypeBillDelete' },
];

const monthStartInput = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};
const num = (value) => Number(value || 0).toLocaleString('en-IN');
const fmtDate = (value) => {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return '—';
  }
};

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
      <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${accent}1A` }}>
        <Icon size={18} color={accent} />
      </div>
      <p className="text-[21px] sm:text-[23px] font-bold leading-tight mt-2.5" style={{ color: ANALYTICS_PALETTE.darkText }}>
        {loading ? <span className="inline-block h-6 w-20 rounded-md bg-stone-200/70 animate-pulse align-middle" /> : value}
      </p>
      <p className="text-[12.5px] font-medium mt-0.5" style={{ color: ANALYTICS_PALETTE.muted }}>{label}</p>
      {sublabel && !loading && (
        <p className="text-[11px] mt-0.5" style={{ color: ANALYTICS_PALETTE.muted }}>{sublabel}</p>
      )}
    </div>
  );
}

// ─── Compact list panel ──────────────────────────────────────────────────────

function ListPanel({ title, subtitle, rows, emptyLabel, renderMeta, loading, error, onRetry, icon: Icon, accent, onRowClick }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-2xl border overflow-hidden" style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}>
      <div className="flex items-center gap-2 px-5 py-3.5 border-b" style={{ borderColor: ANALYTICS_PALETTE.line }}>
        {Icon && (
          <span className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${accent}1A` }}>
            <Icon size={15} color={accent} />
          </span>
        )}
        <div>
          <h3 className="text-[14.5px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>{title}</h3>
          {subtitle && <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{subtitle}</p>}
        </div>
      </div>

      {loading ? (
        <div className="p-4 space-y-2">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-8 rounded-lg bg-stone-100 animate-pulse" />)}
        </div>
      ) : error ? (
        <div className="px-5 py-10 flex flex-col items-center gap-2 text-center">
          <AlertTriangle size={22} color={ANALYTICS_PALETTE.danger} />
          {onRetry && (
            <button type="button" onClick={onRetry} className="text-[12.5px] font-semibold underline" style={{ color: ANALYTICS_PALETTE.deepEmerald }}>
              {t('inventory.retry')}
            </button>
          )}
        </div>
      ) : rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-[12.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{emptyLabel}</p>
      ) : (
        <ul className="divide-y max-h-[300px] overflow-y-auto" style={{ borderColor: ANALYTICS_PALETTE.line }}>
          {rows.map((row, index) => (
            <li key={row._id || index}
              className={`flex items-center gap-3 px-5 py-2.5 ${onRowClick ? 'cursor-pointer' : ''}`}
              onClick={onRowClick ? () => onRowClick(row) : undefined}>
              <div className="flex-1 min-w-0">
                <p className="text-[12.5px] font-medium truncate" style={{ color: ANALYTICS_PALETTE.darkText }}>{row.name}</p>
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

// ─── Alerts panel ────────────────────────────────────────────────────────────

function AlertGroup({ icon: Icon, accent, title, subtitle, rows, renderMeta, emptyLabel }) {
  return (
    <div className="rounded-xl border" style={{ borderColor: ANALYTICS_PALETTE.line }}>
      <div className="flex items-center gap-2 px-3.5 py-2.5 border-b" style={{ borderColor: ANALYTICS_PALETTE.line, background: '#FAFAF7' }}>
        <Icon size={15} color={accent} />
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>{title}</p>
          {subtitle && <p className="text-[10.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{subtitle}</p>}
        </div>
        <span className="text-[12px] font-bold px-2 py-0.5 rounded-full" style={{ background: `${accent}1A`, color: accent }}>
          {rows.length}
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="px-3.5 py-3 text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{emptyLabel}</p>
      ) : (
        <ul className="divide-y max-h-[190px] overflow-y-auto" style={{ borderColor: ANALYTICS_PALETTE.line }}>
          {rows.slice(0, 8).map((row) => (
            <li key={row._id} className="flex items-center gap-2 px-3.5 py-2">
              <p className="text-[12px] flex-1 min-w-0 truncate" style={{ color: ANALYTICS_PALETTE.darkText }}>{row.name}</p>
              <div className="text-right flex-shrink-0">{renderMeta(row)}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── AI insights panel ───────────────────────────────────────────────────────

function InsightsPanel({ insights, rangeDays, loading, error, onRetry }) {
  const { t } = useTranslation();
  const rows = useMemo(() => {
    if (!insights) return [];
    const out = [];
    (insights.outOfStock || []).slice(0, 2).forEach((p) => out.push({
      icon: PackageX, accent: '#DC2626',
      text: t('inventory.insightOutOfStock', { name: p.name, sold: num(p.soldQuantity), unit: p.unit || '' }),
    }));
    (insights.lowStock || []).slice(0, 2).forEach((p) => out.push({
      icon: PackageCheck, accent: '#B45309',
      text: t('inventory.insightLowStock', { name: p.name, qty: num(p.stockQuantity), unit: p.unit || '', min: num(p.minStockLevel) }),
    }));
    (insights.increasingDemand || []).slice(0, 2).forEach((p) => out.push({
      icon: TrendingUp, accent: '#047857',
      text: t('inventory.insightIncreasing', { name: p.name }),
    }));
    (insights.unsold || []).slice(0, 1).forEach((p) => out.push({
      icon: Hourglass, accent: '#4338CA',
      text: t('inventory.insightUnsold', { name: p.name, days: num(rangeDays) }),
    }));
    (insights.expiring || []).slice(0, 1).forEach((p) => out.push({
      icon: CalendarClock, accent: '#B45309',
      text: t('inventory.insightExpiring', { name: p.name, days: num(p.daysToExpiry) }),
    }));
    (insights.expired || []).slice(0, 1).forEach((p) => out.push({
      icon: CalendarClock, accent: '#DC2626',
      text: t('inventory.insightExpired', { name: p.name, days: num(p.daysSinceExpiry) }),
    }));
    (insights.highestStockValue || []).slice(0, 1).forEach((p) => out.push({
      icon: BadgeIndianRupee, accent: ANALYTICS_PALETTE.deepEmerald,
      text: t('inventory.insightHighestValue', { name: p.name, value: formatINR(p.stockValue) }),
    }));
    return out.slice(0, 7);
  }, [insights, rangeDays, t]);

  return (
    <div className="rounded-2xl border overflow-hidden" style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}>
      <div className="flex items-center gap-2.5 px-5 py-3.5 border-b"
        style={{ background: `linear-gradient(135deg, #FFFFFF 60%, ${ANALYTICS_PALETTE.goldSoft})`, borderColor: ANALYTICS_PALETTE.line }}>
        <span className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: ANALYTICS_PALETTE.deepEmerald }}>
          <Sparkles size={16} color="#FFFFFF" />
        </span>
        <div>
          <h3 className="text-[15px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>{t('inventory.insightsTitle')}</h3>
          <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.insightsSub')}</p>
        </div>
      </div>

      {loading ? (
        <div className="p-5 space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-9 rounded-lg bg-stone-100 animate-pulse" />)}
        </div>
      ) : error ? (
        <div className="px-5 py-10 flex flex-col items-center gap-2 text-center">
          <AlertTriangle size={22} color={ANALYTICS_PALETTE.danger} />
          <button type="button" onClick={onRetry} className="text-[12.5px] font-semibold underline" style={{ color: ANALYTICS_PALETTE.deepEmerald }}>
            {t('inventory.retry')}
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-[12.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.insightNone')}</p>
      ) : (
        <>
          <ul className="divide-y" style={{ borderColor: ANALYTICS_PALETTE.line }}>
            {rows.map((row, i) => (
              <li key={i} className="flex gap-3 px-5 py-3">
                <span className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5" style={{ background: `${row.accent}1A` }}>
                  <row.icon size={15} color={row.accent} />
                </span>
                <p className="text-[13px] font-medium" style={{ color: ANALYTICS_PALETTE.darkText }}>{row.text}</p>
              </li>
            ))}
          </ul>
          <p className="px-5 py-2.5 border-t text-[11px] flex items-center gap-1" style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.muted }}>
            <Info size={11} /> {t('inventory.insightNote')}
          </p>
        </>
      )}
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function InventoryPage() {
  const { t } = useTranslation();
  const { activeBusiness } = useBusiness();

  const [tab, setTab] = useState('dashboard');
  const [preset, setPreset] = useState('month');
  const [customStart, setCustomStart] = useState(monthStartInput());
  const [customEnd, setCustomEnd] = useState(todayInputValue());
  const [applied, setApplied] = useState({ preset: 'month' });
  const [refreshTick, setRefreshTick] = useState(0);

  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState(false);

  const [products, setProducts] = useState(null);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState(false);

  const [movements, setMovements] = useState(null);
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [movementsError, setMovementsError] = useState(false);
  const [movPage, setMovPage] = useState(1);
  const [movType, setMovType] = useState('');

  const [catalogue, setCatalogue] = useState([]);
  const [modal, setModal] = useState(null);
  const [historyProduct, setHistoryProduct] = useState(null);

  const rangeParams = useMemo(
    () => buildRangeParams(applied.preset, applied.startDate, applied.endDate),
    [applied]
  );

  // Catalogue (for the add-stock picker) — loaded once.
  useEffect(() => {
    let cancelled = false;
    inventoryService.getCatalogue()
      .then((res) => { if (!cancelled) setCatalogue(res.data?.services || []); })
      .catch(() => { if (!cancelled) setCatalogue([]); });
    return () => { cancelled = true; };
  }, [refreshTick]);

  // Overview (dashboard + analytics).
  useEffect(() => {
    let cancelled = false;
    inventoryService.getOverview(rangeParams)
      .then((res) => { if (cancelled) return; setOverview(res.data); setOverviewError(false); })
      .catch(() => { if (!cancelled) setOverviewError(true); })
      .finally(() => { if (!cancelled) setOverviewLoading(false); });
    return () => { cancelled = true; };
  }, [rangeParams, refreshTick]);

  // Product stock table — only while its tab is open.
  useEffect(() => {
    if (tab !== 'products') return undefined;
    let cancelled = false;
    inventoryService.getProducts(rangeParams)
      .then((res) => { if (cancelled) return; setProducts(res.data); setProductsError(false); })
      .catch(() => { if (!cancelled) setProductsError(true); })
      .finally(() => { if (!cancelled) setProductsLoading(false); });
    return () => { cancelled = true; };
  }, [tab, rangeParams, refreshTick]);

  // Movement history — only while its tab is open.
  useEffect(() => {
    if (tab !== 'movements') return undefined;
    let cancelled = false;
    inventoryService.getMovements({ ...rangeParams, page: movPage, limit: 20, type: movType })
      .then((res) => { if (cancelled) return; setMovements(res.data); setMovementsError(false); })
      .catch(() => { if (!cancelled) setMovementsError(true); })
      .finally(() => { if (!cancelled) setMovementsLoading(false); });
    return () => { cancelled = true; };
  }, [tab, rangeParams, refreshTick, movPage, movType]);

  const setAllLoading = () => {
    setOverviewLoading(true);
    if (tab === 'products') setProductsLoading(true);
    if (tab === 'movements') setMovementsLoading(true);
  };

  const handlePresetChange = (value) => {
    setPreset(value);
    if (value !== 'custom') {
      setAllLoading();
      setApplied({ preset: value });
    }
  };
  const handleApplyCustom = () => {
    if (!customStart || !customEnd) return;
    setAllLoading();
    setApplied({ preset: 'custom', startDate: customStart, endDate: customEnd });
  };
  const handleRefresh = () => {
    setAllLoading();
    setRefreshTick((x) => x + 1);
  };
  const handleTab = (value) => {
    if (value === tab) return;
    setTab(value);
    if (value === 'products' && !products) setProductsLoading(true);
    if (value === 'movements' && !movements) setMovementsLoading(true);
  };
  const handleSaved = () => {
    setModal(null);
    setOverviewLoading(true);
    setProductsLoading(tab === 'products');
    setRefreshTick((x) => x + 1);
  };
  const handleRowAction = (action, row) => {
    if (action === 'history') setHistoryProduct(row);
    else setModal({ mode: action, product: row });
  };

  const summary = overview?.summary;
  const alerts = overview?.alerts;
  const analytics = overview?.analytics;
  const insights = overview?.insights;
  const rangeDays = overview?.range?.days ?? 0;
  const hasData = Boolean(overview?.hasData);
  const notLoading = !overviewLoading;

  const categoryWise = analytics?.categoryWise || [];
  const brandWise = analytics?.brandWise || [];
  const monthlyTrend = analytics?.monthlyTrend || [];
  const movementByProduct = analytics?.movementByProduct || [];
  const valuation = analytics?.valuation;

  const isEquipmentBusiness = EQUIPMENT_CATEGORIES.includes(activeBusiness?.category);
  const isAgriBusiness = AGRI_CATEGORIES.includes(activeBusiness?.category);
  const isAgriChem = activeBusiness?.category === AGRI_CHEM;

  const rangeLabel = overview?.range?.label;

  const tabs = [
    { value: 'dashboard', labelKey: 'inventory.tabDashboard' },
    { value: 'products', labelKey: 'inventory.tabProducts' },
    { value: 'movements', labelKey: 'inventory.tabMovements' },
  ];

  const movementTypeName = (type) => {
    const found = MOVEMENT_TYPES.find((m) => m.value === type);
    return found ? t(`inventory.${found.labelKey}`) : type;
  };

  return (
    <DashboardLayout breadcrumb={t('inventory.breadcrumb')}>
      <div className="space-y-5">
        {/* Header */}
        <div className="rounded-2xl border p-5"
          style={{
            background: `linear-gradient(135deg, ${ANALYTICS_PALETTE.warmWhite} 0%, #FFFFFF 55%, ${ANALYTICS_PALETTE.goldSoft} 100%)`,
            borderColor: ANALYTICS_PALETTE.line,
          }}>
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: ANALYTICS_PALETTE.deepEmerald }}>
                <Boxes size={22} color="#FFFFFF" />
              </div>
              <div>
                <h1 className="text-[22px] sm:text-[25px] font-bold leading-tight" style={{ color: ANALYTICS_PALETTE.darkText }}>
                  {t('inventory.title')}
                </h1>
                <p className="text-[12.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.subtitle')}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-start lg:self-auto">
              <button type="button" onClick={() => setModal({ mode: 'add', product: null })}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-semibold text-white"
                style={{ background: ANALYTICS_PALETTE.deepEmerald }}>
                <PackagePlus size={14} /> {t('inventory.actionAdd')}
              </button>
              <button type="button" onClick={handleRefresh}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-semibold border"
                style={{ color: ANALYTICS_PALETTE.deepEmerald, borderColor: ANALYTICS_PALETTE.line, background: '#FFFFFF' }}>
                <RefreshCw size={14} className={overviewLoading ? 'animate-spin' : ''} /> {t('inventory.refresh')}
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-2 mt-4">
            {tabs.map((tb) => {
              const active = tab === tb.value;
              return (
                <button key={tb.value} type="button" onClick={() => handleTab(tb.value)}
                  className="px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold border transition"
                  style={active
                    ? { background: ANALYTICS_PALETTE.deepEmerald, color: '#FFFFFF', borderColor: ANALYTICS_PALETTE.deepEmerald }
                    : { background: '#FFFFFF', color: ANALYTICS_PALETTE.darkText, borderColor: ANALYTICS_PALETTE.line }}>
                  {t(tb.labelKey)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category-aware note */}
        {isAgriChem && (
          <div className="flex items-start gap-2.5 rounded-2xl border px-4 py-3" style={{ background: ANALYTICS_PALETTE.goldSoft, borderColor: '#EBD9B4' }}>
            <CalendarClock size={16} className="mt-0.5 flex-shrink-0" style={{ color: '#92400E' }} />
            <p className="text-[12.5px]" style={{ color: '#78350F' }}>{t('inventory.agriNote')}</p>
          </div>
        )}
        {isEquipmentBusiness && (
          <div className="flex items-start gap-2.5 rounded-2xl border px-4 py-3" style={{ background: 'var(--primary-soft)', borderColor: '#BFDBFE' }}>
            <Truck size={16} className="mt-0.5 flex-shrink-0" style={{ color: '#1D4ED8' }} />
            <p className="text-[12.5px]" style={{ color: '#1E3A8A' }}>{t('inventory.equipmentNote')}</p>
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
          disabled={overviewLoading}
          rangeLabel={rangeLabel}
          presets={INVENTORY_RANGE_PRESETS}
          namespace="inventory"
        />

        {/* Error banner */}
        {overviewError && !overviewLoading && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3" style={{ background: 'var(--danger-soft)', borderColor: '#FECACA' }}>
            <p className="text-[13px] font-medium" style={{ color: '#991B1B' }}>{t('inventory.errorTitle')}</p>
            <button type="button" onClick={handleRefresh} className="text-[12.5px] font-semibold underline flex-shrink-0" style={{ color: '#991B1B' }}>
              {t('inventory.retry')}
            </button>
          </div>
        )}

        {/* ─── DASHBOARD ─────────────────────────────────────────────────── */}
        {tab === 'dashboard' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <KpiCard icon={Boxes} label={t('inventory.kpiProducts')} value={num(summary?.totalProducts)} sublabel={t('inventory.kpiProductsSub')} accent={ANALYTICS_PALETTE.deepEmerald} loading={overviewLoading} />
              <KpiCard icon={PackageCheck} label={t('inventory.kpiQuantity')} value={num(summary?.totalQuantity)} sublabel={t('inventory.kpiQuantitySub')} accent="#0F766E" loading={overviewLoading} />
              <KpiCard icon={BadgeIndianRupee} label={t('inventory.kpiValue')} value={formatINR(summary?.totalStockValue)} sublabel={t('inventory.kpiValueSub')} accent="#B45309" loading={overviewLoading} />
              <KpiCard icon={PackageX} label={t('inventory.kpiLow')} value={num(summary?.lowStockCount)} sublabel={t('inventory.kpiLowSub')} accent="#B45309" loading={overviewLoading} />
              <KpiCard icon={PackageX} label={t('inventory.kpiOut')} value={num(summary?.outOfStockCount)} sublabel={t('inventory.kpiOutSub')} accent="#DC2626" loading={overviewLoading} />
              <KpiCard icon={Zap} label={t('inventory.kpiFast')} value={num(summary?.fastMovingCount)} sublabel={t('inventory.kpiFastSub')} accent="#047857" loading={overviewLoading} />
              <KpiCard icon={TrendingDown} label={t('inventory.kpiSlow')} value={num(summary?.slowMovingCount)} sublabel={t('inventory.kpiSlowSub')} accent="#4338CA" loading={overviewLoading} />
              <KpiCard icon={Hourglass} label={t('inventory.kpiUnsold')} value={num(summary?.unsoldCount)} sublabel={t('inventory.kpiUnsoldSub')} accent="#6B7280" loading={overviewLoading} />
            </div>

            {/* Alerts */}
            <div className="rounded-2xl border overflow-hidden" style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}>
              <div className="flex items-center gap-2 px-5 py-3.5 border-b" style={{ borderColor: ANALYTICS_PALETTE.line }}>
                <BellRing size={16} color={ANALYTICS_PALETTE.deepEmerald} />
                <div>
                  <h3 className="text-[15px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>{t('inventory.alertsTitle')}</h3>
                  <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.alertsSub')}</p>
                </div>
              </div>
              {overviewLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 p-4">
                  {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-24 rounded-xl bg-stone-100 animate-pulse" />)}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 p-4">
                  <AlertGroup icon={PackageCheck} accent="#B45309" title={t('inventory.lowStockTitle')}
                    rows={alerts?.lowStock || []} emptyLabel={t('inventory.alertNone')}
                    renderMeta={(row) => (
                      <span className="text-[11.5px] font-semibold" style={{ color: '#92400E' }}>
                        {num(row.stockQuantity)} / {t('inventory.minLevelLabel', { qty: num(row.minStockLevel) })}
                      </span>
                    )} />
                  <AlertGroup icon={PackageX} accent="#DC2626" title={t('inventory.outOfStockTitle')}
                    rows={alerts?.outOfStock || []} emptyLabel={t('inventory.alertNone')}
                    renderMeta={(row) => (
                      <span className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                        {t('inventory.soldInPeriod', { qty: num(row.soldQuantity), unit: row.unit || '' })}
                      </span>
                    )} />
                  {(isAgriBusiness || (alerts?.expiring?.length || 0) > 0 || (alerts?.expired?.length || 0) > 0) && (
                    <AlertGroup icon={CalendarClock} accent="#B45309" title={t('inventory.expiringTitle')}
                      subtitle={t('inventory.expiringSub', { days: num(alerts?.expiryAlertDays ?? 30) })}
                      rows={alerts?.expiring || []} emptyLabel={t('inventory.alertNone')}
                      renderMeta={(row) => (
                        <span className="text-[11.5px] font-semibold" style={{ color: '#92400E' }}>
                          {t('inventory.expiryDaysLeft', { days: num(row.daysToExpiry) })}
                        </span>
                      )} />
                  )}
                  {(alerts?.expired?.length || 0) > 0 && (
                    <AlertGroup icon={AlertTriangle} accent="#DC2626" title={t('inventory.expiredTitle')}
                      rows={alerts?.expired || []} emptyLabel={t('inventory.alertNone')}
                      renderMeta={(row) => (
                        <span className="text-[11.5px] font-semibold" style={{ color: '#DC2626' }}>
                          {t('inventory.expiredDaysAgo', { days: num(row.daysSinceExpiry) })}
                        </span>
                      )} />
                  )}
                  <AlertGroup icon={Truck} accent="#4338CA" title={t('inventory.restockTitle')}
                    rows={alerts?.restock || []} emptyLabel={t('inventory.alertNone')}
                    renderMeta={(row) => (
                      <span className="text-[11.5px] font-semibold" style={{ color: '#4338CA' }}>
                        {t('inventory.restockSuggested', { qty: num(row.suggestedQuantity), unit: row.unit || '' })}
                      </span>
                    )} />
                </div>
              )}
            </div>

            {/* Charts row 1 */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <ChartCard title={t('inventory.chartCategoryTitle')} subtitle={t('inventory.chartCategorySub')}
                loading={overviewLoading} error={overviewError} empty={notLoading && categoryWise.length === 0} onRetry={handleRefresh} height={300}>
                <StockBreakdownBarChart data={categoryWise} dataKey="value" name={t('inventory.seriesValue')} />
              </ChartCard>
              <ChartCard title={t('inventory.chartBrandTitle')} subtitle={t('inventory.chartBrandSub')}
                loading={overviewLoading} error={overviewError} empty={notLoading && brandWise.length === 0} onRetry={handleRefresh} height={300}>
                <StockBreakdownBarChart data={brandWise} dataKey="value" name={t('inventory.seriesValue')} />
              </ChartCard>
            </div>

            {/* Monthly trend */}
            <ChartCard title={t('inventory.chartTrendTitle')} subtitle={t('inventory.chartTrendSub')}
              loading={overviewLoading} error={overviewError} empty={notLoading && monthlyTrend.length === 0} onRetry={handleRefresh} height={320}>
              <MonthlyMovementChart data={monthlyTrend}
                inboundName={t('inventory.seriesInbound')} outboundName={t('inventory.seriesOutbound')} netName={t('inventory.seriesNet')} />
            </ChartCard>

            {/* Movement by product */}
            <ChartCard title={t('inventory.chartMovementTitle')} subtitle={t('inventory.chartMovementSub')} action={
              <p className="text-[11px] max-w-[240px] text-right" style={{ color: ANALYTICS_PALETTE.muted }}>
                {t('inventory.movingBasis', { avg: num(analytics?.movingBasis?.averageQuantity), count: num(analytics?.movingBasis?.soldProductCount) })}
              </p>
            } loading={overviewLoading} error={overviewError} empty={notLoading && movementByProduct.length === 0} onRetry={handleRefresh} height={320}>
              <MovementByProductChart data={movementByProduct}
                inboundName={t('inventory.seriesInbound')} outboundName={t('inventory.seriesOutbound')} />
            </ChartCard>

            {/* Moving lists */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              <ListPanel icon={Zap} accent="#047857" title={t('inventory.fastMoving')} subtitle={t('inventory.fastMovingSub')}
                rows={analytics?.fastMoving || []} emptyLabel={t('inventory.listEmpty')}
                loading={overviewLoading} error={overviewError} onRetry={handleRefresh}
                renderMeta={(row) => (
                  <p className="text-[12.5px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
                    {num(row.soldQuantity)}{row.unit ? <span className="font-normal" style={{ color: ANALYTICS_PALETTE.muted }}> {row.unit}</span> : null}
                  </p>
                )} />
              <ListPanel icon={TrendingDown} accent="#4338CA" title={t('inventory.slowMoving')} subtitle={t('inventory.slowMovingSub')}
                rows={analytics?.slowMoving || []} emptyLabel={t('inventory.listEmpty')}
                loading={overviewLoading} error={overviewError} onRetry={handleRefresh}
                renderMeta={(row) => (
                  <p className="text-[12.5px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
                    {num(row.soldQuantity)}{row.unit ? <span className="font-normal" style={{ color: ANALYTICS_PALETTE.muted }}> {row.unit}</span> : null}
                  </p>
                )} />
              <ListPanel icon={Hourglass} accent="#6B7280" title={t('inventory.unsoldTitle')} subtitle={t('inventory.unsoldSub')}
                rows={analytics?.unsold || []} emptyLabel={t('inventory.listEmpty')}
                loading={overviewLoading} error={overviewError} onRetry={handleRefresh}
                renderMeta={(row) => (
                  <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                    {num(row.stockQuantity)}{row.unit ? ` ${row.unit}` : ''}
                  </p>
                )} />
            </div>

            {/* Valuation + Insights */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="rounded-2xl border p-5" style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}>
                <div className="flex items-center gap-2">
                  <BadgeIndianRupee size={16} color={ANALYTICS_PALETTE.deepEmerald} />
                  <div>
                    <h3 className="text-[15px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>{t('inventory.valuationTitle')}</h3>
                    <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.valuationSub')}</p>
                  </div>
                </div>
                {overviewLoading ? (
                  <div className="h-28 mt-3 rounded-xl bg-stone-100 animate-pulse" />
                ) : (
                  <>
                    <p className="text-[26px] font-bold mt-3" style={{ color: ANALYTICS_PALETTE.darkText }}>
                      {formatINR(valuation?.totalValue || 0)}
                    </p>
                    <p className="text-[11.5px] mt-1" style={{ color: ANALYTICS_PALETTE.muted }}>
                      {t('inventory.valuationBasis', { basis: valuation?.basis || 'costPrice' })}
                    </p>
                    <div className="grid grid-cols-3 gap-2 mt-3">
                      <div className="rounded-xl px-3 py-2" style={{ background: ANALYTICS_PALETTE.emeraldSoft }}>
                        <p className="text-[10.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.valuationTotal')}</p>
                        <p className="text-[14px] font-bold" style={{ color: '#047857' }}>{formatINR(valuation?.totalValue || 0)}</p>
                      </div>
                      <div className="rounded-xl px-3 py-2" style={{ background: '#FAFAF7' }}>
                        <p className="text-[10.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.valuationValued')}</p>
                        <p className="text-[14px] font-bold" style={{ color: ANALYTICS_PALETTE.darkText }}>{num(valuation?.valuedProductCount)}</p>
                      </div>
                      <div className="rounded-xl px-3 py-2" style={{ background: '#FAFAF7' }}>
                        <p className="text-[10.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.valuationUnpriced')}</p>
                        <p className="text-[14px] font-bold" style={{ color: '#B45309' }}>{num(valuation?.unpricedProductCount)}</p>
                      </div>
                    </div>
                    {(valuation?.topValueProducts || []).length > 0 && (
                      <ul className="divide-y mt-3" style={{ borderColor: ANALYTICS_PALETTE.line }}>
                        {valuation.topValueProducts.map((row) => (
                          <li key={row._id} className="flex items-center justify-between gap-2 py-1.5">
                            <span className="text-[12px] truncate" style={{ color: ANALYTICS_PALETTE.darkText }}>{row.name}</span>
                            <span className="text-[12px] font-semibold flex-shrink-0" style={{ color: ANALYTICS_PALETTE.deepEmerald }}>
                              {formatINR(row.stockValue)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>

              <InsightsPanel insights={insights} rangeDays={rangeDays} loading={overviewLoading} error={overviewError} onRetry={handleRefresh} />
            </div>

            {/* Empty state */}
            {notLoading && !overviewError && !hasData && (
              <div className="rounded-2xl border px-5 py-14 flex flex-col items-center gap-2 text-center"
                style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}>
                <span className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: ANALYTICS_PALETTE.emeraldSoft }}>
                  <Boxes size={22} color={ANALYTICS_PALETTE.deepEmerald} />
                </span>
                <p className="text-[15px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>{t('inventory.emptyTitle')}</p>
                <p className="text-[12.5px] max-w-md" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.emptyBody')}</p>
                <div className="flex gap-2 mt-1">
                  <button type="button" onClick={() => setModal({ mode: 'add', product: null })}
                    className="px-3.5 py-2 rounded-xl text-[12.5px] font-semibold text-white" style={{ background: ANALYTICS_PALETTE.deepEmerald }}>
                    {t('inventory.actionAdd')}
                  </button>
                  <button type="button" onClick={() => handleTab('products')}
                    className="px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border"
                    style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText, background: '#FFFFFF' }}>
                    {t('inventory.emptyCta')}
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* ─── PRODUCTS ──────────────────────────────────────────────────── */}
        {tab === 'products' && (
          <>
            {notLoading && !overviewError && !overviewLoading && (products?.products || []).length === 0 && (
              <div className="flex items-start gap-2.5 rounded-2xl border px-4 py-3" style={{ background: ANALYTICS_PALETTE.emeraldSoft, borderColor: '#A7F3D0' }}>
                <Info size={16} className="mt-0.5 flex-shrink-0" style={{ color: '#065F46' }} />
                <p className="text-[12.5px]" style={{ color: '#065F46' }}>{t('inventory.emptyBody')}</p>
              </div>
            )}
            <ProductStockTable
              products={products?.products || []}
              loading={productsLoading}
              error={productsError}
              onRetry={handleRefresh}
              onAction={handleRowAction}
            />
          </>
        )}

        {/* ─── MOVEMENTS ─────────────────────────────────────────────────── */}
        {tab === 'movements' && (
          <div className="rounded-2xl border overflow-hidden" style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}>
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b" style={{ borderColor: ANALYTICS_PALETTE.line }}>
              <div>
                <h3 className="text-[15px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>{t('inventory.historyTitle')}</h3>
                <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.activityWindow')}</p>
              </div>
              <select
                value={movType}
                onChange={(e) => { setMovementsLoading(true); setMovPage(1); setMovType(e.target.value); }}
                className="px-3 py-2 rounded-xl border text-[12.5px] outline-none bg-white"
                style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText }}>
                <option value="">{t('inventory.typeFilterAll')}</option>
                {MOVEMENT_TYPES.map((m) => <option key={m.value} value={m.value}>{t(`inventory.${m.labelKey}`)}</option>)}
              </select>
            </div>

            {movementsError ? (
              <div className="px-5 py-12 flex flex-col items-center gap-2 text-center">
                <AlertTriangle size={24} color={ANALYTICS_PALETTE.danger} />
                <p className="text-[13px]" style={{ color: ANALYTICS_PALETTE.darkText }}>{t('inventory.errorTitle')}</p>
                <button type="button" onClick={handleRefresh} className="text-[12.5px] font-semibold underline" style={{ color: ANALYTICS_PALETTE.deepEmerald }}>
                  {t('inventory.retry')}
                </button>
              </div>
            ) : movementsLoading ? (
              <div className="p-5 space-y-2.5">
                {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-9 rounded-lg bg-stone-100 animate-pulse" />)}
              </div>
            ) : (movements?.movements || []).length === 0 ? (
              <p className="px-5 py-12 text-center text-[12.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>{t('inventory.historyNoRecords')}</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr style={{ background: '#FAFAF7' }}>
                        {[
                          { key: 'date', label: t('inventory.fieldDate'), align: 'left' },
                          { key: 'product', label: t('inventory.colProduct'), align: 'left' },
                          { key: 'type', label: t('inventory.fieldType'), align: 'left' },
                          { key: 'qty', label: t('inventory.fieldQuantity'), align: 'right' },
                          { key: 'balance', label: t('inventory.historyBalAfter'), align: 'right' },
                          { key: 'reason', label: t('inventory.fieldReason'), align: 'left' },
                        ].map((col) => (
                          <th key={col.key} className="px-3 py-3 text-[11.5px] font-semibold whitespace-nowrap"
                            style={{ color: ANALYTICS_PALETTE.muted, textAlign: col.align, borderBottom: `1px solid ${ANALYTICS_PALETTE.line}` }}>
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(movements.movements || []).map((m) => {
                        const inbound = m.direction === 'in';
                        return (
                          <tr key={m._id} style={{ borderBottom: `1px solid ${ANALYTICS_PALETTE.line}` }}>
                            <td className="px-3 py-2.5 text-[12.5px] whitespace-nowrap" style={{ color: ANALYTICS_PALETTE.muted }}>{fmtDate(m.movementDate)}</td>
                            <td className="px-3 py-2.5 text-[12.5px] whitespace-nowrap font-medium" style={{ color: ANALYTICS_PALETTE.darkText }}>{m.serviceName}</td>
                            <td className="px-3 py-2.5 text-[12.5px] whitespace-nowrap" style={{ color: ANALYTICS_PALETTE.muted }}>{movementTypeName(m.type)}</td>
                            <td className="px-3 py-2.5 text-[12.5px] whitespace-nowrap text-right font-semibold" style={{ color: inbound ? '#047857' : '#B45309' }}>
                              {inbound ? '+' : '−'}{num(m.quantity)}{m.unit ? ` ${m.unit}` : ''}
                            </td>
                            <td className="px-3 py-2.5 text-[12.5px] whitespace-nowrap text-right" style={{ color: ANALYTICS_PALETTE.muted }}>
                              {m.balanceAfter == null ? '—' : num(m.balanceAfter)}
                            </td>
                            <td className="px-3 py-2.5 text-[12.5px] max-w-[220px] truncate" style={{ color: ANALYTICS_PALETTE.muted }}>{m.reason || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t" style={{ borderColor: ANALYTICS_PALETTE.line }}>
                  <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                    {t('inventory.pageInfo', { page: movements?.page || 1, total: movements?.totalPages || 1 })}
                  </p>
                  <div className="flex items-center gap-2">
                    <button type="button" disabled={(movements?.page || 1) <= 1}
                      onClick={() => { setMovementsLoading(true); setMovPage((p) => Math.max(1, p - 1)); }}
                      className="px-2.5 py-1.5 rounded-lg border text-[12px] font-semibold disabled:opacity-40"
                      style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText }}>
                      {t('inventory.pagePrev')}
                    </button>
                    <button type="button" disabled={(movements?.page || 1) >= (movements?.totalPages || 1)}
                      onClick={() => { setMovementsLoading(true); setMovPage((p) => p + 1); }}
                      className="px-2.5 py-1.5 rounded-lg border text-[12px] font-semibold disabled:opacity-40"
                      style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText }}>
                      {t('inventory.pageNext')}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {modal && (
        <StockMovementModal
          mode={modal.mode}
          product={modal.product}
          catalogue={catalogue}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}
      {historyProduct && (
        <StockHistoryDrawer product={historyProduct} onClose={() => setHistoryProduct(null)} />
      )}
    </DashboardLayout>
  );
}
