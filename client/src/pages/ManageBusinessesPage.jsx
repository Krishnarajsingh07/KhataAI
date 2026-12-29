/**
 * ManageBusinessesPage — view, edit, activate/deactivate and switch businesses.
 */
import {
  Building2, CheckCircle2, Edit3, Loader2, Plus, PowerOff,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import { useBusiness } from '../context/business-context';
import businessService from '../services/businessService';
import Toast from '../components/ui/Toast';

const ICONS = {
  tractor_services: '🚜', transport: '🚛', kirana: '🏪', agriculture: '🌾',
  workshop: '🔧', equipment_rental: '⚙️', general_store: '🛒',
  agricultural_chemicals: '🌿', other: '💼',
};
const LABELS = {
  tractor_services: 'Tractor Services', transport: 'Transport', kirana: 'Kirana',
  agriculture: 'Agriculture', workshop: 'Workshop', equipment_rental: 'Equipment Rental',
  general_store: 'General Store', agricultural_chemicals: 'Kheti Ki Dawa', other: 'Other',
};

function EditModal({ business, onClose, onSaved }) {
  const [name,    setName]    = useState(business.name);
  const [phone,   setPhone]   = useState(business.phone || '');
  const [address, setAddress] = useState(business.address || '');
  const [gst,     setGst]     = useState(business.gstNumber || '');
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  const save = async () => {
    if (!name.trim()) { setError('Business name is required.'); return; }
    setLoading(true);
    try {
      const res = await businessService.update(business._id, { name: name.trim(), phone, address, gstNumber: gst });
      onSaved(res.data.business);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}>
      <div className="bg-white w-full max-w-md rounded-2xl p-6" style={{ border: '1px solid #EDEBE8', boxShadow: '0 20px 60px rgba(0,0,0,0.15)' }}
        onClick={(e) => e.stopPropagation()}>
        <h3 className="text-[17px] font-bold mb-4" style={{ color: 'var(--text)' }}>Edit Business</h3>
        {error && <div className="mb-4 px-3 py-2.5 rounded-xl text-[13px]" style={{ background: 'var(--danger-soft)', color: '#DC2626' }}>{error}</div>}
        <div className="space-y-3">
          {[
            { label: 'Business Name *', value: name,    set: setName,    ph: 'Business name' },
            { label: 'Mobile Number',   value: phone,   set: setPhone,   ph: '98765 43210' },
            { label: 'Address',         value: address, set: setAddress, ph: 'Village, District' },
            { label: 'GST Number',      value: gst,     set: setGst,     ph: '22AAAAA0000A1Z5' },
          ].map(({ label, value, set, ph }) => (
            <div key={label}>
              <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>{label}</label>
              <input type="text" value={value} onChange={(e) => set(e.target.value)} placeholder={ph}
                className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
                style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                onBlur={(e)  => { e.target.style.borderColor = '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
              />
            </div>
          ))}
        </div>
        <div className="flex gap-3 mt-5">
          <button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl border text-[13.5px] font-semibold"
            style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; }}>
            Cancel
          </button>
          <button type="button" onClick={save} disabled={loading}
            className="flex-1 flex items-center justify-center gap-2 py-3 text-white font-bold text-[13.5px] rounded-xl disabled:opacity-60"
            style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}>
            {loading && <Loader2 size={14} className="animate-spin" />}
            {loading ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ManageBusinessesPage() {
  const navigate = useNavigate();
  const { businesses, activeBusiness, switchBusiness, refresh } = useBusiness();
  const [editBiz,     setEditBiz]     = useState(null);
  const [togglingId,  setTogglingId]  = useState(null);
  const [toast,       setToast]       = useState(null);

  const handleToggle = async (biz) => {
    if (!window.confirm(`${biz.isActive ? 'Deactivate' : 'Activate'} "${biz.name}"?`)) return;
    setTogglingId(biz._id);
    try {
      await businessService.update(biz._id, { isActive: !biz.isActive });
      refresh();
      setToast({ message: `Business ${biz.isActive ? 'deactivated' : 'activated'}.`, type: 'success' });
    } catch (err) {
      setToast({ message: err.response?.data?.message || 'Failed to update.', type: 'error' });
    } finally {
      setTogglingId(null);
    }
  };

  const handleSaved = (updated) => {
    setEditBiz(null);
    refresh();
    setToast({ message: `${updated.name} updated.`, type: 'success' });
  };

  return (
    <DashboardLayout breadcrumb="Manage Businesses">
      <div className="max-w-3xl mx-auto pb-10">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-[22px] font-bold" style={{ color: 'var(--text)', letterSpacing: '-0.02em' }}>My Businesses</h1>
            <p className="text-[13px] mt-0.5" style={{ color: 'var(--muted)' }}>{businesses.length} business{businesses.length !== 1 ? 'es' : ''} registered</p>
          </div>
          <button type="button" onClick={() => navigate('/businesses/new')}
            className="flex items-center gap-2 px-4 py-2.5 text-white font-semibold text-[13.5px] rounded-xl transition"
            style={{ background: 'linear-gradient(135deg, #065F46, #047857)', boxShadow: '0 2px 8px rgba(4,120,87,0.25)' }}
            onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 4px 14px rgba(4,120,87,0.35)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.boxShadow = '0 2px 8px rgba(4,120,87,0.25)'; }}>
            <Plus size={16} />Add Business
          </button>
        </div>

        {/* Business cards */}
        {businesses.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center" style={{ border: '1px solid #E7E5E4' }}>
            <Building2 size={36} style={{ color: '#D6D3D1' }} strokeWidth={1.5} className="mx-auto mb-4" />
            <p className="text-[16px] font-bold mb-2" style={{ color: 'var(--muted)' }}>No businesses yet</p>
            <p className="text-[13px] mb-5" style={{ color: 'var(--muted)' }}>Create your first business to get started.</p>
            <button type="button" onClick={() => navigate('/businesses/new')}
              className="px-5 py-2.5 text-white font-semibold text-[13.5px] rounded-xl"
              style={{ background: '#047857' }}>
              Add First Business
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {businesses.map((biz) => {
              const isActive   = activeBusiness?._id === biz._id;
              const icon        = ICONS[biz.category]  || '💼';
              const catLabel    = LABELS[biz.category] || biz.category;
              return (
                <div key={biz._id}
                  className="bg-white rounded-2xl p-5"
                  style={{
                    border: `1px solid ${isActive ? '#A7F3D0' : '#E7E5E4'}`,
                    boxShadow: isActive ? '0 0 0 2px rgba(4,120,87,0.08), 0 2px 12px rgba(0,0,0,0.04)' : '0 2px 12px rgba(0,0,0,0.04)',
                    opacity: biz.isActive ? 1 : 0.6,
                  }}>
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    {/* Info */}
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="text-[28px] leading-none select-none flex-shrink-0 mt-0.5">{icon}</span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-[16px] font-bold truncate" style={{ color: 'var(--text)' }}>{biz.name}</h3>
                          {isActive && (
                            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold"
                              style={{ background: 'var(--success-soft)', color: '#065F46' }}>
                              <CheckCircle2 size={11} />Active
                            </span>
                          )}
                          {!biz.isActive && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold"
                              style={{ background: 'var(--surface)', color: 'var(--muted)' }}>Inactive</span>
                          )}
                        </div>
                        <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--muted)' }}>{catLabel}</p>
                        {biz.phone   && <p className="text-[12.5px]" style={{ color: 'var(--muted)' }}>📞 {biz.phone}</p>}
                        {biz.address && <p className="text-[12.5px] truncate" style={{ color: 'var(--muted)' }}>📍 {biz.address}</p>}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                      {!isActive && biz.isActive && (
                        <button type="button" onClick={() => switchBusiness(biz)}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12.5px] font-semibold text-white transition"
                          style={{ background: '#047857' }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = '#065F46'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = '#047857'; }}>
                          Switch
                        </button>
                      )}
                      <button type="button" onClick={() => setEditBiz(biz)}
                        className="flex items-center gap-1 px-3 py-2 rounded-xl text-[12.5px] font-semibold transition"
                        style={{ background: 'var(--surface)', color: 'var(--muted)' }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = '#E7E5E4'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}>
                        <Edit3 size={13} />Edit
                      </button>
                      <button type="button" onClick={() => handleToggle(biz)} disabled={togglingId === biz._id || isActive}
                        title={isActive ? 'Cannot deactivate the currently active business' : ''}
                        className="flex items-center gap-1 px-3 py-2 rounded-xl text-[12.5px] font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
                        style={{ background: 'var(--danger-soft)', color: '#DC2626' }}
                        onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = '#FECACA'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = '#FEF2F2'; }}>
                        {togglingId === biz._id
                          ? <Loader2 size={13} className="animate-spin" />
                          : <PowerOff size={13} />}
                        {biz.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {editBiz && <EditModal business={editBiz} onClose={() => setEditBiz(null)} onSaved={handleSaved} />}
      {toast    && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
