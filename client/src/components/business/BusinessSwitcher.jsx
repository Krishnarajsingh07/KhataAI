/**
 * BusinessSwitcher — header dropdown for switching between businesses.
 * Shows active business name + icon, lists all businesses, and
 * links to Add New Business and Manage Businesses.
 */
import { Check, ChevronDown, Loader2, Plus, Settings2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useBusiness } from '../../context/business-context';

const CATEGORY_ICONS = {
  tractor_services:       '🚜',
  transport:              '🚛',
  kirana:                 '🏪',
  agriculture:            '🌾',
  workshop:               '🔧',
  equipment_rental:       '⚙️',
  general_store:          '🛒',
  agricultural_chemicals: '🌿',
  other:                  '💼',
};

const CATEGORY_LABELS = {
  tractor_services:       'Tractor Services',
  transport:              'Transport',
  kirana:                 'Kirana',
  agriculture:            'Agriculture',
  workshop:               'Workshop',
  equipment_rental:       'Equipment Rental',
  general_store:          'General Store',
  agricultural_chemicals: 'Kheti Ki Dawa',
  other:                  'Business',
};

export default function BusinessSwitcher() {
  const { businesses, activeBusiness, switching, switchBusiness, loading } = useBusiness();
  const [open, setOpen] = useState(false);
  const ref  = useRef(null);
  const panelRef = useRef(null);
  const navigate = useNavigate();

  // Close on outside click / Escape. The panel is portaled to document.body so
  // it lives outside ref.current; check both refs so clicking the panel does
  // not immediately close it.
  useEffect(() => {
    const onMouse = (e) => {
      const insideTrigger = ref.current && ref.current.contains(e.target);
      const insidePanel   = panelRef.current && panelRef.current.contains(e.target);
      if (!insideTrigger && !insidePanel) setOpen(false);
    };
    const onKey   = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onMouse);
    document.addEventListener('keydown',   onKey);
    return () => {
      document.removeEventListener('mousedown', onMouse);
      document.removeEventListener('keydown',   onKey);
    };
  }, []);

  if (loading) return null;

  // No businesses yet — just show "Add Business" button
  if (!activeBusiness) {
    return (
      <button
        type="button"
        onClick={() => navigate('/businesses/new')}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold text-white transition"
        style={{ background: '#047857' }}
        onMouseEnter={(e) => { e.currentTarget.style.background = '#065F46'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = '#047857'; }}
      >
        <Plus size={14} />
        Add Business
      </button>
    );
  }

  const icon  = CATEGORY_ICONS[activeBusiness.category]  || '💼';

  return (
    <div ref={ref} className="relative">
      {/* Trigger button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-3 py-2 rounded-xl border transition max-w-[200px] sm:max-w-xs"
        style={{
          background:   open ? '#F0FAFB' : 'white',
          borderColor:  open ? '#047857' : '#E7E5E4',
          boxShadow:    open ? '0 0 0 3px rgba(4,120,87,0.08)' : 'none',
        }}
        onMouseEnter={(e) => { if (!open) { e.currentTarget.style.borderColor = '#A7F3D0'; e.currentTarget.style.background = '#F9FAFB'; } }}
        onMouseLeave={(e) => { if (!open) { e.currentTarget.style.borderColor = '#E7E5E4'; e.currentTarget.style.background = 'white'; } }}
      >
        {switching ? (
          <Loader2 size={16} className="animate-spin flex-shrink-0" style={{ color: '#047857' }} />
        ) : (
          <span className="text-[16px] leading-none flex-shrink-0 select-none">{icon}</span>
        )}
        <span className="text-[13px] font-semibold truncate" style={{ color: '#1A1A1A', maxWidth: 130 }}>
          {activeBusiness.name}
        </span>
        <ChevronDown
          size={14}
          className="flex-shrink-0 transition-transform"
          style={{ color: '#78716C', transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
        />
      </button>

      {/* Dropdown portaled to document.body so it paints above all page content */}
      {open && (
        createPortal(
          <div ref={panelRef}
            className="fixed right-0 top-full mt-2 w-72 rounded-2xl bg-white overflow-hidden"
            style={{
              border: '1px solid #E7E5E4',
              boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
              zIndex: 9999,
            }}
          >
            {/* Header */}
            <div className="px-4 py-3 border-b" style={{ borderColor: '#F5F5F3', background: '#FAFAF8' }}>
              <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: '#A8A29E' }}>
                My Businesses
              </p>
            </div>

            {/* Business list */}
            <ul className="max-h-64 overflow-y-auto py-1.5">
              {businesses.length === 0 ? (
                 <li className="px-4 py-4 text-[13px] text-center text-[#78716C]">No businesses</li>
              ) : (
                businesses.map((biz) => {
                  const isActive = activeBusiness._id === biz._id;
                  const bizIcon  = CATEGORY_ICONS[biz.category] || '💼';
                  return (
                    <li key={biz._id}>
                      <button
                        type="button"
                        onClick={() => { switchBusiness(biz); setOpen(false); }}
                        disabled={isActive || switching}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-left transition disabled:cursor-default"
                        style={{ background: isActive ? '#ECFDF5' : 'transparent' }}
                        onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = '#F9FAFB'; }}
                        onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
                      >
                        <span className="text-[20px] leading-none flex-shrink-0 select-none">{bizIcon}</span>
                        <div ref={panelRef} className="flex-1 min-w-0">
                          <p className="text-[13.5px] font-semibold truncate"
                            style={{ color: isActive ? '#065F46' : '#1A1A1A' }}>
                            {biz.name}
                          </p>
                          <p className="text-[11.5px] truncate" style={{ color: '#A8A29E' }}>
                            {CATEGORY_LABELS[biz.category] || biz.category}
                          </p>
                        </div>
                        {isActive && (
                          <Check size={16} className="flex-shrink-0" style={{ color: '#047857' }} />
                        )}
                      </button>
                    </li>
                  );
                })
              )}

              {businesses.filter((b) => !b.isActive).length > 0 && (
                <li className="px-4 py-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: '#D6D3D1' }}>
                    Inactive
                  </p>
                </li>
              )}
            </ul>

            {/* Footer actions */}
            <div ref={panelRef} className="border-t" style={{ borderColor: '#F5F5F3' }}>
              <button
                type="button"
                onClick={() => { setOpen(false); navigate('/businesses/new'); }}
                className="flex items-center gap-2.5 w-full px-4 py-3 text-left text-[13px] font-semibold transition"
                style={{ color: '#047857' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#ECFDF5'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              >
                <div ref={panelRef} className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: '#ECFDF5' }}>
                  <Plus size={14} style={{ color: '#047857' }} />
                </div>
                Add New Business
              </button>
              <button
                type="button"
                onClick={() => { setOpen(false); navigate('/businesses'); }}
                className="flex items-center gap-2.5 w-full px-4 py-3 text-left text-[13px] font-semibold transition border-t"
                style={{ color: '#57534E', borderColor: '#F5F5F3' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#F9FAFB'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              >
                <div ref={panelRef} className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: '#F5F5F3' }}>
                  <Settings2 size={14} style={{ color: '#78716C' }} />
                </div>
                Manage Businesses
              </button>
            </div>
          </div>,
          document.body
        )
      )}
    </div>
  );
}
