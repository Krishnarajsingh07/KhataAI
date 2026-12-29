/**
 * EquipmentManagementPage — tractor / machinery businesses.
 *
 * Independent equipment records (name, type, registration number, hourly rate,
 * fixed service rate, availability status) with an add / edit / delete flow and
 * per-equipment usage history. Every request is scoped to the active business
 * (x-business-id header), so shop inventory never appears here and vice-versa.
 */
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Tractor,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Toast from '../components/ui/Toast';
import DashboardLayout from '../layouts/DashboardLayout';
import { useBusiness } from '../context/business-context';
import equipmentService from '../services/equipmentService';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const fmtINR = (n) => `₹${round2(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const STATUS_META = {
  available:   { label: 'Available',   color: '#047857', bg: '#ECFDF5', border: '#A7F3D0' },
  in_use:      { label: 'In Use',      color: '#B45309', bg: '#FFF7ED', border: '#FED7AA' },
  maintenance: { label: 'Maintenance', color: '#DC2626', bg: '#FEF2F2', border: '#FECACA' },
};

const EMPTY_FORM = {
  name: '',
  type: '',
  registrationNumber: '',
  hourlyRate: '',
  fixedServiceRate: '',
  status: 'available',
  notes: '',
};

// ─── Styled field helpers ──────────────────────────────────────────────────

function FieldLabel({ children, required }) {
  return (
    <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
      {children}{required && ' *'}
    </label>
  );
}

function StyledInput({ error, ...props }) {
  return (
    <input
      {...props}
      className="w-full px-3.5 py-2.5 text-[14px] rounded-xl border outline-none transition-all"
      style={{
        borderColor: error ? '#FCA5A5' : '#E7E5E4',
        background: error ? '#FEF2F2' : 'white',
        color: 'var(--text)',
      }}
      onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
      onBlur={(e) => { e.target.style.borderColor = error ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
    />
  );
}

function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.available;
  return (
    <span
      className="inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
      style={{ background: meta.bg, color: meta.color, border: `1px solid ${meta.border}` }}
    >
      {meta.label}
    </span>
  );
}

// ─── Equipment form modal ──────────────────────────────────────────────────

function EquipmentFormModal({ initial, onClose, onSaved }) {
  const isEdit = Boolean(initial?._id);
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    ...(initial || {}),
    hourlyRate: initial?.hourlyRate ?? '',
    fixedServiceRate: initial?.fixedServiceRate ?? '',
  }));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (field, value) => {
    setForm((p) => ({ ...p, [field]: value }));
    setErrors((p) => ({ ...p, [field]: '' }));
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Equipment name is required.';
    for (const f of ['hourlyRate', 'fixedServiceRate']) {
      if (form[f] !== '' && form[f] !== null) {
        const v = Number(form[f]);
        if (!Number.isFinite(v) || v < 0) e[f] = 'Rate cannot be negative.';
      }
    }
    return e;
  };

  const handleSubmit = async (evt) => {
    evt.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setSaving(true);
    setServerError('');
    const payload = {
      name: form.name.trim(),
      type: form.type.trim(),
      registrationNumber: form.registrationNumber.trim(),
      hourlyRate: form.hourlyRate === '' ? 0 : Number(form.hourlyRate),
      fixedServiceRate: form.fixedServiceRate === '' ? 0 : Number(form.fixedServiceRate),
      status: form.status,
      notes: form.notes.trim(),
    };
    try {
      if (isEdit) await equipmentService.update(initial._id, payload);
      else await equipmentService.create(payload);
      onSaved(isEdit ? 'Equipment updated.' : 'Equipment added.');
    } catch (err) {
      setServerError(err.response?.data?.message || 'Failed to save equipment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.45)' }}>
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto" style={{ boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
        <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: '#F0EFED' }}>
          <h2 className="text-[16px] font-bold" style={{ color: 'var(--text)' }}>
            {isEdit ? 'Edit Equipment' : 'Add Equipment'}
          </h2>
          <button onClick={onClose} className="p-1.5 rounded-lg transition" style={{ color: 'var(--muted)' }}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="px-6 py-5 space-y-4">
          {serverError && (
            <div className="px-3.5 py-2.5 rounded-xl text-[13px] font-medium" style={{ background: 'var(--danger-soft)', border: '1px solid #FECACA', color: '#DC2626' }}>
              {serverError}
            </div>
          )}

          <div>
            <FieldLabel required>Equipment Name</FieldLabel>
            <StyledInput value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Mahindra 575 DI" error={errors.name} />
            {errors.name && <p className="mt-1 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.name}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Type</FieldLabel>
              <StyledInput value={form.type} onChange={(e) => set('type', e.target.value)} placeholder="Tractor / Harvester" />
            </div>
            <div>
              <FieldLabel>Registration No.</FieldLabel>
              <StyledInput value={form.registrationNumber} onChange={(e) => set('registrationNumber', e.target.value)} placeholder="MH 12 AB 1234" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Hourly Rate (₹)</FieldLabel>
              <StyledInput type="number" min="0" step="0.01" value={form.hourlyRate} onChange={(e) => set('hourlyRate', e.target.value)} placeholder="600" error={errors.hourlyRate} />
              {errors.hourlyRate && <p className="mt-1 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.hourlyRate}</p>}
            </div>
            <div>
              <FieldLabel>Fixed Service Rate (₹)</FieldLabel>
              <StyledInput type="number" min="0" step="0.01" value={form.fixedServiceRate} onChange={(e) => set('fixedServiceRate', e.target.value)} placeholder="1500" error={errors.fixedServiceRate} />
              {errors.fixedServiceRate && <p className="mt-1 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.fixedServiceRate}</p>}
            </div>
          </div>

          <div>
            <FieldLabel>Availability Status</FieldLabel>
            <select
              value={form.status}
              onChange={(e) => set('status', e.target.value)}
              className="w-full px-3.5 py-2.5 text-[14px] rounded-xl border outline-none bg-white"
              style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
            >
              <option value="available">Available</option>
              <option value="in_use">In Use</option>
              <option value="maintenance">Maintenance</option>
            </select>
          </div>

          <div>
            <FieldLabel>Notes</FieldLabel>
            <StyledInput value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Optional" />
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-3 text-[14px] font-semibold rounded-xl border transition" style={{ borderColor: 'var(--border)', color: 'var(--muted)', background: 'var(--surface)' }}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className="flex-1 flex items-center justify-center gap-2 py-3 text-white font-bold text-[14px] rounded-xl transition disabled:opacity-60" style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}>
              {saving && <Loader2 size={16} className="animate-spin" />}
              {isEdit ? 'Save Changes' : 'Add Equipment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Usage history modal ───────────────────────────────────────────────────

function UsageHistoryModal({ equipment, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    equipmentService.getById(equipment._id)
      .then((res) => { if (active) setData(res.data); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [equipment._id]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.45)' }}>
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col" style={{ boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
        <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: '#F0EFED' }}>
          <div>
            <h2 className="text-[16px] font-bold" style={{ color: 'var(--text)' }}>{equipment.name}</h2>
            <p className="text-[12.5px]" style={{ color: 'var(--muted)' }}>Equipment usage history</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg transition" style={{ color: 'var(--muted)' }}><X size={18} /></button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 size={24} className="animate-spin" style={{ color: '#047857' }} />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3 px-6 py-4">
              {[
                { label: 'Total Hours', value: round2(data?.usageSummary?.hours || 0) },
                { label: 'Total Revenue', value: fmtINR(data?.usageSummary?.revenue || 0) },
                { label: 'Records', value: data?.usageSummary?.records || 0 },
              ].map((c) => (
                <div key={c.label} className="rounded-xl p-3" style={{ background: 'var(--surface)', border: '1px solid #F0EFED' }}>
                  <p className="text-[11.5px] font-semibold" style={{ color: 'var(--muted)' }}>{c.label}</p>
                  <p className="text-[18px] font-bold" style={{ color: 'var(--text)' }}>{c.value}</p>
                </div>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-6">
              {(!data?.usage || data.usage.length === 0) ? (
                <p className="text-center py-10 text-[13.5px]" style={{ color: 'var(--muted)' }}>No usage recorded yet.</p>
              ) : (
                <table className="w-full text-[13px]">
                  <thead>
                    <tr style={{ color: 'var(--muted)' }}>
                      <th className="text-left py-2 font-semibold">Date</th>
                      <th className="text-left py-2 font-semibold">Service</th>
                      <th className="text-right py-2 font-semibold">Qty</th>
                      <th className="text-right py-2 font-semibold">Rate</th>
                      <th className="text-right py-2 font-semibold">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.usage.map((u) => (
                      <tr key={u._id} style={{ borderTop: '1px solid #F5F5F3' }}>
                        <td className="py-2.5" style={{ color: 'var(--text)' }}>{new Date(u.usageDate).toLocaleDateString('en-IN')}</td>
                        <td className="py-2.5" style={{ color: 'var(--muted)' }}>{u.servicePerformed || '—'}</td>
                        <td className="py-2.5 text-right" style={{ color: 'var(--text)' }}>{round2(u.quantity)} {u.unit}</td>
                        <td className="py-2.5 text-right" style={{ color: 'var(--muted)' }}>{fmtINR(u.rate)}</td>
                        <td className="py-2.5 text-right font-semibold" style={{ color: '#047857' }}>{fmtINR(u.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────

export default function EquipmentManagementPage() {
  const { activeBusinessId, version } = useBusiness();
  const [equipment, setEquipment] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [formFor, setFormFor] = useState(null); // {} = add, {equipment} = edit
  const [historyFor, setHistoryFor] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [toast, setToast] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await equipmentService.getAll({ search, status: statusFilter });
      setEquipment(res.data?.equipment || []);
    } catch {
      setEquipment([]);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  // Reload whenever the business changes (version) or filters change.
  useEffect(() => {
    (async () => { await load(); })();
  }, [load, version, activeBusinessId]);

  const handleDelete = async (item) => {
    setDeleting(item._id);
    try {
      await equipmentService.remove(item._id);
      setToast({ message: 'Equipment removed.', type: 'success' });
      load();
    } catch (err) {
      setToast({ message: err.response?.data?.message || 'Failed to remove equipment.', type: 'error' });
    } finally {
      setDeleting(null);
    }
  };

  const stats = {
    total: equipment.length,
    available: equipment.filter((e) => e.status === 'available').length,
    inUse: equipment.filter((e) => e.status === 'in_use').length,
    maintenance: equipment.filter((e) => e.status === 'maintenance').length,
    revenue: equipment.reduce((s, e) => s + (e.totalRevenue || 0), 0),
  };

  return (
    <DashboardLayout breadcrumb="Equipment Management">
      <div className="max-w-6xl mx-auto pb-10">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div>
            <h1 className="text-[22px] font-bold flex items-center gap-2" style={{ color: 'var(--text)', letterSpacing: '-0.02em' }}>
              <Tractor size={22} style={{ color: '#047857' }} />
              Equipment Management
            </h1>
            <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
              Machinery records with hourly &amp; fixed rates, availability and usage history.
            </p>
          </div>
          <button
            onClick={() => setFormFor({})}
            className="flex items-center justify-center gap-2 px-4 py-2.5 text-white font-bold text-[13.5px] rounded-xl transition"
            style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
          >
            <Plus size={15} />
            Add Equipment
          </button>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
          {[
            { label: 'Equipment', value: stats.total, icon: Tractor, color: '#312E81' },
            { label: 'Available', value: stats.available, icon: CheckCircle2, color: '#047857' },
            { label: 'In Use', value: stats.inUse, icon: Clock, color: '#B45309' },
            { label: 'Maintenance', value: stats.maintenance, icon: Wrench, color: '#DC2626' },
            { label: 'Usage Revenue', value: fmtINR(stats.revenue), icon: Tractor, color: '#065F46' },
          ].map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="bg-white rounded-2xl p-3.5" style={{ border: '1px solid #E7E5E4' }}>
              <Icon size={16} style={{ color }} />
              <p className="text-[11.5px] font-semibold mt-1.5" style={{ color: 'var(--muted)' }}>{label}</p>
              <p className="text-[18px] font-bold" style={{ color: 'var(--text)' }}>{value}</p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, type or registration no."
            className="flex-1 px-3.5 py-2.5 text-[14px] rounded-xl border outline-none bg-white"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2.5 text-[14px] rounded-xl border outline-none bg-white"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <option value="">All statuses</option>
            <option value="available">Available</option>
            <option value="in_use">In Use</option>
            <option value="maintenance">Maintenance</option>
          </select>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl overflow-hidden" style={{ border: '1px solid #E7E5E4' }}>
          {loading ? (
            <div className="flex items-center justify-center py-24">
              <Loader2 size={26} className="animate-spin" style={{ color: '#047857' }} />
            </div>
          ) : equipment.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Tractor size={36} style={{ color: '#D6D3D1' }} />
              <p className="text-[14px] font-semibold" style={{ color: 'var(--muted)' }}>No equipment yet</p>
              <button
                onClick={() => setFormFor({})}
                className="text-[13px] font-semibold px-3.5 py-2 rounded-lg"
                style={{ background: 'var(--success-soft)', color: '#047857' }}
              >
                Add your first equipment
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead>
                  <tr style={{ background: 'var(--surface)', color: 'var(--muted)' }}>
                    <th className="text-left px-4 py-3 font-semibold">Name</th>
                    <th className="text-left px-4 py-3 font-semibold">Type</th>
                    <th className="text-left px-4 py-3 font-semibold">Reg. No.</th>
                    <th className="text-right px-4 py-3 font-semibold">Hourly</th>
                    <th className="text-right px-4 py-3 font-semibold">Fixed</th>
                    <th className="text-right px-4 py-3 font-semibold">Hours</th>
                    <th className="text-left px-4 py-3 font-semibold">Status</th>
                    <th className="text-right px-4 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {equipment.map((e) => (
                    <tr key={e._id} style={{ borderTop: '1px solid #F5F5F3' }}>
                      <td className="px-4 py-3 font-semibold" style={{ color: 'var(--text)' }}>{e.name}</td>
                      <td className="px-4 py-3" style={{ color: 'var(--muted)' }}>{e.type || '—'}</td>
                      <td className="px-4 py-3" style={{ color: 'var(--muted)' }}>{e.registrationNumber || '—'}</td>
                      <td className="px-4 py-3 text-right" style={{ color: 'var(--text)' }}>{e.hourlyRate ? fmtINR(e.hourlyRate) : '—'}</td>
                      <td className="px-4 py-3 text-right" style={{ color: 'var(--text)' }}>{e.fixedServiceRate ? fmtINR(e.fixedServiceRate) : '—'}</td>
                      <td className="px-4 py-3 text-right" style={{ color: 'var(--muted)' }}>{round2(e.totalHours || 0)}</td>
                      <td className="px-4 py-3"><StatusBadge status={e.status} /></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button onClick={() => setHistoryFor(e)} title="Usage history" className="p-2 rounded-lg transition" style={{ color: '#047857' }}>
                            <Clock size={15} />
                          </button>
                          <button onClick={() => setFormFor(e)} title="Edit" className="p-2 rounded-lg transition" style={{ color: 'var(--muted)' }}>
                            <Pencil size={15} />
                          </button>
                          <button onClick={() => handleDelete(e)} disabled={deleting === e._id} title="Delete" className="p-2 rounded-lg transition" style={{ color: '#DC2626' }}>
                            {deleting === e._id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Cross-business note */}
        <div className="flex items-start gap-2.5 mt-4 px-4 py-3 rounded-xl" style={{ background: 'var(--surface)' }}>
          <AlertTriangle size={15} style={{ color: 'var(--muted)', marginTop: 1 }} />
          <p className="text-[12.5px]" style={{ color: 'var(--muted)' }}>
            Equipment belongs only to the selected tractor business. Shop products and tractor
            equipment never mix.
          </p>
        </div>
      </div>

      {formFor && (
        <EquipmentFormModal
          initial={formFor._id ? formFor : null}
          onClose={() => setFormFor(null)}
          onSaved={(msg) => { setFormFor(null); setToast({ message: msg, type: 'success' }); load(); }}
        />
      )}
      {historyFor && <UsageHistoryModal equipment={historyFor} onClose={() => setHistoryFor(null)} />}
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
