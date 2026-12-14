/**
 * CreateBillPage — full bill creation form.
 *
 * Handles:
 *  - Customer selection
 *  - Multiple service line items with auto-calculated totals
 *  - Discount
 *  - Payment split: Cash/UPI/Bank received now + Udhaar (credit) for remainder
 *  - Sends a single POST to /api/billing/bills
 *  - The backend atomically creates the Bill + credit Transaction (if pending > 0)
 *    + payment Transaction (if paidAmount > 0 and method ≠ credit)
 */
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BillPreviewModal from '../components/billing/BillPreviewModal';
import Toast from '../components/ui/Toast';
import DashboardLayout from '../layouts/DashboardLayout';
import billingService from '../services/billingService';
import customerService from '../services/customerService';
import equipmentService from '../services/equipmentService';
import { useBusiness } from '../context/business-context';
import { unitDisplayLabel } from '../components/billing/serviceUnits';

// ─── Helpers ───────────────────────────────────────────────────────────────

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const fmtINR  = (n) => `₹${round2(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PAYMENT_METHODS = [
  { value: 'cash',         label: 'Cash (Nagad)' },
  { value: 'upi',          label: 'UPI' },
  { value: 'bank_transfer',label: 'Bank Transfer' },
  { value: 'cheque',       label: 'Cheque' },
  { value: 'credit',       label: 'Full Credit (Udhaar)' },
  { value: 'other',        label: 'Other' },
];

const UNIT_LABEL = { hour: 'hr', day: 'day', km: 'km', acre: 'acre', quantity: 'qty', fixed: 'fixed', bigha: 'bigha', hectare: 'ha', kg: 'kg', gram: 'g', litre: 'L', ml: 'mL', piece: 'pc', box: 'box', packet: 'pkt', bag: 'bag', bottle: 'btl', trip: 'trip', tonne: 'T' };

const emptyLine = () => ({ serviceId: '', equipmentId: '', servicePerformed: '', rate: '', quantity: '', unit: 'hour' });

// ─── Styled field helpers ──────────────────────────────────────────────────

function FieldLabel({ children, required }) {
  return (
    <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>
      {children}{required && ' *'}
    </label>
  );
}

function StyledInput({ error, ...props }) {
  return (
    <input
      {...props}
      className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
      style={{
        borderColor: error ? '#FCA5A5' : '#E7E5E4',
        background:  error ? '#FEF2F2' : 'white',
        color: '#1A1A1A',
      }}
      onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
      onBlur={(e)  => { e.target.style.borderColor = error ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
    />
  );
}

function StyledSelect({ error, children, ...props }) {
  return (
    <select
      {...props}
      className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all bg-white"
      style={{ borderColor: error ? '#FCA5A5' : '#E7E5E4', color: props.value ? '#1A1A1A' : '#A8A29E' }}
      onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
      onBlur={(e)  => { e.target.style.borderColor = error ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
    >
      {children}
    </select>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────

export default function CreateBillPage() {
  const navigate = useNavigate();
  const { isTractor, terminology, version, activeBusinessId, loading: bizLoading } = useBusiness();
  const term = terminology || {};
  // Business-specific wording: a shop bills "Products / Items", a tractor
  // business bills "Equipment / Machinery" usage.
  const lineNoun   = isTractor ? (term.items || 'Equipment') : (term.item || 'Product');
  const linesTitle = isTractor ? 'Equipment & Usage' : (term.items || 'Products');

  // Data
  const [customers, setCustomers] = useState([]);
  const [services,  setServices]  = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [loadingData, setLoadingData] = useState(true);

  // Form state
  const [customerId,    setCustomerId]    = useState('');
  const [billDate,      setBillDate]      = useState(new Date().toISOString().slice(0, 10));
  const [lines,         setLines]         = useState([emptyLine()]);
  const [discount,      setDiscount]      = useState('');
  const [paidAmount,    setPaidAmount]    = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [description,   setDescription]  = useState('');
  const [notes,         setNotes]         = useState('');

  // UI state
  const [errors,       setErrors]       = useState({});
  const [serverError,  setServerError]  = useState('');
  const [loading,      setLoading]      = useState(false);
  const [submitted,    setSubmitted]    = useState(false);
  const [toast,        setToast]        = useState(null);
  const [previewBill,  setPreviewBill]  = useState(null);
  const [previewAutoPrint, setPreviewAutoPrint] = useState(false);
  // Set by the "Save & Print" button just before the form submits, so the
  // invoice preview opens the print dialog; "Save Bill" leaves it false.
  const printIntentRef = useRef(false);

  // Load customers + catalogue. Tractor businesses load equipment; shops load
  // products/services. Re-runs whenever the active business changes.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingData(true);
      setCustomerId('');
      setCustomers([]);
      setLines([emptyLine()]);
      const catalogue = isTractor
        ? equipmentService.getAll().catch(() => ({ data: { equipment: [] } }))
        : billingService.getServices().catch(() => ({ data: { services: [] } }));
      const [cRes, sRes] = await Promise.all([
        customerService.getAll({ limit: 200, sort: 'name_asc' }).catch(() => ({ data: { customers: [] } })),
        catalogue,
      ]);
      if (cancelled) return;
      setCustomers(cRes.data?.customers || []);
      if (isTractor) {
        setEquipment(sRes.data?.equipment || []);
        setServices([]);
      } else {
        setServices(sRes.data?.services || []);
        setEquipment([]);
      }
      setLoadingData(false);
    })();
    return () => { cancelled = true; };
  }, [isTractor, version, activeBusinessId]);

  // ── Computed totals ─────────────────────────────────────────────────────
  const lineItems = lines.map((l) => {
    const r   = Number(l.rate)     || 0;
    const qty = Number(l.quantity) || 0;
    return { ...l, lineTotal: round2(r * qty) };
  });
  const totalAmount   = round2(lineItems.reduce((s, l) => s + l.lineTotal, 0));
  const discountAmt   = round2(Number(discount) || 0);
  const grandTotal    = round2(Math.max(0, totalAmount - discountAmt));
  const paidAmt       = round2(Math.min(Number(paidAmount) || 0, grandTotal));
  const pendingAmount = round2(grandTotal - paidAmt);

  // ── Line item helpers ───────────────────────────────────────────────────
  const updateLine = (idx, field, value) => {
    setLines((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      // Auto-fill rate + unit when a service is selected
      if (field === 'serviceId' && value) {
        const svc = services.find((s) => s._id === value);
        if (svc) {
          next[idx].rate = String(svc.rate);
          next[idx].unit = svc.unit === 'custom' && svc.customUnit ? svc.customUnit : svc.unit;
        }
      }
      // Auto-fill rate from the equipment's stored rate when equipment is picked
      if (field === 'equipmentId' && value) {
        const eq = equipment.find((e) => e._id === value);
        if (eq) {
          const unit = next[idx].unit || 'hour';
          next[idx].rate = String(unit === 'fixed' ? (eq.fixedServiceRate || eq.hourlyRate || '') : (eq.hourlyRate || ''));
        }
      }
      return next;
    });
    if (errors[`line_${idx}`]) setErrors((p) => ({ ...p, [`line_${idx}`]: '' }));
  };

  const addLine    = () => setLines((p) => [...p, emptyLine()]);
  const removeLine = (idx) => setLines((p) => p.filter((_, i) => i !== idx));

  // ── Validation ──────────────────────────────────────────────────────────
  const validate = () => {
    const e = {};
    if (!customerId)  e.customerId = 'Please select a customer.';
    if (!billDate)    e.billDate   = 'Date is required.';

    lines.forEach((l, i) => {
      if (isTractor) {
        if (!l.equipmentId)          e[`line_${i}_service`] = 'Select equipment.';
      } else if (!l.serviceId) {
        e[`line_${i}_service`] = 'Select a product.';
      }
      const qty = Number(l.quantity);
      if (!l.quantity || isNaN(qty) || qty <= 0) e[`line_${i}_qty`] = isTractor ? 'Enter valid working hours.' : 'Enter valid quantity.';
      const rate = Number(l.rate);
      if (!l.rate || isNaN(rate) || rate <= 0)   e[`line_${i}_rate`] = 'Enter valid rate.';
    });

    if (discountAmt < 0 || discountAmt > totalAmount) e.discount = 'Discount cannot exceed total.';

    const paid = Number(paidAmount) || 0;
    if (paid < 0)           e.paidAmount = 'Paid amount cannot be negative.';
    if (paid > grandTotal)  e.paidAmount = `Paid amount cannot exceed ₹${grandTotal}.`;

    return e;
  };

  // ── Submit ──────────────────────────────────────────────────────────────
  const handleSubmit = async (evt) => {
    evt.preventDefault();
    if (submitted || loading) return;

    const wantPrint = printIntentRef.current;
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    // The bill must be saved against the SAME business whose type rendered this
    // form. Without a resolved business the shop/tractor mode would be unknown,
    // so refuse rather than submit a payload that could hit the wrong branch.
    if (!activeBusinessId) {
      setServerError('Select a business before saving this bill.');
      return;
    }

    setSubmitted(true);
    setLoading(true);
    setServerError('');

    try {
      const payload = {
        // Sent explicitly so the backend scopes the bill to the exact business
        // that rendered this form (body wins over the x-business-id header),
        // keeping the shop/tractor validation branch in sync with the UI.
        businessId: activeBusinessId,
        customerId,
        billDate,
        billType: isTractor ? 'tractor' : 'shop',
        lines: lineItems.map((l) => (
          isTractor
            ? {
                equipmentId:      l.equipmentId,
                servicePerformed: (l.servicePerformed || '').trim(),
                unit:             l.unit || 'hour',
                rate:             Number(l.rate),
                quantity:         Number(l.quantity),
              }
            : {
                serviceId: l.serviceId,
                rate:      Number(l.rate),
                quantity:  Number(l.quantity),
              }
        )),
        discountAmount: discountAmt,
        paidAmount:     paidAmt,
        paymentMethod:  paymentMethod === 'credit' ? 'other' : paymentMethod,
        description:    description.trim(),
        notes:          notes.trim(),
      };

      const res = await billingService.createBill(payload);
      // Fetch the full bill to show in preview
      const full = await billingService.getBillById(res.data.bill._id);
      setPreviewAutoPrint(wantPrint);
      setPreviewBill(full.data.bill);
      setToast({ message: `Bill ${res.data.invoiceNumber} saved successfully.`, type: 'success' });
    } catch (err) {
      setServerError(err.response?.data?.message || 'Failed to save bill. Please try again.');
      setSubmitted(false);
    } finally {
      setLoading(false);
    }
  };

  // ── Reset ───────────────────────────────────────────────────────────────
  const handleReset = () => {
    if (loading) return;
    setCustomerId('');
    setBillDate(new Date().toISOString().slice(0, 10));
    setLines([emptyLine()]);
    setDiscount('');
    setPaidAmount('');
    setPaymentMethod('cash');
    setDescription('');
    setNotes('');
    setErrors({});
    setServerError('');
    setSubmitted(false);
    printIntentRef.current = false;
  };

  // ─────────────────────────────────────────────────────────────────────────

  // Wait for BOTH the catalogues and the active business to resolve so the form
  // never renders in the wrong (shop vs tractor) mode.
  if (loadingData || bizLoading) {
    return (
      <DashboardLayout breadcrumb="Create Bill">
        <div className="flex items-center justify-center py-28">
          <Loader2 size={28} className="animate-spin" style={{ color: '#047857' }} />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout breadcrumb="Create Bill">
      <div className="max-w-3xl mx-auto pb-10">

        {/* Back + heading */}
        <button
          type="button"
          onClick={() => navigate('/billing')}
          className="flex items-center gap-2 text-[13.5px] font-semibold mb-5 transition"
          style={{ color: '#78716C' }}
          onMouseEnter={(e) => { e.currentTarget.style.color = '#047857'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = '#78716C'; }}
        >
          <ArrowLeft size={16} />
          Back to Smart Billing
        </button>

        <h1 className="text-[22px] font-bold mb-6" style={{ color: '#1A1A1A', letterSpacing: '-0.02em' }}>
          Create New Bill
        </h1>

        <form onSubmit={handleSubmit} noValidate className="space-y-5">

          {serverError && (
            <div className="px-4 py-3 rounded-xl text-[13px] font-medium"
              style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626' }}>
              {serverError}
            </div>
          )}

          {/* ── Section: Customer & Date ── */}
          <div className="bg-white rounded-2xl p-6" style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}>
            <h2 className="text-[15px] font-bold mb-4" style={{ color: '#1A1A1A' }}>Customer & Date</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel required>Customer</FieldLabel>
                <StyledSelect
                  value={customerId}
                  onChange={(e) => { setCustomerId(e.target.value); setErrors((p) => ({ ...p, customerId: '' })); }}
                  error={errors.customerId}
                >
                  <option value="">— Select customer —</option>
                  {customers.map((c) => (
                    <option key={c._id} value={c._id}>{c.name}{c.phone ? ` (+91 ${c.phone})` : ''}</option>
                  ))}
                </StyledSelect>
                {errors.customerId && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.customerId}</p>}
              </div>

              <div>
                <FieldLabel required>Bill Date</FieldLabel>
                <StyledInput
                  type="date"
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  error={errors.billDate}
                />
                {errors.billDate && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.billDate}</p>}
              </div>
            </div>
          </div>

          {/* ── Section: Services ── */}
          <div className="bg-white rounded-2xl p-6" style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[15px] font-bold" style={{ color: '#1A1A1A' }}>{linesTitle}</h2>
              <button
                type="button"
                onClick={addLine}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-semibold rounded-lg transition"
                style={{ background: '#ECFDF5', color: '#047857' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#D1FAE5'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#ECFDF5'; }}
              >
                <Plus size={13} />
                Add Line
              </button>
            </div>

            <div className="space-y-4">
              {lines.map((line, i) => {
                const lineTot = round2((Number(line.rate) || 0) * (Number(line.quantity) || 0));
                // Tractor lines are billed on usage (working hours / trips / acres);
                // shop lines on plain quantity.
                const qtyLabel = isTractor
                  ? (line.unit === 'hour'
                      ? (term.workingHours || 'Working Hours')
                      : (UNIT_LABEL[line.unit] ? `Units (${UNIT_LABEL[line.unit]})` : 'Units'))
                  : (UNIT_LABEL[line.unit] ? `Qty (${UNIT_LABEL[line.unit]})` : 'Qty');
                return (
                  <div key={i} className="rounded-xl p-4 relative" style={{ background: '#FAFAF8', border: '1px solid #F0EFED' }}>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                      {/* Equipment (tractor) / Product (shop) */}
                      {isTractor ? (
                        <>
                          <div className="sm:col-span-4">
                            <FieldLabel required>{lineNoun}</FieldLabel>
                            <StyledSelect
                              value={line.equipmentId}
                              onChange={(e) => updateLine(i, 'equipmentId', e.target.value)}
                              error={errors[`line_${i}_service`]}
                            >
                              <option value="">— Select {lineNoun.toLowerCase()} —</option>
                              {equipment.map((eq) => (
                                <option key={eq._id} value={eq._id}>
                                  {eq.name}{eq.equipmentType ? ` · ${eq.equipmentType}` : ''} (₹{eq.hourlyRate}/{UNIT_LABEL.hour})
                                </option>
                              ))}
                            </StyledSelect>
                            {errors[`line_${i}_service`] && <p className="mt-1 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors[`line_${i}_service`]}</p>}
                          </div>

                          {/* Service performed */}
                          <div className="sm:col-span-4">
                            <FieldLabel>{term.service || 'Service Performed'} <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span></FieldLabel>
                            <StyledInput
                              value={line.servicePerformed}
                              onChange={(e) => updateLine(i, 'servicePerformed', e.target.value)}
                              placeholder="Ploughing, Harvesting…"
                            />
                          </div>

                          {/* Billing unit */}
                          <div className="sm:col-span-4">
                            <FieldLabel required>Billing Unit</FieldLabel>
                            <StyledSelect value={line.unit} onChange={(e) => updateLine(i, 'unit', e.target.value)}>
                              <option value="hour">Per Hour</option>
                              <option value="day">Per Day</option>
                              <option value="trip">Per Trip</option>
                              <option value="acre">Per Acre</option>
                              <option value="bigha">Per Bigha</option>
                              <option value="hectare">Per Hectare</option>
                              <option value="fixed">Fixed Charge</option>
                            </StyledSelect>
                          </div>
                        </>
                      ) : (
                        <div className="sm:col-span-5">
                          <FieldLabel required>{lineNoun}</FieldLabel>
                          <StyledSelect
                            value={line.serviceId}
                            onChange={(e) => updateLine(i, 'serviceId', e.target.value)}
                            error={errors[`line_${i}_service`]}
                          >
                            <option value="">— Select {lineNoun.toLowerCase()} —</option>
                            {services.map((s) => (
                              <option key={s._id} value={s._id}>
                                {s.name} (₹{s.rate}/{unitDisplayLabel(s.unit, s.customUnit)})
                              </option>
                            ))}
                          </StyledSelect>
                          {errors[`line_${i}_service`] && <p className="mt-1 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors[`line_${i}_service`]}</p>}
                        </div>
                      )}

                      {/* Rate */}
                      <div className={isTractor ? 'sm:col-span-4' : 'sm:col-span-3'}>
                        <FieldLabel required>Rate (₹)</FieldLabel>
                        <div className="relative">
                          <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold select-none" style={{ color: '#78716C' }}>₹</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={line.rate}
                            onChange={(e) => updateLine(i, 'rate', e.target.value)}
                            placeholder="600"
                            className="w-full pl-9 pr-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
                            style={{
                              borderColor: errors[`line_${i}_rate`] ? '#FCA5A5' : '#E7E5E4',
                              background:  errors[`line_${i}_rate`] ? '#FEF2F2' : 'white',
                              color: '#1A1A1A',
                            }}
                            onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                            onBlur={(e)  => { e.target.style.borderColor = errors[`line_${i}_rate`] ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
                          />
                        </div>
                        {errors[`line_${i}_rate`] && <p className="mt-1 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors[`line_${i}_rate`]}</p>}
                      </div>

                      {/* Quantity / Working hours */}
                      <div className={isTractor ? 'sm:col-span-4' : 'sm:col-span-2'}>
                        <FieldLabel required>{qtyLabel}</FieldLabel>
                        <StyledInput
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={line.quantity}
                          onChange={(e) => updateLine(i, 'quantity', e.target.value)}
                          placeholder="3"
                          error={errors[`line_${i}_qty`]}
                        />
                        {errors[`line_${i}_qty`] && <p className="mt-1 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors[`line_${i}_qty`]}</p>}
                      </div>

                      {/* Line total + remove */}
                      <div className={`${isTractor ? 'sm:col-span-4' : 'sm:col-span-2'} flex flex-col items-end justify-end`}>
                        <FieldLabel>&nbsp;</FieldLabel>
                        <div className="flex items-center gap-2 mt-0.5">
                          {lineTot > 0 && (
                            <span className="text-[14px] font-bold" style={{ color: '#1A1A1A' }}>
                              {fmtINR(lineTot)}
                            </span>
                          )}
                          {lines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeLine(i)}
                              className="w-8 h-8 rounded-lg flex items-center justify-center transition"
                              style={{ color: '#A8A29E' }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = '#FEF2F2'; e.currentTarget.style.color = '#DC2626'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#A8A29E'; }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Running total */}
            {totalAmount > 0 && (
              <div className="mt-4 flex justify-end">
                <div className="text-right">
                  <span className="text-[13px]" style={{ color: '#78716C' }}>{isTractor ? 'Tractor billing subtotal: ' : (term.subtotal || 'Sales subtotal: ')}</span>
                  <span className="text-[16px] font-bold" style={{ color: '#1A1A1A' }}>{fmtINR(totalAmount)}</span>
                </div>
              </div>
            )}
          </div>

          {/* ── Section: Payment ── */}
          <div className="bg-white rounded-2xl p-6" style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}>
            <h2 className="text-[15px] font-bold mb-4" style={{ color: '#1A1A1A' }}>Payment</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              {/* Discount */}
              <div>
                <FieldLabel>Discount (₹) <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span></FieldLabel>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold select-none" style={{ color: '#78716C' }}>₹</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={discount}
                    onChange={(e) => { setDiscount(e.target.value); setErrors((p) => ({ ...p, discount: '' })); }}
                    placeholder="0"
                    className="w-full pl-9 pr-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
                    style={{ borderColor: errors.discount ? '#FCA5A5' : '#E7E5E4', background: errors.discount ? '#FEF2F2' : 'white', color: '#1A1A1A' }}
                    onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                    onBlur={(e)  => { e.target.style.borderColor = errors.discount ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
                  />
                </div>
                {errors.discount && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.discount}</p>}
              </div>

              {/* Payment method */}
              <div>
                <FieldLabel>Payment Method</FieldLabel>
                <StyledSelect value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                  {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </StyledSelect>
              </div>
            </div>

            {/* Amount received — only shown when method is not full credit */}
            {paymentMethod !== 'credit' && (
              <div className="mb-4">
                <FieldLabel>Amount Received Now (₹)</FieldLabel>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold select-none" style={{ color: '#78716C' }}>₹</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={grandTotal}
                    value={paidAmount}
                    onChange={(e) => { setPaidAmount(e.target.value); setErrors((p) => ({ ...p, paidAmount: '' })); }}
                    placeholder={`0 – ${grandTotal}`}
                    className="w-full pl-9 pr-4 py-3.5 text-[22px] font-bold rounded-xl border outline-none transition-all"
                    style={{ borderColor: errors.paidAmount ? '#FCA5A5' : '#E7E5E4', background: errors.paidAmount ? '#FEF2F2' : 'white', color: '#1A1A1A' }}
                    onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                    onBlur={(e)  => { e.target.style.borderColor = errors.paidAmount ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
                  />
                </div>
                {errors.paidAmount && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.paidAmount}</p>}
              </div>
            )}

            {/* ── Payment summary box ── */}
            {grandTotal > 0 && (
              <div className="rounded-xl p-4 space-y-2.5" style={{ background: '#F9F8F7', border: '1px solid #F0EFED' }}>
                <div className="flex justify-between text-[13.5px]">
                  <span style={{ color: '#78716C' }}>Services Total</span>
                  <span style={{ color: '#1A1A1A', fontWeight: 600 }}>{fmtINR(totalAmount)}</span>
                </div>
                {discountAmt > 0 && (
                  <div className="flex justify-between text-[13.5px]">
                    <span style={{ color: '#78716C' }}>Discount</span>
                    <span style={{ color: '#DC2626', fontWeight: 600 }}>−{fmtINR(discountAmt)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[15px] font-bold pt-1.5 border-t" style={{ borderColor: '#E7E5E4' }}>
                  <span>Grand Total</span>
                  <span>{fmtINR(grandTotal)}</span>
                </div>

                {paymentMethod === 'credit' ? (
                  <div
                    className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl mt-1"
                    style={{ background: '#FFF7ED', border: '1px solid #FED7AA' }}
                  >
                    <span className="text-[13px] font-semibold leading-snug" style={{ color: '#92400E' }}>
                      ₹{fmtINR(grandTotal)} will be recorded as Udhaar (credit) in the customer's ledger.
                      Their outstanding balance will increase by {fmtINR(grandTotal)}.
                    </span>
                  </div>
                ) : (
                  <>
                    {paidAmt > 0 && (
                      <div className="flex justify-between text-[13.5px]">
                        <span style={{ color: '#78716C' }}>Received Now ({paymentMethod.replace('_', ' ')})</span>
                        <span style={{ color: '#047857', fontWeight: 600 }}>+{fmtINR(paidAmt)}</span>
                      </div>
                    )}
                    {pendingAmount > 0 && (
                      <div
                        className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl"
                        style={{ background: '#FFF7ED', border: '1px solid #FED7AA' }}
                      >
                        <div className="flex-1">
                          <p className="text-[13px] font-bold" style={{ color: '#92400E' }}>
                            {fmtINR(pendingAmount)} pending → auto-added as Udhaar
                          </p>
                          <p className="text-[12px] mt-0.5" style={{ color: '#B45309' }}>
                            A credit (udhaar) transaction of {fmtINR(pendingAmount)} will be automatically
                            created in the customer's ledger.
                          </p>
                        </div>
                      </div>
                    )}
                    {pendingAmount <= 0 && paidAmt > 0 && (
                      <div
                        className="flex items-center gap-2 px-3.5 py-3 rounded-xl"
                        style={{ background: '#ECFDF5', border: '1px solid #A7F3D0' }}
                      >
                        <CheckCircle2 size={16} style={{ color: '#047857' }} />
                        <span className="text-[13px] font-semibold" style={{ color: '#065F46' }}>
                          Fully paid — no udhaar will be created.
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* ── Section: Notes ── */}
          <div className="bg-white rounded-2xl p-6" style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}>
            <h2 className="text-[15px] font-bold mb-4" style={{ color: '#1A1A1A' }}>Additional Info</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel>Description <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span></FieldLabel>
                <StyledInput
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Khet jotai, 3 ghante"
                  maxLength={500}
                />
              </div>
              <div>
                <FieldLabel>Notes <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span></FieldLabel>
                <StyledInput
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Internal note or reference"
                  maxLength={1000}
                />
              </div>
            </div>
          </div>

          {/* ── Primary actions (always visible) ── */}
          <div className="sticky bottom-4 z-20 pt-2">
            <div
              className="rounded-2xl p-4 sm:p-5"
              style={{ background: 'white', border: '1px solid #E7E5E4', boxShadow: '0 12px 32px rgba(0,0,0,0.12)' }}
            >
              <div className="flex flex-col sm:flex-row gap-3">
                {/* Save Bill — primary */}
                <button
                  type="submit"
                  onClick={() => { printIntentRef.current = false; }}
                  disabled={loading || submitted || grandTotal <= 0}
                  className="order-1 flex-1 min-h-[52px] flex items-center justify-center gap-2 py-3.5 text-white font-bold text-[15px] rounded-xl transition disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{ background: 'linear-gradient(135deg, #065F46, #047857)', boxShadow: '0 6px 18px rgba(4,120,87,0.28)' }}
                >
                  {loading ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                  {loading ? 'Saving…' : 'Save Bill'}
                </button>

                {/* Save & Print — secondary */}
                <button
                  type="submit"
                  onClick={() => { printIntentRef.current = true; }}
                  disabled={loading || submitted || grandTotal <= 0}
                  className="order-2 flex-1 min-h-[52px] flex items-center justify-center gap-2 py-3.5 text-white font-bold text-[15px] rounded-xl transition disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{ background: '#1A1A1A' }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#333'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = '#1A1A1A'; }}
                >
                  {loading ? <Loader2 size={18} className="animate-spin" /> : <Printer size={17} />}
                  {loading ? 'Saving…' : 'Save & Print'}
                </button>

                {/* Reset — ghost */}
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={loading}
                  className="order-3 sm:flex-none flex items-center justify-center gap-2 px-6 min-h-[52px] py-3.5 text-[15px] font-semibold rounded-xl border transition disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{ borderColor: '#E7E5E4', color: '#57534E', background: 'white' }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; }}
                >
                  <RotateCcw size={16} />
                  Reset
                </button>
              </div>

              {grandTotal <= 0 && (
                <p className="mt-2.5 text-[12px] text-center sm:text-left" style={{ color: '#78716C' }}>
                  Add a customer and at least one line item with a rate to save this bill.
                </p>
              )}
            </div>
          </div>
        </form>
      </div>

      {previewBill && (
        <BillPreviewModal
          bill={previewBill}
          autoPrint={previewAutoPrint}
          onClose={() => { setPreviewBill(null); navigate('/billing'); }}
        />
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
