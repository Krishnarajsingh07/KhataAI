import {
  AlertCircle,
  Edit3,
  Eye,
  FileText,
  IndianRupee,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
  TrendingDown,
  TrendingUp,
  XCircle,
  ArrowDownLeft,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BillPreviewModal      from '../components/billing/BillPreviewModal';
import CancelBillModal       from '../components/billing/CancelBillModal';
import CollectPaymentModal   from '../components/billing/CollectPaymentModal';
import ServiceFormModal      from '../components/billing/ServiceFormModal';
import EquipmentFormModal    from '../components/billing/EquipmentFormModal';
import Toast                 from '../components/ui/Toast';
import DashboardLayout       from '../layouts/DashboardLayout';
import billingService        from '../services/billingService';
import equipmentService      from '../services/equipmentService';
import apiErrorMessage       from '../utils/apiErrorMessage';
import { unitDisplayLabel }  from '../components/billing/serviceUnits';
import { useBusiness }        from '../context/business-context';

// ─── Helpers ───────────────────────────────────────────────────────────────

const fmtINR = (n) =>
  `₹${(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

const STATUS_BADGE = {
  paid:    { bg: '#ECFDF5', color: '#065F46',  label: 'Paid' },
  partial: { bg: '#FEF9EE', color: '#92400E',  label: 'Partial' },
  unpaid:  { bg: '#FEF2F2', color: '#991B1B',  label: 'Unpaid' },
};

// ─── Summary Card ──────────────────────────────────────────────────────────

function SummaryCard({ icon: Icon, label, value, iconBg, iconColor, accent }) {
  return (
    <div className="bg-white rounded-2xl p-5 relative overflow-hidden"
      style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}>
      <div className="absolute top-0 left-0 right-0 h-0.5 rounded-t-2xl" style={{ background: accent }} />
      <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4" style={{ background: iconBg }}>
        <Icon size={19} style={{ color: iconColor }} strokeWidth={2.5} />
      </div>
      <p className="text-[26px] font-bold leading-none mb-1" style={{ color: 'var(--text)', letterSpacing: '-0.03em' }}>{value}</p>
      <p className="text-[12.5px] font-medium" style={{ color: 'var(--muted)' }}>{label}</p>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────

export default function SmartBillingPage() {
  const navigate = useNavigate();
  const { terminology, isTractor, version, activeBusinessId } = useBusiness();
  const term = terminology || {};
  // Shop businesses bill "Products / Items"; tractor businesses bill "Services"
  // performed using equipment. Same page, business-correct wording.
  const catalogueTitle = isTractor ? (term.services || 'Services') : (term.items || 'Products');
  const catalogueNoun  = isTractor ? (term.service || 'Service')  : (term.item || 'Product');
  const pageTitle      = term.billing || 'Smart Billing';

  const [summary,  setSummary]  = useState({ totalBills: 0, totalRevenue: 0, totalCollected: 0, totalPending: 0 });
  const [services, setServices] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [bills,    setBills]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  // A failed request must never look like "no data" — the real reason is shown.
  const [loadError,    setLoadError]    = useState('');
  const [catalogueError, setCatalogueError] = useState('');

  // Filters (Phase 9) — all resolved server-side, scoped to the active business.
  const [search,   setSearch]   = useState('');
  const [statusF,  setStatusF]  = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate,   setToDate]   = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [showServiceModal, setShowServiceModal] = useState(false);
  const [showEquipmentModal, setShowEquipmentModal] = useState(false);
  const [editService,      setEditService]      = useState(null);
  const [editEquipment,    setEditEquipment]    = useState(null);

  const [previewBill,  setPreviewBill]  = useState(null);
  const [collectBill,  setCollectBill]  = useState(null);
  const [cancelBill,   setCancelBill]   = useState(null);

  const [toast,          setToast]          = useState(null);
  const [deletingSvcId,  setDeletingSvcId]  = useState(null);
  const [deletingBillId, setDeletingBillId] = useState(null);
  const [tick,           setTick]           = useState(0);

  const refresh = useCallback(() => setTick((n) => n + 1), []);

  // Debounce the search box so typing does not fire a request per keystroke.
  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);

      const billParams = { limit: 50 };
      if (debouncedSearch) billParams.search = debouncedSearch;
      if (statusF)  billParams.paymentStatus = statusF;
      if (fromDate) billParams.from = fromDate;
      if (toDate)   billParams.to   = toDate;

      // Load catalogue based on business type: Equipment for tractor, Services for shop
      const cataloguePromise = isTractor
        ? equipmentService.getAll()
        : billingService.getServices();

      const [sumRes, catRes, billRes] = await Promise.allSettled([
        billingService.getBillsSummary(),
        cataloguePromise,
        billingService.getBills(billParams),
      ]);
      if (cancelled) return;

      const failures = [];

      if (sumRes.status === 'fulfilled') setSummary(sumRes.value.data?.summary || {});
      else failures.push(apiErrorMessage(sumRes.reason, 'Could not load the billing summary.'));

      if (catRes.status === 'fulfilled') {
        if (isTractor) {
          setEquipment(catRes.value.data?.equipment || []);
          setServices([]);
        } else {
          setServices(catRes.value.data?.services || []);
          setEquipment([]);
        }
        setCatalogueError('');
      } else {
        if (isTractor) setEquipment([]); else setServices([]);
        setCatalogueError(apiErrorMessage(catRes.reason, 'Could not load your catalogue.'));
      }

      if (billRes.status === 'fulfilled') setBills(billRes.value.data?.bills || []);
      else {
        setBills([]);
        failures.push(apiErrorMessage(billRes.reason, 'Could not load bills.'));
      }

      setLoadError(failures[0] || '');
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [tick, version, activeBusinessId, debouncedSearch, statusF, fromDate, toDate, isTractor]);

  const hasFilters = Boolean(search || statusF || fromDate || toDate);
  const clearFilters = () => { setSearch(''); setStatusF(''); setFromDate(''); setToDate(''); };

  // ── Service handlers ────────────────────────────────────────────────────
  const handleServiceSaved = () => {
    setShowServiceModal(false);
    setEditService(null);
    refresh();
    setToast({ message: editService ? 'Service updated.' : 'Service added.', type: 'success' });
  };

  const handleDeleteService = async (id) => {
    if (!window.confirm('Delete this service? Existing bills will not be affected.')) return;
    setDeletingSvcId(id);
    try {
      await billingService.deleteService(id);
      refresh();
      setToast({ message: 'Service deleted.', type: 'success' });
    } catch (err) {
      setToast({ message: err.response?.data?.message || 'Failed to delete service.', type: 'error' });
    } finally {
      setDeletingSvcId(null);
    }
  };

  // ── Equipment handlers ─────────────────────────────────────────────────
  const handleEquipmentSaved = () => {
    setShowEquipmentModal(false);
    setEditEquipment(null);
    refresh();
    setToast({ message: editEquipment ? 'Equipment updated.' : 'Equipment added.', type: 'success' });
  };

  const handleDeleteEquipment = async (id) => {
    if (!window.confirm('Delete this equipment? Existing bills will not be affected.')) return;
    setDeletingSvcId(id);
    try {
      await equipmentService.remove(id);
      refresh();
      setToast({ message: 'Equipment deleted.', type: 'success' });
    } catch (err) {
      setToast({ message: err.response?.data?.message || 'Failed to delete equipment.', type: 'error' });
    } finally {
      setDeletingSvcId(null);
    }
  };

  // ── Bill handlers ────────────────────────────────────────────────────────
  const handleViewBill = async (id) => {
    try {
      const res = await billingService.getBillById(id);
      setPreviewBill(res.data.bill);
    } catch {
      setToast({ message: 'Could not load bill.', type: 'error' });
    }
  };

  const handleDeleteBill = async (id) => {
    if (!window.confirm('Permanently delete this bill and its transactions? This will remove the ledger entries for this bill.')) return;
    setDeletingBillId(id);
    try {
      await billingService.deleteBill(id);
      refresh();
      setToast({ message: 'Bill deleted.', type: 'success' });
    } catch (err) {
      setToast({ message: err.response?.data?.message || 'Failed to delete bill.', type: 'error' });
    } finally {
      setDeletingBillId(null);
    }
  };

  const handleCollected = (updatedBill) => {
    setCollectBill(null);
    refresh();
    setToast({ message: `Payment collected for ${updatedBill.invoiceNumber}.`, type: 'success' });
  };

  const handleCancelled = (updatedBill) => {
    setCancelBill(null);
    refresh();
    setToast({ message: `Bill ${updatedBill.invoiceNumber} cancelled.`, type: 'success' });
  };

  return (
    <DashboardLayout breadcrumb="Smart Billing">
      <div className="pb-8">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-[22px] font-bold" style={{ color: 'var(--text)', letterSpacing: '-0.02em' }}>{pageTitle}</h1>
            <p className="text-[13px] mt-0.5" style={{ color: 'var(--muted)' }}>Create bills, manage services and generate professional invoices</p>
          </div>
          <button type="button" onClick={() => navigate('/billing/create')}
            className="flex items-center gap-2 px-4 py-2.5 text-white font-semibold text-[13.5px] rounded-xl transition self-start sm:self-auto"
            style={{ background: 'linear-gradient(135deg, #065F46, #047857)', boxShadow: '0 2px 8px rgba(4,120,87,0.25)' }}
            onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 4px 16px rgba(4,120,87,0.35)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.boxShadow = '0 2px 8px rgba(4,120,87,0.25)'; }}>
            <Plus size={16} />
            Create Bill
          </button>
        </div>

        {/* Summary cards */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 size={26} className="animate-spin" style={{ color: '#047857' }} />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
              <SummaryCard icon={FileText}    label="Total Bills"      value={summary.totalBills || 0}        iconBg="#ECFDF5" iconColor="#047857" accent="linear-gradient(90deg,#047857,#D1FAE5)" />
              <SummaryCard icon={IndianRupee} label={isTractor ? 'Total Tractor Billing' : 'Total Sales'} value={fmtINR(summary.totalRevenue)}   iconBg="#FEF9EE" iconColor="#D4A574" accent="linear-gradient(90deg,#D4A574,#F3E5D3)" />
              <SummaryCard icon={TrendingUp}  label="Collected"        value={fmtINR(summary.totalCollected)} iconBg="#DBEAFE" iconColor="#3B82F6" accent="linear-gradient(90deg,#3B82F6,#DBEAFE)" />
              <SummaryCard icon={TrendingDown}label="Unpaid bills"     value={fmtINR(summary.totalPending)}  iconBg="#FFF7ED" iconColor="#F97316" accent="linear-gradient(90deg,#F97316,#FFF7ED)" />
            </div>

            {/* Invoice status breakdown — clicking a chip filters the list below. */}
            <div className="flex flex-wrap items-center gap-2 mb-5">
              {[
                { key: 'paid',    label: 'Paid Invoices',     count: summary.paidCount    || 0, tone: STATUS_BADGE.paid },
                { key: 'partial', label: 'Partially Paid',    count: summary.partialCount || 0, tone: STATUS_BADGE.partial },
                { key: 'unpaid',  label: 'Unpaid Invoices',   count: summary.unpaidCount  || 0, tone: STATUS_BADGE.unpaid },
              ].map((c) => {
                const active = statusF === c.key;
                return (
                  <button key={c.key} type="button"
                    onClick={() => setStatusF(active ? '' : c.key)}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold transition"
                    style={{
                      background: c.tone.bg,
                      color: c.tone.color,
                      border: `1px solid ${active ? c.tone.color : 'transparent'}`,
                    }}>
                    {c.label}
                    <span className="px-1.5 py-0.5 rounded-md text-[11.5px] font-bold" style={{ background: 'rgba(255,255,255,0.7)' }}>{c.count}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* Billing overview — filters + error state */}
        <div className="bg-white rounded-2xl px-5 py-4 mb-5" style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}>
          <div className="flex flex-col lg:flex-row lg:items-end gap-3">
            <div className="flex-1 min-w-0">
              <label className="block text-[11.5px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--muted)' }}>Search</label>
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
                <input type="text" value={search} onChange={(e) => setSearch(e.target.value)}
                  placeholder="Invoice number or customer name"
                  className="w-full pl-9 pr-3 py-2 rounded-xl text-[13px] outline-none"
                  style={{ border: '1px solid #E7E5E4', color: 'var(--text)' }} />
              </div>
            </div>

            <div className="w-full lg:w-40">
              <label className="block text-[11.5px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--muted)' }}>Payment status</label>
              <select value={statusF} onChange={(e) => setStatusF(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-[13px] outline-none"
                style={{ border: '1px solid #E7E5E4', color: 'var(--text)' }}>
                <option value="">All</option>
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>

            <div className="w-full lg:w-40">
              <label className="block text-[11.5px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--muted)' }}>From</label>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-[13px] outline-none"
                style={{ border: '1px solid #E7E5E4', color: 'var(--text)' }} />
            </div>

            <div className="w-full lg:w-40">
              <label className="block text-[11.5px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--muted)' }}>To</label>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-[13px] outline-none"
                style={{ border: '1px solid #E7E5E4', color: 'var(--text)' }} />
            </div>

            {hasFilters && (
              <button type="button" onClick={clearFilters}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition"
                style={{ background: 'var(--surface)', color: 'var(--muted)' }}>
                <RotateCcw size={14} />Clear
              </button>
            )}
          </div>

          {loadError && (
            <div className="mt-3 flex items-start gap-2 px-3.5 py-2.5 rounded-xl"
              style={{ background: 'var(--danger-soft)', border: '1px solid #FECACA' }}>
              <AlertCircle size={15} className="mt-0.5 flex-shrink-0" style={{ color: '#DC2626' }} />
              <p className="text-[12.5px]" style={{ color: '#991B1B' }}>{loadError}</p>
            </div>
          )}
        </div>

        {/* Two-column layout */}
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">

          {/* Services/Equipment panel */}
          <div className="xl:col-span-2">
            <div className="bg-white rounded-2xl overflow-hidden" style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}>
              <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center gap-2.5">
                  <Settings2 size={17} style={{ color: '#047857' }} />
                  <h3 className="text-[15px] font-bold" style={{ color: 'var(--text)' }}>My {catalogueTitle}</h3>
                </div>
                <button type="button" onClick={() => { 
                    if (isTractor) {
                      setEditEquipment(null); 
                      setShowEquipmentModal(true);
                    } else {
                      setEditService(null); 
                      setShowServiceModal(true);
                    }
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-semibold text-white rounded-lg transition"
                  style={{ background: '#047857' }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#065F46'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = '#047857'; }}>
                  <Plus size={13} />Add
                </button>
              </div>

              {catalogueError ? (
                <div className="px-5 py-6">
                  <div className="flex items-start gap-2 px-3.5 py-3 rounded-xl"
                    style={{ background: 'var(--danger-soft)', border: '1px solid #FECACA' }}>
                    <AlertCircle size={15} className="mt-0.5 flex-shrink-0" style={{ color: '#DC2626' }} />
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold mb-1" style={{ color: '#991B1B' }}>Could not load your catalogue</p>
                      <p className="text-[12.5px]" style={{ color: '#991B1B' }}>{catalogueError}</p>
                      <button type="button" onClick={refresh}
                        className="mt-2.5 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-semibold transition"
                        style={{ background: 'var(--surface)', color: '#DC2626', border: '1px solid #FECACA' }}>
                        <RotateCcw size={13} />Retry
                      </button>
                    </div>
                  </div>
                </div>
              ) : (isTractor ? equipment.length === 0 : services.length === 0) ? (
                <div className="flex flex-col items-center justify-center py-12 text-center px-5">
                  <Settings2 size={28} style={{ color: 'var(--muted)' }} strokeWidth={1.5} className="mb-3" />
                  <p className="text-[14px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>No {catalogueTitle.toLowerCase()} yet</p>
                  <p className="text-[12.5px]" style={{ color: 'var(--muted)' }}>{isTractor ? 'Add Ploughing, Harvesting, Threshing etc.' : `Add ${catalogueNoun}s to bill faster`}</p>
                  <button type="button" onClick={() => { 
                      if (isTractor) {
                        setEditEquipment(null); 
                        setShowEquipmentModal(true);
                      } else {
                        setEditService(null); 
                        setShowServiceModal(true);
                      }
                    }}
                    className="mt-4 flex items-center gap-2 px-4 py-2 text-white font-semibold text-[13px] rounded-xl transition"
                    style={{ background: '#047857' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = '#065F46'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = '#047857'; }}>
                    <Plus size={14} />Add First {catalogueNoun}
                  </button>
                </div>
              ) : (
                <ul>
                  {isTractor ? equipment.map((eq, i) => (
                    <li key={eq._id} className="flex items-center justify-between px-5 py-3.5 transition"
                      style={{ borderBottom: i < equipment.length - 1 ? '1px solid #F9F8F7' : 'none' }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#FAFAF8'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                      <div className="flex-1 min-w-0 mr-3">
                        <p className="text-[14px] font-semibold truncate" style={{ color: 'var(--text)' }}>{eq.name}</p>
                        <p className="text-[12.5px]" style={{ color: 'var(--muted)' }}>
                          {eq.hourlyRate > 0 && `₹${eq.hourlyRate.toLocaleString('en-IN')} / hr`}
                          {eq.hourlyRate > 0 && eq.fixedServiceRate > 0 && ' · '}
                          {eq.fixedServiceRate > 0 && `₹${eq.fixedServiceRate.toLocaleString('en-IN')} / fixed`}
                          {eq.type && ` · ${eq.type}`}
                        </p>
                        {eq.hourlyRate > 0 && eq.fixedServiceRate > 0 && (
                          <p className="text-[11px]" style={{ color: '#047857' }}>
                            Rate comes from Equipment
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button type="button" onClick={() => { setEditEquipment(eq); setShowEquipmentModal(true); }}
                          className="w-7 h-7 rounded-lg flex items-center justify-center transition" style={{ color: 'var(--muted)' }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = '#ECFDF5'; e.currentTarget.style.color = '#047857'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#78716C'; }}>
                          <Edit3 size={14} />
                        </button>
                        <button type="button" onClick={() => handleDeleteEquipment(eq._id)} disabled={deletingSvcId === eq._id}
                          className="w-7 h-7 rounded-lg flex items-center justify-center transition disabled:opacity-50" style={{ color: 'var(--muted)' }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = '#FEF2F2'; e.currentTarget.style.color = '#DC2626'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#A8A29E'; }}>
                          {deletingSvcId === eq._id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                        </button>
                      </div>
                    </li>
                  )) : services.map((svc, i) => (
                    <li key={svc._id} className="flex items-center justify-between px-5 py-3.5 transition"
                      style={{ borderBottom: i < services.length - 1 ? '1px solid #F9F8F7' : 'none' }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#FAFAF8'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                      <div className="flex-1 min-w-0 mr-3">
                        <p className="text-[14px] font-semibold truncate" style={{ color: 'var(--text)' }}>{svc.name}</p>
                        <p className="text-[12.5px]" style={{ color: 'var(--muted)' }}>
                          ₹{svc.rate.toLocaleString('en-IN')} / {unitDisplayLabel(svc.unit, svc.customUnit)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button type="button" onClick={() => { setEditService(svc); setShowServiceModal(true); }}
                          className="w-7 h-7 rounded-lg flex items-center justify-center transition" style={{ color: 'var(--muted)' }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = '#ECFDF5'; e.currentTarget.style.color = '#047857'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#78716C'; }}>
                          <Edit3 size={14} />
                        </button>
                        <button type="button" onClick={() => handleDeleteService(svc._id)} disabled={deletingSvcId === svc._id}
                          className="w-7 h-7 rounded-lg flex items-center justify-center transition disabled:opacity-50" style={{ color: 'var(--muted)' }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = '#FEF2F2'; e.currentTarget.style.color = '#DC2626'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#A8A29E'; }}>
                          {deletingSvcId === svc._id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Bills panel */}
          <div className="xl:col-span-3">
            <div className="bg-white rounded-2xl overflow-hidden" style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}>
              <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: 'var(--border)' }}>
                <h3 className="text-[15px] font-bold" style={{ color: 'var(--text)' }}>Recent Bills</h3>
                <button type="button" onClick={() => navigate('/billing/create')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-semibold text-white rounded-lg transition"
                  style={{ background: '#047857' }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#065F46'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = '#047857'; }}>
                  <Plus size={13} />New Bill
                </button>
              </div>

              {bills.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center px-6">
                  <FileText size={28} style={{ color: 'var(--muted)' }} strokeWidth={1.5} className="mb-3" />
                  <p className="text-[14px] font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
                    {hasFilters ? 'No bills match these filters' : 'No bills yet'}
                  </p>
                  <p className="text-[12.5px] mb-5 max-w-xs" style={{ color: 'var(--muted)' }}>
                    {hasFilters
                      ? 'Try a different search, status or date range.'
                      : 'Create your first bill to generate a professional invoice.'}
                  </p>
                  {hasFilters ? (
                    <button type="button" onClick={clearFilters}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13.5px] font-semibold transition"
                      style={{ background: 'var(--surface)', color: 'var(--muted)' }}>
                      <RotateCcw size={15} />Clear Filters
                    </button>
                  ) : (
                    <button type="button" onClick={() => navigate('/billing/create')}
                      className="flex items-center gap-2 px-5 py-2.5 text-white font-semibold text-[13.5px] rounded-xl transition"
                      style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}>
                      <Plus size={15} />Create First Bill
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr style={{ borderBottom: '1px solid #F5F5F3' }}>
                        {['Invoice', 'Customer', 'Date', 'Total / Pending', 'Status', 'Actions'].map((h) => (
                          <th key={h} className="px-4 py-3 text-left text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {bills.map((bill, i) => {
                        const st        = STATUS_BADGE[bill.paymentStatus] || STATUS_BADGE.unpaid;
                        const cancelled = bill.status === 'cancelled';
                        const canCollect = !cancelled && bill.paymentStatus !== 'paid';
                        return (
                          <tr key={bill._id}
                            style={{ borderBottom: i < bills.length - 1 ? '1px solid #F9F8F7' : 'none', opacity: cancelled ? 0.6 : 1 }}
                            className="transition-colors"
                            onMouseEnter={(e) => { e.currentTarget.style.background = '#FAFAF8'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; }}>
                            <td className="px-4 py-3.5">
                              <span className="text-[13px] font-semibold" style={{ color: cancelled ? '#A8A29E' : '#047857' }}>{bill.invoiceNumber}</span>
                              {cancelled && <span className="ml-1.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded" style={{ background: 'var(--danger-soft)', color: '#DC2626' }}>Cancelled</span>}
                            </td>
                            <td className="px-4 py-3.5"><span className="text-[13.5px] font-semibold" style={{ color: 'var(--text)' }}>{bill.customer?.name || '—'}</span></td>
                            <td className="px-4 py-3.5"><span className="text-[12.5px]" style={{ color: 'var(--muted)' }}>{fmtDate(bill.billDate)}</span></td>
                            <td className="px-4 py-3.5">
                              <p className="text-[14px] font-bold" style={{ color: 'var(--text)' }}>{fmtINR(bill.grandTotal)}</p>
                              {bill.pendingAmount > 0 && !cancelled && <p className="text-[11.5px]" style={{ color: '#C2410C' }}>Pending {fmtINR(bill.pendingAmount)}</p>}
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="px-2.5 py-1 rounded-full text-[11.5px] font-semibold" style={{ background: st.bg, color: st.color }}>{st.label}</span>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-1 flex-wrap">
                                {/* View */}
                                <button type="button" onClick={() => handleViewBill(bill._id)}
                                  className="w-7 h-7 rounded-lg flex items-center justify-center transition" style={{ color: 'var(--muted)' }}
                                  onMouseEnter={(e) => { e.currentTarget.style.background = '#ECFDF5'; e.currentTarget.style.color = '#047857'; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#78716C'; }}
                                  title="View invoice"><Eye size={14} /></button>

                                {/* Collect payment */}
                                {canCollect && (
                                  <button type="button" onClick={() => setCollectBill(bill)}
                                    className="w-7 h-7 rounded-lg flex items-center justify-center transition" style={{ color: 'var(--muted)' }}
                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#ECFDF5'; e.currentTarget.style.color = '#047857'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#78716C'; }}
                                    title="Collect payment"><ArrowDownLeft size={14} /></button>
                                )}

                                {/* Cancel */}
                                {!cancelled && (
                                  <button type="button" onClick={() => setCancelBill(bill)}
                                    className="w-7 h-7 rounded-lg flex items-center justify-center transition" style={{ color: 'var(--muted)' }}
                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#FEF9EE'; e.currentTarget.style.color = '#D97706'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#A8A29E'; }}
                                    title="Cancel bill"><XCircle size={14} /></button>
                                )}

                                {/* Delete */}
                                <button type="button" onClick={() => handleDeleteBill(bill._id)} disabled={deletingBillId === bill._id}
                                  className="w-7 h-7 rounded-lg flex items-center justify-center transition disabled:opacity-50" style={{ color: 'var(--muted)' }}
                                  onMouseEnter={(e) => { e.currentTarget.style.background = '#FEF2F2'; e.currentTarget.style.color = '#DC2626'; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#A8A29E'; }}
                                  title="Delete bill">
                                  {deletingBillId === bill._id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      {showServiceModal && (
        <ServiceFormModal service={editService}
          onClose={() => { setShowServiceModal(false); setEditService(null); }}
          onSaved={handleServiceSaved} />
      )}

      {showEquipmentModal && (
        <EquipmentFormModal equipment={editEquipment}
          onClose={() => { setShowEquipmentModal(false); setEditEquipment(null); }}
          onSaved={handleEquipmentSaved} />
      )}

      {previewBill && <BillPreviewModal bill={previewBill} onClose={() => setPreviewBill(null)} />}

      {collectBill && (
        <CollectPaymentModal bill={collectBill}
          onClose={() => setCollectBill(null)}
          onCollected={handleCollected} />
      )}

      {cancelBill && (
        <CancelBillModal bill={cancelBill}
          onClose={() => setCancelBill(null)}
          onCancelled={handleCancelled} />
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
