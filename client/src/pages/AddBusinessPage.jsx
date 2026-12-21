/**
 * AddBusinessPage — form to create a new business.
 * After creation, asks if the user wants to switch to it.
 * Seeds template services automatically.
 */
import { ArrowLeft, Building2, CheckCircle2, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import { useBusiness } from '../context/business-context';
import businessService from '../services/businessService';

const CATEGORIES = [
  { value: 'tractor_services',       label: 'Tractor Services',          icon: '🚜', desc: 'Cultivator, Plough, Rotavator, Harvester' },
  { value: 'transport',              label: 'Truck / Transport',          icon: '🚛', desc: 'Transportation, Loading, Truck Rental' },
  { value: 'kirana',                 label: 'Kirana / Grocery',           icon: '🏪', desc: 'Rice, Wheat, Sugar, Oil, Pulses' },
  { value: 'agriculture',            label: 'Agriculture',                icon: '🌾', desc: 'Seeds, Fertilizers, Labour, Irrigation' },
  { value: 'workshop',               label: 'Workshop / Mechanic',        icon: '🔧', desc: 'Labour, Vehicle Service, Spare Parts' },
  { value: 'equipment_rental',       label: 'Equipment Rental',           icon: '⚙️', desc: 'Machine Rental, Operator Charges' },
  { value: 'general_store',          label: 'General Store',              icon: '🛒', desc: 'Grocery, Household, Stationery' },
  { value: 'agricultural_chemicals', label: 'Kheti Ki Dawa',              icon: '🌿', desc: 'Weedicides, Pesticides, Fungicides, Seeds' },
  { value: 'electronics',            label: 'Electronics Shop',           icon: '📱', desc: 'Mobiles, Chargers, Earphones, Appliances' },
  { value: 'clothing',               label: 'Clothing Shop',              icon: '👕', desc: 'Shirts, T-Shirts, Trousers, Jeans, Shoes' },
  { value: 'hardware',               label: 'Hardware / Building',        icon: '🧱', desc: 'Cement, Sand, Bricks, Paint, Pipes, Steel' },
  { value: 'dairy',                  label: 'Dairy / Milk',               icon: '🥛', desc: 'Milk, Curd, Paneer, Ghee, Butter' },
  { value: 'automobile',             label: 'Automobile / Repair',        icon: '🛠️', desc: 'Spare Parts, Engine Oil, Tyres, Labour' },
  { value: 'restaurant',             label: 'Restaurant / Food',          icon: '🍽️', desc: 'Food Items, Beverages, Combos' },
  { value: 'other',                  label: 'Other / Custom Business',    icon: '💼', desc: 'Create your own services and products' },
];

function FieldLabel({ children, required }) {
  return (
    <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>
      {children}{required && ' *'}
    </label>
  );
}

function TextInput({ error, ...props }) {
  return (
    <input
      {...props}
      className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
      style={{ borderColor: error ? '#FCA5A5' : '#E7E5E4', background: error ? '#FEF2F2' : 'white', color: '#1A1A1A' }}
      onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
      onBlur={(e)  => { e.target.style.borderColor = error ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
    />
  );
}

export default function AddBusinessPage() {
  const navigate = useNavigate();
  const { addAndSwitch } = useBusiness();

  const [form, setForm] = useState({
    name: '', category: '', ownerName: '', phone: '', address: '', gstNumber: '',
  });
  const [errors,      setErrors]      = useState({});
  const [loading,     setLoading]     = useState(false);
  const [serverError, setServerError] = useState('');
  const [created,     setCreated]     = useState(null); // holds created business after success
  const [requestId]   = useState(() => crypto.randomUUID());

  const change = (field, value) => {
    setForm((p) => ({ ...p, [field]: value }));
    if (errors[field]) setErrors((p) => ({ ...p, [field]: '' }));
    if (serverError)   setServerError('');
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim())     e.name     = 'Business name is required.';
    if (!form.category)        e.category = 'Please select a business category.';
    return e;
  };

  const handleSubmit = async (evt) => {
    evt.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setLoading(true);
    setServerError('');
    try {
      const res = await businessService.create({
        name:        form.name.trim(),
        category:    form.category,
        ownerName:   form.ownerName.trim(),
        phone:       form.phone.trim(),
        address:     form.address.trim(),
        gstNumber:   form.gstNumber.trim(),
        seedTemplate: true,
        requestId,
      });
      setCreated(res.data.business);
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message || 'Failed to create business.';
      if (status === 409) {
        setErrors((p) => ({ ...p, name: msg }));
      } else {
        setServerError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  // ── After creation: switch confirmation ──
  if (created) {
    const cat = CATEGORIES.find((c) => c.value === created.category);
    return (
      <DashboardLayout breadcrumb="Add Business">
        <div className="max-w-md mx-auto pt-10 text-center">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
            style={{ background: '#ECFDF5' }}>
            <CheckCircle2 size={32} style={{ color: '#047857' }} />
          </div>
          <h1 className="text-[22px] font-bold mb-2" style={{ color: '#1A1A1A' }}>
            {cat?.icon || '💼'} {created.name} created!
          </h1>
          <p className="text-[13.5px] mb-6" style={{ color: '#78716C' }}>
            Template services have been seeded. Would you like to switch to this business now?
          </p>
          <div className="flex gap-3 justify-center">
            <button type="button"
              onClick={() => navigate('/businesses')}
              className="px-5 py-3 rounded-xl border text-[13.5px] font-semibold transition"
              style={{ borderColor: '#E7E5E4', color: '#57534E' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; }}>
              Stay Here
            </button>
            <button type="button"
              onClick={async () => { await addAndSwitch(created); navigate('/dashboard'); }}
              className="px-5 py-3 rounded-xl text-white font-bold text-[13.5px] transition"
              style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}>
              Yes, Switch Now →
            </button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout breadcrumb="Add Business">
      <div className="max-w-2xl mx-auto pb-10">
        <button type="button" onClick={() => navigate('/businesses')}
          className="flex items-center gap-2 text-[13.5px] font-semibold mb-5 transition"
          style={{ color: '#78716C' }}
          onMouseEnter={(e) => { e.currentTarget.style.color = '#047857'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = '#78716C'; }}>
          <ArrowLeft size={16} />Back to Businesses
        </button>

        <h1 className="text-[22px] font-bold mb-6" style={{ color: '#1A1A1A', letterSpacing: '-0.02em' }}>
          Add New Business
        </h1>

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {serverError && (
            <div className="px-4 py-3 rounded-xl text-[13px] font-medium"
              style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626' }}>
              {serverError}
            </div>
          )}

          {/* Business Category */}
          <div className="bg-white rounded-2xl p-6" style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}>
            <h2 className="text-[15px] font-bold mb-4" style={{ color: '#1A1A1A' }}>Business Category *</h2>
            {errors.category && <p className="mb-3 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.category}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {CATEGORIES.map((cat) => {
                const sel = form.category === cat.value;
                return (
                  <button key={cat.value} type="button"
                    onClick={() => change('category', cat.value)}
                    className="flex items-start gap-3 p-3.5 rounded-xl border text-left transition"
                    style={{
                      borderColor: sel ? '#047857' : '#E7E5E4',
                      background:  sel ? '#ECFDF5' : 'white',
                      boxShadow:   sel ? '0 0 0 2px rgba(4,120,87,0.15)' : 'none',
                    }}
                    onMouseEnter={(e) => { if (!sel) { e.currentTarget.style.borderColor = '#A7F3D0'; e.currentTarget.style.background = '#FAFAF8'; } }}
                    onMouseLeave={(e) => { if (!sel) { e.currentTarget.style.borderColor = '#E7E5E4'; e.currentTarget.style.background = 'white'; } }}
                  >
                    <span className="text-[22px] leading-none select-none flex-shrink-0 mt-0.5">{cat.icon}</span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold leading-tight" style={{ color: sel ? '#065F46' : '#1A1A1A' }}>{cat.label}</p>
                      <p className="text-[11.5px] mt-0.5 leading-snug" style={{ color: '#A8A29E' }}>{cat.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Business Details */}
          <div className="bg-white rounded-2xl p-6" style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}>
            <h2 className="text-[15px] font-bold mb-4" style={{ color: '#1A1A1A' }}>Business Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <FieldLabel required>Business Name</FieldLabel>
                <TextInput type="text" value={form.name} onChange={(e) => change('name', e.target.value)}
                  placeholder="e.g. Ram Tractor Services" maxLength={100} error={errors.name} autoFocus />
                {errors.name && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.name}</p>}
              </div>
              <div>
                <FieldLabel>Owner Name</FieldLabel>
                <TextInput type="text" value={form.ownerName} onChange={(e) => change('ownerName', e.target.value)} placeholder="Ramesh Kumar" maxLength={100} />
              </div>
              <div>
                <FieldLabel>Mobile Number</FieldLabel>
                <TextInput type="tel" value={form.phone} onChange={(e) => change('phone', e.target.value)} placeholder="98765 43210" maxLength={15} />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel>Address</FieldLabel>
                <TextInput type="text" value={form.address} onChange={(e) => change('address', e.target.value)} placeholder="Village, Taluk, District" maxLength={300} />
              </div>
              <div>
                <FieldLabel>GST Number <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span></FieldLabel>
                <TextInput type="text" value={form.gstNumber} onChange={(e) => change('gstNumber', e.target.value)} placeholder="22AAAAA0000A1Z5" maxLength={20} />
              </div>
            </div>
          </div>

          {/* Submit */}
          <div className="flex flex-col sm:flex-row gap-3">
            <button type="button" onClick={() => navigate('/businesses')}
              className="flex-1 py-3.5 text-[14px] font-semibold rounded-xl border transition"
              style={{ borderColor: '#E7E5E4', color: '#57534E' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; }}>
              Cancel
            </button>
            <button type="submit" disabled={loading}
              className="flex-1 flex items-center justify-center gap-2 py-3.5 text-white font-bold text-[14px] rounded-xl transition disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}>
              {loading ? <Loader2 size={17} className="animate-spin" /> : <Building2 size={17} />}
              {loading ? 'Creating…' : 'Create Business'}
            </button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
