import { Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import equipmentService from '../../services/equipmentService';

export default function EquipmentFormModal({ equipment, onClose, onSaved }) {
  const isEdit = Boolean(equipment);

  const [form, setForm] = useState({
    name:              equipment?.name              || '',
    type:              equipment?.type              || '',
    registrationNumber: equipment?.registrationNumber || '',
    hourlyRate:        equipment?.hourlyRate        != null ? String(equipment.hourlyRate) : '',
    fixedServiceRate:  equipment?.fixedServiceRate  != null ? String(equipment.fixedServiceRate) : '',
    status:            equipment?.status            || 'available',
    notes:             equipment?.notes             || '',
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
    if (!form.name.trim())                      e.name = 'Equipment name is required.';
    if (form.hourlyRate !== '') {
      const r = Number(form.hourlyRate);
      if (!Number.isFinite(r) || r < 0)         e.hourlyRate = 'Rate cannot be negative.';
    }
    if (form.fixedServiceRate !== '') {
      const r = Number(form.fixedServiceRate);
      if (!Number.isFinite(r) || r < 0)         e.fixedServiceRate = 'Rate cannot be negative.';
    }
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
        name:              form.name.trim(),
        type:              form.type.trim(),
        registrationNumber: form.registrationNumber.trim(),
        hourlyRate:        form.hourlyRate === '' ? 0 : Number(form.hourlyRate),
        fixedServiceRate:  form.fixedServiceRate === '' ? 0 : Number(form.fixedServiceRate),
        status:            form.status,
        notes:             form.notes.trim(),
      };
      const res = isEdit
        ? await equipmentService.update(equipment._id, payload)
        : await equipmentService.create(payload);
      onSaved(res.data.equipment);
    } catch (err) {
      setServerError(err.response?.data?.message || 'Failed to save equipment.');
    } finally {
      setLoading(false);
    }
  };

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
              {isEdit ? 'Edit Equipment' : 'Add Equipment'}
            </h3>
            <p className="text-[12.5px] mt-0.5" style={{ color: '#78716C' }}>
              Tractor / machinery record for billing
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
            <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Equipment Name *</label>
            <input type="text" value={form.name} onChange={(e) => change('name', e.target.value)}
              placeholder="e.g. Mahindra 575 DI, Rotavator" maxLength={100}
              className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
              style={{ borderColor: errors.name ? '#FCA5A5' : '#E7E5E4', background: errors.name ? '#FEF2F2' : 'white', color: '#1A1A1A' }}
              onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
              onBlur={(e)  => { e.target.style.borderColor = errors.name ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
            />
            {errors.name && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.name}</p>}
          </div>

          {/* Type + Registration Number */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Type</label>
              <input type="text" value={form.type} onChange={(e) => change('type', e.target.value)}
                placeholder="Tractor, Harvester, Rotavator…" maxLength={60}
                className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
                style={{ borderColor: '#E7E5E4', background: 'white', color: '#1A1A1A' }}
                onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                onBlur={(e)  => { e.target.style.borderColor = '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Registration No.</label>
              <input type="text" value={form.registrationNumber} onChange={(e) => change('registrationNumber', e.target.value)}
                placeholder="MH 12 AB 1234" maxLength={30}
                className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
                style={{ borderColor: '#E7E5E4', background: 'white', color: '#1A1A1A' }}
                onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                onBlur={(e)  => { e.target.style.borderColor = '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
              />
            </div>
          </div>

          {/* Rates */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Hourly Rate (₹)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold select-none" style={{ color: '#78716C' }}>₹</span>
                <input type="number" step="0.01" min="0" value={form.hourlyRate} onChange={(e) => change('hourlyRate', e.target.value)} placeholder="600"
                  className="w-full pl-9 pr-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
                  style={{ borderColor: errors.hourlyRate ? '#FCA5A5' : '#E7E5E4', background: errors.hourlyRate ? '#FEF2F2' : 'white', color: '#1A1A1A' }}
                  onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                  onBlur={(e)  => { e.target.style.borderColor = errors.hourlyRate ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
                />
              </div>
              {errors.hourlyRate && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.hourlyRate}</p>}
            </div>

            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Fixed Service Rate (₹)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold select-none" style={{ color: '#78716C' }}>₹</span>
                <input type="number" step="0.01" min="0" value={form.fixedServiceRate} onChange={(e) => change('fixedServiceRate', e.target.value)} placeholder="Optional — e.g. 1500 per trip"
                  className="w-full pl-9 pr-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
                  style={{ borderColor: errors.fixedServiceRate ? '#FCA5A5' : '#E7E5E4', background: errors.fixedServiceRate ? '#FEF2F2' : 'white', color: '#1A1A1A' }}
                  onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                  onBlur={(e)  => { e.target.style.borderColor = errors.fixedServiceRate ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
                />
              </div>
              {errors.fixedServiceRate && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.fixedServiceRate}</p>}
            </div>
          </div>

          {/* Status */}
          <div>
            <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Availability Status</label>
            <select value={form.status} onChange={(e) => change('status', e.target.value)}
              className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all bg-white"
              style={{ borderColor: '#E7E5E4', color: '#1A1A1A' }}
              onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
              onBlur={(e)  => { e.target.style.borderColor = '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
            >
              <option value="available">Available</option>
              <option value="in_use">In Use</option>
              <option value="maintenance">Maintenance</option>
            </select>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>
              Notes <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span>
            </label>
            <textarea value={form.notes} onChange={(e) => change('notes', e.target.value)}
              placeholder="Brief notes…" rows={2} maxLength={500}
              className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all resize-none"
              style={{ borderColor: '#E7E5E4', background: 'white', color: '#1A1A1A' }}
              onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
              onBlur={(e)  => { e.target.style.borderColor = '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
            />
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
              {loading ? 'Saving…' : isEdit ? 'Update' : 'Add Equipment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}