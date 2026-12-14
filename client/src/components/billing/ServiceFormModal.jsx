import { Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import billingService from '../../services/billingService';
import { UNIT_OPTIONS, unitDisplayLabel } from './serviceUnits';

export default function ServiceFormModal({ service, onClose, onSaved }) {
  const isEdit = Boolean(service);

  const [form, setForm] = useState({
    name:        service?.name        || '',
    rate:        service?.rate        != null ? String(service.rate) : '',
    unit:        service?.unit        || 'hour',
    customUnit:  service?.customUnit  || '',
    description: service?.description || '',
    category:    service?.category    || '',
    brand:       service?.brand       || '',
    trackInventory: Boolean(service?.trackInventory),
    minStockLevel:  service?.minStockLevel != null ? String(service.minStockLevel) : '',
    costPrice:      service?.costPrice != null ? String(service.costPrice) : '',
    supplier:       service?.supplier || '',
    supplierPhone:  service?.supplierPhone || '',
    expiryDate:     service?.expiryDate ? String(service.expiryDate).slice(0, 10) : '',
    allowNegativeStock: Boolean(service?.allowNegativeStock),
  });
  const [errors,      setErrors]      = useState({});
  const [loading,     setLoading]     = useState(false);
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    const fn = (e) => { if (e.key === 'Escape' && !loading) onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [loading, onClose]);

  const change = (field, value) => {
    setForm((p) => ({ ...p, [field]: value }));
    if (errors[field]) setErrors((p) => ({ ...p, [field]: '' }));
    if (serverError)   setServerError('');
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim())                       e.name = 'Service name is required.';
    const r = Number(form.rate);
    if (!form.rate || isNaN(r) || r <= 0)        e.rate = 'Enter a valid rate greater than ₹0.';
    if (!form.unit)                              e.unit = 'Please select a billing unit.';
    if (form.unit === 'custom' && !form.customUnit.trim()) e.customUnit = 'Enter your custom unit label.';
    return e;
  };

  const handleSubmit = async (evt) => {
    evt.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setLoading(true);
    setServerError('');
    try {
      const payload = {
        name:        form.name.trim(),
        rate:        Number(form.rate),
        unit:        form.unit,
        customUnit:  form.unit === 'custom' ? form.customUnit.trim() : '',
        description: form.description.trim(),
        category:    form.category.trim(),
        brand:       form.brand.trim(),
        trackInventory: Boolean(form.trackInventory),
        allowNegativeStock: Boolean(form.trackInventory && form.allowNegativeStock),
        minStockLevel: form.trackInventory && form.minStockLevel !== '' ? Number(form.minStockLevel) : 0,
        costPrice:     form.trackInventory && form.costPrice !== '' ? Number(form.costPrice) : 0,
        supplier:      form.trackInventory ? form.supplier.trim() : '',
        supplierPhone: form.trackInventory ? form.supplierPhone.trim() : '',
        expiryDate:    form.trackInventory && form.expiryDate ? form.expiryDate : null,
      };
      const res = isEdit
        ? await billingService.updateService(service._id, payload)
        : await billingService.createService(payload);
      onSaved(res.data.service);
    } catch (err) {
      setServerError(err.response?.data?.message || 'Failed to save service.');
    } finally {
      setLoading(false);
    }
  };

  const displayLabel = unitDisplayLabel(form.unit, form.customUnit);

  // Group options for the select
  const groups = [...new Set(UNIT_OPTIONS.map((u) => u.group))];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)' }}
      onClick={() => { if (!loading) onClose(); }}
    >
      <div
        className="bg-white w-full max-w-lg rounded-2xl shadow-2xl max-h-[92vh] overflow-y-auto"
        style={{ border: '1px solid #EDEBE8' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: '#F5F5F3' }}>
          <div>
            <h3 className="text-[17px] font-bold" style={{ color: '#1A1A1A' }}>
              {isEdit ? 'Edit Service / Product' : 'Add Service / Product'}
            </h3>
            <p className="text-[12.5px] mt-0.5" style={{ color: '#78716C' }}>
              Reusable item for billing
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={loading}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition"
            style={{ background: '#F5F5F3', color: '#78716C' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#E7E5E4'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="px-6 py-5 space-y-4">
          {serverError && (
            <div className="px-4 py-3 rounded-xl text-[13px] font-medium"
              style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626' }}>
              {serverError}
            </div>
          )}

          {/* Name */}
          <div>
            <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Service / Product Name *</label>
            <input type="text" value={form.name} onChange={(e) => change('name', e.target.value)}
              placeholder="e.g. Cultivator, Rice (25kg), Labour" maxLength={100}
              className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
              style={{ borderColor: errors.name ? '#FCA5A5' : '#E7E5E4', background: errors.name ? '#FEF2F2' : 'white', color: '#1A1A1A' }}
              onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
              onBlur={(e)  => { e.target.style.borderColor = errors.name ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
            />
            {errors.name && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.name}</p>}
          </div>

          {/* Rate + Unit */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Rate (₹) *</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold select-none" style={{ color: '#78716C' }}>₹</span>
                <input type="number" step="0.01" min="0.01" value={form.rate} onChange={(e) => change('rate', e.target.value)} placeholder="600"
                  className="w-full pl-9 pr-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
                  style={{ borderColor: errors.rate ? '#FCA5A5' : '#E7E5E4', background: errors.rate ? '#FEF2F2' : 'white', color: '#1A1A1A' }}
                  onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                  onBlur={(e)  => { e.target.style.borderColor = errors.rate ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
                />
              </div>
              {errors.rate && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.rate}</p>}
            </div>

            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Unit *</label>
              <select value={form.unit} onChange={(e) => change('unit', e.target.value)}
                className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all bg-white"
                style={{ borderColor: errors.unit ? '#FCA5A5' : '#E7E5E4', color: '#1A1A1A' }}
                onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                onBlur={(e)  => { e.target.style.borderColor = '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
              >
                {groups.map((grp) => (
                  <optgroup key={grp} label={grp}>
                    {UNIT_OPTIONS.filter((u) => u.group === grp).map((u) => (
                      <option key={u.value} value={u.value}>{u.label}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {errors.unit && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.unit}</p>}
            </div>
          </div>

          {/* Custom unit label — shown only when unit === 'custom' */}
          {form.unit === 'custom' && (
            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Custom Unit Label *</label>
              <input type="text" value={form.customUnit} onChange={(e) => change('customUnit', e.target.value)}
                placeholder="e.g. Quintal, Peti, Bundle" maxLength={50}
                className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
                style={{ borderColor: errors.customUnit ? '#FCA5A5' : '#E7E5E4', background: errors.customUnit ? '#FEF2F2' : 'white', color: '#1A1A1A' }}
                onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                onBlur={(e)  => { e.target.style.borderColor = errors.customUnit ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
              />
              {errors.customUnit && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.customUnit}</p>}
            </div>
          )}

          {/* Rate preview */}
          {form.rate && Number(form.rate) > 0 && (
            <div className="px-4 py-2.5 rounded-xl" style={{ background: '#ECFDF5', border: '1px solid #A7F3D0' }}>
              <p className="text-[13px] font-semibold" style={{ color: '#065F46' }}>
                ₹{Number(form.rate).toLocaleString('en-IN')} per {displayLabel.toLowerCase()}
              </p>
            </div>
          )}

          {/* Description */}
          <div>
            <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>
              Description <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span>
            </label>
            <textarea value={form.description} onChange={(e) => change('description', e.target.value)}
              placeholder="Brief description…" rows={2} maxLength={300}
              className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all resize-none"
              style={{ borderColor: '#E7E5E4', background: 'white', color: '#1A1A1A' }}
              onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
              onBlur={(e)  => { e.target.style.borderColor = '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
            />
          </div>

          {/* Category + Brand */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>
                Category <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span>
              </label>
              <input type="text" value={form.category} onChange={(e) => change('category', e.target.value)}
                placeholder="e.g. Fertilizer, Pesticide" maxLength={60}
                className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all bg-white"
                style={{ borderColor: '#E7E5E4', color: '#1A1A1A' }} />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>
                Brand <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span>
              </label>
              <input type="text" value={form.brand} onChange={(e) => change('brand', e.target.value)}
                placeholder="e.g. IFFCO" maxLength={60}
                className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all bg-white"
                style={{ borderColor: '#E7E5E4', color: '#1A1A1A' }} />
            </div>
          </div>

          {/* Inventory tracking */}
          <div className="rounded-xl border p-3.5 space-y-3" style={{ borderColor: '#E7E5E4', background: '#FAFAF7' }}>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={form.trackInventory}
                onChange={(e) => change('trackInventory', e.target.checked)}
                className="w-4 h-4 accent-emerald-700" />
              <span className="text-[13px] font-semibold" style={{ color: '#1A1A1A' }}>Track inventory for this item</span>
            </label>
            <p className="text-[11.5px] -mt-1.5" style={{ color: '#78716C' }}>
              Sold quantities are deducted automatically when a bill is created.
            </p>

            {form.trackInventory && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Minimum stock</label>
                    <input type="number" min="0" step="1" value={form.minStockLevel}
                      onChange={(e) => change('minStockLevel', e.target.value)} placeholder="0"
                      className="w-full px-4 py-2.5 text-[13.5px] rounded-xl border outline-none bg-white"
                      style={{ borderColor: '#E7E5E4', color: '#1A1A1A' }} />
                  </div>
                  <div>
                    <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Cost price (₹)</label>
                    <input type="number" min="0" step="0.01" value={form.costPrice}
                      onChange={(e) => change('costPrice', e.target.value)} placeholder="—"
                      className="w-full px-4 py-2.5 text-[13.5px] rounded-xl border outline-none bg-white"
                      style={{ borderColor: '#E7E5E4', color: '#1A1A1A' }} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Supplier</label>
                    <input type="text" maxLength={80} value={form.supplier}
                      onChange={(e) => change('supplier', e.target.value)} placeholder="—"
                      className="w-full px-4 py-2.5 text-[13.5px] rounded-xl border outline-none bg-white"
                      style={{ borderColor: '#E7E5E4', color: '#1A1A1A' }} />
                  </div>
                  <div>
                    <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Supplier phone</label>
                    <input type="text" maxLength={15} value={form.supplierPhone}
                      onChange={(e) => change('supplierPhone', e.target.value)} placeholder="—"
                      className="w-full px-4 py-2.5 text-[13.5px] rounded-xl border outline-none bg-white"
                      style={{ borderColor: '#E7E5E4', color: '#1A1A1A' }} />
                  </div>
                </div>
                <div>
                  <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>
                    Expiry date <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span>
                  </label>
                  <input type="date" value={form.expiryDate}
                    onChange={(e) => change('expiryDate', e.target.value)}
                    className="w-full px-4 py-2.5 text-[13.5px] rounded-xl border outline-none bg-white"
                    style={{ borderColor: '#E7E5E4', color: '#1A1A1A' }} />
                </div>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input type="checkbox" checked={form.allowNegativeStock}
                    onChange={(e) => change('allowNegativeStock', e.target.checked)}
                    className="w-4 h-4 accent-emerald-700" />
                  <span className="text-[12.5px] font-medium" style={{ color: '#57534E' }}>Allow selling below zero stock</span>
                </label>
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} disabled={loading}
              className="flex-1 py-3 text-[13.5px] font-semibold rounded-xl border transition disabled:opacity-50"
              style={{ borderColor: '#E7E5E4', color: '#57534E', background: 'white' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; }}>
              Cancel
            </button>
            <button type="submit" disabled={loading}
              className="flex-1 flex items-center justify-center gap-2 py-3 text-white font-bold text-[13.5px] rounded-xl transition disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}>
              {loading && <Loader2 size={15} className="animate-spin" />}
              {loading ? 'Saving…' : isEdit ? 'Update' : 'Add Service'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
